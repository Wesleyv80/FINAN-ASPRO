/**
 * IMPORT SERVICE
 * Lida com a extração de dados de extratos bancários (OFX e CSV)
 * e o seu pré-processamento para a entidade Transaction.
 */

// ============================================================================
// HELPER: DETECÇÃO DE PARCELAS
// ============================================================================
function detectInstallments(desc, baseAmount) {
  // Procura padrões como 1/12, 01/12, 1 de 12, 1-12
  const match = desc.match(/\b0*(\d+)[\/\- de]+0*(\d+)\b/i);
  if (match) {
    const cur = parseInt(match[1], 10);
    const tot = parseInt(match[2], 10);
    if (tot > 1 && cur >= 1 && cur <= tot) {
      // Remover a menção da parcela da descrição para ficar mais limpo se precisarmos
      const cleanDesc = desc.replace(/\s*-\s*\b0*\d+[\/\- de]+0*\d+\b/i, '').replace(/\s*\b0*\d+[\/\- de]+0*\d+\b/i, '').trim();
      return { 
        isInstallment: true, 
        current: cur, 
        total: tot, 
        estimatedTotalAmount: baseAmount * tot,
        cleanDesc: cleanDesc || desc // fallback
      };
    }
  }
  return { isInstallment: false, current: 1, total: 1, estimatedTotalAmount: baseAmount, cleanDesc: desc };
}

// ============================================================================
// HELPER: DETECÇÃO DE ASSINATURAS DIGITAIS
// ============================================================================
function detectSubscription(desc) {
  const subs = ['netflix', 'spotify', 'youtube', 'chatgpt', 'openai', 'crunchyroll', 'amazon', 'prime', 'disney', 'apple', 'google', 'melimais', 'meli+', 'hbo', 'max', 'xbox', 'playstation', 'gamepass'];
  const lowerDesc = desc.toLowerCase();
  
  if (subs.some(sub => lowerDesc.includes(sub))) {
    return ' ⭐ Assinatura Digital';
  }
  return '';
}

// ============================================================================
// PARSER DE OFX
// ============================================================================
export async function parseOFX(fileContent) {
  // OFX geralmente não é puro XML, tem tags SGML soltas e headers.
  // Passo 1: Limpar cabeçalho (tudo antes da tag <OFX>)
  let ofxData = fileContent;
  const ofxStartIndex = ofxData.indexOf('<OFX>');
  if (ofxStartIndex > -1) {
    ofxData = ofxData.substring(ofxStartIndex);
  }

  // Passo 2: Omitir tags não fechadas para que o DOMParser não enlouqueça (hack simples para OFX versão 1)
  // Muitos OFXs fecham as tags, outros não. Aqui a gente garante que vira um XML mínimo aceitável.
  // Transformar <TAG>valor em <TAG>valor</TAG> se não existir fechamento
  ofxData = ofxData.replace(/<([A-Z0-9.]+)>([^<]+)(?!<\/\1>)/g, '<$1>$2</$1>');

  const parser = new DOMParser();
  const xml = parser.parseFromString(ofxData, 'text/xml');
  
  if (xml.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Falha ao interpretar o arquivo OFX.');
  }

  // Pegar as transações (STMTTRN)
  const txns = Array.from(xml.getElementsByTagName('STMTTRN'));
  if (txns.length === 0) {
    throw new Error('Nenhuma transação financeira encontrada no arquivo OFX.');
  }

  const results = [];
  for (const node of txns) {
    const typeNode = node.getElementsByTagName('TRNTYPE')[0];
    const amountNode = node.getElementsByTagName('TRNAMT')[0];
    const dateNode = node.getElementsByTagName('DTPOSTED')[0];
    const descNode = node.getElementsByTagName('MEMO')[0] || node.getElementsByTagName('NAME')[0];
    const idNode = node.getElementsByTagName('FITID')[0];

    if (!amountNode || !dateNode) continue;

    const amountRaw = amountNode.textContent;
    // Valoes no OFX vêm como 12.50 ou -12.50
    const amount = Math.abs(parseFloat(amountRaw.replace(',', '.')));
    const isIncome = amountRaw.indexOf('-') === -1; 
    
    // Datas no OFX vêm no formato YYYYMMDDHHMMSS...
    const dateRaw = dateNode.textContent;
    const year = dateRaw.substring(0, 4);
    const month = dateRaw.substring(4, 6);
    const day = dateRaw.substring(6, 8);
    const date = `${year}-${month}-${day}`;

    const descText = descNode ? descNode.textContent.trim() : 'Sem descrição';
    const instInfo = detectInstallments(descText, amount);
    const subTag = detectSubscription(descText);

    results.push({
      original_id: idNode ? idNode.textContent : Date.now().toString() + Math.random(),
      type: isIncome ? 'income' : 'expense',
      amount,
      date,
      description: instInfo.cleanDesc + subTag,
      raw_memo: descNode ? descNode.textContent : '',
      status: 'paid', // Transação do extrato considera-se efetivada
      is_paid: true,
      installment_current: instInfo.current,
      installment_total: instInfo.total,
      estimated_total_amount: instInfo.estimatedTotalAmount
    });
  }

  return results;
}

