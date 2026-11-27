// Settings & help: the household's name and currency, backups (download and restore a JSON file, all in the
// browser), resetting to the sample household or starting blank, and a short guide to running a household budget.

import { state, importData, resetToSample, startEmpty, updateSettings } from '../store.js';
import { esc, todayIso } from '../format.js';
import { confirmAction, download, toast } from '../ui.js';

const CURRENCIES = [
  ['USD', 'US dollar'], ['EUR', 'Euro'], ['GBP', 'Pound sterling'], ['CAD', 'Canadian dollar'], ['AUD', 'Australian dollar'],
  ['NZD', 'New Zealand dollar'], ['INR', 'Indian rupee'], ['IDR', 'Indonesian rupiah'], ['NGN', 'Nigerian naira'],
  ['ZAR', 'South African rand'], ['JPY', 'Japanese yen'], ['SGD', 'Singapore dollar'], ['MXN', 'Mexican peso'], ['BRL', 'Brazilian real'],
];

const GUIDE = [
  ['Start with what actually comes in', 'Budget from take-home pay, not salary. If income varies, plan on your lowest month of the last six and treat the rest as a bonus.'],
  ['List the bills first', 'Rent, utilities, childcare, insurance: put each on Bills with its due day. They are the part of the month you already know.'],
  ['Give every category a limit', 'Use “Use 3-month averages” on Budgets for an honest first draft, then trim one or two wants rather than everything at once.'],
  ['Pay yourself first', 'Schedule a savings transfer for payday. Even 5% builds the habit; aim for 20% over time, or three months of essentials as an emergency fund.'],
  ['Check in weekly, not daily', 'Ten minutes on Sunday: tick paid bills, add cash spending, and look at the pace line on Overview. Adjust before the month gets away.'],
  ['Review at month end', 'Reports shows which categories run over again and again. Raise those budgets to reality and find the money elsewhere.'],
];

export function render(root) {
  const json = JSON.stringify(state);
  root.innerHTML = `<div class="grid">
    <section class="card span-6"><header class="card-head"><h2>Household</h2></header>
      <form class="settings-form" id="settings-form">
        <label class="field"><span class="field-label">Household name</span><input name="household" maxlength="40" value="${esc(state.household)}"></label>
        <label class="field"><span class="field-label">Currency</span><select name="currency">${CURRENCIES
          .map(([code, name]) => `<option value="${code}"${state.currency === code ? ' selected' : ''}>${code} · ${name}</option>`)
          .join('')}</select><span class="field-hint">Changes how amounts are shown; figures are not converted.</span></label>
        <button type="submit" class="btn btn-primary">Save settings</button>
      </form></section>
    <section class="card span-6"><header class="card-head"><h2>Your data</h2></header>
      <p class="card-note">Everything is kept in this browser on this device: ${state.transactions.length} transactions, ${state.bills.length} bills,
        ${state.goals.length} goals (${(json.length / 1024).toFixed(0)} KB). Download a backup to move it to another device.</p>
      <div class="btn-stack">
        <button type="button" class="btn btn-primary" data-action="backup">Download backup (.json)</button>
        <label class="btn btn-ghost file-btn">Restore from backup<input type="file" accept="application/json,.json" data-action="restore"></label>
        <button type="button" class="btn btn-ghost" data-action="sample">Reload sample household</button>
        <button type="button" class="btn btn-danger-ghost" data-action="empty">Start with a blank budget</button>
      </div></section>
    <section class="card span-12 guide"><header class="card-head"><h2>Running a household budget: six habits</h2></header>
      <ol class="guide-list">${GUIDE.map(([t, d]) => `<li><b>${esc(t)}</b><p>${esc(d)}</p></li>`).join('')}</ol></section>
  </div>`;

  root.querySelector('#settings-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    updateSettings({ household: d.household.trim() || 'My household', currency: d.currency });
    toast('Settings saved');
  });
  root.querySelector('[data-action=backup]').addEventListener('click', () => {
    download(`tallyhouse-backup-${todayIso()}.json`, JSON.stringify(state, null, 1), 'application/json');
    toast('Backup downloaded');
  });
  root.querySelector('[data-action=restore]').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      importData(JSON.parse(await file.text()));
      toast('Backup restored');
    } catch (err) {
      toast(err instanceof SyntaxError ? 'That file is not valid JSON.' : err.message);
    }
    // Clear the picker so choosing the same (fixed) file again fires another change.
    e.target.value = '';
  });
  root.querySelector('[data-action=sample]').addEventListener('click', () => confirmAction({
    title: 'Reload the sample household?',
    message: 'Your current figures are replaced by the Marlowe-Adeyemi sample. Download a backup first if you want to keep them.',
    confirm: 'Reload sample',
    onConfirm: async () => {
      await resetToSample();
      toast('Sample household loaded');
    },
  }));
  root.querySelector('[data-action=empty]').addEventListener('click', () => confirmAction({
    title: 'Start with a blank budget?',
    message: 'All transactions, bills, goals and budgets are cleared. Categories are kept so you can begin right away.',
    confirm: 'Clear everything',
    onConfirm: async () => {
      await startEmpty();
      toast('Blank budget ready');
    },
  }));
}
