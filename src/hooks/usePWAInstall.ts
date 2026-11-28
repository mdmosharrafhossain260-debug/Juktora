import { useEffect, useState, useCallback } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __juktoraDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

export type PWADeviceType = 'mobile' | 'tablet' | 'desktop';

interface SharedPWAState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isModalOpen: boolean;
  bannerDismissed: boolean;
}

const listeners = new Set<() => void>();

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

const sharedState: SharedPWAState = {
  deferredPrompt:
    typeof window !== 'undefined' && window.__juktoraDeferredPrompt
      ? window.__juktoraDeferredPrompt
      : null,
  isInstalled: detectStandalone(),
  isModalOpen: false,
  bannerDismissed:
    typeof sessionStorage !== 'undefined' &&
    sessionStorage.getItem('juktora_pwa_banner_dismissed') === '1',
};

function emitChange() {
  listeners.forEach((cb) => cb());
}

let globalsBound = false;
function ensureGlobalsBound() {
  if (globalsBound || typeof window === 'undefined') return;
  globalsBound = true;

  if (window.__juktoraDeferredPrompt && !sharedState.deferredPrompt) {
    sharedState.deferredPrompt = window.__juktoraDeferredPrompt;
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    const promptEvent = e as BeforeInstallPromptEvent;
    window.__juktoraDeferredPrompt = promptEvent;
    sharedState.deferredPrompt = promptEvent;
    emitChange();
  });

  window.addEventListener('juktora-pwa-prompt-ready', () => {
    if (window.__juktoraDeferredPrompt) {
      sharedState.deferredPrompt = window.__juktoraDeferredPrompt;
      emitChange();
    }
  });

  window.addEventListener('appinstalled', () => {
    window.__juktoraDeferredPrompt = null;
    sharedState.deferredPrompt = null;
    sharedState.isInstalled = true;
    sharedState.isModalOpen = false;
    emitChange();
  });

  const mq = window.matchMedia('(display-mode: standalone)');
  if (mq.addEventListener) {
    mq.addEventListener('change', (ev) => {
      if (ev.matches) {
        sharedState.isInstalled = true;
        sharedState.isModalOpen = false;
        emitChange();
      }
    });
  }
}

export function detectDeviceEnvironment(): {
  deviceType: PWADeviceType;
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
} {
  if (typeof window === 'undefined') {
    return { deviceType: 'desktop', isIOS: false, isAndroid: false, isInIframe: false };
  }
  const ua = window.navigator.userAgent.toLowerCase();
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadOS;
  const isAndroid = /android/.test(ua);
  const isTablet =
    /ipad|tablet|playbook|silk/.test(ua) ||
    isIPadOS ||
    (isAndroid && !/mobile/.test(ua));
  const isMobile = !isTablet && (/iphone|ipod|android.*mobile|windows phone|mobile/.test(ua));

  const deviceType: PWADeviceType = isTablet ? 'tablet' : isMobile ? 'mobile' : 'desktop';

  let isInIframe = false;
  try {
    isInIframe = window.self !== window.top;
  } catch {
    isInIframe = true;
  }

  return { deviceType, isIOS, isAndroid, isInIframe };
}

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [{ deviceType, isIOS, isAndroid, isInIframe }] = useState(detectDeviceEnvironment);

  useEffect(() => {
    ensureGlobalsBound();
    sharedState.isInstalled = detectStandalone();
    const rerender = () => setTick((t) => t + 1);
    listeners.add(rerender);
    return () => {
      listeners.delete(rerender);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    if (!sharedState.deferredPrompt) {
      sharedState.isModalOpen = true;
      emitChange();
      return false;
    }
    try {
      await sharedState.deferredPrompt.prompt();
      const { outcome } = await sharedState.deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        window.__juktoraDeferredPrompt = null;
        sharedState.deferredPrompt = null;
        sharedState.isInstalled = true;
        sharedState.isModalOpen = false;
        emitChange();
        return true;
      }
    } catch {
      sharedState.isModalOpen = true;
      emitChange();
    }
    return false;
  }, []);

  const openInstallModal = useCallback(() => {
    sharedState.isModalOpen = true;
    emitChange();
  }, []);

  const closeInstallModal = useCallback(() => {
    sharedState.isModalOpen = false;
    emitChange();
  }, []);

  const dismissBanner = useCallback(() => {
    sharedState.bannerDismissed = true;
    try {
      sessionStorage.setItem('juktora_pwa_banner_dismissed', '1');
    } catch {
      // ignore storage errors
    }
    emitChange();
  }, []);

  return {
    isInstallable: Boolean(sharedState.deferredPrompt),
    isInstalled: sharedState.isInstalled,
    isModalOpen: sharedState.isModalOpen,
    bannerDismissed: sharedState.bannerDismissed,
    deviceType,
    isIOS,
    isAndroid,
    isInIframe,
    install,
    openInstallModal,
    closeInstallModal,
    dismissBanner,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
