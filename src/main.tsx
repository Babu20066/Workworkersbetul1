import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Tier 1 Google Maps Platform Quota & Auth Failure Guardrail
if (typeof window !== 'undefined') {
  const gmpWin = window as unknown as {
    gm_authFailure?: () => void;
    __gmpQuotaExceeded?: boolean;
  };
  gmpWin.gm_authFailure = () => {
    gmpWin.__gmpQuotaExceeded = true;
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    const msg = args.map((a) => String(a)).join(' ');
    if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
      if (!gmpWin.__gmpQuotaExceeded) {
        gmpWin.__gmpQuotaExceeded = true;
        console.warn('[Maps Fallback] Google Maps quota reached; switched to interactive Leaflet map.');
      }
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      return;
    }
    if (
      msg.includes('Unable to fetch configuration for mapId') ||
      msg.includes('without a valid Map ID') ||
      msg.includes('ApiProjectMapError') ||
      msg.includes('InvalidKeyMapError') ||
      msg.includes('RefererNotAllowedMapError')
    ) {
      window.dispatchEvent(new CustomEvent('gmp-map-config-error', { detail: msg }));
      return;
    }
    origConsoleError.apply(console, args);
  };
}

if (import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onRegisterError() {
      // Non-fatal in restricted iframe or unsupported browser environments
    },
  });
} else if (typeof navigator !== 'undefined' && navigator.serviceWorker?.getRegistrations) {
  void navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) {
      if (reg.active?.scriptURL?.includes('dev-sw.js') || reg.installing?.scriptURL?.includes('dev-sw.js')) {
        void reg.unregister();
      }
    }
  }).catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
