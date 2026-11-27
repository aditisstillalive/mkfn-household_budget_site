// Debt payoff planner: month by month, interest is added to each balance, every debt gets its minimum, and the rest
// of the monthly debt budget goes to one target debt. Avalanche targets the highest interest rate (least interest
// paid); snowball targets the smallest balance (quickest first win). When a debt is cleared its minimum rolls into
// the next target. Amounts are in cents.

const MAX_MONTHS = 600;

/** Payment order: avalanche by rate, snowball by balance, each breaking ties with the other. */
function order(debts, strategy) {
  return [...debts].sort((a, b) => (strategy === 'snowball'
    ? a.balance - b.balance || b.apr - a.apr
    : b.apr - a.apr || a.balance - b.balance));
}

/**
 * @returns {{ months: number, interest: number, totals: number[], cleared: {id: string, name: string, month: number}[],
 *   feasible: boolean }} totals[i] is the combined balance after month i (totals[0] is today).
 */
export function planPayoff(debts, extra, strategy = 'avalanche') {
  let live = order(debts.filter((d) => d.balance > 0), strategy).map((d) => ({ ...d }));
  const budget = live.reduce((s, d) => s + d.minPayment, 0) + Math.max(0, extra);
  const totals = [live.reduce((s, d) => s + d.balance, 0)];
  const cleared = [];
  let interest = 0;
  let month = 0;

  while (live.some((d) => d.balance > 0) && month < MAX_MONTHS) {
    month += 1;
    for (const d of live) {
      if (d.balance <= 0) continue;
      const charge = Math.round((d.balance * d.apr) / 1200);
      d.balance += charge;
      interest += charge;
    }
    let left = budget;
    for (const d of live) {
      if (d.balance <= 0) continue;
      const pay = Math.min(d.balance, d.minPayment, left);
      d.balance -= pay;
      left -= pay;
    }
    // Snowball always targets whichever balance is now smallest.
    if (strategy === 'snowball') live = order(live, strategy);
    for (const d of live) {
      if (left <= 0) break;
      if (d.balance <= 0) continue;
      const pay = Math.min(d.balance, left);
      d.balance -= pay;
      left -= pay;
    }
    for (const d of live) {
      if (d.balance <= 0 && !cleared.some((c) => c.id === d.id)) cleared.push({ id: d.id, name: d.name, month });
    }
    totals.push(live.reduce((s, d) => s + Math.max(0, d.balance), 0));
    // A budget that does not even cover the interest never finishes.
    if (month > 12 && totals[month] >= totals[month - 12]) return { months: Infinity, interest, totals, cleared, feasible: false };
  }
  return { months: month, interest, totals, cleared, feasible: !live.some((d) => d.balance > 0) };
}
