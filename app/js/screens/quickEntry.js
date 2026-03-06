/**
 * QUICK ENTRY + TRANSACTION MODAL
 */

import { transactionsService, categoriesService, accountsService, creditCardsService, institutionsService, attachmentsService } from '../services/services.js';
import { store } from '../store/store.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { formatCurrency, today } from '../utils.js';

export function openTransactionModal(editData = null) {
  const isEdit = !!editData;

  // These will be populated after modal is shown
  let selectedType = editData?.type || 'expense';
  let selectedCategoryId = editData?.category_id || null;
  let selectedFromAccountId = editData?.account_id || null;
  let selectedToAccountId = null;
  
  // Attachments State
  let attachmentBase64 = null;
  let attachmentMime = null;
  let attachmentName = null;
  let existingAttachmentId = null;

  const modalHTML = `
    <div class="modal-header">
      <h2 class="modal-title">${isEdit ? 'Editar Transação' : 'Nova Transação'}</h2>
      <div style="display:flex; gap:12px; align-items:center;">
        ${!isEdit ? `
        <button id="qe-import-open" title="Importar Extrato OFX/CSV" style="background:transparent; border:none; cursor:pointer; color:var(--text-tertiary); display:flex; align-items:center;">
           <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
        </button>
        ` : ''}
        <button class="close-btn" aria-label="Fechar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
    </div>
    <div class="modal-body">
      <!-- Type Tabs -->
      <div class="type-tabs" id="type-tabs" style="display:flex; overflow-x: auto; gap: 8px; padding-bottom: 4px; margin-bottom: 16px;">
        <div class="type-tab expense ${selectedType === 'expense' ? 'active' : ''}" data-type="expense" style="flex:1; min-width: max-content;">💸 Despesa</div>
        <div class="type-tab income ${selectedType === 'income'  ? 'active' : ''}" data-type="income" style="flex:1; min-width: max-content;">💰 Receita</div>
        <div class="type-tab credit ${selectedType === 'credit'  ? 'active' : ''}" data-type="credit" style="flex:1; min-width: max-content;">💳 Cartão</div>
        <div class="type-tab transfer ${selectedType === 'transfer'? 'active' : ''}" data-type="transfer" style="flex:1; min-width: max-content;">🔄 Transferência</div>
      </div>

      <!-- Value -->
      <div class="quick-entry-value-section">
        <div class="value-input-wrapper">
          <span class="value-currency">R$</span>
          <input type="number" id="qe-amount" class="value-input" placeholder="0,00"
            value="${editData?.amount || ''}" step="0.01" min="0" inputmode="decimal" />
        </div>
      </div>

      <!-- Categories -->
      <div id="qe-category-section" class="quick-entry-cats">
        <div class="quick-entry-cats-title">Categoria</div>
        <div class="chips-grid" id="qe-cats"></div>
      </div>

      <!-- Transfer accounts -->
      <div id="qe-transfer-section" style="display:none;" class="form-row">
        <div class="form-group">
          <label class="form-label">De</label>
          <select id="qe-from-account" class="form-input form-select"></select>
        </div>
        <div class="form-group">
          <label class="form-label">Para</label>
          <select id="qe-to-account" class="form-input form-select"></select>
        </div>
      </div>

      <!-- Account (non-transfer, non-credit) -->
      <div id="qe-account-section" class="form-group">
        <label class="form-label">Conta</label>
        <select id="qe-account" class="form-input form-select"></select>
      </div>

      <!-- Credit Card Section -->
      <div id="qe-credit-section" style="display:none;" class="form-row">
        <div class="form-group">
          <label class="form-label">Cartão</label>
          <select id="qe-credit-card" class="form-input form-select"></select>
        </div>
        <div class="form-group">
          <label class="form-label">Parcelas</label>
          <select id="qe-installments" class="form-input form-select">
            <option value="1">1x (À vista)</option>
            ${[2,3,4,5,6,10,12,24].map(n => `<option value="${n}">${n}x</option>`).join('')}
          </select>
        </div>
      </div>

      <!-- Date + Description -->
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Data</label>
          <input type="date" id="qe-date" class="form-input" value="${editData?.date || today()}" />
        </div>
        <div class="form-group">
          <label class="form-label">Vencimento (opcional)</label>
          <input type="date" id="qe-due-date" class="form-input" value="${editData?.due_date || ''}" />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">Descrição</label>
        <input type="text" id="qe-description" class="form-input" placeholder="Adicionar descrição..."
          value="${editData?.description || ''}" />
      </div>

      <div class="form-group" style="margin-top: 10px;">
        <label class="form-label" style="display:flex; align-items:center; gap:8px; cursor:pointer;">
          <input type="checkbox" id="qe-is-paid" ${editData?.is_paid !== false ? 'checked' : ''} style="width:18px; height:18px;" />
          <span style="font-weight:600; font-size:14px;">Esta transação já foi paga / recebida?</span>
        </label>
      </div>

      <!-- Attachment Section -->
      <div class="form-group" style="padding-top: 8px; border-top: 1px solid var(--border-color); margin-top: 16px;">
        <label class="form-label" style="display:flex; justify-content:space-between; align-items:center;">
          <span>Anexo (Comprovante/Recibo)</span>
          <span id="qe-attach-size" style="font-size:11px; color:var(--text-secondary); font-weight:normal;">Máx 3MB</span>
        </label>
        <div id="qe-attach-preview-container" style="display:none; align-items:center; gap:8px; margin-bottom:8px; padding:8px; border-radius:6px; background:var(--bg-secondary);">
          <span style="font-size:20px;">📎</span>
          <span id="qe-attach-name" style="flex:1; font-size:13px; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></span>
          <button id="qe-attach-remove" style="background:transparent; border:none; color:var(--color-expense); cursor:pointer; font-size:12px; font-weight:600;">Remover</button>
        </div>
        <input type="file" id="qe-attachment" accept="image/*,application/pdf" style="display:none;" />
        <button id="qe-attach-btn" class="btn btn-secondary" style="width:100%; font-size:13px; border-style:dashed;">📁 Escolher Arquivo</button>
      </div>
    </div>
    <div class="modal-footer">
      ${isEdit ? `<button class="btn btn-danger" id="qe-delete-btn">Excluir</button>` : ''}
      <button class="btn btn-secondary" style="margin-left:auto;" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="qe-save-btn">${isEdit ? 'Salvar' : 'Adicionar'}</button>
    </div>
  `;

  openModal(modalHTML);

  // Populate accounts, categories and cards
  Promise.all([
    categoriesService.getAll(),
    accountsService.getAll(),
    creditCardsService.getAllCards()
  ]).then(([categories, accounts, cards]) => {
    // Accounts dropdowns
    const accountOpts = accounts.map(a => `<option value="${a.id}">${a.icon || '🏦'} ${a.name}</option>`).join('');
    document.getElementById('qe-account').innerHTML = accountOpts;
    document.getElementById('qe-from-account').innerHTML = accountOpts;
    document.getElementById('qe-to-account').innerHTML = accountOpts;

    if (editData?.account_id) {
      document.getElementById('qe-account').value = editData.account_id;
    }

    // Cards dropdown
    const cardOpts = cards.map(c => `<option value="${c.id}">💳 ${c.name}</option>`).join('');
    document.getElementById('qe-credit-card').innerHTML = cardOpts || '<option value="">Nenhum cartão cadastrado</option>';

    // Categories chips
    renderCategoryChips(categories, selectedType, selectedCategoryId);
    
    // Initial UI state setup
    updateSectionsVisibility(selectedType);

    // Pre-load attachment if Editing
    if (isEdit) {
      const parentId = editData.id || editData.purchase_group_id || null;
      if (parentId) {
         // Tenta achar em ambas as storages (Transação Padrão ou Cartão)
         Promise.all([
           attachmentsService.getByTransactionId(parentId),
           attachmentsService.getByPurchaseId(parentId)
         ]).then(([attTxn, attCC]) => {
           const att = attTxn || attCC;
           if (att) {
             existingAttachmentId = att.id;
             attachmentBase64 = att.file_data;
             attachmentMime = att.file_type;
             attachmentName = att.file_name;
             showAttachmentPreview(attachmentName);
           }
         });
      }
    }
  });

  // Attachments UI Logic
  const attachInput = document.getElementById('qe-attachment');
  const attachBtn = document.getElementById('qe-attach-btn');
  const attachPreviewCont = document.getElementById('qe-attach-preview-container');
  const attachNameLbl = document.getElementById('qe-attach-name');
  const attachRemove = document.getElementById('qe-attach-remove');

  if (attachBtn) {
    attachBtn.addEventListener('click', () => attachInput.click());
    
    attachRemove.addEventListener('click', () => {
      attachmentBase64 = null;
      attachmentMime = null;
      attachmentName = null;
      attachInput.value = '';
      attachPreviewCont.style.display = 'none';
      attachBtn.style.display = 'block';
    });

    attachInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      // Restringir a 3MB = 3 * 1024 * 1024
      if (file.size > 3145728) {
        showToast('O arquivo excede o limite de 3MB.', 'error');
        attachInput.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = (ev) => {
        attachmentBase64 = ev.target.result;
        attachmentMime = file.type;
        attachmentName = file.name;
        showAttachmentPreview(file.name);
      };
      reader.readAsDataURL(file);
    });
  }

  function showAttachmentPreview(name) {
    if (attachPreviewCont) {
       attachNameLbl.textContent = name || 'Anexo carregado';
       attachPreviewCont.style.display = 'flex';
       attachBtn.style.display = 'none';
    }
  }

  // Import button trigger 
  const importBtn = document.getElementById('qe-import-open');
  if (importBtn) {
    importBtn.addEventListener('click', () => {
      // Importa dinamicamente para quebrar dependência circular
      import('./transactions.js').then(module => {
        module.openImportModal(); 
      });
    });
  }

  function updateSectionsVisibility(type) {
    const isTransfer = type === 'transfer';
    const isCredit = type === 'credit';
    
    document.getElementById('qe-transfer-section').style.display = isTransfer ? '' : 'none';
    document.getElementById('qe-account-section').style.display = (!isTransfer && !isCredit) ? '' : 'none';
    document.getElementById('qe-credit-section').style.display = isCredit ? 'flex' : 'none';
    document.getElementById('qe-category-section').style.display = isTransfer ? 'none' : '';
    
    // Hide due date for credit cards (controlled by statement)
    const dueDateInput = document.getElementById('qe-due-date');
    if (dueDateInput) {
      dueDateInput.closest('.form-group').style.display = (isTransfer || isCredit) ? 'none' : '';
    }
  }

  // Type tab switching
  document.getElementById('type-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-type]');
    if (!tab) return;
    
    // Prevent changing type if editing credit card purchase or transfer
    if (isEdit && (editData.purchase_group_id || editData.is_transfer)) {
      showToast('Não é possível alterar o tipo desta transação.', 'error');
      return;
    }

    selectedType = tab.dataset.type;
    document.querySelectorAll('.type-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');

    updateSectionsVisibility(selectedType);

    if (selectedType !== 'transfer') {
      categoriesService.getAll().then(cats => renderCategoryChips(cats, selectedType, selectedCategoryId));
    }
  });

  function renderCategoryChips(categories, type, selectedId) {
    const queryType = type === 'credit' ? 'expense' : type; // credit visually shares expense categories
    const filtered = categories.filter(c => c.type === queryType).filter(c => type !== 'transfer');
    const container = document.getElementById('qe-cats');
    if (!container) return;
    container.innerHTML = filtered.map(c => `
      <div class="chip ${selectedId === c.id ? 'selected' : ''}" data-cat-id="${c.id}">
        <span class="chip-emoji">${c.emoji}</span>
        <span>${c.name}</span>
      </div>
    `).join('');

    container.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-cat-id]');
      if (!chip) return;
      selectedCategoryId = Number(chip.dataset.catId);
      container.querySelectorAll('.chip').forEach(ch => ch.classList.remove('selected'));
      chip.classList.add('selected');
    });
  }

  // Save
  document.getElementById('qe-save-btn').addEventListener('click', async () => {
    const amount = parseFloat(document.getElementById('qe-amount').value);
    if (!amount || amount <= 0) {
      showToast('Insira um valor válido', 'error');
      return;
    }

    try {
      let createdOrUpdatedId = null;
      let isForPurchaseGroup = false;

      if (selectedType === 'transfer') {
        const fromId = Number(document.getElementById('qe-from-account').value);
        const toId = Number(document.getElementById('qe-to-account').value);
        if (fromId === toId) {
          showToast('Contas de origem e destino devem ser diferentes', 'error');
          return;
        }
        await transactionsService.createTransfer({
          from_account_id: fromId,
          to_account_id: toId,
          amount,
          description: document.getElementById('qe-description').value || 'Transferência',
          date: document.getElementById('qe-date').value,
        });
        // Transferencias ainda nao conectam anexo (muito complexo para grupo no momento)
      } else if (selectedType === 'credit') {
        const cardId = Number(document.getElementById('qe-credit-card').value);
        if (!cardId) {
          showToast('Nenhum cartão selecionado. Cadastre um cartão primeiro.', 'error');
          return;
        }
        // Cartoes nao editam compras individualmente nesse form ainda, só criam.
        createdOrUpdatedId = await creditCardsService.addPurchase({
          credit_card_id: cardId,
          amount_cents: Math.round(amount * 100),
          description: document.getElementById('qe-description').value || 'Compra no Crédito',
          category_id: selectedCategoryId,
          date: document.getElementById('qe-date').value,
          installments: Number(document.getElementById('qe-installments').value)
        });
        isForPurchaseGroup = true;
      } else {
        const data = {
          type: selectedType,
          amount,
          category_id: selectedCategoryId,
          account_id: Number(document.getElementById('qe-account').value),
          description: document.getElementById('qe-description').value,
          date: document.getElementById('qe-date').value,
          due_date: document.getElementById('qe-due-date').value || null,
          is_paid: document.getElementById('qe-is-paid').checked,
          has_attachment: !!attachmentBase64
        };

        if (isEdit) {
          createdOrUpdatedId = editData.id;
          await transactionsService.update({ ...editData, ...data });
        } else {
          createdOrUpdatedId = await transactionsService.create(data);
        }
      }

      // Handle Attachments Saves
      if (createdOrUpdatedId) {
         if (attachmentBase64) {
            const attObj = {
               file_data: attachmentBase64,
               file_type: attachmentMime,
               file_name: attachmentName
            };
            if (isForPurchaseGroup) attObj.purchase_id = createdOrUpdatedId;
            else attObj.transaction_id = createdOrUpdatedId;
            
            if (existingAttachmentId) attObj.id = existingAttachmentId;
            await attachmentsService.save(attObj);
         } else if (existingAttachmentId) {
            // Usuario removeu o anexo que existia
            await attachmentsService.delete(existingAttachmentId);
         }
      }

      closeModal();
      showToast(isEdit ? 'Transação atualizada!' : 'Transação salva!', 'success');
      store.setState('transactionsUpdated', Date.now());
    } catch (err) {
      showToast('Erro ao salvar transação. Tente novamente.', 'error');
      console.error(err);
    }
  });

  // Delete
  const deleteBtn = document.getElementById('qe-delete-btn');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      if (!confirm('Excluir esta transação?')) return;
      try {
        if (editData.transfer_group_id) {
          await transactionsService.deleteTransfer(editData.transfer_group_id);
        } else {
          await transactionsService.delete(editData.id);
        }
        closeModal();
        showToast('Transação excluída', 'warning');
        store.setState('transactionsUpdated', Date.now());
      } catch (err) {
        showToast('Erro ao excluir', 'error');
      }
    });
  }
}
