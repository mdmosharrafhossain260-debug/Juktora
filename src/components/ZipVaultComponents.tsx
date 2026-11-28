import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  Film,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Pin,
  Plus,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { ZipAttachmentMeta } from '../types';
import { db, checkContentModeration } from '../services/db';
import {
  ExtractedProtectedFile,
  createPasswordProtectedZip,
  extractPasswordProtectedZip,
  formatByteSize,
} from '../utils/zipVault';
import { getCachedBlobUrl } from '../services/offlineMediaCache';
import { assertSafeFilesForSharing } from '../utils/mediaSafetyGuard';

export const NewGroupChatIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M4 5.5C4 4.11929 5.11929 3 6.5 3H17.5C18.8807 3 20 4.11929 20 5.5V13.5C20 14.8807 18.8807 16 17.5 16H10.2L6.35 19.1C5.72 19.61 4.8 19.16 4.8 18.35V16H6.5C5.11929 16 4 14.8807 4 13.5V5.5Z"
      className="fill-[#1877F2]/20 stroke-current"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <circle cx="9.25" cy="8.25" r="1.85" className="fill-current" />
    <path
      d="M6.4 13.2C6.4 11.75 7.68 10.75 9.25 10.75C10.82 10.75 12.1 11.75 12.1 13.2"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
    />
    <circle cx="14.2" cy="8.6" r="1.5" className="fill-current opacity-85" />
    <path
      d="M12.3 13C12.55 11.95 13.42 11.25 14.55 11.25C15.55 11.25 16.38 11.8 16.72 12.65"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
    />
    <circle cx="18.5" cy="17.5" r="4.2" className="fill-[#1877F2]" />
    <path
      d="M18.5 15.5V19.5M16.5 17.5H20.5"
      stroke="#FFFFFF"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

interface ZipPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAttach: (attachment: ZipAttachmentMeta, captionNote?: string) => void;
  isBn?: boolean;
  contextLabel?: 'chat' | 'post';
}

