/**
 * DEBTS SERVICE
 * Gerenciamento de Dívidas, Empréstimos e Financiamentos
 */

import { dbGetAll, dbGet, dbAdd, dbPut, dbDelete, dbGetByIndex } from '../db/database.js';
import { transactionsService } from './services.js';

export const debtsService = {
  // ==========================
  // DEBTS (Mães)
  // ==========================
  async getAll() {
    return dbGetAll('debts');
  },

  async getById(id) {
    return dbGet('debts', id);
  },

  async create(data) {
    const { name, institution_id, total_amount_cents, installments, start_date } = data;
    
    // 1. Cria a Dívida Principal
    const debtId = await dbAdd('debts', {
      name,
      institution_id: institution_id || null,
      total_amount_cents: parseInt(total_amount_cents, 10),
      created_at: new Date().toISOString()
    });

    // 2. Simplificação do cálculo: Divisão linear (Sem Juros Compostos dinâmicos por enquanto)
    const amountPerInstallment = Math.floor(total_amount_cents / installments);
    const remainder = total_amount_cents % installments;
    
    const startDateObj = new Date(start_date + 'T12:00:00'); // Evita bug de timezone

    for (let i = 0; i < installments; i++) {
        let currentInstallmentAmount = amountPerInstallment;
        if (i === installments - 1) currentInstallmentAmount += remainder; // Ajuste na última
        
        const dueDate = new Date(startDateObj);
        dueDate.setMonth(dueDate.getMonth() + i);

        await dbAdd('debt_installments', {
            debt_id: debtId,
            installment_number: i + 1,
            total_installments: installments,
            due_date: dueDate.toISOString().slice(0, 10),
            amount_cents: currentInstallmentAmount,
            status: 'pending', // pending | paid
            paid_amount_cents: 0,
            paid_date: null,
            created_at: new Date().toISOString()
        });
    }

    return debtId;
  },

  async update(data) {
    return dbPut('debts', data);
  },

  async delete(id) {
    // Excluir parcelas atreladas primeiro
    const installments = await this.getInstallmentsByDebt(id);
    for (const inst of installments) {
        await dbDelete('debt_installments', inst.id);
    }
    return dbDelete('debts', id);
  },

  // ==========================
  // INSTALLMENTS (Parcelas)
  // ==========================
  async getInstallmentsByDebt(debtId) {
    const list = await dbGetByIndex('debt_installments', 'debt_id', debtId);
    return list.sort((a, b) => a.installment_number - b.installment_number);
  },

  async payInstallment(installmentId, payDate, payAmountCents, accountId) {
    const inst = await dbGet('debt_installments', installmentId);
    if (!inst) throw new Error('Parcela não encontrada');
    const debt = await this.getById(inst.debt_id);

    // 1. Marca a parcela como paga
    inst.status = 'paid';
    inst.paid_date = payDate;
    inst.paid_amount_cents = payAmountCents;
    await dbPut('debt_installments', inst);

    // 2. Desconta o dinheiro na balança principal do usuário (Transações)
    await transactionsService.create({
        type: 'expense',
        amount: payAmountCents / 100,
        account_id: accountId,
        category_id: null, // Sistema poderia ter Categoria Dívida
        description: `Pgto. ${debt.name} (${inst.installment_number}/${inst.total_installments})`,
        date: payDate,
        is_transfer: false,
        is_paid: true
    });
  },

  async unpayInstallment(installmentId) {
      const inst = await dbGet('debt_installments', installmentId);
      if (!inst) throw new Error('Parcela não encontrada');
      inst.status = 'pending';
      inst.paid_date = null;
      inst.paid_amount_cents = 0;
      await dbPut('debt_installments', inst);
      // Nota: Não apaga a transação vinculada automaticamente por segurança nesse MVP. O usuário apaga no extrato se quiser.
  }
};
