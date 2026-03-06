/**
 * MONTHLY REVIEW SCREEN — Revisão Mensal
 */

import { balancesService, budgetsService, categoriesService } from '../services/services.js';
import { store } from '../store/store.js';
import { formatCurrency, formatMonthLabel, getMonthOffset } from '../utils.js';

export async function renderMonthlyReview(container) {
  const month = store.getState('currentMonth');
  container.innerHTML = `
    <div class="animate-fade-in">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Revisão Mensal</h1>
          <p class="screen-subtitle">${formatMonthLabel(month)}</p>
        </div>
        <div class="month-nav">
          <button class="month-nav-btn" id="rev-prev"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg></button>
          <span class="month-nav-label" id="rev-month-label">${formatMonthLabel(month)}</span>
          <button class="month-nav-btn" id="rev-next"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg></button>
        </div>
      </div>
      <div id="review-content"></div>
    </div>
  `;

  const load = async () => {
    const m = store.getState('currentMonth');
    document.getElementById('rev-month-label').textContent = formatMonthLabel(m);
    const [summary, catExpenses, budgetProgress] = await Promise.all([
      balancesService.getMonthSummary(m),
      balancesService.getCategoryExpenses(m),
      budgetsService.getBudgetProgress(m),
    ]);
    renderReviewContent(m, summary, catExpenses, budgetProgress);
  };

  await load();

  document.getElementById('rev-prev').onclick = () => {
    store.setState('currentMonth', getMonthOffset(store.getState('currentMonth'), -1));
    load();
  };
  document.getElementById('rev-next').onclick = () => {
    store.setState('currentMonth', getMonthOffset(store.getState('currentMonth'), 1));
    load();
  };
}

function renderReviewContent(month, summary, catExpenses, budgetProgress) {
  const container = document.getElementById('review-content');
  if (!container) return;

  // Top categories (most spent)
  const topCats = catExpenses.slice(0, 5);
  // Over-budget categories
  const overBudget = budgetProgress.filter(b => b.status === 'danger');

  container.innerHTML = `
    <!-- Step 1: Overview -->
    <div class="review-step">
      <div class="review-step-header">
        <div class="review-step-number">1</div>
        <div class="review-step-title">Resumo do Mês</div>
      </div>
      <div class="stats-grid" style="grid-template-columns:1fr 1fr 1fr;">
        <div class="stat-card income">
          <div class="stat-label">Receitas</div>
          <div class="stat-value income">${formatCurrency(summary.income)}</div>
        </div>
        <div class="stat-card expense">
          <div class="stat-label">Despesas</div>
          <div class="stat-value expense">${formatCurrency(summary.expense)}</div>
        </div>
        <div class="stat-card balance">
          <div class="stat-label">Resultado</div>
          <div class="stat-value ${summary.net >= 0 ? 'income' : 'expense'}">${formatCurrency(summary.net)}</div>
        </div>
      </div>
      ${summary.net < 0 ? `
        <div style="display:flex;align-items:center;gap:8px;padding:12px;background:var(--color-expense-light);border-radius:8px;margin-top:12px;">
          <span style="font-size:18px;">⚠️</span>
          <span style="color:var(--color-expense);font-size:14px;font-weight:600;">Você gastou mais do que recebeu esse mês. Atenção!</span>
        </div>
      ` : `
        <div style="display:flex;align-items:center;gap:8px;padding:12px;background:var(--color-income-light);border-radius:8px;margin-top:12px;">
          <span style="font-size:18px;">✅</span>
          <span style="color:var(--color-income);font-size:14px;font-weight:600;">Parabéns! Você ficou no positivo esse mês.</span>
        </div>
      `}
    </div>

    <!-- Step 2: Category analysis -->
    <div class="review-step">
      <div class="review-step-header">
        <div class="review-step-number">2</div>
        <div class="review-step-title">Gastos por Categoria</div>
      </div>
      ${topCats.length === 0 ? `
        <p style="color:var(--text-secondary);">Nenhuma despesa registrada neste mês.</p>
      ` : topCats.map(e => {
        const pct = summary.expense > 0 ? (e.total / summary.expense * 100).toFixed(1) : 0;
        return `
          <div style="margin-bottom:12px;">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
              <span style="font-size:18px">${e.category.emoji}</span>
              <span style="flex:1;font-weight:600;color:var(--text-primary)">${e.category.name}</span>
              <span style="font-weight:700;color:var(--text-primary)">${formatCurrency(e.total)}</span>
              <span style="font-size:12px;color:var(--text-secondary);min-width:40px;text-align:right">${pct}%</span>
            </div>
            <div class="progress-bar-track">
              <div class="progress-bar-fill" style="width:${pct}%;background:${e.category.color}"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    <!-- Step 3: Over budget -->
    <div class="review-step">
      <div class="review-step-header">
        <div class="review-step-number">3</div>
        <div class="review-step-title">Orçamentos Estourados</div>
      </div>
      ${overBudget.length === 0 ? `
        <div style="display:flex;align-items:center;gap:8px;padding:12px;background:var(--color-income-light);border-radius:8px;">
          <span style="font-size:18px;">🎉</span>
          <span style="color:var(--color-income);font-weight:600;">Todos os orçamentos foram respeitados!</span>
        </div>
      ` : overBudget.map(b => `
        <div style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--color-expense-light);border-radius:8px;margin-bottom:8px;">
          <span style="font-size:20px">${b.category?.emoji || '📦'}</span>
          <div style="flex:1">
            <div style="font-weight:600;color:var(--text-primary)">${b.category?.name}</div>
            <div style="font-size:12px;color:var(--text-secondary)">Metade: ${formatCurrency(b.amount)} | Gasto: ${formatCurrency(b.spent)}</div>
          </div>
          <div class="badge badge-expense">+${formatCurrency(b.spent - b.amount)}</div>
        </div>
      `).join('')}
    </div>

    <!-- Step 4: Next month note -->
    <div class="review-step">
      <div class="review-step-header">
        <div class="review-step-number">4</div>
        <div class="review-step-title">Planejamento do Próximo Mês</div>
      </div>
      <p style="color:var(--text-secondary);font-size:14px;margin-bottom:16px;">
        Com base neste mês, considere ajustar seus orçamentos. Acesse a tela de <strong>Orçamento</strong> para definir metas para o próximo mês.
      </p>
      ${summary.expense > summary.income ? `
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${topCats.slice(0, 3).map(e => `
            <div style="display:flex;align-items:center;gap:8px;padding:10px 14px;border:1px solid var(--border-color);border-radius:8px;background:var(--bg-secondary);">
              <span>${e.category.emoji}</span>
              <span style="flex:1;font-size:14px;">Reduzir gastos em <strong>${e.category.name}</strong></span>
              <span style="font-size:12px;color:var(--text-secondary)">Atual: ${formatCurrency(e.total)}</span>
            </div>
          `).join('')}
        </div>
      ` : `
        <div style="display:flex;align-items:center;gap:8px;padding:14px;background:var(--color-income-light);border-radius:8px;">
          <span style="font-size:18px;">💡</span>
          <span style="color:var(--color-income);font-size:14px;">Você está no caminho certo! Continue monitorando seus gastos mensalmente.</span>
        </div>
      `}
    </div>
  `;
}
