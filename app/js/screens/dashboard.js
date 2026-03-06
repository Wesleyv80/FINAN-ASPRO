/**
 * DASHBOARD SCREEN
 */

import { balancesService, transactionsService, categoriesService, creditCardsService, investmentsService } from '../services/services.js';
import { store } from '../store/store.js';
import { formatCurrency, formatDate, formatMonthLabel, getMonthOffset, categoryStyle, daysUntil } from '../utils.js';
import { drawDonutChart, drawLineChart } from '../components/charts.js';
import { openTransactionModal } from './quickEntry.js';

export async function renderDashboard(container) {
  const month = store.getState('currentMonth');

  container.innerHTML = `
    <div class="animate-fade-in">
      <div class="screen-header">
        <div>
          <h1 class="screen-title">Dashboard</h1>
          <p class="screen-subtitle">${formatMonthLabel(month)}</p>
        </div>
        <div class="screen-actions">
          <div class="month-nav">
            <button class="month-nav-btn" id="dash-prev-month">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <span class="month-nav-label" id="dash-month-label">${formatMonthLabel(month)}</span>
            <button class="month-nav-btn" id="dash-next-month">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
            </button>
          </div>
        </div>
      </div>

      <!-- Stats -->
      <div class="stats-grid" id="dash-stats">
        <div class="stat-card balance">
          <div class="stat-icon balance">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
          </div>
          <div class="stat-label">Saldo Total</div>
          <div class="stat-value balance" id="total-balance">Carregando...</div>
          <div class="stat-change">Todas as contas</div>
        </div>
        <div class="stat-card income">
          <div class="stat-icon income">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
          </div>
          <div class="stat-label">Receitas do Mês</div>
          <div class="stat-value income" id="month-income">-</div>
          <div class="stat-change" id="month-income-sub">Este mês</div>
        </div>
        <div class="stat-card expense">
          <div class="stat-icon expense">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>
          </div>
          <div class="stat-label">Despesas do Mês</div>
          <div class="stat-value expense" id="month-expense">-</div>
          <div class="stat-change" id="month-expense-sub">Este mês</div>
        </div>
      </div>

      <!-- Avisos / Lembretes (Visão 360) -->
      <div id="dash-alerts-container" style="display:none; flex-direction:column; gap:8px; margin-bottom: 24px;"></div>

      <!-- Charts + Transactions -->
      <div class="dashboard-grid">
        <div class="chart-card">
          <div class="card-header">
            <div>
              <div class="card-title">Gastos por Categoria</div>
              <div class="card-subtitle" id="chart-period">${formatMonthLabel(month)}</div>
            </div>
          </div>
          <div class="chart-canvas-wrapper">
            <canvas id="donut-chart" width="200" height="200"></canvas>
          </div>
          <div class="chart-legend" id="donut-legend"></div>
        </div>

        <div class="chart-card">
          <div class="card-header">
            <div class="card-title">Evolução Mensal</div>
            <div class="card-subtitle">Últimos 6 meses</div>
          </div>
          <canvas id="line-chart" width="400" height="220" style="width:100%;height:220px;"></canvas>
        </div>

        <div class="recent-transactions-card">
          <div class="recent-transactions-header">
            <div class="card-title">Últimas Transações</div>
            <button class="btn btn-secondary" id="view-all-btn" style="padding:6px 14px;font-size:12px;">Ver todas</button>
          </div>
          <div id="recent-transactions-list"></div>
        </div>
      </div>
    </div>
  `;

  // Load data
  await loadDashboardData(month);

  // Month navigation
  document.getElementById('dash-prev-month').onclick = () => {
    store.setState('currentMonth', getMonthOffset(store.getState('currentMonth'), -1));
    renderDashboard(container);
  };
  document.getElementById('dash-next-month').onclick = () => {
    store.setState('currentMonth', getMonthOffset(store.getState('currentMonth'), 1));
    renderDashboard(container);
  };

  document.getElementById('view-all-btn')?.addEventListener('click', () => {
    document.querySelector('[data-screen="transactions"]')?.click();
  });
}

