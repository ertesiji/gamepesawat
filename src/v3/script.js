// V3: game yang bisa dimainkan. Dunia, jet, dan tampilannya sama dengan v2 (tahap 6/6), tapi jetnya kamu yang terbangkan.
// Semua angka yang mengatur rasa main ada di GAME, semua tulisan di layar ada di TEXT. Setelah mengubah, jalankan: npm run build
export * from '../v2/script.js';
import { SITES as V2_SITES } from '../v2/script.js';

export const GAME = {
  // terbang (meter dan detik)
  speed: 225, side: 124, sideAcc: 290, up: 86, down: 98, vertAcc: 240, floor: 10, ceil: 540,
  // nyawa jet
  hp: 100, missileHit: 30, bulletHit: 4, crashHit: 34, heal: 20,
  // flare (tombol F): jumlah, detik sampai satu flare terisi lagi, jarak rudal yang terkecoh
  flares: 5, flareBack: 5, flareLife: 2.6, flareReach: 1500,
  // senjata sendiri: menembak otomatis saat musuh ada di depan hidung jet
  lockCone: 10, lockRange: 950, lockJet: 620, lockTime: 0.65, reload: 1.1, gunCone: 4.2, gunRange: 560, gunDamage: 9,
  // rudal musuh: kecepatan, kelincahan (makin besar makin susah dihindari), dan jeda antar rudal di gelombang 1
  foeSpeed: 200, foeTurn: 135, foeGap: 4.2,
  score: { jet: 100, tank: 150, dodge: 50, bridge: 200, wave: 250 },
};

export const TEXT = {
  title: 'Giliran kamu|yang terbang.', keysMove: 'Naik, turun, belok', keysFlare: 'Lepas flare', keysFire: 'Arahkan ke musuh. Tembakannya otomatis.', start: 'Mulai',
  wave: 'Gelombang', armor: 'Armor', flare: 'Flare',
  missile: 'Rudal datang!', useFlare: 'Tekan', noFlare: 'Flare habis, belok tajam!', pull: 'Awas tebing!', refill: 'Flare masih diisi',
  dodge: 'Lolos!', decoy: 'Rudal terkecoh!', bridge: 'Lewat bawah jembatan!', clear: 'Gelombang beres!',
  paused: 'Dijeda', resume: 'Lanjut', over: 'Jet kamu jatuh.', best: 'Terbaik', record: 'Rekor baru!', again: 'Main lagi', stats: ['jet', 'tank', 'rudal dihindari'],
};

// Tank diam di tempat parkirnya; yang baru memakai z (meter di sepanjang sungai) langsung
const F = Math.PI, still = (s) => ({ ...s, tanks: s.tanks.map(([x, z, yaw]) => [x, z, yaw]) });
export const SITES = [
  ...V2_SITES.map(still),
  { z: -6290, side: 1, e: 62, y: 11, r: 54, clear: 150, tanks: [[-12, 18, F - 0.6], [12, -14, F - 0.8]] },
  { z: -7320, side: 1, e: 56, y: 9, r: 54, clear: 150, tanks: [[-10, 10, F - 0.6]] },
  { z: -11300, side: 1, e: 66, y: 7, r: 56, clear: 150, tanks: [[-14, 20, F - 0.6], [12, -12, F - 0.8]] },
  { z: -12880, side: -1, e: 48, y: 12, r: 52, clear: 150, tanks: [[8, 6, F + 0.6]] },
];

// jalur otomatis v2 tidak dipakai di game
export const ENEMIES = [], MISSILES = [], GUNS = [], STRAFES = [], SLOW = [], WIPES = [], CAPTIONS = [];
