import { surface, motion } from '../runtime/canvas';
import { el } from '../runtime/transfer';
import { proofs } from '../runtime/proof';
import { wash } from '../runtime/ink-brush';
import { fit, History, sample, moving, type Point, type Stroke } from '../lib/ink';

export function paint(rain: boolean) {
  const canvas = el<HTMLCanvasElement>('canvas');
  const hint = el('overlayTip');
  if (!canvas.getContext('2d')) {
    hint.textContent = '当前浏览器无法打开画布，仍可阅读原文。';
    el('brushes').hidden = el('ink-actions').hidden = true;
    return;
  }
  const { area, init, wake, point } = surface(canvas);
  const size = el<HTMLInputElement>('sizeSlider'),
    spread = el<HTMLInputElement>('spreadSlider');
  const colors = document.querySelectorAll<HTMLButtonElement>('.color-btn');
  let color = colors[0].dataset.color!,
    wet = !rain;
  const undo = el<HTMLButtonElement>('undo'),
    redo = el<HTMLButtonElement>('redo');
  const history = new History();
  const paper = document.createElement('div');
  paper.className = 'paper-base';
  canvas.before(paper);
  const base = document.createElement('canvas'),
    dry = document.createElement('canvas');
  let bounds = fit(1, 1, 1),
    ratio = 1,
    now = 0;
  let pointer: number | undefined, active: Stroke | undefined;
  let settled: Stroke[] = [];
  let stale = true;
  function choose(water: boolean) {
    wet = water;
    el('wet').setAttribute('aria-pressed', String(wet));
    el('dry').setAttribute('aria-pressed', String(!wet));
    hint.textContent = wet
      ? motion.matches
        ? '水中 · 静态落墨'
        : '水中 · 墨迹会慢慢散去'
      : '纸上 · 墨迹会留下来';
  }
  function refresh() {
    undo.disabled = !history.marks.length;
    redo.disabled = !history.future.length;
    const message = history.merged ? '只保留最近 20 步撤回。' : '';
    el('ink-note').textContent = message;
    hint.hidden = history.merged || !!history.visible().length;
    stale = true;
    wake();
  }
  function rebuild(ctx: CanvasRenderingContext2D, w: number, h: number, list: Stroke[]) {
    if (history.merged && !history.marks.includes('clear')) ctx.drawImage(base, 0, 0, w, h);
    for (const stroke of list) wash(ctx, stroke, w, h, now, motion.matches);
  }
  const proof = proofs(
    () => ratio,
    (ctx, w, h) => {
      const sorted = history
        .visible()
        .sort((a, b) => Number(!settled.includes(a)) - Number(!settled.includes(b)));
      rebuild(ctx, w, h, sorted);
    },
    wake,
  );
  function render() {
    const { ctx, width, height } = area;
    const { x, y, w, h } = bounds;
    const list = history.visible();
    const still = motion.matches;
    const fixed = list.filter((s) => s !== active && (still || !moving(s, now)));
    if (stale || fixed.length !== settled.length || fixed.some((s, i) => settled[i] !== s)) {
      settled = fixed;
      const cached = dry.getContext('2d')!;
      cached.clearRect(0, 0, dry.width, dry.height);
      rebuild(cached, dry.width, dry.height, settled);
      stale = false;
    }
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.drawImage(dry, 0, 0, w, h);
    for (const s of list) if (!fixed.includes(s)) wash(ctx, s, w, h, now, still);
    ctx.restore();
    return !still && list.some((s) => moving(s, now));
  }
  function push(mark: Stroke | 'clear') {
    const old = history.push(mark);
    if (old) {
      const ctx = base.getContext('2d')!;
      if (old === 'clear') ctx.clearRect(0, 0, base.width, base.height);
      else if (!old.wet) wash(ctx, old, base.width, base.height, now, true);
    }
    refresh();
  }
  function begin(p: Point) {
    active = {
      points: [p],
      seed: Math.floor(Math.random() * 4294967296),
      color,
      wet: wet && !motion.matches,
      size: +size.value / 720,
      spread: +spread.value / 100,
      time: now,
    };
    push(active);
  }
  function finish() {
    if (active) {
      active.time = now;
      active = undefined;
      stale = true;
      wake();
    }
    pointer = undefined;
  }
  function locate(e: PointerEvent) {
    const { x, y } = point(e);
    return { x: (x - bounds.x) / bounds.w, y: (y - bounds.y) / bounds.h };
  }
  canvas.onpointerdown = (e) => {
    if (pointer !== undefined || e.button !== 0) return;
    const p = locate(e);
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    begin(p);
  };
  function extend(e: PointerEvent) {
    if (e.pointerId !== pointer || !active) return;
    const p = locate(e);
    sample(active, { x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) }, ratio);
    active.time = now;
    wake();
  }
  canvas.onpointermove = extend;
  canvas.onpointerup = (e) => {
    if (e.pointerId === pointer) {
      extend(e);
      finish();
    }
  };
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    if (e.pointerId === pointer) finish();
  };
  window.addEventListener('blur', finish);
  for (const btn of colors)
    btn.onclick = () => {
      color = btn.dataset.color!;
      for (const b of colors) b.setAttribute('aria-pressed', String(b === btn));
    };
  el('wet').onclick = () => choose(true);
  el('dry').onclick = () => choose(false);
  el('drop').onclick = () => {
    finish();
    const p = +el<HTMLSelectElement>('position').value;
    begin({ x: 0.2 + (p % 3) * 0.3, y: 0.2 + Math.floor(p / 3) * 0.3 });
    finish();
    render();
  };
  el('clearBtn').onclick = () => {
    finish();
    push('clear');
    render();
  };
  canvas.onkeydown = (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) el('clearBtn').click();
    }
  };
  undo.onclick = () => {
    finish();
    history.undo();
    refresh();
    render();
  };
  redo.onclick = () => {
    finish();
    const s = history.redo();
    if (s && s !== 'clear') s.time = now;
    refresh();
    render();
  };
  init(
    (dt) => {
      if (proof.open) return false;
      now += dt;
      return render();
    },
    () => {
      finish();
      const { width, height } = area;
      if (!history.marks.length && !history.future.length && !history.merged) {
        ratio = Math.min(6, Math.max(0.2, width / height));
        base.width = Math.round(2000 * Math.min(1, ratio));
        base.height = Math.round(2000 / Math.max(1, ratio));
      }
      bounds = fit(width, height, ratio);
      const { x, y, w, h } = bounds;
      Object.assign(paper.style, {
        left: x + 'px',
        top: y + 'px',
        width: w + 'px',
        height: h + 'px',
      });
      dry.width = Math.round((w * canvas.width) / width);
      dry.height = Math.round((h * canvas.height) / height);
      stale = true;
      choose(wet);
    },
  );
}
