import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  ArrowLeft,
  Image as ImageIcon,
  Camera,
  FolderOpen,
  AlertCircle,
  Send,
  RefreshCw,
  Film,
  Trash2,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { User } from '../types';
import { db, checkContentModeration } from '../services/db';
import { hasExplicitFileName } from '../utils/mediaSafetyGuard';

interface CreateStoryModalProps {
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
}

interface DeviceGalleryItem {
  id: string;
  previewUrl: string;
  blob: Blob;
  name: string;
  isVideo: boolean;
  addedAt: number;
}

interface StoredDeviceRecord {
  id: string;
  blob: Blob;
  name: string;
  isVideo: boolean;
  addedAt: number;
}

const LOCAL_GALLERY_DB = 'juktora_local_device_gallery_v1';
const MEDIA_STORE = 'device_media';
const HANDLE_STORE = 'dir_handles';
const MAX_LOCAL_ITEMS = 300;

function openLocalGalleryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(LOCAL_GALLERY_DB, 1);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(MEDIA_STORE)) {
        database.createObjectStore(MEDIA_STORE, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(HANDLE_STORE)) {
        database.createObjectStore(HANDLE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadSavedDeviceBlobs(): Promise<StoredDeviceRecord[]> {
  try {
    const database = await openLocalGalleryDb();
    return await new Promise((resolve) => {
      const tx = database.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredDeviceRecord[]) || [];
        rows.sort((a, b) => b.addedAt - a.addedAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

async function saveDeviceBlobs(records: StoredDeviceRecord[]): Promise<void> {
  try {
    const database = await openLocalGalleryDb();
    const existing = await loadSavedDeviceBlobs();
    const mergedMap = new Map<string, StoredDeviceRecord>();
    for (const r of [...records, ...existing]) {
      const dedupeKey = `${r.name}_${r.blob.size}`;
      if (!mergedMap.has(dedupeKey)) {
        mergedMap.set(dedupeKey, r);
      }
    }
    const trimmed = Array.from(mergedMap.values())
      .sort((a, b) => b.addedAt - a.addedAt)
      .slice(0, MAX_LOCAL_ITEMS);

    await new Promise<void>((resolve) => {
      const tx = database.transaction(MEDIA_STORE, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE);
      store.clear();
      for (const item of trimmed) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage quota errors on restricted browsers
  }
}

async function deleteDeviceBlob(id: string): Promise<void> {
  try {
    const database = await openLocalGalleryDb();
    await new Promise<void>((resolve) => {
      const tx = database.transaction(MEDIA_STORE, 'readwrite');
      tx.objectStore(MEDIA_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

async function saveDirectoryHandle(handle: any): Promise<void> {
  try {
    const database = await openLocalGalleryDb();
    await new Promise<void>((resolve) => {
      const tx = database.transaction(HANDLE_STORE, 'readwrite');
      tx.objectStore(HANDLE_STORE).put(handle, 'default_gallery_dir');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

async function loadDirectoryHandle(): Promise<any | null> {
  try {
    const database = await openLocalGalleryDb();
    return await new Promise((resolve) => {
      const tx = database.transaction(HANDLE_STORE, 'readonly');
      const req = tx.objectStore(HANDLE_STORE).get('default_gallery_dir');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

const STORY_GRADIENTS = [
  'from-blue-600 via-indigo-600 to-purple-700',
  'from-rose-500 via-red-500 to-amber-500',
  'from-emerald-500 via-teal-600 to-cyan-700',
  'from-fuchsia-600 to-pink-500',
  'from-purple-800 to-indigo-950',
  'from-amber-600 to-orange-700',
];

function isSupportedMediaFile(file: File): { supported: boolean; isVideo: boolean } {
  const isImage =
    file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|heic|avif)$/i.test(file.name);
  const isVideo =
    file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|ogg|m4v)$/i.test(file.name);
  return { supported: isImage || isVideo, isVideo };
}

async function collectMediaFromDirectoryHandle(
  dirHandle: any,
  maxCount = MAX_LOCAL_ITEMS,
  maxDepth = 4
): Promise<File[]> {
  const collected: File[] = [];

  async function walk(handle: any, depth: number) {
    if (!handle || typeof handle.values !== 'function' || collected.length >= maxCount || depth > maxDepth) {
      return;
    }
    try {
      for await (const entry of handle.values()) {
        if (collected.length >= maxCount) break;
        if (entry.kind === 'file') {
          try {
            const file: File = await entry.getFile();
            if (isSupportedMediaFile(file).supported) {
              collected.push(file);
            }
          } catch {
            // Skip unreadable system file
          }
        } else if (entry.kind === 'directory' && depth < maxDepth) {
          if (!String(entry.name || '').startsWith('.')) {
            await walk(entry, depth + 1);
          }
        }
      }
    } catch {
      // Ignore restricted directory entries
    }
  }

  await walk(dirHandle, 0);
  collected.sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0));
  return collected;
}

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  currentUser,
  isOpen,
  onClose,
}) => {
  const [step, setStep] = useState<'hub' | 'text' | 'preview'>('hub');
  const [deviceGalleryItems, setDeviceGalleryItems] = useState<DeviceGalleryItem[]>([]);
  const [selectedMedia, setSelectedMedia] = useState<DeviceGalleryItem | null>(null);
  const [storyText, setStoryText] = useState('');
  const [caption, setCaption] = useState('');
  const [selectedGradient, setSelectedGradient] = useState(STORY_GRADIENTS[0]);
  const [isLoadingDevice, setIsLoadingDevice] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingDirHandle, setPendingDirHandle] = useState<any | null>(null);
  const [galleryPermissionGranted, setGalleryPermissionGranted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('juktora_gallery_perm_granted_v1') === '1';
    } catch {
      return false;
    }
  });

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const fullGalleryInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const activeUrlsRef = useRef<string[]>([]);

  const isBn = db.getLanguage() === 'bn';
  const supportsFolderPicker =
    typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function';

  const registerObjectUrl = (blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    activeUrlsRef.current.push(url);
    return url;
  };

  useEffect(() => {
    return () => {
      activeUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      activeUrlsRef.current = [];
    };
  }, []);

  // Load ONLY real files from this physical device (saved device blobs + granted device folder if available)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const hydrateDeviceGallery = async () => {
      setIsLoadingDevice(true);
      try {
        const items: DeviceGalleryItem[] = [];
        const seenKeys = new Set<string>();

        // 1. Check saved directory handle permission & recursively load full gallery if granted
        const savedDir = await loadDirectoryHandle();
        if (savedDir && typeof savedDir.queryPermission === 'function') {
          try {
            const perm = await savedDir.queryPermission({ mode: 'read' });
            if (perm === 'granted') {
              if (!cancelled) {
                setPendingDirHandle(null);
                setGalleryPermissionGranted(true);
              }
              const dirFiles = await collectMediaFromDirectoryHandle(savedDir, MAX_LOCAL_ITEMS, 4);
              for (const file of dirFiles) {
                const check = isSupportedMediaFile(file);
                if (!check.supported) continue;
                const key = `${file.name}_${file.size}`;
                if (!seenKeys.has(key)) {
                  seenKeys.add(key);
                  items.push({
                    id: `dir_${key}`,
                    previewUrl: registerObjectUrl(file),
                    blob: file,
                    name: file.name,
                    isVideo: check.isVideo,
                    addedAt: file.lastModified || Date.now(),
                  });
                }
              }
            } else if (perm === 'prompt') {
              if (!cancelled) {
                setPendingDirHandle(savedDir);
              }
            }
          } catch {
            // Folder moved or permission revoked
          }
        }

        // 2. Also load all device files persisted in IndexedDB so full gallery thumbnails show immediately
        const savedBlobs = await loadSavedDeviceBlobs();
        if (savedBlobs.length > 0 && !cancelled) {
          setGalleryPermissionGranted(true);
        }
        for (const rec of savedBlobs) {
          const key = `${rec.name}_${rec.blob.size}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            items.push({
              id: rec.id,
              previewUrl: registerObjectUrl(rec.blob),
              blob: rec.blob,
              name: rec.name,
              isVideo: rec.isVideo,
              addedAt: rec.addedAt,
            });
          }
        }

        items.sort((a, b) => b.addedAt - a.addedAt);
        if (!cancelled) {
          setDeviceGalleryItems(items);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingDevice(false);
        }
      }
    };

    void hydrateDeviceGallery();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const resetAndClose = () => {
    setStep('hub');
    setSelectedMedia(null);
    setStoryText('');
    setCaption('');
    setErrorMsg('');
    onClose();
  };

  const ingestDeviceFiles = async (files: File[], autoPreviewSingle: boolean) => {
    if (files.length === 0) return;
    setIsLoadingDevice(true);
    setErrorMsg('');

    try {
      const now = Date.now();
      const newRecords: StoredDeviceRecord[] = [];
      const newGalleryItems: DeviceGalleryItem[] = [];

      let skippedExplicit = 0;
      files.forEach((file, idx) => {
        const check = isSupportedMediaFile(file);
        if (!check.supported) return;
        if (hasExplicitFileName(file.name)) {
          skippedExplicit += 1;
          return;
        }
        const id = `dev_${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
        const addedAt = now - idx;
        newRecords.push({
          id,
          blob: file,
          name: file.name,
          isVideo: check.isVideo,
          addedAt,
        });
        newGalleryItems.push({
          id,
          previewUrl: registerObjectUrl(file),
          blob: file,
          name: file.name,
          isVideo: check.isVideo,
          addedAt,
        });
      });

      if (newGalleryItems.length === 0) {
        setErrorMsg(
          skippedExplicit > 0
            ? isBn
              ? '১৮+ বা অশ্লীল ছবি ও ভিডিও আপলোড বা শেয়ার করা সম্পূর্ণ নিষিদ্ধ।'
              : '18+ or explicit photos and videos are strictly prohibited.'
            : isBn
            ? 'অনুগ্রহ করে আপনার ডিভাইস থেকে ছবি বা ভিডিও নির্বাচন করুন।'
            : 'Please select image or video files from your device.'
        );
        return;
      }

      await saveDeviceBlobs(newRecords);
      setGalleryPermissionGranted(true);
      try {
        localStorage.setItem('juktora_gallery_perm_granted_v1', '1');
      } catch {}

      setDeviceGalleryItems((prev) => {
        const existingKeys = new Set(newGalleryItems.map((i) => `${i.name}_${i.blob.size}`));
        const filteredPrev = prev.filter((p) => !existingKeys.has(`${p.name}_${p.blob.size}`));
        return [...newGalleryItems, ...filteredPrev].slice(0, MAX_LOCAL_ITEMS);
      });

      if (autoPreviewSingle && newGalleryItems.length === 1) {
        setSelectedMedia(newGalleryItems[0]);
        setStep('preview');
      }
    } catch {
      setErrorMsg(
        isBn
          ? 'ডিভাইস গ্যালারি থেকে ফাইল লোড করতে সমস্যা হয়েছে।'
          : 'Could not read files from device gallery.'
      );
    } finally {
      setIsLoadingDevice(false);
    }
  };

  const handleGalleryFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    await ingestDeviceFiles(files, true);
  };

  const handleFullGallerySyncPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    // Keep user on the full 3-column gallery grid so all photos & videos are visible immediately!
    await ingestDeviceFiles(files, false);
  };

  const handleRequestFullGalleryPermission = async () => {
    setErrorMsg('');

    // 1. If we already have a saved directory handle awaiting one-tap read permission, request it now
    if (pendingDirHandle && typeof pendingDirHandle.requestPermission === 'function') {
      try {
        const perm = await pendingDirHandle.requestPermission({ mode: 'read' });
        if (perm === 'granted') {
          setPendingDirHandle(null);
          setIsLoadingDevice(true);
          const folderFiles = await collectMediaFromDirectoryHandle(pendingDirHandle, MAX_LOCAL_ITEMS, 4);
          await ingestDeviceFiles(folderFiles, false);
          return;
        }
      } catch {
        // Fall through to directory/file picker
      }
    }

    // 2. Request live OS Gallery / Pictures / DCIM folder access where supported (top-level window)
    if (supportsFolderPicker) {
      try {
        const dirHandle = await (window as any).showDirectoryPicker({
          mode: 'read',
          startIn: 'pictures',
        });
        await saveDirectoryHandle(dirHandle);
        setPendingDirHandle(null);
        setIsLoadingDevice(true);
        const folderFiles = await collectMediaFromDirectoryHandle(dirHandle, MAX_LOCAL_ITEMS, 4);
        await ingestDeviceFiles(folderFiles, false);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
        // In cross-origin iframes or mobile browsers without showDirectoryPicker, fall back seamlessly
      } finally {
        setIsLoadingDevice(false);
      }
    }

    // 3. Mobile / iframe fallback: open native multi-media gallery picker (or folder input on desktop)
    const isMobileDevice =
      typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (!isMobileDevice && folderInputRef.current) {
      folderInputRef.current.click();
    } else {
      fullGalleryInputRef.current?.click();
    }
  };

  const handleSyncDeviceFolder = async () => {
    await handleRequestFullGalleryPermission();
  };

  const handleRemoveDeviceItem = async (e: React.MouseEvent, item: DeviceGalleryItem) => {
    e.stopPropagation();
    await deleteDeviceBlob(item.id);
    setDeviceGalleryItems((prev) => prev.filter((x) => x.id !== item.id));
  };

  const handlePublishTextStory = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!storyText.trim()) {
      setErrorMsg(
        isBn ? 'অনুগ্রহ করে স্টোরির জন্য কিছু লিখুন।' : 'Please type something for your story.'
      );
      return;
    }
    const mod = checkContentModeration(storyText);
    if (!mod.isClean) {
      setErrorMsg(mod.reason || 'Prohibited content detected.');
      return;
    }

    db.createStory({
      type: 'text',
      text: storyText.trim(),
      backgroundGradient: selectedGradient,
    });
    resetAndClose();
  };

  const handlePublishMediaStory = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!selectedMedia || isSharing) return;

    if (caption.trim()) {
      const mod = checkContentModeration(caption);
      if (!mod.isClean) {
        setErrorMsg(mod.reason || 'Prohibited content detected.');
        return;
      }
    }

    setIsSharing(true);
    try {
      const fileToUpload =
        selectedMedia.blob instanceof File
          ? selectedMedia.blob
          : new File([selectedMedia.blob], selectedMedia.name || 'story-media', {
              type: selectedMedia.blob.type || (selectedMedia.isVideo ? 'video/mp4' : 'image/jpeg'),
            });

      const permanentUrl = await db.uploadMediaFile(fileToUpload, fileToUpload.name);
      db.createStory({
        type: selectedMedia.isVideo ? 'video' : 'image',
        mediaUrl: permanentUrl,
        caption: caption.trim() || undefined,
      });
      resetAndClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isBn
          ? 'স্টোরি আপলোড করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।'
          : 'Failed to upload story. Please try again.'
      );
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <div
      onClick={resetAndClose}
      className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-0 sm:p-4 backdrop-blur-xs select-none animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#18191A] sm:rounded-2xl w-full max-w-md h-dvh sm:h-[88vh] sm:max-h-[760px] shadow-[0_12px_28px_0_rgba(0,0,0,0.65)] border-0 sm:border border-[#3E4042] overflow-hidden flex flex-col"
      >
        {/* Native Device Gallery Picker (Photos & Videos from Phone / PC ONLY) */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={handleGalleryFilePick}
          className="hidden"
        />

        {/* Full Gallery Sync Picker (keeps all items displayed in the 3-column grid) */}
        <input
          ref={fullGalleryInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={handleFullGallerySyncPick}
          className="hidden"
        />

        {/* Full Folder / Gallery Directory Picker Fallback (iframe & desktop safe) */}
        <input
          ref={folderInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          {...({ webkitdirectory: '', directory: '' } as any)}
          onChange={handleFullGallerySyncPick}
          className="hidden"
        />

        {/* Native Device Camera Capture */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*,video/*"
          capture="environment"
          onChange={handleGalleryFilePick}
          className="hidden"
        />

        {/* Facebook Create Story Top Bar */}
        <div className="px-4 h-14 bg-[#242526] border-b border-[#3E4042] flex items-center justify-between shrink-0">
          {step === 'hub' ? (
            <button
              type="button"
              onClick={resetAndClose}
              className="w-9 h-9 rounded-full hover:bg-[#3A3B3C] text-[#E4E6EB] flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setStep('hub');
              }}
              className="w-9 h-9 rounded-full hover:bg-[#3A3B3C] text-[#E4E6EB] flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <h3 className="font-bold text-[17px] text-[#E4E6EB]">
            {step === 'text'
              ? isBn
                ? 'টেক্সট স্টোরি'
                : 'Text Story'
              : step === 'preview'
              ? isBn
                ? 'স্টোরি প্রিভিউ'
                : 'Preview Story'
              : isBn
              ? 'স্টোরি তৈরি করুন'
              : 'Create story'}
          </h3>

          <div className="w-9" />
        </div>

        {errorMsg && (
          <div className="mx-3 mt-3 p-2.5 bg-red-950/70 border border-red-800 text-red-200 text-xs rounded-xl flex items-start gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* ================================================================ */}
        {/* VIEW 1: HUB — TOP = TEXT OPTION, BOTTOM = PURE DEVICE GALLERY    */}
        {/* ================================================================ */}
        {step === 'hub' && (
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {/* TOP: Direct Text Story Option */}
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setStep('text');
              }}
              className="w-full h-32 rounded-2xl bg-gradient-to-br from-[#8B2CF5] via-[#D92B7A] to-[#FF6A45] p-4 flex flex-col items-center justify-center gap-2 shadow-lg hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-white text-[#18191A] flex items-center justify-center font-black text-lg shadow-md">
                Aa
              </div>
              <span className="font-bold text-[15px] text-white tracking-tight">
                {isBn ? 'টেক্সট (Text)' : 'Text'}
              </span>
            </button>

            {/* BOTTOM: Full Device Gallery Grid with Permission Grant */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-1.5 text-[15px] font-bold text-[#E4E6EB]">
                  <span>
                    {isBn ? 'গ্যালারি' : 'Gallery'}
                    {deviceGalleryItems.length > 0 ? ` (${deviceGalleryItems.length})` : ''}
                  </span>
                  {galleryPermissionGranted && deviceGalleryItems.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      {isBn ? 'পারমিশন চালু' : 'Synced'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRequestFullGalleryPermission}
                    disabled={isLoadingDevice}
                    className="px-2.5 py-1.5 rounded-lg bg-[#242526] hover:bg-[#3A3B3C] border border-[#3E4042] text-[12px] font-semibold text-[#4599FF] flex items-center gap-1.5 transition-colors cursor-pointer"
                    title={isBn ? 'গ্যালারি ফোল্ডার পারমিশন' : 'Grant Full Gallery Folder Access'}
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#4599FF]" />
                    <span>{isBn ? 'ফুল গ্যালারি' : 'Full Gallery'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fullGalleryInputRef.current?.click()}
                    disabled={isLoadingDevice}
                    className="px-3 py-1.5 rounded-lg bg-[#3A3B3C] hover:bg-[#4E4F50] text-[12px] font-semibold text-[#E4E6EB] flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {isLoadingDevice ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#4599FF]" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-[#4599FF]" />
                    )}
                    <span>{isBn ? 'সব ছবি যোগ' : 'Select All'}</span>
                  </button>
                </div>
              </div>

              {/* Saved Gallery Folder Permission Re-Activation Banner */}
              {pendingDirHandle && (
                <div className="rounded-xl bg-[#263951]/70 border border-[#4599FF]/50 p-3 flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white">
                      {isBn
                        ? 'গ্যালারির সব ছবি ও ভিডিও একসাথে দেখুন'
                        : 'Show All Device Gallery Photos & Videos'}
                    </p>
                    <p className="text-[11px] text-[#B0B3B8]">
                      {isBn
                        ? 'পারমিশন অ্যালাউ করলেই পুরো গ্যালারি গ্রিড আকারে চলে আসবে'
                        : 'Tap Allow to load your entire gallery directly in the grid below'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRequestFullGalleryPermission}
                    className="px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    {isBn ? 'Allow করুন' : 'Allow'}
                  </button>
                </div>
              )}

              {deviceGalleryItems.length === 0 ? (
                /* Permission Prompt Card before device gallery is unlocked */
                <div className="space-y-2.5">
                  <div className="rounded-2xl bg-[#242526] border border-[#4599FF]/50 p-4 text-center space-y-3">
                    <div className="w-12 h-12 mx-auto rounded-full bg-[#1877F2]/20 text-[#4599FF] flex items-center justify-center">
                      {isLoadingDevice ? (
                        <RefreshCw className="w-6 h-6 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-6 h-6" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#E4E6EB]">
                        {isBn
                          ? 'ডিভাইস গ্যালারির পারমিশন দিন'
                          : 'Allow Full Device Gallery Access'}
                      </p>
                      <p className="text-xs text-[#B0B3B8] leading-relaxed">
                        {isBn
                          ? 'পারমিশন দিলেই আপনার ফোন বা কম্পিউটারের গ্যালারির সব ছবি ও ভিডিও নিচে একসাথে গ্রিড আকারে দেখাবে।'
                          : 'Grant gallery access once to view all your device photos & videos in a full thumbnail grid below.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleRequestFullGalleryPermission}
                        disabled={isLoadingDevice}
                        className="px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold shadow-md cursor-pointer transition-colors"
                      >
                        {isBn ? 'গ্যালারি পারমিশন দিন (Allow Gallery)' : 'Allow Gallery Access'}
                      </button>
                      <button
                        type="button"
                        onClick={() => fullGalleryInputRef.current?.click()}
                        disabled={isLoadingDevice}
                        className="px-3.5 py-2 rounded-xl bg-[#3A3B3C] hover:bg-[#4E4F50] text-[#E4E6EB] text-xs font-semibold cursor-pointer transition-colors"
                      >
                        {isBn ? 'গ্যালারি থেকে সব সিলেক্ট করুন' : 'Pick Multiple Photos/Videos'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      disabled={isLoadingDevice}
                      className="aspect-[9/16] rounded-xl bg-[#242526] hover:bg-[#3A3B3C] border border-[#3E4042] flex flex-col items-center justify-center gap-2 p-2 text-center transition-colors cursor-pointer group"
                    >
                      <div className="w-11 h-11 rounded-full bg-[#3A3B3C] text-[#E4E6EB] flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Camera className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-[#E4E6EB] leading-tight">
                        {isBn ? 'ক্যামেরা' : 'Camera'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRequestFullGalleryPermission}
                      disabled={isLoadingDevice}
                      className="aspect-[9/16] rounded-xl bg-[#242526] hover:bg-[#3A3B3C] border border-[#3E4042] flex flex-col items-center justify-center gap-2 p-2 text-center transition-colors cursor-pointer group"
                    >
                      <div className="w-11 h-11 rounded-full bg-[#263951] text-[#4599FF] flex items-center justify-center group-hover:scale-105 transition-transform">
                        <FolderOpen className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-[#E4E6EB] leading-tight">
                        {isBn ? 'গ্যালারি ফোল্ডার' : 'Gallery Folder'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      disabled={isLoadingDevice}
                      className="aspect-[9/16] rounded-xl bg-[#242526] hover:bg-[#3A3B3C] border border-[#3E4042] flex flex-col items-center justify-center gap-2 p-2 text-center transition-colors cursor-pointer group"
                    >
                      <div className="w-11 h-11 rounded-full bg-[#263951] text-[#4599FF] flex items-center justify-center group-hover:scale-105 transition-transform">
                        <ImageIcon className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-[#E4E6EB] leading-tight">
                        {isBn ? 'সিঙ্গেল ছবি/ভিডিও' : 'Quick Pick'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                /* 3-Column Full Device Gallery Grid — displays all device photos & videos just like web gallery */
                <div className="grid grid-cols-3 gap-1.5">
                  {/* Tile 1: Camera */}
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isLoadingDevice}
                    className="aspect-[9/16] rounded-xl bg-[#242526] hover:bg-[#3A3B3C] border border-[#3E4042] flex flex-col items-center justify-center gap-2 p-2 text-center transition-colors cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-full bg-[#3A3B3C] text-[#E4E6EB] flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Camera className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-bold text-[#E4E6EB] leading-tight">
                      {isBn ? 'ক্যামেরা' : 'Camera'}
                    </span>
                  </button>

                  {/* Real Device Media Thumbnails Grid */}
                  {deviceGalleryItems.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => {
                        setSelectedMedia(item);
                        setStep('preview');
                      }}
                      className="aspect-[9/16] rounded-xl overflow-hidden bg-[#242526] relative group cursor-pointer border border-[#3E4042]/60"
                    >
                      {item.isVideo ? (
                        <>
                          <video
                            src={item.previewUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                          <div className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center">
                            <Film className="w-3.5 h-3.5" />
                          </div>
                        </>
                      ) : (
                        <img
                          src={item.previewUrl}
                          alt={item.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      )}

                      <button
                        type="button"
                        onClick={(e) => handleRemoveDeviceItem(e, item)}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 hover:bg-black/85 text-white/90 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        aria-label="Remove from grid"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* VIEW 2: TEXT STORY COMPOSER                                      */}
        {/* ================================================================ */}
        {step === 'text' && (
          <form
            onSubmit={handlePublishTextStory}
            className="flex-1 flex flex-col p-3.5 gap-3 overflow-y-auto"
          >
            <div
              className={`flex-1 min-h-[320px] rounded-2xl bg-gradient-to-br ${selectedGradient} p-6 flex flex-col items-center justify-center text-center relative shadow-xl`}
            >
              <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover ring-2 ring-white"
                />
                <span className="text-white text-xs font-bold drop-shadow-sm">
                  {currentUser.name}
                </span>
              </div>

              <textarea
                rows={4}
                autoFocus
                value={storyText}
                onChange={(e) => setStoryText(e.target.value)}
                placeholder={isBn ? 'এখানে লিখুন...' : 'Start typing...'}
                className="w-full bg-transparent border-none outline-hidden text-white font-black text-xl sm:text-2xl text-center placeholder-white/70 resize-none drop-shadow-md"
              />
            </div>

            {/* Background Gradient Selector */}
            <div className="flex items-center justify-center gap-2.5 py-1">
              {STORY_GRADIENTS.map((grad) => (
                <button
                  key={grad}
                  type="button"
                  onClick={() => setSelectedGradient(grad)}
                  className={`w-8 h-8 rounded-full bg-gradient-to-br ${grad} cursor-pointer transition-transform ${
                    selectedGradient === grad
                      ? 'scale-115 ring-2 ring-white'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={!storyText.trim()}
              className="w-full py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:bg-[#3A3B3C] disabled:text-[#8A8D91] text-white font-bold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{isBn ? 'স্টোরিতে শেয়ার করুন' : 'Share to story'}</span>
            </button>
          </form>
        )}

        {/* ================================================================ */}
        {/* VIEW 3: DEVICE GALLERY PHOTO / VIDEO STORY PREVIEW               */}
        {/* ================================================================ */}
        {step === 'preview' && selectedMedia && (
          <form
            onSubmit={handlePublishMediaStory}
            className="flex-1 flex flex-col p-3.5 gap-3 overflow-y-auto"
          >
            <div className="flex-1 min-h-[320px] rounded-2xl overflow-hidden bg-black relative flex items-center justify-center border border-[#3E4042]">
              {selectedMedia.isVideo ? (
                <video
                  src={selectedMedia.previewUrl}
                  controls
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="w-full h-full object-contain max-h-[420px]"
                />
              ) : (
                <img
                  src={selectedMedia.previewUrl}
                  alt={selectedMedia.name}
                  className="w-full h-full object-cover max-h-[420px]"
                />
              )}

              <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover ring-2 ring-[#1877F2]"
                />
                <span className="text-white text-xs font-bold drop-shadow-md">
                  {currentUser.name}
                </span>
              </div>

              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                disabled={isSharing}
                className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-black/70 hover:bg-black/85 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{isBn ? 'পরিবর্তন' : 'Change'}</span>
              </button>
            </div>

            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={isBn ? 'ক্যাপশন যোগ করুন (ঐচ্ছিক)...' : 'Add a caption (optional)...'}
              className="w-full bg-[#242526] border border-[#3E4042] focus:border-[#1877F2] rounded-xl px-3.5 py-2.5 text-sm text-[#E4E6EB] placeholder-[#B0B3B8] outline-hidden"
            />

            <button
              type="submit"
              disabled={isSharing}
              className="w-full py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:bg-[#3A3B3C] disabled:text-[#8A8D91] text-white font-bold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {isSharing ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {isSharing
                  ? isBn
                    ? 'শেয়ার হচ্ছে...'
                    : 'Sharing...'
                  : isBn
                  ? 'স্টোরিতে শেয়ার করুন'
                  : 'Share to story'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
