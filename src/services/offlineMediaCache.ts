import { useEffect, useState } from 'react';
import type { Post } from '../types';

export const OFFLINE_MEDIA_CACHE_NAME = 'juktora-offline-media-v1';

export interface NetworkQualityProfile {
  online: boolean;
  effectiveType: 'slow-2g' | '2g' | '3g' | '4g';
  downlinkMbps: number;
  rttMs: number;
  saveData: boolean;
  isLowNetwork: boolean;
}

export function getNetworkQualityProfile(): NetworkQualityProfile {
  const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const conn = typeof navigator !== 'undefined' ? (navigator as any).connection : null;
  const effectiveType: NetworkQualityProfile['effectiveType'] =
    conn?.effectiveType === 'slow-2g' ||
    conn?.effectiveType === '2g' ||
    conn?.effectiveType === '3g'
      ? conn.effectiveType
      : '4g';
  const downlinkMbps = typeof conn?.downlink === 'number' ? conn.downlink : 10;
  const rttMs = typeof conn?.rtt === 'number' ? conn.rtt : 60;
  const saveData = Boolean(conn?.saveData);
  const isLowNetwork =
    !online ||
    saveData ||
    effectiveType === 'slow-2g' ||
    effectiveType === '2g' ||
    effectiveType === '3g' ||
    downlinkMbps < 1.5 ||
    rttMs > 350;

  return {
    online,
    effectiveType,
    downlinkMbps,
    rttMs,
    saveData,
    isLowNetwork,
  };
}

const inFlightPrefetches = new Set<string>();
const cachedUrlSet = new Set<string>();
const blobUrlMemoryCache = new Map<string, string>();
let precacheQueueRunning = false;

function isCacheableMediaUrl(url?: string): url is string {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('data:') || url.startsWith('blob:')) return false;
  return url.startsWith('/api/media/') || /^https?:\/\//i.test(url);
}

/**
 * Stores a media URL (video, photo, or zip) into CacheStorage while Wi-Fi / Mobile Data is active
 * so it remains 100% playable and viewable even when both Data & Wi-Fi are turned OFF.
 */
export async function cacheSingleMediaUrl(url: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof caches === 'undefined') return false;
  if (!isCacheableMediaUrl(url)) return false;
  if (cachedUrlSet.has(url) || inFlightPrefetches.has(url)) return true;
  if (!navigator.onLine) return false;

  inFlightPrefetches.add(url);
  try {
    const cache = await caches.open(OFFLINE_MEDIA_CACHE_NAME);
    const existing = await cache.match(url, { ignoreVary: true });
    if (existing) {
      cachedUrlSet.add(url);
      return true;
    }

    // Fetch full 200 response (no Range header) so full video/photo binary is stored cleanly for offline playback
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'same-origin',
    });

    if (res.ok && res.status === 200) {
      await cache.put(url, res.clone());
      cachedUrlSet.add(url);
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    inFlightPrefetches.delete(url);
  }
}

/**
 * Background pre-loader: When Data or Wi-Fi is available, politely caches Feed posts' videos, photos,
 * and ZIP attachments into CacheStorage so the user can watch videos and read posts with zero internet.
 */
export async function precacheFeedPostsAndVideos(posts: Post[]): Promise<void> {
  if (typeof window === 'undefined' || typeof caches === 'undefined') return;
  if (!navigator.onLine || precacheQueueRunning || !Array.isArray(posts) || posts.length === 0) {
    return;
  }

  precacheQueueRunning = true;
  try {
    const net = getNetworkQualityProfile();
    const maxVideos = net.isLowNetwork ? 5 : 16;
    const maxImages = net.isLowNetwork ? 12 : 35;

    const videoUrls: string[] = [];
    const imageUrls: string[] = [];

    for (const p of posts) {
      if (!p) continue;
      if (p.mediaUrl && isCacheableMediaUrl(p.mediaUrl)) {
        if (p.mediaType === 'video') {
          if (videoUrls.length < maxVideos) videoUrls.push(p.mediaUrl);
        } else {
          if (imageUrls.length < maxImages) imageUrls.push(p.mediaUrl);
        }
      }
      if (p.zipAttachment?.url && isCacheableMediaUrl(p.zipAttachment.url)) {
        if (imageUrls.length < maxImages) imageUrls.push(p.zipAttachment.url);
      }
    }

    const targets = [...imageUrls, ...videoUrls];
    const concurrency = net.isLowNetwork ? 1 : 2;

    for (let i = 0; i < targets.length; i += concurrency) {
      if (!navigator.onLine) break;
      const batch = targets.slice(i, i + concurrency);
      await Promise.all(batch.map((u) => cacheSingleMediaUrl(u)));
    }
  } finally {
    precacheQueueRunning = false;
  }
}

/**
 * Resolves a cached Blob ObjectURL from CacheStorage when offline (or if cached locally),
 * ensuring HTML5 `<video>` seeking/byte-ranges and `<img>` rendering work 100% offline in all browsers.
 */
export async function getCachedBlobUrl(url?: string): Promise<string | null> {
  if (!url || !isCacheableMediaUrl(url) || typeof caches === 'undefined') return null;
  const mem = blobUrlMemoryCache.get(url);
  if (mem) return mem;

  try {
    const cache = await caches.open(OFFLINE_MEDIA_CACHE_NAME);
    const match = await cache.match(url, { ignoreVary: true });
    if (!match) return null;
    const blob = await match.blob();
    if (!blob || blob.size === 0) return null;
    const objUrl = URL.createObjectURL(blob);
    blobUrlMemoryCache.set(url, objUrl);
    return objUrl;
  } catch {
    return null;
  }
}

/**
 * React hook that returns an offline-ready media URL:
 * - While online: returns the direct streamable URL AND ensures it gets cached in the background.
 * - While offline (or immediately if already cached as a blob): returns the local `blob:` URL from CacheStorage
 *   so videos and photos play smoothly with zero mobile data or Wi-Fi!
 */
export function useOfflineMediaUrl(rawUrl?: string): string | undefined {
  const [resolvedUrl, setResolvedUrl] = useState<string | undefined>(() => {
    if (!rawUrl) return undefined;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return blobUrlMemoryCache.get(rawUrl) || rawUrl;
    }
    return rawUrl;
  });

  useEffect(() => {
    if (!rawUrl) {
      setResolvedUrl(undefined);
      return;
    }
    if (!isCacheableMediaUrl(rawUrl)) {
      setResolvedUrl(rawUrl);
      return;
    }

    let active = true;

    const syncMedia = async () => {
      const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
      if (!isOnline) {
        const cachedBlobUrl = await getCachedBlobUrl(rawUrl);
        if (active) {
          setResolvedUrl(cachedBlobUrl || rawUrl);
        }
        return;
      }

      // Online: check if already cached in CacheStorage; if so, keep direct URL (or blob fallback on error) and warm cache
      if (active) {
        setResolvedUrl(rawUrl);
      }
      void cacheSingleMediaUrl(rawUrl);
    };

    void syncMedia();

    const handleOffline = () => {
      void getCachedBlobUrl(rawUrl).then((blobUrl) => {
        if (active && blobUrl) setResolvedUrl(blobUrl);
      });
    };
    const handleOnline = () => {
      if (active) setResolvedUrl(rawUrl);
      void cacheSingleMediaUrl(rawUrl);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      active = false;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [rawUrl]);

  return resolvedUrl;
}
