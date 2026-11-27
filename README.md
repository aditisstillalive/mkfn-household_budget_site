# Tallyhouse: a household budget that lives in your browser

[![make.fun bounty](https://make.fun/badge/best-household-budget-site-20261126-1457.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457)
[![rank](https://make.fun/badge/best-household-budget-site-20261126-1457/aditisstillalive/mkfn-household_budget_site/rank.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457)
[![reward](https://make.fun/badge/best-household-budget-site-20261126-1457/aditisstillalive/mkfn-household_budget_site/reward.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457)

My entry for the make.fun bounty [“Make the best household budget site”](https://make.fun/bounty/best-household-budget-site-20261126-1457).

![Overview](screenshots/1-overview.jpg)

Tallyhouse is a static, offline household budget. Open `app/index.html` from any static server and it works with no
network request. There are no accounts and no build step, and your figures stay in `localStorage` on your device.
On first visit it loads the **Marlowe-Adeyemi household**, a sample family with twelve months of history dated up to
today, so every page has real figures you can change.

## Pages

| Page | What it does |
| --- | --- |
| **Overview** | Income, spending, budget left and savings rate for the month; budget vs actual with a pace marker; a spending donut with the needs/wants/savings split; a spending-pace chart; bills due in the next two weeks; six months of cash flow; plain-language pointers on what to do next; recent transactions; goal progress. |
| **Transactions** | Search, filter by type or category, sort, add/edit/delete income and expenses, and export the month as CSV. |
| **Budgets** | Edit monthly limits inline, see spent/left/status per category with 3-month averages, fill the plan from averages, add, rename, recolour, regroup or delete categories, and compare the month against the 50/30/20 guideline. |
| **Bills** | Recurring bills on a month calendar and a checklist. Ticking a bill records the payment as an expense. Overdue bills are flagged. |
| **Goals** | Savings goals with progress rings and the monthly amount needed to hit each target date. Add money (logged as a savings transfer), withdraw, edit or delete a goal. |
| **Debts** | Balances, rates and minimums, with a payoff planner: set an extra monthly amount, choose avalanche or snowball, and see the debt-free date, the interest paid, the interest the extra saves and the order the debts clear. You can record payments, add, edit or delete debts. |
| **Reports** | 6 or 12 months of income vs spending, share of income kept against 20%, any category's history against its budget, income sources, and a table of every category with sparklines. |
| **Settings** | Household name and currency, a JSON backup you can download and restore, reload the sample or start blank, and a short guide to running a household budget. |

The month switcher in the header moves every monthly page back through history, or up to a year ahead to plan. The site works at phone width: the
navigation wraps into pills, the budget table turns into cards, and a floating ＋ button adds a transaction.

## Layout

```
app/index.html            shell: sidebar navigation, header, dialog
app/css/style.css         all styles (system fonts, no downloads)
app/js/main.js            hash router; each page is loaded by import() on first visit
app/js/store.js           state, localStorage persistence and every action
app/js/sample-data.js     the seeded sample household (loaded only when there is no saved data)
app/js/format.js          money, dates, escaping
app/js/calc.js            totals, budget vs actual, cash flow, 50/30/20, bills due, insights
app/js/charts.js          hand-written SVG charts: donut, bars, pace line, trend line, ring, budget bar
app/js/payoff.js          month-by-month debt payoff simulation (avalanche / snowball)
app/js/ui.js              form dialog, confirm, toast, download helper
app/js/views/*.js         one module per page
```

The first load is the shell, the stylesheet and three small modules, about 13 KB gzipped. Pages and charts load on demand.

## Run it

```sh
node serve.ts                                 # http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier the way the grader does
```

`main.ts` copies `app/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's unchanged
`vendor/makefun-frontend.ts`. `shots.json` lists the views the screenshots were taken of.

## License

[MIT](LICENSE)
