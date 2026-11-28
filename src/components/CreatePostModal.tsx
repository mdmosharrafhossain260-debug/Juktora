import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Image as ImageIcon,
  Video,
  Smile,
  MapPin,
  Users,
  Camera,
  AlertCircle,
  Check,
  Pin
} from 'lucide-react';
import { User, Group, ZipAttachmentMeta } from '../types';
import { db, checkContentModeration } from '../services/db';
import { ZipPinModal, ZipAttachmentCard } from './ZipVaultComponents';
import { extractExternalUrls } from '../utils/externalLinkGuard';
import { ExternalLinkPaymentModal } from './ExternalLinkPaymentModal';

interface CreatePostModalProps {
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
  groupId?: string;
  allGroups?: Group[];
  allUsers?: User[];
  initialMode?: 'text' | 'photo' | 'video';
  initialFile?: File | null;
  onConsumedInitialFile?: () => void;
  onOpenLive?: () => void;
  onOpenSmallVideo?: () => void;
}

const GRADIENT_OPTIONS = [
  '',
  'from-blue-600 via-indigo-600 to-purple-700',
  'from-rose-500 via-red-500 to-amber-500',
  'from-emerald-500 via-teal-600 to-cyan-700',
  'from-fuchsia-600 to-pink-500',
  'from-slate-900 to-slate-800',
];

