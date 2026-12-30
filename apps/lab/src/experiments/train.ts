import { motion } from '../runtime/canvas';
import { el, bindQuote } from '../runtime/transfer';
import { parseCitation } from '@newmaybe/content/citation';

export function startTrain() {
  const scene = el('view'),
    ride = el('ride'),
    hit = el('window-button'),
    last = el('last-line');
  const read = el('read'),
    copy = el('train-copy');
  const planes = [...scene.querySelectorAll<HTMLElement>('.plane')];
  let speed = 0,
    running = false,
    stopped = false,
    frame = 0,
    time = 0,
    distance = 0,
    tile = 1500;
  function paint() {
    scene.style.setProperty('--glint', (speed * 0.13).toFixed(3));
    planes.forEach((layer, i) => {
      const offset = (distance * [0.095, 0.42, 1.4][i]) % tile;
      layer.style.transform = 'translate3d(-' + offset + 'px,0,0)';
    });
  }
  function size() {
    if (!scene.clientHeight) return;
    tile = (scene.clientHeight * 1500) / 480;
    scene.style.setProperty('--tile', Math.ceil(tile) + 'px');
    paint();
  }
  function show() {
    const action = motion.matches
      ? '换一扇窗'
      : running
        ? '慢下来'
        : speed
          ? '立即停下'
          : stopped
            ? '继续行驶'
            : '让车开起来';
    ride.textContent = action;
    hit.setAttribute('aria-label', action);
    el('ride-state').textContent = motion.matches
      ? '静读'
      : running
        ? '行驶中'
        : speed
          ? '减速中'
          : stopped
            ? '停驻'
            : '停靠';
    last.hidden = !(motion.matches || stopped);
    el('invite').hidden = last.hidden || !copy.hidden;
  }
  function stop() {
    if (frame || running || speed) stopped = true;
    cancelAnimationFrame(frame);
    frame = time = speed = 0;
    running = false;
    paint();
    show();
  }
  function tick(now: number) {
    const dt = time ? Math.min(50, now - time) / 1000 : 0;
    time = now;
    speed = running ? Math.min(1, speed + dt * 1.1) : Math.max(0, speed - dt * 1.3);
    distance += speed * dt * 110;
    paint();
    if (speed || running) frame = requestAnimationFrame(tick);
    else stop();
  }
  function toggle() {
    if (motion.matches) {
      distance += 216;
      paint();
      return;
    }
    if (!running && frame) {
      stop();
      return;
    }
    running = !running;
    if (running) stopped = false;
    if (!frame) frame = requestAnimationFrame(tick);
    show();
  }
  ride.onclick = hit.onclick = toggle;
  read.onclick = () => {
    stop();
    copy.hidden = !copy.hidden;
    ride.hidden = scene.hidden = !copy.hidden;
    read.textContent = copy.hidden ? '只读文字' : '回到车窗';
    read.setAttribute('aria-expanded', String(!copy.hidden));
    size();
    show();
  };
  bindQuote(el('quote-card'), el('original'), parseCitation(el('train').dataset.citation ?? null));
  const resize = new ResizeObserver(size);
  resize.observe(scene);
  motion.addEventListener('change', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  window.addEventListener('pagehide', stop);
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) stop();
  }).observe(scene);
  size();
  show();
}
