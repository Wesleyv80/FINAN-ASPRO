/**
 * CREDIT CARDS SCREEN
 */

import { creditCardsService, institutionsService, categoriesService, accountsService } from '../services/services.js';
import { store } from '../store/store.js';
import { showToast } from '../components/toast.js';
import { drawBarChart } from '../components/charts.js';
import { formatMonthLabel } from '../utils.js';

export async function renderCreditCards(container) {
  // Wait for data
  const [cards, institutions, categories, accounts] = await Promise.all([
    creditCardsService.getAllCards(),
    institutionsService.getAll(),
    categoriesService.getAll(),
    accountsService.getAll()
  ]);

  const instMap = {};
  institutions.forEach(i => instMap[i.id] = i);
  const catMap = {};
  categories.forEach(c => catMap[c.id] = c);
  const accMap = {};
  accounts.forEach(a => accMap[a.id] = a);

  // We need to calculate available limit for each card and current invoice
  const cardsWithDetails = await Promise.all(cards.map(async (c) => {
    const availableCents = await creditCardsService.calculateAvailable(c.id);
    const statements = await creditCardsService.getCardStatements(c.id);
    
    // The "current" statement is simply the first one that is open, or the first one if all are open
    let currentStatement = statements.find(s => s.status !== 'paid');
    
    return {
      ...c,
      institution: instMap[c.institution_id],
      available_cents: availableCents,
      current_statement: currentStatement,
      statements
    };
  }));

  container.innerHTML = `
    <div class="animate-fade-in" style="display:flex; flex-direction:column; height: 100%;">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Cartões de Crédito</h1>
          <p class="screen-subtitle">Controle de limites e faturas</p>
        </div>
        <button class="btn btn-primary" id="btn-new-card">+ Novo Cartão</button>
      </div>

      <!-- CARDS LIST -->
      <div style="display: flex; gap: 16px; overflow-x: auto; padding-bottom: 16px; margin-bottom: 16px;">
        ${cardsWithDetails.length === 0 ? `
          <div class="empty-state" style="flex:1;">
            <div class="empty-state-icon">💳</div>
            <div class="empty-state-title">Nenhum cartão cadastrado</div>
            <div class="empty-state-text">Adicione seu primeiro cartão de crédito para gerenciar faturas.</div>
          </div>
        ` : cardsWithDetails.map(c => `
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
        `).join('')}
      </div>

      <!-- STATEMENT DETAILS (Master-Detail) -->
      <div id="card-detail-container" style="display:none; flex: 1; flex-direction: column; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; overflow: hidden;">
        <!-- Filled by JS -->
      </div>
    </div>
  `;

  // --- EVENTS ---
  document.getElementById('btn-new-card')?.addEventListener('click', () => {
    openCardModal(institutions);
  });

  document.querySelectorAll('.card-item').forEach(item => {
    item.addEventListener('click', async () => {
      document.querySelectorAll('.card-item').forEach(i => i.style.borderColor = 'var(--border-color)');
      item.style.borderColor = 'var(--color-primary)';
      const cardId = Number(item.dataset.id);
      await loadCardDetails(cardId, catMap, accMap, institutions);
    });
  });

  // Auto-select first card if exists
  if (cardsWithDetails.length > 0) {
    const firstCard = document.querySelector('.card-item');
    if (firstCard) {
      firstCard.click();
    }
  }
}

