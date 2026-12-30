/* global document, window */
const root = document.documentElement;
const stage = document.querySelector('.stage');
const plates = [...document.querySelectorAll('.plate')];
const article = document.querySelector('article');
const next = document.querySelector('.next');
const sound = document.querySelector('#sound');
const volume = document.querySelector('#volume');
const status = document.querySelector('#sound-status');
const player = document.querySelector('.player');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

const windLevels = { title: 0.05, year: 0.05, road: 0.075, person: 0.1, now: 0.06, wind: 0.085 };
// A warm piano in G. Each event gives the MIDI pitch, seconds until
// the next key, and touch. The short gaps roll open intervals by hand.
// prettier-ignore
const phrase = [
  [55, 0.32, 0.67], [62, 0.74, 0.58], [71, 1.68, 0.77], [69, 0.82, 0.58], [67, 3.26, 0.77],
  [52, 0.33, 0.68], [59, 1.29, 0.51], [67, 0.86, 0.72], [71, 2.47, 0.59], [64, 2.65, 0.65],
  [48, 0.37, 0.65], [55, 0.67, 0.48], [64, 1.48, 0.79], [67, 1.62, 0.67], [62, 3.42, 0.67],
  [50, 0.46, 0.69], [57, 1.21, 0.53], [64, 1.62, 0.61], [62, 4.15, 0.64],
  [55, 0.34, 0.66], [62, 0.76, 0.53], [71, 1.6, 0.8], [74, 0.88, 0.52], [69, 3.23, 0.64],
  [52, 0.46, 0.6], [59, 1.19, 0.52], [67, 1.62, 0.72], [64, 3.55, 0.64],
  [48, 0.42, 0.72], [55, 1.25, 0.55], [62, 0.86, 0.66], [64, 2.52, 0.59],
  [55, 0.41, 0.67], [62, 1.32, 0.46], [67, 5.28, 0.68],
];
// Frequency ratio, relative amplitude and decay time constant in seconds.
const partials = [
  [1, 0.66, 0.89],
  [1.0018, 0.34, 0.71],
  [2.001, 0.49, 0.56],
  [3.004, 0.24, 0.36],
  [4.011, 0.14, 0.23],
  [5.019, 0.1, 0.135],
  [6.04, 0.055, 0.076],
  [8.08, 0.035, 0.038],
];
let scene = stage.dataset.state;
const portrait = window.matchMedia('(max-aspect-ratio: 1/1)');
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
let width, height, frame, previous;
let gust = 0;
let airTime = 0;
let inView = true;
let windSpeed = 0;
let lastPosition = 0;
const clamp = (value) => Math.max(0, Math.min(1, value));
function ramp(from, to, value) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

// 叶落成字. Keep the original lines intact for screen readers. Each character
// follows the same arc on a return scroll, even after a deep link or a resize.
const lines = [];
for (const verse of article.querySelectorAll('p.plate')) {
  const original = document.createElement('span');
  original.className = 'sr';
  original.append(...verse.childNodes);
  verse.append(original);
  for (const node of original.childNodes) {
    const text = node.textContent.trim();
    if (!text) continue;
    const line = document.createElement('span');
    line.className = 'line';
    line.setAttribute('aria-hidden', 'true');
    const letters = Array.from(text, (character, i) => {
      const glyph = document.createElement('span');
      glyph.textContent = character;
      line.append(glyph);
      const angle = Math.sin(character.codePointAt(0) + i * 2.4);
      glyph.style.setProperty('--sway', angle.toFixed(3));
      glyph.style.setProperty('--delay', (i * 33 + (1 + angle) * 26).toFixed(0) + 'ms');
      return { glyph, angle };
    });
    verse.append(line);
    lines.push({ line, letters });
  }
}

function driftLines(box) {
  // Trigger each line separately. If the reader stops halfway through a
  // stanza, the letters still have time to settle onto their baseline.
  const edge = portrait.matches ? 0.49 : 0.8;
  const centers = lines.map(({ line }) => {
    const rect = line.getBoundingClientRect();
    return (rect.top + rect.height / 2 - box.top) / box.height;
  });
  lines.forEach((row, i) => {
    const y = centers[i];
    const phase = y > edge ? 'waiting' : y < 0.12 ? 'leaving' : 'reading';
    if (phase === row.phase) return;
    row.phase = phase;
    row.line.dataset.phase = phase;
  });
}

// A brush across the final line sends a short ripple through the ink.
const closing = lines.at(-1);
function stirCoda(event) {
  if (reduced.matches || scene !== 'wind' || closing.phase !== 'reading') return;
  const rect = closing.line.getBoundingClientRect();
  if (Math.abs(event.clientY - rect.top - rect.height / 2) > rect.height) return;
  const point = (event.clientX - rect.left) / rect.width;
  if (point < -0.15 || point > 1.15) return;
  closing.letters.forEach(({ glyph, angle }, i) => {
    const distance = Math.abs(i + 0.5 - point * closing.letters.length);
    if (distance > 3 || glyph.getAnimations().length) return;
    glyph.animate(
      [
        { translate: '0 0' },
        { translate: `-${0.26 - distance * 0.065}em ${angle * 0.18}em`, offset: 0.28 },
        { translate: '0 0' },
      ],
      { duration: 950, delay: distance * 65, easing: 'ease-in-out' },
    );
  });
}
window.addEventListener('pointermove', stirCoda, { passive: true });
window.addEventListener('pointerdown', stirCoda, { passive: true });

