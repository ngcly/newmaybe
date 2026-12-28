/* global document, window */
// 记忆里的雨巷. Scrolling walks deeper into a Jiangnan rain alley, then unfurls the scene into an
// aged candlelit book scroll. Rain, puddle ripples, lilac petals, and procedural ambience (layered
// rain, eave drips, and Karplus–Strong plucked pentatonic strings) are generated in the browser.
const root = document.documentElement;
const journey = document.querySelector('.journey');
const stage = document.querySelector('.stage');
const plates = [...document.querySelectorAll('.plate')];
const canvas = document.querySelector('.layer-rain');
const navigation = document.querySelector('.club-edition-nav');
const sound = document.querySelector('#sound');
const motion = document.querySelector('#motion');
const volume = document.querySelector('#volume');
const status = document.querySelector('#sound-status');
const player = document.querySelector('.reading-controls');
const options = document.querySelector('#player-options');
const panel = document.querySelector('#player-panel');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

// Share of the scroll track assigned to each of the 5 poetic acts.
const steps = [
  ['title', 0.12],
  ['alley', 0.22],
  ['lamp', 0.22],
  ['scroll', 0.22],
  ['coda', 0.22],
];
const rainCount = { title: 92, alley: 120, lamp: 150, scroll: 36, coda: 26 };
const rainSlant = { title: -0.16, alley: -0.2, lamp: -0.34, scroll: -0.14, coda: -0.12 };
const rainFilterHz = { title: 1120, alley: 1220, lamp: 1460, scroll: 540, coda: 460 };
const rainGainLevel = { title: 0.12, alley: 0.14, lamp: 0.17, scroll: 0.085, coda: 0.075 };

// 商/羽调式 (pentatonic, contemplative Jiangnan rain cadence; dots are rests)
const pitches = [146.83, 164.81, 196, 220, 261.63, 293.66, 329.63, 392];
const phrase = '4.32.1..2.0...5.43.2.1..3...4.32..0...6.54.3..2....';
const random = (min, max) => min + Math.random() * (max - min);

let scene = stage.dataset.state || 'title';
let paused = reduced.matches;

// ---- 雨润晕墨: split each verse into individually animated glyphs while preserving an intact
// hidden copy for screen readers.
for (const verse of document.querySelectorAll('.verse')) {
  const lines = [''];
  for (const node of verse.childNodes) {
    if (node.nodeName === 'BR') lines.push('');
    else lines[lines.length - 1] += node.textContent.replace(/\s+/g, '');
  }
  const reader = document.createElement('span');
  reader.className = 'visually-hidden';
  reader.textContent = lines.join('');
  const glyphs = document.createElement('span');
  glyphs.className = 'glyphs';
  glyphs.setAttribute('aria-hidden', 'true');
  let index = 0;
  for (const text of lines.filter(Boolean)) {
    const line = document.createElement('span');
    line.className = 'line';
    for (const character of text) {
      const glyph = document.createElement('span');
      glyph.className = 'glyph';
      glyph.textContent = character;
      for (const [name, value] of [
        ['--i', index++],
        ['--dx', `${random(-10, 10).toFixed(0)}px`],
        ['--dy', `${random(-26, -8).toFixed(0)}px`],
        ['--bx', `${random(-18, 22).toFixed(0)}px`],
        ['--by', `${random(18, 44).toFixed(0)}px`],
      ])
        glyph.style.setProperty(name, value);
      line.append(glyph);
    }
    glyphs.append(line);
  }
  verse.replaceChildren(reader, glyphs);
}
root.classList.add('js');

