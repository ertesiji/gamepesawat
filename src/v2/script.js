// V2: naskah santai ala presenter Angga, dibacakan suara "angga indo v2". Satu loop = 66 detik (tayang ±68 detik karena ada gerak lambat).
// Yang paling sering diubah ada di CAPTIONS. Suara membaca teks yang sama persis.
// Setelah mengubah waktunya, jalankan: npm run sound:quality-check (butuh ffmpeg).
export const T = 66, L = 14704;
// ruas sungai tambahan setelah jembatan (meter): mulai, panjang, tambahan. Sungai sebelum dan sesudahnya tetap sama.
export const GAP = { at: 10260, len: 2700, add: 2304 };
export const RIVER = [[320, 2, 0], [90, 5, 1], [35, 9, 2]], WIDTH = [[45, 3, 0.7], [22, 9, 4]], CLIFF = [5, 12, 3, 9];

export const GLINT = [0.16, 0.34]; // sun on the water: strength and ceiling
export const AUTO_FALLS = true;

// Cat jet: warna biru royal (blue = versi PBR, plain = versi polos, toy = versi mainan) dan tulisan di sayap + ekor
export const JET = { blue: '#0052ee', plain: '#2458ea', toy: '#1f55e8', name: 'BWA' };

// Tank di pinggir jalur: t = detik saat jet lewat, side = 1 kanan / -1 kiri, e = meter dari tepi air, y = tinggi tanah, r = radius lahan
// tanks: [geser x, geser z, arah hadap (radian), kecepatan m/dtk]
const F = Math.PI;
export const SITES = [
  { t: 8.5, side: 1, e: 40, y: 6, r: 56, clear: 170, tanks: [[-6, 0, F - 0.6, 3]] }, // tank mainan yang pertama meledak
  { t: 19.0, side: 1, e: 32, y: 6, r: 52, clear: 130, tanks: [[-14, 22, F - 0.75], [12, -10, F - 0.5]] },
  { t: 21.7, side: 1, e: 95, y: 104, r: 56, clear: 110, tanks: [[-16, 22, F - 0.7], [14, -8, F - 0.5]] },
  { t: 41.2, side: 1, e: 100, y: 185, r: 66, clear: 95, toy: false, tanks: [[-14, 38, F - 0.6, 3.5], [16, 2, F - 0.9, 3], [-12, -36, F - 0.5, 3.5]] }, // tebing gunung
  { t: 46.7, side: 1, e: 40, y: 6, r: 62, clear: 210, tanks: [[-16, 40, F - 0.65, 3.5], [12, 4, F - 0.9, 3], [-14, -34, F - 0.55, 3.5]] },               // tepi sungai
  { t: 60.3, side: 1, e: 42, y: 6, r: 52, tanks: [[-14, 20, F - 0.65], [14, -12, F - 0.5]] },
  { t: 64.6, side: -1, e: 42, y: 6, r: 52, tanks: [[14, 18, F + 0.65], [-14, -14, F + 0.5]] },
];
// Jalur menukik: keluar dari awan → tebing gunung → turun ke sungai → lewat bawah jembatan
export const BRIDGE = 48.1;
export const DIVE = {
  from: 31.5, to: 58.4,
  altFrom: 4.4, altTo: 10.5, latFrom: 4.4, latTo: 23.9, // di sini jet sengaja meliuk mendekati tank yang parkir
  alt: [[5.2, 158], [6.1, 150], [8.1, 60], [8.8, 60], [10.2, 86], [33, 552], [36, 532], [37.7, 526], [38.2, 508], [40.5, 262], [41.2, 256], [42.4, 330], [43.1, 318], [45.8, 62], [46.9, 44], [48.2, 42], [49.6, 38], [52, 34], [53.6, 38], [55, 46], [56.6, 42], [57.8, 44]],
  lat: [[5.2, 74], [6.4, 146], [7.6, 178], [8.5, 176], [10, 60], [11.2, -10], [13, -60], [14.4, -128], [15.6, -90], [17, 20], [18.8, 125], [20.4, 142], [21.6, 90], [23, 40], [33, 500], [35.5, 400], [37, 322], [38, 306], [39, 326], [40, 308], [41.2, 252], [42.5, 276], [43.5, 266], [44.5, 204], [45.5, 142], [46.5, 134], [47.6, 80], [49, 60], [50.5, 26], [52.4, 2], [54.1, -16], [55.5, 2], [56.6, 24], [58, 70], [59.3, 116], [60.3, 96], [62, -20], [63.6, -112], [64.6, -96]],
  roll: [[33, -0.1], [35.6, -0.1], [36.6, -0.6], [37.8, -0.1], [39.4, 0.12], [40.8, -0.1], [42.2, -0.6], [43.4, -0.1], [45, 0.12], [46.4, 0.05], [47.2, -0.4], [48.6, 0], [53.2, 0.05], [54.1, -0.5], [55.1, 0.15], [56.4, 0.2], [57.4, -0.3], [58.2, 0]],
};

