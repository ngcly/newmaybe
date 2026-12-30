/* global document, window */
const root = document.documentElement;
const journey = document.querySelector('.journey');
const stage = document.querySelector('.stage');
const sound = document.querySelector('#sound');
const volume = document.querySelector('#volume');
const status = document.querySelector('#sound-status');
const player = document.querySelector('.reading-controls');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const rainFilterHz = { title: 1120, alley: 1220, lamp: 1460, scroll: 540, coda: 460 };
const rainGainLevel = { title: 0.12, alley: 0.14, lamp: 0.17, scroll: 0.085, coda: 0.075 };

// A low open fifth and small answers under the eaves. Each event gives
// the MIDI pitch, seconds to the next attack, and touch.
// prettier-ignore
const phrase = [
  [50, 0.84, 0.77], [57, 1.85, 0.85], [67, 1.05, 0.78], [65, 3.65, 0.66],
  [62, 1.28, 0.94], [57, 0.76, 0.63], [55, 4.68, 0.75],
  [48, 0.91, 0.66], [55, 1.87, 0.68], [62, 1.18, 0.9], [67, 3.34, 0.59],
  [65, 1.43, 0.78], [60, 0.94, 0.56], [62, 5.25, 0.86],
  [50, 1.04, 0.8], [57, 2.08, 0.68], [65, 1.08, 0.72], [69, 2.84, 0.6],
  [67, 0.92, 0.66], [62, 1.73, 0.76], [60, 4.7, 0.64],
  [55, 1.33, 0.78], [62, 1.06, 0.63], [65, 3.14, 0.71],
  [57, 1.53, 0.64], [62, 6.2, 0.76],
];
// Frequency ratio, relative amplitude and decay time constant in seconds.
const partials = [
  [1, 1, 0.86],
  [2.001, 0.45, 0.52],
  [3.004, 0.27, 0.31],
  [4.01, 0.08, 0.23],
  [5.016, 0.095, 0.13],
  [7.04, 0.052, 0.08],
];
const random = (min, max) => min + Math.random() * (max - min);

let scene = stage.dataset.state || 'title';
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const portrait = window.matchMedia('(max-aspect-ratio: 1/1)');
const lane = document.querySelector('.lane');
const book = document.querySelector('.book');
const header = document.querySelector('header');
const enter = document.querySelector('.enter');
const clamp = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => a + (b - a) * t;
function ease(a, b, value) {
  const x = clamp((value - a) / (b - a));
  return x * x * (3 - 2 * x);
}
const tau = Math.PI * 2;
let width,
  height,
  tall,
  onScreen = true,
  frame,
  lastTime,
  clock = 0,
  wind = 0;
let target = 0,
  progress = 0;
