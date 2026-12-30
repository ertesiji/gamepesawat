// On-screen text and marks for the game: score, armour, flares, warnings, target marks, start / pause / end screens.
import { TEXT, GAME } from './script.js';
import { clamp } from '../noise.js';
import { makeGauge } from '../v2/gauge.js';

const key = (s, label) => `<kbd${label ? ` aria-label="${label}"` : ''}>${s}</kbd>`, arrow = (r, label) => key(`<svg viewBox="0 0 24 24" style="rotate:${r}deg"><path d="M12 19V5M6 11l6-6 6 6"/></svg>`, label);
const num = (n) => Math.round(n).toLocaleString('id-ID');
export function makeHud(root, act) {
  const el = (c, p = root, html = '') => { const e = document.createElement('div'); e.className = c; e.innerHTML = html; p.appendChild(e); return e; };
  const red = el('red'), marks = el('marks'), hud = el('play'); el('shade', hud);
  const top = el('top', hud, `<div class="wave"></div><div class="score">0</div>`), gaugeBox = el('hud', hud), kit = el('kit', hud, `<div class="row"><span>${TEXT.armor}</span><div class="armor"><i></i></div></div><div class="row"><span>${TEXT.flare} ${key('F')}</span><div class="pips">${'<i><b></b></i>'.repeat(GAME.flares)}</div></div>`), msg = el('msg', hud);
  const weaponNames = ['KANON','MITRALIUR','MERIAM BERAT','RUDAL KENDALI','ROKET CEPAT'];
  const weaponIcons = [
    '<svg viewBox="0 0 24 24"><path d="M3 12h18M7 8h10M7 16h10M12 5v14"/></svg>',
    '<svg viewBox="0 0 24 24"><path d="M3 10h13l4 2-4 2H3zM8 10V7h5v3M8 14v3h5v-3M20 12h2"/></svg>',
    '<svg viewBox="0 0 24 24"><path d="M2 10h14l6 2-6 2H2zM5 10V7h8v3M5 14v3h8v-3"/></svg>',
    '<svg viewBox="0 0 24 24"><path d="M12 2 16 8v9l-4 5-4-5V8zM8 11 3 15v3l5-2M16 11l5 4v3l-5-2M10 8h4"/></svg>',
    '<svg viewBox="0 0 24 24"><path d="M12 2 15 8v9l-3 5-3-5V8zM9 11 5 14v4l4-2M15 11l4 3v4l-4-2M10 8h4"/></svg>'
  ];
  const weaponBadge = kit.querySelector('.weapon-indicator'); const wave = top.children[0], score = top.children[1], armor = kit.querySelector('.armor i'), pips = [...kit.querySelectorAll('.pips b')], gauge = makeGauge(gaugeBox);
  const screen = el('screen'), q = (c, h) => `<div class="${c}">${h}</div>`, lines = (t) => t.split('|').map((l) => `<div>${l}</div>`).join('');
  const button = (label, k) => `<button type="button" class="go">${label}${key(k)}</button>`;
  const SCREENS = {
    start: () => q('title', lines(TEXT.title)) + `<div class="how"><div class="pad">${arrow(0, 'atas')}<div>${arrow(-90, 'kiri')}${arrow(180, 'bawah')}${arrow(90, 'kanan')}</div></div><p>${TEXT.keysMove}</p><div class="pad">${key('F')}</div><p>${TEXT.keysFlare}</p></div>` + q('note', TEXT.keysFire) + button(TEXT.start, 'Enter'),
    pause: () => q('title', TEXT.paused) + button(TEXT.resume, 'Spasi'),
    over: (s) => q('title', TEXT.over) + q('total', num(s.score)) + q('note', s.record ? `<span class="yel">${TEXT.record}</span>` : `${TEXT.best} ${num(s.best)}`) + `<div class="stats">${[s.kills.jet, s.kills.tank, s.dodged].map((n, i) => `<div><b>${n}</b>${TEXT.stats[i]}</div>`).join('')}</div>` + button(TEXT.again, 'Enter'),
  };
  // one line of text at a time; a warning beats a compliment
  let until = 0, rank = 0, html = '', shown = 0, lastFlares = -1;
  const tell = (h, cls, sec, r, t) => { if (r < rank && t < until) return; until = t + sec; rank = r; if (html !== h) { msg.innerHTML = html = h; msg.className = 'msg ' + cls; msg.getAnimations().forEach((a) => a.cancel()); msg.animate([{ opacity: 0, translate: '0 1.5cqw' }, { opacity: 1, translate: '0 0' }], { duration: 140, easing: 'ease-out' }); } };
  const mk = (cls, n, h) => Array.from({ length: n }, () => { const e = el(cls, marks, h); e.hidden = true; return e; });
  const RET = '<svg viewBox="-50 -50 100 100"><circle r="46" class="bg"/><circle r="46" class="arc" pathLength="1" transform="rotate(-90)"/><path d="M-26-14V-26H-14M14-26H26V-14M26 14V26H14M-14 26H-26V14"/></svg>';
  const ret = mk('ret', 1, RET)[0], arc = ret.querySelector('.arc'), foes = mk('foe', 14, '<svg viewBox="-10 -10 20 20"><path d="M-7-3V-7H-3M3-7H7V-3M7 3V7H3M-3 7H-7V3"/></svg>'), hot = mk('inc', 6, '<svg viewBox="-20 -20 40 40"><path class="t" d="M0-15 15 0 0 15-15 0Z"/></svg><span></span>');
  const put = (e, p, size) => { e.hidden = false; e.style.left = p.x * 100 + '%'; e.style.top = p.y * 100 + '%'; if (size) e.style.width = e.style.height = size + 'cqw'; };
  root.addEventListener('click', (e) => { if (e.target.closest('.go')) act(); });
  return {
    screen(name, data) { screen.innerHTML = name ? SCREENS[name](data) : ''; screen.className = 'screen' + (name ? ' on ' + name : ''); root.classList.toggle('menu', !!name); if (name) screen.querySelector('.go').focus({ preventScroll: true }); },
    handle(e, S) {
      const t = S.t; if (e.k === 'wave') { wave.textContent = `${TEXT.wave} ${e.n}`; tell(`${TEXT.wave} ${e.n}`, '', 1.7, 1, t); }
      if (e.k === 'near') tell(TEXT.dodge, 'yel', 0.9, 2, t); if (e.k === 'decoy') tell(TEXT.decoy, 'yel', 1.1, 2, t); if (e.k === 'bridge') tell(`${TEXT.bridge} <b>+${GAME.score.bridge}</b>`, 'yel', 1.6, 2, t); if (e.k === 'clear') tell(`${TEXT.clear} <b>+${GAME.score.wave}</b>`, 'yel', 2, 1, t); if (e.k === 'empty') tell(TEXT.refill, '', 0.8, 2, t);
      if (e.k === 'hit') { red.getAnimations().forEach((a) => a.cancel()); red.animate([{ opacity: e.n > 10 ? 1 : 0.45 }, { opacity: 0 }], { duration: e.n > 10 ? 650 : 260, easing: 'ease-out' }); armor.parentNode.classList.add('ow'); setTimeout(() => armor.parentNode.classList.remove('ow'), 260); }
      if (e.k === 'kill') { const f = el('plus', marks, `+${e.n}`), p = S.see(e.p); if (p) { put(f, p); f.animate([{ opacity: 1, translate: '-50% -50%' }, { opacity: 0, translate: '-50% -260%' }], { duration: 900, easing: 'ease-out' }).onfinish = () => f.remove(); } else f.remove(); }
    },
    update(S) {
      const t = S.t, on = S.mode === 'play'; root.classList.toggle('flying', on); const activeWeapon = (S.weaponMode || 1) - 1;
      if (weaponBadge.dataset.mode !== String(activeWeapon)) { weaponBadge.innerHTML = weaponIcons[activeWeapon]; weaponBadge.dataset.mode = String(activeWeapon); weaponBadge.title = 'Senjata aktif: ' + weaponNames[activeWeapon]; } if (!on) { ret.hidden = true; for (const e of [...foes, ...hot]) e.hidden = true; if (t > until) { msg.innerHTML = html = ''; rank = 0; } red.style.setProperty('--a', 0); return; }
      const th = S.threat; if (th && th.eta < 2.3) tell(S.flares ? `${TEXT.missile} ${TEXT.useFlare} ${key('F')}` : TEXT.noFlare, 'bad', 0.12, 3, t); else if (S.low > 0.55) tell(TEXT.pull, 'bad', 0.25, 3, t); if (t > until && html) { msg.innerHTML = html = ''; rank = 0; }
      if (shown !== S.score) { const d = S.score - shown; shown = Math.abs(d) < 3 ? S.score : shown + d * 0.18; score.textContent = num(shown); }
      armor.style.scale = `${clamp(S.hp / GAME.hp)} 1`; armor.parentNode.classList.toggle('bad', S.hp <= 34); pips.forEach((p, i) => { p.style.scale = `${i < S.flares ? 1 : i === S.flares ? S.refill : 0} 1`; p.classList.toggle('full', i < S.flares); }); if (S.flares < lastFlares) kit.querySelector('.pips').animate([{ scale: '1.08' }, { scale: '1' }], 180); lastFlares = S.flares;
      gauge(t, Math.hypot(S.v.x, S.v.y, S.v.z) * 3.6); red.style.setProperty('--a', S.danger > 0.35 ? (S.danger - 0.35) * 0.9 * (0.7 + 0.3 * Math.sin(t * 22)) : 0);
      const T = S.target, p = T && S.see(T.p); if (p && p.x > -0.05 && p.x < 1.05) { put(ret, p, clamp(2900 / T.p.distanceTo(S.p), 10.5, 19)); ret.classList.toggle('lock', S.lockK === 1); arc.style.strokeDasharray = `${S.lockK} 1`; } else ret.hidden = true;
      let i = 0; for (const o of [...S.drones, ...S.tanks]) { if (o === T || o.dead || i >= foes.length) continue; const d = S.p.z - o.p.z; if (d < 60 || d > (o.kind === 'tank' ? 1100 : 1700)) continue; const v = S.see(o.p); if (v && v.x > 0 && v.x < 1 && v.y > 0 && v.y < 1) put(foes[i++], v, clamp(1900 / d, 3, 6)); } while (i < foes.length) foes[i++].hidden = true;
      i = 0; for (const m of S.missiles) { if (m.own || m.lost || m.decoy || i >= hot.length) continue; const v = S.see(m.p); if (!v) continue; const e = hot[i++]; put(e, { x: clamp(v.x, 0.09, 0.91), y: clamp(v.y, 0.05, 0.93) }, 7); e.lastChild.textContent = Math.round(m.p.distanceTo(S.p) / 10) * 10 + ' m'; } while (i < hot.length) hot[i++].hidden = true;
    },
    fresh() { shown = 0; score.textContent = '0'; html = msg.innerHTML = ''; rank = until = 0; lastFlares = -1; },
  };
}