// Measure the real verses, so reflow, size changes and fragment links all
// follow the same timeline. No scroll interception or synthetic page stops.
function readPosition() {
  const box = stage.getBoundingClientRect();
  const offset = box.top - article.getBoundingClientRect().top;
  const eye = box.top + box.height * (portrait.matches ? 0.26 : 0.46);
  const rects = plates.map((plate) => plate.getBoundingClientRect());
  driftLines(box);
  targetFrame = readingFrame(rects, box.top);
  const centers = rects.map((rect) => rect.top + rect.height / 2);
  let index = 0;
  for (let i = 1; i < centers.length; i++) {
    if (eye >= (centers[i - 1] + centers[i]) / 2) index = i;
  }
  article.style.setProperty('--offset', offset + 'px');
  next.hidden = offset > box.height * 0.09;
  if (!reduced.matches) gust = Math.min(1, gust + Math.abs(offset - lastPosition) / box.height);
  lastPosition = offset;
  const current = plates[index].dataset.scene;
  if (reduced.matches || !ctx) {
    updateSeason({ title: 0, year: 0, road: 1, person: 1.38, now: 1.8, wind: 2 }[current]);
  }
  if (current === scene) return;
  scene = current;
  stage.dataset.state = scene;
  if (scene === 'wind') gust = 1;
  else resetEnding();
  if (reduced.matches && ready) {
    ctx.clearRect(0, 0, width, height);
    farewell(0);
  }
  if (playing) scoreScene();
}

// The final two 32-frame sequences are small changes of posture in the breeze.
// They never affect where the reader is on the road.
const tileWidth = 192;
const tileHeight = 276;
const soleY = 264.48;
// The path uses the original photograph's coordinates, before viewport cropping.
const sheet = new window.Image();
const landscape = document.querySelector('.landscape');
const replay = document.querySelector('#replay');
// The light keeps changing after the figure has disappeared. The first
// interval reaches gold at the road stanza, the second ends on the last line.
const afternoon = document.querySelector('.late');
const evening = document.querySelector('.dusk');
let season = 0;
let targetSeason = 0;
function updateSeason(value) {
  season = value;
  afternoon.style.opacity = ramp(0.04, 0.96, season);
  evening.style.opacity = ramp(1.07, 1.94, season);
  const sunset = ramp(0.38, 1.92, season);
  const light = landscape.style;
  light.setProperty('--sun-x', (portrait.matches ? 97 - sunset * 18 : 92 - sunset * 7) + '%');
  light.setProperty('--sun-y', (portrait.matches ? 42 + sunset * 25 : 18 + sunset * 28) + '%');
  light.setProperty('--glow', 0.76 * ramp(0.03, 1, season) * (1 - ramp(1.32, 1.95, season)));
}

const endFrame = 504;
const pathWide = [
  [104, 0.718, 0.691, 0.261],
  [120, 0.712, 0.686, 0.254],
  [216, 0.648, 0.612, 0.176],
  [312, 0.59, 0.556, 0.102],
  [408, 0.558, 0.532, 0.052],
  [440, 0.562, 0.524, 0.038],
  [504, 0.601, 0.511, 0.016],
];
const pathTall = [
  [104, 0.643, 0.811, 0.123],
  [120, 0.634, 0.809, 0.12],
  [216, 0.537, 0.778, 0.085],
  [312, 0.436, 0.751, 0.049],
  [408, 0.38, 0.734, 0.025],
  [440, 0.391, 0.73, 0.018],
  [504, 0.467, 0.724, 0.008],
];
let shot;
let targetFrame = 0;
let position = 0;
let restPhase = 0;
let lastTarget = 0;
let pause = 0;
let direction = 1;
let landing = 0;
let ready = false;

// Cubic interpolation preserves velocity through each surveyed point on the bend.
function roadPoint(f) {
  const path = portrait.matches ? pathTall : pathWide;
  if (f <= path[0][0]) return path[0].slice(1);
  const i = path.findIndex((point) => point[0] >= f);
  const a = path[i - 1],
    b = path[i];
  const before = path[i - 2] || a,
    after = path[i + 1] || b;
  const span = b[0] - a[0],
    t = (f - a[0]) / span;
  return [1, 2, 3].map((k) => {
    const incoming = i === 1 ? 0 : (span * (b[k] - before[k])) / (b[0] - before[0]);
    const outgoing = (span * (after[k] - a[k])) / (after[0] - a[0]);
    return (
      a[k] + (b[k] - a[k]) * t * t * (3 - 2 * t) + t * (1 - t) * ((1 - t) * incoming - t * outgoing)
    );
  });
}

// Local coordinates in metres. The offline mesh renderer reads this same rig.
// Positive z points back towards the reader. Heel strikes alternate every 16 poses.
function shoeAt(pose, side) {
  const f = pose >= 216 ? 0 : pose;
  const age = (f - 120 + (side < 0 ? 16 : 0) + 128) % 32;
  const turn = ramp(152, 184, f);
  const yaw = -0.32 + turn * 1.11;
  const swing = clamp((age - 19) / 13);
  const reach = 0.54 - 0.065 * turn;
  const z = reach * ((age - 9) / 16 - 2 * ramp(0, 1, swing));
  const x = side * (0.055 + 0.014 * Math.sin(Math.PI * swing));
  const ankle = {
    x: x * Math.cos(yaw) - z * Math.sin(yaw),
    z: z * Math.cos(yaw) + x * Math.sin(yaw),
    yaw: yaw + 0.065 * side,
    lift: 0.035 * Math.sin(Math.PI * swing) ** 2,
    pitch:
      0.22 * ramp(16, 21, age) * (1 - ramp(21, 28, age)) -
      0.06 * (1 - ramp(0, 3, age) + ramp(28, 32, age)),
  };
  if (f >= 120) return ankle;

  // Plant the leading shoe diagonally, transfer weight, bring the other around.
  const lead = side > 0;
  const pivot = lead ? ramp(75, 90, f) : ramp(89, 104, f);
  const push = ramp(104, 120, f);
  const step = lead ? ramp(107, 120, f) : push;
  const targetX = lead ? -0.211 : -0.055;
  const targetZ = lead ? -0.163 : 0.052;
  const startYaw = -Math.PI + side * 0.154 + 0.27;
  const landing = lead ? -0.84 : -0.385;
  return {
    x:
      (0.002 - 0.082 * side) * (1 - pivot) +
      targetX * pivot +
      step * ((lead ? -0.043 : 0.022) - targetX),
    z: 0.101 * side * (1 - pivot) + targetZ * pivot + step * ((lead ? -0.306 : 0.242) - targetZ),
    yaw: startYaw + (landing - startYaw) * pivot + (lead ? 0.585 * step : 0),
    lift: 0.043 * Math.sin(Math.PI * pivot) + (lead ? 0.036 * Math.sin(Math.PI * step) : 0),
    pitch:
      0.09 * Math.sin(Math.PI * pivot) + (lead ? 0.12 * Math.sin(Math.PI * step) - 0.06 * step : 0),
  };
}

