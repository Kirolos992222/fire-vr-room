// All sounds are synthesised with Web Audio: no audio files to download.
let ctx = null, master = null, hum = null, muted = false;

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination);
  startHum();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
}
export const isMuted = () => muted;

function noiseBuffer(seconds, brown = false) {
  const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return b;
}

// Quiet room tone: ventilation-like brown noise plus a faint mains hum.
function startHum() {
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(4, true); src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
  const g = ctx.createGain(); g.gain.value = 0.05;
  src.connect(lp).connect(g).connect(master); src.start();
  const o = ctx.createOscillator(); o.frequency.value = 100; const og = ctx.createGain(); og.gain.value = 0.004;
  o.connect(og).connect(master); o.start();
  hum = { src, o };
}

// Electric fire bell: a striker hits the gong ~18 times a second.
export function playBell(seconds = 3.5) {
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.02, rate = 18, f0 = 980;
  const partials = [[1, 1], [2.32, 0.55], [4.25, 0.35], [6.63, 0.22], [9.38, 0.12]];
  const out = ctx.createGain(); out.gain.value = 0.0001;
  out.gain.exponentialRampToValueAtTime(0.32, t0 + 0.05);
  out.gain.setValueAtTime(0.32, t0 + seconds - 0.25);
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds + 0.6);
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
  out.connect(hp).connect(master);
  for (const [ratio, amp] of partials) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * ratio * (1 + (Math.random() - 0.5) * 0.004);
    const g = ctx.createGain(); g.gain.value = 0;
    // re-strike envelope on every hammer blow
    for (let t = t0; t < t0 + seconds; t += 1 / rate) {
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(amp * 0.25, t + 1 / rate - 0.002);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds + 0.6);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + seconds + 0.7);
  }
  // metallic click of the hammer
  const click = ctx.createBufferSource(); click.buffer = noiseBuffer(seconds + 0.1);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 2;
  const cg = ctx.createGain(); cg.gain.value = 0;
  for (let t = t0; t < t0 + seconds; t += 1 / rate) { cg.gain.setValueAtTime(0.12, t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.012); }
  click.connect(bp).connect(cg).connect(out); click.start(t0); click.stop(t0 + seconds + 0.1);
}

// Sprinkler spray: hiss of water through the deflector, with droplets.
export function playWater(seconds = 4) {
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.02;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(seconds + 1);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.6;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
  const g = ctx.createGain(); g.gain.value = 0.0001;
  g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.25);
  g.gain.setValueAtTime(0.5, t0 + seconds - 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds + 0.6);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 7; const lg = ctx.createGain(); lg.gain.value = 0.08;
  lfo.connect(lg).connect(g.gain); lfo.start(t0); lfo.stop(t0 + seconds + 0.6);
  src.connect(bp).connect(lp).connect(g).connect(master); src.start(t0); src.stop(t0 + seconds + 0.7);
  // splashes on the floor
  const sp = ctx.createBufferSource(); sp.buffer = noiseBuffer(seconds + 1, true);
  const sl = ctx.createBiquadFilter(); sl.type = 'lowpass'; sl.frequency.value = 900;
  const sg = ctx.createGain(); sg.gain.value = 0.0001; sg.gain.exponentialRampToValueAtTime(0.35, t0 + 0.4); sg.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds + 0.6);
  sp.connect(sl).connect(sg).connect(master); sp.start(t0); sp.stop(t0 + seconds + 0.7);
}

// Soft UI tick.
export function tick() {
  if (!ctx) return;
  const o = ctx.createOscillator(); o.frequency.value = 1500; const g = ctx.createGain();
  const t = ctx.currentTime; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  o.connect(g).connect(master); o.start(t); o.stop(t + 0.06);
}
