'use strict';

const { api, esc, fmtVal, showToast } = App;
let items = [];
let filter = 'all';

const $ = (id) => document.getElementById(id);
const CARD = 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md';
const fmtDate = (iso) => new Date(iso).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });

function shell() {
  $('page-main').innerHTML = `
    <section class="flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-md">
      <div>
        <h2 class="font-headline text-headline-lg">Riwayat Hasil</h2>
        <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Setiap Generate Bobot tersimpan otomatis di sini (di berkas data/db.json), tetap ada walau aplikasi ditutup dan dibuka lagi.</p>
      </div>
      <select id="hist-filter" onchange="setFilter(this.value)" aria-label="Filter studi kasus" class="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container font-body text-body-md px-gutter-md py-gutter-sm md:w-72"></select>
    </section>
    <section id="hist-list" class="flex flex-col gap-gutter-md"></section>
    <dialog id="hist-modal" class="w-full max-w-3xl rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant p-0 shadow-xl backdrop:bg-light-inverse-surface/50">
      <header class="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
        <h2 id="hist-modal-title" class="font-title text-title-lg">Detail Riwayat</h2>
        <button type="button" onclick="document.getElementById('hist-modal').close()" aria-label="Tutup" class="w-8 h-8 rounded flex items-center justify-center"><span class="material-symbols-outlined">close</span></button>
      </header>
      <div id="hist-modal-body" class="p-gutter-lg flex flex-col gap-gutter-md max-h-[75vh] overflow-y-auto"></div>
    </dialog>`;
}

function fillFilter() {
  const cases = new Map(items.map((h) => [h.caseId, h.caseName]));
  $('hist-filter').innerHTML = `<option value="all">Semua studi kasus (${items.length})</option>` +
    Array.from(cases).map(([id, name]) => `<option value="${id}" ${String(id) === filter ? 'selected' : ''}>${esc(name)}</option>`).join('');
  $('hist-filter').value = cases.has(Number(filter)) ? filter : 'all';
}

function sourceLabel(h) {
  return h.source === 'kuesioner' ? `Kuesioner · ${h.respondents} responden` : 'Input perbandingan manual';
}

function topOf(h) {
  const i = h.weights.indexOf(Math.max(...h.weights));
  return { name: h.criteria[i], pct: h.weights[i] * 100, code: `K${i + 1}` };
}

function renderList() {
  const list = items.filter((h) => filter === 'all' || String(h.caseId) === filter);
  if (!list.length) {
    $('hist-list').innerHTML = `<div class="${CARD} p-gutter-lg font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Belum ada riwayat. Klik Generate Bobot di menu Kuesioner atau Perbandingan, hasilnya akan tersimpan di sini.</div>`;
    return;
  }
  $('hist-list').innerHTML = list.map((h) => {
    const t = topOf(h);
    return `
    <article class="${CARD} p-gutter-lg flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-md">
      <div class="flex flex-col gap-gutter-xs min-w-0">
        <h3 class="font-title text-title-md">${esc(h.caseName)}</h3>
        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${fmtDate(h.at)} · ${esc(sourceLabel(h))} · ${h.criteria.length} kriteria</p>
        <p class="font-body text-body-md">Tertinggi: <strong>${t.code} · ${esc(t.name)}</strong> <span class="font-mono text-mono-md">(${t.pct.toFixed(1)}%)</span></p>
        <span class="self-start px-gutter-sm py-gutter-xs rounded-full font-mono text-mono-sm ${h.consistent ? 'bg-success-container text-on-success-container' : 'bg-light-error-container text-light-on-error-container'}">CR ${h.cr.toFixed(4)} · ${h.consistent ? 'Konsisten' : 'Tidak Konsisten'}</span>
      </div>
      <div class="flex gap-gutter-sm shrink-0">
        <button type="button" onclick="openDetail(${h.id})" class="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg"><span class="material-symbols-outlined text-[18px]">visibility</span>Lihat</button>
        <button type="button" onclick="removeItem(${h.id})" aria-label="Hapus riwayat" class="inline-flex items-center justify-center w-10 h-10 rounded text-light-error dark:text-dark-error hover:bg-light-error-container/50"><span class="material-symbols-outlined text-[20px]">delete</span></button>
      </div>
    </article>`;
  }).join('');
}

