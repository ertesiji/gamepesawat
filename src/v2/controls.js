// Bar kontrol di bawah video: putar/jeda, garis durasi yang bisa digeser, waktu, dan suara.
import { WALL, wall, unwall } from '../clock.js';
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PLAY = svg('<path class="s" d="M7 4.5v15l12.5-7.5z"/>'), PAUSE = svg('<path class="s" d="M6 4.5h4v15H6zM14 4.5h4v15h-4z"/>'), SPK = '<path class="s" d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>';
const ON = svg(SPK + '<path d="M15.5 9a4 4 0 0 1 0 6M18.3 6.2a8 8 0 0 1 0 11.6"/>'), OFF = svg(SPK + '<path d="M16 9.5l5 5M21 9.5l-5 5"/>');
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function makeControls(player, voice) {
  const bar = document.getElementById('bar');
  bar.innerHTML = `<button id="play" type="button"></button><input id="seek" type="range" min="0" max="${(WALL - 0.02).toFixed(2)}" step="0.01" value="0" aria-label="Durasi video"><span id="time"></span><button id="snd" type="button"></button>`;
  const [play, seek, time, snd] = bar.children, total = mmss(WALL); let held = false, resume = false, shown = null, txt = '', broken = false;
  const paint = () => {
    if (shown !== player.playing) { shown = player.playing; const on = shown || (held && resume); play.innerHTML = on ? PAUSE : PLAY; play.ariaLabel = play.title = on ? 'Jeda (spasi)' : 'Putar (spasi)'; }
    snd.innerHTML = voice.on ? ON : OFF + `<span>${broken ? 'Suara tidak tersedia' : 'Nyalakan suara'}</span>`; snd.ariaLabel = snd.title = voice.on ? 'Matikan suara (M)' : 'Nyalakan suara (M)'; snd.disabled = broken;
  };
  const toggle = () => { player.play(!player.playing); paint(); };
  const sound = async () => { if (voice.on) voice.disable(); else { try { await voice.enable(); } catch (e) { broken = true; console.warn(e); } } paint(); };
  const release = () => { if (!held) return; held = false; if (resume) player.play(true); shown = null; paint(); };
  play.onclick = toggle; snd.onclick = sound;
  seek.addEventListener('pointerdown', () => { held = true; resume = player.playing; if (resume) player.play(false); });
  seek.addEventListener('input', () => player.seek(unwall(+seek.value)));
  for (const ev of ['pointerup', 'pointercancel', 'change', 'blur']) seek.addEventListener(ev, release);
  seek.addEventListener('keydown', (e) => { if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault(); }); // the page-wide arrow keys do the stepping
  paint();
  return {
    toggle, sound, owns: (e) => e.code === 'Space' && e.target.closest?.('#bar button'), // the focused button already reacts to space
    update(t) { const w = wall(t), s = `${mmss(w)} / ${total}`; if (!held) seek.value = w; seek.style.setProperty('--p', `${((held ? +seek.value : w) / WALL) * 100}%`); if (s !== txt) { time.textContent = txt = s; seek.setAttribute('aria-valuetext', s); } if (shown !== player.playing && !held) paint(); },
  };
}
