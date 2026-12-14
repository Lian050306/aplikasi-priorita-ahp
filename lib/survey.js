'use strict';

// Lima pilihan jawaban Bagian G (nilai untuk Pilihan A terhadap Pilihan B)
const PAIR_CHOICES = [5, 3, 1, 1 / 3, 1 / 5];

// Kunci pasangan kriteria memakai id kriteria (stabil walau urutan/jumlah kriteria berubah)
function pairKey(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

function pairsOf(criteria) {
  const out = [];
  for (let i = 0; i < criteria.length; i++) {
    for (let j = i + 1; j < criteria.length; j++) {
      out.push({
        i,
        j,
        key: pairKey(criteria[i].id, criteria[j].id),
        aId: criteria[i].id,
        bId: criteria[j].id,
        aCode: `K${i + 1}`,
        bCode: `K${j + 1}`,
        aName: criteria[i].name,
        bName: criteria[j].name,
      });
    }
  }
  return out;
}

function allQuestions(survey) {
  return survey.sections.flatMap((s) => s.questions.map((q) => ({ ...q, sectionId: s.id, type: s.type, sectionTitle: s.title })));
}

/** Periksa jawaban satu responden. Semua pertanyaan dan semua pasangan wajib dijawab. */
function validateResponse(survey, criteria, body) {
  const answers = {};
  const pairs = {};
  const src = body.answers && typeof body.answers === 'object' ? body.answers : {};
  const srcPairs = body.pairs && typeof body.pairs === 'object' ? body.pairs : {};

  for (const q of allQuestions(survey)) {
    const v = src[q.id];
    if (q.type === 'likert') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 5) return { error: `Pernyataan nomor ${q.no} (${q.sectionTitle.split(':')[0].trim()}) belum dijawab.` };
      answers[q.id] = n;
    } else {
      if (!q.options.includes(v)) return { error: `Pertanyaan "${q.text}" belum dijawab.` };
      answers[q.id] = v;
    }
  }
  for (const p of pairsOf(criteria)) {
    const v = Number(srcPairs[p.key]);
    const choice = PAIR_CHOICES.find((c) => Math.abs(c - v) < 1e-6);
    if (choice === undefined) return { error: `Perbandingan ${p.aCode} vs ${p.bCode} belum dijawab.` };
    pairs[p.key] = { a: p.aId, v: choice }; // nilai kriteria a terhadap pasangannya
  }
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
  return { name, answers, pairs };
}

/** Nilai satu jawaban dilihat dari kriteria aId (mendukung data lama berbentuk 's' / id pilihan). */
function answerValue(x, aId) {
  if (x && typeof x === 'object') return x.a === aId ? x.v : 1 / x.v;
  if (x === 's') return 1;
  return x === String(aId) ? 3 : 1 / 3;
}

/** Rata-rata geometrik (cara baku menggabungkan penilaian banyak responden pada AHP). */
function geometricMean(values) {
  if (!values.length) return 1;
  return Math.exp(values.reduce((a, v) => a + Math.log(v), 0) / values.length);
}

function tally(survey, criteria, responses) {
  const pairs = pairsOf(criteria).map((p) => {
    const vals = responses.filter((r) => r.pairs[p.key] !== undefined).map((r) => answerValue(r.pairs[p.key], p.aId));
    return { ...p, count: vals.length, value: geometricMean(vals) };
  });

  const questions = allQuestions(survey).map((q) => {
    const vals = responses.map((r) => r.answers[q.id]).filter((v) => v !== undefined);
    if (q.type === 'likert') {
      const dist = [1, 2, 3, 4, 5].map((n) => vals.filter((v) => v === n).length);
      const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      return { id: q.id, no: q.no, text: q.text, sectionId: q.sectionId, type: q.type, count: vals.length, mean, dist };
    }
    const dist = q.options.map((o) => vals.filter((v) => v === o).length);
    return { id: q.id, no: q.no, text: q.text, sectionId: q.sectionId, type: q.type, count: vals.length, options: q.options, dist };
  });

  return { respondents: responses.length, pairs, questions };
}

module.exports = { pairKey, pairsOf, validateResponse, geometricMean, tally };