// Teks v2: judul, penjelasan bergantian, dan kartu contoh prompt yang diketik.
import { CAPTIONS } from './script.js';
import { clamp, smooth } from '../noise.js';
import { makeGauge } from './gauge.js';

export function makeOverlay(root) {
  const el = (c, p = root) => { const e = document.createElement('div'); e.className = c; p.appendChild(e); return e; };
  const line = el('wipe'), ret = el('ret'); el('shade'); const hud = el('hud'), cap = el('cap'), card = el('card');
  ret.innerHTML = '<svg viewBox="-50 -50 100 100"><circle r="46" class="bg"/><circle r="46" class="arc" pathLength="1" transform="rotate(-90)"/><path d="M-26-14V-26H-14M14-26H26V-14M26 14V26H14M-14 26H-26V14"/></svg>';
  const arc = ret.querySelector('.arc');
  const gauge = makeGauge(hud);
  card.innerHTML = '<div class="lbl">Coba ketik</div><div class="msg"><span class="on"></span><span class="off"></span></div><svg class="send" viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  const on = card.querySelector('.on'), off = card.querySelector('.off'), send = card.querySelector('.send');
  const words = (box, txt, at, step, bits) => { for (const ln of txt.split('|')) { const l = el('ln', box);
    if (ln[0] === '~') { const s = document.createElement('span'); s.className = 'strike'; l.appendChild(s); [...ln.slice(1, -1)].forEach((ch) => { const q = document.createElement('i'); q.textContent = ch; s.appendChild(q); bits.push([q, at]); at += 0.034; }); bits.strike = [s, at]; continue; }
    ln.split(' ').forEach((w, i) => { const q = document.createElement('span'), m = w.match(/^([*_])(.+)\1(.*)$/); if (m) q.className = m[1] === '*' ? 'acc' : 'yel'; q.textContent = (i ? ' ' : '') + (m ? m[2] + m[3] : w); l.appendChild(q); bits.push([q, at]); at += step; }); } return at; };
  const caps = CAPTIONS.map((c) => {
    const box = el('c' + (c.big ? ' big' : ''), cap), bits = []; if (c.step) el('step', box).textContent = c.step;
    words(el('head', box), c.head, c.instant ? -1 : c.a, c.instant ? 0 : 0.07, bits);
    const subs = c.subs.map(([at, txt], i) => { const s = el('sub', box), b = []; words(s, txt, at, 0.055, b); bits.push(...b); return [s, at, c.subs[i + 1]?.[0] ?? c.b]; });
    return { c, box, bits, subs };
  });
  let cur = null;
  return {
    update(t, spd, st, r) {
      let p = null;
      for (const k of caps) {
        const show = t >= k.c.a && t < k.c.b; k.box.style.display = show ? '' : 'none'; if (!show) continue; if (k.c.prompt) p = k.c;
        for (const [q, at] of k.bits) q.style.opacity = smooth(at - 0.02, at + 0.12, t);
        for (const [s, a, b] of k.subs) s.style.display = t >= a && t < b ? '' : 'none';
        if (k.bits.strike) k.bits.strike[0].style.setProperty('--s', smooth(k.bits.strike[1] + 0.35, k.bits.strike[1] + 0.75, t));
      }
      const a0 = p ? p.a + 1.5 : 0, q = p ? smooth(a0, a0 + 0.35, t) * (1 - smooth(p.b - 0.25, p.b, t)) : 0;
      card.style.display = q > 0 ? '' : 'none';
      if (q > 0) { if (cur !== p) cur = p; const n = clamp(Math.floor((t - a0 - 0.3) * 34), 0, p.prompt.length); on.textContent = p.prompt.slice(0, n); off.textContent = p.prompt.slice(n); card.classList.toggle('typing', n < p.prompt.length); send.classList.toggle('go', n >= p.prompt.length); card.style.opacity = q; card.style.translate = `0 ${(1 - q) * 3}cqw`; }
      gauge(t, spd);
      line.style.display = st.x < 1 && st.x > 0 ? '' : 'none'; line.style.left = st.x * 100 + '%';
      ret.style.display = r && r.x > -0.1 && r.x < 1.1 ? '' : 'none';
      if (r) { const sz = clamp(2600 / r.d, 11, 19) * (1 + 0.9 * Math.exp(-r.age * 7)); ret.style.width = ret.style.height = sz + 'cqw'; ret.style.left = r.x * 100 + '%'; ret.style.top = r.y * 100 + '%'; ret.style.opacity = clamp(r.age * 6); ret.classList.toggle('toy', r.toy); ret.classList.toggle('lock', r.left < 1.3); arc.style.strokeDasharray = `${clamp(1 - (r.left - 1.2) / 1.6, 0.06, 1)} 1`; }
    },
  };
}
