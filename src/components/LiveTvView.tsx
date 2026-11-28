import React, { useState, useEffect, useRef, useMemo } from 'react';
import Hls from 'hls.js';
import {
  Tv,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  PictureInPicture2,
  Star,
  Search,
  Crown,
  Lock,
  Sparkles,
  Check,
  ChevronLeft,
  ChevronRight,
  SkipBack,
  SkipForward,
  Radio,
  Film,
  Trophy,
  Newspaper,
  Compass,
  Baby,
  Music,
  Subtitles,
  Settings,
  Clock,
  ArrowLeft,
  Coins,
  ShieldCheck,
  X,
} from 'lucide-react';
import { TvChannel, TvSeries, TvSeriesEpisode, TvSubscriptionInfo, User } from '../types';
import { db } from '../services/db';

interface LiveTvViewProps {
  currentUser: User;
  onClose: () => void;
}

const TV_CHANNELS: TvChannel[] = [
  {
    id: 'ch_juktora_sports_1',
    name: 'Juktora Sports 4K UHD',
    category: 'sports',
    country: 'Global',
    language: 'EN / BN',
    streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    fallbackStreamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    isLive: true,
    isPremium: false,
    nowPlaying: 'Cricket T20 World Series · Live Matchday Studio',
    nextPlaying: 'Champions League Tactical Highlights',
    epgSchedule: [
      { time: 'Now', title: 'Cricket T20 World Series · Live Matchday Studio', duration: '90m' },
      { time: '+1h', title: 'Champions League Tactical Highlights', duration: '60m' },
      { time: '+2h', title: 'Premier League Super Sunday Replay', duration: '120m' },
    ],
    viewersLabel: '42.8K watching',
    resolution: '4K HDR',
  },
  {
    id: 'ch_premier_arena',
    name: 'Premier Arena Sports HD',
    category: 'sports',
    country: 'UK',
    language: 'English',
    streamUrl: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
    fallbackStreamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    isLive: true,
    isPremium: true,
    nowPlaying: 'European Football Live Analysis & Stats Center',
    nextPlaying: 'Derby Weekend Full Match Coverage',
    epgSchedule: [
      { time: 'Now', title: 'European Football Live Analysis & Stats Center', duration: '60m' },
      { time: '+1h', title: 'Derby Weekend Full Match Coverage', duration: '110m' },
      { time: '+3h', title: 'NBA Courtside Overtime Desk', duration: '60m' },
    ],
    viewersLabel: '31.4K watching',
    resolution: '4K HDR',
  },
  {
    id: 'ch_cricket_world',
    name: 'Cricket Max Live',
    category: 'sports',
    country: 'Bangladesh / Global',
    language: 'BN / EN',
    streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
    fallbackStreamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
    isLive: true,
    isPremium: true,
    nowPlaying: 'Asia T20 Championship · Pitch Report & Live Desk',
    nextPlaying: 'Classic Bangladesh Victories Documentary',
    epgSchedule: [
      { time: 'Now', title: 'Asia T20 Championship · Pitch Report & Live Desk', duration: '90m' },
      { time: '+1.5h', title: 'Classic Bangladesh Victories Documentary', duration: '45m' },
      { time: '+2.5h', title: 'Powerplay Sixes Countdown', duration: '60m' },
    ],
    viewersLabel: '54.2K watching',
    resolution: '1080p HD',
  },
  {
    id: 'ch_global_news_24',
    name: 'WorldPulse News 24/7',
    category: 'news',
    country: 'International',
    language: 'English',
    streamUrl: 'https://cph-p2p-msl.akamaized.net/hls/live/2000341/test/master.m3u8',
    fallbackStreamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4',
    isLive: true,
    isPremium: false,
    nowPlaying: 'Global Markets & Breaking Headlines Live',
    nextPlaying: 'Tech Frontier & AI World Report',
    epgSchedule: [
      { time: 'Now', title: 'Global Markets & Breaking Headlines Live', duration: '60m' },
      { time: '+1h', title: 'Tech Frontier & AI World Report', duration: '45m' },
      { time: '+2h', title: 'Asia-Pacific Nightly Briefing', duration: '60m' },
    ],
    viewersLabel: '19.6K watching',
    resolution: '1080p HD',
  },
  {
    id: 'ch_bengal_headline',
    name: 'Desh Bangla News HD',
    category: 'news',
    country: 'Bangladesh',
    language: 'Bangla',
    streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    fallbackStreamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4',
    isLive: true,
    isPremium: false,
    nowPlaying: 'সন্ধ্যা লাইভ সংবাদ ও অর্থনীতি বিশ্লেষণ',
    nextPlaying: 'প্রযুক্তি ও প্রবাসী সংযোগ বুলেটিন',
    epgSchedule: [
      { time: 'Now', title: 'সন্ধ্যা লাইভ সংবাদ ও অর্থনীতি বিশ্লেষণ', duration: '60m' },
      { time: '+1h', title: 'প্রযুক্তি ও প্রবাসী সংযোগ বুলেটিন', duration: '30m' },
      { time: '+1.5h', title: 'বিশেষ টকশো: আজকের বিশ্ব', duration: '60m' },
    ],
    viewersLabel: '27.1K watching',
    resolution: '1080p HD',
  },
  {
    id: 'ch_cinema_premiere',
    name: 'CineMax Ultra Premiere',
    category: 'movies',
    country: 'USA / Global',
    language: 'English',
    streamUrl: 'https://bitdash-a.akamaihd.net/content/MI201109210084_1/m3u8s/f08e80da-bf1d-4e3d-8899-f0f6155f6efa.m3u8',
    fallbackStreamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
    isLive: true,
    isPremium: true,
    nowPlaying: 'Tears of Steel · Director’s 4K Sci-Fi Cut',
    nextPlaying: 'Sintel · Fantasy Action Feature',
    epgSchedule: [
      { time: 'Now', title: 'Tears of Steel · Director’s 4K Sci-Fi Cut', duration: '95m' },
      { time: '+1.5h', title: 'Sintel · Fantasy Action Feature', duration: '85m' },
      { time: '+3h', title: 'Midnight Action Blockbuster', duration: '115m' },
    ],
    viewersLabel: '22.9K watching',
    resolution: '4K HDR',
  },
  {
    id: 'ch_nature_earth',
    name: 'TerraWild 4K Documentary',
    category: 'documentary',
    country: 'Global',
    language: 'English',
    streamUrl: 'https://test-streams.mux.dev/pts_shift/master.m3u8',
    fallbackStreamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
    isLive: true,
    isPremium: false,
    nowPlaying: 'Oceans Uncharted: Deep Pacific Expedition',
    nextPlaying: 'Sundarbans: Guardians of the Mangroves',
    epgSchedule: [
      { time: 'Now', title: 'Oceans Uncharted: Deep Pacific Expedition', duration: '55m' },
      { time: '+1h', title: 'Sundarbans: Guardians of the Mangroves', duration: '50m' },
      { time: '+2h', title: 'Cosmos & Exoplanet Frontiers', duration: '60m' },
    ],
    viewersLabel: '14.5K watching',
    resolution: '4K HDR',
  },
  {
    id: 'ch_kids_universe',
    name: 'ToonSpark Kids HD',
    category: 'kids',
    country: 'Global',
    language: 'Multi',
    streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    fallbackStreamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    isLive: true,
    isPremium: false,
    nowPlaying: 'Big Buck Bunny · Animated Forest Adventures',
    nextPlaying: 'Creative Science Workshop for Kids',
    epgSchedule: [
      { time: 'Now', title: 'Big Buck Bunny · Animated Forest Adventures', duration: '30m' },
      { time: '+30m', title: 'Creative Science Workshop for Kids', duration: '30m' },
      { time: '+1h', title: 'Bedtime Tales & Animation', duration: '45m' },
    ],
    viewersLabel: '18.2K watching',
    resolution: '1080p HD',
  },
  {
    id: 'ch_stage_music',
    name: 'VibeStage Live Music TV',
    category: 'music',
    country: 'Global',
    language: 'Multi',
    streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4',
    fallbackStreamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
    isLive: true,
    isPremium: false,
    nowPlaying: 'Acoustic Sessions & Top 40 Global Charts',
    nextPlaying: 'Dhaka Folk & Indie Unplugged',
    epgSchedule: [
      { time: 'Now', title: 'Acoustic Sessions & Top 40 Global Charts', duration: '60m' },
      { time: '+1h', title: 'Dhaka Folk & Indie Unplugged', duration: '60m' },
    ],
    viewersLabel: '11.8K watching',
    resolution: '1080p HD',
  },
];

