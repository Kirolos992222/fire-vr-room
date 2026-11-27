// Fire scenario: a waste-bin fire → smoke reaches the ceiling → detector + alarm →
// the glass bulb in the sprinkler above bursts → only that head sprays → fire goes out.
// Triggered by the S Pen button (where Chrome passes it on) or the on-screen 🔥 button.
import * as THREE from 'three';

function blobTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) g.addColorStop(o, col);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function smokeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const r = 14 + Math.random() * 12, px = 64 + (Math.random() - 0.5) * 36, py = 64 + (Math.random() - 0.5) * 36;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  }
  // fade to fully transparent before the edge so no square outline shows
  x.globalCompositeOperation = 'destination-in';
  const m = x.createRadialGradient(64, 64, 20, 64, 64, 62); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = m; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createFire({ parent, fx, roomH, detectorPos, onStep, playBell, playWater }) {
  const group = new THREE.Group(); group.name = 'fire-scenario'; parent.add(group);

  // The sprinkler that will open: the one nearest the bin.
  const BIN = new THREE.Vector3(0.72, 0, -0.38);
  let headIdx = 0;
  fx.drops.forEach((d, i) => { if (Math.hypot(d.x - BIN.x, d.z - BIN.z) < Math.hypot(fx.drops[headIdx].x - BIN.x, fx.drops[headIdx].z - BIN.z)) headIdx = i; });
  const head = fx.drops[headIdx];
  const deflector = new THREE.Vector3(head.x, head.y - 0.055, head.z);
  const bulbMatrix = new THREE.Matrix4(); fx.bulbs.getMatrixAt(headIdx, bulbMatrix);

  // ---- metal waste bin with paper
  const bin = new THREE.Group(); bin.position.copy(BIN); group.add(bin);
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a3d40, metalness: 0.85, roughness: 0.45, side: THREE.DoubleSide });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.34, 40, 1, true), metal); wall.position.y = 0.17; bin.add(wall);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.12, 32), metal); bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.004; bin.add(bottom);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.006, 8, 48), metal); rim.rotation.x = Math.PI / 2; rim.position.y = 0.34; bin.add(rim);
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.95 });
  const paper = new THREE.Group(); bin.add(paper);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045 + Math.random() * 0.03, 0), paperMat);
    m.position.set((Math.random() - 0.5) * 0.17, 0.27 + Math.random() * 0.06, (Math.random() - 0.5) * 0.17);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0); m.scale.y = 0.6; paper.add(m);
  }
  bin.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  // ---- flames (additive sprites) + flickering light
  const flameTex = blobTexture([[0, 'rgba(255,255,240,1)'], [0.25, 'rgba(255,200,90,.9)'], [0.6, 'rgba(255,90,20,.35)'], [1, 'rgba(255,40,0,0)']]);
  const flames = [];
  for (let i = 0; i < 70; i++) {
    const m = new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
    const s = new THREE.Sprite(m); s.visible = false; group.add(s);
    flames.push({ s, age: 1, life: 1, v: new THREE.Vector3() });
  }
  const fireLight = new THREE.PointLight(0xff7a2a, 0, 5, 1.6); fireLight.position.set(BIN.x, 0.6, BIN.z); group.add(fireLight);

  // ---- smoke
  const smokeTex = smokeTexture();
  const smoke = [];
  for (let i = 0; i < 46; i++) {
    const m = new THREE.SpriteMaterial({ map: smokeTex, color: 0x4a4a48, depthWrite: false, transparent: true, opacity: 0 });
    const s = new THREE.Sprite(m); s.visible = false; group.add(s);
    smoke.push({ s, age: 99, life: 1, v: new THREE.Vector3(), rot: 0 });
  }

  // ---- water spray (streaks)
  const N = 650;
  const wpos = new Float32Array(N * 6), wvel = new Float32Array(N * 3), walive = new Uint8Array(N);
  const wgeo = new THREE.BufferGeometry(); wgeo.setAttribute('position', new THREE.BufferAttribute(wpos, 3));
  const water = new THREE.LineSegments(wgeo, new THREE.LineBasicMaterial({ color: 0xd6ecff, transparent: true, opacity: 0.6, depthWrite: false }));
  water.frustumCulled = false; group.add(water);
  const spawnDrop = i => {
    const az = Math.random() * Math.PI * 2, el = THREE.MathUtils.degToRad(12 + Math.random() * 62), sp = 2.2 + Math.random() * 2.4;
    wvel[i * 3] = Math.cos(az) * Math.cos(el) * sp; wvel[i * 3 + 1] = -Math.sin(el) * sp; wvel[i * 3 + 2] = Math.sin(az) * Math.cos(el) * sp;
    wpos[i * 6] = deflector.x; wpos[i * 6 + 1] = deflector.y - Math.random() * 0.05; wpos[i * 6 + 2] = deflector.z;
    walive[i] = 1;
  };
  const hideDrop = i => { walive[i] = 0; for (let k = 0; k < 6; k++) wpos[i * 6 + k] = 0; wpos[i * 6 + 1] = wpos[i * 6 + 4] = -50; };
  for (let i = 0; i < N; i++) hideDrop(i);
  // wet floor patch that spreads under the spray
  const wet = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: 0x1b2026, transparent: true, opacity: 0, roughness: 0.08, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  wet.rotation.x = -Math.PI / 2; wet.position.set(head.x, 0.002, head.z); wet.scale.setScalar(0.01); group.add(wet);

  // ---- smoke detector alarm LED
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshBasicMaterial({ color: 0x330000 }));
  led.position.set(detectorPos.x + 0.03, roomH - 0.05, detectorPos.z); group.add(led);

  // ---- state machine
  const st = { phase: 'idle', t: 0, I: 0, spraying: false, alarm: false, burst: false, wetR: 0, said: {} };
  const say = (key, text) => { if (!st.said[key]) { st.said[key] = true; onStep(text); } };

  function start() {
    if (st.phase !== 'idle') return false;
    Object.assign(st, { phase: 'burning', t: 0, I: 0, spraying: false, alarm: false, burst: false, said: {} });
    paperMat.color.set(0xe8e4da);
    say('start', '🔥 A fire starts in the waste bin.');
    return true;
  }
  function reset() {
    Object.assign(st, { phase: 'idle', t: 0, I: 0, spraying: false, alarm: false, burst: false, wetR: 0, said: {} });
    fx.bulbs.setMatrixAt(headIdx, bulbMatrix); fx.bulbs.instanceMatrix.needsUpdate = true;
    for (const f of flames) { f.s.visible = false; f.age = f.life; }
    for (const p of smoke) { p.s.visible = false; p.age = 99; }
    for (let i = 0; i < N; i++) hideDrop(i); wgeo.attributes.position.needsUpdate = true;
    wet.material.opacity = 0; wet.scale.setScalar(0.01); fireLight.intensity = 0;
    led.material.color.set(0x330000); paperMat.color.set(0xe8e4da);
    onStep('Reset. Press the pen button or 🔥 to start a fire.');
  }
  // pen / 🔥: start when idle, reset when finished
  function trigger() { if (st.phase === 'idle') return start(); if (st.phase === 'done') { reset(); return true; } return false; }

  const tmp = new THREE.Vector3();
  function update(dt, t) {
    if (st.phase === 'idle') return;
    st.t += dt;
    // timeline
    if (st.phase === 'burning') {
      st.I = Math.min(1, st.I + dt / 3.5);
      if (st.t > 3.2 && !st.alarm) { st.alarm = true; playBell(11); say('alarm', '💨 Smoke reaches the detector: the fire alarm sounds.'); }
      if (st.t > 7 && !st.burst) {
        st.burst = true; st.spraying = true; st.phase = 'spraying';
        const z = new THREE.Matrix4().makeScale(0, 0, 0); fx.bulbs.setMatrixAt(headIdx, z); fx.bulbs.instanceMatrix.needsUpdate = true;
        playWater(10);
        say('burst', '💥 Hot gas bursts the glass bulb, so only the sprinkler above the fire opens.');
      }
    } else if (st.phase === 'spraying') {
      st.I = Math.max(0, st.I - dt / 4.5);
      if (st.I === 0) say('out', '✅ Fire out. The other sprinklers stayed shut: only heads heated by the fire open.');
      if (st.t > 17) { st.spraying = false; st.phase = 'ending'; }
    } else if (st.phase === 'ending') {
      if (st.t > 20) { st.phase = 'done'; say('done', 'Press the pen button or 🔥 again to reset.'); }
    }
    // paper chars as it burns
    if (st.t > 0.5) paperMat.color.lerp(new THREE.Color(0x1a1612), Math.min(1, dt * 0.25));

    // flames
    const I = st.I;
    fireLight.intensity = I * (5 + Math.sin(t * 23) * 1.2 + Math.sin(t * 37) * 0.8);
    const spawn = I * 70 * dt * 1.6;
    let toSpawn = spawn + (Math.random() < spawn % 1 ? 1 : 0);
    for (const f of flames) {
      if (f.age >= f.life) {
        if (toSpawn >= 1) {
          toSpawn--; f.age = 0; f.life = 0.45 + Math.random() * 0.5;
          const r = Math.random() * 0.1 * (0.5 + I * 0.5), a = Math.random() * 6.283;
          f.s.position.set(BIN.x + Math.cos(a) * r, 0.3, BIN.z + Math.sin(a) * r);
          f.v.set((Math.random() - 0.5) * 0.15, 0.7 + Math.random() * 0.7 * I, (Math.random() - 0.5) * 0.15);
          f.size = (0.12 + Math.random() * 0.12) * (0.6 + 0.6 * I); f.s.visible = true;
        } else { f.s.visible = false; continue; }
      }
      f.age += dt; const k = f.age / f.life;
      f.s.position.addScaledVector(f.v, dt);
      f.s.position.x += Math.sin(t * 9 + f.size * 50) * 0.08 * dt;
      f.s.scale.setScalar(f.size * (k < 0.3 ? 0.6 + k * 1.6 : 1.4 - k));
      f.s.material.color.setRGB(1, 0.95 - k * 0.6, 0.7 - k * 0.65);
      f.s.material.opacity = (1 - k) * 0.9;
    }
    // smoke
    const smokeRate = (I * 9 + (st.phase === 'spraying' ? 4 * (1 - I) : 0) + (st.phase === 'ending' ? 1 : 0)) * dt;
    let sSpawn = smokeRate + (Math.random() < smokeRate % 1 ? 1 : 0);
    for (const p of smoke) {
      if (p.age >= p.life) {
        if (sSpawn >= 1 && st.phase !== 'done') {
          sSpawn--; p.age = 0; p.life = 6 + Math.random() * 3;
          p.s.position.set(BIN.x + (Math.random() - 0.5) * 0.1, 0.55, BIN.z + (Math.random() - 0.5) * 0.1);
          p.v.set((Math.random() - 0.5) * 0.1, 0.55 + Math.random() * 0.35, (Math.random() - 0.5) * 0.1);
          p.s.visible = true; p.s.material.rotation = Math.random() * 6;
          p.steam = st.phase !== 'burning' && Math.random() < 0.6;
          p.s.material.color.set(p.steam ? 0xbfc3c6 : 0x3f3f3d);
        } else { p.s.visible = false; continue; }
      }
      p.age += dt; const k = p.age / p.life;
      if (p.s.position.y > roomH - 0.25) { p.v.y = 0; tmp.set(p.s.position.x - BIN.x, 0, p.s.position.z - BIN.z).normalize().multiplyScalar(0.35); p.v.x = tmp.x; p.v.z = tmp.z; }
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.setScalar(0.25 + k * 1.3);
      p.s.material.opacity = Math.min(1, p.age * 2) * (1 - k) * (p.steam ? 0.28 : 0.5);
      p.s.material.rotation += dt * 0.2;
    }
    // detector LED blinks while the alarm is on
    led.material.color.set(st.alarm && st.phase !== 'done' && Math.floor(t * 3) % 2 ? 0xff1a00 : 0x330000);
    // water
    const g = 9.8, emit = st.spraying ? Math.floor(N * dt * 2.2) : 0; let emitted = 0;
    for (let i = 0; i < N; i++) {
      if (!walive[i]) { if (emitted < emit) { spawnDrop(i); emitted++; } else continue; }
      const o = i * 6, vo = i * 3;
      wvel[vo + 1] -= g * dt;
      wpos[o] += wvel[vo] * dt; wpos[o + 1] += wvel[vo + 1] * dt; wpos[o + 2] += wvel[vo + 2] * dt;
      wpos[o + 3] = wpos[o] - wvel[vo] * 0.022; wpos[o + 4] = wpos[o + 1] - wvel[vo + 1] * 0.022; wpos[o + 5] = wpos[o + 2] - wvel[vo + 2] * 0.022;
      if (wpos[o + 1] < 0.01) hideDrop(i);
    }
    wgeo.attributes.position.needsUpdate = true;
    // wet floor spreads while spraying
    if (st.spraying) { st.wetR = Math.min(1.25, st.wetR + dt * 0.5); wet.material.opacity = Math.min(0.32, wet.material.opacity + dt * 0.15); }
    wet.scale.setScalar(Math.max(0.01, st.wetR));
  }

  return { start, reset, trigger, update, state: st, binPos: BIN };
}