// The rig is rendered at 144 px per metre, with the road foreshortened in depth.
const depthScale = 0.18;
function ground(f) {
  const [u, v, size] = roadPoint(f);
  const scale = (shot.height * size) / 244;
  return { x: shot.x + u * shot.width, y: shot.y + v * shot.height, scale };
}

function sole(pose, side, scale) {
  const { x, z, yaw, lift, pitch } = shoeAt(pose, side);
  return {
    x: (x + 0.05 * Math.sin(yaw)) * 144 * scale,
    y: (z - 0.05 * Math.cos(yaw)) * 144 * scale * depthScale,
    air: ramp(0, 0.04, lift + 0.073 * Math.abs(pitch)),
    yaw,
  };
}

const route = [];
const prints = [];
function surveyRoad() {
  // Measure ground distance on each composition before choosing a pose.
  // Whole cycles at the two stanza boundaries keep the same leading foot.
  const phases = [];
  const stops = [];
  for (let f = 0; f <= endFrame; f++) {
    route[f] = ground(f);
    phases[f] = f;
    stops[f] = f;
  }
  for (const [start, end] of [
    [120, 216],
    [216, 408],
    [408, endFrame],
  ]) {
    const lengths = [0];
    for (let f = start + 1; f <= end; f++) {
      const a = route[f - 1],
        b = route[f];
      const distance = Math.hypot(b.x - a.x, (b.y - a.y) / depthScale);
      lengths.push(lengths[f - start - 1] + distance / (72 * (a.scale + b.scale)));
    }
    const length = lengths[end - start];
    const cycles = Math.max(1, Math.round(length / (start === 408 ? 0.95 : 1.08)));
    let f = start + 1;
    for (let i = 1; i <= cycles * 32; i++) {
      const d = (length * i) / (cycles * 32);
      while (f < end && lengths[f - start] < d) f++;
      const a = lengths[f - start - 1],
        b = lengths[f - start];
      stops[phases[start] + i] = f - 1 + (d - a) / (b - a);
    }
    for (f = start + 1; f <= end; f++) {
      phases[f] = phases[start] + Math.round((lengths[f - start] / length) * cycles * 32);
    }
  }

  function poseAt(n) {
    if (n < 120) return n;
    if (n < phases[408]) return 120 + ((n - 120) % 32);
    const bend = n - phases[408];
    return bend < 32 ? 152 + bend : 184 + (bend % 32);
  }
  // Put the shoe on the surveyed mark at mid-stance. Work backwards from
  // that fixed point to get the body origin throughout the planted step.
  prints.length = 0;
  for (let n = 104; n < phases[endFrame]; n += 16) {
    const side = (n - 120) % 32 ? -1 : 1;
    const mid = n === 104 ? n : n + 9;
    const contact = stops[n];
    const mark = ground(stops[mid]);
    const offset = sole(poseAt(mid), side, mark.scale);
    let x = mark.x + offset.x;
    let y = mark.y + offset.y;
    if (contact >= 408) {
      // Around the bend the feet have different headings. Carry the pivot
      // forward from the last shoe instead of snapping to the path tangent.
      const previous = prints[prints.length - 1];
      const scale = ground(stops[n + 1]).scale;
      const a = sole(poseAt(n + 1), -side, scale);
      const b = sole(poseAt(n + 1), side, scale);
      x = previous.x + b.x - a.x;
      y = previous.y + b.y - a.y;
    }
    prints.push({ x, y, side, size: mark.scale * 244, contact });
  }
  for (let f = 0; f < endFrame; f++) {
    const n = phases[f];
    const pose = poseAt(n);
    const point = route[f];
    point.pose = pose;
    if (n <= 104) continue;
    const index = Math.floor((n - 104) / 16);
    // Transfer the load during the three poses when both shoes touch.
    const weight = index === 0 ? 1 : ramp(0, 3, (n - 104) % 16);
    const lock = (mark, amount) => {
      const offset = sole(pose, mark.side, point.scale);
      point.x += (mark.x - offset.x) * amount;
      point.y += (mark.y - offset.y) * amount;
    };
    point.x = 0;
    point.y = 0;
    if (weight < 1) lock(prints[index - 1], 1 - weight);
    if (weight > 0) lock(prints[index], weight);
  }
}

function contactShadow(pose, side) {
  const { x, y, air, yaw } = sole(pose, side, 1);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(-depthScale * Math.cos(yaw), Math.sin(yaw)));
  ctx.scale(13 + 10 * Math.abs(Math.sin(yaw)) + 5 * air, 6.5 + 3 * air);
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, 'rgba(48, 30, 17, 0.74)');
  shade.addColorStop(0.48, 'rgba(48, 30, 17, 0.38)');
  shade.addColorStop(1, 'rgba(48, 30, 17, 0)');
  ctx.globalAlpha *= 1 - 0.87 * air;
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