async function loadDashboardData(month) {
  try {
    const [summary, totalBalance, catExpenses, evolution, recentTxns, categories] = await Promise.all([
      balancesService.getMonthSummary(month),
      balancesService.getTotalBalance(),
      balancesService.getCategoryExpenses(month),
      balancesService.getMonthlyEvolution(6),
      transactionsService.getByMonth(month),
      categoriesService.getAll(),
    ]);

    // Stats
    document.getElementById('total-balance').textContent = formatCurrency(totalBalance);
    document.getElementById('month-income').textContent = formatCurrency(summary.income);
    document.getElementById('month-expense').textContent = formatCurrency(summary.expense);

    // Donut
    const donutCanvas = document.getElementById('donut-chart');
    if (donutCanvas) {
      const donutData = catExpenses.slice(0, 7).map(e => ({
        label: e.category.name,
        value: e.total,
        color: e.category.color,
      }));
      drawDonutChart(donutCanvas, donutData);

      const legend = document.getElementById('donut-legend');
      if (legend) {
        if (donutData.length === 0) {
          legend.innerHTML = '<span style="color:var(--text-tertiary);font-size:13px;">Sem despesas este mês</span>';
        } else {
          legend.innerHTML = donutData.map(d => `
            <div class="legend-item">
              <div class="legend-dot" style="background:${d.color}"></div>
              <span>${d.label}</span>
            </div>
          `).join('');
        }
      }
    }

    // --- ALERTAS 360º ---
    const alertsContainer = document.getElementById('dash-alerts-container');
    const alerts = [];

    // 1. Faturas de Cartão
    const cards = await creditCardsService.getAllCards();
    const today = new Date();
    
    for (const card of cards) {
      // Calcular datas do mês atual
      let currentYear = today.getFullYear();
      let currentMonth = today.getMonth() + 1;
      
      const statementMonth = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
      const statement = await creditCardsService.getOrCreateStatement(card.id, statementMonth);
      
      if (statement.status !== 'paid' && statement.total_cents > 0) {
        // Obter datas reais de fechamento e vencimento (simplificado usando o dia configurado)
        let closeDate = new Date(currentYear, currentMonth - 1, card.close_day);
        let dueDate = new Date(currentYear, currentMonth - 1, card.due_day);
        
        // Se o dia de vencimento for menor que o de fechamento, significa que vence no mês seguinte
        if (card.due_day < card.close_day) {
          dueDate.setMonth(dueDate.getMonth() + 1);
        }

        const daysToClose = daysUntil(closeDate.toISOString().split('T')[0]);
        const daysToDue = daysUntil(dueDate.toISOString().split('T')[0]);

        if (daysToClose >= 0 && daysToClose <= 5) {
          alerts.push({
            icon: '💳',
            title: `Fatura do cartão ${card.name} fecha em ${daysToClose === 0 ? 'hoje' : daysToClose + ' dias'}`,
            type: 'warning'
          });
        } else if (daysToClose < 0 && daysToDue >= 0 && daysToDue <= 5) {
          alerts.push({
            icon: '⚠️',
            title: `Fatura do cartão ${card.name} vence em ${daysToDue === 0 ? 'hoje' : daysToDue + ' dias'}`,
            type: 'danger'
          });
        }
      }
    }

    // 2. Progresso de Cofrinhos / Metas
    const investments = await investmentsService.getAll();
    const goals = investments.filter(i => i.goal_amount > 0);
    
    for (const g of goals) {
      const pct = Math.min(((g.current_balance_cents || 0) / g.goal_amount) * 100, 100);
      if (pct > 0 && pct < 100) {
        alerts.push({
          icon: '🎯',
          title: `Cofrinho "${g.name}" está ${pct.toFixed(0)}% concluído`,
          type: 'info',
          progress: pct
        });
      }
    }

    if (alerts.length > 0) {
      alertsContainer.style.display = 'flex';
      alertsContainer.innerHTML = alerts.map(a => `
        <div style="background:var(--bg-secondary); border: 1px solid var(--border-color); border-left: 4px solid var(--color-${a.type || 'primary'}); border-radius: 8px; padding: 12px 16px; display:flex; align-items:center; gap: 12px;">
          <div style="font-size: 18px;">${a.icon}</div>
          <div style="flex:1;">
            <div style="font-weight: 500; font-size: 13px; color: var(--text-primary);">${a.title}</div>
            ${a.progress ? `
              <div style="height: 4px; background: var(--border-color); border-radius: 2px; margin-top: 6px; overflow:hidden;">
                <div style="height: 100%; width: ${a.progress}%; background: var(--color-primary);"></div>
              </div>
            ` : ''}
          </div>
        </div>
      `).join('');
    } else {
      alertsContainer.style.display = 'none';
      alertsContainer.innerHTML = '';
    }

    // Line chart
    const lineCanvas = document.getElementById('line-chart');
    if (lineCanvas) {
      drawLineChart(lineCanvas, evolution);
    }

    // Recent transactions
    const catMap = {};
    categories.forEach(c => { catMap[c.id] = c; });
    const list = document.getElementById('recent-transactions-list');
    const recent = recentTxns.slice(0, 8);

    if (list) {
      if (recent.length === 0) {
        list.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon">💸</div>
            <div class="empty-state-title">Nenhuma transação</div>
            <div class="empty-state-text">Use o botão + para registrar sua primeira transação.</div>
          </div>
        `;
      } else {
        list.innerHTML = recent.map(t => {
          const cat = catMap[t.category_id];
          const style = categoryStyle(cat);
          const isIncome = t.type === 'income';
          const isTransfer = t.is_transfer;
          return `
            <div class="transaction-item" data-id="${t.id}">
              <div class="transaction-icon" style="background:${isTransfer ? '#F5EEF8' : style.bg}">
                ${isTransfer ? '🔄' : (cat?.emoji || '📦')}
              </div>
              <div class="transaction-info">
                <div class="transaction-desc">${t.description || cat?.name || 'Sem descrição'}</div>
                <div class="transaction-meta">${formatDate(t.date)} ${cat && !isTransfer ? '· ' + cat.name : ''}</div>
              </div>
              <div class="transaction-amount ${isTransfer ? 'transfer' : (isIncome ? 'income' : 'expense')}">
                ${isIncome ? '+' : '-'}${formatCurrency(t.amount)}
              </div>
            </div>
          `;
        }).join('');
      }
    }
  } catch (err) {
    console.error('Dashboard error:', err);
  }
}
