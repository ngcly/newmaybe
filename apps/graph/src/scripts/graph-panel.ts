import {
  getCurrentTheme,
  subscribeTheme,
  toggleSiteTheme,
} from '@newmaybe/design-tokens/browser-theme';

export function setupGraphPanel() {
  const themeBtn = document.getElementById('graph-theme-toggle');
  if (themeBtn) {
    const syncLabel = () => {
      const dark = getCurrentTheme() === 'dark';
      themeBtn.textContent = dark ? '日间' : '夜读';
      themeBtn.setAttribute('aria-label', dark ? '切换浅色模式' : '切换深色模式');
    };
    syncLabel();
    subscribeTheme(syncLabel);
    themeBtn.addEventListener('click', () => toggleSiteTheme());
  }

  const toggle = document.getElementById('graph-controls-toggle');
  const controls = document.getElementById('graph-controls');
  if (!toggle || !controls) return;
  toggle.addEventListener('click', () => {
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!expanded));
    toggle.textContent = expanded ? '展开面板' : '收起面板';
    controls.hidden = expanded;
  });
}
