/// <reference types="vite/client" />
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from '@newmaybe/ui/ErrorBoundary';
import './index.css';
import { syncBrowserTheme } from '@newmaybe/design-tokens/browser-theme';

syncBrowserTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/offline.js').catch(() => {
    /* Private browsing may disable the optional shell cache. */
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
