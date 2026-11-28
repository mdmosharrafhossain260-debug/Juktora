import { BlobReader, BlobWriter, ZipReader } from '@zip.js/zip.js';
import { inferMimeFromFileName } from './zipVault';

export class MediaSafetyError extends Error {
  public readonly isSafetyBlock = true;
  constructor(message: string) {
    super(message);
    this.name = 'MediaSafetyError';
  }
}

const EXPLICIT_FILENAME_PATTERNS: RegExp[] = [
  /\b18\s*\+/i,
  /(^|[_\-\s.])(nsfw|porn|porno|pornhub|xvideos|xnxx|xhamster|redtube|youporn|brazzers|onlyfans|fansly|hentai|rule34|xxx|adult18|erotic|erotica|sexvideo|sextape|sex_video|sexclip|blowjob|handjob|deepthroat|cumshot|gangbang|milf|bdsm|fetish|stripper|striptease|camgirl|nude|nudes|nudity|naked|topless|boobs|breasts|tits|nipples|pussy|vagina|penis|dick|cock|assfuck|anal|choti|bessha|magi|chuda|chudi)([_\-\s.]|$)/i,
  /(পর্ন|নগ্ন|অশ্লীল|১৮\+|চটি|সেক্স\s*ভিডিও)/u,
];

function getBlockMessage(isBn: boolean, insideZip = false): string {
  if (insideZip) {
    return isBn
      ? 'নিরাপত্তা সতর্কতা: ১৮+ (প্রাপ্তবয়স্ক/অশ্লীল) ছবি বা ভিডিও ফাইল পাঠানো সম্পূর্ণ নিষিদ্ধ — এমনকি .ZIP ফাইলের ভেতরেও পাঠানো যাবে না।'
      : 'Safety Policy Block: 18+ adult or explicit photos/videos are strictly prohibited — even inside .ZIP archives.';
  }
  return isBn
    ? 'নিরাপত্তা সতর্কতা: ১৮+ (প্রাপ্তবয়স্ক/অশ্লীল) ছবি বা ভিডিও পাঠানো বা আপলোড করা সম্পূর্ণ নিষিদ্ধ।'
    : 'Safety Policy Block: Sending or uploading 18+ adult or explicit photos/videos is strictly prohibited.';
}

export function hasExplicitFileName(name: string): boolean {
  const clean = (name || '').trim();
  if (!clean) return false;
  return EXPLICIT_FILENAME_PATTERNS.some((rx) => rx.test(clean));
}

async function hasZipMagicBytes(blob: Blob): Promise<boolean> {
  if (blob.size < 4) return false;
  try {
    const header = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
    // PK\x03\x04 or PK\x05\x06 (empty zip) or PK\x07\x08 (spanned zip)
    return (
      header[0] === 0x50 &&
      header[1] === 0x4b &&
      (header[2] === 0x03 || header[2] === 0x05 || header[2] === 0x07)
    );
  } catch {
    return false;
  }
}

function isPixelSkinTone(r: number, g: number, b: number): boolean {
  // Dual RGB + YCbCr + HSV human skin-tone classifier
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  if (r <= 60 || g <= 32 || b <= 18) return false;
  if (r <= g || r <= b) return false;
  if (maxC - minC < 14) return false; // Exclude neutral gray/beige walls & sand
  if (Math.abs(r - g) < 12) return false;

  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  if (cb < 77 || cb > 127 || cr < 134 || cr > 173) return false;

  const delta = maxC - minC;
  let h = 0;
  if (delta > 0) {
    if (maxC === r) h = ((g - b) / delta) % 6;
    else if (maxC === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = maxC === 0 ? 0 : delta / maxC;
  return h >= 0 && h <= 46 && s >= 0.16 && s <= 0.72;
}

interface FrameScanSample {
  dataBase64: string;
  mimeType: string;
  extremeNudityHeuristic: boolean;
}

function analyzeCanvasFrame(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): FrameScanSample {
  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h).data;
  const totalPixels = w * h;

  let totalSkin = 0;
  let centerTorsoSkin = 0;
  let centerTorsoTotal = 0;
  let lowerBodySkin = 0;
  let lowerBodyTotal = 0;

  // Measure skin concentration across full frame, central torso, and lower body
  // (Normal selfies/portraits have skin in upper face area, not dense across torso + lower body)
  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const idx = (y * w + x) * 4;
      const a = imgData[idx + 3];
      if (a < 128) continue;
      const isSkin = isPixelSkinTone(imgData[idx], imgData[idx + 1], imgData[idx + 2]);
      if (isSkin) totalSkin += 1;

      if (nx >= 0.2 && nx <= 0.8 && ny >= 0.28 && ny <= 0.88) {
        centerTorsoTotal += 1;
        if (isSkin) centerTorsoSkin += 1;
      }
      if (nx >= 0.18 && nx <= 0.82 && ny >= 0.48 && ny <= 0.92) {
        lowerBodyTotal += 1;
        if (isSkin) lowerBodySkin += 1;
      }
    }
  }

  const skinRatio = totalPixels > 0 ? totalSkin / totalPixels : 0;
  const torsoRatio = centerTorsoTotal > 0 ? centerTorsoSkin / centerTorsoTotal : 0;
  const lowerRatio = lowerBodyTotal > 0 ? lowerBodySkin / lowerBodyTotal : 0;

  // Conservative offline fallback threshold: triggers only when massive contiguous skin dominates
  // both torso and lower body simultaneously (avoiding false positives on normal faces/portraits)
  const extremeNudityHeuristic =
    skinRatio > 0.54 && torsoRatio > 0.68 && lowerRatio > 0.62;

  const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
  const comma = dataUrl.indexOf(',');
  return {
    dataBase64: comma !== -1 ? dataUrl.slice(comma + 1) : dataUrl,
    mimeType: 'image/jpeg',
    extremeNudityHeuristic,
  };
}

