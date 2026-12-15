'use strict';

const { api, esc, fmtVal, showToast } = App;
let current = null; // studi kasus aktif
let form = null;    // pertanyaan kuesioner + pasangan kriteria
let items = [];     // responden yang sudah mengisi
let query = '';

const $ = (id) => document.getElementById(id);
const CARD = 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md';
const TH = 'px-gutter-md py-gutter-sm font-label text-label-md text-left whitespace-nowrap';
const TD = 'px-gutter-md py-gutter-sm font-body text-body-md';
const LIKERT = ['Sangat Tidak Setuju', 'Tidak Setuju', 'Netral', 'Setuju', 'Sangat Setuju'];
const fmtDate = (iso) => new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

// Kolom identitas = pertanyaan pilihan (Bagian A)
const idQuestions = () => form.sections.filter((s) => s.type === 'choice').flatMap((s) => s.questions);

// Nilai jawaban perbandingan dilihat dari kriteria pertama (A); mendukung data lama.
function pairValue(x, aId) {
  if (x && typeof x === 'object') return x.a === aId ? x.v : 1 / x.v;
  if (x === 's') return 1;
  return x === String(aId) ? 3 : 1 / 3;
}

function pairText(v) {
  if (Math.abs(v - 5) < 1e-6) return 'A lebih penting';
  if (Math.abs(v - 3) < 1e-6) return 'A sedikit lebih penting';
  if (Math.abs(v - 1) < 1e-6) return 'Sama penting';
  if (Math.abs(v - 1 / 3) < 1e-6) return 'B sedikit lebih penting';
  if (Math.abs(v - 1 / 5) < 1e-6) return 'B lebih penting';
  return '';
}

function shell() {
  $('page-main').innerHTML = `
    <section class="flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-md">
      <div>
        <h2 class="font-headline text-headline-lg">Daftar Responden</h2>
        <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Siapa saja yang sudah mengisi kuesioner pada studi kasus aktif. Nama dan waktu pengisian tercatat otomatis.</p>
      </div>
      <div class="flex flex-wrap items-center gap-gutter-sm">
        <input id="resp-search" type="search" oninput="setQuery(this.value)" placeholder="Cari nama responden..." aria-label="Cari responden" class="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-md py-gutter-sm font-body text-body-md md:w-64">
        <button type="button" onclick="exportCsv()" class="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg whitespace-nowrap"><span class="material-symbols-outlined text-[18px]">download</span>Unduh CSV</button>
        <a href="/kuesioner" class="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg whitespace-nowrap"><span class="material-symbols-outlined text-[18px]">add</span>Isi Kuesioner</a>
      </div>
    </section>
    <section id="resp-summary" class="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md"></section>
    <section class="${CARD} overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-left border-collapse">
      <thead id="resp-head" class="bg-light-surface-container-low dark:bg-dark-surface-container"></thead>
      <tbody id="resp-body" class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant"></tbody>
    </table></div></section>
    <dialog id="resp-modal" class="w-full max-w-3xl rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant p-0 shadow-xl backdrop:bg-light-inverse-surface/50">
      <header class="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
        <h2 id="resp-modal-title" class="font-title text-title-lg">Jawaban Responden</h2>
        <button type="button" onclick="document.getElementById('resp-modal').close()" aria-label="Tutup" class="w-8 h-8 rounded flex items-center justify-center"><span class="material-symbols-outlined">close</span></button>
      </header>
      <div id="resp-modal-body" class="p-gutter-lg flex flex-col gap-gutter-md max-h-[75vh] overflow-y-auto"></div>
    </dialog>`;
}

function renderSummary() {
  const last = items.length ? items[items.length - 1] : null;
  const box = (label, value) => `<div class="${CARD} p-gutter-md"><p class="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">${label}</p><p class="font-headline text-headline-sm mt-1">${value}</p></div>`;
  $('resp-summary').innerHTML =
    box('Studi kasus', esc(current.name)) +
    box('Jumlah responden', items.length) +
    box('Terakhir mengisi', last ? `${esc(last.name || '(tanpa nama)')}<span class="block font-body text-body-sm font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">${fmtDate(last.at)}</span>` : '-');
}

