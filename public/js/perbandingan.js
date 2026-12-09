'use strict';

const { api, esc, fmtSaaty, showToast } = App;
let current = null; // detail studi kasus aktif

// Skala Saaty lengkap: 9..2, 1, 1/2..1/9
const SAATY_OPTIONS = [
  ...[9, 8, 7, 6, 5, 4, 3, 2].map((v) => ({ val: v, text: String(v) })),
  { val: 1, text: '1' },
  ...[2, 3, 4, 5, 6, 7, 8, 9].map((k) => ({ val: 1 / k, text: `1/${k}` })),
];

function renderMatrix() {
  const { criteria, matrix, result } = current;
  const n = criteria.length;
  const labels = criteria.map((c) => `${c.code} · ${c.name}`);

  document.getElementById('matrix-title').textContent = `Matriks Perbandingan (${n} × ${n})`;

  document.getElementById('matrix-head').innerHTML = `<tr>
    <th class="px-gutter-md py-gutter-sm text-left font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Kriteria</th>
    ${criteria.map((c) => `<th class="px-gutter-md py-gutter-sm font-mono text-mono-md text-light-primary dark:text-dark-primary">${c.code}</th>`).join('')}
  </tr>`;

  document.getElementById('matrix-body').innerHTML = matrix.map((row, i) => `
    <tr>
      <td class="px-gutter-md py-gutter-sm text-left font-body text-body-sm font-medium whitespace-nowrap">${esc(labels[i])}</td>
      ${row.map((val, j) => {
        if (i === j) {
          return `<td class="px-gutter-sm py-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container font-mono text-mono-md font-bold tabular-nums">1</td>`;
        }
        if (i < j) {
          return `<td class="px-gutter-sm py-gutter-sm">
            <select onchange="updateCell(${i}, ${j}, parseFloat(this.value))" aria-label="Perbandingan ${esc(labels[i])} vs ${esc(labels[j])}" class="w-24 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container font-mono text-mono-md text-center py-gutter-xs tabular-nums">
              ${SAATY_OPTIONS.map((o) => `<option value="${o.val}" ${Math.abs(val - o.val) < 1e-6 ? 'selected' : ''}>${o.text}</option>`).join('')}
            </select>
          </td>`;
        }
        return `<td class="px-gutter-sm py-gutter-sm font-mono text-mono-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">${fmtSaaty(val)}</td>`;
      }).join('')}
    </tr>`).join('');

  document.getElementById('matrix-col-sums').innerHTML = `
    <td class="px-gutter-md py-gutter-sm text-left font-label text-label-md">Jumlah Kolom</td>
    ${result.colSums.map((s) => `<td class="px-gutter-sm py-gutter-sm font-mono text-mono-md font-semibold tabular-nums">${s.toFixed(2)}</td>`).join('')}`;

  renderCrBadge();
}

function renderCrBadge() {
  const { result } = current;
  const ok = result.consistent;
  const badge = document.getElementById('live-cr-badge');
  badge.className = `inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full ${
    ok ? 'bg-success-container text-on-success-container' : 'bg-light-error-container text-light-on-error-container'}`;
  badge.innerHTML = `<span class="material-symbols-outlined text-[18px]">${ok ? 'check_circle' : 'error'}</span><span class="font-mono text-mono-md tabular-nums">CR = ${result.cr.toFixed(4)} (${ok ? 'Konsisten' : 'Tidak Konsisten'})</span>`;
  badge.title = ok || !result.recommendation
    ? ''
    : `Saran: ubah ${result.recommendation.pair} (mendekati ${fmtSaaty(result.recommendation.suggested)})`;
}

async function render(id) {
  current = await api(`/api/cases/${id}`);
  renderMatrix();
}

async function updateCell(i, j, val) {
  try {
    current = await api(`/api/cases/${current.id}/matrix/cell`, { method: 'PUT', body: { i, j, value: val } });
  } catch (err) {
    showToast(err.message, true);
  }
  renderMatrix(); // render ulang agar tampilan selalu sama dengan data di server
}

async function calculateAHP() {
  const btn = document.getElementById('btn-calc');
  btn.disabled = true;
  btn.innerHTML = `<span class="material-symbols-outlined text-[18px]">hourglass_top</span><span class="font-label text-label-lg">Menghitung...</span>`;
  try {
    const { detail } = await api(`/api/cases/${current.id}/calculate`, { method: 'POST' });
    current = detail;
    renderMatrix();
    showToast(detail.result.consistent
      ? 'Perhitungan AHP selesai & disimpan ke riwayat.'
      : 'Perhitungan disimpan, tetapi matriks belum konsisten (CR ≥ 0.1). Perbaiki nilai perbandingan.');
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<span class="material-symbols-outlined text-[18px]">calculate</span><span class="font-label text-label-lg">Hitung AHP</span>`;
  }
}

App.init(render);
