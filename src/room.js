// Builds the fire-fighting room: shell (walls, floor, ceiling, windows),
// red sprinkler pipework, and every piece of equipment at real-world size.
// Units are metres. The visitor starts at the origin looking toward -Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ROOM = { x0: -1.6, x1: 1.6, z0: -1.6, z1: 1.6, h: 3.0 };  // 3.2 m x 3.2 m, centred on where you start
const MAIN_Y = ROOM.h - 0.26;  // centre line of the sprinkler pipes
const BRANCH_X = [-0.85, 0.85]; // branch lines run along Z
const MAIN_Z = -1.22;         // cross main runs along X
const RISER = { x: ROOM.x0 + 0.16, z: MAIN_Z };
const SPRINKLER_Z = [-0.45, 0.95];
export const PIPE_LAYOUT = { get mainY() { return MAIN_Y; }, get branchX() { return BRANCH_X; }, get sprinklerZ() { return SPRINKLER_Z; } };

// Where each piece of equipment goes. wall: which wall it is fixed to.
// For wall items, pos is [along-wall, height]; floor items take [x, z].
export const PLACES = {
  'exit-doors':     { wall: 'N', at: [0, 0] },
  'exit-sign':      { wall: 'N', at: [0, 2.32] },
  'emergency-light':{ wall: 'N', at: [1.3, 2.4] },
  'hose-cabinet':   { wall: 'W', at: [-0.2, 1.12] },
  'call-point':     { wall: 'W', at: [0.85, 1.4] },
  'alarm-bell':     { wall: 'W', at: [0.85, 2.35] },
  'brigade-inlet':  { wall: 'E', at: [-0.95, 0.8] },
  'ext-powder':     { floor: [ROOM.x1 - 0.24, 0.25], face: 'E' },
  'ext-co2':        { floor: [ROOM.x1 - 0.26, 0.85], face: 'E' },
  'smoke-detector': { ceiling: [[0.4, 0.15]] },
  'heat-detector':  { ceiling: [[-0.4, 0.15]] },
};