// ==========================================================
// MASTER-DETAIL: LOAD CARD STATEMENTS
// ==========================================================
async function loadCardDetails(cardId, catMap, accMap, institutions) {
  const container = document.getElementById('card-detail-container');
  container.style.display = 'flex';
  container.innerHTML = `<div class="loading-spinner" style="margin: 40px auto;"></div>`;

  const card = await creditCardsService.getCardById(cardId);
  const statements = await creditCardsService.getCardStatements(cardId);
  
  // By default select the current month
  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  
  let selectedMonth = currentMonthStr;

  const renderDetails = async (month) => {
    selectedMonth = month;
    const stmt = await creditCardsService.getOrCreateStatement(cardId, month);
    const purchases = await creditCardsService.getPurchasesByStatement(cardId, month);
    
    const stmtTotal = stmt.total_cents / 100;
    const stmtPaid = stmt.paid_cents / 100;
    const isPaid = stmt.status === 'paid';

    container.innerHTML = `
      <!-- Header -->
      <div style="padding: 16px 20px; border-bottom: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; background: var(--bg-secondary); flex-wrap: wrap; gap: 12px;">
        <div style="display: flex; align-items: center; gap: 20px;">
          <div>
            <div style="font-weight: bold; font-size: 16px;">Detalhes da Fatura</div>
            <div style="font-size: 12px; color: var(--text-secondary);">${card.name} • Vence dia ${card.due_day}</div>
          </div>
          <div style="height: 32px; width: 1px; background: var(--border-color); margin: 0 4px;"></div>
          <div>
            <div style="font-size: 11px; color: var(--text-tertiary); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px;">Total da Fatura</div>
            <div style="font-size: 18px; font-weight: 800; color: ${isPaid ? 'var(--color-income)' : 'var(--text-primary)'};">R$ ${stmtTotal.toFixed(2).replace('.', ',')}</div>
          </div>
          <div>
            <div style="font-size: 11px; color: var(--text-tertiary); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px;">Status</div>
            <div style="display:inline-block; padding: 2px 8px; border-radius: 6px; font-size: 10px; font-weight: 700; 
              background: ${isPaid ? 'var(--color-income-light)' : 'var(--color-expense-light)'};
              color: ${isPaid ? 'var(--color-income)' : 'var(--color-expense)'};">
              ${isPaid ? 'PAGA' : 'ABERTA'}
            </div>
          </div>
        </div>
        <div style="display:flex; gap: 8px; align-items: center;">
          <input type="month" id="statement-month-picker" value="${month}" class="form-input" style="width: auto; height: 36px; font-size: 13px; padding: 0 10px;" />
          <button class="btn btn-secondary" id="btn-pay-stmt" ${isPaid || stmtTotal <= stmtPaid ? 'disabled' : ''} style="height: 36px; font-size: 13px;">Pagar Fatura</button>
          <button class="btn btn-primary" id="btn-new-purchase" style="height: 36px; font-size: 13px;">+ Comprar</button>
        </div>
      </div>

      <!-- Evolução e Gráfico -->
      <div style="padding: 16px 20px; background: var(--bg-tertiary); border-bottom: 1px solid var(--border-color); display: flex; flex-direction: column; gap: 12px;">
        <div style="font-size: 12px; font-weight: 600; color: var(--text-secondary); display: flex; align-items: center; gap: 6px;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" /></svg>
          Evolução dos Débitos (Últimos 6 meses)
        </div>
        <div style="height: 120px; width: 100%;">
          <canvas id="debt-evolution-chart" height="120" style="width: 100%; height: 120px;"></canvas>
        </div>
      </div>

      <!-- Lista de compras -->
      <div style="flex: 1; overflow-y: auto; padding: 0;">
        ${purchases.length === 0 ? `
          <div style="text-align: center; padding: 40px; color: var(--text-tertiary); font-size: 13px;">Nenhuma compra nesta fatura.</div>
        ` : `
          <ul class="transaction-list" style="padding: 0; margin: 0;">
            ${purchases.map(p => {
              const cat = catMap[p.category_id] || { name: 'Sem categoria', emoji: '🛍️', color: '#ccc' };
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
                  <button class="txn-edit-btn" data-group="${p.purchase_group_id}" title="Editar">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  </button>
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

    // --- RENDER EVOLUTION CHART ---
    const evolutionData = [];
    const chartMonths = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      chartMonths.push(d.toISOString().slice(0, 7));
    }

    const historyStatements = await Promise.all(
      chartMonths.map(m => creditCardsService.getOrCreateStatement(cardId, m))
    );

    const barData = historyStatements.map(s => ({
      label: formatMonthLabel(s.month).split(' ')[0].slice(0, 3), // e.g. "mar"
      value: s.total_cents,
      color: s.month === month ? 'var(--color-primary)' : 'var(--text-tertiary)44'
    }));

    const chartCanvas = document.getElementById('debt-evolution-chart');
    if (chartCanvas) {
      drawBarChart(chartCanvas, barData);
    }

    // Events inside detail
    document.getElementById('statement-month-picker')?.addEventListener('change', (e) => {
      renderDetails(e.target.value);
    });

    document.getElementById('btn-new-purchase')?.addEventListener('click', () => {
      openPurchaseModal(card, catMap, institutions, selectedMonth);
    });

    document.getElementById('btn-pay-stmt')?.addEventListener('click', () => {
      openPayStatementModal(card, stmt, accMap);
    });

    document.querySelectorAll('.txn-edit-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const groupId = btn.dataset.group;
        const purchase = await creditCardsService.getPurchaseByGroupId(groupId);
        if (purchase) {
          openPurchaseModal(card, catMap, institutions, selectedMonth, purchase);
        }
      });
    });

    document.querySelectorAll('.txn-delete-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (confirm('Tem certeza que deseja excluir esta compra? (Se for parcelada, exclui todas as parcelas)')) {
          await creditCardsService.deletePurchaseGroup(btn.dataset.group);
          showToast('Compra excluída.', 'success');
          // document.getElementById('btn-nav-credit-cards')?.click(); // removed redundant call
          renderDetails(selectedMonth);
          // Update card totals on main screen
          store.setState('transactionsUpdated', Date.now()); 
        }
      });
    });
  };

  await renderDetails(selectedMonth);
}


