import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const isEmbeddedIframe = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

if (import.meta.env.PROD && !isEmbeddedIframe) {
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloadingForNewSw = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloadingForNewSw) {
        reloadingForNewSw = true;
        window.location.reload();
      }
    });
  }

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        registration.update().catch(() => {
          // Ignore transient SW update check errors
        });
      }
    },
  });
} else if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .catch(() => {
      // Ignore unregister errors in restricted environments
    });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
