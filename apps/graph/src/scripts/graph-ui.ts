import { aiDraftUrl, resolveSubdomainBrowser } from '@newmaybe/content/utils';
import { linkEndpointTitle, type GraphLink, type GraphMode, type GraphNode } from './graph-types';

const getThemeColor = (name: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const colors: Record<string, () => string> = {
  posts: () => getThemeColor('--ink'),
  notes: () => getThemeColor('--ochre'),
  memories: () => getThemeColor('--ink-soft'),
  excerpts: () => getThemeColor('--ink-faint'),
  fragments: () => getThemeColor('--line'),
};

const nodeRadii: Record<string, number> = {
  posts: 12,
  notes: 10,
  memories: 9,
  excerpts: 8,
  fragments: 7,
};

export const typeLabels: Record<string, string> = {
  posts: '文章',
  notes: '笔记',
  memories: '记忆',
  excerpts: '拾遗',
  fragments: '念头',
};

export function getNodeColor(group: string): string {
  return colors[group] ? colors[group]() : getThemeColor('--ochre');
}

export function getNodeRadius(group: string): number {
  return nodeRadii[group] || 10;
}

export function announceToScreenReader(msg: string): void {
  const announcer = document.getElementById('aria-announcer');
  if (announcer) {
    announcer.textContent = '';
    requestAnimationFrame(() => {
      announcer.textContent = msg;
    });
  }
}

export function populateNodeList(nodes: GraphNode[], onFocusNode: (node: GraphNode) => void): void {
  const container = document.getElementById('node-list-content');
  if (!container) return;

  const groups: Record<string, GraphNode[]> = {};
  for (const n of nodes) {
    const grp = n.group || 'other';
    if (!groups[grp]) groups[grp] = [];
    groups[grp].push(n);
  }

  const groupOrder = ['posts', 'notes', 'memories', 'excerpts', 'fragments'];
  container.replaceChildren();
  for (const grp of groupOrder) {
    const items = groups[grp];
    if (!items || items.length === 0) continue;
    const group = document.createElement('div');
    group.className = 'node-list-group';
    const label = document.createElement('div');
    label.className = 'node-list-group-label';
    label.textContent = typeLabels[grp] || grp;
    group.appendChild(label);
    for (const n of items) {
      const button = document.createElement('button');
      button.className = 'node-list-item';
      button.dataset.nodeId = n.id;
      button.textContent = n.title;
      button.addEventListener('click', () => onFocusNode(n));
      group.appendChild(button);
    }
    container.appendChild(group);
  }

  if (!container.childElementCount) {
    const empty = document.createElement('div');
    empty.className = 'search-empty';
    empty.style.cssText =
      'font-size:var(--fs-xs);color:var(--ink-faint);padding:1rem 0;text-align:center';
    empty.textContent = '暂无节点数据';
    container.appendChild(empty);
  }
}

function setReader(node: GraphNode) {
  const link = document.querySelector<HTMLAnchorElement>('#node-ai');
  if (!link) return;
  link.textContent = node.url ? 'AI 共读' : '问园丁';
  link.href = node.url
    ? resolveSubdomainBrowser('https://ai.newmaybe.com/?read=' + encodeURIComponent(node.id))
    : aiDraftUrl(node.title);
}

export function renderHoverNodeCard(node: GraphNode): void {
  setReader(node);
  const typeEl = document.getElementById('detail-type');
  const titleEl = document.getElementById('detail-title');
  const tipEl = document.getElementById('detail-tip');
  const cardEl = document.getElementById('detail-card');
  const actionsEl = document.getElementById('detail-cross-actions');
  if (typeEl) typeEl.innerText = typeLabels[node.group] || '想法';
  if (titleEl) titleEl.innerText = node.title;
  if (tipEl) {
    tipEl.innerText = node.url ? '双击该圆点跳转主域查看全文 ↗' : '心智沙盒自定义节点';
  }
  if (cardEl) cardEl.style.display = 'block';
  if (actionsEl) actionsEl.style.display = 'flex';
}

export function renderSelectedNodeCard(node: GraphNode, mode: GraphMode): void {
  setReader(node);
  const detailCard = document.getElementById('detail-card');
  const typeEl = document.getElementById('detail-type');
  const titleEl = document.getElementById('detail-title');
  const tipEl = document.getElementById('detail-tip');
  const delNodeBtn = document.getElementById('btn-delete-selected');
  const delLinkBtn = document.getElementById('btn-delete-link');
  const crossActions = document.getElementById('detail-cross-actions');

  if (typeEl) typeEl.innerText = typeLabels[node.group] || '自定义';
  if (titleEl) titleEl.innerText = node.title;
  if (tipEl) {
    tipEl.innerText = node.url ? '双击该圆点跳转主域查看全文 ↗' : '心智沙盒自定义节点';
  }
  if (delNodeBtn) delNodeBtn.style.display = mode === 'sandbox' ? 'inline-block' : 'none';
  if (delLinkBtn) delLinkBtn.style.display = 'none';
  if (crossActions) crossActions.style.display = 'flex';
  if (detailCard) detailCard.style.display = 'block';
}

export function renderSelectedLinkCard(link: GraphLink): { sTitle: string; tTitle: string } {
  const detailCard = document.getElementById('detail-card');
  const typeEl = document.getElementById('detail-type');
  const titleEl = document.getElementById('detail-title');
  const tipEl = document.getElementById('detail-tip');
  const delNodeBtn = document.getElementById('btn-delete-selected');
  const delLinkBtn = document.getElementById('btn-delete-link');
  const crossActions = document.getElementById('detail-cross-actions');

  const sTitle = linkEndpointTitle(link.source);
  const tTitle = linkEndpointTitle(link.target);
  if (typeEl) typeEl.innerText = '连线 / Connection';
  if (titleEl) titleEl.innerText = `${sTitle} ↔ ${tTitle}`;
  if (tipEl) tipEl.innerText = '代表想法间的知识关联网络';
  if (delNodeBtn) delNodeBtn.style.display = 'none';
  if (delLinkBtn) delLinkBtn.style.display = 'inline-block';
  if (crossActions) crossActions.style.display = 'none';
  if (detailCard) detailCard.style.display = 'block';

  return { sTitle, tTitle };
}

export function hideDetailCard(): void {
  const detailCard = document.getElementById('detail-card');
  if (detailCard) detailCard.style.display = 'none';
}

export function resetLinkEndpointLabels(): void {
  const sourceLabel = document.getElementById('link-source-label');
  const targetLabel = document.getElementById('link-target-label');
  if (sourceLabel) sourceLabel.textContent = '起点: 未选择';
  if (targetLabel) targetLabel.textContent = '终点: 未选择';
}

export function setModeUI(mode: GraphMode, hasSelectedNode: boolean): void {
  const btnView = document.getElementById('btn-mode-view');
  const btnSandbox = document.getElementById('btn-mode-sandbox');
  const sbControls = document.getElementById('sandbox-controls');
  const delNodeBtn = document.getElementById('btn-delete-selected');
  const delLinkBtn = document.getElementById('btn-delete-link');

  const isSandbox = mode === 'sandbox';
  if (btnView) {
    btnView.classList.toggle('active', !isSandbox);
    btnView.setAttribute('aria-selected', String(!isSandbox));
    btnView.style.background = isSandbox ? 'transparent' : 'var(--paper-deep)';
    btnView.style.color = isSandbox ? 'var(--ink-soft)' : 'var(--ink)';
  }
  if (btnSandbox) {
    btnSandbox.classList.toggle('active', isSandbox);
    btnSandbox.setAttribute('aria-selected', String(isSandbox));
    btnSandbox.style.background = isSandbox ? 'var(--paper-deep)' : 'transparent';
    btnSandbox.style.color = isSandbox ? 'var(--ink)' : 'var(--ink-soft)';
  }
  if (sbControls) sbControls.style.display = isSandbox ? 'flex' : 'none';
  if (isSandbox) {
    if (hasSelectedNode && delNodeBtn) delNodeBtn.style.display = 'inline-block';
  } else {
    if (delNodeBtn) delNodeBtn.style.display = 'none';
    if (delLinkBtn) delLinkBtn.style.display = 'none';
  }
}
