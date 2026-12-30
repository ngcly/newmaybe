import { emptyFilters, search, type GardenIndex, type Work } from '../lib/graph-index';
import { element, action, button, label, text } from './graph-ui';

export function setupDirectory(
  index: GardenIndex,
  select: (id: string) => void,
  openResult: (id: string) => void,
  all: () => void,
  updateFilters: (hideSelection: boolean) => void,
) {
  let inTrail = false;
  const queries = ['', ''];
  const form = element<HTMLFormElement>('search-form'),
    dialog = element<HTMLDialogElement>('finder');
  const input = element<HTMLInputElement>('graph-search');
  const kind = element<HTMLSelectElement>('filter-kind'),
    year = element<HTMLSelectElement>('filter-year'),
    scope = element<HTMLSelectElement>('filter-scope');
  for (const name of new Set(index.nodes.map((n) => n.kind))) kind.add(new Option(name, name));
  for (const name of [...new Set(index.nodes.map((n) => n.date.slice(0, 4)))].sort().reverse())
    year.add(new Option(name, name));
  function row(n: Work, sub: string, click: () => void) {
    const b = action('', click, 'work-row');
    b.dataset.id = n.id;
    b.append(text('span', n.title), text('span', n.date + ' · ' + n.kind, 'meta'));
    if (sub) b.append(text('small', sub));
    return b;
  }
  const list = element('catalog-list');
  let active: string | undefined;
  const filters = () => ({ kind: kind.value, scope: scope.value, year: year.value });
  function renderCatalog() {
    const results = search(index, { ...filters(), query: '' });
    label(
      'catalog-count',
      results.length ? '共 ' + results.length + ' 条' : '没有符合条件的篇目，请更换或清除筛选。',
    );
    list.replaceChildren(
      ...results.map(({ work: n }) =>
        row(n, [n.author, n.source].filter(Boolean).join(' '), () => select(n.id)),
      ),
    );
    highlight(active);
  }
  function highlight(id?: string) {
    active = id;
    for (const b of list.querySelectorAll('button')) {
      if (b.dataset.id === id) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    }
  }
  function clear() {
    kind.value = year.value = scope.value = '';
    renderCatalog();
    list.scrollTop = 0;
  }
  for (const el of [kind, year, scope])
    el.onchange = () => {
      renderCatalog();
      list.scrollTop = 0;
      updateFilters(!!active && !list.querySelector('[aria-current]'));
    };
  button('filters-clear').onclick = () => {
    clear();
    updateFilters(false);
  };
  renderCatalog();
  const results = element('search-results');
  function renderSearch() {
    const hits = search(index, { ...emptyFilters, query: input.value });
    label(
      'search-summary',
      hits.length ? hits.length + ' 条结果' : '没有匹配的作品，试试清除关键词。',
    );
    results.replaceChildren(
      ...hits.map(({ work: n, match, value }) => {
        const opening = n.preview.split('\n')[0];
        const snippet = !match
          ? opening
          : match === '原句'
            ? match + ' · ' + value
            : [match + ' · ' + value, opening].join('\n');
        return row(n, snippet, () => {
          dialog.close();
          openResult(n.id);
        });
      }),
    );
    results.scrollTop = 0;
  }
  input.oninput = renderSearch;
  // A search input normally consumes Escape to clear the query before the dialog sees it.
  input.onkeydown = (e) => {
    if (e.key !== 'Escape' || e.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    dialog.close();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    results.querySelector('button')?.click();
  };
  button('search-clear-btn').onclick = () => {
    input.value = '';
    renderSearch();
    input.focus();
  };
  button('open-search').onclick = () => {
    renderSearch();
    dialog.showModal();
    input.focus();
    input.select();
  };
  button('close-search').onclick = () => dialog.close();
  button('browse-all').onclick = () => {
    dialog.close();
    all();
  };
  return {
    update(next: GardenIndex, trail: boolean) {
      if (inTrail !== trail) {
        queries[Number(inTrail)] = input.value;
        input.value = queries[Number(trail)];
        inTrail = trail;
      }
      if (index === next) return;
      index = next;
      const available = new Set(index.nodes.map((n) => n.date.slice(0, 4)));
      for (const opt of Array.from(year.options))
        opt.disabled = !!opt.value && !available.has(opt.value);
      if (!available.has(year.value)) year.value = '';
      renderCatalog();
    },
    highlight,
    clear,
    filters,
    restore(f: ReturnType<typeof filters>) {
      kind.value = f.kind;
      scope.value = f.scope;
      year.value = f.year;
      renderCatalog();
    },
  };
}
