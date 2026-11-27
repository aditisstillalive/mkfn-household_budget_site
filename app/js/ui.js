// Shared interface pieces: the form dialog every "Add" and "Edit" button opens, a confirm prompt, toasts, and the
// option lists for category pickers.

import { esc } from './format.js';
import { expenseCategories, incomeCategories } from './store.js';

const dialog = document.getElementById('dialog');

/**
 * Open the form dialog. `body` is the form's fields as HTML; `onSubmit(data, form)` gets the form's values as an
 * object and returns an error message to keep the dialog open, or nothing to close it.
 */
export function openForm({ title, body, submit = 'Save', danger = null, onSubmit }) {
  dialog.innerHTML = `<form method="dialog" class="dialog-form" novalidate>
    <header class="dialog-head"><h2>${esc(title)}</h2>
      <button type="button" class="icon-btn" data-close aria-label="Close">✕</button></header>
    <div class="dialog-body">${body}</div>
    <p class="form-error" role="alert" hidden></p>
    <footer class="dialog-foot">
      ${danger ? `<button type="button" class="btn btn-danger-ghost" data-danger>${esc(danger.label)}</button>` : ''}
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-close>Cancel</button>
      <button type="submit" class="btn btn-primary">${esc(submit)}</button>
    </footer></form>`;
  const form = dialog.querySelector('form');
  const error = form.querySelector('.form-error');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    for (const box of form.querySelectorAll('input[type=checkbox]')) data[box.name] = box.checked;
    const problem = onSubmit(data, form);
    if (problem) {
      error.textContent = problem;
      error.hidden = false;
      return;
    }
    dialog.close();
  });
  form.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()));
  if (danger) {
    form.querySelector('[data-danger]').addEventListener('click', () => {
      dialog.close();
      danger.onClick();
    });
  }
  if (!dialog.open) dialog.showModal();
  const first = form.querySelector('input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, textarea');
  if (first) first.focus();
  return form;
}

export function confirmAction({ title, message, confirm = 'Delete', onConfirm }) {
  openForm({
    title,
    body: `<p class="confirm-text">${esc(message)}</p>`,
    submit: confirm,
    onSubmit: () => {
      onConfirm();
    },
  });
  dialog.querySelector('[type=submit]').classList.add('btn-danger');
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

export function categoryOptions(kind, selected) {
  const list = kind === 'income' ? incomeCategories() : expenseCategories();
  return list.map((c) => `<option value="${c.id}"${c.id === selected ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
}

/** A labelled form field. */
export function field(label, control, hint = '') {
  return `<label class="field"><span class="field-label">${esc(label)}</span>${control}${hint ? `<span class="field-hint">${esc(hint)}</span>` : ''}</label>`;
}

/** Offer a file to save, made in the page (no network). */
export function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
