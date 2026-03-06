/**
 * REPORTS & ANALYSIS SCREEN
 * Unifies Reports (Charts) and Monthly Review
 */

import { balancesService, budgetsService } from '../services/services.js';
import { store } from '../store/store.js';
import { formatCurrency, formatMonthLabel, getMonthOffset } from '../utils.js';
import { drawDonutChart, drawLineChart } from '../components/charts.js';

export async function renderReports(container) {
  const month = store.getState('currentMonth');
  
  container.innerHTML = `
    <div class="animate-fade-in" style="display:flex; flex-direction:column; height: 100%;">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Relatórios & Análises</h1>
          <p class="screen-subtitle">Acompanhe seus resultados e veja para onde vai seu dinheiro</p>
        </div>
        <div style="display:flex; align-items:center; flex-wrap: wrap; gap: 8px;">
          <select id="rep-period-type" class="form-input form-select" style="width: auto; min-width: 135px;">
            <option value="month">Mensal</option>
            <option value="custom">Personalizado</option>
          </select>

          <!-- Nav Padrão -->
          <div id="rep-standard-nav" class="month-nav">
            <button class="month-nav-btn" id="rep-prev"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg></button>
            <span class="month-nav-label" id="rep-month-label">${formatMonthLabel(month)}</span>
            <button class="month-nav-btn" id="rep-next"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg></button>
          </div>

          <!-- Nav Custom -->
          <div id="rep-custom-nav" style="display:none; align-items:center; gap: 4px;">
            <input type="date" id="rep-custom-start" class="form-input" style="width: 120px;" />
            <span style="color:var(--text-secondary);font-size:12px;">até</span>
            <input type="date" id="rep-custom-end" class="form-input" style="width: 120px;" />
            <button class="btn btn-primary" id="rep-apply-custom" style="padding: 6px 12px; height: 36px;">Filtrar</button>
          </div>
        </div>
      </div>

      <!-- Abas Internas -->
      <div class="sub-tabs">
        <div class="sub-tab active" data-tab="graficos">Gráficos</div>
        <div class="sub-tab" data-tab="revisao">Revisão Mensal</div>
      </div>

      <!-- Aba: GRÁFICOS -->
      <div id="tab-graficos" class="tab-content active">
        <div class="reports-grid" id="charts-grid"></div>
      </div>

      <!-- Aba: REVISÃO MENSAL -->
      <div id="tab-revisao" class="tab-content" style="display:none;">
        <div id="review-content"></div>
      </div>
    </div>
  `;

  // Carrega tudo
  async function loadAll() {
    const label = document.getElementById('rep-month-label');
    const periodType = document.getElementById('rep-period-type')?.value;
    if (!label || !periodType) return; 

    // MENSAL
    if (periodType === 'month') {
       const m = store.getState('currentMonth');
       label.textContent = formatMonthLabel(m);
       await loadChartsTab(m, null);
       await loadReviewTab(m, null);
    } 
    // PERSONALIZADO
    else {
       const start = document.getElementById('rep-custom-start').value;
       const end = document.getElementById('rep-custom-end').value;
       if (start && end) {
         await loadChartsTab(start, end);
         await loadReviewTab(start, end);
       }
    }
  }

  await loadAll();
  store.subscribe('transactionsUpdated', loadAll);

  // === NAVEGAÇÃO DE MESES GERAL ===
  document.getElementById('rep-prev').onclick = () => {
    store.setState('currentMonth', getMonthOffset(store.getState('currentMonth'), -1));
    loadAll();
  };
  document.getElementById('rep-next').onclick = () => {
    store.setState('currentMonth', getMonthOffset(store.getState('currentMonth'), 1));
    loadAll();
  };

  // === SELETOR DE MODO ===
  document.getElementById('rep-period-type')?.addEventListener('change', (e) => {
    const type = e.target.value;
    if (type === 'custom') {
      document.getElementById('rep-standard-nav').style.display = 'none';
      document.getElementById('rep-custom-nav').style.display = 'flex';
      
      const hoje = new Date().toISOString().slice(0, 10);
      document.getElementById('rep-custom-start').value = hoje.slice(0, 8) + '01'; // Começo do mês atual p/ default
      document.getElementById('rep-custom-end').value = hoje;
    } else {
      document.getElementById('rep-standard-nav').style.display = 'flex';
      document.getElementById('rep-custom-nav').style.display = 'none';
      loadAll();
    }
  });

  document.getElementById('rep-apply-custom')?.addEventListener('click', loadAll);

  // === LÓGICA DE ABAS ===
  container.querySelectorAll('.sub-tab').forEach(tab => {
    tab.onclick = () => {
      container.querySelectorAll('.sub-tab').forEach(t => t.classList.remove('active'));
      document.getElementById('tab-graficos').style.display = 'none';
      document.getElementById('tab-revisao').style.display = 'none';
      
      tab.classList.add('active');
      const tabId = tab.dataset.tab;
      document.getElementById(`tab-${tabId}`).style.display = 'block';
    };
  });
}