const shadow = document.createElement('canvas');
shadow.width = tileWidth / 2;
shadow.height = tileHeight / 2;
const shade = shadow.getContext('2d');
let lastPose = -1;
function paintFigure(f) {
  const { x, y, scale } = route[f];
  let pose = route[f].pose;
  if (f === 0 || f === 53) pose = (f === 0 ? 216 : 248) + (Math.round(restPhase) % 32);
  const sx = (pose % 20) * tileWidth;
  const sy = Math.floor(pose / 20) * tileHeight;
  const distance = ramp(145, 442, f);
  const alpha = 1 - ramp(457, endFrame, f);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Project this frame's silhouette away from the light, anchored at the soles.
  if (shade) {
    if (pose !== lastPose) {
      shade.clearRect(0, 0, shadow.width, shadow.height);
      shade.drawImage(sheet, sx, sy, tileWidth, tileHeight, 0, 0, shadow.width, shadow.height);
      shade.globalCompositeOperation = 'source-in';
      const light = shade.createLinearGradient(0, 0, 0, shadow.height);
      light.addColorStop(0, 'rgba(46, 31, 21, 0.18)');
      light.addColorStop(0.7, 'rgba(34, 24, 15, 0.78)');
      light.addColorStop(1, 'rgb(23, 17, 12)');
      shade.fillStyle = light;
      shade.fillRect(0, 0, shadow.width, shadow.height);
      shade.globalCompositeOperation = 'source-over';
      lastPose = pose;
    }
    ctx.save();
    ctx.globalAlpha = (0.31 + 0.17 * ramp(0, 1, season)) * alpha * (1 - 0.46 * distance);
    ctx.filter = 'blur(' + Math.max(0.55, scale * 2.25) + 'px)';
    const length = ramp(0, 1.42, season);
    ctx.transform(1, 0, 0.76 + 0.78 * length, -0.22 - 0.13 * length, 0, 0);
    ctx.drawImage(shadow, -tileWidth / 2, -soleY, tileWidth, tileHeight);
    ctx.restore();
  }
  ctx.globalAlpha = alpha;
  contactShadow(pose, -1);
  contactShadow(pose, 1);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    sheet,
    sx,
    sy,
    tileWidth,
    tileHeight,
    -tileWidth / 2,
    -soleY,
    tileWidth,
    tileHeight,
  );
  // The figure is painted before the leaves. Pick up the field's warm light
  // on the sunward edge, then soften the contrast in the haze at the bend.
  // Keep the dress opaque until the last stretch of road.
  if (season > 0 || distance > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 1;
    const glow = ramp(0, 1.28, season);
    const air = ctx.createLinearGradient(-41, -90, 55, -131);
    air.addColorStop(0, 'rgba(200, 158, 119, ' + (0.05 * glow + 0.21 * distance) + ')');
    air.addColorStop(1, 'rgba(255, 207, 130, ' + (0.22 * glow + 0.16 * distance) + ')');
    ctx.fillStyle = air;
    ctx.fillRect(-tileWidth / 2, -soleY, tileWidth, tileHeight);
  }
  ctx.restore();
}
// Map reading positions, not time spent on the page, to the road. Each stop
// is measured against the same scroll margin used by the poem's anchor links.
function readingFrame(rects, top) {
  const margin = parseFloat(window.getComputedStyle(plates[1]).scrollMarginTop);
  const [, year, road, person, now, coda] = rects.map((rect) => rect.top - top - margin);
  const lastLine = coda + margin - parseFloat(window.getComputedStyle(plates[5]).scrollMarginTop);
  targetSeason = clamp(-year / (road - year)) + clamp(-road / (lastLine - road));
  const opening = top - rects[0].top;
  if (year > 0) {
    const approach = opening / (opening + year);
    return 53 * ramp(0.12, 0.97, approach);
  }
  if (road > 0) {
    const departure = -year / (road - year);
    // Hold the raised hand through the first stanza. Unwind before stepping.
    if (departure < 0.42) return 53 + 51 * ramp(0.09, 0.42, departure);
    return 104 + (112 * (departure - 0.42)) / 0.58;
  }
  if (person > 0) return 216 + (192 * -road) / (person - road);
  return 408 + 96 * clamp(-person / (now - person) / 0.62);
}

function actionAt(f) {
  if (f === 0) return 'facing';
  if (f <= 55) return 'wave';
  if (f < 104) return 'turn';
  if (f < 408) return 'walk';
  return f < endFrame ? 'bend' : 'gone';
}

// Let a suspended foot finish its step when the reader pauses. On resuming,
// wait for the text to catch up to that foot, or respond to a reversal at once.
function walkingTarget(dt) {
  const movement = targetFrame - lastTarget;
  lastTarget = targetFrame;
  if (movement) {
    pause = 0;
    if (direction !== Math.sign(movement)) landing = 0;
    direction = Math.sign(movement);
  }
  if (targetFrame < 120 || targetFrame >= 408) {
    landing = 0;
    return targetFrame;
  }
  if (landing && direction * (landing - targetFrame) > 0) return landing;
  landing = 0;
  if (Math.abs(position - targetFrame) > 0.5) return targetFrame;
  pause += dt;
  if (pause > 0.14) {
    const next = prints.findIndex((mark) => mark.contact >= targetFrame);
    const before = prints[next - 1].contact;
    const after = prints[next].contact;
    if (targetFrame - before > 3 && after - targetFrame > 0.5) {
      landing = direction > 0 ? after : before;
    }
  }
  return landing || targetFrame;
}

