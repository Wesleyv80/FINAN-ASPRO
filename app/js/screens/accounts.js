/**
 * ACCOUNTS SCREEN
 */

import { accountsService, balancesService } from '../services/services.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { formatCurrency, ACCOUNT_COLORS } from '../utils.js';
import { store } from '../store/store.js';

export async function renderAccounts(container) {
  container.innerHTML = `
    <div class="animate-fade-in">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Contas</h1>
          <p class="screen-subtitle">Gerencie suas contas bancárias</p>
        </div>
        <button class="btn btn-primary" id="new-account-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Nova Conta
        </button>
      </div>
      <div class="accounts-grid" id="accounts-grid"></div>
    </div>
  `;

  const loadAccounts = async () => {
    const accounts = await accountsService.getAll();
    const grid = document.getElementById('accounts-grid');
    if (!grid) return;

    if (accounts.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1">
          <div class="empty-state-icon">🏦</div>
          <div class="empty-state-title">Nenhuma conta cadastrada</div>
          <div class="empty-state-text">Crie sua primeira conta para começar.</div>
        </div>
      `;
      return;
    }

    const cards = await Promise.all(accounts.map(async (acc) => {
      const balance = await balancesService.getAccountBalance(acc.id);
      return { acc, balance };
    }));

    grid.innerHTML = cards.map(({ acc, balance }) => `
      <div class="account-card" style="background: linear-gradient(135deg, ${acc.color}, ${acc.color}cc)" data-acc-id="${acc.id}">
        <div class="account-card-actions">
          <button class="account-card-action-btn edit-acc-btn" data-acc='${JSON.stringify(acc).replace(/'/g, "&#39;")}' title="Editar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="account-card-action-btn delete-acc-btn" data-id="${acc.id}" title="Excluir">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
          </button>
        </div>
        <div class="account-card-type">${getAccountTypeLabel(acc.type)}</div>
        <div class="account-card-name">${acc.icon || '🏦'} ${acc.name}</div>
        <div class="account-card-balance-label">Saldo atual</div>
        <div class="account-card-balance">${formatCurrency(balance)}</div>
      </div>
    `).join('');

    grid.querySelectorAll('.edit-acc-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        openAccountModal(JSON.parse(btn.dataset.acc), loadAccounts);
      };
    });

    grid.querySelectorAll('.delete-acc-btn').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        if (!confirm('Excluir esta conta? As transações associadas permanecerão.')) return;
        await accountsService.delete(Number(btn.dataset.id));
        showToast('Conta excluída', 'warning');
        loadAccounts();
      };
    });
  };

  await loadAccounts();
  document.getElementById('new-account-btn').onclick = () => openAccountModal(null, loadAccounts);
  store.subscribe('transactionsUpdated', loadAccounts);
}

function getAccountTypeLabel(type) {
  const map = { checking: 'Conta Corrente', savings: 'Poupança', cash: 'Dinheiro', investment: 'Investimento', credit: 'Crédito' };
  return map[type] || type;
}

function openAccountModal(editData, onSave) {
  const isEdit = !!editData;
  const html = `
    <div class="modal-header">
      <h2 class="modal-title">${isEdit ? 'Editar Conta' : 'Nova Conta'}</h2>
      <button class="close-btn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label class="form-label">Nome da Conta</label>
        <input type="text" id="acc-name" class="form-input" placeholder="Ex: Nubank, Dinheiro..." value="${editData?.name || ''}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Tipo</label>
          <select id="acc-type" class="form-input form-select">
            <option value="checking" ${editData?.type === 'checking' ? 'selected' : ''}>Conta Corrente</option>
            <option value="savings"  ${editData?.type === 'savings'  ? 'selected' : ''}>Poupança</option>
            <option value="cash"     ${editData?.type === 'cash'     ? 'selected' : ''}>Dinheiro</option>
            <option value="investment" ${editData?.type === 'investment' ? 'selected' : ''}>Investimento</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Ícone</label>
          <input type="text" id="acc-icon" class="form-input" placeholder="🏦" value="${editData?.icon || '🏦'}" maxlength="4" />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Saldo Inicial</label>
        <input type="number" id="acc-balance" class="form-input" placeholder="0,00" value="${editData?.initial_balance || 0}" step="0.01" />
      </div>
      <div class="form-group">
        <label class="form-label">Cor</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
          ${ACCOUNT_COLORS.map(c => `
            <div class="color-picker-dot" data-color="${c}" style="width:28px;height:28px;border-radius:50%;background:${c};cursor:pointer;border:3px solid ${editData?.color === c ? '#0F172A' : 'transparent'};transition:all 0.15s;"></div>
          `).join('')}
        </div>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" style="margin-left:auto" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="acc-save-btn">${isEdit ? 'Salvar' : 'Criar Conta'}</button>
    </div>
  `;
  openModal(html);

  let selectedColor = editData?.color || ACCOUNT_COLORS[0];

  document.querySelectorAll('.color-picker-dot').forEach(dot => {
    dot.onclick = () => {
      selectedColor = dot.dataset.color;
      document.querySelectorAll('.color-picker-dot').forEach(d => d.style.border = '3px solid transparent');
      dot.style.border = '3px solid #0F172A';
    };
  });

  document.getElementById('acc-save-btn').onclick = async () => {
    const name = document.getElementById('acc-name').value.trim();
    if (!name) { showToast('Informe o nome da conta', 'error'); return; }
    const data = {
      name,
      type: document.getElementById('acc-type').value,
      icon: document.getElementById('acc-icon').value || '🏦',
      initial_balance: parseFloat(document.getElementById('acc-balance').value) || 0,
      color: selectedColor,
    };
    try {
      if (isEdit) await accountsService.update({ ...editData, ...data });
      else await accountsService.create(data);
      closeModal();
      showToast(isEdit ? 'Conta atualizada!' : 'Conta criada!', 'success');
      onSave?.();
    } catch (err) {
      showToast('Erro ao salvar conta', 'error');
    }
  };
}
