'use strict';

const { api, esc, showToast } = App;

function renderCases() {
  const grid = document.getElementById('cases-grid');
  grid.innerHTML = App.state.cases.map((c) => `
    <article data-component-id="card-action" data-component-type="card" data-component-variant="action" class="h-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border ${c.active ? 'border-light-primary dark:border-dark-primary' : 'border-light-outline-variant dark:border-dark-outline-variant'} rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
      <div class="flex flex-col gap-gutter-sm">
        <header class="flex flex-col items-start gap-gutter-xs">
          ${c.active ? '<span class="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">Aktif</span>' : ''}
          <h3 data-design-text-token="title-md" class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">${esc(c.name)}</h3>
        </header>
        <p data-design-text-token="body-md" class="font-body text-body-md text-pretty text-light-on-surface-variant dark:text-dark-on-surface-variant">${esc(c.desc)}</p>
        <p class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${c.count} Kriteria · ${c.generated ? `CR ${c.cr.toFixed(4)}` : 'Belum digenerate'}</p>
      </div>
      <footer class="flex items-center justify-between gap-gutter-sm pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
        <button type="button" onclick="setActive(${c.id})" class="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-md">
          ${c.active ? 'Sedang Aktif' : 'Aktifkan'}
        </button>
        <a href="/kriteria" onclick="manageCriteria(event, ${c.id})" class="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-md">
          Kelola Kriteria
        </a>
      </footer>
    </article>`).join('');
}

async function render() {
  renderCases(); // daftar sudah dimuat oleh App.init
}

async function setActive(id) {
  try {
    await App.activate(id);
    renderCases();
    showToast('Studi kasus aktif berhasil diganti.');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function manageCriteria(ev, id) {
  ev.preventDefault();
  try {
    await App.activate(id);
    window.location.href = '/kriteria';
  } catch (err) {
    showToast(err.message, true);
  }
}

async function addCase(e) {
  e.preventDefault();
  const form = e.target;
  const name = document.getElementById('new-case-name').value.trim();
  const desc = document.getElementById('new-case-desc').value.trim();
  try {
    await api('/api/cases', { method: 'POST', body: { name, desc } });
    document.getElementById('case-modal').close();
    form.reset();
    await App.refreshCases();
    renderCases();
    showToast(`Studi kasus "${name}" berhasil dibuat.`);
  } catch (err) {
    showToast(err.message, true);
  }
}

function exportJson() {
  window.location.href = '/api/export';
  showToast('Data studi kasus berhasil diekspor sebagai JSON.');
}

App.init(render);