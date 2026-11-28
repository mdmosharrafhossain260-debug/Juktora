/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X } from 'lucide-react';
import { db, dbEventBus, ASSETS } from './services/db';
import { ActiveTab, User, Post, Story, Group, NotificationItem, SearchCategory, CallMode } from './types';
import { Header } from './components/Header';
import { SidebarLeft } from './components/SidebarLeft';
import { SidebarRight } from './components/SidebarRight';
import { PostCard } from './components/PostCard';
import { CreatePostModal } from './components/CreatePostModal';
import { CreateStoryModal } from './components/CreateStoryModal';
import { MessengerDock } from './components/MessengerDock';
import { NotificationsPopover } from './components/NotificationsPopover';
import { UserProfileModal } from './components/UserProfileModal';
import { AuthModal } from './components/AuthModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { LoginPage } from './components/LoginPage';
import { CreateOptionsModal, CreateOptionType } from './components/CreateOptionsModal';
import { CreateNoteModal } from './components/CreateNoteModal';
import { LiveBroadcastModal } from './components/LiveBroadcastModal';
import { VideoUploadModal } from './components/VideoUploadModal';
import { CallModal, CallSignalIncoming } from './components/CallModal';
import { StarsModal } from './components/StarsModal';
import { PWAInstallModal } from './components/PWAInstallPrompt';
import { SectionRouter } from './components/SectionRouter';
import {
  getSectionDocumentTitle,
  isStandaloneSection,
  shouldShowBottomNav,
} from './config/sectionsConfig';
import { useGlobalBanglaDOMSync } from './services/uiBanglaLocalizer';
import { precacheFeedPostsAndVideos } from './services/offlineMediaCache';
import { initMessengerAlertSystem } from './utils/messengerAlertSound';

const ROUTE_STORAGE_KEY = 'juktora_route_state_v2';

const VALID_ACTIVE_TABS = new Set<ActiveTab>([
  'feed',
  'friends',
  'video_long',
  'small_video',
  'marketplace',
  'groups',
  'gaming',
  'pages',
  'events',
  'saved',
  'memories',
  'notifications',
  'menu',
  'profile',
  'messages',
  'search',
  'settings',
  'jobs',
  'news',
  'wallet',
  'live_studio',
  'live_tv',
  'mail',
  'admin',
]);

const VALID_SEARCH_CATEGORIES = new Set<SearchCategory>([
  'all',
  'posts',
  'people',
  'pages',
  'groups',
]);

interface PersistedRouteState {
  activeTab: ActiveTab;
  selectedGroupId: string | null;
  selectedProfileUserId: string | null;
  selectedPageId: string | null;
  messengerTargetUserId?: string;
  activeChatUserIds: string[];
  searchState: { query: string; category: SearchCategory };
  isAdminPanelOpen: boolean;
}

function readInitialRouteState(): PersistedRouteState {
  const fallback: PersistedRouteState = {
    activeTab: 'feed',
    selectedGroupId: null,
    selectedProfileUserId: null,
    selectedPageId: null,
    messengerTargetUserId: undefined,
    activeChatUserIds: [],
    searchState: { query: '', category: 'all' },
    isAdminPanelOpen: false,
  };
  if (typeof window === 'undefined') return fallback;

  let saved: Partial<PersistedRouteState> = {};
  try {
    const raw = sessionStorage.getItem(ROUTE_STORAGE_KEY);
    if (raw) {
      saved = JSON.parse(raw) || {};
    }
  } catch {}

  const params = new URLSearchParams(window.location.search);
  const cleanPath = window.location.pathname.replace(/\/+$/, '');
  const isAdminUrl =
    cleanPath === '/admin' ||
    window.location.hash === '#admin' ||
    params.get('admin') === 'true';

  const hasExplicitUrlRoute =
    isAdminUrl ||
    params.has('tab') ||
    params.has('group') ||
    params.has('profile') ||
    params.has('page') ||
    params.has('chat') ||
    params.has('openChat') ||
    params.has('openBubble') ||
    params.has('q');

  const rawTab = params.get('tab') || (!hasExplicitUrlRoute ? saved.activeTab : undefined);
  const activeTab: ActiveTab =
    rawTab && VALID_ACTIVE_TABS.has(rawTab as ActiveTab)
      ? (rawTab as ActiveTab)
      : params.has('q')
      ? 'search'
      : params.has('chat')
      ? 'messages'
      : params.has('group')
      ? 'groups'
      : 'feed';

  const selectedGroupId =
    params.get('group') || (!hasExplicitUrlRoute ? saved.selectedGroupId || null : null);
  const selectedPageId =
    params.get('page') || (!hasExplicitUrlRoute ? saved.selectedPageId || null : null);
  const selectedProfileUserId = selectedPageId
    ? null
    : params.get('profile') || (!hasExplicitUrlRoute ? saved.selectedProfileUserId || null : null);

  const messengerTargetUserId =
    params.get('chat') ||
    (!hasExplicitUrlRoute && saved.messengerTargetUserId ? saved.messengerTargetUserId : undefined);

  const savedChats = Array.isArray(saved.activeChatUserIds)
    ? saved.activeChatUserIds.filter((id): id is string => typeof id === 'string' && Boolean(id))
    : [];
  const openChatParam = params.get('openBubble') || params.get('openChat');
  const activeChatUserIds = openChatParam
    ? savedChats.includes(openChatParam)
      ? savedChats
      : [...savedChats.slice(-2), openChatParam]
    : savedChats;

  const rawQuery = params.get('q') ?? (!hasExplicitUrlRoute ? saved.searchState?.query || '' : '');
  const rawCat =
    params.get('cat') || (!hasExplicitUrlRoute ? saved.searchState?.category : 'all') || 'all';
  const category: SearchCategory = VALID_SEARCH_CATEGORIES.has(rawCat as SearchCategory)
    ? (rawCat as SearchCategory)
    : 'all';

  const isAdminPanelOpen = isAdminUrl || (!hasExplicitUrlRoute && Boolean(saved.isAdminPanelOpen));

  return {
    activeTab,
    selectedGroupId,
    selectedProfileUserId,
    selectedPageId,
    messengerTargetUserId,
    activeChatUserIds,
    searchState: { query: rawQuery, category },
    isAdminPanelOpen,
  };
}

