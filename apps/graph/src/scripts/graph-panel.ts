import {
  getCurrentTheme,
  subscribeTheme,
  toggleSiteTheme,
} from '@newmaybe/design-tokens/browser-theme';
import { button, label, show } from './graph-ui';

export function setupGraphPanel(refresh: () => void) {
  const toggle = button('graph-theme-toggle');
  toggle.hidden = false;
  const sync = () => {
    toggle.textContent = getCurrentTheme() === 'dark' ? '日间' : '夜读';
    refresh();
  };
  sync();
  toggle.onclick = () => toggleSiteTheme();
  return subscribeTheme(sync);
}
export function panel(open: boolean, sandbox: boolean) {
  const control = button('graph-controls-toggle');
  control.setAttribute('aria-expanded', String(open));
  control.setAttribute('aria-controls', sandbox ? 'sandbox-controls' : 'graph-controls');
  label('graph-controls-toggle', open ? '收起面板' : '展开面板');
  show('graph-controls', open && !sandbox);
  show('sandbox-controls', open && sandbox);
}
