import { useState, useEffect, lazy, Suspense } from 'react';
import { resolveSubdomainBrowser as resolveSubdomain } from '@newmaybe/content/utils';
import type { Tab } from './types';
import Sidebar from './components/Sidebar';

const PosterGenerator = lazy(() => import('./components/PosterGenerator'));
const InspirationEngine = lazy(() => import('./components/InspirationEngine'));
const AssetGallery = lazy(() => import('./components/AssetGallery'));
const CardExporter = lazy(() => import('./features/creative/CardExporter'));
const TextFormatter = lazy(() => import('./features/creative/TextFormatter'));

export default function App() {
  const [incoming] = useState(() => new URLSearchParams(location.hash.slice(1)));
  const incomingText = incoming.get('draft') || undefined;
  const palette = incoming.get('theme');
  const theme =
    palette === 'dark' || palette === 'bamboo' || palette === 'ochre' || palette === 'paper'
      ? palette
      : incomingText
        ? 'paper'
        : undefined;
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    if (typeof window === 'undefined') return 'poster';
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as Tab | null;
    if (tabParam && ['poster', 'card', 'formatter', 'inspiration', 'assets'].includes(tabParam)) {
      return tabParam;
    }
    if (params.get('content')) return 'card';
    return 'poster';
  });

  const [incomingTab] = useState(activeTab);
  const [initialQuote] = useState<string | undefined>(() => {
    if (typeof window === 'undefined') return undefined;
    return new URLSearchParams(window.location.search).get('quote') || undefined;
  });

  // Keep visited editors mounted: both imported text and unsaved in-memory drafts
  // belong to the editing session, not to the currently visible tab.
  const [visitedTabs, setVisitedTabs] = useState(() => new Set<Tab>([activeTab]));
  const selectTab = (tab: Tab) => {
    setVisitedTabs((previous) => new Set([...previous, tab]));
    setActiveTab(tab);
  };

  const [initialCardContent] = useState<string | undefined>(() => {
    if (typeof window === 'undefined') return undefined;
    return new URLSearchParams(window.location.search).get('content') || undefined;
  });

  // Clean URL query params after reading initial values on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hasParams = params.has('quote') || params.has('content') || params.has('tab');
    if (hasParams || incomingText) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [incomingText]);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--paper)]">
      <Sidebar activeTab={activeTab} onTabChange={selectTab} resolveSubdomain={resolveSubdomain} />

      <main className="flex-grow p-6 md:p-12 overflow-y-auto">
        <Suspense
          fallback={
            <div role="status" className="py-12 text-sm text-[var(--ink-soft)]">
              正在载入工坊模块…
            </div>
          }
        >
          {visitedTabs.has('poster') && (
            <div hidden={activeTab !== 'poster'}>
              <PosterGenerator
                initialQuote={incomingTab === 'poster' ? incomingText || initialQuote : undefined}
                initialTheme={incomingTab === 'poster' ? theme : undefined}
              />
            </div>
          )}
          {visitedTabs.has('card') && (
            <div hidden={activeTab !== 'card'}>
              <CardExporter
                initialContent={
                  incomingTab === 'card' ? incomingText || initialCardContent : undefined
                }
                initialTheme={incomingTab === 'card' ? theme : undefined}
              />
            </div>
          )}
          {visitedTabs.has('formatter') && (
            <div hidden={activeTab !== 'formatter'}>
              <TextFormatter initialText={incomingTab === 'formatter' ? incomingText : undefined} />
            </div>
          )}
          {activeTab === 'inspiration' && <InspirationEngine resolveSubdomain={resolveSubdomain} />}
          {activeTab === 'assets' && <AssetGallery resolveSubdomain={resolveSubdomain} />}
        </Suspense>
      </main>
    </div>
  );
}
