import React, { useState, useMemo } from 'react';
import {
  Users,
  UserPlus,
  UserCheck,
  UserX,
  Clock,
  Sparkles,
  ListChecks,
  MessageCircle,
  Search,
  ChevronRight,
  ArrowLeft,
  Plus,
  Star,
  Lock,
  FolderPlus,
  Trash2,
  Edit3,
  Check,
  X,
  RotateCcw,
  Phone,
  Video,
  MapPin,
  EyeOff,
} from 'lucide-react';
import { User, CustomFriendList } from '../types';
import { db } from '../services/db';
import { getTranslation } from '../services/i18n';
import { VerifiedBadge } from './VerifiedBadge';
import { MessengerBoltIcon } from './FacebookIcons';
import { LiveSportsAndWeatherWidget } from './LiveSportsAndWeatherWidget';

export type FriendsSectionTab =
  | 'home'
  | 'all_friends'
  | 'requests'
  | 'suggestions'
  | 'sent_requests'
  | 'custom_lists'
  | 'ignored_profiles';

interface FriendsViewProps {
  currentUser: User;
  allUsers: User[];
  onOpenChat: (userId: string) => void;
  onViewProfile: (userId: string) => void;
  onStartCall?: (user: User, isVideo: boolean) => void;
}

const VALID_FRIENDS_SECTIONS = new Set<FriendsSectionTab>([
  'home',
  'all_friends',
  'requests',
  'suggestions',
  'sent_requests',
  'custom_lists',
  'ignored_profiles',
]);

