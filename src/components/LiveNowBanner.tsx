import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Radio,
  Eye,
  Heart,
  Send,
  X,
  Mic,
  MicOff,
  VideoOff,
  Users
} from 'lucide-react';
import { User } from '../types';
import { db } from '../services/db';
import { VerifiedBadge } from './VerifiedBadge';
import { FacebookStarIcon } from './FacebookIcons';
import { StarsModal } from './StarsModal';

export interface ActiveLiveStreamInfo {
  id: string;
  hostId: string;
  hostName: string;
  hostUsername: string;
  hostAvatar: string;
  hostCover?: string;
  hostVerified?: boolean;
  hostBadgeType?: 'blue' | 'green' | 'red';
  title: string;
  privacy: 'public' | 'friends';
  startedAt: number;
  isCamOn: boolean;
  isMicOn: boolean;
  latestFrameDataUrl?: string;
  viewerCount: number;
  peakViewers: number;
  heartCount: number;
  recentReactions?: { id: string; userId: string; emoji: string; ts: number }[];
  comments: {
    id: string;
    userId: string;
    user: string;
    userAvatar?: string;
    text: string;
    createdAt: number;
  }[];
  starsCount: number;
}

interface LiveNowBannerProps {
  currentUser: User;
  onOpenGoLive: () => void;
  onViewProfile: (userId: string) => void;
}

