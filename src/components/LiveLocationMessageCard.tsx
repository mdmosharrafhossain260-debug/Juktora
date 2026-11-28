import React, { useState, useEffect } from 'react';
import { MapPin, Navigation, ExternalLink, Square } from 'lucide-react';
import { LiveLocationAttachment } from '../types';
import { db } from '../services/db';

interface ActiveWatchSession {
  watchId: number;
  stopTimer: number;
  conversationId: string;
  messageId: string;
}

const activeLiveLocationWatches = new Map<string, ActiveWatchSession>();

export async function reverseGeocodePlaceLabel(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        String(lat)
      )}&longitude=${encodeURIComponent(String(lng))}&localityLanguage=en`
    );
    if (!res.ok) return '';
    const data = await res.json();
    const parts = [
      data?.locality || data?.city || '',
      data?.principalSubdivision || '',
      data?.countryName || '',
    ]
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    const unique: string[] = [];
    for (const p of parts) {
      if (!unique.includes(p)) unique.push(p);
    }
    return unique.slice(0, 2).join(', ');
  } catch {
    return '';
  }
}

export function stopActiveLiveLocationWatch(messageId: string) {
  const sess = activeLiveLocationWatches.get(messageId);
  if (sess) {
    try {
      navigator.geolocation?.clearWatch(sess.watchId);
    } catch {}
    window.clearTimeout(sess.stopTimer);
    activeLiveLocationWatches.delete(messageId);
  }
}

export async function shareMessengerLiveLocation(params: {
  senderId: string;
  recipientOrConvId: string;
  durationMinutes?: number;
  isBn?: boolean;
  onError?: (errText: string) => void;
}): Promise<boolean> {
  const {
    senderId,
    recipientOrConvId,
    durationMinutes = 60,
    isBn = false,
    onError,
  } = params;

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    onError?.(
      isBn
        ? 'আপনার ব্রাউজারে জিপিএস/লোকেশন সাপোর্ট নেই।'
        : 'Geolocation is not supported on this device.'
    );
    return false;
  }

  return new Promise<boolean>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : undefined;
        const address = await reverseGeocodePlaceLabel(lat, lng);

        const nowMs = Date.now();
        const startedAt = new Date(nowMs).toISOString();
        const expiresAt = new Date(nowMs + durationMinutes * 60 * 1000).toISOString();

        const liveLocation: LiveLocationAttachment = {
          lat,
          lng,
          accuracy,
          address: address || undefined,
          isLive: true,
          startedAt,
          updatedAt: startedAt,
          expiresAt,
        };

        const sentMsg = db.sendMessage(
          senderId,
          recipientOrConvId,
          '',
          undefined,
          undefined,
          undefined,
          { liveLocation }
        );

        // Continuously stream live GPS updates while sharing is active
        let lastSentAt = nowMs;
        try {
          const watchId = navigator.geolocation.watchPosition(
            (nextPos) => {
              const tNow = Date.now();
              if (tNow - lastSentAt < 6500) return;
              lastSentAt = tNow;
              const nextLat = Number(nextPos.coords.latitude.toFixed(6));
              const nextLng = Number(nextPos.coords.longitude.toFixed(6));
              const nextAcc = Number.isFinite(nextPos.coords.accuracy)
                ? Math.round(nextPos.coords.accuracy)
                : undefined;
              db.updateLiveLocationMessage(sentMsg.conversationId, sentMsg.id, {
                lat: nextLat,
                lng: nextLng,
                accuracy: nextAcc,
              });
            },
            () => {},
            {
              enableHighAccuracy: true,
              maximumAge: 5000,
              timeout: 15000,
            }
          );

          const stopTimer = window.setTimeout(() => {
            stopActiveLiveLocationWatch(sentMsg.id);
            db.stopLiveLocationMessage(sentMsg.conversationId, sentMsg.id);
          }, durationMinutes * 60 * 1000);

          activeLiveLocationWatches.set(sentMsg.id, {
            watchId,
            stopTimer,
            conversationId: sentMsg.conversationId,
            messageId: sentMsg.id,
          });
        } catch {}

        resolve(true);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          onError?.(
            isBn
              ? 'লাইভ লোকেশন পাঠাতে ব্রাউজারে Location Permission অন করুন।'
              : 'Please allow Location permission in your browser to share Live Location.'
          );
        } else {
          onError?.(
            isBn
              ? 'বর্তমান জিপিএস লোকেশন পাওয়া যায়নি। আবার চেষ্টা করুন।'
              : 'Could not read current GPS coordinates. Please try again.'
          );
        }
        resolve(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 8000,
      }
    );
  });
}

export const LiveLocationMessageCard: React.FC<{
  conversationId: string;
  messageId: string;
  liveLocation: LiveLocationAttachment;
  isMe: boolean;
  compact?: boolean;
  isBn?: boolean;
}> = ({ conversationId, messageId, liveLocation, isMe, compact = false, isBn = false }) => {
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  const expiresMs = new Date(liveLocation.expiresAt || 0).getTime();
  const isActivelySharing = Boolean(
    liveLocation.isLive && (!Number.isFinite(expiresMs) || expiresMs > nowTick)
  );
  const remainingMin = isActivelySharing
    ? Math.max(1, Math.ceil((expiresMs - nowTick) / 60000))
    : 0;

  const updatedAgoSec = Math.max(
    0,
    Math.floor((nowTick - (new Date(liveLocation.updatedAt || 0).getTime() || nowTick)) / 1000)
  );
  const updatedLabel =
    updatedAgoSec < 15
      ? isBn
        ? 'এইমাত্র আপডেট'
        : 'Updated just now'
      : updatedAgoSec < 60
      ? isBn
        ? `${updatedAgoSec} সেকেন্ড আগে`
        : `Updated ${updatedAgoSec}s ago`
      : isBn
      ? `${Math.floor(updatedAgoSec / 60)} মিনিট আগে`
      : `Updated ${Math.floor(updatedAgoSec / 60)}m ago`;

  const lat = Number(liveLocation.lat) || 23.8103;
  const lng = Number(liveLocation.lng) || 90.4125;
  const delta = 0.0055;
  const bbox = `${(lng - delta).toFixed(5)},${(lat - delta).toFixed(5)},${(
    lng + delta
  ).toFixed(5)},${(lat + delta).toFixed(5)}`;
  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
    bbox
  )}&layer=mapnik&marker=${encodeURIComponent(`${lat},${lng}`)}`;
  const osmFullUrl = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(
    String(lat)
  )}&mlon=${encodeURIComponent(String(lng))}#map=16/${lat}/${lng}`;

  const handleStopSharing = () => {
    stopActiveLiveLocationWatch(messageId);
    db.stopLiveLocationMessage(conversationId, messageId);
  };

  return (
    <div
      className={`${
        compact ? 'w-[235px]' : 'w-[265px] sm:w-[295px]'
      } rounded-2xl overflow-hidden border border-slate-700/80 bg-[#242526] text-white shadow-md select-none`}
    >
      {/* Interactive OpenStreetMap Live Preview */}
      <div className={`relative w-full ${compact ? 'h-32' : 'h-38'} bg-slate-900 overflow-hidden`}>
        <iframe
          title="Live Location Map"
          src={osmEmbedUrl}
          loading="lazy"
          className="w-full h-full border-0 pointer-events-auto"
        />
        <div className="absolute top-2 left-2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-xs border border-white/15">
          <span
            className={`w-2 h-2 rounded-full ${
              isActivelySharing ? 'bg-emerald-400 animate-ping' : 'bg-slate-400'
            }`}
          />
          <span className="text-[10px] font-extrabold tracking-wide uppercase text-white">
            {isActivelySharing
              ? isBn
                ? `লাইভ লোকেশন · ${remainingMin}মি.`
                : `Live · ${remainingMin}m left`
              : isBn
              ? 'লোকেশন শেয়ার শেষ'
              : 'Live Ended'}
          </span>
        </div>
      </div>

      {/* Location Metadata & Actions */}
      <div className="p-2.5 space-y-2">
        <div className="flex items-start gap-2">
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
              isActivelySharing
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {isActivelySharing ? (
              <Navigation className="w-3.5 h-3.5" />
            ) : (
              <MapPin className="w-3.5 h-3.5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">
              {liveLocation.address ||
                (isBn ? 'লাইভ জিপিএস লোকেশন' : 'Live GPS Location')}
            </p>
            <p className="text-[10px] text-slate-400 truncate">
              {lat.toFixed(5)}, {lng.toFixed(5)}
              {liveLocation.accuracy ? ` · ±${liveLocation.accuracy}m` : ''} · {updatedLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <a
            href={osmFullUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            <span>{isBn ? 'ম্যাপে দেখুন' : 'Open Live Map'}</span>
          </a>

          {isMe && isActivelySharing && (
            <button
              type="button"
              onClick={handleStopSharing}
              className="py-1.5 px-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>{isBn ? 'বন্ধ করুন' : 'Stop'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
