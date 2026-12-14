'use strict';

// Pertanyaan kuesioner bawaan (revisi: "Kuesioner Kriteria Pemilihan Minuman Sehat Berdasarkan
// Kesadaran Gizi"). Bagian G (perbandingan berpasangan) dibuat otomatis dari daftar kriteria
// studi kasus, jadi tidak ada di sini.

const SURVEY_VERSION = 2;
const LIKERT_LABELS = ['Sangat Tidak Setuju', 'Tidak Setuju', 'Netral', 'Setuju', 'Sangat Setuju'];

// Lima indikator Bagian G.1 (dipakai sebagai kriteria bawaan studi kasus pertama)
const DEFAULT_CRITERIA = [
  ['Pemahaman informasi gizi', 'Kemampuan memahami informasi nilai gizi yang tercantum pada kemasan minuman.'],
  ['Perhatian terhadap kandungan gula', 'Perhatian terhadap jumlah gula dan upaya memilih minuman dengan kandungan gula lebih rendah.'],
  ['Pertimbangan dampak kesehatan', 'Pertimbangan mengenai dampak konsumsi minuman terhadap kesehatan sebelum melakukan pembelian.'],
  ['Keamanan dan legalitas produk', 'Perhatian terhadap komposisi bahan, sertifikasi halal, izin edar BPOM, dan tanggal kedaluwarsa.'],
  ['Atribut produk', 'Pertimbangan terhadap harga, rasa, varian, dan reputasi merek dalam memilih minuman.'],
];

// Nama kriteria bawaan versi sebelumnya (untuk migrasi otomatis ke nama baru di atas)
const OLD_CRITERIA_NAMES = ['Informasi Nilai Gizi', 'Perhatian Kandungan Gula', 'Pertimbangan Kesehatan', 'Keamanan & Legalitas', 'Atribut Produk'];

// Bagian bertipe skala 1-5. items: [subkriteria, pernyataan]; nomor pernyataan berlanjut antar bagian.
function likert(id, title, desc, start, items) {
  return {
    id,
    title,
    desc,
    type: 'likert',
    note: 'Skala: 1 = Sangat Tidak Setuju, 2 = Tidak Setuju, 3 = Netral, 4 = Setuju, 5 = Sangat Setuju',
    questions: items.map(([sub, text], i) => ({ id: `q${start + i}`, no: start + i, sub, text })),
  };
}

