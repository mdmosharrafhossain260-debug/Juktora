import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  X,
  Send,
  Pause,
  Play,
  Volume2,
  VolumeX,
  Globe,
  Eye,
  Trash2,
} from 'lucide-react';
import { Story, User } from '../types';
import { db } from '../services/db';
import { VerifiedBadge } from './VerifiedBadge';
import { useOfflineMediaUrl } from '../services/offlineMediaCache';

interface StoriesTrayProps {
  currentUser: User;
  stories: Story[];
  allUsers: User[];
  onOpenCreateStory: () => void;
}

interface AuthorStoryBucket {
  userId: string;
  author: User;
  stories: Story[];
  hasUnseen: boolean;
  isOwn: boolean;
}

const FB_STORY_REACTIONS = [
  { emoji: '👍', label: 'Like' },
  { emoji: '❤️', label: 'Love' },
  { emoji: '🥰', label: 'Care' },
  { emoji: '😆', label: 'Haha' },
  { emoji: '😮', label: 'Wow' },
  { emoji: '😢', label: 'Sad' },
  { emoji: '😡', label: 'Angry' },
];

function formatStoryRelativeTime(createdAtIso?: string, fallbackTs?: number): string {
  const ts =
    fallbackTs && Number.isFinite(fallbackTs) && fallbackTs > 0
      ? fallbackTs
      : createdAtIso
      ? new Date(createdAtIso).getTime()
      : 0;
  if (!Number.isFinite(ts) || ts <= 0) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

const StoryTrayMediaPreview: React.FC<{ story: Story; authorName: string }> = ({
  story,
  authorName,
}) => {
  const resolvedMedia = useOfflineMediaUrl(story.mediaUrl) || story.mediaUrl;

  if (story.type === 'text') {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br ${
          story.backgroundGradient || 'from-[#1877F2] via-indigo-600 to-purple-700'
        } flex items-center justify-center p-3 text-center group-hover:scale-105 transition-transform duration-300`}
      >
        <p className="text-white text-[13px] font-bold line-clamp-5 leading-snug drop-shadow-sm">
          {story.text}
        </p>
      </div>
    );
  }

  if (story.type === 'video') {
    return (
      <video
        src={resolvedMedia}
        muted
        playsInline
        preload="metadata"
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      />
    );
  }

  return (
    <img
      src={resolvedMedia}
      alt={authorName}
      referrerPolicy="no-referrer"
      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
    />
  );
};

const StoryFullscreenMedia: React.FC<{
  story: Story;
  isOwn: boolean;
  isPaused: boolean;
  isMuted: boolean;
  onVideoEnded: () => void;
  onVideoProgress: (pct: number) => void;
}> = ({ story, isOwn, isPaused, isMuted, onVideoEnded, onVideoProgress }) => {
  const resolvedMedia = useOfflineMediaUrl(story.mediaUrl) || story.mediaUrl;
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || story.type !== 'video') return;
    vid.muted = isMuted;
    if (isPaused) {
      vid.pause();
    } else {
      void vid.play().catch(() => {});
    }
  }, [isPaused, isMuted, story.id, story.type]);

  if (story.type === 'text') {
    return (
      <div
        className={`absolute inset-0 w-full h-full bg-gradient-to-br ${
          story.backgroundGradient || 'from-[#1877F2] via-indigo-600 to-purple-700'
        } flex items-center justify-center px-7 py-16 text-center`}
      >
        <p className="text-white font-extrabold text-2xl sm:text-[28px] whitespace-pre-line leading-snug drop-shadow-md break-words max-w-full">
          {story.text}
        </p>
      </div>
    );
  }

  if (story.type === 'video') {
    return (
      <>
        <video
          src={resolvedMedia}
          muted
          playsInline
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-45 pointer-events-none"
        />
        <video
          ref={videoRef}
          src={resolvedMedia}
          autoPlay
          playsInline
          muted={isMuted}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (el.duration && Number.isFinite(el.duration) && el.duration > 0) {
              onVideoProgress(Math.min(100, (el.currentTime / el.duration) * 100));
            }
          }}
          onEnded={onVideoEnded}
          controlsList={isOwn ? undefined : 'nodownload noremoteplayback'}
          disablePictureInPicture={!isOwn}
          draggable={false}
          onContextMenu={(e) => {
            if (!isOwn) e.preventDefault();
          }}
          className="absolute inset-0 w-full h-full object-contain z-1 select-none"
        />
      </>
    );
  }

  return (
    <>
      {/* Blurred Ambient Backdrop just like Facebook Stories when aspect ratios vary */}
      <img
        src={resolvedMedia}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-50 pointer-events-none select-none"
      />
      <img
        src={resolvedMedia}
        alt="Story"
        referrerPolicy="no-referrer"
        draggable={false}
        onContextMenu={(e) => {
          if (!isOwn) e.preventDefault();
        }}
        className="absolute inset-0 w-full h-full object-contain z-1 select-none"
      />
    </>
  );
};

export const StoriesTray: React.FC<StoriesTrayProps> = ({
  currentUser,
  stories,
  allUsers,
  onOpenCreateStory,
}) => {
  const [activeAuthorIdx, setActiveAuthorIdx] = useState<number | null>(null);
  const [activeSegmentIdx, setActiveSegmentIdx] = useState<number>(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [storyFeedback, setStoryFeedback] = useState<string | null>(null);
  const [floatingBurstEmoji, setFloatingBurstEmoji] = useState<string | null>(null);
  const [showViewersSheet, setShowViewersSheet] = useState(false);

  const flashStoryFeedback = (msg: string) => {
    setStoryFeedback(msg);
    window.setTimeout(() => setStoryFeedback(null), 2000);
  };

  // Group active stories per author (100% Facebook Stories behavior: Your Story first, then Unseen friends, then Seen)
  const authorBuckets = useMemo<AuthorStoryBucket[]>(() => {
    const map = new Map<string, Story[]>();
    const orderedStories = [...stories].sort((a, b) => {
      const ta = a.updatedAtMs || new Date(a.createdAt || 0).getTime() || 0;
      const tb = b.updatedAtMs || new Date(b.createdAt || 0).getTime() || 0;
      return ta - tb; // chronological inside each author's story reel!
    });

    for (const st of orderedStories) {
      if (!st || !st.userId || st.moderationStatus === 'removed') continue;
      const list = map.get(st.userId) || [];
      list.push(st);
      map.set(st.userId, list);
    }

    const buckets: AuthorStoryBucket[] = [];
    map.forEach((userStories, uid) => {
      const foundUser =
        uid === currentUser.id
          ? currentUser
          : allUsers.find((u) => u.id === uid) || db.getUser(uid);
      if (!foundUser || userStories.length === 0) return;
      const hasUnseen = userStories.some((s) => !s.seenByUserIds.includes(currentUser.id));
      buckets.push({
        userId: uid,
        author: foundUser,
        stories: userStories,
        hasUnseen,
        isOwn: uid === currentUser.id,
      });
    });

    buckets.sort((a, b) => {
      if (a.isOwn && !b.isOwn) return -1;
      if (!a.isOwn && b.isOwn) return 1;
      if (a.hasUnseen && !b.hasUnseen) return -1;
      if (!a.hasUnseen && b.hasUnseen) return 1;
      const lastA = a.stories[a.stories.length - 1];
      const lastB = b.stories[b.stories.length - 1];
      const tsA = lastA?.updatedAtMs || new Date(lastA?.createdAt || 0).getTime() || 0;
      const tsB = lastB?.updatedAtMs || new Date(lastB?.createdAt || 0).getTime() || 0;
      return tsB - tsA;
    });

    return buckets;
  }, [stories, allUsers, currentUser]);

  const currentBucket =
    activeAuthorIdx !== null && authorBuckets[activeAuthorIdx]
      ? authorBuckets[activeAuthorIdx]
      : null;
  const currentViewedStory =
    currentBucket && currentBucket.stories[activeSegmentIdx]
      ? currentBucket.stories[activeSegmentIdx]
      : null;

  const openAuthorStory = (bucketIndex: number) => {
    const bucket = authorBuckets[bucketIndex];
    if (!bucket) return;
    const firstUnseenIdx = bucket.stories.findIndex(
      (s) => !s.seenByUserIds.includes(currentUser.id)
    );
    const startSeg = firstUnseenIdx >= 0 ? firstUnseenIdx : 0;
    setActiveAuthorIdx(bucketIndex);
    setActiveSegmentIdx(startSeg);
    setProgress(0);
    setIsPaused(false);
    setShowViewersSheet(false);
    const targetStory = bucket.stories[startSeg];
    if (targetStory) {
      db.markStorySeen(targetStory.id);
    }
  };

  const closeViewer = () => {
    setActiveAuthorIdx(null);
    setActiveSegmentIdx(0);
    setProgress(0);
    setIsPaused(false);
    setShowViewersSheet(false);
    setReplyText('');
  };

  const goNextSegment = () => {
    if (activeAuthorIdx === null || !currentBucket) {
      closeViewer();
      return;
    }
    if (activeSegmentIdx < currentBucket.stories.length - 1) {
      const nextSeg = activeSegmentIdx + 1;
      setActiveSegmentIdx(nextSeg);
      setProgress(0);
      const nextStory = currentBucket.stories[nextSeg];
      if (nextStory) db.markStorySeen(nextStory.id);
      return;
    }
    if (activeAuthorIdx < authorBuckets.length - 1) {
      const nextAuthor = activeAuthorIdx + 1;
      const nextBucket = authorBuckets[nextAuthor];
      setActiveAuthorIdx(nextAuthor);
      setActiveSegmentIdx(0);
      setProgress(0);
      if (nextBucket?.stories[0]) {
        db.markStorySeen(nextBucket.stories[0].id);
      }
      return;
    }
    closeViewer();
  };

  const goPrevSegment = () => {
    if (activeAuthorIdx === null || !currentBucket) return;
    if (activeSegmentIdx > 0) {
      const prevSeg = activeSegmentIdx - 1;
      setActiveSegmentIdx(prevSeg);
      setProgress(0);
      return;
    }
    if (activeAuthorIdx > 0) {
      const prevAuthor = activeAuthorIdx - 1;
      const prevBucket = authorBuckets[prevAuthor];
      const lastSeg = Math.max(0, (prevBucket?.stories.length || 1) - 1);
      setActiveAuthorIdx(prevAuthor);
      setActiveSegmentIdx(lastSeg);
      setProgress(0);
    } else {
      setProgress(0);
    }
  };

  // Auto-advance timer for photo & text stories (5.5s per segment like Facebook)
  useEffect(() => {
    if (!currentViewedStory || isPaused || showViewersSheet) return;
    if (currentViewedStory.type === 'video') return; // video drives its own progress via onTimeUpdate/onEnded

    const interval = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          goNextSegment();
          return 0;
        }
        return prev + 1.85;
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, [
    currentViewedStory?.id,
    currentViewedStory?.type,
    isPaused,
    showViewersSheet,
    activeAuthorIdx,
    activeSegmentIdx,
  ]);

  // Keyboard navigation (Escape, ArrowLeft, ArrowRight)
  useEffect(() => {
    if (!currentViewedStory) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeViewer();
      else if (e.key === 'ArrowRight') goNextSegment();
      else if (e.key === 'ArrowLeft') goPrevSegment();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentViewedStory?.id, activeAuthorIdx, activeSegmentIdx]);

  const handleSendStoryReply = () => {
    if (!currentViewedStory || !currentBucket || !replyText.trim()) return;
    db.sendMessage(
      currentUser.id,
      currentBucket.author.id,
      `Replied to your story: "${replyText.trim()}"`
    );
    setReplyText('');
    flashStoryFeedback('Reply sent in Messenger');
  };

  const handleReactToStory = (emoji: string) => {
    if (!currentViewedStory || !currentBucket) return;
    db.reactToStory(currentViewedStory.id, emoji);
    if (!currentBucket.isOwn) {
      db.sendMessage(
        currentUser.id,
        currentBucket.author.id,
        `Reacted ${emoji} to your story`
      );
    }
    setFloatingBurstEmoji(emoji);
    window.setTimeout(() => setFloatingBurstEmoji(null), 950);
    flashStoryFeedback(`Sent ${emoji}`);
  };

  const handleDeleteOwnStory = () => {
    if (!currentViewedStory || !currentBucket?.isOwn) return;
    const remainingCount = currentBucket.stories.length - 1;
    db.deleteStory(currentViewedStory.id);
    if (remainingCount <= 0) {
      closeViewer();
    } else {
      setActiveSegmentIdx((prev) => Math.max(0, prev - 1));
      setProgress(0);
    }
  };

  const canGoPrev =
    activeAuthorIdx !== null && (activeAuthorIdx > 0 || activeSegmentIdx > 0);
  const canGoNext =
    activeAuthorIdx !== null &&
    currentBucket !== null &&
    (activeSegmentIdx < currentBucket.stories.length - 1 ||
      activeAuthorIdx < authorBuckets.length - 1);

  return (
    <>
      {/* Authentic Facebook Horizontal Stories Tray */}
      <div className="relative mb-3">
        <div className="flex gap-2 overflow-x-auto pb-1 pt-0.5 no-scrollbar snap-x">
          {/* 1. Facebook "Create story" Card */}
          <div
            onClick={onOpenCreateStory}
            className="w-[112px] sm:w-[114px] h-[198px] sm:h-[200px] rounded-xl bg-white dark:bg-[#242526] shadow-xs border border-gray-200 dark:border-[#3E4042]/80 overflow-hidden shrink-0 flex flex-col cursor-pointer relative group hover:brightness-105 transition-all snap-start"
          >
            <div className="h-[72%] overflow-hidden bg-slate-800">
              <img
                src={currentUser.avatar}
                alt="Create story"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="h-[28%] bg-white dark:bg-[#242526] flex flex-col items-center justify-end pb-2.5 px-1.5 relative">
              <div className="absolute -top-4 w-9 h-9 rounded-full bg-[#1877F2] text-white flex items-center justify-center ring-4 ring-white dark:ring-[#242526] shadow-xs group-hover:scale-105 transition-transform">
                <Plus className="w-5 h-5 stroke-[2.6]" />
              </div>
              <span className="text-[12.5px] font-semibold text-[#050505] dark:text-[#E4E6EB] leading-tight text-center">
                Create story
              </span>
            </div>
          </div>

          {/* 2. Authentic Grouped Facebook Story Cards (Your Story + Friends) */}
          {authorBuckets.map((bucket, idx) => {
            const latestStory = bucket.stories[bucket.stories.length - 1];
            const ringActive = bucket.hasUnseen;

            return (
              <div
                key={`story_bucket_${bucket.userId}`}
                onClick={() => openAuthorStory(idx)}
                className="w-[112px] sm:w-[114px] h-[198px] sm:h-[200px] rounded-xl overflow-hidden shrink-0 relative cursor-pointer group shadow-xs hover:shadow-md transition-all snap-start bg-[#18191A] border border-black/10 dark:border-white/10"
              >
                <StoryTrayMediaPreview
                  story={latestStory}
                  authorName={bucket.author.name}
                />

                {/* Authentic Facebook Top & Bottom Gradient Scrim */}
                <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/75 pointer-events-none" />

                {/* Top-Left Circular Profile Avatar with Facebook #1877F2 Unseen Ring */}
                <div className="absolute top-2.5 left-2.5 z-10">
                  <div
                    className={`w-10 h-10 rounded-full p-[2.5px] transition-colors ${
                      ringActive
                        ? 'bg-[#1877F2] shadow-[0_2px_8px_rgba(24,119,242,0.55)]'
                        : 'bg-white/45 dark:bg-slate-500/80'
                    }`}
                  >
                    <img
                      src={bucket.author.avatar}
                      alt={bucket.author.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full rounded-full object-cover border-2 border-[#18191A]"
                    />
                  </div>
                </div>

                {/* Segment Count Pill when user posted 2+ stories */}
                {bucket.stories.length > 1 && (
                  <span className="absolute top-2.5 right-2 z-10 px-1.5 py-0.5 rounded-full bg-black/55 backdrop-blur-xs text-[10px] font-bold text-white leading-none">
                    {bucket.stories.length}
                  </span>
                )}

                {/* Bottom Author Label ("Your story" for self, full name for friends) */}
                <div className="absolute bottom-2.5 left-2.5 right-2.5 z-10">
                  <p className="text-white text-[12.5px] font-semibold leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] line-clamp-2">
                    {bucket.isOwn ? 'Your story' : bucket.author.name}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* 100% Authentic Full-Screen Facebook Story Viewer                    */}
      {/* =================================================================== */}
      {currentViewedStory && currentBucket && (
        <div className="fixed inset-0 z-70 bg-[#0B0C0E]/98 flex items-center justify-center select-none animate-in fade-in duration-150">
          {/* Desktop Top-Left Facebook Close Button */}
          <button
            type="button"
            onClick={closeViewer}
            className="hidden sm:flex fixed top-4 left-4 z-80 w-10 h-10 rounded-full bg-[#3A3B3C]/90 hover:bg-[#4E4F50] text-white items-center justify-center transition-colors cursor-pointer"
            title="Close stories"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Desktop Left / Right Navigation Arrows */}
          {canGoPrev && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrevSegment();
              }}
              className="hidden md:flex fixed left-8 lg:left-24 z-80 w-12 h-12 rounded-full bg-[#3A3B3C]/90 hover:bg-[#4E4F50] text-white items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
              title="Previous story"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}

          {canGoNext && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNextSegment();
              }}
              className="hidden md:flex fixed right-8 lg:right-24 z-80 w-12 h-12 rounded-full bg-[#3A3B3C]/90 hover:bg-[#4E4F50] text-white items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
              title="Next story"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          )}

          {/* 9:16 Facebook Story Stage + Bottom Composer */}
          <div className="relative w-full h-full sm:w-[410px] sm:h-[92vh] sm:max-h-[820px] flex flex-col bg-black sm:rounded-2xl overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.85)] border border-white/10">
            {/* Main Media Viewport */}
            <div
              className="relative flex-1 overflow-hidden bg-black"
              onPointerDown={() => setIsPaused(true)}
              onPointerUp={() => setIsPaused(false)}
              onPointerCancel={() => setIsPaused(false)}
            >
              <StoryFullscreenMedia
                story={currentViewedStory}
                isOwn={currentBucket.isOwn}
                isPaused={isPaused || showViewersSheet}
                isMuted={isVideoMuted}
                onVideoEnded={goNextSegment}
                onVideoProgress={(pct) => setProgress(pct)}
              />

              {/* Top & Bottom Readability Scrims */}
              <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/30 to-transparent z-10 pointer-events-none" />
              <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 via-black/35 to-transparent z-10 pointer-events-none" />

              {/* Left 32% Tap Zone (Previous) & Right 68% Tap Zone (Next) — Authentic Facebook Tap Navigation */}
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  goPrevSegment();
                }}
                className="absolute inset-y-20 left-0 w-[32%] z-15 cursor-pointer"
              />
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  goNextSegment();
                }}
                className="absolute inset-y-20 right-0 w-[68%] z-15 cursor-pointer"
              />

              {/* Segmented Progress Bars + Facebook Story Header */}
              <div className="relative z-20 px-3 pt-3">
                {/* Multi-Segment Progress Bar */}
                <div className="flex items-center gap-1 mb-2.5">
                  {currentBucket.stories.map((seg, sIdx) => {
                    const widthPct =
                      sIdx < activeSegmentIdx
                        ? 100
                        : sIdx === activeSegmentIdx
                        ? progress
                        : 0;
                    return (
                      <div
                        key={seg.id}
                        className="flex-1 h-[3px] rounded-full bg-white/35 overflow-hidden"
                      >
                        <div
                          className="h-full bg-white rounded-full transition-[width] duration-100 ease-linear"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Author Info + Controls */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={currentBucket.author.avatar}
                      alt={currentBucket.author.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-white/40 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[14px] text-white truncate drop-shadow-xs">
                          {currentBucket.author.name}
                        </span>
                        {currentBucket.author.isVerified && (
                          <VerifiedBadge
                            type={currentBucket.author.verifiedBadgeType || 'blue'}
                            size="sm"
                          />
                        )}
                        <span className="text-[12px] text-white/80 font-medium shrink-0">
                          {formatStoryRelativeTime(
                            currentViewedStory.createdAt,
                            currentViewedStory.updatedAtMs
                          )}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-white/75">
                        <Globe className="w-3 h-3" />
                        <span>{currentBucket.isOwn ? 'Your story · Public' : 'Public'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right Header Controls: Play/Pause, Mute, Delete (own), Close */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsPaused((prev) => !prev);
                      }}
                      className="w-8 h-8 rounded-full hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
                      title={isPaused ? 'Play' : 'Pause'}
                    >
                      {isPaused ? (
                        <Play className="w-4 h-4 fill-white" />
                      ) : (
                        <Pause className="w-4 h-4 fill-white" />
                      )}
                    </button>

                    {currentViewedStory.type === 'video' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsVideoMuted((prev) => !prev);
                        }}
                        className="w-8 h-8 rounded-full hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
                        title={isVideoMuted ? 'Unmute' : 'Mute'}
                      >
                        {isVideoMuted ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                    )}

                    {currentBucket.isOwn && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteOwnStory();
                        }}
                        className="w-8 h-8 rounded-full hover:bg-rose-500/25 text-white hover:text-rose-300 flex items-center justify-center cursor-pointer"
                        title="Delete story"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeViewer();
                      }}
                      className="w-8 h-8 rounded-full hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
                      title="Close"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Floating Reaction Animation Burst */}
              {floatingBurstEmoji && (
                <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
                  <span className="text-7xl drop-shadow-2xl animate-bounce">
                    {floatingBurstEmoji}
                  </span>
                </div>
              )}

              {/* Story Caption Overlay */}
              {currentViewedStory.caption && (
                <div className="absolute inset-x-4 bottom-4 z-20 px-4 py-2.5 rounded-2xl bg-black/55 backdrop-blur-md text-center pointer-events-none">
                  <p className="text-white text-[14px] font-medium leading-snug drop-shadow-xs">
                    {currentViewedStory.caption}
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Bar: Own Story Viewers OR Facebook Reply + 7 Reactions Bar */}
            <div className="relative z-25 bg-[#18191A] border-t border-white/10 px-3 py-2.5 shrink-0">
              {storyFeedback && (
                <div className="mb-2 py-1 px-3 rounded-full bg-[#1877F2] text-white text-xs font-semibold text-center animate-in fade-in duration-150">
                  {storyFeedback}
                </div>
              )}

              {currentBucket.isOwn ? (
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowViewersSheet((prev) => !prev)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Eye className="w-4 h-4 text-[#4599FF]" />
                    <span>
                      {
                        currentViewedStory.seenByUserIds.filter((id) => id !== currentUser.id)
                          .length
                      }{' '}
                      viewers
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeViewer();
                      onOpenCreateStory();
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add to story</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  {/* Messenger Story Reply Pill */}
                  <div className="flex-1 flex items-center bg-[#3A3B3C] rounded-full pl-3.5 pr-1.5 py-1.5 border border-white/10 focus-within:border-white/40 min-w-0">
                    <input
                      type="text"
                      placeholder={`Send message...`}
                      value={replyText}
                      onFocus={() => setIsPaused(true)}
                      onBlur={() => setIsPaused(false)}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && replyText.trim()) {
                          handleSendStoryReply();
                        }
                      }}
                      className="flex-1 bg-transparent text-[13px] text-white placeholder-white/65 outline-hidden min-w-0"
                    />
                    {replyText.trim() && (
                      <button
                        type="button"
                        onClick={handleSendStoryReply}
                        className="w-7 h-7 rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Authentic Facebook 7 Floating Emoji Reactions */}
                  {!replyText.trim() && (
                    <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar shrink-0">
                      {FB_STORY_REACTIONS.map((rx) => (
                        <button
                          key={rx.emoji}
                          type="button"
                          onClick={() => handleReactToStory(rx.emoji)}
                          title={rx.label}
                          className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[20px] leading-none transition-transform hover:scale-125 active:scale-135 cursor-pointer shrink-0"
                        >
                          {rx.emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Own Story Viewers Drawer */}
              {currentBucket.isOwn && showViewersSheet && (
                <div className="mt-2.5 pt-2.5 border-t border-white/10 max-h-44 overflow-y-auto space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-bold text-white/90">Story details & viewers</span>
                    <button
                      type="button"
                      onClick={() => setShowViewersSheet(false)}
                      className="text-xs text-[#4599FF] font-semibold cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                  {currentViewedStory.seenByUserIds.filter((id) => id !== currentUser.id).length ===
                  0 ? (
                    <p className="text-xs text-white/60 py-2 px-1">No viewers yet.</p>
                  ) : (
                    currentViewedStory.seenByUserIds
                      .filter((id) => id !== currentUser.id)
                      .map((vid) => {
                        const viewer = allUsers.find((u) => u.id === vid) || db.getUser(vid);
                        if (!viewer) return null;
                        const reactedEmoji = currentViewedStory.reactions?.[vid];
                        return (
                          <div
                            key={vid}
                            className="flex items-center justify-between px-1.5 py-1 rounded-lg hover:bg-white/5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={viewer.avatar}
                                alt={viewer.name}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover shrink-0"
                              />
                              <span className="text-xs font-semibold text-white truncate">
                                {viewer.name}
                              </span>
                            </div>
                            {reactedEmoji && <span className="text-base">{reactedEmoji}</span>}
                          </div>
                        );
                      })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
