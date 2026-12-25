import { lazy, Suspense } from 'react';

const App = lazy(() => import('./App'));
const AuthorWorkspace = lazy(() => import('./components/AuthorWorkspace'));

function LoadingView({ label }: { label: string }) {
  return (
    <main
      role="status"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--ink-soft)',
        background: 'var(--paper)',
      }}
    >
      {label}
    </main>
  );
}

export default function AppRouter() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return ['/me', '/admin'].includes(path) ? (
    <Suspense fallback={<LoadingView label="正在打开写作空间…" />}>
      <AuthorWorkspace />
    </Suspense>
  ) : (
    <Suspense fallback={<LoadingView label="正在打开文友雅集…" />}>
      <App />
    </Suspense>
  );
}
