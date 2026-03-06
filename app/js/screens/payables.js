/**
 * PAYABLES SCREEN — Contas a Pagar
 */

import { transactionsService, categoriesService, accountsService } from '../services/services.js';
import { showToast } from '../components/toast.js';
import { formatCurrency, formatDate, daysUntil, categoryStyle } from '../utils.js';
import { store } from '../store/store.js';
import { openTransactionModal } from './quickEntry.js';

export async function renderPayables(container) {
  container.innerHTML = `
    <div class="animate-fade-in">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Contas a Pagar</h1>
          <p class="screen-subtitle">Próximos vencimentos e despesas pendentes</p>
        </div>
      </div>

      <div class="stats-grid" style="grid-template-columns:1fr 1fr 1fr;margin-bottom:24px;">
        <div class="stat-card expense">
          <div class="stat-label">Vencidas</div>
          <div class="stat-value expense" id="payable-overdue-count">-</div>
        </div>
        <div class="stat-card" style="border-color:var(--color-warning)">
          <div class="stat-label">Próximas (7 dias)</div>
          <div class="stat-value" style="color:var(--color-warning)" id="payable-upcoming-count">-</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Pendente</div>
          <div class="stat-value balance" id="payable-total">-</div>
        </div>
      </div>

      <div class="card">
        <div id="payables-list"></div>
      </div>
    </div>
  `;

  await loadPayables();
  store.subscribe('transactionsUpdated', loadPayables);
}

async function loadPayables() {
  const [payables, categories, accounts] = await Promise.all([
    transactionsService.getUpcomingPayables(60),
    categoriesService.getAll(),
    accountsService.getAll(),
  ]);

  const catMap = {};
  categories.forEach(c => { catMap[c.id] = c; });
  const accMap = {};
  accounts.forEach(a => { accMap[a.id] = a; });

  const overdue = payables.filter(p => p.status === 'overdue' && !p.is_paid);
  const upcoming7 = payables.filter(p => p.status === 'upcoming' && !p.is_paid && daysUntil(p.due_date) <= 7);
  const totalPending = payables.filter(p => !p.is_paid).reduce((s, p) => s + p.amount, 0);

  document.getElementById('payable-overdue-count').textContent = overdue.length;
  document.getElementById('payable-upcoming-count').textContent = upcoming7.length;
  document.getElementById('payable-total').textContent = formatCurrency(totalPending);

  const list = document.getElementById('payables-list');
  if (!list) return;

  if (payables.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">✅</div>
        <div class="empty-state-title">Nenhuma conta a pagar</div>
        <div class="empty-state-text">Crie transações com data de vencimento para controlar seus pagamentos.</div>
      </div>
    `;
    return;
  }

  list.innerHTML = payables.map(p => {
    const cat = catMap[p.category_id];
    const acc = accMap[p.account_id];
    const style = categoryStyle(cat);
    const days = daysUntil(p.due_date);
    let status = p.is_paid ? 'paid' : (p.status);
    let dueLabel = p.is_paid ? 'Pago' :
      days < 0 ? `Venceu há ${Math.abs(days)} dia(s)` :
      days === 0 ? 'Vence hoje!' :
      `${days} dia(s)`;

    return `
      <div class="payable-item">
        <div class="payable-status-dot ${status}"></div>
        <div class="transaction-icon" style="background:${style.bg}">${cat?.emoji || '📦'}</div>
        <div class="transaction-info">
          <div class="transaction-desc">${p.description || cat?.name || 'Sem descrição'}</div>
          <div class="transaction-meta">${acc ? acc.icon + ' ' + acc.name : ''} · Vence: ${formatDate(p.due_date)}</div>
        </div>
        <div class="payable-due-date ${status}">${dueLabel}</div>
        <div class="transaction-amount expense" style="margin-left:12px;">${formatCurrency(p.amount)}</div>
        ${!p.is_paid ? `
          <button class="btn btn-success" style="margin-left:8px;padding:6px 12px;font-size:12px;" data-mark-paid="${p.id}">
            Pagar
          </button>
        ` : `
          <button class="btn btn-secondary" style="margin-left:8px;padding:6px 12px;font-size:12px;" data-mark-unpaid="${p.id}">
            Desfazer
          </button>
        `}
      </div>
    `;
  }).join('');

  list.querySelectorAll('[data-mark-paid]').forEach(btn => {
    btn.onclick = async () => {
      await transactionsService.markPaid(Number(btn.dataset.markPaid), true);
      showToast('Marcado como pago!', 'success');
      store.setState('transactionsUpdated', Date.now());
    };
  });

  list.querySelectorAll('[data-mark-unpaid]').forEach(btn => {
    btn.onclick = async () => {
      await transactionsService.markPaid(Number(btn.dataset.markUnpaid), false);
      showToast('Marcado como pendente', 'warning');
      store.setState('transactionsUpdated', Date.now());
    };
  });
}
