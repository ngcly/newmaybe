import { Routes, Route, useLocation, useNavigate } from 'react-router';
import { lazy, Suspense, useEffect } from 'react';
import SiteLayout from './components/SiteLayout';
import Home from './pages/Home';
import { BOOK_MAP } from './data/catalog';

const Books = lazy(() => import('./pages/Books'));
const BookDetail = lazy(() => import('./pages/BookDetail'));
const Reader = lazy(() => import('./pages/Reader'));
const PathPage = lazy(() => import('./pages/PathPage'));
const Practice = lazy(() => import('./pages/Practice'));
const Tools = lazy(() => import('./pages/Tools'));

const SITE_TITLE = '林下书房 · 古典文库与写作修炼';

function resolveRouteTitle(pathname: string): string {
  if (pathname === '/' || pathname === '') return SITE_TITLE;
  if (pathname === '/books') return `书目索引 · ${SITE_TITLE}`;
  if (pathname === '/path') return `进阶路径 · ${SITE_TITLE}`;
  if (pathname === '/practice') return `仿写修炼 · ${SITE_TITLE}`;
  if (pathname === '/tools') return `诗文工具 · ${SITE_TITLE}`;
  const readMatch = pathname.match(/^\/book\/([^/]+)\/read\/(\d+)$/);
  if (readMatch) {
    const book = BOOK_MAP[readMatch[1]];
    return book ? `《${book.title}》第 ${Number(readMatch[2]) + 1} 章 · 林下书房` : SITE_TITLE;
  }
  const bookMatch = pathname.match(/^\/book\/([^/]+)$/);
  if (bookMatch) {
    const book = BOOK_MAP[bookMatch[1]];
    return book ? `《${book.title}》 · 林下书房` : SITE_TITLE;
  }
  return SITE_TITLE;
}

function RouteEffects() {
  const location = useLocation();
  const navigate = useNavigate();

  // Preserve compatibility with legacy HashRouter bookmarks (`/#/books`, `/#/book/...`).
  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash.startsWith('#/')) {
        const target = window.location.hash.slice(1);
        navigate(target, { replace: true });
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [navigate]);

  useEffect(() => {
    document.title = resolveRouteTitle(location.pathname);
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) {
      canonical.href = `https://study.newmaybe.com${location.pathname === '/' ? '/' : location.pathname}`;
    }
  }, [location.pathname]);

  return null;
}

export default function App() {
  return (
    <>
      <RouteEffects />
      <Suspense
        fallback={
          <p role="status" className="p-8 text-center">
            正在加载书房…
          </p>
        }
      >
        <Routes>
          <Route element={<SiteLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/books" element={<Books />} />
            <Route path="/book/:bookId" element={<BookDetail />} />
            <Route path="/book/:bookId/read/:n" element={<Reader />} />
            <Route path="/path" element={<PathPage />} />
            <Route path="/practice" element={<Practice />} />
            <Route path="/tools" element={<Tools />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