let street, desk;
let meeting = false;
let inkStart = null;
const anchors = [
  ['poem', 0.145],
  ['stanza-alley', 0.145],
  ['stanza-lamp', 0.308],
  ['stanza-scroll', 0.76],
  ['stanza-coda', 0.957],
];
// Keep native hash navigation and the original document order for readers without animation.
for (const [id] of anchors) {
  const node = document.getElementById(id);
  node.removeAttribute('id');
  const marker = document.createElement('span');
  marker.className = 'anchor';
  marker.id = id;
  journey.append(marker);
}
// Brush centre lines in a 100-unit em. Sweep them through the actual
// typeface, then lift the mask so even fallback fonts keep every serif.
const strokes = [
  '14 18L86 14|23 32L22 88|23 35L77 29 78 87 67 81|48 17L47 74|29 52L71 48|8 70L92 65',
  '22 22L78 17|10 45L91 39|50 19Q47 69 12 87|53 42L51 75Q50 89 85 82L87 69',
  '20 10L8 34 28 31|34 20L10 57 32 52|7 76L36 61|43 25L86 19|63 24L60 77|33 82L94 75',
  '9 18L19 27|5 36L40 33Q30 56 6 68|24 51L22 91|29 52L42 64|47 31L48 87|48 34L87 30 85 86|68 8L65 80|49 57L84 54|48 81L84 80',
  '12 13L23 23|6 38L19 46|10 83L27 57|40 17L84 13|30 42L94 36|62 17Q58 51 28 62|67 38Q79 56 94 56|56 57L54 89 43 82|39 66L30 83|67 64L76 80|79 64L91 78',
  '21 9L31 19|9 25L52 22|16 29L23 41|44 25L35 42|8 45L52 40|10 60L51 53|31 44L30 87 20 81|19 63L8 78|40 62L51 72|87 10L59 21|61 20Q61 75 43 89|60 40L94 33|79 40L78 90',
  '76 9L25 19|9 31L92 27|51 14L50 55|44 32Q29 51 5 59|58 30Q73 48 94 52|28 57L29 90|28 58L76 55 75 90|30 73L74 69|29 87L74 84',
];
function brushLetter(glyph, index) {
  const xmlns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(xmlns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  const mask = document.createElementNS(xmlns, 'mask');
  mask.id = 'stroke-' + index;
  svg.append(mask);
  const paths = strokes[index].split('|');
  paths.forEach((d, i) => {
    const path = document.createElementNS(xmlns, 'path');
    path.setAttribute('d', 'M' + d);
    path.setAttribute('pathLength', '1');
    path.style.setProperty('--at', index * 290 + (250 * i) / paths.length + 'ms');
    mask.append(path);
  });
  const text = document.createElementNS(xmlns, 'text');
  text.setAttribute('x', '50');
  text.setAttribute('y', '50');
  text.setAttribute('mask', 'url(' + window.location.href.split('#')[0] + '#' + mask.id + ')');
  text.textContent = glyph.textContent;
  svg.append(text);
  glyph.replaceChildren(svg);
}
const columns = [];
for (const stanza of document.querySelectorAll('.outside p, .inside p')) {
  const original = document.createElement('span');
  original.className = 'sr';
  original.append(...stanza.childNodes);
  stanza.append(original);
  for (const child of original.childNodes) {
    const text = child.textContent.trim();
    if (!text) continue;
    const line = document.createElement('span');
    line.className = 'column';
    line.setAttribute('aria-hidden', 'true');
    Array.from(text).forEach((letter, index) => {
      const glyph = document.createElement('span');
      glyph.textContent = letter;
      if (stanza.classList.contains('last') && strokes[index]) brushLetter(glyph, index);
      glyph.style.setProperty('--order', index);
      line.append(glyph);
    });
    columns.push(line);
    stanza.append(line);
  }
}
// The first lines dissolve in the rain; the last eight stay on the paper.
const arrives = [
  0.06, 0.089, 0.118, 0.222, 0.254, 0.282, 0.568, 0.616, 0.65, 0.692, 0.733, 0.805, 0.852, 0.91,
];
const departs = [0.173, 0.188, 0.206, 0.355, 0.382, 0.408];
function inscribe(p) {
  const next =
    p < 0.055 ? 'title' : p < 0.214 ? 'alley' : p < 0.533 ? 'lamp' : p < 0.8 ? 'scroll' : 'coda';
  const glance = !reduced.matches && p >= 0.296 && p < 0.323;
  if (scene !== next || meeting !== glance) {
    meeting = glance;
    scene = next;
    stage.dataset.state = scene;
    syncAudioScene();
  }
  const writing = p >= arrives.at(-1);
  if (!writing || reduced.matches) inkStart = null;
  else if (inkStart === null) inkStart = clock;
  const fade = ease(0, entrance, p);
  header.style.opacity = 1 - fade;
  header.style.translate = '0 ' + -fade * 3 + 'vh';
  enter.hidden = p > entrance;
  columns.forEach((column, i) => {
    const gone = i < departs.length && p > departs[i];
    column.classList.toggle('gone', gone);
    column.classList.toggle('wet', p >= arrives[i] && !gone);
  });
}
function place(image, ratio, zoom, ax, ay, paper = false) {
  const w = Math.min(Math.max(width, height * ratio), width * (paper ? 1.21 : 1.51)) * zoom;
  const h = Math.min(Math.max(height, width / ratio), height * (paper ? 1.13 : 1.34)) * zoom;
  const x = (width - w) * ax,
    y = (height - h) * ay;
  image.style.transform =
    'translate3d(' + x + 'px,' + y + 'px,0) scale(' + w / width + ',' + h / height + ')';
  return { x, y, w, h };
}
function compose(p) {
  inscribe(p);
  const tilt = ease(departure, 0.512, p);
  const inside = ease(0.491, 0.573, p);
  const walk = ease(0, 0.39, p);
  const ratio = tall ? 941 / 1672 : 1672 / 941;
  street = place(
    lane,
    ratio,
    1 + walk * 0.18 + tilt * 1.16,
    mix(0.46, 0.332, tilt),
    mix(0.48, 1, tilt),
  );
  desk = place(book, ratio, 1 + 0.047 * (1 - ease(0.55, 1, p)), 0.34, 0.15, true);
  const pageX = desk.x + desk.w * (tall ? 0.592 : 0.676);
  const pageY = desk.y + desk.h * 0.503;
  stage.style.setProperty('--page-x', width - pageX + 'px');
  stage.style.setProperty('--page-y', pageY + 'px');
  stage.style.setProperty('--shade', 1 - 0.85 * inside);
  // Let the paper surface through a widening wash around the fallen lilac.
  book.style.opacity = ease(0, 0.7, inside);
  const reach = inside * 180;
  book.style.maskImage =
    inside > 0 && inside < 1
      ? `radial-gradient(ellipse farthest-corner at 30% 62%, black ${reach - 80}%, transparent ${reach}%)`
      : 'none';
  // The reflection diffuses as the candle comes into focus.
  const haze = 1.15 * ease(0.445, 0.528, p) * (1 - inside);
  lane.style.filter = haze > 0.04 ? 'blur(' + haze + 'px)' : 'none';
  stage.dataset.view =
    inside === 1 ? 'desk' : tilt > 0 ? 'water' : p > 0.045 && p < departure ? 'crossing' : 'lane';
}
// Each still includes a complete stanza, even between the walking shots.
function stillAt(p) {
  if (p < 0.055) return 0;
  if (p < 0.214) return 0.145;
  if (p < 0.515) return 0.308;
  if (p < 0.8) return 0.76;
  return 0.957;
}
function measure() {
  target = clamp(-journey.getBoundingClientRect().top / Math.max(1, journey.offsetHeight - height));
  if (reduced.matches || !ctx || !onScreen) {
    progress = reduced.matches ? stillAt(target) : target;
    compose(progress);
    paint(0);
  }
}
function resize() {
  width = stage.clientWidth;
  height = stage.clientHeight;
  tall = portrait.matches;
  const ratio = Math.min(2, window.devicePixelRatio);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
  for (const [id, pos] of anchors)
    document.getElementById(id).style.top = pos * (journey.offsetHeight - height) + 'px';
  measure();
  compose(progress);
  paint(0);
}

// Each frame is projected at its own distance. The closer views keep the
// hand, bamboo ribs and folds sharp as the umbrellas pass one another.
// The watercolour rig turns into the alley in frames 0..57, meets the
// reader's eyes in 198..213, and passes on the left in 220..259.
const walkSheets = [
  { image: new window.Image(), file: 'mist', start: 0, cols: 10, rows: 8 },
  { image: new window.Image(), file: 'lilac', start: 80, cols: 10, rows: 10 },
  { image: new window.Image(), file: 'near', start: 180, cols: 7, rows: 6 },
  { image: new window.Image(), file: 'passing', start: 220, cols: 7, rows: 6 },
];
const pose = document.createElement('canvas');
pose.width = 560;
pose.height = 672;
const brush = pose.getContext('2d');
let drawnPose;

function drawPose(n) {
  if (!brush) return false;
  if (drawnPose === n) return true;
  const { image, start, cols, rows } = walkSheets.findLast((sheet) => n >= sheet.start);
  if (!image.naturalWidth) return false;
  drawnPose = undefined;
  brush.clearRect(0, 0, pose.width, pose.height);
  brush.globalCompositeOperation = 'source-over';
  brush.globalAlpha = 1;
  const sw = image.naturalWidth / cols,
    sh = image.naturalHeight / rows;
  const index = n - start;
  brush.drawImage(
    image,
    (index % cols) * sw,
    Math.floor(index / cols) * sh,
    sw,
    sh,
    0,
    0,
    pose.width,
    pose.height,
  );
  // Atmospheric rain-mist softens distant ink contrast without making her translucent.
  if (n < 168) {
    brush.globalCompositeOperation = 'source-atop';
    brush.globalAlpha = 0.54 * (1 - ease(0, 168, n));
    brush.fillStyle = 'rgb(176, 194, 208)';
    brush.fillRect(0, 0, pose.width, pose.height);
  }
  drawnPose = n;
  return true;
}

const entrance = 0.026;
const departure = 0.384;
const lastPose = 259;
const walkKnots = [
  [entrance, 0],
  [0.084, 55],
  [0.145, 112],
  [0.25, 180],
  [0.296, 198],
  [0.323, 213],
  [departure, lastPose],
];
const knotSlopes = walkKnots.map(([p, n], i, arr) => {
  if (i === 0) return (arr[1][1] - n) / (arr[1][0] - p);
  if (i === arr.length - 1) return (n - arr[i - 1][1]) / (p - arr[i - 1][0]);
  const s0 = (n - arr[i - 1][1]) / (p - arr[i - 1][0]);
  const s1 = (arr[i + 1][1] - n) / (arr[i + 1][0] - p);
  return (2 * s0 * s1) / (s0 + s1);
});

function poseAtProgress(p) {
  if (p <= entrance) return 0;
  if (p >= departure) return lastPose;
  let i = 1;
  while (i < walkKnots.length - 1 && p > walkKnots[i][0]) i++;
  const [p0, n0] = walkKnots[i - 1];
  const [p1, n1] = walkKnots[i];
  const span = p1 - p0;
  const t = (p - p0) / span;
  const t2 = t * t,
    t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * n0 +
    (t3 - 2 * t2 + t) * span * knotSlopes[i - 1] +
    (-2 * t3 + 3 * t2) * n1 +
    (t3 - t2) * span * knotSlopes[i]
  );
}

