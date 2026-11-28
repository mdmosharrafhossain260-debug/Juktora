import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Home,
  Users,
  Store,
  MessageCircle,
  Bell,
  Menu,
  X,
  LogOut,
  User as UserIcon,
  Wifi,
  WifiOff,
  Moon,
  Sun,
  Languages,
  Plus,
  LayoutGrid,
  Calendar,
  Settings,
  UserPlus,
  UserCheck,
  ArrowLeft,
  Clock,
  Image as ImageIcon,
  Play,
} from 'lucide-react';
import { db, dbEventBus } from '../services/db';
import { ActiveTab, User, SearchCategory } from '../types';
import { getTranslation, Language } from '../services/i18n';
import { MessengerIcon, FacebookWatchIcon, FacebookReelsIcon, FacebookGroupsIcon } from './FacebookIcons';
import { VerifiedBadge } from './VerifiedBadge';
import { getMegaMenuSections } from '../config/sectionsConfig';
import { SectionIcon } from './SectionIcon';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenMessenger: (userId?: string) => void;
  onOpenNotifications: () => void;
  isNotificationsOpen?: boolean;
  onOpenCreatePost: () => void;
  onOpenCreateStory?: () => void;
  onViewProfile: (userId: string) => void;
  onViewPage?: (pageId: string) => void;
  onViewGroup?: (groupId: string) => void;
  onSubmitSearch?: (query: string, category?: SearchCategory) => void;
  onOpenAuthModal: () => void;
  onOpenSettings?: () => void;
  onOpenLiveBroadcast?: () => void;
  onReloadApp?: () => void;
  isReloadingApp?: boolean;
  bottomNavOnly?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onOpenMessenger,
  onOpenNotifications,
  isNotificationsOpen = false,
  onOpenCreatePost,
  onOpenCreateStory,
  onViewProfile,
  onViewPage,
  onViewGroup,
  onSubmitSearch,
  onOpenSettings,
  onOpenLiveBroadcast,
  onReloadApp,
  bottomNavOnly = false,
}) => {
  const [currentUser, setCurrentUser] = useState<User | null>(db.getCurrentUser());
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [showAccountDropdown, setShowAccountDropdown] = useState(false);
  const [showGridMenu, setShowGridMenu] = useState(false);
  const [isLiteMode, setIsLiteMode] = useState(db.isLiteMode());
  const [isDark, setIsDark] = useState(db.isDarkMode());
  const [currentLang, setCurrentLang] = useState<Language>(db.getLanguage());
  const [unreadMsgCount, setUnreadMsgCount] = useState(0);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [allUsers, setAllUsers] = useState<User[]>(db.getAllUsers());

  const searchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const gridMenuRef = useRef<HTMLDivElement>(null);

  const t = (key: any) => getTranslation(currentLang, key);

  const syncData = () => {
    const user = db.getCurrentUser();
    setCurrentUser(user);
    setIsLiteMode(db.isLiteMode());
    setIsDark(db.isDarkMode());
    setCurrentLang(db.getLanguage());
    setAllUsers(db.getAllUsers());

    if (user) {
      const convs = db.getConversations();
      const totalUnreadMsg = convs.reduce(
        (acc, c) =>
          db.isConversationWithMessengerIgnoredUser(c)
            ? acc
            : acc + (c.unreadCount[user.id] || 0),
        0
      );
      setUnreadMsgCount(totalUnreadMsg);

      const notifs = db.getNotifications();
      const totalUnreadNotif = notifs.filter((n) => !n.read).length;
      setUnreadNotifCount(totalUnreadNotif);
    }
  };

  useEffect(() => {
    syncData();
    const unsubscribe = dbEventBus.subscribe(syncData);
    return () => unsubscribe();
  }, []);

  interface RecentSearchItem {
    id: string;
    type: 'query' | 'user' | 'page' | 'group';
    label: string;
    sublabel?: string;
    avatar?: string;
    refId?: string;
    verified?: boolean;
  }

  const recentStorageKey = currentUser
    ? `juktora_recent_searches_v1_${currentUser.id}`
    : 'juktora_recent_searches_v1_guest';

  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(recentStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.slice(0, 10));
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setRecentSearches([]);
  }, [recentStorageKey]);

  const saveRecentSearch = (item: RecentSearchItem) => {
    setRecentSearches((prev) => {
      const next = [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 10);
      try {
        localStorage.setItem(recentStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const removeRecentSearch = (id: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((x) => x.id !== id);
      try {
        localStorage.setItem(recentStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(recentStorageKey);
    } catch {
      // ignore
    }
  };

  const closeSearchModal = () => {
    setIsSearchFocused(false);
    setShowMobileSearch(false);
  };

  const [dropdownFilter, setDropdownFilter] = useState<SearchCategory>('all');
  const unifiedResults = db.globalSearch(searchQuery);
  const totalSearchHits =
    unifiedResults.people.length +
    unifiedResults.pages.length +
    unifiedResults.groups.length +
    unifiedResults.posts.length +
    unifiedResults.photos.length +
    unifiedResults.videos.length +
    unifiedResults.marketplace.length +
    unifiedResults.events.length;

  const isHandleSearch = searchQuery.trim().startsWith('@');
  const activeFilterCount =
    dropdownFilter === 'all'
      ? totalSearchHits
      : dropdownFilter === 'people'
      ? unifiedResults.people.length
      : dropdownFilter === 'posts'
      ? unifiedResults.posts.length
      : dropdownFilter === 'photos'
      ? unifiedResults.photos.length
      : dropdownFilter === 'videos'
      ? unifiedResults.videos.length
      : dropdownFilter === 'marketplace'
      ? unifiedResults.marketplace.length
      : dropdownFilter === 'events'
      ? unifiedResults.events.length
      : dropdownFilter === 'pages'
      ? unifiedResults.pages.length
      : unifiedResults.groups.length;

  useEffect(() => {
    if (searchQuery.trim()) {
      void db.syncUsersNow(true);
      void db.syncFromServer(true);
    }
    if (searchQuery.trim().startsWith('@') && dropdownFilter !== 'all' && dropdownFilter !== 'people') {
      setDropdownFilter('all');
    }
  }, [searchQuery]);

  const triggerFullSearch = (cat: SearchCategory = 'all', customQuery?: string) => {
    const qText = (customQuery ?? searchQuery).trim();
    if (!qText) return;
    saveRecentSearch({
      id: `q_${qText.toLowerCase()}`,
      type: 'query',
      label: qText,
    });
    const effectiveCat =
      cat !== 'all' && activeFilterCount === 0 && unifiedResults.people.length > 0 ? 'people' : cat;
    onSubmitSearch?.(qText, effectiveCat);
    setIsSearchFocused(false);
    setShowMobileSearch(false);
  };

  const handleLogoClick = () => {
    setActiveTab('feed');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onReloadApp?.();
  };

  const toggleLanguage = () => {
    db.toggleLanguage();
  };

  const handleLogout = () => {
    setShowAccountDropdown(false);
    db.logout();
  };

  if (!currentUser) return null;

  const megaMenuSections = getMegaMenuSections();

  return (
    <>
      {!bottomNavOnly && (
        <>
          {/* ============================================================ */}
          {/* 1. DESKTOP HEADER (Hidden on mobile & tablet < lg)          */}
          {/* ============================================================ */}
      <header data-juktora-section="header" className="jk-header jk-fixed-top-bar hidden lg:block fixed top-0 left-0 right-0 z-40 bg-white dark:bg-[#242526] border-b border-[#e4e6eb] dark:border-slate-800 shadow-xs select-none transition-colors">
        <div className="max-w-[1920px] mx-auto px-4 h-14 flex items-center justify-between">
          {/* Left Zone: Brand Logo with Name & Exact 1:1 Facebook Search Box */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={handleLogoClick}
              className="flex items-center gap-2 group cursor-pointer focus:outline-hidden shrink-0"
              title="Juktora Home - Click to reload feed"
            >
              <div className="w-10 h-10 rounded-full bg-[#1877F2] flex items-center justify-center text-white shadow-xs group-hover:scale-105 transition-transform">
                <span className="font-black text-[22px] tracking-tighter">J</span>
              </div>
              <span className="font-bold text-[22px] tracking-tight text-[#1877F2] group-hover:opacity-90">
                Juktora
              </span>
            </button>

            {/* Exact 1:1 Facebook Top Search Box */}
            <div ref={searchRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsSearchFocused(true);
                  void db.syncUsersNow(true);
                  void db.syncFromServer(true);
                }}
                className="flex items-center gap-2 bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50]/85 rounded-full px-3.5 h-10 w-[240px] xl:w-[272px] text-left transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4 text-[#65676B] dark:text-[#B0B3B8] shrink-0" strokeWidth={2.2} />
                <span
                  className={`truncate text-[15px] font-normal ${
                    searchQuery
                      ? 'text-[#050505] dark:text-[#E4E6EB]'
                      : 'text-[#65676B] dark:text-[#B0B3B8]'
                  }`}
                >
                  {searchQuery || (currentLang === 'bn' ? 'যুক্তরায় খুঁজুন' : 'Search Juktora')}
                </span>
              </button>
            </div>
          </div>

          {/* Center Zone: Facebook Navigation Tabs */}
          <nav className="flex items-center h-full gap-1 lg:gap-2">
            {/* 1. Home */}
            <button
              onClick={() => setActiveTab('feed')}
              title={t('home')}
              className={`relative flex items-center justify-center w-16 lg:w-20 h-full transition-colors cursor-pointer ${
                activeTab === 'feed'
                  ? 'text-[#1877F2]'
                  : 'text-[#65676b] dark:text-slate-400 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 rounded-lg my-1'
              }`}
            >
              <Home className="w-6 h-6" strokeWidth={activeTab === 'feed' ? 2.5 : 2} />
              {activeTab === 'feed' && (
                <span className="absolute bottom-0 left-0 right-0 h-1 bg-[#1877F2] rounded-t-md"></span>
              )}
            </button>

            {/* 2. Friends */}
            <button
              onClick={() => setActiveTab('friends')}
              title={t('friends')}
              className={`relative flex items-center justify-center w-16 lg:w-20 h-full transition-colors cursor-pointer ${
                activeTab === 'friends'
                  ? 'text-[#1877F2]'
                  : 'text-[#65676b] dark:text-slate-400 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 rounded-lg my-1'
              }`}
            >
              <Users className="w-6 h-6" strokeWidth={activeTab === 'friends' ? 2.5 : 2} />
              {currentUser.pendingIncomingRequestIds.length > 0 && (
                <span className="absolute top-2 right-2 bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ring-2 ring-white dark:ring-slate-900">
                  {currentUser.pendingIncomingRequestIds.length}
                </span>
              )}
              {activeTab === 'friends' && (
                <span className="absolute bottom-0 left-0 right-0 h-1 bg-[#1877F2] rounded-t-md"></span>
              )}
            </button>

            {/* 3. Small Video / Reels */}
            <button
              onClick={() => setActiveTab('small_video')}
              title="Small Video / Reels"
              className={`relative flex items-center justify-center w-16 lg:w-20 h-full transition-colors cursor-pointer ${
                activeTab === 'small_video'
                  ? 'text-[#1877F2]'
                  : 'text-slate-300 hover:bg-slate-800 rounded-lg my-1'
              }`}
            >
              <FacebookReelsIcon className="w-6 h-6" active={activeTab === 'small_video'} />
              {activeTab === 'small_video' && (
                <span className="absolute bottom-0 left-0 right-0 h-1 bg-[#1877F2] rounded-t-md"></span>
              )}
            </button>

            {/* 4. Watch / Long Video */}
            <button
              onClick={() => setActiveTab('video_long')}
              title="Videos (5 min policy)"
              className={`relative flex items-center justify-center w-16 lg:w-20 h-full transition-colors cursor-pointer ${
                activeTab === 'video_long'
                  ? 'text-[#1877F2]'
                  : 'text-slate-300 hover:bg-slate-800 rounded-lg my-1'
              }`}
            >
              <FacebookWatchIcon className="w-6 h-6" active={activeTab === 'video_long'} />
              {activeTab === 'video_long' && (
                <span className="absolute bottom-0 left-0 right-0 h-1 bg-[#1877F2] rounded-t-md"></span>
              )}
            </button>

            {/* 5. Groups */}
            <button
              onClick={() => setActiveTab('groups')}
              title={t('groups')}
              className={`relative flex items-center justify-center w-16 lg:w-20 h-full transition-colors cursor-pointer ${
                activeTab === 'groups'
                  ? 'text-[#1877F2]'
                  : 'text-[#65676b] dark:text-slate-400 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 rounded-lg my-1'
              }`}
            >
              <FacebookGroupsIcon className="w-6 h-6" active={activeTab === 'groups'} />
              {activeTab === 'groups' && (
                <span className="absolute bottom-0 left-0 right-0 h-1 bg-[#1877F2] rounded-t-md"></span>
              )}
            </button>

            {/* 6. Marketplace */}
            <button
              onClick={() => setActiveTab('marketplace')}
              title={t('marketplace')}
              className={`relative flex items-center justify-center w-16 lg:w-20 h-full transition-colors cursor-pointer ${
                activeTab === 'marketplace'
                  ? 'text-[#1877F2]'
                  : 'text-[#65676b] dark:text-slate-400 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 rounded-lg my-1'
              }`}
            >
              <Store className="w-6 h-6" strokeWidth={activeTab === 'marketplace' ? 2.5 : 2} />
              {activeTab === 'marketplace' && (
                <span className="absolute bottom-0 left-0 right-0 h-1 bg-[#1877F2] rounded-t-md"></span>
              )}
            </button>
          </nav>

          {/* Right Zone: Controls, Messenger, Notifications, Account */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Facebook 9-Dots Menu Button (Uniform 40x40) */}
            <div ref={gridMenuRef} className="relative">
              <button
                onClick={() => setShowGridMenu(!showGridMenu)}
                title="Menu"
                className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                  showGridMenu
                    ? 'bg-[#1877F2]/20 text-[#1877F2]'
                    : 'bg-[#3A3B3C] hover:bg-[#4E4F50] text-[#E4E6EB]'
                }`}
              >
                <LayoutGrid className="w-5 h-5" />
              </button>

              {/* Facebook Mega Menu Fixed Centered Modal */}
              {showGridMenu && (
                <div
                  onClick={() => setShowGridMenu(false)}
                  className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-2xl max-h-[85vh] bg-[#242526] rounded-2xl shadow-2xl border border-slate-700 p-4 overflow-y-auto"
                  >
                    <div className="flex items-center justify-between mb-3 px-1 pb-2.5 border-b border-slate-800">
                      <h3 className="text-lg font-black text-white">Menu</h3>
                      <button
                        type="button"
                        onClick={() => setShowGridMenu(false)}
                        className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    {/* Left Column: Config-Driven Navigation (7 cols) */}
                    <div className="sm:col-span-7 bg-white dark:bg-slate-900 rounded-xl p-3 shadow-xs border border-slate-200/80 dark:border-slate-800/80 space-y-1">
                      <p className="text-xs font-bold text-[#65676b] dark:text-slate-400 px-2 py-1">
                        {currentLang === 'bn' ? 'সেবা ও সোশ্যাল' : 'Apps & Social'}
                      </p>

                      <button
                        onClick={() => {
                          setActiveTab('feed');
                          setShowGridMenu(false);
                        }}
                        className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[#f0f2f5] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-950 text-[#1877F2] flex items-center justify-center shrink-0">
                          <Home className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-[#050505] dark:text-white">
                            {currentLang === 'bn' ? 'নিউজ ফিড' : 'News Feed'}
                          </p>
                          <p className="text-[11px] text-[#65676b] dark:text-slate-400">
                            {currentLang === 'bn'
                              ? 'হোম ফিড ও সব আপডেট দেখুন'
                              : 'See relevant posts and updates'}
                          </p>
                        </div>
                      </button>

                      {megaMenuSections.map((sec) => (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(sec.id);
                            setShowGridMenu(false);
                          }}
                          className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[#f0f2f5] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                        >
                          <div
                            className={`w-9 h-9 rounded-full ${sec.menuIconBgClass} flex items-center justify-center shrink-0`}
                          >
                            <SectionIcon iconKey={sec.iconKey} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#050505] dark:text-white truncate">
                              {currentLang === 'bn' ? sec.titleBn : sec.titleEn}
                            </p>
                            <p className="text-[11px] text-[#65676b] dark:text-slate-400 truncate">
                              {currentLang === 'bn' ? sec.subtitleBn : sec.subtitleEn}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>

                    {/* Right Column: Create Action Rail (5 cols) */}
                    <div className="sm:col-span-5 bg-white dark:bg-slate-900 rounded-xl p-3 shadow-xs border border-slate-200/80 dark:border-slate-800/80 space-y-1">
                      <p className="text-xs font-bold text-[#65676b] dark:text-slate-400 px-2 py-1">
                        Create
                      </p>

                      <button
                        onClick={() => {
                          setShowGridMenu(false);
                          onOpenCreatePost();
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-[#f0f2f5] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-[#050505] dark:text-white flex items-center justify-center shrink-0 font-bold">
                          ✍️
                        </div>
                        <span className="text-xs font-bold text-[#050505] dark:text-white">Post</span>
                      </button>

                      <button
                        onClick={() => {
                          setShowGridMenu(false);
                          if (onOpenCreateStory) {
                            onOpenCreateStory();
                          } else {
                            setActiveTab('feed');
                          }
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-[#f0f2f5] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-[#050505] dark:text-white flex items-center justify-center shrink-0 font-bold">
                          📖
                        </div>
                        <span className="text-xs font-bold text-[#050505] dark:text-white">Story</span>
                      </button>

                      <button
                        onClick={() => {
                          setShowGridMenu(false);
                          if (onOpenLiveBroadcast) {
                            onOpenLiveBroadcast();
                          } else {
                            onOpenCreatePost();
                          }
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-[#f0f2f5] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-rose-500 flex items-center justify-center shrink-0 font-bold">
                          🔴
                        </div>
                        <span className="text-xs font-bold text-[#050505] dark:text-white">Live Video</span>
                      </button>

                      <button
                        onClick={() => {
                          setShowGridMenu(false);
                          setActiveTab('pages');
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-[#f0f2f5] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-orange-500 flex items-center justify-center shrink-0 font-bold">
                          🚩
                        </div>
                        <span className="text-xs font-bold text-[#050505] dark:text-white">Page</span>
                      </button>

                      <button
                        onClick={() => {
                          setShowGridMenu(false);
                          setActiveTab('groups');
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-[#f0f2f5] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-cyan-500 flex items-center justify-center shrink-0 font-bold">
                          👥
                        </div>
                        <span className="text-xs font-bold text-[#050505] dark:text-white">Group</span>
                      </button>

                      <button
                        onClick={() => {
                          setShowGridMenu(false);
                          setActiveTab('events');
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-[#f0f2f5] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-rose-500 flex items-center justify-center shrink-0 font-bold">
                          📅
                        </div>
                        <span className="text-xs font-bold text-[#050505] dark:text-white">Event</span>
                      </button>

                      <button
                        onClick={() => {
                          setShowGridMenu(false);
                          setActiveTab('marketplace');
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-[#f0f2f5] dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-blue-500 flex items-center justify-center shrink-0 font-bold">
                          🏪
                        </div>
                        <span className="text-xs font-bold text-[#050505] dark:text-white">Marketplace Listing</span>
                      </button>
                    </div>
                  </div>
                </div>
                </div>
              )}
            </div>

            {/* Facebook Plus (+) Create Button (Uniform 40x40) */}
            <button
              onClick={onOpenCreatePost}
              title="Create"
              className="w-10 h-10 flex items-center justify-center bg-[#3A3B3C] hover:bg-[#4E4F50] text-[#E4E6EB] rounded-full transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5" strokeWidth={2.4} />
            </button>

            {/* Messenger Symbol — Larger & Transparent Background */}
            <button
              onClick={() => onOpenMessenger()}
              title={t('chats')}
              className={`relative w-10 h-10 flex items-center justify-center bg-transparent hover:opacity-80 active:scale-95 transition-all cursor-pointer ${
                activeTab === 'messages'
                  ? 'text-[#1877F2]'
                  : 'text-[#050505] dark:text-[#E4E6EB]'
              }`}
            >
              <MessengerIcon className="w-7 h-7" />
              {unreadMsgCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-[#E41E3F] text-white text-[11px] font-bold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-[#242526]">
                  {unreadMsgCount}
                </span>
              )}
            </button>

            {/* Notifications Bell with badge (Uniform 40x40) */}
            <button
              onClick={onOpenNotifications}
              title={t('notifications')}
              className={`relative w-10 h-10 flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                isNotificationsOpen
                  ? 'bg-[#1877F2]/20 text-[#1877F2]'
                  : 'bg-[#3A3B3C] hover:bg-[#4E4F50] text-[#E4E6EB]'
              }`}
            >
              <Bell className="w-5 h-5" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#E41E3F] text-white text-[11px] font-bold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center ring-2 ring-[#242526]">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            {/* User Account Avatar & Dropdown */}
            <div ref={accountRef} className="relative">
              <button
                onClick={() => setShowAccountDropdown(!showAccountDropdown)}
                className="relative rounded-full focus:outline-hidden ring-2 ring-transparent hover:ring-[#1877F2]/30 transition-all cursor-pointer"
                title="Account Menu"
              >
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                />
                <span
                  className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 ${
                    currentUser.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                ></span>
              </button>

              {/* Account Fixed Centered Modal */}
              {showAccountDropdown && (
                <div
                  onClick={() => setShowAccountDropdown(false)}
                  className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm bg-[#242526] rounded-2xl shadow-2xl border border-slate-700 p-4"
                  >
                    <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-800">
                      <h3 className="font-extrabold text-sm text-white">Account</h3>
                      <button
                        type="button"
                        onClick={() => setShowAccountDropdown(false)}
                        className="p-1 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Profile Card */}
                    <button
                      onClick={() => {
                        onViewProfile(currentUser.id);
                        setShowAccountDropdown(false);
                      }}
                      className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-[#18191a] hover:bg-slate-800 border border-slate-800 transition-colors text-left cursor-pointer"
                    >
                      <img
                        src={currentUser.avatar}
                        alt={currentUser.name}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover shadow-xs"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm text-white truncate">
                          {currentUser.name}
                        </p>
                        <p className="text-xs text-slate-400">{t('seeProfile')}</p>
                      </div>
                    </button>

                    <div className="h-px bg-slate-800 my-2.5"></div>

                    {/* Settings & Privacy entry */}
                    <button
                      onClick={() => {
                        setShowAccountDropdown(false);
                        onOpenSettings?.();
                      }}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-800 transition-colors text-xs font-semibold text-white cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <Settings className="w-4 h-4 text-[#1877F2]" />
                        <span>{t('settingsPrivacy')}</span>
                      </div>
                      <span className="text-slate-400 text-xs">›</span>
                    </button>

                    {/* Lite Mode Toggle */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-800 transition-colors">
                      <div className="flex items-center gap-2.5">
                        {isLiteMode ? (
                          <WifiOff className="w-4 h-4 text-amber-500" />
                        ) : (
                          <Wifi className="w-4 h-4 text-[#1877F2]" />
                        )}
                        <span className="text-xs font-medium text-white">
                          {t('liteMode')}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={isLiteMode}
                        onChange={() => db.toggleLiteMode()}
                        className="w-4 h-4 accent-[#1877F2] cursor-pointer"
                      />
                    </div>

                    <div className="h-px bg-slate-800 my-2.5"></div>

                    {/* Real Log Out Button */}
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 p-2.5 rounded-xl hover:bg-red-950/30 text-xs font-bold text-red-400 transition-colors text-left cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{t('logOut')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ============================================================ */}
      {/* 2. MOBILE & TABLET TOP APP BAR (< lg)                         */}
      {/* ============================================================ */}
      <div data-juktora-section="mobile-header" className="jk-header jk-fixed-top-bar lg:hidden fixed top-0 left-0 right-0 z-40 bg-white dark:bg-[#242526] border-b border-[#e4e6eb] dark:border-slate-800 shadow-xs select-none transition-colors">
        <div className="flex items-center justify-between px-3 h-14">
          {/* Top Left: Mobile Menu hamburger button + Brand Logo with Name */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('menu')}
              className={`w-9 h-9 flex items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 ${
                activeTab === 'menu'
                  ? 'bg-[#1877F2]/20 text-[#1877F2]'
                  : 'bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50]'
              }`}
              title="Mobile Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              onClick={handleLogoClick}
              className="flex items-center gap-1.5 cursor-pointer focus:outline-hidden shrink-0"
              title="Juktora Home"
            >
              <div className="w-8 h-8 rounded-full bg-[#1877F2] flex items-center justify-center text-white shadow-xs shrink-0">
                <span className="font-black text-lg tracking-tighter">J</span>
              </div>
              <span className="font-bold text-[20px] tracking-tight text-[#1877F2]">
                Juktora
              </span>
            </button>
          </div>

          {/* Top Right: +, Search (previous circular style & position), and Larger Transparent Messenger */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Post (+) button */}
            <button
              onClick={onOpenCreatePost}
              className="w-9 h-9 flex items-center justify-center bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] rounded-full transition-colors cursor-pointer shrink-0"
              title={t('createPost')}
            >
              <Plus className="w-5 h-5" strokeWidth={2.4} />
            </button>

            {/* Search button (previous position & circular icon style) */}
            <button
              type="button"
              onClick={() => {
                setShowMobileSearch(true);
                void db.syncUsersNow(true);
                void db.syncFromServer(true);
              }}
              className={`w-9 h-9 flex items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 ${
                showMobileSearch
                  ? 'bg-[#1877F2] text-white'
                  : 'bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB]'
              }`}
              title="Search"
            >
              <Search className="w-5 h-5" strokeWidth={2.2} />
            </button>

            {/* Messenger Symbol (Larger & Transparent Background) */}
            <button
              onClick={() => onOpenMessenger()}
              title={t('chats')}
              className={`relative w-10 h-10 flex items-center justify-center bg-transparent active:scale-95 transition-all cursor-pointer shrink-0 ${
                activeTab === 'messages'
                  ? 'text-[#1877F2]'
                  : 'text-[#050505] dark:text-[#E4E6EB]'
              }`}
            >
              <MessengerIcon className="w-7 h-7" />
              {unreadMsgCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-[#E41E3F] text-white text-[10px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-[#242526]">
                  {unreadMsgCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* FACEBOOK-STYLE SEARCH PANEL (Desktop Top-Left & Mobile Sheet) */}
      {/* ============================================================ */}
      {(isSearchFocused || showMobileSearch) && (
        <>
          <div
            onClick={closeSearchModal}
            className="fixed inset-0 z-50 bg-black/40 lg:bg-transparent"
            aria-hidden="true"
          />
          <div
            ref={mobileSearchRef}
            onClick={(e) => e.stopPropagation()}
            className="fixed top-0 left-0 right-0 lg:right-auto lg:w-[360px] xl:w-[376px] max-h-[88dvh] lg:max-h-[86vh] bg-white dark:bg-[#242526] rounded-b-2xl lg:rounded-bl-none lg:rounded-br-2xl shadow-[0_12px_28px_0_rgba(0,0,0,0.32),0_2px_4px_0_rgba(0,0,0,0.18)] dark:shadow-[0_12px_28px_0_rgba(0,0,0,0.58),0_2px_4px_0_rgba(0,0,0,0.35)] border-b lg:border-r border-[#CED0D4] dark:border-[#3E4042] z-60 overflow-hidden flex flex-col select-none animate-in fade-in duration-150"
          >
            {/* Authentic 1:1 Facebook Search Header: Back Arrow + Rounded Pill Input */}
            <div className="px-3 h-14 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={closeSearchModal}
                aria-label="Back"
                className="w-9 h-9 rounded-full hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] text-[#65676B] dark:text-[#B0B3B8] hover:text-[#050505] dark:hover:text-[#E4E6EB] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  triggerFullSearch(dropdownFilter);
                }}
                className="flex-1 flex items-center gap-2 bg-[#F0F2F5] dark:bg-[#3A3B3C] rounded-full px-3.5 h-10"
              >
                <input
                  type="text"
                  placeholder={currentLang === 'bn' ? 'যুক্তরায় খুঁজুন' : 'Search Juktora'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => {
                    void db.syncUsersNow(true);
                    void db.syncFromServer(true);
                  }}
                  autoFocus
                  className="bg-transparent border-none outline-hidden text-[15px] text-[#050505] dark:text-[#E4E6EB] placeholder-[#65676B] dark:placeholder-[#B0B3B8] w-full"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="w-5 h-5 rounded-full bg-[#D8DADF] dark:bg-[#4E4F50] hover:bg-[#BEC3C9] dark:hover:bg-[#606266] text-[#050505] dark:text-[#E4E6EB] flex items-center justify-center cursor-pointer shrink-0"
                    aria-label="Clear search"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </form>
            </div>

            {/* Empty Query State: Authentic Facebook Recent Searches + Suggested */}
            {!searchQuery.trim() ? (
              <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-2">
                {recentSearches.length > 0 ? (
                  <div>
                    <div className="px-2 py-1.5 flex items-center justify-between">
                      <span className="text-[17px] font-semibold text-[#050505] dark:text-[#E4E6EB]">
                        {currentLang === 'bn' ? 'সাম্প্রতিক' : 'Recent'}
                      </span>
                      <button
                        type="button"
                        onClick={clearRecentSearches}
                        className="text-[14px] font-normal text-[#1877F2] dark:text-[#4599FF] hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] px-2 py-1 rounded-md transition-colors cursor-pointer"
                      >
                        {currentLang === 'bn' ? 'এডিট' : 'Clear all'}
                      </button>
                    </div>

                    <div className="space-y-0.5">
                      {recentSearches.map((item) => (
                        <div
                          key={item.id}
                          className="px-2 py-1.5 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center justify-between gap-2 transition-colors group"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              saveRecentSearch(item);
                              if (item.type === 'user' && item.refId) {
                                onViewProfile(item.refId);
                                closeSearchModal();
                              } else if (item.type === 'page' && item.refId) {
                                onViewPage?.(item.refId);
                                closeSearchModal();
                              } else if (item.type === 'group' && item.refId) {
                                onViewGroup?.(item.refId);
                                closeSearchModal();
                              } else {
                                setSearchQuery(item.label);
                                triggerFullSearch('all', item.label);
                              }
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            {item.avatar ? (
                              <img
                                src={item.avatar}
                                alt=""
                                referrerPolicy="no-referrer"
                                className={`w-9 h-9 object-cover shrink-0 bg-[#E4E6EB] dark:bg-[#3A3B3C] ${
                                  item.type === 'group' ? 'rounded-lg' : 'rounded-full'
                                }`}
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] group-hover:bg-[#E4E6EB] dark:group-hover:bg-[#4E4F50] text-[#65676B] dark:text-[#B0B3B8] flex items-center justify-center shrink-0">
                                <Clock className="w-4 h-4" />
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <p className="text-[15px] font-normal text-[#050505] dark:text-[#E4E6EB] truncate flex items-center gap-1">
                                <span className="truncate">{item.label}</span>
                                {item.verified && <VerifiedBadge type="blue" size="sm" />}
                              </p>
                              {item.sublabel && (
                                <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                                  {item.sublabel}
                                </p>
                              )}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeRecentSearch(item.id);
                            }}
                            title={currentLang === 'bn' ? 'সরান' : 'Remove from search history'}
                            className="w-7 h-7 rounded-full hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-[#65676B] dark:text-[#B0B3B8] hover:text-[#050505] dark:hover:text-[#E4E6EB] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="px-4 py-4 text-center text-[13px] text-[#65676B] dark:text-[#B0B3B8]">
                    {currentLang === 'bn'
                      ? 'সাম্প্রতিক কোনো সার্চ নেই'
                      : 'No recent searches'}
                  </div>
                )}

                {/* Suggested People on Juktora */}
                {db.getSuggestedUsers(5).length > 0 && (
                  <div>
                    <div className="px-2 py-1.5 flex items-center justify-between">
                      <span className="text-[15px] font-semibold text-[#050505] dark:text-[#E4E6EB]">
                        {currentLang === 'bn' ? 'সাজেশনকৃত প্রোফাইল' : 'Suggested'}
                      </span>
                    </div>

                    <div className="space-y-0.5">
                      {db.getSuggestedUsers(5).map((person) => (
                        <button
                          key={person.id}
                          type="button"
                          onClick={() => {
                            saveRecentSearch({
                              id: `u_${person.id}`,
                              type: 'user',
                              label: person.name,
                              sublabel: person.location || 'Profile',
                              avatar: person.avatar,
                              refId: person.id,
                              verified: person.isVerified,
                            });
                            onViewProfile(person.id);
                            closeSearchModal();
                          }}
                          className="w-full px-2 py-1.5 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center gap-3 text-left transition-colors cursor-pointer"
                        >
                          <img
                            src={person.avatar}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover shrink-0 bg-[#E4E6EB] dark:bg-[#3A3B3C]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-medium text-[#050505] dark:text-[#E4E6EB] truncate flex items-center gap-1">
                              <span className="truncate">{person.name}</span>
                              {person.isVerified && (
                                <VerifiedBadge
                                  type={person.verifiedBadgeType || 'blue'}
                                  size="sm"
                                />
                              )}
                            </p>
                            <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                              {currentUser.friendIds.includes(person.id)
                                ? 'Friend'
                                : person.workplace || person.location || 'Juktora Member'}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Active Query State: 1:1 Facebook Universal Typeahead Across Everything */
              <div className="flex-1 overflow-hidden flex flex-col">
                <div className="px-3 pb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 border-b border-[#E4E6EB] dark:border-[#3E4042]/70">
                  {(
                    [
                      { id: 'all', label: currentLang === 'bn' ? 'সব' : 'All' },
                      { id: 'people', label: currentLang === 'bn' ? 'মানুষ' : 'People' },
                      { id: 'posts', label: currentLang === 'bn' ? 'পোস্ট' : 'Posts' },
                      { id: 'photos', label: currentLang === 'bn' ? 'ছবি' : 'Photos' },
                      { id: 'videos', label: currentLang === 'bn' ? 'ভিডিও' : 'Videos' },
                      { id: 'marketplace', label: currentLang === 'bn' ? 'মার্কেটপ্লেস' : 'Marketplace' },
                      { id: 'pages', label: currentLang === 'bn' ? 'পেজ' : 'Pages' },
                      { id: 'groups', label: currentLang === 'bn' ? 'গ্রুপ' : 'Groups' },
                      { id: 'events', label: currentLang === 'bn' ? 'ইভেন্ট' : 'Events' },
                    ] as { id: SearchCategory; label: string }[]
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setDropdownFilter(cat.id)}
                      className={`px-3 py-1 rounded-full text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        dropdownFilter === cat.id
                          ? 'bg-[#E7F3FF] dark:bg-[#263951] text-[#1877F2] dark:text-[#4599FF]'
                          : 'text-[#050505] dark:text-[#E4E6EB] hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                  {/* People Typeahead */}
                  {(dropdownFilter === 'all' ||
                    dropdownFilter === 'people' ||
                    isHandleSearch ||
                    (activeFilterCount === 0 && unifiedResults.people.length > 0)) &&
                    unifiedResults.people
                      .slice(0, dropdownFilter === 'people' || isHandleSearch ? 8 : 4)
                      .map((user) => (
                        <button
                          key={user.id}
                          type="button"
                          onClick={() => {
                            saveRecentSearch({
                              id: `u_${user.id}`,
                              type: 'user',
                              label: user.name,
                              sublabel: currentUser.friendIds.includes(user.id)
                                ? 'Friend'
                                : user.location || 'Profile',
                              avatar: user.avatar,
                              refId: user.id,
                              verified: user.isVerified,
                            });
                            onViewProfile(user.id);
                            closeSearchModal();
                          }}
                          className="w-full px-2 py-2 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center gap-3 text-left transition-colors cursor-pointer"
                        >
                          <img
                            src={user.avatar}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover shrink-0 bg-[#E4E6EB] dark:bg-[#3A3B3C]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-medium text-[#050505] dark:text-[#E4E6EB] truncate flex items-center gap-1">
                              <span className="truncate">{user.name}</span>
                              {user.nickname && (
                                <span className="text-xs font-normal text-[#65676B] dark:text-[#B0B3B8] shrink-0">
                                  ({user.nickname})
                                </span>
                              )}
                              {user.isVerified && (
                                <VerifiedBadge
                                  type={user.verifiedBadgeType || 'blue'}
                                  size="sm"
                                />
                              )}
                            </p>
                            <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                              {currentUser.friendIds.includes(user.id)
                                ? 'Friend'
                                : user.workplace
                                ? `Works at ${user.workplace}`
                                : user.location || 'Profile'}
                            </p>
                          </div>
                        </button>
                      ))}

                  {/* Pages Typeahead */}
                  {(dropdownFilter === 'all' || dropdownFilter === 'pages') &&
                    unifiedResults.pages.slice(0, dropdownFilter === 'pages' ? 8 : 3).map((page) => (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => {
                          saveRecentSearch({
                            id: `p_${page.id}`,
                            type: 'page',
                            label: page.name,
                            sublabel: `Page · ${page.category}`,
                            avatar: page.avatarUrl,
                            refId: page.id,
                          });
                          onViewPage?.(page.id);
                          closeSearchModal();
                        }}
                        className="w-full px-2 py-2 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center gap-3 text-left transition-colors cursor-pointer"
                      >
                        <img
                          src={page.avatarUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover shrink-0 bg-[#E4E6EB] dark:bg-[#3A3B3C]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-medium text-[#050505] dark:text-[#E4E6EB] truncate">
                            {page.name}
                          </p>
                          <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                            Page · {page.category}
                          </p>
                        </div>
                      </button>
                    ))}

                  {/* Groups Typeahead */}
                  {(dropdownFilter === 'all' || dropdownFilter === 'groups') &&
                    unifiedResults.groups.slice(0, dropdownFilter === 'groups' ? 8 : 3).map((group) => (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => {
                          saveRecentSearch({
                            id: `g_${group.id}`,
                            type: 'group',
                            label: group.name,
                            sublabel: `Group · ${group.memberIds.length} members`,
                            avatar: group.avatarUrl || group.coverUrl,
                            refId: group.id,
                          });
                          onViewGroup?.(group.id);
                          closeSearchModal();
                        }}
                        className="w-full px-2 py-2 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center gap-3 text-left transition-colors cursor-pointer"
                      >
                        <img
                          src={group.avatarUrl || group.coverUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover shrink-0 bg-[#E4E6EB] dark:bg-[#3A3B3C]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-medium text-[#050505] dark:text-[#E4E6EB] truncate">
                            {group.name}
                          </p>
                          <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                            Group · {group.memberIds.length} members
                          </p>
                        </div>
                      </button>
                    ))}

                  {/* Videos / Reels Typeahead */}
                  {(dropdownFilter === 'all' || dropdownFilter === 'videos') &&
                    unifiedResults.videos.slice(0, dropdownFilter === 'videos' ? 6 : 2).map((vid) => {
                      const title = (vid.videoTitle || vid.content || 'Video')
                        .replace(/^🎬\s*#Reels\s*/i, '')
                        .replace(/^📺\s*#Video\s*(\[[^\]]+\])?\s*/i, '')
                        .trim();
                      return (
                        <button
                          key={`v_${vid.id}`}
                          type="button"
                          onClick={() => triggerFullSearch('videos')}
                          className="w-full px-2 py-2 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center gap-3 text-left transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-lg bg-[#18191A] text-white flex items-center justify-center shrink-0 relative overflow-hidden">
                            <Play className="w-4 h-4 fill-white" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-medium text-[#050505] dark:text-[#E4E6EB] truncate">
                              {title}
                            </p>
                            <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                              {vid.videoFormat === 'reel' ? 'Reel' : 'Video'}
                            </p>
                          </div>
                        </button>
                      );
                    })}

                  {/* Photos Typeahead */}
                  {(dropdownFilter === 'all' || dropdownFilter === 'photos') &&
                    unifiedResults.photos.slice(0, dropdownFilter === 'photos' ? 6 : 2).map((ph) => (
                      <button
                        key={`ph_${ph.id}`}
                        type="button"
                        onClick={() => triggerFullSearch('photos')}
                        className="w-full px-2 py-2 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center gap-3 text-left transition-colors cursor-pointer"
                      >
                        <img
                          src={ph.mediaUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover shrink-0 bg-[#3A3B3C]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-medium text-[#050505] dark:text-[#E4E6EB] truncate">
                            {ph.content || 'Photo'}
                          </p>
                          <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate flex items-center gap-1">
                            <ImageIcon className="w-3 h-3" />
                            <span>Photo</span>
                          </p>
                        </div>
                      </button>
                    ))}

                  {/* Marketplace Typeahead */}
                  {(dropdownFilter === 'all' || dropdownFilter === 'marketplace') &&
                    unifiedResults.marketplace.slice(0, dropdownFilter === 'marketplace' ? 6 : 2).map((item) => (
                      <button
                        key={`mp_${item.id}`}
                        type="button"
                        onClick={() => triggerFullSearch('marketplace')}
                        className="w-full px-2 py-2 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center gap-3 text-left transition-colors cursor-pointer"
                      >
                        <img
                          src={item.image}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover shrink-0 bg-[#3A3B3C]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-medium text-[#050505] dark:text-[#E4E6EB] truncate">
                            {item.title}
                          </p>
                          <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                            {item.price} · Marketplace · {item.location}
                          </p>
                        </div>
                      </button>
                    ))}

                  {/* Events Typeahead */}
                  {(dropdownFilter === 'all' || dropdownFilter === 'events') &&
                    unifiedResults.events.slice(0, dropdownFilter === 'events' ? 6 : 2).map((ev) => (
                      <button
                        key={`ev_${ev.id}`}
                        type="button"
                        onClick={() => triggerFullSearch('events')}
                        className="w-full px-2 py-2 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center gap-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-lg bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                          <Calendar className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-medium text-[#050505] dark:text-[#E4E6EB] truncate">
                            {ev.title}
                          </p>
                          <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                            Event · {ev.date} · {ev.location}
                          </p>
                        </div>
                      </button>
                    ))}

                  {/* Posts Typeahead */}
                  {(dropdownFilter === 'all' || dropdownFilter === 'posts') &&
                    unifiedResults.posts.slice(0, dropdownFilter === 'posts' ? 6 : 3).map((post) => {
                      const postPreview = (post.videoTitle || post.content || 'Post')
                        .replace(/^🎬\s*#Reels\s*/i, '')
                        .replace(/^📺\s*#Video\s*(\[[^\]]+\])?\s*/i, '')
                        .trim();
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => triggerFullSearch('posts')}
                          className="w-full px-2 py-2 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center gap-3 text-left transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#65676B] dark:text-[#B0B3B8] flex items-center justify-center shrink-0">
                            <Search className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-normal text-[#050505] dark:text-[#E4E6EB] truncate">
                              {postPreview}
                            </p>
                            <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                              Post
                            </p>
                          </div>
                        </button>
                      );
                    })}

                  {/* Classic Facebook Bottom Blue Action Row: Search for "<query>" */}
                  <button
                    type="button"
                    onClick={() => triggerFullSearch(dropdownFilter)}
                    className="w-full px-2 py-2 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C] flex items-center gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                      <Search className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-medium text-[#1877F2] dark:text-[#2E89FF] truncate">
                        {currentLang === 'bn'
                          ? `"${searchQuery.trim()}" লিখে সব ফলাফল দেখুন`
                          : `Search for ${searchQuery.trim()}`}
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
        </>
      )}

      {/* ============================================================ */}
      {/* 3. MOBILE & TABLET BOTTOM MENU BAR (< lg) - 7 TOTAL OPTIONS  */}
      {/* 1. Home, 2. Friends, 3. Reels, 4. Watch, 5. Groups, 6. Notifications, 7. Profile */}
      {/* ============================================================ */}
      <div data-juktora-section="mobile-bottom-nav" className="jk-fixed-bottom-bar lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-[#242526] border-t border-slate-200 dark:border-[#3E4042]/70 flex items-center justify-around shadow-lg select-none px-1">
        {/* 1. Home */}
        <button
          onClick={() => setActiveTab('feed')}
          className={`flex-1 flex flex-col items-center justify-center py-1 transition-colors cursor-pointer ${
            activeTab === 'feed' && !isNotificationsOpen
              ? 'text-[#1877F2]'
              : 'text-[#65676b] dark:text-[#B0B3B8]'
          }`}
        >
          <Home className="w-5 h-5" strokeWidth={activeTab === 'feed' && !isNotificationsOpen ? 2.5 : 2} />
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full px-0.5 leading-tight">{t('home')}</span>
        </button>

        {/* 2. Friends */}
        <button
          onClick={() => setActiveTab('friends')}
          className={`flex-1 flex flex-col items-center justify-center py-1 relative transition-colors cursor-pointer ${
            activeTab === 'friends' && !isNotificationsOpen
              ? 'text-[#1877F2]'
              : 'text-[#65676b] dark:text-[#B0B3B8]'
          }`}
        >
          <Users className="w-5 h-5" strokeWidth={activeTab === 'friends' && !isNotificationsOpen ? 2.5 : 2} />
          {currentUser.pendingIncomingRequestIds.length > 0 && (
            <span className="absolute top-0.5 right-2 bg-[#E41E3F] text-white text-[10px] font-bold px-1 rounded-full">
              {currentUser.pendingIncomingRequestIds.length}
            </span>
          )}
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full px-0.5 leading-tight">{t('friends')}</span>
        </button>

        {/* 3. Small Video / Reels */}
        <button
          onClick={() => setActiveTab('small_video')}
          className={`flex-1 flex flex-col items-center justify-center py-1 relative transition-colors cursor-pointer ${
            activeTab === 'small_video' && !isNotificationsOpen
              ? 'text-emerald-500 font-semibold'
              : 'text-[#B0B3B8]'
          }`}
        >
          <FacebookReelsIcon className="w-5 h-5" active={activeTab === 'small_video' && !isNotificationsOpen} />
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full px-0.5 leading-tight">{t('reels')}</span>
        </button>

        {/* 4. Long Video / Watch */}
        <button
          onClick={() => setActiveTab('video_long')}
          className={`flex-1 flex flex-col items-center justify-center py-1 relative transition-colors cursor-pointer ${
            activeTab === 'video_long' && !isNotificationsOpen
              ? 'text-[#1877F2]'
              : 'text-[#B0B3B8]'
          }`}
        >
          <FacebookWatchIcon className="w-5 h-5" active={activeTab === 'video_long' && !isNotificationsOpen} />
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full px-0.5 leading-tight">{t('watch')}</span>
        </button>

        {/* 5. Groups */}
        <button
          onClick={() => setActiveTab('groups')}
          className={`flex-1 flex flex-col items-center justify-center py-1 relative transition-colors cursor-pointer ${
            activeTab === 'groups' && !isNotificationsOpen
              ? 'text-[#1877F2]'
              : 'text-[#65676b] dark:text-[#B0B3B8]'
          }`}
        >
          <FacebookGroupsIcon className="w-5 h-5" active={activeTab === 'groups' && !isNotificationsOpen} />
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full px-0.5 leading-tight">{t('groups')}</span>
        </button>

        {/* 6. Notifications */}
        <button
          onClick={onOpenNotifications}
          className={`flex-1 flex flex-col items-center justify-center py-1 relative transition-colors cursor-pointer ${
            isNotificationsOpen
              ? 'text-[#1877F2]'
              : 'text-[#65676b] dark:text-[#B0B3B8]'
          }`}
        >
          <div className="relative">
            <Bell className="w-5 h-5" strokeWidth={isNotificationsOpen ? 2.5 : 2} />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-1 -right-2 bg-[#E41E3F] text-white text-[10px] font-bold min-w-3.5 h-3.5 px-1 rounded-full flex items-center justify-center">
                {unreadNotifCount}
              </span>
            )}
          </div>
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full px-0.5 leading-tight">
            {t('notifications')}
          </span>
        </button>

        {/* 7. Profile */}
        <button
          onClick={() => onViewProfile(currentUser.id)}
          className="flex-1 flex flex-col items-center justify-center py-1 relative transition-colors cursor-pointer text-[#65676b] dark:text-[#B0B3B8] hover:text-[#1877F2]"
        >
          <div className="relative">
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              className="w-5 h-5 rounded-full object-cover ring-1 ring-slate-400"
            />
            {currentUser.isActive && (
              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-emerald-500 rounded-full border border-slate-900"></span>
            )}
          </div>
          <span className="text-[11px] font-medium mt-0.5 truncate max-w-full px-0.5 leading-tight">
            {t('profile')}
          </span>
        </button>
      </div>
    </>
  );
};
