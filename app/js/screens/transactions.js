/**
 * TRANSACTIONS SCREEN
 */

import {
  transactionsService,
  categoriesService,
  accountsService,
  balancesService,
  importService,
  creditCardsService,
  institutionsService,
  importRulesService,
} from "../services/services.js";
import { store } from "../store/store.js";
import {
  formatCurrency,
  formatDate,
  formatMonthLabel,
  getMonthOffset,
  categoryStyle,
  daysUntil,
  ACCOUNT_COLORS,
  extractTags,
  removeTags,
} from "../utils.js";
import { openTransactionModal } from "./quickEntry.js";
import { openModal, closeModal } from "../components/modal.js";
import { showToast } from "../components/toast.js";

export async function renderTransactions(container) {
  const month = store.getState("currentMonth");

  container.innerHTML = `
    <div class="animate-fade-in">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Transações & Contas</h1>
          <p class="screen-subtitle" id="txn-subtitle">Gestão diária, vencimentos e contas bancárias</p>
        </div>
        <div class="screen-actions" id="header-actions">
          <!-- Renderizado dinamicamente por aba -->
        </div>
      </div>

      <!-- Abas Internas -->
      <div class="sub-tabs">
        <div class="sub-tab active" data-tab="extrato">Extrato</div>
        <div class="sub-tab" data-tab="apagar">A Pagar</div>
        <div class="sub-tab" data-tab="contas">Minhas Contas</div>
      </div>

      <!-- Aba: EXTRATO -->
      <div id="tab-extrato" class="tab-content active">
        <div class="filter-bar">
          <div class="search-wrapper">
            <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
            <input type="text" id="txn-search" class="search-input" placeholder="Buscar transações..." />
          </div>
          <select id="txn-filter-tag" class="form-input form-select" style="width:100%; max-width: 140px;" title="Filtrar por Tag">
            <option value="">Todas as Tags</option>
          </select>
          <select id="txn-filter-type" class="form-input form-select" style="width:auto;min-width:140px;">
            <option value="">Todos os tipos</option>
            <option value="expense">Despesas</option>
            <option value="income">Receitas</option>
          </select>
        </div>
        <div id="txn-list-container"></div>
      </div>

      <!-- Aba: A PAGAR -->
      <div id="tab-apagar" class="tab-content">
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

      <!-- Aba: CONTAS -->
      <div id="tab-contas" class="tab-content">
        <div class="accounts-grid" id="accounts-grid"></div>
      </div>
    </div>
  `;

  let allTxns = [],
    categories = [],
    accountsList = [];

  const loadExtrato = async () => {
    const m = store.getState("currentMonth");
    [allTxns, categories, accountsList] = await Promise.all([
      transactionsService.getByMonth(m),
      categoriesService.getAll(),
      accountsService.getAll(),
    ]);

    // Extrair "Tags" únicas do mês para popular o filtro
    const uniqueTags = new Set();
    allTxns.forEach(t => {
       const tags = extractTags(t.description);
       tags.forEach(tag => uniqueTags.add(tag));
    });

    const tagSelect = document.getElementById("txn-filter-tag");
    if (tagSelect) {
      const currentVal = tagSelect.value;
      tagSelect.innerHTML = `<option value="">Todas as Tags</option>` + 
        Array.from(uniqueTags).sort().map(tg => `<option value="${tg}">${tg}</option>`).join("");
      tagSelect.value = uniqueTags.has(currentVal) ? currentVal : "";
    }

    renderList(allTxns, categories, accountsList);
  };

  const loadAll = async () => {
    await loadExtrato();
    await loadPayables();
    await loadAccountsTab();
  };

  await loadAll();
  store.subscribe("transactionsUpdated", () => loadAll());

  // === LÓGICA DE ABAS E HEADER ===
  const headerActions = document.getElementById("header-actions");
  const monthNavHTML = `
    <div class="month-nav">
      <button class="month-nav-btn" id="txn-prev"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg></button>
      <span class="month-nav-label" id="txn-month-label">${formatMonthLabel(month)}</span>
      <button class="month-nav-btn" id="txn-next"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg></button>
    </div>
  `;
  const extraBtnHTML = (text, id) => `
    <button class="btn btn-primary" id="${id}">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      ${text}
    </button>
  `;
  const importBtnHTML = `
    <button class="btn btn-secondary" id="import-txn-btn" title="Importar OFX/CSV">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
      Importar
    </button>
  `;

  function setupHeaderForTab(tabId) {
    if (tabId === "extrato") {
      headerActions.innerHTML =
        monthNavHTML + importBtnHTML + extraBtnHTML("Nova", "new-txn-btn");

      const m = store.getState("currentMonth");
      document.getElementById("txn-month-label").textContent =
        formatMonthLabel(m);

      document.getElementById("txn-prev").onclick = () => {
        store.setState(
          "currentMonth",
          getMonthOffset(store.getState("currentMonth"), -1),
        );
        document.getElementById("txn-month-label").textContent =
          formatMonthLabel(store.getState("currentMonth"));
        loadExtrato();
      };
      document.getElementById("txn-next").onclick = () => {
        store.setState(
          "currentMonth",
          getMonthOffset(store.getState("currentMonth"), 1),
        );
        document.getElementById("txn-month-label").textContent =
          formatMonthLabel(store.getState("currentMonth"));
        loadExtrato();
      };
      document.getElementById("new-txn-btn").onclick = () =>
        openTransactionModal();
      document.getElementById("import-txn-btn").onclick = () =>
        openImportModal();
    } else if (tabId === "contas") {
      headerActions.innerHTML = extraBtnHTML("Nova Conta", "new-account-btn");
      document.getElementById("new-account-btn").onclick = () =>
        openAccountModal(null, loadAccountsTab);
    } else {
      // A pagar: sem actions específicas no topo
      headerActions.innerHTML = "";
    }
  }

  setupHeaderForTab("extrato"); // Default

  // Tab switching
  container.querySelectorAll(".sub-tab").forEach((tab) => {
    tab.onclick = () => {
      container
        .querySelectorAll(".sub-tab")
        .forEach((t) => t.classList.remove("active"));
      container
        .querySelectorAll(".tab-content")
        .forEach((c) => c.classList.remove("active"));

      tab.classList.add("active");
      const tabId = tab.dataset.tab;
      document.getElementById(`tab-${tabId}`).classList.add("active");
      setupHeaderForTab(tabId);
    };
  });

  // Search + filter
  const applyFilter = () => {
    const q = document.getElementById("txn-search")?.value.toLowerCase() || "";
    const typeF = document.getElementById("txn-filter-type")?.value || "";
    const tagF = document.getElementById("txn-filter-tag")?.value || "";

    const catMap = {};
    categories.forEach((c) => {
      catMap[c.id] = c;
    });

    const filtered = allTxns.filter((t) => {
      const descT = (t.description || "").toLowerCase();
      
      const matchQ =
        !q ||
        descT.includes(q) ||
        (catMap[t.category_id]?.name || "").toLowerCase().includes(q);
      const matchType = !typeF || t.type === typeF;
      const matchTag = !tagF || descT.includes(tagF);
      
      return matchQ && matchType && matchTag;
    });
    renderList(filtered, categories, accountsList);
  };

  document.getElementById("txn-search")?.addEventListener("input", applyFilter);
  document.getElementById("txn-filter-tag")?.addEventListener("change", applyFilter);
  document.getElementById("txn-filter-type")?.addEventListener("change", applyFilter);
}

