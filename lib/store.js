'use strict';

const fs = require('fs');
const path = require('path');
const ahp = require('./ahp');
const survey = require('./survey');
// 1. PERUBAHAN REQUIRE
const { defaultSurvey, DEFAULT_CRITERIA, OLD_CRITERIA_NAMES, SURVEY_VERSION } = require('./survey-data');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DB_VERSION = 2; // v2: matriks awal kosong (0), bobot hanya muncul setelah Generate

let db = null;

function newCrit(name, desc) {
  return { id: db.nextCritId++, name, desc };
}

function seedData() {
  db = { version: DB_VERSION, nextId: 4, nextCritId: 1, nextHistId: 1, nextRespId: 1, activeCaseId: 1, cases: [] };
  const now = new Date().toISOString();
  const mk = (id, name, desc, crits) => ({
    id,
    name,
    desc,
    criteria: crits.map(([n, d]) => newCrit(n, d)),
    matrix: ahp.emptyMatrix(crits.length), // belum ada nilai: diisi lewat website
    generated: null,
    history: [],
    survey: id === 1 ? defaultSurvey() : { sections: [] },
    responses: [],
    createdAt: now,
    updatedAt: now,
  });
  db.cases.push(
    // 2. PERUBAHAN SEED DATA KASUS 1
    mk(1, 'Pemilihan Produk Minuman Sehat',
      'Menentukan prioritas kriteria pemilihan produk minuman berdasarkan kesadaran gizi dan keamanan.', DEFAULT_CRITERIA),
    mk(2, 'Penentuan Lokasi Usaha',
      'Evaluasi bobot faktor lokasi usaha meliputi keramaian, biaya sewa, parkir, dan persaingan.', [
        ['Keramaian Pengunjung', 'Jumlah calon pembeli yang melintas di sekitar lokasi.'],
        ['Biaya Sewa Lokasi', 'Harga sewa per tahun dibanding anggaran usaha.'],
        ['Ketersediaan Parkir', 'Kapasitas dan kemudahan area parkir pelanggan.'],
        ['Tingkat Persaingan', 'Jumlah usaha sejenis dalam radius terdekat.'],
      ]),
    mk(3, 'Penanganan Stunting',
      'Pembobotan indikator prioritas intervensi gizi dan tumbuh kembang balita.', [
        ['Berat Badan per Umur (BB/U)', 'Indikator status gizi berdasarkan berat badan balita.'],
        ['Tinggi Badan per Umur (TB/U)', 'Indikator utama penentuan stunting pada balita.'],
        ['Lingkar Lengan Atas (LILA)', 'Indikator tambahan untuk deteksi dini gizi kurang.'],
        ['Pemberian ASI Eksklusif', 'Cakupan ASI eksklusif pada enam bulan pertama.'],
      ])
  );
  return db;
}

function load() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    seedData();
    save();
    return;
  }
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (!db || !Array.isArray(db.cases)) throw new Error('format db.json tidak valid');
    if (db.version !== DB_VERSION) throw new Error('data versi lama (matriks sudah terisi dari database)');
    if (migrate()) save();
  } catch (err) {
    // Simpan salinan data lama agar tidak hilang, lalu mulai dari data awal yang kosong
    const backup = `${DB_FILE}.lama-${Date.now()}`;
    try { fs.copyFileSync(DB_FILE, backup); } catch (_) { /* abaikan */ }
    console.warn(`[store] ${err.message}. Salinan: ${path.basename(backup)}`);
    seedData();
    save();
  }
}

