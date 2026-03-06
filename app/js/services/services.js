/**
 * SERVICES — Transactions, Balances, Categories, Accounts, Budgets, Recurrences, Backup
 * All business logic lives here, never in the UI.
 */

import {
  dbGetAll,
  dbGet,
  dbAdd,
  dbPut,
  dbDelete,
  dbGetByIndex,
  dbClear,
} from "../db/database.js";

import { creditCardsService } from "./creditCardsService.js";
import { investmentsService } from "./investmentsService.js";
import { syncService } from "./syncService.js";
import { importService } from "./importService.js";
import { importRulesService } from "./importRulesService.js";
import { debtsService } from "./debtsService.js";
import { extractTags } from "../utils.js";
import { transactionsService } from "./transactionsService.js";

export {
  creditCardsService,
  investmentsService,
  syncService,
  importService,
  importRulesService,
  debtsService,
  transactionsService,
};

// ============================================================
// CATEGORIES SERVICE
// ============================================================
const DEFAULT_CATEGORIES = [
  { name: "Alimentação", emoji: "🍔", color: "#E74C3C", type: "expense" },
  { name: "Transporte", emoji: "🚗", color: "#E67E22", type: "expense" },
  { name: "Moradia", emoji: "🏠", color: "#8E44AD", type: "expense" },
  { name: "Saúde", emoji: "💊", color: "#16A085", type: "expense" },
  { name: "Educação", emoji: "📚", color: "#2980B9", type: "expense" },
  { name: "Lazer", emoji: "🎮", color: "#F39C12", type: "expense" },
  { name: "Roupas", emoji: "👗", color: "#E91E63", type: "expense" },
  { name: "Serviços", emoji: "🔧", color: "#78909C", type: "expense" },
  { name: "Streaming", emoji: "📺", color: "#E50914", type: "expense" },
  { name: "Academia", emoji: "💪", color: "#00BCD4", type: "expense" },
  { name: "Outros", emoji: "📦", color: "#95A5A6", type: "expense" },
  { name: "Salário", emoji: "💰", color: "#27AE60", type: "income" },
  { name: "Freelance", emoji: "💻", color: "#2ECC71", type: "income" },
  { name: "Investimentos", emoji: "📈", color: "#1ABC9C", type: "income" },
  { name: "Outros", emoji: "✨", color: "#3498DB", type: "income" },
];

export const categoriesService = {
  async getAll() {
    return dbGetAll("categories");
  },
  async getById(id) {
    return dbGet("categories", id);
  },
  async getByType(type) {
    return dbGetByIndex("categories", "type", type);
  },
  async create(data) {
    return dbAdd("categories", {
      ...data,
      created_at: new Date().toISOString(),
    });
  },
  async update(data) {
    return dbPut("categories", data);
  },
  async delete(id) {
    return dbDelete("categories", id);
  },
  async seedDefaults() {
    const existing = await dbGetAll("categories");
    if (existing.length === 0) {
      for (const cat of DEFAULT_CATEGORIES) {
        await dbAdd("categories", {
          ...cat,
          created_at: new Date().toISOString(),
        });
      }
    }
  },
};

// ============================================================
// INSTITUTIONS & ACCOUNTS SERVICES
// ============================================================
const DEFAULT_INSTITUTIONS = [
  { name: "Nubank", type: "bank", logo_key: "nubank", brand_color: "#8A05BE" },
  {
    name: "Nubank Empresas",
    type: "bank",
    logo_key: "nu-empresas",
    brand_color: "#8A05BE",
  },
  { name: "Itaú", type: "bank", logo_key: "itau", brand_color: "#EC7000" },
  {
    name: "Mercado Pago",
    type: "wallet",
    logo_key: "mercado-pago",
    brand_color: "#009EE3",
  },
  {
    name: "Mercado Livre",
    type: "marketplace",
    logo_key: "mercado-livre",
    brand_color: "#FFE600",
  },
  {
    name: "Shopee",
    type: "marketplace",
    logo_key: "shopee",
    brand_color: "#EE4D2D",
  },
  {
    name: "Mastercard",
    type: "issuer",
    logo_key: "mastercard",
    brand_color: "#FF5F00",
  },
  { name: "Visa", type: "issuer", logo_key: "visa", brand_color: "#1A1F71" },
];

