import {
  copy,
  action,
  button,
  element,
  label,
  link,
  shortTitle,
  show,
  status,
  text,
} from './graph-ui';
import type { GardenIndex } from '../lib/graph-index';
import { referenceNode, templateOf, backupOf, restoreArchive } from '../lib/workspace';
import { setupLocalGarden, downloadJson } from './local-garden';
import { parseGardenData } from './graph-data';
import {
  cloneGardenData,
  hasLinkBetween,
  linkEndpointId,
  removeNodeAndLinks,
  removeSingleLink,
  type GraphLink,
  type GardenData,
} from './graph-types';
import { citationOf, draftDialog } from './graph-controls';
import type { Network } from './network';

export function setupSandbox(network: Network, index: () => GardenIndex | undefined) {
  let data: GardenData | undefined;
  let selected: string | undefined,
    edge: GraphLink | undefined,
    start: string | undefined,
    end: string | undefined;
  let initialized: Promise<void> | undefined;
  let resolved: GardenIndex | undefined;
  const note = element<HTMLTextAreaElement>('annotation');
  const route = element<HTMLSelectElement>('sandbox-trail');
  const storage = setupLocalGarden(
    index,
    () => data!,
    (next) => {
      element<HTMLTextAreaElement>('node-title-input').value = '';
      replace(next, undefined, false);
    },
  );
  function init() {
    return (initialized ??= storage.init().then((loaded) => {
      data = loaded;
    }));
  }
  const search = element<HTMLInputElement>('sandbox-search');
  const find = (id?: string) => data?.nodes.find((n) => n.id === id);
  note.oninput = () => {
    const node = find(selected);
    if (!node) return;
    node.annotation = note.value;
    storage.dirty();
  };
  button('copy-annotation').onclick = async () => {
    if (await copy(note.value)) status('批注已复制。');
    else {
      note.select();
      status('请手动复制选中的批注。');
    }
  };
  const title = (id?: string) => shortTitle(find(id)?.title || '未选择');
  const describe = (l: GraphLink) =>
    title(linkEndpointId(l.source)) + ' → ' + title(linkEndpointId(l.target));
  function endpoints() {
    label('link-source-label', '起点: ' + title(start));
    label('link-target-label', '终点: ' + title(end));
  }
  function select(id?: string, l?: GraphLink, center = false) {
    selected = id;
    edge = l;
    const node = find(id);
    if (l) network.selectLink(linkEndpointId(l.source), linkEndpointId(l.target));
    else network.focus(id || '', center);
    label('sandbox-pick', l ? describe(l) : node?.title || '选择节点或连线');
    show('btn-delete-selected', !!node);
    show('btn-delete-link', !!l);
    const actions = element('sandbox-actions');
    actions.replaceChildren();
    const related = element('sandbox-links');
    related.replaceChildren();
    show('annotation-box', !!node);
    note.value = node?.annotation || '';
    const original = node?.sourceId ? index()?.works.get(node.sourceId) : undefined;
    label('sandbox-quote', original?.preview || '');
    show('sandbox-quote', !!original);
    if (!node || (node.sourceId && !original)) return;
    const body = original?.preview || node.title;
    const citation = original && citationOf(original);
    if (node.url) actions.append(link(original ? '读原文 ↗' : '外部链接 ↗', node.url));
    actions.append(
      action('问园丁', () => draftDialog(body, 'ai')),
      action('做卡片', () => draftDialog(body, 'card', undefined, citation)),
      action('做海报', () => draftDialog(body, 'poster', undefined, citation)),
    );
    for (const relation of data!.links) {
      if (linkEndpointId(relation.source) === id || linkEndpointId(relation.target) === id)
        related.append(action(describe(relation), () => select(undefined, relation)));
    }
  }
  function filter() {
    const term = search.value.trim().toLowerCase();
    const hits = data!.nodes.filter((n) =>
      (n.title + ' ' + (n.annotation || '')).toLowerCase().includes(term),
    );
    network.filter(term ? new Set(hits.map((n) => n.id)) : null);
    const list = element('sandbox-nodes');
    list.replaceChildren(
      ...hits.map((n) => action(shortTitle(n.title), () => select(n.id, undefined, true))),
    );
    if (!hits.length) list.append(text('p', term ? '没有匹配的想法' : '画布为空', 'meta'));
  }
  function open(empty = false) {
    const current = index();
    if (current !== resolved) {
      if (data) data = restoreArchive(backupOf(data), current);
      resolved = current;
      route.replaceChildren(...(current?.trails || []).map((t) => new Option(t.title, t.slug)));
    }
    data ??= current && !empty ? templateOf(current) : { nodes: [], links: [] };
    network.setData(data, true);
    filter();
    select(selected, edge);
    endpoints();
    button('btn-load-garden').disabled = !current;
    button('load-trail').disabled = route.disabled = !current?.trails.length;
  }
  function replace(next: GardenData, id?: string, save = true) {
    data = next;
    start = end = undefined;
    selected = id;
    edge = undefined;
    search.value = '';
    if (element('workspace').dataset.view === 'sandbox') {
      open();
      if (id) network.focus(id);
    }
    if (save) storage.dirty();
  }
  function add(value: string) {
    if (!data || data.nodes.length >= 2000) {
      status('画布已满，请先导出并整理现有节点。');
      return false;
    }
    const node = {
      id: 'sandbox-' + crypto.randomUUID(),
      group: element<HTMLSelectElement>('node-group-input').value,
      title: value,
    };
    replace({ ...data, nodes: [...data.nodes, node] }, node.id);
    return true;
  }
  function collect(sourceId: string) {
    if (!data || !index()?.works.has(sourceId)) return;
    const existing = data.nodes.find((n) => n.sourceId === sourceId);
    if (existing) {
      search.value = '';
      filter();
      select(existing.id, undefined, true);
      status('已定位到沙盒中的原作。');
      return;
    }
    if (data.nodes.length >= 2000) return status('画布已满，请先整理节点。');
    const node = referenceNode(index(), sourceId, 'source-' + crypto.randomUUID());
    replace({ ...data, nodes: [...data.nodes, node] }, node.id);
    status('已收进沙盒，可在原句旁写下批注。');
  }
  search.oninput = filter;
  element('add-form').onsubmit = (e) => {
    e.preventDefault();
    const input = element<HTMLTextAreaElement>('node-title-input');
    if (input.value.trim() && add(input.value)) input.value = '';
  };
  button('btn-set-source').onclick = () => {
    start = selected;
    endpoints();
  };
  button('btn-set-target').onclick = () => {
    end = selected;
    endpoints();
  };
  button('btn-create-link').onclick = () => {
    if (!data || !start || !end || !find(start) || !find(end))
      return status('请先选择起点和终点。');
    if (start === end || hasLinkBetween(data.links, start, end))
      return status('请选择两个不同且尚未连接的节点。');
    if (data.links.length >= 10000) return status('连线已达上限。');
    status('');
    replace({ ...data, links: [...data.links, { source: start, target: end }] });
  };
  button('btn-delete-selected').onclick = () => {
    if (data && selected && confirm('删除「' + title(selected) + '」及其连线？'))
      replace(removeNodeAndLinks(data.nodes, data.links, selected));
  };
  button('btn-delete-link').onclick = () => {
    if (data && edge && confirm('断开此连线？'))
      replace({ ...data, links: removeSingleLink(data.links, edge) });
  };
  button('btn-load-garden').onclick = () => {
    const garden = index();
    if (garden && confirm('用公开花园模板替换当前沙盒？')) replace(templateOf(garden));
  };
  button('load-trail').onclick = () => {
    const garden = index(),
      t = garden?.trails.find((item) => item.slug === route.value);
    if (garden && t && confirm('用《' + t.title + '》的主线和岔路替换当前沙盒？'))
      replace(templateOf(garden, t), t.entry);
  };
  button('btn-clear-all').onclick = () => {
    if (confirm('清空当前画布及批注，从空白开始？已开启的本机保存也将更新。'))
      replace({ nodes: [], links: [] });
  };
  button('btn-export-json').onclick = () => {
    if (!data) return;
    const nodes = data.nodes.map(({ id, title, url, group }) => ({
      id,
      title,
      group,
      url: url || '',
    }));
    downloadJson('newmaybe-mindmap-', { nodes, links: cloneGardenData(data).links });
  };
  const input = element<HTMLInputElement>('import-json-file');
  button('btn-import-json').onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    await init();
    const previous = data;
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error('文件不能超过 8 MiB');
      const next = parseGardenData(JSON.parse(await file.text()));
      if (data !== previous || element('sandbox-controls').hidden) return;
      if (data?.nodes.length && !confirm('用导入的文件替换当前沙盒？')) return;
      replace(next);
      status('已导入沙盒。');
    } catch (error) {
      status(
        '导入失败，原画布已保留。' +
          (error instanceof SyntaxError ? '请检查 JSON 格式。' : String(error)),
      );
    }
  };
  return {
    init,
    saved: storage.saved,
    collect,
    open,
    select,
    add,
    connect(a: string, b: string) {
      select(
        undefined,
        data?.links.find((l) => linkEndpointId(l.source) === a && linkEndpointId(l.target) === b),
      );
    },
  };
}