const TV_SERIES_CATALOG: TvSeries[] = [
  {
    id: 'ser_cyber_horizon',
    title: 'Cyber Horizon: Zero Latency',
    genre: 'Sci-Fi Thriller',
    year: '2026',
    rating: '9.1 ★',
    isPremium: false,
    posterGradient: 'from-indigo-700 via-blue-700 to-cyan-600',
    synopsis: 'A team of cryptographers uncovers a quantum mesh hidden beneath ocean fiber cables.',
    episodes: [
      {
        id: 'ep_ch_s1e1',
        season: 1,
        episode: 1,
        title: 'S1 E1 · The Glass Signal',
        duration: '12:14',
        streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
        synopsis: 'Amsterdam station detects an encrypted burst coming from an abandoned orbital relay.',
      },
      {
        id: 'ep_ch_s1e2',
        season: 1,
        episode: 2,
        title: 'S1 E2 · Protocol Zero',
        duration: '10:53',
        streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
        synopsis: 'The team races against an AI counter-intrusion firewall across three continents.',
      },
    ],
  },
  {
    id: 'ser_crimson_wicket',
    title: 'The Crimson Wicket: Inside Glory',
    genre: 'Sports Docuseries',
    year: '2026',
    rating: '9.4 ★',
    isPremium: true,
    posterGradient: 'from-emerald-700 via-teal-700 to-sky-700',
    synopsis: 'Behind the dressing-room doors during the most dramatic international cricket tour of the decade.',
    episodes: [
      {
        id: 'ep_cw_s1e1',
        season: 1,
        episode: 1,
        title: 'S1 E1 · Under the Floodlights',
        duration: '14:48',
        streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        synopsis: 'Preparation camp under intense monsoon skies and high-pressure net sessions.',
      },
      {
        id: 'ep_cw_s1e2',
        season: 1,
        episode: 2,
        title: 'S1 E2 · Final Over Nerve',
        duration: '15:02',
        streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
        synopsis: 'Six balls remaining and a sold-out stadium holding its breath.',
      },
    ],
  },
  {
    id: 'ser_blade_dragon',
    title: 'Chronicles of Sintel',
    genre: 'Fantasy Adventure',
    year: '2025',
    rating: '8.9 ★',
    isPremium: true,
    posterGradient: 'from-rose-700 via-amber-700 to-orange-600',
    synopsis: 'An epic quest across frozen mountain citadels to rescue a lost guardian dragon.',
    episodes: [
      {
        id: 'ep_bd_s1e1',
        season: 1,
        episode: 1,
        title: 'S1 E1 · Valley of Ashes',
        duration: '14:48',
        streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
        synopsis: 'A lone traveler discovers ancient tracks leading into the forbidden highlands.',
      },
      {
        id: 'ep_bd_s1e2',
        season: 1,
        episode: 2,
        title: 'S1 E2 · Wings Above the Peak',
        duration: '09:56',
        streamUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        synopsis: 'Allies unite before the solstice storm hits the citadel.',
      },
    ],
  },
];

