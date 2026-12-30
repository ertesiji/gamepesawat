// Speedometer dan bidikan dari v2, ditambah nama level. Penjelasan dan contoh prompt muncul sebentar setelah level diganti, lalu hilang supaya mata kembali ke jet.
import { makeOverlay as base } from '../v2/overlay.js';
import { LEVELS } from './script.js';
import { clamp, smooth } from '../noise.js';

const HOLD = 7; // detik
export function makeOverlay(root, grade) {
  const ui = base(root), cap = root.querySelector('.cap'), card = root.querySelector('.card'), on = card.querySelector('.on'), off = card.querySelector('.off'), send = card.querySelector('.send');
  const box = document.createElement('div'); box.className = 'c'; box.innerHTML = '<div class="step"></div><div class="head"></div><div class="sub"></div>'; box.setAttribute('aria-live', 'polite'); cap.appendChild(box); const [step, head, sub] = box.children;
  const fill = () => { const l = LEVELS[grade.level]; step.textContent = 'Level ' + grade.level; head.textContent = l.name; sub.replaceChildren(...l.say.split('|').map((s) => { const d = document.createElement('div'); d.className = 'ln'; d.textContent = s; return d; })); };
  let t0 = performance.now(), ask = false, raf = 0;
  function paint() {
    const s = (performance.now() - t0) / 1000, out = 1 - smooth(HOLD - 0.4, HOLD, s), msg = LEVELS[grade.level].prompt; box.style.opacity = ask ? smooth(0.05, 0.3, s) : 1; sub.style.opacity = out;
    const q = ask ? smooth(0.7, 1, s) * out : 0, n = clamp(Math.floor((s - 1.05) * 34), 0, msg.length); card.style.display = q > 0 ? '' : 'none';
    if (q > 0) { on.textContent = msg.slice(0, n); off.textContent = msg.slice(n); card.classList.toggle('typing', n < msg.length); send.classList.toggle('go', n >= msg.length); card.style.opacity = q; card.style.translate = `0 ${(1 - q) * 3}cqw`; }
    raf = s < HOLD ? requestAnimationFrame(paint) : 0;
  }
  grade.onChange(() => { ask = true; t0 = performance.now(); fill(); cancelAnimationFrame(raf); paint(); });
  fill(); paint();
  return { update(t, spd, st, r) { const shown = card.style.display; ui.update(t, spd, st, r); card.style.display = shown; } }; // v2 hides the card outside its own story
}
