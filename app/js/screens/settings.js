/**
 * SETTINGS & CATEGORIES SCREEN
 * Unifies System Settings and Categories
 */

import { store } from '../store/store.js';
import { backupService, categoriesService, importRulesService, creditCardsService } from '../services/services.js';
import { syncService } from '../services/syncService.js';
import { showToast } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';

const DEFAULT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwhH7aSzlA3IJaPTrohVDkrRSORQ16lIAHBRkH68RGIlorBOJXB5prUSB9ixp6hIi_t/exec';
const CATEGORY_EMOJIS = ['🍔','🚗','🏠','💊','📚','🎮','👗','🔧','📺','💪','📦','💰','💻','📈','✨','🎵','🎨','🌍','🛒','☕','🍕','🎉','🏋️','📱','⚽','🐕','🌱','💡','🎓','🏥'];

export async function renderSettings(container) {
  const lastBackup = localStorage.getItem('lastBackupDate');
  const lastBackupText = lastBackup ? `Último backup: ${new Date(lastBackup).toLocaleString('pt-BR')}` : 'Sem backup recente';

  const syncCfg = syncService.getConfig();
  const scriptUrl = syncCfg.url || DEFAULT_SCRIPT_URL;
  const lastSyncText = syncService.formatLastSync(syncCfg.lastSync);

  container.innerHTML = `
    <div class="animate-fade-in" style="display:flex; flex-direction:column; height: 100%;">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Ajustes & Categorias</h1>
          <p class="screen-subtitle">Personalização e regras do app</p>
        </div>
        <div class="screen-actions" id="set-header-actions">
          <!-- Dinâmico base na aba -->
        </div>
      </div>

      <!-- Abas Internas -->
      <div class="sub-tabs" style="overflow-x: auto; white-space: nowrap;">
        <div class="sub-tab active" data-tab="config">Configurações Gerais</div>
        <div class="sub-tab" data-tab="categorias">Gerenciar Categorias</div>
        <div class="sub-tab" data-tab="regras">Regras de Importação</div>
      </div>

      <!-- Aba: CONFIGURAÇÕES -->
      <div id="tab-config" class="tab-content active" style="padding-bottom: 30px;">
        
        <!-- ====== GOOGLE SHEETS SYNC ====== -->
        <div class="settings-section">
          <div class="settings-section-title">🔄 Sincronização com Google Sheets</div>
          <div style="padding: 0 var(--space-6) var(--space-5);">
            <!-- Status bar -->
            <div id="sync-status-bar" style="
              display:flex;align-items:center;gap:10px;
              padding:12px 16px;border-radius:10px;
              background:${syncCfg.lastSync ? 'var(--color-income-light)' : 'var(--bg-tertiary)'};
              border:1px solid ${syncCfg.lastSync ? 'var(--color-income)' : 'var(--border-color)'};
              margin-bottom:16px;font-size:13px;
            ">
              <span style="font-size:18px" id="sync-status-icon">${syncCfg.lastSync ? '✅' : '☁️'}</span>
              <div style="flex:1">
                <div style="font-weight:600;color:var(--text-primary)" id="sync-status-title">${syncCfg.lastSync ? 'Sincronizado com Google Sheets' : 'Pronto para sincronizar'}</div>
                <div style="color:var(--text-secondary);font-size:12px;" id="sync-status-sub">${lastSyncText}</div>
              </div>
              <div id="sync-spinner" style="display:none;">
                <div class="loading-spinner" style="width:20px;height:20px;border-width:2px;"></div>
              </div>
            </div>

            <!-- Auto-sync toggle -->
            <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0 14px;">
              <div>
                <div style="font-weight:600;font-size:14px;color:var(--text-primary)">Sincronização Automática</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">Envia dados ao Google Sheets após cada lançamento</div>
              </div>
              <label class="toggle">
                <input type="checkbox" id="auto-sync-toggle" ${localStorage.getItem('autoSyncEnabled') !== 'false' ? 'checked' : ''} />
                <span class="toggle-slider"></span>
              </label>
            </div>

            <!-- Script URL -->
            <div class="form-group" style="margin-bottom:12px;">
              <label class="form-label">URL do Apps Script</label>
              <input type="text" id="sheets-url" class="form-input" placeholder="https://script.google.com/macros/s/..." value="${scriptUrl}" />
            </div>

            <!-- Secret -->
            <div class="form-group" style="margin-bottom:16px;">
              <label class="form-label">Token secreto</label>
              <input type="text" id="sheets-secret" class="form-input" placeholder="financaspro2024" value="${syncCfg.secret}" />
              <span style="font-size:11px;color:var(--text-tertiary);margin-top:4px;">Deve ser igual ao SECRET_TOKEN no script</span>
            </div>

            <!-- Buttons -->
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <button class="btn btn-secondary" id="btn-test-conn" style="white-space:nowrap;">🔌 Testar Conexão</button>
              <button class="btn btn-primary" id="btn-push-sheets" style="flex:1;min-width:140px;">Enviar para Planilha</button>
              <button class="btn btn-secondary" id="btn-pull-sheets" style="flex:1;min-width:140px;">Importar Planilha</button>
            </div>

            <div id="sync-detail-error" style="display:none;font-size:11px;color:var(--color-expense);background:var(--color-expense-light);padding:8px 12px;border-radius:6px;margin-top:6px;word-break:break-word;"></div>
          </div>
        </div>

        <!-- ====== APARÊNCIA ====== -->
        <div class="settings-section">
          <div class="settings-section-title">Aparência</div>
          <div class="settings-item">
            <div class="settings-item-icon" style="background:var(--color-primary-subtle)">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--color-primary)" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
            </div>
            <div class="settings-item-info">
              <div class="settings-item-label">Modo Escuro</div>
              <div class="settings-item-desc">Alterna entre tema claro e escuro</div>
            </div>
            <label class="toggle">
              <input type="checkbox" id="dark-mode-toggle" ${store.getState('theme') === 'dark' ? 'checked' : ''} />
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>

        <!-- ====== BACKUP LOCAL ====== -->
        <div class="settings-section">
          <div class="settings-section-title">Backup Local (JSON)</div>
          <div class="settings-item" id="export-btn">
            <div class="settings-item-icon" style="background:var(--color-income-light)">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--color-income)" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </div>
            <div class="settings-item-info">
              <div class="settings-item-label">Exportar Backup</div>
              <div class="settings-item-desc">${lastBackupText}</div>
            </div>
          </div>
          <div class="settings-item" id="import-btn">
            <div class="settings-item-icon" style="background:var(--color-primary-subtle)">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--color-primary)" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            </div>
            <div class="settings-item-info">
              <div class="settings-item-label">Importar Backup</div>
              <div class="settings-item-desc">Restaurar dados de um arquivo .json</div>
            </div>
          </div>
          <input type="file" id="import-file-input" accept=".json" class="hidden" />
        </div>
      </div>

      <!-- Aba: CATEGORIAS -->
      <div id="tab-categorias" class="tab-content" style="display:none; flex-direction:column; flex:1;">
        <div class="two-col-grid" style="align-items: start;">
          <div>
            <h2 style="font-size:14px;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:12px;">💸 Despesas</h2>
            <div class="categories-list" id="cats-expense"></div>
          </div>
          <div>
            <h2 style="font-size:14px;font-weight:700;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:12px;">💰 Receitas</h2>
            <div class="categories-list" id="cats-income"></div>
          </div>
        </div>
      </div>

      <!-- Aba: REGRAS DE IMPORTAÇÃO -->
      <div id="tab-regras" class="tab-content" style="display:none; flex-direction:column; flex:1;">
        <p style="font-size:13px; color:var(--text-secondary); margin-bottom: 16px;">
          As regras automatizam o tratamento de transações ao importar arquivos OFX/CSV.
        </p>
        <div id="rules-list" style="display: flex; flex-direction: column; gap: 8px;"></div>
      </div>
    </div>
  `;

  // === LÓGICA DE ABAS E HEADER ===
  const headerActions = document.getElementById('set-header-actions');
  
  function setupHeaderForTab(tabId) {
    if (tabId === 'config') {
      headerActions.innerHTML = '';
    } else if (tabId === 'categorias') {
      headerActions.innerHTML = `<button class="btn btn-primary" id="new-cat-btn">+ Nova Categoria</button>`;
      document.getElementById('new-cat-btn').onclick = () => openCategoryModal(null, loadCategoriesTab);
    } else if (tabId === 'regras') {
      headerActions.innerHTML = `<button class="btn btn-primary" id="new-rule-btn">+ Nova Regra</button>`;
      document.getElementById('new-rule-btn').onclick = () => openRuleModal(loadRulesTab);
    }
  }

  container.querySelectorAll('.sub-tab').forEach(tab => {
    tab.onclick = () => {
      container.querySelectorAll('.sub-tab').forEach(t => t.classList.remove('active'));
      document.getElementById('tab-config').style.display = 'none';
      document.getElementById('tab-categorias').style.display = 'none';
      document.getElementById('tab-regras').style.display = 'none';
      
      tab.classList.add('active');
      const tabId = tab.dataset.tab;
      document.getElementById(`tab-${tabId}`).style.display = tabId === 'config' ? 'block' : 'flex';
      setupHeaderForTab(tabId);

      if (tabId === 'regras') loadRulesTab();
    };
  });

  setupHeaderForTab('config');
  bindConfigEvents(container);
  await loadCategoriesTab();
}

