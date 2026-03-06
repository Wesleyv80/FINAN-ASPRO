/**
 * PLANNING SCREEN
 * Unifies Budget, Credit Cards, and Investments
 */

import {
  budgetsService,
  creditCardsService,
  investmentsService,
  institutionsService,
  categoriesService,
  accountsService,
  debtsService
} from '../services/services.js';
import { store } from '../store/store.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { formatCurrency, formatMonthLabel, getMonthOffset } from '../utils.js';
import { openTransactionModal as openQuickEntryModal } from './quickEntry.js';

export async function renderPlanning(container) {
  const month = store.getState('currentMonth');

  container.innerHTML = `
    <div class="animate-fade-in" style="display:flex; flex-direction:column; height: 100%;">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Planejamento & Patrimônio</h1>
          <p class="screen-subtitle" id="plan-subtitle">Orçamento mensal, Limites e Cofrinhos</p>
        </div>
        <div class="screen-actions" id="plan-header-actions">
          <!-- Renderizado dinamicamente -->
        </div>
      </div>

      <!-- Abas Internas -->
      <div class="sub-tabs">
        <div class="sub-tab active" data-tab="orcamento">Orçamentos</div>
        <div class="sub-tab" data-tab="cartoes">Cartões</div>
        <div class="sub-tab" data-tab="cofrinhos">Cofrinhos (Invest)</div>
        <div class="sub-tab" data-tab="dividas">Dívidas & Empréstimos</div>
      </div>

      <!-- Aba: ORÇAMENTO -->
      <div id="tab-orcamento" class="tab-content active">
        <div class="budget-grid" id="budget-grid"></div>
      </div>

      <!-- Aba: CARTÕES -->
      <div id="tab-cartoes" class="tab-content" style="display:none; flex-direction:column; flex:1;">
        <div style="display: flex; gap: 16px; overflow-x: auto; padding-bottom: 16px; margin-bottom: 16px;" id="cards-list"></div>
        <div id="card-detail-container" style="display:none; flex: 1; flex-direction: column; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; overflow: hidden;"></div>
      </div>

      <!-- Aba: COFRINHOS -->
      <div id="tab-cofrinhos" class="tab-content" style="display:none; flex-direction:column; flex:1;">
        <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; padding: 20px; margin-bottom: 20px;">
          <div style="font-size: 14px; color: var(--text-secondary); margin-bottom: 4px;">Patrimônio Total em Cofres</div>
          <div style="font-size: 32px; font-weight: bold; color: var(--color-primary);" id="inv-total-balance">R$ 0,00</div>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; margin-bottom: 20px;" id="inv-list"></div>
        <div id="inv-detail-container" style="display:none; flex: 1; flex-direction: column; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; overflow: hidden;"></div>
      </div>

      <!-- Aba: DÍVIDAS -->
      <div id="tab-dividas" class="tab-content" style="display:none; flex-direction:column; flex:1;">
        <div style="background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; padding: 20px; margin-bottom: 20px; border-left: 4px solid var(--color-expense);">
          <div style="font-size: 14px; color: var(--text-secondary); margin-bottom: 4px;">Saldo Devedor Total (Passivos)</div>
          <div style="font-size: 32px; font-weight: bold; color: var(--color-expense);" id="debts-total-balance">R$ 0,00</div>
        </div>
        <div style="display: flex; gap: 16px; overflow-x: auto; padding-bottom: 16px; margin-bottom: 16px;" id="debts-list"></div>
        <div id="debts-detail-container" style="display:none; flex: 1; flex-direction: column; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; overflow: hidden;"></div>
      </div>
    </div>
  `;

  // Carrega tudo
  async function loadAll() {
    await loadBudgetTab();
    await loadCreditCardsTab();
    await loadInvestmentsTab();
    await loadDebtsTab();
  }

  await loadAll();
  store.subscribe('transactionsUpdated', loadAll);

  // === LÓGICA DE ABAS E HEADER ===
  const headerActions = document.getElementById('plan-header-actions');
  
  function setupHeaderForTab(tabId) {
    if (tabId === 'orcamento') {
      const m = store.getState('currentMonth');
      headerActions.innerHTML = `
        <div class="month-nav">
          <button class="month-nav-btn" id="bud-prev"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg></button>
          <span class="month-nav-label" id="bud-month-label">${formatMonthLabel(m)}</span>
          <button class="month-nav-btn" id="bud-next"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg></button>
        </div>
        <button class="btn btn-primary" id="new-budget-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Novo Orçamento
        </button>
      `;
      document.getElementById('bud-prev').onclick = () => {
        store.setState('currentMonth', getMonthOffset(store.getState('currentMonth'), -1));
        document.getElementById('bud-month-label').textContent = formatMonthLabel(store.getState('currentMonth'));
        loadBudgetTab();
      };
      document.getElementById('bud-next').onclick = () => {
        store.setState('currentMonth', getMonthOffset(store.getState('currentMonth'), 1));
        document.getElementById('bud-month-label').textContent = formatMonthLabel(store.getState('currentMonth'));
        loadBudgetTab();
      };
      document.getElementById('new-budget-btn').onclick = () => openBudgetModal(store.getState('currentMonth'), loadBudgetTab);
    } 
    else if (tabId === 'cartoes') {
      headerActions.innerHTML = `
        <button class="btn btn-primary" id="btn-new-card">+ Novo Cartão</button>
      `;
      document.getElementById('btn-new-card').onclick = async () => {
        const insts = await institutionsService.getAll();
        openCardModal(insts, loadCreditCardsTab);
      };
    } 
    else if (tabId === 'cofrinhos') {
      headerActions.innerHTML = `
        <button class="btn btn-primary" id="btn-new-investment">+ Novo Cofre</button>
      `;
      document.getElementById('btn-new-investment').onclick = async () => {
        const insts = await institutionsService.getAll();
        openInvestmentModal(insts, loadInvestmentsTab);
      };
    } 
    else if (tabId === 'dividas') {
      headerActions.innerHTML = `
        <button class="btn btn-primary" id="btn-new-debt">+ Nova Dívida</button>
      `;
      document.getElementById('btn-new-debt').onclick = async () => {
        const insts = await institutionsService.getAll();
        openDebtModal(insts, loadDebtsTab);
      };
    }
  }

  setupHeaderForTab('orcamento');

  container.querySelectorAll('.sub-tab').forEach(tab => {
    tab.onclick = () => {
      container.querySelectorAll('.sub-tab').forEach(t => t.classList.remove('active'));
      // Nas sections customizadas como display:flex, precisamos tirar e colocar display inline style
      document.getElementById('tab-orcamento').style.display = 'none';
      document.getElementById('tab-cartoes').style.display = 'none';
      document.getElementById('tab-cofrinhos').style.display = 'none';
      document.getElementById('tab-dividas').style.display = 'none';
      
      tab.classList.add('active');
      const tabId = tab.dataset.tab;
      
      const target = document.getElementById(`tab-${tabId}`);
      if(tabId === 'cartoes' || tabId === 'cofrinhos' || tabId === 'dividas') {
        target.style.display = 'flex';
      } else {
        target.style.display = 'block';
      }
      
      setupHeaderForTab(tabId);
    };
  });
}

