/* Juktora Messenger Background Chat Bubble & Incoming Call Service Worker */

const seenNotificationMessageIds = new Set();

function markMessageNotifiedOnce(messageId) {
  if (!messageId) return true;
  if (seenNotificationMessageIds.has(messageId)) {
    return false;
  }
  seenNotificationMessageIds.add(messageId);
  if (seenNotificationMessageIds.size > 200) {
    const oldest = seenNotificationMessageIds.values().next().value;
    if (oldest) seenNotificationMessageIds.delete(oldest);
  }
  return true;
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

async function roundAvatarIcon(url) {
  if (!url) return '/pwa-192x192.png';
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
    return url;
  }
  try {
    const resp = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!resp.ok) return url;
    const blob = await resp.blob();
    const bitmap = await createImageBitmap(blob);
    const size = 192;
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext('2d');
    if (!ctx) return url;

    // Clean circular Messenger avatar icon with subtle white rim
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    const pad = 6;
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - pad, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    const minSide = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - minSide) / 2;
    const sy = (bitmap.height - minSide) / 2;
    ctx.drawImage(bitmap, sx, sy, minSide, minSide, pad, pad, size - pad * 2, size - pad * 2);
    ctx.restore();

    // Messenger active green dot (#31A24C) at bottom-right
    ctx.beginPath();
    ctx.arc(size - 28, size - 28, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(size - 28, size - 28, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#31A24C';
    ctx.fill();

    const outBlob = await canvas.convertToBlob({ type: 'image/png' });
    const buf = await outBlob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return 'data:image/png;base64,' + btoa(binary);
  } catch {
    return url;
  }
}

async function displayChatBubbleNotification(payload) {
  const messageId = payload.messageId || '';
  if (messageId && !markMessageNotifiedOnce(messageId)) {
    return;
  }

  const senderName = payload.senderName || payload.title || 'Juktora Messenger';
  const messageText = payload.body || 'আপনাকে একটি নতুন মেসেজ পাঠিয়েছেন';
  const senderId = payload.senderId || '';
  const avatarUrl = payload.avatar || payload.icon || '/pwa-192x192.png';
  const unreadTotal = Number(payload.unreadCount) || 1;
  const targetUrl =
    payload.url || (senderId ? `/?openBubble=${encodeURIComponent(senderId)}` : '/');

  const circularIcon = await roundAvatarIcon(avatarUrl);
  await self.registration.showNotification(senderName, {
    body: unreadTotal > 1 ? `${messageText} (${unreadTotal})` : messageText,
    icon: circularIcon,
    badge: '/pwa-192x192.png',
    tag: `juktora-chat-bubble-${senderId || 'general'}`,
    renotify: true,
    silent: false,
    requireInteraction: true,
    vibrate: [200],
    timestamp: Date.now(),
    data: {
      kind: 'chat',
      messageId,
      senderId,
      url: targetUrl,
    },
    actions: [
      {
        action: 'open_chat',
        title: 'Open Chat Bubble',
      },
      {
        action: 'dismiss',
        title: 'Dismiss',
      },
    ],
  });

  // Wake any minimized / backgrounded / PiP client tab with the exact messageId so sound never plays twice
  try {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage({
        type: 'JUKTORA_BACKGROUND_MESSAGE_WAKE',
        messageId,
        senderId,
        body: messageText,
        senderName,
        avatar: avatarUrl,
      });
    }
  } catch {}
}

