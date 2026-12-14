'use strict';

// Random Index (Saaty) untuk n = 0..15. Untuk n > 15 dipakai rumus pendekatan Tummala & Wan.
const RI_TABLE = [0, 0, 0, 0.58, 0.9, 1.12, 1.24, 1.32, 1.41, 1.45, 1.49, 1.51, 1.48, 1.56, 1.57, 1.59];
// Batas nilai perbandingan (skala Saaty 1/9 sampai 9). Ubah di sini bila dosen minta rentang lain.
const SAATY_MIN = 1 / 9;
const SAATY_MAX = 9;
const MIN_CRITERIA = 3; // tidak ada batas maksimal jumlah kriteria

function randomIndex(n) {
  if (n < RI_TABLE.length) return RI_TABLE[n];
  return (1.7699 * n - 4.3513) / (n - 1);
}

/** Matriks n x n: diagonal 1, semua perbandingan lain 0 (belum diisi). */
function emptyMatrix(n) {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
}

/** Terima angka, desimal ("2,5"), atau pecahan ("1/3"). Kosong -> 0. Tidak valid -> NaN. */
function parseValue(raw) {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === 'number') return raw;
  const s = String(raw).trim().replace(',', '.');
  if (s === '') return 0;
  const m = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (m) return Number(m[2]) === 0 ? NaN : Number(m[1]) / Number(m[2]);
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

function isValidSaaty(v) {
  return Number.isFinite(v) && v >= SAATY_MIN - 1e-9 && v <= SAATY_MAX + 1e-9;
}

/** Hitung berapa pasangan (sel di atas diagonal) yang sudah terisi. */
function progress(matrix) {
  const n = matrix.length;
  let filled = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (matrix[i][j] > 0) filled++;
  return { filled, total: (n * (n - 1)) / 2 };
}

/**
 * Bobot prioritas + konsistensi (normalisasi kolom, rata-rata baris, λ max = Σ jumlah kolom × bobot).
 * Matriks harus terisi penuh.
 */
function compute(matrix) {
  const n = matrix.length;
  const colSums = Array(n).fill(0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) colSums[j] += matrix[i][j];

  const normalized = matrix.map((row) => row.map((v, j) => v / colSums[j]));
  const weights = normalized.map((row) => row.reduce((a, b) => a + b, 0) / n);

  let lambdaMax = 0;
  for (let j = 0; j < n; j++) lambdaMax += colSums[j] * weights[j];

  const ci = n > 1 ? (lambdaMax - n) / (n - 1) : 0;
  const ri = randomIndex(n);
  const cr = ri > 0 ? ci / ri : 0;
  const clean = (x) => (Math.abs(x) < 1e-12 ? 0 : x);

  return {
    n,
    colSums,
    normalized,
    weights,
    lambdaMax: clean(lambdaMax),
    ci: clean(ci),
    ri,
    cr: clean(cr),
    consistent: clean(cr) < 0.1,
    recommendation: cr >= 0.1 ? recommend(matrix, weights) : null,
  };
}

/** Peringkat kriteria (indeks asli tetap disimpan). */
function rank(criteria, weights) {
  return criteria
    .map((c, idx) => ({
      index: idx,
      code: `K${idx + 1}`,
      name: c.name,
      weight: weights[idx],
      pct: weights[idx] * 100,
    }))
    .sort((a, b) => b.weight - a.weight || a.index - b.index)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

function saatyScale() {
  const vals = [];
  for (let k = 9; k >= 2; k--) vals.push(k);
  vals.push(1);
  for (let k = 2; k <= 9; k++) vals.push(1 / k);
  return vals;
}

function nearestSaaty(x) {
  let best = 1;
  let bestErr = Infinity;
  for (const v of saatyScale()) {
    const err = Math.abs(Math.log(v) - Math.log(x));
    if (err < bestErr) { bestErr = err; best = v; }
  }
  return best;
}

/** Pasangan dengan penyimpangan terbesar antara a_ij dan w_i/w_j, beserta nilai Saaty terdekat. */
function recommend(matrix, weights) {
  const n = matrix.length;
  let worst = null;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const ideal = weights[i] / weights[j];
      const dev = Math.max(matrix[i][j] / ideal, ideal / matrix[i][j]);
      if (!worst || dev > worst.dev) worst = { i, j, dev, ideal };
    }
  }
  if (!worst) return null;
  return {
    i: worst.i,
    j: worst.j,
    pair: `K${worst.i + 1} vs K${worst.j + 1}`,
    current: matrix[worst.i][worst.j],
    suggested: nearestSaaty(worst.ideal),
  };
}

/** Sensitivitas: ubah bobot satu kriteria sebesar delta% lalu normalisasi ulang. */
function sensitivity(criteria, weights, targetIndex, deltaPct) {
  const baseRanks = rank(criteria, weights);
  const baseRankOf = new Map(baseRanks.map((r) => [r.index, r.rank]));
  const sim = weights.map((w, i) => (i === targetIndex ? Math.max(0.01, w * (1 + deltaPct / 100)) : w));
  const sum = sim.reduce((a, b) => a + b, 0) || 1;

  const items = criteria
    .map((c, i) => ({
      index: i,
      code: `K${i + 1}`,
      name: c.name,
      base: weights[i],
      baseRank: baseRankOf.get(i),
      sim: sim[i],
      pct: (sim[i] / sum) * 100,
    }))
    .sort((a, b) => b.pct - a.pct || a.index - b.index)
    .map((r, idx) => ({ ...r, newRank: idx + 1, change: r.baseRank - (idx + 1) }));

  return { items, shifted: items.some((r) => r.change !== 0) };
}

/** Kriteria baru: seluruh perbandingannya 0 (belum diisi), diagonal 1. */
function addCriterionToMatrix(matrix) {
  const n = matrix.length;
  const m = matrix.map((row) => [...row, 0]);
  const last = Array(n + 1).fill(0);
  last[n] = 1;
  m.push(last);
  return m;
}

function removeCriterionFromMatrix(matrix, idx) {
  return matrix.filter((_, i) => i !== idx).map((row) => row.filter((_, j) => j !== idx));
}

function swapInMatrix(matrix, a, b) {
  const m = matrix.map((row) => row.slice());
  [m[a], m[b]] = [m[b], m[a]];
  for (const row of m) [row[a], row[b]] = [row[b], row[a]];
  return m;
}

module.exports = {
  MIN_CRITERIA,
  emptyMatrix,
  parseValue,
  isValidSaaty,
  progress,
  compute,
  rank,
  sensitivity,
  addCriterionToMatrix,
  removeCriterionFromMatrix,
  swapInMatrix,
  saatyScale,
  nearestSaaty,
};