function farewell(dt) {
  if (!ready || !ctx) return;
  if (reduced.matches) {
    restPhase = 0;
    position = { title: 0, year: 48, road: 216, person: 408 }[scene] ?? endFrame;
  } else {
    // Let a tap on the first stanza finish the gesture at a natural pace.
    // A long jump or a backwards scroll catches up without a playback queue.
    const delta = walkingTarget(dt) - position;
    const resting = Math.round(position) === 0 || Math.round(position) === 53;
    if (resting && Math.abs(delta) < 0.5) {
      restPhase = (restPhase + dt * 8) % 32;
    } else if (restPhase && Math.abs(delta) < 65) {
      // Ease back to the matching pose before leaving a held gesture.
      const nearest = restPhase < 16 ? -restPhase : 32 - restPhase;
      restPhase = Math.abs(nearest) <= dt * 96 ? 0 : restPhase + Math.sign(nearest) * dt * 96;
    } else restPhase = 0;
    // A short scroll or replay gives the wave its full duration. If the
    // next stanza is already in view, follow it without a playback backlog.
    const distance = Math.abs(delta);
    const gesture = delta > 0 && targetFrame <= 55;
    const pace = gesture || landing ? 25 : delta < 0 ? 48 : position < 104 ? 27 : 35;
    const follow = gesture || landing ? 0 : distance * (1 - Math.exp(-(delta < 0 ? 9 : 6.5) * dt));
    // Keep the release of her hand legible on a one-stanza flick.
    let step = Math.max(pace * dt, follow);
    if (delta > 0 && position < 104 && targetFrame <= 230) {
      const hesitate = ramp(65, 71, position) * (1 - ramp(76, 81, position));
      step = Math.min(step, dt * (64 - 36 * hesitate));
    } else if (delta > 0 && targetFrame <= 230) {
      step = Math.min(step, dt * 80);
    }
    const change = restPhase ? 0 : Math.sign(delta) * Math.min(distance, step);
    position += change;
  }
  const f = Math.round(position);
  const action = actionAt(f);
  if (stage.dataset.action !== action) stage.dataset.action = action;
  paintTrail(position);
  if (f < endFrame) paintFigure(f);
}
replay.addEventListener('click', () => {
  document.querySelector('#stanza-year').scrollIntoView({ behavior: 'instant' });
  position = 0;
  updateSeason(0);
  restPhase = 0;
  sound.focus({ preventScroll: true });
  readPosition();
});