// ============================================================================
// CONFIGURAÇÕES GERAIS
// ============================================================================
function bindConfigEvents(container) {
  // Save URL/secret on blur
  const saveUrlAndSecret = () => {
    syncService.saveConfig({
      url:    document.getElementById('sheets-url')?.value,
      secret: document.getElementById('sheets-secret')?.value,
    });
  };
  document.getElementById('sheets-url')?.addEventListener('blur', saveUrlAndSecret);
  document.getElementById('sheets-secret')?.addEventListener('blur', saveUrlAndSecret);

  // Auto-sync
  document.getElementById('auto-sync-toggle')?.addEventListener('change', (e) => {
    localStorage.setItem('autoSyncEnabled', e.target.checked ? 'true' : 'false');
    showToast(e.target.checked ? '☁️ Sync automático ativado!' : 'Sync automático desativado');
  });

  // Dark mode
  document.getElementById('dark-mode-toggle')?.addEventListener('change', (e) => {
    store.setState('theme', e.target.checked ? 'dark' : 'light');
  });

  // Test Conn, Push, Pull
  document.getElementById('btn-test-conn')?.addEventListener('click', async () => {
    saveUrlAndSecret();
    setSyncLoading(true, 'Testando conexão...');
    try {
      const msg = await syncService.testConnection();
      setSyncSuccess('🔌 Conexão OK!', msg);
      showToast('Conexão funcionando!', 'success');
    } catch (err) {
      setSyncError('Falha', err.message);
    }
  });

  document.getElementById('btn-push-sheets')?.addEventListener('click', async () => {
    saveUrlAndSecret();
    setSyncLoading(true, 'Enviando dados...');
    try {
      const r = await syncService.pushToSheets();
      setSyncSuccess('✅ Enviado!', `${r.totals.transactions} transações sincronizadas`);
    } catch (err) {
      setSyncError('Erro', err.message);
    }
  });

  document.getElementById('btn-pull-sheets')?.addEventListener('click', async () => {
    if(!confirm('Importar da planilha irá SUBSTITUIR os dados locais. Continuar?')) return;
    saveUrlAndSecret();
    setSyncLoading(true, 'Importando dados...');
    try {
      await syncService.pullFromSheets();
      setSyncSuccess('✅ Importado!', 'Dados atualizados a partir do Sheets');
      store.setState('transactionsUpdated', Date.now());
    } catch (err) {
      setSyncError('Erro', err.message);
    }
  });

  // Export / Import
  document.getElementById('export-btn')?.addEventListener('click', async () => {
    try { await backupService.exportJSON(); showToast('Backup exportado!', 'success'); renderSettings(container); }
    catch (err) { showToast('Erro', 'error'); }
  });

  document.getElementById('import-btn')?.addEventListener('click', () => {
    document.getElementById('import-file-input').click();
  });

  document.getElementById('import-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!confirm('Importar irá substituir TODOS os dados. Continuar?')) { e.target.value = ''; return; }
    try {
      await backupService.importJSON(file);
      showToast('Restaurado!', 'success');
      store.setState('transactionsUpdated', Date.now());
      renderSettings(container);
    } catch (err) {
      showToast(err.message, 'error');
    }
    e.target.value = '';
  });
}