// ============================================================================
// PARSER DE CSV
// ============================================================================
// Este é um parser genérico (separadores ; ou ,) tentando adivinhar colunas.
export async function parseCSV(fileContent) {
  const lines = fileContent.split('\n').map(l => l.trim()).filter(l => l);
  if (lines.length < 2) throw new Error('Arquivo CSV curto ou vazio.');

  const results = [];
  // Usa o header pra tentar achar as posições
  // Separator mais provável no brasil é ;
  const separator = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].toLowerCase().split(separator).map(s => s.replace(/["']/g, '').trim());

  let dateIdx = headers.findIndex(h => h.includes('data') || h.includes('date'));
  let descIdx = headers.findIndex(h => h.includes('desc') || h.includes('hist') || h.includes('memo') || h.includes('lanç') || h.includes('title') || h.includes('título'));
  let valueIdx = headers.findIndex(h => h.includes('valor') || h.includes('amount'));

  // Fallback se não tem header explícito (arquivos brutos do Nubank às vezes não tem um header lindo, NuBank usa: Data,Valor,Identificador,Descrição)
  if (dateIdx === -1) dateIdx = 0;
  if (descIdx === -1) descIdx = 3; // Nubank default
  if (valueIdx === -1) valueIdx = 1;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(separator).map(s => s.replace(/["']/g, '').trim());
    if (cols.length < 3) continue;

    const dRaw = cols[dateIdx];
    const valRaw = cols[valueIdx];
    const desc = cols[descIdx] || 'Sem descrição';

    if (!valRaw || !dRaw) continue;

    // Converte valor: pode ter vírgula e ponto (Ex: -1.500,00 ou -1500.00)
    let valStr = valRaw.replace(/\s/g, '');
    
    // Se o CSV usar formato BR (1.234,56), converte pra 1234.56
    // Se usar formato EN (1,234.56), também tenta lidar
    if (valStr.match(/\d+\.\d+,\d+/)) {
      valStr = valStr.replace(/\./g, '').replace(',', '.');
    } else if (valStr.match(/\d+,\d+\.\d+/)) {
      valStr = valStr.replace(/,/g, '');
    } else if (valStr.includes(',')) {
      valStr = valStr.replace(',', '.'); // Caso comum 10,50
    }

    const amountOrig = parseFloat(valStr);
    if (isNaN(amountOrig)) continue;

    const amount = Math.abs(amountOrig);
    const isIncome = amountOrig > 0;

    // Normaliza a data (se vier DD/MM/YYYY vira YYYY-MM-DD)
    let date = dRaw;
    if (dRaw.includes('/')) {
      const parts = dRaw.split('/');
      if (parts[2].length === 4) {
        // DD/MM/YYYY
        date = `${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
      }
    }

    const instInfo = detectInstallments(desc, amount);
    const subTag = detectSubscription(desc);

    // Muitas faturas de cartão CSV (como Nubank) trazem a despesa como valor Positivo.
    // Se não for "Pagamento recebido" e for maior que 0, para cartão devemos tratar como expense.
    let finalType = isIncome ? 'income' : 'expense';
    const descLower = desc.toLowerCase();
    if (finalType === 'income' && !descLower.includes('pagamento') && !descLower.includes('estorno') && !descLower.includes('reembolso')) {
      finalType = 'expense';
    }

    results.push({
      original_id: Date.now().toString() + i,
      type: finalType,
      amount,
      date,
      description: instInfo.cleanDesc + subTag,
      raw_memo: desc,
      status: 'paid',
      is_paid: true,
      installment_current: instInfo.current,
      installment_total: instInfo.total,
      estimated_total_amount: instInfo.estimatedTotalAmount
    });
  }

  return results;
}

export const importService = {
  parseOFX,
  parseCSV
};