// A folded plane leaf, lit differently on either side of its midrib.
// Project the roll of each half, then turn the whole leaf about its stem.
const leaves = Array.from({ length: 27 }, (_, i) => ({
  seed: i * 2.4,
  threshold: (i + 0.5) / 27,
  depth: 0.2 + 0.8 * Math.random(),
  x: Math.random(),
  y: Math.random(),
}));
function drawLeaf(leaf, dt) {
  const { seed, depth } = leaf;
  const abundance = 0.06 + 0.94 * ramp(0.15, 1.33, season) - ramp(1.47, 1.94, season);
  const visible = ramp(leaf.threshold - 0.045, leaf.threshold + 0.045, abundance);
  if (!visible) return;
  const t = airTime * (1.1 + depth) + seed;
  const drift = Math.sin(t) * 0.049;
  leaf.y += dt * (0.037 + depth * 0.069 + Math.cos(t * 2) * 0.022);
  leaf.x -= dt * (0.016 + drift + windSpeed * depth * 0.16);
  if (leaf.y > 1 || leaf.x < -0.15) {
    leaf.x = 0.24 + Math.random() * 0.95;
    leaf.y = 0;
  }
  const x = leaf.x * width;
  const floor = (portrait.matches ? 0.73 : 0.51) + depth * (portrait.matches ? 0.29 : 0.51);
  const y = height * leaf.y * floor;
  const size = Math.min(height, width * 1.6) * (0.003 + 0.011 * depth * depth);
  const light = 0.5 + 0.5 * Math.sin(seed + t * 1.8);
  const fade = ramp(0, 0.12, leaf.y) * (1 - ramp(0.89, 1, leaf.y));
  blade(x, y, size, t * 0.9 + Math.sin(t) * 0.85, t, light, visible * fade * (0.32 + 0.43 * depth));
}
function blade(x, y, size, angle, t, light, alpha, flat = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, flat);
  ctx.rotate(angle);
  ctx.scale(size, size);
  ctx.globalAlpha = alpha;
  for (const side of [-1, 1]) {
    const roll = Math.cos(2 * t + side * 0.45);
    ctx.save();
    ctx.scale(side * roll, 1);
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(0.32, -0.38);
    ctx.lineTo(0.76, -0.51);
    ctx.lineTo(0.57, 0.04);
    ctx.lineTo(0.93, 0.2);
    ctx.lineTo(0.24, 0.56);
    ctx.lineTo(0, 0.48);
    ctx.closePath();
    ctx.fillStyle =
      'hsl(' +
      (29 + 9 * light + 42 * (1 - ramp(0.08, 0.81, season))) +
      ' 65% ' +
      (33 + 17 * light + side * roll * 12) +
      '%)';
    ctx.fill();
    if (size > 8) {
      ctx.strokeStyle = 'rgba(102,57,19,.44)';
      ctx.lineWidth = 0.04;
      ctx.beginPath();
      ctx.moveTo(0, -0.87);
      ctx.lineTo(0, 0.71);
      ctx.moveTo(0, 0.17);
      ctx.lineTo(0.63, -0.39);
      ctx.moveTo(0, 0.29);
      ctx.lineTo(0.72, 0.15);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
// The same surveyed path drives the soles, the marks they leave and the
// leaves that come to rest there. Scrubbing back uncovers the same prints.
function paintTrail(f) {
  for (let i = 0; i + 2 < prints.length; i++) {
    const { x, y, size, side } = prints[i + 1];
    const release = prints[i + 2].contact;
    if (release > 408 || f < release) break;
    const cover = ramp(388 + i * 2, 460 + i * 1.5, f);
    const strength = ramp(release + 2, release + 9, f) * (1 - cover);
    if (strength) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size * 0.061, size * 0.032);
      ctx.rotate(-0.58 + side * 0.17);
      ctx.globalAlpha = strength;
      ctx.beginPath();
      ctx.ellipse(0, -0.32, 0.37, 0.68, 0, 0, Math.PI * 2);
      ctx.ellipse(0.045 * side, 0.65, 0.27, 0.32, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(63,36,20,.27)';
      ctx.fill();
      ctx.lineWidth = 0.086;
      ctx.strokeStyle = 'rgba(255,222,158,.27)';
      ctx.stroke();
      ctx.restore();
    }
    // Each leaf tumbles in on its own arc before lying flat on the road.
    for (let j = 0; j < 2; j++) {
      const k = i * 2 + j;
      const arrival = 404 + 2 * i + 12 * j + 11 * Math.sin(k * 5);
      const t = ramp(arrival - 58, arrival + 26, f);
      if (t === 0) continue;
      const lift = 1 - t;
      const s = Math.max(2.8, size * 0.045);
      const scatter = ramp(448, 504, f);
      const sweep = scatter * (1 + Math.sin(k * 19.71)) * size;
      const rest = 1 - ramp(1.48, 1.87, season);
      blade(
        x + lift * size * (0.26 + 0.09 * Math.cos(k)) + (j - 0.5) * s - sweep * 0.17,
        y -
          lift * size * (0.46 + 0.17 * Math.sin(k)) +
          (j - 0.5) * s * 0.36 +
          sweep * 0.1 * Math.sin(9 * k),
        s,
        k * 2.21 + lift * 4,
        lift * 8,
        0.46 + 0.36 * Math.sin(k),
        0.76 * t * rest,
        0.42 + 0.58 * lift,
      );
    }
  }
}

// The wind travels from the branches to the sunlit field, then the road.
// Draw small moving tips at the painted boughs, leaving the tree trunks fixed.
function breeze() {
  const tall = portrait.matches;
  const energy = 0.36 + windSpeed;
  const time = airTime * 1.42;
  const autumn = ramp(0.05, 1.56, season);
  const shade = 1 - ramp(1.25, 2, season);
  if (!shade) return;
  ctx.save();
  ctx.translate(shot.x, shot.y);
  const w = shot.width,
    h = shot.height;
  const boughs = tall
    ? [
        [0.51, 0.524],
        [0.624, 0.5],
        [0.775, 0.52],
        [0.856, 0.49],
      ]
    : [
        [0.79, 0.133],
        [0.856, 0.175],
        [0.745, 0.242],
        [0.688, 0.325],
        [0.923, 0.28],
      ];
  ctx.lineWidth = 0.85;
  for (const [u, v] of boughs) {
    const x = w * u,
      y = h * v;
    const tilt = Math.sin(time + u * 14) * energy;
    const length = Math.min(w, h) * 0.054;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt * 0.102 - 0.39);
    ctx.globalAlpha = shade * 0.53;
    ctx.strokeStyle = 'rgb(69,53,31)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-length * 0.13, length * 0.4, length * 0.13, length);
    ctx.stroke();
    for (let i = 1; i <= 9; i++) {
      const side = i % 2 ? 1 : -1;
      const t = i / 10;
      ctx.beginPath();
      ctx.ellipse(
        (side * 0.093 - 0.26 * t + 0.39 * t * t) * length,
        t * length,
        length * 0.065,
        length * 0.16,
        side * (0.85 + tilt * 0.32 + 0.14 * Math.sin(i + time)),
        0,
        Math.PI * 2,
      );
      ctx.fillStyle =
        'hsl(' + (76 - autumn * 50) + ' 48% ' + (27 + 19 * Math.sin(i * 1.7) + autumn * 17) + '%)';
      ctx.fill();
    }
    ctx.restore();
  }
  for (let i = 0; i < 84; i++) {
    const t = i / 84;
    const x = w * ((tall ? 0.647 : 0.749) + t * (tall ? 0.188 : 0.14));
    const y = h * ((tall ? 0.745 : 0.55) + 0.017 * t + 0.012 * Math.sin(i * 13));
    const length = h * (0.006 + 0.015 * Math.cos(i * 3.7) ** 2);
    const lean =
      length * (0.16 * Math.sin(i * 9) - 0.3 * energy * (1 + Math.sin(time * 1.5 + t * 6)));
    ctx.globalAlpha = shade * 0.31;
    ctx.strokeStyle = i % 3 ? 'rgb(255,241,182)' : 'rgb(132,111,56)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x, y - length * 0.61, x + lean, y - length);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const depth = (i % 7) / 7;
    const sway = Math.sin(time + depth * 7 + i * 0.62);
    const x = w * ((tall ? 0.54 : 0.68) + 0.17 * Math.cos(i * 1.5) + 0.022 * sway * energy);
    const y = h * ((tall ? 0.81 : 0.66) + depth * (tall ? 0.17 : 0.34));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.27);
    ctx.scale(1, 0.19);
    const r = w * (0.034 + depth * 0.039);
    const penumbra = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    penumbra.addColorStop(0, 'rgba(54,37,24,.22)');
    penumbra.addColorStop(1, 'rgba(54,37,24,0)');
    ctx.fillStyle = penumbra;
    ctx.globalAlpha = shade * (0.71 + 0.29 * sway);
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  ctx.restore();
}

