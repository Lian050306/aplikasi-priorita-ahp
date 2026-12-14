'use strict';

const { api, esc, fmtSaaty, showToast } = App;
let current = null; // detail studi kasus aktif

const DONUT_COLORS = ['#005C55', '#27847C', '#64BAB0', '#9CF2E8', '#BDC9C6', '#466460', '#9C573A', '#FFB598', '#D9E5E2'];
const CIRCUMFERENCE = 2 * Math.PI * 70; // r = 70

const TH = 'px-gutter-md py-gutter-sm font-mono text-mono-md';
const TD_LABEL = 'px-gutter-md py-gutter-sm text-left font-body font-medium';

function renderConsistency(d) {
  const r = d.result;
  const gen = r.generated;
  const ok = gen && r.consistent;
  const dash = (v, digits = 4) => (gen ? v.toFixed(digits) : '—');
  document.getElementById('result-case-name').textContent = d.name;
  document.getElementById('val-lambda').textContent = dash(r.lambdaMax);
  document.getElementById('val-ci').textContent = dash(r.ci);
  document.getElementById('label-ri').textContent = `RI (Random Index, n=${r.n})`;
  document.getElementById('val-ri').textContent = dash(r.ri);

  const crEl = document.getElementById('val-cr');
  crEl.textContent = dash(r.cr);
  crEl.className = `font-mono text-headline-sm font-semibold tabular-nums ${
    !gen ? '' : ok ? 'text-success dark:text-dark-primary' : 'text-light-error dark:text-dark-error'}`;

  const badge = document.getElementById('status-badge');
  badge.className = `inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-md ${
    !gen ? 'bg-warning-container text-on-warning-container'
      : ok ? 'bg-success-container text-on-success-container' : 'bg-light-error-container text-light-on-error-container'}`;
  badge.innerHTML = !gen
    ? '<span class="material-symbols-outlined text-[16px]">pending</span><span>Belum digenerate</span>'
    : ok
      ? '<span class="material-symbols-outlined text-[16px]">check_circle</span><span>Konsisten (CR &lt; 0.1)</span>'
      : '<span class="material-symbols-outlined text-[16px]">error</span><span>Tidak Konsisten (CR ≥ 0.1)</span>';

  const card = document.getElementById('consistency-card');
  card.classList.toggle('border-success/40', ok);
  card.classList.toggle('border-light-error/40', gen && !ok);

  const rec = document.getElementById('recommendation-box');
  rec.classList.toggle('hidden', !gen || ok || !r.recommendation);
  if (gen && !ok && r.recommendation) {
    const x = r.recommendation;
    document.getElementById('recommendation-text').innerHTML =
      `<strong>Rekomendasi Perbaikan:</strong> Ubah nilai perbandingan <strong>${esc(x.pair)}</strong> ` +
      `(saat ini ${fmtSaaty(x.current)}, mendekati ${fmtSaaty(x.suggested)}) agar Rasio Konsistensi (CR) turun di bawah 0.1.`;
  }
}

function renderRanking(d) {
  document.getElementById('rank-body').innerHTML = d.ranking.map((c, idx) => `
    <tr${idx === 0 ? ' class="bg-success-container/40 dark:bg-dark-primary-container/25"' : ''}>
      <td class="px-gutter-md py-gutter-sm font-mono text-mono-md ${idx === 0 ? 'font-bold ' : ''}tabular-nums">#${c.rank}</td>
      <td class="px-gutter-md py-gutter-sm font-mono text-mono-md text-light-primary dark:text-dark-primary ${idx === 0 ? 'font-bold' : 'font-semibold'}">${c.code}</td>
      <td class="px-gutter-md py-gutter-sm font-body text-body-md ${idx === 0 ? 'font-semibold' : ''}">${esc(c.name)}</td>
      <td class="px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums">${c.weight.toFixed(4)}</td>
      <td class="px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums ${idx === 0 ? 'font-bold text-on-success-container dark:text-dark-primary' : 'font-semibold'}">${c.pct.toFixed(1)}%</td>
    </tr>`).join('');
}

