'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const ahp = require('./lib/ahp');
const store = require('./lib/store');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');

// Rute halaman -> berkas HTML
const PAGES = {
  '/': 'dashboard.html',
  '/dashboard': 'dashboard.html',
  '/studi-kasus': 'studi-kasus.html',
  '/kriteria': 'kriteria.html',
  '/perbandingan': 'perbandingan.html',
  '/kuesioner': 'kuesioner.html',
  '/responden': 'responden.html',
  '/riwayat': 'riwayat.html',
  '/hasil': 'hasil.html',
  '/sensitivitas': 'sensitivitas.html',
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

function sendFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 - Berkas tidak ditemukan');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 100 * 1024) {
        reject(new HttpError(413, 'Data terlalu besar.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (_) {
        reject(new HttpError(400, 'Format JSON tidak valid.'));
      }
    });
    req.on('error', reject);
  });
}

function requireCase(id) {
  const c = store.getCase(id);
  if (!c) throw new HttpError(404, 'Studi kasus tidak ditemukan.');
  return c;
}

function cleanText(value, field, { max, required }) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (required && !text) throw new HttpError(400, `${field} wajib diisi.`);
  if (text.length > max) throw new HttpError(400, `${field} maksimal ${max} karakter.`);
  return text;
}

function parseIndex(raw, n, label = 'Indeks') {
  const idx = Number(raw);
  if (!Number.isInteger(idx) || idx < 0 || idx >= n) {
    throw new HttpError(400, `${label} tidak valid.`);
  }
  return idx;
}

