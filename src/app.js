import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ROOM, PLACES, PIPE_LAYOUT, buildShell, buildPipes, placeEquipment } from './room.js';
import { createFire } from './fire.js';
import { CARDS, SOURCE } from './cards.js';
import { initAudio, playBell, playWater, tick, setMuted, isMuted } from './audio.js';

const $ = id => document.getElementById(id);
const EYE = 1.6, SPEED = 0.9;
const TOUR_ORDER = ['exit-doors', 'exit-sign', 'emergency-light', 'hose-cabinet', 'gate-valve', 'call-point', 'alarm-bell',
  'smoke-detector', 'heat-detector', 'sprinkler', 'ext-powder', 'ext-co2', 'brigade-inlet'];

// ---------------------------------------------------------------- renderer
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.xr.enabled = true;

const scene = new THREE.Scene();
const BG = new THREE.Color(0xe9e9e7);
scene.background = BG;
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.02, 60);
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
rig.position.set(0, 0, 0); camera.position.set(0, EYE, 0);

const world = new THREE.Group(); scene.add(world);   // moved by joystick/tour in AR

// lights: daylight through the south windows + soft fill; HDRI gives reflections
const hemi = new THREE.HemisphereLight(0xffffff, 0xb8b8b4, 1.25); world.add(hemi);
const sun = new THREE.DirectionalLight(0xfff6ea, 2.6);
sun.position.set(-1.6, 5.5, 6.5); sun.target.position.set(0.2, 0, -0.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 25 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
world.add(sun, sun.target);

// Show errors on screen: on the phone, screenshots are the only debugger.
function showError(msg) {
  let box = document.getElementById('errbox');
  if (!box) { box = document.createElement('div'); box.id = 'errbox'; box.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99;background:#1d1f22;color:#ffb4b4;font:12px ui-monospace,monospace;padding:8px 10px;border-radius:8px;white-space:pre-wrap;max-height:30vh;overflow:auto'; (document.getElementById('ui').classList.contains('on') ? document.getElementById('ui') : document.body).appendChild(box); }
  box.textContent = ('Error: ' + msg + '\n' + box.textContent).slice(0, 1500);
}
addEventListener('error', e => showError(e.message + (e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : '')));
addEventListener('unhandledrejection', e => showError(e.reason?.message || String(e.reason)));

// ---------------------------------------------------------------- loading
const MODELS = ['sprinkler', 'hose-cabinet', 'ext-powder', 'ext-co2', 'smoke-detector', 'heat-detector', 'call-point',
  'alarm-bell', 'exit-sign', 'exit-doors', 'gate-valve', 'brigade-inlet', 'ceiling-lamp'];
const manager = new THREE.LoadingManager();
manager.onProgress = (_, done, total) => { const pct = Math.round(100 * done / total); $('btn-head').style.setProperty('--w', pct + '%'); $('go-txt').textContent = `Loading… ${pct}%`; };
const gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
const models = {}, items = [];
let shell, pipes, lamps, markers = [], labels = [], envMap = null, fire = null;

const pmrem = new THREE.PMREMGenerator(renderer);
new HDRLoader(manager).load('env/unfinished_office_1k.hdr', t => {
  t.mapping = THREE.EquirectangularReflectionMapping;
  envMap = pmrem.fromEquirectangular(t).texture; t.dispose();
  scene.environment = envMap; scene.environmentIntensity = 1.0;
});
for (const name of MODELS) gltf.load(`models/${name}.glb`, g => { models[name] = g.scene; }, undefined, e => console.error(name, e));

manager.onLoad = () => {
  shell = buildShell(); world.add(shell);
  pipes = buildPipes(); world.add(pipes.group);
  const eq = placeEquipment(models, pipes); world.add(eq.root); items.push(...eq.items);
  const [dx, dz] = PLACES['smoke-detector'].ceiling[0];
  fire = createFire({ parent: world, fx: eq.fx, roomH: ROOM.h, detectorPos: new THREE.Vector3(dx, 0, dz), onStep: toast, playBell, playWater });
  lamps = new THREE.Group(); world.add(lamps);
  for (const z of [-0.7, 0.95]) {
    const l = models['ceiling-lamp'].clone(); l.position.set(0, ROOM.h, z); l.scale.setScalar(0.75);
    l.traverse(o => { if (o.isMesh) { o.castShadow = false; const m = o.material; if (m.emissiveMap) { m.emissive.set(0xfff1d6); m.emissiveIntensity = 3; } } });
    lamps.add(l);
  }
  // Swap any transmission glass (e.g. the call point's cover) for plain transparency:
  // transmission makes three.js render the whole scene twice per frame.
  world.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity, 0.35); m.depthWrite = false; }
    }
  });
  buildMarkers();
  buildLabels();
  buildDimensions();
  buildTourList();
  buildCredits();
  $('btn-head').disabled = false; $('btn-head').classList.remove('loading'); $('go-txt').textContent = 'Enter the room';
  renderer.compile(scene, camera);
};

