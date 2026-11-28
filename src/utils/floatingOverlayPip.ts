/**
 * Cross-App Floating Chat Bubble Overlay Engine (Over YouTube, Home Screen & Other Apps)
 *
 * Combines:
 * 1. Document Picture-in-Picture API (Chrome/Edge): Real interactive Always-On-Top Floating
 *    Messenger Chat Bubble & Quick-Reply window floating over YouTube and other apps.
 * 2. Live Canvas-to-Video Picture-in-Picture API (Android Chrome, iOS Safari, Mobile/Tablet):
 *    Streams a live-updated Messenger Chat Bubble card into an OS-level Always-On-Top PiP
 *    floating overlay window with `autoPictureInPicture = true`, so switching to YouTube or
 *    any other app floats the live Messenger chat bubble right on top of the screen!
 */

import { User } from '../types';

export interface FloatingBubblePayload {
  sender?: User;
  senderId: string;
  senderName: string;
  avatarUrl: string;
  snippetText: string;
  unreadCount: number;
  isBn: boolean;
  onSelectChat?: (senderId: string) => void;
  onQuickReply?: (senderId: string, text: string) => void;
}

let docPipWin: Window | null = null;
let pipCanvas: HTMLCanvasElement | null = null;
let pipVideoEl: HTMLVideoElement | null = null;
let pipAvatarImgCache = new Map<string, HTMLImageElement>();
let latestPayload: FloatingBubblePayload | null = null;
let flashUntilMs = 0;
let animTimer: number | null = null;
let overlayArmed = false;

export function isFloatingOverlayActive(): boolean {
  if (docPipWin && !docPipWin.closed) return true;
  if (typeof document !== 'undefined' && document.pictureInPictureElement === pipVideoEl && pipVideoEl) {
    return true;
  }
  const webkitMode = (pipVideoEl as any)?.webkitPresentationMode;
  if (webkitMode === 'picture-in-picture') return true;
  return overlayArmed;
}

export function isCrossAppOverlaySupported(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if ('documentPictureInPicture' in window) return true;
  if (document.pictureInPictureEnabled) return true;
  const testVid = document.createElement('video') as any;
  return Boolean(
    typeof testVid.requestPictureInPicture === 'function' ||
      typeof testVid.webkitSetPresentationMode === 'function'
  );
}

