/**
 * INVESTMENTS SCREEN
 */

import { investmentsService, institutionsService, accountsService } from '../services/services.js';
import { store } from '../store/store.js';
import { showToast } from '../components/toast.js';

export async function renderInvestments(container) {
  // Load data
  const [investments, institutions, accounts] = await Promise.all([
    investmentsService.getAll(),
    institutionsService.getAll(),
    accountsService.getAll()
  ]);

  const instMap = {};
  institutions.forEach(i => instMap[i.id] = i);
  const accMap = {};
  accounts.forEach(a => accMap[a.id] = a);

  // Calculate 12-month projections
  const investmentsWithDetails = investments.map(inv => {
    return {
      ...inv,
      institution: instMap[inv.institution_id],
      projected_12m: investmentsService.project(inv, 12)
    };
  });

  const totalBalance = investments.reduce((sum, inv) => sum + inv.current_balance_cents, 0);

  container.innerHTML = `
    <div class="animate-fade-in" style="display:flex; flex-direction:column; height: 100%;">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Investimentos</h1>
          <p class="screen-subtitle">Guarde dinheiro e acompanhe seus rendimentos</p>
        </div>
        <button class="btn btn-primary" id="btn-new-investment">+ Novo Cofre</button>
      </div>

      <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; padding: 20px; margin-bottom: 20px;">
        <div style="font-size: 14px; color: var(--text-secondary); margin-bottom: 4px;">Patrimônio Total em Cofres</div>
        <div style="font-size: 32px; font-weight: bold; color: var(--color-primary);">R$ ${(totalBalance / 100).toFixed(2).replace('.', ',')}</div>
      </div>

      <!-- INVESTMENTS LIST -->
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; margin-bottom: 20px;">
        ${investmentsWithDetails.length === 0 ? `
          <div class="empty-state" style="grid-column: 1 / -1;">
            <div class="empty-state-icon">💰</div>
            <div class="empty-state-title">Nenhum cofre criado</div>
            <div class="empty-state-text">Crie um cofrinho para guardar dinheiro com objetivo e taxa de rendimento.</div>
          </div>
        ` : investmentsWithDetails.map(inv => `
          <div class="inv-item" style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; padding: 16px; cursor: pointer; transition: transform 0.2s;" data-id="${inv.id}">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
              <div style="display: flex; align-items: center; gap: 10px;">
                ${inv.institution?.logo_key ? `
                  <img src="assets/institutions/${inv.institution.logo_key}.jpg" onerror="this.src='assets/institutions/${inv.institution.logo_key}.png'; this.onerror=null;" alt="${inv.institution.name}" style="width: 32px; height: 32px; border-radius: 6px; object-fit: cover; border: 1px solid var(--border-color);" />
                ` : `
                  <div style="width: 32px; height: 32px; border-radius: 6px; background: var(--color-primary-subtle); display:flex; align-items:center; justify-content:center; color: var(--color-primary); font-weight:bold;">$</div>
                `}
                <div style="font-weight: 600; font-size: 15px;">${inv.name}</div>
              </div>
            </div>
            
            <div style="margin-bottom: 16px;">
              <div style="font-size: 12px; color: var(--text-secondary);">Saldo Atual</div>
              <div style="font-size: 24px; font-weight: bold; color: var(--text-primary);">
                R$ ${(inv.current_balance_cents / 100).toFixed(2).replace('.', ',')}
              </div>
              
              ${inv.goal_amount > 0 ? `
                <div style="margin-top: 12px;">
                  <div style="display:flex; justify-content:space-between; font-size:11px; margin-bottom:4px;">
                    <span style="color:var(--text-secondary);">Meta: R$ ${(inv.goal_amount / 100).toFixed(2).replace('.', ',')}</span>
                    <span style="color:var(--color-primary); font-weight:bold;">${Math.min(((inv.current_balance_cents / inv.goal_amount) * 100), 100).toFixed(1)}%</span>
                  </div>
                  <div style="height:6px; background:var(--border-color); border-radius:3px; overflow:hidden;">
                    <div style="height:100%; width:${Math.min(((inv.current_balance_cents / inv.goal_amount) * 100), 100)}%; background:var(--color-primary); transition: width 0.3s;"></div>
                  </div>
                </div>
              ` : ''}

            </div>

            <div style="display: flex; justify-content: space-between; font-size: 12px; border-top: 1px solid var(--border-color); padding-top: 12px;">
              <div>
                <div style="color: var(--text-secondary); margin-bottom: 2px;">Rendimento</div>
                <div style="font-weight: 600; color: var(--color-income);">
                  ${(inv.rate_value_bps / 100).toFixed(2)}% ${inv.rate_type === 'annual_percent' ? 'a.a.' : 'a.m.'}
                </div>
              </div>
              <div style="text-align: right;">
                <div style="color: var(--text-secondary); margin-bottom: 2px;">Projeção 12m</div>
                <div style="font-weight: 600; color: var(--text-primary);">
                  R$ ${(inv.projected_12m / 100).toFixed(2).replace('.', ',')}
                </div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- INVESTMENT DETAILS -->
      <div id="inv-detail-container" style="display:none; flex: 1; flex-direction: column; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; overflow: hidden;">
        <!-- Filled by JS -->
      </div>
    </div>
  `;

  // --- EVENTS ---
  document.getElementById('btn-new-investment')?.addEventListener('click', () => {
    openInvestmentModal(institutions);
  });

  document.querySelectorAll('.inv-item').forEach(item => {
    item.addEventListener('click', async () => {
      document.querySelectorAll('.inv-item').forEach(i => i.style.borderColor = 'var(--border-color)');
      item.style.borderColor = 'var(--color-primary)';
      const invId = Number(item.dataset.id);
      await loadInvestmentDetails(invId, accounts);
    });
  });

  // Auto-select first investment if exists
  if (investmentsWithDetails.length > 0) {
    const firstInv = document.querySelector('.inv-item');
    if (firstInv) {
      firstInv.click();
    }
  }
}

// ==========================================================
// DETAILS & PROJECTIONS
// ==========================================================
async function loadInvestmentDetails(invId, accounts) {
  const container = document.getElementById('inv-detail-container');
  container.style.display = 'flex';
  container.innerHTML = `<div class="loading-spinner" style="margin: 40px auto;"></div>`;

  const inv = await investmentsService.getById(invId);
  const txns = await investmentsService.getTransactions(invId);

  // Generate simple projection chart blocks
  const projections = [
    { label: 'Hoje', val: investmentsService.project(inv, 0) },
    { label: '3m', val: investmentsService.project(inv, 3) },
    { label: '6m', val: investmentsService.project(inv, 6) },
    { label: '1 Ano', val: investmentsService.project(inv, 12) },
    { label: '2 Anos', val: investmentsService.project(inv, 24) },
  ];

  const maxProj = Math.max(...projections.map(p => p.val), 1); // Avoid division by 0

  container.innerHTML = `
    <div style="padding: 16px 20px; border-bottom: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; background: var(--bg-secondary);">
      <div>
        <div style="font-weight: bold; font-size: 16px;">Aportes e Projeções</div>
        <div style="font-size: 12px; color: var(--text-secondary);">${inv.name}</div>
      </div>
      <div style="display:flex; gap: 8px;">
        <button class="btn btn-secondary" id="btn-withdraw" style="height: 36px; font-size: 13px;">Resgatar</button>
        <button class="btn btn-primary" id="btn-deposit" style="height: 36px; font-size: 13px;">Aportar</button>
      </div>
    </div>
    
    ${inv.goal_amount > 0 && inv.target_date ? (() => {
      const requiredPmt = investmentsService.calculateRequiredMonthlyDeposit(inv);
      if (requiredPmt <= 0) {
         return `<div style="padding: 16px 20px; background: var(--color-income-light); color: var(--color-income); font-size: 13px; font-weight: 500; border-bottom: 1px solid var(--border-color); display: flex; align-items: center; gap: 8px;">
                   <span>🎉</span> Parabéns! Você já atingiu a meta financeira deste cofre.
                 </div>`;
      }
      
      const [y, m] = inv.target_date.split('-');
      const targetStr = `${m}/${y}`;
      return `<div style="padding: 16px 20px; background: var(--color-primary-subtle); color: var(--text-primary); font-size: 13px; border-bottom: 1px solid var(--border-color); display: flex; align-items: center; gap: 12px;">
                <div style="font-size: 20px;">🎯</div>
                <div>
                   <div style="font-weight: 600; margin-bottom: 2px;">Meta para ${targetStr}</div>
                   <div style="color: var(--text-secondary); font-size: 12px;">Para atingir o valor de <b>R$ ${(inv.goal_amount/100).toFixed(2).replace('.', ',')}</b> no prazo, você precisa aportar em média <b style="color:var(--color-primary)">R$ ${(requiredPmt/100).toFixed(2).replace('.', ',')} por mês</b>.</div>
                </div>
              </div>`;
    })() : ''}

    <div style="display: flex; flex: 1; overflow: hidden;">
      <!-- History section -->
      <div style="flex: 1; border-right: 1px solid var(--border-color); overflow-y: auto;">
        ${txns.length === 0 ? `
          <div style="text-align: center; padding: 40px; color: var(--text-tertiary); font-size: 13px;">Nenhuma movimentação neste cofre.</div>
        ` : `
          <ul class="transaction-list" style="padding: 0; margin: 0;">
            ${txns.map(t => {
              const isDeposit = t.type === 'deposit';
              return `
                <li class="transaction-item">
                  <div class="transaction-date" style="text-align:center;">
                    <div class="day">${new Date(t.date).getDate().toString().padStart(2,'0')}</div>
                    <div class="month">${new Date(t.date).toLocaleDateString('pt-BR',{month:'short'}).replace('.','')}</div>
                  </div>
                  <div class="transaction-icon" style="background:${isDeposit ? 'var(--color-income-light)' : 'var(--color-expense-light)'}; color:${isDeposit ? 'var(--color-income)' : 'var(--color-expense)'}">
                    ${isDeposit ? '↓' : '↑'}
                  </div>
                  <div class="transaction-details">
                    <div class="transaction-description">${t.description}</div>
                    <div class="transaction-category">${isDeposit ? 'Aporte' : 'Resgate'}</div>
                  </div>
                  <div class="transaction-amount" style="color: ${isDeposit ? 'var(--color-income)' : 'var(--text-primary)'}; font-weight: bold;">
                    ${isDeposit ? '+' : '-'} R$ ${(t.amount_cents / 100).toFixed(2).replace('.', ',')}
                  </div>
                </li>
              `;
            }).join('')}
          </ul>
        `}
      </div>

      <!-- Projection section (Simple bar chart simulation) -->
      <div style="flex: 1; padding: 20px; background: var(--bg-primary);">
        <div style="font-size: 13px; font-weight: bold; margin-bottom: 20px; color: var(--text-secondary);">Evolução Projetada (Juros Compostos)</div>
        <div style="display: flex; align-items: flex-end; justify-content: space-between; height: 160px; padding-bottom: 10px; border-bottom: 1px solid var(--border-color);">
          ${projections.map(p => {
            const hPct = (p.val / maxProj) * 100;
            return `
              <div style="display: flex; flex-direction: column; align-items: center; width: 40px; gap: 8px;">
                <div style="font-size: 10px; font-weight: bold; color: var(--text-secondary); white-space: nowrap;">${(p.val / 100).toLocaleString('pt-BR', {minimumFractionDigits: 0, maximumFractionDigits: 0})}</div>
                <div style="width: 24px; background: var(--color-primary); height: ${Math.max(4, hPct)}%; border-radius: 4px 4px 0 0; transition: height 0.3s; opacity: ${p.label === 'Hoje' ? '0.6' : '1'};"></div>
              </div>
            `;
          }).join('')}
        </div>
        <div style="display: flex; justify-content: space-between; padding-top: 10px;">
          ${projections.map(p => `
            <div style="font-size: 11px; color: var(--text-tertiary); width: 40px; text-align: center;">${p.label}</div>
          `).join('')}
        </div>
        <div style="margin-top: 24px; font-size: 11px; color: var(--text-tertiary); line-height: 1.5;">
          * A projeção assume que o rendimento de <b>${(inv.rate_value_bps / 100).toFixed(2)}% ${inv.rate_type === 'annual_percent' ? 'a.a.' : 'a.m.'}</b> será mantido constante e não considera novos aportes futuros.
        </div>
      </div>
    </div>
  `;

  // Action events
  document.getElementById('btn-deposit')?.addEventListener('click', () => {
    openTransactionModal(inv, accounts, 'deposit');
  });

  document.getElementById('btn-withdraw')?.addEventListener('click', () => {
    openTransactionModal(inv, accounts, 'withdraw');
  });
}

// ==========================================================
// MODAL: NEW INVESTMENT
// ==========================================================
function openInvestmentModal(institutions) {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay animate-fade-in';
  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title">Novo Cofre / Investimento</h2>
        <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">×</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">Instituição (Opcional)</label>
          <select id="inv-inst" class="form-input">
            <option value="">Nenhuma...</option>
            ${institutions.map(i => `<option value="${i.id}">${i.name}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Nome do Cofre</label>
          <input type="text" id="inv-name" class="form-input" placeholder="Ex: Reserva de Emergência" />
        </div>
        <div class="form-group" style="display:flex; gap:10px;">
          <div style="flex:1;">
            <label class="form-label">Taxa Prevista (%)</label>
            <input type="number" step="0.01" id="inv-rate" class="form-input" placeholder="Ex: 1,00" />
          </div>
          <div style="flex:1;">
            <label class="form-label">Período da Taxa</label>
            <select id="inv-rate-type" class="form-input">
              <option value="monthly_percent">% ao mês</option>
              <option value="annual_percent">% ao ano (CDI)</option>
            </select>
          </div>
        </div>
        
        <div style="margin-top: 16px; padding-top: 16px; border-top: 1px dashed var(--border-color);">
           <div style="font-size: 13px; font-weight: bold; margin-bottom: 12px; color: var(--text-secondary);">🎯 Planejamento da Meta (Opcional)</div>
           <div class="form-group" style="display:flex; gap:10px;">
             <div style="flex:1;">
               <label class="form-label">Valor Alvo (R$)</label>
               <input type="number" step="0.01" id="inv-goal" class="form-input" placeholder="0,00" />
             </div>
             <div style="flex:1;">
               <label class="form-label">Data Limite</label>
               <input type="month" id="inv-target-date" class="form-input" />
             </div>
           </div>
        </div>
        
      </div>
      <div class="modal-footer" style="display:flex; gap: 10px; justify-content:flex-end;">
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
        <button class="btn btn-primary" id="inv-save-btn">Salvar Cofre</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

    document.getElementById('inv-save-btn').addEventListener('click', async () => {
    const inst = document.getElementById('inv-inst').value;
    const name = document.getElementById('inv-name').value;
    const rateStr = document.getElementById('inv-rate').value;
    const rateType = document.getElementById('inv-rate-type').value;
    
    // Novas variáveis
    const goalStr = document.getElementById('inv-goal').value;
    const targetDate = document.getElementById('inv-target-date').value;

    if (!name || !rateStr) {
      return showToast('Preencha os campos obrigatórios (Nome e Taxa)', 'error');
    }

    const rateBps = Math.round(parseFloat(rateStr.replace(',','.')) * 100);
    const goalCents = goalStr ? Math.round(parseFloat(goalStr.replace(',','.')) * 100) : null;

    if (goalCents && goalCents <= 0) return showToast('A meta deve ser maior que zero', 'error');
    if (goalCents && !targetDate) return showToast('Preencha a data limite da meta', 'error');
    if (!goalCents && targetDate) return showToast('Preencha um valor alvo para a meta', 'error');

    await investmentsService.create({
      institution_id: inst ? Number(inst) : null,
      name: name,
      rate_value_bps: rateBps,
      rate_type: rateType,
      current_balance_cents: 0,
      goal_amount: goalCents,
      target_date: targetDate || null
    });

    modal.remove();
    showToast('Cofre criado com sucesso!', 'success');
    document.querySelector(`[data-screen="investments"]`)?.click(); // fake refresh
  });
}

