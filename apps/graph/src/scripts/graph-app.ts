import { parsePublicGarden, type GardenIndex } from '../lib/graph-index';
import { button, element, label, show, status } from './graph-ui';
import { setupGraphPanel, panel } from './graph-panel';
import { setupWalk } from './trail-layout';
import { setupReader } from './reader';
import { setupDirectory } from './directory';
import { locate, publicPath, trailPosition, follow, type Position } from './navigation';
import { setupPeriod } from './period';
import { setupNetwork } from './network';
import { setupSandbox } from './sandbox';
import { draftDialog } from './graph-controls';

// Note: see .agents/notes/implemented/2026-12-30-graph-reading.md
let index: GardenIndex | undefined;
let pos: Position = { view: 'catalog' };
let editing = false;
let open = true;
let initialDraft = new URLSearchParams(location.hash.slice(1)).get('draft');
if (initialDraft !== null || new URLSearchParams(location.search).has('add_node')) {
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.delete('add_node');
  history.replaceState(null, '', url);
}
let drawWalk: ReturnType<typeof setupWalk>;
let reader: ReturnType<typeof setupReader>;
let directory: ReturnType<typeof setupDirectory>;
let period: ReturnType<typeof setupPeriod>;

let lastTrail: Position | undefined;
const network = setupNetwork({
  pick(id) {
    if (editing) {
      sandbox.select(id);
      if (id) setPanel(true);
    } else if (pos.focus !== id) go({ ...pos, focus: id }, false);
  },
  compare(a, b) {
    if (editing) {
      sandbox.connect(a, b);
      setPanel(true);
    } else reader.pair(a, b);
  },
});
const sandbox = setupSandbox(network, () => index);
const unsubscribe = setupGraphPanel(network.refresh);
const workspace = element('workspace');
const smallScreen = matchMedia('(max-width: 800px)');
smallScreen.onchange = () => {
  if (!editing && pos.view === 'trail' && smallScreen.matches) setPanel(true);
};
function setPanel(value: boolean) {
  open = value;
  panel(value, editing);
  workspace.classList.toggle('full', !value);
  show('connections', !editing && value && !!pos.focus);
}
button('graph-controls-toggle').onclick = () => setPanel(!open);
function chrome() {
  show('workspace', true);
  show('fallback', !index && !editing);
  label('empty-sandbox', editing ? '返回文字阅读' : '使用空白沙盒');
  show('modes', true);
  const view = editing ? 'sandbox' : pos.view;
  workspace.dataset.view = view;
  for (const [id, mode] of [
    ['btn-trail', 'trail'],
    ['btn-mode-view', 'map'],
    ['btn-catalog', 'catalog'],
    ['btn-mode-sandbox', 'sandbox'],
  ]) {
    button(id).setAttribute('aria-pressed', String(mode === view));
    button(id).disabled =
      mode !== 'sandbox' && (!index || (mode === 'trail' && !index.trails.length));
  }
  show('open-search', !editing && !!index);
  if (editing) {
    show('period', false);
    show('resume-view', false);
  }
  show('walk', view === 'trail');
  show('trails', view === 'trail');
  show('steps', view === 'trail');
  show('network', view === 'sandbox' || view === 'map');
  show('catalog', view === 'catalog');
  show('return-trail', !!pos.back && !editing);
  show('view-caption', editing || (view !== 'trail' && !pos.back));
  if (editing) label('view-caption', '私人沙盒 · 不同步到云端');
  else if (view === 'map') label('view-caption', '选择作品读原句，选择连线对读');
  else if (view === 'catalog') label('view-caption', '全部作品 · 按日期倒序');
  if (pos.back && !editing) {
    const back = pos.back;
    label('return-trail', '← 回到漫游 · ' + index!.works.get(back.focus)!.title);
    button('return-trail').onclick = () => go({ ...back, view: 'trail' });
  }
  setPanel(true);
}
function render(center = true) {
  if (!index) return;
  editing = false;
  if (history.state?.gardenOpen) history.replaceState({ ...history.state, gardenOpen: false }, '');
  chrome();
  const { map, subset } = period.update(pos);
  directory.update(subset, pos.view === 'trail');
  const t = index.trails.find((t) => t.slug === pos.trail);
  if (pos.view === 'map') {
    network.setData(map, false);
    network.focus(pos.focus || '', center);
  } else network.stop();
  if (t && pos.focus) {
    lastTrail = pos;
    drawWalk(t, pos.focus);
  }
  if (pos.view === 'catalog') directory.highlight(pos.focus);
  reader.render(pos, t, subset);
}
function remember() {
  if (editing || !index) return;
  history.replaceState(
    {
      back: pos.back,
      resume: pos.resume,
      hiddenFocus: pos.hiddenFocus,
      from: pos.from,
      filters: directory.filters(),
      scroll: element('catalog-list').scrollTop,
      y: window.scrollY,
      focusId: document.activeElement?.id,
      workId: (document.activeElement as HTMLElement | null)?.dataset?.id,
    },
    '',
  );
}
function go(next: Position, center = true) {
  if (!index) return;
  remember();
  status('');
  if (next.view === 'trail') {
    next = {
      ...next,
      resume:
        pos.view === 'trail' ? pos.resume : { view: pos.view, year: pos.year, focus: pos.focus },
    };
  } else if (pos.year && !next.year) next = { ...next, year: pos.year };
  if (next.focus) next.hiddenFocus = undefined;
  const adjacent =
    pos.focus &&
    next.focus &&
    (!next.year || index.works.get(pos.focus)!.date.slice(0, 4) <= next.year) &&
    index.neighbors.get(next.focus)?.has(pos.focus);
  pos = { ...next, from: adjacent ? pos.focus : undefined };
  history.pushState(
    { back: pos.back, resume: pos.resume, from: pos.from, filters: directory.filters() },
    '',
    publicPath(pos),
  );
  render(center);
  const narrow = smallScreen.matches;
  if (narrow && pos.focus && (pos.view !== 'map' || center)) {
    element('read-title').focus({ preventScroll: true });
    element('reader').scrollIntoView({ block: 'nearest' });
  } else if (!narrow && window.scrollY > workspace.offsetTop + 50) {
    workspace.scrollIntoView({ block: 'start' });
  }
}
async function enterSandbox(empty = false) {
  if (editing) return;
  // The public graph must not remain interactive while the private index opens.
  network.stop();
  await sandbox.init();
  if (editing) return;
  remember();
  editing = true;
  history.replaceState({ ...history.state, gardenOpen: true }, '');
  chrome();
  network.stop();
  status('');
  sandbox.open(empty);
}
function restore(preserveSandbox = false) {
  if (!index) return;
  const found = locate(index, new URLSearchParams(location.search));
  pos = found.position;
  const saved = history.state;
  if (
    saved?.back &&
    index.works.has(saved.back.focus) &&
    index.trails.some((t) => t.slug === saved.back.trail)
  )
    pos.back = saved.back;
  if (
    saved?.resume &&
    pos.view === 'trail' &&
    (!saved.resume.focus || index.works.has(saved.resume.focus))
  )
    pos.resume = saved.resume;
  if (saved?.hiddenFocus && pos.year && index.works.has(saved.hiddenFocus))
    pos.hiddenFocus = saved.hiddenFocus;
  if (saved?.filters) directory.restore(saved.filters);
  if (
    pos.focus &&
    saved?.from &&
    (!pos.year || (index.works.get(saved.from)?.date.slice(0, 4) || '9999') <= pos.year) &&
    index.neighbors.get(pos.focus)?.has(saved.from)
  )
    pos.from = saved.from;
  if (preserveSandbox) return;
  status(found.message || '');
  render();
  if (saved) {
    element('catalog-list').scrollTop = saved.scroll || 0;
    const trigger = saved.workId
      ? [...workspace.querySelectorAll<HTMLElement>('[data-id]')].find(
          (el) => el.dataset.id === saved.workId && el.getClientRects().length,
        )
      : saved.focusId && document.getElementById(saved.focusId);
    if (trigger) trigger.focus({ preventScroll: true });
    if (typeof saved.y === 'number') window.scrollTo(0, saved.y);
  }
}
button('btn-mode-sandbox').onclick = () => enterSandbox();
button('collect-work').onclick = async () => {
  const id = pos.focus;
  if (!id || editing) return;
  await enterSandbox(true);
  sandbox.collect(id);
  element('annotation').focus();
};
button('empty-sandbox').onclick = () => {
  if (!editing) return enterSandbox();
  editing = false;
  network.stop();
  show('workspace', false);
  show('modes', false);
  show('fallback', true);
  label('empty-sandbox', '返回我的沙盒');
};
button('btn-trail').onclick = () => {
  if (!index) return;
  if (editing && pos.view === 'trail') {
    restore();
    return;
  }
  const t = index.trails[0];
  go(lastTrail || trailPosition(t));
};
button('resume-period').onclick = () => {
  if (pos.resume) go(pos.resume);
};
button('btn-mode-view').onclick = () => {
  if (pos.resume?.view === 'map') {
    go(pos.resume);
    return;
  }
  if (editing && pos.view === 'map') {
    editing = false;
    render(false);
    return;
  }
  go(
    {
      view: 'map',
      focus: pos.focus,
      back: pos.view === 'trail' ? { trail: pos.trail!, focus: pos.focus! } : pos.back,
    },
    false,
  );
};
function browseAll() {
  if (pos.resume?.view === 'catalog') {
    go(pos.resume);
    return;
  }
  if (editing && pos.view === 'catalog') {
    restore();
    return;
  }
  go({ view: 'catalog', focus: pos.focus });
  directory.clear();
  directory.highlight(pos.focus);
  remember();
}
button('btn-catalog').onclick = browseAll;
window.addEventListener('popstate', () => {
  for (const d of document.querySelectorAll('dialog[open]')) (d as HTMLDialogElement).close();
  restore();
});
window.addEventListener('keydown', (e) => {
  if (
    document.querySelector('dialog[open]') ||
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement ||
    e.target instanceof HTMLSelectElement
  )
    return;
  if (e.key === '/' && !editing && index) {
    e.preventDefault();
    button('open-search').click();
  }
  if (e.key !== 'Escape') return;
  const layout = element<HTMLDetailsElement>('physics-panel');
  if (layout.open) {
    layout.open = false;
    layout.querySelector('summary')?.focus();
    return;
  }
  if (!editing && pos.focus && !element('read-more').hidden) {
    button('more').click();
    button('more').focus();
    return;
  }
  if (editing) sandbox.select();
  else if (pos.view !== 'trail' && pos.focus) go({ ...pos, focus: undefined }, false);
});
function receiveDraft() {
  if (!initialDraft) return;
  draftDialog(initialDraft, 'sandbox', async (body) => {
    await enterSandbox(true);
    return sandbox.add(body);
  });
  initialDraft = null;
}
function attach(data: GardenIndex) {
  index = data;

  period = setupPeriod(
    data,
    (year, id) => {
      const focus = id || pos.focus || pos.hiddenFocus;
      const hidden = !!(focus && year && data.works.get(focus)!.date.slice(0, 4) > year);
      pos = {
        view: pos.view,
        year,
        focus: hidden ? undefined : focus,
        hiddenFocus: hidden ? focus : undefined,
        back: pos.back,
      };
      status('');
      history.replaceState(null, '', publicPath(pos));
      render();
      remember();
    },
    (a, b) => reader.pair(a, b),
  );

  reader = setupReader(data, () => pos, go);
  drawWalk = setupWalk(data, go);
  directory = setupDirectory(
    data,
    (id) => go({ ...pos, focus: id || undefined }),
    (id) => go(follow(data, pos, id)),
    browseAll,
    (hideSelection) => {
      if (hideSelection) {
        pos = { view: 'catalog', year: pos.year };
        history.replaceState(null, '', publicPath(pos));
        render();
      }
      remember();
    },
  );
  if (editing) {
    restore(true);
    chrome();
    sandbox.open();
  } else restore();
}
async function load() {
  button('retry').disabled = true;
  try {
    const response = await fetch('/graph-data.json', { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('图谱加载失败');
    const garden = parsePublicGarden(await response.json());
    show('error', false);
    attach(garden);
  } catch (error) {
    console.error('图谱加载失败', error);
    show('error', true);
    show('fallback', !editing);
  } finally {
    button('retry').disabled = false;
  }
}
button('retry').onclick = load;
if (history.state?.gardenOpen && !initialDraft) {
  void sandbox.init().then(() => {
    if (sandbox.saved()) return enterSandbox();
  });
}
receiveDraft();
void load();
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) {
    network.destroy();
    unsubscribe();
  }
});
