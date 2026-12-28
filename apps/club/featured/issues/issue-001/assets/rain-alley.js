/* global document, window */
const root = document.documentElement;
const journey = document.querySelector('.journey');
const stage = document.querySelector('.stage');
const sound = document.querySelector('#sound');
const motion = document.querySelector('#motion');
const volume = document.querySelector('#volume');
const status = document.querySelector('#sound-status');
const player = document.querySelector('.reading-controls');
const options = document.querySelector('#player-options');
const panel = document.querySelector('#player-panel');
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
let paused = reduced.matches;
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
  if (scene !== next) {
    scene = next;
    stage.dataset.state = scene;
    syncAudioScene();
  }
  const fade = ease(0, 0.058, p);
  header.style.opacity = 1 - fade;
  header.style.translate = '0 ' + -fade * 3 + 'vh';
  enter.hidden = p > 0.032;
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
  const tilt = ease(departure, 0.532, p);
  const inside = ease(0.479, 0.581, p);
  const walk = ease(0, 0.39, p);
  const ratio = tall ? 941 / 1672 : 1672 / 941;
  street = place(
    lane,
    ratio,
    1 + walk * 0.18 + tilt * 1.62,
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
  const haze = 4 * ease(0.437, 0.536, p) * (1 - inside);
  lane.style.filter = haze > 0.04 ? 'blur(' + haze + 'px)' : 'none';
  stage.dataset.view =
    inside === 1 ? 'desk' : tilt > 0 ? 'water' : p > 0.045 && p < departure ? 'crossing' : 'lane';
}
function measure() {
  target = clamp(-journey.getBoundingClientRect().top / Math.max(1, journey.offsetHeight - height));
  if (paused || !ctx || !onScreen) {
    progress = target;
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
// Frames -64 through -1 approach from the distant bend. Frame 0 starts
// the original five stride cycles, so the feet keep their phase at the join.
const walkSheets = [
  { image: new window.Image(), file: 'mist', start: -64, cols: 8, rows: 8 },
  { image: new window.Image(), file: 'lilac', start: 0, cols: 10, rows: 8 },
  { image: new window.Image(), file: 'near', start: 80, cols: 8, rows: 5 },
  { image: new window.Image(), file: 'passing', start: 120, cols: 8, rows: 5 },
];
const pose = document.createElement('canvas');
pose.width = 500;
pose.height = 600;
const brush = pose.getContext('2d');
let drawnPose;

// Blend adjacent projections on transparent paper. A slow scroll can stop
// between two poses, with the support shoe still fixed to the same stone.
function drawPose(position) {
  if (!brush) return false;
  if (drawnPose === position) return true;
  drawnPose = undefined;
  brush.clearRect(0, 0, pose.width, pose.height);
  brush.globalCompositeOperation = 'lighter';
  const first = Math.floor(position);
  for (let n = first; n <= Math.ceil(position); n++) {
    const { image, start, cols, rows } = walkSheets.findLast((sheet) => n >= sheet.start);
    if (!image.naturalWidth) return false;
    const sw = image.naturalWidth / cols,
      sh = image.naturalHeight / rows;
    const index = n - start;
    brush.globalAlpha = 1 - Math.abs(position - n);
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
  }
  // Atmospheric perspective lightens the ink without making the street
  // visible through the figure. Close up, the original pigments take over.
  if (position < 72) {
    brush.globalCompositeOperation = 'source-atop';
    brush.globalAlpha =
      0.84 * (1 - ease(firstPose, 72, position)) * (1 - 0.38 * ease(-16, 36, position));
    brush.fillStyle = 'rgba(177, 195, 209, 1)';
    brush.fillRect(0, 0, pose.width, pose.height);
  }
  drawnPose = position;
  return true;
}

const departure = 0.384;
const firstPose = walkSheets[0].start;
const lastPose = 159;

// The distant doorway is a finite distance away. The steps compress
// beyond the junction, then follow the stone paving towards the reader.
function perspectiveAt(n) {
  return 1 / (7.42 - (5.69 * n) / lastPose + 0.00081 * Math.max(0, 85 - n) ** 2);
}
function lateralAt(n) {
  return (-0.04 * n) / lastPose - 0.835 * ease(-4, 109, n);
}
function scaleAt(n) {
  return perspectiveAt(n) * (1 + 0.48 * ease(89, 170, n));
}

function passerby(p) {
  if (p <= 0 || p >= departure) return;
  const position = mix(firstPose, lastPose, p / departure);
  if (!drawPose(position)) return;
  const { x, y, w, h } = street;
  const t = position / lastPose;
  const bend = ease(firstPose, 56, position);
  const horizon = y + (tall ? mix(0.441, 0.48, bend) : mix(0.51, 0.513, bend)) * h;
  const vanishingX = x + (tall ? mix(0.744, 0.691, bend) : mix(0.409, 0.399, bend)) * w;
  const focal = (tall ? 0.594 : 0.758) * h;
  const ground = focal * scaleAt(position);
  // The painted doorway gives the figure a larger apparent height at
  // the cross street. Keep the footfalls on their original paving stones.
  const junction = ease(-18, 38, position) * (1 - ease(38, 105, position));
  const unit = ground + h * (tall ? 0.024 : 0.033) * junction;
  const inset = 0.53 * ease(0.57, 1, t);
  const across = tall ? Math.min(0.78, (width / height) * 1.54) : 0.94;
  // She has already yielded the centre of the lane before she looks up.
  // As she passes the viewer, carry the edge of the parasol out of frame.
  const exit = Math.max(0, (position - 92) / (lastPose - 92)) ** 4.5;
  const travel = vanishingX + (0.56 + lateralAt(lastPose) * across) * focal * scaleAt(lastPose);
  const center = vanishingX + lateralAt(position) * ground * across - exit * travel;
  const left = center - (640 / 560 + inset) * unit;
  const feet = horizon + 1.44 * ground;
  const soleOffset = 2.37 * unit;
  const top = feet - soleOffset;
  const dw = (unit * 640) / 280,
    dh = (unit * 768) / 280;
  const ripples = ease(-18, 55, position);

  ctx.save();
  if (feet < height && ripples > 0) {
    const { width: sw, height: sh } = pose;
    const sole = (soleOffset / dh) * sh;
    const step = sh / 80;
    for (let j = 0; j + step <= sole; j += step) {
      const depth = j / sole;
      const dy = ((j * dh) / sh) * 0.87;
      if (feet + dy > height) break;
      const r = clock * 3 + depth * 38;
      const dx = (Math.sin(r) + 0.65 * Math.cos(2.7 * r) + Math.sin(j * 2.7)) * (1 + depth * 5);
      ctx.globalAlpha = ripples * (0.48 - 0.35 * depth) * (0.85 + 0.15 * Math.cos(j * 1.3));
      ctx.drawImage(
        pose,
        0,
        sole - j - step,
        sw,
        step,
        left + dx,
        feet + dy,
        dw,
        ((step * dh) / sh) * 0.87 + 0.5,
      );
    }
  }
  // Two restrained rings stay on the stones where the heels landed. Each
  // step lasts 16 frames, and the heel is 23 cm ahead of the hips on contact.
  const steps = position / 16;
  const heel = Math.floor(steps);
  for (let i = heel; i >= Math.max(0, heel - 1); i--) {
    const age = (steps - i) / 1.72;
    if (age >= 1) continue;
    const contact = i * 16;
    const scale = (focal * scaleAt(contact)) / (1 - 0.23 * perspectiveAt(contact));
    const shoe =
      (lateralAt(contact) +
        (i % 2 ? 0.05 : -0.05) -
        0.055 * ease(-8, 48, contact) -
        0.033 * ease(85, 140, contact)) *
      scale;
    ctx.globalAlpha = ripples * (1 - ease(95, 128, position));
    ring(vanishingX + shoe * across, horizon + 1.44 * scale, unit * 0.26, age, 0.59);
  }
  ctx.globalAlpha = ease(firstPose, -37, position);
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
  if (p > 0.478) ring(impactX, impactY, width * 0.54, ease(0.478, 0.565, p), 1);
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
  const size = Math.min(17, width * 0.026) * (1 + bloom * 0.3);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(tau / 4);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-size * 0.75, -size * 0.76, -size * 0.31, -size * 1.4, 0, -size);
    ctx.bezierCurveTo(size * 0.68, -size * 1.21, size * 0.53, -size * 0.19, 0, 0);
    ctx.fillStyle = i % 2 ? 'rgb(193,161,198)' : 'rgb(217,191,219)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(101,66,122,.46)';
    ctx.stroke();
  }
  ctx.restore();
}
function candle(p) {
  const { x, y, w, h } = desk;
  const cx = x + w * (tall ? 0.121 : 0.094),
    cy = y + h * (tall ? 0.072 : 0.079);
  const shimmer = Math.sin(clock * 5.5) * 0.3 + Math.cos(clock * 3) + Math.cos(clock * 12.6) * 0.26;
  light(cx + shimmer * 1.4, cy, h * 0.15, 0.29 + 0.09 * shimmer);
  light(cx, cy, h * 0.046, 0.54 + 0.21 * shimmer);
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
    inside = ease(0.479, 0.581, p);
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
  if (time - lastTime >= (target !== progress && progress < departure ? 15 : 30)) {
    const dt = Math.min(0.13, (time - lastTime) / 1000);
    clock += dt;
    lastTime = time;
    wind *= Math.exp(-dt * 3.2);
    const delta = target - progress;
    if (delta) {
      // Allow a measured gait during reading and catch up on longer jumps.
      const beyond = ease(0.368, 0.42, progress);
      const gait = mix(0.074, 0.036, ease(0.026, 0.14, progress));
      const gap = Math.max(0, Math.abs(delta) - mix(0.145, 0.066, beyond));
      const catchUp =
        progress < departure && target < departure ? Math.min(gap * 3.8, 0.052) : gap * 3.8;
      const speed = mix(gait, 0.091, beyond) + catchUp;
      progress = Math.abs(delta) < speed * dt ? target : progress + Math.sign(delta) * speed * dt;
      compose(progress);
    }
    paint(dt);
  }
  frame = window.requestAnimationFrame(drawFrame);
}
function updateRunning() {
  window.cancelAnimationFrame(frame);
  measure();
  if (ctx && onScreen && !paused && !document.hidden) {
    lastTime = window.performance.now();
    frame = window.requestAnimationFrame(drawFrame);
  }
}
let press;
stage.addEventListener('pointermove', (event) => {
  if (paused || progress >= 0.52) return;
  wind = Math.max(-0.39, Math.min(0.39, wind + event.movementX * 0.0028));
  swellRain(Math.abs(wind) * 1700);
});
stage.addEventListener('pointerdown', (event) => {
  press = event.target.closest('button,a,label') ? null : event;
});
stage.addEventListener('pointerup', (event) => {
  if (
    !press ||
    paused ||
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
    scene === 'scroll' || scene === 'coda' ? 0.003 : 0.02,
    now,
    0.85,
  );
  rainFilter.frequency.setTargetAtTime(rainFilterHz[scene] ?? 1120, now, 1.1);
  rainGain.gain.setTargetAtTime(rainGainLevel[scene] ?? 0.12, now, 1.1);
  if (scene === 'coda') {
    window.clearTimeout(melodyTimer);
    melodyTimer = undefined;
  } else if (melodyTimer === undefined) {
    melodyTimer = window.setTimeout(playNote, 650);
  }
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
  sound.disabled = true;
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
  updateSound();
  if (context) void context.suspend();
});

// Keep the volume control available until dismissed or focus leaves the player.
function setPanel(open) {
  panel.hidden = !open;
  options.setAttribute('aria-expanded', String(open));
}

options.addEventListener('click', () => {
  setPanel(panel.hidden);
});
player.addEventListener('focusout', (event) => {
  if (event.relatedTarget && !player.contains(event.relatedTarget)) setPanel(false);
});
document.addEventListener('pointerdown', (event) => {
  if (!player.contains(event.target)) {
    setPanel(false);
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !panel.hidden) {
    setPanel(false);
    options.focus();
  }
});

root.classList.add('js');
for (const { image, file } of walkSheets) {
  image.onload = () => paint(0);
  image.src = './assets/' + file + '.webp';
}
resize();
progress = target;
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