function loadAvatarForCanvas(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  const cached = pipAvatarImgCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      pipAvatarImgCache.set(url, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawMessengerBubbleCanvas(
  canvas: HTMLCanvasElement,
  payload: FloatingBubblePayload,
  avatarImg: HTMLImageElement | null
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const isFlashing = Date.now() < flashUntilMs;

  ctx.clearRect(0, 0, w, h);

  // Rich dark Messenger card background with subtle electric-blue glow on new incoming message
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  if (isFlashing) {
    bgGrad.addColorStop(0, '#0055D4');
    bgGrad.addColorStop(1, '#18191A');
  } else {
    bgGrad.addColorStop(0, '#1E2024');
    bgGrad.addColorStop(1, '#141517');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Top Messenger accent bar
  const barGrad = ctx.createLinearGradient(0, 0, w, 0);
  barGrad.addColorStop(0, '#0084FF');
  barGrad.addColorStop(0.55, '#3897FF');
  barGrad.addColorStop(1, '#A033FF');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, w, 8);

  // Outer circular bubble ring on left
  const cx = 66;
  const cy = h / 2 + 4;
  const r = 42;

  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = '#0084FF';
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (avatarImg && avatarImg.naturalWidth > 0) {
    const minSide = Math.min(avatarImg.naturalWidth, avatarImg.naturalHeight);
    const sx = (avatarImg.naturalWidth - minSide) / 2;
    const sy = (avatarImg.naturalHeight - minSide) / 2;
    ctx.drawImage(avatarImg, sx, sy, minSide, minSide, cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = '#0084FF';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((payload.senderName || 'J').charAt(0).toUpperCase(), cx, cy + 2);
  }
  ctx.restore();

  // Online green dot
  ctx.beginPath();
  ctx.arc(cx + 29, cy + 29, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#18191A';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 29, cy + 29, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#10B981';
  ctx.fill();

  // Unread red badge on top-right of avatar bubble
  if (payload.unreadCount > 0) {
    const badgeText = payload.unreadCount > 99 ? '99+' : String(payload.unreadCount);
    ctx.beginPath();
    ctx.arc(cx + 28, cy - 28, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#E11D48';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#18191A';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, cx + 28, cy - 27);
  }

  // Right text column: Header tag, Sender Name, Message Preview
  const textX = 126;
  const maxTextW = w - textX - 18;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#60A5FA';
  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    payload.isBn ? '● Juktora চ্যাট বাবল' : '● Juktora Chat Bubble',
    textX,
    44
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
  const cleanName =
    payload.senderName.length > 20
      ? `${payload.senderName.slice(0, 19)}…`
      : payload.senderName;
  ctx.fillText(cleanName, textX, 74, maxTextW);

  // Message bubble preview box
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.beginPath();
  if (typeof (ctx as any).roundRect === 'function') {
    (ctx as any).roundRect(textX, 88, maxTextW, 64, 14);
  } else {
    ctx.rect(textX, 88, maxTextW, 64);
  }
  ctx.fill();

  ctx.fillStyle = '#F1F5F9';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  const rawSnippet =
    payload.snippetText ||
    (payload.isBn ? 'নতুন মেসেজ এসেছে — খুলতে ট্যাপ করুন' : 'New message — tap to open chat');
  const line1 = rawSnippet.slice(0, 26);
  const line2 = rawSnippet.length > 26 ? `${rawSnippet.slice(26, 50)}${rawSnippet.length > 50 ? '…' : ''}` : '';

  if (line2) {
    ctx.fillText(line1, textX + 12, 115, maxTextW - 24);
    ctx.fillText(line2, textX + 12, 138, maxTextW - 24);
  } else {
    ctx.fillText(line1, textX + 12, 126, maxTextW - 24);
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 12px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    payload.isBn ? 'ট্যাপ করে চ্যাট বক্সে রিপ্লাই দিন' : 'Tap window to open floating chat',
    textX,
    174,
    maxTextW
  );
}

function renderDocumentPipWindow(win: Window, payload: FloatingBubblePayload) {
  const doc = win.document;
  doc.title = `${payload.senderName} · Messenger`;
  doc.body.style.margin = '0';
  doc.body.style.background = '#18191A';
  doc.body.style.color = '#FFFFFF';
  doc.body.style.fontFamily = 'system-ui, -apple-system, sans-serif';
  doc.body.style.height = '100vh';
  doc.body.style.display = 'flex';
  doc.body.style.flexDirection = 'column';
  doc.body.style.justifyContent = 'space-between';
  doc.body.style.boxSizing = 'border-box';
  doc.body.style.padding = '10px 12px';
  doc.body.style.borderTop = '4px solid #0084FF';
  doc.body.innerHTML = '';

  const topRow = doc.createElement('div');
  topRow.style.display = 'flex';
  topRow.style.alignItems = 'center';
  topRow.style.gap = '10px';
  topRow.style.cursor = 'pointer';
  topRow.style.minWidth = '0';

  const avatarWrap = doc.createElement('div');
  avatarWrap.style.position = 'relative';
  avatarWrap.style.flexShrink = '0';

  const img = doc.createElement('img');
  img.src = payload.avatarUrl || '/pwa-192x192.png';
  img.style.width = '46px';
  img.style.height = '46px';
  img.style.borderRadius = '9999px';
  img.style.objectFit = 'cover';
  img.style.border = '2.5px solid #0084FF';
  avatarWrap.appendChild(img);

  if (payload.unreadCount > 0) {
    const badge = doc.createElement('span');
    badge.textContent = payload.unreadCount > 99 ? '99+' : String(payload.unreadCount);
    badge.style.position = 'absolute';
    badge.style.top = '-4px';
    badge.style.right = '-4px';
    badge.style.background = '#E11D48';
    badge.style.color = '#FFFFFF';
    badge.style.fontSize = '10px';
    badge.style.fontWeight = '800';
    badge.style.padding = '1px 5px';
    badge.style.borderRadius = '9999px';
    badge.style.border = '2px solid #18191A';
    avatarWrap.appendChild(badge);
  }

  const infoCol = doc.createElement('div');
  infoCol.style.minWidth = '0';
  infoCol.style.flex = '1';

  const nameEl = doc.createElement('div');
  nameEl.style.fontWeight = '800';
  nameEl.style.fontSize = '13px';
  nameEl.style.whiteSpace = 'nowrap';
  nameEl.style.overflow = 'hidden';
  nameEl.style.textOverflow = 'ellipsis';
  nameEl.textContent = payload.senderName || 'Juktora Messenger';

  const msgEl = doc.createElement('div');
  msgEl.style.fontSize = '12px';
  msgEl.style.color = '#E2E8F0';
  msgEl.style.marginTop = '2px';
  msgEl.style.background = '#242526';
  msgEl.style.padding = '5px 9px';
  msgEl.style.borderRadius = '12px';
  msgEl.style.whiteSpace = 'nowrap';
  msgEl.style.overflow = 'hidden';
  msgEl.style.textOverflow = 'ellipsis';
  msgEl.textContent =
    payload.snippetText ||
    (payload.isBn ? 'ট্যাপ করে চ্যাট খুলুন' : 'Tap to open floating chat');

  infoCol.appendChild(nameEl);
  infoCol.appendChild(msgEl);
  topRow.appendChild(avatarWrap);
  topRow.appendChild(infoCol);

  topRow.onclick = () => {
    window.focus();
    if (payload.senderId) {
      payload.onSelectChat?.(payload.senderId);
    }
  };

  doc.body.appendChild(topRow);

  // Quick Reply Composer right inside the floating cross-app window!
  if (payload.senderId && payload.onQuickReply) {
    const replyRow = doc.createElement('form');
    replyRow.style.display = 'flex';
    replyRow.style.alignItems = 'center';
    replyRow.style.gap = '6px';
    replyRow.style.marginTop = '8px';

    const input = doc.createElement('input');
    input.type = 'text';
    input.placeholder = payload.isBn ? 'এখান থেকেই রিপ্লাই লিখুন...' : 'Quick reply...';
    input.style.flex = '1';
    input.style.background = '#303031';
    input.style.border = '1px solid #3E4042';
    input.style.borderRadius = '9999px';
    input.style.padding = '6px 12px';
    input.style.color = '#FFFFFF';
    input.style.fontSize = '12px';
    input.style.outline = 'none';

    const sendBtn = doc.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.textContent = payload.isBn ? 'পাঠান' : 'Send';
    sendBtn.style.background = '#0084FF';
    sendBtn.style.color = '#FFFFFF';
    sendBtn.style.border = 'none';
    sendBtn.style.borderRadius = '9999px';
    sendBtn.style.padding = '6px 12px';
    sendBtn.style.fontSize = '11px';
    sendBtn.style.fontWeight = '700';
    sendBtn.style.cursor = 'pointer';

    replyRow.onsubmit = (ev) => {
      ev.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      payload.onQuickReply?.(payload.senderId, val);
      input.value = '';
      msgEl.textContent = `✓ ${val}`;
    };

    replyRow.appendChild(input);
    replyRow.appendChild(sendBtn);
    doc.body.appendChild(replyRow);
  }
}

function ensureCanvasVideoStreamReady(initialPayload: FloatingBubblePayload): HTMLVideoElement | null {
  if (typeof document === 'undefined') return null;

  if (!pipCanvas) {
    pipCanvas = document.createElement('canvas');
    pipCanvas.width = 420;
    pipCanvas.height = 196;
  }

  drawMessengerBubbleCanvas(pipCanvas, initialPayload, null);
  void loadAvatarForCanvas(initialPayload.avatarUrl).then((img) => {
    if (pipCanvas && latestPayload) {
      drawMessengerBubbleCanvas(pipCanvas, latestPayload, img);
    }
  });

  if (!pipVideoEl) {
    const vid = document.createElement('video');
    vid.muted = true; // Video stream carries visuals; loud chime plays via messengerAlertSound
    vid.playsInline = true;
    vid.autoplay = true;
    (vid as any).autoPictureInPicture = true;
    vid.disablePictureInPicture = false;
    vid.style.position = 'fixed';
    vid.style.width = '1px';
    vid.style.height = '1px';
    vid.style.opacity = '0.001';
    vid.style.pointerEvents = 'none';
    vid.style.bottom = '0';
    vid.style.right = '0';
    vid.style.zIndex = '-1';
    document.body.appendChild(vid);

    if (typeof (pipCanvas as any).captureStream === 'function') {
      const stream = (pipCanvas as any).captureStream(5);
      vid.srcObject = stream;
    }

    vid.addEventListener('leavepictureinpicture', () => {
      // If user tapped "Return to tab" on the floating PiP bubble over YouTube, open that sender's chat!
      if (document.visibilityState === 'visible' && latestPayload?.senderId) {
        latestPayload.onSelectChat?.(latestPayload.senderId);
      }
    });

    pipVideoEl = vid;
  }

  return pipVideoEl;
}

/**
 * Updates the live Floating Cross-App Chat Bubble Overlay whenever a new message arrives!
 */
export async function updateFloatingOverlayBubble(
  payload: FloatingBubblePayload,
  flashAlert = true
): Promise<void> {
  latestPayload = payload;
  if (flashAlert) {
    flashUntilMs = Date.now() + 3600;
  }

  // 1. Update Document Picture-in-Picture window if open
  if (docPipWin && !docPipWin.closed) {
    renderDocumentPipWindow(docPipWin, payload);
  }

  // 2. Update Canvas Video PiP stream if armed/active
  if (pipCanvas) {
    const avatarImg = await loadAvatarForCanvas(payload.avatarUrl);
    drawMessengerBubbleCanvas(pipCanvas, payload, avatarImg);

    if (flashAlert) {
      if (animTimer) window.clearInterval(animTimer);
      let ticks = 0;
      animTimer = window.setInterval(() => {
        ticks += 1;
        if (!pipCanvas || !latestPayload || ticks > 8) {
          if (animTimer) window.clearInterval(animTimer);
          animTimer = null;
          if (pipCanvas && latestPayload) {
            drawMessengerBubbleCanvas(pipCanvas, latestPayload, avatarImg);
          }
          return;
        }
        drawMessengerBubbleCanvas(pipCanvas, latestPayload, avatarImg);
      }, 480);
    }
  }

  // Update MediaSession metadata so lock screen / OS media/overlay shade also shows latest sender!
  try {
    if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${payload.senderName}${payload.unreadCount > 0 ? ` (${payload.unreadCount})` : ''}`,
        artist: payload.snippetText || 'Juktora Messenger',
        album: 'Juktora Chat Bubble',
        artwork: [
          {
            src: payload.avatarUrl || '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
        ],
      });
    }
  } catch {}
}

/**
 * Launches or toggles the Always-On-Top Floating Chat Bubble Overlay so it stays visible
 * on top of YouTube, Home Screen, and any other app!
 */
export async function startCrossAppFloatingBubble(
  payload: FloatingBubblePayload
): Promise<boolean> {
  latestPayload = payload;

  // Prefer interactive Document Picture-in-Picture when supported (Chrome/Edge)
  const dpip = (window as any).documentPictureInPicture;
  if (dpip && typeof dpip.requestWindow === 'function') {
    try {
      if (docPipWin && !docPipWin.closed) {
        renderDocumentPipWindow(docPipWin, payload);
        return true;
      }
      const win: Window = await dpip.requestWindow({
        width: 320,
        height: 128,
      });
      docPipWin = win;
      overlayArmed = true;
      win.addEventListener('pagehide', () => {
        docPipWin = null;
      });
      renderDocumentPipWindow(win, payload);
      return true;
    } catch {
      // Fallback to standard Video Canvas PiP below
    }
  }

  // Fallback for Android Chrome / iOS Safari / Tablet: Live Canvas <video> Picture-in-Picture!
  const vid = ensureCanvasVideoStreamReady(payload);
  if (!vid) return false;

  try {
    await vid.play().catch(() => {});
    overlayArmed = true;
    (vid as any).autoPictureInPicture = true;

    if (typeof vid.requestPictureInPicture === 'function') {
      if (document.pictureInPictureElement !== vid) {
        await vid.requestPictureInPicture();
      }
      return true;
    }
    if (typeof (vid as any).webkitSetPresentationMode === 'function') {
      (vid as any).webkitSetPresentationMode('picture-in-picture');
      return true;
    }
    return true;
  } catch {
    return false;
  }
}

export async function stopCrossAppFloatingBubble(): Promise<void> {
  overlayArmed = false;
  if (docPipWin && !docPipWin.closed) {
    try {
      docPipWin.close();
    } catch {}
    docPipWin = null;
  }
  if (typeof document !== 'undefined' && document.pictureInPictureElement) {
    try {
      await document.exitPictureInPicture();
    } catch {}
  }
  if (pipVideoEl) {
    (pipVideoEl as any).autoPictureInPicture = false;
  }
}
