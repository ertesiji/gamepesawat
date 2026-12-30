// Deretan tombol level 0 sampai 6 di atas bar pemutar v2. Tombol angka di keyboard juga bisa.
import { makeControls as base } from '../v2/controls.js';
import { LEVELS } from './script.js';
import css from './style.css';

document.head.appendChild(document.createElement('style')).textContent = css; document.title = 'Jet v2: cek kualitas grafis';
export function makeControls(player, voice, grade) {
  const bar = base(player, voice), row = document.createElement('div'); row.id = 'levels'; row.role = 'group'; row.ariaLabel = 'Level grafis';
  row.innerHTML = '<span>Level</span>' + LEVELS.map((l, n) => `<button type="button" title="${l.name} (tombol ${n})" aria-label="Level ${n}: ${l.name}">${n}</button>`).join(''); document.getElementById('bar').before(row);
  const btn = [...row.querySelectorAll('button')], paint = () => btn.forEach((b, n) => b.setAttribute('aria-pressed', n === grade.level));
  btn.forEach((b, n) => { b.onclick = (e) => { if (e.detail) b.blur(); grade.set(n); }; }); // after a mouse click, space goes back to play/pause
  addEventListener('keydown', (e) => { const m = e.code.match(/^(?:Digit|Numpad)([0-9])$/); if (m && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) grade.set(+m[1]); });
  grade.onChange(paint); paint();
  return { ...bar, owns: (e) => bar.owns(e) || (e.code === 'Space' && !!e.target.closest?.('#levels button')) };
}
