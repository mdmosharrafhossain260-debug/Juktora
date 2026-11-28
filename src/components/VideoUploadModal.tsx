import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Upload,
  AlertCircle,
  Globe,
  Users,
  Lock,
  Film,
  RefreshCw,
} from 'lucide-react';
import { User } from '../types';
import { db, checkContentModeration } from '../services/db';
import { FacebookReelsIcon, FacebookWatchIcon } from './FacebookIcons';
import { VerifiedBadge } from './VerifiedBadge';
import { extractExternalUrls } from '../utils/externalLinkGuard';
import { ExternalLinkPaymentModal } from './ExternalLinkPaymentModal';

interface VideoUploadModalProps {
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
  initialType?: 'small_video' | 'video_long';
  initialFile?: File | null;
  onConsumedInitialFile?: () => void;
  onSuccess?: (publishedFormat: 'reel' | 'watch') => void;
}

export const VideoUploadModal: React.FC<VideoUploadModalProps> = ({
  currentUser,
  isOpen,
  onClose,
  initialType = 'video_long',
  initialFile = null,
  onConsumedInitialFile,
  onSuccess,
}) => {
  const [videoType, setVideoType] = useState<'small_video' | 'video_long'>(initialType);
  const [videoUrl, setVideoUrl] = useState('');
  const [detectedDuration, setDetectedDuration] = useState('00:30');
  const [detectedMetaSummary, setDetectedMetaSummary] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Entertainment');
  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'only_me'>('public');
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingExternalUrls, setPendingExternalUrls] = useState<string[] | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoPlayerRef = useRef<HTMLVideoElement>(null);

  const lang = db.getLanguage();
  const isBn = lang === 'bn';

  const processSelectedVideoFile = async (file: File) => {
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|mkv|ogg)$/i.test(file.name)) {
      setErrorMsg(
        isBn
          ? 'অনুগ্রহ করে সঠিক ভিডিও ফাইল নির্বাচন করুন (MP4, WebM, MOV)।'
          : 'Please select a valid video file (MP4, WebM, MOV).'
      );
      return;
    }

    setIsUploading(true);
    setErrorMsg('');

    try {
      const [permanentUrl, meta] = await Promise.all([
        db.uploadMediaFile(file, file.name),
        db.probeVideoMetadata(file),
      ]);
      setVideoUrl(permanentUrl);
      setDetectedDuration(meta.durationFormatted);

      const matchedType: 'small_video' | 'video_long' =
        meta.autoFormat === 'reel' ? 'small_video' : 'video_long';
      setVideoType(matchedType);

      const sizeMb = Math.max(0.1, Math.round((meta.sizeBytes / (1024 * 1024)) * 10) / 10);
      const resLabel = meta.width && meta.height ? `${meta.width}×${meta.height}` : '';
      const parts = [
        meta.durationFormatted,
        resLabel,
        `${sizeMb} MB`,
      ].filter(Boolean);
      setDetectedMetaSummary(parts.join(' · '));

      setTitle((prev) =>
        prev.trim() ? prev : file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ')
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isBn
          ? 'ভিডিও আপলোড করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।'
          : 'Failed to upload video file. Please try again.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setVideoType(initialType);
      setErrorMsg('');
    }
  }, [isOpen, initialType]);

  useEffect(() => {
    if (isOpen && initialFile) {
      void processSelectedVideoFile(initialFile);
      onConsumedInitialFile?.();
    }
  }, [isOpen, initialFile]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processSelectedVideoFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processSelectedVideoFile(file);
    }
  };

  const publishVideoNow = (permitToken?: string) => {
    setErrorMsg('');

    if (!videoUrl) {
      setErrorMsg(
        isBn
          ? 'পাবলিশ করার আগে আপনার ডিভাইস থেকে একটি ভিডিও সিলেক্ট করুন।'
          : 'Please add a video from your device before publishing.'
      );
      return;
    }

    const textToCheck = `${title} ${description}`;
    const check = checkContentModeration(textToCheck);
    if (!check.isClean) {
      setErrorMsg(check.reason || 'Content violates community guidelines.');
      return;
    }

    const cleanTitle = title.trim() || (isBn ? 'নতুন ভিডিও' : 'Untitled Video');
    const cleanDesc = description.trim();
    const searchableContent = cleanDesc ? `${cleanTitle}\n${cleanDesc}` : cleanTitle;
    const extUrls = extractExternalUrls(searchableContent);
    if (extUrls.length > 0 && !permitToken) {
      setPendingExternalUrls(extUrls);
      return;
    }

    const finalFormat: 'reel' | 'watch' = videoType === 'small_video' ? 'reel' : 'watch';

    db.createPost({
      content: searchableContent,
      videoTitle: cleanTitle,
      videoDescription: cleanDesc,
      videoCategory: category,
      videoFormat: finalFormat,
      mediaUrl: videoUrl,
      mediaType: 'video',
      mediaDuration: detectedDuration,
      privacy,
      ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
    });

    setVideoUrl('');
    setTitle('');
    setDescription('');
    setDetectedDuration('00:30');
    setDetectedMetaSummary('');
    setPendingExternalUrls(null);
    onSuccess?.(finalFormat);
    onClose();
  };

  const handlePostVideo = (e: React.FormEvent) => {
    e.preventDefault();
    publishVideoNow();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4 select-none animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#242526] rounded-2xl w-full max-w-xl shadow-[0_12px_28px_0_rgba(0,0,0,0.6)] border border-[#3E4042] overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="relative px-4 py-3.5 border-b border-[#3E4042] flex items-center justify-center">
          <h3 className="font-bold text-[19px] text-[#E4E6EB] text-center">
            {isBn ? 'ভিডিও পোস্ট করুন' : 'Upload Video'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3.5 w-9 h-9 rounded-full bg-[#3A3B3C] hover:bg-[#4E4F50] text-[#B0B3B8] hover:text-[#E4E6EB] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handlePostVideo} className="p-4 space-y-3.5 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 bg-red-950/60 border border-red-800 text-red-200 text-xs rounded-xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Author & Audience + Automatic Format Match Indicator */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover bg-[#3A3B3C] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[#E4E6EB] truncate flex items-center gap-1">
                  <span className="truncate">{currentUser.name}</span>
                  {currentUser.isVerified && (
                    <VerifiedBadge type={currentUser.verifiedBadgeType || 'blue'} size="sm" />
                  )}
                </p>

                <div className="mt-0.5 inline-flex items-center gap-1 bg-[#3A3B3C] hover:bg-[#4E4F50] rounded-md px-2 py-0.5 text-[12px] font-semibold text-[#E4E6EB]">
                  {privacy === 'public' ? (
                    <Globe className="w-3 h-3 text-[#E4E6EB]" />
                  ) : privacy === 'friends' ? (
                    <Users className="w-3 h-3 text-[#E4E6EB]" />
                  ) : (
                    <Lock className="w-3 h-3 text-[#E4E6EB]" />
                  )}
                  <select
                    value={privacy}
                    onChange={(e) =>
                      setPrivacy(e.target.value as 'public' | 'friends' | 'only_me')
                    }
                    className="bg-transparent text-[12px] font-semibold text-[#E4E6EB] outline-hidden cursor-pointer"
                  >
                    <option value="public" className="bg-[#242526]">
                      {isBn ? 'পাবলিক' : 'Public'}
                    </option>
                    <option value="friends" className="bg-[#242526]">
                      {isBn ? 'ফ্রেন্ডস' : 'Friends'}
                    </option>
                    <option value="only_me" className="bg-[#242526]">
                      {isBn ? 'শুধু আমি' : 'Only me'}
                    </option>
                  </select>
                </div>
              </div>
            </div>

            {/* Clean Unboxed Auto-Matched Format Info */}
            {(videoUrl || isUploading) && (
              <div className="text-right text-xs text-[#B0B3B8]">
                <div className="flex items-center justify-end gap-1.5 font-semibold text-[#4599FF]">
                  {videoType === 'small_video' ? (
                    <>
                      <FacebookReelsIcon className="w-3.5 h-3.5" active />
                      <span>
                        {isBn ? 'অটো সিলেক্ট: Small Video (Reels)' : 'Auto: Small Video (Reels)'}
                      </span>
                    </>
                  ) : (
                    <>
                      <FacebookWatchIcon className="w-3.5 h-3.5" active />
                      <span>
                        {isBn ? 'অটো সিলেক্ট: Long Video (Watch)' : 'Auto: Long Video (Watch)'}
                      </span>
                    </>
                  )}
                </div>
                {detectedMetaSummary && (
                  <p className="text-[11px] text-[#B0B3B8] mt-0.5 tabular-nums">
                    {detectedMetaSummary}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Video Title & Description */}
          <div className="space-y-2.5">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isBn ? 'ভিডিওর টাইটেল লিখুন...' : 'Video title...'}
              className="w-full bg-[#3A3B3C]/65 focus:bg-[#3A3B3C] border border-[#3E4042] focus:border-[#1877F2] rounded-xl px-3.5 py-2.5 text-[15px] font-semibold text-[#E4E6EB] placeholder-[#B0B3B8] outline-hidden transition-colors"
            />

            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isBn
                  ? 'ভিডিও সম্পর্কে ডেসক্রিপশন লিখুন...'
                  : 'Describe your video...'
              }
              className="w-full bg-transparent border border-[#3E4042] focus:border-[#1877F2] rounded-xl px-3.5 py-2.5 text-[14px] text-[#E4E6EB] placeholder-[#B0B3B8] outline-hidden resize-none transition-colors"
            />
          </div>

          {/* Video Gallery Picker / Preview Box */}
          <div className="rounded-xl border border-[#3E4042] p-2 bg-[#18191A]">
            {videoUrl ? (
              <div className="relative rounded-lg overflow-hidden bg-black aspect-video flex items-center justify-center">
                <video
                  ref={videoPlayerRef}
                  src={videoUrl}
                  controls
                  playsInline
                  className="w-full h-full object-contain max-h-[280px]"
                />
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-[#242526]/90 hover:bg-[#3A3B3C] text-[#E4E6EB] text-xs font-semibold flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{isBn ? 'অন্য ভিডিও নিন' : 'Change video'}</span>
                  </button>
                  {detectedDuration && (
                    <span className="px-2 py-1 rounded-md bg-black/75 text-white text-[11px] font-semibold tabular-nums">
                      {detectedDuration}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVideoUrl('');
                    setDetectedMetaSummary('');
                  }}
                  title={isBn ? 'ভিডিও সরান' : 'Remove video'}
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-[#242526]/90 hover:bg-[#3A3B3C] text-[#E4E6EB] flex items-center justify-center shadow-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => !isUploading && fileInputRef.current?.click()}
                className={`rounded-lg py-9 px-4 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                  isDragging
                    ? 'bg-[#263951]/60 border-2 border-dashed border-[#2E89FF]'
                    : 'bg-[#242526] hover:bg-[#3A3B3C]/65'
                }`}
              >
                <div className="w-11 h-11 rounded-full bg-[#3A3B3C] text-[#E4E6EB] flex items-center justify-center mb-2.5">
                  {isUploading ? (
                    <RefreshCw className="w-5 h-5 animate-spin text-[#2E89FF]" />
                  ) : (
                    <Upload className="w-5 h-5" />
                  )}
                </div>
                <p className="font-semibold text-[16px] text-[#E4E6EB]">
                  {isUploading
                    ? isBn
                      ? 'ভিডিও আপলোড ও ডিউরেশন/সাইজ মিলানো হচ্ছে...'
                      : 'Uploading & analyzing duration and size...'
                    : isBn
                    ? 'গ্যালারি থেকে ভিডিও সিলেক্ট করুন'
                    : 'Select Video from Gallery'}
                </p>
                <p className="text-[12px] text-[#B0B3B8] mt-0.5">
                  {isBn
                    ? 'ভিডিওর ডিউরেশন ও সাইজ অনুযায়ী ওয়েবসাইট নিজেই Small Video বা Watch Video মিলিয়ে নেবে'
                    : 'Automatically matched to Small Video or Watch based on duration & size'}
                </p>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={handleFileUpload}
            />
          </div>

          {/* Category Row */}
          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-[#3E4042] bg-[#242526]">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#E4E6EB]">
              <Film className="w-4 h-4 text-[#2E89FF]" />
              <span>{isBn ? 'ভিডিও ক্যাটাগরি' : 'Video category'}</span>
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="bg-[#3A3B3C] rounded-lg px-3 py-1.5 text-xs font-semibold text-[#E4E6EB] outline-hidden cursor-pointer"
            >
              <option value="Entertainment">Entertainment</option>
              <option value="Tech & Coding">Tech &amp; Coding</option>
              <option value="Travel & Nature">Travel &amp; Nature</option>
              <option value="Education">Education</option>
              <option value="News & Trends">News &amp; Trends</option>
              <option value="Gaming">Gaming</option>
              <option value="Music">Music</option>
              <option value="Sports">Sports</option>
            </select>
          </div>

          {/* Publish Button */}
          <button
            type="submit"
            disabled={!videoUrl || isUploading}
            className="w-full py-2.5 bg-[#1877F2] hover:bg-[#166FE5] disabled:bg-[#3A3B3C] disabled:text-[#7A7D82] text-white font-semibold text-[15px] rounded-lg transition-colors cursor-pointer"
          >
            {isUploading
              ? isBn
                ? 'আপলোড হচ্ছে...'
                : 'Uploading...'
              : isBn
              ? 'পোস্ট করুন'
              : 'Post'}
          </button>
        </form>
      </div>

      {pendingExternalUrls && (
        <ExternalLinkPaymentModal
          externalUrls={pendingExternalUrls}
          onClose={() => setPendingExternalUrls(null)}
          onPaid={(permitToken) => {
            setPendingExternalUrls(null);
            publishVideoNow(permitToken);
          }}
        />
      )}
    </div>
  );
};
