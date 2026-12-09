'use strict';

const fs = require('fs');
const path = require('path');
const ahp = require('./ahp');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const HISTORY_LIMIT = 20;

function seedData() {
  const now = new Date().toISOString();
  return {
    nextId: 4,
    activeCaseId: 1,
    cases: [
      {
        id: 1,
        name: 'Pemilihan Produk Minuman Sehat',
        desc: 'Menentukan prioritas kriteria pemilihan produk minuman berdasarkan kesadaran gizi dan keamanan.',
        criteria: [
          { name: 'Informasi Nilai Gizi', desc: 'Kelengkapan label nutrisi, kalori, dan vitamin pada kemasan.' },
          { name: 'Perhatian Kandungan Gula', desc: 'Batas kadar gula tambahan per sajian.' },
          { name: 'Pertimbangan Kesehatan', desc: 'Manfaat fungsional bagi kebugaran dan imunitas tubuh.' },
          { name: 'Keamanan & Legalitas', desc: 'Izin edar BPOM, sertifikasi halal, dan tanggal kedaluwarsa.' },
          { name: 'Atribut Produk', desc: 'Rasa, desain kemasan, dan kemudahan akses pembelian.' },
        ],
        matrix: [
          [1, 1 / 2, 1 / 3, 2, 3],
          [2, 1, 1 / 2, 3, 4],
          [3, 2, 1, 3, 5],
          [1 / 2, 1 / 3, 1 / 3, 1, 2],
          [1 / 3, 1 / 4, 1 / 5, 1 / 2, 1],
        ],
        history: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 2,
        name: 'Penentuan Lokasi Usaha',
        desc: 'Evaluasi bobot faktor lokasi usaha meliputi keramaian, biaya sewa, parkir, dan persaingan.',
        criteria: [
          { name: 'Keramaian Pengunjung', desc: 'Jumlah calon pembeli yang melintas di sekitar lokasi.' },
          { name: 'Biaya Sewa Lokasi', desc: 'Harga sewa per tahun dibanding anggaran usaha.' },
          { name: 'Ketersediaan Parkir', desc: 'Kapasitas dan kemudahan area parkir pelanggan.' },
          { name: 'Tingkat Persaingan', desc: 'Jumlah usaha sejenis dalam radius terdekat.' },
        ],
        matrix: [
          [1, 2, 2, 4],
          [1 / 2, 1, 2, 3],
          [1 / 2, 1 / 2, 1, 2],
          [1 / 4, 1 / 3, 1 / 2, 1],
        ],
        history: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 3,
        name: 'Penanganan Stunting',
        desc: 'Pembobotan indikator prioritas intervensi gizi dan tumbuh kembang balita.',
        criteria: [
          { name: 'Berat Badan per Umur (BB/U)', desc: 'Indikator status gizi berdasarkan berat badan balita.' },
          { name: 'Tinggi Badan per Umur (TB/U)', desc: 'Indikator utama penentuan stunting pada balita.' },
          { name: 'Lingkar Lengan Atas (LILA)', desc: 'Indikator tambahan untuk deteksi dini gizi kurang.' },
          { name: 'Pemberian ASI Eksklusif', desc: 'Cakupan ASI eksklusif pada enam bulan pertama.' },
        ],
        matrix: [
          [1, 1 / 2, 2, 1 / 2],
          [2, 1, 3, 2],
          [1 / 2, 1 / 3, 1, 1 / 2],
          [2, 1 / 2, 2, 1],
        ],
        history: [],
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

let db = null;

function load() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    db = seedData();
    save();
    return;
  }
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (!db || !Array.isArray(db.cases)) throw new Error('format db.json tidak valid');
  } catch (err) {
    // Simpan salinan file rusak agar tidak hilang, lalu mulai dari data awal
    const backup = `${DB_FILE}.rusak-${Date.now()}`;
    try { fs.copyFileSync(DB_FILE, backup); } catch (_) { /* abaikan */ }
    console.warn(`[store] db.json rusak (${err.message}). Salinan: ${path.basename(backup)}`);
    db = seedData();
    save();
  }
}

function save() {
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function touch(c) {
  c.updatedAt = new Date().toISOString();
}

function getCase(id) {
  return db.cases.find((c) => c.id === Number(id)) || null;
}

function summary(c) {
  const r = ahp.compute(c.matrix);
  return {
    id: c.id,
    name: c.name,
    desc: c.desc,
    count: c.criteria.length,
    cr: r.cr,
    consistent: r.consistent,
    active: c.id === db.activeCaseId,
    updatedAt: c.updatedAt,
  };
}

function listCases() {
  return { activeCaseId: db.activeCaseId, cases: db.cases.map(summary) };
}

/** Detail lengkap satu studi kasus beserta hasil perhitungannya. */
function detail(c) {
  const result = ahp.compute(c.matrix);
  return {
    id: c.id,
    name: c.name,
    desc: c.desc,
    active: c.id === db.activeCaseId,
    limits: { min: ahp.MIN_CRITERIA, max: ahp.MAX_CRITERIA },
    criteria: c.criteria.map((k, i) => ({ code: `K${i + 1}`, name: k.name, desc: k.desc })),
    matrix: c.matrix,
    result: {
      n: result.n,
      colSums: result.colSums,
      normalized: result.normalized,
      weights: result.weights,
      lambdaMax: result.lambdaMax,
      ci: result.ci,
      ri: result.ri,
      cr: result.cr,
      consistent: result.consistent,
      recommendation: result.recommendation,
    },
    ranking: ahp.rank(c.criteria, result.weights),
    history: c.history,
    updatedAt: c.updatedAt,
  };
}

function createCase({ name, desc }) {
  const n = 3;
  const c = {
    id: db.nextId++,
    name,
    desc: desc || '',
    criteria: Array.from({ length: n }, (_, i) => ({
      name: `Kriteria ${i + 1}`,
      desc: 'Ubah nama dan deskripsi kriteria ini di halaman Kriteria.',
    })),
    matrix: ahp.identityMatrix(n),
    history: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.cases.unshift(c);
  db.activeCaseId = c.id;
  save();
  return c;
}

function setActive(id) {
  const c = getCase(id);
  if (!c) return null;
  db.activeCaseId = c.id;
  save();
  return c;
}

function addCriterion(c, { name, desc }) {
  c.criteria.push({ name, desc });
  c.matrix = ahp.addCriterionToMatrix(c.matrix);
  touch(c);
  save();
}

function removeCriterion(c, idx) {
  c.criteria.splice(idx, 1);
  c.matrix = ahp.removeCriterionFromMatrix(c.matrix, idx);
  touch(c);
  save();
}

function moveCriterion(c, from, to) {
  // Tukar dua posisi bertetangga (sama seperti tombol naik/turun di UI)
  [c.criteria[from], c.criteria[to]] = [c.criteria[to], c.criteria[from]];
  c.matrix = ahp.swapInMatrix(c.matrix, from, to);
  touch(c);
  save();
}

function setCell(c, i, j, value) {
  c.matrix[i][j] = value;
  c.matrix[j][i] = 1 / value;
  touch(c);
  save();
}

function snapshot(c) {
  const r = ahp.compute(c.matrix);
  const entry = {
    at: new Date().toISOString(),
    cr: r.cr,
    lambdaMax: r.lambdaMax,
    consistent: r.consistent,
    weights: r.weights,
    criteria: c.criteria.map((k) => k.name),
  };
  c.history.unshift(entry);
  if (c.history.length > HISTORY_LIMIT) c.history.length = HISTORY_LIMIT;
  touch(c);
  save();
  return entry;
}

function exportAll() {
  return {
    exportedAt: new Date().toISOString(),
    activeCaseId: db.activeCaseId,
    cases: db.cases.map((c) => ({
      ...detail(c),
      history: undefined,
    })),
  };
}

module.exports = {
  load,
  getCase,
  listCases,
  detail,
  createCase,
  setActive,
  addCriterion,
  removeCriterion,
  moveCriterion,
  setCell,
  snapshot,
  exportAll,
};
