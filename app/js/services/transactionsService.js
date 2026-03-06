import { dbGetAll, dbGet, dbAdd, dbPut, dbDelete } from '../db/database.js';

export const transactionsService = {
  async getAll() {
    const all = await dbGetAll('transactions');
    return all.sort((a, b) => b.date.localeCompare(a.date));
  },

  async getByMonth(month) {
    const all = await dbGetAll('transactions');
    return all
      .filter(t => t.date && t.date.startsWith(month))
      .sort((a, b) => b.date.localeCompare(a.date));
  },

  async getById(id) {
    return dbGet('transactions', id);
  },

  async create(data) {
    const t = {
      ...data,
      amount: parseFloat(data.amount),
      date: data.date || new Date().toISOString().slice(0, 10),
      created_at: new Date().toISOString(),
    };
    return dbAdd('transactions', t);
  },

  async createTransfer({ from_account_id, to_account_id, amount, description, date }) {
    const groupId = `transfer_${Date.now()}`;
    const ts = date || new Date().toISOString().slice(0, 10);
    const desc = description || 'Transferência';
    const amt = parseFloat(amount);

    await dbAdd('transactions', {
      type: 'expense',
      amount: amt,
      account_id: from_account_id,
      category_id: null,
      description: desc,
      date: ts,
      transfer_group_id: groupId,
      is_transfer: true,
      created_at: new Date().toISOString(),
    });

    await dbAdd('transactions', {
      type: 'income',
      amount: amt,
      account_id: to_account_id,
      category_id: null,
      description: desc,
      date: ts,
      transfer_group_id: groupId,
      is_transfer: true,
      created_at: new Date().toISOString(),
    });

    return groupId;
  },

  async update(data) {
    return dbPut('transactions', { ...data, amount: parseFloat(data.amount) });
  },

  async delete(id) {
    return dbDelete('transactions', id);
  },

  async deleteTransfer(groupId) {
    const all = await dbGetAll('transactions');
    const toDelete = all.filter(t => t.transfer_group_id === groupId);
    for (const t of toDelete) {
      await dbDelete('transactions', t.id);
    }
  },

  async getUpcomingPayables(daysAhead = 30) {
    const all = await dbGetAll('transactions');
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const limit = new Date(today);
    limit.setDate(limit.getDate() + daysAhead);

    return all
      .filter(t => t.due_date && t.type === 'expense')
      .map(t => {
        const due = new Date(t.due_date + 'T00:00:00');
        let status = 'upcoming';

        if (t.is_paid) status = 'paid';
        else if (due < today) status = 'overdue';

        return { ...t, due, status };
      })
      .sort((a, b) => a.due - b.due);
  },

  async markPaid(id, isPaid) {
    const t = await dbGet('transactions', id);
    if (t) {
      await dbPut('transactions', { ...t, is_paid: isPaid });
    }
  },
};