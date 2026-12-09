'use strict';

(function () {
  const state = { activeId: null, cases: [] };
  let renderFn = null;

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

  // Pecahan skala Saaty: 0.5 -> "1/2", 3 -> "3"
  function fmtSaaty(v) {
    if (Math.abs(v - 1) < 1e-6) return '1';
    if (v >= 1) return Number.isInteger(Math.round(v * 100) / 100) ? String(Math.round(v)) : v.toFixed(2);
    return `1/${Math.round(1 / v)}`;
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
    try {
      await refreshCases();
      await render(state.activeId);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  window.App = { state, api, esc, fmtSaaty, showToast, refreshCases, activate, init };
  window.showToast = showToast;
  window.toggleTheme = toggleTheme;
  window.openGuideModal = openGuideModal;
})();
