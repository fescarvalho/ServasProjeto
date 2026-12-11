import { Component, ErrorInfo, ReactNode, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { markActiveQuizCrashRecovery, purgeStaleAssetCachesAndReload } from './utils/lazyWithRetry'

/**
 * Proteção global contra crash de tela branca causado pelo Google Tradutor / extensões de WebView
 * no Android/iOS (que envolvem textos em tags <font> e disparam NotFoundError no removeChild/insertBefore do React).
 */
if (typeof Node === 'function' && Node.prototype) {
  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child && child.parentNode !== this) {
      return child;
    }
    return originalRemoveChild.apply(this, [child]) as T;
  };

  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(newNode: T, referenceNode: Node | null): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      return newNode;
    }
    return originalInsertBefore.apply(this, [newNode, referenceNode]) as T;
  };
}

// Recuperação automática do Vite quando um chunk dinâmico é atualizado após deploy
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const lastReload = Number(sessionStorage.getItem('servas_preload_reload_ts') || '0');
  if (Date.now() - lastReload > 20_000) {
    sessionStorage.setItem('servas_preload_reload_ts', String(Date.now()));
    purgeStaleAssetCachesAndReload();
  }
});

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    markActiveQuizCrashRecovery();
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[AppErrorBoundary] Erro capturado:', error, info);
    markActiveQuizCrashRecovery();
    const msg = String(error?.message || '');
    const isChunkError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('Unable to preload CSS');

    if (isChunkError) {
      const lastReload = Number(sessionStorage.getItem('servas_eb_reload_ts') || '0');
      if (Date.now() - lastReload > 20_000) {
        sessionStorage.setItem('servas_eb_reload_ts', String(Date.now()));
        purgeStaleAssetCachesAndReload();
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            background: '#FAF8F5',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            boxSizing: 'border-box',
            fontFamily: "'Inter', sans-serif",
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              border: '1px solid #E5DEC9',
              borderRadius: '16px',
              padding: '26px 22px',
              maxWidth: '380px',
              width: '100%',
              textAlign: 'center',
              boxShadow: '0 10px 30px rgba(44, 26, 16, 0.08)',
            }}
          >
            <h3 style={{ margin: '0 0 8px 0', color: '#4A3222', fontSize: '1.1rem', fontWeight: 800 }}>
              Atualização detectada
            </h3>
            <p style={{ margin: '0 0 18px 0', color: '#6B5645', fontSize: '0.86rem', lineHeight: 1.5 }}>
              Uma nova versão do aplicativo foi carregada. Toque abaixo para continuar de onde parou.
            </p>
            <button
              type="button"
              onClick={() => purgeStaleAssetCachesAndReload()}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '10px',
                border: 'none',
                background: '#4A3222',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '0.9rem',
                cursor: 'pointer',
              }}
            >
              Recarregar Aplicativo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AppErrorBoundary>
  </StrictMode>,
)
