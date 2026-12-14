'use strict';

const { api, esc, showToast } = App;
let current = null; // detail studi kasus aktif
let editIdx = null; // indeks kriteria yang sedang diedit

function renderCriteria() {
  const list = current.criteria;
  document.getElementById('criteria-counter').textContent = list.length;
  document.getElementById('criteria-tbody').innerHTML = list.map((c, idx) => `
    <tr class="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high transition-colors duration-state-change">
      <td class="px-gutter-lg py-gutter-sm">
        <div class="flex items-center gap-gutter-xs">
          <button type="button" onclick="move(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} aria-label="Naikkan urutan" class="w-7 h-7 rounded border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center disabled:opacity-30"><span class="material-symbols-outlined text-[16px]">arrow_upward</span></button>
          <button type="button" onclick="move(${idx}, 1)" ${idx === list.length - 1 ? 'disabled' : ''} aria-label="Turunkan urutan" class="w-7 h-7 rounded border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center disabled:opacity-30"><span class="material-symbols-outlined text-[16px]">arrow_downward</span></button>
        </div>
      </td>
      <td class="px-gutter-lg py-gutter-sm font-mono text-mono-md text-light-primary dark:text-dark-primary font-semibold">${c.code}</td>
      <td class="px-gutter-lg py-gutter-sm font-body text-body-md font-medium">${esc(c.name)}</td>
      <td class="px-gutter-lg py-gutter-sm font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${esc(c.desc)}</td>
      <td class="px-gutter-lg py-gutter-sm text-right whitespace-nowrap">
        <button type="button" onclick="openEdit(${idx})" aria-label="Edit kriteria" class="inline-flex items-center justify-center w-8 h-8 rounded text-light-primary dark:text-dark-primary hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high">
          <span class="material-symbols-outlined text-[18px]">edit</span>
        </button>
        <button type="button" onclick="removeCrit(${idx})" aria-label="Hapus kriteria" class="inline-flex items-center justify-center w-8 h-8 rounded text-light-error dark:text-dark-error hover:bg-light-error-container/50">
          <span class="material-symbols-outlined text-[18px]">delete</span>
        </button>
      </td>
    </tr>`).join('');
}

async function render(id) {
  current = await api(`/api/cases/${id}`);
  renderCriteria();
}

async function move(idx, dir) {
  try {
    current = await api(`/api/cases/${current.id}/criteria/${idx}/move`, { method: 'POST', body: { dir } });
    renderCriteria();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function removeCrit(idx) {
  const name = current.criteria[idx].name;
  if (!window.confirm(`Hapus kriteria "${name}"? Nilai perbandingannya juga akan dihapus.`)) return;
  try {
    current = await api(`/api/cases/${current.id}/criteria/${idx}`, { method: 'DELETE' });
    renderCriteria();
    showToast('Kriteria berhasil dihapus.');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function addCriterion(e) {
  e.preventDefault();
  const form = e.target;
  const name = document.getElementById('crit-name').value.trim();
  const desc = document.getElementById('crit-desc').value.trim();
  try {
    current = await api(`/api/cases/${current.id}/criteria`, { method: 'POST', body: { name, desc } });
    document.getElementById('criteria-modal').close();
    form.reset();
    renderCriteria();
    showToast(`Kriteria "${name}" ditambahkan. Nilai perbandingannya masih 0, isi di menu Perbandingan atau Kuesioner.`);
  } catch (err) {
    showToast(err.message, true);
  }
}

function openEdit(idx) {
  editIdx = idx;
  document.getElementById('edit-name').value = current.criteria[idx].name;
  document.getElementById('edit-desc').value = current.criteria[idx].desc;
  document.getElementById('edit-modal').showModal();
}

async function saveEdit(e) {
  e.preventDefault();
  const name = document.getElementById('edit-name').value.trim();
  const desc = document.getElementById('edit-desc').value.trim();
  try {
    current = await api(`/api/cases/${current.id}/criteria/${editIdx}`, { method: 'PUT', body: { name, desc } });
    document.getElementById('edit-modal').close();
    renderCriteria();
    showToast('Kriteria berhasil diperbarui.');
  } catch (err) {
    showToast(err.message, true);
  }
}

App.init(render);