// ============================================================================
// ORÇAMENTOS
// ============================================================================
async function loadBudgetTab() {
  const m = store.getState('currentMonth');
  const progress = await budgetsService.getBudgetProgress(m);
  const grid = document.getElementById('budget-grid');
  if (!grid) return;

  if (progress.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <div class="empty-state-icon">📊</div>
        <div class="empty-state-title">Nenhum orçamento definido</div>
        <div class="empty-state-text">Defina limites de gastos por categoria para acompanhar seu progresso.</div>
      </div>
    `;
    return;
  }

  grid.innerHTML = progress.map(b => `
    <div class="budget-item">
      <div class="budget-item-header">
        <div style="font-size:24px">${b.category?.emoji || '📦'}</div>
        <div style="flex:1">
          <div class="card-title">${b.category?.name || 'Sem categoria'}</div>
          <div class="badge badge-${b.status === 'danger' ? 'expense' : b.status === 'warning' ? 'warning' : 'income'}">
            ${b.status === 'danger' ? '🔴 Estourado' : b.status === 'warning' ? '⚠️ Atenção' : '✅ Ok'}
          </div>
        </div>
        <button class="btn btn-secondary btn-icon delete-budget-btn" data-id="${b.id}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
        </button>
      </div>
      <div class="budget-amounts">
        <span>${formatCurrency(b.spent)} gastos</span>
        <span style="font-weight:700;">Meta: ${formatCurrency(b.amount)}</span>
      </div>
      <div class="progress-bar-wrapper">
        <div class="progress-bar-track">
          <div class="progress-bar-fill ${b.status}" style="width:${b.percentage}%"></div>
        </div>
        <div style="font-size:13px;color:var(--text-secondary);text-align:right">${b.percentage.toFixed(0)}%</div>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.delete-budget-btn').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Excluir este orçamento?')) return;
      const rawId = btn.dataset.id;
      const validId = isNaN(Number(rawId)) ? rawId : Number(rawId);
      await budgetsService.delete(validId);
      showToast('Orçamento excluído', 'warning');
      loadBudgetTab();
    };
  });
}

function openBudgetModal(month, onSave) {
  const html = `
    <div class="modal-header">
      <h2 class="modal-title">Novo Orçamento</h2>
      <button class="close-btn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label class="form-label">Categoria</label>
        <select id="bud-cat" class="form-input form-select"></select>
      </div>
      <div class="form-group">
        <label class="form-label">Limite (R$)</label>
        <input type="number" id="bud-amount" class="form-input" placeholder="500,00" step="0.01" min="0" />
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" style="margin-left:auto" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="bud-save-btn">Salvar</button>
    </div>
  `;
  openModal(html);

  categoriesService.getAll().then(cats => {
    const expense = cats.filter(c => c.type === 'expense');
    document.getElementById('bud-cat').innerHTML = expense.map(c => `<option value="${c.id}">${c.emoji} ${c.name}</option>`).join('');
  });

  document.getElementById('bud-save-btn').onclick = async () => {
    const catId = Number(document.getElementById('bud-cat').value);
    const amount = parseFloat(document.getElementById('bud-amount').value);
    if (!amount || amount <= 0) { showToast('Informe o limite', 'error'); return; }
    await budgetsService.create({ category_id: catId, amount, month });
    closeModal();
    showToast('Orçamento salvo!', 'success');
    onSave?.();
  };
}

// ============================================================================
// CARTÕES
// ============================================================================
let _catMapCache = null;
let _accMapCache = null;
let _instMapCache = null;