async function sampleImageFrame(blob: Blob): Promise<FrameScanSample | null> {
  if (typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    const timer = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve(null);
    }, 6000);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(32, Math.round((img.naturalWidth || 224) * scale));
        const h = Math.max(32, Math.round((img.naturalHeight || 224) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const sample = analyzeCanvasFrame(canvas, ctx);
        URL.revokeObjectURL(url);
        resolve(sample);
      } catch {
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(null);
    };

    img.src = url;
  });
}

async function sampleVideoFrames(blob: Blob): Promise<FrameScanSample[]> {
  if (typeof document === 'undefined') return [];
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (samples: FrameScanSample[]) => {
      if (settled) return;
      settled = true;
      try {
        video.removeAttribute('src');
        video.load();
      } catch {}
      URL.revokeObjectURL(url);
      resolve(samples);
    };

    const globalTimeout = window.setTimeout(() => finish([]), 9000);

    video.onloadedmetadata = async () => {
      try {
        const rawDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4;
        const checkpoints = [0.12, 0.38, 0.64, 0.86].map((p) =>
          Math.min(Math.max(0.05, rawDur * p), Math.max(0.1, rawDur - 0.05))
        );
        const uniqueCheckpoints = Array.from(new Set(checkpoints.map((t) => Number(t.toFixed(2)))));

        const maxDim = 256;
        const vw = video.videoWidth || 320;
        const vh = video.videoHeight || 240;
        const scale = Math.min(1, maxDim / Math.max(vw, vh));
        const cw = Math.max(32, Math.round(vw * scale));
        const ch = Math.max(32, Math.round(vh * scale));

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          window.clearTimeout(globalTimeout);
          finish([]);
          return;
        }

        const samples: FrameScanSample[] = [];
        for (const t of uniqueCheckpoints) {
          await new Promise<void>((resSeek) => {
            const seekTimer = window.setTimeout(() => resSeek(), 1400);
            video.onseeked = () => {
              window.clearTimeout(seekTimer);
              resSeek();
            };
            try {
              video.currentTime = t;
            } catch {
              window.clearTimeout(seekTimer);
              resSeek();
            }
          });
          ctx.drawImage(video, 0, 0, cw, ch);
          samples.push(analyzeCanvasFrame(canvas, ctx));
        }

        window.clearTimeout(globalTimeout);
        finish(samples);
      } catch {
        window.clearTimeout(globalTimeout);
        finish([]);
      }
    };

    video.onerror = () => {
      window.clearTimeout(globalTimeout);
      finish([]);
    };

    video.src = url;
  });
}

async function verifyFramesWithServerModeration(
  frames: FrameScanSample[],
  fileNames: string[],
  isBn: boolean,
  insideZip: boolean
): Promise<void> {
  if (typeof window === 'undefined' || navigator.onLine === false || frames.length === 0) {
    return;
  }
  try {
    const res = await fetch('/api/moderation/scan-media', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileNames,
        frames: frames.slice(0, 4).map((f) => ({
          mimeType: f.mimeType,
          dataBase64: f.dataBase64,
        })),
      }),
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data && data.blocked) {
      const serverReason = isBn ? data.reasonBn || data.reasonEn : data.reasonEn || data.reasonBn;
      throw new MediaSafetyError(serverReason || getBlockMessage(isBn, insideZip));
    }
  } catch (err) {
    if (err instanceof MediaSafetyError) {
      throw err;
    }
    // Transient network error falls back cleanly to local pixel + filename heuristics
  }
}

