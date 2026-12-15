'use strict';

// Kerangka halaman (sidebar, header, menu mobile) untuk halaman Kuesioner, Responden & Riwayat.
// Tampilannya sama dengan halaman lain; isi halaman dirender ke <main id="page-main">.
(function () {
  const host = document.getElementById('layout');
  if (!host) return;
  const page = host.dataset.page;
  const title = host.dataset.title;

  const ITEMS = [
    ['/', 'dashboard', 'Dashboard', 'dashboard'],
    ['/studi-kasus', 'folder_open', 'Studi Kasus', 'studi-kasus'],
    ['/kriteria', 'checklist', 'Kriteria', 'kriteria'],
    ['/perbandingan', 'grid_on', 'Perbandingan', 'perbandingan'],
    ['/kuesioner', 'quiz', 'Kuesioner', 'kuesioner'],
    ['/responden', 'groups', 'Responden', 'responden'],
    ['/hasil', 'bar_chart', 'Hasil AHP', 'hasil'],
    ['/sensitivitas', 'tune', 'Sensitivitas', 'sensitivitas'],
    ['/riwayat', 'history', 'Riwayat', 'riwayat'],
  ];

  const side = ITEMS.map(([href, icon, label, key]) => key === page
    ? `<a href="${href}" aria-current="page" class="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-medium">
          <span class="material-symbols-outlined text-[20px]" style="font-variation-settings: 'FILL' 1;">${icon}</span>
          <span class="font-label text-label-lg">${label}</span>
        </a>`
    : `<a href="${href}" class="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high">
          <span class="material-symbols-outlined text-[20px]">${icon}</span>
          <span class="font-label text-label-lg">${label}</span>
        </a>`).join('\n        ');

  const drawer = ITEMS.map(([href, icon, label, key]) =>
    `<a href="${href}" class="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded${key === page ? ' bg-light-secondary-container text-light-on-secondary-container' : ''}"><span class="material-symbols-outlined text-[20px]">${icon}</span><span>${label}</span></a>`
  ).join('\n      ');

  host.outerHTML = `
  <div class="min-h-[1024px] flex bg-light-surface dark:bg-dark-surface">
    <aside class="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 min-h-[1024px] bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant">
      <div class="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-gutter-sm">
        <div class="w-9 h-9 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[20px]">analytics</span>
        </div>
        <div>
          <p class="font-headline text-title-lg">Priorita AHP</p>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Pembobotan Kriteria</p>
        </div>
      </div>
      <nav aria-label="Navigasi Utama" class="flex-1 px-gutter-md py-gutter-md flex flex-col gap-gutter-xs">
        ${side}
      </nav>
      <div class="p-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
        <a href="/" class="w-full flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant">
          <span class="material-symbols-outlined text-[18px]">help</span>
          <span class="font-label text-label-lg">Panduan Singkat</span>
        </a>
      </div>
    </aside>

    <div class="flex-1 flex flex-col min-w-0">
      <header class="sticky top-0 z-20 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div class="flex items-center gap-gutter-sm">
          <button type="button" onclick="document.getElementById('mobile-drawer').showModal()" aria-label="Buka menu" class="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded">
            <span class="material-symbols-outlined text-[22px]">menu</span>
          </button>
          <h1 class="font-headline text-headline-md">${title}</h1>
        </div>
        <div class="flex items-center gap-gutter-sm">
          <select data-case-switcher aria-label="Studi kasus aktif" class="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container font-body text-body-md px-gutter-md py-gutter-sm"></select>
          <button type="button" onclick="toggleTheme()" aria-label="Ganti tema" class="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant">
            <span id="theme-icon" class="material-symbols-outlined text-[20px]">dark_mode</span>
          </button>
        </div>
      </header>
      <main id="page-main" class="flex-1 p-gutter-lg max-w-7xl w-full mx-auto flex flex-col gap-gutter-lg"></main>
    </div>
  </div>

  <dialog id="mobile-drawer" class="w-72 max-w-full min-h-[1024px] m-0 mr-auto bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-r border-light-outline-variant p-0">
    <header class="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
      <span class="font-headline text-title-lg">Priorita AHP</span>
      <button type="button" onclick="document.getElementById('mobile-drawer').close()" aria-label="Tutup menu" class="w-8 h-8 rounded flex items-center justify-center"><span class="material-symbols-outlined">close</span></button>
    </header>
    <nav class="p-gutter-md flex flex-col gap-gutter-xs">
      ${drawer}
    </nav>
  </dialog>

  <div id="toast-container" class="fixed bottom-gutter-lg right-gutter-lg z-50 flex flex-col gap-gutter-sm"></div>`;
})();