// Sync UI Helpers
function setSyncLoading(active, message) {
  const spinner = document.getElementById('sync-spinner'),
        title = document.getElementById('sync-status-title'),
        sub = document.getElementById('sync-status-sub'),
        icon = document.getElementById('sync-status-icon'),
        bar = document.getElementById('sync-status-bar'),
        errEl = document.getElementById('sync-detail-error');

  if(errEl) errEl.style.display = 'none';
  if(!bar) return;
  bar.style.borderColor = 'var(--border-color)';
  bar.style.background  = 'var(--bg-tertiary)';
  if (icon) icon.textContent = '⏳';
  if (title) title.textContent = message || 'Sincronizando...';
  if (sub) sub.textContent = '';
  if (spinner) spinner.style.display = active ? '' : 'none';

  ['btn-push-sheets', 'btn-pull-sheets'].forEach(id => {
    const btn = document.getElementById(id);
    if(btn) btn.disabled = active;
  });
}

function setSyncSuccess(title, sub) {
  setSyncLoading(false);
  const bar = document.getElementById('sync-status-bar'),
        icon = document.getElementById('sync-status-icon'),
        t = document.getElementById('sync-status-title'),
        s = document.getElementById('sync-status-sub');
  if(!bar) return;
  bar.style.borderColor = 'var(--color-income)';
  bar.style.background  = 'var(--color-income-light)';
  if(icon) icon.textContent = '✅';
  if(t) t.textContent = title;
  if(s) s.textContent = sub;
}

