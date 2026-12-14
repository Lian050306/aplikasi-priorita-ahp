'use strict';

const { api, esc, fmtVal, parseVal, showToast } = App;
let current = null; // detail studi kasus aktif
let mode = 'pilih'; // 'pilih' = pilih dari daftar, 'manual' = ketik sendiri
try { mode = localStorage.getItem('priorita-fill-mode') === 'manual' ? 'manual' : 'pilih'; } catch (_) { /* abaikan */ }

const $ = (id) => document.getElementById(id);
const SCALE = [9, 8, 7, 6, 5, 4, 3, 2, 1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 7, 1 / 8, 1 / 9];
const FIELD_CLS = 'rounded border bg-light-surface-container-lowest dark:bg-dark-surface-container font-mono text-mono-md text-center py-gutter-xs tabular-nums';

// Satu sel tabel: daftar pilihan (mode pilih) atau kolom ketik (mode manual). Semua sel selain diagonal bisa diisi.
function cellHtml(r, c, criteria) {
  const label = `Perbandingan ${esc(criteria[r].code)} terhadap ${esc(criteria[c].code)}`;
  if (mode === 'pilih') {
    return `<select id="m-${r}-${c}" aria-label="${label}" onchange="saveCell(${r}, ${c}, this)" class="w-24 ${FIELD_CLS}">
      <option value="0">0</option>
      ${SCALE.map((v) => `<option value="${v}">${fmtVal(v)}</option>`).join('')}
      <option value="x" hidden></option>
    </select>`;
  }
  return `<input id="m-${r}-${c}" type="text" inputmode="decimal" autocomplete="off" aria-label="${label}" onfocus="this.select()"
    onkeydown="if(event.key==='Enter')this.blur()" onchange="saveCell(${r}, ${c}, this)" class="w-20 ${FIELD_CLS}">`;
}

function ensureControls() {
  $('matrix-title').nextElementSibling.textContent =
    'Nilai awal 0 (belum diisi). Isi semua sel selain diagonal dengan angka 1/9 sampai 9. Sel pasangannya otomatis terisi kebalikannya.';
  if ($('mode-toggle')) return;
  const box = document.createElement('div');
  box.id = 'mode-toggle';
  box.className = 'flex flex-wrap items-center gap-gutter-sm';
  box.innerHTML = `<span class="font-label text-label-md text-light-primary dark:text-dark-primary">Cara mengisi:</span>
    <div class="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden">
      <button type="button" id="mode-pilih" onclick="setMode('pilih')">Pilih dari daftar</button>
      <button type="button" id="mode-manual" onclick="setMode('manual')">Ketik manual</button>
    </div>`;
  const sec = $('matrix-body').closest('section');
  sec.parentNode.insertBefore(box, sec);
}

function styleModeButtons() {
  const on = 'px-gutter-md py-gutter-xs font-label text-label-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary';
  const off = 'px-gutter-md py-gutter-xs font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant';
  $('mode-pilih').className = mode === 'pilih' ? on : off;
  $('mode-manual').className = mode === 'manual' ? on : off;
}

function setMode(m) {
  mode = m;
  try { localStorage.setItem('priorita-fill-mode', m); } catch (_) { /* abaikan */ }
  styleModeButtons();
  buildMatrix();
  syncMatrix();
}

// Membuat tabel; sesudah itu hanya nilainya yang disinkronkan agar kursor tidak hilang saat mengetik.
function buildMatrix() {
  const { criteria, matrix } = current;
  const n = criteria.length;
  $('matrix-title').textContent = `Matriks Perbandingan (${n} × ${n})`;

  $('matrix-head').innerHTML = `<tr>
    <th class="px-gutter-md py-gutter-sm text-left font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Kriteria</th>
    ${criteria.map((c) => `<th class="px-gutter-md py-gutter-sm font-mono text-mono-md text-light-primary dark:text-dark-primary">${c.code}</th>`).join('')}
  </tr>`;

  $('matrix-body').innerHTML = matrix.map((row, r) => `
    <tr>
      <td class="px-gutter-md py-gutter-sm text-left font-body text-body-sm font-medium whitespace-nowrap">${esc(`${criteria[r].code} · ${criteria[r].name}`)}</td>
      ${row.map((_, c) => r === c
        ? `<td class="px-gutter-sm py-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container font-mono text-mono-md font-bold tabular-nums">1</td>`
        : `<td class="px-gutter-sm py-gutter-sm">${cellHtml(r, c, criteria)}</td>`).join('')}
    </tr>`).join('');

  $('matrix-col-sums').innerHTML = `<td class="px-gutter-md py-gutter-sm text-left font-label text-label-md">Jumlah Kolom</td>
    ${criteria.map((_, j) => `<td id="s-${j}" class="px-gutter-sm py-gutter-sm font-mono text-mono-md font-semibold tabular-nums"></td>`).join('')}`;

  // Pilihan untuk form "Tambah Nilai"
  const opts = criteria.map((c, i) => `<option value="${i}">${esc(`${c.code} · ${c.name}`)}</option>`).join('');
  $('add-a').innerHTML = opts;
  $('add-b').innerHTML = opts;
  if (n > 1) $('add-b').value = '1';
}

