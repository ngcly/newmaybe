import { type Stroke, wetLife } from '../lib/ink';
// All coordinates are relative to the original sheet. A point has the same edge at any DPI.
export function wash(
  ctx: CanvasRenderingContext2D,
  s: Stroke,
  w: number,
  h: number,
  now: number,
  still: boolean,
) {
  if (s.wet && now - s.time >= wetLife) return;
  const age = still ? 1150 : Math.max(0, now - s.time);
  const water = s.wet && !still;
  if (water && age >= wetLife) return;
  const t = 1 - Math.pow(1 - Math.min(1, age / (water ? wetLife : 1150)), 3);
  const opacity = water ? Math.pow(1 - age / wetLife, 2) : 1;
  const grain = s.spread;
  const radius = s.size * Math.min(w, h) * (1 + t * grain * (water ? 3.8 : 1.05));
  ctx.fillStyle = s.color;
  let seed = s.seed;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const density = s.points.length === 1 ? 1 : 0.52;
  for (const point of s.points) {
    const x = point.x * w,
      y = point.y * h;
    const r = radius * (1 + grain * (0.45 * random() - 0.28));
    const phase = random() * Math.PI * 2;
    for (let layer = 0; layer < 7; layer++) {
      const k = layer / 7;
      const size = r * (1.38 - k * 1.12);
      ctx.globalAlpha = opacity * density * (0.05 + 0.27 * k * k);
      ctx.beginPath();
      for (let angle = 0; angle < 24; angle++) {
        const a = (angle * Math.PI) / 12;
        const edge =
          size *
          (1 +
            grain * 0.26 * Math.sin(a * 3 + phase) +
            grain * 0.16 * Math.cos(a * 5 + phase) +
            (0.32 * grain + 0.08) * (random() - 0.5));
        ctx.lineTo(x + Math.cos(a) * edge, y + Math.sin(a) * edge * 0.91);
      }
      ctx.closePath();
      ctx.fill();
    }
    for (let dot = 0; dot < 9; dot++) {
      const a = random() * Math.PI * 2,
        b = r * (1 + random() * 0.92) * grain;
      ctx.globalAlpha = opacity * (0.09 + random() * 0.23);
      ctx.beginPath();
      ctx.arc(
        x + Math.cos(a) * b,
        y + Math.sin(a) * b,
        r * (0.012 + 0.091 * random()),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
