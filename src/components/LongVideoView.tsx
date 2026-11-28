import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play,
  Pause,
  SkipForward,
  ThumbsUp,
  ThumbsDown,
  MessageCircle,
  Share2,
  Bookmark,
  Clock,
  Search,
  BadgeCheck,
  MoreHorizontal,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Sliders,
  Check,
  Gauge,
  Subtitles,
  Eye,
  EyeOff,
  RotateCcw,
  Trash2,
  ArrowLeft,
  X,
  PlaySquare,
} from 'lucide-react';
import { User, VideoItem, Page } from '../types';
import { db, dbEventBus, LONG_VIDEOS, ASSETS, checkContentModeration } from '../services/db';
import { useOfflineMediaUrl } from '../services/offlineMediaCache';
import { FacebookReelsIcon, FacebookWatchIcon, FacebookStarIcon } from './FacebookIcons';
import { StarsModal } from './StarsModal';

interface LongVideoViewProps {
  currentUser: User | null;
  allUsers?: User[];
  onOpenChat: (userId: string) => void;
  onViewProfile?: (userId: string) => void;
  onViewPage?: (pageId: string) => void;
  onSwitchToSmallVideo?: () => void;
}

const CATEGORIES = ['All', 'Live Videos', 'Tech & Coding', 'Travel & Nature', 'Education', 'Podcasts'];

type VideoTabFilter = 'all' | 'liked' | 'saved' | 'shared' | 'watched';

const formatSeconds = (sec: number): string => {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
};

const formatCompactCount = (n: number): string => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
};

