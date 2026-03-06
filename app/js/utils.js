/**
 * UTILS.JS — Shared helpers
 */

export function formatCurrency(value, symbol = true) {
  const v = parseFloat(value) || 0;
  if (symbol) {
    return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function formatMonthLabel(month) {
  // month = "YYYY-MM"
  const [y, m] = month.split('-');
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

export function getMonthOffset(base, offset) {
  const [y, m] = base.split('-').map(Number);
  const d = new Date(y, m - 1 + offset, 1);
  return d.toISOString().slice(0, 7);
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function daysUntil(dateStr) {
  const target = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((target - now) / (1000 * 60 * 60 * 24));
}

export function categoryStyle(category) {
  if (!category) return { bg: '#F1F5F9', color: '#475569', emoji: '📦' };
  return { bg: category.color + '22', color: category.color, emoji: category.emoji };
}

// ==========================================================
// TAGS / HASHTAGS
// ==========================================================
export function extractTags(text) {
  if (!text) return [];
  const matches = text.match(/#[\wÀ-ú]+/g);
  return matches ? matches.map(t => t.toLowerCase()) : [];
}

export function removeTags(text) {
  if (!text) return '';
  return text.replace(/#[\wÀ-ú]+/g, '').trim();
}

export const ACCOUNT_COLORS = [
  '#4A90D9', '#27AE60', '#E74C3C', '#8E44AD', '#F39C12',
  '#16A085', '#2C3E50', '#D35400', '#1ABC9C', '#E91E63',
];