export const FriendsView: React.FC<FriendsViewProps> = ({
  currentUser,
  allUsers,
  onOpenChat,
  onViewProfile,
  onStartCall,
}) => {
  const [activeSection, setActiveSection] = useState<FriendsSectionTab>(() => {
    if (typeof window === 'undefined') return 'home';
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('friendsSection');
      if (fromUrl && VALID_FRIENDS_SECTIONS.has(fromUrl as FriendsSectionTab)) {
        return fromUrl as FriendsSectionTab;
      }
      const saved = sessionStorage.getItem('juktora_friends_section_v1');
      if (saved && VALID_FRIENDS_SECTIONS.has(saved as FriendsSectionTab)) {
        return saved as FriendsSectionTab;
      }
    } catch {}
    return 'home';
  });

  React.useEffect(() => {
    try {
      sessionStorage.setItem('juktora_friends_section_v1', activeSection);
    } catch {}
  }, [activeSection]);
  const [searchQuery, setSearchQuery] = useState('');
  const [friendsFilter, setFriendsFilter] = useState<'all' | 'online'>('all');
  const [discoveryFilter, setDiscoveryFilter] = useState<
    'all' | 'new' | 'same_city' | 'work_edu' | 'mutual' | 'online'
  >('all');
  const [confirmUnfriendId, setConfirmUnfriendId] = useState<string | null>(null);
  const [listMenuFriendId, setListMenuFriendId] = useState<string | null>(null);
  const lang = db.getLanguage();
  const t = (k: any) => getTranslation(lang, k);

  // Custom Lists state
  const customLists = db.getCustomFriendLists();
  const [selectedListId, setSelectedListId] = useState<string>(
    customLists[0]?.id || 'preset_close_friends'
  );
  const [isCreatingList, setIsCreatingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListDescription, setNewListDescription] = useState('');
  const [newListMemberIds, setNewListMemberIds] = useState<string[]>([]);
  const [isManagingMembers, setIsManagingMembers] = useState(false);
  const [memberPickerQuery, setMemberPickerQuery] = useState('');
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editListName, setEditListName] = useState('');
  const [editListDesc, setEditListDesc] = useState('');
  const [confirmDeleteListId, setConfirmDeleteListId] = useState<string | null>(null);

  const blockedIds = useMemo(
    () => new Set(currentUser.blockedUserIds || []),
    [currentUser.blockedUserIds]
  );
  const hiddenSuggestionSet = useMemo(
    () => new Set(currentUser.hiddenSuggestionIds || []),
    [currentUser.hiddenSuggestionIds]
  );

  const getMutualCount = (other: User): number => {
    if (!other.friendIds?.length || !currentUser.friendIds?.length) return 0;
    const mySet = new Set(currentUser.friendIds);
    return other.friendIds.filter((id) => mySet.has(id)).length;
  };

  const formatLocationCountry = (u: User): string => {
    const raw = (u.location || u.hometown || '').trim();
    const isBn = lang === 'bn';
    if (!raw) {
      return isBn ? 'ঢাকা, বাংলাদেশ' : 'Dhaka, Bangladesh';
    }
    if (raw.includes(',')) {
      return raw;
    }
    const lower = raw.toLowerCase();
    if (lower === 'bangladesh' || lower === 'বাংলাদেশ') {
      return isBn ? 'বাংলাদেশ' : 'Bangladesh';
    }
    return isBn ? `${raw}, বাংলাদেশ` : `${raw}, Bangladesh`;
  };

  React.useEffect(() => {
    void db.syncUsersNow(true);
    void db.syncFromServer(true);
  }, []);

  React.useEffect(() => {
    if (searchQuery.trim()) {
      void db.syncUsersNow();
      void db.syncFromServer();
    }
  }, [searchQuery]);

  const matchesQuery = (u: User, q: string): boolean => {
    const trimmed = q.trim();
    if (!trimmed) return true;
    if (db.matchesUserQuery(u, trimmed)) return true;
    const low = trimmed.toLowerCase();
    const extra = [
      u.location,
      u.hometown,
      u.workplace,
      u.workPosition,
      u.education,
      u.highSchool,
      u.bio,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return extra.includes(low);
  };

  // Core derived collections
  const friendsList = useMemo(
    () =>
      allUsers.filter(
        (u) => currentUser.friendIds.includes(u.id) && !blockedIds.has(u.id)
      ),
    [allUsers, currentUser.friendIds, blockedIds]
  );

  const pendingRequests = useMemo(
    () =>
      allUsers.filter(
        (u) =>
          currentUser.pendingIncomingRequestIds.includes(u.id) &&
          !blockedIds.has(u.id) &&
          !db.isMutuallyIgnoredProfile(u.id)
      ),
    [
      allUsers,
      currentUser.pendingIncomingRequestIds,
      blockedIds,
      currentUser.ignoredProfileIds,
      currentUser.ignoredByUserIds,
      currentUser.hiddenSuggestionIds,
    ]
  );

  const sentRequests = useMemo(
    () =>
      allUsers.filter(
        (u) =>
          currentUser.pendingOutgoingRequestIds.includes(u.id) &&
          !blockedIds.has(u.id) &&
          !db.isMutuallyIgnoredProfile(u.id)
      ),
    [
      allUsers,
      currentUser.pendingOutgoingRequestIds,
      blockedIds,
      currentUser.ignoredProfileIds,
      currentUser.ignoredByUserIds,
      currentUser.hiddenSuggestionIds,
    ]
  );

  const ignoredProfiles = useMemo(
    () => db.getIgnoredProfiles(),
    [
      allUsers,
      currentUser.ignoredProfileIds,
      currentUser.hiddenSuggestionIds,
      blockedIds,
    ]
  );

  const [slidingLeftSugIds, setSlidingLeftSugIds] = useState<Record<string, boolean>>({});

  const triggerSuggestionSlideLeft = (targetUserId: string, action: () => void) => {
    setSlidingLeftSugIds((prev) => ({ ...prev, [targetUserId]: true }));
    window.setTimeout(() => {
      action();
      setSlidingLeftSugIds((prev) => {
        const next = { ...prev };
        delete next[targetUserId];
        return next;
      });
    }, 240);
  };

  const suggestions = useMemo(() => {
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    return allUsers
      .filter(
        (u) =>
          u.id !== currentUser.id &&
          u.accountStatus !== 'banned' &&
          u.accountStatus !== 'suspended' &&
          !currentUser.friendIds.includes(u.id) &&
          !currentUser.pendingIncomingRequestIds.includes(u.id) &&
          !currentUser.pendingOutgoingRequestIds.includes(u.id) &&
          !blockedIds.has(u.id) &&
          !hiddenSuggestionSet.has(u.id) &&
          !db.isMutuallyIgnoredProfile(u.id)
      )
      .sort((a, b) => {
        const aTime = db.getUserCreatedTimeMs(a);
        const bTime = db.getUserCreatedTimeMs(b);
        const aRecent = Boolean(a.isNewlyRegistered) || (aTime > 0 && now - aTime <= fourteenDaysMs);
        const bRecent = Boolean(b.isNewlyRegistered) || (bTime > 0 && now - bTime <= fourteenDaysMs);
        if (aRecent !== bRecent) return aRecent ? -1 : 1;
        if (bTime !== aTime) return bTime - aTime;
        return a.name.localeCompare(b.name);
      });
  }, [
    allUsers,
    currentUser.id,
    currentUser.friendIds,
    currentUser.pendingIncomingRequestIds,
    currentUser.pendingOutgoingRequestIds,
    blockedIds,
    hiddenSuggestionSet,
    currentUser.ignoredProfileIds,
    currentUser.ignoredByUserIds,
  ]);

  // Global Juktora user ID search (even if dismissed or in another sub-tab)
  const globalMatchingUsers = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return [];
    return allUsers
      .filter((u) => !blockedIds.has(u.id) && matchesQuery(u, trimmed))
      .sort((a, b) => db.scoreUserQuery(b, trimmed) - db.scoreUserQuery(a, trimmed));
  }, [allUsers, blockedIds, searchQuery]);

  // Filtered by searchQuery
  const filteredFriends = useMemo(() => {
    return friendsList.filter((u) => {
      if (friendsFilter === 'online' && !u.isActive) return false;
      return matchesQuery(u, searchQuery);
    });
  }, [friendsList, friendsFilter, searchQuery]);

  const filteredRequests = useMemo(
    () => pendingRequests.filter((u) => matchesQuery(u, searchQuery)),
    [pendingRequests, searchQuery]
  );

  const filteredSentRequests = useMemo(
    () => sentRequests.filter((u) => matchesQuery(u, searchQuery)),
    [sentRequests, searchQuery]
  );

  const filteredIgnoredProfiles = useMemo(
    () => ignoredProfiles.filter((u) => matchesQuery(u, searchQuery)),
    [ignoredProfiles, searchQuery]
  );

  const filteredSuggestions = useMemo(() => {
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const myCity = (currentUser.location || currentUser.hometown || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const myWorkEduTokens = [
      currentUser.workplace,
      currentUser.education,
      currentUser.highSchool,
    ]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase().trim());

    return suggestions.filter((u) => {
      if (!matchesQuery(u, searchQuery)) return false;
      if (discoveryFilter === 'new') {
        const createdMs = db.getUserCreatedTimeMs(u);
        return Boolean(u.isNewlyRegistered) || (createdMs > 0 && now - createdMs <= fourteenDaysMs);
      }
      if (discoveryFilter === 'same_city') {
        if (!myCity) return Boolean(u.location);
        const targetLoc = `${u.location || ''} ${u.hometown || ''}`.toLowerCase();
        return targetLoc.includes(myCity);
      }
      if (discoveryFilter === 'work_edu') {
        const targetWorkEdu = `${u.workplace || ''} ${u.education || ''} ${u.highSchool || ''}`.toLowerCase();
        if (!targetWorkEdu.trim()) return false;
        if (myWorkEduTokens.length === 0) return true;
        return myWorkEduTokens.some((tok) => tok && targetWorkEdu.includes(tok)) || Boolean(targetWorkEdu.trim());
      }
      if (discoveryFilter === 'mutual') {
        return getMutualCount(u) > 0;
      }
      if (discoveryFilter === 'online') {
        return Boolean(u.isActive);
      }
      return true;
    });
  }, [suggestions, searchQuery, discoveryFilter, currentUser]);

  const selectedCustomList: CustomFriendList | undefined =
    customLists.find((l) => l.id === selectedListId) || customLists[0];

  const selectedListMembers = useMemo(() => {
    if (!selectedCustomList) return [];
    const memberSet = new Set(selectedCustomList.memberIds);
    return friendsList.filter(
      (f) => memberSet.has(f.id) && matchesQuery(f, searchQuery)
    );
  }, [selectedCustomList, friendsList, searchQuery]);

  const handleCreateCustomList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    const created = db.createCustomFriendList(
      newListName,
      newListDescription,
      newListMemberIds
    );
    if (created) {
      setSelectedListId(created.id);
      setNewListName('');
      setNewListDescription('');
      setNewListMemberIds([]);
      setIsCreatingList(false);
    }
  };

  const handleSaveListEdit = (listId: string) => {
    db.updateCustomFriendList(listId, {
      name: editListName,
      description: editListDesc,
    });
    setEditingListId(null);
  };

  const getListIcon = (preset?: CustomFriendList['preset']) => {
    switch (preset) {
      case 'close_friends':
        return <Star className="w-4 h-4 text-amber-400" />;
      case 'acquaintances':
        return <Users className="w-4 h-4 text-sky-400" />;
      case 'restricted':
        return <Lock className="w-4 h-4 text-rose-400" />;
      default:
        return <ListChecks className="w-4 h-4 text-emerald-400" />;
    }
  };

  const menuOptions: {
    id: FriendsSectionTab;
    label: string;
    subtitle: string;
    count: number;
    badgeAlert?: boolean;
    icon: React.ReactNode;
    iconBg: string;
  }[] = [
    {
      id: 'all_friends',
      label: t('allFriends'),
      subtitle:
        lang === 'bn'
          ? 'আপনার সব বন্ধু দেখুন ও মেসেজ করুন'
          : 'View and message your connections',
      count: friendsList.length,
      icon: <UserCheck className="w-5 h-5 text-[#1877F2]" />,
      iconBg: 'bg-[#1877F2]/15',
    },
    {
      id: 'requests',
      label: t('friendRequests'),
      subtitle:
        lang === 'bn'
          ? 'আপনাকে পাঠানো ফ্রেন্ড রিকোয়েস্ট দেখুন'
          : 'Review people asking to connect',
      count: pendingRequests.length,
      badgeAlert: pendingRequests.length > 0,
      icon: <UserPlus className="w-5 h-5 text-rose-400" />,
      iconBg: 'bg-rose-500/15',
    },
    {
      id: 'suggestions',
      label: t('suggestions'),
      subtitle:
        lang === 'bn'
          ? 'আপনার পরিচিত হতে পারেন এমন মানুষ'
          : 'People you may know on Juktora',
      count: suggestions.length,
      icon: <Sparkles className="w-5 h-5 text-cyan-400" />,
      iconBg: 'bg-cyan-500/15',
    },
    {
      id: 'sent_requests',
      label: t('sentRequests'),
      subtitle:
        lang === 'bn'
          ? 'যাদেরকে আপনি ফ্রেন্ড রিকোয়েস্ট পাঠিয়েছেন'
          : 'People you sent a friend request to',
      count: sentRequests.length,
      icon: <Clock className="w-5 h-5 text-amber-400" />,
      iconBg: 'bg-amber-500/15',
    },
    {
      id: 'custom_lists',
      label: t('customLists'),
      subtitle:
        lang === 'bn'
          ? 'ঘনিষ্ঠ বন্ধু ও কাস্টম লিস্ট সাজান'
          : 'Organize Close Friends & custom groups',
      count: customLists.length,
      icon: <ListChecks className="w-5 h-5 text-emerald-400" />,
      iconBg: 'bg-emerald-500/15',
    },
    {
      id: 'ignored_profiles',
      label: lang === 'bn' ? 'ইগনোর প্রোফাইল' : 'Ignore Profile',
      subtitle:
        lang === 'bn'
          ? 'আপনি যাদের প্রোফাইল ইগনোর করে রেখেছেন'
          : 'Profiles you have ignored',
      count: ignoredProfiles.length,
      icon: <EyeOff className="w-5 h-5 text-slate-400" />,
      iconBg: 'bg-slate-500/15',
    },
  ];

  const renderUserSubtext = (user: User) => {
    const mutuals = getMutualCount(user);
    if (mutuals > 0) {
      return `${mutuals} mutual ${mutuals === 1 ? 'friend' : 'friends'}`;
    }
    if (user.location) return user.location;
    return `@${user.username}`;
  };

  return (
    <div className="max-w-5xl mx-auto w-full pb-16 select-none space-y-4">
      {/* Top Friends Header + Search + Navigation Tabs */}
      <div className="bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {activeSection !== 'home' && (
              <button
                type="button"
                onClick={() => setActiveSection('home')}
                aria-label="Back to Friends Home"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#3a3b3c] hover:bg-slate-200 dark:hover:bg-slate-600 flex items-center justify-center text-slate-700 dark:text-white transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#050505] dark:text-white tracking-tight">
                {t('friends')}
              </h1>
              <p className="text-xs text-[#65676b] dark:text-slate-400 tabular-nums mt-0.5">
                {friendsList.length} {t('allFriends')} · {pendingRequests.length}{' '}
                {t('friendRequests')} · {sentRequests.length} {t('sentRequests')} ·{' '}
                {customLists.length} {t('customLists')}
              </p>
            </div>
          </div>

          {/* Search inside Friends (hidden in People You May Know / suggestions) */}
          {activeSection !== 'suggestions' && (
            <div className="relative w-full sm:w-88">
              <Search className="w-4 h-4 text-[#1877F2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'নাম, @ইউজারনেম, শহর, কলেজ বা অফিস দিয়ে বন্ধু খুঁজুন...'
                    : 'Find friends by name, @username, city, college, or work...'
                }
                className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-slate-100 dark:bg-[#3a3b3c] border border-slate-200 dark:border-slate-700 focus:border-[#1877F2] text-xs sm:text-sm text-[#050505] dark:text-white placeholder:text-slate-400 outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Horizontal Interactive Navigation Bar (Always visible inside Friends) */}
        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveSection('home')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeSection === 'home'
                ? 'bg-[#1877F2] text-white'
                : 'bg-slate-100 dark:bg-[#3a3b3c] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>{t('home')}</span>
          </button>

          {menuOptions.map((opt) => {
            const isActive = activeSection === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActiveSection(opt.id)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 tabular-nums ${
                  isActive
                    ? 'bg-[#1877F2] text-white'
                    : 'bg-slate-100 dark:bg-[#3a3b3c] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`text-xs font-bold ${
                    isActive
                      ? 'text-white/90'
                      : opt.badgeAlert
                      ? 'text-rose-500'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  ({opt.count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Instant Global Username / User ID Search Results Banner inside Friends */}
      {searchQuery.trim() && (
        <section className="bg-white dark:bg-[#242526] rounded-2xl border border-[#1877F2]/40 p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#050505] dark:text-white">
                {lang === 'bn'
                  ? `"${searchQuery}" এর ইউজার আইডি ফলাফল (${globalMatchingUsers.length})`
                  : `Juktora User ID Results for "${searchQuery}" (${globalMatchingUsers.length})`}
              </h2>
              <p className="text-xs text-[#65676b] dark:text-slate-400">
                {lang === 'bn'
                  ? 'ইউজারনেম (@username), নাম বা ডাকনাম দিয়ে খুঁজে পাওয়া অ্যাকাউন্টসমূহ'
                  : 'Accounts matching @username, name, nickname, or user ID'}
              </p>
            </div>
          </div>

          {globalMatchingUsers.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-400 py-3">
              {lang === 'bn'
                ? `"${searchQuery}" নামে কোনো ইউজার আইডি পাওয়া যায়নি। বানান বা @username মিলিয়ে দেখুন।`
                : `No user account found matching "${searchQuery}".`}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {globalMatchingUsers.slice(0, 12).map((u) => {
                const isMe = u.id === currentUser.id;
                const isFriend = currentUser.friendIds.includes(u.id);
                const isIncoming = currentUser.pendingIncomingRequestIds.includes(u.id);
                const isOutgoing = currentUser.pendingOutgoingRequestIds.includes(u.id);
                return (
                  <div
                    key={u.id}
                    className="bg-slate-50 dark:bg-[#1c1d1e] rounded-xl p-3 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onViewProfile(u.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <img
                        src={u.avatar}
                        alt={u.name}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover shrink-0 ring-1 ring-slate-700"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#050505] dark:text-white group-hover:underline truncate flex items-center gap-1">
                          <span className="truncate">
                            {u.name}
                            {u.nickname ? ` (${u.nickname})` : ''}
                          </span>
                          {u.isVerified && (
                            <VerifiedBadge type={u.verifiedBadgeType || 'blue'} size="sm" />
                          )}
                        </p>
                        <p className="text-xs font-semibold text-[#1877F2] dark:text-[#4599FF] truncate">
                          @{u.username}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isMe ? (
                        <button
                          type="button"
                          onClick={() => onViewProfile(u.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#1877F2]/20 text-[#4599FF] text-xs font-bold cursor-pointer"
                        >
                          {lang === 'bn' ? 'আপনার আইডি' : 'Your ID'}
                        </button>
                      ) : isFriend ? (
                        <button
                          type="button"
                          onClick={() => onOpenChat(u.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <MessengerBoltIcon className="w-3.5 h-3.5 text-[#0084FF]" />
                          <span>Message</span>
                        </button>
                      ) : isIncoming ? (
                        <button
                          type="button"
                          onClick={() => db.acceptFriendRequest(u.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                      ) : isOutgoing ? (
                        <button
                          type="button"
                          onClick={() => db.cancelFriendRequest(u.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#3a3b3c] hover:bg-rose-500/20 hover:text-rose-400 text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => db.sendFriendRequest(u.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span className="whitespace-nowrap">Add Friend</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* VIEW 0: FRIENDS HOME (Shows the 5 Options Directory + Live Previews)  */}
      {/* ===================================================================== */}
      {activeSection === 'home' && (
        <div className="space-y-6">
          {/* 6 Facebook-style Friends Menu Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {menuOptions.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className="bg-white dark:bg-[#242526] hover:bg-slate-50 dark:hover:bg-[#2c2d2f] rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 text-left transition-colors cursor-pointer flex sm:flex-col justify-between gap-3 group"
              >
                <div className="flex items-center justify-between w-full">
                  <div
                    className={`w-10 h-10 rounded-xl ${item.iconBg} flex items-center justify-center shrink-0`}
                  >
                    {item.icon}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-sm font-extrabold tabular-nums ${
                        item.badgeAlert
                          ? 'text-rose-500'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {item.count}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
                <div className="min-w-0 flex-1 sm:flex-initial">
                  <p className="font-bold text-sm text-[#050505] dark:text-white truncate">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-[#65676b] dark:text-slate-400 line-clamp-1 mt-0.5">
                    {item.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>

          {/* Incoming Friend Requests Preview */}
          {filteredRequests.length > 0 && (
            <section className="bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#050505] dark:text-white">
                    Friend Requests ({filteredRequests.length})
                  </h2>
                  <p className="text-xs text-[#65676b] dark:text-slate-400">
                    People who want to connect with you
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setActiveSection('sent_requests')}
                    className="text-[#1877F2] hover:underline cursor-pointer"
                  >
                    View sent requests ({sentRequests.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('requests')}
                    className="text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                  >
                    See all
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {filteredRequests.slice(0, 5).map((reqUser) => (
                  <div
                    key={reqUser.id}
                    className="bg-slate-50 dark:bg-[#1c1d1e] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between"
                  >
                    <div
                      onClick={() => onViewProfile(reqUser.id)}
                      className="cursor-pointer group"
                    >
                      <div className="h-36 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <img
                          src={reqUser.avatar}
                          alt={reqUser.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </div>
                      <div className="p-3">
                        <p className="font-bold text-sm text-[#050505] dark:text-white truncate flex items-center gap-1">
                          <span className="truncate">{reqUser.name}</span>
                          {reqUser.isVerified && (
                            <VerifiedBadge
                              type={reqUser.verifiedBadgeType || 'blue'}
                              size="sm"
                            />
                          )}
                        </p>
                        <p className="text-xs text-[#65676b] dark:text-slate-400 truncate mt-0.5 tabular-nums">
                          {renderUserSubtext(reqUser)}
                        </p>
                      </div>
                    </div>

                    <div className="p-2.5 pt-0 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => db.acceptFriendRequest(reqUser.id)}
                        className="w-full py-1.5 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => db.deleteFriendRequest(reqUser.id)}
                        className="w-full py-1.5 bg-slate-200 dark:bg-[#3a3b3c] hover:bg-slate-300 dark:hover:bg-slate-600 text-[#050505] dark:text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Outgoing Sent Friend Requests Preview (Immediately visible when user has sent requests) */}
          {filteredSentRequests.length > 0 && (
            <section className="bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#050505] dark:text-white">
                    Sent Requests ({filteredSentRequests.length})
                  </h2>
                  <p className="text-xs text-[#65676b] dark:text-slate-400">
                    People you have sent a friend request to
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('sent_requests')}
                  className="text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer"
                >
                  See all ({sentRequests.length})
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredSentRequests.slice(0, 4).map((sentUser) => (
                  <div
                    key={sentUser.id}
                    className="bg-slate-50 dark:bg-[#1c1d1e] rounded-xl p-3 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div
                      onClick={() => onViewProfile(sentUser.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                    >
                      <img
                        src={sentUser.avatar}
                        alt={sentUser.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#050505] dark:text-white truncate flex items-center gap-1">
                          <span className="truncate">{sentUser.name}</span>
                          {sentUser.isVerified && (
                            <VerifiedBadge
                              type={sentUser.verifiedBadgeType || 'blue'}
                              size="sm"
                            />
                          )}
                        </p>
                        <p className="text-xs text-[#65676b] dark:text-slate-400 truncate tabular-nums">
                          Request pending · {renderUserSubtext(sentUser)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => db.cancelFriendRequest(sentUser.id)}
                      className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-[#3a3b3c] hover:bg-rose-500/20 hover:text-rose-400 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
                    >
                      Cancel Request
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Live Sports Results & Live Local Weather Directly Above People You May Know */}
          <LiveSportsAndWeatherWidget />

          {/* Suggestions Preview */}
          <section className="bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#050505] dark:text-white">
                  {lang === 'bn' ? 'সহজেই বন্ধু খুঁজুন · People You May Know' : 'Find Friends · People You May Know'}
                </h2>
                <p className="text-xs text-[#65676b] dark:text-slate-400">
                  {lang === 'bn'
                    ? 'শহর, নতুন অ্যাকাউন্ট, কলেজ বা মিউচুয়াল ফ্রেন্ড অনুযায়ী ফিল্টার করুন'
                    : 'Filter people by New, Same City, School/Work, Mutuals, or Online'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('suggestions')}
                className="text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer"
              >
                See all
              </button>
            </div>

            {filteredSuggestions.length === 0 ? (
              <div className="py-8 text-center text-xs sm:text-sm text-slate-400">
                <p>No new suggestions available right now.</p>
                {ignoredProfiles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveSection('ignored_profiles')}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'bn'
                        ? `ইগনোর প্রোফাইল দেখুন (${ignoredProfiles.length})`
                        : `View Ignore Profile (${ignoredProfiles.length})`}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 overflow-hidden">
                {filteredSuggestions.slice(0, 50).map((sugUser) => {
                  const isSent = currentUser.pendingOutgoingRequestIds.includes(
                    sugUser.id
                  );
                  const isSlidingLeft = Boolean(slidingLeftSugIds[sugUser.id]);
                  return (
                    <div
                      key={sugUser.id}
                      className={`bg-slate-50 dark:bg-[#1c1d1e] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between transition-all duration-250 ease-out animate-in slide-in-from-right-8 fade-in ${
                        isSlidingLeft
                          ? '-translate-x-full opacity-0 scale-95 pointer-events-none'
                          : 'translate-x-0 opacity-100 scale-100'
                      }`}
                    >
                      <div
                        onClick={() => onViewProfile(sugUser.id)}
                        className="cursor-pointer group"
                      >
                        <div className="h-40 bg-slate-200 dark:bg-slate-800 overflow-hidden relative">
                          <img
                            src={sugUser.avatar}
                            alt={sugUser.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <div className="p-3 pb-2">
                          <p className="font-bold text-sm text-[#050505] dark:text-white truncate flex items-center gap-1">
                            <span className="truncate">
                              {sugUser.name}
                              {sugUser.nickname ? ` (${sugUser.nickname})` : ''}
                            </span>
                            {sugUser.isVerified && (
                              <VerifiedBadge
                                type={sugUser.verifiedBadgeType || 'blue'}
                                size="sm"
                              />
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="p-2.5 pt-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
                        {isSent ? (
                          <button
                            type="button"
                            onClick={() => db.cancelFriendRequest(sugUser.id)}
                            className="sm:flex-[1.35] py-2 px-2.5 bg-[#263951] hover:bg-[#2f4765] text-[#4599FF] text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <X className="w-3.5 h-3.5 shrink-0" />
                            <span className="whitespace-nowrap">{lang === 'bn' ? 'বাতিল' : 'Cancel'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              triggerSuggestionSlideLeft(sugUser.id, () =>
                                db.sendFriendRequest(sugUser.id)
                              )
                            }
                            className="sm:flex-[1.45] py-2 px-2.5 bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center whitespace-nowrap shrink-0"
                          >
                            <span className="whitespace-nowrap">Add Friend</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            triggerSuggestionSlideLeft(sugUser.id, () => {
                              if (isSent) db.cancelFriendRequest(sugUser.id);
                              db.ignoreUserProfile(sugUser.id);
                            })
                          }
                          className="sm:flex-1 py-2 px-2 bg-slate-200 dark:bg-[#3a3b3c] hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center justify-center whitespace-nowrap"
                        >
                          <span className="whitespace-nowrap">Ignore</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 1: ALL FRIENDS                                                   */}
      {/* ===================================================================== */}
      {activeSection === 'all_friends' && (
        <section className="bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#050505] dark:text-white tabular-nums">
                All Friends ({filteredFriends.length})
              </h2>
              <p className="text-xs text-[#65676b] dark:text-slate-400">
                Message friends, organize custom lists, or manage your connections
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#1c1d1e] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setFriendsFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  friendsFilter === 'all'
                    ? 'bg-[#1877F2] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-white'
                }`}
              >
                All ({friendsList.length})
              </button>
              <button
                type="button"
                onClick={() => setFriendsFilter('online')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  friendsFilter === 'online'
                    ? 'bg-[#1877F2] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-white'
                }`}
              >
                Active Now ({friendsList.filter((f) => f.isActive).length})
              </button>
            </div>
          </div>

          {filteredFriends.length === 0 ? (
            <div className="py-12 text-center">
              <Users className="w-10 h-10 text-slate-500 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-[#050505] dark:text-white">
                {friendsList.length === 0
                  ? 'No friends added yet'
                  : 'No friends match your filter'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {friendsList.length === 0
                  ? 'Discover people you may know and send your first friend request.'
                  : 'Try clearing your search or switching back to All.'}
              </p>
              {friendsList.length === 0 && (
                <button
                  type="button"
                  onClick={() => setActiveSection('suggestions')}
                  className="mt-4 px-4 py-2 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Browse Suggestions
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredFriends.map((friend) => {
                const isConfirmingRemove = confirmUnfriendId === friend.id;
                const isListMenuOpen = listMenuFriendId === friend.id;
                const memberListNames = customLists
                  .filter((l) => l.memberIds.includes(friend.id))
                  .map((l) => l.name);

                return (
                  <div
                    key={friend.id}
                    className="relative bg-slate-50 dark:bg-[#1c1d1e] rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div
                      onClick={() => onViewProfile(friend.id)}
                      className="flex items-center gap-3 cursor-pointer min-w-0 flex-1"
                    >
                      <div className="relative shrink-0">
                        <img
                          src={friend.avatar}
                          alt={friend.name}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-full object-cover ring-2 ring-slate-200 dark:ring-slate-800"
                        />
                        {friend.isActive && (
                          <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-500 border-2 border-white dark:border-[#1c1d1e] rounded-full" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#050505] dark:text-white truncate flex items-center gap-1">
                          <span className="truncate">{friend.name}</span>
                          {friend.isVerified && (
                            <VerifiedBadge
                              type={friend.verifiedBadgeType || 'blue'}
                              size="sm"
                            />
                          )}
                        </p>
                        <p className="text-xs text-[#65676b] dark:text-slate-400 truncate tabular-nums">
                          {renderUserSubtext(friend)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {friend.isActive ? 'Active now' : friend.lastActive}
                          {memberListNames.length > 0 &&
                            ` · ${memberListNames.join(', ')}`}
                        </p>
                      </div>
                    </div>

                    {isConfirmingRemove ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            db.removeFriend(friend.id);
                            setConfirmUnfriendId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmUnfriendId(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-[#3a3b3c] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setListMenuFriendId(isListMenuOpen ? null : friend.id)
                          }
                          className={`p-2 rounded-full transition-colors cursor-pointer ${
                            isListMenuOpen
                              ? 'bg-[#1877F2] text-white'
                              : 'bg-slate-200/80 dark:bg-[#3a3b3c] hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
                          }`}
                          title="Add to Custom List"
                        >
                          <ListChecks className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenChat(friend.id)}
                          className="px-2.5 py-1.5 bg-[#1877F2]/15 hover:bg-[#1877F2] text-[#1877F2] hover:text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                          title="Message"
                        >
                          <MessengerBoltIcon className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Message</span>
                        </button>

                        {onStartCall && (
                          <>
                            <button
                              type="button"
                              onClick={() => onStartCall(friend, false)}
                              className="p-2 bg-slate-200/80 dark:bg-[#3a3b3c] hover:bg-emerald-500/20 text-slate-700 dark:text-slate-200 hover:text-emerald-400 rounded-full transition-colors cursor-pointer"
                              title="Audio Call"
                            >
                              <Phone className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onStartCall(friend, true)}
                              className="p-2 bg-slate-200/80 dark:bg-[#3a3b3c] hover:bg-[#1877F2]/20 text-slate-700 dark:text-slate-200 hover:text-[#4599FF] rounded-full transition-colors cursor-pointer"
                              title="Video Call"
                            >
                              <Video className="w-4 h-4" />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => setConfirmUnfriendId(friend.id)}
                          className="p-2 hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 rounded-full transition-colors cursor-pointer"
                          title="Unfriend"
                        >
                          <UserX className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {/* Quick Custom List Assignment Popover */}
                    {isListMenuOpen && (
                      <div className="absolute right-3 top-16 z-30 w-60 bg-white dark:bg-[#242526] rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 p-2 space-y-1">
                        <div className="flex items-center justify-between px-2 py-1 border-b border-slate-200 dark:border-slate-800">
                          <span className="text-xs font-bold text-[#050505] dark:text-white">
                            Custom Lists
                          </span>
                          <button
                            type="button"
                            onClick={() => setListMenuFriendId(null)}
                            className="text-slate-400 hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {customLists.map((list) => {
                          const inList = list.memberIds.includes(friend.id);
                          return (
                            <button
                              key={list.id}
                              type="button"
                              onClick={() =>
                                db.toggleCustomListMember(list.id, friend.id)
                              }
                              className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-[#3a3b3c] flex items-center justify-between text-xs font-semibold text-left text-[#050505] dark:text-white cursor-pointer"
                            >
                              <span className="flex items-center gap-2 truncate">
                                {getListIcon(list.preset)}
                                <span className="truncate">{list.name}</span>
                              </span>
                              {inList && (
                                <Check className="w-4 h-4 text-[#1877F2] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => {
                            setListMenuFriendId(null);
                            setActiveSection('custom_lists');
                            setIsCreatingList(true);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#1877F2] hover:bg-[#1877F2]/10 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create new list</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: FRIEND REQUESTS (Incoming)                                    */}
      {/* ===================================================================== */}
      {activeSection === 'requests' && (
        <section className="bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#050505] dark:text-white tabular-nums">
                Friend Requests ({filteredRequests.length})
              </h2>
              <p className="text-xs text-[#65676b] dark:text-slate-400">
                Confirm or remove incoming friend requests
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('sent_requests')}
              className="px-3.5 py-2 rounded-xl bg-[#1877F2]/15 hover:bg-[#1877F2]/25 text-[#1877F2] text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 tabular-nums"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>View Sent Requests ({sentRequests.length})</span>
            </button>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="py-12 text-center">
              <UserPlus className="w-10 h-10 text-slate-500 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-[#050505] dark:text-white">
                No incoming friend requests
              </p>
              <p className="text-xs text-slate-400 mt-1">
                When someone sends you a friend request, it will appear here.
              </p>
              <div className="mt-4 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveSection('sent_requests')}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#3a3b3c] hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-bold text-[#050505] dark:text-white cursor-pointer"
                >
                  View Sent Requests ({sentRequests.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('suggestions')}
                  className="px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
                >
                  Find Friends
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {filteredRequests.map((reqUser) => (
                <div
                  key={reqUser.id}
                  className="bg-slate-50 dark:bg-[#1c1d1e] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between"
                >
                  <div
                    onClick={() => onViewProfile(reqUser.id)}
                    className="cursor-pointer group"
                  >
                    <div className="h-40 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <img
                        src={reqUser.avatar}
                        alt={reqUser.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="p-3">
                      <p className="font-bold text-sm text-[#050505] dark:text-white truncate flex items-center gap-1">
                        <span className="truncate">{reqUser.name}</span>
                        {reqUser.isVerified && (
                          <VerifiedBadge
                            type={reqUser.verifiedBadgeType || 'blue'}
                            size="sm"
                          />
                        )}
                      </p>
                      <p className="text-xs text-[#65676b] dark:text-slate-400 truncate mt-0.5 tabular-nums">
                        {renderUserSubtext(reqUser)}
                      </p>
                    </div>
                  </div>

                  <div className="p-2.5 pt-0 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => db.acceptFriendRequest(reqUser.id)}
                      className="w-full py-1.5 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => db.deleteFriendRequest(reqUser.id)}
                      className="w-full py-1.5 bg-slate-200 dark:bg-[#3a3b3c] hover:bg-slate-300 dark:hover:bg-slate-600 text-[#050505] dark:text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: SUGGESTIONS (People You May Know)                             */}
      {/* ===================================================================== */}
      {activeSection === 'suggestions' && (
        <div className="space-y-4">
          <LiveSportsAndWeatherWidget />
          <section className="bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#050505] dark:text-white tabular-nums">
                Suggestions · People You May Know ({filteredSuggestions.length})
              </h2>
              <p className="text-xs text-[#65676b] dark:text-slate-400">
                Add friends or filter by city, school/work, mutuals, or online status
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('ignored_profiles')}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#3a3b3c] hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>
                {lang === 'bn'
                  ? `ইগনোর প্রোফাইল (${ignoredProfiles.length})`
                  : `Ignore Profile (${ignoredProfiles.length})`}
              </span>
            </button>
          </div>

          {filteredSuggestions.length === 0 ? (
            <div className="py-12 text-center">
              <Sparkles className="w-10 h-10 text-slate-500 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-[#050505] dark:text-white">
                No suggestions found
              </p>
              <p className="text-xs text-slate-400 mt-1">
                New members who join Juktora will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 overflow-hidden">
              {filteredSuggestions.map((sugUser) => {
                const isSent = currentUser.pendingOutgoingRequestIds.includes(
                  sugUser.id
                );
                const isSlidingLeft = Boolean(slidingLeftSugIds[sugUser.id]);

                return (
                  <div
                    key={sugUser.id}
                    className={`bg-slate-50 dark:bg-[#1c1d1e] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between transition-all duration-250 ease-out animate-in slide-in-from-right-8 fade-in ${
                      isSlidingLeft
                        ? '-translate-x-full opacity-0 scale-95 pointer-events-none'
                        : 'translate-x-0 opacity-100 scale-100'
                    }`}
                  >
                    <div
                      onClick={() => onViewProfile(sugUser.id)}
                      className="cursor-pointer group"
                    >
                      <div className="h-40 bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <img
                          src={sugUser.avatar}
                          alt={sugUser.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </div>
                      <div className="p-3 pb-2">
                        <p className="font-bold text-sm text-[#050505] dark:text-white truncate flex items-center gap-1">
                          <span className="truncate">
                            {sugUser.name}
                            {sugUser.nickname ? ` (${sugUser.nickname})` : ''}
                          </span>
                          {sugUser.isVerified && (
                            <VerifiedBadge
                              type={sugUser.verifiedBadgeType || 'blue'}
                              size="sm"
                            />
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="p-2.5 pt-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
                      {isSent ? (
                        <button
                          type="button"
                          onClick={() => db.cancelFriendRequest(sugUser.id)}
                          className="sm:flex-[1.35] py-2 px-2.5 bg-[#263951] hover:bg-[#2f4765] text-[#4599FF] text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <X className="w-3.5 h-3.5 shrink-0" />
                          <span className="whitespace-nowrap">{lang === 'bn' ? 'বাতিল' : 'Cancel'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            triggerSuggestionSlideLeft(sugUser.id, () =>
                              db.sendFriendRequest(sugUser.id)
                            )
                          }
                          className="sm:flex-[1.45] py-2 px-2.5 bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center whitespace-nowrap shrink-0"
                        >
                          <span className="whitespace-nowrap">Add Friend</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          triggerSuggestionSlideLeft(sugUser.id, () => {
                            if (isSent) db.cancelFriendRequest(sugUser.id);
                            db.ignoreUserProfile(sugUser.id);
                          })
                        }
                        className="sm:flex-1 py-2 px-2 bg-slate-200 dark:bg-[#3a3b3c] hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center justify-center whitespace-nowrap"
                      >
                        <span className="whitespace-nowrap">Ignore</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 4: SENT REQUESTS (Outgoing Friend Requests Sent by User)         */}
      {/* ===================================================================== */}
      {activeSection === 'sent_requests' && (
        <section className="bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#050505] dark:text-white tabular-nums">
                Sent Requests ({filteredSentRequests.length})
              </h2>
              <p className="text-xs text-[#65676b] dark:text-slate-400">
                People you have sent a friend request to · Cancel anytime before they respond
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('requests')}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#3a3b3c] hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-bold text-[#050505] dark:text-white transition-colors cursor-pointer tabular-nums"
            >
              Incoming Requests ({pendingRequests.length})
            </button>
          </div>

          {filteredSentRequests.length === 0 ? (
            <div className="py-12 text-center">
              <Clock className="w-10 h-10 text-slate-500 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-[#050505] dark:text-white">
                {sentRequests.length === 0
                  ? 'You have no pending sent requests'
                  : 'No sent requests match your search'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {sentRequests.length === 0
                  ? 'When you send someone a friend request, you can track or cancel it right here.'
                  : 'Try searching with a different name or username.'}
              </p>
              {sentRequests.length === 0 && (
                <button
                  type="button"
                  onClick={() => setActiveSection('suggestions')}
                  className="mt-4 px-4 py-2 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  View Suggestions
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredSentRequests.map((sentUser) => (
                <div
                  key={sentUser.id}
                  className="bg-slate-50 dark:bg-[#1c1d1e] rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div
                    onClick={() => onViewProfile(sentUser.id)}
                    className="flex items-center gap-3 cursor-pointer min-w-0 flex-1"
                  >
                    <img
                      src={sentUser.avatar}
                      alt={sentUser.name}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-full object-cover shrink-0 ring-2 ring-slate-200 dark:ring-slate-800"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#050505] dark:text-white truncate flex items-center gap-1">
                        <span className="truncate">{sentUser.name}</span>
                        {sentUser.isVerified && (
                          <VerifiedBadge
                            type={sentUser.verifiedBadgeType || 'blue'}
                            size="sm"
                          />
                        )}
                      </p>
                      <p className="text-xs text-[#65676b] dark:text-slate-400 truncate tabular-nums">
                        @{sentUser.username} · {renderUserSubtext(sentUser)}
                      </p>
                      <p className="text-[11px] text-amber-500 font-medium mt-0.5">
                        Request sent · Waiting for approval
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onViewProfile(sentUser.id)}
                      className="px-3 py-1.5 rounded-xl bg-slate-200/80 dark:bg-[#3a3b3c] hover:bg-slate-300 dark:hover:bg-slate-600 text-xs font-semibold text-[#050505] dark:text-white transition-colors cursor-pointer hidden sm:inline-flex"
                    >
                      Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => db.cancelFriendRequest(sentUser.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 text-rose-500 hover:text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      Cancel Request
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* VIEW 5: CUSTOM LISTS (Close Friends, Acquaintances, Restricted, +New) */}
      {/* ===================================================================== */}
      {activeSection === 'custom_lists' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Custom Lists Directory + Create List */}
          <div className="lg:col-span-4 bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#050505] dark:text-white">
                  Custom Lists
                </h2>
                <p className="text-[11px] text-[#65676b] dark:text-slate-400">
                  Group your friends into custom circles
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreatingList(!isCreatingList)}
                className="px-3 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Create List</span>
              </button>
            </div>

            {/* Create New Custom List Form */}
            {isCreatingList && (
              <form
                onSubmit={handleCreateCustomList}
                className="bg-slate-50 dark:bg-[#1c1d1e] rounded-xl p-3 border border-slate-200 dark:border-slate-700 space-y-2.5"
              >
                <p className="text-xs font-bold text-[#050505] dark:text-white">
                  New Custom Friend List
                </p>
                <input
                  type="text"
                  required
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="List name (e.g. Family, Work, University)"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#242526] border border-slate-300 dark:border-slate-700 text-xs text-[#050505] dark:text-white outline-none focus:border-[#1877F2]"
                />
                <input
                  type="text"
                  value={newListDescription}
                  onChange={(e) => setNewListDescription(e.target.value)}
                  placeholder="Short description (optional)"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#242526] border border-slate-300 dark:border-slate-700 text-xs text-[#050505] dark:text-white outline-none focus:border-[#1877F2]"
                />

                {friendsList.length > 0 && (
                  <div className="max-h-32 overflow-y-auto space-y-1 pt-1">
                    <p className="text-[11px] font-semibold text-slate-400">
                      Select friends to add ({newListMemberIds.length} selected):
                    </p>
                    {friendsList.map((f) => {
                      const checked = newListMemberIds.includes(f.id);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() =>
                            setNewListMemberIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== f.id)
                                : [...prev, f.id]
                            )
                          }
                          className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-[#3a3b3c] flex items-center justify-between text-xs text-left cursor-pointer"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <img
                              src={f.avatar}
                              alt={f.name}
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full object-cover"
                            />
                            <span className="truncate text-[#050505] dark:text-white">
                              {f.name}
                            </span>
                          </span>
                          {checked && <Check className="w-3.5 h-3.5 text-[#1877F2]" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreatingList(false);
                      setNewListName('');
                      setNewListDescription('');
                      setNewListMemberIds([]);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-[#3a3b3c] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              </form>
            )}

            {/* List Items */}
            <div className="space-y-1.5">
              {customLists.map((list) => {
                const isSelected = selectedCustomList?.id === list.id;
                const validCount = list.memberIds.filter((id) =>
                  currentUser.friendIds.includes(id)
                ).length;

                return (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => {
                      setSelectedListId(list.id);
                      setIsManagingMembers(false);
                      setEditingListId(null);
                    }}
                    className={`w-full p-3 rounded-xl text-left transition-colors cursor-pointer flex items-center justify-between gap-2.5 ${
                      isSelected
                        ? 'bg-[#1877F2]/15 border border-[#1877F2]/40'
                        : 'bg-slate-50 dark:bg-[#1c1d1e] hover:bg-slate-100 dark:hover:bg-[#303134] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#242526] border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                        {getListIcon(list.preset)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#050505] dark:text-white truncate">
                          {list.name}
                        </p>
                        <p className="text-[11px] text-[#65676b] dark:text-slate-400 tabular-nums">
                          {validCount} {validCount === 1 ? 'friend' : 'friends'}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Selected Custom List Details & Members */}
          <div className="lg:col-span-8 bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
            {selectedCustomList && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  {editingListId === selectedCustomList.id ? (
                    <div className="flex-1 space-y-2">
                      <input
                        type="text"
                        value={editListName}
                        disabled={selectedCustomList.preset !== 'custom'}
                        onChange={(e) => setEditListName(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#3a3b3c] text-sm font-bold text-[#050505] dark:text-white outline-none"
                      />
                      <input
                        type="text"
                        value={editListDesc}
                        onChange={(e) => setEditListDesc(e.target.value)}
                        placeholder="List description"
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#3a3b3c] text-xs text-[#050505] dark:text-white outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveListEdit(selectedCustomList.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingListId(null)}
                          className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-[#3a3b3c] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#3a3b3c] flex items-center justify-center shrink-0">
                        {getListIcon(selectedCustomList.preset)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-lg font-extrabold text-[#050505] dark:text-white truncate">
                          {selectedCustomList.name}
                        </h3>
                        <p className="text-xs text-[#65676b] dark:text-slate-400">
                          {selectedCustomList.description || 'Custom friend list'}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsManagingMembers(!isManagingMembers)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isManagingMembers
                          ? 'bg-[#1877F2] text-white'
                          : 'bg-[#1877F2]/15 hover:bg-[#1877F2]/25 text-[#1877F2]'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isManagingMembers ? 'Done Adding' : 'Add / Edit Friends'}</span>
                    </button>

                    {selectedCustomList.preset === 'custom' &&
                      editingListId !== selectedCustomList.id && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingListId(selectedCustomList.id);
                              setEditListName(selectedCustomList.name);
                              setEditListDesc(selectedCustomList.description || '');
                            }}
                            className="p-2 rounded-xl bg-slate-100 dark:bg-[#3a3b3c] hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-200 cursor-pointer"
                            title="Rename list"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {confirmDeleteListId === selectedCustomList.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  db.deleteCustomFriendList(selectedCustomList.id);
                                  setConfirmDeleteListId(null);
                                  setSelectedListId('preset_close_friends');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteListId(null)}
                                className="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-[#3a3b3c] text-xs font-semibold text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteListId(selectedCustomList.id)
                              }
                              className="p-2 rounded-xl bg-slate-100 dark:bg-[#3a3b3c] hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 cursor-pointer"
                              title="Delete list"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                  </div>
                </div>

                {/* Add / Remove Friends Picker Drawer */}
                {isManagingMembers && (
                  <div className="bg-slate-50 dark:bg-[#1c1d1e] rounded-xl p-3.5 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#050505] dark:text-white">
                        Select friends to include in &ldquo;{selectedCustomList.name}&rdquo;
                      </p>
                      <input
                        type="text"
                        value={memberPickerQuery}
                        onChange={(e) => setMemberPickerQuery(e.target.value)}
                        placeholder="Filter your friends..."
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#242526] border border-slate-200 dark:border-slate-700 text-xs text-[#050505] dark:text-white outline-none"
                      />
                    </div>

                    {friendsList.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-400">
                        You need to add friends first before adding them to a custom list.{' '}
                        <button
                          type="button"
                          onClick={() => setActiveSection('suggestions')}
                          className="text-[#1877F2] font-bold hover:underline cursor-pointer"
                        >
                          Browse Suggestions
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                        {friendsList
                          .filter((f) => matchesQuery(f, memberPickerQuery))
                          .map((friend) => {
                            const included = selectedCustomList.memberIds.includes(
                              friend.id
                            );
                            return (
                              <button
                                key={friend.id}
                                type="button"
                                onClick={() =>
                                  db.toggleCustomListMember(
                                    selectedCustomList.id,
                                    friend.id
                                  )
                                }
                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                  included
                                    ? 'bg-[#1877F2]/15 border-[#1877F2]/50'
                                    : 'bg-white dark:bg-[#242526] border-slate-200 dark:border-slate-800 hover:border-slate-600'
                                }`}
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <img
                                    src={friend.avatar}
                                    alt={friend.name}
                                    referrerPolicy="no-referrer"
                                    className="w-8 h-8 rounded-full object-cover shrink-0"
                                  />
                                  <span className="text-xs font-bold text-[#050505] dark:text-white truncate">
                                    {friend.name}
                                  </span>
                                </span>
                                <span
                                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                                    included
                                      ? 'bg-[#1877F2] text-white'
                                      : 'border border-slate-400 dark:border-slate-600'
                                  }`}
                                >
                                  {included && <Check className="w-3.5 h-3.5" />}
                                </span>
                              </button>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}

                {/* Members in Selected Custom List */}
                {selectedListMembers.length === 0 ? (
                  <div className="py-10 text-center">
                    <ListChecks className="w-10 h-10 text-slate-500 mx-auto mb-2" />
                    <p className="text-sm font-bold text-[#050505] dark:text-white">
                      No friends in &ldquo;{selectedCustomList.name}&rdquo; yet
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Click &ldquo;Add / Edit Friends&rdquo; above to add friends to this list.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedListMembers.map((member) => (
                      <div
                        key={member.id}
                        className="bg-slate-50 dark:bg-[#1c1d1e] rounded-xl p-3 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5"
                      >
                        <div
                          onClick={() => onViewProfile(member.id)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                        >
                          <img
                            src={member.avatar}
                            alt={member.name}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-full object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-[#050505] dark:text-white truncate flex items-center gap-1">
                              <span className="truncate">{member.name}</span>
                              {member.isVerified && (
                                <VerifiedBadge
                                  type={member.verifiedBadgeType || 'blue'}
                                  size="sm"
                                />
                              )}
                            </p>
                            <p className="text-xs text-[#65676b] dark:text-slate-400 truncate">
                              @{member.username}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenChat(member.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-[#1877F2]/15 hover:bg-[#1877F2] text-[#1877F2] hover:text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            title="Message"
                          >
                            <MessengerBoltIcon className="w-3.5 h-3.5" />
                            <span>Message</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              db.toggleCustomListMember(
                                selectedCustomList.id,
                                member.id
                              )
                            }
                            className="p-2 rounded-full hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                            title="Remove from list"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 6: IGNORE PROFILE (Profiles ignored by current user)             */}
      {/* ===================================================================== */}
      {activeSection === 'ignored_profiles' && (
        <section className="bg-white dark:bg-[#242526] rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#050505] dark:text-white tabular-nums flex items-center gap-2">
                <EyeOff className="w-5 h-5 text-slate-400" />
                <span>
                  {lang === 'bn'
                    ? `ইগনোর প্রোফাইল (${filteredIgnoredProfiles.length})`
                    : `Ignore Profile (${filteredIgnoredProfiles.length})`}
                </span>
              </h2>
              <p className="text-xs text-[#65676b] dark:text-slate-400 mt-0.5">
                {lang === 'bn'
                  ? 'আপনি যাদের প্রোফাইল ইগনোর করে রেখেছেন — আপনাদের দুজনের কারো আইডিই অপরজনের সামনে অটোমেটিক আসবে না'
                  : 'People you ignored in People You May Know — neither profile automatically appears to the other'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('suggestions')}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#3a3b3c] hover:bg-slate-200 dark:hover:bg-slate-600 text-xs font-bold text-[#050505] dark:text-white transition-colors cursor-pointer"
            >
              {lang === 'bn' ? 'সাজেশন দেখুন' : 'Back to Suggestions'}
            </button>
          </div>

          {filteredIgnoredProfiles.length === 0 ? (
            <div className="py-12 text-center">
              <EyeOff className="w-10 h-10 text-slate-500 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-[#050505] dark:text-white">
                {ignoredProfiles.length === 0
                  ? lang === 'bn'
                    ? 'আপনি এখনো কাউকে ইগনোর করেননি'
                    : 'No ignored profiles yet'
                  : lang === 'bn'
                  ? 'সার্চে কোনো ইগনোর প্রোফাইল পাওয়া যায়নি'
                  : 'No ignored profiles match your search'}
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                {lang === 'bn'
                  ? 'People You May Know-তে কারো প্রোফাইলে Ignore ক্লিক করলে তিনি এখানে জমা থাকবেন এবং কারো সামনে কারো আইডি অটোমেটিক আসবে না।'
                  : 'When you click Ignore on someone in People You May Know, they will be listed here and neither of your profiles will automatically appear to the other.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredIgnoredProfiles.map((ignoredUser) => (
                <div
                  key={ignoredUser.id}
                  className="bg-slate-50 dark:bg-[#1c1d1e] rounded-2xl p-3.5 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div
                    onClick={() => onViewProfile(ignoredUser.id)}
                    className="flex items-center gap-3 cursor-pointer min-w-0 flex-1"
                  >
                    <img
                      src={ignoredUser.avatar}
                      alt={ignoredUser.name}
                      referrerPolicy="no-referrer"
                      className="w-13 h-13 rounded-full object-cover shrink-0 ring-2 ring-slate-200 dark:ring-slate-800"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#050505] dark:text-white truncate flex items-center gap-1">
                        <span className="truncate">
                          {ignoredUser.name}
                          {ignoredUser.nickname ? ` (${ignoredUser.nickname})` : ''}
                        </span>
                        {ignoredUser.isVerified && (
                          <VerifiedBadge
                            type={ignoredUser.verifiedBadgeType || 'blue'}
                            size="sm"
                          />
                        )}
                      </p>
                      <p className="text-[11px] text-amber-500 dark:text-amber-400 font-medium mt-0.5 truncate">
                        {lang === 'bn'
                          ? 'ইগনোর করা হয়েছে · দুজনের সামনেই অটোমেটিক হাইড'
                          : 'Ignored · Hidden automatically for both sides'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onViewProfile(ignoredUser.id)}
                      className="px-3 py-1.5 rounded-xl bg-slate-200/80 dark:bg-[#3a3b3c] hover:bg-slate-300 dark:hover:bg-slate-600 text-xs font-semibold text-[#050505] dark:text-white transition-colors cursor-pointer hidden sm:inline-flex"
                    >
                      {lang === 'bn' ? 'প্রোফাইল' : 'Profile'}
                    </button>
                    <button
                      type="button"
                      onClick={() => db.unignoreUserProfile(ignoredUser.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#1877F2]/15 hover:bg-[#1877F2] text-[#1877F2] hover:text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>{lang === 'bn' ? 'ইগনোর সরান' : 'Unignore'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
