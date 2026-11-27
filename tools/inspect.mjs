import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import fs from 'fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const b = getBounds(scene);
  const dims = b.max.map((v,i)=> (v-b.min[i]).toFixed(3));
  let tris=0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const idx=p.getIndices(); const pos=p.getAttribute('POSITION'); tris += (idx?idx.getCount():pos.getCount())/3; }
  const tex = root.listTextures().map(t=>{const s=t.getSize(); return s?`${s[0]}`:'?'});
  console.log(`${f.padEnd(48)} dims(m) ${dims.join(' x ').padEnd(26)} tris ${Math.round(tris).toString().padStart(7)} mats ${root.listMaterials().length} tex[${tex.join(',')}] anim ${root.listAnimations().length} ${(fs.statSync(f).size/1e6).toFixed(1)}MB`);
}