// ---- Scroll-driven 5-act choreography
const leaving = new Map();
function showPlate(name) {
  for (const plate of plates) {
    if (plate.dataset.scene === name) {
      window.clearTimeout(leaving.get(plate));
      plate.classList.remove('is-leaving');
      plate.classList.add('is-active');
    } else if (plate.classList.contains('is-active')) {
      plate.classList.replace('is-active', 'is-leaving');
      leaving.set(
        plate,
        window.setTimeout(() => plate.classList.remove('is-leaving'), 1500),
      );
    }
  }
}
function setScene(next) {
  scene = next;
  stage.dataset.state = next;
  showPlate(next);
  syncAudioScene();
}
function walkLength() {
  return Math.max(1, journey.offsetHeight - stage.offsetHeight);
}
function sceneAt(progress) {
  let end = 0;
  for (const [name, share] of steps) {
    end += share;
    if (progress < end) return name;
  }
  return steps[steps.length - 1][0];
}
let frame = 0;
function measure() {
  frame = 0;
  const progress = Math.min(1, Math.max(0, -journey.getBoundingClientRect().top / walkLength()));
  if (reduced.matches) stage.style.removeProperty('--walk');
  else stage.style.setProperty('--walk', progress.toFixed(4));
  const next = sceneAt(progress);
  if (next !== scene) setScene(next);
}
function schedule() {
  if (!frame) frame = window.requestAnimationFrame(measure);
}
function walkTo(id, smooth) {
  const plate = document.getElementById(id);
  if (!plate || !plates.includes(plate)) return false;
  let start = 0;
  for (const [name, share] of steps) {
    if (name === plate.dataset.scene) {
      start += share * 0.3;
      break;
    }
    start += share;
  }
  const top = window.scrollY + journey.getBoundingClientRect().top + start * walkLength();
  window.scrollTo({ top, behavior: smooth && !reduced.matches ? 'smooth' : 'auto' });
  return true;
}
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href*="#"]');
  if (!link || link.pathname !== window.location.pathname) return;
  if (walkTo(decodeURIComponent(link.hash.slice(1)), true)) {
    event.preventDefault();
    window.history.replaceState(null, '', link.hash);
  }
});
window.addEventListener('hashchange', () =>
  walkTo(decodeURIComponent(window.location.hash.slice(1)), true),
);

// ---- Canvas particle engine: multi-depth rain streaks, wet-stone ripples, lilac petals & candle dust
const ctx = canvas.getContext('2d');
const probeNames = ['rain', 'glint', 'ripple', 'petal', 'dust'];
const probes = probeNames.map((name) => {
  const el = document.createElement('i');
  el.className = `rain-probe probe-${name}`;
  el.setAttribute('aria-hidden', 'true');
  stage.append(el);
  return el;
});
let palette = ['', '', '', '', ''];
let width = 0;
let height = 0;
let running = false;
let onScreen = true;
let lastTime = 0;
let tick = 0;

const drops = [];
const ripples = [];
const petals = [];
const motes = [];
const hand = { x: -1e4, y: -1e4, vx: 0, energy: 0, time: 0 };