// ---------------------------------------------------------------- markers
function markerTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, 'rgba(255,60,50,.55)'); g.addColorStop(1, 'rgba(255,60,50,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.beginPath(); x.arc(64, 64, 34, 0, 7); x.fillStyle = '#fff'; x.fill();
  x.lineWidth = 7; x.strokeStyle = '#b3121c'; x.stroke();
  x.fillStyle = '#b3121c'; x.font = 'bold 44px Barlow, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('i', 64, 67);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildMarkers() {
  const mat = new THREE.SpriteMaterial({ map: markerTexture(), depthTest: true, transparent: true });
  for (const it of items) {
    const s = new THREE.Sprite(mat); s.userData.itemId = it.id; s.renderOrder = 5;
    const p = markerPosition(it); s.position.copy(p); s.scale.setScalar(0.17);
    world.add(s); markers.push(s); it.marker = s;
  }
}
// Name labels: a small sign next to each item, same size on screen at any distance.
const SHORT = { 'gate-valve': 'Riser & control valve', 'hose-cabinet': 'Fire hose reel', 'ext-powder': 'Powder extinguisher',
  'ext-co2': 'CO₂ extinguisher', 'brigade-inlet': 'Fire brigade inlet', 'exit-doors': 'Fire exit doors' };
function labelTexture(text) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), F = 'bold 46px Barlow, system-ui, sans-serif';
  x.font = F; const w = Math.ceil(x.measureText(text).width) + 56, h = 76;
  c.width = w; c.height = h; x.font = F;
  x.fillStyle = 'rgba(255,255,255,.94)'; x.beginPath(); x.roundRect(2, 2, w - 4, h - 4, 14); x.fill();
  x.fillStyle = '#b3121c'; x.beginPath(); x.roundRect(2, 2, 12, h - 4, [14, 0, 0, 14]); x.fill();
  x.fillStyle = '#1d1f22'; x.textBaseline = 'middle'; x.fillText(text, 30, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { t, aspect: w / h };
}
function labelPosition(it) {
  const p = markerPosition(it);
  if (['smoke-detector', 'heat-detector', 'sprinkler'].includes(it.id)) p.y -= 0.06;
  return p;
}
function buildLabels() {
  for (const it of items) {
    const { t, aspect } = labelTexture(SHORT[it.id] || CARDS[it.id].name);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true }));
    const H = 0.058;                     // fraction of screen height
    const anchor = { 'ext-powder': [1, 0], 'ext-co2': [0, 0] }[it.id] || [0.5, 0];  // keep neighbours apart
    s.scale.set(H * aspect, H, 1); s.center.set(anchor[0], anchor[1]);
    s.position.copy(labelPosition(it)); s.renderOrder = 20; s.userData.itemId = it.id;
    s.visible = false; world.add(s); labels.push(s);
  }
}
// ---------------------------------------------------------------- best-practice dimensions
// Part 1 of the Egyptian code has no sprinkler spacing rule (that is in Part 3), so these
// values come from NFPA 13 for a light-hazard room and are labelled as such. The room is
// not drawn to that scale: the values are written on the dimension lines.
const DIM_BLUE = 0x1f6feb;
function dimTexture(main, sub) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  const F1 = 'bold 46px Barlow, system-ui, sans-serif', F2 = '600 36px Barlow, system-ui, sans-serif';
  x.font = F1; const w1 = x.measureText(main).width; x.font = F2; const w2 = x.measureText(sub).width;
  const w = Math.ceil(Math.max(w1, w2)) + 56, h = 124;
  c.width = w; c.height = h;
  x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.roundRect(2, 2, w - 4, h - 4, 14); x.fill();
  x.fillStyle = '#1f6feb'; x.beginPath(); x.roundRect(2, 2, 12, h - 4, [14, 0, 0, 14]); x.fill();
  x.textBaseline = 'middle'; x.fillStyle = '#0b2e66'; x.font = F1; x.fillText(main, 30, 42);
  x.fillStyle = '#33465e'; x.font = F2; x.fillText(sub, 30, 90);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { t, aspect: w / h };
}
function dimLabel(main, sub, pos, anchor = [0.5, 0]) {
  const { t, aspect } = dimTexture(main, sub);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true }));
  const H = 0.1; s.scale.set(H * aspect, H, 1); s.center.set(anchor[0], anchor[1]);
  s.position.copy(pos); s.renderOrder = 21; world.add(s); labels.push(s); return s;
}
function buildDimensions() {
  const mat = new THREE.MeshBasicMaterial({ color: DIM_BLUE });
  const g = new THREE.Group(); g.name = 'dimensions'; world.add(g);
  const rod = (a, b, r = 0.006) => {
    const d = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(m); return m;
  };
  const arrow = (tip, dir) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.07, 14), mat);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    m.position.copy(tip).addScaledVector(dir.clone().normalize(), -0.035); g.add(m);
  };
  // 1) distance between the two branch pipes
  const [xa, xb] = PIPE_LAYOUT.branchX, y = PIPE_LAYOUT.mainY - 0.2, z = 0.2;
  const A = new THREE.Vector3(xa, y, z), B = new THREE.Vector3(xb, y, z);
  rod(A, B);
  rod(new THREE.Vector3(xa, PIPE_LAYOUT.mainY - 0.03, z), new THREE.Vector3(xa, y - 0.06, z), 0.004);   // extension lines up to the pipes
  rod(new THREE.Vector3(xb, PIPE_LAYOUT.mainY - 0.03, z), new THREE.Vector3(xb, y - 0.06, z), 0.004);
  arrow(A, new THREE.Vector3(-1, 0, 0)); arrow(B, new THREE.Vector3(1, 0, 0));
  dimLabel('Max. 4.6 m between pipes', 'NFPA 13 · light hazard · not to scale', new THREE.Vector3(0, y - 0.04, z), [0.5, 1]);

  // 2) area one sprinkler protects, drawn under the sprinkler above the bin
  const head = fire ? new THREE.Vector3(...[fire.binPos.x, 0, fire.binPos.z]) : new THREE.Vector3(0.85, 0, -0.45);
  const sx = PIPE_LAYOUT.branchX.reduce((p, q) => (Math.abs(q - head.x) < Math.abs(p - head.x) ? q : p));
  const sz = PIPE_LAYOUT.sprinklerZ.reduce((p, q) => (Math.abs(q - head.z) < Math.abs(p - head.z) ? q : p));
  const C = new THREE.Vector3(sx, 0.012, sz), R = 0.62;
  const ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.014, R, 96), mat); ring.rotation.x = -Math.PI / 2; ring.position.copy(C); g.add(ring);
  const fill = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshBasicMaterial({ color: DIM_BLUE, transparent: true, opacity: 0.1, depthWrite: false }));
  fill.rotation.x = -Math.PI / 2; fill.position.copy(C).setY(0.011); g.add(fill);
  // radius line pointing back toward the viewer's corner, and a dashed drop from the sprinkler
  const toward = new THREE.Vector3(-1, 0, 1).normalize(), edge = C.clone().addScaledVector(toward, R - 0.01);
  rod(C.clone().setY(0.016), edge.clone().setY(0.016), 0.005); arrow(edge.clone().setY(0.016), toward);
  for (let yy = PIPE_LAYOUT.mainY - 0.24; yy > 0.12; yy -= 0.16) rod(new THREE.Vector3(sx, yy, sz), new THREE.Vector3(sx, yy - 0.08, sz), 0.003);
  dimLabel('Each sprinkler covers up to 20.9 m²', 'max. 4.6 × 4.6 m · NFPA 13 · light hazard', C.clone().addScaledVector(toward, R * 0.55).setY(0.06), [0.5, 0]);
}

