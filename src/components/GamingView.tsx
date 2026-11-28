import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Gamepad2,
  Trophy,
  RotateCcw,
  Sparkles,
  Users,
  Play,
  Share2,
  Swords,
  Search,
  Flame,
  Zap,
  Star,
  Clock,
  ArrowRight,
  Shield,
  Volume2,
  VolumeX,
  Copy,
  Check,
  Award,
  Crown,
  ChevronRight,
  RefreshCw,
  Send,
  MessageCircle,
  HelpCircle,
  Eye,
  X,
  Maximize2,
} from 'lucide-react';
import { User } from '../types';
import { db, dbEventBus } from '../services/db';

interface GamingViewProps {
  currentUser: User;
  allUsers?: User[];
  onOpenChat?: (userId: string) => void;
  onViewProfile?: (userId: string) => void;
}

export type GameCategory = 'all' | 'multiplayer' | 'arcade' | 'puzzle' | 'sports' | 'retro';

export interface GameInfo {
  id: string;
  titleEn: string;
  titleBn: string;
  category: GameCategory;
  descriptionEn: string;
  descriptionBn: string;
  icon: string;
  bannerUrl: string;
  isMultiplayer: boolean;
  minPlayers: number;
  maxPlayers: number;
  rating: number;
  playedCount: number;
  badge?: string;
}

const GAMES_CATALOG: GameInfo[] = [
  {
    id: 'connect4',
    titleEn: 'Connect 4 Arena',
    titleBn: 'কানেক্ট ৪ অ্যারেনা',
    category: 'multiplayer',
    descriptionEn: 'Drop colored chips to connect 4 in a row. Battle online friends or smart bot!',
    descriptionBn: '৪টি একই রঙের চিপ এক লাইনে মেলান। বন্ধুদের সাথে অনলাইনে খেলুন!',
    icon: '🔴',
    bannerUrl: 'https://images.unsplash.com/photo-1611996575749-79a3a250f948?w=600&auto=format&fit=crop&q=80',
    isMultiplayer: true,
    minPlayers: 1,
    maxPlayers: 2,
    rating: 4.9,
    playedCount: 48200,
    badge: 'Popular 1v1',
  },
  {
    id: 'tictactoe',
    titleEn: 'Tic-Tac-Toe Pro',
    titleBn: 'টিক-ট্যাক-টো প্রো',
    category: 'multiplayer',
    descriptionEn: 'Classic X vs O duel. Play live against online friends with turn timers & score streaks.',
    descriptionBn: 'অনলাইন বন্ধুদের সাথে বা বট এর বিপক্ষে এক্স ও ও এর দ্বৈরথ লড়াই!',
    icon: '❌',
    bannerUrl: 'https://images.unsplash.com/photo-1668901382969-8c73e450a1f5?w=600&auto=format&fit=crop&q=80',
    isMultiplayer: true,
    minPlayers: 1,
    maxPlayers: 2,
    rating: 4.8,
    playedCount: 91400,
    badge: 'Classic',
  },
  {
    id: 'cricket',
    titleEn: 'Super Over Cricket',
    titleBn: 'সুপার ওভার ক্রিকেট',
    category: 'sports',
    descriptionEn: '6 balls to victory! Tap to time the swing for massive 4s and 6s. Challenge friends to beat your score!',
    descriptionBn: 'ছক্কা মারার সঠিক টাইমিংয়ে ৬ বলে সর্বোচ্চ রান তুলুন। বন্ধুদের চ্যালেঞ্জ করুন!',
    icon: '🏏',
    bannerUrl: 'https://images.unsplash.com/photo-1531415074868-036b107e775a?w=600&auto=format&fit=crop&q=80',
    isMultiplayer: true,
    minPlayers: 1,
    maxPlayers: 2,
    rating: 4.9,
    playedCount: 65100,
    badge: 'Bangla Favorite',
  },
  {
    id: 'snake',
    titleEn: 'Retro Snake Master',
    titleBn: 'ক্লাসিক স্নেক মাস্টার',
    category: 'retro',
    descriptionEn: 'Classic arcade snake! Eat fruits, grow longer, avoid walls and tail. Challenge friends for high score!',
    descriptionBn: 'নস্টালজিক সাপ খেলা! যত খাবেন তত লম্বা হবে, রেকর্ড গড়ে বন্ধুদের ছাড়িয়ে যান।',
    icon: '🐍',
    bannerUrl: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=600&auto=format&fit=crop&q=80',
    isMultiplayer: false,
    minPlayers: 1,
    maxPlayers: 1,
    rating: 4.7,
    playedCount: 78900,
    badge: 'Arcade',
  },
  {
    id: 'puzzle2048',
    titleEn: '2048 Number Merge',
    titleBn: '২০৪৮ সংখ্যা ধাঁধা',
    category: 'puzzle',
    descriptionEn: 'Slide and merge matching number tiles to reach the legendary 2048 tile!',
    descriptionBn: 'সংখ্যাগুলো একসাথে মিলিয়ে ২০৪৮ পর্যন্ত পৌঁছানোর রোমাঞ্চকর ব্রেন গেম!',
    icon: '🔢',
    bannerUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=600&auto=format&fit=crop&q=80',
    isMultiplayer: false,
    minPlayers: 1,
    maxPlayers: 1,
    rating: 4.8,
    playedCount: 54100,
    badge: 'Brain Teaser',
  },
  {
    id: 'rps',
    titleEn: 'Rock Paper Scissors Duel',
    titleBn: 'রক পেপার সিজারস লাইভ',
    category: 'multiplayer',
    descriptionEn: 'Real-time best of 5 showdown against online friends with instant choice reveal!',
    descriptionBn: 'অনলাইন বন্ধুর সাথে সরাসরি ৫ রাউন্ডের তীব্র পাথর-কাগজ-কাঁচি লড়াই!',
    icon: '✊',
    bannerUrl: 'https://images.unsplash.com/photo-1596838132731-3301c3fd4317?w=600&auto=format&fit=crop&q=80',
    isMultiplayer: true,
    minPlayers: 1,
    maxPlayers: 2,
    rating: 4.7,
    playedCount: 39500,
    badge: 'Fast PvP',
  },
  {
    id: 'memory',
    titleEn: 'Memory Flip Challenge',
    titleBn: 'স্মৃতি কার্ড ম্যাচ',
    category: 'puzzle',
    descriptionEn: 'Test your photographic memory! Match all identical emoji pairs in minimum turns.',
    descriptionBn: 'কার্ড উল্টিয়ে একই জোড়া খুঁজে বের করুন! দ্রুততম সময়ে সমাধান করে মেধার পরীক্ষা দিন।',
    icon: '🃏',
    bannerUrl: 'https://images.unsplash.com/photo-1606167668584-78701c57f13d?w=600&auto=format&fit=crop&q=80',
    isMultiplayer: true,
    minPlayers: 1,
    maxPlayers: 2,
    rating: 4.6,
    playedCount: 32000,
    badge: 'Casual',
  },
  {
    id: 'pong',
    titleEn: 'Neon Pong 1v1',
    titleBn: 'নিওন পিং-পং ডুয়েট',
    category: 'arcade',
    descriptionEn: 'Classic two-paddle ball deflection game with neon visual trails and powerups.',
    descriptionBn: 'দ্রুতগতির প্যাডেল ও বল বাউন্স খেলা, ৫ পয়েন্ট তুললেই চ্যাম্পিয়ন!',
    icon: '🏓',
    bannerUrl: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=600&auto=format&fit=crop&q=80',
    isMultiplayer: true,
    minPlayers: 1,
    maxPlayers: 2,
    rating: 4.8,
    playedCount: 41200,
    badge: 'Speed Action',
  },
  {
    id: 'space_dodger',
    titleEn: 'Galaxy Space Dodger',
    titleBn: 'গ্যালাক্সি স্পেস ডজার',
    category: 'arcade',
    descriptionEn: 'Pilot your spaceship through endless asteroid belts. Collect energy stars!',
    descriptionBn: 'উল্কাপিণ্ড এড়িয়ে স্পেসশিপ চালিয়ে যান ও স্টার পয়েন্ট সংগ্রহ করুন।',
    icon: '🚀',
    bannerUrl: 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?w=600&auto=format&fit=crop&q=80',
    isMultiplayer: false,
    minPlayers: 1,
    maxPlayers: 1,
    rating: 4.7,
    playedCount: 29800,
    badge: 'Sci-Fi',
  },
  {
    id: 'word_scramble',
    titleEn: 'Word Master Blitz',
    titleBn: 'শব্দ তৈরি যুদ্ধ',
    category: 'puzzle',
    descriptionEn: 'Rearrange mixed letters to form valid words before the countdown timer hits 0!',
    descriptionBn: 'এলোমেলো অক্ষর সাজিয়ে সঠিক শব্দ বানান সময়ের আগেই!',
    icon: '🔤',
    bannerUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=80',
    isMultiplayer: true,
    minPlayers: 1,
    maxPlayers: 2,
    rating: 4.9,
    playedCount: 37400,
    badge: 'Brain Duel',
  },
];

