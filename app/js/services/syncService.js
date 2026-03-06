/**
 * SYNC SERVICE — Google Sheets via Apps Script
 *
 * PROBLEMA CONHECIDO: fetch() converte POST→GET após o redirect 302
 * do Google Apps Script, perdendo o body. Solução: XMLHttpRequest,
 * que mantém o método POST no redirect.
 */

import { dbGetAll, dbAdd, dbClear } from '../db/database.js';

const STORAGE_KEY_URL    = 'sheets_script_url';
const STORAGE_KEY_SECRET = 'sheets_secret';
const STORAGE_KEY_LAST   = 'sheets_last_sync';

// URL padrão — nova versão do script
const DEFAULT_URL = 'https://script.google.com/macros/s/AKfycbwhH7aSzlA3IJaPTrohVDkrRSORQ16lIAHBRkH68RGIlorBOJXB5prUSB9ixp6hIi_t/exec';
const OLD_URL     = 'https://script.google.com/macros/s/AKfycbwO1jZMW34hbDSAMtpSzzKoKroiJyw6Qv_ITEfXsde31s4WXi6_D4k2_L0QQ9vFa4rvQA/exec';

// ── HTTP via XMLHttpRequest (mais confiável com redirects do Apps Script) ──

function xhrPost(url, payload) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'text/plain;charset=utf-8');
    xhr.timeout = 30000;

    xhr.onload = () => {
      console.log('[Sync] POST status:', xhr.status);
      console.log('[Sync] POST response:', xhr.responseText?.substring(0, 300));
      if (xhr.status >= 200 && xhr.status < 400) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch (e) {
          reject(new Error('Resposta inválida: ' + xhr.responseText?.substring(0, 120)));
        }
      } else {
        reject(new Error(`Erro HTTP ${xhr.status}: ${xhr.statusText}`));
      }
    };
    xhr.onerror   = () => reject(new Error('Erro de rede. Verifique sua conexão.'));
    xhr.ontimeout = () => reject(new Error('Timeout: Apps Script demorou mais de 30s.'));
    xhr.send(JSON.stringify(payload));
  });
}

function xhrGet(url) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.timeout = 30000;
    xhr.onload = () => {
      console.log('[Sync] GET status:', xhr.status);
      console.log('[Sync] GET response:', xhr.responseText?.substring(0, 300));
      if (xhr.status >= 200 && xhr.status < 400) {
        try { resolve(JSON.parse(xhr.responseText)); }
        catch (e) { reject(new Error('Resposta inválida: ' + xhr.responseText?.substring(0, 120))); }
      } else {
        reject(new Error(`Erro HTTP ${xhr.status}`));
      }
    };
    xhr.onerror   = () => reject(new Error('Erro de rede. Verifique sua conexão.'));
    xhr.ontimeout = () => reject(new Error('Timeout: Apps Script demorou mais de 30s.'));
    xhr.send();
  });
}

// ── Transformações: local (EN) → planilha (PT) ─────────────────────────────

function toSheetAccount(a) {
  return {
    id: a.id ?? '', nome: a.name ?? '', tipo: a.type ?? '',
    icone: a.icon ?? '', cor: a.color ?? '',
    saldo_inicial: a.initial_balance ?? 0, criado_em: a.created_at ?? '',
  };
}

function toSheetCategory(c) {
  return {
    id: c.id ?? '', nome: c.name ?? '', emoji: c.emoji ?? '',
    cor: c.color ?? '', tipo: c.type ?? '', criado_em: c.created_at ?? '',
  };
}

function toSheetTransaction(t, accMap, catMap) {
  const cat = catMap[t.category_id];
  const acc = accMap[t.account_id];
  return {
    id:                t.id                ?? '',
    tipo:              t.type              ?? '',
    valor:             t.amount            ?? 0,
    conta_id:          t.account_id        ?? '',
    conta_nome:        acc?.name           ?? '',
    categoria_id:      t.category_id       ?? '',
    categoria_nome:    cat?.name           ?? '',
    categoria_emoji:   cat?.emoji          ?? '',
    descricao:         t.description       ?? '',
    data:              t.date              ?? '',
    data_vencimento:   t.due_date          ?? '',
    esta_pago:         t.is_paid           ?? false,
    transfer_group_id: t.transfer_group_id ?? '',
    e_transferencia:   t.is_transfer       ?? false,
    criado_em:         t.created_at        ?? '',
  };
}

