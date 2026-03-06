/**
 * CHARTS.JS — Canvas-based charts (no dependencies)
 */

// ============================================================
// PIE / DONUT CHART
// ============================================================
export function drawDonutChart(canvas, data) {
  // data: [{ label, value, color }]
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.38;
  const innerRadius = radius * 0.58;

  ctx.clearRect(0, 0, size, size);

  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) {
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--border-color') || '#E2E8F0';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2, true);
    ctx.fill();
    return;
  }

  let startAngle = -Math.PI / 2;
  const gap = 0.03;

  data.forEach((item) => {
    const sliceAngle = (item.value / total) * (Math.PI * 2) - gap;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, startAngle, startAngle + sliceAngle);
    ctx.closePath();
    ctx.fillStyle = item.color;
    ctx.fill();
    startAngle += sliceAngle + gap;
  });

  // Center hole
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-secondary').trim() || '#ffffff';
  ctx.fillStyle = bg;
  ctx.fill();

  // Center text
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-primary').trim() || '#0F172A';
  ctx.font = `bold ${size * 0.1}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatCurrency(total, true), cx, cy);
}

// ============================================================
// LINE CHART
// ============================================================
export function drawLineChart(canvas, data) {
  // data: [{ label, income, expense }]
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);

  if (!data || data.length === 0) return;

  const padding = { top: 20, right: 20, bottom: 40, left: 60 };
  const chartW = W - padding.left - padding.right;
  const chartH = H - padding.top - padding.bottom;

  const allValues = data.flatMap(d => [d.income, d.expense]).filter(v => v >= 0);
  const maxVal = Math.max(...allValues, 1);
  const minVal = 0;

  const xStep = chartW / Math.max(data.length - 1, 1);

  const toX = (i) => padding.left + i * xStep;
  const toY = (v) => padding.top + chartH - ((v - minVal) / (maxVal - minVal)) * chartH;

  // Gridlines
  const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--border-color').trim() || '#E2E8F0';
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  const gridLines = 4;
  for (let i = 0; i <= gridLines; i++) {
    const y = padding.top + (chartH / gridLines) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(W - padding.right, y);
    ctx.stroke();

    const val = maxVal - (maxVal / gridLines) * i;
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-tertiary').trim() || '#94A3B8';
    ctx.font = `11px Inter, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatCurrency(val, true), padding.left - 8, y);
  }

  // Draw line function
  function drawLine(key, color) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Fill gradient
    const grad = ctx.createLinearGradient(0, padding.top, 0, H - padding.bottom);
    grad.addColorStop(0, color + '33');
    grad.addColorStop(1, color + '00');

    const fillPath = new Path2D();
    data.forEach((d, i) => {
      const x = toX(i);
      const y = toY(d[key]);
      if (i === 0) { ctx.moveTo(x, y); fillPath.moveTo(x, y); }
      else { ctx.lineTo(x, y); fillPath.lineTo(x, y); }
    });
    ctx.stroke();

    // Fill under line
    fillPath.lineTo(toX(data.length - 1), H - padding.bottom);
    fillPath.lineTo(toX(0), H - padding.bottom);
    fillPath.closePath();
    ctx.fillStyle = grad;
    ctx.fill(fillPath);

    // Dots
    data.forEach((d, i) => {
      const x = toX(i);
      const y = toY(d[key]);
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg-secondary').trim() || '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  drawLine('income', '#27AE60');
  drawLine('expense', '#E74C3C');

  // X labels
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim() || '#475569';
  ctx.font = `11px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  data.forEach((d, i) => {
    ctx.fillText(d.label, toX(i), H - padding.bottom + 8);
  });
}


// ============================================================
// BAR CHART
// ============================================================
export function drawBarChart(canvas, data) {
  // data: [{ label, value, color }]
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);

  if (!data || data.length === 0) return;

  const padding = { top: 20, right: 10, bottom: 30, left: 50 };
  const chartW = W - padding.left - padding.right;
  const chartH = H - padding.top - padding.bottom;

  const maxVal = Math.max(...data.map(d => d.value), 1);
  const barGap = 12;
  const barW = (chartW - (data.length - 1) * barGap) / data.length;

  // Gridlines
  const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--border-color').trim() || '#E2E8F0';
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  const gridLines = 3;
  for (let i = 0; i <= gridLines; i++) {
    const y = padding.top + (chartH / gridLines) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(W - padding.right, y);
    ctx.stroke();

    const val = maxVal - (maxVal / gridLines) * i;
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-tertiary').trim() || '#94A3B8';
    ctx.font = `10px Inter, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText((val / 100).toFixed(0), padding.left - 8, y);
  }

  // Draw bars
  data.forEach((d, i) => {
    const h = (d.value / maxVal) * chartH;
    const x = padding.left + i * (barW + barGap);
    const y = padding.top + chartH - h;

    const barColor = d.color || getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim() || '#4A90D9';
    
    // Create gradient
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, barColor);
    grad.addColorStop(1, barColor + 'AA');

    ctx.fillStyle = grad;
    // Rounded top rect
    const radius = Math.min(4, barW / 2);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.lineTo(x + barW - radius, y);
    ctx.quadraticCurveTo(x + barW, y, x + barW, y + radius);
    ctx.lineTo(x + barW, y + h);
    ctx.closePath();
    ctx.fill();

    // X label
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim() || '#475569';
    ctx.font = `10px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(d.label, x + barW / 2, padding.top + chartH + 8);
  });
}

function formatCurrency(value, compact = false) {
  if (compact && value >= 1000) {
    return 'R$' + (value / 1000).toFixed(1) + 'k';
  }
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