function itemNormal(it) {
  // Direction an item faces into the room (wall items), or null.
  const holder = it.object; const n = new THREE.Vector3(0, 0, 1).applyQuaternion(holder.quaternion);
  return n;
}
function markerPosition(it) {
  const b = it.box, c = it.anchor.clone();
  if (['smoke-detector', 'heat-detector', 'sprinkler'].includes(it.id)) return c.add(new THREE.Vector3(0, -0.14, 0));
  if (['ext-powder', 'ext-co2'].includes(it.id)) return new THREE.Vector3(c.x, b.max.y + 0.14, c.z);
  if (it.id === 'exit-doors') return new THREE.Vector3(c.x + 0.55, 1.45, b.max.z + 0.12);
  if (it.id === 'gate-valve') return c.add(new THREE.Vector3(0.38, 0.15, 0));
  const n = itemNormal(it); const depth = (b.max.clone().sub(b.min)).dot(new THREE.Vector3(Math.abs(n.x), 0, Math.abs(n.z)));
  return c.add(n.multiplyScalar(depth / 2 + 0.1)).add(new THREE.Vector3(0, Math.max(0.1, (b.max.y - b.min.y) / 2 + 0.08), 0));
}
// Where to stand to look at an item.
function viewPoint(it) {
  const a = it.anchor;
  let dir;
  if (['smoke-detector', 'heat-detector', 'sprinkler'].includes(it.id)) dir = new THREE.Vector3(0, 0, 1);
  else if (['ext-powder', 'ext-co2'].includes(it.id)) dir = new THREE.Vector3(-1, 0, 0);
  else dir = itemNormal(it);
  const dist = ['exit-doors'].includes(it.id) ? 1.6 : ['smoke-detector', 'heat-detector', 'sprinkler'].includes(it.id) ? 0.9 : 1.0;
  const p = new THREE.Vector3(a.x, 0, a.z).addScaledVector(dir.setY(0).normalize(), dist);
  p.x = THREE.MathUtils.clamp(p.x, ROOM.x0 + 0.45, ROOM.x1 - 0.45); p.z = THREE.MathUtils.clamp(p.z, ROOM.z0 + 0.45, ROOM.z1 - 0.45);
  return p;
}

