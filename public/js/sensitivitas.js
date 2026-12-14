'use strict';

const { api, esc, showToast } = App;
let current = null; // detail studi kasus aktif
let requestSeq = 0; // hanya respons terbaru yang boleh ditampilkan

function fillCriteriaSelect() {
  const topIndex = current.result.generated ? current.ranking[0].index : 0;
  const select = document.getElementById('target-crit');
  select.innerHTML = current.criteria.map((c, i) => {
    const pct = (current.result.weights[i] * 100).toFixed(1);
    return `<option value="${i}" ${i === topIndex ? 'selected' : ''}>${c.code} · ${esc(c.name)} (${pct}%)</option>`;
  }).join('');
}

async function updateSensitivity() {
  if (!current.result.generated) {
    document.getElementById('stability-badge').className = 'px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm';
    document.getElementById('stability-badge').textContent = 'Belum digenerate';
    document.getElementById('sensitivity-bars').innerHTML = '<p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Generate bobot terlebih dahulu di menu Kuesioner untuk memakai analisis sensitivitas.</p>';
    return;
  }
  const idx = parseInt(document.getElementById('target-crit').value, 10);
  const delta = parseInt(document.getElementById('delta-slider').value, 10);
  document.getElementById('delta-readout').textContent = delta > 0 ? `+${delta}%` : `${delta}%`;

  const seq = ++requestSeq;
  let data;
  try {
    data = await api(`/api/cases/${current.id}/sensitivity?criterion=${idx}&delta=${delta}`);
  } catch (err) {
    showToast(err.message, true);
    return;
  }
  if (seq !== requestSeq) return; // sudah ada permintaan yang lebih baru

  const badge = document.getElementById('stability-badge');
  badge.className = data.shifted
    ? 'px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm'
    : 'px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm';
  badge.textContent = data.shifted ? 'Terjadi Pergeseran Peringkat' : 'Peringkat Stabil';

  document.getElementById('sensitivity-bars').innerHTML = data.items.map((c, rankIdx) => {
    const rankLabel = c.change === 0 ? 'Tetap' : (c.change > 0 ? `Naik +${c.change}` : `Turun ${c.change}`);
    return `
      <div class="flex flex-col gap-gutter-xs">
        <div class="flex items-center justify-between gap-gutter-sm">
          <span class="font-body text-body-md">
            <strong class="font-mono text-mono-sm text-light-primary dark:text-dark-primary mr-1">#${c.newRank} ${c.code}</strong>${esc(c.name)}
          </span>
          <div class="flex items-center gap-gutter-sm">
            <span class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${rankLabel}</span>
            <span class="font-mono text-mono-md font-semibold tabular-nums">${c.pct.toFixed(1)}%</span>
          </div>
        </div>
        <div class="w-full h-3 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
          <div class="h-full rounded-full ${rankIdx === 0 ? 'bg-light-primary dark:bg-dark-primary' : 'bg-light-primary-container dark:bg-dark-secondary'}" style="width: ${Math.min(c.pct * 2, 100)}%"></div>
        </div>
      </div>`;
  }).join('');
}

function resetSensitivity() {
  document.getElementById('delta-slider').value = 0;
  updateSensitivity();
}

async function render(id) {
  current = await api(`/api/cases/${id}`);
  App.renderNotice(current);
  fillCriteriaSelect();
  document.getElementById('delta-slider').value = 0;
  await updateSensitivity();
}

App.init(render);