// ==========================================================
// MODAL: NEW CARD
// ==========================================================
function openCardModal(institutions) {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay animate-fade-in';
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

  document.getElementById('cc-inst').addEventListener('change', (e) => {
    const nameEl = document.getElementById('cc-name');
    if (!nameEl.value) {
      nameEl.value = e.target.options[e.target.selectedIndex].text;
    }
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
      institution_id: Number(inst),
      name: name,
      last4: document.getElementById('cc-last4').value,
      limit_cents: Math.round(parseFloat(limit.replace(',','.')) * 100),
      close_day: Number(close),
      due_day: Number(due),
      is_active: 1
    });

    modal.remove();
    showToast('Cartão adicionado!', 'success');
    store.setState('transactionsUpdated', Date.now()); // trigger re-render
    // trigger navigation refresh
    document.querySelector('[data-screen="credit-cards"]')?.click();
  });
}

// ==========================================================
// MODAL: NEW/EDIT PURCHASE
// ==========================================================
function openPurchaseModal(card, catMap, institutions, prefillMonth, existingPurchase = null) {
  const isEdit = !!existingPurchase;
  const modal = document.createElement('div');
  modal.className = 'modal-overlay animate-fade-in';
  
  // For editing, we calculate the total amount of the group
  let totalAmount = 0;
  if (isEdit) {
    totalAmount = existingPurchase.amount_cents * (existingPurchase.installment_total || 1);
  }

  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2 class="modal-title">${isEdit ? 'Editar Compra' : 'Compra no Crédito'}</h2>
        <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">×</button>
      </div>
      <div class="modal-body">
        <div style="font-size:12px; color:var(--text-secondary); margin-bottom:16px;">Cartão: <b>${card.name}</b></div>
        
        <div class="form-group">
          <label class="form-label">Valor ${isEdit && existingPurchase.installment_total > 1 ? 'Total ' : ''}(R$)</label>
          <input type="number" step="0.01" id="p-amount" class="form-input" placeholder="0,00" value="${isEdit ? (totalAmount/100).toFixed(2) : ''}" style="font-size:24px; font-weight:bold; height:50px;" />
        </div>
        <div class="form-group">
          <label class="form-label">Descrição</label>
          <input type="text" id="p-desc" class="form-input" placeholder="Ex: Mercado Livre" value="${isEdit ? existingPurchase.description.replace(/ \(\d+\/\d+\)$/, '') : ''}" />
        </div>
        <div class="form-group" style="display:flex; gap:10px;">
          <div style="flex:1;">
            <label class="form-label">Categoria</label>
            <select id="p-cat" class="form-input">
              <optgroup label="Despesas">
              ${Object.values(catMap).filter(c=>c.type==='expense').map(c => `
                <option value="${c.id}" ${isEdit && existingPurchase.category_id == c.id ? 'selected' : ''}>
                  ${c.emoji} ${c.name}
                </option>
              `).join('')}
              </optgroup>
            </select>
          </div>
          <div style="flex:1;">
            <label class="form-label">Data</label>
            <input type="date" id="p-date" class="form-input" value="${isEdit ? existingPurchase.date.slice(0,10) : new Date().toISOString().slice(0,10)}" ${isEdit ? 'disabled' : ''} />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Parcelas</label>
          <select id="p-install" class="form-input" ${isEdit ? 'disabled' : ''}>
            <option value="1" ${isEdit && existingPurchase.installment_total == 1 ? 'selected' : ''}>1x (À vista)</option>
            ${[2,3,4,5,6,10,12,24].map(n => `<option value="${n}" ${isEdit && existingPurchase.installment_total == n ? 'selected' : ''}>${n}x</option>`).join('')}
          </select>
        </div>
        ${!isEdit ? `
        <div class="form-group">
          <label class="form-label">Comprovante (Opcional)</label>
          <input type="file" id="p-receipt" class="form-input" accept="image/*,application/pdf" style="font-size:12px; padding: 10px;" />
        </div>
        ` : ''}
        <div class="form-group" style="margin-top:20px; text-align:center; font-size:12px; color:var(--text-tertiary);">
          ${isEdit ? 'Alterações serão aplicadas a todas as parcelas desta compra.' : 'O aplicativo divide o valor automaticamente nos próximos meses.'}
        </div>
      </div>
      <div class="modal-footer" style="display:flex; gap: 10px; justify-content:flex-end;">
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Cancelar</button>
        <button class="btn btn-primary" id="p-save-btn">${isEdit ? 'Salvar Alterações' : 'Lançar Compra'}</button>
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

    if (!amt || !desc || !cat || (!isEdit && !date)) {
      return showToast('Preencha os campos obrigatórios', 'error');
    }

    if (isEdit) {
      await creditCardsService.updatePurchase(existingPurchase.purchase_group_id, {
        amount_cents: Math.round(parseFloat(amt.replace(',','.')) * 100),
        description: desc,
        category_id: Number(cat)
      });
      showToast('Compra atualizada com sucesso!', 'success');
    } else {
      await creditCardsService.addPurchase({
        credit_card_id: card.id,
        amount_cents: Math.round(parseFloat(amt.replace(',','.')) * 100),
        description: desc,
        category_id: Number(cat),
        date,
        installments: Number(install)
      });
      showToast('Compra adicionada com sucesso!', 'success');
    }

    modal.remove();
    store.setState('transactionsUpdated', Date.now()); 
    document.querySelector(`[data-screen="credit-cards"]`)?.click(); 
  });
}

// ==========================================================
// MODAL: PAY STATEMENT
// ==========================================================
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
          <div style="font-size:11px; color:var(--text-tertiary); margin-top:4px;">Saldo restante da fatura: R$ ${(diffCents/100).toFixed(2).replace('.',',')}</div>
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
          <div style="font-size:11px; color:var(--text-tertiary); margin-top:4px;">
            Uma despesa será criada automaticamente nesta conta.
          </div>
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

    if (!amt || !date || !acc) {
      return showToast('Preencha todos os campos', 'error');
    }

    const amtCents = Math.round(parseFloat(amt.replace(',','.')) * 100);
    
    await creditCardsService.payStatement(card.id, statement.month, Number(acc), amtCents, date);

    modal.remove();
    showToast('Fatura paga com sucesso!', 'success');
    store.setState('transactionsUpdated', Date.now()); 
    document.querySelector(`[data-screen="credit-cards"]`)?.click(); // fake refresh
  });
}