export const ZipPinModal: React.FC<ZipPinModalProps> = ({
  isOpen,
  onClose,
  onAttach,
  isBn = false,
  contextLabel = 'chat',
}) => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [archiveLabel, setArchiveLabel] = useState('');
  const [noteText, setNoteText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedFiles([]);
      setPassword('');
      setShowPassword(false);
      setArchiveLabel('');
      setNoteText('');
      setIsProcessing(false);
      setProgress(0);
      setErrorMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const totalOriginalBytes = selectedFiles.reduce((acc, f) => acc + (f.size || 0), 0);

  const handlePickFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (list.length === 0) return;
    setSelectedFiles((prev) => [...prev, ...list]);
    setErrorMsg('');
  };

  const removeFileAt = (idx: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreateAndAttach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0) {
      setErrorMsg(
        isBn
          ? 'অন্তত একটি ছবি, ভিডিও বা ফাইল নির্বাচন করুন।'
          : 'Please select at least one photo, video, or large file.'
      );
      return;
    }
    if (password.trim().length < 2) {
      setErrorMsg(
        isBn
          ? 'জিপ ফাইল লক করার জন্য একটি পাসওয়ার্ড বা পিন (PIN) দিন।'
          : 'Please set a password or PIN (at least 2 characters) to protect the ZIP file.'
      );
      return;
    }

    const captionCheck = checkContentModeration(`${archiveLabel} ${noteText}`);
    if (!captionCheck.isClean) {
      setErrorMsg(
        captionCheck.reason ||
          (isBn
            ? '১৮+ বা নিষিদ্ধ কন্টেন্ট জিপ ফাইলের সাথে পাঠানো যাবে না।'
            : '18+ or prohibited content cannot be sent with a ZIP file.')
      );
      return;
    }

    setErrorMsg('');
    setIsProcessing(true);
    setProgress(6);

    try {
      // Strictly scan every file (and any nested .zip archive) for 18+ / explicit media BEFORE AES-256 encryption
      await assertSafeFilesForSharing(selectedFiles, isBn, true);
      setProgress(22);

      const created = await createPasswordProtectedZip(
        selectedFiles,
        password.trim(),
        archiveLabel,
        (pct) => setProgress(Math.min(88, Math.max(24, 22 + Math.round(pct * 0.66))))
      );
      setProgress(92);
      const uploadedUrl = await db.uploadMediaFile(created.zipBlob, created.fileName, {
        skipSafetyScan: true,
      });
      setProgress(100);

      const meta: ZipAttachmentMeta = {
        url: uploadedUrl,
        fileName: created.fileName,
        originalBytes: created.originalBytes,
        compressedBytes: created.compressedBytes,
        fileCount: created.fileCount,
        isPasswordProtected: true,
        entries: created.entries.slice(0, 25),
      };

      onAttach(meta, noteText.trim() || undefined);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isBn
          ? 'জিপ ফাইল তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।'
          : 'Failed to create encrypted ZIP file. Please try again.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      onClick={() => {
        if (!isProcessing) onClose();
      }}
      className="fixed inset-0 z-[95] bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#242526] border border-[#3E4042] rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-4 py-3.5 border-b border-[#3E4042] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#1877F2]/20 text-[#4599FF] flex items-center justify-center">
              <Pin className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-[15px] font-bold text-[#E4E6EB]">
                {isBn ? 'পিন ও পাসওয়ার্ড জিপ ফাইল পাঠান' : 'Pin Protected Original .ZIP File'}
              </h3>
              <p className="text-[11px] text-[#B0B3B8]">
                {isBn
                  ? 'মেগাবাইট কমিয়ে পাসওয়ার্ড লক জিপ পাঠান — আনজিপ করলে ১০০% আসল রেজোলিউশন পাবেন'
                  : 'Compress MB with AES-256 PIN lock — 100% original resolution restored on unzip'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="w-8 h-8 rounded-full bg-[#3A3B3C] hover:bg-[#4E4F50] text-[#E4E6EB] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCreateAndAttach} className="p-4 space-y-4 overflow-y-auto">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.zip,.rar,.apk,.txt,*/*"
            onChange={handlePickFiles}
            className="hidden"
          />

          <div className="rounded-xl border border-dashed border-[#4599FF]/50 bg-[#18191A] p-4 text-center">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs sm:text-sm font-bold shadow-md cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>
                {isBn
                  ? 'বড় ছবি, ভিডিও বা ফাইল যোগ করুন (Original Quality)'
                  : 'Select Large Photos, Videos or Files'}
              </span>
            </button>
            <p className="text-[11px] text-[#B0B3B8] mt-2">
              {isBn
                ? 'কোনো কোয়ালিটি নষ্ট হবে না। আনজিপ করলেই হুবহু আসল ফাইল পাওয়া যাবে।'
                : 'Zero quality loss. Exact byte-for-byte original photo/video restored after password unzip.'}
            </p>
          </div>

          {selectedFiles.length > 0 && (
            <div className="bg-[#18191A] rounded-xl border border-[#3E4042] p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#E4E6EB]">
                <span>
                  {isBn
                    ? `নির্বাচিত ফাইল (${selectedFiles.length}টি)`
                    : `Selected Files (${selectedFiles.length})`}
                </span>
                <span className="text-[#4599FF]">{formatByteSize(totalOriginalBytes)}</span>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {selectedFiles.map((file, idx) => {
                  const isVid = file.type.startsWith('video/');
                  const isImg = file.type.startsWith('image/');
                  return (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between gap-2 bg-[#242526] px-2.5 py-1.5 rounded-lg border border-[#3E4042]/70"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isVid ? (
                          <Film className="w-4 h-4 text-rose-400 shrink-0" />
                        ) : isImg ? (
                          <ImageIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-amber-400 shrink-0" />
                        )}
                        <span className="text-xs text-[#E4E6EB] truncate">{file.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-[#B0B3B8]">{formatByteSize(file.size)}</span>
                        <button
                          type="button"
                          onClick={() => removeFileAt(idx)}
                          disabled={isProcessing}
                          className="text-slate-400 hover:text-rose-400 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#E4E6EB] mb-1 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>{isBn ? 'জিপ পাসওয়ার্ড / পিন *' : 'ZIP Password / PIN *'}</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isBn ? 'যেমন: 2580 বা গোপন কোড' : 'Set PIN or password'}
                  disabled={isProcessing}
                  className="w-full bg-[#18191A] border border-[#3E4042] rounded-xl pl-3 pr-9 py-2 text-xs text-white outline-hidden focus:border-[#1877F2]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-2 text-[#B0B3B8] hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#E4E6EB] mb-1 flex items-center gap-1.5">
                <Archive className="w-3.5 h-3.5 text-[#4599FF]" />
                <span>{isBn ? 'জিপ ফাইলের নাম (ঐচ্ছিক)' : 'ZIP File Name (Optional)'}</span>
              </label>
              <input
                type="text"
                value={archiveLabel}
                onChange={(e) => setArchiveLabel(e.target.value)}
                placeholder={isBn ? 'যেমন: Original_Photos' : 'e.g. Original_Media_Pack'}
                disabled={isProcessing}
                className="w-full bg-[#18191A] border border-[#3E4042] rounded-xl px-3 py-2 text-xs text-white outline-hidden focus:border-[#1877F2]"
              />
            </div>
          </div>

          {contextLabel === 'chat' && (
            <div>
              <label className="block text-xs font-bold text-[#E4E6EB] mb-1">
                {isBn ? 'বার্তা (ঐচ্ছিক)' : 'Message Caption (Optional)'}
              </label>
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={
                  isBn
                    ? 'ফাইলের সাথে কিছু লিখতে চাইলে লিখুন...'
                    : 'Write an optional note with this ZIP...'
                }
                disabled={isProcessing}
                className="w-full bg-[#18191A] border border-[#3E4042] rounded-xl px-3 py-2 text-xs text-white outline-hidden focus:border-[#1877F2]"
              />
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-300 font-medium">
              {errorMsg}
            </div>
          )}

          {isProcessing && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#E4E6EB] font-semibold">
                <span>
                  {progress < 22
                    ? isBn
                      ? 'নিরাপত্তা ও ১৮+ কন্টেন্ট যাচাই করা হচ্ছে...'
                      : 'Running safety & 18+ protection check...'
                    : isBn
                    ? 'AES-256 পাসওয়ার্ড লক ও মেগাবাইট কম্প্রেস হচ্ছে...'
                    : 'Compressing & encrypting with AES-256...'}
                </span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#18191A] overflow-hidden">
                <div
                  className="h-full bg-[#1877F2] transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#3E4042]">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="px-4 py-2 rounded-xl bg-[#3A3B3C] hover:bg-[#4E4F50] text-xs font-bold text-[#E4E6EB] cursor-pointer"
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isProcessing || selectedFiles.length === 0}
              className="px-5 py-2 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {isProcessing
                  ? isBn
                    ? 'প্রস্তুত হচ্ছে...'
                    : 'Packing ZIP...'
                  : contextLabel === 'post'
                  ? isBn
                    ? 'পোস্টে পিন জিপ যুক্ত করুন'
                    : 'Pin Protected ZIP to Post'
                  : isBn
                  ? 'জিপ ফাইল পাঠান'
                  : 'Send Protected ZIP'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ZipAttachmentCardProps {
  attachment: ZipAttachmentMeta;
  isBn?: boolean;
  compact?: boolean;
  canDownload?: boolean;
}

export const ZipAttachmentCard: React.FC<ZipAttachmentCardProps> = ({
  attachment,
  isBn = false,
  compact = false,
  canDownload = false,
}) => {
  const [showUnzipPrompt, setShowUnzipPrompt] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState(0);
  const [extractError, setExtractError] = useState('');
  const [extractedFiles, setExtractedFiles] = useState<ExtractedProtectedFile[]>([]);

  useEffect(() => {
    return () => {
      extractedFiles.forEach((f) => {
        try {
          URL.revokeObjectURL(f.objectUrl);
        } catch {}
      });
    };
  }, [extractedFiles]);

  const savedBytes = Math.max(0, (attachment.originalBytes || 0) - (attachment.compressedBytes || 0));
  const savedPct =
    attachment.originalBytes > 0 && savedBytes > 0
      ? Math.min(95, Math.max(1, Math.round((savedBytes / attachment.originalBytes) * 100)))
      : 0;

  const handleDownloadRawZip = async () => {
    if (!canDownload) return;
    try {
      const offlineBlobUrl = await getCachedBlobUrl(attachment.url);
      const href = offlineBlobUrl || attachment.url;
      const a = document.createElement('a');
      a.href = href;
      a.download = attachment.fileName || 'juktora_protected.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      const a = document.createElement('a');
      a.href = attachment.url;
      a.download = attachment.fileName || 'juktora_protected.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const handleExtractOriginal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) {
      setExtractError(isBn ? 'পাসওয়ার্ড বা পিন লিখুন।' : 'Please enter the ZIP password / PIN.');
      return;
    }
    setExtractError('');
    setIsExtracting(true);
    setExtractProgress(10);

    try {
      const unlocked = await extractPasswordProtectedZip(
        attachment.url,
        passwordInput.trim(),
        (pct) => setExtractProgress(pct)
      );
      setExtractedFiles(unlocked);
      setShowUnzipPrompt(false);
    } catch (err) {
      if (err instanceof Error && err.message === 'INVALID_PASSWORD') {
        setExtractError(
          isBn
            ? 'পাসওয়ার্ড বা পিন সঠিক নয়! সঠিক পাসওয়ার্ড দিয়ে আবার চেষ্টা করুন।'
            : 'Incorrect password / PIN! Please enter the exact password to unlock.'
        );
      } else {
        setExtractError(
          isBn
            ? 'জিপ ফাইল আনলক করা যায়নি। পাসওয়ার্ড বা নেটওয়ার্ক পরীক্ষা করুন।'
            : 'Could not unlock ZIP archive. Check password and try again.'
        );
      }
    } finally {
      setIsExtracting(false);
    }
  };

  const triggerDownloadExtracted = (item: ExtractedProtectedFile) => {
    if (!canDownload) return;
    const a = document.createElement('a');
    a.href = item.objectUrl;
    a.download = item.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      className={`rounded-xl border border-[#3E4042] bg-[#18191A] text-[#E4E6EB] overflow-hidden ${
        compact ? 'p-2.5 text-xs' : 'p-3.5 text-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`${
              compact ? 'w-9 h-9' : 'w-11 h-11'
            } rounded-xl bg-[#1877F2]/20 border border-[#1877F2]/40 text-[#4599FF] flex items-center justify-center shrink-0`}
          >
            <FileArchive className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className={`font-bold text-white truncate ${compact ? 'text-xs' : 'text-[13px]'}`}>
                {attachment.fileName}
              </p>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                <ShieldCheck className="w-3 h-3" />
                AES-256 PIN
              </span>
            </div>
            <p className="text-[11px] text-[#B0B3B8] mt-0.5">
              {attachment.fileCount} {attachment.fileCount === 1 ? 'file' : 'files'} ·{' '}
              <span className="text-white font-semibold">
                {formatByteSize(attachment.compressedBytes)}
              </span>{' '}
              <span className="text-[#8A8D91]">
                ({isBn ? 'আসল সাইজ' : 'Original'} {formatByteSize(attachment.originalBytes)}
                {savedPct > 0 ? ` · -${savedPct}%` : ''})
              </span>
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mt-2.5">
        {canDownload ? (
          <button
            type="button"
            onClick={handleDownloadRawZip}
            className="flex-1 min-w-[115px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3A3B3C] hover:bg-[#4E4F50] text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isBn ? 'ZIP ডাউনলোড' : 'Download .ZIP'}</span>
          </button>
        ) : (
          <div
            className="flex-1 min-w-[115px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#242526] border border-[#3E4042] text-amber-300 text-[11px] font-bold"
            title={
              isBn
                ? 'প্রেরকের অনুমতি ছাড়া ডাউনলোড করা যাবে না'
                : 'Sender permission required to download'
            }
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {isBn ? 'ডাউনলোড বন্ধ' : 'Download Locked'}
            </span>
          </div>
        )}

        {extractedFiles.length === 0 && (
          <button
            type="button"
            onClick={() => {
              setShowUnzipPrompt((v) => !v);
              setExtractError('');
            }}
            className="flex-1 min-w-[135px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>{isBn ? 'পাসওয়ার্ড দিয়ে আনজিপ' : 'Password Unzip'}</span>
          </button>
        )}
      </div>

      {showUnzipPrompt && extractedFiles.length === 0 && (
        <form onSubmit={handleExtractOriginal} className="mt-2.5 pt-2.5 border-t border-[#3E4042] space-y-2">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <input
                type={showPass ? 'text' : 'password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder={isBn ? 'জিপ পাসওয়ার্ড / পিন দিন...' : 'Enter ZIP password / PIN...'}
                disabled={isExtracting}
                className="w-full bg-[#242526] border border-[#3E4042] rounded-lg pl-2.5 pr-8 py-1.5 text-xs text-white outline-hidden focus:border-[#1877F2]"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2 top-1.5 text-[#B0B3B8] hover:text-white cursor-pointer"
              >
                {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={isExtracting}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
            >
              {isExtracting ? `${extractProgress}%` : isBn ? 'আনলক' : 'Unlock'}
            </button>
          </div>
          {extractError && <p className="text-[11px] text-rose-400 font-medium">{extractError}</p>}
        </form>
      )}

      {extractedFiles.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-[#3E4042] space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-emerald-400 font-bold">
            <span className="flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {isBn
                ? '১০০% আসল রেজোলিউশন ফাইল আনলক হয়েছে!'
                : '100% Original Resolution Files Restored!'}
            </span>
          </div>
          <div className="space-y-2">
            {extractedFiles.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="rounded-lg bg-[#242526] border border-[#3E4042] p-2 space-y-2"
              >
                {item.isImage && (
                  <img
                    src={item.objectUrl}
                    alt={item.name}
                    draggable={false}
                    onContextMenu={(e) => {
                      if (!canDownload) e.preventDefault();
                    }}
                    className="w-full max-h-72 object-contain rounded-md bg-black select-none"
                  />
                )}
                {item.isVideo && (
                  <video
                    src={item.objectUrl}
                    controls
                    playsInline
                    controlsList={canDownload ? undefined : 'nodownload noremoteplayback'}
                    disablePictureInPicture={!canDownload}
                    onContextMenu={(e) => {
                      if (!canDownload) e.preventDefault();
                    }}
                    className="w-full max-h-72 rounded-md bg-black"
                  />
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{item.name}</p>
                    <p className="text-[10px] text-[#B0B3B8]">
                      {isBn ? 'অরিজিনাল কোয়ালিটি' : 'Original Quality'} · {formatByteSize(item.size)}
                    </p>
                  </div>
                  {canDownload ? (
                    <button
                      type="button"
                      onClick={() => triggerDownloadExtracted(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isBn ? 'সেভ করুন' : 'Save Original'}</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#18191A] border border-[#3E4042] text-amber-300 text-[10px] font-bold shrink-0">
                      <Lock className="w-3 h-3" />
                      <span>{isBn ? 'ডাউনলোড বন্ধ' : 'Locked'}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