const loaderTex = new THREE.TextureLoader();
function tex(name, repeat, srgb) {
  const t = loaderTex.load(`textures/${name}.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function pbr(base, repeat, opts = {}) {
  return new THREE.MeshStandardMaterial({
    map: tex(base + '_diff', repeat, true),
    normalMap: tex(base + '_nor', repeat),
    roughnessMap: tex(base + '_arm', repeat),
    metalnessMap: tex(base + '_arm', repeat),
    aoMap: tex(base + '_arm', repeat),
    metalness: 1, roughness: 1, ...opts,
  });
}

// Wall placement: returns position + Y rotation so a model whose front is +Z
// faces into the room.
function wallXform(wall, along, y, out = 0) {
  switch (wall) {
    case 'N': return { p: new THREE.Vector3(along, y, ROOM.z0 + out), r: 0 };
    case 'S': return { p: new THREE.Vector3(along, y, ROOM.z1 - out), r: Math.PI };
    case 'W': return { p: new THREE.Vector3(ROOM.x0 + out, y, along), r: Math.PI / 2 };
    case 'E': return { p: new THREE.Vector3(ROOM.x1 - out, y, along), r: -Math.PI / 2 };
  }
}

export function buildShell() {
  const g = new THREE.Group(); g.name = 'shell';
  const W = ROOM.x1 - ROOM.x0, D = ROOM.z1 - ROOM.z0, H = ROOM.h;
  const cx = (ROOM.x0 + ROOM.x1) / 2, cz = (ROOM.z0 + ROOM.z1) / 2;
  const T = 2.5; // metres per texture tile

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), pbr('smooth_concrete_floor', [W / T, D / T], { color: 0xd8d8d6 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); floor.receiveShadow = true; g.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), pbr('painted_plaster_wall', [W / T, D / T], { color: 0xffffff }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, H, cz); ceil.receiveShadow = true; g.add(ceil);

  const wallMat = (len) => pbr('painted_plaster_wall', [len / T, H / T], { color: 0xf4f4f2 });
  const mk = (len, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, H), wallMat(len)); m.position.set(x, H / 2, z); m.rotation.y = ry; m.receiveShadow = true; g.add(m); return m; };
  mk(W, cx, ROOM.z0, 0);              // north
  mk(D, ROOM.x0, cz, Math.PI / 2);    // west
  mk(D, ROOM.x1, cz, -Math.PI / 2);   // east
  // south wall with a band of windows (daylight source, like the inspiration photo)
  const south = new THREE.Group(); g.add(south);
  const winY0 = 1.0, winY1 = 2.5;
  const solid = (x0, x1, y0, y1) => { const w = x1 - x0, h = y1 - y0; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pbr('painted_plaster_wall', [w / T, h / T], { color: 0xf4f4f2 })); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, ROOM.z1); m.rotation.y = Math.PI; m.receiveShadow = true; south.add(m); };
  solid(ROOM.x0, ROOM.x1, 0, winY0); solid(ROOM.x0, ROOM.x1, winY1, H);
  const panes = [[-0.75, 0.75]];   // one window, centred on the south wall
  let last = ROOM.x0;
  const glass = new THREE.MeshBasicMaterial({ color: 0xf2f6fa });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x8e9296, metalness: 0.6, roughness: 0.4 });
  for (const [a, b] of panes) {
    solid(last, a, winY0, winY1); last = b;
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(b - a, winY1 - winY0), glass); gl.position.set((a + b) / 2, (winY0 + winY1) / 2, ROOM.z1 + 0.02); gl.rotation.y = Math.PI; south.add(gl);
    const bars = [];
    for (const x of [a, (a + b) / 2, b]) bars.push(new THREE.BoxGeometry(0.06, winY1 - winY0, 0.08).translate(x, (winY0 + winY1) / 2, ROOM.z1));
    for (const y of [winY0, (winY0 + winY1) / 2, winY1]) bars.push(new THREE.BoxGeometry(b - a, 0.06, 0.08).translate((a + b) / 2, y, ROOM.z1));
    const fr = new THREE.Mesh(mergeGeometries(bars), frameMat); fr.castShadow = true; south.add(fr);
  }
  solid(last, ROOM.x1, winY0, winY1);

  // skirting board
  const sk = new THREE.MeshStandardMaterial({ color: 0x6d6f72, roughness: 0.6 });
  const skg = [
    new THREE.BoxGeometry(W, 0.08, 0.015).translate(cx, 0.04, ROOM.z0 + 0.008),
    new THREE.BoxGeometry(W, 0.08, 0.015).translate(cx, 0.04, ROOM.z1 - 0.008),
    new THREE.BoxGeometry(0.015, 0.08, D).translate(ROOM.x0 + 0.008, 0.04, cz),
    new THREE.BoxGeometry(0.015, 0.08, D).translate(ROOM.x1 - 0.008, 0.04, cz),
  ];
  g.add(new THREE.Mesh(mergeGeometries(skg), sk));
  return g;
}

// ---------- sprinkler pipework ----------
export function buildPipes() {
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xb3121c, roughness: 0.32, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9a9da1, metalness: 0.9, roughness: 0.35 });
  const red = [], grey = [];
  const R_MAIN = 0.057, R_BR = 0.03, R_DROP = 0.017;
  const Y = new THREE.Vector3(0, 1, 0);
  const pipe = (a, b, r, list = red, seg = 20) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const geo = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize()));
    geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    list.push(geo);
  };
  const ring = (p, dir, r, w) => pipe(p.clone().addScaledVector(dir, -w / 2), p.clone().addScaledVector(dir, w / 2), r);
  const ball = (p, r) => red.push(new THREE.SphereGeometry(r, 16, 10).translate(p.x, p.y, p.z));
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const X = v(1, 0, 0), Z = v(0, 0, 1), UP = v(0, 1, 0);

  // riser: floor flange -> valve gap -> top elbow
  const VALVE_Y = 1.05, VALVE_GAP = 0.42;
  pipe(v(RISER.x, 0.02, RISER.z), v(RISER.x, VALVE_Y - VALVE_GAP / 2, RISER.z), R_MAIN);
  pipe(v(RISER.x, VALVE_Y + VALVE_GAP / 2, RISER.z), v(RISER.x, MAIN_Y, RISER.z), R_MAIN);
  ring(v(RISER.x, 0.05, RISER.z), UP, 0.11, 0.025);
  for (const y of [0.6, 2.0]) ring(v(RISER.x, y, RISER.z), UP, R_MAIN + 0.012, 0.05);
  ball(v(RISER.x, MAIN_Y, RISER.z), R_MAIN * 1.12);
  // cross main along X
  const mainEnd = BRANCH_X[BRANCH_X.length - 1];
  pipe(v(RISER.x, MAIN_Y, MAIN_Z), v(mainEnd, MAIN_Y, MAIN_Z), R_MAIN);
  for (let x = RISER.x + 0.45; x < mainEnd - 0.2; x += 1.1) if (!BRANCH_X.some(b => Math.abs(b - x) < 0.2)) ring(v(x, MAIN_Y, MAIN_Z), X, R_MAIN + 0.012, 0.05);
  red.push(new THREE.CylinderGeometry(R_MAIN * 1.1, R_MAIN * 1.1, 0.04, 20).rotateZ(Math.PI / 2).translate(mainEnd + 0.02, MAIN_Y, MAIN_Z));
  // branch lines along Z, with tees, couplings, end caps and drops
  const drops = [];
  for (const bx of BRANCH_X) {
    const z0 = ROOM.z0 + 0.3, z1 = ROOM.z1 - 0.3;
    pipe(v(bx, MAIN_Y, z0), v(bx, MAIN_Y, z1), R_BR);
    ball(v(bx, MAIN_Y, MAIN_Z), R_MAIN * 1.15);
    for (const z of [z0, z1]) red.push(new THREE.CylinderGeometry(R_BR * 1.15, R_BR * 1.15, 0.03, 16).rotateX(Math.PI / 2).translate(bx, MAIN_Y, z));
    for (let z = z0 + 0.7; z < z1; z += 1.2) if (Math.abs(z - MAIN_Z) > 0.3) ring(v(bx, MAIN_Y, z), Z, R_BR + 0.009, 0.04);
    for (const sz of SPRINKLER_Z) {
      const top = v(bx, MAIN_Y, sz), bot = v(bx, MAIN_Y - 0.16, sz);
      pipe(top, bot, R_DROP);
      ball(top, R_BR * 1.2);
      grey.push(new THREE.CylinderGeometry(R_DROP * 1.25, R_DROP * 1.25, 0.02, 12).translate(bot.x, bot.y + 0.01, bot.z));
      drops.push(bot.clone().add(v(0, 0, 0)));
    }
  }
  // hangers: threaded rod + clevis ring every ~2 m
  const hangerAt = [];
  for (const bx of BRANCH_X) for (let z = ROOM.z0 + 0.9; z < ROOM.z1 - 0.2; z += 1.3) if (Math.abs(z - MAIN_Z) > 0.4) hangerAt.push([bx, z, R_BR]);
  for (let x = RISER.x + 0.5; x < mainEnd - 0.3; x += 1.2) if (!BRANCH_X.some(b => Math.abs(b - x) < 0.25)) hangerAt.push([x, MAIN_Z, R_MAIN]);
  for (const [x, z, r] of hangerAt) {
    grey.push(new THREE.CylinderGeometry(0.005, 0.005, ROOM.h - MAIN_Y - r, 6).translate(x, (ROOM.h + MAIN_Y + r) / 2, z));
    const t = new THREE.TorusGeometry(r + 0.006, 0.005, 6, 24);
    const along = BRANCH_X.includes(x) ? 'z' : 'x';
    if (along === 'x') t.rotateY(Math.PI / 2);
    grey.push(t.translate(x, MAIN_Y, z));
    grey.push(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 12).translate(x, ROOM.h - 0.004, z));
  }
  const g = new THREE.Group(); g.name = 'pipes';
  const mRed = new THREE.Mesh(mergeGeometries(red), paint); mRed.castShadow = true; mRed.receiveShadow = true; g.add(mRed);
  const mGrey = new THREE.Mesh(mergeGeometries(grey), steel); mGrey.castShadow = true; g.add(mGrey);
  return { group: g, drops, valve: new THREE.Vector3(RISER.x + 0.02, VALVE_Y, RISER.z) };
}

// ---------- procedural emergency light (twin-spot) ----------
export function buildEmergencyLight() {
  const g = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({ color: 0xf2f2ef, roughness: 0.45, clearcoat: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.5, metalness: 0.4 });
  const lens = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 0.25, roughness: 0.1 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.085), body); box.position.set(0, 0, 0.0425); g.add(box);
  const bevel = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.02, 0.005), dark); bevel.position.set(0, -0.035, 0.087); g.add(bevel);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 6), new THREE.MeshBasicMaterial({ color: 0x33ff66 })); led.position.set(0.13, 0.03, 0.087); g.add(led);
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.11, -0.065, 0.06); g.add(arm);
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.012), dark); yoke.position.y = -0.02; arm.add(yoke);
    const head = new THREE.Group(); head.position.y = -0.055; head.rotation.x = 0.55; head.rotation.z = s * 0.35; arm.add(head);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.07, 24), body); can.rotation.x = Math.PI / 2; head.add(can);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.036, 24), lens); face.position.z = 0.036; head.add(face);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// Thin white backplate, shown only in real-room mode so wall items don't float.
export function backplate(w, h) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.8 }));
  m.position.z = -0.006; m.castShadow = true; m.userData.backplate = true; m.visible = false;
  return m;
}

// Places each loaded model. models: { name: THREE.Object3D (scene) }
// Returns { items: [{id, object, anchor}], instanced: Group }
export function placeEquipment(models, pipes) {
  const items = [];
  const fx = {};  // handles the fire scenario needs (bulbs, sprinkler drops)
  const root = new THREE.Group(); root.name = 'equipment';
  const shadowy = o => o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  const addItem = (id, obj, anchorLocal) => {
    shadowy(obj); root.add(obj); obj.userData.itemId = id;
    obj.traverse(c => { c.userData.itemId = id; });
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const anchor = anchorLocal || box.getCenter(new THREE.Vector3());
    items.push({ id, object: obj, anchor, box });
    return obj;
  };

  for (const [id, pl] of Object.entries(PLACES)) {
    if (pl.wall) {
      const src = id === 'emergency-light' ? buildEmergencyLight() : models[id].clone();
      const { p, r } = wallXform(pl.wall, pl.at[0], pl.at[1], 0.002);
      const holder = new THREE.Group(); holder.position.copy(p); holder.rotation.y = r; holder.add(src);
      const b = new THREE.Box3().setFromObject(src); const s = b.getSize(new THREE.Vector3());
      if (id !== 'exit-doors') { const bp = backplate(s.x + 0.06, s.y + 0.06); bp.position.y = (b.min.y + b.max.y) / 2; holder.add(bp); }
      addItem(id, holder);
    } else if (pl.floor) {
      const holder = new THREE.Group(); holder.position.set(pl.floor[0], 0, pl.floor[1]);
      holder.rotation.y = wallXform(pl.face, 0, 0).r + 0.35;
      holder.add(models[id].clone()); addItem(id, holder);
    } else if (pl.ceiling) {
      const holder = new THREE.Group();
      for (const [x, z] of pl.ceiling) { const m = models[id].clone(); m.position.set(x, ROOM.h, z); holder.add(m); }
      const [ax, az] = pl.ceiling[0];
      addItem(id, holder, new THREE.Vector3(ax, ROOM.h - 0.06, az));
    }
  }

  // Riser control valve: centre the model, flow axis vertical, stem into the room.
  {
    const inner = models['gate-valve'].clone();
    const wrap = new THREE.Group(); wrap.add(inner); inner.rotation.x = -Math.PI / 2;
    const c = new THREE.Box3().setFromObject(wrap).getCenter(new THREE.Vector3()); inner.position.sub(c);
    const holder = new THREE.Group(); holder.add(wrap); holder.rotation.y = -Math.PI / 2;
    holder.position.copy(pipes.valve);
    addItem('gate-valve', holder);
  }

  // Sprinkler heads (instanced) + a red glass bulb in each.
  {
    const sp = models['sprinkler'];
    const holder = new THREE.Group();
    sp.updateMatrixWorld(true);
    const parts = [];
    sp.traverse(o => { if (o.isMesh) parts.push(o); });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 1, roughness: 0.28 });
    // Plain transparent glass (transmission would force an extra full-scene render pass on the phone)
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xff2a1a, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.85, emissive: 0x500000 });
    const bulbGeo = new THREE.CapsuleGeometry(0.0028, 0.012, 4, 12);
    const n = pipes.drops.length;
    for (const part of parts) {
      const mat = Array.isArray(part.material) ? part.material.map(m => brassify(m, brass)) : brassify(part.material, brass);
      const im = new THREE.InstancedMesh(part.geometry, mat, n);
      pipes.drops.forEach((d, i) => { const m = new THREE.Matrix4().makeTranslation(d.x, d.y, d.z).multiply(part.matrixWorld); im.setMatrixAt(i, m); });
      im.castShadow = true; holder.add(im);
    }
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, n);
    pipes.drops.forEach((d, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(d.x, d.y - 0.03, d.z)));
    holder.add(bulbs); fx.bulbs = bulbs; fx.drops = pipes.drops;
    const near = pipes.drops.reduce((a, b) => (b.length() < a.length() ? b : a));
    addItem('sprinkler', holder, near.clone().add(new THREE.Vector3(0, -0.04, 0)));
  }
  return { root, items, fx };
}

function brassify(m, brass) {
  // The downloaded sprinkler's frame material is flat white after conversion; give it brass.
  const c = m.color ? m.color.getHSL({}) : { l: 1 };
  if (!m.map && c.l > 0.6) return brass;
  return m;
}