// v1 flight time → v2 flight time, so the same route is flown but each look stays on screen longer
const KNOTS = [[0, 0], [1.45, 3.3], [6.35, 12.5], [9.85, 18.5], [12.95, 24.1], [18.35, 32.6], [20.35, 37.6], [23.9, 43.2], [26.95, 48.9], [27, 57.9], [28.35, 59.7], [33, 66]];
export function warp(t) {
  const n = Math.floor(t / 33), x = t - n * 33; let i = 0; while (i < KNOTS.length - 2 && KNOTS[i + 1][0] <= x) i++;
  const [a, A] = KNOTS[i], [b, B] = KNOTS[i + 1]; return n * T + A + ((x - a) / (b - a)) * (B - A);
}

// [mulai, selesai, tampilan lama, tampilan baru yang masuk dari kiri]
export const WIPES = [
  [3.3, 4.7, 6, 0], [12.7, 14.1, 0, 1], [18.7, 20.1, 1, 2], [24.3, 25.7, 2, 3],
  [32.9, 34.3, 3, 4], [37.9, 39.2, 4, 5], [43.5, 44.8, 5, 6], [57.9, 58.7, 6, 0], [59.9, 61.1, 0, 6],
];

// head = judul, subs = [detik muncul, teks], prompt = kartu "Coba ketik"
// say = opsional, kalau yang diucapkan perlu beda dari teksnya
// *kata* = oranye, _kata_ = kuning, ~teks~ = diketik lalu dicoret, | = ganti baris
export const CAPTIONS = [
  { a: 0, b: 3.62, instant: true, head: 'Bikin game jet pakai|*AI* itu gampang.', subs: [[2.05, 'Yang susah, bikin|sebagus ini.']] },
  { a: 3.65, b: 6.7, head: 'Soalnya versi pertama|biasanya begini.', subs: [[5.35, 'Masih kayak mainan, kan?']] },
  { a: 6.75, b: 10.0, head: 'Terus kamu ketik|~“bikin lebih realistis.”~', subs: [[8.8, 'AI-nya malah bingung.']] },
  { a: 10.05, b: 12.6, head: 'Jadi, sebutin aja|_nama_ _tekniknya._', subs: [[11.6, 'Ada enam.']] },
  { a: 12.65, b: 18.6, step: '1/6', head: 'Procedural geometry', subs: [[14.15, 'Gunung sama hutannya|dihitung pakai rumus.'], [16.3, 'Makanya nggak ada gunung|yang bentuknya kembar.']], prompt: 'Bikin gunungnya dari noise, jangan dari bentuk kerucut.' },
  { a: 18.65, b: 24.2, step: '2/6', head: 'PBR textures', subs: [[19.55, 'Kita atur mana yang kasar,|mana yang mengilap.'], [22.6, 'Jadi batunya kayak|batu beneran.']], prompt: 'Pakai material PBR, terus kasih goresan di cat jetnya.' },
  { a: 24.25, b: 30.4, step: '3/6', head: 'Atmospheric scattering', subs: [[25.6, 'Cahaya menyebar di udara,|jadi langitnya punya gradasi.'], [28.7, 'Gunung yang jauh|ikut memudar.']], prompt: 'Hitung warna langit dari posisi mataharinya.' },
  { a: 30.45, b: 32.8, head: 'Udah cakep, kan?', subs: [[31.4, 'Tapi langitnya sepi.']] },
  { a: 32.85, b: 37.8, step: '4/6', head: 'Volumetric clouds', subs: [[34, 'Awannya punya isi, bukan|gambar yang ditempel.'], [36.1, 'Jetnya bisa sembunyi dulu,|terus nukik.']], prompt: 'Bikin awan volumetrik yang bisa dilewati jet.' },
  { a: 37.85, b: 43.4, step: '5/6', head: 'GPU particles', subs: [[39.2, 'Asap sama apinya itu|ribuan titik kecil.'], [41.3, 'Dihitung kartu grafis,|jadi tetap lancar.']], prompt: 'Ganti ledakannya jadi partikel yang dihitung GPU.' },
  { a: 43.45, b: 48.85, step: '6/6', head: 'Motion blur', subs: [[44.25, 'Yang dekat jadi buram,|yang jauh tetap jelas.'], [46.5, 'Jadi 900 kilometer per jam|kerasa ngebut.']], prompt: 'Tambah motion blur, tapi jetnya tetap tajam.' },
  { a: 48.9, b: 51.8, head: 'Nah, kalau semuanya|digabung…', subs: [[50.15, 'Coba lihat sungainya.']] },
  { a: 54.4, b: 57.8, head: 'Airnya ikut|meledak.', subs: [[55.6, 'Cipratannya juga partikel,|kayak apinya.']] },
  { a: 57.9, b: 61.2, head: 'Game-nya sama,|jetnya sama.', subs: [[59.75, 'Yang beda cuma|cara mintanya.']] },
  { a: 61.25, b: 66, big: true, head: 'Komen _JET_ ya', subs: [[62.4, 'Nanti aku kirim|prompt lengkapnya.'], [64.2, 'Well, have a great one!']], say: 'Komen kata jet, ya. Nanti aku kirim prompt lengkapnya. Well, have a great one!' },
];