let emptyFor = 0;
function resetEnding() {
  emptyFor = 0;
  replay.hidden = true;
  delete stage.dataset.ending;
}
function ending(dt) {
  if (scene !== 'wind' || position < endFrame || !ready) return;
  emptyFor += dt;
  if (emptyFor < 0.38) return;
  if (!stage.dataset.ending) stage.dataset.ending = 'wind';
  if (emptyFor > 1.5 && replay.hidden) replay.hidden = false;
  // One last leaf crosses the spot where the girl stood at the opening.
  const t = clamp((emptyFor - 0.38) / 3.3);
  if (t >= 1) return;
  const [u, v, size] = roadPoint(104);
  const h = size * shot.height;
  const x = shot.x + u * shot.width + width * (0.24 - 0.59 * t) + h * 0.07 * Math.sin(11 * t);
  const y = shot.y + v * shot.height + h * (-0.58 + 0.88 * t + 0.073 * Math.sin(t * 14));
  blade(
    x,
    y,
    Math.min(17, width * 0.031),
    t * 8,
    t * 10,
    0.72,
    ramp(0, 0.12, t) * (1 - ramp(0.76, 1, t)),
  );
}
function animate(time) {
  if (time - previous >= 30) {
    const dt = Math.min(0.15, (time - previous) / 1000);
    previous = time;
    airTime += dt;
    gust *= Math.exp(-dt * 1.25);
    if (season !== targetSeason) {
      const diff = targetSeason - season;
      updateSeason(Math.abs(diff) < 0.002 ? targetSeason : season + diff * (1 - Math.exp(-6 * dt)));
    }
    const wind = ramp(0.08, 1.4, season);
    windSpeed = (0.16 + 0.84 * wind) * (gust + 0.22 * (1 + Math.sin(airTime * 0.74)));
    ctx.clearRect(0, 0, width, height);
    breeze();
    farewell(dt);
    for (const leaf of leaves) drawLeaf(leaf, dt);
    ending(dt);
  }
  frame = window.requestAnimationFrame(animate);
}
function updateAnimation() {
  window.cancelAnimationFrame(frame);
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  if (reduced.matches || document.hidden || !inView) {
    farewell(0);
    return;
  }
  previous = window.performance.now();
  frame = window.requestAnimationFrame(animate);
}
function resize() {
  const rect = landscape.getBoundingClientRect();
  const box = stage.getBoundingClientRect();
  shot = { x: rect.left - box.left, y: rect.top - box.top, width: rect.width, height: rect.height };
  if (!shot.height || !shot.width) return;
  landing = 0;
  pause = 0;
  surveyRoad();
  width = stage.clientWidth;
  height = stage.clientHeight;
  if (ctx) {
    const ratio = Math.min(2, window.devicePixelRatio);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  readPosition();
  updateSeason(!ready && !reduced.matches ? targetSeason : season);
  farewell(0);
}

// ---- Sound: off until the reader asks for it.
let audio;
let master;
let wind;
let music;
let windFilter;
let windPan;
let reverb;

let playing = false;
let changing = false;
let gustTimer;
let melodyTimer;

let step = 0;
const voices = new Set();

function updateMotion() {
  root.classList.toggle('motion-paused', reduced.matches);
  resetEnding();
  if (!reduced.matches && scene === 'wind' && position === endFrame) {
    // Resuming on the last line must not erase it and start the ending over.
    emptyFor = 4;
    stage.dataset.ending = 'wind';
  }
  if (reduced.matches)
    for (const animation of closing.line.getAnimations({ subtree: true })) animation.cancel();
  readPosition();
  updateAnimation();
}
function updateSound() {
  const label = playing ? '关闭风声与琴音' : '开启风声与琴音';
  sound.setAttribute('aria-label', label);
  sound.title = label;
  sound.setAttribute('aria-pressed', String(playing));
  volume.hidden = !playing;
}
function noiseBuffer(seconds) {
  const buffer = audio.createBuffer(1, audio.sampleRate * seconds, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let lastValue = 0;
  for (let i = 0; i < data.length; i++) {
    lastValue = (lastValue + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = lastValue * 3.5;
  }
  return buffer;
}
function impulse(seconds) {
  const length = audio.sampleRate * seconds;
  const buffer = audio.createBuffer(2, length, audio.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++)
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
  }
  return buffer;
}
function createAudio() {
  audio = new window.AudioContext();
  master = audio.createGain();
  master.gain.value = Number(volume.value) / 100;
  master.connect(audio.destination);
  music = audio.createGain();
  music.gain.value = scene === 'wind' ? 0 : 1;
  music.connect(master);
  reverb = audio.createConvolver();
  reverb.buffer = impulse(2.8);
  const wet = audio.createGain();
  wet.gain.value = 0.4;
  reverb.connect(wet).connect(music);

  const source = audio.createBufferSource();
  source.buffer = noiseBuffer(8);
  source.loop = true;
  windFilter = audio.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 480;
  windFilter.Q.value = 0.7;
  wind = audio.createGain();
  wind.gain.value = 0;

  windPan = audio.createStereoPanner();
  source.connect(windFilter).connect(wind).connect(windPan).connect(master);
  source.start();
}
function breathe() {
  if (!playing) return;
  const now = audio.currentTime;
  const level = windLevels[scene] ?? 0.06;
  wind.gain.setTargetAtTime(level * (0.6 + Math.random() * 0.8), now, 0.9 + Math.random());
  windFilter.frequency.setTargetAtTime(320 + Math.random() * 520, now, 1.2);
  windPan.pan.setTargetAtTime(Math.random() * 0.9 - 0.45, now, 1.6);
  gustTimer = window.setTimeout(breathe, 1800 + Math.random() * 2400);
}
function gale() {
  if (!playing || scene !== 'wind') return;
  const now = audio.currentTime;
  wind.gain.cancelScheduledValues(now);
  wind.gain.setTargetAtTime(0.19, now + 0.35, 0.8);
  wind.gain.setTargetAtTime(windLevels.wind, now + 2.4, 1.4);
  windFilter.frequency.cancelScheduledValues(now);
  windFilter.frequency.setTargetAtTime(1300, now, 0.6);
  windFilter.frequency.setTargetAtTime(520, now + 2.4, 1.6);
  windPan.pan.setTargetAtTime(0.55, now + 0.25, 0.52);
  windPan.pan.setTargetAtTime(-0.38, now + 1.28, 1.15);
}

function scoreScene() {
  window.clearTimeout(gustTimer);
  const now = audio.currentTime;
  music.gain.setTargetAtTime(scene === 'wind' ? 0 : scene === 'now' ? 0.55 : 1, now, 0.38);
  wind.gain.cancelScheduledValues(now);
  windFilter.frequency.cancelScheduledValues(now);
  windPan.pan.cancelScheduledValues(now);
  if (scene === 'wind') {
    window.clearTimeout(melodyTimer);
    melodyTimer = undefined;
    gale();
    gustTimer = window.setTimeout(breathe, 5000);
  } else {
    breathe();
    if (melodyTimer === undefined) melodyTimer = window.setTimeout(playNote, 520);
  }
}
function playNote() {
  if (!playing || scene === 'wind') return;
  const [pitch, gap, touch] = phrase[step++ % phrase.length];
  const frequency = 440 * 2 ** ((pitch - 69) / 12);
  const dusk = scene === 'person' || scene === 'now';
  const level = touch * (dusk ? 0.043 : 0.054);
  const now = audio.currentTime + 0.015;
  const pan = audio.createStereoPanner();
  pan.pan.value = (pitch - 61) * 0.013;
  pan.connect(music);
  pan.connect(reverb);
  // Two very slightly detuned strings, with a short, felted hammer attack.
  for (const [ratio, weight, decay] of partials) {
    const voice = audio.createOscillator();
    voice.frequency.value = frequency * ratio;
    const env = audio.createGain();
    env.gain.setValueAtTime(0, now);
    const peak = level * weight;
    env.gain.linearRampToValueAtTime(peak, now + 0.008);
    env.gain.exponentialRampToValueAtTime(peak * 0.58, now + 0.105);
    env.gain.setTargetAtTime(0, now + 0.105, decay);
    voice.connect(env).connect(pan);
    voices.add(voice);
    voice.onended = () => {
      voices.delete(voice);
      voice.disconnect();
      env.disconnect();
    };
    voice.start(now);
    voice.stop(now + 0.105 + 7 * decay);
  }
  const pause = dusk && gap > 0.5 ? 1.37 : 1;
  melodyTimer = window.setTimeout(playNote, gap * pause * 1000);
}
function stopAmbience() {
  window.clearTimeout(gustTimer);
  window.clearTimeout(melodyTimer);
  melodyTimer = undefined;

  for (const voice of voices) voice.stop();
  voices.clear();
}

sound.addEventListener('click', async () => {
  if (changing) return;
  changing = true;
  sound.setAttribute('aria-busy', 'true');
  try {
    status.className = 'sr';
    if (!audio) createAudio();
    if (playing) {
      playing = false;
      stopAmbience();
      await audio.suspend();
    } else {
      await audio.resume();
      if (document.hidden) {
        await audio.suspend();
        return;
      }
      playing = true;
      scoreScene();
    }
    status.textContent = playing ? '风声与琴音已开启' : '声音已关闭';
  } catch {
    playing = false;
    stopAmbience();
    if (audio) await audio.close().catch(() => {});
    audio = undefined;
    status.className = 'error';
    status.textContent = '声音暂时无法开启，仍可继续阅读。';
  } finally {
    changing = false;
    sound.removeAttribute('aria-busy');
    updateSound();
  }
});
volume.addEventListener('input', () => {
  if (master) master.gain.setTargetAtTime(Number(volume.value) / 100, audio.currentTime, 0.1);
});
reduced.addEventListener('change', updateMotion);
document.addEventListener('visibilitychange', () => {
  updateAnimation();
  if (document.hidden && playing) {
    playing = false;
    stopAmbience();
    void audio.suspend();
    updateSound();
    status.textContent = '离开页面后声音已暂停，请手动重新开启。';
  }
});
window.addEventListener('pagehide', () => {
  playing = false;
  stopAmbience();
  if (audio) void audio.suspend();
  updateSound();
});

root.classList.add('js');
resize();
if (ctx) {
  sheet.src = './assets/farewell.webp';
  const road = document.querySelector('.early img');
  Promise.all([sheet.decode(), road.decode()])
    .then(() => {
      // A deep link may open directly on the distant figure or the empty road.
      if (targetFrame > 104) position = targetFrame;
      ready = true;
      stage.classList.add('illustrated');
      updateMotion();
    })
    .catch(() => {
      // Preserve the original illustrated opening if the sprite cannot decode.
      document.querySelector('.early source').srcset = './assets/year-m.webp';
      road.src = './assets/year.webp';
    });
}
player.hidden = false;
updateSound();
updateMotion();
window.addEventListener('scroll', readPosition, { passive: true });
new window.ResizeObserver(resize).observe(stage);
new window.ResizeObserver(readPosition).observe(article);
new window.IntersectionObserver(([entry]) => {
  inView = entry.isIntersecting;
  updateAnimation();
}).observe(stage);
window.addEventListener('pointermove', (event) => {
  if (!reduced.matches) gust = Math.min(1, gust + Math.abs(event.movementX) / 400);
});