// The rig and the stones use the same camera. Each foot stays at its
// mid-stance world coordinate while the hips move over it. The canvas zoom
// applies to both, including when scrolling backwards.
function depth(n) {
  return 2.96 + 0.033 * (204 - n) + 0.00042 * Math.max(0, 195 - n) ** 2;
}
function track(n) {
  return (
    2.05 * (1 - ease(-6, 57, n)) - 0.74 * ease(47, 181, n) - 0.00044 * Math.max(0, n - 207) ** 2
  );
}

// Occlude behind the painted plaster wall at the distant bend so her parasol
// rim emerges first, followed by her turning figure stepping into the lane.
const cornerClipWide = [
  [0, 0],
  [0.382, 0],
  [0.395, 0.418],
  [0.406, 0.428],
  [0.401, 0.454],
  [0.4175, 0.463],
  [0.4175, 0.531],
  [0.433, 0.558],
  [1, 0.59],
  [1, 1],
  [0, 1],
];
const cornerClipTall = [
  [0, 0],
  [0.735, 0],
  [0.738, 0.376],
  [0.7565, 0.39],
  [0.7565, 0.478],
  [0.786, 0.504],
  [1, 0.54],
  [1, 1],
  [0, 1],
];

function clipDistantCorner(n) {
  const { x, y, w, h } = street;
  const poly = tall ? cornerClipTall : cornerClipWide;
  // Release the far wall only after the umbrella has rounded the corner.
  const clearance = h * 0.08 * ease(44, 64, n);
  ctx.beginPath();
  for (let i = 0; i < poly.length; i++) {
    const px = x + poly[i][0] * w + (poly[i][0] > 0 ? clearance : 0),
      py = y + poly[i][1] * h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.clip();
}

function passerby(p) {
  if (p <= entrance || p >= departure) return;
  const position = poseAtProgress(p);
  // Advance the projection and the painted joints on the same frame.
  const n = Math.round(position);
  const { x, y, w, h } = street;
  const origin = x + (tall ? 0.716 : 0.4) * w;
  const horizon = y + (tall ? 0.432 : 0.488) * h;
  const unitAt = (at) => ((tall ? 0.69 : 0.76) * h) / depth(at);
  const unit = unitAt(n);
  // The original 640 × 768 drawing has 280 units per metre. Its ground
  // origin is offset to leave room for the left edge of the canopy.
  const dw = (640 / 280) * unit;
  const dh = (768 / 280) * unit;
  const inset = 320 / 280 + 0.19;
  const overhang = origin + (track(lastPose) + 640 / 280 - inset) * unitAt(lastPose);
  const exit = Math.max(0, overhang + 1) * ease(226, lastPose, n);
  const left = origin + (track(n) - inset) * unit - exit;
  const top = horizon - 0.93 * unit;
  if (left > width || left + dw < 0 || !drawPose(n)) return;

  const ripples = ease(38, 91, position);
  const step = Math.floor((n - 4) / 16);
  const strike = 4 + step * 16;
  // The nearest toe is the reflection line. Let the other shoe take over
  // as it swings past, before the next heel lands.
  const feet = horizon + 1.44 * unitAt(strike + 11 + 16 * ease(10, 16, n - strike));
  ctx.save();
  if (n < 64) clipDistantCorner(n);

  // Wet-stone reflection broken by raindrops and breeze.
  if (feet < height && ripples > 0) {
    const { width: sw, height: sh } = pose;
    const sole = Math.min(sh, ((feet - top) / dh) * sh);
    const strip = sh / 96;
    for (let j = 0; j + strip <= sole; j += strip) {
      const depth = j / sole;
      const dy = ((j * dh) / sh) * 0.86;
      if (feet + dy > height) break;
      const r = clock * 3 + depth * 38;
      const dx = (Math.sin(r) + 0.65 * Math.cos(2.7 * r) + Math.sin(j * 2.7)) * (1 + depth * 4.5);
      ctx.globalAlpha = ripples * (0.5 - 0.36 * depth) * (0.85 + 0.15 * Math.cos(j * 1.3));
      ctx.drawImage(
        pose,
        0,
        sole - j - strip,
        sw,
        strip,
        left + dx,
        feet + dy,
        dw,
        ((strip * dh) / sh) * 0.86 + 0.5,
      );
    }
  }

  // Heel strikes start on frame 4, alternating every 16 frames. Each foot
  // supports the body for 20 frames, with four frames of double support.
  for (let i = step; i >= Math.max(2, step - 1); i--) {
    const contact = 4 + i * 16;
    const age = position - contact;
    if (age < 0 || age >= 28) continue;
    const mid = contact + 7;
    const scale = unitAt(mid);
    const xFoot = origin + (track(mid) + (i % 2 ? 0.054 : -0.054)) * scale;
    const yFoot = horizon + 1.44 * scale;
    if (yFoot > height + 4) continue;
    if (age < 20) {
      ctx.save();
      ctx.globalAlpha = ripples * (1 - ease(14, 20, age));
      ctx.translate(xFoot, yFoot);
      ctx.scale(1, 0.36);
      const radius = Math.max(3, scale * 0.105);
      const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      shade.addColorStop(0, 'rgba(20, 27, 35, 0.61)');
      shade.addColorStop(1, 'rgba(24, 32, 42, 0)');
      ctx.fillStyle = shade;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.restore();
    }
    ctx.globalAlpha = ripples;
    ring(xFoot, yFoot, scale * 0.27, age / 28, 0.58);
  }

  ctx.globalAlpha = 1;
  ctx.drawImage(pose, left, top, dw, dh);
  ctx.restore();
}

function light(x, y, r, alpha) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, 'rgba(255,216,135,' + alpha + ')');
  glow.addColorStop(1, 'rgba(255,175,76,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function ring(x, y, r, t, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.26);
  for (const gap of [0, 0.19]) {
    if (t < gap) continue;
    ctx.beginPath();
    ctx.arc(0, 0, r * Math.sqrt(t - gap), 0, tau);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(36,57,66,' + alpha * (1 - t) * 0.6 + ')';
    ctx.stroke();
    ctx.translate(0, 2.2);
    ctx.strokeStyle = 'rgba(246,242,222,' + alpha * (1 - t) + ')';
    ctx.stroke();
  }
  ctx.restore();
}
const drops = Array.from({ length: 335 }, () => ({
  x: Math.random(),
  y: Math.random(),
  z: Math.random(),
}));
const splashes = [];
function rain(dt, p) {
  const gust = ease(0.235, 0.358, p);
  const slant = -0.092 - 0.135 * gust + 0.035 * Math.sin(clock * 1.4) + wind;
  const lx = street.x + (tall ? 0.255 : 0.269) * street.w;
  const ly = street.y + (tall ? 0.38 : 0.32) * street.h;
  light(lx, ly, 0.158 * height, 0.24 + 0.045 * Math.sin(clock * 2.1));
  // Ripples narrow with distance and stay on the wet stones.
  for (let i = 0; i < 42; i++) {
    const d = drops[i + 170],
      t = (clock * (0.74 + d.z * 0.38) + i * 0.618) % 1;
    const depth = 0.5 + 0.48 * Math.sin(3.96 * i);
    const center = tall ? 0.58 : 0.45;
    const x = street.x + street.w * (center + (0.14 + 0.24 * depth) * Math.sin(i * 82.13));
    const y = street.y + street.h * (0.628 + 0.376 * depth);
    ring(x, y, 8 + depth * street.h * 0.028, t, 0.58);
  }
  passerby(p);
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    if (i > width * 0.21 + height * 0.12) break;
    const fall = dt * (0.61 + 1.2 * d.z);
    d.y = (d.y + fall) % 1;
    d.x = (d.x + (fall * slant * height) / width + 2) % 1;
    const x = d.x * width,
      y = d.y * (height + 30) - 15;
    const length = 4 + 24 * d.z * d.z;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length * slant, y + length);
    ctx.lineWidth = 0.42 + d.z * 0.63;
    ctx.strokeStyle =
      Math.abs(x - lx) < height * 0.09 && Math.abs(y - ly) < height * 0.18
        ? 'rgba(255,232,177,.64)'
        : 'rgba(220,236,239,' + (0.18 + 0.26 * d.z) + ')';
    ctx.stroke();
  }
  for (let i = splashes.length - 1; i >= 0; i--) {
    const s = splashes[i],
      t = (clock - s.born) / 1.42;
    if (t >= 1) splashes.splice(i, 1);
    else ring(s.x, s.y, 66, t, 1);
  }
}
// The underside of the reader's umbrella lifts out of view as we look down.
function shelter(p) {
  const span = width / 11;
  const lift = ease(0.352, 0.428, p);
  const duck = ease(0.293, 0.35, p) * (1 - ease(0.35, 0.398, p));
  const hem =
    height * (0.044 - lift * 0.23 - 0.23 * (1 - ease(0.013, 0.098, p))) +
    3 * Math.sin(clock * 0.91 + p * 38);
  const edge = (u) =>
    hem +
    height * duck * (tall ? 0.168 : 0.202) * Math.max(0, 1 - u * 1.8) +
    height * (0.238 * (u - 0.54) ** 2 + 0.003 * Math.sin(u * 11 + clock * 0.62));
  ctx.save();
  for (let i = -3; i < 14; i++) {
    const x = span * (i + 0.24),
      y = edge(x / width),
      end = edge((x + span) / width);
    ctx.beginPath();
    ctx.moveTo(width * 0.49, -height * 0.38);
    ctx.lineTo(x, y);
    ctx.quadraticCurveTo(x + span * 0.5, (y + end) / 2 - span * 0.047, x + span + 0.5, end);
    ctx.closePath();
    const shade = ctx.createLinearGradient(x, 0, x + span, y);
    shade.addColorStop(0, 'rgba(45,31,26,.93)');
    shade.addColorStop(0.82, 'rgba(136,91,54,.88)');
    shade.addColorStop(1, 'rgba(61,42,29,.97)');
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.strokeStyle = 'rgba(38,26,16,.76)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242,178,108,.42)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x + 2, y - 2);
    ctx.lineTo(width * 0.49, -height * 0.38);
    ctx.moveTo(x + 1, y - 3);
    ctx.quadraticCurveTo(x + span * 0.5, (y + end) / 2 - span * 0.047 - 4, x + span, end - 3);
    ctx.stroke();
    const t = (clock * 0.53 + i * 0.381 + 2) % 1;
    if (y < 0) continue;
    const drip = y + Math.pow(Math.max(0, t - 0.82) * 5.6, 2) * height * 0.56;
    ctx.beginPath();
    ctx.ellipse(x, drip, 1.7, 2 + t * 2.7, 0, 0, tau);
    ctx.fillStyle = 'rgba(244,239,220,.76)';
    ctx.fill();
  }
  ctx.restore();
}

