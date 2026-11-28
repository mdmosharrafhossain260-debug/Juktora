/**
 * Authentic Single-Tone Facebook Messenger Notification Chime + Strict Per-Message Deduplication
 *
 * Plays Facebook Messenger's crisp, resonant SINGLE "Pop-Ding!" chime strictly ONCE per incoming
 * message (never repeating or overlapping), while keeping Screen WakeLock + Background Audio
 * unlocked so alerts work when sitting idle or behind other apps like YouTube.
 */

const ALERTED_KEYS_STORAGE = 'juktora_alerted_msg_keys_v3';

let sharedAudioCtx: AudioContext | null = null;
let sharedAudioElement: HTMLAudioElement | null = null;
let cachedMessengerWavUrl: string | null = null;
let audioUnlocked = false;
let systemInitialized = false;
let activeWakeLock: any = null;
let lastAlertPlayedAt = 0;
let lastAlertKey = '';

const alertedMessageKeys = new Set<string>();

function hydrateAlertedKeys(): void {
  if (typeof window === 'undefined' || alertedMessageKeys.size > 0) return;
  try {
    const raw = window.sessionStorage.getItem(ALERTED_KEYS_STORAGE);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const k of parsed) {
        if (typeof k === 'string' && k) alertedMessageKeys.add(k);
      }
    }
  } catch {}
}

function recordAlertedKey(key: string): void {
  if (!key) return;
  hydrateAlertedKeys();
  alertedMessageKeys.add(key);
  if (alertedMessageKeys.size > 160) {
    const oldest = alertedMessageKeys.values().next().value;
    if (oldest) alertedMessageKeys.delete(oldest);
  }
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(
        ALERTED_KEYS_STORAGE,
        JSON.stringify(Array.from(alertedMessageKeys).slice(-120))
      );
    } catch {}
  }
}

export function hasMessageAlreadyAlerted(key?: string): boolean {
  if (!key) return false;
  hydrateAlertedKeys();
  return alertedMessageKeys.has(key);
}

/**
 * Synthesizes a clean, loud 16-bit 44.1kHz PCM WAV data URI in memory
 * containing Facebook Messenger's authentic SINGLE crisp "Pop-Ding!" chime (~0.38s).
 */
function getSingleMessengerWavDataUrl(): string {
  if (cachedMessengerWavUrl) return cachedMessengerWavUrl;

  const sampleRate = 44100;
  const durationSec = 0.42;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  // Authentic single Messenger "Pop -> Ding!" (strictly ONE clean chime, no repeats)
  const notes = [
    { start: 0.0, dur: 0.085, f0: 587.33, f1: 880.0, amp: 0.88 }, // Quick crisp Messenger pop
    { start: 0.065, dur: 0.33, f0: 1174.66, f1: 1174.66, amp: 1.0 }, // Single pure D6 Messenger bell ding
  ];

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    let sample = 0;

    for (const n of notes) {
      if (t >= n.start && t <= n.start + n.dur) {
        const lt = t - n.start;
        const progress = lt / n.dur;
        const freq = n.f0 + (n.f1 - n.f0) * Math.min(1, progress * 3.5);
        const attack = Math.min(1, lt / 0.005);
        const decay = Math.exp(-5.4 * progress);
        const env = attack * decay * n.amp;

        const wave =
          Math.sin(2 * Math.PI * freq * lt) * 0.74 +
          Math.sin(2 * Math.PI * freq * 2 * lt) * 0.21 +
          Math.sin(2 * Math.PI * freq * 3 * lt) * 0.05;
        sample += wave * env;
      }
    }

    const boosted = Math.tanh(sample * 1.38);
    const pcm16 = Math.max(-32767, Math.min(32767, Math.round(boosted * 32760)));
    view.setInt16(44 + i * 2, pcm16, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  cachedMessengerWavUrl = `data:audio/wav;base64,${window.btoa(binary)}`;
  return cachedMessengerWavUrl;
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
    return sharedAudioCtx;
  }
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    sharedAudioCtx = new AudioCtx();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function getOrCreateAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (sharedAudioElement) return sharedAudioElement;
  try {
    const el = new Audio(getSingleMessengerWavDataUrl());
    el.preload = 'auto';
    el.loop = false;
    el.volume = 1.0;
    el.setAttribute('playsinline', 'true');
    sharedAudioElement = el;
    return el;
  } catch {
    return null;
  }
}

async function acquireIdleWakeLock(): Promise<void> {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
  if (document.visibilityState !== 'visible') return;
  if (activeWakeLock && !activeWakeLock.released) return;
  try {
    activeWakeLock = await (navigator as any).wakeLock.request('screen');
    activeWakeLock.addEventListener?.('release', () => {
      activeWakeLock = null;
    });
  } catch {}
}

