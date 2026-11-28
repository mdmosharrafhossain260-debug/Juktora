import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Heart,
  MessageCircle,
  Bookmark,
  MoreHorizontal,
  Volume2,
  VolumeX,
  ChevronUp,
  ChevronDown,
  BadgeCheck,
  Check,
  Gauge,
  Sliders,
  Subtitles,
  Eye,
  EyeOff,
  RotateCcw,
  Clock,
  Play,
  Pause,
  Trash2,
  Maximize2,
  Minimize2,
  Search,
  X,
  Globe,
  Users,
  BookOpen,
  Link2,
  Mail,
} from 'lucide-react';
import { User, VideoItem, Page } from '../types';
import { db, dbEventBus, SMALL_VIDEOS, ASSETS, checkContentModeration } from '../services/db';
import { useOfflineMediaUrl, getCachedBlobUrl, cacheSingleMediaUrl } from '../services/offlineMediaCache';
import {
  FacebookReelsIcon,
  FacebookWatchIcon,
  FacebookStarIcon,
  FacebookShareArrowIcon,
  FbShareMessengerIcon,
  WhatsAppBrandIcon,
  TelegramBrandIcon,
  XTwitterBrandIcon,
  FacebookBrandCircleIcon,
} from './FacebookIcons';
import { StarsModal } from './StarsModal';
import { extractExternalUrls } from '../utils/externalLinkGuard';
import { ExternalLinkPaymentModal } from './ExternalLinkPaymentModal';

interface SmallVideoViewProps {
  currentUser: User;
  allUsers: User[];
  onOpenChat: (userId: string) => void;
  onViewProfile: (userId: string) => void;
  onViewPage?: (pageId: string) => void;
  onSwitchToLongVideo?: () => void;
}

type VideoFilter = 'all' | 'liked' | 'saved' | 'shared' | 'watched';

const formatCompactCount = (n: number): string => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
};

function allReelsPlaceholderSafeUrl(u?: string): string | undefined {
  return u;
}

