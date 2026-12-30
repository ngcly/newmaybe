import { useSyncExternalStore } from 'react';
import {
  getCurrentTheme,
  subscribeTheme,
  toggleSiteTheme,
} from '@newmaybe/design-tokens/browser-theme';
import { resolveSubdomainBrowser } from '@newmaybe/content/utils';
import type { Workspace } from '../lib/workspace';
import type { Tab } from '../lib/works';
import { tools } from '../lib/tools';
const tabs = [
  ['home', '工作台'],
  ['library', '我的作品'],
  ['inspiration', '灵感'],
  ['assets', '素材'],
] as const;
export default function Sidebar({ studio: s }: { studio: Workspace }) {
  const mode = useSyncExternalStore(subscribeTheme, getCurrentTheme, () => 'light');
  return (
    <header className="mast">
      <div className="frame mast-inner">
        <button className="nm-brand" onClick={() => s.go('home')} aria-label="创作工坊首页">
          <span className="nm-brand-seal">坊</span>
          <span className="nm-brand-text">
            <span className="nm-brand-word">
              newmaybe<span className="nm-brand-dot">.</span>
              <span className="nm-brand-sub">studio</span>
            </span>
          </span>
        </button>
        <nav aria-label="工坊">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              aria-label={key === 'assets' ? '共享素材资产画廊' : label}
              onClick={() => s.go(key)}
              aria-current={s.tab === key ? 'page' : undefined}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="mast-end">
          <button
            onClick={() => toggleSiteTheme()}
            aria-label={mode === 'dark' ? '切换浅色模式' : '切换深色模式'}
          >
            {mode === 'dark' ? '日间' : '夜读'}
          </button>
          <a className="main-site" href={resolveSubdomainBrowser('https://newmaybe.com')}>
            主站 ↗
          </a>
          <select aria-label="创作工具" value={s.tab} onChange={(e) => s.go(e.target.value as Tab)}>
            {[...tabs, ...tools].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {s.tab !== 'home' && (
        <div className="tool-rail">
          <div className="frame">
            <span>创作工具</span>
            {tools.map(([kind, title, , label]) => (
              <button
                key={kind}
                aria-label={label}
                aria-current={s.tab === kind ? 'page' : undefined}
                onClick={() => s.go(kind)}
              >
                {title}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
