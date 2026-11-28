import { BlobReader, BlobWriter, ZipReader, ZipWriter, configure } from '@zip.js/zip.js';
import { OFFLINE_MEDIA_CACHE_NAME } from '../services/offlineMediaCache';

configure({
  useWebWorkers: false,
});

export interface ZipEntryInfo {
  name: string;
  size: number;
  type: string;
}

export interface CreatedProtectedZipResult {
  zipBlob: Blob;
  fileName: string;
  originalBytes: number;
  compressedBytes: number;
  fileCount: number;
  entries: ZipEntryInfo[];
}

export interface ExtractedProtectedFile {
  name: string;
  size: number;
  mimeType: string;
  blob: Blob;
  objectUrl: string;
  isImage: boolean;
  isVideo: boolean;
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function inferMimeFromFileName(name: string): string {
  const lower = (name || '').toLowerCase();
  if (/\.(jpe?g)$/.test(lower)) return 'image/jpeg';
  if (/\.png$/.test(lower)) return 'image/png';
  if (/\.webp$/.test(lower)) return 'image/webp';
  if (/\.gif$/.test(lower)) return 'image/gif';
  if (/\.avif$/.test(lower)) return 'image/avif';
  if (/\.heic$/.test(lower)) return 'image/heic';
  if (/\.svg$/.test(lower)) return 'image/svg+xml';
  if (/\.mp4$/.test(lower)) return 'video/mp4';
  if (/\.webm$/.test(lower)) return 'video/webm';
  if (/\.mov$/.test(lower)) return 'video/quicktime';
  if (/\.mkv$/.test(lower)) return 'video/x-matroska';
  if (/\.m4v$/.test(lower)) return 'video/mp4';
  if (/\.mp3$/.test(lower)) return 'audio/mpeg';
  if (/\.wav$/.test(lower)) return 'audio/wav';
  if (/\.pdf$/.test(lower)) return 'application/pdf';
  return 'application/octet-stream';
}

/**
 * Compresses 1 or multiple large files/photos/videos into an AES-256 password-protected .zip archive
 * while preserving 100% byte-for-byte original resolution and quality when unzipped.
 */
export async function createPasswordProtectedZip(
  files: File[],
  password: string,
  archiveLabel?: string,
  onProgress?: (percent: number) => void
): Promise<CreatedProtectedZipResult> {
  if (!files || files.length === 0) {
    throw new Error('Please select at least one file.');
  }
  const cleanPassword = password.trim();
  if (!cleanPassword) {
    throw new Error('Please set a password/PIN to lock the ZIP file.');
  }

  const blobWriter = new BlobWriter('application/zip');
  const zipWriter = new ZipWriter(blobWriter, {
    level: 9,
    password: cleanPassword,
    encryptionStrength: 3, // AES-256 encryption
  });

  const totalBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
  let completedBytes = 0;
  const usedNames = new Set<string>();
  const entries: ZipEntryInfo[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    let entryName = (file.name || `file_${i + 1}`).replace(/[\\/]+/g, '_');
    if (usedNames.has(entryName)) {
      const dot = entryName.lastIndexOf('.');
      entryName =
        dot > 0
          ? `${entryName.slice(0, dot)}_${i + 1}${entryName.slice(dot)}`
          : `${entryName}_${i + 1}`;
    }
    usedNames.add(entryName);

    const mime = file.type || inferMimeFromFileName(entryName);
    entries.push({
      name: entryName,
      size: file.size,
      type: mime,
    });

    await zipWriter.add(entryName, new BlobReader(file), {
      level: 9,
      password: cleanPassword,
      encryptionStrength: 3,
      lastModDate: file.lastModified ? new Date(file.lastModified) : new Date(),
      onprogress: async (index: number) => {
        if (onProgress && totalBytes > 0) {
          const pct = Math.min(99, Math.round(((completedBytes + index) / totalBytes) * 100));
          onProgress(pct);
        }
      },
    });
    completedBytes += file.size || 0;
  }

  const zipBlob = await zipWriter.close();
  onProgress?.(100);

  const baseTitle = (archiveLabel || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-\u0980-\u09FF ]/g, '')
    .trim()
    .replace(/\s+/g, '_');