export function unlockMessengerAudioNow(): void {
  const ctx = getOrCreateAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  if (ctx && !audioUnlocked) {
    try {
      const silentBuf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {}
  }

  const el = getOrCreateAudioElement();
  if (el && !audioUnlocked) {
    const prevVol = el.volume;
    el.volume = 0.001;
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        el.pause();
        el.currentTime = 0;
        el.volume = prevVol || 1.0;
        audioUnlocked = true;
      }).catch(() => {
        el.volume = prevVol || 1.0;
      });
    } else {
      audioUnlocked = true;
      el.volume = 1.0;
    }
  }

  void acquireIdleWakeLock();
}

export function initMessengerAlertSystem(): void {
  if (systemInitialized || typeof window === 'undefined') return;
  systemInitialized = true;
  hydrateAlertedKeys();
  getOrCreateAudioElement();

  const onUserGesture = () => {
    unlockMessengerAudioNow();
  };

  window.addEventListener('pointerdown', onUserGesture, { passive: true });
  window.addEventListener('touchstart', onUserGesture, { passive: true });
  window.addEventListener('keydown', onUserGesture, { passive: true });
  window.addEventListener('click', onUserGesture, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void acquireIdleWakeLock();
      const ctx = getOrCreateAudioContext();
      if (ctx && ctx.state === 'suspended' && audioUnlocked) {
        void ctx.resume().catch(() => {});
      }
    }
  });
}

function playSingleWebAudioChime(): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx || ctx.state !== 'running') return false;

  try {
    const now = ctx.currentTime;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(10, now);
    compressor.ratio.setValueAtTime(5, now);
    compressor.attack.setValueAtTime(0.002, now);
    compressor.release.setValueAtTime(0.12, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.95, now);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    const scheduleNote = (
      startOffset: number,
      dur: number,
      startFreq: number,
      endFreq: number,
      peakGain: number
    ) => {
      const oscMain = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const noteGain = ctx.createGain();
      const harmGain = ctx.createGain();

      oscMain.type = 'sine';
      oscHarm.type = 'triangle';

      const t0 = now + startOffset;
      oscMain.frequency.setValueAtTime(startFreq, t0);
      if (endFreq !== startFreq) {
        oscMain.frequency.exponentialRampToValueAtTime(endFreq, t0 + Math.min(0.06, dur * 0.65));
      }
      oscHarm.frequency.setValueAtTime(endFreq * 2, t0);

      noteGain.gain.setValueAtTime(0.001, t0);
      noteGain.gain.linearRampToValueAtTime(peakGain, t0 + 0.006);
      noteGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      harmGain.gain.setValueAtTime(0.24, t0);

      oscMain.connect(noteGain);
      oscHarm.connect(harmGain);
      harmGain.connect(noteGain);
      noteGain.connect(compressor);

      oscMain.start(t0);
      oscHarm.start(t0);
      oscMain.stop(t0 + dur + 0.02);
      oscHarm.stop(t0 + dur + 0.02);
    };

    // Strictly ONE authentic Messenger "Pop-Ding!" (never repeats!)
    scheduleNote(0.0, 0.08, 587.33, 880.0, 0.85);
    scheduleNote(0.065, 0.32, 1174.66, 1174.66, 1.0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Plays Facebook Messenger's loud, crisp notification sound STRICTLY ONCE per incoming message.
 * Deduplicates across WebSocket, Service Worker wake, and DB sync via `messageKey`.
 */
export function playLoudMessengerAlert(force = false, messageKey?: string): void {
  const cleanKey = typeof messageKey === 'string' ? messageKey.trim() : '';
  const nowMs = Date.now();

  if (!force) {
    if (cleanKey && hasMessageAlreadyAlerted(cleanKey)) {
      return;
    }
    // Prevent duplicate chimes when multiple listeners fire for the same arrival burst
    if (
      nowMs - lastAlertPlayedAt < 1800 &&
      (!cleanKey || !lastAlertKey || cleanKey === lastAlertKey)
    ) {
      if (cleanKey) recordAlertedKey(cleanKey);
      return;
    }
  }

  lastAlertPlayedAt = nowMs;
  if (cleanKey) {
    lastAlertKey = cleanKey;
    recordAlertedKey(cleanKey);
  }

  // Single crisp Messenger vibration pulse (never repeating)
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(200);
    }
  } catch {}

  // Play via ONE engine only (WebAudio if active & running; otherwise HTML5 <audio> WAV fallback)
  const playedViaWebAudio = playSingleWebAudioChime();
  if (playedViaWebAudio) {
    return;
  }

  try {
    const el = getOrCreateAudioElement();
    if (el) {
      el.pause();
      el.currentTime = 0;
      el.loop = false;
      el.volume = 1.0;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          const ctx = getOrCreateAudioContext();
          if (ctx && ctx.state === 'suspended') {
            void ctx
              .resume()
              .then(() => {
                playSingleWebAudioChime();
              })
              .catch(() => {});
          }
        });
      }
    }
  } catch {}
}
