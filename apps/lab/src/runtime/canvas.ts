import { subscribeTheme } from '@newmaybe/design-tokens/browser-theme';

export const motion = matchMedia('(prefers-reduced-motion: reduce)');
export const color = (key: string) =>
  getComputedStyle(document.documentElement)
    .getPropertyValue('--' + key)
    .trim();
export function surface(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) throw Error('当前浏览器无法打开画布');
  const ctx = context;
  const area = { ctx, width: 0, height: 0 };
  let frame = 0,
    last = 0;
  let redraw: (dt: number) => boolean;
  function stop() {
    cancelAnimationFrame(frame);
    frame = last = 0;
  }
  function tick(t: number) {
    frame = 0;
    const dt = last ? Math.min(50, t - last) : 1000 / 60;
    last = t;
    if (redraw(dt) && !motion.matches) wake();
    else last = 0;
  }
  function wake() {
    if (!frame && !document.hidden && area.width) frame = requestAnimationFrame(tick);
  }
  function init(draw: typeof redraw, layout: () => void) {
    redraw = draw;
    const size = () => {
      const { width, height } = canvas.getBoundingClientRect();
      area.width = width;
      area.height = height;
      if (!width || !height) {
        stop();
        return;
      }
      const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4000000 / (width * height)));
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      layout();
      wake();
    };
    new ResizeObserver(size).observe(canvas);
    window.addEventListener('resize', size);
    motion.addEventListener('change', size);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : wake()));
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', wake);
    subscribeTheme(() => {
      layout();
      wake();
    });
    size();
  }
  function point(e: MouseEvent) {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }
  return { area, wake, init, point };
}
