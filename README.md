# Priorita AHP

Aplikasi pembobotan kriteria metode AHP (Analytical Hierarchy Process) dengan backend Node.js.
Tampilan memakai desain Priorita AHP (Tailwind + Material Symbols), datanya kini diambil dari backend.

## Menjalankan di VS Code

1. Pasang **Node.js 18 atau lebih baru** (https://nodejs.org), cek dengan `node -v`.
2. Di VS Code: **File > Open Folder** lalu pilih folder `priorita-ahp`.
3. Buka terminal (**Ctrl + `**) dan jalankan:

   ```
   npm start
   ```

   (atau tekan **F5** dan pilih "Jalankan Priorita AHP")
4. Buka **http://localhost:3000** di browser.

Tidak ada `npm install`: backend hanya memakai modul bawaan Node.js.
Untuk auto-restart saat Anda mengubah kode, pakai `npm run dev`.

> Browser perlu internet karena Tailwind, font, dan ikon dimuat dari CDN seperti pada desain asli.

### Ganti port
- Windows PowerShell: `$env:PORT=3001; npm start`
- Mac/Linux: `PORT=3001 npm start`

## Struktur

```
server.js          server HTTP + REST API
lib/ahp.js         perhitungan AHP (bobot, λ max, CI, CR, rekomendasi, sensitivitas)
lib/store.js       penyimpanan ke data/db.json (dibuat otomatis, berisi 3 studi kasus contoh)
public/pages/      6 halaman HTML (dari desain Anda)
public/js/         skrip tiap halaman yang memanggil API
```

Reset data: hentikan server, hapus `data/db.json`, jalankan lagi.

## Endpoint API

| Metode | Alamat | Fungsi |
|---|---|---|
| GET | `/api/cases` | daftar studi kasus + yang aktif |
| POST | `/api/cases` | buat studi kasus `{name, desc}` |
| GET | `/api/cases/:id` | detail, matriks, hasil AHP, peringkat |
| PUT | `/api/cases/:id/activate` | jadikan studi kasus aktif |
| POST | `/api/cases/:id/criteria` | tambah kriteria `{name, desc}` (maks 9) |
| DELETE | `/api/cases/:id/criteria/:idx` | hapus kriteria (min 3) |
| POST | `/api/cases/:id/criteria/:idx/move` | naik/turun `{dir: -1 \| 1}` |
| PUT | `/api/cases/:id/matrix/cell` | ubah sel `{i, j, value}` (skala 1/9 sampai 9) |
| POST | `/api/cases/:id/calculate` | simpan hasil ke riwayat |
| GET | `/api/cases/:id/sensitivity?criterion=2&delta=10` | simulasi sensitivitas (-20 sampai 20) |
| GET | `/api/cases/:id/export.csv` | ekspor hasil (CSV, dibuka dengan Excel) |
| GET | `/api/export` | ekspor semua studi kasus (JSON) |