export const SmallVideoView: React.FC<SmallVideoViewProps> = ({
  currentUser,
  allUsers,
  onViewProfile,
  onViewPage,
  onSwitchToLongVideo,
}) => {
  const [filterTab, setFilterTab] = useState<VideoFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [fitContain, setFitContain] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [playOverlayState, setPlayOverlayState] = useState<'play' | 'pause' | 'heart' | null>(null);

  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [sharedMap, setSharedMap] = useState<Record<string, boolean>>({});
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({});
  const [watchedMap, setWatchedMap] = useState<Record<string, boolean>>({});
  const [subscribedMap, setSubscribedMap] = useState<Record<string, boolean>>({});
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [commentsMap, setCommentsMap] = useState<
    Record<string, { author: string; avatar?: string; text: string; time: string }[]>
  >({});
  const [newComment, setNewComment] = useState('');
  const [showCommentSheet, setShowCommentSheet] = useState(false);
  const [moderationWarning, setModerationWarning] = useState('');

  // More Options Modal States
  const [showMoreModal, setShowMoreModal] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [videoQuality, setVideoQuality] = useState<string>('Auto (1080p)');
  const [showCaptions, setShowCaptions] = useState(false);
  const [isClearMode, setIsClearMode] = useState(false);
  const [autoScrollNext, setAutoScrollNext] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showStarsModal, setShowStarsModal] = useState(false);
  const [channelPreviewReel, setChannelPreviewReel] = useState<VideoItem | null>(null);
  const [dbTick, setDbTick] = useState(0);

  // Facebook Reels Share Sheet Modal States
  const [shareReelModal, setShareReelModal] = useState<VideoItem | null>(null);
  const [shareCaption, setShareCaption] = useState('');
  const [sharePrivacy, setSharePrivacy] = useState<'public' | 'friends'>('public');
  const [messengerShareQuery, setMessengerShareQuery] = useState('');
  const [sentMessengerIds, setSentMessengerIds] = useState<Record<string, boolean>>({});
  const [showShareGroupPicker, setShowShareGroupPicker] = useState(false);
  const [selectedShareGroupId, setSelectedShareGroupId] = useState('');
  const [pendingLinkModal, setPendingLinkModal] = useState<{
    urls: string[];
    onPaid: (permitToken: string) => void;
  } | null>(null);
  const messengerSearchInputRef = useRef<HTMLInputElement>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const videoRefsMap = useRef<Map<string, HTMLVideoElement>>(new Map());
  const programmaticTargetRef = useRef<number | null>(null);
  const programmaticTimerRef = useRef<number | null>(null);
  const outerWheelLockRef = useRef<number>(0);
  const lastTapRef = useRef<number>(0);

  const [offlineVideoUrls, setOfflineVideoUrls] = useState<Record<string, string>>({});
  const currentActiveOfflineUrl = useOfflineMediaUrl(
    allReelsPlaceholderSafeUrl(
      // resolved below in effect for all visible reels
      undefined
    )
  );
  void currentActiveOfflineUrl;

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => setDbTick((n) => n + 1));
    return () => unsub();
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2400);
  };

  // Combine permanent user-uploaded videos (Reels, Feed videos, Live replays) + curated SMALL_VIDEOS
  const allReels: VideoItem[] = useMemo(() => {
    const posts = db.getPosts();
    const uploadedReels: VideoItem[] = posts
      .filter(
        (p) =>
          p.mediaType === 'video' &&
          Boolean(p.mediaUrl) &&
          p.videoFormat !== 'watch' &&
          !p.content.startsWith('📺 #Video') &&
          !p.isLiveStream &&
          p.moderationStatus !== 'removed'
      )
      .sort((a, b) => {
        const aIsReel = a.videoFormat === 'reel' || a.content.startsWith('🎬 #Reels') ? 1 : 0;
        const bIsReel = b.videoFormat === 'reel' || b.content.startsWith('🎬 #Reels') ? 1 : 0;
        if (aIsReel !== bIsReel) return bIsReel - aIsReel;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      })
      .map((p) => {
        const authorUser = db.getUser(p.authorId) || allUsers.find((u) => u.id === p.authorId);
        const fallbackClean = p.content
          .replace(/^🎬\s*#Reels\s*/i, '')
          .replace(/^📺\s*#Video\s*(\[[^\]]+\])?\s*/i, '')
          .trim();
        const cleanTitle =
          (p.videoTitle
            ? p.videoDescription
              ? `${p.videoTitle} — ${p.videoDescription}`
              : p.videoTitle
            : fallbackClean) ||
          (p.isLiveStream ? `${authorUser?.name || 'Creator'} Live Video` : 'Juktora Video');
        return {
          id: `post_reel_${p.id}`,
          postId: p.id,
          title: cleanTitle,
          author: authorUser?.name || 'Juktora Creator',
          authorId: authorUser?.id || p.authorId,
          channelAvatar: authorUser?.avatar,
          channelSubscribers: authorUser
            ? `${(authorUser.followerIds?.length || 0).toLocaleString()} followers`
            : 'Creator',
          views: p.isLiveStream ? 'Live Video' : 'Permanent Video',
          duration: p.mediaDuration || '00:30',
          thumbnail: authorUser?.coverPhoto || authorUser?.avatar || ASSETS.heroCover,
          videoUrl: p.mediaUrl,
          likes: Object.keys(p.reactions || {}).length,
          comments: p.comments?.length || p.commentsCount || 0,
          isLong: false,
          category: p.isLiveStream ? 'Live' : p.videoCategory || 'Reels',
          description: p.videoDescription || fallbackClean,
        };
      });

    return [...uploadedReels, ...SMALL_VIDEOS];
  }, [allUsers, dbTick]);

  // Filter videos based on selected filterTab & searchQuery
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleVideos = allReels.filter((video) => {
    const backedPost = video.postId ? db.getPosts().find((p) => p.id === video.postId) : undefined;
    const isLiked = backedPost ? Boolean(backedPost.reactions?.[currentUser.id]) : !!likedMap[video.id];
    const isSaved = backedPost ? Boolean(backedPost.isSaved) : !!savedMap[video.id];
    if (filterTab === 'liked' && !isLiked) return false;
    if (filterTab === 'saved' && !isSaved) return false;
    if (filterTab === 'shared' && !sharedMap[video.id]) return false;
    if (filterTab === 'watched' && !watchedMap[video.id]) return false;
    if (normalizedSearch) {
      const hay = `${video.title} ${video.author} ${video.category || ''}`.toLowerCase();
      if (!hay.includes(normalizedSearch)) return false;
    }
    return true;
  });

  const safeIndex = visibleVideos.length > 0 ? Math.min(currentIndex, visibleVideos.length - 1) : 0;
  const currentReel: VideoItem | undefined = visibleVideos[safeIndex] || visibleVideos[0];
  const currentPost = currentReel?.postId
    ? db.getPosts().find((p) => p.id === currentReel.postId)
    : undefined;

  const isAdmin = db.isAuthorizedAdmin(currentUser);
  const canDeleteCurrentReel = Boolean(
    currentReel?.postId && (currentReel.authorId === currentUser.id || isAdmin)
  );

  const getActiveVideoEl = (): HTMLVideoElement | null => {
    if (!currentReel?.id) return null;
    return videoRefsMap.current.get(currentReel.id) || null;
  };

  const scrollToIndex = (targetIdx: number, smooth = true) => {
    if (visibleVideos.length === 0) return;
    const clamped = Math.max(0, Math.min(visibleVideos.length - 1, targetIdx));
    const track = scrollContainerRef.current;
    setCurrentIndex(clamped);

    if (!track || track.clientHeight <= 0) return;
    programmaticTargetRef.current = clamped;
    if (programmaticTimerRef.current) {
      window.clearTimeout(programmaticTimerRef.current);
    }
    track.scrollTo({
      top: clamped * track.clientHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
    programmaticTimerRef.current = window.setTimeout(() => {
      programmaticTargetRef.current = null;
    }, smooth ? 420 : 60);
  };

  const handleTrackScroll = () => {
    const track = scrollContainerRef.current;
    if (!track || track.clientHeight <= 0 || visibleVideos.length === 0) return;
    const rawIdx = Math.round(track.scrollTop / track.clientHeight);
    const snappedIdx = Math.max(0, Math.min(visibleVideos.length - 1, rawIdx));

    if (programmaticTargetRef.current !== null) {
      if (snappedIdx === programmaticTargetRef.current) {
        programmaticTargetRef.current = null;
      } else {
        return;
      }
    }

    if (snappedIdx !== safeIndex) {
      setCurrentIndex(snappedIdx);
    }
  };

  // Pre-cache nearby reels when online & resolve cached Blob URLs when offline
  useEffect(() => {
    let active = true;
    const syncNearbyOfflineMedia = async () => {
      const targets = [
        visibleVideos[safeIndex],
        visibleVideos[safeIndex + 1],
        visibleVideos[safeIndex - 1],
      ].filter(Boolean);

      for (const item of targets) {
        if (!item?.videoUrl) continue;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const blobUrl = await getCachedBlobUrl(item.videoUrl);
          if (active && blobUrl) {
            setOfflineVideoUrls((prev) =>
              prev[item.id] === blobUrl ? prev : { ...prev, [item.id]: blobUrl }
            );
          }
        } else {
          void cacheSingleMediaUrl(item.videoUrl);
        }
      }
    };
    void syncNearbyOfflineMedia();

    const onOffline = () => void syncNearbyOfflineMedia();
    window.addEventListener('offline', onOffline);
    return () => {
      active = false;
      window.removeEventListener('offline', onOffline);
    };
  }, [safeIndex, visibleVideos]);

  // Step-by-step Back button support for SmallVideoView sheets/modals
  const prevSublayerOpenRef = useRef(false);
  useEffect(() => {
    const isAnyOpen = Boolean(
      showCommentSheet || showMoreModal || showStarsModal || channelPreviewReel || shareReelModal
    );
    if (isAnyOpen && !prevSublayerOpenRef.current) {
      window.dispatchEvent(new CustomEvent('juktora:push-sublayer'));
    }
    prevSublayerOpenRef.current = isAnyOpen;
  }, [showCommentSheet, showMoreModal, showStarsModal, channelPreviewReel, shareReelModal]);

  useEffect(() => {
    const handleCloseSublayer = (ev: Event) => {
      if (pendingLinkModal) {
        ev.preventDefault();
        setPendingLinkModal(null);
      } else if (shareReelModal) {
        ev.preventDefault();
        setShareReelModal(null);
      } else if (showStarsModal) {
        ev.preventDefault();
        setShowStarsModal(false);
      } else if (showCommentSheet) {
        ev.preventDefault();
        setShowCommentSheet(false);
      } else if (showMoreModal) {
        ev.preventDefault();
        setShowMoreModal(false);
      } else if (channelPreviewReel) {
        ev.preventDefault();
        setChannelPreviewReel(null);
      }
    };
    window.addEventListener('juktora:close-sublayer', handleCloseSublayer);
    return () => window.removeEventListener('juktora:close-sublayer', handleCloseSublayer);
  }, [pendingLinkModal, shareReelModal, showStarsModal, showCommentSheet, showMoreModal, channelPreviewReel]);

  // Mark reel as watched & play only the active video while pausing all others
  useEffect(() => {
    if (!currentReel?.id) return;
    setWatchedMap((prev) => ({ ...prev, [currentReel.id]: true }));
    setProgressPercent(0);
    setIsPlaying(true);

    videoRefsMap.current.forEach((vidEl, id) => {
      if (id !== currentReel.id && !vidEl.paused) {
        vidEl.pause();
      }
    });

    const vid = videoRefsMap.current.get(currentReel.id);
    if (vid) {
      vid.currentTime = 0;
      vid.playbackRate = playbackSpeed;
      vid.muted = isMuted;
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          const currentVid = videoRefsMap.current.get(currentReel.id);
          if (currentVid) {
            currentVid.muted = true;
            setIsMuted(true);
            currentVid.play().catch(() => {
              setIsPlaying(false);
            });
          }
        });
      }
    }
  }, [currentReel?.id, safeIndex]);

  // Keep scroll position aligned when window resizes or filter changes
  useEffect(() => {
    const onResize = () => {
      const track = scrollContainerRef.current;
      if (track && track.clientHeight > 0) {
        track.scrollTo({ top: safeIndex * track.clientHeight, behavior: 'auto' });
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [safeIndex]);

  // Sync mute & playback speed with active video element
  useEffect(() => {
    const vid = getActiveVideoEl();
    if (vid) {
      vid.muted = isMuted;
    }
  }, [isMuted, currentReel?.id]);

  useEffect(() => {
    const vid = getActiveVideoEl();
    if (vid) {
      vid.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, currentReel?.id]);

  // Keyboard up/down navigation for Reels
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        showCommentSheet ||
        showMoreModal ||
        showStarsModal ||
        channelPreviewReel ||
        shareReelModal ||
        pendingLinkModal
      )
        return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlayPause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    safeIndex,
    visibleVideos.length,
    showCommentSheet,
    showMoreModal,
    showStarsModal,
    channelPreviewReel,
    shareReelModal,
    pendingLinkModal,
  ]);

  const flashOverlay = (type: 'play' | 'pause' | 'heart') => {
    setPlayOverlayState(type);
    setTimeout(() => {
      setPlayOverlayState((prev) => (prev === type ? null : prev));
    }, 550);
  };

  const togglePlayPause = () => {
    const vid = getActiveVideoEl();
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
      setIsPlaying(true);
      flashOverlay('play');
    } else {
      vid.pause();
      setIsPlaying(false);
      flashOverlay('pause');
    }
  };

  const isCurrentLiked = currentPost
    ? Boolean(currentPost.reactions?.[currentUser.id])
    : !!(currentReel && likedMap[currentReel.id]);
  const isCurrentSaved = currentPost
    ? Boolean(currentPost.isSaved)
    : !!(currentReel && savedMap[currentReel.id]);

  const handleVideoSurfaceClick = () => {
    if (!currentReel) return;
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      if (!isCurrentLiked) {
        handleToggleLike(currentReel);
      }
      flashOverlay('heart');
      lastTapRef.current = 0;
      return;
    }
    lastTapRef.current = now;
    togglePlayPause();
  };

  const handleOuterWheelScroll = (e: React.WheelEvent) => {
    // If wheel happened directly inside the native scroll-snap track, let native TikTok scroll handle it
    if (scrollContainerRef.current && scrollContainerRef.current.contains(e.target as Node)) {
      return;
    }
    if (Math.abs(e.deltaY) < 30) return;
    const now = Date.now();
    if (now - outerWheelLockRef.current < 500) return;
    outerWheelLockRef.current = now;
    if (e.deltaY > 0) {
      handleNext();
    } else {
      handlePrev();
    }
  };

  const handleOpenCreatorProfile = (reel: VideoItem) => {
    if (reel.authorId && db.getUser(reel.authorId)) {
      onViewProfile(reel.authorId);
      return;
    }
    const normalizedAuthor = reel.author.trim().toLowerCase();
    const matchedUser =
      db.getAllUsers().find(
        (u) =>
          u.id === reel.author ||
          u.username.toLowerCase() === normalizedAuthor.replace(/\s+/g, '') ||
          u.name.toLowerCase() === normalizedAuthor
      ) ||
      allUsers.find(
        (u) =>
          u.id === reel.author ||
          u.username.toLowerCase() === normalizedAuthor.replace(/\s+/g, '') ||
          u.name.toLowerCase() === normalizedAuthor
      );

    if (matchedUser) {
      onViewProfile(matchedUser.id);
      return;
    }

    const matchedPage: Page | undefined = db
      .getPages()
      .find((pg) => pg.name.toLowerCase() === normalizedAuthor);
    if (matchedPage && onViewPage) {
      onViewPage(matchedPage.id);
      return;
    }

    setChannelPreviewReel(reel);
  };

  const handleToggleSubscribe = (reel: VideoItem) => {
    if (reel.authorId && reel.authorId !== currentUser.id && db.getUser(reel.authorId)) {
      const following = db.toggleFollowUser(reel.authorId);
      setSubscribedMap((prev) => ({ ...prev, [reel.author]: following }));
      showToast(following ? `Subscribed to ${reel.author}` : `Unsubscribed from ${reel.author}`);
      return;
    }
    const next = !subscribedMap[reel.author];
    setSubscribedMap((prev) => ({ ...prev, [reel.author]: next }));
    showToast(next ? `Subscribed to ${reel.author}` : `Unsubscribed from ${reel.author}`);
  };

  const handleToggleLike = (reel: VideoItem) => {
    if (reel.postId) {
      const existingPost = db.getPosts().find((p) => p.id === reel.postId);
      const wasLiked = Boolean(existingPost?.reactions?.[currentUser.id]);
      db.reactToPost(reel.postId, 'love');
      setDbTick((n) => n + 1);
      showToast(wasLiked ? 'Removed like' : 'Liked Reel');
      return;
    }
    const isCurrentlyLiked = !!likedMap[reel.id];
    setLikedMap((prev) => ({ ...prev, [reel.id]: !isCurrentlyLiked }));
    setLikeCounts((prev) => ({
      ...prev,
      [reel.id]: Math.max(0, (prev[reel.id] ?? reel.likes ?? 0) + (isCurrentlyLiked ? -1 : 1)),
    }));
    showToast(isCurrentlyLiked ? 'Removed like' : 'Liked Reel');
  };

  const handleToggleSave = (reel: VideoItem) => {
    if (reel.postId) {
      const savedNow = db.toggleSavePost(reel.postId);
      setDbTick((n) => n + 1);
      showToast(savedNow ? 'Saved Reel' : 'Removed from Saved');
      return;
    }
    const isSaved = !!savedMap[reel.id];
    setSavedMap((prev) => ({ ...prev, [reel.id]: !isSaved }));
    showToast(isSaved ? 'Removed from Saved' : 'Saved Reel');
  };

  const getReelShareUrl = (reel: VideoItem) =>
    reel.postId
      ? `${window.location.origin}/#post-${reel.postId}`
      : `${window.location.origin}/?tab=small_video#reel-${reel.id}`;

  const markReelShared = (reel: VideoItem) => {
    if (reel.postId) {
      db.sharePost(reel.postId);
      setDbTick((n) => n + 1);
    }
    setSharedMap((prev) => ({ ...prev, [reel.id]: true }));
  };

  const handleOpenShareModal = (reel: VideoItem) => {
    const groups = db.getGroups();
    setShareCaption('');
    setSharePrivacy('public');
    setMessengerShareQuery('');
    setSentMessengerIds({});
    setShowShareGroupPicker(false);
    setSelectedShareGroupId(groups[0]?.id || '');
    setShareReelModal(reel);
  };

  const handleShareReelToFeed = () => {
    if (!shareReelModal) return;
    const reel = shareReelModal;
    const trimmedCaption = shareCaption.trim();
    const combinedContent = trimmedCaption
      ? `${trimmedCaption}\n\n🎬 [Shared Reel from ${reel.author}]: ${reel.title}`
      : `🎬 [Shared Reel from ${reel.author}]: ${reel.title}`;
    const extUrls = extractExternalUrls(trimmedCaption);

    const commitShare = (permitToken?: string) => {
      markReelShared(reel);
      db.createPost({
        content: combinedContent,
        mediaUrl: reel.videoUrl || reel.thumbnail,
        mediaType: reel.videoUrl ? 'video' : 'image',
        mediaDuration: reel.duration,
        videoFormat: 'reel',
        privacy: sharePrivacy,
        ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
      });
      setShareReelModal(null);
      setShareCaption('');
      showToast('Reel shared to your Feed');
    };

    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => commitShare(permitToken),
      });
      return;
    }
    commitShare();
  };

  const handleShareReelToStory = () => {
    if (!shareReelModal) return;
    const reel = shareReelModal;
    const trimmedCaption = shareCaption.trim();
    const extUrls = extractExternalUrls(trimmedCaption);

    const commitStory = () => {
      markReelShared(reel);
      db.createStory(
        reel.videoUrl || reel.thumbnail || currentUser.avatar,
        trimmedCaption || `🎬 ${reel.author}: ${reel.title.slice(0, 60)}`
      );
      setShareReelModal(null);
      showToast('Reel shared to your Story');
    };

    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: () => commitStory(),
      });
      return;
    }
    commitStory();
  };

  const handleShareReelToGroup = () => {
    if (!shareReelModal || !selectedShareGroupId) return;
    const reel = shareReelModal;
    const trimmedCaption = shareCaption.trim();
    const combinedContent = trimmedCaption
      ? `${trimmedCaption}\n\n🎬 [Shared Reel from ${reel.author}]: ${reel.title}`
      : `🎬 [Shared Reel from ${reel.author}]: ${reel.title}`;
    const extUrls = extractExternalUrls(trimmedCaption);

    const commitGroup = (permitToken?: string) => {
      markReelShared(reel);
      db.createPost({
        content: combinedContent,
        mediaUrl: reel.videoUrl || reel.thumbnail,
        mediaType: reel.videoUrl ? 'video' : 'image',
        mediaDuration: reel.duration,
        videoFormat: 'reel',
        privacy: 'public',
        groupId: selectedShareGroupId,
        ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
      });
      setShareReelModal(null);
      showToast('Reel shared to group');
    };

    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => commitGroup(permitToken),
      });
      return;
    }
    commitGroup();
  };

  const handleSendReelInMessenger = (targetUserId: string) => {
    if (!shareReelModal) return;
    const reel = shareReelModal;
    const trimmedCaption = shareCaption.trim();
    const msgText = trimmedCaption
      ? `${trimmedCaption}\n🎬 Reel by ${reel.author}: "${reel.title.slice(0, 80)}"`
      : `🎬 Shared a Reel by ${reel.author}: "${reel.title.slice(0, 80)}"`;
    const extUrls = extractExternalUrls(trimmedCaption);

    const commitMessenger = (permitToken?: string) => {
      markReelShared(reel);
      db.getOrCreateConversation(targetUserId);
      db.sendMessage(
        currentUser.id,
        targetUserId,
        msgText,
        reel.videoUrl || reel.thumbnail,
        undefined,
        reel.duration,
        {
          mediaType: reel.videoUrl ? 'video' : 'image',
          ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
        }
      );
      setSentMessengerIds((prev) => ({ ...prev, [targetUserId]: true }));
      showToast('Sent in Messenger');
    };

    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => commitMessenger(permitToken),
      });
      return;
    }
    commitMessenger();
  };

  const handleCopyReelLink = (reel: VideoItem, customMsg = 'Reel link copied to clipboard') => {
    markReelShared(reel);
    navigator.clipboard?.writeText?.(getReelShareUrl(reel)).catch(() => {});
    showToast(customMsg);
  };

  const handleDeleteCurrentReel = () => {
    if (!currentReel?.postId) return;
    db.deletePost(currentReel.postId);
    setShowMoreModal(false);
    setDbTick((n) => n + 1);
    showToast('Video permanently deleted');
  };

  const handleNext = () => {
    if (visibleVideos.length <= 1) return;
    if (safeIndex < visibleVideos.length - 1) {
      scrollToIndex(safeIndex + 1, true);
    } else {
      scrollToIndex(0, true);
    }
  };

  const handlePrev = () => {
    if (visibleVideos.length <= 1) return;
    if (safeIndex > 0) {
      scrollToIndex(safeIndex - 1, true);
    } else {
      scrollToIndex(visibleVideos.length - 1, true);
    }
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !currentReel) return;

    const check = checkContentModeration(newComment);
    if (!check.isClean) {
      setModerationWarning(check.reason || 'Abusive language is strictly prohibited.');
      return;
    }
    setModerationWarning('');

    if (currentReel.postId) {
      db.addComment(currentReel.postId, newComment.trim());
      setNewComment('');
      setDbTick((n) => n + 1);
      showToast('Comment posted');
      return;
    }

    const existing = commentsMap[currentReel.id] || [];
    setCommentsMap({
      ...commentsMap,
      [currentReel.id]: [
        {
          author: currentUser.name,
          avatar: currentUser.avatar,
          text: newComment.trim(),
          time: 'Just now',
        },
        ...existing,
      ],
    });
    setNewComment('');
    showToast('Comment posted');
  };

  const isCreatorSubscribed = Boolean(
    (currentReel?.authorId && db.isFollowingUser(currentReel.authorId)) ||
      subscribedMap[currentReel?.author || '']
  );

  const mergedComments = useMemo(() => {
    if (currentPost) {
      return (currentPost.comments || [])
        .filter((c) => c.moderationStatus !== 'removed')
        .map((c) => {
          const u = db.getUser(c.authorId) || allUsers.find((usr) => usr.id === c.authorId);
          return {
            author: u?.name || 'Member',
            avatar: u?.avatar,
            text: c.text,
            time: 'Saved',
          };
        })
        .reverse();
    }
    return currentReel ? commentsMap[currentReel.id] || [] : [];
  }, [currentPost, commentsMap, currentReel?.id, allUsers, dbTick]);

  const currentLikesTotal = currentPost
    ? Object.keys(currentPost.reactions || {}).length
    : currentReel
    ? likeCounts[currentReel.id] ?? currentReel.likes ?? 0
    : 0;
  const currentCommentsTotal = currentPost
    ? currentPost.comments?.length || currentPost.commentsCount || 0
    : currentReel
    ? (currentReel.comments || 0) + (commentsMap[currentReel.id]?.length || 0)
    : 0;
  const currentStarsTotal = currentReel
    ? db.getMediaStars(currentReel.postId || currentReel.id).count
    : 0;

  const currentSharesTotal = currentPost?.sharesCount || 0;
  const allGroups = useMemo(() => db.getGroups(), [dbTick]);
  const messengerCandidates = useMemo(() => {
    const q = messengerShareQuery.trim().toLowerCase();
    const myFriendsSet = new Set(currentUser.friendIds || []);
    return allUsers
      .filter((u) => u.id !== currentUser.id && u.accountStatus !== 'banned')
      .filter((u) => !q || u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q))
      .sort((a, b) => {
        const aFriend = myFriendsSet.has(a.id) ? 1 : 0;
        const bFriend = myFriendsSet.has(b.id) ? 1 : 0;
        if (aFriend !== bFriend) return bFriend - aFriend;
        return Number(Boolean(b.isActive)) - Number(Boolean(a.isActive));
      })
      .slice(0, 20);
  }, [allUsers, currentUser.id, currentUser.friendIds, messengerShareQuery]);

  return (
    <div
      onWheel={handleOuterWheelScroll}
      className="max-w-3xl mx-auto w-full h-full min-h-0 overflow-hidden select-none flex flex-col items-center px-1"
    >
      {/* Stationary Compact Filter Strip + Inline Feedback */}
      <div className="w-full max-w-[420px] px-1 mb-1.5 shrink-0 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: 'For You' },
              { id: 'liked', label: 'Liked' },
              { id: 'saved', label: 'Saved' },
              { id: 'shared', label: 'Shared' },
              { id: 'watched', label: 'Watched' },
            ] as { id: VideoFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setFilterTab(tab.id);
                setCurrentIndex(0);
                scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
              }}
              className={`px-3 py-1 rounded-full text-[13px] font-semibold transition-colors cursor-pointer shrink-0 ${
                filterTab === tab.id
                  ? 'bg-[#E7F3FF] text-[#1877F2]'
                  : 'bg-[#242526] text-[#E4E6EB] hover:bg-[#3A3B3C] border border-[#3E4042]/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {toastMessage ? (
          <span className="px-2.5 py-1 rounded-md bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[12px] font-semibold flex items-center gap-1 shrink-0">
            <Check className="w-3.5 h-3.5" />
            <span className="truncate max-w-[130px]">{toastMessage}</span>
          </span>
        ) : (
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={handlePrev}
              disabled={visibleVideos.length <= 1}
              className="w-6 h-6 rounded-md bg-[#242526] border border-slate-700/80 text-slate-300 disabled:opacity-40 hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              title="Previous Reel"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleNext}
              disabled={visibleVideos.length <= 1}
              className="w-6 h-6 rounded-md bg-[#242526] border border-slate-700/80 text-slate-300 disabled:opacity-40 hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              title="Next Reel"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {!currentReel || visibleVideos.length === 0 ? (
        <div className="w-full max-w-[420px] flex-1 min-h-0 max-h-[715px] bg-[#18191a] rounded-2xl border border-slate-800 flex flex-col items-center justify-center p-6 text-center text-white">
          <Clock className="w-10 h-10 text-slate-600 mb-2.5" />
          <h3 className="text-sm font-bold">
            {filterTab === 'all' ? 'No user videos uploaded yet' : 'No Reels in this tab yet'}
          </h3>
          <p className="text-xs text-slate-400 mt-1 mb-4 max-w-[240px]">
            {filterTab === 'all' && 'Videos posted by members will appear here.'}
            {filterTab === 'liked' && 'Tap Like on any Reel to find it here.'}
            {filterTab === 'saved' && 'Tap Save on any Reel to bookmark it here.'}
            {filterTab === 'shared' && 'Shared Reels will appear here.'}
            {filterTab === 'watched' && 'Your watched Reels will appear here.'}
          </p>
          {filterTab !== 'all' && (
            <button
              onClick={() => {
                setFilterTab('all');
                setCurrentIndex(0);
                scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
              }}
              className="px-4 py-1.5 bg-white text-slate-950 hover:bg-slate-200 rounded-lg text-xs font-bold cursor-pointer"
            >
              Show All Reels
            </button>
          )}
        </div>
      ) : (
        /* Stationary 9:16 Reels Frame — ONLY the inner TikTok video track scrolls vertically */
        <div className="relative w-full max-w-[420px] flex-1 min-h-0 max-h-[730px] bg-black rounded-2xl overflow-hidden shadow-2xl border border-slate-800/90 flex flex-col justify-between">
          {/* TikTok-Style Vertical Snap-Scrolling Video Track */}
          <div
            ref={scrollContainerRef}
            onScroll={handleTrackScroll}
            className="absolute inset-0 z-10 w-full h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar overscroll-y-contain"
          >
            {visibleVideos.map((reel, idx) => {
              const isActive = idx === safeIndex;
              const isNear = Math.abs(idx - safeIndex) <= 1;
              const reelBackedPost = reel.postId
                ? db.getPosts().find((p) => p.id === reel.postId)
                : undefined;
              const canDownloadReel = Boolean(
                reel.authorId === currentUser.id || reelBackedPost?.allowDownload
              );
              return (
                <div
                  key={reel.id}
                  data-reel-index={idx}
                  onClick={handleVideoSurfaceClick}
                  onContextMenu={(e) => {
                    if (!canDownloadReel) e.preventDefault();
                  }}
                  className="relative w-full h-full snap-start snap-always shrink-0 bg-black overflow-hidden cursor-pointer"
                >
                  {reel.videoUrl && isNear ? (
                    <video
                      ref={(el) => {
                        if (el) {
                          videoRefsMap.current.set(reel.id, el);
                        } else {
                          videoRefsMap.current.delete(reel.id);
                        }
                      }}
                      src={offlineVideoUrls[reel.id] || reel.videoUrl}
                      poster={reel.thumbnail}
                      playsInline
                      autoPlay={isActive}
                      loop={!autoScrollNext || visibleVideos.length <= 1}
                      muted={!isActive || isMuted}
                      preload={isActive ? 'auto' : 'metadata'}
                      controlsList={canDownloadReel ? undefined : 'nodownload noremoteplayback'}
                      disablePictureInPicture={!canDownloadReel}
                      draggable={false}
                      onContextMenu={(e) => {
                        if (!canDownloadReel) e.preventDefault();
                      }}
                      onPlay={() => {
                        if (isActive) setIsPlaying(true);
                      }}
                      onPause={() => {
                        if (isActive) setIsPlaying(false);
                      }}
                      onTimeUpdate={(e) => {
                        if (!isActive) return;
                        const vid = e.currentTarget;
                        if (vid.duration > 0) {
                          setProgressPercent((vid.currentTime / vid.duration) * 100);
                        }
                      }}
                      onEnded={() => {
                        if (isActive && autoScrollNext && visibleVideos.length > 1) {
                          handleNext();
                        }
                      }}
                      className={`w-full h-full ${
                        fitContain ? 'object-contain' : 'object-cover'
                      } bg-black pointer-events-none select-none`}
                    />
                  ) : (
                    <img
                      src={reel.thumbnail}
                      alt={reel.title}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onContextMenu={(e) => {
                        if (!canDownloadReel) e.preventDefault();
                      }}
                      className={`w-full h-full ${
                        fitContain ? 'object-contain' : 'object-cover'
                      } bg-black pointer-events-none select-none`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Stationary Top & Bottom Gradient Scrim */}
          <div className="absolute inset-x-0 top-0 h-20 z-15 bg-gradient-to-b from-black/60 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-44 z-15 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />

          {/* Center Tap Feedback (Play / Pause / Double-tap Like) */}
          {playOverlayState && (
            <div className="absolute inset-0 z-25 flex items-center justify-center pointer-events-none">
              <div className="w-14 h-14 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white shadow-xl animate-in zoom-in-75 duration-150">
                {playOverlayState === 'heart' ? (
                  <Heart className="w-7 h-7 text-rose-500 fill-rose-500" />
                ) : playOverlayState === 'pause' ? (
                  <Pause className="w-6 h-6 fill-white stroke-none" />
                ) : (
                  <Play className="w-6 h-6 fill-white stroke-none ml-0.5" />
                )}
              </div>
            </div>
          )}

          {/* Paused Persistent Subtle Play Badge (pointer-events-none on backdrop so swiping still scrolls!) */}
          {!isPlaying && !playOverlayState && (
            <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlayPause();
                }}
                className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white border border-white/15 pointer-events-auto cursor-pointer"
                aria-label="Play Reel"
              >
                <Play className="w-5 h-5 fill-white stroke-none ml-0.5" />
              </button>
            </div>
          )}

          {/* Exit Clear Mode Floating Button */}
          {isClearMode && (
            <button
              onClick={() => setIsClearMode(false)}
              className="absolute top-3 left-3 z-40 px-2.5 py-1 rounded-lg bg-black/65 hover:bg-black/85 text-white text-[11px] font-semibold border border-white/20 backdrop-blur-md flex items-center gap-1 cursor-pointer"
            >
              <Eye className="w-3 h-3 text-emerald-400" />
              <span>Exit Clear</span>
            </button>
          )}

          {/* Compact Top Overlay Inside Reel */}
          {!isClearMode && (
            <div className="relative z-20 px-3 pt-2.5 flex items-center justify-between text-white pointer-events-none">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-white/90 drop-shadow-sm">
                {currentPost?.isLiveStream && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                    LIVE REPLAY
                  </span>
                )}
                {playbackSpeed !== 1 && (
                  <span className="px-1.5 py-0.5 rounded bg-black/50 text-[10px]">
                    {playbackSpeed}x
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFitContain((v) => !v);
                  }}
                  className="w-7 h-7 bg-black/45 hover:bg-black/70 rounded-full backdrop-blur-xs text-white flex items-center justify-center cursor-pointer transition-colors border border-white/10"
                  title={fitContain ? 'Fill vertical screen' : 'Fit full video frame'}
                >
                  {fitContain ? (
                    <Maximize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Minimize2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsMuted(!isMuted);
                  }}
                  className="w-7 h-7 bg-black/45 hover:bg-black/70 rounded-full backdrop-blur-xs text-white flex items-center justify-center cursor-pointer transition-colors border border-white/10"
                  title={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Closed Captions Overlay */}
          {showCaptions && !isClearMode && (
            <div className="absolute bottom-24 left-3 right-14 z-20 pointer-events-none">
              <span className="inline-block bg-black/75 backdrop-blur-xs text-white text-[11px] px-2 py-0.5 rounded font-medium">
                {currentReel.title}
              </span>
            </div>
          )}

          {/* Facebook Reels Right Action Rail */}
          {!isClearMode && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-2.5 bottom-4 z-20 flex flex-col items-center gap-2.5 text-white"
            >
              {/* 1. Like */}
              <button
                onClick={() => handleToggleLike(currentReel)}
                className="flex flex-col items-center gap-1 cursor-pointer group"
                title="Like"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-transform active:scale-115 backdrop-blur-xs border ${
                    isCurrentLiked
                      ? 'bg-rose-600 border-rose-400/50 text-white'
                      : 'bg-black/45 hover:bg-black/65 border-white/15 text-white'
                  }`}
                >
                  <Heart
                    className={`w-[18px] h-[18px] ${isCurrentLiked ? 'fill-white stroke-none' : ''}`}
                  />
                </div>
                <span className="text-[12px] leading-none font-semibold drop-shadow-md tabular-nums">
                  {formatCompactCount(currentLikesTotal)}
                </span>
              </button>

              {/* 2. Comments */}
              <button
                onClick={() => setShowCommentSheet(true)}
                className="flex flex-col items-center gap-1 cursor-pointer group"
                title="Comments"
              >
                <div className="w-9 h-9 bg-black/45 hover:bg-black/65 border border-white/15 rounded-full flex items-center justify-center text-white backdrop-blur-xs transition-transform active:scale-110">
                  <MessageCircle className="w-[18px] h-[18px]" />
                </div>
                <span className="text-[12px] leading-none font-semibold drop-shadow-md tabular-nums">
                  {formatCompactCount(currentCommentsTotal)}
                </span>
              </button>

              {/* 3. Facebook Share (Opens Authentic Facebook Share Sheet) */}
              <button
                onClick={() => handleOpenShareModal(currentReel)}
                className="flex flex-col items-center gap-1 cursor-pointer group"
                title="Share"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-xs border transition-transform active:scale-110 ${
                    sharedMap[currentReel.id]
                      ? 'bg-[#1877F2] border-blue-400/50 text-white'
                      : 'bg-black/45 hover:bg-black/65 border-white/15 text-white'
                  }`}
                >
                  <FacebookShareArrowIcon
                    className="w-5 h-5"
                    filled={Boolean(sharedMap[currentReel.id])}
                  />
                </div>
                <span className="text-[12px] leading-none font-semibold drop-shadow-md tabular-nums">
                  {currentSharesTotal > 0 ? formatCompactCount(currentSharesTotal) : 'Share'}
                </span>
              </button>

              {/* 4. Save */}
              <button
                onClick={() => handleToggleSave(currentReel)}
                className="flex flex-col items-center gap-1 cursor-pointer group"
                title="Save"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-xs border transition-transform active:scale-110 ${
                    isCurrentSaved
                      ? 'bg-amber-500 border-amber-300/60 text-white'
                      : 'bg-black/45 hover:bg-black/65 border-white/15 text-white'
                  }`}
                >
                  <Bookmark
                    className={`w-[18px] h-[18px] ${isCurrentSaved ? 'fill-white stroke-none' : ''}`}
                  />
                </div>
                <span className="text-[12px] leading-none font-semibold drop-shadow-md">
                  {isCurrentSaved ? 'Saved' : 'Save'}
                </span>
              </button>

              {/* 5. Star */}
              <button
                onClick={() => setShowStarsModal(true)}
                className="flex flex-col items-center gap-1 cursor-pointer group"
                title="Give Stars"
              >
                <div className="w-9 h-9 bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/45 rounded-full flex items-center justify-center text-amber-300 backdrop-blur-xs transition-transform active:scale-110">
                  <FacebookStarIcon className="w-[18px] h-[18px]" />
                </div>
                <span className="text-[12px] leading-none font-semibold text-amber-300 drop-shadow-md tabular-nums">
                  {currentStarsTotal > 0 ? formatCompactCount(currentStarsTotal) : 'Star'}
                </span>
              </button>

              {/* 6. More */}
              <button
                onClick={() => setShowMoreModal(true)}
                className="flex flex-col items-center gap-0.5 cursor-pointer"
                title="More options"
              >
                <div className="w-8 h-8 bg-black/45 hover:bg-black/65 border border-white/15 rounded-full flex items-center justify-center text-white backdrop-blur-xs">
                  <MoreHorizontal className="w-4 h-4" />
                </div>
              </button>
            </div>
          )}

          {/* Stationary Bottom-Left Creator Row: PROFILE BEFORE NAME + Follow + Caption */}
          {!isClearMode && (
            <div className="relative z-20 px-3.5 pb-4 pt-2 pr-14 text-white space-y-1.5 pointer-events-none">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenCreatorProfile(currentReel);
                  }}
                  className="flex items-center gap-2 min-w-0 group cursor-pointer text-left pointer-events-auto"
                  title={`View ${currentReel.author}'s profile`}
                >
                  <img
                    src={currentReel.channelAvatar || currentReel.thumbnail}
                    alt={currentReel.author}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover ring-1.5 ring-white/85 shrink-0 group-hover:scale-105 transition-transform"
                  />
                  <span className="font-semibold text-[15px] text-white group-hover:underline truncate drop-shadow-md">
                    {currentReel.author}
                  </span>
                  <BadgeCheck className="w-4 h-4 text-[#4599FF] shrink-0" />
                </button>

                {currentReel.authorId !== currentUser.id && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleSubscribe(currentReel);
                    }}
                    className={`px-3 py-1 rounded-md text-[13px] font-semibold transition-colors cursor-pointer shrink-0 pointer-events-auto ${
                      isCreatorSubscribed
                        ? 'bg-white/20 text-white border border-white/30'
                        : 'border border-white/85 bg-black/30 hover:bg-white/20 text-white'
                    }`}
                  >
                    {isCreatorSubscribed ? 'Following' : 'Follow'}
                  </button>
                )}
              </div>

              <p className="text-[14px] text-white/95 line-clamp-2 leading-snug drop-shadow-md">
                {currentReel.title}
              </p>
            </div>
          )}

          {/* Stationary Bottom Reels Progress Scrubber */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              const vid = getActiveVideoEl();
              if (!vid || !vid.duration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
              vid.currentTime = pct * vid.duration;
              setProgressPercent(pct * 100);
            }}
            className="absolute bottom-0 left-0 right-0 h-1 hover:h-1.5 bg-white/25 z-30 cursor-pointer transition-all"
          >
            <div
              className="h-full bg-white transition-[width] duration-100"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Creator Channel Quick Profile Fixed Modal */}
      {channelPreviewReel && (
        <div
          onClick={() => setChannelPreviewReel(null)}
          className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#242526] border border-slate-700 w-full max-w-sm rounded-2xl p-5 text-white shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={channelPreviewReel.channelAvatar || channelPreviewReel.thumbnail}
                  alt={channelPreviewReel.author}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover ring-2 ring-slate-600 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-extrabold text-base text-white flex items-center gap-1 truncate">
                    <span className="truncate">{channelPreviewReel.author}</span>
                    <BadgeCheck className="w-4 h-4 text-[#4599FF] shrink-0" />
                  </h3>
                  <p className="text-xs text-slate-400">
                    {channelPreviewReel.channelSubscribers || 'Creator Channel'} ·{' '}
                    {channelPreviewReel.views}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setChannelPreviewReel(null)}
                className="p-1 rounded-full hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleToggleSubscribe(channelPreviewReel)}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  subscribedMap[channelPreviewReel.author]
                    ? 'bg-slate-700 text-white'
                    : 'bg-white text-slate-950 hover:bg-slate-200'
                }`}
              >
                {subscribedMap[channelPreviewReel.author] ? 'Subscribed ✓' : 'Subscribe'}
              </button>
              <button
                onClick={() => {
                  setChannelPreviewReel(null);
                  setShowStarsModal(true);
                }}
                className="px-4 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FacebookStarIcon className="w-3.5 h-3.5" />
                <span>Give Stars</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MORE OPTIONS FIXED MODAL (Includes Author Delete & Admin Suspend/Remove) */}
      {showMoreModal && (
        <div
          onClick={() => setShowMoreModal(false)}
          className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#242526] border border-slate-700 w-full max-w-md rounded-2xl p-4 shadow-2xl text-white space-y-3.5 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-700">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-400" />
                <h3 className="font-bold text-sm text-white">Reel Options</h3>
              </div>
              <button
                onClick={() => setShowMoreModal(false)}
                className="p-1 hover:bg-slate-700 rounded-full text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Playback Speed */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-emerald-400" />
                <span>Playback Speed</span>
              </label>
              <div className="grid grid-cols-6 gap-1 pt-0.5">
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => (
                  <button
                    key={speed}
                    onClick={() => {
                      setPlaybackSpeed(speed);
                      showToast(`Speed: ${speed}x`);
                    }}
                    className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      playbackSpeed === speed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {speed}x
                  </button>
                ))}
              </div>
            </div>

            {/* Quality Settings */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                <span>Quality</span>
              </label>
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                {['Auto (1080p)', '1080p HD', '720p HD', 'Data Saver 360p'].map((q) => (
                  <button
                    key={q}
                    onClick={() => {
                      setVideoQuality(q);
                      showToast(`Quality: ${q}`);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-left flex items-center justify-between cursor-pointer ${
                      videoQuality === q
                        ? 'bg-emerald-600/25 border border-emerald-500 text-white'
                        : 'bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <span>{q}</span>
                    {videoQuality === q && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Captions Toggle */}
            <div className="flex items-center justify-between p-2.5 bg-slate-800 rounded-xl border border-slate-700">
              <div className="flex items-center gap-2">
                <Subtitles className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-semibold text-white">Closed Captions (CC)</span>
              </div>
              <button
                onClick={() => setShowCaptions(!showCaptions)}
                className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer ${
                  showCaptions ? 'bg-emerald-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 bg-white rounded-full absolute top-0.75 transition-transform ${
                    showCaptions ? 'left-5.5' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Auto-scroll */}
            <div className="flex items-center justify-between p-2.5 bg-slate-800 rounded-xl border border-slate-700">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-semibold text-white">Auto-scroll Next Reel</span>
              </div>
              <button
                onClick={() => setAutoScrollNext(!autoScrollNext)}
                className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer ${
                  autoScrollNext ? 'bg-emerald-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 bg-white rounded-full absolute top-0.75 transition-transform ${
                    autoScrollNext ? 'left-5.5' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Permanent Video Management: Author / Authorized Delete */}
            {canDeleteCurrentReel && currentReel?.postId && (
              <div className="pt-2 border-t border-slate-700 space-y-2">
                <button
                  onClick={handleDeleteCurrentReel}
                  className="w-full px-3 py-2 rounded-xl bg-red-950/45 hover:bg-red-900/60 border border-red-800/70 text-red-300 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-red-400 shrink-0" />
                  <span>Delete Video Permanently</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={() => {
                  setIsClearMode(true);
                  setShowMoreModal(false);
                }}
                className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5 text-emerald-400" />
                <span>Clear Mode</span>
              </button>
              <button
                onClick={() => setShowMoreModal(false)}
                className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Comments Fixed Centered Modal */}
      {showCommentSheet && (
        <div
          onClick={() => setShowCommentSheet(false)}
          className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#242526] border border-[#3E4042] w-full max-w-md rounded-2xl p-4 max-h-[75vh] flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-[#3E4042]">
              <h3 className="font-semibold text-[16px] text-[#E4E6EB]">
                Comments ({currentCommentsTotal})
              </h3>
              <button
                onClick={() => setShowCommentSheet(false)}
                className="w-8 h-8 rounded-full bg-[#3A3B3C] hover:bg-[#4E4F50] flex items-center justify-center text-[#B0B3B8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {moderationWarning && (
              <div className="p-2.5 mt-2 rounded-xl bg-red-950/40 border border-red-800 text-red-400 text-[13px]">
                {moderationWarning}
              </div>
            )}

            <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
              {mergedComments.length === 0 ? (
                <p className="text-center text-[14px] text-[#B0B3B8] py-8">
                  No comments yet. Start the conversation!
                </p>
              ) : (
                mergedComments.map((c, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    {c.avatar ? (
                      <img
                        src={c.avatar}
                        alt={c.author}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#3A3B3C] text-white font-semibold text-[13px] flex items-center justify-center shrink-0">
                        {c.author[0]}
                      </div>
                    )}
                    <div className="bg-[#3A3B3C] px-3.5 py-2 rounded-2xl flex-1 min-w-0">
                      <p className="font-semibold text-[#E4E6EB] text-[13px]">
                        {c.author}{' '}
                        <span className="font-normal text-[#B0B3B8] text-[12px] ml-1">{c.time}</span>
                      </p>
                      <p className="text-[#E4E6EB] text-[15px] leading-snug mt-0.5 break-words">{c.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleAddComment}
              className="pt-2.5 flex items-center gap-2 border-t border-[#3E4042]"
            >
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <input
                type="text"
                placeholder="Write a comment..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                className="flex-1 bg-[#3A3B3C] border border-transparent focus:border-[#1877F2] rounded-full px-4 py-2 text-[15px] outline-hidden text-[#E4E6EB] placeholder-[#B0B3B8]"
              />
              <button
                type="submit"
                disabled={!newComment.trim()}
                className="px-4 py-2 bg-[#1877F2] hover:bg-[#166FE5] text-white rounded-full text-[14px] font-semibold disabled:opacity-40 transition-colors cursor-pointer"
              >
                Post
              </button>
            </form>
          </div>
        </div>
      )}

      {/* --- AUTHENTIC FACEBOOK REELS SHARE SHEET MODAL --- */}
      {shareReelModal && (
        <div
          onClick={() => setShareReelModal(null)}
          className="fixed inset-0 z-60 bg-black/75 flex items-end sm:items-center justify-center sm:p-4 backdrop-blur-xs select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#242526] w-full max-w-[500px] rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-[#3E4042] overflow-hidden flex flex-col max-h-[88vh] animate-in slide-in-from-bottom-4 duration-200"
          >
            {/* Facebook Share Header */}
            <div className="relative px-4 py-3.5 border-b border-slate-200 dark:border-[#3E4042] flex items-center justify-center">
              <h3 className="font-bold text-[17px] text-[#050505] dark:text-[#E4E6EB]">
                Share
              </h3>
              <button
                type="button"
                onClick={() => setShareReelModal(null)}
                aria-label="Close Share"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#E4E6EB] dark:bg-[#3A3B3C] hover:bg-[#D8DADF] dark:hover:bg-[#4E4F50] flex items-center justify-center text-[#050505] dark:text-[#B0B3B8] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              {/* 1. Share to Feed Composer Card (Facebook Authentic) */}
              <div className="bg-[#F7F8FA] dark:bg-[#3A3B3C]/55 rounded-xl p-3.5 border border-slate-200/80 dark:border-[#3E4042] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={currentUser.avatar}
                      alt={currentUser.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-[15px] text-[#050505] dark:text-[#E4E6EB] truncate leading-tight">
                        {currentUser.name}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="px-2 py-0.5 rounded-md bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[12px] font-semibold text-[#050505] dark:text-[#E4E6EB]">
                          Feed
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSharePrivacy((prev) => (prev === 'public' ? 'friends' : 'public'))
                          }
                          className="px-2 py-0.5 rounded-md bg-[#E4E6EB] dark:bg-[#3A3B3C] hover:bg-[#D8DADF] dark:hover:bg-[#4E4F50] text-[12px] font-semibold text-[#050505] dark:text-[#E4E6EB] inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          {sharePrivacy === 'public' ? (
                            <>
                              <Globe className="w-3 h-3" />
                              <span>Public</span>
                            </>
                          ) : (
                            <>
                              <Users className="w-3 h-3" />
                              <span>Friends</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Mini Reel Thumbnail Preview */}
                  <div className="relative w-11 h-14 rounded-lg overflow-hidden bg-black border border-white/15 shrink-0">
                    <img
                      src={shareReelModal.thumbnail || shareReelModal.channelAvatar || currentUser.avatar}
                      alt={shareReelModal.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-black/70 flex items-center justify-center">
                      <FacebookReelsIcon className="w-2.5 h-2.5 text-white" active />
                    </div>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={shareCaption}
                  onChange={(e) => setShareCaption(e.target.value)}
                  placeholder="Say something about this reel..."
                  className="w-full bg-transparent resize-none text-[15px] text-[#050505] dark:text-[#E4E6EB] placeholder-[#65676B] dark:placeholder-[#B0B3B8] outline-hidden leading-snug"
                />

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={handleShareReelToFeed}
                    className="px-5 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] active:scale-[0.99] text-white font-semibold text-[15px] transition-all cursor-pointer shadow-xs"
                  >
                    Share now
                  </button>
                </div>
              </div>

              {/* 2. Send in Messenger Section */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[15px] text-[#050505] dark:text-[#E4E6EB]">
                    Send in Messenger
                  </p>
                  <div className="relative w-44 sm:w-52">
                    <Search className="w-3.5 h-3.5 text-[#65676B] dark:text-[#B0B3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={messengerSearchInputRef}
                      type="text"
                      value={messengerShareQuery}
                      onChange={(e) => setMessengerShareQuery(e.target.value)}
                      placeholder="Search people..."
                      className="w-full bg-[#F0F2F5] dark:bg-[#3A3B3C] rounded-full pl-8 pr-3 py-1 text-[13px] text-[#050505] dark:text-[#E4E6EB] placeholder-[#65676B] dark:placeholder-[#B0B3B8] outline-hidden"
                    />
                  </div>
                </div>

                {messengerCandidates.length === 0 ? (
                  <p className="text-[13px] text-[#65676B] dark:text-[#B0B3B8] py-2">
                    No friends found matching your search.
                  </p>
                ) : (
                  <div className="flex items-start gap-2.5 overflow-x-auto pb-1.5 no-scrollbar">
                    {messengerCandidates.map((friend) => {
                      const isSent = Boolean(sentMessengerIds[friend.id]);
                      return (
                        <div
                          key={friend.id}
                          className="flex flex-col items-center gap-1.5 w-[72px] shrink-0"
                        >
                          <button
                            type="button"
                            onClick={() => handleSendReelInMessenger(friend.id)}
                            className="relative group cursor-pointer"
                            title={`Send to ${friend.name}`}
                          >
                            <img
                              src={friend.avatar}
                              alt={friend.name}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-full object-cover ring-1 ring-slate-200 dark:ring-[#3E4042] group-hover:scale-105 transition-transform"
                            />
                            {friend.isActive && (
                              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#242526]" />
                            )}
                          </button>
                          <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] truncate w-full text-center leading-tight">
                            {friend.name.split(' ')[0]}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSendReelInMessenger(friend.id)}
                            className={`px-2.5 py-0.5 rounded-md text-[12px] font-semibold transition-colors cursor-pointer ${
                              isSent
                                ? 'bg-emerald-500/20 text-emerald-500 dark:text-emerald-400'
                                : 'bg-[#E7F3FF] dark:bg-[#263951] hover:bg-[#DBE7F2] dark:hover:bg-[#2f4765] text-[#1877F2] dark:text-[#4599FF]'
                            }`}
                          >
                            {isSent ? 'Sent ✓' : 'Send'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Inline Group Selector (when user taps "Group" in Share to) */}
              {showShareGroupPicker && (
                <div className="p-3 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C]/70 border border-slate-200 dark:border-[#3E4042] space-y-2 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-semibold text-[#050505] dark:text-[#E4E6EB]">
                      Share to a group
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowShareGroupPicker(false)}
                      className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] hover:underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  {allGroups.length === 0 ? (
                    <p className="text-[13px] text-[#65676B] dark:text-[#B0B3B8]">
                      Join or create a group first to share Reels there.
                    </p>
                  ) : (
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedShareGroupId}
                        onChange={(e) => setSelectedShareGroupId(e.target.value)}
                        className="flex-1 bg-white dark:bg-[#242526] border border-slate-200 dark:border-[#3E4042] rounded-lg px-3 py-2 text-[14px] text-[#050505] dark:text-[#E4E6EB] outline-hidden"
                      >
                        {allGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleShareReelToGroup}
                        className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-[14px] font-semibold shrink-0 cursor-pointer"
                      >
                        Share
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 3. Share to (Facebook Destinations + Social Apps Strip) */}
              <div className="pt-2.5 border-t border-slate-200 dark:border-[#3E4042] space-y-2.5">
                <p className="font-semibold text-[15px] text-[#050505] dark:text-[#E4E6EB]">
                  Share to
                </p>
                <div className="flex items-start gap-3 overflow-x-auto pb-1 no-scrollbar">
                  {/* Messenger */}
                  <button
                    type="button"
                    onClick={() => {
                      if (messengerCandidates[0]) {
                        messengerSearchInputRef.current?.focus();
                        handleSendReelInMessenger(messengerCandidates[0].id);
                      } else {
                        handleCopyReelLink(
                          shareReelModal,
                          'Reel link copied — ready to paste in Messenger'
                        );
                        setShareReelModal(null);
                      }
                    }}
                    className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 group cursor-pointer"
                  >
                    <FbShareMessengerIcon className="w-12 h-12 transition-transform group-hover:scale-105" />
                    <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] text-center leading-tight">
                      Messenger
                    </span>
                  </button>

                  {/* WhatsApp */}
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `${shareReelModal.author} on Juktora Small Video: "${shareReelModal.title.slice(0, 90)}" ${getReelShareUrl(shareReelModal)}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markReelShared(shareReelModal)}
                    className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 group cursor-pointer"
                  >
                    <WhatsAppBrandIcon className="w-12 h-12 transition-transform group-hover:scale-105" />
                    <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] text-center leading-tight">
                      WhatsApp
                    </span>
                  </a>

                  {/* Your Story */}
                  <button
                    type="button"
                    onClick={handleShareReelToStory}
                    className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] flex items-center justify-center transition-transform group-hover:scale-105">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] text-center leading-tight">
                      Your story
                    </span>
                  </button>

                  {/* Copy Link */}
                  <button
                    type="button"
                    onClick={() => {
                      handleCopyReelLink(shareReelModal);
                      setShareReelModal(null);
                    }}
                    className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] flex items-center justify-center transition-transform group-hover:scale-105">
                      <Link2 className="w-5 h-5" />
                    </div>
                    <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] text-center leading-tight">
                      Copy link
                    </span>
                  </button>

                  {/* Group */}
                  <button
                    type="button"
                    onClick={() => setShowShareGroupPicker((prev) => !prev)}
                    className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 group cursor-pointer"
                  >
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center transition-transform group-hover:scale-105 ${
                        showShareGroupPicker
                          ? 'bg-[#1877F2] text-white'
                          : 'bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB]'
                      }`}
                    >
                      <Users className="w-5 h-5" />
                    </div>
                    <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] text-center leading-tight">
                      Group
                    </span>
                  </button>

                  {/* Facebook */}
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                      getReelShareUrl(shareReelModal)
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markReelShared(shareReelModal)}
                    className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 group cursor-pointer"
                  >
                    <FacebookBrandCircleIcon className="w-12 h-12 transition-transform group-hover:scale-105" />
                    <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] text-center leading-tight">
                      Facebook
                    </span>
                  </a>

                  {/* Telegram */}
                  <a
                    href={`https://t.me/share/url?url=${encodeURIComponent(
                      getReelShareUrl(shareReelModal)
                    )}&text=${encodeURIComponent(`${shareReelModal.author} on Juktora Small Video`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markReelShared(shareReelModal)}
                    className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 group cursor-pointer"
                  >
                    <TelegramBrandIcon className="w-12 h-12 transition-transform group-hover:scale-105" />
                    <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] text-center leading-tight">
                      Telegram
                    </span>
                  </a>

                  {/* X */}
                  <a
                    href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(
                      getReelShareUrl(shareReelModal)
                    )}&text=${encodeURIComponent(`${shareReelModal.author} on Juktora Small Video`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markReelShared(shareReelModal)}
                    className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 group cursor-pointer"
                  >
                    <XTwitterBrandIcon className="w-12 h-12 transition-transform group-hover:scale-105" />
                    <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] text-center leading-tight">
                      X
                    </span>
                  </a>

                  {/* Email */}
                  <a
                    href={`mailto:?subject=${encodeURIComponent(
                      `${shareReelModal.author}'s Reel on Juktora`
                    )}&body=${encodeURIComponent(
                      `${shareReelModal.title}\n\n${getReelShareUrl(shareReelModal)}`
                    )}`}
                    onClick={() => markReelShared(shareReelModal)}
                    className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-rose-600 text-white flex items-center justify-center transition-transform group-hover:scale-105">
                      <Mail className="w-5 h-5" />
                    </div>
                    <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] text-center leading-tight">
                      Email
                    </span>
                  </a>

                  {/* More (System Share Sheet fallback) */}
                  <button
                    type="button"
                    onClick={async () => {
                      const shareUrl = getReelShareUrl(shareReelModal);
                      markReelShared(shareReelModal);
                      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                        try {
                          await navigator.share({
                            title: `${shareReelModal.author} on Juktora`,
                            text: shareReelModal.title,
                            url: shareUrl,
                          });
                          setShareReelModal(null);
                          return;
                        } catch {
                          // User cancelled or share blocked in iframe -> fallback to copy link
                        }
                      }
                      handleCopyReelLink(shareReelModal);
                      setShareReelModal(null);
                    }}
                    className="flex flex-col items-center gap-1.5 w-[64px] shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] flex items-center justify-center transition-transform group-hover:scale-105">
                      <MoreHorizontal className="w-5 h-5" />
                    </div>
                    <span className="text-[12px] font-medium text-[#050505] dark:text-[#E4E6EB] text-center leading-tight">
                      More
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {pendingLinkModal && (
        <ExternalLinkPaymentModal
          externalUrls={pendingLinkModal.urls}
          onClose={() => setPendingLinkModal(null)}
          onPaid={(permitToken) => {
            const cb = pendingLinkModal.onPaid;
            setPendingLinkModal(null);
            cb(permitToken);
          }}
        />
      )}

      {showStarsModal && currentReel && (
        <StarsModal
          currentUser={currentUser}
          target={{
            targetId: currentReel.postId || currentReel.id,
            targetType: 'reel',
            recipientName: currentReel.author,
            recipientAvatar: currentReel.channelAvatar || currentReel.thumbnail,
            mediaPreviewTitle: currentReel.title,
          }}
          onClose={() => setShowStarsModal(false)}
          onSuccessGift={(starsSent) => {
            setDbTick((n) => n + 1);
            showToast(`Sent ${starsSent} Stars to ${currentReel.author}`);
          }}
        />
      )}
    </div>
  );
};
