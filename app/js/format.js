// Formatting helpers shared by every view: money in the household's currency, dates and months, and HTML escaping.
// Amounts are stored as integer cents everywhere, so sums never drift.

let currency = 'USD';
let moneyFmt = makeMoneyFormat(currency, 2);
let moneyFmtShort = makeMoneyFormat(currency, 0);

function makeMoneyFormat(code, digits) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function setCurrency(code) {
  if (code === currency) return;
  currency = code;
  moneyFmt = makeMoneyFormat(code, 2);
  moneyFmtShort = makeMoneyFormat(code, 0);
}

export function money(cents, { whole = false, sign = false } = {}) {
  const value = (cents || 0) / 100;
  const text = (whole ? moneyFmtShort : moneyFmt).format(Math.abs(value));
  if (value < 0) return `−${text}`;
  return sign && value > 0 ? `+${text}` : text;
}

/** Compact axis labels: 1.2k, 15k. */
export function moneyAxis(cents) {
  const v = Math.round(cents / 100);
  if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`;
  return String(v);
}

export function percent(ratio, digits = 0) {
  if (!Number.isFinite(ratio)) return '—';
  return `${(ratio * 100).toFixed(digits)}%`;
}

/** Parse "12.50" or "1,200" typed by a person into cents; NaN when it is not a number. */
export function parseMoney(text) {
  const clean = String(text).replace(/[^0-9.\-]/g, '');
  if (clean === '' || clean === '-' || clean === '.') return NaN;
  return Math.round(parseFloat(clean) * 100);
}

export function centsToInput(cents) {
  return ((cents || 0) / 100).toFixed(2);
}

const pad = (n) => String(n).padStart(2, '0');

export function isoDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayIso() {
  return isoDate(new Date());
}

export function monthKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function currentMonth() {
  return monthKey(new Date());
}

/** Shift a "YYYY-MM" key by n months. */
export function addMonths(key, n) {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + n, 1));
}

export function daysInMonth(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function monthLabel(key, style = 'long') {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: style, year: 'numeric' });
}

export function monthShort(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short' });
}

export function dayLabel(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function shortDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
}