// Carry one lilac blossom from the lamp's reflection to the pressed stem.
function lilac(p) {
  if (p < 0.381 || p > 0.609) return;
  const fall = ease(0.381, 0.478, p),
    bloom = ease(0.478, 0.594, p);
  const destX = desk.x + desk.w * (tall ? 0.128 : 0.272);
  const destY = desk.y + desk.h * (tall ? 0.463 : 0.39);
  const impactX = street.x + street.w * (tall ? 0.332 : 0.361);
  const impactY = height * 0.64;
  const x = mix(
    mix(width * 0.24, impactX, fall) + width * 0.052 * Math.sin(fall * 9) * (1 - fall),
    destX,
    bloom,
  );
  const y = mix(mix(-20, impactY, fall), destY, bloom);
  ctx.save();
  if (p > 0.478) {
    const wave = ease(0.478, 0.557, p);
    ring(impactX, impactY, width * 0.54, wave, 1);
    // A broken reflection in the puddle catches the candle before the page does.
    const glow = ease(0.478, 0.498, p) * (1 - ease(0.504, 0.548, p));
    ctx.save();
    ctx.globalAlpha = glow;
    const wick = impactX + Math.min(42, width * 0.064);
    light(wick, impactY - height * 0.066, height * 0.15, 0.68);
    // Diffuse the flame at the crest; break the reflection into short glints.
    ctx.globalCompositeOperation = 'screen';
    ctx.translate(wick, impactY - height * 0.061);
    ctx.scale(0.3, 1);
    light(0, 0, height * 0.083, 0.82);
    ctx.scale(1 / 0.3, 1);
    for (let i = 0; i < 32; i++) {
      const u = i / 32;
      const shift = Math.sin(i * 0.82 + wave * 24) * (1 + u * 7) + Math.cos(i * 7.6) * u * 9;
      const spread = height * 0.017 * Math.sin(Math.PI * u) * (0.7 + 0.42 * Math.sin(i * 13));
      ctx.fillStyle = 'rgba(255,218,152,' + (0.27 + 0.2 * Math.cos(i * 4)) + ')';
      ctx.fillRect(
        shift - spread,
        height * (u * 0.14 - 0.066),
        spread * 2,
        1.6 + Math.sin(i * 3.7),
      );
    }
    ctx.restore();
  }
  light(
    mix(street.x + street.w * 0.274, desk.x + desk.w * (tall ? 0.121 : 0.094), bloom),
    mix(height * 0.52, desk.y + desk.h * 0.076, bloom),
    height * 0.45,
    Math.sin(bloom * Math.PI) * 0.63,
  );
  ctx.translate(x, y);
  ctx.rotate(fall * 6.5 + bloom * 0.6);
  ctx.scale(1, 1 - 0.57 * ease(0.447, 0.478, p) + 0.41 * bloom);
  ctx.globalAlpha = 1 - ease(0.562, 0.608, p);
  const size = Math.min(27, width * 0.046) * (1 + 0.22 * fall - 0.46 * bloom);
  const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
  wash.addColorStop(0, 'rgb(94,56,87)');
  wash.addColorStop(0.42, 'rgb(171,116,165)');
  wash.addColorStop(1, 'rgb(243,219,232)');
  for (let i = 0; i < 4; i++) {
    ctx.rotate(tau / 4);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-size * 0.75, -size * 0.76, -size * 0.31, -size * 1.4, 0, -size);
    ctx.bezierCurveTo(size * 0.68, -size * 1.21, size * 0.53, -size * 0.19, 0, 0);
    ctx.fillStyle = wash;
    ctx.fill();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(101,66,122,.56)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(size * 0.09, -size * 0.24, 0, -size * 0.69);
    ctx.strokeStyle = 'rgba(251,220,229,.55)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -size * 0.08, size * 0.055, 0, tau);
    ctx.fillStyle = 'rgb(241,198,132)';
    ctx.fill();
  }
  ctx.restore();
}
function candle(p) {
  const { x, y, w, h } = desk;
  const cx = x + w * (tall ? 0.121 : 0.094),
    cy = y + h * (tall ? 0.072 : 0.079);
  const age = inkStart === null ? 0 : clock - inkStart;
  const settle = 1 - ease(2.18, 2.92, age);
  const flutter = 2.1 * Math.sin((age - 2.12) * 14) * ease(2.1, 2.2, age) * settle;
  const shimmer =
    flutter +
    settle * (Math.sin(clock * 5.5) * 0.3 + Math.cos(clock * 3) + Math.cos(clock * 12.6) * 0.26);
  light(cx + shimmer * 1.4, cy, h * 0.15, 0.29 + 0.09 * shimmer);
  light(cx, cy, h * 0.046, clamp(0.54 + 0.21 * shimmer));
  // Slender strokes on the window, well above the open book.
  for (const drop of drops.slice(0, 42)) {
    const dy = y + ((drop.y + clock * (0.53 + drop.z * 0.4)) % (tall ? 0.16 : 0.118)) * h;
    const dx = x + w * drop.x;
    ctx.beginPath();
    ctx.moveTo(dx, dy);
    ctx.lineTo(dx - 1, dy + 9);
    ctx.strokeStyle = 'rgba(226,239,248,.41)';
    ctx.lineWidth = 0.74;
    ctx.stroke();
  }
  // A turning corner casts a soft wedge over the uninscribed margin.
  const curl = ease(0.77, 0.846, p) * (1 - ease(0.846, 0.931, p));
  if (!curl) return;
  const r = Math.min(w, h) * 0.112 * curl;
  ctx.save();
  ctx.translate(x + (tall ? 0.996 : 0.975) * w, y + h * (tall ? 0.718 : 0.875));
  ctx.rotate(tall ? -0.135 : -0.034);
  ctx.shadowColor = 'rgba(91,46,22,.42)';
  ctx.shadowBlur = r * 0.19;
  ctx.shadowOffsetY = r * 0.073;
  const sheet = ctx.createLinearGradient(-r, -r, -r * 0.2, -r * 0.2);
  sheet.addColorStop(0, 'rgb(195,145,90)');
  sheet.addColorStop(0.58, 'rgb(253,225,178)');
  sheet.addColorStop(1, 'rgb(218,176,121)');
  ctx.fillStyle = sheet;
  ctx.beginPath();
  ctx.moveTo(-r * 1.38, 0);
  ctx.quadraticCurveTo(-r * 0.73, -r * 0.57, -r * 0.03, -r * 1.19);
  ctx.quadraticCurveTo(-r * 0.5, -r * 0.95, -r * 1.14, -r * 1.12);
  ctx.quadraticCurveTo(-r * 0.97, -r * 0.5, -r * 1.38, 0);
  ctx.fill();
  ctx.restore();
}
function paint(dt) {
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  const p = progress,
    inside = ease(0.491, 0.573, p);
  if (inside < 1) {
    ctx.save();
    ctx.globalAlpha = 1 - inside;
    rain(dt, p);
    if (p > 0.01 && p < 0.421) shelter(p);
    ctx.restore();
  }
  if (inside > 0) {
    ctx.save();
    ctx.globalAlpha = inside;
    candle(p);
    ctx.restore();
  }
  lilac(p);
}
function drawFrame(time) {
  const elapsed = time - lastTime;
  if (elapsed >= (target !== progress ? 1 : 30)) {
    const dt = Math.min(0.08, elapsed / 1000);
    clock += dt;
    lastTime = time;
    wind *= Math.exp(-dt * 3.2);
    const delta = target - progress;
    if (delta) {
      // Keep the walk at reading speed near the finger. Close large gaps
      // exponentially, without queuing the intermediate stanzas.
      const distance = Math.abs(delta);
      const gaze = ease(0.288, 0.296, progress) * (1 - ease(0.314, 0.327, progress));
      const gait = mix(0.048, 0.033, gaze) + 0.072 * ease(0.38, 0.435, progress);
      const rate = delta < 0 ? 9 : 6.6;
      const catchUp = Math.max(0, distance - 0.013) * (1 - Math.exp(-rate * dt));
      // Give the rim and the turn time to read on the first-stanza link.
      // Larger skips and reverse scrolling still reach their destination promptly.
      let step = Math.max(gait * dt, catchUp);
      if (delta > 0 && target < 0.17 && progress < 0.145) {
        const rateIn =
          mix(0.098, 0.041, ease(0, entrance, progress)) + 0.029 * ease(0.075, 0.122, progress);
        step = Math.min(step, dt * rateIn);
      }
      progress += Math.sign(delta) * Math.min(distance, step);
      compose(progress);
    }
    paint(dt);
  }
  frame = window.requestAnimationFrame(drawFrame);
}
function updateRunning() {
  window.cancelAnimationFrame(frame);
  measure();
  if (ctx && onScreen && !reduced.matches && !document.hidden) {
    lastTime = window.performance.now();
    frame = window.requestAnimationFrame(drawFrame);
  }
}
let press;
stage.addEventListener('pointermove', (event) => {
  if (reduced.matches || progress >= 0.52) return;
  wind = Math.max(-0.39, Math.min(0.39, wind + event.movementX * 0.0028));
  swellRain(Math.abs(wind) * 1700);
});
stage.addEventListener('pointerdown', (event) => {
  press = event.target.closest('button,a,label,.reading-controls') ? null : event;
});
stage.addEventListener('pointerup', (event) => {
  if (
    !press ||
    reduced.matches ||
    progress > 0.5 ||
    Math.hypot(press.clientX - event.clientX, press.clientY - event.clientY) > 10
  )
    return;
  const rect = stage.getBoundingClientRect();
  const x = event.clientX - rect.left,
    y = event.clientY - rect.top;
  splashes.push({ x, y, born: clock });
  playDrip((x / width) * 2 - 1);
  press = null;
});
// ---- Procedural Web Audio: layered rain, eave drips & quiet resonant strings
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
const voices = new Set();

