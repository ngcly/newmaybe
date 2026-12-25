import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1rem',
            padding: '2rem',
            textAlign: 'center',
            background: 'var(--paper)',
            color: 'var(--ink)',
          }}
        >
          <h1 style={{ fontSize: 'var(--fs-lg)', fontWeight: 600 }}>页面渲染遇到了一点问题</h1>
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-soft)' }}>
            可能是网络波动或站点刚刚更新，刷新页面通常即可恢复。
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: '0.5rem 1.25rem',
              borderRadius: 'var(--corner-sm)',
              border: '1px solid var(--line)',
              background: 'var(--paper-deep)',
              color: 'var(--ink)',
              cursor: 'pointer',
            }}
          >
            刷新页面
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}