function setSyncError(title, errMessage) {
  setSyncLoading(false);
  const bar = document.getElementById('sync-status-bar'),
        icon = document.getElementById('sync-status-icon'),
        t = document.getElementById('sync-status-title'),
        detailEl = document.getElementById('sync-detail-error');
  if(!bar) return;
  bar.style.borderColor = 'var(--color-expense)';
  bar.style.background  = 'var(--color-expense-light)';
  if(icon) icon.textContent = '❌';
  if(t) t.textContent = title;
  
  if (detailEl && errMessage) {
    detailEl.textContent = errMessage;
    detailEl.style.display = '';
  }
}


// ============================================================================
// CATEGORIAS
// ============================================================================
async function loadCategoriesTab() {
  const categories = await categoriesService.getAll();
  const expense = categories.filter(c => c.type === 'expense');
  const income  = categories.filter(c => c.type === 'income');

  const renderList = (list, containerId) => {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (list.length === 0) {
      el.innerHTML = `<div class="empty-state" style="padding:24px 0"><div class="empty-state-icon">📂</div><div class="empty-state-title">Nenhuma categoria</div></div>`;
      return;
    }
    el.innerHTML = list.map(c => `
      <div class="category-item" data-cat='${JSON.stringify(c).replace(/'/g,"&#39;")}'>
        <div class="category-emoji-badge" style="background:${c.color}22">${c.emoji}</div>
        <div class="category-info">
          <div class="category-name">${c.name}</div>
          <div class="category-type">${c.type === 'expense' ? 'Despesa' : 'Receita'}</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary btn-icon edit-cat-btn" title="Editar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn btn-danger btn-icon delete-cat-btn" title="Excluir" data-id="${c.id}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
          </button>
        </div>
      </div>
    `).join('');

    el.querySelectorAll('.edit-cat-btn').forEach((btn, i) => {
      btn.onclick = () => openCategoryModal(list[i], loadCategoriesTab);
    });
    el.querySelectorAll('.delete-cat-btn').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('Excluir esta categoria?')) return;
        await categoriesService.delete(Number(btn.dataset.id));
        showToast('Categoria excluída', 'warning');
        loadCategoriesTab();
      };
    });
  };

  renderList(expense, 'cats-expense');
  renderList(income, 'cats-income');
}

