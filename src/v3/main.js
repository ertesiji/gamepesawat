// V3: the player flies. Same world, jet and look as v2, driven by a live simulation instead of a timeline.
import * as THREE from 'three';
import { FONTS } from '../v2/fonts.js';
import { jetPose } from './pilot.js';
import { clamp, smooth } from '../noise.js';
import { U } from '../shared.js';
import { makeTextures } from '../textures.js';
import { makeWorld, shadowAt } from '../world.js';
import { makeJet } from '../jet.js';
import { Pipeline } from '../pipeline.js';
import { makeSim } from './sim.js';
import { makeGameFx } from './fx.js';
import { makeChase } from './camera.js';
import { makeHud } from './hud.js';
import { makeSound } from './sound.js';

const LOOK = 6, qs = new URLSearchParams(location.search), frame = document.getElementById('frame'), canvas = document.getElementById('gl');

async function start() {
  // Do not block game startup on optional font decoding; system fonts render immediately.
  Promise.all(FONTS.map(async ([name, file, weight]) => {
    try { document.fonts.add(await new FontFace(name, file, { weight }).load()); }
    catch (e) { console.warn('font skipped', e); }
  }));
  await new Promise((r) => setTimeout(r, 16)); // let the loading text paint

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: qs.has('test') });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false; makeTextures(renderer);
  const world = makeWorld(), jetScene = new THREE.Scene(), jet = makeJet(jetScene), key = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(), wKey = new THREE.DirectionalLight(), wHemi = new THREE.HemisphereLight(); jetScene.add(jet.root, key, key.target, hemi); world.scene.add(wKey, wHemi);
  key.castShadow = true; Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 80 }); const lowPower = (navigator.deviceMemory || 4) <= 4 || (navigator.hardwareConcurrency || 4) <= 4 || matchMedia('(pointer: coarse)').matches; key.shadow.mapSize.set(lowPower ? 1024 : 1536, lowPower ? 1024 : 1536); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.04;
  const cam = new THREE.PerspectiveCamera(62, 9 / 16, 2, 20000), prev = cam.clone(); const mobile = matchMedia('(pointer: coarse)').matches; const suggestedScale = lowPower ? (mobile ? 0.68 : 0.78) : (mobile ? 0.82 : 1); let scale = clamp(qs.has('q') ? +qs.get('q') : suggestedScale, 0.3, 2);
  const size = () => [Math.round((900 * scale) / 2) * 2, Math.round((1600 * scale) / 2) * 2]; renderer.setPixelRatio(1); renderer.setSize(...size(), false); const ball = { value: new THREE.Vector4() }, pipe = new Pipeline(renderer, ...size(), ball);
  { const l = pipe.look(LOOK), pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), sky = world.scene.children[0].children.find((m) => m.geometry.type === 'SphereGeometry').clone(), sea = new THREE.Mesh(new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.045, 0.07) })); sea.position.y = -4; s.add(sky, sea); // reflections on the jet
    jetScene.environment = pm.fromScene(s, 0.02, 0.1, 200).texture; jetScene.environmentIntensity = 0.8;
    key.color.setRGB(...l.sun); hemi.color.setRGB(...l.sky); hemi.groundColor.setRGB(...l.gnd); wKey.color.copy(key.color); wKey.position.copy(l.dir); wKey.intensity = 1.2; wHemi.color.copy(hemi.color); wHemi.groundColor.copy(hemi.groundColor); wHemi.intensity = 1.6; pipe.sun = l.dir; }

  const sim = makeSim(+(qs.get('seed') || Math.random() * 1e9) | 0), fx = makeGameFx(world.scene, sim), chase = makeChase(sim, cam), sound = makeSound(sim, cam), sets = { world: world.scene, jet: jetScene, fx: fx.scene }, vp = new THREE.Matrix4(), v = new THREE.Vector3(); let burn = 0.8, pace = 1;
  sim.see = (p) => { v.copy(p).project(cam); return v.z < 1 ? { x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5 } : null; }; // world position to screen, 0..1
  const hud = makeHud(frame, () => go());

  function draw(dt) {
    const t = sim.t, kmh = sim.v.length() * 3.6, fast = sim.mode === 'over' ? 0.2 : smooth(700, 900, kmh); U.uTime.value = t;
    chase.set(prev, 0.021 * pace, fast); prev.projectionMatrix.copy(cam.projectionMatrix); prev.matrixWorldInverse.copy(prev.matrixWorld).invert(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); vp.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); pipe.rep.value.multiplyMatrices(prev.projectionMatrix, prev.matrixWorldInverse).multiply(vp); U.uCam.value.copy(cam.position);
    jet.root.visible = !sim.gone; jetPose(t, jet.root.position, jet.root.quaternion); jet.root.updateMatrixWorld(true); jet.move(t, cam); v.copy(jet.root.position).applyMatrix4(cam.matrixWorldInverse); ball.value.set(v.x, v.y, v.z, sim.gone ? 0 : 12.5);
    const want = sim.mode === 'fall' ? 0.25 : 0.72 + 0.34 * smooth(-10, 60, sim.v.y) + 0.12 * Math.abs(sim.sx); burn += (want - burn) * Math.min(1, dt * 4);
    world.update(cam); pipe.look(LOOK); fx.update(cam, jet.root, burn, dt); pipe.wet = fx.wet; key.intensity = 0.12 + 0.88 * shadowAt(jet.root.position); key.position.copy(jet.root.position).addScaledVector(pipe.sun, 40); key.target.position.copy(jet.root.position); key.target.updateMatrixWorld(); hemi.intensity = 1;
    jet.setStage(LOOK, t, sim.gone ? 0 : burn); if (sim.gone) jetScene.visible = false; else jetScene.visible = true; renderer.info.reset(); pipe.render(LOOK, sets, cam, 0, 1, 1 + fast * 0.9); hud.update(sim);
  }
  // before the first start the jet flies itself, as a moving backdrop for the menu
  const idle = () => { const t = sim.t, d = 70 * Math.sin(t * 0.33), y = 92 + 26 * Math.sin(t * 0.21); sim.input.x = clamp((d - sim.d) / 55, -0.6, 0.6); sim.input.y = clamp((y - sim.p.y) / 40, -0.5, 0.5); };
  const keys = {}, stick = () => { sim.input.x = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0); sim.input.y = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0); };
  const touch = document.getElementById('touchControls');
  const setTouch = (dir, down) => { keys[({up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'})[dir]] = down; stick(); };
  touch.querySelectorAll('[data-dir]').forEach((button) => {
    const dir = button.dataset.dir;
    button.addEventListener('pointerdown', (e) => { e.preventDefault(); button.setPointerCapture(e.pointerId); button.classList.add('down'); setTouch(dir, true); });
    const release = (e) => { e.preventDefault(); button.classList.remove('down'); setTouch(dir, false); };
    button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', () => { button.classList.remove('down'); setTouch(dir, false); });
  });
  touch.querySelector('[data-action="flare"]').addEventListener('pointerdown', (e) => { e.preventDefault(); if (state === 'play') sim.flare(); });
  const weaponButton = touch.querySelector('[data-action="cycle"]');
  const selectWeapon = (n) => { sim.setWeapon(n); weaponButton.setAttribute('aria-label', 'Ganti senjata, tipe ' + n); weaponButton.title = 'Senjata ' + n + ': ' + ['Kanon','Mitraliur','Meriam berat','Rudal kendali','Roket cepat'][n-1]; };
  touch.querySelector('[data-action="cycle"]').addEventListener('click', () => selectWeapon(sim.weaponMode % 5 + 1));
  const fireButton = touch.querySelector('[data-action="weapon"]');
  const fireDown = (e) => { e.preventDefault(); if (state === 'play') sim.setWeaponTrigger?.(true); };
  const fireUp = () => sim.setWeaponTrigger?.(false);
  fireButton.addEventListener('pointerdown', fireDown); fireButton.addEventListener('pointerup', fireUp); fireButton.addEventListener('pointercancel', fireUp); fireButton.addEventListener('lostpointercapture', fireUp);
  const KICK = { crash: 1.1, die: 1.2, over: 1.4 };
  function advance(dt) {
    pace += ((sim.mode === 'fall' ? 0.5 : 1) - pace) * Math.min(1, dt * 5); dt *= pace; if (sim.mode === 'idle') idle(); else stick();
    const n = Math.max(1, Math.ceil(dt * 92)); for (let i = 0; i < n; i++) { sim.step(dt / n); chase.follow(dt / n); }
    for (const e of sim.events) { fx.handle(e); hud.handle(e, sim); sound.handle(e); if (KICK[e.k]) chase.kick(KICK[e.k]); if (e.k === 'hit') chase.kick(e.n > 10 ? 1.1 : 0.22); if (e.k === 'boom' || e.k === 'splash') chase.kick(clamp((e.size * 160) / Math.max(60, e.p.distanceTo(sim.p)) - 0.12, 0, 0.9)); if (e.k === 'over') ending = 2; }
    sim.events.length = 0; return dt;
  }

  // --- menus, clock and keys
  let state = 'start', playing = true, last = 0, slow = 0, seen = 0, ending = 0, best = 0; try { best = +localStorage.getItem('jet-v3-best') || 0; } catch { /* private mode */ }
  const bar = document.getElementById('bar'), svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, SPK = '<path class="s" d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>';
  const paint = () => { const [a, b, c] = bar.children; a.innerHTML = playing ? svg('<path class="s" d="M6 4.5h4v15H6zM14 4.5h4v15h-4z"/>') : svg('<path class="s" d="M7 4.5v15l12.5-7.5z"/>'); a.disabled = state === 'start' || state === 'over'; a.title = a.ariaLabel = playing ? 'Jeda (spasi)' : 'Lanjut (spasi)'; b.innerHTML = svg('<path d="M5 12a7 7 0 1 0 2.2-5.1M5 4.5V9h4.5"/>'); b.disabled = state === 'start'; b.title = b.ariaLabel = 'Ulang dari awal (R)'; c.innerHTML = svg(SPK + (sound.on ? '<path d="M15.5 9a4 4 0 0 1 0 6M18.3 6.2a8 8 0 0 1 0 11.6"/>' : '<path d="M16 9.5l5 5M21 9.5l-5 5"/>')); c.title = c.ariaLabel = sound.on ? 'Matikan suara (M)' : 'Nyalakan suara (M)'; };
  function play() { sound.unlock(); fx.clear(); hud.fresh(); sim.begin(); chase.snap(); state = 'play'; playing = true; ending = 0; last = 0; hud.screen(null); document.activeElement?.blur?.(); sound.music('play'); paint(); }
  function pause(on) { if (state !== 'play' && state !== 'pause') return; state = on ? 'pause' : 'play'; playing = !on; last = 0; if (on) { for (const k in keys) keys[k] = false; sim.setWeaponTrigger?.(false); } hud.screen(on ? 'pause' : null); if (!on) document.activeElement?.blur?.(); sound.hold(on); paint(); }
  function finish() { state = 'over'; const record = sim.score > best; if (record) { best = sim.score; try { localStorage.setItem('jet-v3-best', best); } catch { /* private mode */ } } hud.screen('over', { score: sim.score, best, record: record && sim.score > 0, kills: sim.kills, dodged: sim.dodged }); paint(); }
  const go = () => (state === 'pause' ? pause(false) : state === 'play' ? 0 : play()), mute = () => { sound.toggle(); paint(); };
  [() => pause(playing), play, mute].forEach((fn, i) => { bar.children[i].onclick = (e) => { e.currentTarget.blur(); fn(); }; });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const c = e.code;
    if (c.startsWith('Arrow')) { keys[c] = true; e.preventDefault(); } if (e.repeat) { if (c === 'Space' || c === 'Enter') e.preventDefault(); return; }
    if (c === 'KeyF' && state === 'play') sim.flare(); if (/^Digit[1-5]$/.test(c)) selectWeapon(+c.slice(5)); if (c === 'KeyM') mute(); if (c === 'KeyR' && state !== 'start') play(); if (c === 'KeyH') frame.classList.toggle('bare');
    if (c === 'Enter' || c === 'NumpadEnter') { if (state !== 'play') { go(); e.preventDefault(); } } if (c === 'Space' || c === 'KeyP' || c === 'Escape') { if (state === 'play' || state === 'pause') pause(state === 'play'); else if (c === 'Space') go(); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { if (e.code.startsWith('Arrow')) keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (!qs.has('test')) pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  chase.snap(); fx.warm(true); draw(0); fx.warm(false); draw(0); hud.screen('start'); paint(); document.body.classList.add('ready'); // draw every effect once so the first explosion does not hitch
  function tick(dt) { dt = advance(dt); draw(dt); sound.update(dt); if (ending > 0 && (ending -= dt) <= 0) finish(); }
  window.game = { sim, keys, cam, chase, tick, play, info: renderer.info, sound, get state() { return state; }, get scale() { return scale; }, set auto(v) { playing = v; last = 0; } };
  if (qs.has('test')) playing = false;
  requestAnimationFrame(function loop(now) {
    requestAnimationFrame(loop); if (!playing || renderer.getContext().isContextLost()) { last = 0; return; }
    const dt = last ? (now - last) / 1000 : 1 / 60; last = now; tick(Math.min(dt, 0.05));
    if (!qs.has('q') && ++seen > 60) { slow = slow * 0.96 + dt * 0.04; if (seen > 150 && slow > 1 / 40 && scale > 0.42) { scale = Math.max(0.42, scale * 0.82); renderer.setSize(...size(), false); pipe.resize(...size()); seen = 0; slow = 0; } } // drop resolution if this machine cannot keep up
  });
}
// The GPU can drop the page (sleep, driver reset, too many 3D tabs). Rebuild instead of staying black.
let lostTimer = 0;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); document.body.classList.remove('ready'); const msg = document.getElementById('load'); msg.textContent = 'Grafis terputus. Memulai ulang…'; lostTimer = setTimeout(() => { msg.textContent = 'Grafis terputus. Muat ulang halaman ini.'; }, 8000); });
canvas.addEventListener('webglcontextrestored', () => { clearTimeout(lostTimer); location.reload(); });

start().catch((e) => { console.error(e); document.getElementById('load').textContent = 'Game ini butuh WebGL 2. ' + e.message; });