// ---------- Ekspor CSV (pemisah ; dan desimal koma agar terbaca Excel regional Indonesia) ----------
function csvNum(x, digits = 4) {
  return Number(x).toFixed(digits).replace('.', ',');
}
function csvCell(v) {
  let s = String(v);
  // Cegah formula injection saat dibuka di Excel (sel teks diawali = + - @)
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = `'${s}`;
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function buildCsv(d) {
  const g = d.generation;
  const rows = [];
  rows.push(['Studi Kasus', d.name]);
  rows.push(['Lambda max', csvNum(d.result.lambdaMax)]);
  rows.push(['CI', csvNum(d.result.ci)]);
  rows.push(['RI', csvNum(d.result.ri, 2)]);
  rows.push(['CR', csvNum(d.result.cr)]);
  rows.push(['Status', d.result.consistent ? 'Konsisten' : 'Tidak Konsisten']);
  rows.push([]);
  rows.push(['Peringkat', 'Kode', 'Kriteria', 'Bobot Eigenvector', 'Persentase (%)']);
  d.ranking.forEach((r) =>
    rows.push([r.rank, r.code, r.name, csvNum(r.weight), csvNum(r.pct, 1)])
  );
  rows.push([]);
  rows.push(['Matriks Perbandingan Berpasangan (saat Generate)']);
  rows.push(['', ...g.criteria.map((c) => c.code)]);
  g.matrix.forEach((row, i) =>
    rows.push([g.criteria[i].code, ...row.map((v) => csvNum(v))])
  );
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

function safeFileName(name) {
  return name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'studi-kasus';
}

// ---------- Router API ----------
async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // buang "api"
  const method = req.method;

  // GET /api/cases  |  POST /api/cases
  if (parts[0] === 'cases' && parts.length === 1) {
    if (method === 'GET') return sendJson(res, 200, store.listCases());
    if (method === 'POST') {
      const body = await readJson(req);
      const name = cleanText(body.name, 'Nama studi kasus', { max: 120, required: true });
      const desc = cleanText(body.desc, 'Deskripsi', { max: 400, required: false });
      const c = store.createCase({ name, desc });
      return sendJson(res, 201, store.detail(c));
    }
    throw new HttpError(405, 'Metode tidak didukung.');
  }

  // GET /api/export
  if (parts[0] === 'export' && parts.length === 1 && method === 'GET') {
    return sendJson(res, 200, store.exportAll(), {
      'Content-Disposition': 'attachment; filename="priorita-ahp-studi-kasus.json"',
    });
  }

  // GET /api/history  |  DELETE /api/history/:id   (riwayat hasil generate, tersimpan permanen)
  if (parts[0] === 'history') {
    if (parts.length === 1 && method === 'GET') return sendJson(res, 200, { items: store.listHistory() });
    if (parts.length === 2 && method === 'DELETE') {
      if (!store.deleteHistory(parts[1])) throw new HttpError(404, 'Riwayat tidak ditemukan.');
      return sendJson(res, 200, { items: store.listHistory() });
    }
    throw new HttpError(405, 'Metode tidak didukung.');
  }

  if (parts[0] === 'cases' && parts.length >= 2) {
    const c = requireCase(parts[1]);
    const sub = parts[2];

    // GET /api/cases/:id
    if (!sub && method === 'GET') return sendJson(res, 200, store.detail(c));

    // PUT /api/cases/:id/activate
    if (sub === 'activate' && method === 'PUT') {
      store.setActive(c.id);
      return sendJson(res, 200, store.listCases());
    }

    // POST /api/cases/:id/criteria  (tidak ada batas maksimal)
    if (sub === 'criteria' && parts.length === 3 && method === 'POST') {
      const body = await readJson(req);
      const name = cleanText(body.name, 'Nama kriteria', { max: 80, required: true });
      const desc = cleanText(body.desc, 'Deskripsi', { max: 300, required: false });
      store.addCriterion(c, { name, desc });
      return sendJson(res, 201, store.detail(c));
    }

    // PUT /api/cases/:id/criteria/:idx  { name, desc }  -> edit kriteria
    if (sub === 'criteria' && parts.length === 4 && method === 'PUT') {
      const idx = parseIndex(parts[3], c.criteria.length);
      const body = await readJson(req);
      const name = cleanText(body.name, 'Nama kriteria', { max: 80, required: true });
      const desc = cleanText(body.desc, 'Deskripsi', { max: 300, required: false });
      store.editCriterion(c, idx, { name, desc });
      return sendJson(res, 200, store.detail(c));
    }

    // DELETE /api/cases/:id/criteria/:idx
    if (sub === 'criteria' && parts.length === 4 && method === 'DELETE') {
      if (c.criteria.length <= ahp.MIN_CRITERIA) {
        throw new HttpError(400, `Minimal harus terdapat ${ahp.MIN_CRITERIA} kriteria untuk metode AHP.`);
      }
      const idx = parseIndex(parts[3], c.criteria.length);
      store.removeCriterion(c, idx);
      return sendJson(res, 200, store.detail(c));
    }

    // POST /api/cases/:id/criteria/:idx/move  { dir: -1 | 1 }
    if (sub === 'criteria' && parts.length === 5 && parts[4] === 'move' && method === 'POST') {
      const idx = parseIndex(parts[3], c.criteria.length);
      const body = await readJson(req);
      const dir = Number(body.dir);
      if (dir !== -1 && dir !== 1) throw new HttpError(400, 'Arah pemindahan harus -1 atau 1.');
      const target = idx + dir;
      if (target < 0 || target >= c.criteria.length) {
        throw new HttpError(400, 'Kriteria tidak dapat dipindahkan lagi.');
      }
      store.moveCriterion(c, idx, target);
      return sendJson(res, 200, store.detail(c));
    }

    // PUT /api/cases/:id/matrix/cell  { i, j, value }  (angka, desimal, atau pecahan; kosong/0 = hapus nilai)
    if (sub === 'matrix' && parts[3] === 'cell' && method === 'PUT') {
      const body = await readJson(req);
      const n = c.criteria.length;
      const i = parseIndex(body.i, n, 'Baris');
      const j = parseIndex(body.j, n, 'Kolom');
      if (i >= j) throw new HttpError(400, 'Hanya sel di atas diagonal yang dapat diubah.');
      const value = ahp.parseValue(body.value);
      if (Number.isNaN(value) || value < 0) {
        throw new HttpError(400, 'Nilai tidak valid. Gunakan angka (3), desimal (2,5), atau pecahan (1/3).');
      }
      if (value !== 0 && !ahp.isValidSaaty(value)) {
        throw new HttpError(400, 'Nilai harus berada pada skala 1/9 sampai 9.');
      }
      store.setCell(c, i, j, value);
      return sendJson(res, 200, store.detail(c));
    }

    // POST /api/cases/:id/matrix/reset  -> kosongkan semua nilai perbandingan
    if (sub === 'matrix' && parts[3] === 'reset' && method === 'POST') {
      store.resetMatrix(c);
      return sendJson(res, 200, store.detail(c));
    }

    // GET /api/cases/:id/survey  -> pertanyaan kuesioner + pasangan kriteria
    if (sub === 'survey' && method === 'GET') return sendJson(res, 200, store.surveyForm(c));

    // GET /api/cases/:id/recap  -> rekap jawaban semua responden
    if (sub === 'recap' && method === 'GET') return sendJson(res, 200, store.recap(c));

    // GET /api/cases/:id/responses  -> daftar lengkap siapa saja yang sudah mengisi kuesioner
    if (sub === 'responses' && parts.length === 3 && method === 'GET') {
      const items = c.responses.map((r, i) => ({ id: r.id, no: i + 1, at: r.at, name: r.name || '', answers: r.answers, pairs: r.pairs }));
      return sendJson(res, 200, { items });
    }

    // POST /api/cases/:id/responses  -> simpan jawaban satu responden (nama wajib diisi)
    if (sub === 'responses' && parts.length === 3 && method === 'POST') {
      const body = await readJson(req);
      if (!String(body.name || '').trim()) throw new HttpError(400, 'Nama responden wajib diisi.');
      const parsed = store.validateResponse(c, body);
      if (parsed.error) throw new HttpError(400, parsed.error);
      const resp = store.addResponse(c, parsed);
      return sendJson(res, 201, { id: resp.id, respondents: c.responses.length });
    }

    // DELETE /api/cases/:id/responses  |  /api/cases/:id/responses/:rid
    if (sub === 'responses' && method === 'DELETE') {
      if (parts.length === 3) store.clearResponses(c);
      else if (!store.removeResponse(c, parts[3])) throw new HttpError(404, 'Responden tidak ditemukan.');
      return sendJson(res, 200, store.recap(c));
    }

    // POST /api/cases/:id/generate-from-responses  -> isi matriks dari jawaban responden + generate
    if (sub === 'generate-from-responses' && method === 'POST') {
      const out = store.generateFromResponses(c);
      if (out.empty) throw new HttpError(400, 'Belum ada responden. Isi kuesioner dulu.');
      if (out.missing) throw new HttpError(400, `Masih ada ${out.missing} pasangan kriteria yang belum dijawab responden (mungkin kriteria baru). Isi kuesioner lagi atau isi nilainya di menu Perbandingan.`);
      return sendJson(res, 200, { entry: out.entry, detail: store.detail(c) });
    }

    // POST /api/cases/:id/generate  (alias: /calculate) -> hitung & simpan bobot dari matriks
    if ((sub === 'generate' || sub === 'calculate') && method === 'POST') {
      const out = store.generate(c, 'manual');
      if (out.missing) {
        throw new HttpError(400, `Masih ada ${out.missing} perbandingan yang belum diisi (nilai 0). Lengkapi dulu sebelum generate.`);
      }
      return sendJson(res, 200, { entry: out.entry, detail: store.detail(c) });
    }

    // GET /api/cases/:id/sensitivity?criterion=2&delta=10
    if (sub === 'sensitivity' && method === 'GET') {
      const idx = parseIndex(url.searchParams.get('criterion') ?? 0, c.criteria.length, 'Kriteria');
      const delta = Number(url.searchParams.get('delta') ?? 0);
      if (!Number.isFinite(delta) || delta < -20 || delta > 20) {
        throw new HttpError(400, 'Perubahan bobot harus antara -20 dan 20 persen.');
      }
      if (!c.generated) throw new HttpError(400, 'Bobot belum digenerate. Generate dulu di menu Kuesioner.');
      const weights = store.weightsOf(c);
      return sendJson(res, 200, ahp.sensitivity(c.criteria, weights, idx, delta));
    }

    // GET /api/cases/:id/export.csv
    if (sub === 'export.csv' && method === 'GET') {
      if (!c.generated) throw new HttpError(400, 'Bobot belum digenerate. Generate dulu di menu Kuesioner.');
      const csv = buildCsv(store.detail(c));
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="hasil-ahp-${safeFileName(c.name)}.csv"`,
        'Cache-Control': 'no-store',
      });
      return res.end(csv);
    }
  }

  throw new HttpError(404, 'Endpoint tidak ditemukan.');
}

// ---------- Server ----------
store.load();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      throw new HttpError(405, 'Metode tidak didukung.');
    }

    const pathname = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
    if (PAGES[pathname]) {
      return sendFile(res, path.join(PUBLIC_DIR, 'pages', PAGES[pathname]));
    }

    if (pathname.startsWith('/js/')) {
      const jsDir = path.join(PUBLIC_DIR, 'js');
      const target = path.normalize(path.join(PUBLIC_DIR, pathname));
      if (!target.startsWith(jsDir + path.sep)) throw new HttpError(403, 'Akses ditolak.');
      return sendFile(res, target);
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 - Halaman tidak ditemukan');
  } catch (err) {
    const status = err.status || 500;
    if (status === 500) console.error(err);
    if (url.pathname.startsWith('/api/')) {
      return sendJson(res, status, { error: status === 500 ? 'Terjadi kesalahan pada server.' : err.message });
    }
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(err.message);
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPort ${PORT} sedang dipakai. Jalankan dengan port lain, contoh:\n  PORT=3001 npm start   (Mac/Linux)\n  $env:PORT=3001; npm start   (Windows PowerShell)\n`);
  } else {
    console.error(err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Priorita AHP berjalan di  http://localhost:${PORT}\n  Tekan Ctrl+C untuk berhenti.\n`);
});