/** Tambahkan bagian data baru ke db.json lama tanpa menghapus isinya (riwayat tetap aman). */
function migrate() {
  let changed = false;
  if (!db.nextHistId) { db.nextHistId = 1; changed = true; }
  if (!db.nextRespId) { db.nextRespId = 1; changed = true; }
  for (const c of db.cases) {
    if (!c.survey) { c.survey = c.id === 1 ? defaultSurvey() : { sections: [] }; changed = true; }
    
    // 3. PERUBAHAN MIGRATE
    // Kuesioner revisi: ganti pertanyaan lama bawaan dan samakan nama kriteria dengan indikator Bagian G
    if (c.id === 1 && c.survey.sections.length && c.survey.version !== SURVEY_VERSION) {
      c.survey = defaultSurvey();
      c.criteria.forEach((k) => {
        const at = OLD_CRITERIA_NAMES.indexOf(k.name);
        if (at >= 0) { k.name = DEFAULT_CRITERIA[at][0]; k.desc = DEFAULT_CRITERIA[at][1]; }
      });
      changed = true;
    }

    if (!Array.isArray(c.responses)) { c.responses = []; changed = true; }
    if (!Array.isArray(c.history)) { c.history = []; changed = true; }
    for (const h of c.history) {
      if (!h.id) { h.id = db.nextHistId++; h.caseId = c.id; h.caseName = c.name; changed = true; }
    }
  }
  return changed;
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

const sigOf = (c) => JSON.stringify([c.criteria.map((k) => k.id), c.matrix]);

/** Bobot tiap kriteria saat ini: dari hasil Generate terakhir, 0 bila belum digenerate / kriteria baru. */
function weightsOf(c) {
  const g = c.generated;
  if (!g) return c.criteria.map(() => 0);
  return c.criteria.map((k) => {
    const i = g.ids.indexOf(k.id);
    return i < 0 ? 0 : g.weights[i];
  });
}

function summary(c) {
  return {
    id: c.id,
    name: c.name,
    desc: c.desc,
    count: c.criteria.length,
    generated: !!c.generated,
    cr: c.generated ? c.generated.cr : 0,
    consistent: c.generated ? c.generated.consistent : false,
    active: c.id === db.activeCaseId,
    updatedAt: c.updatedAt,
  };
}

function listCases() {
  return { activeCaseId: db.activeCaseId, cases: db.cases.map(summary) };
}

function detail(c) {
  const g = c.generated;
  const weights = weightsOf(c);
  return {
    id: c.id,
    name: c.name,
    desc: c.desc,
    active: c.id === db.activeCaseId,
    limits: { min: ahp.MIN_CRITERIA },
    criteria: c.criteria.map((k, i) => ({ code: `K${i + 1}`, name: k.name, desc: k.desc })),
    matrix: c.matrix,
    progress: ahp.progress(c.matrix),
    respondents: c.responses.length,
    result: {
      generated: !!g,
      stale: !!g && g.sig !== sigOf(c),
      generatedAt: g ? g.at : null,
      n: c.criteria.length,
      weights,
      lambdaMax: g ? g.lambdaMax : 0,
      ci: g ? g.ci : 0,
      ri: g ? g.ri : 0,
      cr: g ? g.cr : 0,
      consistent: g ? g.consistent : false,
      recommendation: g ? g.recommendation : null,
    },
    // Salinan data saat Generate (untuk tabel normalisasi di halaman Hasil)
    generation: g
      ? {
          criteria: g.labels.map((name, i) => ({ code: `K${i + 1}`, name })),
          matrix: g.matrix,
          normalized: g.normalized,
          colSums: g.colSums,
          weights: g.weights,
        }
      : null,
    ranking: ahp.rank(c.criteria, weights),
    history: c.history,
    updatedAt: c.updatedAt,
  };
}

function createCase({ name, desc }) {
  const n = 3;
  const now = new Date().toISOString();
  const c = {
    id: db.nextId++,
    name,
    desc: desc || '',
    criteria: Array.from({ length: n }, (_, i) =>
      newCrit(`Kriteria ${i + 1}`, 'Ubah nama dan deskripsi kriteria ini di halaman Kriteria.')),
    matrix: ahp.emptyMatrix(n),
    generated: null,
    history: [],
    survey: { sections: [] },
    responses: [],
    createdAt: now,
    updatedAt: now,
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
  c.criteria.push(newCrit(name, desc));
  c.matrix = ahp.addCriterionToMatrix(c.matrix);
  touch(c);
  save();
}

function editCriterion(c, idx, { name, desc }) {
  c.criteria[idx].name = name;
  c.criteria[idx].desc = desc;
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
  [c.criteria[from], c.criteria[to]] = [c.criteria[to], c.criteria[from]];
  c.matrix = ahp.swapInMatrix(c.matrix, from, to);
  touch(c);
  save();
}

/** value = 0 mengosongkan sel. Sel bawah diagonal otomatis kebalikannya. */
function setCell(c, i, j, value) {
  c.matrix[i][j] = value;
  c.matrix[j][i] = value > 0 ? 1 / value : 0;
  touch(c);
  save();
}

function resetMatrix(c) {
  c.matrix = ahp.emptyMatrix(c.criteria.length);
  touch(c);
  save();
}

/**
 * Generate bobot: hanya boleh bila semua perbandingan sudah terisi.
 * Hasilnya disimpan lengkap ke riwayat (tersimpan di data/db.json, tidak hilang saat aplikasi ditutup).
 */
function generate(c, source = 'manual') {
  const p = ahp.progress(c.matrix);
  if (p.filled < p.total) return { missing: p.total - p.filled };
  const r = ahp.compute(c.matrix);
  const labels = c.criteria.map((k) => k.name);
  c.generated = {
    at: new Date().toISOString(),
    sig: sigOf(c),
    ids: c.criteria.map((k) => k.id),
    labels,
    matrix: c.matrix.map((row) => row.slice()),
    weights: r.weights,
    normalized: r.normalized,
    colSums: r.colSums,
    lambdaMax: r.lambdaMax,
    ci: r.ci,
    ri: r.ri,
    cr: r.cr,
    consistent: r.consistent,
    recommendation: r.recommendation,
  };
  const entry = {
    id: db.nextHistId++,
    at: c.generated.at,
    caseId: c.id,
    caseName: c.name,
    source,
    respondents: source === 'kuesioner' ? c.responses.length : 0,
    n: labels.length,
    criteria: labels,
    matrix: c.generated.matrix,
    weights: r.weights,
    ranking: ahp.rank(c.criteria, r.weights),
    lambdaMax: r.lambdaMax,
    ci: r.ci,
    ri: r.ri,
    cr: r.cr,
    consistent: r.consistent,
  };
  c.history.unshift(entry); // tidak ada batas jumlah riwayat
  touch(c);
  save();
  return { entry };
}

// ---------- Kuesioner ----------
// 4. PERUBAHAN SURVEY FORM
function surveyForm(c) {
  return {
    likertLabels: c.survey.likertLabels || [],
    sections: c.survey.sections,
    pairs: survey.pairsOf(c.criteria),
    criteriaList: c.criteria.map((k, i) => ({ code: `K${i + 1}`, name: k.name, desc: k.desc })),
    respondents: c.responses.length,
  };
}

function addResponse(c, parsed) {
  const resp = {
    id: db.nextRespId++,
    at: new Date().toISOString(),
    name: parsed.name,
    answers: parsed.answers,
    pairs: parsed.pairs,
  };
  c.responses.push(resp);
  touch(c);
  save();
  return resp;
}

function validateResponse(c, body) {
  return survey.validateResponse(c.survey, c.criteria, body);
}

function removeResponse(c, rid) {
  const idx = c.responses.findIndex((r) => r.id === Number(rid));
  if (idx < 0) return false;
  c.responses.splice(idx, 1);
  touch(c);
  save();
  return true;
}

function clearResponses(c) {
  c.responses = [];
  touch(c);
  save();
}

function recap(c) {
  return {
    ...survey.tally(c.survey, c.criteria, c.responses),
    list: c.responses.map((r, i) => ({ id: r.id, no: i + 1, at: r.at, name: r.name })),
  };
}

// 5. PERUBAHAN GENERATE FROM RESPONSES
/** Isi matriks dari jawaban responden (rata-rata geometrik), lalu generate bobot. */
function generateFromResponses(c) {
  if (!c.responses.length) return { empty: true };
  for (const p of survey.tally(c.survey, c.criteria, c.responses).pairs) {
    if (!p.count) continue; // pasangan yang belum pernah dijawab dibiarkan 0
    c.matrix[p.i][p.j] = p.value;
    c.matrix[p.j][p.i] = 1 / p.value;
  }
  return generate(c, 'kuesioner');
}

// ---------- Riwayat ----------
function listHistory() {
  return db.cases
    .flatMap((c) => c.history.map((h) => ({ ...h, caseId: h.caseId || c.id, caseName: h.caseName || c.name })))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
}

function deleteHistory(id) {
  for (const c of db.cases) {
    const idx = c.history.findIndex((h) => h.id === Number(id));
    if (idx >= 0) {
      c.history.splice(idx, 1);
      save();
      return true;
    }
  }
  return false;
}

function exportAll() {
  return {
    exportedAt: new Date().toISOString(),
    activeCaseId: db.activeCaseId,
    cases: db.cases.map((c) => ({ ...detail(c), history: undefined })),
  };
}

module.exports = {
  load,
  getCase,
  listCases,
  detail,
  weightsOf,
  createCase,
  setActive,
  addCriterion,
  editCriterion,
  removeCriterion,
  moveCriterion,
  setCell,
  resetMatrix,
  generate,
  surveyForm,
  validateResponse,
  addResponse,
  removeResponse,
  clearResponses,
  recap,
  generateFromResponses,
  listHistory,
  deleteHistory,
  exportAll,
};