// ---------------------------------------------------------------- AR support
let arSupported = false;
async function checkAR() {
  try { arSupported = !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch { arSupported = false; }
  $('btn-ar').disabled = !arSupported;
  $('arnote').textContent = arSupported ? '' : 'AR walking needs Chrome on an ARCore Android phone. You can still explore on screen.';
}

// ---------------------------------------------------------------- state
const S = { mode: 'none', room: 'virtual', joy: new THREE.Vector2(), keys: {}, yaw: 0, pitch: 0, gyro: false,
  tween: null, openId: null };

// ---------------------------------------------------------------- start / exit
// Landscape: lock the screen sideways where the browser allows it (Android Chrome
// needs fullscreen for that); otherwise show a "turn your phone" prompt.
async function lockLandscape(goFullscreen) {
  try {
    if (goFullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('landscape');
  } catch { /* not allowed here: the rotate prompt covers it */ }
}
function unlockLandscape() {
  try { screen.orientation.unlock(); } catch {}
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
function checkRotate() {
  const phone = matchMedia('(pointer: coarse)').matches;
  $('rotate').classList.toggle('on', S.mode !== 'none' && phone && innerHeight > innerWidth && !S.rotateDismissed);
}
$('rotate').onclick = () => { S.rotateDismissed = true; checkRotate(); };
$('rotate').addEventListener('beforexrselect', e => e.preventDefault());
addEventListener('resize', checkRotate);
screen.orientation?.addEventListener?.('change', checkRotate);

// ---------------------------------------------------------------- settings (chosen before entering)
// Fixed settings (no settings on the welcome page): sound on, names on, fire starts with the S Pen.
const readOpts = () => ({ sound: true, labels: true, fire: 'pen' });

// Headset view: a fixed spot in the corner, looking toward the bin, turned only by the
// phone's motion sensor (no camera tracking, so nothing drifts or disappears).
const HEAD_POS = new THREE.Vector3(-1.12, 0, 1.18);
$('btn-head').onclick = () => { const o = readOpts(); initAudio(); setMuted(!o.sound); armPen(); lockLandscape(true); startHeadset(o); };
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && S.headset && S.mode !== 'none') stop(); });
let autoFireTimer = 0;
function startHeadset(o) {
  S.mode = 'screen'; S.headset = true; S.cards = false;
  $('ui').classList.add('headset'); enterUI(); setRoom();
  for (const m of markers) m.visible = false;          // no info markers or cards in the headset
  for (const l of labels) l.visible = o.labels;         // just a name next to each item
  scene.background = BG;
  rig.position.copy(HEAD_POS);
  const target = fire ? fire.binPos : new THREE.Vector3(0.7, 0, -0.4);
  // face a point between the bin and the doors so both are in view
  const aim = new THREE.Vector3(target.x - 0.35, 0, target.z - 0.15);
  S.headYaw = Math.atan2(-(aim.x - HEAD_POS.x), -(aim.z - HEAD_POS.z));
  rig.rotation.set(0, S.headYaw, 0); S.yaw = 0; S.pitch = 0.08; applyLook();
  S.calibrate = true; enableGyro();
  clearTimeout(autoFireTimer);
  if (o.fire !== 'pen') autoFireTimer = setTimeout(() => fireTrigger('auto'), +o.fire * 1000);
}
$('exit').onclick = () => { if (S.mode === 'ar') renderer.xr.getSession()?.end(); else stop(); };

function enterUI() {
  $('start').style.display = 'none'; $('ui').classList.add('on'); checkRotate();
  const eb = document.getElementById('errbox'); if (eb) $('ui').appendChild(eb);
  if (!S.headset) toast('Tap a glowing marker to learn about it. Press the S Pen button or 🔥 to start a fire.', 7000);
}
function stop() {
  S.mode = 'none'; $('ui').classList.remove('on'); $('start').style.display = '';
  closeSheets(); disableGyro(); unlockLandscape(); checkRotate();
  S.headset = false; $('ui').classList.remove('headset'); clearTimeout(autoFireTimer);
  rig.rotation.set(0, 0, 0); rig.position.set(0, 0, 0);
  if (fire && fire.state.phase !== 'idle') fire.reset();
}

function startScreen() {
  S.mode = 'screen'; S.headset = false; enterUI(); setRoom('virtual');
  for (const m of markers) m.visible = true;
  for (const l of labels) l.visible = true;
  scene.background = BG;
  rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); S.yaw = 0; S.pitch = 0; applyLook();
  // On phones, look by moving the device.
  if (matchMedia('(pointer: coarse)').matches) enableGyro();
}