// ============================================================================
// GRÁFICOS (Antigo reports.js)
// ============================================================================
async function loadChartsTab(startDate, endDate) {
  const chartsGrid = document.getElementById('charts-grid');
  if(!chartsGrid) return;
  
  const isMonth = (!endDate && startDate.length === 7);
  const subtitle = isMonth ? formatMonthLabel(startDate) : `De ${formatDate(startDate)} a ${formatDate(endDate)}`;

  chartsGrid.innerHTML = `
    <div class="chart-card">
      <div class="card-header">
        <div class="card-title">Gastos por Categoria</div>
        <div class="card-subtitle">${subtitle}</div>
      </div>
      <div class="chart-canvas-wrapper">
        <canvas id="rep-donut" width="200" height="200"></canvas>
      </div>
      <div id="rep-cat-list" style="margin-top:16px;display:flex;flex-direction:column;gap:10px;"></div>
    </div>

    <div class="chart-card">
      <div class="card-header">
        <div class="card-title">Evolução Patrimonial</div>
        <div class="card-subtitle">Receitas vs Despesas — Últimos 6 meses</div>
      </div>
      <canvas id="rep-line" width="400" height="240" style="width:100%;height:240px;margin-top:8px;"></canvas>
      <div class="chart-legend" style="margin-top:12px;">
        <div class="legend-item"><div class="legend-dot" style="background:#27AE60"></div><span>Receitas</span></div>
        <div class="legend-item"><div class="legend-dot" style="background:#E74C3C"></div><span>Despesas</span></div>
      </div>
    </div>

    <div class="chart-card" style="grid-column:1/-1; ${!isMonth ? 'display:none;' : ''}">
      <div class="card-header"><div class="card-title">Resumo por Mês</div></div>
      <div id="rep-month-table" style="overflow-x:auto;"></div>
    </div>
  `;

  try {
    const p1 = balancesService.getCategoryExpenses(startDate, endDate);
    const p2 = isMonth ? balancesService.getMonthlyEvolution(6) : Promise.resolve([]);
    
    const [catExpenses, evolution] = await Promise.all([p1, p2]);

    // Donut
    const donutCanvas = document.getElementById('rep-donut');
    if (donutCanvas) {
      const donutData = catExpenses.slice(0, 8).map(e => ({
        label: e.category.name, value: e.total, color: e.category.color
      }));
      drawDonutChart(donutCanvas, donutData);
    }

    // Category list
    const catList = document.getElementById('rep-cat-list');
    const totalExpense = catExpenses.reduce((s, e) => s + e.total, 0);
    if (catList) {
      catList.innerHTML = catExpenses.slice(0, 8).map(e => {
        const pct = totalExpense > 0 ? (e.total / totalExpense * 100).toFixed(1) : 0;
        return `
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span style="font-size:16px">${e.category.emoji}</span>
              <span style="flex:1;font-size:13px;font-weight:600;color:var(--text-primary)">${e.category.name}</span>
              <span style="font-size:13px;font-weight:700;color:var(--text-primary)">${formatCurrency(e.total)}</span>
              <span style="font-size:12px;color:var(--text-secondary);min-width:36px;text-align:right">${pct}%</span>
            </div>
            <div class="progress-bar-track">
              <div class="progress-bar-fill" style="width:${pct}%;background:${e.category.color};"></div>
            </div>
          </div>
        `;
      }).join('') || '<span style="color:var(--text-tertiary);font-size:13px;">Nenhum gasto neste mês</span>';
    }

    // Line chart
    const lineCanvas = document.getElementById('rep-line');
    if (lineCanvas && isMonth) drawLineChart(lineCanvas, evolution);

    // Monthly table
    const table = document.getElementById('rep-month-table');
    if (table) {
      table.innerHTML = `
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <thead>
            <tr style="border-bottom:1px solid var(--border-color);">
              <th style="text-align:left;padding:10px 12px;color:var(--text-secondary);font-weight:600;">Mês</th>
              <th style="text-align:right;padding:10px 12px;color:var(--color-income);font-weight:600;">Receitas</th>
              <th style="text-align:right;padding:10px 12px;color:var(--color-expense);font-weight:600;">Despesas</th>
              <th style="text-align:right;padding:10px 12px;color:var(--text-primary);font-weight:600;">Saldo</th>
            </tr>
          </thead>
          <tbody>
            ${evolution.map(e => `
              <tr style="border-bottom:1px solid var(--border-color);">
                <td style="padding:10px 12px;font-weight:500;color:var(--text-primary)">${e.label}</td>
                <td style="padding:10px 12px;text-align:right;color:var(--color-income)">${formatCurrency(e.income)}</td>
                <td style="padding:10px 12px;text-align:right;color:var(--color-expense)">${formatCurrency(e.expense)}</td>
                <td style="padding:10px 12px;text-align:right;font-weight:700;color:${e.net >= 0 ? 'var(--color-income)' : 'var(--color-expense)'}">${formatCurrency(e.net)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }
  } catch (err) {
    console.error('Reports error:', err);
  }
}

// ============================================================================
// REVISÃO MENSAL (Antigo monthlyReview.js)
// ============================================================================
async function loadReviewTab(startDate, endDate) {
  const container = document.getElementById('review-content');
  if (!container) return;

  let isMonth = (!endDate && startDate.length === 7);

  const [summary, catExpenses, budgetProgress, tagExpenses] = await Promise.all([
    balancesService.getMonthSummary(startDate, endDate),
    balancesService.getCategoryExpenses(startDate, endDate),
    isMonth ? budgetsService.getBudgetProgress(startDate) : Promise.resolve([]),
    balancesService.getTagExpenses(startDate, endDate),
  ]);

  const topCats = catExpenses.slice(0, 5);
  const overBudget = budgetProgress.filter(b => b.status === 'danger');

  container.innerHTML = `
    <!-- Step 1: Overview -->
    <div class="review-step">
      <div class="review-step-header">
        <div class="review-step-number">1</div>
        <div class="review-step-title">Resumo do Período</div>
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

    <!-- Step 3: Tags breakdown -->
    <div class="review-step">
      <div class="review-step-header">
        <div class="review-step-number">3</div>
        <div class="review-step-title">Gastos por Etiqueta (Tags)</div>
      </div>
      ${tagExpenses.length === 0 ? `
        <p style="color:var(--text-secondary);font-size:13px;">Nenhuma tag (#exemplo) foi utilizada nas suas transações deste mês.</p>
      ` : tagExpenses.map(t => {
        const pct = summary.expense > 0 ? (t.total / summary.expense * 100).toFixed(1) : 0;
        return `
          <div style="margin-bottom:12px;">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
              <span style="font-size:14px;background:var(--color-primary-subtle);color:var(--color-primary);padding:2px 8px;border-radius:12px;font-weight:600;">${t.tag}</span>
              <span style="flex:1;"></span>
              <span style="font-weight:700;color:var(--text-primary)">${formatCurrency(t.total)}</span>
              <span style="font-size:12px;color:var(--text-secondary);min-width:40px;text-align:right">${pct}%</span>
            </div>
            <div class="progress-bar-track">
              <div class="progress-bar-fill" style="width:${pct}%;background:var(--color-primary)"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    ${isMonth ? `
    <!-- Step 4: Over budget -->
    <div class="review-step">
      <div class="review-step-header">
        <div class="review-step-number">4</div>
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
            <div style="font-size:12px;color:var(--text-secondary)">Limite: ${formatCurrency(b.amount)} | Gasto: ${formatCurrency(b.spent)}</div>
          </div>
          <div class="badge badge-expense">+${formatCurrency(b.spent - b.amount)}</div>
        </div>
      `).join('')}
    </div>
    ` : ''}

    <!-- Step 5: Next month note -->
    <div class="review-step">
      <div class="review-step-header">
        <div class="review-step-number">5</div>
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