export const institutionsService = {
  async getAll() {
    return dbGetAll("institutions");
  },
  async getById(id) {
    return dbGet("institutions", id);
  },
  async create(data) {
    return dbAdd("institutions", {
      ...data,
      created_at: new Date().toISOString(),
    });
  },
  async seedDefaults() {
    const existing = await dbGetAll("institutions");
    if (existing.length === 0) {
      for (const inst of DEFAULT_INSTITUTIONS) {
        await dbAdd("institutions", {
          ...inst,
          created_at: new Date().toISOString(),
        });
      }
    }
  },
};

const DEFAULT_ACCOUNTS = [
  {
    name: "Conta Corrente",
    type: "checking",
    initial_balance: 0,
    color: "#4A90D9",
    icon: "🏦",
  },
  {
    name: "Dinheiro",
    type: "cash",
    initial_balance: 0,
    color: "#27AE60",
    icon: "💵",
  },
];

export const accountsService = {
  async getAll() {
    return dbGetAll("accounts");
  },
  async getById(id) {
    return dbGet("accounts", id);
  },
  async create(data) {
    return dbAdd("accounts", {
      ...data,
      initial_balance: parseFloat(data.initial_balance) || 0,
      created_at: new Date().toISOString(),
    });
  },
  async update(data) {
    return dbPut("accounts", data);
  },
  async delete(id) {
    return dbDelete("accounts", id);
  },
  async seedDefaults() {
    const existing = await dbGetAll("accounts");
    if (existing.length === 0) {
      for (const acc of DEFAULT_ACCOUNTS) {
        await dbAdd("accounts", {
          ...acc,
          created_at: new Date().toISOString(),
        });
      }
    }
  },
};