function openCategoryModal(editData, onSave) {
  const isEdit = !!editData;
  let selectedEmoji = editData?.emoji || '📦';
  let selectedColor = editData?.color || '#4A90D9';

  const html = `
    <div class="modal-header">
      <h2 class="modal-title">${isEdit ? 'Editar Categoria' : 'Nova Categoria'}</h2>
      <button class="close-btn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label class="form-label">Nome</label>
        <input type="text" id="cat-name" class="form-input" placeholder="Ex: Alimentação" value="${editData?.name || ''}" />
      </div>
      <div class="form-group">
        <label class="form-label">Tipo</label>
        <select id="cat-type" class="form-input form-select">
          <option value="expense" ${editData?.type !== 'income' ? 'selected' : ''}>Despesa</option>
          <option value="income"  ${editData?.type === 'income' ? 'selected' : ''}>Receita</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Emoji</label>
        <div style="display:flex;flex-wrap:wrap;gap:6px;max-height:120px;overflow-y:auto;margin-top:4px;" id="emoji-grid">
          ${CATEGORY_EMOJIS.map(e => `
            <button type="button" style="font-size:22px;width:38px;height:38px;border-radius:8px;border:2px solid ${e === selectedEmoji ? 'var(--color-primary)' : 'transparent'};background:var(--bg-tertiary);cursor:pointer;transition:all 0.15s;" data-emoji="${e}">${e}</button>
          `).join('')}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Cor</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${['#E74C3C','#E67E22','#F39C12','#27AE60','#16A085','#2980B9','#8E44AD','#E91E63','#00BCD4','#78909C'].map(c => `
            <div style="width:28px;height:28px;border-radius:50%;background:${c};cursor:pointer;border:3px solid ${editData?.color === c ? '#0F172A' : 'transparent'};transition:all 0.15s;" data-color="${c}" class="cat-color-dot"></div>
          `).join('')}
        </div>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" style="margin-left:auto" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="cat-save-btn">${isEdit ? 'Salvar' : 'Criar'}</button>
    </div>
  `;
  openModal(html);

  document.getElementById('emoji-grid').addEventListener('click', e => {
    const btn = e.target.closest('[data-emoji]');
    if (!btn) return;
    selectedEmoji = btn.dataset.emoji;
    document.querySelectorAll('#emoji-grid button').forEach(b => b.style.borderColor = 'transparent');
    btn.style.borderColor = 'var(--color-primary)';
  });

  document.querySelectorAll('.cat-color-dot').forEach(dot => {
    dot.onclick = () => {
      selectedColor = dot.dataset.color;
      document.querySelectorAll('.cat-color-dot').forEach(d => d.style.borderColor = 'transparent');
      dot.style.borderColor = '#0F172A';
    };
  });

  document.getElementById('cat-save-btn').onclick = async () => {
    const name = document.getElementById('cat-name').value.trim();
    if (!name) { showToast('Informe o nome', 'error'); return; }
    const data = { name, type: document.getElementById('cat-type').value, emoji: selectedEmoji, color: selectedColor };
    try {
      if (isEdit) await categoriesService.update({ ...editData, ...data });
      else await categoriesService.create(data);
      closeModal();
      showToast(isEdit ? 'Categoria atualizada!' : 'Categoria criada!', 'success');
      onSave?.();
    } catch (err) {
      showToast('Erro ao salvar categoria', 'error');
    }
  };
}

