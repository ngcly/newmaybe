export interface Point {
  x: number;
  y: number;
}
export interface Stroke {
  points: Point[];
  seed: number;
  color: string;
  size: number;
  spread: number;
  wet: boolean;
  time: number;
}
export type Mark = Stroke | 'clear';
export class History {
  marks: Mark[] = [];
  future: Mark[] = [];
  merged = false;
  push(mark: Mark) {
    this.future = [];
    this.marks.push(mark);
    if (this.marks.length > 20) {
      this.merged = true;
      return this.marks.shift();
    }
  }
  undo() {
    const mark = this.marks.pop();
    if (mark) this.future.push(mark);
  }
  redo() {
    const mark = this.future.pop();
    if (mark) this.marks.push(mark);
    return mark;
  }
  visible() {
    return this.marks.slice(this.marks.lastIndexOf('clear') + 1) as Stroke[];
  }
}
export function fit(width: number, height: number, ratio: number) {
  const w = Math.min(width, height * ratio),
    h = w / ratio;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}
export function sample(s: Stroke, p: Point, ratio: number) {
  const last = s.points.at(-1);
  if (!last) {
    s.points.push(p);
    return;
  }
  const dx = p.x - last.x,
    dy = p.y - last.y;
  const length = Math.hypot(dx * ratio, dy) / Math.min(1, ratio);
  const steps = Math.min(
    1200 - s.points.length,
    Math.floor(length / Math.max(0.004, s.size * 0.42)),
  );
  for (let i = 1; i <= steps; i++)
    s.points.push({ x: last.x + (dx * i) / steps, y: last.y + (dy * i) / steps });
}
export function printArea(ratio: number, format: string, small: boolean, crop: number) {
  const scale = small ? 0.5 : 1;
  const [w, h] =
    format === 'cover'
      ? [1748, 2480]
      : format === 'card'
        ? [1600, 1000]
        : [Math.round(2000 * Math.min(1, ratio)), Math.round(2000 / Math.max(1, ratio))];
  const width = Math.round(w * scale),
    height = Math.round(h * scale);
  const pageW = Math.max(width, height * ratio),
    pageH = pageW / ratio;
  return {
    width,
    height,
    pageW,
    pageH,
    left: (width - pageW) * crop,
    top: (height - pageH) * crop,
  };
}
export const wetLife = 5600;
export function moving(s: Stroke, now: number) {
  return now - s.time < (s.wet ? wetLife : 1150);
}