// ============================================================
// BALANCES SERVICE
// ============================================================
export const balancesService = {
  async getAccountBalance(accountId) {
    const account = await dbGet("accounts", accountId);
    const all = await dbGetAll("transactions");
    // Only consider paid transactions for the actual account balance
    const txns = all.filter(t => t.account_id === accountId && t.is_paid);

    let balance = account?.initial_balance || 0;
    for (const t of txns) {
      if (t.type === "income") balance += t.amount;
      else if (t.type === "expense") balance -= t.amount;
    }
    return balance;
  },

  async getTotalBalance() {
    const accounts = await dbGetAll("accounts");
    let total = 0;
    for (const acc of accounts) {
      total += await this.getAccountBalance(acc.id);
    }
    return total;
  },

  async getMonthSummary(startDate, endDate) {
    // se formos passados "YYYY-MM" (backward compat), o startDate age como month
    let txns = [];
    if (!endDate && startDate.length === 7) {
      txns = await transactionsService.getByMonth(startDate);
    } else {
      txns = await transactionsService.getByDateRange(startDate, endDate);
    }

    let income = 0,
      expense = 0;
    for (const t of txns) {
      if (!t.is_transfer) {
        if (t.type === "income") income += t.amount;
        else if (t.type === "expense") expense += t.amount;
      }
    }

    // Inclui Faturas de Cartão no custo do Período
    const cards = await creditCardsService.getAllCards();
    for (const card of cards) {
      if (!endDate && startDate.length === 7) {
        const stmt = await creditCardsService.getOrCreateStatement(
          card.id,
          startDate,
        );
        expense += stmt.total_cents / 100;
      } else {
        // Faturas soltas em um Range de datas (complexo, no momento somamos faturas que VENCEM no range)
        const allStmts = await dbGetByIndex(
          "credit_card_statements",
          "credit_card_id",
          card.id,
        );
        for (const stmt of allStmts) {
          if (stmt.due_date >= startDate && stmt.due_date <= endDate) {
            expense += stmt.total_cents / 100;
          }
        }
      }
    }

    return { income, expense, net: income - expense };
  },

  async getMonthlyEvolution(months = 6) {
    const result = [];
    const now = new Date();
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const month = d.toISOString().slice(0, 7);
      const summary = await this.getMonthSummary(month);
      result.push({
        month,
        label: d.toLocaleDateString("pt-BR", {
          month: "short",
          year: "2-digit",
        }),
        ...summary,
      });
    }
    return result;
  },

  async getCategoryExpenses(startDate, endDate) {
    let txns = [];
    let isMonthOnly = !endDate && startDate.length === 7;

    if (isMonthOnly) {
      txns = await transactionsService.getByMonth(startDate);
    } else {
      txns = await transactionsService.getByDateRange(startDate, endDate);
    }

    const categories = await categoriesService.getAll();
    const catMap = {};
    categories.forEach((c) => {
      catMap[c.id] = c;
    });

    const result = {};
    for (const t of txns) {
      if (t.type === "expense" && !t.is_transfer && t.category_id) {
        if (!result[t.category_id]) {
          result[t.category_id] = {
            category: catMap[t.category_id] || {
              name: "Sem categoria",
              emoji: "📦",
              color: "#95A5A6",
            },
            total: 0,
          };
        }
        result[t.category_id].total += t.amount;
      }
    }

    // --- INTEGRAÇÃO DO CARTÃO COM DASHBOARD ---
    // Only include purchases that belong to the statement of this month
    const allPurchases = await creditCardsService
      .getAllCards()
      .then(async (cards) => {
        let p = [];
        for (const c of cards) {
          const cardPurchases = await dbGetByIndex(
            "credit_card_purchases",
            "credit_card_id",
            c.id,
          );
          p = p.concat(cardPurchases);
        }
        return p;
      });

    // Dashboard should reflect what is in the statement for that month!
    const filterPurchases = isMonthOnly
      ? allPurchases.filter((p) => p.month === startDate)
      : allPurchases.filter((p) => p.month >= startDate && p.month <= endDate);

    for (const p of filterPurchases) {
      if (p.category_id) {
        if (!result[p.category_id]) {
          result[p.category_id] = {
            category: catMap[p.category_id] || {
              name: "Sem categoria",
              emoji: "📦",
              color: "#95A5A6",
            },
            total: 0,
          };
        }
        result[p.category_id].total += p.amount_cents / 100;
      }
    }

    return Object.values(result).sort((a, b) => b.total - a.total);
  },

  async getTagExpenses(startDate, endDate) {
    let txns = [];
    let isMonthOnly = !endDate && startDate.length === 7;
    if (isMonthOnly) {
      txns = await transactionsService.getByMonth(startDate);
    } else {
      txns = await transactionsService.getByDateRange(startDate, endDate);
    }

    // Buscar compras de cartão feitas *neste range*
    const allPurchases = await creditCardsService
      .getAllCards()
      .then(async (cards) => {
        let p = [];
        for (const c of cards) {
          const stmts = await dbGetByIndex(
            "credit_card_purchases",
            "credit_card_id",
            c.id,
          );
          p = p.concat(stmts);
        }
        return p;
      });
    const filterPurchases = isMonthOnly
      ? allPurchases.filter((p) => p.date && p.date.startsWith(startDate))
      : allPurchases.filter(
          (p) => p.date && p.date >= startDate && p.date <= endDate,
        );

    const result = {};

    // Processar Transações Normais
    for (const t of txns) {
      if (t.type === "expense" && !t.is_transfer) {
        const tags = extractTags(t.description);
        tags.forEach((tag) => {
          if (!result[tag]) result[tag] = 0;
          result[tag] += t.amount;
        });
      }
    }

    // Processar Faturas Cartão
    for (const p of filterPurchases) {
      const tags = extractTags(p.description);
      tags.forEach((tag) => {
        if (!result[tag]) result[tag] = 0;
        result[tag] += p.amount_cents / 100;
      });
    }

    // Converter para array e ordenar {tag, total}
    return Object.entries(result)
      .map(([tag, total]) => ({ tag, total }))
      .sort((a, b) => b.total - a.total);
  },
};

// ============================================================
// BUDGETS SERVICE
// ============================================================
export const budgetsService = {
  async getAll() {
    return dbGetAll("budgets");
  },
  async getByMonth(month) {
    const all = await dbGetAll("budgets");
    return all.filter((b) => b.month === month);
  },
  async create(data) {
    return dbAdd("budgets", {
      ...data,
      amount: parseFloat(data.amount),
      created_at: new Date().toISOString(),
    });
  },
  async update(data) {
    return dbPut("budgets", { ...data, amount: parseFloat(data.amount) });
  },
  async delete(id) {
    return dbDelete("budgets", id);
  },
  async getBudgetProgress(month) {
    const budgets = await this.getByMonth(month);
    const catExpenses = await balancesService.getCategoryExpenses(month);
    const categories = await categoriesService.getAll();
    const catMap = {};
    categories.forEach((c) => {
      catMap[c.id] = c;
    });

    return budgets.map((b) => {
      const spent =
        catExpenses.find((e) => e.category?.id === b.category_id)?.total || 0;
      const pct = b.amount > 0 ? (spent / b.amount) * 100 : 0;
      return {
        ...b,
        category: catMap[b.category_id],
        spent,
        percentage: Math.min(pct, 100),
        status: pct >= 100 ? "danger" : pct >= 80 ? "warning" : "ok",
      };
    });
  },
};