  const defaultBase =
    files.length === 1
      ? files[0].name.replace(/\.[^/.]+$/, '').slice(0, 32) || 'juktora_original'
      : `juktora_${files.length}_files`;

  const finalName = `${baseTitle || defaultBase}.zip`;

  return {
    zipBlob,
    fileName: finalName,
    originalBytes: totalBytes,
    compressedBytes: zipBlob.size,
    fileCount: files.length,
    entries,
  };
}

async function fetchZipBlobWithOfflineSupport(source: Blob | string): Promise<Blob> {
  if (source instanceof Blob) return source;
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(OFFLINE_MEDIA_CACHE_NAME);
      const cachedResp = await cache.match(source);
      if (cachedResp) {
        return await cachedResp.blob();
      }
    } catch {}
  }
  const resp = await fetch(source);
  if (!resp.ok) {
    throw new Error('Could not download ZIP archive.');
  }
  const blob = await resp.blob();
  if (typeof caches !== 'undefined' && source.startsWith('/api/media/')) {
    try {
      const cache = await caches.open(OFFLINE_MEDIA_CACHE_NAME);
      await cache.put(
        source,
        new Response(blob, {
          status: 200,
          headers: { 'Content-Type': 'application/zip' },
        })
      );
    } catch {}
  }
  return blob;
}

/**
 * Extracts an AES-256 password-protected .zip archive and restores exact byte-for-byte original photos/videos/files.
 */
export async function extractPasswordProtectedZip(
  source: Blob | string,
  password: string,
  onProgress?: (percent: number) => void
): Promise<ExtractedProtectedFile[]> {
  const cleanPassword = password.trim();
  if (!cleanPassword) {
    throw new Error('INVALID_PASSWORD');
  }

  const zipBlob = await fetchZipBlobWithOfflineSupport(source);
  const zipReader = new ZipReader(new BlobReader(zipBlob), {
    password: cleanPassword,
  });

  try {
    const rawEntries = await zipReader.getEntries();
    const fileEntries = rawEntries.filter((e) => !e.directory);
    if (fileEntries.length === 0) {
      await zipReader.close();
      return [];
    }

    const totalUncompressed = fileEntries.reduce((s, e) => s + (e.uncompressedSize || 0), 0);
    let processedBytes = 0;
    const extracted: ExtractedProtectedFile[] = [];

    for (const entry of fileEntries) {
      if (!entry.getData) continue;
      const mimeType = inferMimeFromFileName(entry.filename);
      let fileBlob: Blob;
      try {
        fileBlob = await entry.getData(new BlobWriter(mimeType), {
          password: cleanPassword,
          onprogress: async (index: number) => {
            if (onProgress && totalUncompressed > 0) {
              const pct = Math.min(
                99,
                Math.round(((processedBytes + index) / totalUncompressed) * 100)
              );
              onProgress(pct);
            }
          },
        });
      } catch {
        throw new Error('INVALID_PASSWORD');
      }

      processedBytes += entry.uncompressedSize || fileBlob.size || 0;
      const isImage = mimeType.startsWith('image/');
      const isVideo = mimeType.startsWith('video/');
      extracted.push({
        name: entry.filename,
        size: fileBlob.size,
        mimeType,
        blob: fileBlob,
        objectUrl: URL.createObjectURL(fileBlob),
        isImage,
        isVideo,
      });
    }

    onProgress?.(100);
    await zipReader.close();
    return extracted;
  } catch (err) {
    try {
      await zipReader.close();
    } catch {}
    if (err instanceof Error && err.message === 'INVALID_PASSWORD') {
      throw err;
    }
    throw new Error('INVALID_PASSWORD');
  }
}
