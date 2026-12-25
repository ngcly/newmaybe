import { dark, light, studyDark, studyLight } from './index';
import { createBrowserTheme, type SiteTheme } from './browser-theme-core';

export type { SiteTheme } from './browser-theme-core';

function controller() {
  return (window.__newmaybeTheme ??= createBrowserTheme({
    light: light.paper,
    dark: dark.paper,
    studyLight: studyLight['study-paper'],
    studyDark: studyDark['study-paper'],
  }));
}

export function getPreferredTheme(): SiteTheme {
  return controller().getTheme();
}

export function getCurrentTheme(): SiteTheme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function subscribeTheme(listener: () => void): () => void {
  document.addEventListener('newmaybe:theme-change', listener);
  return () => document.removeEventListener('newmaybe:theme-change', listener);
}

/** Keep browser chrome in step with the theme selected by the site. */
export function syncBrowserTheme(theme: SiteTheme, targetDocument: Document = document): void {
  controller().sync(theme, targetDocument);
}

/** Apply a theme, persist it across subdomains via cookie, and sync browser chrome. */
export function setSiteTheme(theme: SiteTheme, storageKey?: string): void {
  controller().apply(theme);
  if (typeof document !== 'undefined') {
    const isProdDomain =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'newmaybe.com' ||
        window.location.hostname.endsWith('.newmaybe.com'));
    const domainAttr = isProdDomain ? '; domain=.newmaybe.com' : '';
    document.cookie = `theme=${theme}; path=/${domainAttr}; max-age=31536000; SameSite=Lax`;
  }
  if (storageKey) {
    try {
      localStorage.setItem(storageKey, theme);
    } catch {
      /* Storage may be unavailable in private contexts; cookie still applies. */
    }
  }
}

/** Toggle between light and dark theme and return the new active theme. */
export function toggleSiteTheme(storageKey?: string): SiteTheme {
  const next: SiteTheme = getCurrentTheme() === 'dark' ? 'light' : 'dark';
  setSiteTheme(next, storageKey);
  return next;
}