export default function App() {
  const initialRouteRef = useRef<PersistedRouteState | null>(null);
  if (!initialRouteRef.current) {
    initialRouteRef.current = readInitialRouteState();
  }
  const initialRoute = initialRouteRef.current;

  const [currentUser, setCurrentUser] = useState<User | null>(db.getCurrentUser());
  const [allUsers, setAllUsers] = useState<User[]>(db.getAllUsers());
  const [posts, setPosts] = useState<Post[]>(db.getPosts());
  const [stories, setStories] = useState<Story[]>(db.getStories());
  const [groups, setGroups] = useState<Group[]>(db.getGroups());
  const [notifications, setNotifications] = useState<NotificationItem[]>(db.getNotifications());
  const [isDarkMode, setIsDarkMode] = useState(db.isDarkMode());
  const [currentLang, setCurrentLang] = useState(db.getLanguage());

  const [activeTab, setActiveTabState] = useState<ActiveTab>(initialRoute.activeTab);
  const [activeChatUserIds, setActiveChatUserIds] = useState<string[]>(
    initialRoute.activeChatUserIds
  );
  const [selectedGroupId, setSelectedGroupIdState] = useState<string | null>(
    initialRoute.selectedGroupId
  );
  const [selectedProfileUserId, setSelectedProfileUserId] = useState<string | null>(
    initialRoute.selectedProfileUserId
  );
  const [selectedPageId, setSelectedPageId] = useState<string | null>(initialRoute.selectedPageId);
  const [searchState, setSearchState] = useState<{ query: string; category: SearchCategory }>(
    initialRoute.searchState
  );

  // Arm loud Messenger notification audio & idle Screen WakeLock on app boot
  useEffect(() => {
    initMessengerAlertSystem();
  }, []);

  // Step-by-Step Navigation History Stacks
  const tabHistoryRef = useRef<ActiveTab[]>([]);
  const profileHistoryRef = useRef<Array<{ userId: string | null; pageId: string | null }>>([]);
  const handlingPopRef = useRef<boolean>(false);

  const pushBrowserStep = () => {
    if (typeof window === 'undefined' || handlingPopRef.current) return;
    try {
      window.history.pushState({ juktoraStep: Date.now() }, '');
    } catch {}
  };

  const setActiveTab = (nextTab: ActiveTab) => {
    setActiveTabState((prevTab) => {
      if (prevTab !== nextTab && !handlingPopRef.current) {
        tabHistoryRef.current = [...tabHistoryRef.current.slice(-24), prevTab];
        pushBrowserStep();
      }
      return nextTab;
    });
  };

  const setSelectedGroupId = (nextGroupId: string | null) => {
    setSelectedGroupIdState((prevGroupId) => {
      if (!prevGroupId && nextGroupId && !handlingPopRef.current) {
        pushBrowserStep();
      }
      return nextGroupId;
    });
  };

  const handleOpenUserProfile = (uid: string) => {
    if (selectedProfileUserId === uid && !selectedPageId) return;
    if (!handlingPopRef.current) {
      if (selectedProfileUserId || selectedPageId) {
        profileHistoryRef.current = [
          ...profileHistoryRef.current.slice(-12),
          { userId: selectedProfileUserId, pageId: selectedPageId },
        ];
      }
      pushBrowserStep();
    }
    setSelectedPageId(null);
    setSelectedProfileUserId(uid);
  };

  const handleOpenPageProfile = (pid: string) => {
    if (selectedPageId === pid && !selectedProfileUserId) return;
    if (!handlingPopRef.current) {
      if (selectedProfileUserId || selectedPageId) {
        profileHistoryRef.current = [
          ...profileHistoryRef.current.slice(-12),
          { userId: selectedProfileUserId, pageId: selectedPageId },
        ];
      }
      pushBrowserStep();
    }
    setSelectedProfileUserId(null);
    setSelectedPageId(pid);
  };

  const handleSubmitSearch = (query: string, category: SearchCategory = 'all') => {
    setSearchState({ query, category });
    profileHistoryRef.current = [];
    setSelectedProfileUserId(null);
    setSelectedPageId(null);
    setActiveTab('search');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Modals & Popovers
  const [isCreateOptionsOpen, setIsCreateOptionsOpen] = useState(false);
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [createPostMode, setCreatePostMode] = useState<'text' | 'photo' | 'video'>('text');
  const [pendingPostFile, setPendingPostFile] = useState<File | null>(null);
  const [createPostGroupId, setCreatePostGroupId] = useState<string | undefined>(undefined);
  const [isCreateStoryOpen, setIsCreateStoryOpen] = useState(false);
  const [isCreateNoteOpen, setIsCreateNoteOpen] = useState(false);
  const [isLiveBroadcastOpen, setIsLiveBroadcastOpen] = useState(false);
  const [autoOpenCreateEvent, setAutoOpenCreateEvent] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState<boolean>(initialRoute.isAdminPanelOpen);
  const handleOpenSettingsPage = () => {
    setIsNotificationsOpen(false);
    profileHistoryRef.current = [];
    setSelectedProfileUserId(null);
    setSelectedPageId(null);
    setActiveTab('settings');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [videoUploadModalState, setVideoUploadModalState] = useState<{
    isOpen: boolean;
    initialType: 'small_video' | 'video_long';
    initialFile?: File | null;
  }>({ isOpen: false, initialType: 'small_video', initialFile: null });

  const feedPhotoInputRef = useRef<HTMLInputElement>(null);
  const directVideoGalleryInputRef = useRef<HTMLInputElement>(null);
  const [messengerTargetUserId, setMessengerTargetUserId] = useState<string | undefined>(
    initialRoute.messengerTargetUserId
  );
  const [globalCallTarget, setGlobalCallTarget] = useState<{
    contact: User;
    isVideo: boolean;
    participants?: User[];
    groupTitle?: string;
    groupConvId?: string;
    presetCallId?: string;
    presetMeetCode?: string;
    joinExistingMeet?: boolean;
    callMode?: CallMode;
  } | null>(null);
  const [incomingCallOffer, setIncomingCallOffer] = useState<{
    contact: User;
    isVideo: boolean;
    signal: CallSignalIncoming;
  } | null>(null);
  const [autoAcceptIncomingCall, setAutoAcceptIncomingCall] = useState(false);
  const seenCallIdsRef = useRef<Set<string>>(new Set());
  const lastIncomingPollTsRef = useRef<number>(Date.now() - 4000);
  const [isGlobalStarsOpen, setIsGlobalStarsOpen] = useState(false);
  const [focusedNotificationPost, setFocusedNotificationPost] = useState<{
    postId: string;
    openComments: boolean;
    highlightCommentId?: string;
    autoFocusComment?: boolean;
  } | null>(null);

  // Fast App Reload + Visible Spinner + Pull-to-Refresh State
  const [isAppReloading, setIsAppReloading] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const isReloadRunningRef = useRef(false);
  const initialBootReloadRef = useRef(false);
  const pullTouchRef = useRef<{ startY: number; startX: number; tracking: boolean }>({
    startY: 0,
    startX: 0,
    tracking: false,
  });

  const handleStartCall = (
    contact: User,
    isVideo: boolean,
    participants?: User[],
    groupTitle?: string,
    meetOptions?: {
      groupConvId?: string;
      presetCallId?: string;
      presetMeetCode?: string;
      joinExistingMeet?: boolean;
      callMode?: CallMode;
    }
  ) => {
    pushBrowserStep();
    const resolvedCallMode: CallMode =
      meetOptions?.callMode ||
      (meetOptions?.groupConvId || (participants && participants.length > 0)
        ? 'messenger_group'
        : meetOptions?.presetMeetCode
        ? 'juktora_meet'
        : 'messenger_1on1');
    setGlobalCallTarget({
      contact,
      isVideo,
      participants,
      groupTitle,
      ...meetOptions,
      callMode: resolvedCallMode,
    });
  };

  const closeServiceWorkerCallNotification = useCallback((callId?: string, callerId?: string) => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const msg = {
      type: 'CLOSE_CALL_NOTIFICATION',
      callId: callId || '',
      callerId: callerId || '',
    };
    try {
      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage(msg);
      } else {
        void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage(msg)).catch(() => {});
      }
    } catch {}
  }, []);

  const showServiceWorkerCallNotification = useCallback(
    (caller: User, isVideo: boolean, callId: string) => {
      if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
      if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') return;
      const msg = {
        type: 'SHOW_CALL_NOTIFICATION',
        callerName: caller.name,
        callerId: caller.id,
        callId,
        isVideo,
        avatar: caller.avatar || '/pwa-192x192.png',
      };
      try {
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage(msg);
        } else {
          void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage(msg)).catch(() => {});
        }
      } catch {}
    },
    []
  );

  const handleDeclineGlobalIncomingCall = useCallback(() => {
    if (incomingCallOffer && currentUser) {
      void db.relayCallSignalRealtime({
        callId: incomingCallOffer.signal.callId,
        fromUserId: currentUser.id,
        fromName: currentUser.name,
        fromAvatar: currentUser.avatar,
        toUserId: incomingCallOffer.contact.id,
        callType: incomingCallOffer.isVideo ? 'video' : 'audio',
        signalType: 'busy',
        payload: {},
      });
      closeServiceWorkerCallNotification(
        incomingCallOffer.signal.callId,
        incomingCallOffer.contact.id
      );
    }
    setAutoAcceptIncomingCall(false);
    setIncomingCallOffer(null);
  }, [incomingCallOffer, currentUser, closeServiceWorkerCallNotification]);

  useGlobalBanglaDOMSync(currentLang);

  const refreshFromDB = useCallback(() => {
    setCurrentUser(db.getCurrentUser());
    setAllUsers(db.getAllUsers());
    setPosts(db.getPosts());
    setStories(db.getStories());
    setGroups(db.getGroups());
    setNotifications(db.getNotifications());
    setIsDarkMode(db.isDarkMode());
    setCurrentLang(db.getLanguage());
  }, []);

  const triggerFastAppReload = useCallback(async () => {
    if (isReloadRunningRef.current) return;
    isReloadRunningRef.current = true;
    setIsAppReloading(true);
    try {
      await db.fastReloadApp();
      refreshFromDB();
    } finally {
      setIsAppReloading(false);
      isReloadRunningRef.current = false;
    }
  }, [refreshFromDB]);

  useEffect(() => {
    refreshFromDB();
    const unsub = dbEventBus.subscribe(refreshFromDB);
    return () => unsub();
  }, [refreshFromDB]);

  // Show fast reload spinner briefly on initial page reload / app open while hydrating latest live state
  useEffect(() => {
    if (!currentUser?.id || initialBootReloadRef.current) return;
    initialBootReloadRef.current = true;
    void triggerFastAppReload();
  }, [currentUser?.id, triggerFastAppReload]);

  // Update browser document title & reset scroll cleanly when entering standalone web portals
  useEffect(() => {
    document.title = getSectionDocumentTitle(activeTab);
    if (isStandaloneSection(activeTab)) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeTab]);

  // Listen to /admin, #admin hash, ?admin=true, ?profile=<id>, ?page=<id> deep-links in the URL
  useEffect(() => {
    const checkRoutes = () => {
      const params = new URLSearchParams(window.location.search);
      const cleanPath = window.location.pathname.replace(/\/+$/, '');
      if (
        cleanPath === '/admin' ||
        window.location.hash === '#admin' ||
        params.get('admin') === 'true'
      ) {
        setIsAdminPanelOpen(true);
      }
      const profileParam = params.get('profile');
      const pageParam = params.get('page');
      const openBubbleParam = params.get('openBubble') || params.get('openChat');
      const incomingCallParam = params.get('incomingCall');
      if (openBubbleParam) {
        if (window.innerWidth >= 1024) {
          setMessengerTargetUserId(openBubbleParam);
          setActiveTabState('messages');
        } else {
          setActiveTabState('feed');
          setActiveChatUserIds((prev) => [
            openBubbleParam,
            ...prev.filter((id) => id !== openBubbleParam),
          ].slice(0, 4));
          window.setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent('juktora:open-chat-head', {
                detail: { senderId: openBubbleParam },
              })
            );
          }, 120);
        }
        params.delete('openBubble');
        params.delete('openChat');
        if (incomingCallParam) params.delete('incomingCall');
        const cleaned = params.toString() ? `?${params.toString()}` : '';
        history.replaceState(
          window.history.state,
          '',
          window.location.pathname + cleaned + window.location.hash
        );
      }
      if (pageParam) {
        setSelectedProfileUserId(null);
        setSelectedPageId(pageParam);
        if (!db.getPage(pageParam)) {
          void db.syncFromServer(true);
        }
      } else if (profileParam) {
        setSelectedPageId(null);
        setSelectedProfileUserId(profileParam);
        if (!db.getUser(profileParam)) {
          void db.syncUsersNow(true);
        }
      }
    };
    checkRoutes();
    window.addEventListener('hashchange', checkRoutes);
    return () => {
      window.removeEventListener('hashchange', checkRoutes);
    };
  }, []);

  // Join Juktora Meet via shared ?meet=xxx-xxxx-xxx link once user is signed in
  useEffect(() => {
    if (!currentUser) return;
    const params = new URLSearchParams(window.location.search);
    const meetParam = params.get('meet')?.trim();
    if (!meetParam) return;
    params.delete('meet');
    const cleaned = params.toString() ? `?${params.toString()}` : '';
    try {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + cleaned + window.location.hash
      );
    } catch {}
    let cancelled = false;
    void fetch(`/api/meets/lookup/${encodeURIComponent(meetParam)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const meet = data?.ok ? data.meet : null;
        const hostUser =
          (meet?.hostId && (db.getUser(meet.hostId) || allUsers.find((u) => u.id === meet.hostId))) ||
          currentUser;
        setGlobalCallTarget({
          contact: hostUser,
          isVideo: meet ? Boolean(meet.isVideo ?? true) : true,
          groupTitle: meet?.title || `Juktora Meet (${meetParam})`,
          groupConvId: meet?.groupConvId,
          presetCallId: meet?.callId || `meet_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          presetMeetCode: meet?.meetCode || meetParam,
          joinExistingMeet: true,
          callMode: meet?.callMode || 'juktora_meet',
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id]);

  // Continuously persist current page/tab/sub-view to both URL and sessionStorage so F5 / Refresh stays on the exact page
  useEffect(() => {
    if (!currentUser) return;
    const routePayload: PersistedRouteState = {
      activeTab,
      selectedGroupId,
      selectedProfileUserId,
      selectedPageId,
      messengerTargetUserId,
      activeChatUserIds,
      searchState,
      isAdminPanelOpen,
    };
    try {
      sessionStorage.setItem(ROUTE_STORAGE_KEY, JSON.stringify(routePayload));
    } catch {}

    try {
      const params = new URLSearchParams();
      if (activeTab && activeTab !== 'feed') {
        params.set('tab', activeTab);
      }
      if (selectedGroupId) {
        params.set('group', selectedGroupId);
      }
      if (selectedPageId) {
        params.set('page', selectedPageId);
      } else if (selectedProfileUserId) {
        params.set('profile', selectedProfileUserId);
      }
      if (activeTab === 'messages' && messengerTargetUserId) {
        params.set('chat', messengerTargetUserId);
      }
      if (activeTab === 'search' && searchState.query.trim()) {
        params.set('q', searchState.query.trim());
        if (searchState.category !== 'all') {
          params.set('cat', searchState.category);
        }
      }
      if (isAdminPanelOpen) {
        params.set('admin', 'true');
      }
      const qs = params.toString();
      const basePath =
        isAdminPanelOpen && window.location.pathname.replace(/\/+$/, '') === '/admin'
          ? '/admin'
          : '/';
      const nextUrl = `${basePath}${qs ? `?${qs}` : ''}`;
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== nextUrl) {
        window.history.replaceState(window.history.state, '', nextUrl);
      }
    } catch {}
  }, [
    currentUser?.id,
    activeTab,
    selectedGroupId,
    selectedProfileUserId,
    selectedPageId,
    messengerTargetUserId,
    activeChatUserIds,
    searchState,
    isAdminPanelOpen,
  ]);

  const handleCloseAdminPanel = () => {
    setIsAdminPanelOpen(false);
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === 'true') {
      params.delete('admin');
    }
    const nextSearch = params.toString() ? `?${params.toString()}` : '';
    const nextPath =
      window.location.pathname.replace(/\/+$/, '') === '/admin'
        ? '/'
        : window.location.pathname;
    if (window.location.hash === '#admin' || window.location.pathname.includes('/admin') || window.location.search.includes('admin=true')) {
      history.replaceState(window.history.state, '', nextPath + nextSearch);
    }
  };

  // Push browser history entry whenever a top-level modal opens or a child view pushes a sublayer
  const openModalCount =
    Number(isAdminPanelOpen) +
    Number(Boolean(globalCallTarget)) +
    Number(Boolean(incomingCallOffer)) +
    Number(isGlobalStarsOpen) +
    Number(videoUploadModalState.isOpen) +
    Number(isCreateStoryOpen) +
    Number(isCreatePostOpen) +
    Number(isCreateNoteOpen) +
    Number(isLiveBroadcastOpen) +
    Number(isCreateOptionsOpen) +
    Number(isAuthModalOpen) +
    Number(Boolean(focusedNotificationPost)) +
    Number(isNotificationsOpen);
  const prevModalCountRef = useRef<number>(0);

  useEffect(() => {
    if (openModalCount > prevModalCountRef.current && !handlingPopRef.current) {
      pushBrowserStep();
    }
    prevModalCountRef.current = openModalCount;
  }, [openModalCount]);

  useEffect(() => {
    if (!currentUser) return;
    // Arm base sentinel state so pressing Back inside Juktora steps cleanly instead of exiting
    try {
      if (!window.history.state?.juktoraBase) {
        window.history.replaceState({ ...(window.history.state || {}), juktoraBase: true }, '');
        window.history.pushState({ juktoraStep: 'root' }, '');
      }
    } catch {}

    const onPushSublayer = () => {
      pushBrowserStep();
    };
    window.addEventListener('juktora:push-sublayer', onPushSublayer);
    return () => window.removeEventListener('juktora:push-sublayer', onPushSublayer);
  }, [currentUser?.id]);

  // Step-by-Step Back Navigation Handler (closes strictly ONE layer/modal/screen per Back press)
  useEffect(() => {
    const onPopState = () => {
      handlingPopRef.current = true;
      try {
        // 1. Close topmost active modal/popover one at a time
        if (isAdminPanelOpen) {
          handleCloseAdminPanel();
          return;
        }
        if (incomingCallOffer) {
          setIncomingCallOffer(null);
          return;
        }
        if (globalCallTarget) {
          setGlobalCallTarget(null);
          return;
        }
        if (isGlobalStarsOpen) {
          setIsGlobalStarsOpen(false);
          return;
        }
        if (videoUploadModalState.isOpen) {
          setVideoUploadModalState((prev) => ({ ...prev, isOpen: false, initialFile: null }));
          return;
        }
        if (isCreateStoryOpen) {
          setIsCreateStoryOpen(false);
          return;
        }
        if (isCreatePostOpen) {
          setIsCreatePostOpen(false);
          setPendingPostFile(null);
          return;
        }
        if (isCreateNoteOpen) {
          setIsCreateNoteOpen(false);
          return;
        }
        if (isLiveBroadcastOpen) {
          setIsLiveBroadcastOpen(false);
          return;
        }
        if (isCreateOptionsOpen) {
          setIsCreateOptionsOpen(false);
          return;
        }
        if (isAuthModalOpen) {
          setIsAuthModalOpen(false);
          return;
        }
        if (focusedNotificationPost) {
          setFocusedNotificationPost(null);
          return;
        }
        if (isNotificationsOpen) {
          setIsNotificationsOpen(false);
          return;
        }

        // 2. Step back through User / Page Profile Modal stack
        if (selectedProfileUserId || selectedPageId) {
          const prevProfile = profileHistoryRef.current.pop();
          if (prevProfile && (prevProfile.userId || prevProfile.pageId)) {
            setSelectedProfileUserId(prevProfile.userId);
            setSelectedPageId(prevProfile.pageId);
          } else {
            setSelectedProfileUserId(null);
            setSelectedPageId(null);
          }
          return;
        }

        // 3. Let active child view close its internal sublayer first (e.g. Watch player -> Watch grid, Messenger chat -> list)
        const subEv = new CustomEvent('juktora:close-sublayer', { cancelable: true });
        const notHandledByChild = window.dispatchEvent(subEv);
        if (!notHandledByChild) {
          return;
        }

        // 4. Step back from Group feed to Groups directory
        if (selectedGroupId) {
          setSelectedGroupIdState(null);
          return;
        }

        // 5. Step back to previous Tab in history stack (or Home Feed)
        if (tabHistoryRef.current.length > 0) {
          const prevTab = tabHistoryRef.current.pop() || 'feed';
          setActiveTabState(prevTab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }

        if (activeTab !== 'feed') {
          setActiveTabState('feed');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }

        // Already at Home Feed root — keep sentinel armed so accidental Back doesn't exit site abruptly
        try {
          window.history.pushState({ juktoraStep: 'root' }, '');
        } catch {}
      } finally {
        window.setTimeout(() => {
          handlingPopRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [
    isAdminPanelOpen,
    incomingCallOffer,
    globalCallTarget,
    isGlobalStarsOpen,
    videoUploadModalState.isOpen,
    isCreateStoryOpen,
    isCreatePostOpen,
    isCreateNoteOpen,
    isLiveBroadcastOpen,
    isCreateOptionsOpen,
    isAuthModalOpen,
    focusedNotificationPost,
    isNotificationsOpen,
    selectedProfileUserId,
    selectedPageId,
    selectedGroupId,
    activeTab,
  ]);

  // Background Pre-Caching: Cache Feed videos & posts while Wi-Fi / Mobile Data is active so they play offline
  useEffect(() => {
    if (!currentUser || posts.length === 0) return;
    const timer = window.setTimeout(() => {
      void precacheFeedPostsAndVideos(posts);
    }, 1200);
    const onOnline = () => {
      void precacheFeedPostsAndVideos(posts);
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', onOnline);
    };
  }, [currentUser?.id, posts.length]);

  // Real-time WebSocket + Cloud Pulse + Fast Fallback Poll for Incoming WebRTC Audio / Video Calls
  useEffect(() => {
    if (!currentUser?.id) return;
    let active = true;

    const handleIncomingSignalPacket = (pkt: CallSignalIncoming) => {
      if (!pkt || !pkt.callId) return;
      if (pkt.createdAt > lastIncomingPollTsRef.current) {
        lastIncomingPollTsRef.current = pkt.createdAt;
      }

      if (pkt.signalType === 'hangup' || pkt.signalType === 'busy') {
        closeServiceWorkerCallNotification(pkt.callId, pkt.fromUserId);
        setIncomingCallOffer((prev) => {
          if (prev && prev.signal.callId === pkt.callId && prev.contact.id === pkt.fromUserId) {
            setAutoAcceptIncomingCall(false);
            return null;
          }
          return prev;
        });
        return;
      }

      if (pkt.signalType === 'offer' && db.isMessengerUserIgnored(pkt.fromUserId)) {
        if (!seenCallIdsRef.current.has(pkt.callId)) {
          seenCallIdsRef.current.add(pkt.callId);
          db.recordFilteredSpamCall(
            pkt.fromUserId,
            pkt.callId,
            pkt.callType === 'video' ? 'video' : 'audio'
          );
        }
        return;
      }

      if (
        pkt.signalType === 'offer' &&
        !pkt.isMeshJoin &&
        !seenCallIdsRef.current.has(pkt.callId) &&
        !globalCallTarget &&
        !incomingCallOffer
      ) {
        seenCallIdsRef.current.add(pkt.callId);
        const caller: User =
          db.getUser(pkt.fromUserId) || {
            id: pkt.fromUserId,
            name: pkt.fromName || 'Juktora Member',
            username: pkt.fromUserId,
            avatar: pkt.fromAvatar || '/pwa-192x192.png',
            coverPhoto: ASSETS.heroCover,
            bio: '',
            location: '',
            joinedDate: 'Joined recently',
            lastActive: 'Active now',
            friendIds: [],
            pendingIncomingRequestIds: [],
            pendingOutgoingRequestIds: [],
            isActive: true,
          };
        setAutoAcceptIncomingCall(false);
        setIncomingCallOffer({
          contact: caller,
          isVideo: pkt.callType === 'video',
          signal: pkt,
        });
        if (document.visibilityState === 'hidden' || !document.hasFocus()) {
          showServiceWorkerCallNotification(caller, pkt.callType === 'video', pkt.callId);
        }
      }
    };

    const onRealtimeCallSignal = (ev: Event) => {
      const detail = (ev as CustomEvent<CallSignalIncoming>).detail;
      if (detail) {
        handleIncomingSignalPacket(detail);
      }
    };
    window.addEventListener('juktora:incoming-call-signal', onRealtimeCallSignal);

    const onSwCallMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data) return;
      if (data.type === 'OPEN_CALL_FROM_NOTIFICATION') {
        setAutoAcceptIncomingCall(true);
      } else if (data.type === 'DECLINE_CALL_FROM_NOTIFICATION') {
        handleDeclineGlobalIncomingCall();
      }
    };
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwCallMessage);
    }

    const pollIncomingCalls = async () => {
      if (!active || !navigator.onLine) return;
      try {
        const res = await fetch(
          `/api/calls/poll/${encodeURIComponent(currentUser.id)}?since=${lastIncomingPollTsRef.current}`
        );
        if (!res.ok) return;
        const data = await res.json();
        const signals: CallSignalIncoming[] = Array.isArray(data?.signals) ? data.signals : [];
        for (const pkt of signals) {
          handleIncomingSignalPacket(pkt);
        }
      } catch {
        // Ignore transient network drop
      }
    };

    void pollIncomingCalls();
    const intervalId = window.setInterval(pollIncomingCalls, 1200);
    return () => {
      active = false;
      window.removeEventListener('juktora:incoming-call-signal', onRealtimeCallSignal);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwCallMessage);
      }
      window.clearInterval(intervalId);
    };
  }, [
    currentUser?.id,
    globalCallTarget,
    incomingCallOffer,
    closeServiceWorkerCallNotification,
    showServiceWorkerCallNotification,
    handleDeclineGlobalIncomingCall,
  ]);

  const handleOpenChat = (userId: string) => {
    if (db.isMessengerUserIgnored(userId)) {
      setMessengerTargetUserId(userId);
      setActiveTab('messages');
      return;
    }
    // Floating chat bubbles are ONLY on Mobile & Tablet (< 1024px); Desktop opens Messenger directly!
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setMessengerTargetUserId(userId);
      setActiveTab('messages');
      return;
    }
    setActiveChatUserIds((prev) => [userId, ...prev.filter((id) => id !== userId)].slice(0, 4));
  };

  const handleCloseChat = (userId: string) => {
    setActiveChatUserIds((prev) => prev.filter((id) => id !== userId));
  };

  useEffect(() => {
    const onMessengerIgnored = (ev: Event) => {
      const ignoredId = (ev as CustomEvent<{ userId?: string }>)?.detail?.userId;
      if (!ignoredId) return;
      setActiveChatUserIds((prev) => prev.filter((id) => id !== ignoredId));
      setIncomingCallOffer((prev) => (prev?.contact.id === ignoredId ? null : prev));
    };
    window.addEventListener('juktora:messenger-user-ignored', onMessengerIgnored);
    return () => window.removeEventListener('juktora:messenger-user-ignored', onMessengerIgnored);
  }, []);

  const handleOpenMessengerTab = (userId?: string) => {
    setMessengerTargetUserId(userId);
    setActiveTab('messages');
  };

  const handleOpenCreatePost = (
    groupId?: string,
    mode: 'text' | 'photo' | 'video' = 'text'
  ) => {
    setCreatePostGroupId(groupId);
    setCreatePostMode(mode);
    setIsCreatePostOpen(true);
  };

  const handleFeedPhotoPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCreatePostGroupId(undefined);
    setCreatePostMode('photo');
    setPendingPostFile(file);
    setIsCreatePostOpen(true);
  };

  const handleDirectVideoGalleryPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setVideoUploadModalState({
      isOpen: true,
      initialType: 'small_video',
      initialFile: file,
    });
  };

  const handleSelectCreateOption = (option: CreateOptionType) => {
    switch (option) {
      case 'post':
        handleOpenCreatePost(undefined, 'text');
        break;
      case 'story':
        setIsCreateStoryOpen(true);
        break;
      case 'video':
        if (directVideoGalleryInputRef.current) {
          directVideoGalleryInputRef.current.click();
        } else {
          setVideoUploadModalState({ isOpen: true, initialType: 'small_video', initialFile: null });
        }
        break;
      case 'live':
        setIsLiveBroadcastOpen(true);
        break;
      case 'note':
        setIsCreateNoteOpen(true);
        break;
      case 'event':
        setAutoOpenCreateEvent(true);
        setActiveTab('events');
        break;
    }
  };

  const handleViewGroup = (groupId: string) => {
    setSelectedGroupId(groupId);
    setActiveTab('groups');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToPostInView = (postId: string) => {
    setTimeout(() => {
      const postEl = document.getElementById(`post-${postId}`);
      if (postEl) {
        postEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 180);
  };

  const handleSelectNotification = (item: NotificationItem) => {
    setIsNotificationsOpen(false);

    // 1. Stars / Coin Wallet deep-link (e.g., Star gift without post, Star cashout, Coin top-up approval)
    if (item.targetView === 'stars' && !item.postId) {
      setSelectedProfileUserId(null);
      setSelectedPageId(null);
      setFocusedNotificationPost(null);
      setIsGlobalStarsOpen(true);
      return;
    }

    // 2. Event deep-link (e.g., Boosted event approval)
    if (item.targetView === 'event' || item.eventId) {
      setSelectedProfileUserId(null);
      setSelectedPageId(null);
      setFocusedNotificationPost(null);
      setActiveTab('events');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // 3. Page deep-link (e.g., Page monetization approval)
    if (item.targetView === 'page' && item.pageId) {
      setFocusedNotificationPost(null);
      handleOpenPageProfile(item.pageId);
      return;
    }

    // 4. Comment / Reply / Mention / Comment Like deep-link -> Open Post with Comments expanded & highlighted
    if (
      item.type === 'post_comment' ||
      item.targetView === 'comments' ||
      Boolean(item.commentId)
    ) {
      setSelectedProfileUserId(null);
      setSelectedPageId(null);
      const relatedPost = item.postId ? posts.find((p) => p.id === item.postId) : undefined;
      const groupIdToOpen = item.groupId || relatedPost?.groupId;
      if (groupIdToOpen) {
        setSelectedGroupId(groupIdToOpen);
        setActiveTab('groups');
      } else {
        setActiveTab('feed');
      }
      if (item.postId && relatedPost) {
        setFocusedNotificationPost({
          postId: item.postId,
          openComments: true,
          highlightCommentId: item.commentId,
          autoFocusComment: !item.commentId,
        });
        scrollToPostInView(item.postId);
      }
      return;
    }

    // 5. Group deep-link (group_invite, group_post, member joined group)
    if (
      item.type === 'group_invite' ||
      item.type === 'group_post' ||
      item.targetView === 'group' ||
      (item.groupId && !item.postId)
    ) {
      setSelectedProfileUserId(null);
      setSelectedPageId(null);
      if (item.groupId) {
        handleViewGroup(item.groupId);
      } else {
        setActiveTab('groups');
      }
      if (item.postId && posts.some((p) => p.id === item.postId)) {
        setFocusedNotificationPost({
          postId: item.postId,
          openComments: false,
        });
        scrollToPostInView(item.postId);
      } else {
        setFocusedNotificationPost(null);
      }
      return;
    }

    // 6. Post deep-link (post_like, reaction, tagged in post, stars sent on post, boosted post)
    if (item.postId) {
      setSelectedProfileUserId(null);
      setSelectedPageId(null);
      const relatedPost = posts.find((p) => p.id === item.postId);
      if (relatedPost?.groupId) {
        setSelectedGroupId(relatedPost.groupId);
        setActiveTab('groups');
      } else {
        setActiveTab('feed');
      }
      if (relatedPost) {
        setFocusedNotificationPost({
          postId: item.postId,
          openComments: true,
        });
        scrollToPostInView(item.postId);
      }
      return;
    }

    // 7. Profile deep-link (friend_request, friend_accept, user_follow, verification badge)
    if (
      item.targetView === 'profile' ||
      item.type === 'friend_request' ||
      item.type === 'friend_accept' ||
      item.type === 'user_follow'
    ) {
      setFocusedNotificationPost(null);
      const targetUid =
        item.type === 'payment_approved' || item.type === 'payment_rejected'
          ? currentUser?.id
          : item.senderId;
      if (targetUid) {
        handleOpenUserProfile(targetUid);
      } else {
        setActiveTab('friends');
      }
      return;
    }
  };

  // Strict Home Page is Login Page when not logged in
  if (!currentUser || !db.isLoggedIn()) {
    return (
      <div className={isDarkMode ? 'dark' : ''}>
        <LoginPage
          onLoginSuccess={refreshFromDB}
        />
        <PWAInstallModal />
        <AdminPanelModal
          currentUser={currentUser}
          allUsers={allUsers}
          posts={posts}
          isOpen={isAdminPanelOpen}
          onClose={handleCloseAdminPanel}
        />
      </div>
    );
  }

  const savedPosts = posts.filter((p) => p.isSaved);

  const canStartPullToRefresh = (target: EventTarget | null) => {
    if (
      isAppReloading ||
      openModalCount > 0 ||
      selectedProfileUserId ||
      selectedPageId ||
      activeTab === 'small_video'
    ) {
      return false;
    }
    if (typeof window !== 'undefined' && window.scrollY > 2) {
      return false;
    }
    let el = target as HTMLElement | null;
    while (el && el !== document.body && el !== document.documentElement) {
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
      if (el.scrollTop > 2) return false;
      el = el.parentElement;
    }
    return true;
  };

  const handleShellTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || !canStartPullToRefresh(e.target)) {
      pullTouchRef.current.tracking = false;
      return;
    }
    pullTouchRef.current = {
      startY: e.touches[0].clientY,
      startX: e.touches[0].clientX,
      tracking: true,
    };
  };

  const handleShellTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!pullTouchRef.current.tracking || e.touches.length !== 1) return;
    if (window.scrollY > 2) {
      pullTouchRef.current.tracking = false;
      if (pullDistance !== 0) setPullDistance(0);
      return;
    }
    const dy = e.touches[0].clientY - pullTouchRef.current.startY;
    const dx = e.touches[0].clientX - pullTouchRef.current.startX;
    if (dy <= 6 || Math.abs(dx) > dy * 0.9) {
      if (pullDistance !== 0) setPullDistance(0);
      return;
    }
    const damped = Math.min(82, Math.round((dy - 6) * 0.48));
    setPullDistance(damped);
  };

  const handleShellTouchEnd = () => {
    if (!pullTouchRef.current.tracking) return;
    pullTouchRef.current.tracking = false;
    if (pullDistance >= 46) {
      setPullDistance(0);
      void triggerFastAppReload();
    } else if (pullDistance !== 0) {
      setPullDistance(0);
    }
  };

  const isStandalonePortal = isStandaloneSection(activeTab);
  const keepBottomNav = shouldShowBottomNav(activeTab);

  const exitStandalonePortal = () => {
    const prev =
      tabHistoryRef.current.length > 0
        ? tabHistoryRef.current[tabHistoryRef.current.length - 1]
        : null;
    if (prev && prev !== activeTab && !isStandaloneSection(prev)) {
      tabHistoryRef.current.pop();
      setActiveTabState(prev);
    } else {
      setActiveTab('feed');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div
      data-juktora-section="app-shell"
      onTouchStart={handleShellTouchStart}
      onTouchMove={handleShellTouchMove}
      onTouchEnd={handleShellTouchEnd}
      onTouchCancel={handleShellTouchEnd}
      className={`jk-app-shell ${
        isStandalonePortal
          ? 'pt-0 min-h-screen'
          : activeTab === 'small_video'
          ? 'pt-14 h-dvh overflow-hidden'
          : 'pt-14 min-h-screen'
      } bg-[#18191a] text-white flex flex-col font-sans transition-colors dark`}
    >
      {/* Header Bar & Bottom Navigation (Bottom menu stays visible in Live TV even when top bar is hidden) */}
      {(!isStandalonePortal || keepBottomNav) && (
        <Header
          activeTab={activeTab}
          bottomNavOnly={isStandalonePortal && keepBottomNav}
          setActiveTab={(tab) => {
            setIsNotificationsOpen(false);
            if (tab === 'feed' && activeTab === 'feed') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
              void triggerFastAppReload();
            }
            setActiveTab(tab);
            if (tab === 'groups') setSelectedGroupId(null);
          }}
          onOpenMessenger={handleOpenMessengerTab}
          onOpenNotifications={() => setIsNotificationsOpen(!isNotificationsOpen)}
          isNotificationsOpen={isNotificationsOpen}
          onOpenCreatePost={() => setIsCreateOptionsOpen(true)}
          onOpenCreateStory={() => setIsCreateStoryOpen(true)}
          onOpenLiveBroadcast={() => setIsLiveBroadcastOpen(true)}
          onViewProfile={handleOpenUserProfile}
          onViewPage={handleOpenPageProfile}
          onViewGroup={handleViewGroup}
          onSubmitSearch={handleSubmitSearch}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
          onOpenSettings={handleOpenSettingsPage}
          onReloadApp={triggerFastAppReload}
          isReloadingApp={isAppReloading}
        />
      )}

      {/* Notifications Popover Dropdown */}
      {(!isStandalonePortal || keepBottomNav) && isNotificationsOpen && (
        <NotificationsPopover
          currentUser={currentUser}
          allUsers={allUsers}
          notifications={notifications}
          onClose={() => setIsNotificationsOpen(false)}
          onSelectNotification={handleSelectNotification}
          onViewProfile={(uid) => {
            handleOpenUserProfile(uid);
            setIsNotificationsOpen(false);
          }}
        />
      )}

      {/* Main Layout Area: Responsive 3-Column on Desktop, 2-Column on Tablet, Clean Stack on Mobile */}
      <div
        data-juktora-section="main-layout"
        className={`jk-main-layout flex-1 flex justify-between w-full ${
          isStandalonePortal ? 'max-w-full' : 'max-w-[1920px] mx-auto'
        } ${activeTab === 'small_video' ? 'min-h-0 overflow-hidden' : ''}`}
      >
        {/* Left Sidebar (Desktop Only) */}
        {activeTab !== 'messages' && !isStandalonePortal && (
          <SidebarLeft
            currentUser={currentUser}
            activeTab={activeTab}
            setActiveTab={(tab) => {
              setActiveTab(tab);
              if (tab === 'groups') setSelectedGroupId(null);
            }}
            onViewProfile={(uid) => handleOpenUserProfile(uid)}
            onViewGroup={handleViewGroup}
            onOpenSettings={handleOpenSettingsPage}
            onOpenStarsModal={() => setActiveTab('wallet')}
            onOpenJobs={() => setActiveTab('jobs')}
            onOpenNews={() => setActiveTab('news')}
            onOpenLiveTv={() => setActiveTab('live_tv')}
            onOpenMail={() => setActiveTab('mail')}
          />
        )}

        {/* Center Main Stage (Centralized inside SectionRouter.tsx) */}
        <main
          data-juktora-section="feed-main"
          className={`jk-feed-container flex-1 min-w-0 ${
            isStandalonePortal
              ? 'max-w-full w-full min-h-screen p-0'
              : activeTab === 'small_video'
              ? 'max-w-5xl mx-auto h-full min-h-0 overflow-hidden py-1.5 px-1.5 sm:px-3 pb-[58px] lg:pb-2 flex flex-col'
              : activeTab === 'feed'
              ? 'max-w-[590px] mx-auto py-3 px-2 sm:px-3 pb-20 lg:pb-6'
              : activeTab === 'messages'
              ? 'max-w-full p-0 pb-14 lg:pb-0'
              : 'max-w-5xl mx-auto py-3 px-2 sm:px-4 pb-20 lg:pb-6'
          }`}
        >
          <SectionRouter
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            exitStandalonePortal={exitStandalonePortal}
            currentUser={currentUser}
            allUsers={allUsers}
            groups={groups}
            posts={posts}
            stories={stories}
            savedPosts={savedPosts}
            currentLang={currentLang}
            selectedGroupId={selectedGroupId}
            setSelectedGroupId={setSelectedGroupId}
            messengerTargetUserId={messengerTargetUserId}
            incomingCallOffer={incomingCallOffer}
            setAutoAcceptIncomingCall={setAutoAcceptIncomingCall}
            handleDeclineGlobalIncomingCall={handleDeclineGlobalIncomingCall}
            searchState={searchState}
            autoOpenCreateEvent={autoOpenCreateEvent}
            setAutoOpenCreateEvent={setAutoOpenCreateEvent}
            focusedNotificationPost={focusedNotificationPost}
            feedPhotoInputRef={feedPhotoInputRef}
            handleOpenUserProfile={handleOpenUserProfile}
            handleOpenPageProfile={handleOpenPageProfile}
            handleViewGroup={handleViewGroup}
            handleOpenChat={handleOpenChat}
            handleStartCall={handleStartCall}
            handleOpenCreatePost={handleOpenCreatePost}
            setIsCreatePostOpen={setIsCreatePostOpen}
            setIsCreateStoryOpen={setIsCreateStoryOpen}
            setIsLiveBroadcastOpen={setIsLiveBroadcastOpen}
            setIsAuthModalOpen={setIsAuthModalOpen}
            handleOpenSettingsPage={handleOpenSettingsPage}
          />
        </main>

        {/* Right Sidebar (Contacts & Sponsored - Desktop Only) */}
        {activeTab !== 'messages' && !isStandalonePortal && (
          <SidebarRight
            currentUser={currentUser}
            allUsers={allUsers}
            onOpenChat={handleOpenChat}
            onViewGroup={handleViewGroup}
          />
        )}
      </div>

      {/* Floating Messenger Chat Bubbles (Hidden inside standalone apps/portals) */}
      <MessengerDock
        currentUser={currentUser}
        allUsers={allUsers}
        activeChatUserIds={activeChatUserIds}
        onOpenChat={handleOpenChat}
        onCloseChat={handleCloseChat}
        onOpenFullMessenger={(targetId?: string) => {
          if (targetId) {
            setMessengerTargetUserId(targetId);
          }
          setActiveTab('messages');
        }}
        onStartCall={handleStartCall}
        hideVisuals={activeTab === 'messages' || isStandalonePortal || isAdminPanelOpen}
      />

      {/* Hidden Native Gallery Inputs for Direct 1-Tap Photo & Video Selection */}
      <input
        ref={feedPhotoInputRef}
        type="file"
        accept="image/*"
        onChange={handleFeedPhotoPicked}
        className="hidden"
      />
      <input
        ref={directVideoGalleryInputRef}
        type="file"
        accept="video/*"
        onChange={handleDirectVideoGalleryPicked}
        className="hidden"
      />

      {/* Create Options Menu Modal (+ Menu: Post, Story, Video, Live, Note, Event) */}
      <CreateOptionsModal
        isOpen={isCreateOptionsOpen}
        onClose={() => setIsCreateOptionsOpen(false)}
        onSelectOption={handleSelectCreateOption}
      />

      {/* Live Video Broadcast Modal (Real Camera & Mic Streaming) */}
      <LiveBroadcastModal
        currentUser={currentUser}
        isOpen={isLiveBroadcastOpen}
        onClose={() => setIsLiveBroadcastOpen(false)}
      />

      {/* Create 24h Note Modal */}
      <CreateNoteModal
        currentUser={currentUser}
        isOpen={isCreateNoteOpen}
        onClose={() => setIsCreateNoteOpen(false)}
      />

      {/* Create Post Modal */}
      <CreatePostModal
        currentUser={currentUser}
        isOpen={isCreatePostOpen}
        onClose={() => {
          setIsCreatePostOpen(false);
          setPendingPostFile(null);
        }}
        groupId={createPostGroupId}
        allGroups={groups}
        allUsers={allUsers}
        initialMode={createPostMode}
        initialFile={pendingPostFile}
        onConsumedInitialFile={() => setPendingPostFile(null)}
        onOpenLive={() => setIsLiveBroadcastOpen(true)}
        onOpenSmallVideo={() =>
          setVideoUploadModalState({ isOpen: true, initialType: 'small_video', initialFile: null })
        }
      />

      {/* Create Story Modal */}
      <CreateStoryModal
        currentUser={currentUser}
        isOpen={isCreateStoryOpen}
        onClose={() => setIsCreateStoryOpen(false)}
      />

      {/* Video Upload Modal (Auto Small Video / Long Video Matching by Duration & Size) */}
      <VideoUploadModal
        currentUser={currentUser}
        isOpen={videoUploadModalState.isOpen}
        initialType={videoUploadModalState.initialType}
        initialFile={videoUploadModalState.initialFile}
        onConsumedInitialFile={() =>
          setVideoUploadModalState((prev) => ({ ...prev, initialFile: null }))
        }
        onClose={() =>
          setVideoUploadModalState((prev) => ({ ...prev, isOpen: false, initialFile: null }))
        }
        onSuccess={(publishedFormat) => {
          refreshFromDB();
          if (selectedProfileUserId || selectedPageId) {
            // Stay right on the user's Profile / Page feed so they immediately see their permanent video post
            return;
          }
          if (activeTab === 'small_video' || activeTab === 'video_long') {
            setActiveTab(publishedFormat === 'reel' ? 'small_video' : 'video_long');
          } else {
            setActiveTab('feed');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
      />

      {/* Settings now opens inline inside <main> like MobileMenuView */}

      {/* Unified User Profile & Page Profile Modal */}
      {(selectedProfileUserId || selectedPageId) && (
        <UserProfileModal
          userId={selectedProfileUserId || undefined}
          pageId={selectedPageId || undefined}
          currentUser={currentUser}
          allUsers={allUsers}
          allGroups={groups}
          posts={posts}
          onClose={() => {
            profileHistoryRef.current = [];
            setSelectedProfileUserId(null);
            setSelectedPageId(null);
          }}
          onOpenChat={handleOpenChat}
          onOpenMessenger={() => handleOpenMessengerTab()}
          onViewProfile={handleOpenUserProfile}
          onViewPage={handleOpenPageProfile}
          onViewGroup={handleViewGroup}
          onStartCall={handleStartCall}
          onOpenStarsModal={() => setIsGlobalStarsOpen(true)}
          onOpenLiveBroadcast={() => setIsLiveBroadcastOpen(true)}
        />
      )}

      {/* Global Outgoing Audio / Video / Messenger Group / Juktora Meet Call Modal */}
      {globalCallTarget && (
        <CallModal
          currentUser={currentUser}
          contact={globalCallTarget.contact}
          isVideo={globalCallTarget.isVideo}
          callMode={globalCallTarget.callMode}
          allUsers={allUsers}
          initialParticipants={globalCallTarget.participants}
          groupTitle={globalCallTarget.groupTitle}
          groupConvId={globalCallTarget.groupConvId}
          presetCallId={globalCallTarget.presetCallId}
          presetMeetCode={globalCallTarget.presetMeetCode}
          joinExistingMeet={globalCallTarget.joinExistingMeet}
          onClose={() => setGlobalCallTarget(null)}
        />
      )}

      {/* Global Incoming Audio / Video / Group Call Modal */}
      {incomingCallOffer && !globalCallTarget && (
        <CallModal
          currentUser={currentUser}
          contact={incomingCallOffer.contact}
          isVideo={incomingCallOffer.isVideo}
          callMode={incomingCallOffer.signal.callMode}
          allUsers={allUsers}
          incomingSignal={incomingCallOffer.signal}
          autoAccept={autoAcceptIncomingCall}
          onClose={() => {
            closeServiceWorkerCallNotification(
              incomingCallOffer.signal.callId,
              incomingCallOffer.contact.id
            );
            setAutoAcceptIncomingCall(false);
            setIncomingCallOffer(null);
          }}
        />
      )}

      {/* Global Stars, Withdraw & Juktora Coin Wallet Modal */}
      {isGlobalStarsOpen && (
        <StarsModal
          currentUser={currentUser}
          initialTab="wallet"
          onClose={() => setIsGlobalStarsOpen(false)}
        />
      )}

      {/* Facebook-Style Focused Post & Comments Modal (from Notification Deep-Link) */}
      {focusedNotificationPost && (() => {
        const targetPost = posts.find((p) => p.id === focusedNotificationPost.postId);
        if (!targetPost) return null;
        const postAuthor = allUsers.find((u) => u.id === targetPost.authorId);
        const postGroup = targetPost.groupId
          ? groups.find((g) => g.id === targetPost.groupId)
          : undefined;
        return (
          <div
            onClick={() => setFocusedNotificationPost(null)}
            className="fixed inset-0 z-55 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-[#242526] rounded-2xl border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Facebook-style Modal Top Bar */}
              <div className="px-4 py-3 border-b border-slate-700/80 flex items-center justify-between bg-[#242526] sticky top-0 z-10">
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm sm:text-base text-white truncate">
                    {postGroup
                      ? `${postGroup.name} · ${postAuthor?.name || 'Member'}'s Post`
                      : `${postAuthor?.name || 'Member'}'s Post`}
                  </h3>
                  {postGroup && (
                    <button
                      type="button"
                      onClick={() => {
                        setFocusedNotificationPost(null);
                        handleViewGroup(postGroup.id);
                      }}
                      className="text-[11px] text-[#1877F2] hover:underline font-semibold cursor-pointer"
                    >
                      Open {postGroup.name} Group →
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setFocusedNotificationPost(null)}
                  className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Post + Expanded & Highlighted Comments */}
              <div className="overflow-y-auto p-2 sm:p-3">
                <PostCard
                  post={targetPost}
                  currentUser={currentUser}
                  allUsers={allUsers}
                  allGroups={groups}
                  onViewProfile={(uid) => {
                    setFocusedNotificationPost(null);
                    handleOpenUserProfile(uid);
                  }}
                  onViewPage={(pid) => {
                    setFocusedNotificationPost(null);
                    handleOpenPageProfile(pid);
                  }}
                  onViewGroup={(gid) => {
                    setFocusedNotificationPost(null);
                    handleViewGroup(gid);
                  }}
                  highlightPost
                  forceOpenComments={focusedNotificationPost.openComments}
                  highlightCommentId={focusedNotificationPost.highlightCommentId}
                  autoFocusComment={focusedNotificationPost.autoFocusComment}
                />
              </div>
            </div>
          </div>
        );
      })()}

      {/* Authentication / Account Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        allUsers={allUsers}
      />

      {/* Admin Portal Modal (Accessible via URL #admin or ?admin=true) */}
      <AdminPanelModal
        currentUser={currentUser}
        allUsers={allUsers}
        posts={posts}
        isOpen={isAdminPanelOpen}
        onClose={handleCloseAdminPanel}
      />
    </div>
  );
}