// ============================================================
// RECURRENCES SERVICE
// ============================================================
export const recurrencesService = {
  async getAll() {
    return dbGetAll("recurrences");
  },
  async create(data) {
    return dbAdd("recurrences", {
      ...data,
      amount: parseFloat(data.amount),
      created_at: new Date().toISOString(),
    });
  },
  async update(data) {
    return dbPut("recurrences", { ...data, amount: parseFloat(data.amount) });
  },
  async delete(id) {
    return dbDelete("recurrences", id);
  },
  async checkAndSuggest(month) {
    // Check which recurrences haven't been created for this month
    const recurrences = await this.getAll();
    const txns = await transactionsService.getByMonth(month);
    const suggestions = [];

    for (const rec of recurrences) {
      const already = txns.find((t) => t.recurrence_id === rec.id);
      if (!already) {
        suggestions.push(rec);
      }
    }
    return suggestions;
  },
  async createFromRecurrence(recurrence, month) {
    const [year, mon] = month.split("-").map(Number);
    const date = `${year}-${String(mon).padStart(2, "0")}-${String(recurrence.day_of_month || 1).padStart(2, "0")}`;
    return transactionsService.create({
      type: "expense",
      amount: recurrence.amount,
      account_id: recurrence.account_id,
      category_id: recurrence.category_id,
      description: recurrence.name,
      date,
      recurrence_id: recurrence.id,
    });
  },
};

// ============================================================
// BACKUP SERVICE
// ============================================================
export const backupService = {
  async exportJSON() {
    const accounts = await dbGetAll("accounts");
    const categories = await dbGetAll("categories");
    const transactions = await dbGetAll("transactions");
    const budgets = await dbGetAll("budgets");
    const recurrences = await dbGetAll("recurrences");

    const backup = {
      schema_version: 1,
      exported_at: new Date().toISOString(),
      app: "FinancasPro",
      data: { accounts, categories, transactions, budgets, recurrences },
    };

    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    a.href = url;
    a.download = `financaspro-backup-${ts}.json`;
    a.click();
    URL.revokeObjectURL(url);

    localStorage.setItem("lastBackupDate", new Date().toISOString());
    return true;
  },

  async importJSON(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const backup = JSON.parse(e.target.result);

          if (!backup.schema_version || !backup.data) {
            throw new Error("Arquivo de backup inválido.");
          }

          if (backup.schema_version > 1) {
            throw new Error(
              `Este backup (versão ${backup.schema_version}) é de uma versão mais nova do aplicativo. Atualize o app antes de restaurar.`,
            );
          }

          // Restore
          const stores = [
            "accounts",
            "categories",
            "transactions",
            "budgets",
            "recurrences",
          ];
          for (const s of stores) {
            await dbClear(s);
            const items = backup.data[s] || [];
            for (const item of items) {
              await dbAdd(s, item);
            }
          }

          localStorage.setItem("lastBackupDate", new Date().toISOString());
          resolve(backup.exported_at);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error("Erro ao ler arquivo."));
      reader.readAsText(file);
    });
  },
};

// ============================================================
// ATTACHMENTS SERVICE
// ============================================================
export const attachmentsService = {
  async uploadAttachment(file) {
    // Simulate upload logic (e.g., convert to Base64 or save to IndexedDB)
    const reader = new FileReader();
    return new Promise((resolve, reject) => {
      reader.onload = () =>
        resolve({
          name: file.name,
          mime: file.type,
          data: reader.result,
        });
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  },

  async deleteAttachment(id) {
    // Simulate deletion logic
    console.log(`Attachment with ID ${id} deleted.`);
    return true;
  },

  async getAttachment(id) {
    // Simulate retrieval logic
    console.log(`Fetching attachment with ID ${id}.`);
    return { id, name: "example.png", mime: "image/png", data: "..." };
  },
};