// ============================================================================
// LÓGICA: EXTRATO (Transactions)
// ============================================================================

function renderList(txns, categories, accounts) {
  const catMap = {};
  categories.forEach((c) => {
    catMap[c.id] = c;
  });
  const accMap = {};
  accounts.forEach((a) => {
    accMap[a.id] = a;
  });

  const container = document.getElementById("txn-list-container");
  if (!container) return;

  if (txns.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📋</div>
        <div class="empty-state-title">Nenhuma transação encontrada</div>
        <div class="empty-state-text">Registre uma transação usando o botão Nova ou o FAB (+).</div>
      </div>
    `;
    return;
  }

  // Group by date
  const groups = {};
  txns.forEach((t) => {
    const d = t.date || "Sem data";
    if (!groups[d]) groups[d] = [];
    groups[d].push(t);
  });

  const html = Object.entries(groups)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, items]) => {
      const dayTotal = items.reduce(
        (s, t) => s + (t.type === "income" ? t.amount : -t.amount),
        0,
      );
      return `
      <div class="transactions-date-group">
        <div class="date-group-header">
          <span>${formatDate(date)}</span>
          <span style="color:${dayTotal >= 0 ? "var(--color-income)" : "var(--color-expense)"}">
            ${dayTotal >= 0 ? "+" : ""}${formatCurrency(dayTotal)}
          </span>
        </div>
        ${items
          .map((t) => {
            const cat = catMap[t.category_id];
            const acc = accMap[t.account_id];
            const style = categoryStyle(cat);
            const isIncome = t.type === "income";
            const isTransfer = t.is_transfer;
            const txnJson = JSON.stringify(t).replace(/'/g, "&#39;");
            
            const tags = extractTags(t.description);
            const cleanDesc = removeTags(t.description) || "Sem descrição";

            return `
            <div class="transaction-item" style="position:relative;" data-txn='${txnJson}'>
              <div class="transaction-icon" style="background:${isTransfer ? "var(--color-transfer-light)" : style.bg}">
                ${isTransfer ? "🔄" : cat?.emoji || "📦"}
              </div>
              <div class="transaction-info">
                <div class="transaction-desc">
                  ${cleanDesc}
                  ${t.is_paid === false ? '<span style="font-size: 10px; background: var(--color-warning-subtle); color: var(--color-warning); padding: 1px 6px; border-radius: 4px; margin-left: 6px; font-weight: 700;">Em Aberto</span>' : ''}
                </div>
                <div class="transaction-meta">
                  ${acc ? acc.icon + " " + acc.name : ""}
                  ${cat && !isTransfer ? "· " + cat.name : ""}
                  ${isTransfer ? "· Transferência" : ""}
                </div>
                ${tags.length > 0 ? `
                  <div style="display: flex; gap: 4px; margin-top: 4px; flex-wrap: wrap;">
                    ${tags.map(tg => `<span style="font-size: 10px; background: var(--color-primary-subtle); color: var(--color-primary); padding: 2px 6px; border-radius: 10px; font-weight: 600;">${tg}</span>`).join('')}
                  </div>
                ` : ''}
              </div>
              <div class="transaction-amount ${isTransfer ? "transfer" : isIncome ? "income" : "expense"}">
                ${t.has_attachment ? '<span title="Possui anexo" style="font-size:12px; margin-right:4px;">📎</span>' : ''}
                ${isIncome ? "+" : "-"}${formatCurrency(t.amount)}
              </div>
              <div class="txn-actions">
                <button class="txn-edit-btn" title="Editar" data-txn='${txnJson}'>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button class="txn-delete-btn" title="Excluir"
                  data-id="${t.id}"
                  data-group="${t.transfer_group_id || ""}"
                  data-is-transfer="${isTransfer ? "1" : "0"}">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
                </button>
              </div>
            </div>
          `;
          })
          .join("")}
      </div>
    `;
    })
    .join("");

  container.innerHTML = `<div class="transactions-list-card">${html}</div>`;

  // Edit button
  container.querySelectorAll(".txn-edit-btn").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      try {
        openTransactionModal(JSON.parse(btn.dataset.txn));
      } catch (_) {}
    };
  });

  // Delete button — direct deletion with confirmation
  container.querySelectorAll(".txn-delete-btn").forEach((btn) => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      const isTransfer = btn.dataset.isTransfer === "1";
      const msg = isTransfer
        ? "Excluir esta transferência? As duas transações vinculadas serão removidas."
        : "Excluir esta transação?";
      if (!confirm(msg)) return;
      try {
        const row = btn.closest(".transaction-item");
        row.style.transition = "opacity 0.2s";
        row.style.opacity = "0";
        await new Promise((r) => setTimeout(r, 200));
        if (isTransfer && btn.dataset.group) {
          await transactionsService.deleteTransfer(btn.dataset.group);
        } else {
          const rawId = btn.dataset.id;
          const validId = isNaN(Number(rawId)) ? rawId : Number(rawId);
          await transactionsService.delete(validId);
        }
        store.setState("transactionsUpdated", Date.now());
      } catch (err) {
        console.error("Delete error:", err);
      }
    };
  });

  // Click on row body → open edit modal
  container.querySelectorAll(".transaction-item").forEach((el) => {
    el.onclick = (e) => {
      if (e.target.closest(".txn-actions")) return;
      try {
        openTransactionModal(JSON.parse(el.dataset.txn));
      } catch (_) {}
    };
  });
}

// ============================================================================
// LÓGICA: CONTAS A PAGAR (Payables)
// ============================================================================
async function loadPayables() {
  const list = document.getElementById("payables-list");
  if (!list) return;

  const [payables, categories, accountsList] = await Promise.all([
    transactionsService.getUpcomingPayables(60),
    categoriesService.getAll(),
    accountsService.getAll(),
  ]);

  const catMap = {};
  categories.forEach((c) => {
    catMap[c.id] = c;
  });
  const accMap = {};
  accountsList.forEach((a) => {
    accMap[a.id] = a;
  });

  const overdue = payables.filter((p) => p.status === "overdue" && !p.is_paid);
  const upcoming7 = payables.filter(
    (p) => p.status === "upcoming" && !p.is_paid && daysUntil(p.due_date) <= 7,
  );
  const totalPending = payables
    .filter((p) => !p.is_paid)
    .reduce((s, p) => s + p.amount, 0);

  const elOverdue = document.getElementById("payable-overdue-count");
  const elUpcom = document.getElementById("payable-upcoming-count");
  const elTot = document.getElementById("payable-total");

  if (elOverdue) elOverdue.textContent = overdue.length;
  if (elUpcom) elUpcom.textContent = upcoming7.length;
  if (elTot) elTot.textContent = formatCurrency(totalPending);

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

  list.innerHTML = payables
    .map((p) => {
      const cat = catMap[p.category_id];
      const acc = accMap[p.account_id];
      const style = categoryStyle(cat);
      const days = daysUntil(p.due_date);
      let status = p.is_paid ? "paid" : p.status;
      let dueLabel = p.is_paid
        ? "Pago"
        : days < 0
          ? `Venceu há ${Math.abs(days)} dia(s)`
          : days === 0
            ? "Vence hoje!"
            : `${days} dia(s)`;

      return `
      <div class="payable-item">
        <div class="payable-status-dot ${status}"></div>
        <div class="transaction-icon" style="background:${style.bg}">${cat?.emoji || "📦"}</div>
        <div class="transaction-info">
          <div class="transaction-desc">${p.description || cat?.name || "Sem descrição"}</div>
          <div class="transaction-meta">${acc ? acc.icon + " " + acc.name : ""} · Vence: ${formatDate(p.due_date)}</div>
        </div>
        <div class="payable-due-date ${status}">${dueLabel}</div>
        <div class="transaction-amount expense" style="margin-left:12px;">${formatCurrency(p.amount)}</div>
        ${
          !p.is_paid
            ? `
          <button class="btn btn-success" style="margin-left:8px;padding:6px 12px;font-size:12px;" data-mark-paid="${p.id}">
            Pagar
          </button>
        `
            : `
          <button class="btn btn-secondary" style="margin-left:8px;padding:6px 12px;font-size:12px;" data-mark-unpaid="${p.id}">
            Desfazer
          </button>
        `
        }
      </div>
    `;
    })
    .join("");

  list.querySelectorAll("[data-mark-paid]").forEach((btn) => {
    btn.onclick = async () => {
      const rawId = btn.dataset.markPaid;
      const validId = isNaN(Number(rawId)) ? rawId : Number(rawId);
      await transactionsService.markPaid(validId, true);
      showToast("Marcado como pago!", "success");
      store.setState("transactionsUpdated", Date.now());
    };
  });

  list.querySelectorAll("[data-mark-unpaid]").forEach((btn) => {
    btn.onclick = async () => {
      const rawId = btn.dataset.markUnpaid;
      const validId = isNaN(Number(rawId)) ? rawId : Number(rawId);
      await transactionsService.markPaid(validId, false);
      showToast("Marcado como pendente", "warning");
      store.setState("transactionsUpdated", Date.now());
    };
  });
}

// ============================================================================
// LÓGICA: CONTAS BANCÁRIAS (Accounts)
// ============================================================================
async function loadAccountsTab() {
  const grid = document.getElementById("accounts-grid");
  if (!grid) return;

  const accountsList = await accountsService.getAll();

  if (accountsList.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <div class="empty-state-icon">🏦</div>
        <div class="empty-state-title">Nenhuma conta cadastrada</div>
        <div class="empty-state-text">Crie sua primeira conta para começar.</div>
      </div>
    `;
    return;
  }

  const cards = await Promise.all(
    accountsList.map(async (acc) => {
      const balance = await balancesService.getAccountBalance(acc.id);
      return { acc, balance };
    }),
  );

  grid.innerHTML = cards
    .map(
      ({ acc, balance }) => `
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
      <div class="account-card-name">${acc.icon || "🏦"} ${acc.name}</div>
      <div class="account-card-balance-label">Saldo atual</div>
      <div class="account-card-balance">${formatCurrency(balance)}</div>
    </div>
  `,
    )
    .join("");

  grid.querySelectorAll(".edit-acc-btn").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      openAccountModal(JSON.parse(btn.dataset.acc), loadAccountsTab);
    };
  });

  grid.querySelectorAll(".delete-acc-btn").forEach((btn) => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      if (
        !confirm("Excluir esta conta? As transações associadas permanecerão.")
      )
        return;
      const rawId = btn.dataset.id;
      const validId = isNaN(Number(rawId)) ? rawId : Number(rawId);
      await accountsService.delete(validId);
      showToast("Conta excluída", "warning");
      loadAccountsTab();
    };
  });
}