function toSheetBudget(b, catMap) {
  return {
    id: b.id ?? '', categoria_id: b.category_id ?? '',
    categoria_nome: catMap[b.category_id]?.name ?? '',
    limite: b.amount ?? 0, mes: b.month ?? '', criado_em: b.created_at ?? '',
  };
}

function toSheetRecurrence(r, accMap, catMap) {
  return {
    id: r.id ?? '', nome: r.name ?? '', valor: r.amount ?? 0,
    categoria_id: r.category_id ?? '', categoria_nome: catMap[r.category_id]?.name ?? '',
    conta_id: r.account_id ?? '', conta_nome: accMap[r.account_id]?.name ?? '',
    dia_do_mes: r.day_of_month ?? '', criado_em: r.created_at ?? '',
  };
}

// --- V2 Mappers (Cartões e Investimentos) ---
function toSheetInstitution(i) {
  return { id: i.id ?? '', nome: i.name ?? '', tipo: i.type ?? '', logo_key: i.logo_key ?? '', cor_marca: i.brand_color ?? '', criado_em: i.created_at ?? '' };
}
function toSheetCreditCard(c) {
  return { id: c.id ?? '', instituicao_id: c.institution_id ?? '', nome: c.name ?? '', ultimos_4: c.last4 ?? '', limite_cents: c.limit_cents ?? 0, dia_fechamento: c.close_day ?? 0, dia_vencimento: c.due_day ?? 0, ativo: c.is_active ?? 1, criado_em: c.created_at ?? '' };
}
function toSheetStatement(s) {
  return { id: s.id ?? '', cartao_id: s.credit_card_id ?? '', mes: s.month ?? '', status: s.status ?? '', total_cents: s.total_cents ?? 0, pago_cents: s.paid_cents ?? 0, criado_em: s.created_at ?? '' };
}
function toSheetPurchase(p) {
  return { id: p.id ?? '', cartao_id: p.credit_card_id ?? '', instituicao_id: p.institution_id ?? '', data: p.date ?? '', descricao: p.description ?? '', valor_cents: p.amount_cents ?? 0, categoria_id: p.category_id ?? '', mes: p.month ?? '', parcela_total: p.installment_total ?? 1, parcela_num: p.installment_number ?? 1, compra_grupo_id: p.purchase_group_id ?? '', criado_em: p.created_at ?? '' };
}
function toSheetPayment(p) {
  return { id: p.id ?? '', cartao_id: p.credit_card_id ?? '', mes: p.month ?? '', conta_id: p.account_id ?? '', data: p.date ?? '', valor_cents: p.amount_cents ?? 0, criado_em: p.created_at ?? '' };
}
function toSheetInvestment(i) {
  return { id: i.id ?? '', instituicao_id: i.institution_id ?? '', nome: i.name ?? '', saldo_cents: i.current_balance_cents ?? 0, taxa_bps: i.rate_value_bps ?? 0, tipo_taxa: i.rate_type ?? '', criado_em: i.created_at ?? '' };
}
function toSheetInvTransaction(t) {
  return { id: t.id ?? '', investimento_id: t.investment_account_id ?? '', data: t.date ?? '', tipo: t.type ?? '', valor_cents: t.amount_cents ?? 0, descricao: t.description ?? '', criado_em: t.created_at ?? '' };
}

// ── Transformações inversas: planilha (PT) → local (EN) ───────────────────

function fromSheetAccount(row) {
  return { id: Number(row.id)||undefined, name: row.nome??'', type: row.tipo??'',
    icon: row.icone??'', color: row.cor??'',
    initial_balance: parseFloat(row.saldo_inicial)||0, created_at: row.criado_em??'' };
}
function fromSheetCategory(row) {
  return { id: Number(row.id)||undefined, name: row.nome??'', emoji: row.emoji??'',
    color: row.cor??'', type: row.tipo??'', created_at: row.criado_em??'' };
}
function fromSheetTransaction(row) {
  return { id: Number(row.id)||undefined, type: row.tipo??'',
    amount: parseFloat(row.valor)||0, account_id: Number(row.conta_id)||null,
    category_id: Number(row.categoria_id)||null, description: row.descricao??'',
    date: row.data??'', due_date: row.data_vencimento??'',
    is_paid: row.esta_pago==='TRUE'||row.esta_pago===true,
    transfer_group_id: row.transfer_group_id??'',
    is_transfer: row.e_transferencia==='TRUE'||row.e_transferencia===true,
    created_at: row.criado_em??'' };
}
function fromSheetBudget(row) {
  return { id: Number(row.id)||undefined, category_id: Number(row.categoria_id)||null,
    amount: parseFloat(row.limite)||0, month: row.mes??'', created_at: row.criado_em??'' };
}
function fromSheetRecurrence(row) {
  return { id: Number(row.id)||undefined, name: row.nome??'',
    amount: parseFloat(row.valor)||0, category_id: Number(row.categoria_id)||null,
    account_id: Number(row.conta_id)||null, day_of_month: Number(row.dia_do_mes)||1,
    created_at: row.criado_em??'' };
}