async function startAR() {
  let session;
  try {
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['dom-overlay'],
      domOverlay: { root: $('ui') },
    });
  } catch (e) { $('arnote').textContent = 'Could not start AR: ' + e.message; return; }
  S.mode = 'ar'; enterUI();
  rig.position.set(0, 0, 0); camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
  world.position.set(0, 0, 0); world.rotation.set(0, 0, 0);
  scene.background = null;
  renderer.xr.setReferenceSpaceType('local-floor');
  await renderer.xr.setSession(session);
  setRoom('virtual');
  lockLandscape(false);  // the AR overlay is already fullscreen
  session.addEventListener('end', () => {
    camera.position.set(0, EYE, 0); world.position.set(0, 0, 0); world.rotation.set(0, 0, 0);
    stop();
  });
}

// ---------------------------------------------------------------- room
// Always the full virtual room (walls, floor, ceiling, lamps).
function setRoom() {
  if (shell) shell.visible = true;
  if (lamps) lamps.visible = true;
}

// ---------------------------------------------------------------- captions
let toastTimer = 0;
function toast(text, ms = 5500) {
  if (S.headset) return;   // headset: no text on screen at all
  const h = $('hint'); h.textContent = text; h.style.opacity = 1;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { h.style.opacity = 0; }, ms);
}

// ---------------------------------------------------------------- fire scenario + S Pen button
let lastTrigger = 0;
function fireTrigger(source) {
  if (S.mode === 'none' || !fire) return;
  const now = performance.now(); if (now - lastTrigger < 900) return; lastTrigger = now;
  closeSheets();
  if (!fire.trigger()) toast('The fire scenario is running. Watch the sprinkler!', 3000);
  else if (source !== 'auto' && S.headset && fire.state.phase === 'idle') toast('Reset. Press the S Pen button to start the fire again.', 4000);
  else if (source === 'pen') console.log('S Pen trigger');
}
$('b-fire').onclick = () => fireTrigger('button');
// The S Pen's remote button can reach the page as a media key or a media-session action.
const PEN_KEYS = new Set(['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaTrackNext', 'MediaTrackPrevious', 'PageDown', 'PageUp', 'MediaStop']);
addEventListener('keydown', e => { if (PEN_KEYS.has(e.key) || PEN_KEYS.has(e.code)) { e.preventDefault(); fireTrigger('pen'); } }, true);
let penAudio = null;
function armPen() {
  // Media-session actions only arrive while the page plays real audio: loop a very quiet tone.
  if (penAudio || !('mediaSession' in navigator)) return;
  const sr = 22050, n = sr * 10, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i * 2 * Math.PI * 180 / sr) * 25), true);
  penAudio = new Audio(URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))); penAudio.loop = true; penAudio.volume = 0.05;
  penAudio.play().catch(() => {});
  navigator.mediaSession.metadata = new MediaMetadata({ title: 'Fire-Fighting Room', artist: 'S Pen: press to start a fire' });
  for (const act of ['play', 'pause', 'nexttrack', 'previoustrack', 'stop']) {
    try { navigator.mediaSession.setActionHandler(act, () => { navigator.mediaSession.playbackState = 'playing'; penAudio.play().catch(() => {}); fireTrigger('pen'); }); } catch {}
  }
  navigator.mediaSession.playbackState = 'playing';
}

// ---------------------------------------------------------------- toolbar
$('b-joy').onclick = () => { tick(); const on = $('joy').classList.toggle('off'); $('b-joy').classList.toggle('on', !on); try { localStorage.setItem('joy', on ? 'off' : 'on'); } catch {} };
try { if (localStorage.getItem('joy') === 'off') { $('joy').classList.add('off'); $('b-joy').classList.remove('on'); } } catch {}
$('b-snd').onclick = () => { setMuted(!isMuted()); $('b-snd').classList.toggle('on', isMuted()); $('sndwave').style.opacity = isMuted() ? 0.15 : 1; tick(); };
$('b-tour').onclick = () => { tick(); openSheet('tour'); };
$('b-info').onclick = () => { tick(); openSheet('credits'); };
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { tick(); closeSheets(); });

// Keep taps on the UI from also counting as taps into the AR scene.
document.querySelectorAll('#ui .hit').forEach(el => el.addEventListener('beforexrselect', e => e.preventDefault()));

function openSheet(id) { closeSheets(); $(id).classList.add('on'); }
function closeSheets() { document.querySelectorAll('.sheet').forEach(s => s.classList.remove('on')); S.openId = null; highlight(null); }

// ---------------------------------------------------------------- cards
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function openCard(id) {
  const c = CARDS[id]; if (!c) return;
  tick(); S.openId = id; highlight(id);
  $('c-grp').textContent = c.group; $('c-name').textContent = c.name;
  const code = c.code.map(([t, ref]) => `<li>${esc(t)}<cite>${esc(ref)}</cite></li>`).join('');
  $('c-body').innerHTML = `
    <h3>What it is</h3><p>${esc(c.what)}</p>
    <h3>How it works${c.general ? '<span class="gen">general practice</span>' : ''}</h3><p>${esc(c.how)}</p>
    <h3>What the code says</h3><ul class="code">${code}</ul>
    ${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
    <div class="row">${c.sound ? `<button class="btn primary" id="c-play">▶ Play sound</button>` : ''}<button class="btn ghost" id="c-go" style="margin-top:0">Take me there</button></div>
    <div class="src">${esc(SOURCE)}</div>`;
  if (c.sound) $('c-play').onclick = () => (c.sound === 'bell' ? playBell() : playWater());
  $('c-go').onclick = () => goTo(id);
  for (const b of $('c-body').querySelectorAll('button')) b.addEventListener('beforexrselect', e => e.preventDefault());
  $('c-body').scrollTop = 0; openSheet('card'); S.openId = id; highlight(id);
}