function getAccountTypeLabel(type) {
  const map = {
    checking: "Conta Corrente",
    savings: "Poupança",
    cash: "Dinheiro",
    investment: "Investimento",
    credit: "Crédito",
  };
  return map[type] || type;
}

function openAccountModal(editData, onSave) {
  const isEdit = !!editData;
  const html = `
    <div class="modal-header">
      <h2 class="modal-title">${isEdit ? "Editar Conta" : "Nova Conta"}</h2>
      <button class="close-btn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label class="form-label">Nome da Conta</label>
        <input type="text" id="acc-name" class="form-input" placeholder="Ex: Nubank, Dinheiro..." value="${editData?.name || ""}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Tipo</label>
          <select id="acc-type" class="form-input form-select">
            <option value="checking" ${editData?.type === "checking" ? "selected" : ""}>Conta Corrente</option>
            <option value="savings"  ${editData?.type === "savings" ? "selected" : ""}>Poupança</option>
            <option value="cash"     ${editData?.type === "cash" ? "selected" : ""}>Dinheiro</option>
            <option value="investment" ${editData?.type === "investment" ? "selected" : ""}>Investimento</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Ícone</label>
          <input type="text" id="acc-icon" class="form-input" placeholder="🏦" value="${editData?.icon || "🏦"}" maxlength="4" />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Saldo Inicial</label>
        <input type="number" id="acc-balance" class="form-input" placeholder="0,00" value="${editData?.initial_balance || 0}" step="0.01" />
      </div>
      <div class="form-group">
        <label class="form-label">Cor</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
          ${ACCOUNT_COLORS.map(
            (c) => `
            <div class="color-picker-dot" data-color="${c}" style="width:28px;height:28px;border-radius:50%;background:${c};cursor:pointer;border:3px solid ${editData?.color === c ? "#0F172A" : "transparent"};transition:all 0.15s;"></div>
          `,
          ).join("")}
        </div>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" style="margin-left:auto" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="acc-save-btn">${isEdit ? "Salvar" : "Criar Conta"}</button>
    </div>
  `;
  openModal(html);

  let selectedColor = editData?.color || ACCOUNT_COLORS[0];

  document.querySelectorAll(".color-picker-dot").forEach((dot) => {
    dot.onclick = () => {
      selectedColor = dot.dataset.color;
      document
        .querySelectorAll(".color-picker-dot")
        .forEach((d) => (d.style.border = "3px solid transparent"));
      dot.style.border = "3px solid #0F172A";
    };
  });

  document.getElementById("acc-save-btn").onclick = async () => {
    const name = document.getElementById("acc-name").value.trim();
    if (!name) {
      showToast("Informe o nome da conta", "error");
      return;
    }
    const data = {
      name,
      type: document.getElementById("acc-type").value,
      icon: document.getElementById("acc-icon").value || "🏦",
      initial_balance:
        parseFloat(document.getElementById("acc-balance").value) || 0,
      color: selectedColor,
    };
    try {
      if (isEdit) await accountsService.update({ ...editData, ...data });
      else await accountsService.create(data);
      closeModal();
      showToast(isEdit ? "Conta atualizada!" : "Conta criada!", "success");
      onSave?.();
    } catch (err) {
      showToast("Erro ao salvar conta", "error");
    }
  };
}