export const GamingView: React.FC<GamingViewProps> = ({
  currentUser,
  allUsers = [],
  onOpenChat,
  onViewProfile,
}) => {
  const isBn = db.getLanguage() === 'bn';
  const [, setDbTick] = useState(0);

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => setDbTick((n) => n + 1));
    return unsub;
  }, []);

  // Tabs
  const [activeTab, setActiveTab] = useState<'catalog' | 'friends' | 'playing' | 'leaderboard'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>('all');
  const [activeGameId, setActiveGameId] = useState<string | null>(null);

  // Friend Multiplayer / Room State
  const [roomCode, setRoomCode] = useState('');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [opponentUser, setOpponentUser] = useState<User | null>(null);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleShareScore = (msg: string) => {
    db.createPost({
      content: `🎮 ${msg}`,
      privacy: 'public',
    });
    showToast(isBn ? 'আপনার স্কোর নিউজ ফিডে শেয়ার হয়েছে!' : 'Score shared to your News Feed!');
  };

  // Online confirmed friends
  const friendList = useMemo(() => {
    const myFriendIds = new Set(currentUser.friendIds || []);
    return allUsers.filter((u) => myFriendIds.has(u.id));
  }, [currentUser.friendIds, allUsers]);

  const isFriendOnline = (f: User) =>
    Boolean((f as any).isActive || f.lastActive?.toLowerCase().includes('active') || f.lastActive?.toLowerCase().includes('now'));

  const onlineFriends = useMemo(() => {
    return friendList.filter((f) => isFriendOnline(f));
  }, [friendList]);

  // Handle Challenge Friend
  const handleChallengeFriend = (friend: User, gameId: string = 'connect4') => {
    const code = `JKT-${Math.floor(1000 + Math.random() * 9000)}`;
    setRoomCode(code);
    setActiveRoomId(code);
    setOpponentUser(friend);
    setActiveGameId(gameId);
    setActiveTab('playing');

    // Create a game room in localStorage
    const roomData = {
      roomId: code,
      gameId,
      hostId: currentUser.id,
      hostName: currentUser.name,
      guestId: friend.id,
      guestName: friend.name,
      status: 'waiting',
      createdAt: Date.now(),
    };
    try {
      localStorage.setItem(`juktora_gameroom_${code}`, JSON.stringify(roomData));
    } catch {}

    // Send direct challenge notification in Messenger conversation
    try {
      const conv = db.getOrCreateConversation(friend.id);
      if (conv) {
        db.sendMessage(
          currentUser.id,
          conv.id,
          `🎮 [Juktora Gaming Challenge]\nHey ${friend.name}! I challenge you to play ${
            GAMES_CATALOG.find((g) => g.id === gameId)?.titleEn || 'a game'
          } with me!\n\nRoom Code: ${code}\nJoin now from the Gaming tab!`
        );
      }
    } catch {}

    showToast(
      isBn
        ? `${friend.name}-কে গেমে চ্যালেঞ্জ পাঠানো হয়েছে!`
        : `Challenged ${friend.name} to a live match!`
    );
  };

  // Join Room by Code
  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = roomCode.trim().toUpperCase();
    if (!clean) return;

    // Check if room exists
    const raw = localStorage.getItem(`juktora_gameroom_${clean}`);
    if (raw) {
      try {
        const data = JSON.parse(raw);
        setActiveGameId(data.gameId || 'connect4');
        const host = allUsers.find((u) => u.id === data.hostId) || null;
        setOpponentUser(host);
        setActiveRoomId(clean);
        setActiveTab('playing');
        showToast(isBn ? `রুমে সফলভাবে প্রবেশ করেছেন!` : `Joined room ${clean}!`);
        return;
      } catch {}
    }

    // Default to connect4 duel room with code
    setActiveGameId('connect4');
    setActiveRoomId(clean);
    setActiveTab('playing');
    showToast(isBn ? `রুমে সংযুক্ত হয়েছেন: ${clean}` : `Connected to room ${clean}`);
  };

  // Launch a game
  const handlePlayGame = (gameId: string) => {
    setActiveGameId(gameId);
    setOpponentUser(null);
    setActiveRoomId(null);
    setActiveTab('playing');
  };

  const activeGame = GAMES_CATALOG.find((g) => g.id === activeGameId);

  // Filtered games
  const filteredGames = useMemo(() => {
    return GAMES_CATALOG.filter((g) => {
      const matchCat = selectedCategory === 'all' || g.category === selectedCategory;
      const matchQuery =
        !searchQuery.trim() ||
        g.titleEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        g.titleBn.toLowerCase().includes(searchQuery.toLowerCase()) ||
        g.descriptionEn.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchQuery;
    });
  }, [selectedCategory, searchQuery]);

  return (
    <div className="max-w-6xl mx-auto w-full pb-20 select-none px-2 sm:px-4">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 text-xs sm:text-sm font-bold animate-in fade-in slide-in-from-bottom duration-200">
          <Sparkles className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Banner & Header */}
      <div className="bg-gradient-to-r from-indigo-900 via-purple-900 to-slate-900 rounded-3xl p-5 sm:p-7 shadow-xl border border-indigo-700/40 text-white mb-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur border border-white/20 text-xs font-bold text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isBn ? 'সীমাহীন ইনস্ট্যান্ট গেমস ও ফ্রেন্ড ডুয়েল' : 'Unlimited Games & Live Friend Duels'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2.5">
              <Gamepad2 className="w-8 h-8 text-amber-400" />
              <span>{isBn ? 'যুক্তরা গেমিং এরিনা' : 'Juktora Gaming Universe'}</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
              {isBn
                ? 'অনলাইন বন্ধুদের সরাসরি চ্যালেঞ্জ করুন, আনলিমিটেড গেম খেলুন এবং সর্বোচ্চ স্কোরের ট্রফি জয় করুন!'
                : 'Challenge your online friends live in real-time, play endless instant games & conquer the leaderboard!'}
            </p>
          </div>

          {/* Quick Room Code Entry */}
          <form onSubmit={handleJoinRoom} className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <input
                type="text"
                placeholder={isBn ? 'রুম কোড (উদা: JKT-1234)' : 'Room Code (e.g. JKT-1234)'}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                className="bg-black/40 border border-white/20 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-amber-400 w-44 sm:w-52 font-mono uppercase"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black text-xs sm:text-sm rounded-xl transition-all shadow-md cursor-pointer flex items-center gap-1.5"
            >
              <Swords className="w-4 h-4" />
              <span>{isBn ? 'জয়েন' : 'Join'}</span>
            </button>
          </form>
        </div>

        {/* Live Online Friends Strip */}
        <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-bold text-emerald-300">
              {onlineFriends.length} {isBn ? 'জন বন্ধু অনলাইনে আছেন' : 'Friends Online Now'}
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full">
            {onlineFriends.slice(0, 5).map((friend) => (
              <div
                key={friend.id}
                onClick={() => handleChallengeFriend(friend)}
                className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 cursor-pointer transition-colors"
                title={isBn ? `${friend.name}-কে চ্যালেঞ্জ করুন` : `Challenge ${friend.name}`}
              >
                <div className="relative">
                  <img
                    src={friend.avatar || '/pwa-192x192.png'}
                    alt=""
                    className="w-5 h-5 rounded-full object-cover"
                  />
                  <div className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 border border-slate-900" />
                </div>
                <span className="font-semibold text-white truncate max-w-[80px]">{friend.name.split(' ')[0]}</span>
                <span className="text-[10px] text-amber-300 font-bold">⚡ ডুয়েল</span>
              </div>
            ))}
            {onlineFriends.length > 5 && (
              <button
                onClick={() => setActiveTab('friends')}
                className="text-[11px] text-amber-300 hover:underline font-bold cursor-pointer"
              >
                +{onlineFriends.length - 5} {isBn ? 'অন্যান্য' : 'more'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 mb-6 overflow-x-auto no-scrollbar pb-1">
        <button
          onClick={() => setActiveTab('catalog')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'catalog'
              ? 'bg-[#1877F2] text-white shadow-md'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Gamepad2 className="w-4 h-4" />
          <span>{isBn ? 'সব গেমস (আনলিমিটেড)' : 'All Games (Unlimited)'}</span>
          <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px]">{GAMES_CATALOG.length}+</span>
        </button>

        <button
          onClick={() => setActiveTab('friends')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'friends'
              ? 'bg-[#1877F2] text-white shadow-md'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Swords className="w-4 h-4 text-amber-400" />
          <span>{isBn ? 'অনলাইন বন্ধুদের সাথে খেলুন' : 'Play with Online Friends'}</span>
          {onlineFriends.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[10px]">
              {onlineFriends.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('leaderboard')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'leaderboard'
              ? 'bg-[#1877F2] text-white shadow-md'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Trophy className="w-4 h-4 text-amber-400" />
          <span>{isBn ? 'চ্যাম্পিয়ন লিডারবোর্ড' : 'Leaderboard & Trophies'}</span>
        </button>

        {activeGameId && (
          <button
            onClick={() => setActiveTab('playing')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'playing'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-900/60'
            }`}
          >
            <Play className="w-4 h-4 animate-pulse" />
            <span>{isBn ? 'চলমান খেলা' : 'Now Playing'}: {activeGame?.titleEn || 'Game'}</span>
          </button>
        )}
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: ALL GAMES CATALOG */}
      {/* ========================================================================= */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {/* Search & Category Filter Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={isBn ? 'পছন্দের গেম খুঁজুন (যেমন: ক্রিকেট, সাপ খেলা, ২০৪৮)...' : 'Search unlimited games (Cricket, Snake, 2048)...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border-none text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', en: 'All Games', bn: 'সব গেম' },
                  { id: 'multiplayer', en: '1v1 Online PvP', bn: '১v১ অনলাইন' },
                  { id: 'sports', en: 'Sports & Cricket', bn: 'ক্রিকেট ও স্পোর্টস' },
                  { id: 'arcade', en: 'Arcade', bn: 'আর্কেড' },
                  { id: 'puzzle', en: 'Mind & Puzzle', bn: 'ধাঁধা ও ব্রেন' },
                  { id: 'retro', en: 'Retro Classic', bn: 'রেট্রো ক্লাসিক' },
                ] as { id: GameCategory; en: string; bn: string }[]
              ).map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-[#1877F2] text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {isBn ? cat.bn : cat.en}
                </button>
              ))}
            </div>
          </div>

          {/* Games Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredGames.map((game) => (
              <div
                key={game.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col justify-between group"
              >
                <div>
                  <div className="relative aspect-video overflow-hidden bg-slate-800">
                    <img
                      src={game.bannerUrl}
                      alt={game.titleEn}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    {game.badge && (
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[10px] uppercase shadow-sm">
                        {game.badge}
                      </span>
                    )}
                    {game.isMultiplayer && (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-blue-600/90 text-white font-bold text-[10px] flex items-center gap-1 shadow-sm">
                        <Users className="w-3 h-3" />
                        <span>2P Duel</span>
                      </span>
                    )}
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white">
                      <span className="text-xl">{game.icon}</span>
                      <div className="flex items-center gap-1 text-xs text-amber-300 font-bold">
                        <Star className="w-3.5 h-3.5 fill-amber-300" />
                        <span>{game.rating}</span>
                        <span className="text-slate-300 text-[10px]">({game.playedCount.toLocaleString()} plays)</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 space-y-1.5">
                    <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                      {isBn ? game.titleBn : game.titleEn}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {isBn ? game.descriptionBn : game.descriptionEn}
                    </p>
                  </div>
                </div>

                <div className="p-4 pt-0 flex items-center gap-2">
                  <button
                    onClick={() => handlePlayGame(game.id)}
                    className="flex-1 py-2 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>{isBn ? 'এখনই খেলুন' : 'Play Now'}</span>
                  </button>

                  {game.isMultiplayer && (
                    <button
                      onClick={() => {
                        if (onlineFriends.length > 0) {
                          handleChallengeFriend(onlineFriends[0], game.id);
                        } else if (friendList.length > 0) {
                          handleChallengeFriend(friendList[0], game.id);
                        } else {
                          setActiveTab('friends');
                        }
                      }}
                      className="px-3 py-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 dark:text-amber-400 font-bold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-1"
                      title={isBn ? 'বন্ধুকে চ্যালেঞ্জ' : 'Challenge Friend'}
                    >
                      <Swords className="w-4 h-4" />
                      <span className="hidden sm:inline">{isBn ? 'ডুয়েল' : '1v1'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: PLAY WITH ONLINE FRIENDS */}
      {/* ========================================================================= */}
      {activeTab === 'friends' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-indigo-500" />
                  <span>{isBn ? 'যুক্তরা অনলাইন ফ্রেন্ডস গেমিং লাউঞ্জ' : 'Juktora Friends Gaming Lounge'}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isBn
                    ? 'আপনার তালিকায় থাকা বন্ধুদের সাথে ১v১ ডুয়েল খেলুন অথবা রুম লিংক শেয়ার করে নিমন্ত্রণ পাঠান।'
                    : 'Invite your friends to live turn-based multiplayer duels or share your game room link.'}
                </p>
              </div>

              {/* Room Code Share Button */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const code = `JKT-${Math.floor(1000 + Math.random() * 9000)}`;
                    setRoomCode(code);
                    navigator.clipboard?.writeText(`${window.location.origin}/#gaming-room=${code}`);
                    setCopiedRoomCode(true);
                    setTimeout(() => setCopiedRoomCode(false), 2500);
                    showToast(isBn ? 'রুম লিংক কপি করা হয়েছে!' : 'Room link copied to clipboard!');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedRoomCode ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedRoomCode ? (isBn ? 'কপি হয়েছে' : 'Copied') : (isBn ? 'কাস্টম রুম তৈরি' : 'Create Room')}</span>
                </button>
              </div>
            </div>

            {/* Friends Listing */}
            {friendList.length === 0 ? (
              <div className="text-center py-10 space-y-3">
                <Users className="w-12 h-12 mx-auto text-slate-400" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {isBn ? 'আপনার এখনো কোনো ফ্রেন্ড নেই' : 'No friends added yet'}
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {isBn
                    ? 'ওয়েবসাইটে বন্ধুদের ফ্রেন্ড রিকোয়েস্ট পাঠান। বন্ধু হলে সরাসরি গেমিং ডুয়েল খেলতে পারবেন!'
                    : 'Add friends on Juktora to unlock multiplayer duels and challenge each other!'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {friendList.map((friend) => {
                  const isOnline = isFriendOnline(friend);
                  return (
                    <div
                      key={friend.id}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between gap-3 hover:border-indigo-500/50 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          <img
                            src={friend.avatar || '/pwa-192x192.png'}
                            alt=""
                            className="w-10 h-10 rounded-full object-cover"
                          />
                          <div
                            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-slate-800 ${
                              isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                            {friend.name}
                          </h4>
                          <span
                            className={`text-[11px] font-semibold ${
                              isOnline ? 'text-emerald-500' : 'text-slate-400'
                            }`}
                          >
                            {isOnline
                              ? isBn
                                ? '🟢 অনলাইনে আছেন'
                                : '🟢 Active Now'
                              : isBn
                              ? 'অফলাইন'
                              : 'Offline'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleChallengeFriend(friend, 'connect4')}
                          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black text-xs flex items-center gap-1 shadow-xs cursor-pointer transition-transform active:scale-95"
                        >
                          <Swords className="w-3.5 h-3.5" />
                          <span>{isBn ? 'চ্যালেঞ্জ' : 'Duel'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: ACTIVE PLAYING STAGE */}
      {/* ========================================================================= */}
      {activeTab === 'playing' && (
        <div className="space-y-4">
          {/* Header of Active Game */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-2xl">{activeGame?.icon || '🎮'}</span>
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{isBn ? activeGame?.titleBn : activeGame?.titleEn || 'Interactive Game'}</span>
                  {activeRoomId && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs font-mono font-bold">
                      Room: {activeRoomId}
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {opponentUser
                    ? isBn
                      ? `প্রতিদ্বন্দ্বী: ${opponentUser.name} (১v১ ডুয়েল)`
                      : `Opponent: ${opponentUser.name} (Live 1v1)`
                    : isBn
                    ? 'স্মার্ট এআই অথবা লোকাল প্লেয়ারের বিরুদ্ধে খেলছেন'
                    : 'Playing solo against smart AI / local mode'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('catalog')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
              >
                {isBn ? 'অন্য গেম বাছুন' : 'Switch Game'}
              </button>
            </div>
          </div>

          {/* Render Active Game Engine */}
          {activeGameId === 'connect4' && (
            <Connect4Engine currentUser={currentUser} opponentUser={opponentUser} isBn={isBn} />
          )}

          {activeGameId === 'tictactoe' && (
            <TicTacToeEngine currentUser={currentUser} opponentUser={opponentUser} isBn={isBn} />
          )}

          {activeGameId === 'cricket' && (
            <SuperOverCricketEngine currentUser={currentUser} isBn={isBn} onShareScore={handleShareScore} />
          )}

          {activeGameId === 'snake' && (
            <RetroSnakeEngine currentUser={currentUser} isBn={isBn} onShareScore={handleShareScore} />
          )}

          {activeGameId === 'puzzle2048' && (
            <Puzzle2048Engine currentUser={currentUser} isBn={isBn} onShareScore={handleShareScore} />
          )}

          {activeGameId === 'rps' && (
            <RockPaperScissorsEngine currentUser={currentUser} opponentUser={opponentUser} isBn={isBn} />
          )}

          {activeGameId === 'memory' && (
            <MemoryCardEngine currentUser={currentUser} isBn={isBn} onShareScore={handleShareScore} />
          )}

          {activeGameId === 'pong' && (
            <PongEngine currentUser={currentUser} isBn={isBn} onShareScore={handleShareScore} />
          )}

          {activeGameId === 'space_dodger' && (
            <SpaceDodgerEngine currentUser={currentUser} isBn={isBn} onShareScore={handleShareScore} />
          )}

          {activeGameId === 'word_scramble' && (
            <WordScrambleEngine currentUser={currentUser} isBn={isBn} onShareScore={handleShareScore} />
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: LEADERBOARDS & TOURNAMENT */}
      {/* ========================================================================= */}
      {activeTab === 'leaderboard' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Champions Board (Real Community Leaderboard) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {isBn ? 'সাপ্তাহিক যুক্তরা গেমিং চ্যাম্পিয়ন' : 'Community Gaming Leaderboard'}
                </h3>
              </div>
              <span className="text-[11px] text-emerald-500 font-bold">Live Records</span>
            </div>

            {(() => {
              const entries = db.getGameLeaderboard();
              if (entries.length === 0) {
                return (
                  <div className="py-8 text-center space-y-3">
                    <Trophy className="w-10 h-10 text-amber-500/70 mx-auto" />
                    <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">
                      {isBn
                        ? 'এখনো কোনো স্কোর রেকর্ড হয়নি! যেকোনো গেম খেলে #১ স্থান দখল করুন।'
                        : 'No scores recorded yet! Play any game to claim #1 on the leaderboard.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {isBn ? 'গেম খেলুন' : 'Browse Games'}
                    </button>
                  </div>
                );
              }
              return (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {entries.slice(0, 15).map((item, idx) => (
                    <div
                      key={`${item.userId}-${item.gameId}`}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`font-black text-sm w-6 text-center shrink-0 ${
                            idx === 0
                              ? 'text-amber-400'
                              : idx === 1
                              ? 'text-slate-300'
                              : idx === 2
                              ? 'text-amber-600'
                              : 'text-blue-400'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <img
                          src={item.userAvatar}
                          alt={item.userName}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-xs sm:text-sm text-slate-800 dark:text-white truncate">
                            {item.userName}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">{item.gameTitle}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-bold text-amber-500">
                          {item.bestScore.toLocaleString()} pts
                        </span>
                        {idx < 3 && (
                          <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-full font-bold">
                            {idx === 0 ? '🥇 1st' : idx === 1 ? '🥈 2nd' : '🥉 3rd'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Community Tournaments */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {isBn ? 'আসন্ন ফ্রেন্ডস টুর্নামেন্ট' : 'Upcoming Friends Tournaments'}
                </h3>
              </div>
            </div>

            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-gradient-to-r from-blue-900/40 to-indigo-900/40 border border-blue-500/30 text-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-300 uppercase tracking-wider">Connect 4 Masters</span>
                  <span className="text-xs bg-red-600 px-2 py-0.5 rounded-full font-bold">LIVE REGISTRATION</span>
                </div>
                <h4 className="font-extrabold text-sm sm:text-base">Juktora Connect 4 Grand Slam 2026</h4>
                <p className="text-xs text-slate-300">Prize Pool: 50,000 ⭐ Juktora Stars + Verified Badge</p>
                <button
                  onClick={() => showToast(isBn ? 'টুর্নামেন্টে নাম নিবন্ধন হয়েছে!' : 'Registered for tournament!')}
                  className="w-full py-2 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer mt-2"
                >
                  {isBn ? 'বিনামূল্যে অংশ নিন' : 'Register Free'}
                </button>
              </div>

              <div className="p-4 rounded-xl bg-gradient-to-r from-amber-900/30 to-orange-900/30 border border-amber-500/30 text-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">Super Over Cricket</span>
                  <span className="text-xs bg-emerald-600 px-2 py-0.5 rounded-full font-bold">STARTING FRIDAY</span>
                </div>
                <h4 className="font-extrabold text-sm sm:text-base">Bangla Sixer Cricket Championship</h4>
                <p className="text-xs text-slate-300">Top batsmen win exclusive Juktora Coins & Trophies.</p>
                <button
                  onClick={() => showToast(isBn ? 'টুর্নামেন্টে নাম নিবন্ধন হয়েছে!' : 'Registered for tournament!')}
                  className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-lg transition-colors cursor-pointer mt-2"
                >
                  {isBn ? 'টিম রেজিস্ট্রেশন' : 'Register Squad'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// SUB-GAME 1: CONNECT 4 ENGINE (Interactive 7x6 board with Friend / Smart Bot)
// =============================================================================
function Connect4Engine({
  currentUser,
  opponentUser,
  isBn,
}: {
  currentUser: User;
  opponentUser: User | null;
  isBn: boolean;
}) {
  const ROWS = 6;
  const COLS = 7;
  const [board, setBoard] = useState<(string | null)[][]>(() =>
    Array(ROWS).fill(null).map(() => Array(COLS).fill(null))
  );
  const [currentPlayer, setCurrentPlayer] = useState<'red' | 'yellow'>('red');
  const [winner, setWinner] = useState<string | null>(null);
  const [winningCells, setWinningCells] = useState<[number, number][]>([]);
  const [scores, setScores] = useState({ red: 0, yellow: 0 });

  const checkWin = (grid: (string | null)[][]): { winner: string; cells: [number, number][] } | null => {
    // Horizontal
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS - 3; c++) {
        const p = grid[r][c];
        if (p && p === grid[r][c + 1] && p === grid[r][c + 2] && p === grid[r][c + 3]) {
          return { winner: p, cells: [[r, c], [r, c + 1], [r, c + 2], [r, c + 3]] };
        }
      }
    }
    // Vertical
    for (let r = 0; r < ROWS - 3; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = grid[r][c];
        if (p && p === grid[r + 1][c] && p === grid[r + 2][c] && p === grid[r + 3][c]) {
          return { winner: p, cells: [[r, c], [r + 1, c], [r + 2, c], [r + 3, c]] };
        }
      }
    }
    // Diagonal Down-Right
    for (let r = 0; r < ROWS - 3; r++) {
      for (let c = 0; c < COLS - 3; c++) {
        const p = grid[r][c];
        if (p && p === grid[r + 1][c + 1] && p === grid[r + 2][c + 2] && p === grid[r + 3][c + 3]) {
          return { winner: p, cells: [[r, c], [r + 1, c + 1], [r + 2, c + 2], [r + 3, c + 3]] };
        }
      }
    }
    // Diagonal Up-Right
    for (let r = 3; r < ROWS; r++) {
      for (let c = 0; c < COLS - 3; c++) {
        const p = grid[r][c];
        if (p && p === grid[r - 1][c + 1] && p === grid[r - 2][c + 2] && p === grid[r - 3][c + 3]) {
          return { winner: p, cells: [[r, c], [r - 1, c + 1], [r - 2, c + 2], [r - 3, c + 3]] };
        }
      }
    }
    // Draw
    const isFull = grid.every((row) => row.every(Boolean));
    if (isFull) return { winner: 'draw', cells: [] };
    return null;
  };

  const dropChip = (colIdx: number) => {
    if (winner) return;

    // Find the lowest available row in this column
    let targetRow = -1;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (!board[r][colIdx]) {
        targetRow = r;
        break;
      }
    }
    if (targetRow === -1) return; // Column is full

    const newBoard = board.map((row) => [...row]);
    newBoard[targetRow][colIdx] = currentPlayer;
    setBoard(newBoard);

    const result = checkWin(newBoard);
    if (result) {
      setWinner(result.winner);
      setWinningCells(result.cells);
      if (result.winner === 'red') {
        const nextRed = scores.red + 1;
        setScores((s) => ({ ...s, red: nextRed }));
        db.recordGameScore('connect4', 'Connect 4 Arena', nextRed * 150);
      }
      if (result.winner === 'yellow') setScores((s) => ({ ...s, yellow: s.yellow + 1 }));
      return;
    }

    const nextPlayer = currentPlayer === 'red' ? 'yellow' : 'red';
    setCurrentPlayer(nextPlayer);

    // If opponent is Bot (not live friend), trigger smart bot move
    if (!opponentUser && nextPlayer === 'yellow') {
      setTimeout(() => {
        let botCol = -1;
        // Priority 1: Pick a winning move for bot
        for (let c = 0; c < COLS; c++) {
          for (let r = ROWS - 1; r >= 0; r--) {
            if (!newBoard[r][c]) {
              newBoard[r][c] = 'yellow';
              if (checkWin(newBoard)?.winner === 'yellow') botCol = c;
              newBoard[r][c] = null;
              break;
            }
          }
          if (botCol !== -1) break;
        }
        // Priority 2: Block red's winning move
        if (botCol === -1) {
          for (let c = 0; c < COLS; c++) {
            for (let r = ROWS - 1; r >= 0; r--) {
              if (!newBoard[r][c]) {
                newBoard[r][c] = 'red';
                if (checkWin(newBoard)?.winner === 'red') botCol = c;
                newBoard[r][c] = null;
                break;
              }
            }
            if (botCol !== -1) break;
          }
        }
        // Fallback: Pick random open column with bias towards center
        if (botCol === -1) {
          const validCols = [3, 2, 4, 1, 5, 0, 6].filter((c) => !newBoard[0][c]);
          botCol = validCols[Math.floor(Math.random() * validCols.length)] ?? 3;
        }

        // Apply bot move
        let botRow = -1;
        for (let r = ROWS - 1; r >= 0; r--) {
          if (!newBoard[r][botCol]) {
            botRow = r;
            break;
          }
        }
        if (botRow !== -1) {
          newBoard[botRow][botCol] = 'yellow';
          setBoard(newBoard);
          const botResult = checkWin(newBoard);
          if (botResult) {
            setWinner(botResult.winner);
            setWinningCells(botResult.cells);
            if (botResult.winner === 'yellow') setScores((s) => ({ ...s, yellow: s.yellow + 1 }));
          } else {
            setCurrentPlayer('red');
          }
        }
      }, 400);
    }
  };

  const resetBoard = () => {
    setBoard(Array(ROWS).fill(null).map(() => Array(COLS).fill(null)));
    setCurrentPlayer('red');
    setWinner(null);
    setWinningCells([]);
  };

  const p1Name = currentUser.name.split(' ')[0];
  const p2Name = opponentUser ? opponentUser.name.split(' ')[0] : (isBn ? 'স্মার্ট বট' : 'Smart AI Bot');

  return (
    <div className="bg-[#1e2022] rounded-3xl p-4 sm:p-7 border border-slate-700/80 shadow-2xl flex flex-col items-center max-w-2xl mx-auto text-white">
      {/* Score Header */}
      <div className="w-full flex items-center justify-between mb-4 px-2">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded-full bg-rose-500 shadow-md" />
          <span className="font-bold text-xs sm:text-sm text-white">{p1Name} (Red): {scores.red}</span>
        </div>

        <button
          onClick={resetBoard}
          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
          title="Reset Game"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2">
          <span className="font-bold text-xs sm:text-sm text-white">{p2Name} (Yellow): {scores.yellow}</span>
          <div className="w-4 h-4 rounded-full bg-amber-400 shadow-md" />
        </div>
      </div>

      {/* Turn & Status Indicator */}
      <div className="mb-4 text-center">
        {winner ? (
          winner === 'draw' ? (
            <span className="text-amber-400 font-bold text-sm sm:text-base">
              {isBn ? 'ম্যাচ ড্র হয়েছে!' : 'Match ended in a Draw!'}
            </span>
          ) : (
            <span className="text-emerald-400 font-black text-sm sm:text-base animate-bounce">
              🎉 {winner === 'red' ? p1Name : p2Name} {isBn ? 'বিজয়ী হয়েছেন!' : 'Wins!'}
            </span>
          )
        ) : (
          <span className="text-xs sm:text-sm text-slate-300 font-semibold flex items-center gap-1.5 justify-center">
            <span
              className={`inline-block w-3 h-3 rounded-full ${
                currentPlayer === 'red' ? 'bg-rose-500 animate-pulse' : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span>
              {isBn ? 'বর্তমান চাল' : 'Current Turn'}:{' '}
              <strong className="text-white">{currentPlayer === 'red' ? p1Name : p2Name}</strong>
            </span>
          </span>
        )}
      </div>

      {/* 7x6 Board Grid */}
      <div className="bg-blue-700/90 p-3 sm:p-5 rounded-3xl shadow-2xl border-4 border-blue-600 inline-block">
        <div className="grid grid-cols-7 gap-2 sm:gap-3">
          {board.map((row, rIdx) =>
            row.map((cell, cIdx) => {
              const isWinning = winningCells.some(([wr, wc]) => wr === rIdx && wc === cIdx);
              return (
                <button
                  key={`${rIdx}-${cIdx}`}
                  type="button"
                  onClick={() => dropChip(cIdx)}
                  className={`w-9 h-9 sm:w-12 sm:h-12 rounded-full transition-all cursor-pointer shadow-inner flex items-center justify-center ${
                    cell === 'red'
                      ? 'bg-rose-500 shadow-rose-900/50'
                      : cell === 'yellow'
                      ? 'bg-amber-400 shadow-amber-900/50'
                      : 'bg-slate-900 hover:bg-slate-800'
                  } ${isWinning ? 'ring-4 ring-white animate-pulse' : ''}`}
                >
                  {cell && <div className="w-2.5 h-2.5 rounded-full bg-white/30" />}
                </button>
              );
            })
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-400 mt-4 text-center">
        {isBn ? 'যে কোনো কলামে ক্লিক করে চিপ ফেলুন। ৪টি চিপ মিললে জয়!' : 'Click any column to drop your chip. Connect 4 to win!'}
      </p>
    </div>
  );
}

// =============================================================================
// SUB-GAME 2: TIC-TAC-TOE PRO ARENA
// =============================================================================
function TicTacToeEngine({
  currentUser,
  opponentUser,
  isBn,
}: {
  currentUser: User;
  opponentUser: User | null;
  isBn: boolean;
}) {
  const [board, setBoard] = useState<(string | null)[]>(Array(9).fill(null));
  const [isXNext, setIsXNext] = useState(true);
  const [winner, setWinner] = useState<string | null>(null);

  const checkWin = (sq: (string | null)[]) => {
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
    ];
    for (const [a, b, c] of lines) {
      if (sq[a] && sq[a] === sq[b] && sq[a] === sq[c]) return sq[a];
    }
    if (sq.every(Boolean)) return 'Draw';
    return null;
  };

  const handleClick = (i: number) => {
    if (board[i] || winner) return;
    const next = [...board];
    next[i] = isXNext ? 'X' : 'O';
    setBoard(next);
    setIsXNext(!isXNext);

    const res = checkWin(next);
    if (res) {
      setWinner(res);
      if (res === 'X') {
        db.recordGameScore('tictactoe', 'Tic-Tac-Toe Pro', 250);
      }
      return;
    }

    // Bot move if solo
    if (!opponentUser && isXNext) {
      setTimeout(() => {
        const emptyIndices = next.map((val, idx) => (val === null ? idx : null)).filter((v) => v !== null) as number[];
        if (emptyIndices.length > 0) {
          const pick = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
          next[pick] = 'O';
          setBoard(next);
          setIsXNext(true);
          const botRes = checkWin(next);
          if (botRes) setWinner(botRes);
        }
      }, 300);
    }
  };

  return (
    <div className="bg-[#1e2022] rounded-3xl p-6 border border-slate-700/80 shadow-2xl max-w-md mx-auto text-white flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-4">
        <span className="font-bold text-xs text-blue-400">{currentUser.name.split(' ')[0]} (X)</span>
        <button
          onClick={() => {
            setBoard(Array(9).fill(null));
            setIsXNext(true);
            setWinner(null);
          }}
          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <span className="font-bold text-xs text-rose-400">
          {opponentUser ? opponentUser.name.split(' ')[0] : 'AI Bot'} (O)
        </span>
      </div>

      <div className="mb-4 text-center">
        {winner ? (
          <span className="text-emerald-400 font-extrabold text-sm">
            {winner === 'Draw' ? (isBn ? 'ম্যাচ ড্র!' : 'Draw Match!') : `🎉 Winner: Player ${winner}!`}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Turn: Player {isXNext ? 'X' : 'O'}</span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2.5 w-64 aspect-square">
        {board.map((cell, idx) => (
          <button
            key={idx}
            onClick={() => handleClick(idx)}
            className={`rounded-2xl text-3xl font-black flex items-center justify-center transition-all cursor-pointer ${
              cell === 'X'
                ? 'bg-blue-600 text-white shadow-md'
                : cell === 'O'
                ? 'bg-rose-600 text-white shadow-md'
                : 'bg-slate-800 hover:bg-slate-700 text-transparent'
            }`}
          >
            {cell || '·'}
          </button>
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// SUB-GAME 3: SUPER OVER CRICKET (Hit 4s and 6s!)
// =============================================================================
function SuperOverCricketEngine({
  isBn,
  onShareScore,
}: {
  currentUser: User;
  isBn: boolean;
  onShareScore: (msg: string) => void;
}) {
  const [balls, setBalls] = useState(0);
  const [runs, setRuns] = useState(0);
  const [wickets, setWickets] = useState(0);
  const [ballHistory, setBallHistory] = useState<string[]>([]);
  const [isBowling, setIsBowling] = useState(false);
  const [ballPosition, setBallPosition] = useState(0);
  const [lastShotResult, setLastShotResult] = useState<string | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const bowlingIntervalRef = useRef<number | null>(null);

  const clearBowlingInterval = () => {
    if (bowlingIntervalRef.current !== null) {
      window.clearInterval(bowlingIntervalRef.current);
      bowlingIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearBowlingInterval();
  }, []);

  const handleShot = (posOverride?: number) => {
    if (!isBowling && posOverride === undefined) return;
    clearBowlingInterval();
    setIsBowling(false);

    const pos = posOverride !== undefined ? posOverride : ballPosition;
    let outcome = '0';
    let addedRuns = 0;
    let isOut = false;

    if (pos >= 74 && pos <= 82) {
      outcome = '6 Runs! 🚀';
      addedRuns = 6;
    } else if (pos >= 65 && pos <= 88) {
      outcome = '4 Runs! 🏏';
      addedRuns = 4;
    } else if (pos >= 50 && pos <= 95) {
      outcome = '2 Runs ⚡';
      addedRuns = 2;
    } else if (pos >= 96) {
      outcome = 'BOWLED! ❌';
      isOut = true;
    } else {
      outcome = 'CAUGHT! 🧤';
      isOut = true;
    }

    const nextRuns = runs + addedRuns;
    const nextBalls = balls + 1;
    const nextWickets = wickets + (isOut ? 1 : 0);

    setRuns(nextRuns);
    setBalls(nextBalls);
    if (isOut) setWickets(nextWickets);
    setBallHistory((prev) => [...prev, outcome]);
    setLastShotResult(outcome);

    if (nextBalls >= 6 || nextWickets >= 2) {
      setGameOver(true);
      db.recordGameScore('cricket', 'Super Over Cricket', nextRuns);
    }
  };

  useEffect(() => {
    if (isBowling && ballPosition >= 100) {
      handleShot(100);
    }
  }, [isBowling, ballPosition]);

  const startNextBall = () => {
    if (balls >= 6 || wickets >= 2) {
      setGameOver(true);
      return;
    }
    clearBowlingInterval();
    setIsBowling(true);
    setBallPosition(0);
    setLastShotResult(null);

    bowlingIntervalRef.current = window.setInterval(() => {
      setBallPosition((prev) => (prev >= 100 ? 100 : prev + 5));
    }, 40);
  };

  const resetGame = () => {
    clearBowlingInterval();
    setBalls(0);
    setRuns(0);
    setWickets(0);
    setBallHistory([]);
    setIsBowling(false);
    setBallPosition(0);
    setLastShotResult(null);
    setGameOver(false);
  };

  return (
    <div className="bg-[#1e2022] rounded-3xl p-5 sm:p-7 border border-slate-700/80 shadow-2xl max-w-xl mx-auto text-white flex flex-col items-center">
      {/* Scoreboard */}
      <div className="w-full flex items-center justify-between mb-4 bg-slate-800/80 p-3 rounded-2xl">
        <div>
          <span className="text-[11px] text-slate-400 uppercase font-bold">{isBn ? 'স্কোরবোর্ড' : 'Score'}</span>
          <p className="text-2xl font-black text-amber-400">
            {runs}/{wickets} <span className="text-xs text-slate-300 font-semibold">({balls}/6 balls)</span>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {ballHistory.map((res, i) => (
            <span
              key={i}
              className={`w-7 h-7 rounded-full text-[11px] font-black flex items-center justify-center ${
                res.includes('6')
                  ? 'bg-purple-600 text-white'
                  : res.includes('4')
                  ? 'bg-emerald-600 text-white'
                  : res.includes('!')
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-700 text-slate-200'
              }`}
            >
              {res.includes('6') ? '6' : res.includes('4') ? '4' : res.includes('!') ? 'W' : '2'}
            </span>
          ))}
        </div>
      </div>

      {/* Pitch & Timing Bar */}
      <div className="w-full bg-slate-900 border border-slate-700 rounded-2xl p-4 sm:p-6 mb-4 relative overflow-hidden flex flex-col items-center justify-center min-h-[160px]">
        <div className="w-full bg-slate-800 h-4 rounded-full relative overflow-hidden mb-4">
          <div className="absolute left-[70%] right-[15%] h-full bg-emerald-500/40 rounded" />
          <div className="absolute left-[75%] right-[20%] h-full bg-purple-500/50 rounded" />
          <div
            className="w-4 h-4 rounded-full bg-amber-400 shadow-lg shadow-amber-400/50 absolute top-0 -translate-x-1/2 transition-all duration-75"
            style={{ left: `${ballPosition}%` }}
          />
        </div>

        {lastShotResult && (
          <div className="text-center font-black text-xl text-amber-300 animate-bounce">{lastShotResult}</div>
        )}
      </div>

      {/* Action Controls */}
      <div className="w-full flex items-center gap-3">
        {gameOver ? (
          <div className="w-full space-y-2 text-center">
            <p className="text-base font-black text-amber-400">
              {isBn ? `ইনিংস শেষ! মোট রান: ${runs}` : `Innings Over! Total: ${runs} runs`}
            </p>
            <div className="flex gap-2">
              <button
                onClick={resetGame}
                className="flex-1 py-2.5 bg-[#1877F2] hover:bg-blue-600 font-bold text-xs rounded-xl cursor-pointer"
              >
                {isBn ? 'পুনরায় খেলুন' : 'Play Again'}
              </button>
              <button
                onClick={() =>
                  onShareScore(
                    isBn
                      ? `ক্রিকেটে ${runs} রান তুলেছেন! বন্ধুদের চ্যালেঞ্জ করুন!`
                      : `Scored ${runs} runs in Super Over Cricket! Beat this!`
                  )
                }
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 font-bold text-xs rounded-xl cursor-pointer flex items-center gap-1.5"
              >
                <Share2 className="w-4 h-4" />
                <span>{isBn ? 'শেয়ার' : 'Share'}</span>
              </button>
            </div>
          </div>
        ) : isBowling ? (
          <button
            onClick={() => handleShot()}
            className="w-full py-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 font-black text-base text-slate-950 rounded-2xl shadow-xl transition-transform active:scale-95 cursor-pointer uppercase tracking-wider"
          >
            🏏 {isBn ? 'ব্যাটে শট মারুন! (SWING NOW)' : 'SWING NOW!'}
          </button>
        ) : (
          <button
            onClick={startNextBall}
            className="w-full py-3.5 bg-[#1877F2] hover:bg-blue-600 font-bold text-sm text-white rounded-2xl shadow-lg cursor-pointer"
          >
            {isBn ? 'পরবর্তী বল শুরু করুন ⚾' : 'Bowl Next Delivery ⚾'}
          </button>
        )}
      </div>
    </div>
  );
}

// =============================================================================
// SUB-GAME 4: RETRO SNAKE MASTER
// =============================================================================
function RetroSnakeEngine({
  isBn,
  onShareScore,
}: {
  currentUser: User;
  isBn: boolean;
  onShareScore: (msg: string) => void;
}) {
  const GRID_SIZE = 16;
  const [snake, setSnake] = useState<{ x: number; y: number }[]>([
    { x: 8, y: 8 },
    { x: 8, y: 9 },
  ]);
  const [food, setFood] = useState<{ x: number; y: number }>({ x: 5, y: 5 });
  const [direction, setDirection] = useState<'UP' | 'DOWN' | 'LEFT' | 'RIGHT'>('UP');
  const [score, setScore] = useState(0);
  const [isAlive, setIsAlive] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (['ArrowUp', 'KeyW'].includes(e.code) && direction !== 'DOWN') setDirection('UP');
      if (['ArrowDown', 'KeyS'].includes(e.code) && direction !== 'UP') setDirection('DOWN');
      if (['ArrowLeft', 'KeyA'].includes(e.code) && direction !== 'RIGHT') setDirection('LEFT');
      if (['ArrowRight', 'KeyD'].includes(e.code) && direction !== 'LEFT') setDirection('RIGHT');
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [direction]);

  useEffect(() => {
    if (!isAlive && score > 0) {
      db.recordGameScore('snake', 'Retro Snake Master', score);
    }
  }, [isAlive, score]);

  useEffect(() => {
    if (!isAlive || isPaused) return;
    const timer = setInterval(() => {
      setSnake((prevSnake) => {
        const head = { ...prevSnake[0] };
        if (direction === 'UP') head.y -= 1;
        if (direction === 'DOWN') head.y += 1;
        if (direction === 'LEFT') head.x -= 1;
        if (direction === 'RIGHT') head.x += 1;

        if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
          setIsAlive(false);
          return prevSnake;
        }

        if (prevSnake.some((segment) => segment.x === head.x && segment.y === head.y)) {
          setIsAlive(false);
          return prevSnake;
        }

        const newSnake = [head, ...prevSnake];
        if (head.x === food.x && head.y === food.y) {
          setScore((s) => s + 10);
          setFood({
            x: Math.floor(Math.random() * GRID_SIZE),
            y: Math.floor(Math.random() * GRID_SIZE),
          });
        } else {
          newSnake.pop();
        }
        return newSnake;
      });
    }, 150);

    return () => clearInterval(timer);
  }, [direction, isAlive, isPaused, food]);

  const resetSnake = () => {
    setSnake([{ x: 8, y: 8 }, { x: 8, y: 9 }]);
    setFood({ x: 5, y: 5 });
    setDirection('UP');
    setScore(0);
    setIsAlive(true);
    setIsPaused(false);
  };

  return (
    <div className="bg-[#1e2022] rounded-3xl p-5 border border-slate-700/80 shadow-2xl max-w-sm mx-auto text-white flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-3">
        <span className="font-mono text-sm text-amber-400 font-bold">{isBn ? 'স্কোর' : 'Score'}: {score}</span>
        <button
          onClick={resetSnake}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-2 grid grid-cols-[repeat(16,minmax(0,1fr))] gap-0.5 w-64 h-64 relative">
        {!isAlive && (
          <div className="absolute inset-0 z-10 bg-black/85 rounded-2xl flex flex-col items-center justify-center p-3 text-center gap-2">
            <span className="text-rose-500 font-black text-lg">{isBn ? 'খেলা শেষ!' : 'Game Over!'}</span>
            <p className="text-xs text-slate-300">{isBn ? `মোট পয়েন্ট: ${score}` : `Score: ${score}`}</p>
            <div className="flex items-center gap-2">
              <button
                onClick={resetSnake}
                className="px-4 py-1.5 bg-[#1877F2] rounded-xl text-xs font-bold cursor-pointer"
              >
                {isBn ? 'আবার শুরু' : 'Restart'}
              </button>
              <button
                onClick={() => onShareScore(`Scored ${score} pts in Retro Snake Master! 🐍`)}
                className="px-3 py-1.5 bg-emerald-600 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{isBn ? 'শেয়ার' : 'Share'}</span>
              </button>
            </div>
          </div>
        )}

        {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, idx) => {
          const x = idx % GRID_SIZE;
          const y = Math.floor(idx / GRID_SIZE);
          const isSnakeHead = snake[0].x === x && snake[0].y === y;
          const isSnakeBody = snake.slice(1).some((s) => s.x === x && s.y === y);
          const isFood = food.x === x && food.y === y;

          return (
            <div
              key={idx}
              className={`rounded-xs ${
                isSnakeHead
                  ? 'bg-emerald-400'
                  : isSnakeBody
                  ? 'bg-emerald-600'
                  : isFood
                  ? 'bg-rose-500 rounded-full animate-pulse'
                  : 'bg-slate-800/40'
              }`}
            />
          );
        })}
      </div>

      {/* D-Pad for Mobile */}
      <div className="mt-3 grid grid-cols-3 gap-1.5 w-36">
        <div />
        <button
          onClick={() => direction !== 'DOWN' && setDirection('UP')}
          className="p-2.5 rounded-xl bg-slate-800 active:bg-slate-700 text-center font-bold cursor-pointer"
        >
          ▲
        </button>
        <div />
        <button
          onClick={() => direction !== 'RIGHT' && setDirection('LEFT')}
          className="p-2.5 rounded-xl bg-slate-800 active:bg-slate-700 text-center font-bold cursor-pointer"
        >
          ◀
        </button>
        <button
          onClick={() => setIsPaused((p) => !p)}
          className="p-2.5 rounded-xl bg-slate-700 text-xs text-center font-bold cursor-pointer"
        >
          {isPaused ? '▶' : '⏸'}
        </button>
        <button
          onClick={() => direction !== 'LEFT' && setDirection('RIGHT')}
          className="p-2.5 rounded-xl bg-slate-800 active:bg-slate-700 text-center font-bold cursor-pointer"
        >
          ▶
        </button>
        <div />
        <button
          onClick={() => direction !== 'UP' && setDirection('DOWN')}
          className="p-2.5 rounded-xl bg-slate-800 active:bg-slate-700 text-center font-bold cursor-pointer"
        >
          ▼
        </button>
        <div />
      </div>
    </div>
  );
}

// =============================================================================
// SUB-GAME 5: 2048 PUZZLE ENGINE (Full 4x4 Slide + Merge + Undo)
// =============================================================================
function createInitial2048Grid(): number[][] {
  const g = Array(4)
    .fill(0)
    .map(() => Array(4).fill(0));
  const addTile = (arr: number[][]) => {
    const empty: [number, number][] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (arr[r][c] === 0) empty.push([r, c]);
      }
    }
    if (empty.length > 0) {
      const [er, ec] = empty[Math.floor(Math.random() * empty.length)];
      arr[er][ec] = Math.random() > 0.85 ? 4 : 2;
    }
  };
  addTile(g);
  addTile(g);
  return g;
}

function slideLineLeft(line: number[]): { row: number[]; gained: number } {
  const nonZero = line.filter((n) => n !== 0);
  const merged: number[] = [];
  let gained = 0;
  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i += 2;
    } else {
      merged.push(nonZero[i]);
      i += 1;
    }
  }
  while (merged.length < 4) merged.push(0);
  return { row: merged, gained };
}

function canMove2048(g: number[][]): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (g[r][c] === 0) return true;
      if (r < 3 && g[r][c] === g[r + 1][c]) return true;
      if (c < 3 && g[r][c] === g[r][c + 1]) return true;
    }
  }
  return false;
}

function Puzzle2048Engine({
  isBn,
  onShareScore,
}: {
  currentUser: User;
  isBn: boolean;
  onShareScore: (msg: string) => void;
}) {
  const [grid, setGrid] = useState<number[][]>(() => createInitial2048Grid());
  const [score, setScore] = useState(0);
  const [prevSnapshot, setPrevSnapshot] = useState<{ grid: number[][]; score: number } | null>(null);
  const [won2048, setWon2048] = useState(false);
  const [dismissedWin, setDismissedWin] = useState(false);
  const [gameOver, setGameOver] = useState(false);

  const slide = (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => {
    if (gameOver) return;
    const next = grid.map((r) => [...r]);
    let gainedTotal = 0;
    let changed = false;

    if (dir === 'LEFT' || dir === 'RIGHT') {
      for (let r = 0; r < 4; r++) {
        const line = dir === 'LEFT' ? next[r] : [...next[r]].reverse();
        const { row, gained } = slideLineLeft(line);
        const finalRow = dir === 'LEFT' ? row : [...row].reverse();
        for (let c = 0; c < 4; c++) {
          if (next[r][c] !== finalRow[c]) changed = true;
          next[r][c] = finalRow[c];
        }
        gainedTotal += gained;
      }
    } else {
      for (let c = 0; c < 4; c++) {
        const col = [next[0][c], next[1][c], next[2][c], next[3][c]];
        const line = dir === 'UP' ? col : [...col].reverse();
        const { row, gained } = slideLineLeft(line);
        const finalCol = dir === 'UP' ? row : [...row].reverse();
        for (let r = 0; r < 4; r++) {
          if (next[r][c] !== finalCol[r]) changed = true;
          next[r][c] = finalCol[r];
        }
        gainedTotal += gained;
      }
    }

    if (!changed) return;

    setPrevSnapshot({ grid: grid.map((r) => [...r]), score });
    const empty: [number, number][] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (next[r][c] === 0) empty.push([r, c]);
      }
    }
    if (empty.length > 0) {
      const [er, ec] = empty[Math.floor(Math.random() * empty.length)];
      next[er][ec] = Math.random() > 0.85 ? 4 : 2;
    }

    const nextScore = score + gainedTotal;
    setGrid(next);
    setScore(nextScore);

    if (!won2048 && next.some((row) => row.some((v) => v >= 2048))) {
      setWon2048(true);
      db.recordGameScore('puzzle2048', '2048 Number Merge', nextScore);
    }

    if (!canMove2048(next)) {
      setGameOver(true);
      db.recordGameScore('puzzle2048', '2048 Number Merge', nextScore);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW') slide('UP');
      if (e.code === 'ArrowDown' || e.code === 'KeyS') slide('DOWN');
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') slide('LEFT');
      if (e.code === 'ArrowRight' || e.code === 'KeyD') slide('RIGHT');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleReset = () => {
    setGrid(createInitial2048Grid());
    setScore(0);
    setPrevSnapshot(null);
    setWon2048(false);
    setDismissedWin(false);
    setGameOver(false);
  };

  const handleUndo = () => {
    if (!prevSnapshot) return;
    setGrid(prevSnapshot.grid);
    setScore(prevSnapshot.score);
    setPrevSnapshot(null);
    setGameOver(false);
  };

  const getTileColor = (val: number) => {
    if (val === 0) return 'bg-slate-800/40 text-transparent';
    if (val === 2) return 'bg-amber-100 text-slate-900';
    if (val === 4) return 'bg-amber-200 text-slate-900';
    if (val === 8) return 'bg-orange-400 text-white';
    if (val === 16) return 'bg-orange-500 text-white';
    if (val === 32) return 'bg-rose-500 text-white';
    if (val === 64) return 'bg-rose-600 text-white';
    if (val <= 512) return 'bg-amber-500 text-slate-950';
    return 'bg-emerald-500 text-slate-950';
  };

  return (
    <div className="bg-[#1e2022] rounded-3xl p-6 border border-slate-700/80 shadow-2xl max-w-sm mx-auto text-white flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-3">
        <div>
          <span className="text-xl font-black text-amber-400">2048</span>
          <p className="text-[10px] text-slate-400">{isBn ? 'সংখ্যা মেলান' : 'Arrows / WASD or tap'}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="px-3 py-1 bg-slate-800 rounded-xl font-mono text-xs font-bold text-emerald-400">
            Score: {score}
          </div>
          <button
            type="button"
            disabled={!prevSnapshot}
            onClick={handleUndo}
            title="Undo"
            className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold cursor-pointer"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="New Game"
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="bg-slate-900 p-2.5 rounded-2xl grid grid-cols-4 gap-2 w-64 h-64 mb-4 relative">
        {(gameOver || (won2048 && !dismissedWin)) && (
          <div className="absolute inset-0 z-10 bg-black/85 rounded-2xl flex flex-col items-center justify-center p-4 text-center gap-2">
            <span className="text-lg font-black text-amber-400">
              {won2048 && !gameOver ? '🎉 You reached 2048!' : isBn ? 'খেলা শেষ!' : 'No Moves Left!'}
            </span>
            <p className="text-xs text-slate-300">Score: {score}</p>
            <div className="flex items-center gap-2 flex-wrap justify-center">
              {won2048 && !gameOver && (
                <button
                  type="button"
                  onClick={() => setDismissedWin(true)}
                  className="px-3 py-1.5 bg-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Keep Playing
                </button>
              )}
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-1.5 bg-[#1877F2] rounded-xl text-xs font-bold cursor-pointer"
              >
                New Game
              </button>
              <button
                type="button"
                onClick={() => onShareScore(`Scored ${score} pts in 2048 Number Merge! 🔢`)}
                className="px-3 py-1.5 bg-emerald-600 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        )}

        {grid.map((row, r) =>
          row.map((val, c) => (
            <div
              key={`${r}-${c}`}
              className={`rounded-xl flex items-center justify-center font-black ${
                val >= 1024 ? 'text-xs' : 'text-sm'
              } transition-all ${getTileColor(val)}`}
            >
              {val || ''}
            </div>
          ))
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 w-36">
        <div />
        <button onClick={() => slide('UP')} className="p-2.5 rounded-xl bg-slate-800 active:bg-slate-700 font-bold cursor-pointer">▲</button>
        <div />
        <button onClick={() => slide('LEFT')} className="p-2.5 rounded-xl bg-slate-800 active:bg-slate-700 font-bold cursor-pointer">◀</button>
        <button onClick={() => slide('DOWN')} className="p-2.5 rounded-xl bg-slate-800 active:bg-slate-700 font-bold cursor-pointer">▼</button>
        <button onClick={() => slide('RIGHT')} className="p-2.5 rounded-xl bg-slate-800 active:bg-slate-700 font-bold cursor-pointer">▶</button>
      </div>
    </div>
  );
}

// =============================================================================
// SUB-GAME 6: ROCK PAPER SCISSORS DUEL
// =============================================================================
function RockPaperScissorsEngine({
  currentUser,
  opponentUser,
  isBn,
}: {
  currentUser: User;
  opponentUser: User | null;
  isBn: boolean;
}) {
  const CHOICES = [
    { id: 'rock', emoji: '✊', labelEn: 'Rock', labelBn: 'পাথর' },
    { id: 'paper', emoji: '✋', labelEn: 'Paper', labelBn: 'কাগজ' },
    { id: 'scissors', emoji: '✌️', labelEn: 'Scissors', labelBn: 'কাঁচি' },
  ];

  const [p1Choice, setP1Choice] = useState<string | null>(null);
  const [p2Choice, setP2Choice] = useState<string | null>(null);
  const [roundWinner, setRoundWinner] = useState<string | null>(null);
  const [scores, setScores] = useState({ p1: 0, p2: 0 });

  const handlePick = (choiceId: string) => {
    setP1Choice(choiceId);
    const botChoice = CHOICES[Math.floor(Math.random() * CHOICES.length)].id;
    setP2Choice(botChoice);

    if (choiceId === botChoice) {
      setRoundWinner('draw');
    } else if (
      (choiceId === 'rock' && botChoice === 'scissors') ||
      (choiceId === 'paper' && botChoice === 'rock') ||
      (choiceId === 'scissors' && botChoice === 'paper')
    ) {
      setRoundWinner('p1');
      const nextP1 = scores.p1 + 1;
      setScores((s) => ({ ...s, p1: nextP1 }));
      db.recordGameScore('rps', 'Rock Paper Scissors Duel', nextP1 * 50);
    } else {
      setRoundWinner('p2');
      setScores((s) => ({ ...s, p2: s.p2 + 1 }));
    }
  };

  return (
    <div className="bg-[#1e2022] rounded-3xl p-6 border border-slate-700/80 shadow-2xl max-w-md mx-auto text-white flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-4">
        <span className="font-bold text-xs text-blue-400">{currentUser.name.split(' ')[0]}: {scores.p1}</span>
        <span className="font-bold text-xs text-rose-400">
          {opponentUser ? opponentUser.name.split(' ')[0] : 'Bot'}: {scores.p2}
        </span>
      </div>

      <div className="flex items-center justify-center gap-6 my-4">
        <div className="text-4xl p-4 bg-slate-800 rounded-2xl">
          {p1Choice ? CHOICES.find((c) => c.id === p1Choice)?.emoji : '❓'}
        </div>
        <span className="text-lg font-black text-amber-400">VS</span>
        <div className="text-4xl p-4 bg-slate-800 rounded-2xl">
          {p2Choice ? CHOICES.find((c) => c.id === p2Choice)?.emoji : '❓'}
        </div>
      </div>

      {roundWinner && (
        <p className="font-bold text-sm text-emerald-400 mb-4">
          {roundWinner === 'draw'
            ? isBn ? 'রাউন্ড ড্র হয়েছে!' : 'Round Draw!'
            : roundWinner === 'p1'
            ? isBn ? 'আপনি জিতেছেন!' : 'You Won Round!'
            : isBn ? 'প্রতিদ্বন্দ্বী জিতেছে!' : 'Opponent Won!'}
        </p>
      )}

      <div className="flex items-center gap-2">
        {CHOICES.map((c) => (
          <button
            key={c.id}
            onClick={() => handlePick(c.id)}
            className="px-4 py-3 bg-slate-800 hover:bg-slate-700 rounded-2xl font-bold text-xl cursor-pointer transition-transform active:scale-95"
          >
            {c.emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// SUB-GAME 7: MEMORY CARD FLIP
// =============================================================================
function MemoryCardEngine({
  isBn,
  onShareScore,
}: {
  currentUser: User;
  isBn: boolean;
  onShareScore: (msg: string) => void;
}) {
  const ICONS = ['🚀', '💎', '⭐', '🔥', '🎉', '🍎', '⚡', '👑'];
  const [cards, setCards] = useState<{ id: number; icon: string; flipped: boolean; matched: boolean }[]>(() => {
    return [...ICONS, ...ICONS]
      .sort(() => Math.random() - 0.5)
      .map((icon, i) => ({ id: i, icon, flipped: false, matched: false }));
  });
  const [selected, setSelected] = useState<number[]>([]);
  const [turns, setTurns] = useState(0);
  const allMatched = cards.length > 0 && cards.every((c) => c.matched);

  useEffect(() => {
    if (allMatched) {
      const score = Math.max(100, 1000 - turns * 30);
      db.recordGameScore('memory', 'Memory Flip Challenge', score);
    }
  }, [allMatched, turns]);

  const resetMemory = () => {
    const list = [...ICONS, ...ICONS]
      .sort(() => Math.random() - 0.5)
      .map((icon, i) => ({ id: i, icon, flipped: false, matched: false }));
    setCards(list);
    setSelected([]);
    setTurns(0);
  };

  const flipCard = (id: number) => {
    if (selected.length === 2) return;
    const clicked = cards.find((c) => c.id === id);
    if (!clicked || clicked.flipped || clicked.matched) return;

    const nextCards = cards.map((c) => (c.id === id ? { ...c, flipped: true } : c));
    setCards(nextCards);

    const nextSelected = [...selected, id];
    setSelected(nextSelected);

    if (nextSelected.length === 2) {
      setTurns((t) => t + 1);
      const c1 = nextCards.find((c) => c.id === nextSelected[0]);
      const c2 = nextCards.find((c) => c.id === nextSelected[1]);
      if (c1 && c2 && c1.icon === c2.icon) {
        setTimeout(() => {
          setCards((prev) =>
            prev.map((c) => (c.id === c1.id || c.id === c2.id ? { ...c, matched: true } : c))
          );
          setSelected([]);
        }, 300);
      } else {
        setTimeout(() => {
          setCards((prev) =>
            prev.map((c) => (c.id === c1?.id || c.id === c2?.id ? { ...c, flipped: false } : c))
          );
          setSelected([]);
        }, 700);
      }
    }
  };

  return (
    <div className="bg-[#1e2022] rounded-3xl p-6 border border-slate-700/80 shadow-2xl max-w-sm mx-auto text-white flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-4">
        <span className="text-xs text-amber-400 font-bold">{isBn ? 'চাল' : 'Turns'}: {turns}</span>
        <button
          onClick={resetMemory}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2 w-64 h-64 relative">
        {allMatched && (
          <div className="absolute inset-0 z-10 bg-black/85 rounded-2xl flex flex-col items-center justify-center p-3 text-center gap-2">
            <span className="text-emerald-400 font-black text-base">🎉 All Pairs Matched!</span>
            <p className="text-xs text-slate-300">Completed in {turns} turns</p>
            <div className="flex items-center gap-2">
              <button onClick={resetMemory} className="px-3 py-1.5 bg-[#1877F2] rounded-xl text-xs font-bold cursor-pointer">
                Play Again
              </button>
              <button
                onClick={() => onShareScore(`Cleared Memory Flip Challenge in ${turns} turns! 🃏`)}
                className="px-3 py-1.5 bg-emerald-600 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        )}
        {cards.map((card) => (
          <button
            key={card.id}
            onClick={() => flipCard(card.id)}
            className={`rounded-2xl text-2xl font-bold flex items-center justify-center transition-all cursor-pointer ${
              card.flipped || card.matched
                ? 'bg-blue-600 text-white shadow-md'
                : 'bg-slate-800 hover:bg-slate-700 text-transparent'
            }`}
          >
            {card.flipped || card.matched ? card.icon : '❓'}
          </button>
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// SUB-GAME 8: NEON PONG 1v1 (Real Physics + AI + Keyboard/Pointer Controls)
// =============================================================================
function PongEngine({
  currentUser,
  isBn,
  onShareScore,
}: {
  currentUser: User;
  isBn: boolean;
  onShareScore: (msg: string) => void;
}) {
  const [scores, setScores] = useState({ p1: 0, p2: 0 });
  const [isPlaying, setIsPlaying] = useState(true);
  const [winner, setWinner] = useState<'p1' | 'ai' | null>(null);
  const [, setTick] = useState(0);

  const stateRef = useRef({
    p1Y: 50,
    p2Y: 50,
    ballX: 50,
    ballY: 50,
    vx: 1.25,
    vy: 0.85,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        stateRef.current.p1Y = Math.max(12, stateRef.current.p1Y - 9);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        stateRef.current.p1Y = Math.min(88, stateRef.current.p1Y + 9);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!isPlaying || winner) return;
    let rafId = 0;

    const step = () => {
      const s = stateRef.current;
      s.ballX += s.vx;
      s.ballY += s.vy;

      // Top / bottom bounce
      if (s.ballY <= 4) {
        s.ballY = 4;
        s.vy = Math.abs(s.vy);
      } else if (s.ballY >= 96) {
        s.ballY = 96;
        s.vy = -Math.abs(s.vy);
      }

      // AI tracks ball smoothly
      const aiDiff = s.ballY - s.p2Y;
      s.p2Y += Math.max(-1.05, Math.min(1.05, aiDiff * 0.14));
      s.p2Y = Math.max(12, Math.min(88, s.p2Y));

      // Left paddle collision
      if (s.ballX <= 7 && s.vx < 0 && Math.abs(s.ballY - s.p1Y) <= 15) {
        s.ballX = 7;
        s.vx = Math.min(2.2, Math.abs(s.vx) * 1.05);
        s.vy += (s.ballY - s.p1Y) * 0.05;
      }

      // Right paddle collision
      if (s.ballX >= 93 && s.vx > 0 && Math.abs(s.ballY - s.p2Y) <= 15) {
        s.ballX = 93;
        s.vx = -Math.min(2.2, Math.abs(s.vx) * 1.05);
        s.vy += (s.ballY - s.p2Y) * 0.05;
      }

      // Score check
      if (s.ballX < 0) {
        s.ballX = 50;
        s.ballY = 50;
        s.vx = 1.2;
        s.vy = (Math.random() - 0.5) * 1.4;
        setScores((prev) => {
          const nextP2 = prev.p2 + 1;
          if (nextP2 >= 7) {
            setWinner('ai');
            db.recordGameScore('pong', 'Neon Pong 1v1', prev.p1 * 100);
          }
          return { ...prev, p2: nextP2 };
        });
      } else if (s.ballX > 100) {
        s.ballX = 50;
        s.ballY = 50;
        s.vx = -1.2;
        s.vy = (Math.random() - 0.5) * 1.4;
        setScores((prev) => {
          const nextP1 = prev.p1 + 1;
          if (nextP1 >= 7) {
            setWinner('p1');
            db.recordGameScore('pong', 'Neon Pong 1v1', nextP1 * 150);
          }
          return { ...prev, p1: nextP1 };
        });
      }

      setTick((t) => (t + 1) % 10000);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, winner]);

  const resetPong = () => {
    stateRef.current = { p1Y: 50, p2Y: 50, ballX: 50, ballY: 50, vx: 1.25, vy: 0.85 };
    setScores({ p1: 0, p2: 0 });
    setWinner(null);
    setIsPlaying(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = ((e.clientY - rect.top) / rect.height) * 100;
    stateRef.current.p1Y = Math.max(12, Math.min(88, pct));
  };

  const s = stateRef.current;

  return (
    <div className="bg-[#1e2022] rounded-3xl p-5 sm:p-6 border border-slate-700/80 shadow-2xl max-w-md mx-auto text-white flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-3">
        <span className="font-bold text-xs text-blue-400">
          {currentUser.name.split(' ')[0]}: {scores.p1}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-bold cursor-pointer"
          >
            {isPlaying ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            onClick={resetPong}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
        <span className="font-bold text-xs text-rose-400">AI: {scores.p2}</span>
      </div>

      <div
        onPointerMove={handlePointerMove}
        className="w-full bg-slate-900 border border-slate-700 h-56 rounded-2xl relative overflow-hidden touch-none cursor-crosshair"
      >
        <div className="absolute inset-y-2 left-1/2 w-px border-l border-dashed border-slate-700" />
        <div
          className="w-2.5 h-12 bg-blue-500 rounded-full shadow-lg shadow-blue-500/50 absolute left-2 -translate-y-1/2"
          style={{ top: `${s.p1Y}%` }}
        />
        <div
          className="w-3.5 h-3.5 rounded-full bg-amber-400 shadow-lg shadow-amber-400/60 absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${s.ballX}%`, top: `${s.ballY}%` }}
        />
        <div
          className="w-2.5 h-12 bg-rose-500 rounded-full shadow-lg shadow-rose-500/50 absolute right-2 -translate-y-1/2"
          style={{ top: `${s.p2Y}%` }}
        />

        {winner && (
          <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center p-4 text-center gap-2">
            <p className="text-lg font-black text-amber-400">
              {winner === 'p1' ? `🏆 ${currentUser.name.split(' ')[0]} Wins!` : '🤖 AI Wins!'}
            </p>
            <p className="text-xs text-slate-300">
              Final Score: {scores.p1} - {scores.p2} (First to 7)
            </p>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={resetPong}
                className="px-4 py-1.5 rounded-xl bg-[#1877F2] text-xs font-bold cursor-pointer"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={() =>
                  onShareScore(`Finished a Neon Pong 1v1 match ${scores.p1}-${scores.p2}! 🏓`)
                }
                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2 mt-3">
        <button
          type="button"
          onClick={() => {
            stateRef.current.p1Y = Math.max(12, stateRef.current.p1Y - 12);
          }}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold text-xs cursor-pointer"
        >
          ▲ UP
        </button>
        <button
          type="button"
          onClick={() => {
            stateRef.current.p1Y = Math.min(88, stateRef.current.p1Y + 12);
          }}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold text-xs cursor-pointer"
        >
          ▼ DOWN
        </button>
      </div>
      <p className="text-[10px] text-slate-400 mt-2">
        {isBn ? 'মাউস/টাচ অথবা ↑↓ কী ব্যবহার করুন (প্রথম ৭ পয়েন্টে জয়)' : 'Move mouse/touch inside court or use ↑↓ keys (First to 7 wins)'}
      </p>
    </div>
  );
}

// =============================================================================
// SUB-GAME 9: GALAXY SPACE DODGER (Real Playable Asteroid & Star Dodger)
// =============================================================================
function SpaceDodgerEngine({
  isBn,
  onShareScore,
}: {
  currentUser: User;
  isBn: boolean;
  onShareScore: (msg: string) => void;
}) {
  const [shipX, setShipX] = useState(50);
  const [entities, setEntities] = useState<{ id: number; x: number; y: number; type: 'rock' | 'star' }[]>([]);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [gameOver, setGameOver] = useState(false);

  const shipXRef = useRef(50);
  shipXRef.current = shipX;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        setShipX((x) => Math.max(8, x - 8));
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        setShipX((x) => Math.min(92, x + 8));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (gameOver) {
      db.recordGameScore('space_dodger', 'Galaxy Space Dodger', score);
      return;
    }

    const tickTimer = window.setInterval(() => {
      setScore((s) => s + 1);
      setEntities((prev) => {
        const next: { id: number; x: number; y: number; type: 'rock' | 'star' }[] = [];
        const speed = 4.2 + Math.min(3.5, Math.floor(score / 150) * 0.4);
        for (const item of prev) {
          const ny = item.y + speed;
          if (ny >= 84 && ny <= 95 && Math.abs(item.x - shipXRef.current) < 9) {
            if (item.type === 'star') {
              setScore((s) => s + 35);
            } else {
              setLives((l) => {
                const nl = l - 1;
                if (nl <= 0) setGameOver(true);
                return nl;
              });
            }
            continue;
          }
          if (ny <= 102) {
            next.push({ ...item, y: ny });
          }
        }
        if (Math.random() < 0.28) {
          next.push({
            id: Date.now() + Math.random(),
            x: 8 + Math.random() * 84,
            y: -4,
            type: Math.random() < 0.28 ? 'star' : 'rock',
          });
        }
        return next;
      });
    }, 65);

    return () => window.clearInterval(tickTimer);
  }, [gameOver, score]);

  const resetSpace = () => {
    setShipX(50);
    setEntities([]);
    setScore(0);
    setLives(3);
    setGameOver(false);
  };

  return (
    <div className="bg-[#1e2022] rounded-3xl p-5 sm:p-6 border border-slate-700/80 shadow-2xl max-w-md mx-auto text-white flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-3">
        <span className="font-mono text-sm font-bold text-amber-400">Score: {score}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold">{'❤️'.repeat(Math.max(0, lives))}</span>
          <button onClick={resetSpace} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const pct = ((e.clientX - rect.left) / rect.width) * 100;
          setShipX(Math.max(8, Math.min(92, pct)));
        }}
        className="w-full h-72 bg-slate-950 border border-slate-700 rounded-2xl relative overflow-hidden touch-none cursor-ew-resize"
      >
        {entities.map((ent) => (
          <div
            key={ent.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 text-lg select-none"
            style={{ left: `${ent.x}%`, top: `${ent.y}%` }}
          >
            {ent.type === 'star' ? '⭐' : '☄️'}
          </div>
        ))}

        <div
          className="absolute bottom-2 -translate-x-1/2 text-2xl transition-all duration-75"
          style={{ left: `${shipX}%` }}
        >
          🚀
        </div>

        {gameOver && (
          <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <span className="text-lg font-black text-rose-500">
              {isBn ? 'স্পেসশিপ ধ্বংস হয়েছে!' : 'Mission Ended!'}
            </span>
            <p className="text-xs text-slate-300">Final Score: {score}</p>
            <div className="flex items-center gap-2 mt-1">
              <button onClick={resetSpace} className="px-4 py-1.5 bg-[#1877F2] rounded-xl text-xs font-bold cursor-pointer">
                Play Again
              </button>
              <button
                onClick={() => onShareScore(`Scored ${score} in Galaxy Space Dodger! 🚀`)}
                className="px-3 py-1.5 bg-emerald-600 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 mt-3">
        <button
          type="button"
          onClick={() => setShipX((x) => Math.max(8, x - 12))}
          className="px-5 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold text-xs cursor-pointer"
        >
          ◀ LEFT
        </button>
        <button
          type="button"
          onClick={() => setShipX((x) => Math.min(92, x + 12))}
          className="px-5 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold text-xs cursor-pointer"
        >
          RIGHT ▶
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// SUB-GAME 10: WORD MASTER BLITZ (60s Timed Word Scramble Puzzle)
// =============================================================================
const WORD_POOL: { word: string; hint: string }[] = [
  { word: 'JUKTORA', hint: 'Our social community platform' },
  { word: 'DHAKA', hint: 'Capital city of Bangladesh' },
  { word: 'CRICKET', hint: 'Bat and ball sport loved in South Asia' },
  { word: 'BENGAL', hint: 'Home of the Royal Tiger' },
  { word: 'NETWORK', hint: 'Connected people or computers' },
  { word: 'GALLERY', hint: 'Place to view photos and art' },
  { word: 'STREAM', hint: 'Live video broadcast' },
  { word: 'PLANET', hint: 'Earth or Mars in space' },
  { word: 'ROCKET', hint: 'Launches satellites into orbit' },
  { word: 'FRIEND', hint: 'Trusted companion on social media' },
  { word: 'CODING', hint: 'Writing software programs' },
  { word: 'VICTORY', hint: 'Winning a tough match' },
];

function scrambleWord(word: string): string[] {
  const letters = word.split('');
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  if (letters.join('') === word && letters.length > 1) {
    [letters[0], letters[1]] = [letters[1], letters[0]];
  }
  return letters;
}

function WordScrambleEngine({
  isBn,
  onShareScore,
}: {
  currentUser: User;
  isBn: boolean;
  onShareScore: (msg: string) => void;
}) {
  const [wordIdx, setWordIdx] = useState(0);
  const [tiles, setTiles] = useState<string[]>(() => scrambleWord(WORD_POOL[0].word));
  const [pickedIndices, setPickedIndices] = useState<number[]>([]);
  const [typedGuess, setTypedGuess] = useState('');
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const currentItem = WORD_POOL[wordIdx % WORD_POOL.length];

  useEffect(() => {
    if (timeLeft <= 0) {
      db.recordGameScore('word_scramble', 'Word Master Blitz', score);
      return;
    }
    const timer = window.setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [timeLeft, score]);

  const advanceWord = (nextIdx: number) => {
    setWordIdx(nextIdx);
    setTiles(scrambleWord(WORD_POOL[nextIdx % WORD_POOL.length].word));
    setPickedIndices([]);
    setTypedGuess('');
    setShowHint(false);
  };

  const checkGuess = (guess: string) => {
    const clean = guess.trim().toUpperCase();
    if (!clean || timeLeft <= 0) return;
    if (clean === currentItem.word) {
      const bonus = 100 + streak * 25;
      setScore((s) => s + bonus);
      setStreak((st) => st + 1);
      setFeedback(`✅ +${bonus} pts!`);
      window.setTimeout(() => setFeedback(null), 1000);
      advanceWord(wordIdx + 1);
    } else if (clean.length >= currentItem.word.length) {
      setStreak(0);
      setFeedback('❌ Try again!');
      window.setTimeout(() => setFeedback(null), 900);
      setPickedIndices([]);
      setTypedGuess('');
    }
  };

  const handleTilePick = (idx: number) => {
    if (timeLeft <= 0 || pickedIndices.includes(idx)) return;
    const nextPicked = [...pickedIndices, idx];
    const nextGuess = nextPicked.map((i) => tiles[i]).join('');
    setPickedIndices(nextPicked);
    setTypedGuess(nextGuess);
    if (nextGuess.length === currentItem.word.length) {
      checkGuess(nextGuess);
    }
  };

  const resetWordBlitz = () => {
    setScore(0);
    setStreak(0);
    setTimeLeft(60);
    setFeedback(null);
    advanceWord(0);
  };

  return (
    <div className="bg-[#1e2022] rounded-3xl p-6 border border-slate-700/80 shadow-2xl max-w-md mx-auto text-white flex flex-col items-center space-y-4">
      <div className="w-full flex items-center justify-between">
        <span className="font-mono text-sm font-bold text-amber-400">Score: {score}</span>
        <span className={`px-3 py-1 rounded-full text-xs font-black ${timeLeft <= 10 ? 'bg-rose-600 animate-pulse' : 'bg-slate-800'}`}>
          ⏱️ {timeLeft}s
        </span>
        <span className="text-xs font-bold text-emerald-400">🔥 {streak}x</span>
      </div>

      {timeLeft <= 0 ? (
        <div className="w-full bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center space-y-3">
          <h3 className="text-lg font-black text-amber-400">{isBn ? 'সময় শেষ!' : "Time's Up!"}</h3>
          <p className="text-sm text-slate-300">Final Score: {score} pts</p>
          <div className="flex justify-center gap-2">
            <button onClick={resetWordBlitz} className="px-4 py-2 bg-[#1877F2] rounded-xl text-xs font-bold cursor-pointer">
              Play Again
            </button>
            <button
              onClick={() => onShareScore(`Scored ${score} pts in Word Master Blitz! 🔤`)}
              className="px-4 py-2 bg-emerald-600 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap justify-center gap-2 py-2">
            {tiles.map((ch, idx) => {
              const used = pickedIndices.includes(idx);
              return (
                <button
                  key={`${ch}-${idx}`}
                  type="button"
                  disabled={used}
                  onClick={() => handleTilePick(idx)}
                  className={`w-10 h-11 rounded-xl font-black text-base transition-all cursor-pointer ${
                    used
                      ? 'bg-slate-800/40 text-slate-600'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md active:scale-95'
                  }`}
                >
                  {ch}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              checkGuess(typedGuess);
            }}
            className="w-full flex gap-2"
          >
            <input
              type="text"
              value={typedGuess}
              onChange={(e) => setTypedGuess(e.target.value.toUpperCase())}
              placeholder="Type or tap letters..."
              className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm font-bold tracking-widest text-center uppercase outline-hidden focus:border-[#1877F2]"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold cursor-pointer">
              Submit
            </button>
          </form>

          {feedback && <p className="text-xs font-bold text-amber-300">{feedback}</p>}
          {showHint && <p className="text-xs text-slate-300 bg-slate-800 px-3 py-1.5 rounded-xl">💡 {currentItem.hint}</p>}

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setPickedIndices([]);
                setTypedGuess('');
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setShowHint(true)}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 font-semibold cursor-pointer"
            >
              Hint
            </button>
            <button
              type="button"
              onClick={() => {
                setStreak(0);
                advanceWord(wordIdx + 1);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold cursor-pointer"
            >
              Skip
            </button>
          </div>
        </>
      )}
    </div>
  );
}