function buildTourList() {
  $('t-list').innerHTML = TOUR_ORDER.map((id, i) => `<button class="titem" data-id="${id}"><i>${i + 1}</i><span><b>${esc(CARDS[id].name)}</b><small>${esc(CARDS[id].group)}</small></span></button>`).join('');
  $('t-list').querySelectorAll('.titem').forEach(b => {
    b.addEventListener('beforexrselect', e => e.preventDefault());
    b.onclick = () => { const id = b.dataset.id; closeSheets(); goTo(id, () => openCard(id)); };
  });
}
function buildCredits() {
  const list = [
    ['Sprinkler Head Without Bulb', 'ccych'], ['Fire Hose Cabinet', 'RED2000'], ['Fire Extinguisher', 'loichuet1'], ['CO2 Fire Ext', 'ASA21'],
    ['Apollo Smoke Detector', 'dylanheyes'], ['Simple smoke detector', 'sousinho'], ['Manual Emergency Fire Alarm Button', 'sinnervoncrawsz'],
    ['School Alarm Bell', 'almartin'], ['Exit Sign Board', 'roy.3dartist'], ['Fire Escape / Exit Doors', 'bloobloo'], ['Wedge gate valve', 'kozlovchik'],
    ['Fire Department Connection Standpipe', 'SmallpolyArt']];
  $('cr-list').innerHTML = list.map(([n, a]) => `<li>“${esc(n)}” by ${esc(a)}. Resized and compressed for phones.</li>`).join('');
}

// selected item glows softly
let glowed = [];
function highlight(id) {
  for (const m of glowed) { m.material.emissive?.copy(m.userData.e0); m.material.emissiveIntensity = m.userData.ei0; }
  glowed = [];
  for (const mk of markers) mk.visible = !S.headset || S.cards;
  if (!id) return;
  const it = items.find(i => i.id === id); if (!it) return;
  it.object.traverse(o => {
    if (o.isMesh && o.material && o.material.emissive && !Array.isArray(o.material)) {
      if (!o.userData.cloned) { o.material = o.material.clone(); o.userData.cloned = true; }
      o.userData.e0 = o.material.emissive.clone(); o.userData.ei0 = o.material.emissiveIntensity;
      o.material.emissive.set(0x3a120a); o.material.emissiveIntensity = 0.6; glowed.push(o);
    }
  });
}

// ---------------------------------------------------------------- picking
const ray = new THREE.Raycaster();
function pickFromRay() {
  const targets = [...markers, ...items.map(i => i.object)];
  const hits = ray.intersectObjects(targets, true);
  for (const h of hits) { let o = h.object; while (o && !o.userData.itemId) o = o.parent; if (o) return o.userData.itemId; }
  return null;
}
// screen mode: tap vs drag
let down = null;
canvas.addEventListener('pointerdown', e => { if (S.mode !== 'screen' || S.headset) return; down = { x: e.clientX, y: e.clientY, yaw: S.yaw, pitch: S.pitch, moved: false, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!down || e.pointerId !== down.id) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  if (Math.hypot(dx, dy) > 6) down.moved = true;
  if (down.moved && !S.gyro) { S.yaw = down.yaw + dx * 0.0042; S.pitch = THREE.MathUtils.clamp(down.pitch + dy * 0.0042, -1.3, 1.3); applyLook(); }
  if (down.moved && S.gyro) { S.gyroYawOffset = (S.gyroYawOffset0 ?? 0) + dx * 0.0042; }
});
canvas.addEventListener('pointerup', e => {
  if (!down) return;
  if (!down.moved) {
    const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera); const id = pickFromRay(); if (id) openCard(id); else closeSheets();
  }
  S.gyroYawOffset0 = S.gyroYawOffset; down = null;
});
// AR mode: screen taps arrive as XR "select"
const controller = renderer.xr.getController(0); scene.add(controller);
controller.addEventListener('select', () => {
  if (S.mode !== 'ar') return;
  ray.setFromXRController(controller); ray.camera = renderer.xr.getCamera(); const id = pickFromRay(); if (id) openCard(id); else closeSheets();
});