// far0→far1 = meter di depan; x,y = posisi saat kena (dari jalur terbang)
// crash = jatuh ke sungai: fall = lama jatuh, far = meter di depan jet saat kena air, x = meter ke kanan, size = besar ledakan air, wet = air di lensa
export const ENEMIES = [
  { a: 63.9, kill: 67.1, far0: 330, far1: 230, x: 34, y: 30, crash: { fall: 1.05, far: 340, x: 56 } },
  { a: 8.1, kill: 11.2, far0: 280, far1: 150, x: 10, y: 14 },  // lalu satu jet
  { tank: [0, 0], a: 4.6, kill: 7.2 },                        // satu tank dulu
  { a: 13.0, kill: 17.7, far0: 330, far1: 175, x: 20, y: 22 },
  { a: 19.0, kill: 23.4, far0: 320, far1: 200, x: 26, y: 24 },
  { a: 24.6, kill: 29.5, far0: 300, far1: 220, x: -34, y: 26 },
  { a: 31.0, kill: 38.4, far0: 330, far1: 200, x: -44, y: 34 },
  { tank: [3, 0], a: 38.0, kill: 40.1 }, { tank: [3, 1], a: 38.6, kill: 40.42 }, { tank: [3, 2], a: 39.0, kill: 40.75 },
  { tank: [4, 0], a: 43.0, kill: 45.65 }, { tank: [4, 1], a: 43.6, kill: 45.95 }, { tank: [4, 2], a: 44.0, kill: 46.3 },
  { a: 47.4, kill: 50.4, far0: 340, far1: 300, x: 44, y: 44, crash: { fall: 2.1, far: 430, x: 27, wet: 0.42 } },
  { a: 57.7, kill: 60.2, far0: 280, far1: 160, x: 18, y: 26 },
  { a: 60.4, kill: 63.7, far0: 300, far1: 170, x: -28, y: 28 },
  { tank: [5, 0], a: 58.4, kill: 59.6 }, // tank mainan
  { a: 53.5, kill: 55.3, far0: 300, far1: 250, x: -40, y: 38, crash: { fall: 1.2, far: 330, x: -34, size: 0.85 } },
];
export const MISSILES = [
  { a: 65.6, hit: 67.1, target: 0, side: 1 }, { a: 5.95, hit: 7.2, target: 2, side: 1 }, { a: 10.0, hit: 11.2, target: 1, side: 1, wide: 3 }, { a: 28.2, hit: 29.5, target: 5, side: 1 },
  { a: 37.2, hit: 38.4, target: 6, side: -1 }, { a: 38.9, hit: 40.1, target: 7, side: 1 }, { a: 39.3, hit: 40.42, target: 8, side: -1 },
  { a: 44.5, hit: 45.65, target: 10, side: 1 }, { a: 44.85, hit: 45.95, target: 11, side: -1 },
  { a: 49.2, hit: 50.4, target: 13, side: 1 }, { a: 54.2, hit: 55.3, target: 17, side: -1 }, { a: 59, hit: 60.2, target: 14, side: -1 }, { a: 62.5, hit: 63.7, target: 15, side: -1 },
];
export const GUNS = [
  { a: 58.95, b: 59.5, target: 16 },
  { a: 16.9, b: 17.6, target: 3 }, { a: 22.6, b: 23.3, target: 4 }, { a: 40.0, b: 40.65, target: 9 }, { a: 45.55, b: 46.2, target: 12 }, { a: 65.2, b: 65.8, target: 0 },
  { a: 15.2, b: 15.7, from: 3 }, { a: 26.6, b: 27.2, from: 5 }, { a: 38.9, b: 39.4, from: 8 }, { a: 39.5, b: 39.9, from: 9 }, { a: 44.5, b: 45.0, from: 11 }, { a: 45.1, b: 45.5, from: 12 }, { a: 61.9, b: 62.4, from: 15 },
];
// peluru musuh yang menyapu air: far = meter di depan jet, x = meter ke kanan dari jalur
export const STRAFES = [
  { a: 49.1, b: 50.5, far0: 150, far1: 90, x0: -46, x1: -16 }, { a: 53.9, b: 55.1, far0: 170, far1: 95, x0: 44, x1: 16 },
];
// gerak lambat: [mulai, penuh, sampai, normal lagi, kecepatan]
export const SLOW = [[52.1, 52.5, 53.5, 54.1, 0.4]];
// awan di samping jalur saat 4/6: [detik lewat, meter ke kanan, meter ke atas, radius]
export const PUFFS = [
  [33.2, -160, -60, 170], [33.7, 160, -110, 150], [34.3, -130, -120, 160], [34.8, 210, 0, 180], [35.4, -190, -30, 200], [35.9, 145, -115, 145],
  [36.4, -145, -105, 150], [37.0, 200, 20, 190], [37.5, -210, 30, 190],
];