// ============================================================================
// REGRAS DE IMPORTAÇÃO
// ============================================================================
async function loadRulesTab() {
  const rules = await importRulesService.getAll();
  const listEl = document.getElementById('rules-list');
  
  if (rules.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state" style="padding: 24px 0;">
        <div class="empty-state-icon">🧠</div>
        <div class="empty-state-title">Nenhuma Regra Criada</div>
        <div class="empty-state-text">As regras ensinam o app a categorizar e limpar nomes automaticamente durante a importação.</div>
      </div>
    `;
    return;
  }

  const [categories, cards] = await Promise.all([
    categoriesService.getAll(),
    creditCardsService.getAllCards()
  ]);

  const catMap = {}; categories.forEach(c => catMap[c.id] = c);
  const cardMap = {}; cards.forEach(c => cardMap[c.id] = c);

  listEl.innerHTML = rules.map(r => {
    let actionText = '';
    const cat = r.category_id ? catMap[r.category_id] : null;
    const card = r.credit_card_id ? cardMap[r.credit_card_id] : null;

    if (r.action === 'ignore') actionText = '<span style="color:var(--color-expense)">Ignorar e ocultar da lista</span>';
    else if (r.action === 'categorize') actionText = `Apenas Categorizar como <b>${cat ? cat.emoji + ' ' + cat.name : 'ND'}</b>`;
    else if (r.action === 'clean_text') actionText = `Renomear para <b>"${r.new_name}"</b> ${cat ? 'e cat. <b>' + cat.name + '</b>' : ''}`;
    else if (r.action === 'card_statement') actionText = `Pagamento de Fatura <b>${card ? card.name : 'ND'}</b>`;

    return `
      <div style="background:var(--bg-secondary); border: 1px solid var(--border-color); border-radius:8px; padding:12px; display:flex; justify-content:space-between; align-items:center;">
        <div>
          <div style="font-weight:600; font-size:13px; color:var(--text-primary); margin-bottom: 4px;">
            SE o extrato contiver <span style="background:var(--bg-tertiary); padding: 2px 6px; border-radius: 4px; font-family: monospace;">${r.condition}</span>
          </div>
          <div style="font-size:12px; color:var(--text-secondary);">
            ➔ ${actionText}
          </div>
        </div>
        <button class="btn btn-danger btn-icon del-rule-btn" data-id="${r.id}" title="Excluir regra">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
        </button>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('.del-rule-btn').forEach(btn => {
    btn.onclick = async () => {
      if(confirm('Excluir esta regra automática?')) {
        await importRulesService.delete(Number(btn.dataset.id));
        showToast('Regra excluída', 'success');
        loadRulesTab();
      }
    };
  });
}

async function openRuleModal(onSave) {
  const [categories, cards] = await Promise.all([
    categoriesService.getAll(),
    creditCardsService.getAllCards()
  ]);

  const html = `
    <div class="modal-header">
      <h2 class="modal-title">Nova Regra de Importação</h2>
      <button class="close-btn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label class="form-label">Palavra-chave (no extrato)</label>
        <input type="text" id="rule-condition" class="form-input" placeholder="Ex: UBER, IFOOD, TARIFA..." />
      </div>

      <div class="form-group">
        <label class="form-label">Ação a realizar</label>
        <select id="rule-action" class="form-input form-select">
          <option value="clean_text">Limpar Nome + Categorizar</option>
          <option value="categorize">Apenas Categorizar</option>
          <option value="ignore">Ignorar Transação (Ocultar)</option>
          <option value="card_statement">Fatura de Cartão de Crédito</option>
        </select>
      </div>

      <div id="rule-details">
        <!-- Renderizado dinamicamente via JS abaixo -->
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" style="margin-left:auto" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="rule-save-btn">Salvar Regra</button>
    </div>
  `;
  openModal(html);

  const actionSelect = document.getElementById('rule-action');
  const detailsContainer = document.getElementById('rule-details');

  const catOptions = categories.map(c => `<option value="${c.id}">${c.emoji} ${c.name}</option>`).join('');
  const cardOptions = cards.map(c => `<option value="${c.id}">${c.name}</option>`).join('');

  function renderDetails() {
    const act = actionSelect.value;
    let out = '';
    
    if (act === 'clean_text') {
      out = `
        <div class="form-group">
          <label class="form-label">Novo Nome Limpo</label>
          <input type="text" id="rule-new-name" class="form-input" placeholder="Ex: Uber" />
        </div>
        <div class="form-group">
          <label class="form-label">Categoria Alvo</label>
          <select id="rule-cat-id" class="form-input form-select">
            <option value="">(Não mudar)</option>
            ${catOptions}
          </select>
        </div>
      `;
    } else if (act === 'categorize') {
      out = `
        <div class="form-group">
          <label class="form-label">Categoria Alvo</label>
          <select id="rule-cat-id" class="form-input form-select">
            ${catOptions}
          </select>
        </div>
      `;
    } else if (act === 'card_statement') {
      out = `
        <div class="form-group">
          <label class="form-label">Cartão Referente à Fatura</label>
          <select id="rule-card-id" class="form-input form-select">
            ${cardOptions}
          </select>
        </div>
         <div class="form-group">
          <label class="form-label">Limpar Nome (Opcional)</label>
          <input type="text" id="rule-new-name" class="form-input" placeholder="Ex: Fatura Nubank" />
        </div>
      `;
    } else {
      out = `<div style="font-size:12px; color:var(--text-secondary);">Transações com esta palavra serão filtradas e não aparecerão na importação.</div>`;
    }

    detailsContainer.innerHTML = out;
  }

  actionSelect.addEventListener('change', renderDetails);
  renderDetails();

  document.getElementById('rule-save-btn').onclick = async () => {
    const condition = document.getElementById('rule-condition').value.trim();
    if (!condition) return showToast('Preencha a palavra-chave', 'error');

    const action = actionSelect.value;
    const catId = document.getElementById('rule-cat-id')?.value;
    const cardId = document.getElementById('rule-card-id')?.value;
    const newName = document.getElementById('rule-new-name')?.value.trim();

    try {
      await importRulesService.create({
        condition,
        match_type: 'contains',
        action,
        category_id: catId ? Number(catId) : null,
        credit_card_id: cardId ? Number(cardId) : null,
        new_name: newName || null
      });
      closeModal();
      showToast('Regra criada com sucesso!', 'success');
      onSave?.();
    } catch (err) {
      showToast('Erro ao salvar', 'error');
    }
  };
}