function renderTable() {
  const cols = idQuestions();
  $('resp-head').innerHTML = `<tr><th class="${TH}">No</th><th class="${TH}">Nama Responden</th>${cols.map((q) => `<th class="${TH}">${esc(q.text)}</th>`).join('')}<th class="${TH}">Waktu Mengisi</th><th class="${TH} text-right">Aksi</th></tr>`;
  const list = items.filter((r) => (r.name || '').toLowerCase().includes(query.toLowerCase()));
  $('resp-body').innerHTML = list.length ? list.map((r) => `
    <tr class="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
      <td class="${TD} font-mono text-mono-md">${r.no}</td>
      <td class="${TD} font-medium">${r.name ? esc(r.name) : '<span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">(tanpa nama)</span>'}</td>
      ${cols.map((q) => `<td class="${TD}">${esc(r.answers[q.id] ?? '-')}</td>`).join('')}
      <td class="${TD} whitespace-nowrap">${fmtDate(r.at)}</td>
      <td class="${TD} text-right whitespace-nowrap">
        <button type="button" onclick="openDetail(${r.id})" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"><span class="material-symbols-outlined text-[16px]">visibility</span>Lihat</button>
        <button type="button" onclick="removeItem(${r.id})" aria-label="Hapus responden" class="inline-flex items-center justify-center w-8 h-8 rounded text-light-error dark:text-dark-error hover:bg-light-error-container/50"><span class="material-symbols-outlined text-[18px]">delete</span></button>
      </td>
    </tr>`).join('')
    : `<tr><td colspan="${cols.length + 4}" class="${TD} text-light-on-surface-variant dark:text-dark-on-surface-variant">${items.length ? 'Tidak ada responden yang cocok dengan pencarian.' : 'Belum ada yang mengisi kuesioner. Klik Isi Kuesioner untuk mulai.'}</td></tr>`;
}

function openDetail(id) {
  const r = items.find((x) => x.id === id);
  if (!r) return;
  $('resp-modal-title').textContent = `${r.name || '(tanpa nama)'} · responden ke-${r.no}`;
  const sections = form.sections.map((s) => `
    <section><h3 class="font-title text-title-md mb-gutter-xs">${esc(s.title)}</h3>
      ${s.questions.map((q) => {
        const a = r.answers[q.id];
        const val = a === undefined ? '-' : s.type === 'likert' ? `${a} · ${LIKERT[a - 1]}` : esc(a);
        return `<div class="flex justify-between gap-gutter-md py-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm"><span><span class="font-mono text-light-primary dark:text-dark-primary mr-1">${q.no}.</span>${esc(q.text)}</span><strong class="shrink-0 text-right">${val}</strong></div>`;
      }).join('')}
    </section>`).join('');
  const pairs = form.pairs.map((p) => {
    const x = r.pairs[p.key];
    const val = x === undefined ? null : pairValue(x, p.aId);
    return `<div class="flex justify-between gap-gutter-md py-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm"><span><strong>A:</strong> ${esc(p.aName)} <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">dibanding</span> <strong>B:</strong> ${esc(p.bName)}</span><strong class="shrink-0 text-right">${val === null ? '-' : `${fmtVal(val)} · ${pairText(val)}`}</strong></div>`;
  }).join('');
  $('resp-modal-body').innerHTML = `
    <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Mengisi pada ${fmtDate(r.at)}</p>
    ${sections}
    <section><h3 class="font-title text-title-md mb-gutter-xs">Perbandingan Berpasangan (AHP)</h3>${pairs}</section>`;
  $('resp-modal').showModal();
}

function setQuery(v) {
  query = v;
  renderTable();
}

async function removeItem(id) {
  const r = items.find((x) => x.id === id);
  if (!window.confirm(`Hapus jawaban ${r && r.name ? `"${r.name}"` : 'responden ini'}? Tindakan ini tidak dapat dibatalkan.`)) return;
  try {
    await api(`/api/cases/${current.id}/responses/${id}`, { method: 'DELETE' });
    await load();
    showToast('Responden dihapus.');
  } catch (err) {
    showToast(err.message, true);
  }
}

// Unduh seluruh jawaban (pemisah ; agar terbaca Excel regional Indonesia)
function exportCsv() {
  if (!items.length) return showToast('Belum ada responden untuk diunduh.', true);
  const cell = (v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const qs = form.sections.flatMap((s) => s.questions.map((q) => ({ ...q, type: s.type })));
  const head = ['No', 'Nama', 'Waktu', ...qs.map((q) => `${q.type === 'likert' ? 'P' : 'ID'}${q.no}`), ...form.pairs.map((p) => `${p.aCode} vs ${p.bCode}`)];
  const rows = items.map((r) => [r.no, r.name, new Date(r.at).toLocaleString('id-ID'),
    ...qs.map((q) => r.answers[q.id] ?? ''),
    ...form.pairs.map((p) => (r.pairs[p.key] === undefined ? '' : fmtVal(pairValue(r.pairs[p.key], p.aId)).replace('.', ',')))]);
  const csv = '\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'daftar-responden.csv';
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Daftar responden (CSV) berhasil diunduh.');
}

async function load() {
  items = (await api(`/api/cases/${current.id}/responses`)).items;
  renderSummary();
  renderTable();
}

async function render(id) {
current = await api(`/api/cases/${id}`);
form = await api(`/api/cases/${id}/survey`);
shell();
await load();
}

App.init(render);