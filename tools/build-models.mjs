// Normalises the raw downloaded models into phone-ready GLBs in models/.
// For each model: fix material format, strip animation, simplify heavy meshes,
// rotate so the front faces +Z and up is +Y, scale to real-world size (metres),
// move the pivot (floor items: bottom centre; wall items: back centre;
// ceiling items: top centre), shrink textures to WebP, and compress the meshes.
// usage: node tools/build-models.mjs [name ...]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { metalRough, prune, dedup, weld, simplify, textureCompress, meshopt, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';

// pivot: [x, y, z], each 'min' | 'center' | 'max' (taken from the bounds after rotation and scale)
// size: [axis, metres]: the real-world size of that axis after rotation
const FLOOR = ['center', 'min', 'center'];
const WALL = ['center', 'center', 'min'];
const WALL_FLOOR = ['center', 'min', 'min'];
const CEIL = ['center', 'max', 'center'];
const MODELS = {
  'sprinkler':      { src: 'sprinkler_head_without_bulb.glb', rot: [0, 0, 0],   size: ['y', 0.055], pivot: CEIL,  tex: 512 },
  'hose-cabinet':   { src: 'fire_hose_cabinet.glb',           rot: [0, -90, 0], size: ['y', 0.75],  pivot: WALL,  tex: 2048 },
  'ext-powder':     { src: 'fire_extinguisher.glb',           rot: [0, 0, 0],   size: ['y', 0.58],  pivot: FLOOR, tex: 2048 },
  'ext-co2':        { src: 'co2_fire_ext.glb',                rot: [0, 0, 0],   size: ['y', 0.68],  pivot: FLOOR, tex: 1024 },
  'smoke-detector': { src: 'apollo_smoke_detector.glb',       rot: [180, 0, 0], size: ['x', 0.10],  pivot: CEIL,  tex: 1024, simplify: 0.15 },
  'heat-detector':  { src: 'simple_smoke_detector.glb',       rot: [0, 0, 0],   size: ['x', 0.10],  pivot: CEIL,  tex: 1024 },
  'call-point':     { src: 'manual_emergency_fire_alarm_button.glb', rot: [0, -90, 0], size: ['y', 0.09], pivot: WALL, tex: 1024 },
  'alarm-bell':     { src: 'school_alarm_bell.glb',           rot: [0, 0, 0],   size: ['y', 0.28],  pivot: WALL,  tex: 1024, simplify: 0.35 },
  'exit-sign':      { src: 'exit_sign_board.glb',             rot: [0, 0, 0],   size: ['x', 0.45],  pivot: WALL,  tex: 2048 },
  'exit-doors':     { src: 'fire_escape__exit_doors.glb',     rot: [0, 90, 0],  size: ['y', 2.10],  pivot: WALL_FLOOR, tex: 1024 },
  'gate-valve':     { src: 'wedge_gate_valve.glb',            rot: [0, 0, 0],   size: ['y', 0.55],  pivot: FLOOR, tex: 1024 },
  'brigade-inlet':  { src: 'fire_department_connection_standpipe.glb', rot: [0, 0, 0], size: ['x', 0.40], pivot: WALL, tex: 1024 },
  'ceiling-lamp':   { src: 'lamp/hanging_industrial_lamp.gltf', rot: [0, 0, 0], size: ['y', 1.10],  pivot: CEIL,  tex: 1024 },
};

const AX = { x: 0, y: 1, z: 2 };
function quatFromEulerDeg([x, y, z]) {
  // XYZ order, matching three.js Euler default
  const [a, b, c] = [x, y, z].map(d => (d * Math.PI) / 360);
  const [c1, c2, c3, s1, s2, s3] = [Math.cos(a), Math.cos(b), Math.cos(c), Math.sin(a), Math.sin(b), Math.sin(c)];
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
fs.mkdirSync('models', { recursive: true });
const only = process.argv.slice(2);

for (const [name, cfg] of Object.entries(MODELS)) {
  if (only.length && !only.includes(name)) continue;
  const doc = await io.read('models-raw/' + cfg.src);
  const root = doc.getRoot();
  for (const a of root.listAnimations()) a.dispose();
  for (const s of root.listSkins()) s.dispose();

  const scene = root.getDefaultScene() || root.listScenes()[0];
  for (const s of root.listScenes()) if (s !== scene) s.dispose();
  root.setDefaultScene(scene);

  // Wrap every root node in one parent that carries rotation, scale and pivot offset.
  const wrap = doc.createNode(name);
  for (const child of scene.listChildren()) { scene.removeChild(child); wrap.addChild(child); }
  scene.addChild(wrap);

  wrap.setRotation(quatFromEulerDeg(cfg.rot));
  let b = getBounds(scene);
  const [axis, metres] = cfg.size;
  const k = metres / (b.max[AX[axis]] - b.min[AX[axis]]);
  wrap.setScale([k, k, k]);
  b = getBounds(scene);
  const t = cfg.pivot.map((p, i) => -(p === 'min' ? b.min[i] : p === 'max' ? b.max[i] : (b.min[i] + b.max[i]) / 2));
  wrap.setTranslation(t);

  const steps = [metalRough(), dedup(), weld()];
  if (cfg.simplify) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: cfg.simplify, error: 0.002 }));
  steps.push(
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [cfg.tex, cfg.tex], quality: 88 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await doc.transform(...steps);

  const out = `models/${name}.glb`;
  await io.write(out, doc);
  b = getBounds(doc.getRoot().getDefaultScene());
  const dims = b.max.map((v, i) => (v - b.min[i]).toFixed(3)).join(' x ');
  console.log(`${name.padEnd(15)} ${dims.padEnd(22)} ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`);
}
