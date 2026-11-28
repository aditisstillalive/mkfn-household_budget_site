// Hand-drawn SVG charts (no library): a donut for shares, paired bars for income against spending, a pace line for
// the month, a trend line and a progress ring. Each returns an SVG string sized by its viewBox, so it scales with
// its card; every mark carries a <title> so hovering or a screen reader gives the exact figure.

import { esc, money, moneyAxis, monthShort } from './format.js';

const f = (n) => Math.round(n * 10) / 10;

function niceMax(v) {
  if (v <= 0) return 100;
  const mag = 10 ** Math.floor(Math.log10(v));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => s * mag >= v);
  return step * mag;
}

function arc(cx, cy, r, a0, a1) {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const x0 = cx + r * Math.sin(a0);
  const y0 = cy - r * Math.cos(a0);
  const x1 = cx + r * Math.sin(a1);
  const y1 = cy - r * Math.cos(a1);
  return `M${f(x0)} ${f(y0)}A${r} ${r} 0 ${large} 1 ${f(x1)} ${f(y1)}`;
}

/** Donut of `{label, value, color}` slices with a figure in the middle. */
export function donut(slices, { centre = '', caption = '', size = 220 } = {}) {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const c = size / 2;
  const r = size / 2 - 18;
  let a = 0;
  const paths = slices
    .filter((s) => s.value > 0)
    .map((s) => {
      const span = (s.value / total) * Math.PI * 2;
      const gap = span > 0.06 ? 0.012 : 0;
      const d = span >= Math.PI * 2 - 0.001
        ? `M${c} ${c - r}a${r} ${r} 0 1 1 -0.01 0`
        : arc(c, c, r, a + gap, a + span - gap);
      a += span;
      return `<path d="${d}" stroke="${s.color}" stroke-width="26" fill="none"><title>${esc(s.label)}: ${money(s.value)} (${Math.round((s.value / total) * 100)}%)</title></path>`;
    })
    .join('');
  return `<svg class="chart donut" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(caption)}">
    <circle cx="${c}" cy="${c}" r="${r}" stroke="var(--track)" stroke-width="26" fill="none"/>${paths}
    <text x="${c}" y="${c - 4}" text-anchor="middle" class="donut-figure">${esc(centre)}</text>
    <text x="${c}" y="${c + 18}" text-anchor="middle" class="donut-caption">${esc(caption)}</text></svg>`;
}

/** Income vs spending bars per month, with the net as a dot. */
export function cashflowBars(months, { height = 220 } = {}) {
  const w = 560;
  const pad = { l: 44, r: 8, t: 12, b: 26 };
  const max = niceMax(Math.max(...months.map((m) => Math.max(m.income, m.spent))));
  // A month that spent more than came in has a negative net; the axis drops below zero to show it.
  const worst = Math.min(0, ...months.map((m) => m.net));
  const min = worst < 0 ? -niceMax(-worst) : 0;
  const ih = height - pad.t - pad.b;
  const band = (w - pad.l - pad.r) / months.length;
  const bw = Math.min(22, band / 3);
  const y = (v) => pad.t + ih - ((v - min) / (max - min)) * ih;
  const levels = min < 0 ? [min, 0, max / 2, max] : [0, max * 0.25, max * 0.5, max * 0.75, max];
  const grid = levels
    .map((v) => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${f(y(v))}" y2="${f(y(v))}" class="grid${v === 0 && min < 0 ? ' zero' : ''}"/>
      <text x="${pad.l - 6}" y="${f(y(v) + 4)}" text-anchor="end" class="axis">${moneyAxis(v)}</text>`)
    .join('');
  const bars = months
    .map((m, i) => {
      const x = pad.l + band * i + band / 2;
      return `<rect x="${f(x - bw - 2)}" y="${f(y(m.income))}" width="${f(bw)}" height="${f(y(0) - y(m.income))}" rx="3" class="bar-income"><title>${monthShort(m.month)} income ${money(m.income)}</title></rect>
        <rect x="${f(x + 2)}" y="${f(y(m.spent))}" width="${f(bw)}" height="${f(y(0) - y(m.spent))}" rx="3" class="bar-spent"><title>${monthShort(m.month)} spending ${money(m.spent)}</title></rect>
        <text x="${f(x)}" y="${height - 8}" text-anchor="middle" class="axis">${monthShort(m.month)}</text>`;
    })
    .join('');
  const pts = months.map((m, i) => [pad.l + band * i + band / 2, y(m.net)]);
  const line = `<polyline points="${pts.map((p) => p.map(f).join(',')).join(' ')}" class="net-line"/>` +
    pts.map((p, i) => `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="4" class="net-dot"><title>${monthShort(months[i].month)} left over ${money(months[i].net)}</title></circle>`).join('');
  return `<svg class="chart" viewBox="0 0 ${w} ${height}" role="img" aria-label="Income and spending by month">${grid}${bars}${line}</svg>`;
}

/**
 * Cumulative spending this month against a straight line from zero to the month's budget. The x axis runs from the
 * start of the month (0) to the end of the last day (days), and cumulative[i] is plotted at the end of day i + 1,
 * so the even-pace line at day d is budget × d / days: the same figure monthProgress() gives the caption.
 */
export function paceChart(cumulative, budget, { height = 170 } = {}) {
  const w = 560;
  const pad = { l: 44, r: 10, t: 12, b: 24 };
  const days = cumulative.length;
  const last = cumulative.filter((v) => v !== null);
  const max = niceMax(Math.max(budget, ...last, 1));
  const ih = height - pad.t - pad.b;
  const x = (d) => pad.l + (d / days) * (w - pad.l - pad.r);
  const y = (v) => pad.t + ih - (v / max) * ih;
  const grid = [0, 0.5, 1]
    .map((p) => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${f(y(max * p))}" y2="${f(y(max * p))}" class="grid"/>
      <text x="${pad.l - 6}" y="${f(y(max * p) + 4)}" text-anchor="end" class="axis">${moneyAxis(max * p)}</text>`)
    .join('');
  const pts = [`${f(x(0))},${f(y(0))}`, ...last.map((v, i) => `${f(x(i + 1))},${f(y(v))}`)].join(' ');
  const area = last.length ? `<polygon points="${pts} ${f(x(last.length))},${f(y(0))}" class="pace-area"/>` : '';
  const ticks = [1, 8, 15, 22, days].map((d) => `<text x="${f(x(d))}" y="${height - 6}" text-anchor="${d === days ? 'end' : 'middle'}" class="axis">${d}</text>`).join('');
  const end = last.length ? `<circle cx="${f(x(last.length))}" cy="${f(y(last[last.length - 1]))}" r="4.5" class="pace-dot"><title>Spent so far ${money(last[last.length - 1])}</title></circle>` : '';
  return `<svg class="chart" viewBox="0 0 ${w} ${height}" role="img" aria-label="Spending pace this month">${grid}
    <line x1="${f(x(0))}" y1="${f(y(0))}" x2="${f(x(days))}" y2="${f(y(budget))}" class="plan-line"><title>Even pace to ${money(budget)}</title></line>
    ${area}<polyline points="${pts}" class="pace-line"/>${end}${ticks}</svg>`;
}