// ---------------------------------------------------------------- gaze (headset): look at an item to open its card
const G = { id: null, dwell: 0, away: 0, scroll: 0 };
const gazeDir = new THREE.Vector3(), gazePos = new THREE.Vector3(), gazeQ = new THREE.Quaternion();
function gaze(dt) {
  camera.getWorldPosition(gazePos); camera.getWorldQuaternion(gazeQ);
  gazeDir.set(0, 0, -1).applyQuaternion(gazeQ);
  ray.set(gazePos, gazeDir); ray.camera = camera; ray.far = 8;
  const id = pickFromRay();
  if (id && id !== S.openId) {
    if (id === G.id) G.dwell += dt; else { G.id = id; G.dwell = 0; }
    if (G.dwell > 1.8) { openCard(id); G.dwell = 0; G.away = 0; G.scroll = 0; }
  } else { G.id = id; G.dwell = 0; }
  $('reticle').style.setProperty('--p', Math.min(1, G.dwell / 1.8).toFixed(3));
  // close the card after looking away for a while; slowly scroll long cards
  if (S.openId) {
    if (id === S.openId) G.away = 0; else { G.away += dt; if (G.away > 3) closeSheets(); }
    G.scroll += dt; const body = $('card');
    if (G.scroll > 5 && body.scrollHeight > body.clientHeight) body.scrollTop += dt * 18;
  }
}

// ---------------------------------------------------------------- look (screen mode)
function applyLook() {
  if (S.gyro) return;
  camera.rotation.set(0, 0, 0);
  camera.quaternion.setFromEuler(new THREE.Euler(-S.pitch, -S.yaw, 0, 'YXZ'));
}
const ori = { alpha: 0, beta: 90, gamma: 0, ok: false };
function onOri(e) { if (e.alpha == null) return; ori.alpha = e.alpha; ori.beta = e.beta; ori.gamma = e.gamma; if (!ori.ok) { ori.ok = true; S.gyroYawOffset = 0; S.gyroYawOffset0 = 0; S.calibrate = true; } }
async function enableGyro() {
  try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') return; } } catch { return; }
  window.addEventListener('deviceorientation', onOri); S.gyro = true;
}
function disableGyro() { window.removeEventListener('deviceorientation', onOri); S.gyro = false; ori.ok = false; }
const zee = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)), eul = new THREE.Euler(), q0 = new THREE.Quaternion();
const qRaw = new THREE.Quaternion(), qYaw = new THREE.Quaternion(), fwdTmp = new THREE.Vector3(), UPY = new THREE.Vector3(0, 1, 0);
function gyroLook() {
  if (!ori.ok) return;
  const d = THREE.MathUtils.degToRad;
  eul.set(d(ori.beta), d(ori.alpha) + (S.gyroYawOffset || 0), -d(ori.gamma), 'YXZ');
  qRaw.setFromEuler(eul).multiply(q1);
  const so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  qRaw.multiply(q0.setFromAxisAngle(zee, -d(so)));
  if (S.calibrate) {
    // Whatever way the phone faces when you enter becomes "straight ahead" in the room.
    fwdTmp.set(0, 0, -1).applyQuaternion(qRaw);
    S.yawCorr = -Math.atan2(-fwdTmp.x, -fwdTmp.z); S.calibrate = false;
    camera.quaternion.copy(qYaw.setFromAxisAngle(UPY, S.yawCorr || 0).multiply(qRaw));
  }
  qYaw.setFromAxisAngle(UPY, S.yawCorr || 0).multiply(qRaw);
  camera.quaternion.slerp(qYaw, 0.55);  // light smoothing against sensor jitter
}

// ---------------------------------------------------------------- joystick
{
  const joy = $('joy'), knob = $('knob'); let id = null, cx = 0, cy = 0; const R = 50;
  const set = (x, y) => { const v = new THREE.Vector2(x, y); if (v.length() > R) v.setLength(R); knob.style.transform = `translate(${v.x}px,${v.y}px)`; S.joy.set(v.x / R, v.y / R); };
  joy.addEventListener('pointerdown', e => { id = e.pointerId; joy.setPointerCapture(id); const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; set(e.clientX - cx, e.clientY - cy); e.stopPropagation(); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === id) set(e.clientX - cx, e.clientY - cy); });
  const end = e => { if (e.pointerId !== id) return; id = null; set(0, 0); };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
}
addEventListener('keydown', e => { S.keys[e.code] = true; });
addEventListener('keyup', e => { S.keys[e.code] = false; });