// ==========================================================
// MODAL: DEPOSIT / WITHDRAW
// ==========================================================
function openTransactionModal(inv, accounts, type) {
  const isDeposit = type === 'deposit';
  const modal = document.createElement('div');
  modal.className = 'modal-overlay animate-fade-in';
  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title">${isDeposit ? 'Aporte no Cofre' : 'Resgate do Cofre'}</h2>
        <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">×</button>
      </div>
      <div class="modal-body">
        <div style="font-size:14px; margin-bottom:16px;">
          ${isDeposit ? 'Guardando no cofre' : 'Resgatando dinheiro do cofre'} <b>${inv.name}</b>.
        </div>
        
        <div class="form-group">
          <label class="form-label">Valor (R$)</label>
          <input type="number" step="0.01" id="tx-amount" class="form-input" placeholder="0,00" style="font-size:24px; font-weight:bold; height:50px;" />
          ${!isDeposit ? `<div style="font-size:11px; color:var(--text-tertiary); margin-top:4px;">Saldo disponível: R$ ${(inv.current_balance_cents/100).toFixed(2).replace('.',',')}</div>` : ''}
        </div>

        <div class="form-group">
          <label class="form-label">Data</label>
          <input type="date" id="tx-date" class="form-input" value="${new Date().toISOString().slice(0,10)}" />
        </div>

        <div class="form-group">
          <label class="form-label">${isDeposit ? 'Debitar de qual conta (Origem)?' : 'Depositar em qual conta (Destino)?'}</label>
          <select id="tx-acc" class="form-input">
            <option value="">Não espelhar em conta...</option>
            ${accounts.map(a => `<option value="${a.id}">${a.icon} ${a.name}</option>`).join('')}
          </select>
          <div style="font-size:11px; color:var(--text-tertiary); margin-top:4px;">
            ${isDeposit ? 'Uma despesa será criada automaticamente nesta conta.' : 'Uma receita será criada automaticamente nesta conta.'}
          </div>
        </div>
      </div>
      <div class="modal-footer" style="display:flex; gap: 10px; justify-content:flex-end;">
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
        <button class="btn btn-primary" id="tx-save-btn">Confirmar</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById('tx-save-btn').addEventListener('click', async () => {
    const amtStr = document.getElementById('tx-amount').value;
    const date = document.getElementById('tx-date').value;
    const accStr = document.getElementById('tx-acc').value;

    if (!amtStr || !date) {
      return showToast('Preencha os campos obrigatórios', 'error');
    }

    const amtCents = Math.round(parseFloat(amtStr.replace(',','.')) * 100);
    const accId = accStr ? Number(accStr) : null;
    
    try {
      if (isDeposit) {
        await investmentsService.deposit(inv.id, amtCents, accId, date, 'Aporte Manual');
        showToast('Aporte realizado com sucesso!', 'success');
      } else {
        await investmentsService.withdraw(inv.id, amtCents, accId, date, 'Resgate Manual');
        showToast('Resgate efetuado!', 'success');
      }
      
      modal.remove();
      store.setState('transactionsUpdated', Date.now()); 
      document.querySelector(`[data-screen="investments"]`)?.click(); // fake refresh
    } catch(err) {
      showToast(err.message, 'error');
    }
  });
}