function openDetail(id) {
  const h = items.find((x) => x.id === id);
  if (!h) return;
  const ranking = h.ranking || h.weights
    .map((w, i) => ({ index: i, code: `K${i + 1}`, name: h.criteria[i], weight: w, pct: w * 100 }))
    .sort((a, b) => b.weight - a.weight).map((r, i) => ({ ...r, rank: i + 1 }));
  const codes = h.criteria.map((_, i) => `K${i + 1}`);
  $('hist-modal-title').textContent = h.caseName;
  $('hist-modal-body').innerHTML = `
    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${fmtDate(h.at)} · ${esc(sourceLabel(h))}</p>
    <div class="grid grid-cols-2 md:grid-cols-4 gap-gutter-sm font-mono text-mono-md">
      <div class="${CARD} p-gutter-sm">λ max<br><strong>${h.lambdaMax.toFixed(4)}</strong></div>
      <div class="${CARD} p-gutter-sm">CI<br><strong>${h.ci !== undefined ? h.ci.toFixed(4) : '-'}</strong></div>
      <div class="${CARD} p-gutter-sm">RI<br><strong>${h.ri !== undefined ? h.ri.toFixed(2) : '-'}</strong></div>
      <div class="${CARD} p-gutter-sm">CR<br><strong>${h.cr.toFixed(4)}</strong></div>
    </div>
    <div class="overflow-x-auto"><table class="w-full text-left border-collapse">
      <thead class="bg-light-surface-container-low dark:bg-dark-surface-container"><tr><th class="px-gutter-md py-gutter-sm font-label text-label-md">Peringkat</th><th class="px-gutter-md py-gutter-sm font-label text-label-md">Kriteria</th><th class="px-gutter-md py-gutter-sm font-label text-label-md text-right">Bobot</th><th class="px-gutter-md py-gutter-sm font-label text-label-md text-right">%</th></tr></thead>
      <tbody class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">${ranking.map((r) => `
        <tr><td class="px-gutter-md py-gutter-sm font-mono text-mono-md">#${r.rank}</td><td class="px-gutter-md py-gutter-sm font-body text-body-md"><strong class="font-mono text-mono-sm text-light-primary dark:text-dark-primary mr-1">${r.code}</strong>${esc(r.name)}</td>
        <td class="px-gutter-md py-gutter-sm font-mono text-mono-md text-right">${r.weight.toFixed(4)}</td><td class="px-gutter-md py-gutter-sm font-mono text-mono-md text-right font-semibold">${r.pct.toFixed(1)}%</td></tr>`).join('')}</tbody></table></div>
    ${h.matrix ? `<h3 class="font-title text-title-md">Matriks Perbandingan</h3>
    <div class="overflow-x-auto"><table class="w-full text-center border-collapse font-mono text-mono-md">
      <thead class="bg-light-surface-container-low dark:bg-dark-surface-container"><tr><th class="px-gutter-sm py-gutter-sm"></th>${codes.map((c) => `<th class="px-gutter-sm py-gutter-sm text-light-primary dark:text-dark-primary">${c}</th>`).join('')}</tr></thead>
      <tbody class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">${h.matrix.map((row, i) => `<tr><td class="px-gutter-sm py-gutter-sm text-left font-semibold">${codes[i]}</td>${row.map((v) => `<td class="px-gutter-sm py-gutter-sm">${fmtVal(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}`;
  $('hist-modal').showModal();
}

function setFilter(v) {
  filter = v;
  renderList();
}

async function removeItem(id) {
  if (!window.confirm('Hapus riwayat ini? Tindakan ini tidak dapat dibatalkan.')) return;
  try {
    items = (await api(`/api/history/${id}`, { method: 'DELETE' })).items;
    fillFilter();
    renderList();
    showToast('Riwayat dihapus.');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function render() {
  items = (await api('/api/history')).items;
  shell();
  fillFilter();
  renderList();
}

App.init(render);