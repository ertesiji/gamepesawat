import * as THREE from 'three';
import { FONTS } from './fonts.js';
import { T, speed, jetPose, cameraPose } from './flight.js';
import { clamp, smooth } from './noise.js';
import { WIPES, warp } from './script.js';
import { rate } from './clock.js';
import { U, SUN, DAY } from './shared.js';
import { makeTextures } from './textures.js';
import { makeWorld, shadowAt } from './world.js';
import { makeJet } from './jet.js';
import { makeToyWorld, toyJet } from './toy.js';
import { makeFx } from './fx.js';
import { Pipeline } from './pipeline.js';
import { makeOverlay } from './overlay.js';
import { makeVoice } from './voice.js';
import { makeControls } from './controls.js';
import { makeGrade } from './grade.js';

const qs = new URLSearchParams(location.search);
const frame = document.getElementById('frame'), canvas = document.getElementById('gl');

async function start() {
  try { for (const [name, file, weight] of FONTS) document.fonts.add(await new FontFace(name, file, { weight }).load()); } catch (e) { console.warn('font skipped', e); }
  await new Promise((r) => setTimeout(r, 30)); // let the loading text paint

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: qs.has('t') });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the pipeline does its own tone map + sRGB
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
  makeTextures(renderer);

  const grade = makeGrade(qs), world = makeWorld(), toy = makeToyWorld();
  const jetScene = new THREE.Scene(), jet = makeJet(jetScene); jetScene.add(jet.root);
  const key = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); jetScene.add(key, key.target, hemi);
  key.castShadow = true; Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 80 }); key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.04;
  const wKey = new THREE.DirectionalLight(), wHemi = new THREE.HemisphereLight(); world.scene.add(wKey, wHemi);
  const tj = toyJet(); toy.scene.add(tj);
  const fx = makeFx(world.scene, toy.scene, grade ? 45 : 0);

  const cam = new THREE.PerspectiveCamera(62, 9 / 16, 2, 20000), prev = cam.clone();
  let scale = clamp(+(qs.get('q') || 1), 0.3, 2);
  const size = () => [Math.round((900 * scale) / 2) * 2, Math.round((1600 * scale) / 2) * 2];
  renderer.setPixelRatio(1); renderer.setSize(...size(), false);
  const pipe = new Pipeline(renderer, ...size(), null, grade?.lift);

  // reflections for the jet: one environment for daylight, one for dusk
  const pm = new THREE.PMREMGenerator(renderer), envs = [2, 3].map((st) => {
    pipe.look(st); const s = new THREE.Scene(), sky = world.scene.children[0].children.find((m) => m.geometry.type === 'SphereGeometry').clone(); s.add(sky);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: st === 2 ? new THREE.Color(0.03, 0.07, 0.09) : new THREE.Color(0.02, 0.045, 0.07) })); sea.position.y = -4; s.add(sea);
    return pm.fromScene(s, 0.02, 0.1, 200).texture;
  });

  const ui = makeOverlay(frame, grade); let bar = null;
  const sets = { world: world.scene, toy: toy.scene, jet: jetScene, fx: fx.scene };
  const vp = new THREE.Matrix4(), v = new THREE.Vector3();

  function stagesAt(t) {
    if (grade) return grade.now();
    let cur = 6; for (const [a, b, from, to] of WIPES) { if (t >= b) cur = to; else if (t >= a) return { left: to, right: from, x: (t - a) / (b - a) }; }
    return { left: cur, right: cur, x: 1 };
  }
  function draw(t) {
    t = ((t % T) + T) % T; U.uTime.value = t;
    const st = stagesAt(t), top = Math.max(st.left, st.right), v6 = smooth(740, 915, speed(t));
    const shake = 0.12 + v6 * 0.5 + fx.shake(t) * (top >= 5 ? 1 : 0.15);
    // explosions only shake the finished looks; blend with the wipe so both halves share one camera
    cameraPose(t, cam, shake); const k = t - 0.021 * rate(t); cameraPose(k, prev, shake, t);
    prev.projectionMatrix.copy(cam.projectionMatrix); prev.matrixWorldInverse.copy(prev.matrixWorld).invert(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    vp.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); pipe.rep.value.multiplyMatrices(prev.projectionMatrix, prev.matrixWorldInverse).multiply(vp);
    U.uCam.value.copy(cam.position);
    jetPose(t, jet.root.position, jet.root.quaternion); jet.root.updateMatrixWorld(true); tj.position.copy(jet.root.position); tj.quaternion.copy(jet.root.quaternion); jet.move(t, cam);
    const burn = grade ? 0.95 : smooth(warp(20.6), warp(21.6), t) * 0.72 + smooth(warp(22.5), warp(25), t) * 0.4 + (t < warp(2.9) ? 0.95 : 0) - smooth(warp(29.5), warp(32.5), t) * 0.15;
    world.update(cam); toy.update(cam);
    pipe.wet = fx.wet(t); pipe.look(top); fx.update(t, cam, jet.root, burn);
    const vis = shadowAt(jet.root.position);
    const one = (s, x0, x1) => {
      if (x1 <= x0) return;
      const l = pipe.look(s), day = s < 3, sv = day ? 1 : 0.12 + 0.88 * vis;
      key.color.setRGB(...l.sun); key.intensity = (day ? 1.15 : 1.0) * sv; key.position.copy(jet.root.position).addScaledVector(l.dir, 40); key.target.position.copy(jet.root.position); key.target.updateMatrixWorld();
      hemi.color.setRGB(...l.sky); hemi.groundColor.setRGB(...l.gnd); hemi.intensity = day ? 1.1 : 1.0;
      jetScene.environment = envs[day ? 0 : 1]; jetScene.environmentIntensity = day ? 0.55 : 0.8;
      wKey.color.copy(key.color); wKey.position.copy(l.dir); wKey.intensity = 1.2; wHemi.color.copy(hemi.color); wHemi.groundColor.copy(hemi.groundColor); wHemi.intensity = 1.6;
      jet.setStage(s, t, burn); fx.setStage(s);
      pipe.render(s, sets, cam, x0, x1, 1 + v6 * 0.9);
    };
    renderer.info.reset();
    one(st.left, 0, st.x); if (st.x < 1) one(st.right, st.x, 1);
    const tg = fx.target(t); let ret = null;
    if (tg) { v.copy(tg.p).project(cam); if (v.z < 1) { const x = v.x * 0.5 + 0.5; ret = { x, y: 0.5 - v.y * 0.5, d: tg.p.distanceTo(cam.position), age: tg.age, left: tg.left, toy: (x < st.x ? st.left : st.right) === 0 }; } }
    ui.update(t, speed(t), st, ret); bar?.update(t);
  }

  // --- clock and controls
  let t = +(qs.get('t') || 0), playing = !qs.has('t'), last = 0, slow = 0, seen = 0;
  window.demo = { seek(x) { playing = false; t = x; draw(t); renderer.getContext().finish(); }, play() { playing = true; last = 0; }, info: renderer.info, get time() { return t; }, get scale() { return scale; } };
  const voice = makeVoice(), btn = document.getElementById('sound');
  bar = makeControls({ get playing() { return playing; }, play(v) { playing = v; last = 0; }, seek(x) { t = x; voice?.jump?.(); draw(t); } }, voice, grade);
  const sound = async (want) => {
    if (want) { try { await voice.enable(); } catch (e) { btn.textContent = 'Suara tidak tersedia'; console.warn(e); return; } t = 0; playing = true; last = 0; } else voice.disable();
    btn.hidden = voice.on; // out of the way once the voice plays, so screen recordings stay clean
  };
  if (btn) btn.onclick = () => sound(true);
  addEventListener('keydown', (e) => {
    if (bar?.owns(e)) return;
    if (voice && e.code === 'KeyM') bar ? bar.sound() : sound(!voice.on);
    if (e.code === 'Space' && bar) { bar.toggle(); e.preventDefault(); } else if (e.code === 'Space') { playing = !playing; last = 0; e.preventDefault(); }
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') { t += e.code === 'ArrowRight' ? 0.5 : -0.5; t = Math.max(0, t); if (voice?.jump) voice.jump(); else if (voice) { voice.disable(); btn.hidden = false; } draw(t); }
    if (e.code === 'KeyR') { t = 0; voice?.jump?.(); if (!playing) draw(t); }
    if (e.code === 'KeyH') frame.classList.toggle('bare');
    if (e.code === 'KeyF') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  });
  draw(0); for (const [a, b] of WIPES) draw((a + b) / 2); draw(warp(24.4)); grade?.warm(() => draw(11.4)); draw(t); // compile every look up front so wipes do not hitch
  document.body.classList.add('ready'); if (qs.has('t')) document.body.classList.add('clean'); // ?t= is for still captures: no player bar
  requestAnimationFrame(function tick(now) {
    requestAnimationFrame(tick);
    if (!playing || renderer.getContext().isContextLost()) { last = 0; voice?.sync(t, false); if (grade?.busy && !renderer.getContext().isContextLost()) draw(t); return; }
    const dt = last ? (now - last) / 1000 : 0; last = now; t = (t + Math.min(dt, 0.1) * rate(t)) % T; t = voice?.follow?.(t) ?? t; draw(t); voice?.sync(t, true);
    // drop resolution if this machine cannot keep up
    if (!qs.has('q') && ++seen > 60) { slow = slow * 0.96 + dt * 0.04; if (seen > 150 && slow > 1 / 40 && scale > 0.5) { scale *= 0.82; renderer.setSize(...size(), false); pipe.resize(...size()); seen = 0; slow = 0; } }
  });
}
// The GPU can drop the page (sleep, driver reset, too many 3D tabs). Rebuild instead of staying black.
let lostTimer = 0;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  document.body.classList.remove('ready');
  const msg = document.getElementById('load'); msg.textContent = 'Grafis terputus. Memulai ulang…';
  lostTimer = setTimeout(() => { msg.textContent = 'Grafis terputus. Muat ulang halaman ini.'; }, 8000);
});
canvas.addEventListener('webglcontextrestored', () => { clearTimeout(lostTimer); location.reload(); });

start().catch((e) => { console.error(e); document.getElementById('load').textContent = 'Demo ini butuh WebGL 2. ' + e.message; });