/**
 * A single series over months, with an optional dashed reference value (a budget). With `years`, a second axis row
 * gives the year under the first point and wherever the year changes, for series that run over several years.
 */
export function trendLine(points, { width = 560, height = 200, reference = 0, color = 'var(--accent)', axis = moneyAxis, label = money, years = false } = {}) {
  const w = width;
  const pad = { l: 44, r: 12, t: 14, b: years ? 40 : 26 };
  const max = niceMax(Math.max(reference, ...points.map((p) => p.amount), 1));
  const ih = height - pad.t - pad.b;
  const x = (i) => pad.l + (i / Math.max(1, points.length - 1)) * (w - pad.l - pad.r);
  const y = (v) => pad.t + ih - (v / max) * ih;
  const grid = [0, 0.5, 1]
    .map((p) => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${f(y(max * p))}" y2="${f(y(max * p))}" class="grid"/>
      <text x="${pad.l - 6}" y="${f(y(max * p) + 4)}" text-anchor="end" class="axis">${axis(max * p)}</text>`)
    .join('');
  const pts = points.map((p, i) => `${f(x(i))},${f(y(p.amount))}`).join(' ');
  const dots = points
    .map((p, i) => `<circle cx="${f(x(i))}" cy="${f(y(p.amount))}" r="3.5" fill="${color}"><title>${monthShort(p.month)} ${p.month.slice(0, 4)}: ${label(p.amount)}</title></circle>
      <text x="${f(x(i))}" y="${height - (years ? 22 : 8)}" text-anchor="middle" class="axis">${monthShort(p.month).slice(0, 3)}</text>${
  years && (i === 0 || p.month.slice(0, 4) !== points[i - 1].month.slice(0, 4))
    ? `<text x="${f(x(i))}" y="${height - 6}" text-anchor="middle" class="axis axis-year">${p.month.slice(0, 4)}</text>` : ''}`)
    .join('');
  const ref = reference
    ? `<line x1="${pad.l}" x2="${w - pad.r}" y1="${f(y(reference))}" y2="${f(y(reference))}" class="plan-line"><title>Target ${label(reference)}</title></line>`
    : '';
  return `<svg class="chart" viewBox="0 0 ${w} ${height}" role="img" aria-label="Monthly trend">${grid}${ref}
    <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>${dots}</svg>`;
}

/** Progress ring for a savings goal. */
export function ring(ratio, color, { size = 76, label = '' } = {}) {
  const r = size / 2 - 7;
  const c = 2 * Math.PI * r;
  const p = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
  return `<svg class="ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(label)}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="8"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round"
      stroke-dasharray="${f(c * p)} ${f(c)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="${size / 2}" y="${size / 2 + 5}" text-anchor="middle" class="ring-figure">${Math.round(p * 100)}%</text></svg>`;
}

/** Horizontal budget bar: fill for spending, a tick for where the month's pace says it should be. */
export function budgetBar(actual, budget, { pace = null, color = 'var(--accent)' } = {}) {
  const used = budget ? actual / budget : actual ? 1 : 0;
  const width = Math.min(100, used * 100);
  const cls = budget && actual > budget ? 'over' : '';
  const tick = pace !== null && pace < 1 && budget ? `<span class="pace-tick" style="left:${(pace * 100).toFixed(1)}%" title="Where an even pace would be today"></span>` : '';
  return `<div class="bbar ${cls}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(used * 100)}">
    <span class="bbar-fill" style="width:${width.toFixed(1)}%;background:${cls ? 'var(--danger)' : color}"></span>${tick}</div>`;
}