// ---------------------------------------------------------------- tour: glide to an item
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
function viewerPose() {
  // Position + flat forward direction of the viewer in scene space.
  const cam = S.mode === 'ar' ? renderer.xr.getCamera() : camera;
  cam.getWorldPosition(tmpV); cam.getWorldQuaternion(tmpQ);
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(tmpQ); f.y = 0; f.normalize();
  return { p: tmpV.clone(), f };
}
function goTo(id, then) {
  const it = items.find(i => i.id === id); if (!it) return;
  const P = viewPoint(it), A = it.anchor;
  const look = new THREE.Vector3(A.x - P.x, 0, A.z - P.z).normalize();
  if (S.mode === 'screen') {
    const from = rig.position.clone(), yaw0 = S.yaw;
    const yaw1 = Math.atan2(look.x, -look.z);
    let dy = yaw1 - yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const pitch1 = -Math.atan2(A.y - EYE, Math.hypot(A.x - P.x, A.z - P.z));
    const p0 = S.pitch;
    if (S.gyro) disableGyro();
    S.tween = { t: 0, dur: 1.3, step: k => { rig.position.lerpVectors(from, P, k); S.yaw = yaw0 + dy * k; S.pitch = p0 + (pitch1 - p0) * k; applyLook(); }, then };
  } else if (S.mode === 'ar') {
    // Move and turn the virtual world so the item ends up in front of the visitor.
    const { p: U, f: F } = viewerPose();
    const r0 = world.rotation.y, pos0 = world.position.clone();
    const angLook = Math.atan2(look.x, look.z), angF = Math.atan2(F.x, F.z);
    let r1 = angF - angLook; r1 = r0 + Math.atan2(Math.sin(r1 - r0), Math.cos(r1 - r0));
    const pos1 = new THREE.Vector3(U.x, 0, U.z).sub(new THREE.Vector3(P.x, 0, P.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), r1));
    S.tween = { t: 0, dur: 1.4, step: k => { world.rotation.y = r0 + (r1 - r0) * k; world.position.lerpVectors(pos0, pos1, k); }, then };
  }
}

// ---------------------------------------------------------------- frame loop
const clock = new THREE.Timer();
const fwd = new THREE.Vector3(), right = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  clock.update(); const dt = Math.min(clock.getDelta(), 0.05), t = clock.getElapsed();
  if (S.tween) { const tw = S.tween; tw.t += dt / tw.dur; const k = tw.t >= 1 ? 1 : 0.5 - Math.cos(Math.PI * tw.t) / 2; tw.step(k); if (tw.t >= 1) { S.tween = null; tw.then && tw.then(); } }

  // movement input: joystick + keys
  let mx = S.joy.x, my = S.joy.y;
  if (S.keys.KeyW || S.keys.ArrowUp) my -= 1; if (S.keys.KeyS || S.keys.ArrowDown) my += 1;
  if (S.keys.KeyA) mx -= 1; if (S.keys.KeyD) mx += 1;
  if (S.mode === 'screen' && (S.keys.ArrowLeft || S.keys.ArrowRight)) { S.yaw += (S.keys.ArrowRight ? 1 : -1) * dt * 1.6; applyLook(); }
  if (S.mode !== 'none' && (Math.abs(mx) > 0.05 || Math.abs(my) > 0.05) && !S.tween) {
    const { f } = viewerPose(); fwd.copy(f); right.set(-f.z, 0, f.x);
    const move = new THREE.Vector3().addScaledVector(fwd, -my).addScaledVector(right, mx).multiplyScalar(SPEED * dt);
    if (S.mode === 'screen') {
      rig.position.add(move);
      rig.position.x = THREE.MathUtils.clamp(rig.position.x, ROOM.x0 + 0.35, ROOM.x1 - 0.35);
      rig.position.z = THREE.MathUtils.clamp(rig.position.z, ROOM.z0 + 0.35, ROOM.z1 - 0.35);
    } else world.position.sub(move);
  }
  if (S.mode === 'screen' && S.gyro) gyroLook();
  if (fire && !S.freezeFire) fire.update(dt, t);
  if (S.headset && S.cards) gaze(dt);

  // markers pulse
  const s = 0.17 * (1 + 0.1 * Math.sin(t * 3.2));
  for (const m of markers) m.scale.setScalar(m.userData.itemId === S.openId ? 0.22 : s);

  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// debug / screenshot hooks: ?view=x,z,yaw,pitch&card=id&auto=1
const q = new URLSearchParams(location.search);
if (q.get('auto')) {
  const wait = () => { if (!items.length || !fire) return setTimeout(wait, 200);
    if (q.get('head')) { startHeadset({ sound: false, labels: q.get('head') !== 'nolabels', fire: 'pen' }); if (q.get('pitch')) { S.gyro = false; S.pitch = +q.get('pitch'); applyLook(); } } else startScreen();
    if (q.get('view')) { const [x, z, yw, pt] = q.get('view').split(',').map(Number); rig.position.set(x, 0, z); S.yaw = yw || 0; S.pitch = pt || 0; disableGyro(); applyLook(); }
    if (q.get('card')) openCard(q.get('card'));
    if (q.get('hidehint')) $('hint').style.display = 'none';
    if (q.get('noui')) $('ui').style.visibility = 'hidden';
    if (q.get('fire')) { fire.start(); const until = +q.get('fire'); const step = () => { if (fire.state.t < until) { fire.update(1 / 30, fire.state.t); setTimeout(step, 0); } }; S.freezeFire = true; step(); }
  };
  wait();
}
window.__app = { S, items, rig, camera, world, openCard, goTo };
