import React, { useCallback, useEffect, useRef, useState } from 'react';

type GuardMode = 'chat' | 'video_call';

interface UseAntiCaptureGuardOptions {
  enabled: boolean;
  mode: GuardMode;
  isBn?: boolean;
  suspendBlurLock?: boolean;
  onViolation?: (message: string) => void;
}

const SCREENSHOT_GUARD_STORAGE_KEY = 'juktora_messenger_screenshot_guard';

export function isMessengerScreenshotGuardEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(SCREENSHOT_GUARD_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setMessengerScreenshotGuardEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SCREENSHOT_GUARD_STORAGE_KEY, String(enabled));
    window.dispatchEvent(
      new CustomEvent('juktora:screenshot-guard-change', { detail: { enabled } })
    );
  } catch {
    // ignore storage errors
  }
}

// Preserved as safe helpers for file/camera pickers
export function suspendAntiCaptureTemporarily(_durationMs = 15000) {}

export function resumeAntiCaptureNow() {}

let activeDisplayGuardCount = 0;
let originalGetDisplayMedia:
  | ((options?: DisplayMediaStreamOptions) => Promise<MediaStream>)
  | null = null;
const displayMediaViolationListeners = new Set<() => void>();

function installDisplayMediaBlocker() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices) return;
  activeDisplayGuardCount += 1;
  if (
    activeDisplayGuardCount === 1 &&
    typeof navigator.mediaDevices.getDisplayMedia === 'function'
  ) {
    originalGetDisplayMedia = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
    try {
      navigator.mediaDevices.getDisplayMedia = async () => {
        displayMediaViolationListeners.forEach((fn) => {
          try {
            fn();
          } catch {}
        });
        throw new DOMException(
          'Screen capture and screen recording are disabled inside Juktora Messenger & Calls.',
          'NotAllowedError'
        );
      };
    } catch {
      // Read-only prototype on some restricted WebViews
    }
  }
}

function uninstallDisplayMediaBlocker() {
  if (activeDisplayGuardCount > 0) {
    activeDisplayGuardCount -= 1;
  }
  if (
    activeDisplayGuardCount === 0 &&
    originalGetDisplayMedia &&
    typeof navigator !== 'undefined' &&
    navigator.mediaDevices
  ) {
    try {
      navigator.mediaDevices.getDisplayMedia = originalGetDisplayMedia;
    } catch {}
    originalGetDisplayMedia = null;
  }
}

export function useAntiCaptureGuard({
  enabled,
  mode,
  isBn = false,
  onViolation,
}: UseAntiCaptureGuardOptions) {
  const [isShieldActive, setIsShieldActive] = useState(false);
  const [violationReason, setViolationReason] = useState<string>('');
  const [userPrefEnabled, setUserPrefEnabled] = useState<boolean>(() =>
    isMessengerScreenshotGuardEnabled()
  );
  const onViolationRef = useRef(onViolation);
  const autoClearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onViolationRef.current = onViolation;
  }, [onViolation]);

  useEffect(() => {
    const syncPref = () => {
      setUserPrefEnabled(isMessengerScreenshotGuardEnabled());
    };
    window.addEventListener('juktora:screenshot-guard-change', syncPref);
    window.addEventListener('storage', syncPref);
    return () => {
      window.removeEventListener('juktora:screenshot-guard-change', syncPref);
      window.removeEventListener('storage', syncPref);
    };
  }, []);

  const effectiveEnabled = enabled && (mode === 'video_call' ? true : userPrefEnabled);

  const getDefaultWarning = useCallback(() => {
    if (mode === 'video_call') {
      return isBn
        ? 'সতর্কতা: ভিডিও কলে থাকা অবস্থায় স্ক্রিন রেকর্ড বা স্ক্রিনশট নেওয়া নিষিদ্ধ।'
        : 'Security Notice: Screen recording and screenshots are disabled during video calls.';
    }
    return isBn
      ? 'প্রাইভেসি সুরক্ষা: চ্যাটের স্ক্রিনশট বা প্রিন্ট নেওয়া বন্ধ রয়েছে।'
      : 'Privacy Protection: Screenshots and printing are disabled in Messenger.';
  }, [isBn, mode]);

  const clearShield = useCallback(() => {
    if (autoClearTimerRef.current) {
      window.clearTimeout(autoClearTimerRef.current);
      autoClearTimerRef.current = null;
    }
    setIsShieldActive(false);
  }, []);

  const triggerViolation = useCallback(
    (notifyToast = true) => {
      if (!effectiveEnabled) return;
      const msg = getDefaultWarning();
      setViolationReason(msg);
      setIsShieldActive(true);
      if (notifyToast) {
        onViolationRef.current?.(msg);
      }
      if (autoClearTimerRef.current) {
        window.clearTimeout(autoClearTimerRef.current);
      }
      if (mode === 'chat') {
        autoClearTimerRef.current = window.setTimeout(() => {
          setIsShieldActive(false);
        }, 2000);
      }
    },
    [effectiveEnabled, getDefaultWarning, mode]
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-juktora-capture-shield');
    }

    if (!effectiveEnabled) {
      clearShield();
      return;
    }

    installDisplayMediaBlocker();
    const onDisplayMediaAttempt = () => triggerViolation(true);
    displayMediaViolationListeners.add(onDisplayMediaAttempt);

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const code = (e.code || '').toLowerCase();
      const isPrintScreen =
        key === 'printscreen' ||
        code === 'printscreen' ||
        e.keyCode === 44;
      const isPrintShortcut = (e.ctrlKey || e.metaKey) && key === 'p';

      if (isPrintScreen || isPrintShortcut) {
        e.preventDefault();
        triggerViolation(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const code = (e.code || '').toLowerCase();
      if (key === 'printscreen' || code === 'printscreen' || e.keyCode === 44) {
        e.preventDefault();
        triggerViolation(true);
      }
    };

    const handleBeforePrint = (e: Event) => {
      e.preventDefault?.();
      triggerViolation(true);
    };

    const handleVisibilityChange = () => {
      if (mode !== 'video_call') return;
      if (document.hidden) {
        triggerViolation(false);
      } else {
        clearShield();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('beforeprint', handleBeforePrint);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('beforeprint', handleBeforePrint);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (autoClearTimerRef.current) {
        window.clearTimeout(autoClearTimerRef.current);
      }
      displayMediaViolationListeners.delete(onDisplayMediaAttempt);
      uninstallDisplayMediaBlocker();
    };
  }, [clearShield, effectiveEnabled, mode, triggerViolation]);

  const dismissShield = useCallback(() => {
    clearShield();
  }, [clearShield]);

  const protectedSurfaceProps = effectiveEnabled
    ? {
        onDragStart: (e: React.DragEvent) => {
          e.preventDefault();
        },
      }
    : {};

  return {
    isShieldActive,
    violationReason,
    dismissShield,
    protectedSurfaceProps,
  };
}