async function displayIncomingCallNotification(payload) {
  const callerName = payload.callerName || payload.title || 'Juktora Member';
  const callerId = payload.callerId || payload.senderId || '';
  const callId = payload.callId || '';
  const isVideo = Boolean(payload.isVideo);
  const avatarUrl = payload.avatar || payload.icon || '/pwa-192x192.png';
  const targetUrl =
    payload.url ||
    `/?openBubble=${encodeURIComponent(callerId)}&incomingCall=${encodeURIComponent(callId)}`;

  const circularIcon = await roundAvatarIcon(avatarUrl);
  await self.registration.showNotification(
    `${isVideo ? 'Incoming Video Call' : 'Incoming Audio Call'} · ${callerName}`,
    {
      body: `Tap to answer ${callerName} on Juktora Messenger`,
      icon: circularIcon,
      badge: '/pwa-192x192.png',
      tag: `juktora-call-${callId || callerId}`,
      renotify: true,
      silent: false,
      requireInteraction: true,
      vibrate: [400, 150, 400],
      timestamp: Date.now(),
      data: {
        kind: 'call',
        callerId,
        callId,
        isVideo,
        url: targetUrl,
      },
      actions: [
        {
          action: 'answer_call',
          title: 'Answer Call',
        },
        {
          action: 'dismiss',
          title: 'Decline',
        },
      ],
    }
  );
}

async function closeCallNotifications(callId, callerId) {
  try {
    const list = await self.registration.getNotifications();
    for (const n of list) {
      if (
        (callId && n.tag === `juktora-call-${callId}`) ||
        (callerId && n.tag === `juktora-call-${callerId}`) ||
        (n.data && n.data.kind === 'call' && (!callId || n.data.callId === callId))
      ) {
        n.close();
      }
    }
  } catch {}
}

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = null;
  try {
    payload = event.data.json();
  } catch {
    try {
      payload = { kind: 'chat', body: event.data.text() };
    } catch {}
  }
  if (!payload) return;

  event.waitUntil(
    (async () => {
      if (payload.kind === 'close_call') {
        await closeCallNotifications(payload.callId || '', payload.callerId || '');
        return;
      }
      if (payload.kind === 'call') {
        await displayIncomingCallNotification(payload);
        return;
      }

      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      const anyVisible = windowClients.some((c) => c.visibilityState === 'visible');

      // Show OS Heads-Up Chat Bubble Banner ONLY when app is hidden/closed/behind another app (prevents double sound!)
      if (!anyVisible || payload.forceHeadsUp) {
        await displayChatBubbleNotification(payload);
      } else {
        if (payload.messageId) {
          markMessageNotifiedOnce(payload.messageId);
        }
        for (const client of windowClients) {
          client.postMessage({
            type: 'JUKTORA_BACKGROUND_MESSAGE_WAKE',
            messageId: payload.messageId || '',
            senderId: payload.senderId || '',
            body: payload.body || '',
            senderName: payload.senderName || '',
            avatar: payload.avatar || '',
          });
        }
      }
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;

  if (data.type === 'SHOW_MESSAGE_NOTIFICATION') {
    event.waitUntil(displayChatBubbleNotification(data));
    return;
  }

  if (data.type === 'SHOW_CALL_NOTIFICATION') {
    event.waitUntil(displayIncomingCallNotification(data));
    return;
  }

  if (data.type === 'CLOSE_CALL_NOTIFICATION') {
    event.waitUntil(closeCallNotifications(data.callId || '', data.callerId || ''));
  }
});

self.addEventListener('notificationclick', (event) => {
  const action = event.action;
  const notifData = event.notification.data || {};
  const senderId = notifData.senderId || notifData.callerId || '';
  const targetUrl =
    notifData.url || (senderId ? `/?openBubble=${encodeURIComponent(senderId)}` : '/');

  event.notification.close();

  if (action === 'dismiss') {
    if (notifData.kind === 'call') {
      event.waitUntil(
        self.clients
          .matchAll({ type: 'window', includeUncontrolled: true })
          .then((clientList) => {
            for (const client of clientList) {
              client.postMessage({
                type: 'DECLINE_CALL_FROM_NOTIFICATION',
                callId: notifData.callId || '',
                callerId: senderId,
              });
            }
          })
      );
    }
    return;
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            if (notifData.kind === 'call') {
              client.postMessage({
                type: 'OPEN_CALL_FROM_NOTIFICATION',
                callId: notifData.callId || '',
                callerId: senderId,
                isVideo: Boolean(notifData.isVideo),
              });
            } else {
              client.postMessage({
                type: 'JUKTORA_OPEN_CHAT_HEAD',
                senderId,
              });
              client.postMessage({
                type: 'OPEN_CHAT_HEAD',
                senderId,
              });
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
