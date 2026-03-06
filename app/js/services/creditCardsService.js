/**
 * CREDIT CARDS SERVICE
 * Handle credit cards, credit card statements (faturas), purchases, and payments
 */

import { dbGetAll, dbGet, dbAdd, dbPut, dbDelete, dbGetByIndex } from '../db/database.js';
import { transactionsService } from './transactionsService.js';

export const creditCardsService = {
  // ==========================
  // CARDS
  // ==========================
  async getAllCards() {
    return dbGetAll('credit_cards');
  },
  
  async getCardById(id) {
    return dbGet('credit_cards', id);
  },

  async createCard(data) {
    return dbAdd('credit_cards', {
      ...data,
      limit_cents: parseInt(data.limit_cents, 10),
      close_day: parseInt(data.close_day, 10),
      due_day: parseInt(data.due_day, 10),
      is_active: data.is_active !== undefined ? data.is_active : 1,
      created_at: new Date().toISOString()
    });
  },

  async updateCard(data) {
    return dbPut('credit_cards', {
      ...data,
      limit_cents: parseInt(data.limit_cents, 10),
      close_day: parseInt(data.close_day, 10),
      due_day: parseInt(data.due_day, 10),
    });
  },

  async deleteCard(id) {
    return dbDelete('credit_cards', id);
  },

  // ==========================
  // PURCHASES (COMPRAS)
  // ==========================
  async addPurchase(data) {
    const { credit_card_id, date, amount_cents, description, category_id, installments = 1, institution_id } = data;
    const card = await this.getCardById(credit_card_id);
    if (!card) throw new Error('Cartão não encontrado.');

    // Calculate dates and statements
    const purchaseDate = new Date(date);
    let purchaseYear = purchaseDate.getFullYear();
    let purchaseMonth = purchaseDate.getMonth() + 1;
    let purchaseDay = purchaseDate.getDate();

    // The statement it falls into:
    // If purchase day > close_day, it falls into the next month's statement.
    if (purchaseDay >= card.close_day) {
      purchaseMonth += 1;
      if (purchaseMonth > 12) {
        purchaseMonth = 1;
        purchaseYear += 1;
      }
    }

    const purchaseGroupId = `ccp_${Date.now()}`;
    const amountPerInstallment = Math.floor(amount_cents / installments);
    const remainder = amount_cents % installments;

    for (let i = 0; i < installments; i++) {
      let targetMonth = purchaseMonth + i;
      let targetYear = purchaseYear;
      
      while (targetMonth > 12) {
        targetMonth -= 12;
        targetYear += 1;
      }
      const statementMonth = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
      
      let installmentAmount = amountPerInstallment;
      if (i === installments - 1) {
        installmentAmount += remainder; // Add any remainder to the last installment
      }

      await dbAdd('credit_card_purchases', {
        credit_card_id,
        institution_id: institution_id || null,
        date: purchaseDate.toISOString(),
        description: installments > 1 ? `${description} (${i + 1}/${installments})` : description,
        amount_cents: installmentAmount,
        category_id: category_id || null,
        month: statementMonth,
        installment_total: installments,
        installment_number: i + 1,
        purchase_group_id: purchaseGroupId,
        created_at: new Date().toISOString()
      });
      
      // Ensure a statement exists for this month, or create one implicitly if not
      await this.getOrCreateStatement(credit_card_id, statementMonth);
    }

    // Proactive Sync
    try {
      if (syncService && typeof syncService.pushToSheets === 'function') {
        await syncService.pushToSheets();
      }
    } catch (e) {
      console.warn('Sync failed:', e);
    }

    return purchaseGroupId;
  },

  async updatePurchase(groupId, data) {
    const { description, category_id, amount_cents } = data;
    const all = await dbGetAll('credit_card_purchases');
    const group = all.filter(p => p.purchase_group_id === groupId).sort((a,b) => a.installment_number - b.installment_number);
    
    if (group.length === 0) throw new Error('Compra não encontrada.');

    const installments = group.length;
    const amountPerInstallment = amount_cents ? Math.floor(amount_cents / installments) : null;
    const remainder = amount_cents ? (amount_cents % installments) : null;

    for (let i = 0; i < group.length; i++) {
      const p = group[i];
      const updated = { ...p };
      
      if (description !== undefined) {
        updated.description = installments > 1 ? `${description} (${i + 1}/${installments})` : description;
      }
      if (category_id !== undefined) updated.category_id = Number(category_id);
      
      if (amount_cents !== undefined) {
        let instAmt = amountPerInstallment;
        if (i === installments - 1) instAmt += remainder;
        updated.amount_cents = instAmt;
      }

      await dbPut('credit_card_purchases', updated);
      
      // Update statement total
      await this.getOrCreateStatement(p.credit_card_id, p.month);
    }

    try {
      if (syncService && typeof syncService.pushToSheets === 'function') {
        await syncService.pushToSheets();
      }
    } catch (e) {
      console.warn('Sync failed:', e);
    }
  },

  async getPurchaseByGroupId(groupId) {
    const all = await dbGetAll('credit_card_purchases');
    return all.find(p => p.purchase_group_id === groupId);
  },

  async getPurchasesByStatement(cardId, month) {
    const purchases = await dbGetByIndex('credit_card_purchases', 'credit_card_id', cardId);
    return purchases.filter(p => p.month === month).sort((a,b) => a.date.localeCompare(b.date));
  },

  async deletePurchaseGroup(groupId) {
    const all = await dbGetAll('credit_card_purchases');
    const toDelete = all.filter(p => p.purchase_group_id === groupId);
    const cardId = toDelete[0]?.credit_card_id;
    const months = [...new Set(toDelete.map(p => p.month))];

    for (const p of toDelete) {
      await dbDelete('credit_card_purchases', p.id);
    }

    // Refresh statements affected
    if (cardId) {
      for (const m of months) {
        await this.getOrCreateStatement(cardId, m);
      }
    }

    try {
      if (syncService && typeof syncService.pushToSheets === 'function') {
        await syncService.pushToSheets();
      }
    } catch (e) {
      console.warn('Sync failed:', e);
    }
  },

  // ==========================
  // STATEMENTS (FATURAS)
  // ==========================
  async getOrCreateStatement(cardId, month) {
    const statements = await dbGetByIndex('credit_card_statements', 'credit_card_id', cardId);
    let statement = statements.find(s => s.month === month);
    
    if (!statement) {
      statement = {
        credit_card_id: cardId,
        month,
        status: 'open',
        paid_cents: 0,
        created_at: new Date().toISOString()
      };
      const newId = await dbAdd('credit_card_statements', statement);
      statement.id = newId;
    }
    
    // Calculate total dynamically based on purchases
    const purchases = await this.getPurchasesByStatement(cardId, month);
    statement.total_cents = purchases.reduce((sum, p) => sum + p.amount_cents, 0);
    return statement;
  },
  
  async getCardStatements(cardId) {
    const statements = await dbGetByIndex('credit_card_statements', 'credit_card_id', cardId);
    return statements.sort((a, b) => b.month.localeCompare(a.month)); // newest first
  },

  // ==========================
  // PAYMENTS (PAGAMENTOS DE FATURA)
  // ==========================
  async payStatement(cardId, month, accountId, amountCents, date) {
    const statement = await this.getOrCreateStatement(cardId, month);
    
    amountCents = parseInt(amountCents, 10);
    const ts = date || new Date().toISOString();
    
    // 1. Create credit_card_payments record
    await dbAdd('credit_card_payments', {
      credit_card_id: cardId,
      month,
      account_id: accountId,
      date: ts,
      amount_cents: amountCents,
      created_at: new Date().toISOString()
    });

    // 2. Update statement status
    const newPaidAmount = (statement.paid_cents || 0) + amountCents;
    const isFullyPaid = newPaidAmount >= statement.total_cents;
    
    await dbPut('credit_card_statements', {
      ...statement,
      paid_cents: newPaidAmount,
      status: isFullyPaid ? 'paid' : (statement.status === 'open' ? 'closed' : statement.status) // simple toggle
    });

    // 3. Mirror the payment in the ledger (transactions)
    const card = await this.getCardById(cardId);
    await transactionsService.create({
      type: 'expense',
      amount: amountCents / 100, // App's ledger uses decimals
      account_id: accountId,
      category_id: null, // Would ideally map to a "Credit Card" category ID
      description: `Pgto. Fatura ${card?.name || 'Cartão'} (${month})`,
      date: ts.slice(0, 10),
      is_transfer: false,
      is_paid: true
    });
  },

  // ==========================
  // LIMITS & BALANCES
  // ==========================
  async calculateAvailable(cardId) {
    const card = await this.getCardById(cardId);
    if (!card) return 0;
    
    // Total limit
    const limit = card.limit_cents || 0;

    // All purchases ever made on this card
    const allPurchases = await dbGetByIndex('credit_card_purchases', 'credit_card_id', cardId);
    const totalPurchased = allPurchases.reduce((sum, p) => sum + (p.amount_cents || 0), 0);

    // All payments ever made for this card
    const allPayments = await dbGetByIndex('credit_card_payments', 'credit_card_id', cardId);
    const totalPaid = allPayments.reduce((sum, p) => sum + (p.amount_cents || 0), 0);

    // Available is limit - (purchases - payments)
    const used = totalPurchased - totalPaid;

    return Math.max(0, limit - used);
  }
};