function renderDonut(d) {
  const gen = d.result.generated;
  const top = d.ranking[0];
  let offset = 0;
  let circles = '';
  if (!gen) {
    circles += `<circle cx="100" cy="100" r="70" fill="none" stroke="#BDC9C6" stroke-width="28" opacity="0.4"></circle>`;
    circles += `<text x="100" y="104" text-anchor="middle" class="fill-light-on-surface-variant dark:fill-dark-on-surface-variant font-label text-label-sm">Belum digenerate</text>`;
  } else {
    d.ranking.forEach((c, i) => {
      const len = c.weight * CIRCUMFERENCE;
      circles += `<circle cx="100" cy="100" r="70" fill="none" stroke="${DONUT_COLORS[i % DONUT_COLORS.length]}" stroke-width="28" stroke-dasharray="${len.toFixed(1)} ${CIRCUMFERENCE.toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 100 100)"></circle>`;
      offset += len;
    });
    circles += `<text x="100" y="96" text-anchor="middle" class="fill-light-on-surface dark:fill-dark-on-surface font-headline text-headline-sm font-bold">${top.pct.toFixed(1)}%</text>`;
    circles += `<text x="100" y="114" text-anchor="middle" class="fill-light-on-surface-variant dark:fill-dark-on-surface-variant font-label text-label-sm">${top.code} Tertinggi</text>`;
  }
  document.getElementById('donut-svg').innerHTML = circles;

  document.getElementById('donut-legend').innerHTML = d.ranking.map((c, i) =>
    `<span class="inline-flex items-center gap-1"><span class="inline-block w-2.5 h-2.5 rounded-full shrink-0" style="background:${DONUT_COLORS[i % DONUT_COLORS.length]}"></span><span><strong>${c.code}</strong> ${esc(c.name)} (${c.pct.toFixed(1)}%)</span></span>`
  ).join('');
}

function renderMatrices(d) {
  const g = d.generation; // salinan data saat Generate terakhir
  const empty = '<tr><td class="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Belum ada data. Generate bobot di menu Kuesioner.</td></tr>';
  if (!g) {
    ['norm-head', 'orig-head'].forEach((id) => { document.getElementById(id).innerHTML = ''; });
    ['norm-body', 'orig-body'].forEach((id) => { document.getElementById(id).innerHTML = empty; });
    return;
  }
  const codes = g.criteria.map((c) => c.code);
  const labels = g.criteria.map((c) => `${c.code} · ${c.name}`);
  const topIndex = g.weights.indexOf(Math.max(...g.weights));

  document.getElementById('norm-head').innerHTML = `<tr>
    <th class="px-gutter-md py-gutter-sm text-left font-label text-label-md">Kriteria</th>
    ${codes.map((c) => `<th class="${TH}">${c}</th>`).join('')}
    <th class="px-gutter-md py-gutter-sm font-label text-label-md text-right">Rata-rata (Bobot)</th>
  </tr>`;
  document.getElementById('norm-body').innerHTML = g.normalized.map((row, i) => `
    <tr><td class="${TD_LABEL}">${esc(labels[i])}</td>${row.map((v) => `<td>${v.toFixed(3)}</td>`).join('')}
    <td class="text-right font-bold${i === topIndex ? ' text-light-primary dark:text-dark-primary' : ''}">${g.weights[i].toFixed(4)}</td></tr>`).join('');

  document.getElementById('orig-head').innerHTML = `<tr>
    <th class="px-gutter-md py-gutter-sm text-left font-label text-label-md">Kriteria</th>
    ${codes.map((c) => `<th class="${TH}">${c}</th>`).join('')}
  </tr>`;
  document.getElementById('orig-body').innerHTML = g.matrix.map((row, i) => `
    <tr><td class="${TD_LABEL}">${esc(labels[i])}</td>${row.map((v) => `<td>${fmtSaaty(v)}</td>`).join('')}</tr>`).join('');
}

async function render(id) {
  current = await api(`/api/cases/${id}`);
  App.renderNotice(current);
  renderConsistency(current);
  renderRanking(current);
  renderDonut(current);
  renderMatrices(current);
}

function switchMatrixTab(tab) {
  document.getElementById('panel-norm').classList.toggle('hidden', tab !== 'norm');
  document.getElementById('panel-orig').classList.toggle('hidden', tab !== 'orig');
  const active = 'px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md';
  const idle = 'px-gutter-md py-gutter-xs rounded text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-md';
  document.getElementById('tab-norm').className = tab === 'norm' ? active : idle;
  document.getElementById('tab-orig').className = tab === 'orig' ? active : idle;
}

function exportCsv() {
  if (!current.result.generated) return showToast('Bobot belum digenerate. Generate dulu di menu Kuesioner.', true);
  window.location.href = `/api/cases/${current.id}/export.csv`;
  showToast('Data hasil (CSV) berhasil diunduh. Buka dengan Excel.');
}

function exportPdf() {
  showToast("Pilih 'Simpan sebagai PDF' pada dialog cetak.");
  setTimeout(() => window.print(), 400);
}

App.init(render);