const FEELINGS = [
  { emoji: '😊', label: 'happy' },
  { emoji: '🤩', label: 'excited' },
  { emoji: '😇', label: 'blessed' },
  { emoji: '❤️', label: 'loved' },
  { emoji: '☕', label: 'relaxing' },
  { emoji: '✈️', label: 'traveling' },
  { emoji: '🎉', label: 'celebrating' },
];

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  currentUser,
  isOpen,
  onClose,
  groupId,
  allGroups = [],
  allUsers = [],
  initialMode = 'text',
  initialFile = null,
  onConsumedInitialFile,
  onOpenLive,
  onOpenSmallVideo,
}) => {
  const [postMode, setPostMode] = useState<'text' | 'photo' | 'video' | 'reel'>(initialMode);
  const [content, setContent] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'only_me'>(
    () => db.getUserSettings().defaultPostPrivacy || 'public'
  );
  const [selectedGradient, setSelectedGradient] = useState('');
  const [selectedFeeling, setSelectedFeeling] = useState<string | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
  const [customLocationInput, setCustomLocationInput] = useState('');
  const [selectedTagUserIds, setSelectedTagUserIds] = useState<string[]>([]);
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [mediaDuration, setMediaDuration] = useState<string>('00:30');
  const [autoVideoFormat, setAutoVideoFormat] = useState<'reel' | 'watch'>('watch');
  const [videoTitle, setVideoTitle] = useState<string>('');
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [moderationError, setModerationError] = useState<string>('');

  const [showFeelingPicker, setShowFeelingPicker] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [showTagPicker, setShowTagPicker] = useState(false);
  const [tagSearchQuery, setTagSearchQuery] = useState('');
  const [zipAttachment, setZipAttachment] = useState<ZipAttachmentMeta | null>(null);
  const [isZipPinModalOpen, setIsZipPinModalOpen] = useState(false);
  const [pendingExternalUrls, setPendingExternalUrls] = useState<string[] | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadSelectedFile = async (file: File, forceVideo = false) => {
    const detectedVideo =
      forceVideo || file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|ogg)$/i.test(file.name);
    setIsUploadingMedia(true);
    setModerationError('');
    try {
      const [permanentUrl, videoMeta] = await Promise.all([
        db.uploadMediaFile(file, file.name),
        detectedVideo ? db.probeVideoMetadata(file) : Promise.resolve(null),
      ]);
      setMediaUrl(permanentUrl);
      setMediaType(detectedVideo ? 'video' : 'image');
      setPostMode(detectedVideo ? 'video' : 'photo');
      if (detectedVideo && videoMeta) {
        setMediaDuration(videoMeta.durationFormatted);
        setAutoVideoFormat(videoMeta.autoFormat);
      }
      if (detectedVideo) {
        setVideoTitle((prev) =>
          prev.trim() ? prev : file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ')
        );
      }
      setSelectedGradient('');
    } catch (err) {
      setModerationError(
        err instanceof Error ? err.message : 'Failed to upload media file. Please try again.'
      );
    } finally {
      setIsUploadingMedia(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setPostMode(initialMode);
      setPrivacy(db.getUserSettings().defaultPostPrivacy || 'public');
      setModerationError('');
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (isOpen && initialFile) {
      void uploadSelectedFile(initialFile);
      onConsumedInitialFile?.();
    }
  }, [isOpen, initialFile]);

  if (!isOpen) return null;

  const targetGroup = groupId ? allGroups.find((g) => g.id === groupId) : undefined;

  // Real binary upload from mobile or computer to permanent server & Cloud Firestore media vault
  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>, isVideoFile = false) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadSelectedFile(file, isVideoFile);
  };

  const handleToggleTagUser = (userId: string) => {
    if (selectedTagUserIds.includes(userId)) {
      setSelectedTagUserIds(selectedTagUserIds.filter((id) => id !== userId));
    } else {
      setSelectedTagUserIds([...selectedTagUserIds, userId]);
    }
  };

  const publishPostNow = (permitToken?: string) => {
    setModerationError('');
    if (isUploadingMedia) return;

    // 1. Content Moderation Check (Abuse & 18+ filter)
    const check = checkContentModeration(`${videoTitle} ${content}`);
    if (!check.isClean) {
      setModerationError(
        check.reason || 'Community Standards Violation: Abusive words or 18+ content are prohibited.'
      );
      return;
    }

    const isVid = Boolean(mediaUrl && mediaType === 'video');
    const cleanVidTitle = isVid ? videoTitle.trim() : '';
    const cleanBody = content.trim();

    if (!cleanBody && !cleanVidTitle && !mediaUrl && !zipAttachment) return;

    const finalContent = isVid
      ? cleanVidTitle && cleanBody
        ? `${cleanVidTitle}\n${cleanBody}`
        : cleanVidTitle || cleanBody
      : cleanBody;

    // 2. External Website Link Gate — requires payment before sharing external links
    const extUrls = extractExternalUrls(finalContent);
    if (extUrls.length > 0 && !permitToken) {
      setPendingExternalUrls(extUrls);
      return;
    }

    db.createPost({
      content: finalContent,
      videoTitle: isVid ? cleanVidTitle || (cleanBody.split('\n')[0] || 'Video') : undefined,
      videoDescription: isVid ? cleanBody : undefined,
      videoFormat: isVid ? autoVideoFormat : undefined,
      mediaUrl: mediaUrl.trim() || undefined,
      mediaType: mediaUrl ? mediaType : undefined,
      mediaDuration: isVid ? mediaDuration : undefined,
      zipAttachment: zipAttachment || undefined,
      backgroundGradient: selectedGradient || undefined,
      feeling: selectedFeeling || undefined,
      location: selectedLocation || undefined,
      privacy,
      groupId,
      taggedUserIds: selectedTagUserIds.length > 0 ? selectedTagUserIds : undefined,
      ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
    });

    // Reset and close
    setContent('');
    setVideoTitle('');
    setMediaUrl('');
    setMediaDuration('00:30');
    setZipAttachment(null);
    setSelectedGradient('');
    setSelectedFeeling(null);
    setSelectedLocation(null);
    setSelectedTagUserIds([]);
    setModerationError('');
    setPendingExternalUrls(null);
    onClose();
  };

  const handleCreate = () => publishPostNow();

  return (
    <div
      onClick={() => {
        if (!isUploadingMedia) onClose();
      }}
      className="fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between relative">
          <h3 className="font-black text-base text-[#050505] dark:text-white text-center w-full">
            {targetGroup ? `Post in ${targetGroup.name}` : 'Create Post'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-500 absolute right-4 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden File Input for Device Upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept={postMode === 'video' ? 'video/*' : 'image/*,video/*'}
          className="hidden"
          onChange={(e) => handleMediaUpload(e, postMode === 'video')}
        />

        <div className="p-4 space-y-3 flex-1 overflow-y-auto">
          {/* Moderation Error Warning */}
          {moderationError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-300 text-xs rounded-xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{moderationError}</span>
            </div>
          )}

          {/* User Header with Privacy */}
          <div className="flex items-center gap-3">
            <img
              src={currentUser.avatar}
              alt=""
              className="w-10 h-10 rounded-full object-cover ring-2 ring-slate-100 dark:ring-slate-800"
            />
            <div>
              <div className="flex items-center gap-1.5 font-bold text-sm text-[#050505] dark:text-white flex-wrap">
                <span>{currentUser.name}</span>
                {selectedTagUserIds.length > 0 && (
                  <span className="font-normal text-slate-400 text-xs">
                    is with{' '}
                    <strong className="text-[#1877F2]">
                      {allUsers.find((u) => u.id === selectedTagUserIds[0])?.name || 'Friend'}
                      {selectedTagUserIds.length > 1 && ` and ${selectedTagUserIds.length - 1} others`}
                    </strong>
                  </span>
                )}
                {selectedFeeling && (
                  <span className="font-normal text-slate-500 text-xs">
                    is feeling {selectedFeeling}
                  </span>
                )}
              </div>

              {/* Privacy Pill */}
              {targetGroup ? (
                <span className="mt-0.5 inline-flex items-center gap-1 bg-[#f0f2f5] dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 rounded-lg px-2 py-0.5 border border-slate-200 dark:border-slate-700">
                  {targetGroup.privacy === 'private' ? '🔒 Private group' : '🌍 Public group'}
                </span>
              ) : (
                <select
                  value={privacy}
                  onChange={(e: any) => setPrivacy(e.target.value)}
                  className="mt-0.5 bg-[#f0f2f5] dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 rounded-lg px-2 py-0.5 border border-slate-200 dark:border-slate-700 outline-hidden"
                >
                  <option value="public">🌍 Public</option>
                  <option value="friends">👥 Friends</option>
                  <option value="only_me">🔒 Only Me</option>
                </select>
              )}
            </div>
          </div>

          {/* Video Title input when in Video mode or video selected */}
          {(postMode === 'video' || (mediaUrl && mediaType === 'video')) && (
            <input
              type="text"
              value={videoTitle}
              onChange={(e) => setVideoTitle(e.target.value)}
              placeholder="Video title..."
              className="w-full bg-[#f0f2f5] dark:bg-[#3A3B3C] border border-slate-200 dark:border-slate-700 focus:border-[#1877F2] rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#050505] dark:text-white placeholder-[#65676b] dark:placeholder-slate-400 outline-hidden"
            />
          )}

          {/* Textarea or Colored Background */}
          {selectedGradient ? (
            <div
              className={`w-full h-44 rounded-2xl bg-gradient-to-tr ${selectedGradient} p-4 flex items-center justify-center text-center shadow-inner`}
            >
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="What's on your mind?..."
                className="w-full bg-transparent border-none outline-hidden text-white font-black text-lg text-center placeholder-white/70 resize-none drop-shadow-sm"
                rows={3}
                autoFocus
              />
            </div>
          ) : (
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                postMode === 'video' || (mediaUrl && mediaType === 'video')
                  ? 'Describe your video...'
                  : `What's on your mind, ${currentUser.name.split(' ')[0]}?`
              }
              className="w-full bg-transparent border-none outline-hidden text-sm text-[#050505] dark:text-white placeholder-[#65676b] dark:placeholder-slate-400 resize-none min-h-[88px]"
              autoFocus
            />
          )}

          {/* Facebook Add Photo / Video Dropzone when in Photo or Video mode with no media yet */}
          {(postMode === 'photo' || postMode === 'video') && !mediaUrl && !isUploadingMedia && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-7 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#f0f2f5] dark:bg-[#242526] hover:bg-slate-200 dark:hover:bg-[#3A3B3C] flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-[#3A3B3C] text-[#050505] dark:text-white flex items-center justify-center">
                {postMode === 'video' ? (
                  <Video className="w-5 h-5 text-[#1877F2]" />
                ) : (
                  <Camera className="w-5 h-5 text-emerald-500" />
                )}
              </div>
              <span className="text-sm font-bold text-[#050505] dark:text-white">
                {postMode === 'video' ? 'Add Video' : 'Add Photos/Videos'}
              </span>
              <span className="text-xs text-slate-400">Select from mobile or computer</span>
            </button>
          )}

          {isUploadingMedia && (
            <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-xs font-bold text-[#1877F2] flex items-center justify-center gap-2 animate-pulse">
              <span>Uploading media to permanent Juktora cloud storage...</span>
            </div>
          )}

          {/* Uploaded Media Preview */}
          {mediaUrl && (
            <div className="relative rounded-2xl overflow-hidden bg-slate-900 max-h-64 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setMediaUrl('')}
                className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors z-10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              {mediaType === 'video' ? (
                <video src={mediaUrl} controls playsInline className="w-full h-full object-contain max-h-64 bg-black" />
              ) : (
                <img src={mediaUrl} alt="Upload preview" className="w-full h-full object-cover max-h-64" />
              )}
            </div>
          )}

          {/* Pinned Protected .ZIP Preview */}
          {zipAttachment && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setZipAttachment(null)}
                className="absolute -top-2 -right-2 w-6 h-6 bg-rose-600 hover:bg-rose-500 text-white rounded-full flex items-center justify-center shadow-md z-10 cursor-pointer"
                title="Remove pinned ZIP"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <ZipAttachmentCard
                attachment={zipAttachment}
                isBn={db.getLanguage() === 'bn'}
                compact
                canDownload={true}
              />
            </div>
          )}

          {/* Background Gradients Selector */}
          {!mediaUrl && (
            <div className="flex items-center gap-1.5 pt-1">
              <span className="text-[11px] font-bold text-slate-500">Colors:</span>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                {GRADIENT_OPTIONS.map((grad, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSelectedGradient(grad)}
                    className={`w-6 h-6 rounded-lg cursor-pointer transition-transform ${
                      grad ? `bg-gradient-to-tr ${grad}` : 'bg-white border border-slate-300'
                    } ${selectedGradient === grad ? 'scale-115 ring-2 ring-[#1877F2]' : 'hover:scale-105'}`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Add to Your Post Utility Rail */}
          <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#f0f2f5]/50 dark:bg-slate-800/50 flex items-center justify-between">
            <span className="text-xs font-bold text-[#050505] dark:text-white">
              Add to your post:
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPostMode('photo');
                  fileInputRef.current?.click();
                }}
                className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors cursor-pointer"
                title="Photo from Mobile/PC"
              >
                <ImageIcon className="w-5 h-5 text-emerald-500" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPostMode('video');
                  fileInputRef.current?.click();
                }}
                className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors cursor-pointer"
                title="Video from Mobile/PC"
              >
                <Video className="w-5 h-5 text-blue-500" />
              </button>

              <button
                type="button"
                onClick={() => setIsZipPinModalOpen(true)}
                className={`p-2 rounded-full transition-colors cursor-pointer ${
                  zipAttachment
                    ? 'bg-indigo-500/20 text-indigo-400'
                    : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-indigo-500'
                }`}
                title="Pin Password-Protected .ZIP (Original Quality)"
              >
                <Pin className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setShowFeelingPicker(!showFeelingPicker)}
                className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors cursor-pointer"
                title="Feelings"
              >
                <Smile className="w-5 h-5 text-amber-500" />
              </button>

              <button
                type="button"
                onClick={() => setShowTagPicker(!showTagPicker)}
                className={`p-2 rounded-full transition-colors cursor-pointer ${
                  selectedTagUserIds.length > 0
                    ? 'bg-blue-600/20 text-[#1877F2]'
                    : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-blue-500'
                }`}
                title="Tag people"
              >
                <Users className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setShowLocationPicker(!showLocationPicker)}
                className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors cursor-pointer"
                title="Check in"
              >
                <MapPin className="w-5 h-5 text-rose-500" />
              </button>
            </div>
          </div>

          {/* Tag People Drawer */}
          {showTagPicker && (
            <div className="p-3 bg-[#f0f2f5] dark:bg-slate-800 rounded-2xl space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#1877F2]" />
                  <span>Tag Friends</span>
                </p>
                <span className="text-[10px] text-slate-400 font-semibold">
                  {selectedTagUserIds.length} selected
                </span>
              </div>
              <input
                type="text"
                placeholder="Search friends to tag..."
                value={tagSearchQuery}
                onChange={(e) => setTagSearchQuery(e.target.value)}
                className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-400 outline-hidden"
              />
              <div className="max-h-40 overflow-y-auto space-y-1">
                {allUsers
                  .filter(
                    (u) =>
                      u.id !== currentUser.id &&
                      u.name.toLowerCase().includes(tagSearchQuery.toLowerCase())
                  )
                  .map((u) => {
                    const isTagged = selectedTagUserIds.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleToggleTagUser(u.id)}
                        className={`w-full p-2 rounded-xl flex items-center justify-between transition-colors text-left cursor-pointer ${
                          isTagged ? 'bg-[#1877F2]/20 border border-[#1877F2]/50' : 'hover:bg-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <img
                            src={u.avatar}
                            alt=""
                            className="w-7 h-7 rounded-full object-cover"
                          />
                          <span className="text-xs font-bold text-white">{u.name}</span>
                        </div>
                        {isTagged && <Check className="w-4 h-4 text-[#1877F2]" />}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Feeling Picker Drawer */}
          {showFeelingPicker && (
            <div className="grid grid-cols-4 gap-2 p-2 bg-[#f0f2f5] dark:bg-slate-800 rounded-2xl">
              {FEELINGS.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  onClick={() => {
                    setSelectedFeeling(selectedFeeling === f.label ? null : f.label);
                    setShowFeelingPicker(false);
                  }}
                  className="p-2 rounded-xl text-center hover:bg-white dark:hover:bg-slate-700 transition-colors text-xs cursor-pointer flex flex-col items-center"
                >
                  <span className="text-xl">{f.emoji}</span>
                  <span className="text-[10px] text-slate-600 dark:text-slate-300 capitalize">{f.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Location Picker Drawer */}
          {showLocationPicker && (
            <div className="p-2.5 bg-[#f0f2f5] dark:bg-slate-800 rounded-2xl space-y-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = customLocationInput.trim();
                  if (trimmed) {
                    setSelectedLocation(trimmed);
                    setCustomLocationInput('');
                    setShowLocationPicker(false);
                  }
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={customLocationInput}
                  onChange={(e) => setCustomLocationInput(e.target.value)}
                  placeholder="Search or enter city/place..."
                  className="flex-1 bg-white dark:bg-[#18191a] border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-[#050505] dark:text-white outline-hidden"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
                >
                  Add
                </button>
              </form>
              <p className="text-[11px] font-bold text-slate-500 px-1">Popular Locations:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {['Dhaka, Bangladesh', 'Chittagong, Bangladesh', 'Sylhet, Bangladesh', "Cox's Bazar", 'Rajshahi', 'Khulna, Bangladesh'].map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      setSelectedLocation(selectedLocation === loc ? null : loc);
                      setShowLocationPicker(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                      selectedLocation === loc
                        ? 'bg-[#1877F2] text-white font-bold'
                        : 'hover:bg-white dark:hover:bg-slate-700 text-[#050505] dark:text-white'
                    }`}
                  >
                    📍 {loc}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Submit Post Button */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={handleCreate}
            disabled={isUploadingMedia || (!content.trim() && !mediaUrl && !zipAttachment)}
            className="w-full py-2.5 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-40 text-white rounded-xl text-sm font-bold transition-all shadow-md cursor-pointer"
          >
            {isUploadingMedia ? 'Uploading...' : 'Post'}
          </button>
        </div>
      </div>

      <ZipPinModal
        isOpen={isZipPinModalOpen}
        onClose={() => setIsZipPinModalOpen(false)}
        contextLabel="post"
        isBn={db.getLanguage() === 'bn'}
        onAttach={(att) => setZipAttachment(att)}
      />

      {pendingExternalUrls && (
        <ExternalLinkPaymentModal
          externalUrls={pendingExternalUrls}
          onClose={() => setPendingExternalUrls(null)}
          onPaid={(permitToken) => {
            setPendingExternalUrls(null);
            publishPostNow(permitToken);
          }}
        />
      )}
    </div>
  );
};
