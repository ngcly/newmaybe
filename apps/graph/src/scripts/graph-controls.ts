import type { Selection } from 'd3';
import { setupGraphExport } from './graph-export';
import { parseGardenData } from './graph-data';
import {
  findNearestNodeInDirection,
  linkEndpointId,
  type GardenData,
  type GraphLink,
  type GraphNode,
} from './graph-types';
import { announceToScreenReader, typeLabels } from './graph-ui';

export interface GraphController {
  getNodes: () => GraphNode[];
  getLinks: () => GraphLink[];
  getSelectedNode: () => GraphNode | null;
  getSelectedLink: () => GraphLink | null;
  resolveSubdomain: (url: string) => string;
  switchToView: () => void;
  switchToSandbox: () => void;
  addSandboxNode: (title: string, group: string) => GraphNode;
  setLinkSource: () => void;
  setLinkTarget: () => void;
  createLink: () => void;
  deleteSelectedNode: () => void;
  deleteSelectedLink: () => void;
  loadOriginalGarden: () => void;
  clearAll: () => void;
  importGarden: (data: GardenData) => void;
  applySearchFilter: (query: string) => void;
  focusOnNode: (node: GraphNode) => void;
  setLinkDistance: (value: number) => void;
  setChargeStrength: (value: number) => void;
  setCollisionPadding: (value: number) => void;
  refreshThemeColors: () => void;
}

export function setupGraphControls(controller: GraphController): void {
  document.getElementById('btn-mode-view')?.addEventListener('click', () => {
    controller.switchToView();
  });
  document.getElementById('btn-mode-sandbox')?.addEventListener('click', () => {
    controller.switchToSandbox();
  });

  document.getElementById('btn-add-node')?.addEventListener('click', () => {
    const titleInput = document.getElementById('node-title-input') as HTMLInputElement | null;
    const groupInput = document.getElementById('node-group-input') as HTMLSelectElement | null;
    const title = titleInput?.value.trim();
    const group = groupInput?.value || 'notes';
    if (!title) return alert('请输入想法或节点名称');

    const created = controller.addSandboxNode(title, group);
    if (titleInput) titleInput.value = '';
    setTimeout(() => controller.focusOnNode(created), 100);
  });

  document.getElementById('btn-set-source')?.addEventListener('click', () => {
    controller.setLinkSource();
  });
  document.getElementById('btn-set-target')?.addEventListener('click', () => {
    controller.setLinkTarget();
  });
  document.getElementById('btn-create-link')?.addEventListener('click', () => {
    controller.createLink();
  });
  document.getElementById('btn-delete-selected')?.addEventListener('click', () => {
    controller.deleteSelectedNode();
  });
  document.getElementById('btn-delete-link')?.addEventListener('click', () => {
    controller.deleteSelectedLink();
  });
  document.getElementById('btn-load-garden')?.addEventListener('click', () => {
    controller.loadOriginalGarden();
  });
  document.getElementById('btn-clear-all')?.addEventListener('click', () => {
    controller.clearAll();
  });

  document.getElementById('btn-export-json')?.addEventListener('click', () => {
    const cleanNodes = controller.getNodes().map((n) => ({
      id: n.id,
      title: n.title,
      group: n.group,
      url: n.url || '',
    }));
    const cleanLinks = controller.getLinks().map((l) => ({
      source: linkEndpointId(l.source),
      target: linkEndpointId(l.target),
    }));

    const dataStr =
      'data:text/json;charset=utf-8,' +
      encodeURIComponent(JSON.stringify({ nodes: cleanNodes, links: cleanLinks }, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', dataStr);
    dlAnchor.setAttribute('download', `newmaybe-mindmap-${Date.now()}.json`);
    dlAnchor.click();
  });

  document.getElementById('import-json-file')?.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const raw = typeof e.target?.result === 'string' ? e.target.result : '';
        const data = parseGardenData(JSON.parse(raw));
        controller.importGarden(data);
        alert('沙盒网络导入成功！');
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        alert('解析 JSON 失败: ' + message);
      }
    };
    reader.readAsText(file);
  });

  const searchInput = document.getElementById('graph-search') as HTMLInputElement | null;
  const clearSearchBtn = document.getElementById('search-clear-btn');

  searchInput?.addEventListener('input', (event) => {
    const target = event.target as HTMLInputElement;
    const query = target.value.trim().toLowerCase();
    if (clearSearchBtn) clearSearchBtn.style.display = query ? 'block' : 'none';
    controller.applySearchFilter(query);
  });

  clearSearchBtn?.addEventListener('click', () => {
    if (searchInput) searchInput.value = '';
    clearSearchBtn.style.display = 'none';
    controller.applySearchFilter('');
  });

  searchInput?.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      const query = (e.target as HTMLInputElement).value.trim().toLowerCase();
      if (!query) return;
      const match = controller.getNodes().find((n) => n.title.toLowerCase().includes(query));
      if (match) controller.focusOnNode(match);
    }
  });

  document.getElementById('slider-link-dist')?.addEventListener('input', (event) => {
    const val = parseInt((event.target as HTMLInputElement).value, 10);
    const valEl = document.getElementById('val-link-dist');
    if (valEl) valEl.innerText = String(val);
    controller.setLinkDistance(val);
  });

  document.getElementById('slider-charge')?.addEventListener('input', (event) => {
    const val = parseInt((event.target as HTMLInputElement).value, 10);
    const valEl = document.getElementById('val-charge');
    if (valEl) valEl.innerText = String(val);
    controller.setChargeStrength(val);
  });

  document.getElementById('slider-collision')?.addEventListener('input', (event) => {
    const val = parseInt((event.target as HTMLInputElement).value, 10);
    const valEl = document.getElementById('val-collision');
    if (valEl) valEl.innerText = String(val);
    controller.setCollisionPadding(val);
  });

  setupGraphExport();

  document.getElementById('btn-send-to-card')?.addEventListener('click', () => {
    const selected = controller.getSelectedNode();
    if (!selected) return;
    window.open(
      `${controller.resolveSubdomain('https://studio.newmaybe.com')}?content=${encodeURIComponent(selected.title)}`,
      '_blank',
    );
  });

  document.getElementById('btn-send-to-studio')?.addEventListener('click', () => {
    const selected = controller.getSelectedNode();
    if (!selected) return;
    window.open(
      `${controller.resolveSubdomain('https://studio.newmaybe.com')}?quote=${encodeURIComponent(selected.title)}`,
      '_blank',
    );
  });

  const observer = new MutationObserver(() => {
    controller.refreshThemeColors();
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
}

export function setupGraphKeyboard(
  svg: Selection<SVGSVGElement, unknown, HTMLElement, unknown>,
  getState: () => {
    selectedNode: GraphNode | null;
    selectedLink: GraphLink | null;
    getVisibleNodes: () => GraphNode[];
    clearSelection: () => void;
    focusOnNode: (node: GraphNode) => void;
  },
): void {
  svg.on('keydown', (event: KeyboardEvent) => {
    const { selectedNode, selectedLink, getVisibleNodes, clearSelection, focusOnNode } = getState();
    if (!selectedNode && !selectedLink) return;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(event.key)) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      clearSelection();
      announceToScreenReader('已取消选择节点');
      return;
    }

    event.preventDefault();
    if (!selectedNode) return;
    const nearest = findNearestNodeInDirection(selectedNode, getVisibleNodes(), event.key);
    if (!nearest) return;

    focusOnNode(nearest);
    announceToScreenReader(`${nearest.title}，${typeLabels[nearest.group] || '想法'}`);
  });
}