// --- V2 Mappers ---
function fromSheetInstitution(row) { return { id: Number(row.id)||undefined, name: row.nome??'', type: row.tipo??'', logo_key: row.logo_key??'', brand_color: row.cor_marca??'', created_at: row.criado_em??'' }; }
function fromSheetCreditCard(row) { return { id: Number(row.id)||undefined, institution_id: Number(row.instituicao_id)||null, name: row.nome??'', last4: row.ultimos_4??'', limit_cents: Number(row.limite_cents)||0, close_day: Number(row.dia_fechamento)||1, due_day: Number(row.dia_vencimento)||1, is_active: Number(row.ativo)||1, created_at: row.criado_em??'' }; }
function fromSheetStatement(row) { return { id: Number(row.id)||undefined, credit_card_id: Number(row.cartao_id)||null, month: row.mes??'', status: row.status??'', total_cents: Number(row.total_cents)||0, paid_cents: Number(row.pago_cents)||0, created_at: row.criado_em??'' }; }
function fromSheetPurchase(row) { return { id: Number(row.id)||undefined, credit_card_id: Number(row.cartao_id)||null, institution_id: Number(row.instituicao_id)||null, date: row.data??'', description: row.descricao??'', amount_cents: Number(row.valor_cents)||0, category_id: Number(row.categoria_id)||null, month: row.mes??'', installment_total: Number(row.parcela_total)||1, installment_number: Number(row.parcela_num)||1, purchase_group_id: row.compra_grupo_id??'', created_at: row.criado_em??'' }; }
function fromSheetPayment(row) { return { id: Number(row.id)||undefined, credit_card_id: Number(row.cartao_id)||null, month: row.mes??'', account_id: Number(row.conta_id)||null, date: row.data??'', amount_cents: Number(row.valor_cents)||0, created_at: row.criado_em??'' }; }
function fromSheetInvestment(row) { return { id: Number(row.id)||undefined, institution_id: Number(row.instituicao_id)||null, name: row.nome??'', current_balance_cents: Number(row.saldo_cents)||0, rate_value_bps: Number(row.taxa_bps)||0, rate_type: row.tipo_taxa??'', created_at: row.criado_em??'' }; }
function fromSheetInvTransaction(row) { return { id: Number(row.id)||undefined, investment_account_id: Number(row.investimento_id)||null, date: row.data??'', type: row.tipo??'', amount_cents: Number(row.valor_cents)||0, description: row.descricao??'', created_at: row.criado_em??'' }; }


// ── API pública ─────────────────────────────────────────────────────────────