function defaultSurvey() {
  return {
    version: SURVEY_VERSION,
    likertLabels: LIKERT_LABELS,
    sections: [
      {
        id: 'A',
        title: 'BAGIAN A : Identitas Responden',
        type: 'choice',
        questions: [
          { id: 'i1', no: 1, text: 'Jenis Kelamin', options: ['Laki-laki', 'Perempuan'] },
          { id: 'i2', no: 2, text: 'Usia', options: ['< 18 tahun', '18–24 tahun', '25–34 tahun', '35–44 tahun', '≥ 45 tahun'] },
          { id: 'i3', no: 3, text: 'Frekuensi konsumsi minuman kemasan', options: ['Setiap hari', '3–5 kali/minggu', '1–2 kali/minggu', 'Jarang'] },
        ],
      },
      likert('B', 'BAGIAN B. KRITERIA 1: MEMPERHATIKAN INFORMASI NILAI GIZI PADA LABEL (NUTRITION FACTS)',
        'Kriteria ini mengukur perhatian dan pemahaman responden terhadap informasi nilai gizi yang tercantum pada kemasan minuman serta penggunaannya dalam menentukan pilihan.', 1, [
          ['Sub-Kriteria 1.1: Pemahaman dan Kebiasaan Membaca Label', 'Saya merasa bahwa informasi gizi pada kemasan minuman penting untuk diperhatikan'],
          ['Sub-Kriteria 1.1: Pemahaman dan Kebiasaan Membaca Label', 'Saya memahami arti angka-angka yang tercantum pada label informasi gizi'],
          ['Sub-Kriteria 1.1: Pemahaman dan Kebiasaan Membaca Label', 'Saya membaca label informasi gizi sebelum membeli minuman kemasan.'],
          ['Sub-Kriteria 1.2: Perhatian terhadap Kandungan Gula', 'Saya memeriksa jumlah kandungan gula yang tercantum pada label.'],
          ['Sub-Kriteria 1.2: Perhatian terhadap Kandungan Gula', 'Saya berusaha memilih minuman dengan kandungan gula yang lebih rendah.'],
          ['Sub-Kriteria 1.3: Perhatian terhadap Kandungan Kalori', 'Saya memperhatikan jumlah kalori pada minuman kemasan.'],
          ['Sub-Kriteria 1.4: Perhatian terhadap Kandungan Natrium/Garam (Sodium)', 'Saya memeriksa kandungan natrium/garam pada label minuman.'],
          ['Sub-Kriteria 1.5: Perhatian terhadap Kandungan Lemak Jenuh dan Lemak Trans', 'Saya memeriksa kandungan lemak jenuh pada label minuman.'],
        ]),
      likert('C', 'BAGIAN C. KRITERIA 2: KEAMANAN DAN LEGALITAS PRODUK (PRODUCT SAFETY)',
        'Kriteria ini mengukur perhatian responden terhadap keamanan bahan, sertifikasi, dan legalitas produk minuman sebelum melakukan pembelian.', 9, [
          ['Sub-Kriteria 2.1: Perhatian terhadap Komposisi Bahan (Ingredients List)', 'Saya membaca daftar komposisi bahan yang tercantum pada kemasan minuman.'],
          ['Sub-Kriteria 2.2: Perhatian terhadap Sertifikasi Halal', 'Saya memeriksa logo halal pada kemasan minuman sebelum membeli.'],
          ['Sub-Kriteria 2.3: Perhatian terhadap Izin Edar BPOM', 'Saya memeriksa izin edar BPOM pada kemasan minuman.'],
          ['Sub-Kriteria 2.4: Perhatian terhadap Tanggal Kedaluwarsa (Expiry Date)', 'Saya memeriksa tanggal kedaluwarsa sebelum membeli minuman.'],
        ]),
      likert('D', 'BAGIAN D. KRITERIA 3: KESADARAN DAN PERTIMBANGAN KESEHATAN (HEALTH AWARENESS BENEFIT)',
        'Kriteria ini mengukur kesadaran responden terhadap dampak kesehatan serta pengaruh klaim kesehatan dan kebutuhan kondisi tubuh dalam menentukan pilihan minuman.', 13, [
          ['Sub-Kriteria 3.1: Pertimbangan Dampak Kesehatan', 'Saya mempertimbangkan dampak kesehatan sebelum membeli minuman kemasan.'],
          ['Sub-Kriteria 3.2: Pengaruh Klaim Rendah Gula (Low Sugar)', 'Klaim "Rendah Gula" pada kemasan memengaruhi keputusan saya dalam membeli minuman.'],
          ['Sub-Kriteria 3.3: Pengaruh Klaim Tanpa Gula Tambahan (No Added Sugar)', 'Klaim "Tanpa Gula Tambahan" pada kemasan memengaruhi keputusan saya dalam membeli minuman.'],
          ['Sub-Kriteria 3.4: Pertimbangan Kondisi Kesehatan Pribadi', 'Saya memilih minuman berdasarkan kondisi kesehatan saya (misalnya diabetes atau maag).'],
          ['Sub-Kriteria 3.5: Kesesuaian Produk dengan Kebutuhan Kesehatan', 'Label informasi gizi membantu saya menilai kesesuaian produk dengan kebutuhan kesehatan.'],
        ]),
      likert('E', 'BAGIAN E. KRITERIA 4: ATRIBUT PRODUK DAN FAKTOR PEMASARAN (PRODUCT ATTRIBUTES & MARKETING)',
        'Kriteria ini mengukur pengaruh faktor produk dan pemasaran, seperti harga, merek, rasa, serta ketersediaan terhadap keputusan responden dalam memilih minuman.', 18, [
          ['Sub-Kriteria 4.1: Perbandingan Produk', 'Saya membandingkan beberapa produk sebelum memutuskan untuk membeli minuman.'],
          ['Sub-Kriteria 4.2: Pertimbangan Harga Produk', 'Saya mempertimbangkan harga sebelum membeli minuman kemasan.'],
          ['Sub-Kriteria 4.3: Reputasi Merek (Brand Reputation)', 'Reputasi merek menjadi salah satu faktor yang memengaruhi pilihan saya.'],
          ['Sub-Kriteria 4.4: Rasa dan Varian Produk', 'Saya memilih minuman sehat karena rasa dan variannya sesuai selera.'],
          ['Sub-Kriteria 4.5: Kemudahan Akses dan Ketersediaan Produk', 'Saya membeli minuman sehat karena mudah ditemukan di toko terdekat.'],
        ]),
      likert('F', 'BAGIAN F : Kebiasaan Membaca Label',
        'Kriteria ini mengukur kebiasaan responden dalam membandingkan dan memanfaatkan informasi nilai gizi pada kemasan sebagai dasar pertimbangan dalam memilih produk minuman.', 23, [
          ['Sub-Kriteria 5.1: Perbandingan Informasi Gizi Antarproduk', 'Saya membandingkan informasi gizi dari beberapa produk sebelum menentukan pilihan.'],
          ['Sub-Kriteria 5.2: Pemanfaatan Informasi Gizi dalam Pengambilan Keputusan', 'Informasi gizi pada kemasan menjadi salah satu dasar pertimbangan saya dalam memilih minuman.'],
        ]),
    ],
  };
}

module.exports = { defaultSurvey, DEFAULT_CRITERIA, OLD_CRITERIA_NAMES, SURVEY_VERSION };