function setField(el, v) {
  if (el.tagName === 'INPUT') {
    if (document.activeElement !== el) el.value = fmtVal(v);
    return;
  }
  const match = Array.from(el.options).find((o) => o.value !== 'x' && Math.abs(Number(o.value) - v) < 1e-6);
  const custom = el.options[el.options.length - 1];
  if (match) { el.value = match.value; custom.hidden = true; return; }
  custom.value = String(v); // nilai di luar daftar (mis. 2,5 atau hasil rata-rata responden)
  custom.textContent = fmtVal(v);
  custom.hidden = false;
  el.value = custom.value;
}

function syncMatrix() {
  const { matrix } = current;
  const n = matrix.length;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (r === c) continue;
      const el = $(`m-${r}-${c}`);
      setField(el, matrix[r][c]);
      const empty = !(matrix[r][c] > 0);
      el.classList.toggle('border-warning', empty);
      el.classList.toggle('border-light-outline-variant', !empty);
      el.classList.toggle('dark:border-dark-outline-variant', !empty);
    }
  }
  for (let j = 0; j < n; j++) {
    $(`s-${j}`).textContent = matrix.reduce((a, row) => a + row[j], 0).toFixed(2);
  }
  renderBadge();
}

function renderBadge() {
  const { progress, result } = current;
  const badge = $('live-cr-badge');
  let ok = false;
  let icon = 'pending';
  let text = `Terisi ${progress.filled} / ${progress.total} · bobot belum digenerate`;
  if (result.generated && result.stale) {
    icon = 'info';
    text = `Terisi ${progress.filled} / ${progress.total} · perlu generate ulang`;
  } else if (result.generated) {
    ok = result.consistent;
    icon = ok ? 'check_circle' : 'error';
    text = `CR = ${result.cr.toFixed(4)} (${ok ? 'Konsisten' : 'Tidak Konsisten'})`;
  }
  const warn = !result.generated || result.stale;
  badge.className = `inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full ${
    warn ? 'bg-warning-container text-on-warning-container'
      : ok ? 'bg-success-container text-on-success-container' : 'bg-light-error-container text-light-on-error-container'}`;
  badge.innerHTML = `<span class="material-symbols-outlined text-[18px]">${icon}</span><span class="font-mono text-mono-md tabular-nums">${text}</span>`;
  badge.title = result.generated && !result.stale && !ok && result.recommendation
    ? `Saran: ubah ${result.recommendation.pair} (mendekati ${fmtVal(result.recommendation.suggested)})` : '';
}

async function render(id) {
  current = await api(`/api/cases/${id}`);
  ensureControls();
  styleModeButtons();
  buildMatrix();
  syncMatrix();
}

// Simpan nilai sel (r, c). Server hanya menyimpan sel di atas diagonal, jadi sel bawah dibalik (1/nilai).
async function putCell(r, c, v) {
  const [i, j, value] = r < c ? [r, c, v] : [c, r, v === 0 ? 0 : 1 / v];
  current = await api(`/api/cases/${current.id}/matrix/cell`, { method: 'PUT', body: { i, j, value } });
}

async function saveCell(r, c, el) {
  if (el.value === 'x') return;
  try {
    const v = parseVal(el.value);
    if (Number.isNaN(v) || v < 0) throw new Error('Nilai tidak valid. Gunakan angka (3), desimal (2,5), atau pecahan (1/3).');
    await putCell(r, c, v);
  } catch (err) {
    showToast(err.message, true);
  }
  if (el.tagName === 'INPUT') el.value = fmtVal(current.matrix[r][c]); // selalu tampilkan nilai yang tersimpan
  syncMatrix();
}

// Form "Tambah Nilai": pilih dua kriteria + isi nilai (3, 2,5, atau 1/3)
async function addValue(e) {
  e.preventDefault();
  const a = parseInt($('add-a').value, 10);
  const b = parseInt($('add-b').value, 10);
  const v = parseVal($('add-val').value);
  if (a === b) return showToast('Pilih dua kriteria yang berbeda.', true);
  if (Number.isNaN(v) || v < 0) return showToast('Nilai tidak valid. Gunakan angka (3), desimal (2,5), atau pecahan (1/3).', true);
  try {
    await putCell(a, b, v);
    $('add-val').value = '';
    syncMatrix();
    showToast(`Nilai ${current.criteria[a].code} terhadap ${current.criteria[b].code} = ${fmtVal(v)} tersimpan.`);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function resetMatrix() {
  if (!window.confirm('Kosongkan semua nilai perbandingan (kembali ke 0)?')) return;
  try {
    current = await api(`/api/cases/${current.id}/matrix/reset`, { method: 'POST' });
    syncMatrix();
    showToast('Semua nilai perbandingan dikosongkan.');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function generateWeights() {
  const btn = $('btn-calc');
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="material-symbols-outlined text-[18px]">hourglass_top</span><span class="font-label text-label-lg">Memproses...</span>`;
  try {
    const { detail } = await api(`/api/cases/${current.id}/generate`, { method: 'POST' });
    current = detail;
    syncMatrix();
    showToast(detail.result.consistent
      ? 'Bobot digenerate dan tersimpan di Riwayat.'
      : 'Bobot digenerate (tersimpan di Riwayat), tetapi matriks belum konsisten (CR ≥ 0.1).');
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.innerHTML = label;
  }
}

App.init(render);