export const LongVideoView: React.FC<LongVideoViewProps> = ({
  currentUser,
  allUsers = [],
  onViewProfile,
  onViewPage,
  onSwitchToSmallVideo,
}) => {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<VideoTabFilter>('all');
  const [selectedVideo, setSelectedVideo] = useState<(VideoItem & { isLiveReplay?: boolean }) | null>(
    null
  );

  // Real HTML5 Video Player States
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [expandDescription, setExpandDescription] = useState(false);

  // User Interactions
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [dislikedMap, setDislikedMap] = useState<Record<string, boolean>>({});
  const [sharedMap, setSharedMap] = useState<Record<string, boolean>>({});
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({});
  const [watchedMap, setWatchedMap] = useState<Record<string, boolean>>({});
  const [subscribedMap, setSubscribedMap] = useState<Record<string, boolean>>({});
  const [commentsMap, setCommentsMap] = useState<
    Record<string, { user: string; avatar?: string; text: string; time: string }[]>
  >({});
  const [newCommentText, setNewCommentText] = useState('');
  const [moderationWarning, setModerationWarning] = useState('');

  // Preferences Modal States
  const [showMoreModal, setShowMoreModal] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [videoQuality, setVideoQuality] = useState<string>('Auto (1080p)');
  const [showCaptions, setShowCaptions] = useState(false);
  const [isClearMode, setIsClearMode] = useState(false);
  const [autoPlayNext, setAutoPlayNext] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [starsTargetVideo, setStarsTargetVideo] = useState<VideoItem | null>(null);
  const [channelPreviewVideo, setChannelPreviewVideo] = useState<VideoItem | null>(null);
  const [dbTick, setDbTick] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const playerWrapperRef = useRef<HTMLDivElement>(null);
  const commentsSectionRef = useRef<HTMLDivElement>(null);
  const commentInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => setDbTick((n) => n + 1));
    return () => unsub();
  }, []);

  const activeOfflineVideoUrl = useOfflineMediaUrl(selectedVideo?.videoUrl);
  const activeOfflinePosterUrl = useOfflineMediaUrl(selectedVideo?.thumbnail);
  const prevTheaterRef = useRef(false);
  const prevModalRef = useRef(false);

  // Push history sublayer when entering theater player or opening Watch modal so Back steps back cleanly
  useEffect(() => {
    const isTheaterOpen = Boolean(selectedVideo);
    if (isTheaterOpen && !prevTheaterRef.current) {
      window.dispatchEvent(new CustomEvent('juktora:push-sublayer'));
    }
    prevTheaterRef.current = isTheaterOpen;
  }, [selectedVideo]);

  useEffect(() => {
    const isModalOpen = Boolean(showMoreModal || channelPreviewVideo || starsTargetVideo);
    if (isModalOpen && !prevModalRef.current) {
      window.dispatchEvent(new CustomEvent('juktora:push-sublayer'));
    }
    prevModalRef.current = isModalOpen;
  }, [showMoreModal, channelPreviewVideo, starsTargetVideo]);

  useEffect(() => {
    const handleCloseSublayer = (ev: Event) => {
      if (starsTargetVideo) {
        ev.preventDefault();
        setStarsTargetVideo(null);
      } else if (showMoreModal) {
        ev.preventDefault();
        setShowMoreModal(false);
      } else if (channelPreviewVideo) {
        ev.preventDefault();
        setChannelPreviewVideo(null);
      } else if (selectedVideo) {
        ev.preventDefault();
        setSelectedVideo(null);
      }
    };
    window.addEventListener('juktora:close-sublayer', handleCloseSublayer);
    return () => window.removeEventListener('juktora:close-sublayer', handleCloseSublayer);
  }, [starsTargetVideo, showMoreModal, channelPreviewVideo, selectedVideo]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2400);
  };

  // Combine permanent user-uploaded videos (Watch videos, Live replays, Feed videos) + curated LONG_VIDEOS
  const allWatchVideos: (VideoItem & { isLiveReplay?: boolean })[] = useMemo(() => {
    const posts = db.getPosts();
    const uploadedLong: (VideoItem & { isLiveReplay?: boolean })[] = posts
      .filter(
        (p) =>
          p.mediaType === 'video' &&
          Boolean(p.mediaUrl) &&
          p.videoFormat !== 'reel' &&
          !p.content.startsWith('🎬 #Reels') &&
          p.moderationStatus !== 'removed'
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((p) => {
        const authorUser = db.getUser(p.authorId) || allUsers.find((u) => u.id === p.authorId);
        const categoryMatch = p.content.match(/^📺\s*#Video\s*\[([^\]]+)\]/i);
        const parsedCategory = p.isLiveStream
          ? 'Live Videos'
          : p.videoCategory || categoryMatch?.[1]?.trim() || 'All';
        const lines = p.content.replace(/^📺\s*#Video\s*(\[[^\]]+\])?\s*/i, '').split('\n');
        const parsedTitle =
          p.videoTitle?.trim() ||
          lines[0]?.trim() ||
          (p.isLiveStream ? `${authorUser?.name || 'Creator'} Live Broadcast` : 'Juktora Watch Video');
        const parsedDesc =
          p.videoDescription?.trim() || lines.slice(1).join('\n').trim() || p.content;
        return {
          id: `post_watch_${p.id}`,
          postId: p.id,
          title: parsedTitle,
          author: authorUser?.name || 'Juktora Creator',
          authorId: authorUser?.id || p.authorId,
          channelAvatar: authorUser?.avatar,
          channelSubscribers: authorUser
            ? `${(authorUser.followerIds?.length || 0).toLocaleString()} subscribers`
            : 'Creator',
          views: p.isLiveStream ? 'Live Replay' : 'Permanent Video',
          duration: p.mediaDuration || '01:00',
          thumbnail: authorUser?.coverPhoto || authorUser?.avatar || ASSETS.heroCover,
          videoUrl: p.mediaUrl,
          likes: Object.keys(p.reactions || {}).length,
          comments: p.comments?.length || p.commentsCount || 0,
          isLong: true,
          category: parsedCategory,
          description: parsedDesc,
          isLiveReplay: Boolean(p.isLiveStream),
        };
      });

    return [...uploadedLong, ...LONG_VIDEOS];
  }, [allUsers, dbTick]);

  // Keep selectedVideo synchronized if its underlying post was deleted or moderated
  useEffect(() => {
    if (!selectedVideo) return;
    const stillExists = allWatchVideos.find((v) => v.id === selectedVideo.id);
    if (!stillExists) {
      setSelectedVideo(null);
    } else if (stillExists !== selectedVideo) {
      setSelectedVideo(stillExists);
    }
  }, [allWatchVideos]);

  // Mark watched & start playback when selecting a video
  useEffect(() => {
    if (!selectedVideo?.id) return;
    setWatchedMap((prev) => ({ ...prev, [selectedVideo.id]: true }));
    setCurrentTimeSec(0);
    setDurationSec(0);
    setExpandDescription(false);
    setIsPlaying(true);

    const vid = videoRef.current;
    if (vid) {
      vid.currentTime = 0;
      vid.playbackRate = playbackSpeed;
      vid.muted = isMuted;
      vid.volume = volume;
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (videoRef.current) {
            videoRef.current.muted = true;
            setIsMuted(true);
            videoRef.current.play().catch(() => setIsPlaying(false));
          }
        });
      }
    }
  }, [selectedVideo?.id]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const togglePlayPause = () => {
    const vid = videoRef.current;
    if (!vid) {
      setIsPlaying((p) => !p);
      return;
    }
    if (vid.paused) {
      vid.play().catch(() => {});
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const handleToggleFullscreen = () => {
    const wrapper = playerWrapperRef.current;
    if (!wrapper) return;
    if (!document.fullscreenElement) {
      wrapper.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handlePlayNextVideo = () => {
    if (!selectedVideo || allWatchVideos.length <= 1) return;
    const idx = allWatchVideos.findIndex((v) => v.id === selectedVideo.id);
    const nextVideo = allWatchVideos[(idx + 1) % allWatchVideos.length];
    if (nextVideo) {
      setSelectedVideo(nextVideo);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenCreatorProfile = (video: VideoItem) => {
    if (video.authorId && db.getUser(video.authorId) && onViewProfile) {
      onViewProfile(video.authorId);
      return;
    }
    const normalizedAuthor = video.author.trim().toLowerCase();
    const matchedUser =
      db.getAllUsers().find(
        (u) =>
          u.id === video.author ||
          u.username.toLowerCase() === normalizedAuthor.replace(/\s+/g, '') ||
          u.name.toLowerCase() === normalizedAuthor
      ) ||
      allUsers.find(
        (u) =>
          u.id === video.author ||
          u.username.toLowerCase() === normalizedAuthor.replace(/\s+/g, '') ||
          u.name.toLowerCase() === normalizedAuthor
      );

    if (matchedUser && onViewProfile) {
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

    setChannelPreviewVideo(video);
  };

  const toggleSubscribe = (video: VideoItem) => {
    if (
      currentUser &&
      video.authorId &&
      video.authorId !== currentUser.id &&
      db.getUser(video.authorId)
    ) {
      const following = db.toggleFollowUser(video.authorId);
      setSubscribedMap((prev) => ({ ...prev, [video.author]: following }));
      showToast(following ? `Subscribed to ${video.author}` : `Unsubscribed from ${video.author}`);
      return;
    }
    const isSub = !subscribedMap[video.author];
    setSubscribedMap((prev) => ({ ...prev, [video.author]: isSub }));
    showToast(isSub ? `Subscribed to ${video.author}` : `Unsubscribed from ${video.author}`);
  };

  const toggleLike = (video: VideoItem) => {
    if (video.postId && currentUser) {
      const existingPost = db.getPosts().find((p) => p.id === video.postId);
      const wasLiked = Boolean(existingPost?.reactions?.[currentUser.id]);
      db.reactToPost(video.postId, 'like');
      if (dislikedMap[video.id]) {
        setDislikedMap((prev) => ({ ...prev, [video.id]: false }));
      }
      setDbTick((n) => n + 1);
      showToast(wasLiked ? 'Removed from Liked Videos' : 'Liked video');
      return;
    }
    const isLiked = !!likedMap[video.id];
    setLikedMap((prev) => ({ ...prev, [video.id]: !isLiked }));
    if (dislikedMap[video.id]) {
      setDislikedMap((prev) => ({ ...prev, [video.id]: false }));
    }
    showToast(isLiked ? 'Removed from Liked Videos' : 'Liked video');
  };

  const toggleDislike = (video: VideoItem) => {
    setDislikedMap((prev) => ({ ...prev, [video.id]: !prev[idKey(video)] }));
    if (video.postId && currentUser) {
      const existingPost = db.getPosts().find((p) => p.id === video.postId);
      if (existingPost?.reactions?.[currentUser.id]) {
        db.reactToPost(video.postId, existingPost.reactions[currentUser.id]);
        setDbTick((n) => n + 1);
      }
    } else if (likedMap[video.id]) {
      setLikedMap((prev) => ({ ...prev, [video.id]: false }));
    }
  };

  const idKey = (v: VideoItem) => v.id;

  const toggleSave = (video: VideoItem) => {
    if (video.postId) {
      const savedNow = db.toggleSavePost(video.postId);
      setDbTick((n) => n + 1);
      showToast(savedNow ? 'Saved video' : 'Removed from Saved Videos');
      return;
    }
    const isSaved = !!savedMap[video.id];
    setSavedMap((prev) => ({ ...prev, [video.id]: !isSaved }));
    showToast(isSaved ? 'Removed from Saved Videos' : 'Saved video');
  };

  const handleShare = (video: VideoItem) => {
    if (video.postId) {
      db.sharePost(video.postId);
      setDbTick((n) => n + 1);
    }
    setSharedMap((prev) => ({ ...prev, [video.id]: true }));
    navigator.clipboard?.writeText?.(window.location.href).catch(() => {});
    showToast('Video link copied to clipboard');
  };

  const handleJumpToComments = () => {
    commentsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      commentInputRef.current?.focus();
    }, 280);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVideo || !newCommentText.trim()) return;

    const check = checkContentModeration(newCommentText);
    if (!check.isClean) {
      setModerationWarning(check.reason || 'Abusive or adult content is strictly prohibited.');
      return;
    }
    setModerationWarning('');

    if (selectedVideo.postId) {
      db.addComment(selectedVideo.postId, newCommentText.trim());
      setNewCommentText('');
      setDbTick((n) => n + 1);
      showToast('Comment posted');
      return;
    }

    const existing = commentsMap[selectedVideo.id] || [];
    setCommentsMap({
      ...commentsMap,
      [selectedVideo.id]: [
        {
          user: currentUser?.name || 'Viewer',
          avatar: currentUser?.avatar,
          text: newCommentText.trim(),
          time: 'Just now',
        },
        ...existing,
      ],
    });
    setNewCommentText('');
    showToast('Comment posted');
  };

  const isAdmin = db.isAuthorizedAdmin(currentUser);
  const selectedBackedPost = selectedVideo?.postId
    ? db.getPosts().find((p) => p.id === selectedVideo.postId)
    : undefined;
  const canDeleteSelectedVideo = Boolean(
    selectedVideo?.postId && (selectedVideo.authorId === currentUser?.id || isAdmin)
  );

  const handleDeleteSelectedVideo = () => {
    if (!selectedVideo?.postId) return;
    db.deletePost(selectedVideo.postId);
    setShowMoreModal(false);
    setSelectedVideo(null);
    setDbTick((n) => n + 1);
    showToast('Video permanently deleted');
  };

  const filteredVideos = allWatchVideos.filter((v) => {
    const matchesCat =
      selectedCategory === 'All' ||
      (selectedCategory === 'Live Videos' && Boolean(v.isLiveReplay)) ||
      v.category === selectedCategory;
    const matchesSearch =
      !searchQuery.trim() ||
      v.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (v.category || '').toLowerCase().includes(searchQuery.toLowerCase());

    const backedPost = v.postId ? db.getPosts().find((p) => p.id === v.postId) : undefined;
    const isLiked =
      currentUser && backedPost
        ? Boolean(backedPost.reactions?.[currentUser.id])
        : !!likedMap[v.id];
    const isSaved = backedPost ? Boolean(backedPost.isSaved) : !!savedMap[v.id];

    if (filterTab === 'liked') return matchesCat && matchesSearch && isLiked;
    if (filterTab === 'saved') return matchesCat && matchesSearch && isSaved;
    if (filterTab === 'shared') return matchesCat && matchesSearch && !!sharedMap[v.id];
    if (filterTab === 'watched') return matchesCat && matchesSearch && !!watchedMap[v.id];
    return matchesCat && matchesSearch;
  });

  const upNextVideos = useMemo(() => {
    if (!selectedVideo) return allWatchVideos;
    const others = allWatchVideos.filter((v) => v.id !== selectedVideo.id);
    return others.length > 0 ? others : allWatchVideos;
  }, [allWatchVideos, selectedVideo]);

  const progressPct =
    durationSec > 0 ? Math.min(100, (currentTimeSec / durationSec) * 100) : 0;

  const isSelectedCreatorSubscribed = selectedVideo
    ? Boolean(
        (selectedVideo.authorId && db.isFollowingUser(selectedVideo.authorId)) ||
          subscribedMap[selectedVideo.author]
      )
    : false;

  const isSelectedLiked = selectedVideo
    ? currentUser && selectedBackedPost
      ? Boolean(selectedBackedPost.reactions?.[currentUser.id])
      : !!likedMap[selectedVideo.id]
    : false;

  const isSelectedSaved = selectedVideo
    ? selectedBackedPost
      ? Boolean(selectedBackedPost.isSaved)
      : !!savedMap[selectedVideo.id]
    : false;

  const selectedLikesCount = selectedVideo
    ? selectedBackedPost
      ? Object.keys(selectedBackedPost.reactions || {}).length
      : selectedVideo.likes + (likedMap[selectedVideo.id] ? 1 : 0)
    : 0;

  const mergedComments = useMemo(() => {
    if (!selectedVideo) return [];
    if (selectedBackedPost) {
      return (selectedBackedPost.comments || [])
        .filter((c) => c.moderationStatus !== 'removed')
        .map((c) => {
          const u = db.getUser(c.authorId) || allUsers.find((usr) => usr.id === c.authorId);
          return {
            user: u?.name || 'Member',
            avatar: u?.avatar,
            text: c.text,
            time: 'Saved',
          };
        })
        .reverse();
    }
    return commentsMap[selectedVideo.id] || [];
  }, [selectedVideo, selectedBackedPost, commentsMap, allUsers, dbTick]);

  const selectedCommentsCount = selectedVideo
    ? selectedBackedPost
      ? selectedBackedPost.comments?.length || selectedBackedPost.commentsCount || 0
      : (selectedVideo.comments || 0) + (commentsMap[selectedVideo.id]?.length || 0)
    : 0;

  const selectedStarsCount = selectedVideo
    ? db.getMediaStars(selectedVideo.postId || selectedVideo.id).count
    : 0;

  return (
    <div className="max-w-6xl mx-auto w-full pb-24 select-none px-1.5 sm:px-3">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="mb-2.5 bg-[#242526] border border-emerald-500/40 text-white font-semibold text-xs sm:text-sm px-4 py-2 rounded-xl flex items-center justify-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ================================================================= */}
      {/* THEATER VIEW (YouTube-Style 16:9 Player + Up Next & Close BELOW)  */}
      {/* ================================================================= */}
      {selectedVideo ? (
        <div className="space-y-4">
          {/* 16:9 Theater Video Container */}
          <div
            ref={playerWrapperRef}
            onContextMenu={(e) => {
              const backed = selectedVideo.postId
                ? db.getPosts().find((p) => p.id === selectedVideo.postId)
                : undefined;
              const canDl = Boolean(
                selectedVideo.authorId === currentUser?.id || backed?.allowDownload
              );
              if (!canDl) e.preventDefault();
            }}
            className="relative w-full aspect-video max-h-[72vh] bg-black rounded-2xl overflow-hidden border border-slate-800 shadow-2xl group"
          >
            {selectedVideo.videoUrl ? (
              <video
                key={selectedVideo.id}
                ref={videoRef}
                src={activeOfflineVideoUrl || selectedVideo.videoUrl}
                poster={activeOfflinePosterUrl || selectedVideo.thumbnail}
                playsInline
                autoPlay
                muted={isMuted}
                controlsList={
                  selectedVideo.authorId === currentUser?.id ||
                  Boolean(
                    selectedVideo.postId &&
                      db.getPosts().find((p) => p.id === selectedVideo.postId)?.allowDownload
                  )
                    ? undefined
                    : 'nodownload noremoteplayback'
                }
                disablePictureInPicture={
                  !(
                    selectedVideo.authorId === currentUser?.id ||
                    Boolean(
                      selectedVideo.postId &&
                        db.getPosts().find((p) => p.id === selectedVideo.postId)?.allowDownload
                    )
                  )
                }
                draggable={false}
                onClick={togglePlayPause}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onLoadedMetadata={(e) => {
                  if (Number.isFinite(e.currentTarget.duration)) {
                    setDurationSec(e.currentTarget.duration);
                  }
                }}
                onTimeUpdate={(e) => {
                  const vid = e.currentTarget;
                  setCurrentTimeSec(vid.currentTime || 0);
                  if (vid.duration > 0) {
                    setDurationSec(vid.duration);
                  }
                }}
                onEnded={() => {
                  if (autoPlayNext) {
                    handlePlayNextVideo();
                  } else {
                    setIsPlaying(false);
                  }
                }}
                className="w-full h-full object-contain bg-black cursor-pointer select-none"
              />
            ) : (
              <img
                src={selectedVideo.thumbnail}
                alt={selectedVideo.title}
                referrerPolicy="no-referrer"
                draggable={false}
                onClick={togglePlayPause}
                className="w-full h-full object-contain bg-black cursor-pointer select-none"
              />
            )}

            {/* Live Replay Badge */}
            {(selectedVideo.isLiveReplay || selectedBackedPost?.isLiveStream) && !isClearMode && (
              <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-bold tracking-wide shadow-md pointer-events-none">
                LIVE VIDEO
              </div>
            )}

            {/* Exit Clear Mode Button */}
            {isClearMode && (
              <button
                type="button"
                onClick={() => setIsClearMode(false)}
                className="absolute top-3 left-3 z-30 px-3 py-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-white text-xs font-semibold border border-white/20 flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
                <span>Exit Clear Mode</span>
              </button>
            )}

            {/* Closed Captions Overlay */}
            {showCaptions && !isClearMode && (
              <div className="absolute bottom-16 inset-x-4 text-center z-20 pointer-events-none">
                <span className="inline-block bg-black/80 text-white text-xs sm:text-sm px-3 py-1 rounded-md font-medium">
                  {selectedVideo.title}
                </span>
              </div>
            )}

            {/* Center Play Button when Paused */}
            {!isPlaying && (
              <button
                type="button"
                onClick={togglePlayPause}
                className="absolute inset-0 z-15 flex items-center justify-center bg-black/25 cursor-pointer"
                aria-label="Play Video"
              >
                <div className="w-16 h-16 rounded-full bg-red-600/95 hover:bg-red-500 flex items-center justify-center text-white shadow-2xl transition-transform hover:scale-105">
                  <Play className="w-7 h-7 fill-white stroke-none ml-1" />
                </div>
              </button>
            )}

            {/* Bottom YouTube-Style Player Controls */}
            {!isClearMode && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-x-0 bottom-0 z-25 bg-gradient-to-t from-black/90 via-black/60 to-transparent pt-8 pb-2.5 px-3 sm:px-4 space-y-2"
              >
                {/* Interactive Scrubber */}
                <div
                  onClick={(e) => {
                    const vid = videoRef.current;
                    if (!vid || !vid.duration) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                    vid.currentTime = pct * vid.duration;
                    setCurrentTimeSec(pct * vid.duration);
                  }}
                  className="w-full h-1.5 hover:h-2.5 bg-white/30 rounded-full cursor-pointer transition-all overflow-hidden"
                >
                  <div
                    className="h-full bg-red-600 rounded-full"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                {/* Controls Row */}
                <div className="flex items-center justify-between gap-2 text-white">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={togglePlayPause}
                      className="p-1.5 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
                      title={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
                      ) : (
                        <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handlePlayNextVideo}
                      className="p-1.5 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
                      title="Next video"
                    >
                      <SkipForward className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsMuted(!isMuted)}
                        className="p-1.5 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
                        title={isMuted ? 'Unmute' : 'Mute'}
                      >
                        {isMuted ? (
                          <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" />
                        ) : (
                          <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={isMuted ? 0 : volume}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          setVolume(v);
                          setIsMuted(v === 0);
                          if (videoRef.current) {
                            videoRef.current.volume = v;
                            videoRef.current.muted = v === 0;
                          }
                        }}
                        className="hidden sm:block w-16 accent-red-500 cursor-pointer"
                      />
                    </div>

                    <span className="text-xs font-medium text-slate-200 tabular-nums">
                      {formatSeconds(currentTimeSec)} /{' '}
                      {durationSec > 0 ? formatSeconds(durationSec) : selectedVideo.duration}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCaptions(!showCaptions)}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                        showCaptions ? 'bg-red-600 text-white' : 'hover:bg-white/15 text-slate-200'
                      }`}
                      title="Closed Captions"
                    >
                      CC
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const speeds = [1, 1.25, 1.5, 2, 0.5];
                        const next = speeds[(speeds.indexOf(playbackSpeed) + 1) % speeds.length];
                        setPlaybackSpeed(next);
                        showToast(`Speed: ${next}x`);
                      }}
                      className="px-2 py-1 rounded hover:bg-white/15 text-[11px] font-bold text-slate-200 cursor-pointer tabular-nums"
                      title="Playback Speed"
                    >
                      {playbackSpeed}x
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMoreModal(true)}
                      className="p-1.5 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
                      title="Video Settings & Options"
                    >
                      <Sliders className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleFullscreen}
                      className="p-1.5 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
                      title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                    >
                      {isFullscreen ? (
                        <Minimize className="w-4 h-4 sm:w-5 sm:h-5" />
                      ) : (
                        <Maximize className="w-4 h-4 sm:w-5 sm:h-5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Video Details, Creator Profile + Subscribe, and Action Buttons */}
          <div className="bg-[#242526] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div>
              <h1 className="text-base sm:text-xl font-extrabold text-white leading-snug">
                {selectedVideo.title}
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-400 mt-1">
                <span>{selectedVideo.views}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedVideo.duration}</span>
                {selectedVideo.category && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{selectedVideo.category}</span>
                  </>
                )}
              </div>
            </div>

            {/* Cleanly Arranged Row: Profile (Avatar BEFORE Name) + Subscribe | Like, Comments, Share, Save, Star, More */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
              {/* Left: Profile Avatar BEFORE Name + Subscribe */}
              <div className="flex items-center justify-between sm:justify-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => handleOpenCreatorProfile(selectedVideo)}
                  className="flex items-center gap-2.5 min-w-0 group cursor-pointer text-left"
                >
                  <img
                    src={selectedVideo.channelAvatar || selectedVideo.thumbnail}
                    alt={selectedVideo.author}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-700 shrink-0 group-hover:scale-105 transition-transform"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-sm text-white group-hover:underline truncate">
                        {selectedVideo.author}
                      </span>
                      <BadgeCheck className="w-4 h-4 text-[#4599FF] shrink-0" />
                    </div>
                    <p className="text-xs text-slate-400 truncate">
                      {selectedVideo.channelSubscribers || 'Creator Channel'}
                    </p>
                  </div>
                </button>

                {(!currentUser || selectedVideo.authorId !== currentUser.id) && (
                  <button
                    type="button"
                    onClick={() => toggleSubscribe(selectedVideo)}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                      isSelectedCreatorSubscribed
                        ? 'bg-[#3a3b3c] text-white hover:bg-slate-600'
                        : 'bg-white text-slate-950 hover:bg-slate-200'
                    }`}
                  >
                    {isSelectedCreatorSubscribed ? 'Subscribed' : 'Subscribe'}
                  </button>
                )}
              </div>

              {/* Right: Like, Comments, Share, Save, Star, More */}
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                {/* Like / Dislike */}
                <div className="flex items-center bg-[#3a3b3c] rounded-full overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleLike(selectedVideo)}
                    className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isSelectedLiked
                        ? 'bg-red-600 text-white'
                        : 'text-slate-100 hover:bg-slate-600'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span className="tabular-nums">{formatCompactCount(selectedLikesCount)}</span>
                  </button>
                  <div className="w-px h-4 bg-slate-600" />
                  <button
                    type="button"
                    onClick={() => toggleDislike(selectedVideo)}
                    className={`px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      dislikedMap[selectedVideo.id]
                        ? 'text-red-400 bg-slate-700'
                        : 'text-slate-200 hover:bg-slate-600'
                    }`}
                    title="Dislike"
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Comments */}
                <button
                  type="button"
                  onClick={handleJumpToComments}
                  className="px-3 py-1.5 rounded-full bg-[#3a3b3c] hover:bg-slate-600 text-slate-100 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{formatCompactCount(selectedCommentsCount)}</span>
                </button>

                {/* Share */}
                <button
                  type="button"
                  onClick={() => handleShare(selectedVideo)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    sharedMap[selectedVideo.id]
                      ? 'bg-[#1877F2] text-white'
                      : 'bg-[#3a3b3c] hover:bg-slate-600 text-slate-100'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>

                {/* Save */}
                <button
                  type="button"
                  onClick={() => toggleSave(selectedVideo)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isSelectedSaved
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#3a3b3c] hover:bg-slate-600 text-slate-100'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${isSelectedSaved ? 'fill-slate-950' : ''}`}
                  />
                  <span>{isSelectedSaved ? 'Saved' : 'Save'}</span>
                </button>

                {/* Star */}
                {currentUser && (
                  <button
                    type="button"
                    onClick={() => setStarsTargetVideo(selectedVideo)}
                    className="px-3 py-1.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FacebookStarIcon className="w-3.5 h-3.5" />
                    <span className="tabular-nums">
                      {selectedStarsCount > 0
                        ? `${formatCompactCount(selectedStarsCount)} Star`
                        : 'Star'}
                    </span>
                  </button>
                )}

                {/* More Options */}
                <button
                  type="button"
                  onClick={() => setShowMoreModal(true)}
                  className="p-2 rounded-full bg-[#3a3b3c] hover:bg-slate-600 text-slate-200 transition-colors cursor-pointer"
                  title="More options"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Description Box */}
            {selectedVideo.description && (
              <div
                onClick={() => setExpandDescription(!expandDescription)}
                className="bg-[#18191a] rounded-xl p-3.5 border border-slate-800/80 text-xs sm:text-sm text-slate-300 cursor-pointer"
              >
                <p className={expandDescription ? 'whitespace-pre-line' : 'line-clamp-2'}>
                  {selectedVideo.description}
                </p>
                {selectedVideo.description.length > 120 && (
                  <span className="text-xs font-bold text-slate-200 mt-1 inline-block">
                    {expandDescription ? 'Show less' : '...more'}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Comments Section */}
          <div
            ref={commentsSectionRef}
            className="bg-[#242526] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <h3 className="font-bold text-sm sm:text-base text-white">
              Comments ({selectedCommentsCount})
            </h3>

            {moderationWarning && (
              <div className="p-2.5 rounded-xl bg-red-950/40 border border-red-800 text-red-400 text-xs">
                {moderationWarning}
              </div>
            )}

            {currentUser ? (
              <form onSubmit={handleAddComment} className="flex items-center gap-2.5">
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover shrink-0"
                />
                <input
                  ref={commentInputRef}
                  type="text"
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  placeholder="Add a comment..."
                  className="flex-1 bg-[#18191a] border border-slate-700 rounded-full px-4 py-2 text-xs sm:text-sm text-white placeholder-slate-400 outline-hidden"
                />
                <button
                  type="submit"
                  disabled={!newCommentText.trim()}
                  className="px-4 py-2 rounded-full bg-[#1877F2] hover:bg-blue-600 disabled:opacity-40 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Comment
                </button>
              </form>
            ) : (
              <p className="text-xs text-slate-400">Sign in to post a comment.</p>
            )}

            <div className="space-y-3 pt-1">
              {mergedComments.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">
                  No comments yet. Be the first to share your thoughts!
                </p>
              ) : (
                mergedComments.map((c, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm">
                    {c.avatar ? (
                      <img
                        src={c.avatar}
                        alt={c.user}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-slate-700 text-white font-bold flex items-center justify-center shrink-0">
                        {c.user[0]}
                      </div>
                    )}
                    <div className="bg-[#18191a] border border-slate-800 rounded-2xl px-3.5 py-2 flex-1 min-w-0">
                      <p className="font-bold text-white text-xs">
                        {c.user}{' '}
                        <span className="font-normal text-slate-400 ml-1.5">{c.time}</span>
                      </p>
                      <p className="text-slate-200 mt-0.5 break-words">{c.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* ================================================================= */}
          {/* BOTTOM SECTION: Up Next & Close Theater BELOW (NOT on the side!)  */}
          {/* ================================================================= */}
          <div className="bg-[#242526] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-white">Up Next</h3>
                <p className="text-xs text-slate-400">More videos on Juktora Watch</p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedVideo(null)}
                className="px-4 py-2 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Close Theater</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {upNextVideos.map((vid) => (
                <div
                  key={vid.id}
                  onClick={() => {
                    setSelectedVideo(vid);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="bg-[#18191a] hover:bg-slate-800/80 border border-slate-800 rounded-xl overflow-hidden cursor-pointer group transition-colors"
                >
                  <div className="relative aspect-video bg-black overflow-hidden">
                    {vid.videoUrl && vid.postId ? (
                      <video
                        src={vid.videoUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <img
                        src={vid.thumbnail}
                        alt={vid.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[11px] font-semibold tabular-nums">
                      {vid.duration}
                    </span>
                  </div>
                  <div className="p-3 flex items-start gap-2.5">
                    <img
                      src={vid.channelAvatar || vid.thumbnail}
                      alt={vid.author}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover shrink-0 mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-xs sm:text-sm text-white line-clamp-2 leading-snug group-hover:text-red-400 transition-colors">
                        {vid.title}
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-1 truncate">
                        {vid.author} · {vid.views}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* ================================================================= */
        /* YOUTUBE-STYLE WATCH HOME GRID VIEW                                */
        /* ================================================================= */
        <div className="space-y-3.5">
          {/* JuktoraTube Brand Bar */}
          <div className="bg-[#242526] border border-[#3E4042]/70 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-red-600/20 text-red-500 flex items-center justify-center shrink-0">
                <PlaySquare className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">
                  JuktoraTube
                </h1>
                <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                  Videos, Channels, Live Replays &amp; Original Series
                </p>
              </div>
            </div>
            {onSwitchToSmallVideo && (
              <button
                type="button"
                onClick={onSwitchToSmallVideo}
                className="px-3 py-1.5 rounded-lg bg-[#3A3B3C] hover:bg-[#4E4F50] text-xs font-semibold text-white shrink-0 transition-colors cursor-pointer"
              >
                Reels
              </button>
            )}
          </div>

          {/* Categories & Activity Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            {/* Categories */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-white text-slate-950'
                      : 'bg-[#242526] text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Activity Filters */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'liked', label: 'Liked' },
                  { id: 'saved', label: 'Saved' },
                  { id: 'shared', label: 'Shared' },
                  { id: 'watched', label: 'Watched' },
                ] as { id: VideoTabFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors shrink-0 cursor-pointer ${
                    filterTab === tab.id
                      ? 'bg-red-600 text-white'
                      : 'bg-[#242526] text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredVideos.length === 0 ? (
            <div className="bg-[#242526] border border-slate-800 rounded-2xl p-12 text-center text-white">
              <Clock className="w-10 h-10 text-slate-500 mx-auto mb-2.5" />
              <h3 className="text-sm sm:text-base font-bold">No videos found</h3>
              <p className="text-xs text-slate-400 mt-1 mb-4">
                {searchQuery
                  ? `No videos matched "${searchQuery}".`
                  : 'Try switching back to All categories.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setFilterTab('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
              >
                Show All Videos
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredVideos.map((video) => (
                <div
                  key={video.id}
                  onClick={() => {
                    setSelectedVideo(video);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="bg-[#242526] border border-slate-800 hover:border-slate-700 rounded-2xl overflow-hidden shadow-sm group cursor-pointer transition-all flex flex-col"
                >
                  {/* 16:9 Thumbnail / Preview */}
                  <div className="relative aspect-video bg-black overflow-hidden">
                    {video.videoUrl && video.postId ? (
                      <video
                        src={video.videoUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <img
                        src={video.thumbnail}
                        alt={video.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    )}

                    {/* Play Hover Overlay */}
                    <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full bg-red-600/95 flex items-center justify-center text-white shadow-lg">
                        <Play className="w-5 h-5 fill-white stroke-none ml-0.5" />
                      </div>
                    </div>

                    {video.isLiveReplay && (
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                        LIVE VIDEO
                      </span>
                    )}

                    <span className="absolute bottom-2.5 right-2.5 px-1.5 py-0.5 rounded bg-black/85 text-white text-[11px] font-semibold tabular-nums">
                      {video.duration}
                    </span>
                  </div>

                  {/* Card Footer: Creator Avatar BEFORE Name + Title */}
                  <div className="p-3.5 flex items-start gap-3 flex-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenCreatorProfile(video);
                      }}
                      className="shrink-0 mt-0.5 cursor-pointer"
                      title={`View ${video.author}`}
                    >
                      <img
                        src={video.channelAvatar || video.thumbnail}
                        alt={video.author}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover ring-1 ring-slate-700 hover:scale-105 transition-transform"
                      />
                    </button>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-sm text-white line-clamp-2 leading-snug group-hover:text-red-400 transition-colors">
                        {video.title}
                      </h3>
                      <div className="flex items-center gap-1 mt-1 text-xs text-slate-400">
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenCreatorProfile(video);
                          }}
                          className="hover:text-white hover:underline truncate"
                        >
                          {video.author}
                        </span>
                        <BadgeCheck className="w-3.5 h-3.5 text-[#4599FF] shrink-0" />
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                        <span>{video.views}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatCompactCount(video.likes)} likes</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Creator Quick Channel Preview Fixed Modal */}
      {channelPreviewVideo && (
        <div
          onClick={() => setChannelPreviewVideo(null)}
          className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#242526] border border-slate-700 w-full max-w-sm rounded-2xl p-5 text-white shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={channelPreviewVideo.channelAvatar || channelPreviewVideo.thumbnail}
                  alt={channelPreviewVideo.author}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover ring-2 ring-slate-600 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-extrabold text-base text-white flex items-center gap-1 truncate">
                    <span className="truncate">{channelPreviewVideo.author}</span>
                    <BadgeCheck className="w-4 h-4 text-[#4599FF] shrink-0" />
                  </h3>
                  <p className="text-xs text-slate-400">
                    {channelPreviewVideo.channelSubscribers || 'Creator Channel'} ·{' '}
                    {channelPreviewVideo.views}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setChannelPreviewVideo(null)}
                className="p-1 rounded-full hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => toggleSubscribe(channelPreviewVideo)}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  subscribedMap[channelPreviewVideo.author]
                    ? 'bg-slate-700 text-white'
                    : 'bg-white text-slate-950 hover:bg-slate-200'
                }`}
              >
                {subscribedMap[channelPreviewVideo.author] ? 'Subscribed ✓' : 'Subscribe'}
              </button>
              {currentUser && (
                <button
                  onClick={() => {
                    const target = channelPreviewVideo;
                    setChannelPreviewVideo(null);
                    setStarsTargetVideo(target);
                  }}
                  className="px-4 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FacebookStarIcon className="w-3.5 h-3.5" />
                  <span>Give Stars</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MORE OPTIONS FIXED MODAL (Playback Settings + Permanent Author Delete / Admin Suspend) */}
      {showMoreModal && selectedVideo && (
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
                <Sliders className="w-4 h-4 text-red-400" />
                <h3 className="font-bold text-sm text-white">Watch Player Options</h3>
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
                <Gauge className="w-3.5 h-3.5 text-red-400" />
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
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {speed}x
                  </button>
                ))}
              </div>
            </div>

            {/* Quality */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-red-400" />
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
                        ? 'bg-red-600/25 border border-red-500 text-white'
                        : 'bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <span>{q}</span>
                    {videoQuality === q && <Check className="w-3.5 h-3.5 text-red-400" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Captions */}
            <div className="flex items-center justify-between p-2.5 bg-slate-800 rounded-xl border border-slate-700">
              <div className="flex items-center gap-2">
                <Subtitles className="w-4 h-4 text-red-400" />
                <span className="text-xs font-semibold text-white">Closed Captions (CC)</span>
              </div>
              <button
                onClick={() => setShowCaptions(!showCaptions)}
                className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer ${
                  showCaptions ? 'bg-red-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 bg-white rounded-full absolute top-0.75 transition-transform ${
                    showCaptions ? 'left-5.5' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Auto-play Next */}
            <div className="flex items-center justify-between p-2.5 bg-slate-800 rounded-xl border border-slate-700">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-red-400" />
                <span className="text-xs font-semibold text-white">Auto-play Next Video</span>
              </div>
              <button
                onClick={() => setAutoPlayNext(!autoPlayNext)}
                className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer ${
                  autoPlayNext ? 'bg-red-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 bg-white rounded-full absolute top-0.75 transition-transform ${
                    autoPlayNext ? 'left-5.5' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Permanent Video Management: Author / Authorized Delete */}
            {canDeleteSelectedVideo && selectedVideo.postId && (
              <div className="pt-2 border-t border-slate-700 space-y-2">
                <button
                  onClick={handleDeleteSelectedVideo}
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
                <EyeOff className="w-3.5 h-3.5 text-red-400" />
                <span>Clear Mode</span>
              </button>
              <button
                onClick={() => setShowMoreModal(false)}
                className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {starsTargetVideo && currentUser && (
        <StarsModal
          currentUser={currentUser}
          target={{
            targetId: starsTargetVideo.postId || starsTargetVideo.id,
            targetType: 'long_video',
            recipientName: starsTargetVideo.author,
            recipientAvatar: starsTargetVideo.channelAvatar || starsTargetVideo.thumbnail,
            mediaPreviewTitle: starsTargetVideo.title,
          }}
          onClose={() => setStarsTargetVideo(null)}
          onSuccessGift={(starsSent) => {
            setDbTick((n) => n + 1);
            showToast(`Sent ${starsSent} Stars to ${starsTargetVideo.author}`);
          }}
        />
      )}
    </div>
  );
};