const FREE_PREVIEW_LIMIT_SEC = 45;

export const LiveTvView: React.FC<LiveTvViewProps> = ({ currentUser, onClose }) => {
  const isBn = db.getLanguage() === 'bn';
  const [subscription, setSubscription] = useState<TvSubscriptionInfo>({
    userId: currentUser.id,
    plan: 'free',
    isActive: false,
  });
  const [favorites, setFavorites] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Playback target: either a live channel OR a series episode
  const [activeChannelId, setActiveChannelId] = useState<string>(TV_CHANNELS[0].id);
  const [activeEpisode, setActiveEpisode] = useState<{
    series: TvSeries;
    episode: TvSeriesEpisode;
  } | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [quality, setQuality] = useState<'Auto' | '1080p' | '720p' | '480p'>('Auto');
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [streamErrorNotice, setStreamErrorNotice] = useState<string | null>(null);
  const [isUsingFallback, setIsUsingFallback] = useState(false);

  // Free preview countdown for premium channels/episodes
  const [previewSecondsLeft, setPreviewSecondsLeft] = useState(FREE_PREVIEW_LIMIT_SEC);
  const [isPreviewLocked, setIsPreviewLocked] = useState(false);

  // Subscription checkout modal
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly'>('monthly');
  const [paymentMethod, setPaymentMethod] = useState<'coins' | 'bkash' | 'nagad' | 'card'>('coins');
  const [paymentRef, setPaymentRef] = useState('');
  const [submittingSub, setSubmittingSub] = useState(false);
  const [subFeedback, setSubFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const activeChannel = useMemo(
    () => TV_CHANNELS.find((c) => c.id === activeChannelId) || TV_CHANNELS[0],
    [activeChannelId]
  );

  const isCurrentContentPremium = activeEpisode
    ? activeEpisode.series.isPremium
    : activeChannel.isPremium;

  const activeStreamUrl = useMemo(() => {
    if (activeEpisode) return activeEpisode.episode.streamUrl;
    if (isUsingFallback && activeChannel.fallbackStreamUrl) {
      return activeChannel.fallbackStreamUrl;
    }
    return activeChannel.streamUrl;
  }, [activeEpisode, activeChannel, isUsingFallback]);

  // Load TV subscription & favorites from backend
  useEffect(() => {
    let active = true;
    const loadState = async () => {
      try {
        const res = await fetch(`/api/tv/state?userId=${encodeURIComponent(currentUser.id)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const json = await res.json();
        if (!active || !json?.ok) return;
        if (json.subscription) setSubscription(json.subscription);
        if (Array.isArray(json.favorites)) setFavorites(json.favorites);
      } catch {
        // Offline / fallback keeps default state
      }
    };
    void loadState();
    return () => {
      active = false;
    };
  }, [currentUser.id]);

  // Reset preview timer when switching channel/episode
  useEffect(() => {
    setIsUsingFallback(false);
    setStreamErrorNotice(null);
    setPreviewSecondsLeft(FREE_PREVIEW_LIMIT_SEC);
    setIsPreviewLocked(false);
  }, [activeChannelId, activeEpisode?.episode.id]);

  // Free preview countdown for non-subscribers watching premium content
  useEffect(() => {
    if (!isCurrentContentPremium || subscription.isActive) {
      setIsPreviewLocked(false);
      return;
    }
    if (!isPlaying || isPreviewLocked) return;

    const timer = window.setInterval(() => {
      setPreviewSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsPreviewLocked(true);
          setIsPlaying(false);
          if (videoRef.current) {
            videoRef.current.pause();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isCurrentContentPremium, subscription.isActive, isPlaying, isPreviewLocked]);

  // Attach HLS or MP4 source to <video>
  useEffect(() => {
    const video = videoRef.current;
    if (!video || isPreviewLocked) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const url = activeStreamUrl;
    const isHls = /\.m3u8(\?|$)/i.test(url);

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        maxBufferLength: 20,
      });
      hlsRef.current = hls;
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (quality !== 'Auto' && hls.levels.length > 1) {
          const targetHeight = quality === '1080p' ? 1080 : quality === '720p' ? 720 : 480;
          const bestIdx = hls.levels.findIndex((l) => l.height <= targetHeight);
          if (bestIdx !== -1) hls.currentLevel = bestIdx;
        }
        video.play().catch(() => {});
        setIsPlaying(true);
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (data.fatal) {
          if (!activeEpisode && activeChannel.fallbackStreamUrl && !isUsingFallback) {
            setIsUsingFallback(true);
          } else {
            setStreamErrorNotice(
              isBn
                ? 'এই স্ট্রিমটি সাময়িকভাবে অনুপলব্ধ — ব্যাকআপ ফিডে চলছে।'
                : 'Primary broadcast unreachable — switched to backup stream.'
            );
          }
        }
      });
    } else {
      video.src = url;
      video.load();
      video.play().catch(() => {});
      setIsPlaying(true);
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeStreamUrl, isPreviewLocked]);

  // Sync quality preference if HLS loaded
  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls || !hls.levels || hls.levels.length === 0) return;
    if (quality === 'Auto') {
      hls.currentLevel = -1;
      return;
    }
    const targetHeight = quality === '1080p' ? 1080 : quality === '720p' ? 720 : 480;
    const idx = hls.levels.findIndex((l) => l.height <= targetHeight);
    if (idx !== -1) hls.currentLevel = idx;
  }, [quality]);

  // Sync mute & volume
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
    video.volume = volume;
  }, [isMuted, volume]);

  const togglePlayPause = () => {
    if (isPreviewLocked) {
      setIsCheckoutOpen(true);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const handleTogglePiP = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (video.requestPictureInPicture) {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore unsupported PiP errors
    }
  };

  const handleToggleFullscreen = () => {
    const el = playerContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const handleZapChannel = (dir: -1 | 1) => {
    setActiveEpisode(null);
    const idx = TV_CHANNELS.findIndex((c) => c.id === activeChannelId);
    const nextIdx = (idx + dir + TV_CHANNELS.length) % TV_CHANNELS.length;
    setActiveChannelId(TV_CHANNELS[nextIdx].id);
  };

  const handleToggleFavorite = async (channelId: string) => {
    const optimistic = favorites.includes(channelId)
      ? favorites.filter((f) => f !== channelId)
      : [channelId, ...favorites];
    setFavorites(optimistic);
    try {
      const res = await fetch('/api/tv/favorite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.id, channelId }),
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.favorites)) setFavorites(json.favorites);
      }
    } catch {
      // keep optimistic
    }
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingSub(true);
    setSubFeedback(null);
    try {
      const res = await fetch('/api/tv/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          plan: selectedPlan,
          paymentMethod,
          paymentRef: paymentRef.trim() || `REF_${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setSubFeedback({
          type: 'err',
          text: json?.error || (isBn ? 'সাবস্ক্রিপশন সম্পন্ন হয়নি।' : 'Subscription failed.'),
        });
        return;
      }
      setSubscription(json.subscription);
      setIsPreviewLocked(false);
      setSubFeedback({
        type: 'ok',
        text: isBn
          ? 'অভিনন্দন! আপনার Global Live TV সাবস্ক্রিপশন সক্রিয় হয়েছে!'
          : 'Activated! All 4K Sports, Live TV & Series are now unlocked.',
      });
      await db.syncFromServer(true);
      window.setTimeout(() => {
        setIsCheckoutOpen(false);
        setSubFeedback(null);
      }, 1100);
    } catch {
      setSubFeedback({
        type: 'err',
        text: isBn ? 'নেটওয়ার্ক ত্রুটি, আবার চেষ্টা করুন।' : 'Network error. Please retry.',
      });
    } finally {
      setSubmittingSub(false);
    }
  };

  const filteredChannels = useMemo(() => {
    return TV_CHANNELS.filter((ch) => {
      if (selectedCategory === 'favorites' && !favorites.includes(ch.id)) return false;
      if (
        selectedCategory !== 'all' &&
        selectedCategory !== 'favorites' &&
        selectedCategory !== 'series' &&
        ch.category !== selectedCategory
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          ch.name.toLowerCase().includes(q) ||
          ch.nowPlaying.toLowerCase().includes(q) ||
          ch.country.toLowerCase().includes(q) ||
          ch.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [selectedCategory, searchQuery, favorites]);

  const filteredSeries = useMemo(() => {
    if (!searchQuery.trim()) return TV_SERIES_CATALOG;
    const q = searchQuery.toLowerCase();
    return TV_SERIES_CATALOG.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.genre.toLowerCase().includes(q) ||
        s.synopsis.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const categories = [
    { id: 'all', label: isBn ? 'সব চ্যানেল' : 'All Channels', icon: Tv },
    { id: 'favorites', label: isBn ? 'প্রিয়' : 'Favorites', icon: Star },
    { id: 'sports', label: isBn ? 'লাইভ স্পোর্টস' : 'Sports', icon: Trophy },
    { id: 'news', label: isBn ? 'নিউজ ২৪/৭' : 'News', icon: Newspaper },
    { id: 'movies', label: isBn ? 'মুভি' : 'Movies', icon: Film },
    { id: 'series', label: isBn ? 'ওয়েব সিরিজ' : 'Series', icon: Sparkles },
    { id: 'documentary', label: isBn ? 'ডকুমেন্টারি' : 'Docs', icon: Compass },
    { id: 'kids', label: isBn ? 'কিডস' : 'Kids', icon: Baby },
    { id: 'music', label: isBn ? 'মিউজিক' : 'Music', icon: Music },
  ];

  return (
    <div className="min-h-screen w-full bg-[#0b0d12] flex flex-col select-none">
      {/* Standalone Streaming Website Masthead */}
      <header className="sticky top-0 z-30 bg-[#12151d]/95 backdrop-blur-md border-b border-white/10 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            title={isBn ? 'যুক্তরায় ফিরুন' : 'Back to Juktora'}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isBn ? 'ফিরে যান' : 'Back'}</span>
          </button>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1877F2] to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Tv className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-white truncate">
                {isBn ? 'গ্লোবাল লাইভ টিভি, স্পোর্টস ও সিরিজ' : 'Global Live TV, Sports & Series'}
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-[10px] font-extrabold text-rose-400">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                LIVE HD
              </span>
            </div>
            <p className="text-xs text-[#B0B3B8] truncate">
              {isBn
                ? 'বিশ্বের সেরা স্পোর্টস, ২৪/৭ নিউজ, সিনেমা এবং প্রিমিয়াম সিরিজ দেখুন'
                : 'Stream live global sports, 24/7 news networks, movies & original series'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {subscription.isActive ? (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center gap-2">
              <Crown className="w-4 h-4 text-emerald-400" />
              <div className="text-left">
                <p className="text-xs font-extrabold text-emerald-300 leading-none">
                  {subscription.plan === 'yearly' ? 'Ultra Annual Pass' : 'Pro Monthly Pass'}
                </p>
                <p className="text-[10px] text-emerald-400/80 mt-0.5">
                  {subscription.expiresAtMs
                    ? `${isBn ? 'মেয়াদ:' : 'Valid until'} ${new Date(
                        subscription.expiresAtMs
                      ).toLocaleDateString()}`
                    : 'Active'}
                </p>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer transition-all"
            >
              <Crown className="w-4 h-4" />
              <span>{isBn ? 'সাবস্ক্রিপশন নিন' : 'Upgrade to TV Pro'}</span>
            </button>
          )}
        </div>
      </header>

      <div className="max-w-[1600px] mx-auto w-full px-3 sm:px-6 py-4 pb-24 lg:pb-16 flex-1">
      {/* Main Broadcast Grid: Video Stage + EPG Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 mb-4">
        {/* Video Player Container (8 cols) */}
        <div className="lg:col-span-8 bg-[#242526] rounded-2xl border border-[#3E4042]/80 overflow-hidden shadow-md">
          <div
            ref={playerContainerRef}
            className="relative aspect-video bg-black w-full group overflow-hidden"
          >
            <video
              ref={videoRef}
              playsInline
              autoPlay
              onClick={togglePlayPause}
              onError={() => {
                if (!activeEpisode && activeChannel.fallbackStreamUrl && !isUsingFallback) {
                  setIsUsingFallback(true);
                }
              }}
              className="w-full h-full object-contain bg-black cursor-pointer"
            />

            {/* Top Broadcast Overlay */}
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-white/10">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-rose-400">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  {activeEpisode ? 'SERIES VOD' : 'LIVE'}
                </span>
                <span className="text-white/40">·</span>
                <span className="text-xs font-bold text-white truncate max-w-[200px] sm:max-w-xs">
                  {activeEpisode ? activeEpisode.series.title : activeChannel.name}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {!activeEpisode && (
                  <span className="px-2 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-white/10 text-[10px] font-extrabold text-sky-300">
                    {activeChannel.resolution}
                  </span>
                )}
                {isCurrentContentPremium && !subscription.isActive && !isPreviewLocked && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-extrabold shadow-md">
                    {isBn ? `ফ্রি প্রিভিউ: ${previewSecondsLeft}s` : `Free Preview: ${previewSecondsLeft}s`}
                  </span>
                )}
              </div>
            </div>

            {/* Simulated Live Closed Captions */}
            {captionsEnabled && !isPreviewLocked && (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-black/80 text-white text-xs sm:text-sm font-medium max-w-[85%] text-center pointer-events-none">
                {activeEpisode
                  ? activeEpisode.episode.synopsis
                  : `${activeChannel.name}: ${activeChannel.nowPlaying}`}
              </div>
            )}

            {/* Premium Paywall Lock Overlay */}
            {isPreviewLocked && (
              <div className="absolute inset-0 bg-slate-950/92 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center z-20">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mb-3">
                  <Lock className="w-7 h-7" />
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-white">
                  {isBn
                    ? 'ফ্রি প্রিভিউ শেষ — প্রিমিয়াম চ্যানেল আনলক করুন'
                    : 'Free Preview Ended — Unlock Global TV Pro'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 max-w-md">
                  {isBn
                    ? '৪কে লাইভ স্পোর্টস, ক্রিকেট, ফুটবল এবং সকল ওয়েব সিরিজ দেখতে মাসিক বা বাৎসরিক পাস নিন।'
                    : 'Subscribe with Juktora Coins or mobile banking to stream uninterrupted 4K Sports, Movies & Series.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
                  <button
                    type="button"
                    onClick={() => setIsCheckoutOpen(true)}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer shadow-lg"
                  >
                    <Crown className="w-4 h-4" />
                    <span>{isBn ? 'সাবস্ক্রাইব করুন (৫ কয়েন/মাস)' : 'Subscribe Now (5 Coins/mo)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveEpisode(null);
                      setActiveChannelId(TV_CHANNELS[0].id);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                  >
                    {isBn ? 'ফ্রি চ্যানেল দেখুন' : 'Watch Free Channels'}
                  </button>
                </div>
              </div>
            )}

            {/* Player Bottom Controls Bar */}
            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => handleZapChannel(-1)}
                  className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer"
                  title="Previous Channel"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="w-8 h-8 rounded-full bg-[#1877F2] hover:bg-blue-600 text-white flex items-center justify-center cursor-pointer"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleZapChannel(1)}
                  className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer"
                  title="Next Channel"
                >
                  <SkipForward className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer ml-1"
                  title={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    if (v > 0 && isMuted) setIsMuted(false);
                  }}
                  className="w-16 sm:w-24 accent-[#1877F2] cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCaptionsEnabled((c) => !c)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                    captionsEnabled
                      ? 'bg-[#1877F2] text-white'
                      : 'bg-white/10 hover:bg-white/20 text-slate-200'
                  }`}
                  title="Toggle Subtitles"
                >
                  <Subtitles className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">CC</span>
                </button>

                <div className="flex items-center bg-white/10 rounded-lg px-1.5 py-0.5 text-[11px] text-white">
                  <Settings className="w-3 h-3 mr-1 text-slate-300" />
                  <select
                    value={quality}
                    onChange={(e) => setQuality(e.target.value as any)}
                    className="bg-transparent text-white font-bold outline-hidden cursor-pointer"
                  >
                    <option value="Auto" className="bg-slate-900">Auto</option>
                    <option value="1080p" className="bg-slate-900">1080p</option>
                    <option value="720p" className="bg-slate-900">720p</option>
                    <option value="480p" className="bg-slate-900">480p</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleTogglePiP}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  title="Picture-in-Picture"
                >
                  <PictureInPicture2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  title="Fullscreen"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Now Playing Info Bar */}
          <div className="p-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#3E4042]/70">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold text-white truncate">
                  {activeEpisode ? activeEpisode.episode.title : activeChannel.nowPlaying}
                </h2>
                {isCurrentContentPremium && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-extrabold border border-amber-500/35">
                    PRO
                  </span>
                )}
              </div>
              <p className="text-xs text-[#B0B3B8] mt-0.5 truncate">
                {activeEpisode
                  ? `${activeEpisode.series.title} · ${activeEpisode.series.genre} · ${activeEpisode.episode.duration}`
                  : `${activeChannel.name} · ${activeChannel.country} (${activeChannel.language}) · ${activeChannel.viewersLabel}`}
              </p>
              {streamErrorNotice && (
                <p className="text-[11px] text-amber-400 mt-1">{streamErrorNotice}</p>
              )}
            </div>

            {!activeEpisode && (
              <button
                type="button"
                onClick={() => handleToggleFavorite(activeChannel.id)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  favorites.includes(activeChannel.id)
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                    : 'bg-[#3A3B3C] border-[#4E4F50] text-[#E4E6EB] hover:bg-[#4E4F50]'
                }`}
              >
                <Star
                  className={`w-4 h-4 ${
                    favorites.includes(activeChannel.id) ? 'fill-amber-400 text-amber-400' : ''
                  }`}
                />
                <span>{favorites.includes(activeChannel.id) ? (isBn ? 'প্রিয়' : 'Saved') : (isBn ? 'প্রিয় তালিকায় রাখুন' : 'Favorite')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right EPG Schedule & Up Next Column (4 cols) */}
        <div className="lg:col-span-4 bg-[#242526] rounded-2xl border border-[#3E4042]/80 p-3.5 flex flex-col max-h-[460px]">
          <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[#3E4042]/70">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#4599FF]" />
              <span>
                {activeEpisode
                  ? isBn
                    ? 'সিরিজের পর্বসমূহ'
                    : 'Series Episodes'
                  : isBn
                  ? 'টিভি গাইড (EPG সূচি)'
                  : 'Program Guide (EPG)'}
              </span>
            </h3>
            <span className="text-[11px] text-[#B0B3B8]">
              {activeEpisode ? `${activeEpisode.series.episodes.length} eps` : 'Today'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {activeEpisode ? (
              activeEpisode.series.episodes.map((ep) => {
                const isCurrentEp = ep.id === activeEpisode.episode.id;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() =>
                      setActiveEpisode({ series: activeEpisode.series, episode: ep })
                    }
                    className={`w-full p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      isCurrentEp
                        ? 'bg-[#1877F2]/20 border-[#1877F2]/60'
                        : 'bg-[#18191a]/70 border-[#3E4042]/60 hover:bg-[#3A3B3C]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-white truncate">{ep.title}</span>
                      <span className="text-[10px] font-bold text-[#4599FF] shrink-0">
                        {ep.duration}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#B0B3B8] mt-1 line-clamp-2">{ep.synopsis}</p>
                  </button>
                );
              })
            ) : (
              <>
                {activeChannel.epgSchedule.map((slot, i) => (
                  <div
                    key={i}
                    className={`p-2.5 rounded-xl border ${
                      i === 0
                        ? 'bg-[#1877F2]/15 border-[#1877F2]/50'
                        : 'bg-[#18191a]/70 border-[#3E4042]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                          i === 0
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-[#3A3B3C] text-[#B0B3B8]'
                        }`}
                      >
                        {slot.time}
                      </span>
                      <span className="text-[10px] text-[#B0B3B8]">{slot.duration}</span>
                    </div>
                    <p className="text-xs font-bold text-white mt-1.5">{slot.title}</p>
                  </div>
                ))}

                <div className="pt-2 border-t border-[#3E4042]/70">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#B0B3B8] mb-2">
                    {isBn ? 'দ্রুত চ্যানেল পরিবর্তন' : 'Quick Channel Zap'}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {TV_CHANNELS.slice(0, 6).map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setActiveEpisode(null);
                          setActiveChannelId(ch.id);
                        }}
                        className={`px-2.5 py-2 rounded-xl text-left border text-[11px] font-bold truncate cursor-pointer transition-colors ${
                          ch.id === activeChannelId
                            ? 'bg-[#1877F2] border-[#1877F2] text-white'
                            : 'bg-[#18191a] border-[#3E4042] text-[#E4E6EB] hover:bg-[#3A3B3C]'
                        }`}
                      >
                        {ch.name}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Category Filter + Search Bar */}
      <div className="bg-[#242526] rounded-2xl border border-[#3E4042]/80 p-3 mb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#1877F2] text-white shadow-xs'
                      : 'bg-[#3A3B3C] hover:bg-[#4E4F50] text-[#E4E6EB]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 bg-[#18191a] border border-[#3E4042] rounded-xl px-3 h-9 w-full sm:w-64">
            <Search className="w-4 h-4 text-[#B0B3B8] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isBn ? 'চ্যানেল বা সিরিজ খুঁজুন...' : 'Search channels or series...'}
              className="bg-transparent border-none outline-hidden text-xs text-white placeholder-[#B0B3B8] w-full"
            />
          </div>
        </div>
      </div>

      {/* Live TV Channels Grid */}
      {selectedCategory !== 'series' && (
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2.5 px-1">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-rose-400" />
              <span>
                {isBn ? 'গ্লোবাল লাইভ চ্যানেল' : 'Live Broadcast Channels'} ({filteredChannels.length})
              </span>
            </h3>
          </div>

          {filteredChannels.length === 0 ? (
            <div className="bg-[#242526] rounded-2xl border border-[#3E4042]/70 p-8 text-center text-xs text-[#B0B3B8]">
              {isBn ? 'কোনো চ্যানেল পাওয়া যায়নি।' : 'No matching live channels found.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredChannels.map((ch) => {
                const isSelected = !activeEpisode && ch.id === activeChannelId;
                const isFav = favorites.includes(ch.id);
                return (
                  <div
                    key={ch.id}
                    onClick={() => {
                      setActiveEpisode(null);
                      setActiveChannelId(ch.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`rounded-2xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'bg-[#1877F2]/15 border-[#1877F2] shadow-md'
                        : 'bg-[#242526] border-[#3E4042]/80 hover:border-[#4E4F50] hover:bg-[#2C2D2E]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/20 text-[10px] font-extrabold text-rose-400">
                            LIVE
                          </span>
                          <span className="text-[10px] font-bold text-[#B0B3B8] uppercase">
                            {ch.category} · {ch.resolution}
                          </span>
                          {ch.isPremium && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/20 text-[10px] font-extrabold text-amber-300">
                              <Crown className="w-2.5 h-2.5" /> PRO
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-extrabold text-white mt-1.5 truncate">
                          {ch.name}
                        </h4>
                        <p className="text-xs text-[#B0B3B8] mt-0.5 line-clamp-1">{ch.nowPlaying}</p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleToggleFavorite(ch.id);
                        }}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 cursor-pointer shrink-0"
                        title="Favorite"
                      >
                        <Star
                          className={`w-4 h-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#3E4042]/60 text-[11px]">
                      <span className="text-[#B0B3B8] truncate">
                        {ch.country} · {ch.viewersLabel}
                      </span>
                      <span className="font-extrabold text-[#4599FF] shrink-0">
                        {isSelected ? (isBn ? 'চলছে' : 'Playing') : (isBn ? 'দেখুন →' : 'Watch →')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Original & Sports Series Section */}
      {(selectedCategory === 'all' || selectedCategory === 'series') && (
        <div>
          <div className="flex items-center justify-between mb-2.5 px-1">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>{isBn ? 'জনপ্রিয় সিরিজ ও ডকু-শো' : 'On-Demand Series & Originals'}</span>
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {filteredSeries.map((series) => (
              <div
                key={series.id}
                className="bg-[#242526] rounded-2xl border border-[#3E4042]/80 overflow-hidden flex flex-col"
              >
                <div className={`h-24 bg-gradient-to-br ${series.posterGradient} p-3.5 flex flex-col justify-between`}>
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-full bg-black/40 text-[10px] font-bold text-white">
                      {series.genre}
                    </span>
                    {series.isPremium ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                        PRO SERIES
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-extrabold">
                        FREE
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-extrabold text-white truncate">{series.title}</h4>
                </div>
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] text-[#B0B3B8] mb-1">
                      <span>{series.year}</span>
                      <span>·</span>
                      <span className="text-amber-400 font-bold">{series.rating}</span>
                      <span>·</span>
                      <span>{series.episodes.length} Episodes</span>
                    </div>
                    <p className="text-xs text-slate-300 line-clamp-2">{series.synopsis}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveEpisode({ series, episode: series.episodes[0] });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="w-full py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isBn ? 'এখনই দেখুন' : 'Stream Season 1'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subscription Checkout Inline Panel (Modal overlay strictly for payment flow confirmation) */}
      {isCheckoutOpen && (
        <div
          onClick={() => setIsCheckoutOpen(false)}
          className="fixed inset-0 z-70 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#242526] border border-[#3E4042] rounded-2xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#3E4042]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                  <Crown className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    {isBn ? 'Juktora Global TV Pro পাস' : 'Juktora Global TV Pro Pass'}
                  </h3>
                  <p className="text-[11px] text-[#B0B3B8]">
                    {isBn
                      ? 'সব ৪কে স্পোর্টস, প্রিমিয়াম চ্যানেল ও সিরিজ আনলক করুন'
                      : 'Unlock all 4K Sports, Movies & Exclusive Series'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#3A3B3C] text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubscribe} className="space-y-3.5">
              {/* Plan Selector */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedPlan('monthly')}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    selectedPlan === 'monthly'
                      ? 'bg-[#1877F2]/20 border-[#1877F2]'
                      : 'bg-[#18191a] border-[#3E4042] hover:border-slate-600'
                  }`}
                >
                  <p className="text-xs font-bold text-[#B0B3B8]">
                    {isBn ? 'মাসিক পাস' : 'Monthly Pass'}
                  </p>
                  <p className="text-base font-extrabold text-white mt-0.5">5 Coins / $4.99</p>
                  <p className="text-[10px] text-emerald-400 mt-0.5">30 days full access</p>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedPlan('yearly')}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all relative ${
                    selectedPlan === 'yearly'
                      ? 'bg-amber-500/15 border-amber-500'
                      : 'bg-[#18191a] border-[#3E4042] hover:border-slate-600'
                  }`}
                >
                  <span className="absolute -top-2 right-2 px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[9px] font-extrabold">
                    SAVE 40%
                  </span>
                  <p className="text-xs font-bold text-[#B0B3B8]">
                    {isBn ? 'বাৎসরিক আল্ট্রা' : 'Annual Ultra Pass'}
                  </p>
                  <p className="text-base font-extrabold text-white mt-0.5">35 Coins / $39.99</p>
                  <p className="text-[10px] text-amber-300 mt-0.5">365 days · 4K HDR</p>
                </button>
              </div>

              {/* Payment Method */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#B0B3B8] block">
                  {isBn ? 'পেমেন্ট মাধ্যম নির্বাচন করুন' : 'Payment Method'}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'coins', label: `🪙 Coins (${currentUser.juktoraCoins || 0})` },
                    { id: 'bkash', label: 'bKash' },
                    { id: 'nagad', label: 'Nagad' },
                    { id: 'card', label: 'Card' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id as any)}
                      className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                        paymentMethod === m.id
                          ? 'bg-[#1877F2] border-[#1877F2] text-white'
                          : 'bg-[#18191a] border-[#3E4042] text-[#E4E6EB]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod !== 'coins' && (
                <div>
                  <label className="text-xs font-bold text-[#B0B3B8] block mb-1">
                    {isBn ? 'ট্রানজেকশন আইডি / কার্ড রেফারেন্স' : 'Transaction ID / Payment Reference'}
                  </label>
                  <input
                    type="text"
                    required
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="e.g. TRX98421088"
                    className="w-full h-10 bg-[#18191a] border border-[#3E4042] rounded-xl px-3 text-xs text-white outline-hidden focus:border-[#1877F2]"
                  />
                </div>
              )}

              {subFeedback && (
                <div
                  className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${
                    subFeedback.type === 'ok'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{subFeedback.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submittingSub}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#1877F2] to-indigo-600 hover:brightness-110 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold cursor-pointer flex items-center justify-center gap-2"
              >
                <Coins className="w-4 h-4" />
                <span>
                  {submittingSub
                    ? isBn
                      ? 'সক্রিয় করা হচ্ছে...'
                      : 'Activating...'
                    : isBn
                    ? 'সাবস্ক্রিপশন সক্রিয় করুন'
                    : 'Activate Subscription'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