// ============================================================================
// LÓGICA: IMPORTAÇÃO (OFX / CSV)
// ============================================================================
let importedTxnsCache = [];

export function openImportModal() {
  const html = `
    <div class="modal-header">
      <h2 class="modal-title">Importar OFX / CSV</h2>
      <button class="close-btn"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    </div>
    <div class="modal-body" id="import-step-1">
      <div class="form-group">
        <label class="form-label">Arquivo de Extrato (.ofx ou .csv)</label>
        <div style="border: 2px dashed var(--border-color); border-radius: 12px; padding: 32px; text-align: center; cursor: pointer; transition: all 0.2s;" id="import-dropzone">
          <div style="font-size: 32px; margin-bottom: 12px;">📂</div>
          <div style="font-weight: 500; color: var(--text-primary); margin-bottom: 4px;">Clique para escolher um arquivo</div>
          <div style="font-size: 13px; color: var(--text-tertiary);">Formatos suportados: OFX, CSV</div>
          <input type="file" id="import-file" accept=".ofx,.csv" style="display: none;" />
        </div>
      </div>
    </div>
    <div class="modal-body" id="import-step-2" style="display:none; max-height:400px; padding:0; display:flex; flex-direction:column; overflow:hidden;">
      <div style="padding: 16px; border-bottom: 1px solid var(--border-color); background:var(--bg-secondary);">
        <div style="margin-bottom:16px; display:flex; gap:16px; border-bottom: 1px solid var(--border-color); padding-bottom: 16px;">
          <label style="display:flex; align-items:center; gap:8px; cursor:pointer;" class="form-label">
            <input type="radio" name="import-target" value="account" checked> 🏦 Conta Bancária
          </label>
          <label style="display:flex; align-items:center; gap:8px; cursor:pointer;" class="form-label">
            <input type="radio" name="import-target" value="card"> 💳 Cartão de Crédito
          </label>
        </div>
        
        <div style="display:flex; gap:16px;">
          <div class="form-group" style="flex:1; margin:0;" id="box-acc">
            <label class="form-label">Conta Destino</label>
            <select id="import-acc-select" class="form-input form-select"></select>
          </div>
          
          <div class="form-group" style="flex:1; margin:0; display:none;" id="box-card">
            <label class="form-label">Cartão de Crédito</label>
            <div style="display:flex; gap:8px;">
               <select id="import-card-select" class="form-input form-select" style="flex:1;"></select>
               <button class="btn btn-secondary" id="btn-quick-card" title="Criar Cartão Rápido" style="padding:0 12px;">+</button>
            </div>
          </div>
          
          <div class="form-group" style="flex:1; margin:0;">
            <label class="form-label">Categoria Padrão</label>
            <select id="import-cat-select" class="form-input form-select"></select>
          </div>
        </div>
      </div>
      <div id="import-preview-list" style="overflow-y:auto; flex:1; padding: 16px; background:var(--bg-tertiary);"></div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" style="margin-left:auto" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="import-action-btn" style="display:none;">Importar Lançamentos</button>
    </div>
  `;
  openModal(html);

  const dropzone = document.getElementById("import-dropzone");
  const fileInput = document.getElementById("import-file");

  dropzone.onclick = () => fileInput.click();
  dropzone.ondragover = (e) => {
    e.preventDefault();
    dropzone.style.borderColor = "var(--color-primary)";
  };
  dropzone.ondragleave = () => {
    dropzone.style.borderColor = "var(--border-color)";
  };
  dropzone.ondrop = (e) => {
    e.preventDefault();
    dropzone.style.borderColor = "var(--border-color)";
    if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
  };

  fileInput.onchange = (e) => {
    if (e.target.files.length) handleFile(e.target.files[0]);
  };

  async function handleFile(file) {
    if (!file) return;
    const isOfx = file.name.toLowerCase().endsWith(".ofx");
    const isCsv = file.name.toLowerCase().endsWith(".csv");

    if (!isOfx && !isCsv) {
      showToast("Formato não suportado. Envie OFX ou CSV.", "error");
      return;
    }

    try {
      const text = await file.text();
      importedTxnsCache = isOfx
        ? await importService.parseOFX(text)
        : await importService.parseCSV(text);

      if (importedTxnsCache.length === 0) {
        showToast("Nenhuma transação encontrada no arquivo.", "warning");
        return;
      }

      await setupPreviewStep();
    } catch (err) {
      console.error(err);
      showToast("Erro ao ler arquivo: " + err.message, "error");
    }
  }

  async function setupPreviewStep() {
    document.getElementById("import-step-1").style.display = "none";
    document.getElementById("import-step-2").style.display = "flex";

    const [accounts, categories, cards] = await Promise.all([
      accountsService.getAll(),
      categoriesService.getAll(),
      creditCardsService.getAllCards(),
    ]);

    const accSelect = document.getElementById("import-acc-select");
    accSelect.innerHTML = accounts
      .map((a) => `<option value="${a.id}">${a.name}</option>`)
      .join("");

    const cardSelect = document.getElementById("import-card-select");
    cardSelect.innerHTML = cards
      .map((c) => `<option value="${c.id}">${c.name}</option>`)
      .join("");

    const catSelect = document.getElementById("import-cat-select");
    catSelect.innerHTML = categories
      .map((c) => `<option value="${c.id}">${c.emoji} ${c.name}</option>`)
      .join("");

    const outrosCat = categories.find((c) => c.name.toLowerCase() === "outros");
    if (outrosCat) catSelect.value = outrosCat.id;

    // Toggle Box Visibility
    document.getElementsByName("import-target").forEach((r) => {
      r.addEventListener("change", (e) => {
        const isCard = e.target.value === "card";
        document.getElementById("box-acc").style.display = isCard
          ? "none"
          : "block";
        document.getElementById("box-card").style.display = isCard
          ? "block"
          : "none";
      });
    });

    document.getElementById("btn-quick-card").onclick = async () => {
      const insts = await institutionsService.getAll();
      const planningModule = await import("./planning.js?update=" + Date.now());
      planningModule.openCardModal(insts, async () => {
        const updatedCards = await creditCardsService.getAllCards();
        const selectEl = document.getElementById("import-card-select");
        selectEl.innerHTML = updatedCards
          .map((c) => `<option value="${c.id}">${c.name}</option>`)
          .join("");
        if (updatedCards.length > 0)
          selectEl.value = updatedCards[updatedCards.length - 1].id;
      });
    };

    // --- CONCILIAÇÃO INTELIGENTE E MOTOR DE REGRAS ---
    // 1. Aplica as regras de negócio salvas no banco
    importedTxnsCache = await importRulesService.applyRules(importedTxnsCache);
    
    // 2. Buscar todas as transações para verificação de duplicidade
    const allExistingTxns = await transactionsService.getAll();
    
    importedTxnsCache.forEach(imp => {
      // Tentar achar transação manual com mesmo valor e data próxima (±2 dias)
      const isDuplicate = allExistingTxns.some(ext => {
        if (ext.amount !== imp.amount) return false;
        if (ext.type !== imp.type) return false;
        
        const d1 = new Date(ext.date);
        const d2 = new Date(imp.date);
        const diffTime = Math.abs(d2 - d1);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        return diffDays <= 2;
      });
      
      if (isDuplicate) {
        imp.matched_txn = true;
        imp.skip_import = true; // Por padrão, pula duplicadas
      }
    });

    renderImportPreview();

    const actionBtn = document.getElementById("import-action-btn");
    actionBtn.style.display = "inline-flex";
    actionBtn.onclick = async () => {
      const targetType = document.querySelector(
        'input[name="import-target"]:checked',
      ).value;
      const catId = Number(catSelect.value);
      const isCard = targetType === "card";
      let destIdRaw = isCard ? cardSelect.value : accSelect.value;
      const destId = isNaN(Number(destIdRaw)) ? destIdRaw : Number(destIdRaw);

      if (!destId || !catId || destId === "") {
        showToast("Selecione o destino e categoria", "error");
        return;
      }

      actionBtn.disabled = true;
      actionBtn.textContent = "Importando...";

      let successCount = 0;
      let skippedCount = 0;
      let subCount = 0;
      try {
        for (const t of importedTxnsCache) {
          if (t.skip_import) {
            skippedCount++;
            continue;
          }
          if (t.description && t.description.includes('⭐ Assinatura Digital')) {
            subCount++;
          }
          if (isCard) {
            const instTotal = t.installment_total || 1;
            const current = t.installment_current || 1;

            if (instTotal > 1 && current === 1) {
              // Lançar parcela 1 com projeção futura automática via Service
              await creditCardsService.addPurchase({
                credit_card_id: destId,
                amount_cents: Math.round(t.estimated_total_amount * 100),
                description: t.description,
                category_id: catId,
                date: t.date,
                installments: instTotal,
              });
            } else if (instTotal > 1 && current > 1) {
              // Lançar parcela atual e projetar o restante isoladamente para o futuro
              const remaining = instTotal - current + 1;
              let baseDate = new Date(`${t.date}T12:00:00`);
              for (let i = 0; i < remaining; i++) {
                let d = new Date(baseDate.getTime());
                d.setMonth(d.getMonth() + i);
                await creditCardsService.addPurchase({
                  credit_card_id: destId,
                  amount_cents: Math.round(t.amount * 100),
                  description: `${t.description} (Parcela ${current + i}/${instTotal})`,
                  category_id: catId,
                  date: d.toISOString().split("T")[0],
                  installments: 1,
                });
              }
            } else {
              // A vista no cartão
              await creditCardsService.addPurchase({
                credit_card_id: destId,
                amount_cents: Math.round(t.amount * 100),
                description: t.description,
                category_id: catId,
                date: t.date,
                installments: 1,
              });
            }
            if (t.is_card_payment && t.target_credit_card_id) {
               // Ação de regra: Cartão de Crédito (Pagamento de Fatura)
               // Extrai o ano/mês da data
               const stmtMonth = t.date.slice(0, 7);
               await creditCardsService.payStatement(t.target_credit_card_id, stmtMonth, destId, Math.round(t.amount * 100), t.date);
            } else {
               // Conta Corrente Exato como estava
               await transactionsService.create({
                 amount: t.amount,
                 type: t.type,
                 description: t.description,
                 date: t.date,
                 account_id: destId,
                 category_id: t.category_id || catId, // Respeita a categorização da regra
                 is_paid: true,
                 status: "paid",
                 notes: "Importado via OFX/CSV",
               });
            }
          }
          successCount++;
        }

        store.setState("transactionsUpdated", Date.now());
        closeModal();
        let msg = `✅ ${successCount} transações importadas com sucesso!`;
        if (skippedCount > 0) {
          msg += ` (${skippedCount} ignoradas por duplicidade)`;
        }
        showToast(msg, "success");
        
        // Passar subCount para a UI em algum momento se quiser automatizar
        if (subCount > 0 && typeof window.checkSubscriptionsToRecurrences === 'function') {
           window.checkSubscriptionsToRecurrences(importedTxnsCache.filter(t => !t.skip_import));
        }
      } catch (err) {
        console.error("Erro Crítico no Importador:", err);
        showToast("Erro ao importar: " + err.message, "error");
        actionBtn.disabled = false;
        actionBtn.textContent = "Tentar Novamente";
      }
    };
  }

  function renderImportPreview() {
    const list = document.getElementById("import-preview-list");

    // 1. Renderiza os cards com os botões de ação
    list.innerHTML = importedTxnsCache
      .map((t, idx) => {
        const badge =
          t.installment_total > 1
            ? `<span style="background:var(--color-primary-subtle); color:var(--color-primary); font-size:10px; padding:2px 6px; border-radius:4px; margin-left:6px;">${t.installment_current}/${t.installment_total}</span>`
            : "";
        
        const dupBadge = t.matched_txn ? 
          `<span style="background:var(--color-warning); color:#fff; font-size:10px; padding:2px 6px; border-radius:4px; margin-left:6px; cursor:pointer;" class="dup-toggle-btn" data-idx="${idx}" title="Clique para ${t.skip_import ? 'importar' : 'ignorar'}">
            ${t.skip_import ? 'Ignorada (Duplicada)' : 'Mesclar Duplicada'}
          </span>` : '';

        return `
        <div class="transaction-item" style="${t.skip_import ? 'opacity: 0.5;' : ''}">
          <div class="transaction-info">
            <div class="transaction-desc" style="${t.skip_import ? 'text-decoration: line-through;' : ''}">${t.description}${badge}${dupBadge}</div>
            <div class="transaction-meta">${formatDate(t.date)}</div>
          </div>
          <div class="transaction-amount ${t.type}" style="${t.skip_import ? 'text-decoration: line-through;' : ''}">${t.type === "income" ? "+" : "-"}${formatCurrency(t.amount)}</div>
          
          <!-- Adicionamos os botões de ação (Editar e Excluir) -->
          <div class="txn-actions" style="opacity: 1;">
            <button class="txn-edit-btn" data-idx="${idx}" title="Editar">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="txn-delete-btn" data-idx="${idx}" title="Excluir">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
            </button>
          </div>
        </div>
      `;
      })
      .join("");

    // 2. Adiciona o evento de Excluir o item da lista
    list.querySelectorAll(".txn-delete-btn").forEach((btn) => {
      btn.onclick = (e) => {
        e.preventDefault();
        const idx = Number(btn.dataset.idx);

        // Remove o item do cache de importação
        importedTxnsCache.splice(idx, 1);

        // Atualiza a pré-visualização na tela
        renderImportPreview();
      };
    });

    // 3. Adiciona o evento de Editar o item da lista
    list.querySelectorAll(".txn-edit-btn").forEach((btn) => {
      btn.onclick = (e) => {
        e.preventDefault();
        const idx = Number(btn.dataset.idx);
        const t = importedTxnsCache[idx];

        // Pede ao usuário os novos dados
        const oldDesc = t.description;
        const newDesc = prompt("Editar descrição:", t.description);
        let changedDesc = false;
        if (newDesc !== null && newDesc.trim() !== "" && newDesc.trim() !== oldDesc) {
          t.description = newDesc.trim();
          changedDesc = true;
        }

        const newAmount = prompt(
          "Editar valor (apenas números e ponto/vírgula):",
          String(t.amount).replace(".", ","),
        );
        if (newAmount !== null) {
          const parsedAmount = parseFloat(newAmount.replace(",", "."));
          if (!isNaN(parsedAmount) && parsedAmount > 0) {
            t.amount = parsedAmount;
          } else {
            alert("Valor inválido.");
          }
        }

        if (changedDesc) {
           const fragment = window.prompt(`Deseja criar uma Regra Automática para as próximas importações?\n\nQual palavra-chave no extrato identifica essa despesa?`, t.raw_memo || oldDesc);
           if (fragment && fragment.trim() !== "") {
               importRulesService.create({
                  condition: fragment.trim(),
                  match_type: 'contains',
                  action: 'clean_text',
                  new_name: t.description,
                  category_id: null // User will need to fine tune in settings later, or we assume active category
               }).then(() => {
                  showToast('Regra de aprendizado criada com sucesso!', 'success');
               });
           }
        }


        // Atualiza a pré-visualização na tela com os novos dados
        renderImportPreview();
      };
    });

    // 4. Adiciona evento de Toggle de Duplicada
    list.querySelectorAll(".dup-toggle-btn").forEach((btn) => {
      btn.onclick = (e) => {
        e.preventDefault();
        const idx = Number(btn.dataset.idx);
        const t = importedTxnsCache[idx];
        t.skip_import = !t.skip_import;
        renderImportPreview();
      };
    });
  }
}

