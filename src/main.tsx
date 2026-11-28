import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './firebase';
import App from './App.tsx';
import './index.css';

const ACTIVE_BUILD_STORAGE_KEY = 'juktora_installed_app_build_v1';
let bootedBuildId: string | null = null;
let isReloadingForUpdate = false;

function triggerSeamlessAppReload() {
  if (isReloadingForUpdate) return;
  isReloadingForUpdate = true;
  window.location.reload();
}

async function purgeStaleAppShellCaches() {
  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'PURGE_APP_SHELL_CACHE' });
      navigator.serviceWorker.controller.postMessage({ type: 'SKIP_WAITING' });
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('workbox-precache'))
          .map((k) => caches.delete(k))
      );
    }
  } catch {
    // Safe ignore
  }
}

function warmActiveServiceWorkerCache() {
  if (!('serviceWorker' in navigator) || navigator.onLine === false) return;
  try {
    const urls = new Set<string>([
      window.location.origin + '/',
      window.location.href,
    ]);
    if (typeof performance !== 'undefined' && performance.getEntriesByType) {
      const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      for (const entry of resources) {
        if (!entry.name || !entry.name.startsWith('http')) continue;
        if (entry.name.includes('/api/live')) continue;
        const isSameOrigin = entry.name.startsWith(window.location.origin);
        const isImageOrFont =
          entry.initiatorType === 'img' ||
          entry.initiatorType === 'css' ||
          entry.initiatorType === 'link';
        if (isSameOrigin || isImageOrFont) {
          urls.add(entry.name);
        }
      }
    }
    const payload = { type: 'WARM_OFFLINE_CACHE', urls: Array.from(urls).slice(0, 250) };
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage(payload);
    } else {
      navigator.serviceWorker.ready
        .then((reg) => reg.active?.postMessage(payload))
        .catch(() => {});
    }
  } catch {
    // Safe no-op
  }
}

function setupAutomaticInstalledAppUpdater() {
  let swRegistration: ServiceWorkerRegistration | undefined;

  const checkServerVersionAndUpdate = async () => {
    if (navigator.onLine === false || isReloadingForUpdate) return;
    try {
      if (swRegistration) {
        void swRegistration.update().catch(() => {});
        if (swRegistration.waiting) {
          swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }

      const res = await fetch(`/api/version?t=${Date.now()}`, {
        method: 'GET',
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      const serverBuildId = typeof data?.buildId === 'string' ? data.buildId : '';
      if (!serverBuildId) return;

      const storedBuildId = localStorage.getItem(ACTIVE_BUILD_STORAGE_KEY);
      if (!bootedBuildId) {
        bootedBuildId = serverBuildId;
        if (storedBuildId && storedBuildId !== serverBuildId) {
          localStorage.setItem(ACTIVE_BUILD_STORAGE_KEY, serverBuildId);
          await purgeStaleAppShellCaches();
          triggerSeamlessAppReload();
          return;
        }
        localStorage.setItem(ACTIVE_BUILD_STORAGE_KEY, serverBuildId);
        return;
      }

      if (serverBuildId !== bootedBuildId) {
        localStorage.setItem(ACTIVE_BUILD_STORAGE_KEY, serverBuildId);
        bootedBuildId = serverBuildId;
        await purgeStaleAppShellCaches();
        triggerSeamlessAppReload();
      }
    } catch {
      // Offline or transient network check — safe no-op
    }
  };

  if ('serviceWorker' in navigator) {
    let hadControllerOnBoot = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadControllerOnBoot) {
        triggerSeamlessAppReload();
      } else {
        hadControllerOnBoot = true;
      }
    });

    if (import.meta.env.DEV) {
      navigator.serviceWorker
        .register('/offline-sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          swRegistration = reg;
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                installing.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
          setTimeout(warmActiveServiceWorkerCache, 1200);
        })
        .catch(() => {});
    } else {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          void purgeStaleAppShellCaches().finally(() => {
            updateSW(true);
            setTimeout(triggerSeamlessAppReload, 400);
          });
        },
        onRegisteredSW(_swUrl, reg) {
          swRegistration = reg;
          setTimeout(warmActiveServiceWorkerCache, 1200);
        },
      });
    }

    window.addEventListener('load', () => {
      setTimeout(warmActiveServiceWorkerCache, 1800);
    });
  }

  void checkServerVersionAndUpdate();
  window.setInterval(() => {
    void checkServerVersionAndUpdate();
  }, 25000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkServerVersionAndUpdate();
    }
  });
  window.addEventListener('online', () => {
    void checkServerVersionAndUpdate();
  });
}

setupAutomaticInstalledAppUpdater();

createRoot(document.getElementById('root')!).render(<App />);
