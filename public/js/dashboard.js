'use strict';

const { api, esc } = App;

function renderRadar(ranking) {
  const svg = document.getElementById('radar-svg');
  const cx = 140, cy = 124, R = 96;
  const items = ranking.slice().sort((a, b) => a.index - b.index); // urut K1..Kn mengelilingi sumbu
  const n = items.length;
  const maxW = Math.max(...items.map((c) => c.weight)) || 1; // 0 bila belum digenerate
  const topIndex = ranking[0].weight > 0 ? ranking[0].index : -1;
  const angle = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n;
  const pt = (i, r) => [cx + r * Math.cos(angle(i)), cy + r * Math.sin(angle(i))];
  const fmt = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  const ringClass = 'text-light-outline-variant dark:text-dark-outline-variant';

  let out = '';
  [1, 0.66, 0.33].forEach((scale, k) => {
    const points = items.map((_, i) => fmt(pt(i, R * scale))).join(' ');
    out += `<polygon points="${points}" fill="none" stroke="currentColor" class="${ringClass}" stroke-width="1"${k ? ' stroke-dasharray="3 3"' : ''}></polygon>`;
  });
  items.forEach((_, i) => {
    const [x, y] = pt(i, R);
    out += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="currentColor" class="${ringClass}" stroke-width="1"></line>`;
  });
  const dataPoints = items.map((c, i) => fmt(pt(i, Math.max(8, R * (c.weight / maxW))))).join(' ');
  out += `<polygon id="radar-poly" points="${dataPoints}" fill="currentColor" fill-opacity="0.22" stroke="currentColor" class="text-light-primary dark:text-dark-primary" stroke-width="2.5"></polygon>`;

  items.forEach((c, i) => {
    const cos = Math.cos(angle(i));
    const sin = Math.sin(angle(i));
    const [x, y] = pt(i, R + 10);
    const anchor = cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle';
    const dy = sin < -0.5 ? -4 : sin > 0.5 ? 14 : 4;
    const cls = c.index === topIndex
      ? 'fill-light-primary dark:fill-dark-primary font-mono text-mono-sm font-bold'
      : 'fill-light-on-surface dark:fill-dark-on-surface font-mono text-mono-sm';
    out += `<text x="${x.toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}" class="${cls}">${c.code} (${c.pct.toFixed(1)}%)</text>`;
  });
  svg.innerHTML = out;
}

async function render(id) {
  const d = await api(`/api/cases/${id}`);
  const gen = d.result.generated;
  const top = d.ranking[0];
  App.renderNotice(d);

  document.getElementById('active-case-title').textContent = d.name;
  document.getElementById('active-case-desc').textContent = d.desc;
  document.getElementById('kpi-criteria-count').textContent = d.criteria.length;
  document.getElementById('kpi-cr-value').textContent = gen ? d.result.cr.toFixed(4) : '—';
  document.getElementById('kpi-top-name').textContent = gen ? `${top.code} · ${top.name}` : 'Belum digenerate';
  document.getElementById('kpi-top-weight').textContent = gen
    ? `Bobot ${top.pct.toFixed(1)}% (${top.weight.toFixed(4)})` : 'Generate bobot di menu Kuesioner';
  document.getElementById('kpi-lambda-ci').textContent = gen
    ? `λ max = ${d.result.lambdaMax.toFixed(4)} · CI = ${d.result.ci.toFixed(4)}` : 'λ max = — · CI = —';

  // Status konsistensi
  const ok = gen && d.result.consistent;
  const chip = document.getElementById('kpi-cr-chip');
  chip.className = `inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full ${
    !gen ? 'bg-warning-container text-on-warning-container'
      : ok ? 'bg-success-container text-on-success-container' : 'bg-light-error-container text-light-on-error-container'}`;
  chip.innerHTML = `<span class="material-symbols-outlined text-[14px]">${!gen ? 'pending' : ok ? 'check_circle' : 'error'}</span>
    <span class="font-label text-label-sm">${!gen ? 'Belum digenerate' : ok ? 'Konsisten' : 'Tidak Konsisten'}</span>`;
  document.getElementById('kpi-cr-card').classList.toggle('border-success/40', ok);
  document.getElementById('kpi-cr-card').classList.toggle('border-light-error/40', gen && !ok);
  document.getElementById('kpi-cr-value').className = `font-display text-display-lg tabular-nums ${
    !gen ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
      : ok ? 'text-success dark:text-dark-primary' : 'text-light-error dark:text-dark-error'}`;

  // Grafik batang
  document.getElementById('bar-chart-container').innerHTML = d.ranking.map((c, idx) => `
    <div class="flex flex-col gap-gutter-xs">
      <div class="flex items-center justify-between gap-gutter-sm">
        <span class="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
          <span class="font-mono text-mono-sm text-light-primary dark:text-dark-primary font-semibold mr-1">${c.code}</span>${esc(c.name)}
        </span>
        <span class="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums font-semibold">${c.pct.toFixed(1)}%</span>
      </div>
      <div class="w-full h-3 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
        <div class="h-full rounded-full ${idx === 0 && gen ? 'bg-light-primary dark:bg-dark-primary' : 'bg-light-primary-container dark:bg-dark-secondary'} transition-all duration-surface-enter" style="width: ${Math.min(c.pct * 2, 100)}%"></div>
      </div>
    </div>`).join('');

  renderRadar(d.ranking);

  // Tabel ringkasan
  document.getElementById('summary-table-body').innerHTML = d.ranking.map((c, idx) => `
    <tr class="${idx === 0 && gen ? 'bg-success-container/30 dark:bg-dark-primary-container/20' : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high'} transition-colors duration-state-change">
      <td class="px-gutter-lg py-gutter-sm font-mono text-mono-md tabular-nums">#${c.rank}</td>
      <td class="px-gutter-lg py-gutter-sm font-mono text-mono-md text-light-primary dark:text-dark-primary font-semibold">${c.code}</td>
      <td class="px-gutter-lg py-gutter-sm font-body text-body-md">${esc(c.name)}</td>
      <td class="px-gutter-lg py-gutter-sm font-mono text-mono-md text-right tabular-nums">${c.weight.toFixed(4)}</td>
      <td class="px-gutter-lg py-gutter-sm font-mono text-mono-md text-right tabular-nums font-semibold">${c.pct.toFixed(1)}%</td>
    </tr>`).join('');
}

App.init(render);