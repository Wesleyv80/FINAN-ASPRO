/**
 * INVESTMENTS SERVICE
 * Handle investment accounts (cofrinhos), deposits, withdrawals, and projections.
 */

import { dbGetAll, dbGet, dbAdd, dbPut, dbDelete, dbGetByIndex } from '../db/database.js';
import { transactionsService } from './transactionsService.js';

export const investmentsService = {
  // ==========================
  // INVESTMENT ACCOUNTS (COFRINHOS)
  // ==========================
  async getAll() {
    return dbGetAll('investment_accounts');
  },
  
  async getById(id) {
    return dbGet('investment_accounts', id);
  },

  async create(data) {
    return dbAdd('investment_accounts', {
      ...data,
      current_balance_cents: parseInt(data.current_balance_cents, 10) || 0,
      rate_value_bps: parseInt(data.rate_value_bps, 10) || 0, // 100 bps = 1%
      goal_amount: parseInt(data.goal_amount, 10) || null, // Meta em centavos
      target_date: data.target_date || null, // YYYY-MM
      created_at: new Date().toISOString()
    });
  },

  async update(data) {
    return dbPut('investment_accounts', {
      ...data,
      current_balance_cents: parseInt(data.current_balance_cents, 10) || 0,
      rate_value_bps: parseInt(data.rate_value_bps, 10) || 0,
      goal_amount: parseInt(data.goal_amount, 10) || null,
      target_date: data.target_date || null,
    });
  },

  async delete(id) {
    return dbDelete('investment_accounts', id);
  },

  /**
   * Calcula quanto o usuário precisaria aportar por mês para bater a meta (`goal_amount`)
   * até a data limite (`target_date`), considerando ou não os juros projetados.
   * Por simplicidade usaremos uma divisão linear básica (sem compor juros no aporte futuro).
   */
  calculateRequiredMonthlyDeposit(account) {
    if (!account.goal_amount || !account.target_date) return 0;
    
    const now = new Date();
    const [tYear, tMonth] = account.target_date.split('-');
    const target = new Date(tYear, tMonth - 1, 1);
    
    // Meses de diferença
    const monthsLeft = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth());
    
    if (monthsLeft <= 0) return 0; // Prazo estourou
    
    const missingAmount = account.goal_amount - account.current_balance_cents;
    if (missingAmount <= 0) return 0; // Já bateu a meta
    
    return missingAmount / monthsLeft;
  },

  // ==========================
  // TRANSACTIONS (APORTES E RESGATES)
  // ==========================
  async getTransactions(investmentId) {
    const txns = await dbGetByIndex('investment_transactions', 'investment_account_id', investmentId);
    return txns.sort((a,b) => b.date.localeCompare(a.date)); // newest first
  },

  // Deposit money into investment account
  async deposit(investmentId, amountCents, fromAccountId, date, desc) {
    const account = await this.getById(investmentId);
    if (!account) throw new Error('Cofre não encontrado.');

    amountCents = parseInt(amountCents, 10);
    const ts = date || new Date().toISOString();

    // 1. Record investment transaction
    await dbAdd('investment_transactions', {
      investment_account_id: investmentId,
      date: ts,
      type: 'deposit',
      amount_cents: amountCents,
      description: desc || 'Aporte',
      created_at: new Date().toISOString()
    });

    // 2. Update balance
    await this.update({
      ...account,
      current_balance_cents: account.current_balance_cents + amountCents
    });

    // 3. Mirror as an expense on the regular checking account
    if (fromAccountId) {
      await transactionsService.create({
        type: 'expense',
        amount: amountCents / 100, // Ledger uses decimals
        account_id: fromAccountId,
        category_id: null, 
        description: `Aporte ${account.name}`,
        date: ts.slice(0, 10),
        is_transfer: false,
        is_paid: true
      });
    }
  },

  // Withdraw money from investment account
  async withdraw(investmentId, amountCents, toAccountId, date, desc) {
    const account = await this.getById(investmentId);
    if (!account) throw new Error('Cofre não encontrado.');

    amountCents = parseInt(amountCents, 10);
    if (account.current_balance_cents < amountCents) {
      throw new Error('Saldo insuficiente no cofre.');
    }

    const ts = date || new Date().toISOString();

    // 1. Record investment transaction
    await dbAdd('investment_transactions', {
      investment_account_id: investmentId,
      date: ts,
      type: 'withdraw',
      amount_cents: amountCents,
      description: desc || 'Resgate',
      created_at: new Date().toISOString()
    });

    // 2. Update balance
    await this.update({
      ...account,
      current_balance_cents: account.current_balance_cents - amountCents
    });

    // 3. Mirror as an income on the regular checking account
    if (toAccountId) {
      await transactionsService.create({
        type: 'income',
        amount: amountCents / 100,
        account_id: toAccountId,
        category_id: null, 
        description: `Resgate ${account.name}`,
        date: ts.slice(0, 10),
        is_transfer: false,
        is_paid: true
      });
    }
  },

  // ==========================
  // PROJECTIONS
  // ==========================
  /**
   * Projects the future balance based on the current balance and compound interest.
   * @param {Object} account The fully populated investment account object
   * @param {Number} months Horizon in months (e.g., 1, 3, 6, 12, 24)
   * @returns {Number} Projected balance in cents
   */
  project(account, months) {
    if (!account || months <= 0) return account?.current_balance_cents || 0;
    
    const balance = account.current_balance_cents;
    const bps = account.rate_value_bps || 0;
    if (bps === 0) return balance;

    // Convert bps to decimal (ex: 120 bps = 1.2% = 0.012)
    const rateDecimal = bps / 10000;
    
    let monthlyRate = rateDecimal;
    if (account.rate_type === 'annual_percent') {
      // Equivalent monthly rate = (1 + r)^(1/12) - 1
      monthlyRate = Math.pow(1 + rateDecimal, 1/12) - 1;
    }

    // Compound interest: Final = P * (1 + i)^n
    const projected = balance * Math.pow(1 + monthlyRate, months);
    return Math.floor(projected);
  }
};