export const LiveNowBanner: React.FC<LiveNowBannerProps> = ({
  currentUser,
  onOpenGoLive,
  onViewProfile,
}) => {
  const lang = db.getLanguage();
  const isBn = lang === 'bn';

  const [streams, setStreams] = useState<ActiveLiveStreamInfo[]>([]);
  const [watchingStreamId, setWatchingStreamId] = useState<string | null>(null);
  const [watchingStream, setWatchingStream] = useState<ActiveLiveStreamInfo | null>(null);
  const [streamEnded, setStreamEnded] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [floatingEmojis, setFloatingEmojis] = useState<{ id: string; emoji: string }[]>([]);
  const [showStarsModal, setShowStarsModal] = useState(false);

  const seenReactionIdsRef = useRef<Set<string>>(new Set());
  const commentsBottomRef = useRef<HTMLDivElement>(null);

  const fetchActiveStreams = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    try {
      const resp = await fetch('/api/live/streams');
      if (!resp.ok) return;
      const data = await resp.json();
      if (Array.isArray(data?.streams)) {
        const myFriendSet = new Set(currentUser.friendIds || []);
        const visible = (data.streams as ActiveLiveStreamInfo[]).filter((s) => {
          if (s.privacy === 'friends' && s.hostId !== currentUser.id && !myFriendSet.has(s.hostId)) {
            return false;
          }
          return true;
        });
        setStreams(visible);
      }
    } catch {}
  }, [currentUser.friendIds, currentUser.id]);

  useEffect(() => {
    void fetchActiveStreams();
    const id = setInterval(fetchActiveStreams, 3500);
    const onOnline = () => void fetchActiveStreams();
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', onOnline);
    };
  }, [fetchActiveStreams]);

  const spawnFloating = useCallback((emoji: string, id?: string) => {
    const rid = id || `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (seenReactionIdsRef.current.has(rid)) return;
    seenReactionIdsRef.current.add(rid);
    setFloatingEmojis((prev) => [...prev.slice(-12), { id: rid, emoji }]);
    setTimeout(() => {
      setFloatingEmojis((prev) => prev.filter((x) => x.id !== rid));
    }, 2000);
  }, []);

  // Poll active watched stream in real time
  useEffect(() => {
    if (!watchingStreamId) return;
    setStreamEnded(false);
    seenReactionIdsRef.current.clear();

    const pollWatch = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      try {
        const resp = await fetch('/api/live/watch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            streamId: watchingStreamId,
            viewerId: currentUser.id,
          }),
        });
        if (!resp.ok) return;
        const data = await resp.json();
        if (data?.ended) {
          setStreamEnded(true);
          return;
        }
        if (data?.stream) {
          const s = data.stream as ActiveLiveStreamInfo;
          setWatchingStream(s);
          if (Array.isArray(s.recentReactions)) {
            for (const r of s.recentReactions) {
              if (r?.id) spawnFloating(r.emoji || '❤️', r.id);
            }
          }
        }
      } catch {}
    };

    void pollWatch();
    const watchTimer = setInterval(pollWatch, 1800);

    return () => {
      clearInterval(watchTimer);
      fetch('/api/live/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamId: watchingStreamId,
          viewerId: currentUser.id,
        }),
      }).catch(() => {});
    };
  }, [watchingStreamId, currentUser.id, spawnFloating]);

  useEffect(() => {
    commentsBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [watchingStream?.comments?.length]);

  const handleSendViewerComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!watchingStreamId || !commentInput.trim()) return;
    const text = commentInput.trim();
    setCommentInput('');
    try {
      const resp = await fetch('/api/live/comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamId: watchingStreamId,
          userId: currentUser.id,
          user: currentUser.name,
          userAvatar: currentUser.avatar,
          text,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.stream) {
          setWatchingStream((prev) =>
            prev ? { ...prev, comments: data.stream.comments || prev.comments } : prev
          );
        }
      }
    } catch {}
  };

  const handleSendViewerReaction = async (emoji: string) => {
    if (!watchingStreamId) return;
    spawnFloating(emoji);
    try {
      await fetch('/api/live/react', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamId: watchingStreamId,
          userId: currentUser.id,
          emoji,
        }),
      });
    } catch {}
  };

  const formatElapsed = (startedAt: number) => {
    const secs = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (streams.length === 0) return null;

  return (
    <>
      <div className="bg-[#242526] rounded-xl border border-rose-500/35 p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-[#E41E3F] text-white text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
              LIVE NOW
            </span>
            <h3 className="text-[15px] font-semibold text-white">
              {isBn
                ? `এখন সরাসরি লাইভ চলছে (${streams.length})`
                : `Live Broadcasts Now (${streams.length})`}
            </h3>
          </div>

          <button
            type="button"
            onClick={onOpenGoLive}
            className="px-3 py-1.5 rounded-lg bg-[#E41E3F]/15 hover:bg-[#E41E3F] text-rose-400 hover:text-white text-[13px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Radio className="w-4 h-4" />
            <span>{isBn ? 'নিজে লাইভে যান' : 'Go Live'}</span>
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
          {streams.map((stream) => (
            <div
              key={stream.id}
              onClick={() => {
                setWatchingStream(stream);
                setWatchingStreamId(stream.id);
              }}
              className="w-56 shrink-0 rounded-xl overflow-hidden border border-slate-700 bg-slate-900 relative group cursor-pointer hover:border-rose-500 transition-colors"
            >
              <div className="h-32 relative bg-slate-950 overflow-hidden">
                <img
                  src={stream.latestFrameDataUrl || stream.hostCover || stream.hostAvatar}
                  alt={stream.hostName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/40" />

                <div className="absolute top-2 left-2 flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-[#E41E3F] text-white text-[11px] font-bold uppercase">
                    LIVE
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/65 text-white text-[11px] font-semibold flex items-center gap-1">
                    <Eye className="w-3 h-3 text-[#4599FF]" />
                    {stream.viewerCount}
                  </span>
                </div>

                <div className="absolute bottom-2 left-2 right-2 flex items-center gap-2">
                  <img
                    src={stream.hostAvatar}
                    alt={stream.hostName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-[#E41E3F] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-white truncate flex items-center gap-1">
                      <span className="truncate">{stream.hostName}</span>
                      {stream.hostVerified && (
                        <VerifiedBadge type={stream.hostBadgeType || 'blue'} size="sm" />
                      )}
                    </p>
                    <p className="text-[12px] text-slate-300 truncate">
                      {stream.title || stream.hostName}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* FACEBOOK-STYLE LIVE STREAM VIEWER MODAL */}
      {watchingStreamId && watchingStream && (
        <div className="fixed inset-0 z-60 bg-black/90 flex items-center justify-center p-2 sm:p-4 backdrop-blur-md select-none">
          <div className="relative w-full max-w-xl h-[90vh] max-h-[700px] bg-slate-950 rounded-3xl overflow-hidden border border-slate-800 shadow-2xl flex flex-col justify-between">
            {/* Live Frame / Backdrop */}
            <div className="absolute inset-0 bg-slate-950">
              <img
                src={
                  watchingStream.isCamOn && watchingStream.latestFrameDataUrl
                    ? watchingStream.latestFrameDataUrl
                    : watchingStream.hostCover || watchingStream.hostAvatar
                }
                alt={watchingStream.hostName}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${
                  watchingStream.isCamOn && watchingStream.latestFrameDataUrl
                    ? ''
                    : 'opacity-45 blur-xs'
                }`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/65" />
            </div>

            {/* Top Viewer Header */}
            <div className="relative z-20 p-4 flex items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    const uid = watchingStream.hostId;
                    setWatchingStreamId(null);
                    onViewProfile(uid);
                  }}
                  className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                >
                  <img
                    src={watchingStream.hostAvatar}
                    alt={watchingStream.hostName}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover ring-2 ring-[#E41E3F] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-extrabold text-white truncate flex items-center gap-1">
                      <span className="truncate">{watchingStream.hostName}</span>
                      {watchingStream.hostVerified && (
                        <VerifiedBadge type={watchingStream.hostBadgeType || 'blue'} size="sm" />
                      )}
                    </p>
                    <p className="text-[11px] text-slate-300 truncate">
                      {watchingStream.title || `@${watchingStream.hostUsername}`}
                    </p>
                  </div>
                </button>

                <span className="px-2 py-0.5 rounded-md bg-[#E41E3F] text-white text-[10px] font-black uppercase shrink-0">
                  LIVE
                </span>
                <span className="px-2 py-0.5 rounded-md bg-black/65 text-xs font-bold flex items-center gap-1 shrink-0 tabular-nums">
                  <Eye className="w-3.5 h-3.5 text-[#4599FF]" />
                  {watchingStream.viewerCount}
                </span>
                <span className="hidden sm:inline px-2 py-0.5 rounded-md bg-black/65 text-[11px] font-mono text-amber-300 shrink-0">
                  {formatElapsed(watchingStream.startedAt)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setWatchingStreamId(null)}
                className="p-2 bg-black/55 hover:bg-black/80 rounded-full text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Host Mic/Cam status badges */}
            {(!watchingStream.isCamOn || !watchingStream.isMicOn) && !streamEnded && (
              <div className="relative z-20 mx-4 flex items-center gap-2">
                {!watchingStream.isCamOn && (
                  <span className="px-2.5 py-1 rounded-full bg-black/65 text-[11px] text-slate-200 flex items-center gap-1">
                    <VideoOff className="w-3 h-3 text-rose-400" />
                    {isBn ? 'হোস্টের ক্যামেরা বন্ধ (অডিও লাইভ)' : 'Audio-only Live'}
                  </span>
                )}
                {!watchingStream.isMicOn ? (
                  <span className="px-2.5 py-1 rounded-full bg-black/65 text-[11px] text-rose-300 flex items-center gap-1">
                    <MicOff className="w-3 h-3" />
                    {isBn ? 'মাইক মিউট' : 'Host Muted'}
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-black/65 text-[11px] text-emerald-300 flex items-center gap-1">
                    <Mic className="w-3 h-3" />
                    {isBn ? 'মাইক সচল' : 'Mic Active'}
                  </span>
                )}
              </div>
            )}

            {/* Floating Reactions */}
            <div className="absolute bottom-28 right-4 z-20 pointer-events-none flex flex-col items-center gap-1">
              {floatingEmojis.map((item) => (
                <div key={item.id} className="text-2xl animate-bounce">
                  {item.emoji}
                </div>
              ))}
            </div>

            <div className="flex-1" />

            {streamEnded && (
              <div className="absolute inset-0 z-30 bg-black/85 flex flex-col items-center justify-center p-6 text-center text-white">
                <Users className="w-12 h-12 text-slate-400 mb-2" />
                <h3 className="text-lg font-extrabold">
                  {isBn ? 'লাইভ ভিডিওটি শেষ হয়েছে' : 'This Live Video Has Ended'}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  {isBn
                    ? 'হোস্ট লাইভ শেষ করেছেন। ফিডে রিপ্লে দেখতে পাবেন।'
                    : 'The broadcaster ended the stream. Check the feed for the replay.'}
                </p>
                <button
                  type="button"
                  onClick={() => setWatchingStreamId(null)}
                  className="mt-4 px-5 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
                >
                  {isBn ? 'ফিডে ফিরে যান' : 'Back to Feed'}
                </button>
              </div>
            )}

            {/* Real-time Comments */}
            <div className="relative z-20 px-4 max-h-44 overflow-y-auto space-y-1.5 mb-2 no-scrollbar">
              {(watchingStream.comments || []).slice(-15).map((c) => (
                <div
                  key={c.id}
                  className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-2xl text-xs text-white max-w-sm flex items-start gap-2 border border-white/10"
                >
                  {c.userAvatar && (
                    <img
                      src={c.userAvatar}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover shrink-0 mt-0.5"
                    />
                  )}
                  <div>
                    <span className="font-bold text-amber-300 mr-1.5">{c.user}:</span>
                    <span className="text-slate-100">{c.text}</span>
                  </div>
                </div>
              ))}
              <div ref={commentsBottomRef} />
            </div>

            {/* Viewer Comment & Reactions Bar */}
            <div className="relative z-20 p-3.5 border-t border-white/10 bg-black/75 backdrop-blur-md flex items-center gap-2">
              <form onSubmit={handleSendViewerComment} className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder={isBn ? 'কমেন্ট লিখুন...' : 'Write a comment...'}
                  className="flex-1 bg-white/15 border border-white/20 rounded-full px-3.5 py-2 text-xs text-white placeholder-white/60 outline-hidden focus:border-[#1877F2]"
                />
                <button
                  type="submit"
                  className="p-2 bg-[#1877F2] hover:bg-blue-600 text-white rounded-full cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>

              <button
                type="button"
                onClick={() => setShowStarsModal(true)}
                className="px-2.5 py-2 bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/60 text-amber-300 rounded-full text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <FacebookStarIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Stars</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSendViewerReaction('❤️')}
                className="p-2 bg-rose-600 hover:bg-rose-700 text-white rounded-full cursor-pointer active:scale-125 transition-transform shrink-0"
                title="Love"
              >
                <Heart className="w-4 h-4 fill-white stroke-none" />
              </button>

              <button
                type="button"
                onClick={() => void handleSendViewerReaction('🔥')}
                className="p-2 bg-white/15 hover:bg-white/25 rounded-full text-sm cursor-pointer active:scale-125 transition-transform shrink-0"
                title="Fire"
              >
                🔥
              </button>
            </div>
          </div>

          {showStarsModal && (
            <StarsModal
              currentUser={currentUser}
              target={{
                targetId: watchingStream.id,
                targetType: 'live',
                recipientId: watchingStream.hostId,
                recipientName: watchingStream.hostName,
                recipientAvatar: watchingStream.hostAvatar,
                mediaPreviewTitle: watchingStream.title || `${watchingStream.hostName}'s Live`,
              }}
              onClose={() => setShowStarsModal(false)}
              onSuccessGift={(starsSent) => {
                fetch('/api/live/comment', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    streamId: watchingStream.id,
                    userId: currentUser.id,
                    user: `⭐ ${currentUser.name}`,
                    userAvatar: currentUser.avatar,
                    text: `sent ${starsSent} Stars! 🎉`,
                  }),
                }).catch(() => {});
              }}
            />
          )}
        </div>
      )}
    </>
  );
};