function resizeCanvas() {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  width = stage.clientWidth;
  height = stage.clientHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
function spawnDrop(randomY = false) {
  const depth = Math.random();
  return {
    x: random(-0.2, 1.2) * width,
    y: randomY ? random(0, height) : random(-140, -10),
    len: 12 + depth * 28,
    speed: 440 + depth * 560,
    alpha: 0.14 + depth * 0.34,
    width: 0.7 + depth * 0.85,
    depth,
  };
}
function addRipple(x, y, maxR = random(18, 42), warm = false, flat = true) {
  if (ripples.length > 42) ripples.shift();
  ripples.push({ x, y, r: 2, maxR, alpha: warm ? 0.55 : 0.36, warm, flat });
}
function addPetal(x = random(0.45, 1.05) * width, y = random(-20, 0.35 * height)) {
  if (petals.length > 18) return;
  petals.push({
    x,
    y,
    vx: random(-34, -10),
    vy: random(22, 48),
    rot: random(0, 6.28),
    spin: random(-1.8, 1.8),
    size: random(3.2, 5.8),
    alpha: random(0.28, 0.56),
  });
}
function addMote() {
  if (motes.length > 26) return;
  motes.push({
    x: random(0.15, 0.85) * width,
    y: random(0.15, 0.9) * height,
    vx: random(-8, 8),
    vy: random(-18, -5),
    r: random(1, 2.4),
    phase: random(0, 6.28),
  });
}

function drawFrame(now) {
  if (!running) return;
  const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000 || 0.016));
  lastTime = now;
  if (tick++ % 8 === 0) palette = probes.map((p) => window.getComputedStyle(p).color);

  const inScroll = scene === 'scroll' || scene === 'coda';
  const targetDrops = rainCount[scene] ?? 90;
  while (drops.length < targetDrops) drops.push(spawnDrop(drops.length < targetDrops * 0.8));
  if (drops.length > targetDrops) drops.length = targetDrops;

  hand.vx *= 0.04 ** dt;
  hand.energy *= 0.06 ** dt;
  const windOffset = Math.max(-0.42, Math.min(0.42, hand.vx / 1400));
  const slant = (rainSlant[scene] ?? -0.18) + windOffset;

  ctx.clearRect(0, 0, width, height);

  // Lantern warm-glow center in viewport coordinates for rain glint
  const lampX = width * 0.64;
  const lampY = height * 0.51;
  const lampRadius = Math.min(width, height) * 0.34;

  // 1. Multi-depth rain streaks
  ctx.lineCap = 'round';
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    const vx = d.speed * slant;
    d.x += vx * dt;
    d.y += d.speed * dt;

    // Alley floor splash & ripple
    const floorLine = height * (0.68 + d.depth * 0.3);
    if (!inScroll && d.depth > 0.52 && d.y >= floorLine) {
      if (Math.random() < 0.22) {
        const nearLamp = Math.abs(d.x - lampX) < width * 0.16;
        addRipple(d.x, floorLine, random(12, 26 + d.depth * 18), nearLamp, true);
      }
      drops[i] = spawnDrop(false);
      continue;
    }
    if (d.y > height + 30 || d.x < -120 || d.x > width + 120) {
      drops[i] = spawnDrop(false);
      continue;
    }
    const distLamp = Math.hypot(d.x - lampX, d.y - lampY);
    const inLampGlow = !inScroll && distLamp < lampRadius;
    ctx.strokeStyle = inLampGlow ? palette[1] : palette[0];
    ctx.globalAlpha = inScroll
      ? d.alpha * 0.42
      : inLampGlow
        ? Math.min(0.85, d.alpha * 1.65)
        : d.alpha;
    ctx.lineWidth = d.width;
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.len * slant, d.y - d.len);
    ctx.stroke();
  }

  // 2. Puddle & tap ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 2.6) + dt * 10;
    rp.alpha -= dt * 0.42;
    if (rp.alpha <= 0.01 || rp.r >= rp.maxR) {
      ripples.splice(i, 1);
      continue;
    }
    ctx.strokeStyle = rp.warm ? palette[1] : palette[2];
    ctx.globalAlpha = rp.alpha;
    ctx.lineWidth = rp.warm ? 1.25 : 0.95;
    ctx.beginPath();
    const rx = Math.max(0.5, rp.r);
    ctx.ellipse(rp.x, rp.y, rx, rp.flat ? rx * 0.25 : rx * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Drifting lilac petals in lamp & scroll acts
  if ((scene === 'lamp' || scene === 'scroll') && Math.random() < dt * 1.4) addPetal();
  for (let i = petals.length - 1; i >= 0; i--) {
    const p = petals[i];
    p.x += (p.vx + windOffset * 180 + Math.sin(now * 0.002 + p.rot) * 14) * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
    if (p.y > height + 20 || p.x < -40 || p.x > width + 40) {
      petals.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = palette[3];
    ctx.globalAlpha = p.alpha;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size, p.size * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Warm candlelit dust / incense motes in scroll & coda acts
  if (inScroll && motes.length < 22 && Math.random() < dt * 3) addMote();
  if (!inScroll && motes.length) motes.length = 0;
  for (let i = motes.length - 1; i >= 0; i--) {
    const m = motes[i];
    m.x += (m.vx + windOffset * 40 + Math.sin(now * 0.001 + m.phase) * 6) * dt;
    m.y += m.vy * dt;
    if (m.y < -10) {
      motes.splice(i, 1);
      continue;
    }
    ctx.fillStyle = palette[4];
    ctx.globalAlpha = 0.22 + 0.16 * Math.sin(now * 0.002 + m.phase);
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  window.requestAnimationFrame(drawFrame);
}

function updateRunning() {
  const next = onScreen && !paused && !reduced.matches && !document.hidden;
  if (next && !running) {
    running = true;
    lastTime = window.performance.now();
    window.requestAnimationFrame(drawFrame);
  } else if (!next && running) {
    running = false;
    if (reduced.matches) ctx.clearRect(0, 0, width, height);
  }
}

// ---- Tactile reader interaction: sweep bends the rain, tap drops a ripple & eave drip
let press;
stage.addEventListener('pointermove', (event) => {
  const box = stage.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  const elapsed = event.timeStamp - hand.time;
  if (hand.time && elapsed > 0 && elapsed < 120) {
    hand.vx = hand.vx * 0.55 + ((x - hand.x) / Math.max(8, elapsed)) * 420;
    hand.energy = Math.min(1400, Math.max(hand.energy, Math.abs(hand.vx)));
    swellRain(hand.energy);
  }
  hand.x = x;
  hand.y = y;
  hand.time = event.timeStamp;
});
stage.addEventListener('pointerleave', () => {
  hand.time = 0;
});
stage.addEventListener('pointerdown', (event) => {
  press = event.target.closest('.reading-controls, .cue')
    ? undefined
    : { x: event.clientX, y: event.clientY, time: event.timeStamp };
});
stage.addEventListener('pointerup', (event) => {
  if (
    running &&
    press &&
    Math.hypot(event.clientX - press.x, event.clientY - press.y) < 12 &&
    event.timeStamp - press.time < 450
  ) {
    const box = stage.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const inScroll = scene === 'scroll' || scene === 'coda';
    addRipple(x, y, inScroll ? 54 : 62, true, !inScroll);
    window.setTimeout(() => addRipple(x, y, inScroll ? 34 : 38, false, !inScroll), 110);
    if (scene === 'lamp' || scene === 'scroll') {
      for (let i = 0; i < 3; i++) addPetal(x + random(-24, 24), y + random(-16, 16));
    }
    playDrip((x / Math.max(1, width)) * 2 - 1);
  }
  press = undefined;
});

// ---- Procedural Web Audio: layered rain, eave drips & Karplus–Strong plucked pentatonic strings
let context;
let master;
let rainFilter;
let rainGain;
let shimmerGain;
let reverb;
let playing = false;
let changing = false;
let melodyTimer;
let dripTimer;
let step = 0;
let swelled = 0;
const strings = new Map();
const voices = new Set();

function updateMotion() {
  root.classList.toggle('motion-paused', paused);
  const label = reduced.matches ? '已减少动态' : paused ? '继续落雨' : '暂停落雨';
  motion.setAttribute('aria-label', label);
  motion.title = label;
  motion.setAttribute('aria-pressed', String(paused));
  motion.disabled = reduced.matches;
  updateRunning();
}
function updateSound() {
  const label = playing ? '关闭雨声与配乐' : '开启雨声与配乐';
  sound.setAttribute('aria-label', label);
  sound.title = label;
  sound.setAttribute('aria-pressed', String(playing));
}
function impulse(seconds) {
  const length = context.sampleRate * seconds;
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.8;
  }
  return buffer;
}
function pluck(frequency) {
  const rate = context.sampleRate;
  const length = Math.floor(rate * 4.2);
  const buffer = context.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  const period = Math.max(2, Math.round(rate / frequency));
  const ring = new Float32Array(period);
  let smooth = 0;
  for (let i = 0; i < period; i++) {
    smooth = smooth * 0.58 + (Math.random() * 2 - 1) * 0.42;
    ring[i] = smooth;
  }
  for (let i = 0, idx = 0; i < length; i++) {
    const next = (idx + 1) % period;
    const val = ring[idx];
    ring[idx] = (val + ring[next]) * 0.4986;
    data[i] = val;
    idx = next;
  }
  for (let i = 0; i < 110; i++) data[i] *= i / 110;
  const tail = Math.floor(rate * 0.55);
  for (let i = 0; i < tail; i++) data[length - 1 - i] *= i / tail;
  return buffer;
}
function createAudio() {
  context = new window.AudioContext();
  master = context.createGain();
  master.gain.value = Number(volume.value) / 100;
  master.connect(context.destination);

  reverb = context.createConvolver();
  reverb.buffer = impulse(2.6);
  const wet = context.createGain();
  wet.gain.value = 0.44;
  reverb.connect(wet).connect(master);

  // Pink-tinted rain noise buffer (two channels for subtle spatial width)
  const bufLen = context.sampleRate * 6;
  const rainBuf = context.createBuffer(2, bufLen, context.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = rainBuf.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.14) * 1.4;
    }
  }
  const rainSrc = context.createBufferSource();
  rainSrc.buffer = rainBuf;
  rainSrc.loop = true;

  rainFilter = context.createBiquadFilter();
  rainFilter.type = 'lowpass';
  rainFilter.frequency.value = rainFilterHz[scene] ?? 1120;
  rainGain = context.createGain();
  rainGain.gain.value = rainGainLevel[scene] ?? 0.12;
  rainSrc.connect(rainFilter).connect(rainGain).connect(master);

  // Secondary high rain shimmer that swells when the reader sweeps through rain
  const shimmerFilter = context.createBiquadFilter();
  shimmerFilter.type = 'bandpass';
  shimmerFilter.frequency.value = 2600;
  shimmerFilter.Q.value = 0.9;
  shimmerGain = context.createGain();
  shimmerGain.gain.value = 0.02;
  rainSrc.connect(shimmerFilter).connect(shimmerGain).connect(master);
  rainSrc.start();

  for (const f of pitches) strings.set(f, pluck(f));
}
function syncAudioScene() {
  if (!playing || !context || !rainFilter || !rainGain) return;
  const now = context.currentTime;
  rainFilter.frequency.setTargetAtTime(rainFilterHz[scene] ?? 1120, now, 1.1);
  rainGain.gain.setTargetAtTime(rainGainLevel[scene] ?? 0.12, now, 1.1);
}
function swellRain(energy) {
  if (!playing || !context || !shimmerGain || context.currentTime - swelled < 0.15) return;
  swelled = context.currentTime;
  const boost = 0.02 + Math.min(0.09, energy / 12000);
  shimmerGain.gain.cancelScheduledValues(swelled);
  shimmerGain.gain.setTargetAtTime(boost, swelled, 0.14);
  shimmerGain.gain.setTargetAtTime(0.02, swelled + 0.35, 0.9);
}
function playDrip(panValue = random(-0.65, 0.65)) {
  if (!playing || !context) return;
  const now = context.currentTime;
  const osc = context.createOscillator();
  const env = context.createGain();
  const pan = context.createStereoPanner();
  const base = random(820, 1480);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(base * 0.78, now);
  osc.frequency.exponentialRampToValueAtTime(base * 1.24, now + 0.065);
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(0.042, now + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  pan.pan.value = Math.max(-0.85, Math.min(0.85, panValue));
  osc.connect(env).connect(pan);
  pan.connect(master);
  pan.connect(reverb);
  osc.start(now);
  osc.stop(now + 0.2);
  osc.onended = () => {
    osc.disconnect();
    env.disconnect();
    pan.disconnect();
  };
}
function scheduleDrip() {
  if (!playing) return;
  playDrip();
  const gap = scene === 'scroll' || scene === 'coda' ? random(2400, 4800) : random(1200, 3200);
  dripTimer = window.setTimeout(scheduleDrip, gap);
}
function playNote() {
  if (!playing) return;
  const symbol = phrase[step++ % phrase.length];
  if (symbol === '.') return;
  const voice = context.createBufferSource();
  voice.buffer = strings.get(pitches[Number(symbol)]);
  const gain = context.createGain();
  gain.gain.value = 0.16 * (0.85 + Math.random() * 0.28);
  const pan = context.createStereoPanner();
  pan.pan.value = random(-0.35, 0.35);
  voice.connect(gain).connect(pan);
  pan.connect(master);
  pan.connect(reverb);
  voice.start();
  voices.add(voice);
  voice.onended = () => {
    voices.delete(voice);
    voice.disconnect();
    gain.disconnect();
    pan.disconnect();
  };
}
function stopMusic() {
  window.clearInterval(melodyTimer);
  window.clearTimeout(dripTimer);
  for (const voice of voices) {
    voice.stop();
    voice.disconnect();
  }
  voices.clear();
}

sound.addEventListener('click', async () => {
  if (changing) return;
  changing = true;
  sound.disabled = true;
  try {
    if (!context) createAudio();
    if (playing) {
      playing = false;
      stopMusic();
      await context.suspend();
    } else {
      await context.resume();
      playing = true;
      syncAudioScene();
      playNote();
      melodyTimer = window.setInterval(playNote, 960);
      dripTimer = window.setTimeout(scheduleDrip, 1100);
    }
    status.textContent = playing ? '雨声与配乐已开启' : '声音已关闭';
  } catch {
    playing = false;
    stopMusic();
    if (context) await context.close().catch(() => {});
    context = undefined;
    strings.clear();
    status.textContent = '声音暂时无法开启，仍可继续阅读。';
  } finally {
    changing = false;
    sound.disabled = false;
    updateSound();
  }
});
volume.addEventListener('input', () => {
  if (master) master.gain.setTargetAtTime(Number(volume.value) / 100, context.currentTime, 0.1);
});
motion.addEventListener('click', () => {
  paused = !paused;
  updateMotion();
});
reduced.addEventListener('change', () => {
  paused = reduced.matches;
  updateMotion();
  measure();
});
document.addEventListener('visibilitychange', () => {
  updateRunning();
  if (document.hidden && context && playing) {
    playing = false;
    stopMusic();
    void context.suspend();
    updateSound();
    status.textContent = '离开页面后声音已暂停，请手动重新开启。';
  }
});
window.addEventListener('pagehide', () => {
  playing = false;
  stopMusic();
  if (context) void context.suspend();
});

// ---- Player capsule hover/pin/keyboard accessibility (preserves Issue 001 contracts)
function setPanel(open) {
  panel.hidden = !open;
  options.setAttribute('aria-expanded', String(open));
}
let pinned = false;
options.addEventListener('click', () => {
  pinned = !pinned;
  setPanel(pinned);
});
player.addEventListener('pointerenter', (event) => {
  if (event.pointerType === 'mouse') setPanel(true);
});
player.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse' && !pinned && !panel.contains(document.activeElement))
    setPanel(false);
});
player.addEventListener('focusout', (event) => {
  if (!player.contains(event.relatedTarget) && !pinned) setPanel(false);
});
document.addEventListener('pointerdown', (event) => {
  if (!player.contains(event.target)) {
    pinned = false;
    setPanel(false);
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !panel.hidden) {
    pinned = false;
    setPanel(false);
    options.focus();
  }
});

function positionPlayer() {
  const navBottom = navigation ? Math.max(0, navigation.getBoundingClientRect().bottom) : 0;
  player.style.setProperty('--player-nav-bottom', `${navBottom}px`);
  stage.style.setProperty('--nav', `${navigation ? navigation.offsetHeight : 0}px`);
}
function resize() {
  positionPlayer();
  resizeCanvas();
  schedule();
}
window.addEventListener(
  'scroll',
  () => {
    positionPlayer();
    schedule();
  },
  { passive: true },
);
window.addEventListener('resize', resize);
new window.IntersectionObserver(([entry]) => {
  onScreen = entry.isIntersecting;
  updateRunning();
}).observe(stage);

showPlate(scene);
resize();
measure();
updateMotion();
updateSound();
player.hidden = false;
const opening = decodeURIComponent(window.location.hash.slice(1));
if (walkTo(opening, false))
  window.addEventListener('load', () => walkTo(opening, false), { once: true });