function updateMotion() {
  root.classList.toggle('motion-paused', reduced.matches);
  updateRunning();
}
function updateSound() {
  const label = playing ? '关闭雨声与配乐' : '开启雨声与配乐';
  sound.setAttribute('aria-label', label);
  sound.title = label;
  sound.setAttribute('aria-pressed', String(playing));
  volume.hidden = !playing;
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
}
function syncAudioScene() {
  if (!playing || !context || !rainFilter || !rainGain) return;
  const now = context.currentTime;
  shimmerGain.gain.cancelScheduledValues(now);
  shimmerGain.gain.setTargetAtTime(
    meeting ? 0.053 : scene === 'scroll' || scene === 'coda' ? 0.003 : 0.02,
    now,
    0.19,
  );
  rainFilter.frequency.setTargetAtTime(meeting ? 840 : rainFilterHz[scene], now, 0.32);
  rainGain.gain.setTargetAtTime(meeting ? 0.086 : rainGainLevel[scene], now, 0.25);
  if (scene === 'coda') {
    window.clearTimeout(melodyTimer);
    melodyTimer = undefined;
  } else if (melodyTimer === undefined) {
    melodyTimer = window.setTimeout(playNote, 650);
  }
}
function swellRain(energy) {
  if (meeting || !playing || !context || !shimmerGain || context.currentTime - swelled < 0.15)
    return;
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
  if (!playing || scene === 'coda') return;
  const [pitch, gap, touch] = phrase[step++ % phrase.length];
  const frequency = 440 * 2 ** ((pitch - 69) / 12);
  const indoors = scene === 'scroll';
  const level = touch * (indoors ? 0.055 : 0.096);
  const now = context.currentTime + 0.015;
  const pan = context.createStereoPanner();
  pan.pan.value = (pitch - 59) * 0.012;
  pan.connect(master);
  pan.connect(reverb);
  // The overtone falls away first, leaving a soft, sustained fundamental.
  for (const [ratio, weight, decay] of partials) {
    const voice = context.createOscillator();
    voice.frequency.value = frequency * ratio;
    const env = context.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(level * weight, now + 0.016);
    env.gain.setTargetAtTime(0, now + 0.016, decay);
    voice.connect(env).connect(pan);
    voices.add(voice);
    voice.onended = () => {
      voices.delete(voice);
      voice.disconnect();
      env.disconnect();
    };
    voice.start(now);
    voice.stop(now + 7 * decay);
  }
  melodyTimer = window.setTimeout(playNote, gap * (indoors ? 1.24 : 1) * 1000);
}
function stopMusic() {
  window.clearTimeout(melodyTimer);
  melodyTimer = undefined;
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
  sound.setAttribute('aria-busy', 'true');
  try {
    if (!context) createAudio();
    if (playing) {
      playing = false;
      stopMusic();
      await context.suspend();
    } else {
      await context.resume();
      if (document.hidden) {
        await context.suspend();
        return;
      }
      playing = true;
      syncAudioScene();
      dripTimer = window.setTimeout(scheduleDrip, 1100);
    }
    status.textContent = playing ? '雨声与配乐已开启' : '声音已关闭';
  } catch {
    playing = false;
    stopMusic();
    if (context) await context.close().catch(() => {});
    context = undefined;
    status.textContent = '声音暂时无法开启，仍可继续阅读。';
  } finally {
    changing = false;
    sound.removeAttribute('aria-busy');
    updateSound();
  }
});
volume.addEventListener('input', () => {
  if (master) master.gain.setTargetAtTime(Number(volume.value) / 100, context.currentTime, 0.1);
});
reduced.addEventListener('change', updateMotion);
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
  updateSound();
  if (context) void context.suspend();
});

root.classList.add('js');
resize();
// A slow or failed sheet must never block another part of the walk.
for (const { image, file, start } of walkSheets) {
  image.fetchPriority = start >= 180 === target >= 0.22 ? 'auto' : 'low';
  image.onload = () => paint(0);
  image.src = './assets/' + file + '.webp';
}
progress = reduced.matches ? stillAt(target) : target;
compose(progress);
updateMotion();
updateSound();
player.hidden = false;
window.addEventListener('scroll', measure, { passive: true });
new window.ResizeObserver(resize).observe(stage);
new window.IntersectionObserver(([entry]) => {
  onScreen = entry.isIntersecting;
  updateRunning();
}).observe(stage);
