import { motion, surface, color } from '../runtime/canvas';
import { el, bindQuote } from '../runtime/transfer';
import { parseCitation } from '@newmaybe/content/citation';
import { arrange, locate } from '../lib/lines';

export function verse(snow: boolean) {
  const stage = el('poem-stage'),
    reading = el('reading'),
    manual = el<HTMLDialogElement>('own');
  const canvas = el<HTMLCanvasElement>('canvas');
  if (!canvas.getContext('2d')) {
    stage.hidden = false;
    stage.textContent = '当前画布不可用，已切换到文字阅读。';
    stage.className = 'muted';
    reading.hidden = false;
    el('alley-text').hidden = snow;
    el('snow-text').hidden = !snow;
    el('byline').hidden = el('enter').hidden = el('read-verse').parentElement!.hidden = true;
    el('alley').removeAttribute('aria-current');
    el(snow ? 'snow' : 'alley').setAttribute('aria-current', 'page');
    return;
  }
  const { area, init, point, wake } = surface(canvas);
  const still = el<HTMLButtonElement>('still');
  const scatter = el<HTMLButtonElement>('scatter');
  const byline = el('byline');
  let key = snow ? 'snow' : 'alley',
    text = el(key + '-text').textContent!;
  let anchor = 0,
    page = 0,
    quiet = false,
    row = 0;
  const echo = el('echo-controls'),
    note = el('echo-note');
  const starts: number[] = JSON.parse(el('poems').dataset.echo || '[]');
  const traces = new Set<number>();
  const compared = el<HTMLDialogElement>('comparison');
  el('compare-snow').onclick = () => {
    for (const pre of compared.querySelectorAll(
      'section:first-child pre, section:last-child pre',
    )) {
      let offset = 0;
      const nodes = Array.from(pre.textContent!, (value) => {
        const marked = traces.has(offset);
        offset += value.length;
        if (!marked) return value;
        const mark = document.createElement('mark');
        mark.textContent = value;
        return mark;
      });
      pre.replaceChildren(...nodes);
    }
    compared.showModal();
  };
  let layout = arrange(text, 20, 10);
  let size = 20;
  type Letter = {
    value: string;
    index: number;
    echo: number;
    tx: number;
    ty: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
  };
  let glyphs: Letter[] = [];
  const reduced = () => motion.matches || quiet;
  function remember(g: Letter) {
    if (key !== 'snow' || layout.pages[page][0].part !== 3) return;
    if (traces.has(g.index - starts[0])) return;
    traces.add(g.index - starts[0]);
    note.textContent = '记下了 ' + traces.size + ' 个字的位置';
  }
  function display(replay = false) {
    const { width, height } = area;
    const lines = layout.pages[page];
    const part = lines[0].part;
    const returning = key === 'snow' && part === 5;
    if (key === 'snow')
      note.textContent =
        part === 3
          ? '拨开一行，记下它的位置'
          : returning && traces.size
            ? '上次拨过的 ' + traces.size + ' 个字，又落回这里'
            : '同样的六行，落了两次雪';
    glyphs = [];
    const step = size * 1.22,
      leading = size * 1.85;
    lines.forEach((line, n) => {
      const ty = height / 2 + (n - (lines.length - 1) / 2) * leading;
      let index = line.start;
      line.letters.forEach((value, i) => {
        const tx = width / 2 + (i - (line.letters.length - 1) / 2) * step;
        const echo = returning && replay && !reduced() && traces.has(index - starts[1]) ? 1250 : 0;
        glyphs.push({ value, index, echo, tx, ty, x: tx, y: ty, vx: 0, vy: 0 });
        index += value.length;
      });
    });
    el('page-count').textContent =
      '第 ' +
      lines[0].part +
      ' / ' +
      layout.parts +
      ' 节 · ' +
      (page + 1) +
      ' / ' +
      layout.pages.length +
      ' 页';
    el<HTMLButtonElement>('prev').disabled = page === 0;
    el<HTMLButtonElement>('next').disabled = page === layout.pages.length - 1;
    still.setAttribute('aria-pressed', String(reduced()));
    still.disabled = motion.matches;
    scatter.disabled = reduced();
    wake();
  }
  function paginate() {
    if (!area.width || !area.height) return;
    size = Math.min(24, Math.max(17, Math.floor(area.height / 17)));
    const rows = Math.max(1, Math.floor((area.height - 14) / (size * 1.85)));
    const cols = Math.max(1, Math.floor((area.width - 20) / (size * 1.22)));
    layout = arrange(text, cols, rows, key === 'snow');
    page = locate(layout.pages, anchor);
    display();
  }
  function load() {
    const own = key === 'private';
    for (const id of ['alley', 'snow', 'private']) {
      el(id + '-text').hidden = key !== id;
      if (id !== 'private') {
        el(id).removeAttribute('aria-current');
        if (key === id) el(id).setAttribute('aria-current', 'page');
      }
    }
    text = el(key + '-text').textContent!;
    echo.hidden = el('snow-links').hidden = key !== 'snow';
    if (own) {
      traces.clear();
      el('lab-name').textContent = '随风诗词';
      document.title = '随风诗词 · newmaybe 实验室';
      history.replaceState(null, '', location.pathname);
    }
    byline.textContent = own
      ? '自己的文字 · 仅本页试排'
      : key === 'snow'
        ? 'newmaybe《雪花谣》'
        : '戴望舒《雨巷》节选';
    el('read-verse').textContent = own ? '看全文' : '读原文';
    anchor = row = 0;
    paginate();
    void document.fonts.load('normal 20px "Noto Serif SC"', text).then(wake, wake);
  }
  function go(to: number) {
    page = to;
    row = 0;
    anchor = layout.pages[page][0].start;
    display(true);
  }
  function turn(dir: number) {
    go(page + dir);
  }
  el('first-snow').onclick = () => go(locate(layout.pages, starts[0]));
  el('last-snow').onclick = () => go(locate(layout.pages, starts[1]));
  el('prev').onclick = () => turn(-1);
  el('next').onclick = () => turn(1);
  still.onclick = () => {
    quiet = !quiet;
    display();
  };
  el('gather').onclick = () => display();
  scatter.onclick = () => {
    const lines = [...new Set(glyphs.map((g) => g.ty))];
    const y = lines[row++ % lines.length];
    for (const g of glyphs)
      if (g.ty === y) {
        remember(g);
        g.vy = -8 - Math.random() * 5;
        g.vx = Math.random() * 18 - 9;
      }
    wake();
  };
  function repel(e: PointerEvent) {
    if (reduced()) return;
    const { x, y } = point(e);
    for (const g of glyphs) {
      const dx = g.x - x,
        dy = g.y - y,
        d = Math.hypot(dx, dy);
      if (d >= 90) continue;
      if (d < 48) remember(g);
      const force = (90 - d) * 0.2;
      g.vx = Math.cos(Math.atan2(dy, dx)) * force;
      g.vy = Math.sin(Math.atan2(dy, dx)) * force;
    }
    wake();
  }
  canvas.onpointerdown = canvas.onpointermove = repel;
  el('read-verse').onclick = () => {
    reading.hidden = !reading.hidden;
    stage.hidden = !reading.hidden;
    if (key === 'snow') {
      el('first-snow').hidden = el('last-snow').hidden = note.hidden = !reading.hidden;
    }
    el('read-verse').textContent = reading.hidden
      ? key === 'private'
        ? '看全文'
        : '读原文'
      : '回到画布';
    el('next').parentElement!.hidden = still.parentElement!.hidden = !reading.hidden;
    if (!reading.hidden) reading.scrollIntoView({ block: 'start' });
    else el('titles').scrollIntoView({ block: 'nearest' });
  };
  el('enter').onclick = () => manual.showModal();
  el('close-verse').onclick = () => manual.close();
  el('preview-verse').onclick = () => {
    const own = el<HTMLTextAreaElement>('poem-input');
    if (!own.value.trim()) {
      own.focus();
      return;
    }
    if (!reading.hidden) el('read-verse').click();
    el('private-text').textContent = own.value;
    key = 'private';
    load();
    manual.close();
  };
  bindQuote(el('verse-card'), el('snow-text'), parseCitation(el('poems').dataset.source ?? null));
  init((dt) => {
    const { ctx, width, height } = area;
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = size + 'px ' + color('serif-cn');
    ctx.fillStyle = color('ink');
    ctx.strokeStyle = color('line');
    ctx.lineWidth = 0.55;
    let moving = false,
      prev: Letter | undefined;
    if (key === 'snow') {
      ctx.save();
      ctx.fillStyle = color('ink-faint');
      for (let i = 1; i <= 68; i++) {
        const x = ((i * 53) % 97) / 97,
          y = ((i * i * 17) % 103) / 103;
        if (Math.abs((x - 0.5) * width) < size * 8 && x > 0.1 && x < 0.9) continue;
        ctx.globalAlpha = 0.08 + (i % 5) * 0.035;
        ctx.beginPath();
        ctx.arc(x * width, y * height, 0.6 + (i % 4) * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    const step = dt * 0.06;
    for (const g of glyphs) {
      if (!reduced()) {
        g.vx = (g.vx + (g.tx - g.x) * 0.026 * step) * Math.pow(0.83, step);
        g.vy = (g.vy + (g.ty - g.y) * 0.026 * step) * Math.pow(0.83, step);
        g.x += g.vx * step;
        g.y += g.vy * step;
        if (Math.abs(g.vx) + Math.abs(g.vy) + Math.abs(g.x - g.tx) + Math.abs(g.y - g.ty) > 0.08)
          moving = true;
        else {
          g.x = g.tx;
          g.y = g.ty;
          g.vx = g.vy = 0;
        }
      }
      if (key === 'snow' && !reduced()) {
        if (g.echo > 0) {
          g.echo = Math.max(0, g.echo - dt);
          ctx.globalAlpha = Math.max(0.11, 1 - g.echo / 850);
          ctx.fillText(g.value, g.x, g.y - size * 1.2 * (g.echo / 1250) ** 2);
          ctx.globalAlpha = 1;
          moving = true;
          prev = undefined;
          continue;
        }
        if (Math.hypot(g.x - g.tx, g.y - g.ty) > size * 0.45) {
          ctx.globalAlpha = 0.13;
          ctx.fillText(g.value, g.tx, g.ty);
          ctx.globalAlpha = 1;
        }
      }
      if (prev && prev.ty === g.ty && key !== 'snow') {
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(g.x, g.y);
        ctx.stroke();
      }
      ctx.fillText(g.value, g.x, g.y);
      prev = g;
    }
    return moving;
  }, paginate);
  load();
}