// ============================================================================
// LÓGICA: AUTOMATIZAÇÃO DE ASSINATURAS (RECORRÊNCIAS)
// ============================================================================
window.checkSubscriptionsToRecurrences = async function(importedTxns) {
  const subs = importedTxns.filter(t => t.description && t.description.includes('⭐ Assinatura Digital'));
  if (subs.length === 0) return;

  // Deduplicar pelo nome (removendo a tag)
  const uniqueSubs = [];
  subs.forEach(s => {
    const cleanName = s.description.replace('⭐ Assinatura Digital', '').trim();
    if (!uniqueSubs.find(u => u.name === cleanName)) {
      uniqueSubs.push({
        name: cleanName,
        amount: s.amount,
        category_id: s.category_id,
        account_id: s.credit_card_id || null // Pode vir do select destino no importador
      });
    }
  });

  if (uniqueSubs.length > 0) {
    if (confirm(`Encontramos ${uniqueSubs.length} nova(s) assinatura(s) digital(is) nos seus lançamentos.\n\nDeseja adicioná-las aos seus gastos recorrentes para planejamento?`)) {
      
      const { openPaymentModal } = await import('./planning.js?update=' + Date.now());
      const { categoriesService, accountsService } = await import('../services/services.js');
      
      const [categories, accounts] = await Promise.all([
        categoriesService.getAll(),
        accountsService.getAll()
      ]);

      // Abre o modal de planejamento para a primeira assinatura encontrada como sugestão
      const firstSub = uniqueSubs[0];
      
      // Monta um mock pro modal
      const editData = {
        name: firstSub.name,
        amount: firstSub.amount,
        category_id: firstSub.category_id || (categories.length > 0 ? categories[0].id : null),
        account_id: firstSub.account_id || (accounts.length > 0 ? accounts[0].id : null),
        day_of_month: 1
      };

      openPaymentModal(editData, categories, accounts, async () => {
         // Callback que roda pós-save do recorrente.
         // Mostramos um toast.
         const { showToast } = await import('../components/toast.js');
         showToast('Assinatura salva nas Recorrências!', 'success');
      });
    }
  }
};
