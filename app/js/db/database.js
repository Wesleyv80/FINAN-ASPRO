/**
 * DATABASE.JS — IndexedDB Setup
 * Schema version: 1
 */

const DB_NAME = "FinancasProDB";
const DB_VERSION = 4;

let db = null;

export function getDB() {
  return db;
}

export function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const d = event.target.result;

      // schema_version
      if (!d.objectStoreNames.contains("schema_version")) {
        const sv = d.createObjectStore("schema_version", {
          keyPath: "id",
          autoIncrement: true,
        });
        sv.add({ version: 1, created_at: new Date().toISOString() });
      }

      // accounts
      if (!d.objectStoreNames.contains("accounts")) {
        const accounts = d.createObjectStore("accounts", {
          keyPath: "id",
          autoIncrement: true,
        });
        accounts.createIndex("name", "name", { unique: false });
      }

      // categories
      if (!d.objectStoreNames.contains("categories")) {
        const categories = d.createObjectStore("categories", {
          keyPath: "id",
          autoIncrement: true,
        });
        categories.createIndex("type", "type", { unique: false });
      }

      // attachments (Version 3)
      if (!d.objectStoreNames.contains("attachments")) {
        const attachStore = d.createObjectStore("attachments", {
          keyPath: "id",
          autoIncrement: true,
        });
        attachStore.createIndex("transaction_id", "transaction_id", { unique: false });
        attachStore.createIndex("purchase_id", "purchase_id", { unique: false });
      }

      // debts (Version 4)
      if (!d.objectStoreNames.contains("debts")) {
        const debtsStore = d.createObjectStore("debts", {
          keyPath: "id",
          autoIncrement: true,
        });
      }

      // debt_installments (Version 4)
      if (!d.objectStoreNames.contains("debt_installments")) {
        const debtInstStore = d.createObjectStore("debt_installments", {
          keyPath: "id",
          autoIncrement: true,
        });
        debtInstStore.createIndex("debt_id", "debt_id", { unique: false });
      }

      // transactions
      if (!d.objectStoreNames.contains("transactions")) {
        const transactions = d.createObjectStore("transactions", {
          keyPath: "id",
          autoIncrement: true,
        });
        transactions.createIndex("date", "date", { unique: false });
        transactions.createIndex("account_id", "account_id", { unique: false });
        transactions.createIndex("category_id", "category_id", {
          unique: false,
        });
        transactions.createIndex("due_date", "due_date", { unique: false });
        transactions.createIndex("transfer_group_id", "transfer_group_id", {
          unique: false,
        });
        transactions.createIndex("type", "type", { unique: false });
      }

      // budgets
      if (!d.objectStoreNames.contains("budgets")) {
        const budgets = d.createObjectStore("budgets", {
          keyPath: "id",
          autoIncrement: true,
        });
        budgets.createIndex("category_id", "category_id", { unique: false });
        budgets.createIndex("month", "month", { unique: false });
      }

      // recurrences
      if (!d.objectStoreNames.contains("recurrences")) {
        const rec = d.createObjectStore("recurrences", {
          keyPath: "id",
          autoIncrement: true,
        });
        rec.createIndex("category_id", "category_id", { unique: false });
        rec.createIndex("account_id", "account_id", { unique: false });
      }

      // --- V2: Instituições, Cartões de Crédito e Investimentos ---

      // institutions
      if (!d.objectStoreNames.contains("institutions")) {
        const inst = d.createObjectStore("institutions", {
          keyPath: "id",
          autoIncrement: true,
        });
        inst.createIndex("name", "name", { unique: false });
      }

      // credit_cards
      if (!d.objectStoreNames.contains("credit_cards")) {
        const cc = d.createObjectStore("credit_cards", {
          keyPath: "id",
          autoIncrement: true,
        });
        cc.createIndex("institution_id", "institution_id", { unique: false });
      }

      // credit_card_statements (Faturas)
      if (!d.objectStoreNames.contains("credit_card_statements")) {
        const ccs = d.createObjectStore("credit_card_statements", {
          keyPath: "id",
          autoIncrement: true,
        });
        ccs.createIndex("credit_card_id", "credit_card_id", { unique: false });
        ccs.createIndex("month", "month", { unique: false });
      }

      // credit_card_purchases (Compras no crédito)
      if (!d.objectStoreNames.contains("credit_card_purchases")) {
        const ccp = d.createObjectStore("credit_card_purchases", {
          keyPath: "id",
          autoIncrement: true,
        });
        ccp.createIndex("credit_card_id", "credit_card_id", { unique: false });
        ccp.createIndex("month", "month", { unique: false });
        ccp.createIndex("purchase_group_id", "purchase_group_id", { unique: false });
      }

      // credit_card_payments (Pagamentos de faturas)
      if (!d.objectStoreNames.contains("credit_card_payments")) {
        const ccpay = d.createObjectStore("credit_card_payments", {
          keyPath: "id",
          autoIncrement: true,
        });
        ccpay.createIndex("credit_card_id", "credit_card_id", { unique: false });
        ccpay.createIndex("month", "month", { unique: false });
        ccpay.createIndex("account_id", "account_id", { unique: false });
      }

      // investment_accounts (Cofrinhos)
      if (!d.objectStoreNames.contains("investment_accounts")) {
        const inv = d.createObjectStore("investment_accounts", {
          keyPath: "id",
          autoIncrement: true,
        });
        inv.createIndex("institution_id", "institution_id", { unique: false });
      }

      // investment_transactions (Aportes e Resgates)
      if (!d.objectStoreNames.contains("investment_transactions")) {
        const invtx = d.createObjectStore("investment_transactions", {
          keyPath: "id",
          autoIncrement: true,
        });
        invtx.createIndex("investment_account_id", "investment_account_id", { unique: false });
        invtx.createIndex("date", "date", { unique: false });
      }

      // --- V3: Import Rules ---
      if (!d.objectStoreNames.contains("import_rules")) {
        const ir = d.createObjectStore("import_rules", {
          keyPath: "id",
          autoIncrement: true,
        });
        ir.createIndex("action", "action", { unique: false });
      }
    };

    request.onsuccess = (event) => {
      db = event.target.result;
      resolve(db);
    };

    request.onerror = (event) => {
      reject(new Error("Erro ao abrir banco de dados: " + event.target.error));
    };
  });
}

// Generic helpers
export function dbGetAll(storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function dbGet(storeName, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function dbAdd(storeName, data) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.add(data);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function dbPut(storeName, data) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.put(data);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function dbDelete(storeName, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function dbGetByIndex(storeName, indexName, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const index = store.index(indexName);
    const req = index.getAll(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function dbClear(storeName) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
