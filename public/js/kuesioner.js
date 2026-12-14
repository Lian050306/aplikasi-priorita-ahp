'use strict';

const { api, esc, fmtVal, showToast } = App;
let current = null; // detail studi kasus aktif
let form = null;    // pertanyaan kuesioner + pasangan kriteria
let recap = null;   // rekap jawaban responden
let tab = 'isi';

const $ = (id) => document.getElementById(id);
const RADIO = 'accent-[#0F766E] w-4 h-4';
const CARD = 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md';
const BTN = 'inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded font-label text-label-lg whitespace-nowrap';
const BTN_PRIMARY = `${BTN} bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container`;
const BTN_OUTLINE = `${BTN} border border-light-outline-variant dark:border-dark-outline-variant`;

// 1. PERUBAHAN: TAMBAH PAIR_CHOICES
// Lima pilihan jawaban Bagian G (nilai untuk Pilihan A terhadap Pilihan B)
const PAIR_CHOICES = [
  ['5', '5', 'Pilihan A lebih penting'],
  ['3', '3', 'Pilihan A sedikit lebih penting'],
  ['1', '1', 'Kedua pilihan sama penting'],
  [String(1 / 3), '1/3', 'Pilihan B sedikit lebih penting'],
  [String(1 / 5), '1/5', 'Pilihan B lebih penting'],
];

function shell() {
  $('page-main').innerHTML = `
    <section class="flex flex-col md:flex-row md:items-center md:justify-between gap-gutter-md">
      <div>
        <h2 class="font-headline text-headline-lg">Kuesioner Kriteria</h2>
        <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Isi jawaban setiap responden, lalu generate bobot dari rekap seluruh responden. Bobot baru muncul setelah Generate Bobot ditekan.</p>
      </div>
      <div class="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shrink-0 self-start">
        <button type="button" id="tab-btn-isi" onclick="switchTab('isi')"></button>
        <button type="button" id="tab-btn-rekap" onclick="switchTab('rekap')"></button>
      </div>
    </section>
    <div id="tab-isi" class="flex flex-col gap-gutter-lg"></div>
    <div id="tab-rekap" class="hidden flex flex-col gap-gutter-lg"></div>`;
}

function styleTabs() {
  const on = 'px-gutter-md py-gutter-sm font-label text-label-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary';
  const off = 'px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant';
  $('tab-btn-isi').className = tab === 'isi' ? on : off;
  $('tab-btn-rekap').className = tab === 'rekap' ? on : off;
  $('tab-btn-isi').textContent = 'Isi Kuesioner';
  $('tab-btn-rekap').textContent = `Rekap & Generate (${current.respondents})`;
  $('tab-isi').classList.toggle('hidden', tab !== 'isi');
  $('tab-rekap').classList.toggle('hidden', tab !== 'rekap');
}

async function switchTab(t) {
  tab = t;
  styleTabs();
  if (t === 'rekap') await loadRecap();
}

// 2. PERUBAHAN: GANTI FUNGSI questionHtml
function questionHtml(q, section, prev) {
  const sub = q.sub && (!prev || prev.sub !== q.sub)
    ? `<p class="font-label text-label-lg text-light-primary dark:text-dark-primary pt-gutter-sm">${esc(q.sub)}</p>` : '';
  if (section.type === 'likert') {
    return `${sub}<div class="flex flex-col md:flex-row md:items-center gap-gutter-sm py-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
      <p class="flex-1 font-body text-body-md"><span class="font-mono text-mono-sm text-light-primary dark:text-dark-primary mr-1">${q.no}.</span>${esc(q.text)}</p>
      <div class="flex gap-gutter-md shrink-0">
        ${[1, 2, 3, 4, 5].map((n) => `<label class="flex flex-col items-center gap-1 font-mono text-mono-sm cursor-pointer"><input type="radio" name="q-${q.id}" value="${n}" class="${RADIO}">${n}</label>`).join('')}
      </div>
    </div>`;
  }
  return `<div class="py-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
    <p class="font-body text-body-md mb-gutter-xs"><span class="font-mono text-mono-sm text-light-primary dark:text-dark-primary mr-1">${q.no}.</span>${esc(q.text)}</p>
    <div class="flex flex-wrap gap-x-gutter-lg gap-y-gutter-xs">
      ${q.options.map((o) => `<label class="inline-flex items-center gap-gutter-xs font-body text-body-md cursor-pointer"><input type="radio" name="q-${q.id}" value="${esc(o)}" class="${RADIO}">${esc(o)}</label>`).join('')}
    </div>
  </div>`;
}

