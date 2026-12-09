'use strict';

// Random Index (Saaty) untuk n = 1..10
const RI_TABLE = [0, 0, 0, 0.58, 0.9, 1.12, 1.24, 1.32, 1.41, 1.45, 1.49];
// Nilai skala Saaty yang diizinkan (1-9 dan kebalikannya)
const SAATY_MIN = 1 / 9;
const SAATY_MAX = 9;
const MIN_CRITERIA = 3;
const MAX_CRITERIA = 9;

function randomIndex(n) {
  return RI_TABLE[n] !== undefined ? RI_TABLE[n] : RI_TABLE[RI_TABLE.length - 1];
}

function identityMatrix(n) {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 1))
  );
}

/** Pastikan matriks persegi, diagonal = 1, dan sel bawah = kebalikan sel atas. */
function normalizeReciprocal(matrix) {
  const n = matrix.length;
  const m = matrix.map((row) => row.slice());
  for (let i = 0; i < n; i++) {
    m[i][i] = 1;
    for (let j = i + 1; j < n; j++) m[j][i] = 1 / m[i][j];
  }
  return m;
}

function isValidSaaty(v) {
  return (
    typeof v === 'number' &&
    Number.isFinite(v) &&
    v >= SAATY_MIN - 1e-9 &&
    v <= SAATY_MAX + 1e-9
  );
}

/**
 * Hitung bobot prioritas dan konsistensi.
 * Metode: normalisasi kolom lalu rata-rata baris (aproksimasi eigenvector),
 * λ max = Σ (jumlah kolom j × bobot j).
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
  // Hindari -0.0000 akibat pembulatan floating point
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
    .sort((a, b) => b.weight - a.weight)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/**
 * Rekomendasi perbaikan: cari pasangan (i<j) dengan penyimpangan terbesar
 * antara a_ij dan rasio bobot w_i/w_j, lalu sarankan nilai skala Saaty terdekat.
 */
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
    if (err < bestErr) {
      bestErr = err;
      best = v;
    }
  }
  return best;
}

/**
 * Analisis sensitivitas: ubah bobot satu kriteria sebesar delta% lalu
 * normalisasi ulang, bandingkan peringkat dengan kondisi awal.
 */
function sensitivity(criteria, weights, targetIndex, deltaPct) {
  const baseRanks = rank(criteria, weights);
  const baseRankOf = new Map(baseRanks.map((r) => [r.index, r.rank]));

  const sim = weights.map((w, i) =>
    i === targetIndex ? Math.max(0.01, w * (1 + deltaPct / 100)) : w
  );
  const sum = sim.reduce((a, b) => a + b, 0);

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
    .sort((a, b) => b.pct - a.pct)
    .map((r, idx) => ({ ...r, newRank: idx + 1, change: r.baseRank - (idx + 1) }));

  return { items, shifted: items.some((r) => r.change !== 0) };
}

/** Sisipkan kriteria baru (sama penting = 1) di akhir matriks. */
function addCriterionToMatrix(matrix) {
  const n = matrix.length;
  const m = matrix.map((row) => [...row, 1]);
  m.push(Array(n + 1).fill(1));
  return m;
}

function removeCriterionFromMatrix(matrix, idx) {
  return matrix
    .filter((_, i) => i !== idx)
    .map((row) => row.filter((_, j) => j !== idx));
}

/** Tukar posisi dua kriteria (baris & kolom) agar matriks tetap konsisten. */
function swapInMatrix(matrix, a, b) {
  const m = matrix.map((row) => row.slice());
  [m[a], m[b]] = [m[b], m[a]];
  for (const row of m) [row[a], row[b]] = [row[b], row[a]];
  return m;
}

module.exports = {
  MIN_CRITERIA,
  MAX_CRITERIA,
  identityMatrix,
  normalizeReciprocal,
  isValidSaaty,
  compute,
  rank,
  sensitivity,
  addCriterionToMatrix,
  removeCriterionFromMatrix,
  swapInMatrix,
  saatyScale,
  nearestSaaty,
};
