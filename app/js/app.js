/**
 * APP.JS — Main entry point
 * Router + initialization
 */

import { initDB } from './db/database.js';
import { store } from './store/store.js';
import { accountsService, categoriesService, recurrencesService, institutionsService } from './services/services.js';
import { showToast } from './components/toast.js';
import { openTransactionModal } from './screens/quickEntry.js';
import { syncService } from './services/syncService.js';

// Auto-sync: debounce timer
let autoSyncTimer = null;

function scheduleAutoSync() {
  if (localStorage.getItem('autoSyncEnabled') === 'false') return; // somente desativa se explicitamente false
  if (!syncService.getConfig().url) return;
  clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(async () => {
    try {
      const result = await syncService.pushToSheets();
      showToast(`☁️ Sync automático: ${result.totals.transactions} transações`, 'success');
      // Update sidebar info
      const el = document.getElementById('last-backup-info');
      if (el) el.textContent = `Sync: ${new Date().toLocaleDateString('pt-BR')}`;
    } catch (err) {
      console.warn('[AutoSync] Falhou:', err.message);
      // Don't show error toast for auto-sync failures to avoid spamming
    }
  }, 5000); // 5s debounce — waits for user to finish entering data
}

// Screen renderers
import { renderDashboard }     from './screens/dashboard.js';
import { renderTransactions }  from './screens/transactions.js';
import { renderPlanning }      from './screens/planning.js';
import { renderReports }       from './screens/reports.js';
import { renderSettings }      from './screens/settings.js';

const SCREENS = {
  'dashboard':    renderDashboard,
  'transactions': renderTransactions,
  'planning':     renderPlanning,
  'reports':      renderReports,
  'settings':     renderSettings,
};

// ============================================================
// Navigation
// ============================================================
async function navigate(screenName) {
  const renderer = SCREENS[screenName];
  if (!renderer) return;

  // Update nav
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.screen === screenName);
  });

  store.setState('currentScreen', screenName);

  const container = document.getElementById('screen-container');
  container.innerHTML = '<div class="loading-screen"><div class="loading-spinner"></div></div>';

  try {
    await renderer(container);
  } catch (err) {
    console.error(`Error rendering screen "${screenName}":`, err);
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">⚠️</div>
        <div class="empty-state-title">Erro ao carregar tela</div>
        <div class="empty-state-text">${err.message || 'Tente novamente.'}</div>
        <button class="btn btn-primary" onclick="location.reload()">Recarregar</button>
      </div>
    `;
    showToast('Erro ao carregar tela', 'error');
  }
}

// ============================================================
// Check recurrences on month change
// ============================================================
async function checkRecurrences() {
  const month = store.getState('currentMonth');
  try {
    const suggestions = await recurrencesService.checkAndSuggest(month);
    if (suggestions.length > 0) {
      const names = suggestions.map(s => s.name).join(', ');
      const confirmed = confirm(
        `Criar despesas recorrentes para este mês?\n\n${names}`
      );
      if (confirmed) {
        for (const rec of suggestions) {
          await recurrencesService.createFromRecurrence(rec, month);
        }
        showToast(`${suggestions.length} despesas recorrentes criadas!`, 'success');
        store.setState('transactionsUpdated', Date.now());
      }
    }
  } catch (e) {
    // Silently fail
  }
}

// ============================================================
// Update sidebar backup info
// ============================================================
function updateBackupInfo() {
  const el = document.getElementById('last-backup-info');
  if (!el) return;
  const d = localStorage.getItem('lastBackupDate');
  if (d) {
    el.textContent = `Backup: ${new Date(d).toLocaleDateString('pt-BR')}`;
  } else {
    el.textContent = 'Sem backup recente';
  }
}

// ============================================================
// Check overdue alerts
// ============================================================
async function checkOverdueAlerts() {
  try {
    const payables = await import('./services/services.js').then(m =>
      m.transactionsService.getUpcomingPayables(0)
    );
    const overdue = payables.filter(p => p.status === 'overdue' && !p.is_paid);
    if (overdue.length > 0) {
      const badge = document.getElementById('payables-nav-badge') ||
        (() => {
          const el = document.querySelector('[data-screen="payables"]');
          if (!el) return null;
          const b = document.createElement('span');
          b.id = 'payables-nav-badge';
          b.className = 'nav-badge';
          el.appendChild(b);
          return b;
        })();
      if (badge) badge.textContent = overdue.length;
    }
  } catch (e) {}
}

// ============================================================
// Boot
// ============================================================
async function boot() {
  try {
    await initDB();

    // Seed default data for first launch
    await Promise.all([
      institutionsService.seedDefaults(),
      categoriesService.seedDefaults(),
      accountsService.seedDefaults(),
    ]);

    // Setup sidebar navigation
    document.querySelectorAll('.nav-item').forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        navigate(el.dataset.screen || 'dashboard');
      });
    });

    // FAB — quick entry
    document.getElementById('fab-quick-entry')?.addEventListener('click', () => {
      openTransactionModal();
    });

    // Listen for transaction updates → update backup info, alerts, and auto-sync
    store.subscribe('transactionsUpdated', () => {
      updateBackupInfo();
      checkOverdueAlerts();
      scheduleAutoSync();
    });

    updateBackupInfo();

    // Navigate to dashboard
    await navigate('dashboard');

    // Check recurrences after dashboard renders
    setTimeout(checkRecurrences, 1000);
    setTimeout(checkOverdueAlerts, 500);

    // Auto-sync on boot: push data to Google Sheets 10s after opening
    setTimeout(() => scheduleAutoSync(), 10000);

  } catch (err) {
    console.error('Boot error:', err);
    document.getElementById('screen-container').innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">💔</div>
        <div class="empty-state-title">Erro ao inicializar o app</div>
        <div class="empty-state-text">${err.message}</div>
        <button class="btn btn-primary" onclick="location.reload()">Tentar Novamente</button>
      </div>
    `;
  }
}

// Start
boot();