// 3. PERUBAHAN: GANTI FUNGSI renderForm
function renderForm() {
  const sections = form.sections.map((s) => `
    <section class="${CARD} p-gutter-lg">
      <h3 class="font-title text-title-lg">${esc(s.title)}</h3>
      ${s.desc ? `<p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${esc(s.desc)}</p>` : ''}
      ${s.note ? `<p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-sm">${esc(s.note)}</p>` : ''}
      ${s.questions.map((q, i) => questionHtml(q, s, s.questions[i - 1])).join('')}
    </section>`).join('');

  const startNo = form.sections.reduce((a, s) => a + (s.type === 'likert' ? s.questions.length : 0), 0) + 1;
  const pairs = `
    <section class="${CARD} p-gutter-lg">
      <h3 class="font-title text-title-lg">BAGIAN G. PERBANDINGAN BERPASANGAN (ANALYTICAL HIERARCHY PROCESS/AHP)</h3>
      <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-sm">Bagian ini bertujuan untuk mengetahui tingkat kepentingan relatif dari setiap aspek yang digunakan dalam menentukan prioritas pemilihan produk minuman berdasarkan kesadaran gizi.</p>
      <p class="font-label text-label-lg text-light-primary dark:text-dark-primary">G.1 Indikator yang dibandingkan</p>
      <ul class="flex flex-col gap-1 mb-gutter-md">${form.pairs.length ? form.criteriaList.map((c) => `
        <li class="font-body text-body-sm"><strong>${c.code} · ${esc(c.name)}</strong>${c.desc ? ` <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">— ${esc(c.desc)}</span>` : ''}</li>`).join('') : ''}</ul>
      <p class="font-label text-label-lg text-light-primary dark:text-dark-primary">G.2 Pertanyaan perbandingan berpasangan</p>
      <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">Petunjuk: pilih salah satu yang menurut Anda lebih penting. Pilihan jawaban: ${PAIR_CHOICES.map(([, l, t]) => `<strong>${l}</strong> = ${t.toLowerCase()}`).join('; ')}.</p>
      ${form.pairs.map((p, n) => `
        <div class="py-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
          <p class="font-body text-body-md mb-gutter-xs"><span class="font-mono text-mono-sm text-light-primary dark:text-dark-primary mr-1">${startNo + n}.</span><strong>A:</strong> ${esc(p.aName)} <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">dibanding</span> <strong>B:</strong> ${esc(p.bName)}</p>
          <div class="flex flex-wrap gap-x-gutter-lg gap-y-gutter-xs">
            ${PAIR_CHOICES.map(([val, label, text]) => `<label class="inline-flex items-center gap-gutter-xs font-body text-body-sm cursor-pointer" title="${text}"><input type="radio" name="pr-${p.key}" value="${val}" class="${RADIO}"><span><strong class="font-mono">${label}</strong> ${text}</span></label>`).join('')}
          </div>
        </div>`).join('')}
    </section>`;

  $('tab-isi').innerHTML = `
    <form id="resp-form" onchange="updateProgress()" onsubmit="submitResponse(event)" class="flex flex-col gap-gutter-lg">
      <section class="${CARD} p-gutter-lg flex flex-col gap-gutter-xs">
        <label for="resp-name" class="font-label text-label-md">Nama responden (opsional)</label>
        <input id="resp-name" type="text" maxlength="60" autocomplete="off" placeholder="Contoh: Responden 1" class="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-md py-gutter-sm font-body text-body-md md:max-w-sm">
      </section>
      ${sections}${pairs}
      <section class="${CARD} p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm sticky bottom-gutter-md">
        <span id="resp-progress" class="font-label text-label-md text-light-primary dark:text-dark-primary"></span>
        <button type="submit" class="${BTN_PRIMARY}"><span class="material-symbols-outlined text-[18px]">save</span>Simpan Jawaban Responden</button>
      </section>
    </form>`;
  updateProgress();
}

function updateProgress() {
  const total = form.sections.reduce((a, s) => a + s.questions.length, 0) + form.pairs.length;
  const answered = new Set(Array.from(document.querySelectorAll('#resp-form input[type=radio]:checked')).map((r) => r.name)).size;
  $('resp-progress').textContent = `${answered} dari ${total} pertanyaan terjawab`;
}

async function submitResponse(e) {
  e.preventDefault();
  const answers = {};
  const pairs = {};
  document.querySelectorAll('#resp-form input[type=radio]:checked').forEach((r) => {
    if (r.name.startsWith('q-')) answers[r.name.slice(2)] = r.value;
    else pairs[r.name.slice(3)] = r.value;
  });
  try {
    const out = await api(`/api/cases/${current.id}/responses`, { method: 'POST', body: { name: $('resp-name').value, answers, pairs } });
    current.respondents = out.respondents;
    showToast(`Jawaban responden ke-${out.respondents} tersimpan.`);
    renderForm();
    styleTabs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    showToast(err.message, true);
  }
}

// ---------- Tab 2: rekap & generate ----------
async function loadRecap() {
  recap = await api(`/api/cases/${current.id}/recap`);
  renderRecap();
}

function barsHtml(q) {
  const max = Math.max(...q.dist, 1);
  const labels = q.type === 'likert' ? ['1', '2', '3', '4', '5'] : q.options;
  return `<div class="flex flex-col gap-1">${q.dist.map((n, i) => `
    <div class="flex items-center gap-gutter-sm">
      <span class="w-40 shrink-0 font-body text-body-sm truncate" title="${esc(labels[i])}">${esc(labels[i])}</span>
      <div class="flex-1 h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden"><div class="h-full rounded-full bg-light-primary dark:bg-dark-primary" style="width:${(n / max) * 100}%"></div></div>
      <span class="w-8 text-right font-mono text-mono-sm tabular-nums">${n}</span>
    </div>`).join('')}</div>`;
}

function renderRecap() {
  const r = current.result;
  const none = recap.respondents === 0;
  const resultCard = r.generated ? `
    <section class="${CARD} overflow-hidden">
      <header class="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
        <h3 class="font-title text-title-lg">Bobot Hasil Generate</h3>
        <div class="flex flex-wrap items-center gap-gutter-sm">
          ${r.stale ? '<span class="px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">Data berubah, generate ulang</span>' : ''}
          <span class="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full ${r.consistent ? 'bg-success-container text-on-success-container' : 'bg-light-error-container text-light-on-error-container'} font-mono text-mono-md">CR = ${r.cr.toFixed(4)} (${r.consistent ? 'Konsisten' : 'Tidak Konsisten'})</span>
          <a href="/hasil" class="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md">Lihat Hasil AHP</a>
          <a href="/riwayat" class="px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md">Riwayat</a>
        </div>
      </header>
      <div class="overflow-x-auto"><table class="w-full text-left border-collapse">
        <thead class="bg-light-surface-container-low dark:bg-dark-surface-container"><tr>
          <th class="px-gutter-md py-gutter-sm font-label text-label-md">Peringkat</th><th class="px-gutter-md py-gutter-sm font-label text-label-md">Kode</th><th class="px-gutter-md py-gutter-sm font-label text-label-md">Kriteria</th>
          <th class="px-gutter-md py-gutter-sm font-label text-label-md text-right">Bobot</th><th class="px-gutter-md py-gutter-sm font-label text-label-md text-right">Persentase</th></tr></thead>
        <tbody class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">${current.ranking.map((c) => `
          <tr><td class="px-gutter-md py-gutter-sm font-mono text-mono-md">#${c.rank}</td><td class="px-gutter-md py-gutter-sm font-mono text-mono-md text-light-primary dark:text-dark-primary font-semibold">${c.code}</td>
          <td class="px-gutter-md py-gutter-sm font-body text-body-md">${esc(c.name)}</td><td class="px-gutter-md py-gutter-sm font-mono text-mono-md text-right">${c.weight.toFixed(4)}</td>
          <td class="px-gutter-md py-gutter-sm font-mono text-mono-md text-right font-semibold">${c.pct.toFixed(1)}%</td></tr>`).join('')}</tbody></table></div>
    </section>` : '';

  // 4. PERUBAHAN: PAIR ROWS UNTUK TABEL REKAP
  const pairRows = recap.pairs.map((p) => `
    <tr><td class="px-gutter-md py-gutter-sm font-body text-body-sm"><strong>${p.aCode}</strong> ${esc(p.aName)} <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant">vs</span> <strong>${p.bCode}</strong> ${esc(p.bName)}</td>
    <td class="px-gutter-md py-gutter-sm font-mono text-mono-md text-center">${p.count}</td>
    <td class="px-gutter-md py-gutter-sm font-mono text-mono-md text-center font-semibold">${p.count ? fmtVal(p.value) : '0'}</td></tr>`).join('');

  const respRows = recap.list.map((x) => `
    <tr><td class="px-gutter-md py-gutter-sm font-mono text-mono-md">${x.no}</td>
    <td class="px-gutter-md py-gutter-sm font-body text-body-md">${esc(x.name || '-')}</td>
    <td class="px-gutter-md py-gutter-sm font-body text-body-sm">${new Date(x.at).toLocaleString('id-ID')}</td>
    <td class="px-gutter-md py-gutter-sm text-right"><button type="button" onclick="removeResponse(${x.id})" aria-label="Hapus responden" class="inline-flex items-center justify-center w-8 h-8 rounded text-light-error dark:text-dark-error hover:bg-light-error-container/50"><span class="material-symbols-outlined text-[18px]">delete</span></button></td></tr>`).join('');

  const qBlocks = form.sections.map((s) => {
    const items = recap.questions.filter((q) => q.sectionId === s.id);
    return `<section class="${CARD} p-gutter-lg"><h3 class="font-title text-title-md mb-gutter-sm">${esc(s.title)}</h3>${items.map((q) => `
      <div class="py-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
        <p class="font-body text-body-md mb-gutter-xs"><span class="font-mono text-mono-sm text-light-primary dark:text-dark-primary mr-1">${q.no}.</span>${esc(q.text)}
          ${q.type === 'likert' ? `<span class="ml-2 px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">Rata-rata ${q.count ? q.mean.toFixed(2) : '-'}</span>` : ''}</p>
        ${barsHtml(q)}
      </div>`).join('')}</section>`;
  }).join('');

  $('tab-rekap').innerHTML = `
    <section class="${CARD} p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
      <div><p class="font-headline text-headline-md">${recap.respondents} responden</p>
        <p id="gen-hint" class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${none ? 'Belum ada responden. Isi kuesioner di tab pertama.' : 'Nilai tiap pasangan dihitung dari rata-rata geometrik jawaban seluruh responden, lalu disimpan ke matriks.'}</p></div>
      <div class="flex flex-wrap gap-gutter-sm">
        <button type="button" onclick="clearResponses()" ${none ? 'disabled' : ''} class="${BTN_OUTLINE} disabled:opacity-40"><span class="material-symbols-outlined text-[18px]">delete_sweep</span>Hapus Semua Responden</button>
        <button type="button" id="btn-generate" onclick="generateFromResponses()" ${none ? 'disabled' : ''} class="${BTN_PRIMARY} disabled:opacity-40"><span class="material-symbols-outlined text-[18px]">calculate</span>Generate Bobot</button>
      </div>
    </section>
    ${resultCard}
    <section class="${CARD} overflow-hidden">
      <h3 class="font-title text-title-md px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">Rekap Perbandingan Berpasangan</h3>
      <div class="overflow-x-auto"><table class="w-full text-left border-collapse">
        <thead class="bg-light-surface-container-low dark:bg-dark-surface-container"><tr><th class="px-gutter-md py-gutter-sm font-label text-label-md">Pasangan</th><th class="px-gutter-md py-gutter-sm font-label text-label-md text-center">Jumlah jawaban</th><th class="px-gutter-md py-gutter-sm font-label text-label-md text-center">Nilai matriks (rata-rata geometrik)</th></tr></thead>
        <tbody class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">${pairRows}</tbody></table></div>
    </section>
    ${qBlocks}
    <section class="${CARD} overflow-hidden">
      <h3 class="font-title text-title-md px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">Daftar Responden</h3>
      <div class="overflow-x-auto"><table class="w-full text-left border-collapse">
        <thead class="bg-light-surface-container-low dark:bg-dark-surface-container"><tr><th class="px-gutter-md py-gutter-sm font-label text-label-md">No</th><th class="px-gutter-md py-gutter-sm font-label text-label-md">Nama</th><th class="px-gutter-md py-gutter-sm font-label text-label-md">Waktu</th><th></th></tr></thead>
        <tbody class="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">${respRows || '<tr><td colspan="4" class="px-gutter-md py-gutter-md font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Belum ada responden.</td></tr>'}</tbody></table></div>
    </section>`;
}

async function removeResponse(id) {
  if (!window.confirm('Hapus jawaban responden ini?')) return;
  try {
    await api(`/api/cases/${current.id}/responses/${id}`, { method: 'DELETE' });
    current = await api(`/api/cases/${current.id}`);
    styleTabs();
    await loadRecap();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function clearResponses() {
  if (!window.confirm('Hapus SEMUA jawaban responden pada studi kasus ini? Riwayat hasil generate tidak ikut terhapus.')) return;
  try {
    await api(`/api/cases/${current.id}/responses`, { method: 'DELETE' });
    current = await api(`/api/cases/${current.id}`);
    styleTabs();
    await loadRecap();
    showToast('Semua responden dihapus.');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function generateFromResponses() {
  const btn = $('btn-generate');
  btn.disabled = true;
  try {
    const { detail } = await api(`/api/cases/${current.id}/generate-from-responses`, { method: 'POST' });
    current = detail;
    styleTabs();
    await loadRecap();
    showToast('Bobot berhasil digenerate dan tersimpan di Riwayat.');
  } catch (err) {
    showToast(err.message, true);
    btn.disabled = false;
  }
}

async function render(id) {
  current = await api(`/api/cases/${id}`);
  form = await api(`/api/cases/${id}/survey`);
  shell();
  renderForm();
  styleTabs();
  if (tab === 'rekap') await loadRecap();
}

App.init(render);