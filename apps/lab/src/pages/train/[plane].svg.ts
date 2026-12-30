import { labNight as night } from '@newmaybe/design-tokens';
import type { APIRoute } from 'astro';
// Static, seamless 1500 × 480 scenery. All four planes work without script.
const random = (i: number) => {
  const n = Math.sin(i * 118.547 + 71.2) * 26413.621;
  return n - Math.floor(n);
};
const many = (count: number, draw: (n: number) => string) =>
  Array.from({ length: count }, (_, i) => draw(i)).join('');
const box = (x: number, y: number, w: number, h: number, color: string, opacity = 1) =>
  '<rect x="' +
  Math.round(x) +
  '" y="' +
  Math.round(y) +
  '" width="' +
  w +
  '" height="' +
  h +
  '" fill="' +
  color +
  '" opacity="' +
  opacity +
  '"/>';
function gradient(name: string, colors: readonly string[], stops: number[]) {
  return (
    '<linearGradient id="' +
    name +
    '" x2="0" y2="1">' +
    many(colors.length, (n) => '<stop offset="' + stops[n] + '" stop-color="' + colors[n] + '"/>') +
    '</linearGradient>'
  );
}
function skyline() {
  return (
    gradient('sky', night.sky, [0, 0.38, 0.57, 0.68, 0.75, 1]) +
    box(0, 0, 1500, 480, 'url(#sky)') +
    many(280, (i) =>
      box(
        random(i) * 1500,
        random(i * 7) * 245,
        random(i * 5) > 0.8 ? 1.6 : 1,
        1.2,
        night.text,
        0.15 + Math.round(random(i * 3) * 5) / 10,
      ),
    ) +
    many(100, (i) =>
      box(
        random(i + 40) * 1500,
        235 + random(i * 3) * 80,
        Math.round(12 + random(i + 20) * 180),
        1.2,
        night.text,
        0.06,
      ),
    )
  );
}
function hills() {
  return night.hills
    .map((color, k) => {
      let path = 'M0 480';
      for (let i = 0; i <= 1500; i += 3) {
        const phase = (i / 1500) * Math.PI * 2;
        const y =
          296 +
          k * 19 +
          19 * Math.sin(phase * (4 + k) + k * 4) +
          9 * Math.cos(phase * 7 + k * 3) +
          4 * Math.sin(phase * 19) +
          2 * Math.sin(phase * 51) +
          random(i % 1500) * 3;
        path += 'L' + i + ' ' + Math.round(y);
      }
      return '<path fill="' + color + '" d="' + path + 'L1500 480Z"/>';
    })
    .join('');
}
function town() {
  let s = gradient('lake', night.lake, [0, 0.65, 1]) + box(0, 364, 1500, 116, 'url(#lake)');
  s += many(510, (i) =>
    box(
      random(i) * 1500,
      364 + random(i * 11) * 86,
      Math.round(4 + random(i * 7) * 32),
      1,
      night.cool,
      0.27,
    ),
  );
  s +=
    '<radialGradient id="glow"><stop stop-color="' +
    night.light +
    '" stop-opacity=".68"/><stop offset="1" stop-color="' +
    night.warm +
    '" stop-opacity="0"/></radialGradient>';
  for (const k of [0, 1]) {
    const gap = k ? 30 : 20,
      wall = night.town[k];
    for (let i = 0; i < 1500 / gap; i++) {
      const seed = i * 29 + k * 173,
        x = i * gap,
        w = Math.round(gap * (0.55 + 0.45 * random(seed))),
        base = 364 - (k ? 0 : 6);
      const h = Math.round((k ? 13 : 18) + random(seed + 3) ** 2 * (k ? 41 : 57)),
        roof = base - h;
      s += box(x, roof, w, h, wall);
      if (random(seed + 10) > 0.48) s += box(x + w * 0.32, roof - 4, Math.round(w * 0.44), 4, wall);
      if (random(seed + 4) > 0.8) s += box(x + w * 0.47, roof - 9, 1, 10, wall);
      for (let u = 3; u < w - 2; u += 5)
        for (let j = 4; j < h - 3; j += 6) {
          const r = random(seed + u * 31 + j);
          if (r > 0.83)
            s += box(
              x + u,
              roof + j,
              k ? 3 : 2,
              2,
              r > 0.97 ? night.light : r > 0.91 ? night.warm : night.cool,
            );
        }
      if (k && random(seed + 11) > 0.28) {
        const lx = x + w * 0.65;
        s +=
          box(lx - 12, base - 17, 24, 24, 'url(#glow)') + box(lx - 1, base - 6, 3, 2, night.moon);
        s += many(14, (j) =>
          box(
            lx - 2 - j * 0.17 + random(seed + j) * 4,
            base + 3 + j * 3,
            Math.round(1 + random(j + 5) * 6),
            1,
            night.light,
            (65 - j * 4) / 100,
          ),
        );
      }
    }
  }
  return s;
}
function rail() {
  return (
    '<g stroke="' +
    night.rail +
    '" fill="none">' +
    many(4, (k) => {
      const x = k * 375;
      return (
        '<path d="M' +
        x +
        ' 256q187 35 375 0m-375 12q187 35 375 0"/><path stroke-width="2" d="M' +
        (x + 105) +
        ' 261h34l-16 21"/>' +
        box(x + 120, 252, 5, 192, night.rail)
      );
    }) +
    '</g>' +
    many(15, (i) => box(i * 100, 415, 6, 24, night.rail)) +
    box(0, 415, 1500, 4, night.rail) +
    box(0, 429, 1500, 2, night.rail) +
    box(0, 437, 1500, 43, night.rail) +
    many(10, (i) => box(i * 150, 452, 26, 1, night.hills[1]))
  );
}
const planes = { sky: skyline, hills, town, rail };
export const getStaticPaths = () => Object.keys(planes).map((plane) => ({ params: { plane } }));
export const GET: APIRoute = ({ params }) =>
  new Response(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="480" viewBox="0 0 1500 480">' +
      planes[params.plane as keyof typeof planes]() +
      '</svg>',
    { headers: { 'Content-Type': 'image/svg+xml' } },
  );
