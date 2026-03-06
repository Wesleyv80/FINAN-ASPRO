/**
 * BUDGET SCREEN — Orçamento mensal
 */

import { budgetsService, categoriesService } from '../services/services.js';
import { store } from '../store/store.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { formatCurrency, formatMonthLabel, getMonthOffset } from '../utils.js';

export async function renderBudget(container) {
  const month = store.getState('currentMonth');
  container.innerHTML = `
    <div class="animate-fade-in">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Orçamento</h1>
          <p class="screen-subtitle">${formatMonthLabel(month)}</p>
        </div>
        <div class="screen-actions">
          <div class="month-nav">
            <button class="month-nav-btn" id="bud-prev"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg></button>
            <span class="month-nav-label" id="bud-month-label">${formatMonthLabel(month)}</span>
            <button class="month-nav-btn" id="bud-next"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg></button>
          </div>
          <button class="btn btn-primary" id="new-budget-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Novo Orçamento
          </button>
        </div>
      </div>
      <div class="budget-grid" id="budget-grid"></div>
    </div>
  `;

  const load = async () => {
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
        await budgetsService.delete(Number(btn.dataset.id));
        showToast('Orçamento excluído', 'warning');
        load();
      };
    });
  };

  await load();
  document.getElementById('new-budget-btn').onclick = () => openBudgetModal(store.getState('currentMonth'), load);

  document.getElementById('bud-prev').onclick = () => {
    store.setState('currentMonth', getMonthOffset(store.getState('currentMonth'), -1));
    document.getElementById('bud-month-label').textContent = formatMonthLabel(store.getState('currentMonth'));
    load();
  };
  document.getElementById('bud-next').onclick = () => {
    store.setState('currentMonth', getMonthOffset(store.getState('currentMonth'), 1));
    document.getElementById('bud-month-label').textContent = formatMonthLabel(store.getState('currentMonth'));
    load();
  };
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
