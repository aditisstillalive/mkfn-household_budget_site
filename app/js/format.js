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

/** True when `code` is a currency this browser can format (e.g. "USD", "EUR"). */
export function isCurrency(code) {
  if (typeof code !== 'string' || !/^[A-Za-z]{3}$/.test(code)) return false;
  try {
    makeMoneyFormat(code, 0);
    return true;
  } catch {
    return false;
  }
}

/** Switch the currency used by money(); an unknown code is ignored and false is returned. */
export function setCurrency(code) {
  if (!isCurrency(code)) return false;
  if (code === currency) return true;
  currency = code;
  moneyFmt = makeMoneyFormat(code, 2);
  moneyFmtShort = makeMoneyFormat(code, 0);
  return true;
}

export function money(cents, { whole = false, sign = false } = {}) {
  // Round first so a figure that shows as zero never carries a sign ("−$0").
  const value = whole ? Math.round((cents || 0) / 100) : Math.round(cents || 0) / 100;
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

/**
 * Parse an amount typed by a person into cents: "12.50", "1,200", "1,200.50", "1.200,50", "12,50" or "$ 40".
 * When both separators appear the last one is the decimal point; a lone separator followed by exactly three digits
 * in groups ("1,200" or "1.200.000") is a thousands separator. Anything else ambiguous ("12.34.56") is NaN.
 */
export function parseMoney(text) {
  let s = String(text ?? '').trim().replace(/[\s\u00a0'’]/g, '');
  // A minus may come before or after a currency symbol: "-$40" and "$-40" are both negative.
  const lead = s.match(/^[^\d.,]*/)[0];
  const negative = lead.includes('-') || lead.includes('−');
  s = s.slice(lead.length).replace(/[^\d.,]+$/, '');
  if (!/^[\d.,]+$/.test(s)) return NaN;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastDot !== -1 && lastComma !== -1) {
    const dec = lastDot > lastComma ? '.' : ',';
    const thou = dec === '.' ? ',' : '.';
    const [int, frac, extra] = s.split(dec);
    if (extra !== undefined || !/^\d{1,3}([.,]\d{3})*$/.test(int) || int.includes(dec)) return NaN;
    s = `${int.split(thou).join('')}.${frac}`;
  } else if (lastDot !== -1 || lastComma !== -1) {
    const sep = lastDot !== -1 ? '.' : ',';
    const parts = s.split(sep);
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0] !== '' && parts[0] !== '0' && sep === ',')) {
      // "1,200" or "1.200.000": thousands groups.
      if (!parts.slice(1).every((p) => p.length === 3) || !/^\d{1,3}$/.test(parts[0])) return NaN;
      s = parts.join('');
    } else {
      s = parts.join('.');
    }
  }
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return NaN;
  const cents = Math.round(parseFloat(s) * 100);
  return negative ? -cents : cents;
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

/** Day number and short month name for a date badge, in the reader's locale ({ day: '28', month: 'Nov' }). */
export function dayMonth(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const parts = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).formatToParts(new Date(y, m - 1, d));
  return { day: parts.find((p) => p.type === 'day')?.value || String(d), month: parts.find((p) => p.type === 'month')?.value || '' };
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
}