export const syncService = {
  getConfig() {
    let url = localStorage.getItem(STORAGE_KEY_URL) || '';
    // Migra URL antiga para a nova automaticamente
    if (!url || url === OLD_URL) {
      url = DEFAULT_URL;
      localStorage.setItem(STORAGE_KEY_URL, url);
    }
    return {
      url,
      secret:   localStorage.getItem(STORAGE_KEY_SECRET) || 'financaspro2024',
      lastSync: localStorage.getItem(STORAGE_KEY_LAST)   || null,
    };
  },

  saveConfig({ url, secret }) {
    if (url    !== undefined) localStorage.setItem(STORAGE_KEY_URL,    url.trim());
    if (secret !== undefined) localStorage.setItem(STORAGE_KEY_SECRET, secret.trim());
  },

  // ── Testa se a URL responde ────────────────────────────────────────────────
  async testConnection() {
    const { url, secret } = this.getConfig();
    if (!url) throw new Error('URL não configurada.');
    console.log('[Sync] Testando conexão com:', url);
    const res = await xhrGet(`${url}?secret=${encodeURIComponent(secret)}`);
    if (!res.success) throw new Error(res.error || 'Servidor retornou erro.');
    return res.message || 'Conexão OK';
  },

  // ── Push local → Google Sheets ────────────────────────────────────────────
  async pushToSheets() {
    const { url, secret } = this.getConfig();
    if (!url) throw new Error('URL do Apps Script não configurada.');

    console.log('[Sync] Carregando dados do IndexedDB...');
    const [
      accounts, categories, transactions, budgets, recurrences,
      institutions, credit_cards, credit_card_statements,
      credit_card_purchases, credit_card_payments,
      investment_accounts, investment_transactions
    ] = await Promise.all([
      dbGetAll('accounts'), dbGetAll('categories'), dbGetAll('transactions'),
      dbGetAll('budgets'),  dbGetAll('recurrences'),
      dbGetAll('institutions'), dbGetAll('credit_cards'), dbGetAll('credit_card_statements'),
      dbGetAll('credit_card_purchases'), dbGetAll('credit_card_payments'),
      dbGetAll('investment_accounts'), dbGetAll('investment_transactions')
    ]);

    const accMap = {}, catMap = {};
    accounts.forEach(a   => { accMap[a.id] = a; });
    categories.forEach(c => { catMap[c.id] = c; });

    const payload = {
      action: 'sync',
      secret,
      data: {
        accounts:     accounts.map(a    => toSheetAccount(a)),
        categories:   categories.map(c  => toSheetCategory(c)),
        transactions: transactions.map(t => toSheetTransaction(t, accMap, catMap)),
        budgets:      budgets.map(b     => toSheetBudget(b, catMap)),
        recurrences:  recurrences.map(r => toSheetRecurrence(r, accMap, catMap)),
        institutions: institutions.map(toSheetInstitution),
        credit_cards: credit_cards.map(toSheetCreditCard),
        credit_card_statements: credit_card_statements.map(toSheetStatement),
        credit_card_purchases: credit_card_purchases.map(toSheetPurchase),
        credit_card_payments: credit_card_payments.map(toSheetPayment),
        investment_accounts: investment_accounts.map(toSheetInvestment),
        investment_transactions: investment_transactions.map(toSheetInvTransaction)
      },
    };

    console.log('[Sync] Enviando para:', url);
    console.log('[Sync] Payload size:', JSON.stringify(payload).length, 'bytes');
    console.log('[Sync] Totais:', {
      accounts: accounts.length, categories: categories.length,
      transactions: transactions.length, budgets: budgets.length,
      creditCards: credit_cards.length, cardPurchases: credit_card_purchases.length,
      investments: investment_accounts.length
    });

    const json = await xhrPost(url, payload);
    if (!json.success) throw new Error(json.error || 'Erro no servidor Apps Script.');

    const now = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY_LAST, now);

    return {
      syncedAt: now,
      totals: {
        transactions: transactions.length, accounts: accounts.length,
        categories: categories.length, budgets: budgets.length,
        purchases: credit_card_purchases.length
      },
    };
  },

  // ── Pull Google Sheets → local ────────────────────────────────────────────
  async pullFromSheets() {
    const { url, secret } = this.getConfig();
    if (!url) throw new Error('URL do Apps Script não configurada.');

    console.log('[Sync] Importando dados de:', url);
    const json = await xhrGet(`${url}?action=read&secret=${encodeURIComponent(secret)}`);
    if (json.error) throw new Error(json.error);

    const importMap = [
      { key: 'accounts',     store: 'accounts',     fn: fromSheetAccount },
      { key: 'categories',   store: 'categories',   fn: fromSheetCategory },
      { key: 'transactions', store: 'transactions', fn: fromSheetTransaction },
      { key: 'budgets',      store: 'budgets',      fn: fromSheetBudget },
      { key: 'recurrences',  store: 'recurrences',  fn: fromSheetRecurrence },
      { key: 'institutions', store: 'institutions', fn: fromSheetInstitution },
      { key: 'credit_cards', store: 'credit_cards', fn: fromSheetCreditCard },
      { key: 'credit_card_statements', store: 'credit_card_statements', fn: fromSheetStatement },
      { key: 'credit_card_purchases', store: 'credit_card_purchases', fn: fromSheetPurchase },
      { key: 'credit_card_payments', store: 'credit_card_payments', fn: fromSheetPayment },
      { key: 'investment_accounts', store: 'investment_accounts', fn: fromSheetInvestment },
      { key: 'investment_transactions', store: 'investment_transactions', fn: fromSheetInvTransaction },
    ];

    for (const { key, store, fn } of importMap) {
      await dbClear(store);
      const items = (json[key] || []).filter(r => r.id);
      for (const row of items) {
        const obj = fn(row);
        if (!obj.id) delete obj.id;
        await dbAdd(store, obj);
      }
    }

    const now = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY_LAST, now);
    return now;
  },

  formatLastSync(isoStr) {
    if (!isoStr) return 'Nunca sincronizado';
    return new Date(isoStr).toLocaleString('pt-BR');
  },
};
