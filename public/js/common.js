'use strict';

(function () {
  const state = { activeId: null, cases: [] };
  let renderFn = null;

  // ---------- Tata letak: sidebar menempel di layar (tidak ikut tergulir) ----------
  // Sidebar dibuat setinggi layar dan "sticky", sehingga tombol Panduan Singkat selalu terlihat
  // dan sidebar tidak ikut bergeser saat isi halaman di sebelah kanan digulir.
  function fixLayout() {
    const css = document.createElement('style');
    css.textContent = `
      body aside { position: sticky !important; top: 0 !important; align-self: flex-start !important;
        height: 100vh !important; min-height: 0 !important; }
      body aside nav { overflow-y: auto; min-height: 0; }
      body dialog#mobile-drawer { min-height: 0 !important; height: 100% !important; max-height: 100% !important; }`;
    document.head.appendChild(css);
  }
  fixLayout();

  // ---------- Util ----------
  function esc(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function api(url, options = {}) {
    const init = { method: options.method || 'GET', headers: {} };
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    let res;
    try {
      res = await fetch(url, init);
    } catch (_) {
      throw new Error('Tidak dapat terhubung ke server. Pastikan backend sedang berjalan.');
    }
    let data = null;
    try { data = await res.json(); } catch (_) { /* tanpa isi */ }
    if (!res.ok) throw new Error((data && data.error) || `Permintaan gagal (${res.status}).`);
    return data;
  }

  // Tampilan nilai perbandingan: 0 -> "0", 1 -> "1", 3 -> "3", 0.3333 -> "1/3", 2.5 -> "2.5"
  function fmtVal(v) {
    if (!v) return '0';
    if (Math.abs(v - 1) < 1e-9) return '1';
    if (v > 1) return String(Math.round(v * 100) / 100);
    const k = 1 / v;
    if (Math.abs(k - Math.round(k)) < 1e-6) return `1/${Math.round(k)}`;
    return String(Math.round(v * 1000) / 1000);
  }

  // Baca isian pengguna: 3, 2,5, atau 1/3. Kosong -> 0, tidak valid -> NaN.
  function parseVal(raw) {
    const s = String(raw).trim().replace(',', '.');
    if (s === '') return 0;
    const m = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (m) return Number(m[2]) === 0 ? NaN : Number(m[1]) / Number(m[2]);
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }

  // ---------- Toast ----------
  function showToast(msg, isError = false) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'fixed bottom-6 right-6 z-50 flex flex-col gap-2';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.setAttribute('role', 'status');
    el.className = `inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-md border shadow-md ${
      isError
        ? 'bg-light-error-container text-light-on-error-container border-light-error/30'
        : 'bg-success-container text-on-success-container border-success/30'
    }`;
    el.innerHTML = `<span class="material-symbols-outlined text-[20px]">${isError ? 'error' : 'check_circle'}</span><span class="font-body text-body-md">${esc(msg)}</span>`;
    container.appendChild(el);
    setTimeout(() => el.remove(), isError ? 4500 : 3000);
  }

  // ---------- Tema ----------
  function syncThemeIcon() {
    const icon = document.getElementById('theme-icon');
    if (icon) icon.textContent = document.documentElement.classList.contains('dark') ? 'light_mode' : 'dark_mode';
  }

  function toggleTheme() {
    const html = document.documentElement;
    const isDark = html.classList.toggle('dark');
    html.classList.toggle('light', !isDark);
    syncThemeIcon();
    try { localStorage.setItem('priorita-theme', isDark ? 'dark' : 'light'); } catch (_) { /* abaikan */ }
  }

  function openGuideModal() {
    const modal = document.getElementById('guide-modal');
    if (modal) modal.showModal();
  }

  // ---------- Menu tambahan (Kuesioner, Responden, Riwayat): disisipkan otomatis ke sidebar & menu mobile ----------
  const EXTRA_NAV = [
    ['/kuesioner', 'quiz', 'Kuesioner', '/perbandingan'],
    ['/responden', 'groups', 'Responden', '/kuesioner'],
    ['/riwayat', 'history', 'Riwayat', '/sensitivitas'],
  ];

  function injectNav() {
    document.querySelectorAll('nav').forEach((nav) => {
      EXTRA_NAV.forEach(([href, icon, label, after]) => {
        if (nav.querySelector(`a[href="${href}"]`)) return;
        const anchor = nav.querySelector(`a[href="${after}"]`);
        const tpl = Array.from(nav.querySelectorAll('a')).find(
          (a) => !a.hasAttribute('aria-current') && !/secondary-container/.test(a.className)
        );
        if (!anchor || !tpl) return;
        const link = tpl.cloneNode(true);
        link.setAttribute('href', href);
        const ic = link.querySelector('.material-symbols-outlined');
        if (ic) ic.textContent = icon;
        const spans = link.querySelectorAll('span');
        spans[spans.length - 1].textContent = label;
        anchor.insertAdjacentElement('afterend', link);
      });
    });
  }

  // ---------- Banner status bobot (Dashboard, Hasil, Sensitivitas) ----------
  function renderNotice(d) {
    const main = document.querySelector('main');
    if (!main) return;
    let box = document.getElementById('gen-notice');
    if (!box) {
      box = document.createElement('div');
      box.id = 'gen-notice';
      main.insertBefore(box, main.firstChild);
    }
    const r = d.result;
    if (r.generated && !r.stale) { box.className = 'hidden'; box.innerHTML = ''; return; }
    box.className = 'flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md border border-warning/40 bg-warning-container text-on-warning-container';
    box.innerHTML = `<span class="inline-flex items-center gap-gutter-sm font-body text-body-md"><span class="material-symbols-outlined text-[20px]">info</span>${
      r.generated
        ? 'Data berubah sejak bobot terakhir digenerate. Generate ulang agar bobot terbaru muncul.'
        : 'Bobot belum digenerate. Isi perbandingan lalu klik Generate Bobot di menu Kuesioner.'
    }</span><a href="/kuesioner" class="px-gutter-md py-gutter-xs rounded border border-warning/50 font-label text-label-md">Buka Kuesioner</a>`;
  }

  // ---------- Studi kasus aktif ----------
  async function refreshCases() {
    const data = await api('/api/cases');
    state.cases = data.cases;
    state.activeId = data.activeCaseId;
    fillSwitchers();
    return data;
  }

  function fillSwitchers() {
    document.querySelectorAll('select[data-case-switcher]').forEach((sel) => {
      sel.innerHTML = state.cases
        .map((c) => `<option value="${c.id}" ${c.id === state.activeId ? 'selected' : ''}>${esc(c.name)}</option>`)
        .join('');
      sel.onchange = async () => {
        try {
          await api(`/api/cases/${sel.value}/activate`, { method: 'PUT' });
          await refreshCases();
          if (renderFn) await renderFn(state.activeId);
        } catch (err) {
          showToast(err.message, true);
        }
      };
    });
  }

  async function activate(id) {
    await api(`/api/cases/${id}/activate`, { method: 'PUT' });
    await refreshCases();
  }

  // Dipanggil oleh tiap halaman: memuat daftar kasus lalu merender halaman.
  async function init(render) {
    renderFn = render;
    syncThemeIcon();
    injectNav();
    try {
      await refreshCases();
      await render(state.activeId);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  window.App = { state, api, esc, fmtVal, fmtSaaty: fmtVal, parseVal, showToast, renderNotice, refreshCases, activate, init };
  window.showToast = showToast;
  window.toggleTheme = toggleTheme;
  window.openGuideModal = openGuideModal;
})();