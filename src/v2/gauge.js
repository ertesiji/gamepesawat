// Speedometer kecil: satu garis lengkung, ujung jarum, dan angka. Sengaja sederhana supaya mata tetap ke jet.
import { T } from '../flight.js';

const MAX = 1000, RED = 900; // skala penuh dan awal garis merah, km/jam
const deg = (v) => 150 + (v / MAX) * 240, xy = (r, a) => [r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180)].map((n) => n.toFixed(2)).join(' ');
const arc = (r, a, b) => `M${xy(r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${xy(r, b)}`;

export function makeGauge(root) {
  root.innerHTML = `<svg viewBox="-50 -50 100 100"><path class="track" d="${arc(45, 150, 390)}"/><path class="zone" d="${arc(45, deg(RED), 390)}"/><path class="fill" pathLength="1" d="${arc(45, 150, 390)}"/><path class="needle" d="M35 0H49"/><text class="v" x="-18.2 0 18.2" y="9"></text><text class="u" y="25">km/jam</text></svg>`;
  const q = (s) => root.querySelector(s), num = q('.v'), needle = q('.needle'), fill = q('.fill'); let a = '';
  return (t, spd) => {
    const v = spd + 1.6 * Math.sin((t / T) * Math.PI * 2 * 701), s = String(Math.round(spd)); if (s !== a) num.textContent = a = s; // tiny tremble, whole cycles per loop; every digit has its own slot because Poppins' 1 is narrow
    needle.setAttribute('transform', `rotate(${deg(v).toFixed(2)})`); fill.setAttribute('stroke-dasharray', `${(v / MAX).toFixed(4)} 2`); root.classList.toggle('hot', spd >= RED);
  };
}
