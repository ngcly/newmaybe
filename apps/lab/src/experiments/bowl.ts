import { surface, motion, color } from '../runtime/canvas';
import { el } from '../runtime/transfer';
import { sound } from '../runtime/weather';

export function listen(quiet: boolean) {
  const canvas = el<HTMLCanvasElement>('canvas');
  const drawing = canvas.getContext('2d') ? surface(canvas) : undefined;
  const ripples: { x: number; y: number; r: number }[] = [];
  const button = el<HTMLButtonElement>('strike'),
    hint = el('overlayTip');
  let used = false;
  const reveal = () => {
    if (!quiet) return;
    used = button.disabled = true;
    el('answer').hidden = false;
    el('skip-echo').hidden = true;
    hint.textContent = '静';
  };
  const mixer = sound(
    new URLSearchParams(location.search).get('preset') === 'write' ? 'write' : 'sit',
    () => {
      ripples.length = 0;
      drawing?.wake();
      if (used) reveal();
    },
  );
  if (quiet) {
    el('night-links').hidden = false;
    el('forward-sound').hidden = true;
    hint.textContent = '敲一声';
    el('skip-echo').onclick = () => {
      mixer.halt();
      reveal();
    };
  }
  button.onclick = (e) => {
    if (used) return;
    if (quiet) {
      used = button.disabled = true;
      hint.textContent = '余音里';
    } else hint.hidden = true;
    if (drawing && !motion.matches) {
      const { area, point, wake } = drawing;
      ripples.push({ ...(e.detail ? point(e) : { x: area.width / 2, y: area.height / 2 }), r: 0 });
      if (ripples.length > 6) ripples.shift();
      wake();
    }
    mixer.strike(reveal);
  };
  if (!drawing) return;
  const { area, init } = drawing;

  init(
    (dt) => {
      const { ctx, width, height } = area;
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = color('ochre');
      function circle(x: number, y: number, r: number, end = Math.PI * 2) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, end);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.26;
      const radius = Math.min(width, height) * 0.27;
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.48 - i * 0.15;
        circle(width / 2, height / 2, radius * (1 + i * 0.09), Math.PI * (1.88 - i * 0.22));
      }
      const max = Math.max(width, height) * 0.7;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const p = ripples[i];
        p.r += dt * 0.108;
        if (p.r >= max) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = 0.25 * (1 - p.r / max);
        circle(p.x, p.y, p.r);
        circle(p.x, p.y, Math.max(0, p.r - 20));
      }
      ctx.globalAlpha = 1;
      return !!ripples.length;
    },
    () => {
      if (motion.matches) ripples.length = 0;
    },
  );
}