async function inspectExistingZipArchive(
  zipBlob: Blob,
  archiveName: string,
  isBn: boolean,
  depth: number
): Promise<void> {
  if (depth > 3) {
    throw new MediaSafetyError(getBlockMessage(isBn, true));
  }
  if (hasExplicitFileName(archiveName)) {
    throw new MediaSafetyError(getBlockMessage(isBn, true));
  }

  const reader = new ZipReader(new BlobReader(zipBlob));
  try {
    const entries = await reader.getEntries();
    for (const entry of entries) {
      if (entry.directory) continue;
      if (hasExplicitFileName(entry.filename)) {
        throw new MediaSafetyError(getBlockMessage(isBn, true));
      }

      const entryMime = inferMimeFromFileName(entry.filename);
      const lowerEntry = entry.filename.toLowerCase();
      const isMediaOrNestedZip =
        entryMime.startsWith('image/') ||
        entryMime.startsWith('video/') ||
        lowerEntry.endsWith('.zip') ||
        entryMime === 'application/zip';

      if (entry.encrypted) {
        // Prevent bypassing 18+ detection by pre-encrypting an external .zip outside Juktora
        throw new MediaSafetyError(
          isBn
            ? 'নিরাপত্তা যাচাই: বাহির থেকে আগে থেকেই লক করা .ZIP ফাইল পাঠানো যাবে না (১৮+ ফাইল প্রতিরোধে)। অনুগ্রহ করে আসল ছবি/ভিডিও সিলেক্ট করে যুক্তরার Pin .ZIP অপশন দিয়ে পাসওয়ার্ড সেট করুন।'
            : 'Safety Check: Pre-encrypted external .ZIP archives cannot be uploaded because inner files must pass 18+ safety scanning. Please select the original files directly in Pin .ZIP.'
        );
      }

      if (isMediaOrNestedZip && entry.getData) {
        const innerBlob = await entry.getData(new BlobWriter(entryMime));
        await scanBlobInternal(innerBlob, entry.filename, isBn, true, depth + 1);
      }
    }
  } finally {
    try {
      await reader.close();
    } catch {}
  }
}

async function scanBlobInternal(
  fileOrBlob: Blob,
  fileName: string,
  isBn: boolean,
  insideZip: boolean,
  depth: number
): Promise<void> {
  if (hasExplicitFileName(fileName)) {
    throw new MediaSafetyError(getBlockMessage(isBn, insideZip));
  }

  const lowerName = (fileName || '').toLowerCase();
  const mime = (fileOrBlob.type || inferMimeFromFileName(lowerName)).toLowerCase();

  // 1. Check if this file is a .ZIP archive (by extension, MIME, or PK magic header)
  const isZip =
    mime.includes('zip') || lowerName.endsWith('.zip') || (await hasZipMagicBytes(fileOrBlob));
  if (isZip) {
    await inspectExistingZipArchive(fileOrBlob, fileName, isBn, depth);
    return;
  }

  // 2. Image 18+ safety scan
  const isImage =
    mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(lowerName);
  if (isImage) {
    const sample = await sampleImageFrame(fileOrBlob);
    if (sample) {
      if (sample.extremeNudityHeuristic) {
        throw new MediaSafetyError(getBlockMessage(isBn, insideZip));
      }
      await verifyFramesWithServerModeration([sample], [fileName], isBn, insideZip);
    }
    return;
  }

  // 3. Video multi-frame 18+ safety scan
  const isVideo =
    mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(lowerName);
  if (isVideo) {
    const samples = await sampleVideoFrames(fileOrBlob);
    if (samples.some((s) => s.extremeNudityHeuristic)) {
      throw new MediaSafetyError(getBlockMessage(isBn, insideZip));
    }
    if (samples.length > 0) {
      await verifyFramesWithServerModeration(samples, [fileName], isBn, insideZip);
    }
  }
}

export async function assertSafeSingleFile(
  fileOrBlob: Blob,
  preferredName = 'media',
  isBn = false
): Promise<void> {
  await scanBlobInternal(fileOrBlob, preferredName, isBn, false, 0);
}

export async function assertSafeFilesForSharing(
  files: File[],
  isBn = false,
  insideZipContext = false
): Promise<void> {
  for (const file of files) {
    await scanBlobInternal(file, file.name || 'file', isBn, insideZipContext, 0);
  }
}
