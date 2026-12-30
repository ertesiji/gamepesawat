// V2 quality check: adegan v2, tapi penonton sendiri yang memilih level grafisnya (tombol 0 sampai 6).
// Tidak ada cerita, narasi, atau pergantian level otomatis. Nama teknik dan prompt diambil dari v2 supaya selalu sama.
// Setelah mengubah, jalankan: node build.mjs v2-quality-check
export * from '../v2/script.js';
import { CAPTIONS as STORY, SITES as V2_SITES } from '../v2/script.js';
export const WIPES = [], CAPTIONS = [];

// Di v2 tiap level cuma tampil sebentar. Di sini semua level tampil dari awal sampai akhir, jadi dua hal ini perlu disesuaikan:
export const HIGH = [26.8, 37.2, 290]; // detik mulai, detik selesai, meter: awannya naik di sini, kalau tidak jet terbang 8 detik di dalam kabut
export const SITES = V2_SITES.map((s) => ({ ...s, toy: true, mesa: s.y > 20 })); // tank di tebing juga ada di level 0, di atas bukit mainan

export const START = 6; // level saat halaman dibuka
const SAY = ['Gunung sama hutannya|dihitung pakai rumus.', 'Kita atur mana yang kasar,|mana yang mengilap.', 'Langitnya punya gradasi,|gunung yang jauh memudar.', 'Awannya punya isi, bukan|gambar yang ditempel.', 'Asap sama apinya itu|ribuan titik kecil.', 'Yang dekat jadi buram,|yang jauh tetap jelas.'];
export const LEVELS = [
  { name: 'Versi mainan', say: 'Masih kotak sama kerucut,|warnanya juga polos.', prompt: 'Bikin game jet.' },
  ...STORY.filter((c) => c.step).map((c, i) => ({ name: c.head, say: SAY[i], prompt: c.prompt })),
];