async function loadCreditCardsTab() {
  const listEl = document.getElementById('cards-list');
  if (!listEl) return;

  const [cards, institutions, categories, accounts] = await Promise.all([
    creditCardsService.getAllCards(),
    institutionsService.getAll(),
    categoriesService.getAll(),
    accountsService.getAll()
  ]);

  _instMapCache = institutions;
  _catMapCache = {}; categories.forEach(c => _catMapCache[c.id]=c);
  _accMapCache = {}; accounts.forEach(a => _accMapCache[a.id]=a);
  const instMapObj = {}; institutions.forEach(i => instMapObj[i.id]=i);

  const cardsWithDetails = await Promise.all(cards.map(async (c) => {
    const availableCents = await creditCardsService.calculateAvailable(c.id);
    const statements = await creditCardsService.getCardStatements(c.id);
    let currentStatement = statements.find(s => s.status !== 'paid');
    return { ...c, institution: instMapObj[c.institution_id], available_cents: availableCents, current_statement: currentStatement };
  }));

  if (cardsWithDetails.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state" style="flex:1;">
        <div class="empty-state-icon">💳</div>
        <div class="empty-state-title">Nenhum cartão cadastrado</div>
        <div class="empty-state-text">Adicione seu primeiro cartão de crédito para gerenciar faturas.</div>
      </div>
    `;
    document.getElementById('card-detail-container').style.display = 'none';
    return;
  }

  listEl.innerHTML = cardsWithDetails.map(c => `
    <div class="card-item" style="min-width: 280px; flex-shrink: 0; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; padding: 16px; cursor: pointer; transition: transform 0.2s;" data-id="${c.id}">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px;">
        <div style="display: flex; align-items: center; gap: 10px;">
          ${c.institution?.logo_key ? `
            <img src="assets/institutions/${c.institution.logo_key}.jpg" onerror="this.src='assets/institutions/${c.institution.logo_key}.png'; this.onerror=null;" alt="${c.institution.name}" style="width: 32px; height: 32px; border-radius: 6px; object-fit: cover; border: 1px solid var(--border-color);" />
          ` : `
            <div style="width: 32px; height: 32px; border-radius: 6px; background: var(--color-primary-subtle); display:flex; align-items:center; justify-content:center; color: var(--color-primary); font-weight:bold;">C</div>
          `}
          <div style="font-weight: 600; font-size: 15px;">${c.name}</div>
        </div>
        <div style="font-size: 12px; color: var(--text-tertiary);">Final ${c.last4 || '****'}</div>
      </div>
      
      <div style="margin-bottom: 12px;">
        <div style="font-size: 12px; color: var(--text-secondary);">Fatura Atual</div>
        <div style="font-size: 20px; font-weight: bold; color: ${c.current_statement && c.current_statement.status === 'open' ? 'var(--color-expense)' : 'var(--text-primary)'};">
          R$ ${(((c.current_statement?.total_cents || 0) - (c.current_statement?.paid_cents || 0)) / 100).toFixed(2).replace('.', ',')}
        </div>
      </div>

      <div>
        <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px;">
          <span style="color: var(--text-secondary);">Limite Disponível</span>
          <span style="font-weight: 600; color: var(--color-income);">R$ ${(c.available_cents / 100).toFixed(2).replace('.', ',')}</span>
        </div>
        <div style="width: 100%; height: 6px; background: var(--border-color); border-radius: 3px; overflow: hidden;">
          <div style="width: ${c.limit_cents > 0 ? Math.min(100, (c.limit_cents - c.available_cents) / c.limit_cents * 100) : 0}%; height: 100%; background: var(--color-primary);"></div>
        </div>
      </div>
    </div>
  `).join('');

  listEl.querySelectorAll('.card-item').forEach(item => {
    item.addEventListener('click', async () => {
      document.querySelectorAll('.card-item').forEach(i => i.style.borderColor = 'var(--border-color)');
      item.style.borderColor = 'var(--color-primary)';
      const cardId = Number(item.dataset.id);
      await loadCardDetails(cardId);
    });
  });

  const firstCard = document.querySelector('.card-item');
  if (firstCard) firstCard.click();
}

async function loadCardDetails(cardId) {
  const container = document.getElementById('card-detail-container');
  container.style.display = 'flex';
  container.innerHTML = `<div class="loading-spinner" style="margin: 40px auto;"></div>`;

  const card = await creditCardsService.getCardById(cardId);
  const statements = await creditCardsService.getCardStatements(cardId);
  
  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  let selectedMonth = statements.length > 0 ? statements[0].month : currentMonthStr;

  const renderDetails = async (month) => {
    selectedMonth = month;
    const stmt = await creditCardsService.getOrCreateStatement(cardId, month);
    const purchases = await creditCardsService.getPurchasesByStatement(cardId, month);
    
    const stmtTotal = stmt.total_cents / 100;
    const stmtPaid = stmt.paid_cents / 100;
    const isPaid = stmt.status === 'paid';

    container.innerHTML = `
      <div style="padding: 16px 20px; border-bottom: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; background: var(--bg-secondary);">
        <div>
          <div style="font-weight: bold; font-size: 16px;">Detalhes da Fatura</div>
          <div style="font-size: 12px; color: var(--text-secondary);">${card.name} • Vence dia ${card.due_day}</div>
        </div>
        <div style="display:flex; gap: 8px;">
          <input type="month" id="statement-month-picker" value="${month}" class="form-input" style="width: auto; height: 36px; font-size: 13px; padding: 0 10px;" />
          <button class="btn btn-secondary" id="btn-pay-stmt" ${isPaid || stmtTotal <= stmtPaid ? 'disabled' : ''} style="height: 36px; font-size: 13px;">Pagar Fatura</button>
          <button class="btn btn-primary" id="btn-new-purchase" style="height: 36px; font-size: 13px;">+ Comprar</button>
        </div>
      </div>
      <div style="padding: 20px; display: flex; gap: 40px; border-bottom: 1px solid var(--border-color);">
        <div>
          <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">Total da Fatura</div>
          <div style="font-size: 24px; font-weight: bold; color: ${isPaid ? 'var(--color-income)' : 'var(--text-primary)'};">R$ ${stmtTotal.toFixed(2).replace('.', ',')}</div>
        </div>
        <div>
          <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">Status</div>
          <div style="display:inline-block; padding: 4px 10px; border-radius: 12px; font-size: 11px; font-weight: 600; 
            background: ${isPaid ? 'var(--color-income-light)' : 'var(--color-expense-light)'};
            color: ${isPaid ? 'var(--color-income)' : 'var(--color-expense)'};">
            ${isPaid ? 'PAGA' : 'ABERTA'}
          </div>
        </div>
      </div>
      <div style="flex: 1; overflow-y: auto; padding: 0;">
        ${purchases.length === 0 ? `
          <div style="text-align: center; padding: 40px; color: var(--text-tertiary); font-size: 13px;">Nenhuma compra nesta fatura.</div>
        ` : `
          <ul class="transaction-list" style="padding: 0; margin: 0;">
            ${purchases.map(p => {
              const cat = _catMapCache[p.category_id] || { name: 'Sem categoria', emoji: '🛍️', color: '#ccc' };
              const dateObj = new Date(p.date);
              const dayStr = String(dateObj.getDate()).padStart(2, '0');
              const monStr = dateObj.toLocaleDateString('pt-BR', {month:'short'}).replace('.','');
              
              return `
              <li class="transaction-item" data-id="${p.purchase_group_id}">
                <div class="transaction-date" style="text-align:center;">
                  <div class="day">${dayStr}</div>
                  <div class="month">${monStr}</div>
                </div>
                <div class="transaction-icon" style="background:${cat.color}20; color:${cat.color}">
                  ${cat.emoji}
                </div>
                <div class="transaction-details">
                  <div class="transaction-description">${p.description}</div>
                  <div class="transaction-category">${cat.name} ${p.installment_total > 1 ? `• Parcela ${p.installment_number}/${p.installment_total}` : '• À vista'}</div>
                </div>
                <div class="transaction-amount" style="color: var(--text-primary);">
                  R$ ${(p.amount_cents / 100).toFixed(2).replace('.', ',')}
                </div>
                <div class="txn-actions">
                  <button class="txn-delete-btn" data-group="${p.purchase_group_id}" title="Excluir">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                  </button>
                </div>
              </li>
            `}).join('')}
          </ul>
        `}
      </div>
    `;

    document.getElementById('statement-month-picker')?.addEventListener('change', (e) => {
      renderDetails(e.target.value);
    });

    document.getElementById('btn-new-purchase')?.addEventListener('click', () => {
      openPurchaseModal(card, _catMapCache, _instMapCache, selectedMonth);
    });

    document.getElementById('btn-pay-stmt')?.addEventListener('click', () => {
      openPayStatementModal(card, stmt, _accMapCache);
    });

    document.querySelectorAll('.txn-delete-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (confirm('Tem certeza que deseja excluir esta compra? (Se for parcelada, exclui todas as parcelas)')) {
          await creditCardsService.deletePurchaseGroup(btn.dataset.group);
          showToast('Compra excluída.', 'success');
          renderDetails(selectedMonth);
          // Atualiza cards no topo
          loadCreditCardsTab();
        }
      });
    });
  };

  await renderDetails(selectedMonth);
}

export function openCardModal(institutions, onSave) {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay animate-fade-in';
  modal.style.zIndex = '1050';
  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title">Novo Cartão de Crédito</h2>
        <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">×</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">Instituição (Banco)</label>
          <select id="cc-inst" class="form-input">
            <option value="">Selecione...</option>
            ${institutions.map(i => `<option value="${i.id}">${i.name}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Nome do Cartão (Apelido)</label>
          <input type="text" id="cc-name" class="form-input" placeholder="Ex: Nu principal" />
        </div>
        <div class="form-group" style="display:flex; gap:10px;">
          <div style="flex:1;">
            <label class="form-label">Final do Cartão</label>
            <input type="text" id="cc-last4" class="form-input" placeholder="Ex: 1234" maxlength="4" />
          </div>
          <div style="flex:1;">
            <label class="form-label">Limite Total (R$)</label>
            <input type="number" step="0.01" id="cc-limit" class="form-input" placeholder="0,00" />
          </div>
        </div>
        <div class="form-group" style="display:flex; gap:10px;">
          <div style="flex:1;">
            <label class="form-label">Dia de Fechamento</label>
            <input type="number" id="cc-close" class="form-input" placeholder="Ex: 25" min="1" max="31" />
          </div>
          <div style="flex:1;">
            <label class="form-label">Dia de Vencimento</label>
            <input type="number" id="cc-due" class="form-input" placeholder="Ex: 1" min="1" max="31" />
          </div>
        </div>
      </div>
      <div class="modal-footer" style="display:flex; gap: 10px; justify-content:flex-end;">
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
        <button class="btn btn-primary" id="cc-save-btn">Salvar Cartão</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  // ... events ...
  document.getElementById('cc-inst').addEventListener('change', (e) => {
    const nameEl = document.getElementById('cc-name');
    if (!nameEl.value) nameEl.value = e.target.options[e.target.selectedIndex].text;
  });

  document.getElementById('cc-save-btn').addEventListener('click', async () => {
    const inst = document.getElementById('cc-inst').value;
    const name = document.getElementById('cc-name').value;
    const limit = document.getElementById('cc-limit').value;
    const close = document.getElementById('cc-close').value;
    const due = document.getElementById('cc-due').value;

    if (!inst || !name || !limit || !close || !due) {
      return showToast('Preencha os campos obrigatórios', 'error');
    }

    await creditCardsService.createCard({
      institution_id: Number(inst), name,
      last4: document.getElementById('cc-last4').value,
      limit_cents: Math.round(parseFloat(limit.replace(',','.')) * 100),
      close_day: Number(close), due_day: Number(due), is_active: 1
    });

    modal.remove();
    showToast('Cartão adicionado!', 'success');
    onSave?.();
  });
}

function openPurchaseModal(card, catMap, institutions, prefillMonth) {
  // uses quickEntry logic if possible, or same logic from creditCards.js
  const modal = document.createElement('div');
  modal.className = 'modal-overlay animate-fade-in';
  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title">Compra no Crédito</h2>
        <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">×</button>
      </div>
      <div class="modal-body">
        <div style="font-size:12px; color:var(--text-secondary); margin-bottom:16px;">Cartão: <b>${card.name}</b></div>
        
        <div class="form-group">
          <label class="form-label">Valor da Compra (R$)</label>
          <input type="number" step="0.01" id="p-amount" class="form-input" placeholder="0,00" style="font-size:24px; font-weight:bold; height:50px;" />
        </div>
        <div class="form-group">
          <label class="form-label">Descrição</label>
          <input type="text" id="p-desc" class="form-input" placeholder="Ex: Mercado Livre" />
        </div>
        <div class="form-group" style="display:flex; gap:10px;">
          <div style="flex:1;">
            <label class="form-label">Categoria</label>
            <select id="p-cat" class="form-input">
              <optgroup label="Despesas">
              ${Object.values(catMap).filter(c=>c.type==='expense').map(c => `<option value="${c.id}">${c.emoji} ${c.name}</option>`).join('')}
              </optgroup>
            </select>
          </div>
          <div style="flex:1;">
            <label class="form-label">Data</label>
            <input type="date" id="p-date" class="form-input" value="${new Date().toISOString().slice(0,10)}" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Parcelas</label>
          <select id="p-install" class="form-input">
            <option value="1">1x (À vista)</option>
            ${[2,3,4,5,6,10,12,24].map(n => `<option value="${n}">${n}x</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="modal-footer" style="display:flex; gap: 10px; justify-content:flex-end;">
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
        <button class="btn btn-primary" id="p-save-btn">Lançar Compra</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById('p-save-btn').addEventListener('click', async () => {
    const amt = document.getElementById('p-amount').value;
    const desc = document.getElementById('p-desc').value;
    const cat = document.getElementById('p-cat').value;
    const date = document.getElementById('p-date').value;
    const install = document.getElementById('p-install').value;

    if (!amt || !desc || !cat || !date) return showToast('Preencha os campos obrigatórios', 'error');

    await creditCardsService.addPurchase({
      credit_card_id: card.id,
      amount_cents: Math.round(parseFloat(amt.replace(',','.')) * 100),
      description: desc,
      category_id: Number(cat),
      date,
      installments: Number(install)
    });

    modal.remove();
    showToast('Compra adicionada com sucesso!', 'success');
    store.setState('transactionsUpdated', Date.now()); 
  });
}

function openPayStatementModal(card, statement, accMap) {
  const diffCents = (statement.total_cents || 0) - (statement.paid_cents || 0);
  if (diffCents <= 0) return showToast('Esta fatura já está paga.', 'info');

  const modal = document.createElement('div');
  modal.className = 'modal-overlay animate-fade-in';
  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title">Pagar Fatura</h2>
        <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">×</button>
      </div>
      <div class="modal-body">
        <div style="font-size:14px; margin-bottom:16px;">
          Pagamento da fatura <b>${statement.month}</b> do cartão <b>${card.name}</b>.
        </div>
        <div class="form-group">
          <label class="form-label">Valor a pagar (R$)</label>
          <input type="number" step="0.01" id="pay-amount" class="form-input" value="${(diffCents/100).toFixed(2)}" style="font-size:20px; font-weight:bold; height:46px;" />
        </div>
        <div class="form-group">
          <label class="form-label">Data do Pagamento</label>
          <input type="date" id="pay-date" class="form-input" value="${new Date().toISOString().slice(0,10)}" />
        </div>
        <div class="form-group">
          <label class="form-label">Debitar de qual conta?</label>
          <select id="pay-acc" class="form-input">
            <option value="">Selecione a conta...</option>
            ${Object.values(accMap).map(a => `<option value="${a.id}">${a.icon} ${a.name}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="modal-footer" style="display:flex; gap: 10px; justify-content:flex-end;">
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
        <button class="btn btn-primary" id="pay-save-btn">Confirmar Pagamento</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById('pay-save-btn').addEventListener('click', async () => {
    const amt = document.getElementById('pay-amount').value;
    const date = document.getElementById('pay-date').value;
    const acc = document.getElementById('pay-acc').value;

    if (!amt || !date || !acc) return showToast('Preencha todos os campos', 'error');

    const amtCents = Math.round(parseFloat(amt.replace(',','.')) * 100);
    await creditCardsService.payStatement(card.id, statement.month, Number(acc), amtCents, date);
    modal.remove();
    showToast('Fatura paga com sucesso!', 'success');
    store.setState('transactionsUpdated', Date.now()); 
  });
}

// ============================================================================
// COFRINHOS (Investimentos)
// ============================================================================
async function loadInvestmentsTab() {
  const [investments, institutions, accounts] = await Promise.all([
    investmentsService.getAll(),
    institutionsService.getAll(),
    accountsService.getAll()
  ]);

  const instMap = {};
  institutions.forEach(i => instMap[i.id] = i);

  const investmentsWithDetails = investments.map(inv => ({
    ...inv,
    institution: instMap[inv.institution_id],
    projected_12m: investmentsService.project(inv, 12)
  }));

  const totalBalance = investments.reduce((sum, inv) => sum + inv.current_balance_cents, 0);
  const elTotal = document.getElementById('inv-total-balance');
  if(elTotal) elTotal.textContent = `R$ ${(totalBalance / 100).toFixed(2).replace('.', ',')}`;

  const listEl = document.getElementById('inv-list');
  if (!listEl) return;

  if (investmentsWithDetails.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <div class="empty-state-icon">💰</div>
        <div class="empty-state-title">Nenhum cofre criado</div>
        <div class="empty-state-text">Crie um cofrinho para guardar dinheiro com objetivo e taxa de rendimento.</div>
      </div>
    `;
    document.getElementById('inv-detail-container').style.display = 'none';
    return;
  }

  listEl.innerHTML = investmentsWithDetails.map(inv => `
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
  `).join('');

  listEl.querySelectorAll('.inv-item').forEach(item => {
    item.addEventListener('click', async () => {
      document.querySelectorAll('.inv-item').forEach(i => i.style.borderColor = 'var(--border-color)');
      item.style.borderColor = 'var(--color-primary)';
      const invId = Number(item.dataset.id);
      await loadInvestmentDetails(invId, accounts);
    });
  });

  const firstInv = document.querySelector('.inv-item');
  if (firstInv) firstInv.click();
}

// ============================================================================
// DÍVIDAS
// ============================================================================
async function loadDebtsTab() {
  const [debts, institutions, accounts] = await Promise.all([
    debtsService.getAll(),
    institutionsService.getAll(),
    accountsService.getAll()
  ]);

  const instMap = {};
  institutions.forEach(i => instMap[i.id] = i);

  const debtsWithDetails = await Promise.all(debts.map(async (d) => {
    const installments = await debtsService.getInstallmentsByDebt(d.id);
    const pending = installments.filter(i => i.status === 'pending');
    const remainingCents = pending.reduce((s, i) => s + (i.amount_cents - (i.paid_amount_cents || 0)), 0);
    return {
      ...d,
      institution: instMap[d.institution_id],
      installments,
      remaining_cents: remainingCents
    };
  }));

  const totalCents = debtsWithDetails.reduce((s, d) => s + d.remaining_cents, 0);
  const elTotal = document.getElementById('debts-total-balance');
  if (elTotal) elTotal.textContent = formatCurrency(totalCents / 100);

  const listEl = document.getElementById('debts-list');
  if (!listEl) return;

  if (debtsWithDetails.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state" style="flex: 1;">
        <div class="empty-state-icon">📋</div>
        <div class="empty-state-title">Nenhuma dívida cadastrada</div>
        <div class="empty-state-text">Registre empréstimos e financiamentos para acompanhar parcelas.</div>
      </div>
    `;
    document.getElementById('debts-detail-container').style.display = 'none';
    return;
  }

  listEl.innerHTML = debtsWithDetails.map(d => `
    <div class="debt-item" style="min-width: 280px; flex-shrink: 0; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; padding: 16px; cursor: pointer; transition: transform 0.2s;" data-id="${d.id}">
      <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
        ${d.institution?.logo_key ? `
          <img src="assets/institutions/${d.institution.logo_key}.jpg" onerror="this.src='assets/institutions/${d.institution.logo_key}.png'; this.onerror=null;" alt="${d.institution.name}" style="width: 32px; height: 32px; border-radius: 6px; object-fit: cover; border: 1px solid var(--border-color);" />
        ` : `
          <div style="width: 32px; height: 32px; border-radius: 6px; background: var(--color-expense); display:flex; align-items:center; justify-content:center; color: white; font-weight:bold;">$</div>
        `}
        <div style="font-weight: 600; font-size: 15px;">${d.name}</div>
      </div>
      <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">Saldo Devedor</div>
      <div style="font-size: 24px; font-weight: bold; color: var(--color-expense);">
        ${formatCurrency(d.remaining_cents / 100)}
      </div>
      <div style="font-size: 12px; color: var(--text-tertiary); margin-top: 8px;">
        ${d.installments.filter(i => i.status === 'pending').length} parcela(s) pendente(s)
      </div>
    </div>
  `).join('');

  listEl.querySelectorAll('.debt-item').forEach(item => {
    item.addEventListener('click', async () => {
      document.querySelectorAll('.debt-item').forEach(i => i.style.borderColor = 'var(--border-color)');
      item.style.borderColor = 'var(--color-primary)';
      const debtId = Number(item.dataset.id);
      await loadDebtDetails(debtId, accounts);
    });
  });

  const firstDebt = document.querySelector('.debt-item');
  if (firstDebt) firstDebt.click();
}

async function loadDebtDetails(debtId, accounts) {
  const container = document.getElementById('debts-detail-container');
  container.style.display = 'flex';
  container.innerHTML = `<div class="loading-spinner" style="margin: 40px auto;"></div>`;

  const debt = await debtsService.getById(debtId);
  const installments = await debtsService.getInstallmentsByDebt(debtId);

  container.innerHTML = `
    <div style="padding: 16px 20px; border-bottom: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; background: var(--bg-secondary);">
      <div>
        <div style="font-weight: bold; font-size: 16px;">${debt.name}</div>
        <div style="font-size: 12px; color: var(--text-secondary);">Parcelas</div>
      </div>
    </div>
    <div style="flex: 1; overflow-y: auto; padding: 16px;">
      ${installments.length === 0 ? `
        <div style="text-align: center; padding: 40px; color: var(--text-tertiary); font-size: 13px;">Nenhuma parcela.</div>
      ` : `
        <ul class="transaction-list" style="padding: 0; margin: 0;">
          ${installments.map(inst => {
            const isPaid = inst.status === 'paid';
            return `
              <li class="transaction-item" style="display: flex; align-items: center; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid var(--border-color);">
                <div>
                  <div style="font-weight: 500;">Parcela ${inst.installment_number}/${inst.total_installments}</div>
                  <div style="font-size: 12px; color: var(--text-secondary);">Vence: ${new Date(inst.due_date).toLocaleDateString('pt-BR')}</div>
                </div>
                <div style="display: flex; align-items: center; gap: 12px;">
                  <span style="font-weight: bold; color: ${isPaid ? 'var(--text-tertiary)' : 'var(--color-expense)'};">
                    ${formatCurrency(inst.amount_cents / 100)}
                  </span>
                  ${isPaid ? `
                    <span style="font-size: 11px; background: var(--color-income); color: white; padding: 2px 8px; border-radius: 10px;">Pago</span>
                  ` : `
                    <button class="btn btn-primary btn-sm pay-inst-btn" data-id="${inst.id}" style="padding: 6px 12px; font-size: 12px;">Pagar</button>
                  `}
                </div>
              </li>
            `;
          }).join('')}
        </ul>
      `}
    </div>
  `;

  container.querySelectorAll('.pay-inst-btn').forEach(btn => {
    btn.addEventListener('click', () => openPayInstallmentModal(Number(btn.dataset.id), debt, accounts, loadDebtsTab));
  });
}

function openDebtModal(institutions, onSave) {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay animate-fade-in';
  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title">Nova Dívida / Empréstimo</h2>
        <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">×</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">Instituição (Opcional)</label>
          <select id="debt-inst" class="form-input">
            <option value="">Nenhuma...</option>
            ${institutions.map(i => `<option value="${i.id}">${i.name}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Nome da Dívida</label>
          <input type="text" id="debt-name" class="form-input" placeholder="Ex: Financiamento Carro" />
        </div>
        <div class="form-group">
          <label class="form-label">Valor Total (R$)</label>
          <input type="number" step="0.01" id="debt-total" class="form-input" placeholder="0,00" />
        </div>
        <div class="form-row" style="display: flex; gap: 16px;">
          <div class="form-group" style="flex: 1;">
            <label class="form-label">Nº de Parcelas</label>
            <input type="number" id="debt-installments" class="form-input" placeholder="12" min="1" />
          </div>
          <div class="form-group" style="flex: 1;">
            <label class="form-label">Data da 1ª Parcela</label>
            <input type="date" id="debt-start" class="form-input" value="${new Date().toISOString().slice(0, 10)}" />
          </div>
        </div>
      </div>
      <div class="modal-footer" style="display: flex; gap: 10px; justify-content: flex-end;">
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
        <button class="btn btn-primary" id="debt-save-btn">Salvar Dívida</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById('debt-save-btn').addEventListener('click', async () => {
    const inst = document.getElementById('debt-inst').value;
    const name = document.getElementById('debt-name').value.trim();
    const totalStr = document.getElementById('debt-total').value;
    const installments = parseInt(document.getElementById('debt-installments').value, 10);
    const startDate = document.getElementById('debt-start').value;

    if (!name || !totalStr || !installments || !startDate) {
      showToast('Preencha todos os campos obrigatórios', 'error');
      return;
    }
    const totalCents = Math.round(parseFloat(totalStr.replace(',', '.')) * 100);
    if (totalCents <= 0) {
      showToast('Valor total deve ser maior que zero', 'error');
      return;
    }

    await debtsService.create({
      name,
      institution_id: inst ? Number(inst) : null,
      total_amount_cents: totalCents,
      installments,
      start_date: startDate
    });

    modal.remove();
    showToast('Dívida cadastrada com sucesso!', 'success');
    onSave?.();
  });
}

function openPayInstallmentModal(installmentId, debt, accounts, onSave) {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay animate-fade-in';
  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title">Pagar Parcela</h2>
        <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">×</button>
      </div>
      <div class="modal-body">
        <div style="font-size: 14px; margin-bottom: 16px;">
          Pagar parcela de <b>${debt.name}</b>.
        </div>
        <div class="form-group">
          <label class="form-label">Conta de Débito</label>
          <select id="pay-acc" class="form-input">
            <option value="">Selecione...</option>
            ${accounts.map(a => `<option value="${a.id}">${a.icon || '🏦'} ${a.name}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="modal-footer" style="display: flex; gap: 10px; justify-content: flex-end;">
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
        <button class="btn btn-primary" id="pay-confirm-btn">Confirmar Pagamento</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById('pay-confirm-btn').addEventListener('click', async () => {
    const accStr = document.getElementById('pay-acc').value;
    if (!accStr) {
      showToast('Selecione a conta de débito', 'error');
      return;
    }
    const accId = Number(accStr);
    const inst = (await debtsService.getInstallmentsByDebt(debt.id)).find(i => i.id === installmentId);
    if (!inst) return;

    const payDate = new Date().toISOString().slice(0, 10);
    await debtsService.payInstallment(installmentId, payDate, inst.amount_cents, accId);

    modal.remove();
    showToast('Parcela paga!', 'success');
    store.setState('transactionsUpdated', Date.now());
    onSave?.();
  });
}

async function loadInvestmentDetails(invId, accounts) {
  const container = document.getElementById('inv-detail-container');
  container.style.display = 'flex';
  container.innerHTML = `<div class="loading-spinner" style="margin: 40px auto;"></div>`;

  const inv = await investmentsService.getById(invId);
  const txns = await investmentsService.getTransactions(invId);

  const projections = [
    { label: 'Hoje', val: investmentsService.project(inv, 0) },
    { label: '3m', val: investmentsService.project(inv, 3) },
    { label: '6m', val: investmentsService.project(inv, 6) },
    { label: '1 Ano', val: investmentsService.project(inv, 12) },
    { label: '2 Anos', val: investmentsService.project(inv, 24) },
  ];
  const maxProj = Math.max(...projections.map(p => p.val), 1);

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
    <div style="display: flex; flex: 1; overflow: hidden; min-height: 250px;">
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
      <div style="flex: 1; padding: 20px; background: var(--bg-primary);">
        <div style="font-size: 13px; font-weight: bold; margin-bottom: 20px; color: var(--text-secondary);">Evolução Projetada (Juros Compostos)</div>
        <div style="display: flex; align-items: flex-end; justify-content: space-between; height: 160px; padding-bottom: 10px; border-bottom: 1px solid var(--border-color);">
          ${projections.map(p => `
            <div style="display: flex; flex-direction: column; align-items: center; width: 40px; gap: 8px;">
              <div style="font-size: 10px; font-weight: bold; color: var(--text-secondary); white-space: nowrap;">${(p.val / 100).toLocaleString('pt-BR', {minimumFractionDigits: 0, maximumFractionDigits: 0})}</div>
              <div style="width: 24px; background: var(--color-primary); height: ${Math.max(4, (p.val / maxProj) * 100)}%; border-radius: 4px 4px 0 0; transition: height 0.3s; opacity: ${p.label === 'Hoje' ? '0.6' : '1'};"></div>
            </div>
          `).join('')}
        </div>
        <div style="display: flex; justify-content: space-between; padding-top: 10px;">
          ${projections.map(p => `<div style="font-size: 11px; color: var(--text-tertiary); width: 40px; text-align: center;">${p.label}</div>`).join('')}
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-deposit')?.addEventListener('click', () => {
    openInvTransactionModal(inv, accounts, 'deposit');
  });
  document.getElementById('btn-withdraw')?.addEventListener('click', () => {
    openInvTransactionModal(inv, accounts, 'withdraw');
  });
}

// ============================================================================
// INTERFACE PARA RECORRÊNCIAS (USADA POR IMPORTAÇÕES)
// ============================================================================
export function openPaymentModal(editData, categories, accounts, onSave) {
  // Implementação básica: por enquanto apenas informa o usuário
  // e executa o callback, para não quebrar o fluxo.
  console.warn('openPaymentModal ainda não foi totalmente implementado.', {
    editData,
    categoriesCount: categories?.length,
    accountsCount: accounts?.length,
  });
  if (typeof onSave === 'function') {
    onSave();
  }
}

function openInvestmentModal(institutions, onSave) {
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

    if (!name || !rateStr) return showToast('Preencha os campos obrigatórios', 'error');
    const rateBps = Math.round(parseFloat(rateStr.replace(',','.')) * 100);

    await investmentsService.create({
      institution_id: inst ? Number(inst) : null,
      name, rate_value_bps: rateBps, rate_type: rateType, current_balance_cents: 0
    });

    modal.remove();
    showToast('Cofre criado com sucesso!', 'success');
    onSave?.();
  });
}

function openInvTransactionModal(inv, accounts, type) {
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

    if (!amtStr || !date) return showToast('Preencha os campos obrigatórios', 'error');
    const amtCents = Math.round(parseFloat(amtStr.replace(',','.')) * 100);
    const accId = accStr ? Number(accStr) : null;
    
    try {
      if (isDeposit) await investmentsService.deposit(inv.id, amtCents, accId, date, 'Aporte Manual');
      else await investmentsService.withdraw(inv.id, amtCents, accId, date, 'Resgate Manual');
      
      modal.remove();
      showToast(isDeposit ? 'Aporte realizado com sucesso!' : 'Resgate efetuado!', 'success');
      store.setState('transactionsUpdated', Date.now()); 
    } catch(err) {
      showToast(err.message, 'error');
    }
  });
}
