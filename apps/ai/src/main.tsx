import React from 'react';
import ReactDOM from 'react-dom/client';
import { migrateConversations } from './lib/conversation-storage';
import App from './App.tsx';
import ErrorBoundary from '@newmaybe/ui/ErrorBoundary';
import './index.css';
import { syncBrowserTheme } from '@newmaybe/design-tokens/browser-theme';

migrateConversations();
syncBrowserTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
