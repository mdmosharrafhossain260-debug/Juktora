import {
  User,
  CustomFriendList,
  SafeAdminUser,
  AdminRoleType,
  AdminPermission,
  UserAccountStatus,
  Post,
  Comment,
  Group,
  Message,
  LiveLocationAttachment,
  ActiveGroupMeetInfo,
  MeetInviteAttachment,
  Conversation,
  NotificationItem,
  Story,
  ReactionType,
  Page,
  EventItem,
  VideoItem,
  MarketplaceItem,
  MarketplaceSearchItem,
  UserSettingsPrefs,
  GameLeaderboardEntry,
  MonetizationPackage,
  PaymentGatewayConfig,
  PaymentRequest,
  PaymentMethod,
  PaymentServiceType,
  ModerationReport,
  ReportTargetType,
  ReportStatus,
  ReportPriority,
  AccountAppeal,
  SystemAnnouncement,
  SupportTicket,
  AdminAuditLog,
  AdminLoginRecord,
  AdminSession,
  SecurityAlert,
  PayoutRecord,
  AdminSystemSettings,
  StarReceivedGift,
  StarWithdrawalRequest,
  CoinTransaction,
  WalletCurrencyType,
  ZipAttachmentMeta,
  JobPost,
  JobApplication,
  NewsArticle,
} from '../types';
import { Language } from './i18n';
import {
  encryptConversationText,
  sealLocalStorageJson,
  stripClientUserSecrets,
  unsealLocalStorageJson,
} from '../utils/securityVault';
import { cacheSingleMediaUrl, precacheFeedPostsAndVideos } from './offlineMediaCache';
import { assertSafeSingleFile, MediaSafetyError } from '../utils/mediaSafetyGuard';
import {
  authenticateCloudUserDirect,
  checkCloudUserDuplicateDirect,
  isBrowserCloudWriteQuotaExhausted,
  performFriendActionCloudDirect,
  publishRealtimeUserPulse,
  releaseUserLookupIndexBrowser,
  saveConversationAndMessagesCloudDirect,
  savePostToCloudDirect,
  saveUserToCloudDirect,
  subscribeToRealtimeUserPulse,
  syncBrowserWriteQuotaCooldown,
  syncDirectWithCloudFirestore,
} from './cloudVaultClient';

const SOLE_SUPER_ADMIN_EMAIL = 'itbloggerbd24@gmail.com';
const SOLE_SUPER_ADMIN_ID = 'user_1793188006019';

// Prohibited abuse, harassment, and 18+ adult keywords (English & Bengali)
const PROHIBITED_WORDS = [
  'porn', 'xxx', 'sex', 'nude', 'naked', 'adult18', '18+', 'bitch', 'asshole', 'fuck', 'shit',
  'bastard', 'choda', 'magi', 'khanki', 'harami', 'shala', 'kutta', 'gali', 'bokachoda', 'bal',
  'chudi', 'suorer bacha', 'gandu', 'randi', 'vagina', 'penis', 'boobs', 'chudo', 'khankir',
  'bessha', 'shonir'
];

export function checkContentModeration(text: string): { isClean: boolean; reason?: string } {
  if (!text) return { isClean: true };
  let activeWords = PROHIBITED_WORDS;
  try {
    const rawSettings = localStorage.getItem('juktora_admin_settings_v4');
    if (rawSettings) {
      const parsed: Partial<AdminSystemSettings> = JSON.parse(rawSettings);
      if (parsed.autoModerationEnabled === false) {
        return { isClean: true };
      }
      if (Array.isArray(parsed.prohibitedKeywords) && parsed.prohibitedKeywords.length > 0) {
        activeWords = parsed.prohibitedKeywords;
      }
    }
  } catch {}
  const lower = text.toLowerCase();
  for (const word of activeWords) {
    if (!word) continue;
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(lower) || (word.length >= 4 && lower.includes(word.toLowerCase()))) {
      return {
        isClean: false,
        reason: 'Community Standards Warning: Abusive words, swearing, or 18+ adult content are strictly prohibited on Juktora.',
      };
    }
  }
  return { isClean: true };
}

export const DEFAULT_ROLE_PERMISSIONS: Record<AdminRoleType, AdminPermission[]> = {
  super_admin: [
    'view_dashboard',
    'view_users',
    'manage_users',
    'verify_users',
    'ban_users',
    'view_content',
    'moderate_content',
    'manage_pages',
    'manage_groups',
    'manage_reports',
    'manage_communication',
    'manage_monetization',
    'approve_payments',
    'view_analytics',
    'export_data',
    'view_security',
    'manage_roles',
    'manage_settings',
  ],
  administrator: [
    'view_dashboard',
    'view_users',
    'manage_users',
    'verify_users',
    'ban_users',
    'view_content',
    'moderate_content',
    'manage_pages',
    'manage_groups',
    'manage_reports',
    'manage_communication',
    'manage_monetization',
    'approve_payments',
    'view_analytics',
    'export_data',
    'view_security',
    'manage_settings',
  ],
  user_support: [
    'view_dashboard',
    'view_users',
    'manage_users',
    'verify_users',
    'manage_reports',
    'manage_communication',
  ],
  content_moderator: [
    'view_dashboard',
    'view_users',
    'view_content',
    'moderate_content',
    'manage_reports',
  ],
  community_manager: [
    'view_dashboard',
    'view_users',
    'view_content',
    'manage_pages',
    'manage_groups',
    'manage_communication',
    'manage_reports',
  ],
  finance_manager: [
    'view_dashboard',
    'view_users',
    'manage_monetization',
    'approve_payments',
    'view_analytics',
    'export_data',
  ],
  analyst: ['view_dashboard', 'view_analytics', 'export_data'],
  read_only_auditor: ['view_dashboard', 'view_users', 'view_content', 'view_analytics', 'view_security'],
};

export const DEFAULT_ADMIN_SETTINGS: AdminSystemSettings = {
  siteName: 'Juktora',
  siteTagline: 'Connect with friends, communities, and creators worldwide.',
  supportEmail: 'support@juktora.com',
  logoText: 'Juktora',
  primaryBrandColor: '#1877F2',
  allowNewRegistrations: true,
  requireStrongPasswords: true,
  autoModerationEnabled: true,
  prohibitedKeywords: [...PROHIBITED_WORDS],
  inAppNotificationsEnabled: true,
  maxUploadSizeMb: 50,
  allowedMediaFormats: ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'webm'],
  enableStories: true,
  enableReels: true,
  enableGroups: true,
  enablePages: true,
  enableMarketplace: true,
  enableMonetization: true,
  enableLiveVideo: true,
  maintenanceMode: false,
  maintenanceMessage: 'Scheduled platform maintenance is currently in progress. Administrators retain full access.',
  defaultLanguage: 'English (US)',
  defaultTimezone: 'Asia/Dhaka (UTC+06:00)',
};

export const DEFAULT_MONETIZATION_PACKAGES: MonetizationPackage[] = [
  {
    id: 'pkg_starter',
    title: 'Star & Fan Subscriptions',
    price: 1500,
    description: 'Direct support from fans via badges, monthly subscriptions, and live stream stars.',
    features: ['Star gifting on videos & reels', 'Custom subscriber badges', 'Exclusive subscriber-only posts', 'Direct payout to bKash / Nagad'],
    forType: 'both',
  },
  {
    id: 'pkg_instream',
    title: 'In-Stream Video Ads Monetization',
    price: 2900,
    description: 'Earn revenue from automated pre-roll, mid-roll, and banner ads on long and short videos.',
    features: ['Automatic ad placement', 'High Bangladeshi & Global CPM', 'Real-time revenue analytics dashboard', 'Fast monthly payouts'],
    forType: 'both',
    isPopular: true,
  },
  {
    id: 'pkg_pro_suite',
    title: 'Pro Creator & Business Suite',
    price: 4900,
    description: 'All monetization streams unlocked with priority algorithm recommendation and blue badge.',
    features: ['In-Stream Ads + Subscriptions', 'Premium Blue Verification Badge', 'Bonus Creator Program eligibility', 'Dedicated VIP Account Manager'],
    forType: 'both',
  },
];

export const ASSETS = {
  heroCover: '/src/assets/images/hero_social_cover_1792320490262.jpg',
  travelStory: '/src/assets/images/story_sunset_travel_1792320490995.jpg',
  techGroupCover: '/src/assets/images/group_tech_bangla_1792320491996.jpg',
  campusPost: '/src/assets/images/post_photo_campus_1792320492091.jpg',
};

export interface StarPackageOption {
  id: string;
  stars: number;
  priceBdt: number;
  label: string;
  badge?: string;
  popular?: boolean;
}

export const STAR_PACKAGES: StarPackageOption[] = [
  { id: 'stars_100', stars: 100, priceBdt: 100, label: 'Starter Pack' },
  { id: 'stars_300', stars: 300, priceBdt: 280, label: 'Value Pack', badge: 'Save ৳20' },
  { id: 'stars_500', stars: 500, priceBdt: 450, label: 'Popular Pack', badge: 'Most Popular', popular: true },
  { id: 'stars_1000', stars: 1000, priceBdt: 850, label: 'Super Supporter', badge: 'Save ৳150' },
  { id: 'stars_2500', stars: 2500, priceBdt: 2000, label: 'VIP Creator Pack', badge: 'Best Value' },
  { id: 'stars_5000', stars: 5000, priceBdt: 3800, label: 'Mega Patron Pack', badge: 'Pro Gift' },
];

export const COINS_PER_USD = 1; // $1 = 1 Juktora Coin
export const USD_TO_BDT_RATE = 120; // $1 = 1 Coin = ৳120 BDT for local Send Money top-up
export const STARS_PER_COIN = 120; // 120 Stars (৳120) = 1 Juktora Coin ($1)

export interface DollarCoinPackageOption {
  id: string;
  usd: number;
  coins: number;
  baseBdt: number;
  label: string;
  badge?: string;
}

export const DOLLAR_COIN_PACKAGES: DollarCoinPackageOption[] = [
  { id: 'usd_1', usd: 1, coins: 1, baseBdt: 120, label: '$1 Starter' },
  { id: 'usd_2', usd: 2, coins: 2, baseBdt: 240, label: '$2 Basic' },
  { id: 'usd_5', usd: 5, coins: 5, baseBdt: 600, label: '$5 Popular', badge: 'Popular' },
  { id: 'usd_10', usd: 10, coins: 10, baseBdt: 1200, label: '$10 Creator', badge: '10 Coins' },
  { id: 'usd_25', usd: 25, coins: 25, baseBdt: 3000, label: '$25 Business', badge: 'Boost Ready' },
  { id: 'usd_50', usd: 50, coins: 50, baseBdt: 6000, label: '$50 Pro Vault', badge: '50 Coins' },
];

/**
 * Calculates mandatory Send Money charge: 20 BDT per 1,000 BDT (2%).
 * Automatically adds the charge and returns baseAmount, sendMoneyFee, and totalPayable.
 */
export function calculateSendMoneyBreakdown(baseAmount: number): {
  baseAmount: number;
  sendMoneyFee: number;
  totalPayable: number;
  ratePerThousand: number;
} {
  const cleanBase = Math.max(0, Math.round(Number(baseAmount) || 0));
  const sendMoneyFee = cleanBase > 0 ? Math.ceil((cleanBase * 20) / 1000) : 0;
  return {
    baseAmount: cleanBase,
    sendMoneyFee,
    totalPayable: cleanBase + sendMoneyFee,
    ratePerThousand: 20,
  };
}

export const DEFAULT_PAYMENT_CONFIG: PaymentGatewayConfig = {
  bkash: {
    number: '01883239867',
    type: 'Personal',
    instructions: 'Send Money to 01883239867 (bKash Personal) including mandatory ৳20 per ৳1,000 charge. After success, take a screenshot and submit it below for instant AI verification & approval.',
    isActive: true,
  },
  nagad: {
    number: '01883239867',
    type: 'Personal',
    instructions: 'Send Money to 01883239867 (Nagad Personal) including mandatory ৳20 per ৳1,000 charge. After success, take a screenshot and submit it below for instant AI verification & approval.',
    isActive: true,
  },
  rocket: {
    number: '01883239867',
    type: 'Personal',
    instructions: 'Send Money to 01883239867 (Rocket Personal) including mandatory ৳20 per ৳1,000 charge. After success, take a screenshot and submit it below for instant AI verification & approval.',
    isActive: true,
  },
  bankTransfer: {
    bankName: 'Islami Bank Bangladesh PLC',
    accountName: 'Juktora Social Network Services Ltd.',
    accountNumber: '20501234567890123',
    branch: 'Gulshan Corporate Branch, Dhaka',
    routingNumber: '125271892',
    instructions: 'Transfer to the bank account via BEFTN / NPSB / EFT and upload your successful transfer receipt screenshot for AI verification.',
    isActive: true,
  },
};

const STORAGE_KEYS = {
  CURRENT_USER_ID: 'juktora_current_user_id_v4',
  USERS: 'juktora_users_v4',
  POSTS: 'juktora_posts_v4',
  STORIES: 'juktora_stories_v4',
  GROUPS: 'juktora_groups_v4',
  PAGES: 'juktora_pages_v4',
  EVENTS: 'juktora_events_v4',
  MARKETPLACE: 'juktora_marketplace_v4',
  CONVERSATIONS: 'juktora_conversations_v4',
  MESSAGES: 'juktora_messages_v4',
  NOTIFICATIONS: 'juktora_notifications_v4',
  PAYMENT_CONFIG: 'juktora_payment_config_v4',
  PAYMENT_REQUESTS: 'juktora_payment_requests_v4',
  MEDIA_STARS: 'juktora_media_stars_v4',
  STAR_WITHDRAWALS: 'juktora_star_withdrawals_v4',
  COIN_TRANSACTIONS: 'juktora_coin_transactions_v4',
  LITE_MODE: 'juktora_lite_mode',
  DARK_MODE: 'juktora_dark_mode',
  LANGUAGE: 'juktora_language',
  ADMIN_REPORTS: 'juktora_admin_reports_v4',
  ADMIN_APPEALS: 'juktora_admin_appeals_v4',
  ADMIN_ANNOUNCEMENTS: 'juktora_admin_announcements_v4',
  ADMIN_SUPPORT: 'juktora_admin_support_v4',
  ADMIN_AUDIT_LOGS: 'juktora_admin_audit_logs_v4',
  ADMIN_LOGIN_HISTORY: 'juktora_admin_login_history_v4',
  ADMIN_SESSIONS: 'juktora_admin_sessions_v4',
  ADMIN_SECURITY_ALERTS: 'juktora_admin_security_alerts_v4',
  ADMIN_PAYOUTS: 'juktora_admin_payouts_v4',
  ADMIN_ROLE_PERMISSIONS: 'juktora_admin_role_permissions_v4',
  ADMIN_SETTINGS: 'juktora_admin_settings_v4',
  ADMIN_THEME: 'juktora_admin_theme_v4',
};

// No pre-seeded demo accounts or demo groups (real user accounts & groups only)
const INITIAL_USERS: User[] = [];
const INITIAL_GROUPS: Group[] = [];

const LEGACY_DEMO_USER_IDS = new Set([
  'user_admin_1',
  'user_1',
  'user_2',
  'user_3',
  'user_4',
  'user_5',
  'user_6',
]);
const LEGACY_DEMO_POST_IDS = new Set(['post_1', 'post_2', 'post_3', 'post_4']);
const LEGACY_DEMO_GROUP_IDS = new Set(['group_1', 'group_2']);

// Long Videos (> 5 minutes - Real user uploads only; zero demo videos)
export const LONG_VIDEOS: VideoItem[] = [];

// Small Videos (< 5 minutes - Real user uploads only; zero demo videos)
export const SMALL_VIDEOS: VideoItem[] = [];

// Initial Posts (Empty — no demo posts; real user posts only)
const INITIAL_POSTS: Post[] = [];

type EventCallback = () => void;
class EventBus {
  private listeners: Set<EventCallback> = new Set();
  private isNotifying = false;
  private pending = false;

  subscribe(cb: EventCallback) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  notify() {
    if (this.isNotifying) {
      this.pending = true;
      return;
    }
    this.isNotifying = true;
    try {
      this.listeners.forEach((cb) => {
        try {
          cb();
        } catch (err) {
          console.error('Error in event bus subscriber', err);
        }
      });
    } finally {
      this.isNotifying = false;
      if (this.pending) {
        this.pending = false;
        queueMicrotask(() => this.notify());
      }
    }
  }
}

export const dbEventBus = new EventBus();

class JuktoraDB {
  private users: Map<string, User> = new Map();
  private posts: Map<string, Post> = new Map();
  private stories: Map<string, Story> = new Map();
  private groups: Map<string, Group> = new Map();
  private pages: Map<string, Page> = new Map();
  private events: Map<string, EventItem> = new Map();
  private marketplace: Map<string, MarketplaceItem> = new Map();
  private conversations: Map<string, Conversation> = new Map();
  private messages: Map<string, Message[]> = new Map();
  private notifications: Map<string, NotificationItem> = new Map();
  private paymentConfig: PaymentGatewayConfig = DEFAULT_PAYMENT_CONFIG;
  private paymentRequests: Map<string, PaymentRequest> = new Map();
  private moderationReports: Map<string, ModerationReport> = new Map();
  private accountAppeals: Map<string, AccountAppeal> = new Map();
  private announcements: Map<string, SystemAnnouncement> = new Map();
  private supportTickets: Map<string, SupportTicket> = new Map();
  private auditLogs: AdminAuditLog[] = [];
  private loginHistory: AdminLoginRecord[] = [];
  private adminSessions: Map<string, AdminSession> = new Map();
  private securityAlerts: Map<string, SecurityAlert> = new Map();
  private payouts: Map<string, PayoutRecord> = new Map();
  private starWithdrawals: Map<string, StarWithdrawalRequest> = new Map();
  private coinTransactions: CoinTransaction[] = [];
  private mediaStars: Map<
    string,
    {
      count: number;
      gifts: {
        id: string;
        senderId: string;
        senderName: string;
        senderAvatar: string;
        stars: number;
        message?: string;
        createdAt: string;
      }[];
    }
  > = new Map();
  private rolePermissions: Record<AdminRoleType, AdminPermission[]> = {
    ...DEFAULT_ROLE_PERMISSIONS,
  };
  private adminSettings: AdminSystemSettings = { ...DEFAULT_ADMIN_SETTINGS };
  private failedAdminAttempts: { count: number; lockUntil: number } = { count: 0, lockUntil: 0 };
  private currentUserId: string | null = null;
  private liteMode: boolean = false;
  private darkMode: boolean = false;
  private language: Language = 'en';
  private deletedPostIds: Set<string> = new Set();
  private deletedGroupIds: Set<string> = new Set();
  private deletedPageIds: Set<string> = new Set();
  private deletedEventIds: Set<string> = new Set();
  private deletedMarketplaceIds: Set<string> = new Set();
  private knownPostIds: Set<string> = new Set();
  private lastFingerprints: Map<string, string> = new Map();
  private isApplyingRemoteSync = false;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlightSync: Promise<void> | null = null;
  private pendingOfflineSync = false;
  private ws: WebSocket | null = null;
  private wsReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private wsReconnectDelayMs = 1000;
  private wsHadConnectedOnce = false;
  private pulseUnsubscribe: (() => void) | null = null;
  private pulseSubscribedUserId: string | null = null;
  private userMutationGuardUntil: Map<string, number> = new Map();

  constructor() {
    this.init();
    this.setupRealtimeSync();
  }

  private isBrowserOnline(): boolean {
    if (typeof navigator === 'undefined') return true;
    return navigator.onLine !== false;
  }

  private markPendingOfflineSync(pending: boolean) {
    this.pendingOfflineSync = pending;
    try {
      if (pending) {
        localStorage.setItem('juktora_pending_offline_sync_v4', '1');
      } else {
        localStorage.removeItem('juktora_pending_offline_sync_v4');
      }
    } catch {}
  }

  getUserCreatedTimeMs(u: Partial<User>): number {
    if (u.createdAtIso) {
      const parsed = new Date(u.createdAtIso).getTime();
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    if (typeof u.id === 'string') {
      const m = u.id.match(/^user_(\d{10,15})/);
      if (m) {
        const ms = Number(m[1]);
        if (Number.isFinite(ms) && ms > 1_600_000_000_000) return ms;
      }
    }
    if (u.joinedDate) {
      const parsed = new Date(u.joinedDate).getTime();
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return 0;
  }

  private ensureUserIntegrity(raw: User): User {
    const cleanName = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Juktora User';
    let uname =
      typeof raw.username === 'string'
        ? raw.username.trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '')
        : '';
    if (!uname) {
      const emailPrefix =
        typeof raw.email === 'string' && raw.email.includes('@')
          ? raw.email.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '_')
          : '';
      const nameSlug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '');
      const idDigits = String(raw.id || '').replace(/[^0-9]/g, '').slice(-4) || 'user';
      uname =
        emailPrefix.length >= 3
          ? emailPrefix.slice(0, 22)
          : nameSlug.length >= 3
          ? `${nameSlug.slice(0, 18)}${idDigits}`
          : `user_${idDigits}`;
    }

    let createdAtIso = raw.createdAtIso;
    if (!createdAtIso) {
      const inferredMs = this.getUserCreatedTimeMs(raw);
      createdAtIso = inferredMs > 0 ? new Date(inferredMs).toISOString() : new Date().toISOString();
    }

    const lowerEmail = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
    const isSoleSuperAdmin =
      raw.id === SOLE_SUPER_ADMIN_ID || (Boolean(lowerEmail) && lowerEmail === SOLE_SUPER_ADMIN_EMAIL);

    let resolvedRole: 'admin' | 'user' = raw.role === 'admin' ? 'admin' : 'user';
    let resolvedAdminRole = raw.adminRole;
    if (isSoleSuperAdmin) {
      resolvedRole = 'admin';
      resolvedAdminRole = 'super_admin';
    } else if (resolvedAdminRole === 'super_admin' || (resolvedRole === 'admin' && !resolvedAdminRole)) {
      resolvedRole = 'user';
      resolvedAdminRole = undefined;
    }

    const cleaned: User = {
      ...raw,
      name: cleanName,
      username: uname,
      createdAtIso,
      role: resolvedRole,
      adminRole: resolvedAdminRole,
      friendIds: Array.isArray(raw.friendIds) ? raw.friendIds : [],
      pendingIncomingRequestIds: Array.isArray(raw.pendingIncomingRequestIds)
        ? raw.pendingIncomingRequestIds
        : [],
      pendingOutgoingRequestIds: Array.isArray(raw.pendingOutgoingRequestIds)
        ? raw.pendingOutgoingRequestIds
        : [],
      updatedAtMs:
        typeof raw.updatedAtMs === 'number' && raw.updatedAtMs > 0 ? raw.updatedAtMs : 1,
    };
    if (!resolvedAdminRole) {
      delete cleaned.adminRole;
    }
    return cleaned;
  }

  private fingerprintOf(obj: any): string {
    if (!obj || typeof obj !== 'object') return String(obj);
    const { updatedAtMs: _ignore, ...rest } = obj;
    try {
      return JSON.stringify(rest);
    } catch {
      return '';
    }
  }

  private recordBaselineFingerprints() {
    this.users.forEach((u, id) => this.lastFingerprints.set(`u:${id}`, this.fingerprintOf(u)));
    this.posts.forEach((p, id) => {
      this.knownPostIds.add(id);
      this.lastFingerprints.set(`p:${id}`, this.fingerprintOf(p));
    });
    this.groups.forEach((g, id) => this.lastFingerprints.set(`g:${id}`, this.fingerprintOf(g)));
    this.pages.forEach((p, id) => this.lastFingerprints.set(`pg:${id}`, this.fingerprintOf(p)));
    this.events.forEach((e, id) => this.lastFingerprints.set(`ev:${id}`, this.fingerprintOf(e)));
    this.marketplace.forEach((m, id) => this.lastFingerprints.set(`mk:${id}`, this.fingerprintOf(m)));
    this.stories.forEach((s, id) => this.lastFingerprints.set(`st:${id}`, this.fingerprintOf(s)));
    this.conversations.forEach((c, id) =>
      this.lastFingerprints.set(`cv:${id}`, this.fingerprintOf(c))
    );
    this.notifications.forEach((n, id) =>
      this.lastFingerprints.set(`nt:${id}`, this.fingerprintOf(n))
    );
  }

  private stampMapUpdates<T extends { id: string }>(prefix: string, map: Map<string, T>) {
    if (this.isApplyingRemoteSync) return;
    const now = Date.now();
    map.forEach((item, id) => {
      const key = `${prefix}:${id}`;
      const nextFp = this.fingerprintOf(item);
      const prevFp = this.lastFingerprints.get(key);
      if (prevFp === undefined || prevFp !== nextFp) {
        (item as any).updatedAtMs = now;
        this.lastFingerprints.set(key, nextFp);
      }
    });
  }

  private init() {
    try {
      this.currentUserId = localStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID);
      this.liteMode = localStorage.getItem(STORAGE_KEYS.LITE_MODE) === 'true';
      this.darkMode = true;
      const savedLang = localStorage.getItem(STORAGE_KEYS.LANGUAGE);
      this.language = savedLang === 'bn' ? 'bn' : 'en';
      document.documentElement.lang = this.language;

      document.documentElement.classList.add('dark');

      const loadDeletedSet = (key: string, target: Set<string>) => {
        try {
          const raw = localStorage.getItem(key);
          if (raw) {
            const ids: string[] = JSON.parse(raw);
            if (Array.isArray(ids)) ids.forEach((id) => typeof id === 'string' && target.add(id));
          }
        } catch {}
      };
      loadDeletedSet('juktora_deleted_posts_v4', this.deletedPostIds);
      loadDeletedSet('juktora_deleted_groups_v4', this.deletedGroupIds);
      loadDeletedSet('juktora_deleted_pages_v4', this.deletedPageIds);
      loadDeletedSet('juktora_deleted_events_v4', this.deletedEventIds);
      loadDeletedSet('juktora_deleted_marketplace_v4', this.deletedMarketplaceIds);
      this.pendingOfflineSync = localStorage.getItem('juktora_pending_offline_sync_v4') === '1';

      const storedUsers = localStorage.getItem(STORAGE_KEYS.USERS);
      const parsedUsers: User[] = storedUsers ? JSON.parse(storedUsers) : INITIAL_USERS;
      const cleanUsers = parsedUsers
        .filter((u) => u && u.id && !LEGACY_DEMO_USER_IDS.has(u.id))
        .map((u) => this.ensureUserIntegrity(u));
      cleanUsers.forEach((u) => this.users.set(u.id, u));

      // Clear session if previously pointing to a removed legacy demo account
      if (this.currentUserId && LEGACY_DEMO_USER_IDS.has(this.currentUserId)) {
        this.currentUserId = null;
        localStorage.removeItem(STORAGE_KEYS.CURRENT_USER_ID);
        localStorage.removeItem('juktora_session_user_v4');
      }

      // Restore active logged-in user from dedicated sealed session snapshot if STORAGE_KEYS.USERS hit quota or cleared
      if (this.currentUserId && !this.users.has(this.currentUserId)) {
        try {
          const rawSessionUser = localStorage.getItem('juktora_session_user_v4');
          if (rawSessionUser) {
            const parsedSession = unsealLocalStorageJson<User | null>(rawSessionUser, null);
            if (parsedSession && parsedSession.id === this.currentUserId) {
              const cleanSession = this.ensureUserIntegrity(stripClientUserSecrets(parsedSession));
              this.users.set(cleanSession.id, cleanSession);
            }
          }
        } catch {}
      }

      if (this.currentUserId && !this.users.has(this.currentUserId) && !this.isBrowserOnline()) {
        this.currentUserId = null;
        localStorage.removeItem(STORAGE_KEYS.CURRENT_USER_ID);
      }

      const activePref = localStorage.getItem('juktora_active_status');
      if (activePref !== null && this.currentUserId) {
        const u = this.users.get(this.currentUserId);
        if (u) {
          u.isActive = activePref === 'true';
          u.lastActive = u.isActive ? 'Active now' : 'Offline';
        }
      }

      const storedGroups = localStorage.getItem(STORAGE_KEYS.GROUPS);
      const parsedGroups: Group[] = storedGroups ? JSON.parse(storedGroups) : INITIAL_GROUPS;
      const cleanGroups = parsedGroups.filter((g) => !LEGACY_DEMO_GROUP_IDS.has(g.id));
      cleanGroups.forEach((g) => this.groups.set(g.id, g));

      const storedPosts = localStorage.getItem(STORAGE_KEYS.POSTS);
      const parsedPosts: Post[] = storedPosts ? JSON.parse(storedPosts) : INITIAL_POSTS;
      const cleanPosts = parsedPosts.filter(
        (p) =>
          p &&
          p.id &&
          !LEGACY_DEMO_POST_IDS.has(p.id) &&
          !LEGACY_DEMO_USER_IDS.has(p.authorId) &&
          !(p.mediaType === 'video' && (!p.mediaUrl || !String(p.mediaUrl).trim()))
      );
      cleanPosts.forEach((p) => this.posts.set(p.id, p));

      const storedConvs = localStorage.getItem(STORAGE_KEYS.CONVERSATIONS);
      const rawConvs: Conversation[] = storedConvs ? JSON.parse(storedConvs) : [];
      rawConvs
        .filter((c) => !c.participantIds.some((pid) => LEGACY_DEMO_USER_IDS.has(pid)))
        .forEach((c) => this.conversations.set(c.id, c));

      const storedMsgs = localStorage.getItem(STORAGE_KEYS.MESSAGES);
      const rawMsgs: Record<string, Message[]> = storedMsgs ? JSON.parse(storedMsgs) : {};
      Object.entries(rawMsgs).forEach(([convId, msgs]) => {
        if (this.conversations.has(convId)) {
          this.messages.set(convId, msgs);
        }
      });

      const storedNotifs = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
      const rawNotifs: NotificationItem[] = storedNotifs ? JSON.parse(storedNotifs) : [];
      rawNotifs
        .filter(
          (n) =>
            !LEGACY_DEMO_USER_IDS.has(n.recipientId) && !LEGACY_DEMO_USER_IDS.has(n.senderId)
        )
        .forEach((n) => this.notifications.set(n.id, n));

      const storedStories = localStorage.getItem(STORAGE_KEYS.STORIES);
      const rawStories: Story[] = storedStories ? JSON.parse(storedStories) : [];
      rawStories
        .filter((s) => !LEGACY_DEMO_USER_IDS.has(s.userId))
        .forEach((s) => this.stories.set(s.id, s));

      const storedPages = localStorage.getItem(STORAGE_KEYS.PAGES);
      const rawPages: Page[] = storedPages ? JSON.parse(storedPages) : [];
      rawPages.forEach((p) => this.pages.set(p.id, p));

      const storedEvents = localStorage.getItem(STORAGE_KEYS.EVENTS);
      const rawEvents: EventItem[] = storedEvents ? JSON.parse(storedEvents) : [];
      rawEvents
        .filter((e) => e && e.id && !this.deletedEventIds.has(e.id))
        .forEach((e) => this.events.set(e.id, e));

      const storedMarket = localStorage.getItem(STORAGE_KEYS.MARKETPLACE);
      if (storedMarket) {
        try {
          const parsedMarket = JSON.parse(storedMarket);
          if (Array.isArray(parsedMarket)) {
            parsedMarket
              .filter(
                (m: MarketplaceItem) =>
                  m &&
                  m.id &&
                  !LEGACY_DEMO_USER_IDS.has(m.sellerId) &&
                  !this.deletedMarketplaceIds.has(m.id)
              )
              .forEach((m: MarketplaceItem) => this.marketplace.set(m.id, m));
          }
        } catch {}
      }

      const storedPayConfig = localStorage.getItem(STORAGE_KEYS.PAYMENT_CONFIG);
      if (storedPayConfig) {
        try {
          const parsedPay = JSON.parse(storedPayConfig);
          const legacyPlaceholders = new Set(['01712-345678', '01812-345678', '01912-345678-9']);
          if (parsedPay?.bkash && legacyPlaceholders.has(parsedPay.bkash.number)) {
            parsedPay.bkash = { ...DEFAULT_PAYMENT_CONFIG.bkash };
          }
          if (parsedPay?.nagad && legacyPlaceholders.has(parsedPay.nagad.number)) {
            parsedPay.nagad = { ...DEFAULT_PAYMENT_CONFIG.nagad };
          }
          if (parsedPay?.rocket && legacyPlaceholders.has(parsedPay.rocket.number)) {
            parsedPay.rocket = { ...DEFAULT_PAYMENT_CONFIG.rocket };
          }
          const { autoGateway: _legacyAuto, ...restParsedPay } = parsedPay || {};
          this.paymentConfig = {
            ...DEFAULT_PAYMENT_CONFIG,
            ...restParsedPay,
          };
          localStorage.setItem(STORAGE_KEYS.PAYMENT_CONFIG, JSON.stringify(this.paymentConfig));
        } catch {}
      }

      const storedMediaStars = localStorage.getItem(STORAGE_KEYS.MEDIA_STARS);
      if (storedMediaStars) {
        try {
          const parsedStars = JSON.parse(storedMediaStars);
          if (parsedStars && typeof parsedStars === 'object') {
            Object.entries(parsedStars).forEach(([k, v]: [string, any]) => {
              if (v && typeof v.count === 'number') {
                this.mediaStars.set(k, {
                  count: v.count,
                  gifts: Array.isArray(v.gifts) ? v.gifts : [],
                });
              }
            });
          }
        } catch {}
      }

      const storedPayRequests = localStorage.getItem(STORAGE_KEYS.PAYMENT_REQUESTS);
      const rawRequests: PaymentRequest[] = storedPayRequests ? JSON.parse(storedPayRequests) : [];
      rawRequests
        .filter((req) => !LEGACY_DEMO_USER_IDS.has(req.userId))
        .forEach((req) => this.paymentRequests.set(req.id, req));

      // Load Admin Panel Persistent Collections
      const loadJson = <T,>(key: string, fallback: T): T => {
        try {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw) : fallback;
        } catch {
          return fallback;
        }
      };

      loadJson<ModerationReport[]>(STORAGE_KEYS.ADMIN_REPORTS, []).forEach((r) =>
        this.moderationReports.set(r.id, r)
      );
      loadJson<AccountAppeal[]>(STORAGE_KEYS.ADMIN_APPEALS, []).forEach((a) =>
        this.accountAppeals.set(a.id, a)
      );
      loadJson<SystemAnnouncement[]>(STORAGE_KEYS.ADMIN_ANNOUNCEMENTS, []).forEach((an) =>
        this.announcements.set(an.id, an)
      );
      loadJson<SupportTicket[]>(STORAGE_KEYS.ADMIN_SUPPORT, []).forEach((t) =>
        this.supportTickets.set(t.id, t)
      );
      this.auditLogs = loadJson<AdminAuditLog[]>(STORAGE_KEYS.ADMIN_AUDIT_LOGS, []);
      this.loginHistory = loadJson<AdminLoginRecord[]>(STORAGE_KEYS.ADMIN_LOGIN_HISTORY, []);
      loadJson<AdminSession[]>(STORAGE_KEYS.ADMIN_SESSIONS, []).forEach((s) =>
        this.adminSessions.set(s.id, s)
      );
      loadJson<SecurityAlert[]>(STORAGE_KEYS.ADMIN_SECURITY_ALERTS, []).forEach((al) =>
        this.securityAlerts.set(al.id, al)
      );
      loadJson<PayoutRecord[]>(STORAGE_KEYS.ADMIN_PAYOUTS, []).forEach((po) =>
        this.payouts.set(po.id, po)
      );
      loadJson<StarWithdrawalRequest[]>(STORAGE_KEYS.STAR_WITHDRAWALS, []).forEach((sw) =>
        this.starWithdrawals.set(sw.id, sw)
      );
      this.coinTransactions = loadJson<CoinTransaction[]>(STORAGE_KEYS.COIN_TRANSACTIONS, []);
      const savedPerms = loadJson<Partial<Record<AdminRoleType, AdminPermission[]>>>(
        STORAGE_KEYS.ADMIN_ROLE_PERMISSIONS,
        {}
      );
      this.rolePermissions = {
        ...DEFAULT_ROLE_PERMISSIONS,
        ...savedPerms,
        super_admin: [...DEFAULT_ROLE_PERMISSIONS.super_admin],
      };
      this.adminSettings = {
        ...DEFAULT_ADMIN_SETTINGS,
        ...loadJson<Partial<AdminSystemSettings>>(STORAGE_KEYS.ADMIN_SETTINGS, {}),
      };

      // Record baseline fingerprints BEFORE persisting cleaned records
      this.recordBaselineFingerprints();

      // Persist cleaned records so legacy demo accounts never reappear
      if (!storedUsers || cleanUsers.length !== parsedUsers.length) {
        this.isApplyingRemoteSync = true;
        this.persistUsers();
        this.isApplyingRemoteSync = false;
      }
      if (!storedPosts || cleanPosts.length !== parsedPosts.length) {
        this.isApplyingRemoteSync = true;
        this.persistPosts();
        this.isApplyingRemoteSync = false;
      }
      if (!storedGroups || cleanGroups.length !== parsedGroups.length) {
        this.isApplyingRemoteSync = true;
        this.persistGroups();
        this.isApplyingRemoteSync = false;
      }
    } catch (e) {
      // Clean empty initialization on storage error
    }
  }

  private saveSessionSnapshot(user: User | null) {
    if (typeof window === 'undefined') return;
    try {
      if (!user) {
        localStorage.removeItem('juktora_session_user_v4');
        return;
      }
      const safeUser = stripClientUserSecrets(user);
      localStorage.setItem('juktora_session_user_v4', sealLocalStorageJson(safeUser));
    } catch {
      try {
        if (user) {
          const compact: User = stripClientUserSecrets({
            ...user,
            avatar:
              user.avatar && user.avatar.startsWith('data:') && user.avatar.length > 32_000
                ? 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                : user.avatar,
            coverPhoto:
              user.coverPhoto && user.coverPhoto.startsWith('data:') && user.coverPhoto.length > 32_000
                ? ASSETS.heroCover
                : user.coverPhoto,
          });
          localStorage.setItem('juktora_session_user_v4', sealLocalStorageJson(compact));
        }
      } catch {}
    }
  }

  private async verifyActiveSession(): Promise<void> {
    if (typeof window === 'undefined' || !this.currentUserId || !this.isBrowserOnline()) return;
    const activeId = this.currentUserId;
    try {
      const res = await fetch(`/api/auth/session/${encodeURIComponent(activeId)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (res.status === 403) {
        const data = await res.json().catch(() => ({}));
        if (data?.banned && this.currentUserId === activeId) {
          this.logout();
        }
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok && data.user && this.currentUserId === activeId) {
        const existing = this.users.get(activeId);
        const hydrated = this.ensureUserIntegrity({
          ...existing,
          ...data.user,
          password: data.user.password || existing?.password,
        });
        this.users.set(hydrated.id, hydrated);
        this.saveSessionSnapshot(hydrated);
        dbEventBus.notify();
      }
    } catch {
      // Retain local session safely when network is transiently unavailable
    }
  }

  private refreshRealtimePulseSubscription() {
    if (typeof window === 'undefined') return;
    const uid = this.currentUserId || null;
    if (this.pulseSubscribedUserId === uid && this.pulseUnsubscribe) {
      return;
    }
    if (this.pulseUnsubscribe) {
      try {
        this.pulseUnsubscribe();
      } catch {}
      this.pulseUnsubscribe = null;
    }
    this.pulseSubscribedUserId = uid;
    if (!uid) return;

    this.pulseUnsubscribe = subscribeToRealtimeUserPulse(uid, (pulse) => {
      if (!pulse) return;
      if (pulse.kind === 'call' && pulse.callSignal) {
        window.dispatchEvent(
          new CustomEvent('juktora:incoming-call-signal', { detail: pulse.callSignal })
        );
        return;
      }
      if (pulse.kind === 'message' || pulse.kind === 'message_status') {
        const convList = pulse.conversation ? [pulse.conversation] : undefined;
        const convId =
          pulse.conversation?.id ||
          pulse.message?.conversationId ||
          pulse.messages?.[0]?.conversationId ||
          '';
        const msgArr = pulse.messages?.length
          ? pulse.messages
          : pulse.message
          ? [pulse.message]
          : undefined;
        this.applyServerPayload({
          conversations: convList,
          messages: convId && msgArr ? { [convId]: msgArr } : undefined,
        });
      }
    });
  }

  private authenticateRealtimeSocket() {
    this.refreshRealtimePulseSubscription();
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(
        JSON.stringify({
          type: 'auth',
          userId: this.currentUserId || '',
        })
      );
    } catch {}
  }

  private connectRealtimeSocket() {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    if (!this.isBrowserOnline()) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      if (this.ws.readyState === WebSocket.OPEN) {
        this.authenticateRealtimeSocket();
      }
      return;
    }

    if (this.wsReconnectTimer) {
      clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }

    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const uidParam = this.currentUserId
        ? `?userId=${encodeURIComponent(this.currentUserId)}`
        : '';
      const socket = new WebSocket(`${proto}//${window.location.host}/api/ws${uidParam}`);
      this.ws = socket;

      socket.onopen = () => {
        this.wsReconnectDelayMs = 1000;
        this.authenticateRealtimeSocket();
        if (this.wsHadConnectedOnce) {
          void this.syncFromServer();
        }
        this.wsHadConnectedOnce = true;
      };

      socket.onmessage = (event) => {
        try {
          const pkt = JSON.parse(String(event.data || '{}'));
          if (pkt?.type === 'delta') {
            this.applyServerPayload(pkt);
          } else if (pkt?.type === 'call:signal' && pkt.signal) {
            window.dispatchEvent(
              new CustomEvent('juktora:incoming-call-signal', { detail: pkt.signal })
            );
          }
        } catch {}
      };

      socket.onclose = () => {
        if (this.ws === socket) {
          this.ws = null;
        }
        if (this.isBrowserOnline()) {
          const delay = this.wsReconnectDelayMs;
          this.wsReconnectDelayMs = Math.min(Math.round(this.wsReconnectDelayMs * 1.5), 6000);
          this.wsReconnectTimer = setTimeout(() => {
            this.wsReconnectTimer = null;
            this.connectRealtimeSocket();
          }, delay);
        }
      };

      socket.onerror = () => {
        try {
          socket.close();
        } catch {}
      };
    } catch {}
  }

  private setupRealtimeSync() {
    if (typeof window === 'undefined') return;

    this.connectRealtimeSocket();

    // Initial sync when mobile data / Wi-Fi is active (pushes any local account/posts to Cloud Firestore immediately)
    if (this.isBrowserOnline()) {
      void this.verifyActiveSession();
      void this.syncUsersNow(true);
      if (this.pendingOfflineSync) {
        void this.pushToServer();
      }
      void this.syncFromServer(true);
    }

    // Facebook-style auto-sync the instant mobile data / Wi-Fi turns back ON
    window.addEventListener('online', () => {
      this.connectRealtimeSocket();
      void this.verifyActiveSession();
      void this.syncUsersNow(true);
      void this.pushToServer();
      void this.syncFromServer(true);
    });

    // Listen to localStorage updates across tabs in the same browser (works 100% offline too)
    window.addEventListener('storage', (ev) => {
      if (!ev.key) return;
      if (ev.key === STORAGE_KEYS.CURRENT_USER_ID || ev.key === 'juktora_session_user_v4') {
        const nextId = localStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID);
        this.currentUserId = nextId;
        if (nextId && !this.users.has(nextId)) {
          try {
            const snap = localStorage.getItem('juktora_session_user_v4');
            if (snap) {
              const parsed = unsealLocalStorageJson<User | null>(snap, null);
              if (parsed && parsed.id === nextId) {
                this.users.set(nextId, this.ensureUserIntegrity(stripClientUserSecrets(parsed)));
              }
            }
          } catch {}
        }
        this.authenticateRealtimeSocket();
        dbEventBus.notify();
        return;
      }
      if (
        ev.key === STORAGE_KEYS.USERS ||
        ev.key === STORAGE_KEYS.POSTS ||
        ev.key === STORAGE_KEYS.NOTIFICATIONS ||
        ev.key === STORAGE_KEYS.CONVERSATIONS ||
        ev.key === STORAGE_KEYS.MESSAGES ||
        ev.key === STORAGE_KEYS.GROUPS ||
        ev.key === STORAGE_KEYS.PAGES ||
        ev.key === STORAGE_KEYS.EVENTS ||
        ev.key === STORAGE_KEYS.MARKETPLACE ||
        ev.key === STORAGE_KEYS.STORIES
      ) {
        this.reloadSharedFromLocalStorage();
      }
    });

    // Sync immediately when tab regains focus or becomes visible (if online)
    window.addEventListener('focus', () => {
      if (!this.isBrowserOnline()) return;
      this.connectRealtimeSocket();
      if (this.pendingOfflineSync) {
        void this.pushToServer();
      } else {
        void this.syncUsersNow();
        void this.syncFromServer();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.isBrowserOnline()) {
        this.connectRealtimeSocket();
        if (this.pendingOfflineSync) {
          void this.pushToServer();
        } else {
          void this.syncUsersNow();
          void this.syncFromServer();
        }
      }
    });

    // Keep WebSocket + background message/call sync alive even when user switches apps or minimizes window
    // so Messenger chat bubbles & incoming call alerts pop up immediately outside the app!
    window.setInterval(() => {
      if (!this.isBrowserOnline()) return;
      this.refreshRealtimePulseSubscription();
      this.connectRealtimeSocket();
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ type: 'ping' }));
        } catch {}
      }
      if (this.pendingOfflineSync) {
        void this.pushToServer();
      }
      const wsHealthy = Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
      if (!wsHealthy) {
        void this.syncUsersNow();
        void this.syncFromServer();
      }
    }, 2800);

    // Periodic full consistency check (runs every 8s in foreground, every 16s in background when logged in)
    let bgTick = 0;
    window.setInterval(() => {
      if (!this.isBrowserOnline() || !this.currentUserId) return;
      const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      bgTick += 1;
      if (isHidden && bgTick % 2 !== 0) return;
      void this.syncFromServer();
    }, 8000);
  }

  private reloadSharedFromLocalStorage() {
    try {
      let changed = false;
      const rawUsers = localStorage.getItem(STORAGE_KEYS.USERS);
      if (rawUsers) {
        const list: User[] = JSON.parse(rawUsers);
        list.forEach((rawU) => {
          if (!rawU || !rawU.id || LEGACY_DEMO_USER_IDS.has(rawU.id)) return;
          const clean = this.ensureUserIntegrity(rawU);
          const existing = this.users.get(clean.id);
          if (!existing || (clean.updatedAtMs || 0) > (existing.updatedAtMs || 0)) {
            this.users.set(clean.id, clean);
            this.lastFingerprints.set(`u:${clean.id}`, this.fingerprintOf(clean));
            changed = true;
          }
        });
      }
      const rawNotifs = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
      if (rawNotifs) {
        const list: NotificationItem[] = JSON.parse(rawNotifs);
        list.forEach((n) => {
          if (n && n.id && !this.notifications.has(n.id)) {
            this.notifications.set(n.id, n);
            this.lastFingerprints.set(`nt:${n.id}`, this.fingerprintOf(n));
            changed = true;
          }
        });
      }
      if (changed) {
        dbEventBus.notify();
      }
    } catch {}
  }

  private applyServerPayload(payload: any): boolean {
    if (!payload || typeof payload !== 'object') return false;
    if (
      typeof payload.cloudWriteQuotaResetAtMs === 'number' &&
      payload.cloudWriteQuotaResetAtMs > 0
    ) {
      syncBrowserWriteQuotaCooldown(payload.cloudWriteQuotaResetAtMs);
    }
    let changed = false;
    this.isApplyingRemoteSync = true;
    try {
      // 1. Deleted posts
      if (Array.isArray(payload.deletedPostIds)) {
        for (const id of payload.deletedPostIds) {
          if (typeof id === 'string' && id) {
            if (!this.deletedPostIds.has(id)) {
              this.deletedPostIds.add(id);
            }
            if (this.posts.has(id)) {
              this.posts.delete(id);
              this.knownPostIds.delete(id);
              changed = true;
            }
          }
        }
        try {
          localStorage.setItem(
            'juktora_deleted_posts_v4',
            JSON.stringify(Array.from(this.deletedPostIds))
          );
        } catch {}
      }

      const applyDeletedCollection = <T>(
        ids: any,
        delSet: Set<string>,
        map: Map<string, T>,
        storageKey: string,
        fpPrefix: string
      ) => {
        if (!Array.isArray(ids) || ids.length === 0) return;
        let removedAny = false;
        for (const id of ids) {
          if (typeof id === 'string' && id) {
            delSet.add(id);
            if (map.has(id)) {
              map.delete(id);
              this.lastFingerprints.delete(`${fpPrefix}:${id}`);
              removedAny = true;
              changed = true;
            }
          }
        }
        try {
          localStorage.setItem(storageKey, JSON.stringify(Array.from(delSet)));
        } catch {}
        if (removedAny) {
          if (fpPrefix === 'g') this.persistGroups();
          if (fpPrefix === 'pg') this.persistPages();
          if (fpPrefix === 'ev') this.persistEvents();
          if (fpPrefix === 'mk') this.persistMarketplace();
        }
      };

      applyDeletedCollection(
        payload.deletedGroupIds,
        this.deletedGroupIds,
        this.groups,
        'juktora_deleted_groups_v4',
        'g'
      );
      applyDeletedCollection(
        payload.deletedPageIds,
        this.deletedPageIds,
        this.pages,
        'juktora_deleted_pages_v4',
        'pg'
      );
      applyDeletedCollection(
        payload.deletedEventIds,
        this.deletedEventIds,
        this.events,
        'juktora_deleted_events_v4',
        'ev'
      );
      applyDeletedCollection(
        payload.deletedMarketplaceIds,
        this.deletedMarketplaceIds,
        this.marketplace,
        'juktora_deleted_marketplace_v4',
        'mk'
      );

      // 1b. Deleted notifications (e.g. canceled/declined/accepted friend requests)
      if (Array.isArray(payload.deletedNotificationIds) && payload.deletedNotificationIds.length > 0) {
        let notifsRemoved = false;
        for (const nid of payload.deletedNotificationIds) {
          if (typeof nid === 'string' && this.notifications.has(nid)) {
            this.notifications.delete(nid);
            this.lastFingerprints.delete(`nt:${nid}`);
            notifsRemoved = true;
            changed = true;
          }
        }
        if (notifsRemoved) {
          this.persistNotifications(true);
        }
      }

      // 2. Users
      if (Array.isArray(payload.users)) {
        let usersChanged = false;
        const now = Date.now();
        for (const rawU of payload.users) {
          if (!rawU || !rawU.id || LEGACY_DEMO_USER_IDS.has(rawU.id)) continue;
          const existing = this.users.get(rawU.id);
          const incoming = this.ensureUserIntegrity({
            ...(existing || {}),
            ...rawU,
            email: rawU.email || existing?.email,
            phone: rawU.phone || existing?.phone,
            password: rawU.password || existing?.password,
          });
          const inTs = incoming.updatedAtMs || 0;
          const exTs = existing?.updatedAtMs || 0;
          const inRelTs = Number(rawU.relationshipUpdatedAtMs) || 0;
          const exRelTs = Number(existing?.relationshipUpdatedAtMs) || 0;
          const guardUntil = this.userMutationGuardUntil.get(rawU.id) || 0;
          const shouldProtectLocalRelationships = Boolean(
            existing &&
              (exRelTs > inRelTs || (guardUntil > now && inRelTs < exRelTs))
          );

          if (shouldProtectLocalRelationships && existing) {
            incoming.friendIds = [...(existing.friendIds || [])];
            incoming.pendingIncomingRequestIds = [...(existing.pendingIncomingRequestIds || [])];
            incoming.pendingOutgoingRequestIds = [...(existing.pendingOutgoingRequestIds || [])];
            incoming.followerIds = existing.followerIds ? [...existing.followerIds] : undefined;
            incoming.followingIds = existing.followingIds ? [...existing.followingIds] : undefined;
            incoming.ignoredProfileIds = existing.ignoredProfileIds ? [...existing.ignoredProfileIds] : undefined;
            incoming.ignoredByUserIds = existing.ignoredByUserIds ? [...existing.ignoredByUserIds] : undefined;
            incoming.hiddenSuggestionIds = existing.hiddenSuggestionIds ? [...existing.hiddenSuggestionIds] : undefined;
            incoming.messengerIgnoredUserIds = existing.messengerIgnoredUserIds
              ? [...existing.messengerIgnoredUserIds]
              : undefined;
            incoming.relationshipUpdatedAtMs = exRelTs;
          }

          const revealedContactOrRole =
            Boolean(existing) &&
            ((!existing!.email && Boolean(incoming.email)) ||
              (!existing!.phone && Boolean(incoming.phone)) ||
              existing!.username !== incoming.username ||
              existing!.role !== incoming.role ||
              existing!.adminRole !== incoming.adminRole ||
              existing!.accountStatus !== incoming.accountStatus ||
              existing!.isVerified !== incoming.isVerified ||
              existing!.verifiedBadgeType !== incoming.verifiedBadgeType);

          if (!existing || inTs >= exTs || inRelTs >= exRelTs || revealedContactOrRole) {
            // Preserve local active status & session for currently logged-in user
            if (this.currentUserId && incoming.id === this.currentUserId) {
              const activePref = localStorage.getItem('juktora_active_status');
              incoming.isActive = activePref === 'false' ? false : true;
              incoming.lastActive = incoming.isActive ? 'Active now' : 'Offline';
            }
            const nextFp = this.fingerprintOf(incoming);
            const prevFp = existing ? this.fingerprintOf(existing) : '';
            this.users.set(incoming.id, incoming);
            this.lastFingerprints.set(`u:${incoming.id}`, nextFp);
            if (this.currentUserId === incoming.id) {
              this.saveSessionSnapshot(incoming);
            }
            if (!existing || nextFp !== prevFp) {
              usersChanged = true;
              changed = true;
            }
          }
        }
        if (usersChanged) {
          this.persistUsers();
        }
      }

      // Helper for keyed collections
      const mergeCollection = <T extends { id: string }>(
        prefix: string,
        map: Map<string, T>,
        incomingList: any[] | undefined,
        persistFn: () => void,
        skipCheck?: (item: any) => boolean
      ) => {
        if (!Array.isArray(incomingList)) return;
        let colChanged = false;
        for (const item of incomingList) {
          if (!item || !item.id) continue;
          if (skipCheck && skipCheck(item)) continue;
          const existing = map.get(item.id);
          const inTs = typeof item.updatedAtMs === 'number' ? item.updatedAtMs : 0;
          const exTs =
            existing && typeof (existing as any).updatedAtMs === 'number'
              ? (existing as any).updatedAtMs
              : 0;
          if (!existing || inTs > exTs || (prefix === 'p' && !(existing as any)?.mediaUrl && (item as any).mediaUrl)) {
            const mergedItem =
              prefix === 'p' && existing
                ? {
                    ...(existing as any),
                    ...item,
                    mediaUrl:
                      item.mediaUrl && String(item.mediaUrl).trim()
                        ? item.mediaUrl
                        : (existing as any).mediaUrl,
                    zipAttachment: item.zipAttachment || (existing as any).zipAttachment,
                  }
                : item;
            const nextFp = this.fingerprintOf(mergedItem);
            const prevFp = existing ? this.fingerprintOf(existing) : '';
            map.set(item.id, mergedItem);
            this.lastFingerprints.set(`${prefix}:${item.id}`, nextFp);
            if (prefix === 'p') this.knownPostIds.add(item.id);
            if (!existing || nextFp !== prevFp) {
              colChanged = true;
              changed = true;
            }
          }
        }
        if (colChanged) {
          persistFn();
        }
      };

      mergeCollection(
        'p',
        this.posts,
        payload.posts,
        () => this.persistPosts(),
        (p) =>
          LEGACY_DEMO_POST_IDS.has(p.id) ||
          LEGACY_DEMO_USER_IDS.has(p.authorId) ||
          this.deletedPostIds.has(p.id) ||
          (p.mediaType === 'video' && (!p.mediaUrl || !String(p.mediaUrl).trim()))
      );
      mergeCollection(
        'st',
        this.stories,
        payload.stories,
        () => this.persistStories(),
        (s) => LEGACY_DEMO_USER_IDS.has(s.userId)
      );
      mergeCollection(
        'g',
        this.groups,
        payload.groups,
        () => this.persistGroups(),
        (g) => LEGACY_DEMO_GROUP_IDS.has(g.id) || this.deletedGroupIds.has(g.id)
      );
      mergeCollection(
        'pg',
        this.pages,
        payload.pages,
        () => this.persistPages(),
        (pg) => this.deletedPageIds.has(pg.id)
      );
      mergeCollection(
        'ev',
        this.events,
        payload.events,
        () => this.persistEvents(),
        (ev) => this.deletedEventIds.has(ev.id)
      );
      mergeCollection(
        'mk',
        this.marketplace,
        payload.marketplace,
        () => this.persistMarketplace(),
        (m) => LEGACY_DEMO_USER_IDS.has(m.sellerId) || this.deletedMarketplaceIds.has(m.id)
      );
      mergeCollection(
        'cv',
        this.conversations,
        payload.conversations,
        () => this.persistConversations(),
        (c) =>
          !Array.isArray(c.participantIds) ||
          c.participantIds.some((pid: string) => LEGACY_DEMO_USER_IDS.has(pid))
      );
      mergeCollection(
        'nt',
        this.notifications,
        payload.notifications,
        () => this.persistNotifications(),
        (n) =>
          LEGACY_DEMO_USER_IDS.has(n.recipientId) || LEGACY_DEMO_USER_IDS.has(n.senderId)
      );

      const newlyReceivedConvIds = new Set<string>();
      const newlyReceivedMessages: Array<{ conversationId: string; message: Message }> = [];

      if (payload.messages && typeof payload.messages === 'object') {
        let msgsChanged = false;
        for (const [convId, incomingMsgs] of Object.entries(
          payload.messages as Record<string, Message[]>
        )) {
          if (!Array.isArray(incomingMsgs)) continue;
          const localMsgs = this.messages.get(convId) || [];
          const byId = new Map<string, Message>();
          localMsgs.forEach((m) => m && m.id && byId.set(m.id, m));
          let convUpdated = false;
          incomingMsgs.forEach((m) => {
            if (!m || !m.id) return;
            const existing = byId.get(m.id);
            if (!existing) {
              byId.set(m.id, m);
              convUpdated = true;
              if (this.currentUserId && m.senderId && m.senderId !== this.currentUserId) {
                newlyReceivedConvIds.add(convId);
                newlyReceivedMessages.push({ conversationId: convId, message: m });
              }
            } else {
              const inTs = typeof m.updatedAtMs === 'number' ? m.updatedAtMs : 0;
              const exTs = typeof existing.updatedAtMs === 'number' ? existing.updatedAtMs : 0;
              if (
                inTs > exTs ||
                (inTs >= exTs && this.fingerprintOf(m) !== this.fingerprintOf(existing))
              ) {
                const nextMsg = { ...existing, ...m };
                if (existing.mediaUrl && !nextMsg.mediaUrl) nextMsg.mediaUrl = existing.mediaUrl;
                if (existing.zipAttachment && !nextMsg.zipAttachment) {
                  nextMsg.zipAttachment = existing.zipAttachment;
                }
                byId.set(m.id, nextMsg);
                convUpdated = true;
              }
            }
          });
          if (convUpdated) {
            const merged = Array.from(byId.values()).sort(
              (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
            );
            this.messages.set(convId, merged);
            // Guarantee parent conversation's lastMessageAtMs reflects latest message so chat jumps to #1 top!
            const latestM = merged[merged.length - 1];
            const parentConv = this.conversations.get(convId);
            if (latestM && parentConv) {
              const latestMs = new Date(latestM.createdAt || 0).getTime() || Date.now();
              if (latestMs > (parentConv.lastMessageAtMs || 0)) {
                this.conversations.set(convId, {
                  ...parentConv,
                  lastMessageAtMs: latestMs,
                });
              }
            }
            msgsChanged = true;
            changed = true;
          }
        }
        if (msgsChanged) {
          this.persistMessages(true);
          this.persistConversations(true);
        }
      }

      if (newlyReceivedConvIds.size > 0 && typeof window !== 'undefined') {
        setTimeout(() => {
          newlyReceivedConvIds.forEach((cid) => {
            this.acknowledgeConversationDelivered(cid);
          });
          newlyReceivedMessages.forEach((entry) => {
            window.dispatchEvent(
              new CustomEvent('juktora:incoming-message', { detail: entry })
            );
          });
        }, 0);
      }

      if (
        payload.deletedMessage &&
        typeof payload.deletedMessage.conversationId === 'string' &&
        typeof payload.deletedMessage.messageId === 'string'
      ) {
        const { conversationId, messageId } = payload.deletedMessage;
        const list = this.messages.get(conversationId) || [];
        const target = list.find((m) => m.id === messageId);
        if (target && !target.mediaUrl && !target.zipAttachment) {
          this.messages.set(
            conversationId,
            list.filter((m) => m.id !== messageId)
          );
          this.persistMessages(true);
          changed = true;
        }
      }
    } finally {
      this.isApplyingRemoteSync = false;
    }

    if (changed) {
      dbEventBus.notify();
    }
    if (typeof window !== 'undefined' && this.isBrowserOnline() && this.posts.size > 0) {
      void precacheFeedPostsAndVideos(Array.from(this.posts.values()));
    }
    return changed;
  }

  private getViewerHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    if (this.currentUserId) {
      headers['X-Juktora-Viewer'] = this.currentUserId;
    }
    return headers;
  }

  private isJsonResponse(res: Response): boolean {
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    return ct.includes('application/json');
  }

  async syncUsersNow(forceCloud = false): Promise<void> {
    if (typeof window === 'undefined' || !this.isBrowserOnline()) return;
    let apiSucceeded = false;
    try {
      const localUsers = Array.from(this.users.values());
      const qs = forceCloud ? '?force=1' : '';
      const res =
        localUsers.length > 0
          ? await fetch(`/api/users/sync${qs}`, {
              method: 'POST',
              headers: this.getViewerHeaders({
                'Content-Type': 'application/json',
                Accept: 'application/json',
              }),
              body: JSON.stringify({ users: localUsers, forceCloud }),
              cache: 'no-store',
            })
          : await fetch(`/api/users${qs}`, {
              method: 'GET',
              headers: this.getViewerHeaders({ Accept: 'application/json' }),
              cache: 'no-store',
            });
      if (res.ok && this.isJsonResponse(res)) {
        const data = await res.json();
        if (data && !data.offline && Array.isArray(data.users)) {
          this.applyServerPayload({ users: data.users });
          apiSucceeded = true;
        }
      }
    } catch {
      // Fall through to direct Cloud Firestore sync below
    }

    // Direct Browser <-> Cloud Firestore fallback when backend API is unreachable (e.g. static host)
    if (!apiSucceeded) {
      try {
        const direct = await syncDirectWithCloudFirestore({
          viewerId: this.currentUserId,
          viewerIsAdmin: this.isAuthorizedAdmin(),
          localUsers: Array.from(this.users.values()),
          localPosts: Array.from(this.posts.values()),
          deletedPostIds: Array.from(this.deletedPostIds),
          force: forceCloud,
          usersOnly: true,
        });
        if (direct && Array.isArray(direct.users) && direct.users.length > 0) {
          this.applyServerPayload({ users: direct.users });
        }
      } catch {}
    }
  }

  async syncFromServer(forceCloud = false): Promise<void> {
    if (typeof window === 'undefined' || !this.isBrowserOnline()) return;
    if (this.inFlightSync && !forceCloud) return this.inFlightSync;
    this.inFlightSync = (async () => {
      let apiSucceeded = false;
      try {
        await this.syncUsersNow(forceCloud);
        const qs = forceCloud ? '?force=1' : '';
        const res = await fetch(`/api/platform/state${qs}`, {
          method: 'GET',
          headers: this.getViewerHeaders({ Accept: 'application/json' }),
          cache: 'no-store',
        });
        if (res.ok && this.isJsonResponse(res)) {
          const data = await res.json();
          if (data && !data.offline) {
            this.applyServerPayload(data);
            apiSucceeded = true;
          }
        }
      } catch {
        // Offline or static host — fall back to direct Cloud Firestore below
      }

      if (!apiSucceeded) {
        try {
          const msgObj: Record<string, Message[]> = {};
          this.messages.forEach((v, k) => {
            msgObj[k] = v;
          });
          const direct = await syncDirectWithCloudFirestore({
            viewerId: this.currentUserId,
            viewerIsAdmin: this.isAuthorizedAdmin(),
            localUsers: Array.from(this.users.values()),
            localPosts: Array.from(this.posts.values()),
            deletedPostIds: Array.from(this.deletedPostIds),
            localConversations: Array.from(this.conversations.values()),
            localNotifications: Array.from(this.notifications.values()),
            localMessages: msgObj,
            force: forceCloud,
            usersOnly: false,
          });
          if (direct) {
            this.applyServerPayload(direct);
          }
        } catch {}
      }

      this.inFlightSync = null;
    })();
    return this.inFlightSync;
  }

  /**
   * Ultra-fast app reload (<350ms) for Pull-to-Refresh and Reload actions.
   */
  async fastReloadApp(): Promise<void> {
    if (typeof window === 'undefined') return;
    this.connectRealtimeSocket();
    this.refreshRealtimePulseSubscription();
    if (!this.isBrowserOnline()) {
      dbEventBus.notify();
      return;
    }
    try {
      const headers = this.getViewerHeaders({ Accept: 'application/json' });
      const [usersRes, stateRes] = await Promise.all([
        fetch('/api/users?force=1&fast=1', { method: 'GET', headers, cache: 'no-store' }).catch(
          () => null
        ),
        fetch('/api/platform/state?force=1&fast=1', {
          method: 'GET',
          headers,
          cache: 'no-store',
        }).catch(() => null),
      ]);

      if (usersRes && usersRes.ok && this.isJsonResponse(usersRes)) {
        const uData = await usersRes.json().catch(() => null);
        if (uData && Array.isArray(uData.users)) {
          this.applyServerPayload({ users: uData.users });
        }
      }
      if (stateRes && stateRes.ok && this.isJsonResponse(stateRes)) {
        const sData = await stateRes.json().catch(() => null);
        if (sData && !sData.offline) {
          this.applyServerPayload(sData);
        }
      }
    } catch {}
    dbEventBus.notify();
  }

  async pushToServer(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (!this.isBrowserOnline()) {
      this.markPendingOfflineSync(true);
      return;
    }
    let apiSynced = false;
    const msgObj: Record<string, Message[]> = {};
    this.messages.forEach((v, k) => {
      msgObj[k] = v;
    });
    try {
      const res = await fetch('/api/platform/sync', {
        method: 'POST',
        headers: this.getViewerHeaders({
          'Content-Type': 'application/json',
          Accept: 'application/json',
        }),
        body: JSON.stringify({
          users: Array.from(this.users.values()),
          posts: Array.from(this.posts.values()),
          deletedPostIds: Array.from(this.deletedPostIds),
          stories: Array.from(this.stories.values()),
          groups: Array.from(this.groups.values()),
          deletedGroupIds: Array.from(this.deletedGroupIds),
          pages: Array.from(this.pages.values()),
          deletedPageIds: Array.from(this.deletedPageIds),
          events: Array.from(this.events.values()),
          deletedEventIds: Array.from(this.deletedEventIds),
          marketplace: Array.from(this.marketplace.values()),
          deletedMarketplaceIds: Array.from(this.deletedMarketplaceIds),
          conversations: Array.from(this.conversations.values()),
          messages: msgObj,
          notifications: Array.from(this.notifications.values()),
        }),
      });
      if (res.ok && this.isJsonResponse(res)) {
        const data = await res.json();
        if (data && !data.offline) {
          this.markPendingOfflineSync(false);
          this.applyServerPayload(data);
          apiSynced = true;
        }
      }
    } catch {
      // Static host or network interruption — direct Cloud Firestore sync handles persistence below
    }

    if (!apiSynced) {
      try {
        const direct = await syncDirectWithCloudFirestore({
          viewerId: this.currentUserId,
          viewerIsAdmin: this.isAuthorizedAdmin(),
          localUsers: Array.from(this.users.values()),
          localPosts: Array.from(this.posts.values()),
          deletedPostIds: Array.from(this.deletedPostIds),
          localConversations: Array.from(this.conversations.values()),
          localNotifications: Array.from(this.notifications.values()),
          localMessages: msgObj,
          force: true,
          usersOnly: false,
        });
        if (direct) {
          this.markPendingOfflineSync(false);
          this.applyServerPayload(direct);
          return;
        }
      } catch {}
      this.markPendingOfflineSync(true);
    }
  }

  private scheduleServerPush(immediate = false) {
    if (this.isApplyingRemoteSync || typeof window === 'undefined') return;
    this.markPendingOfflineSync(true);
    if (!this.isBrowserOnline()) return;
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (immediate) {
      void this.pushToServer();
    } else {
      this.syncTimer = setTimeout(() => {
        this.syncTimer = null;
        void this.pushToServer();
      }, 150);
    }
  }

  private persistUsers(immediateSync = false, skipServerPush = false) {
    try {
      this.users.forEach((u, id) => {
        const clean = this.ensureUserIntegrity(u);
        this.users.set(id, clean);
      });
      this.stampMapUpdates('u', this.users);
      if (this.currentUserId) {
        const activeUser = this.users.get(this.currentUserId);
        if (activeUser) {
          this.saveSessionSnapshot(activeUser);
        }
      }
      const safeClientUsers = Array.from(this.users.values()).map((u) => stripClientUserSecrets(u));
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(safeClientUsers));
    } catch {}
    if (skipServerPush) return;
    if (!this.isApplyingRemoteSync && typeof window !== 'undefined' && immediateSync && this.isBrowserOnline()) {
      void this.syncUsersNow();
    }
    this.scheduleServerPush(immediateSync);
  }
  private persistPosts(immediateSync = false) {
    // Track any posts removed since last persist BEFORE touching localStorage
    this.knownPostIds.forEach((id) => {
      if (!this.posts.has(id)) {
        this.deletedPostIds.add(id);
        this.knownPostIds.delete(id);
      }
    });
    this.posts.forEach((_, id) => this.knownPostIds.add(id));
    this.stampMapUpdates('p', this.posts);

    try {
      localStorage.setItem(
        'juktora_deleted_posts_v4',
        JSON.stringify(Array.from(this.deletedPostIds))
      );
      localStorage.setItem(STORAGE_KEYS.POSTS, JSON.stringify(Array.from(this.posts.values())));
    } catch {
      // Browser localStorage 5MB quota fallback: keep full posts in memory + server/Cloud Firestore,
      // and store lightweight metadata in localStorage without failing unlimited post creation!
      try {
        const slimPosts = Array.from(this.posts.values())
          .slice(-250)
          .map((p) =>
            p.mediaUrl && p.mediaUrl.startsWith('data:') && p.mediaUrl.length > 100_000
              ? { ...p, mediaUrl: undefined }
              : p
          );
        localStorage.setItem(STORAGE_KEYS.POSTS, JSON.stringify(slimPosts));
      } catch {}
    }
    this.scheduleServerPush(immediateSync);
  }

  /**
   * Uploads a binary video or photo File/Blob to the permanent server + Cloud Firestore media vault
   * and returns a permanent streamable `/api/media/<mediaId>` URL.
   */
  async uploadMediaFile(
    fileOrBlob: Blob,
    preferredName = 'media.mp4',
    options?: { skipSafetyScan?: boolean }
  ): Promise<string> {
    if (!options?.skipSafetyScan) {
      await assertSafeSingleFile(fileOrBlob, preferredName, this.language === 'bn');
    }

    const lowerName = preferredName.toLowerCase();
    const mimeType =
      fileOrBlob.type ||
      (lowerName.endsWith('.zip')
        ? 'application/zip'
        : lowerName.match(/\.(png|jpg|jpeg|webp|gif|avif|heic)$/)
        ? 'image/jpeg'
        : 'video/mp4');

    if (typeof window !== 'undefined' && this.isBrowserOnline()) {
      try {
        const res = await fetch(
          `/api/media/upload?mime=${encodeURIComponent(mimeType)}&name=${encodeURIComponent(
            preferredName
          )}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': mimeType,
              'X-Media-Mime': mimeType,
            },
            body: fileOrBlob,
          }
        );
        if (res.status === 403) {
          const errData = await res.json().catch(() => ({}));
          throw new MediaSafetyError(
            errData?.error ||
              (this.language === 'bn'
                ? '১৮+ (প্রাপ্তবয়স্ক/অশ্লীল) ছবি, ভিডিও বা ZIP ফাইল পাঠানো সম্পূর্ণ নিষিদ্ধ।'
                : '18+ adult or explicit media files are strictly prohibited.')
          );
        }
        if (res.ok) {
          const data = await res.json();
          if (data && data.ok && typeof data.url === 'string' && data.url) {
            void cacheSingleMediaUrl(data.url);
            return data.url;
          }
        }
      } catch (err) {
        if (err instanceof MediaSafetyError) {
          throw err;
        }
        // Fallback below if network temporarily unreachable
      }
    }

    // Offline fallback: read as data URL so offline mode continues to work
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Failed to read media file'));
      };
      reader.onerror = () => reject(new Error('Failed to read media file'));
      reader.readAsDataURL(fileOrBlob);
    });
  }

  /**
   * Probes actual playback duration of a video File/Blob or URL and formats as MM:SS (or H:MM:SS).
   */
  async probeVideoDuration(source: Blob | string): Promise<string> {
    if (typeof document === 'undefined') return '00:30';
    return new Promise<string>((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      let objectUrl: string | null = null;
      let settled = false;

      const finish = (seconds: number) => {
        if (settled) return;
        settled = true;
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
          objectUrl = null;
        }
        video.removeAttribute('src');
        video.load();
        if (!Number.isFinite(seconds) || seconds <= 0) {
          resolve('00:30');
          return;
        }
        const total = Math.max(1, Math.round(seconds));
        const hrs = Math.floor(total / 3600);
        const mins = Math.floor((total % 3600) / 60);
        const secs = total % 60;
        if (hrs > 0) {
          resolve(`${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
        } else {
          resolve(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
        }
      };

      const timeout = setTimeout(() => finish(30), 4500);

      video.onloadedmetadata = () => {
        if (video.duration === Infinity || Number.isNaN(video.duration)) {
          video.currentTime = 1e101;
          video.ontimeupdate = () => {
            video.ontimeupdate = null;
            clearTimeout(timeout);
            finish(video.currentTime || 30);
          };
        } else {
          clearTimeout(timeout);
          finish(video.duration);
        }
      };

      video.onerror = () => {
        clearTimeout(timeout);
        finish(30);
      };

      try {
        if (typeof source === 'string') {
          video.src = source;
        } else {
          objectUrl = URL.createObjectURL(source);
          video.src = objectUrl;
        }
      } catch {
        clearTimeout(timeout);
        finish(30);
      }
    });
  }

  /**
   * Probes video duration, pixel dimensions, and byte size to automatically classify
   * whether an uploaded video belongs in Small Video (Reels) or Long Video (Watch).
   */
  async probeVideoMetadata(file: File | Blob): Promise<{
    durationFormatted: string;
    durationSeconds: number;
    width: number;
    height: number;
    sizeBytes: number;
    autoFormat: 'reel' | 'watch';
  }> {
    const sizeBytes = file.size || 0;
    const formatSecs = (seconds: number): string => {
      const total = Math.max(1, Math.round(seconds));
      const hrs = Math.floor(total / 3600);
      const mins = Math.floor((total % 3600) / 60);
      const secs = total % 60;
      return hrs > 0
        ? `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    };

    if (typeof document === 'undefined') {
      return {
        durationFormatted: '00:30',
        durationSeconds: 30,
        width: 1080,
        height: 1920,
        sizeBytes,
        autoFormat: 'reel',
      };
    }

    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      let objectUrl: string | null = null;
      let settled = false;

      const finish = (rawSeconds: number, w: number, h: number) => {
        if (settled) return;
        settled = true;
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
          objectUrl = null;
        }
        video.removeAttribute('src');
        video.load();

        const durationSeconds =
          Number.isFinite(rawSeconds) && rawSeconds > 0 ? Math.max(1, Math.round(rawSeconds)) : 30;
        const width = w || 0;
        const height = h || 0;
        const sizeMb = sizeBytes / (1024 * 1024);
        const isVerticalOrSquare = width > 0 && height > 0 ? height >= width : false;

        // Automatic Small Video (Reel) vs Long Video (Watch) matching by duration + dimensions + file size:
        // - Up to 90s (and reasonable clip size <= 45 MB) => Small Video (Reel)
        // - Up to 180s vertical/square video (<= 60 MB) => Small Video (Reel)
        // - Longer duration or large widescreen video => Long Video (Watch)
        const isSmallVideo =
          (durationSeconds <= 90 && sizeMb <= 45) ||
          (durationSeconds <= 180 && isVerticalOrSquare && sizeMb <= 60);

        resolve({
          durationFormatted: formatSecs(durationSeconds),
          durationSeconds,
          width,
          height,
          sizeBytes,
          autoFormat: isSmallVideo ? 'reel' : 'watch',
        });
      };

      const timeout = setTimeout(() => finish(30, 0, 0), 4500);

      video.onloadedmetadata = () => {
        const w = video.videoWidth || 0;
        const h = video.videoHeight || 0;
        if (video.duration === Infinity || Number.isNaN(video.duration)) {
          video.currentTime = 1e101;
          video.ontimeupdate = () => {
            video.ontimeupdate = null;
            clearTimeout(timeout);
            finish(video.currentTime || 30, video.videoWidth || w, video.videoHeight || h);
          };
        } else {
          clearTimeout(timeout);
          finish(video.duration, w, h);
        }
      };

      video.onerror = () => {
        clearTimeout(timeout);
        finish(30, 0, 0);
      };

      try {
        objectUrl = URL.createObjectURL(file);
        video.src = objectUrl;
      } catch {
        clearTimeout(timeout);
        finish(30, 0, 0);
      }
    });
  }
  private persistGroups() {
    try {
      this.stampMapUpdates('g', this.groups);
      localStorage.setItem(STORAGE_KEYS.GROUPS, JSON.stringify(Array.from(this.groups.values())));
    } catch {}
    this.scheduleServerPush();
  }
  private persistConversations(skipServerPush = false) {
    try {
      this.stampMapUpdates('cv', this.conversations);
      localStorage.setItem(
        STORAGE_KEYS.CONVERSATIONS,
        JSON.stringify(Array.from(this.conversations.values()))
      );
    } catch {}
    if (!skipServerPush) {
      this.scheduleServerPush();
    }
  }
  private persistMessages(skipServerPush = false) {
    try {
      const obj: Record<string, Message[]> = {};
      this.messages.forEach((v, k) => (obj[k] = v));
      localStorage.setItem(STORAGE_KEYS.MESSAGES, JSON.stringify(obj));
    } catch {}
    if (!skipServerPush) {
      this.scheduleServerPush();
    }
  }
  private persistNotifications(skipServerPush = false) {
    try {
      this.stampMapUpdates('nt', this.notifications);
      localStorage.setItem(
        STORAGE_KEYS.NOTIFICATIONS,
        JSON.stringify(Array.from(this.notifications.values()))
      );
    } catch {}
    if (!skipServerPush) {
      this.scheduleServerPush();
    }
  }
  private persistStories() {
    try {
      this.stampMapUpdates('st', this.stories);
      localStorage.setItem(STORAGE_KEYS.STORIES, JSON.stringify(Array.from(this.stories.values())));
    } catch {}
    this.scheduleServerPush();
  }
  private persistMediaStars() {
    try {
      const obj: Record<string, any> = {};
      this.mediaStars.forEach((v, k) => {
        obj[k] = v;
      });
      localStorage.setItem(STORAGE_KEYS.MEDIA_STARS, JSON.stringify(obj));
    } catch {}
  }
  private persistPages() {
    try {
      this.stampMapUpdates('pg', this.pages);
      localStorage.setItem(STORAGE_KEYS.PAGES, JSON.stringify(Array.from(this.pages.values())));
    } catch {}
    this.scheduleServerPush();
  }
  private persistEvents() {
    try {
      this.stampMapUpdates('ev', this.events);
      localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(Array.from(this.events.values())));
    } catch {}
    this.scheduleServerPush();
  }
  private persistMarketplace() {
    try {
      this.stampMapUpdates('mk', this.marketplace);
      localStorage.setItem(
        STORAGE_KEYS.MARKETPLACE,
        JSON.stringify(Array.from(this.marketplace.values()))
      );
    } catch {}
    this.scheduleServerPush();
  }
  private persistPaymentConfig() {
    try {
      localStorage.setItem(STORAGE_KEYS.PAYMENT_CONFIG, JSON.stringify(this.paymentConfig));
    } catch {}
  }
  private persistPaymentRequests() {
    try {
      localStorage.setItem(STORAGE_KEYS.PAYMENT_REQUESTS, JSON.stringify(Array.from(this.paymentRequests.values())));
    } catch {}
  }
  private persistStarWithdrawals() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.STAR_WITHDRAWALS,
        JSON.stringify(Array.from(this.starWithdrawals.values()))
      );
    } catch {}
  }
  private persistCoinTransactions() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.COIN_TRANSACTIONS,
        JSON.stringify(this.coinTransactions.slice(0, 300))
      );
    } catch {}
  }

  // --- Auth & Session State ---
  isLoggedIn(): boolean {
    return !!this.currentUserId && this.users.has(this.currentUserId);
  }

  getCurrentUser(): User | null {
    if (!this.currentUserId) return null;
    return this.users.get(this.currentUserId) || null;
  }

  private convertBengaliToAscii(raw: string): string {
    if (!raw) return '';
    const bengaliDigits = '০১২৩৪৫৬৭৮৯';
    let out = '';
    for (const ch of raw) {
      const idx = bengaliDigits.indexOf(ch);
      out += idx !== -1 ? String(idx) : ch;
    }
    return out;
  }

  private canonicalizePhoneInput(raw: string): string {
    const ascii = this.convertBengaliToAscii(raw || '').trim();
    if (!ascii || ascii.includes('@') || /[a-zA-Z]/.test(ascii)) return '';
    const compact = ascii.replace(/[\s\-().]/g, '');
    if (!/^\+?[0-9]{8,15}$/.test(compact)) return '';
    const digitsOnly = compact.replace(/^\+/, '');
    if (digitsOnly.startsWith('8801') && digitsOnly.length === 13) {
      return digitsOnly.slice(2);
    }
    if (/^1[3-9][0-9]{8}$/.test(digitsOnly)) {
      return `0${digitsOnly}`;
    }
    if (compact.startsWith('+') && !digitsOnly.startsWith('01')) {
      return `+${digitsOnly}`;
    }
    return digitsOnly;
  }

  // Strict Login with Username, Phone, or Email (Offline fallback; online uses server-authoritative /api/auth/login)
  login(identifier: string, pass: string): { success: boolean; error?: string; user?: User } {
    const cleanId = this.convertBengaliToAscii(identifier).trim().toLowerCase();
    const cleanPass = pass.trim();

    if (!cleanId || !cleanPass) {
      return { success: false, error: 'Please enter your email, phone number, or @username and password.' };
    }

    const cleanHandle = this.normalizeUsername(cleanId);
    const canonicalPhone = this.canonicalizePhoneInput(cleanId);

    const found = Array.from(this.users.values()).find((u) => {
      const matchesEmail = u.email && u.email.toLowerCase() === cleanId;
      const matchesPhone =
        canonicalPhone && u.phone && this.canonicalizePhoneInput(u.phone) === canonicalPhone;
      const matchesUsername = cleanHandle && u.username && u.username.toLowerCase() === cleanHandle;
      return Boolean(matchesEmail || matchesPhone || matchesUsername);
    });

    if (!found) {
      return { success: false, error: 'No account found with this username, phone number, or email.' };
    }

    if (found.password && found.password !== cleanPass) {
      return { success: false, error: 'Incorrect password. Please try again.' };
    }

    if (found.accountStatus === 'banned') {
      return {
        success: false,
        error: `This account has been permanently banned. Reason: ${found.statusReason || 'Community Standards violation'}.`,
      };
    }

    if (found.accountStatus === 'suspended') {
      if (found.suspendedUntil && new Date(found.suspendedUntil).getTime() <= Date.now()) {
        found.accountStatus = 'active';
        found.suspendedUntil = undefined;
        this.users.set(found.id, { ...found });
        this.persistUsers(true);
      } else {
        return {
          success: false,
          error: `This account is temporarily suspended${
            found.suspendedUntil
              ? ` until ${new Date(found.suspendedUntil).toLocaleDateString('en-US')}`
              : ''
          }. Reason: ${found.statusReason || 'Policy review'}.`,
        };
      }
    }

    if (
      this.adminSettings.maintenanceMode &&
      found.role !== 'admin' &&
      !found.adminRole
    ) {
      return {
        success: false,
        error: this.adminSettings.maintenanceMessage || 'Platform is currently in maintenance mode.',
      };
    }

    this.currentUserId = found.id;
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, found.id);
    this.saveSessionSnapshot(found);
    this.connectRealtimeSocket();
    this.authenticateRealtimeSocket();
    dbEventBus.notify();
    void this.syncFromServer();
    return { success: true, user: found };
  }

  async loginAsync(
    identifier: string,
    pass: string
  ): Promise<{ success: boolean; error?: string; user?: User }> {
    const cleanId = this.convertBengaliToAscii(identifier).trim();
    const cleanPass = pass.trim();
    if (!cleanId || !cleanPass) {
      return {
        success: false,
        error: 'Please enter your email, phone number, or @username and password.',
      };
    }

    if (this.isBrowserOnline()) {
      const attemptServerLogin = async (): Promise<{
        networkOk: boolean;
        status: number;
        data: any;
      }> => {
        try {
          const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ identifier: cleanId, password: cleanPass }),
            cache: 'no-store',
          });
          if (!this.isJsonResponse(res)) {
            return { networkOk: false, status: res.status, data: null };
          }
          const data = await res.json().catch(() => null);
          return { networkOk: true, status: res.status, data };
        } catch {
          return { networkOk: false, status: 0, data: null };
        }
      };

      let result = await attemptServerLogin();

      // If account was just created offline on this browser and hasn't flushed yet, sync once and retry
      if (result.networkOk && result.status === 404 && this.users.size > 0) {
        const localMatch = this.login(cleanId, cleanPass);
        if (localMatch.success && localMatch.user) {
          await saveUserToCloudDirect(localMatch.user, cleanPass);
          await this.syncUsersNow(true);
          result = await attemptServerLogin();
          if (!result.networkOk || !result.data?.ok) {
            return localMatch;
          }
        }
      }

      if (result.networkOk && result.data) {
        if (result.data.ok && result.data.user) {
          if (Array.isArray(result.data.users)) {
            this.applyServerPayload({ users: result.data.users });
          }
          const serverUser = this.ensureUserIntegrity({
            ...result.data.user,
            isActive: true,
            lastActive: 'Active now',
          });
          if (
            this.adminSettings.maintenanceMode &&
            serverUser.role !== 'admin' &&
            !serverUser.adminRole
          ) {
            return {
              success: false,
              error:
                this.adminSettings.maintenanceMessage ||
                'Platform is currently in maintenance mode.',
            };
          }
          this.users.set(serverUser.id, serverUser);
          this.currentUserId = serverUser.id;
          try {
            localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, serverUser.id);
            localStorage.setItem('juktora_active_status', 'true');
          } catch {}
          this.saveSessionSnapshot(serverUser);
          this.isApplyingRemoteSync = true;
          this.persistUsers(false);
          this.isApplyingRemoteSync = false;
          this.connectRealtimeSocket();
          this.authenticateRealtimeSocket();
          dbEventBus.notify();
          void this.syncFromServer(true);
          return { success: true, user: serverUser };
        }
        if (result.data.error && result.status !== 404) {
          return { success: false, error: String(result.data.error) };
        }
      }

      // Direct Cloud Firestore login fallback (for static deployments / cross-environment accounts)
      const directAuth = await authenticateCloudUserDirect(
        cleanId,
        cleanPass,
        this.canonicalizePhoneInput(cleanId),
        this.normalizeUsername(cleanId)
      );
      if (directAuth.found) {
        if (!directAuth.ok || !directAuth.user) {
          return {
            success: false,
            error: directAuth.error || 'Incorrect password. Please try again.',
          };
        }
        const cloudUser = this.ensureUserIntegrity({
          ...directAuth.user,
          isActive: true,
          lastActive: 'Active now',
          updatedAtMs: Date.now(),
        });
        this.users.set(cloudUser.id, cloudUser);
        this.currentUserId = cloudUser.id;
        try {
          localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, cloudUser.id);
          localStorage.setItem('juktora_active_status', 'true');
        } catch {}
        this.saveSessionSnapshot(cloudUser);
        this.persistUsers(true);
        this.connectRealtimeSocket();
        this.authenticateRealtimeSocket();
        void saveUserToCloudDirect(cloudUser, cleanPass);
        void this.syncFromServer(true);
        dbEventBus.notify();
        return { success: true, user: cloudUser };
      }

      if (result.networkOk && result.data?.error) {
        return { success: false, error: String(result.data.error) };
      }
    }

    // Offline fallback using cached local credentials
    return this.login(cleanId, cleanPass);
  }

  normalizeUsername(raw: string): string {
    return this.convertBengaliToAscii(raw || '')
      .trim()
      .replace(/^@+\s*/, '')
      .toLowerCase()
      .replace(/[\s-]+/g, '_')
      .replace(/[^a-z0-9._]/g, '');
  }

  checkUsernameAvailability(
    rawUsername: string,
    excludeUserId?: string
  ): { valid: boolean; normalized: string; error?: string } {
    const normalized = this.normalizeUsername(rawUsername);
    if (!normalized) {
      return { valid: false, normalized: '', error: 'Please choose a username (use English letters, numbers, . or _).' };
    }
    if (normalized.length < 3) {
      return {
        valid: false,
        normalized,
        error: 'Username must be at least 3 characters (letters, numbers, . or _).',
      };
    }
    if (normalized.length > 24) {
      return {
        valid: false,
        normalized,
        error: 'Username cannot exceed 24 characters.',
      };
    }
    const taken = Array.from(this.users.values()).some(
      (u) => u.id !== excludeUserId && (u.username || '').toLowerCase() === normalized
    );
    if (taken) {
      return {
        valid: false,
        normalized,
        error: `@${normalized} is already taken. Try another username.`,
      };
    }
    return { valid: true, normalized };
  }

  // Strict Registration with Phone or Email + Custom Username + Optional Nickname
  register(
    name: string,
    identifier: string,
    pass: string,
    customUsername?: string,
    nickname?: string,
    city?: string,
    country?: string
  ): { success: boolean; error?: string; user?: User } {
    if (!this.adminSettings.allowNewRegistrations) {
      return {
        success: false,
        error: 'New account registrations are temporarily paused by the administrator.',
      };
    }

    const cleanName = name.trim();
    const cleanId = this.convertBengaliToAscii(identifier).trim();
    const cleanPass = pass.trim();
    const cleanNickname = nickname?.trim() || undefined;

    if (!cleanName) {
      return { success: false, error: 'Please enter your full name.' };
    }
    if (!cleanId) {
      return { success: false, error: 'Please enter your mobile number or email address.' };
    }
    const minPassLen = this.adminSettings.requireStrongPasswords ? 6 : 4;
    if (cleanPass.length < minPassLen) {
      return { success: false, error: `Password must be at least ${minPassLen} characters.` };
    }

    const isEmail = cleanId.includes('@') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanId);
    const canonicalPhone = !isEmail ? this.canonicalizePhoneInput(cleanId) : '';
    const isPhone = Boolean(canonicalPhone);

    if (!isEmail && !isPhone) {
      return {
        success: false,
        error: 'Please enter a valid mobile number (e.g. 017xxxxxxxx) or a valid email address.',
      };
    }

    // Check duplicate phone or email
    const duplicate = Array.from(this.users.values()).find((u) => {
      if (isEmail && u.email && u.email.toLowerCase() === cleanId.toLowerCase()) return true;
      if (isPhone && u.phone && this.canonicalizePhoneInput(u.phone) === canonicalPhone) return true;
      return false;
    });

    if (duplicate) {
      return {
        success: false,
        error: `This ${isEmail ? 'email address' : 'mobile number'} is already registered. You cannot create more than one account.`,
      };
    }

    let finalUsername = '';
    if (customUsername && customUsername.trim()) {
      const check = this.checkUsernameAvailability(customUsername);
      if (!check.valid) {
        return { success: false, error: check.error };
      }
      finalUsername = check.normalized;
    } else {
      const baseSlug = isEmail
        ? cleanId.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '_')
        : cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') ||
          `user_${canonicalPhone.replace(/\D/g, '').slice(-4) || Math.floor(Math.random() * 9000 + 1000)}`;
      let candidate =
        baseSlug.length >= 3
          ? baseSlug.slice(0, 20)
          : `user_${canonicalPhone.replace(/\D/g, '').slice(-4) || Math.floor(Math.random() * 9000 + 1000)}`;
      let suffix = 1;
      while (
        Array.from(this.users.values()).some((u) => (u.username || '').toLowerCase() === candidate)
      ) {
        candidate = `${baseSlug.slice(0, 18)}${suffix}`;
        suffix += 1;
      }
      finalUsername = candidate;
    }

    const isPrimaryOwner = isEmail && cleanId.toLowerCase() === SOLE_SUPER_ADMIN_EMAIL;
    const nowMs = Date.now();
    const newId = `user_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date(nowMs).toISOString();
    const cleanCity = city?.trim() || '';
    const cleanCountry = country?.trim() || 'Bangladesh';
    const resolvedLocation = cleanCity
      ? cleanCity.toLowerCase().includes(cleanCountry.toLowerCase())
        ? cleanCity
        : `${cleanCity}, ${cleanCountry}`
      : cleanCountry;

    const newUser: User = {
      id: newId,
      name: cleanName,
      nickname: cleanNickname,
      username: finalUsername,
      email: isEmail ? cleanId.toLowerCase() : undefined,
      phone: isPhone ? canonicalPhone : undefined,
      password: cleanPass,
      avatar: `https://images.unsplash.com/photo-${1534528741775 + Math.floor(Math.random() * 1000)}?w=150&auto=format&fit=crop&q=80`,
      coverPhoto: ASSETS.heroCover,
      bio: 'Member at Juktora community! 👋',
      location: resolvedLocation,
      country: cleanCountry,
      joinedDate: new Date(nowMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      createdAtIso: nowIso,
      updatedAtMs: nowMs,
      isActive: true,
      lastActive: 'Active now',
      friendIds: [],
      pendingIncomingRequestIds: [],
      pendingOutgoingRequestIds: [],
      starsBalance: 0,
      starsReceived: 0,
      starsWithdrawnTotal: 0,
      juktoraCoins: 0,
      totalUsdAdded: 0,
      receivedStarGifts: [],
      isNewlyRegistered: true,
      role: isPrimaryOwner ? 'admin' : 'user',
      adminRole: isPrimaryOwner ? 'super_admin' : undefined,
      accountStatus: 'active',
    };

    this.users.set(newId, newUser);
    this.currentUserId = newId;
    try {
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, newId);
      localStorage.setItem('juktora_active_status', 'true');
    } catch {}
    this.saveSessionSnapshot(newUser);
    this.connectRealtimeSocket();
    this.authenticateRealtimeSocket();
    // Immediately push new account to backend & pull all other registered accounts for Suggestions
    this.persistUsers(true);
    dbEventBus.notify();
    return { success: true, user: newUser };
  }

  async registerAsync(
    name: string,
    identifier: string,
    pass: string,
    customUsername?: string,
    nickname?: string,
    city?: string,
    country?: string
  ): Promise<{ success: boolean; error?: string; user?: User }> {
    if (!this.adminSettings.allowNewRegistrations) {
      return {
        success: false,
        error: 'New account registrations are temporarily paused by the administrator.',
      };
    }

    const minPassLen = this.adminSettings.requireStrongPasswords ? 6 : 4;
    if (pass.trim().length < minPassLen) {
      return { success: false, error: `Password must be at least ${minPassLen} characters.` };
    }

    const cleanCity = city?.trim() || '';
    const cleanCountry = country?.trim() || 'Bangladesh';
    const resolvedLocation = cleanCity
      ? cleanCity.toLowerCase().includes(cleanCountry.toLowerCase())
        ? cleanCity
        : `${cleanCity}, ${cleanCountry}`
      : cleanCountry;

    if (this.isBrowserOnline()) {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            identifier: this.convertBengaliToAscii(identifier).trim(),
            password: pass.trim(),
            username: customUsername?.trim() || '',
            nickname: nickname?.trim() || '',
            location: resolvedLocation,
            country: cleanCountry,
            coverPhoto: ASSETS.heroCover,
          }),
          cache: 'no-store',
        });
        const data = this.isJsonResponse(res) ? await res.json().catch(() => null) : null;
        if (data) {
          if (data.ok && data.user) {
            if (Array.isArray(data.users)) {
              this.applyServerPayload({ users: data.users });
            }
            const registeredUser = this.ensureUserIntegrity({
              ...data.user,
              location: data.user.location || resolvedLocation,
              country: data.user.country || cleanCountry,
              isActive: true,
              lastActive: 'Active now',
            });
            this.users.set(registeredUser.id, registeredUser);
            this.currentUserId = registeredUser.id;
            try {
              localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, registeredUser.id);
              localStorage.setItem('juktora_active_status', 'true');
            } catch {}
            this.saveSessionSnapshot(registeredUser);
            this.isApplyingRemoteSync = true;
            this.persistUsers(true);
            this.isApplyingRemoteSync = false;
            this.connectRealtimeSocket();
            this.authenticateRealtimeSocket();
            dbEventBus.notify();
            void this.syncFromServer(true);
            return { success: true, user: registeredUser };
          }
          if (data.error) {
            return { success: false, error: String(data.error) };
          }
        }
      } catch {
        // Network or static host error — fall through to direct Cloud Firestore registration below
      }

      // If /api/auth/register was unavailable (e.g. static hosting), check Cloud Firestore duplicates first
      const cleanRawId = this.convertBengaliToAscii(identifier).trim();
      const isEmail = cleanRawId.includes('@') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanRawId);
      const canonicalPhone = !isEmail ? this.canonicalizePhoneInput(cleanRawId) : '';
      const desiredHandle = customUsername?.trim() ? this.normalizeUsername(customUsername) : '';
      const cloudDup = await checkCloudUserDuplicateDirect({
        email: isEmail ? cleanRawId.toLowerCase() : undefined,
        phone: canonicalPhone || undefined,
        username: desiredHandle || undefined,
      });
      if (cloudDup.duplicateContact) {
        return {
          success: false,
          error: `This ${
            cloudDup.duplicateContact === 'email' ? 'email address' : 'mobile number'
          } is already registered. Please log in with your password.`,
        };
      }
      if (cloudDup.handleTaken && desiredHandle) {
        return {
          success: false,
          error: `@${desiredHandle} is already taken. Try another username.`,
        };
      }
    }

    const res = this.register(name, identifier, pass, customUsername, nickname, city, country);
    if (res.success && res.user) {
      if (this.isBrowserOnline()) {
        await saveUserToCloudDirect(res.user, pass.trim());
      }
      void this.syncUsersNow(true);
      void this.syncFromServer(true);
      dbEventBus.notify();
    }
    return res;
  }

  // Facebook-style "People You May Know" showing every registered/new user immediately (newest accounts first)
  getSuggestedUsers(limit = 200): User[] {
    const current = this.getCurrentUser();
    if (!current) return [];
    const blocked = new Set(current.blockedUserIds || []);
    const myFriends = new Set(current.friendIds || []);
    const incoming = new Set(current.pendingIncomingRequestIds || []);
    const outgoing = new Set(current.pendingOutgoingRequestIds || []);

    const candidates = Array.from(this.users.values()).filter((u) => {
      if (u.id === current.id) return false;
      if (u.accountStatus === 'banned' || u.accountStatus === 'suspended') return false;
      if (blocked.has(u.id) || this.isMutuallyIgnoredProfile(u.id)) return false;
      if (myFriends.has(u.id) || incoming.has(u.id) || outgoing.has(u.id)) return false;
      return true;
    });

    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    const now = Date.now();

    return candidates
      .sort((a, b) => {
        const aTime = this.getUserCreatedTimeMs(a);
        const bTime = this.getUserCreatedTimeMs(b);
        const aIsRecent =
          Boolean(a.isNewlyRegistered) || (aTime > 0 && now - aTime <= fourteenDaysMs);
        const bIsRecent =
          Boolean(b.isNewlyRegistered) || (bTime > 0 && now - bTime <= fourteenDaysMs);

        if (aIsRecent !== bIsRecent) return aIsRecent ? -1 : 1;
        if (bTime !== aTime) return bTime - aTime;

        const aMutual = (a.friendIds || []).filter((id) => myFriends.has(id)).length;
        const bMutual = (b.friendIds || []).filter((id) => myFriends.has(id)).length;
        if (bMutual !== aMutual) return bMutual - aMutual;
        return a.name.localeCompare(b.name);
      })
      .slice(0, limit);
  }

  logout() {
    this.currentUserId = null;
    try {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER_ID);
      localStorage.removeItem('juktora_session_user_v4');
      sessionStorage.removeItem('juktora_route_state_v2');
      sessionStorage.removeItem('juktora_friends_section_v1');
      sessionStorage.removeItem('juktora_messenger_contact_v1');
      sessionStorage.removeItem('juktora_admin_nav_v1');
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '/');
      }
    } catch {}
    this.authenticateRealtimeSocket();
    dbEventBus.notify();
  }

  // Admin verification with rate-limiting, session registration & audit logging
  loginAsAdmin(passOrPin: string): boolean {
    const u = this.getCurrentUser();
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : 'Browser Client';

    if (Date.now() < this.failedAdminAttempts.lockUntil) {
      this.recordAdminLogin({
        userId: u?.id || 'anonymous',
        userName: u?.name || 'Unauthenticated Visitor',
        role: 'unauthenticated',
        status: 'rate_limited',
        userAgent: ua,
        note: 'Blocked due to rate-limiting cooldown after repeated failed attempts',
      });
      return false;
    }

    const clean = passOrPin.trim();
    if (clean === 'admin123' || clean === '7890' || clean === 'juktora2026') {
      if (!u) return false;
      const isSoleOwner =
        u.id === SOLE_SUPER_ADMIN_ID ||
        (typeof u.email === 'string' && u.email.trim().toLowerCase() === SOLE_SUPER_ADMIN_EMAIL);
      if (!isSoleOwner && !u.adminRole) {
        return false;
      }
      const activeAdminRole: AdminRoleType = isSoleOwner ? 'super_admin' : u.adminRole!;
      this.failedAdminAttempts = { count: 0, lockUntil: 0 };
      u.role = 'admin';
      u.adminRole = activeAdminRole;
      this.users.set(u.id, { ...u });
      this.persistUsers();

      const sessionId = `sess_${u.id}`;
      const now = new Date().toISOString();
      this.adminSessions.set(sessionId, {
        id: sessionId,
        adminId: u.id,
        adminName: u.name,
        role: activeAdminRole,
        startedAt: now,
        lastActiveAt: now,
        userAgent: ua,
        isActive: true,
      });
      this.persistAdminCollection(
        STORAGE_KEYS.ADMIN_SESSIONS,
        Array.from(this.adminSessions.values())
      );

      this.recordAdminLogin({
        userId: u.id,
        userName: u.name,
        role: activeAdminRole,
        status: 'success',
        userAgent: ua,
        note: 'Authenticated via security key',
      });

      this.logAdminAction({
        action: 'Admin Portal Unlocked',
        category: 'auth',
        targetType: 'user',
        targetId: u.id,
        targetLabel: u.name,
        reason: 'Valid administrator security credential verified',
      });

      dbEventBus.notify();
      return true;
    }

    this.failedAdminAttempts.count += 1;
    if (this.failedAdminAttempts.count >= 5) {
      this.failedAdminAttempts.lockUntil = Date.now() + 60_000;
      this.createSecurityAlert(
        'high',
        'Repeated Failed Admin Authentication Attempts',
        `5 consecutive failed admin unlock attempts detected from account "${u?.name || 'Unknown'}". Rate-limit lock engaged for 60 seconds.`
      );
    }

    this.recordAdminLogin({
      userId: u?.id || 'anonymous',
      userName: u?.name || 'Unknown User',
      role: 'unauthenticated',
      status: 'failed',
      userAgent: ua,
      note: `Invalid security key attempt (${this.failedAdminAttempts.count}/5)`,
    });
    dbEventBus.notify();
    return false;
  }

  isAdminRateLimited(): { locked: boolean; secondsRemaining: number } {
    if (Date.now() < this.failedAdminAttempts.lockUntil) {
      return {
        locked: true,
        secondsRemaining: Math.ceil((this.failedAdminAttempts.lockUntil - Date.now()) / 1000),
      };
    }
    return { locked: false, secondsRemaining: 0 };
  }

  // --- Dark Mode (Always Dark Mode as requested) ---
  isDarkMode(): boolean {
    return true;
  }
  toggleDarkMode(): boolean {
    this.darkMode = true;
    document.documentElement.classList.add('dark');
    return true;
  }

  // --- Language (English & Bengali Support) ---
  getLanguage(): Language {
    return this.language;
  }
  setLanguage(lang: Language) {
    const next: Language = lang === 'bn' ? 'bn' : 'en';
    this.language = next;
    localStorage.setItem(STORAGE_KEYS.LANGUAGE, next);
    document.documentElement.lang = next;
    dbEventBus.notify();
  }
  toggleLanguage(): Language {
    const next: Language = this.language === 'en' ? 'bn' : 'en';
    this.setLanguage(next);
    return next;
  }

  getAllUsers(): User[] {
    return Array.from(this.users.values());
  }
  getUser(userId: string): User | undefined {
    return this.users.get(userId);
  }

  toggleActiveStatus(active: boolean): boolean {
    const current = this.getCurrentUser();
    if (!current) return false;
    current.isActive = active;
    current.lastActive = active ? 'Active now' : 'Offline';
    this.users.set(current.id, { ...current });
    localStorage.setItem('juktora_active_status', String(active));
    this.persistUsers();
    dbEventBus.notify();
    return active;
  }

  isLiteMode(): boolean {
    return this.liteMode;
  }
  setLiteMode(enabled: boolean) {
    this.liteMode = Boolean(enabled);
    try {
      localStorage.setItem(STORAGE_KEYS.LITE_MODE, String(this.liteMode));
    } catch {}
    dbEventBus.notify();
  }
  toggleLiteMode() {
    this.setLiteMode(!this.liteMode);
  }

  // --- Profile & Customization ---
  updateUserProfile(userId: string, data: Partial<User>): User | null {
    const user = this.users.get(userId);
    if (!user) return null;

    const isSelf = this.currentUserId === userId;
    const activePref = localStorage.getItem('juktora_active_status');
    const keepActive = isSelf ? activePref !== 'false' : user.isActive;

    const updatedUser: User = {
      ...user,
      ...data,
      id: user.id, // prevent ID change
      isActive: keepActive,
      lastActive: keepActive ? 'Active now' : user.lastActive,
      updatedAtMs: Date.now(),
    };

    this.users.set(userId, updatedUser);
    if (isSelf) {
      try {
        localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, userId);
      } catch {}
      this.saveSessionSnapshot(updatedUser);
    }
    this.persistUsers(true);
    dbEventBus.notify();
    return updatedUser;
  }

  // --- Verification Purchase (Meta Verified Style - Blue, Green, Red) ---
  purchaseVerifiedBadge(userId: string, badgeType: 'blue' | 'green' | 'red' = 'blue', paymentMethod = 'bKash'): boolean {
    const user = this.users.get(userId);
    if (!user) return false;
    user.isVerified = true;
    user.verifiedBadgeType = badgeType;
    user.verifiedPurchasedAt = new Date().toISOString();
    this.users.set(userId, { ...user });
    this.persistUsers();
    dbEventBus.notify();
    return true;
  }

  // --- Monetization Purchase for Profile or Page ---
  purchaseMonetization(
    targetType: 'profile' | 'page',
    targetId: string,
    planId: string
  ): boolean {
    if (targetType === 'profile') {
      const user = this.users.get(targetId);
      if (!user) return false;
      user.isMonetized = true;
      user.monetizationPlan = planId;
      user.earnings = (user.earnings || 0) + 12450;
      this.users.set(targetId, { ...user });
      this.persistUsers();
      dbEventBus.notify();
      return true;
    } else {
      const page = this.pages.get(targetId);
      if (!page) return false;
      page.isMonetized = true;
      page.monetizationPlan = planId;
      page.earnings = (page.earnings || 0) + 18900;
      this.pages.set(targetId, { ...page });
      this.persistPages();
      dbEventBus.notify();
      return true;
    }
  }

  getMonetizationPackages(): MonetizationPackage[] {
    const stored = localStorage.getItem('juktora_monetization_packages');
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        // fallback
      }
    }
    return DEFAULT_MONETIZATION_PACKAGES;
  }

  addMonetizationPackage(pkg: MonetizationPackage) {
    const current = this.getMonetizationPackages();
    const updated = [pkg, ...current];
    localStorage.setItem('juktora_monetization_packages', JSON.stringify(updated));
    dbEventBus.notify();
  }

  // --- Post Boosting ---
  boostPost(postId: string, budget: number, durationDays = 7): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    post.isBoosted = true;
    post.boostBudget = (post.boostBudget || 0) + budget;
    post.boostReach = (post.boostReach || 0) + budget * 35;
    this.posts.set(postId, { ...post });
    this.persistPosts();
    dbEventBus.notify();
    return true;
  }

  // --- Group Boosting ---
  boostGroup(groupId: string, budget: number): boolean {
    const group = this.groups.get(groupId);
    if (!group) return false;
    group.isBoosted = true;
    group.boostExpiresAt = 'Active · 7 Days Featured';
    this.groups.set(groupId, { ...group });
    this.persistGroups();
    dbEventBus.notify();
    return true;
  }

  // --- Event Boosting ---
  boostEvent(eventId: string, budget: number): boolean {
    const ev = this.events.get(eventId);
    if (!ev) return false;
    ev.isBoosted = true;
    ev.boostStatus = 'active';
    ev.boostBudget = (ev.boostBudget || 0) + budget;
    ev.boostReach = (ev.boostReach || 0) + budget * 40;
    ev.boostExpiresAt = 'Sponsored · Featured Event';
    this.events.set(eventId, { ...ev });
    this.persistEvents();
    dbEventBus.notify();
    return true;
  }

  // --- Instant Boost with Juktora Coins ($1 = 1 Coin = ৳120 Boost Value) ---
  boostWithJuktoraCoins(params: {
    type: 'post' | 'group' | 'event';
    targetId: string;
    budgetBdt: number;
    costCoins?: number;
    title: string;
  }): { success: boolean; error?: string; remainingCoins?: number } {
    const user = this.getCurrentUser();
    if (!user) {
      return { success: false, error: 'Please log in first.' };
    }
    const costCoins =
      typeof params.costCoins === 'number' && params.costCoins > 0
        ? Math.round(params.costCoins * 100) / 100
        : Math.max(1, Math.round((params.budgetBdt / USD_TO_BDT_RATE) * 100) / 100);
    const currentCoins = Math.round((user.juktoraCoins || 0) * 100) / 100;
    if (currentCoins < costCoins) {
      return {
        success: false,
        error:
          this.language === 'bn'
            ? `আপনার কাছে পর্যাপ্ত যুক্তরা কয়েন নেই (${currentCoins} কয়েন আছে, প্রয়োজন ${costCoins} কয়েন)।`
            : `Not enough Juktora Coins (${currentCoins} available, ${costCoins} required).`,
      };
    }

    let applied = false;
    if (params.type === 'post') {
      applied = this.boostPost(params.targetId, params.budgetBdt);
    } else if (params.type === 'group') {
      applied = this.boostGroup(params.targetId, params.budgetBdt);
    } else if (params.type === 'event') {
      applied = this.boostEvent(params.targetId, params.budgetBdt);
    }

    if (!applied) {
      return { success: false, error: 'Target item not found for boosting.' };
    }

    user.juktoraCoins = Math.round((currentCoins - costCoins) * 100) / 100;
    this.users.set(user.id, { ...user });
    this.persistUsers();

    const tx: CoinTransaction = {
      id: `ctx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      type: 'boost_spend',
      coinsDelta: -costCoins,
      description: `Boosted ${params.type}: "${params.title.slice(0, 32)}" (-${costCoins} Coin${costCoins === 1 ? '' : 's'})`,
      createdAt: new Date().toISOString(),
    };
    this.coinTransactions = [tx, ...this.coinTransactions].slice(0, 300);
    this.persistCoinTransactions();

    dbEventBus.notify();
    return { success: true, remainingCoins: user.juktoraCoins };
  }

  // --- Payment Gateways & Manual Verification Approvals (bKash / Nagad / Rocket / Bank Transfer) ---
  getPaymentGatewayConfig(): PaymentGatewayConfig {
    return { ...this.paymentConfig };
  }

  getPaymentConfig(): PaymentGatewayConfig {
    return this.getPaymentGatewayConfig();
  }

  updatePaymentGatewayConfig(config: PaymentGatewayConfig): void {
    if (!this.hasAdminPermission('manage_monetization') && !this.hasAdminPermission('approve_payments')) {
      return;
    }
    this.paymentConfig = { ...config };
    this.persistPaymentConfig();
    this.logAdminAction({
      action: 'Updated Payment Gateway Configuration',
      category: 'finance',
      targetType: 'payment_gateway',
      targetId: 'gateways',
      targetLabel: 'bKash / Nagad / Rocket / Bank Transfer',
      reason: 'Updated receiving merchant numbers and instructions',
    });
    dbEventBus.notify();
  }

  createPaymentRequest(data: {
    userId: string;
    userName: string;
    userAvatar: string;
    serviceType: PaymentServiceType;
    packageId?: string;
    badgeType?: 'blue' | 'green' | 'red';
    targetPostId?: string;
    targetPageId?: string;
    targetGroupId?: string;
    targetEventId?: string;
    starsAmount?: number;
    usdAmount?: number;
    juktoraCoinsAmount?: number;
    baseAmount?: number;
    sendMoneyFee?: number;
    serviceTitle: string;
    amount: number;
    paymentMethod: PaymentMethod;
    senderPhone: string;
    transactionId: string;
    referenceNote?: string;
    screenshotDataUrl?: string;
  }): PaymentRequest {
    const newReq: PaymentRequest = {
      id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...data,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.paymentRequests.set(newReq.id, newReq);
    this.persistPaymentRequests();
    dbEventBus.notify();
    return newReq;
  }

  private fulfillPaymentService(req: PaymentRequest): void {
    if (req.serviceType === 'verification') {
      const targetUser = this.users.get(req.userId);
      if (targetUser) {
        targetUser.isVerified = true;
        targetUser.verifiedBadgeType = req.badgeType || 'blue';
        targetUser.verifiedPurchasedAt = new Date().toISOString();
        this.users.set(targetUser.id, { ...targetUser });
        this.persistUsers();
      }
    } else if (req.serviceType === 'monetization') {
      if (req.targetPageId) {
        const page = this.pages.get(req.targetPageId);
        if (page) {
          page.isMonetized = true;
          page.monetizationPlan = req.packageId;
          page.earnings = (page.earnings || 0) + 18500;
          this.pages.set(page.id, { ...page });
          this.persistPages();
        }
      } else {
        const user = this.users.get(req.userId);
        if (user) {
          user.isMonetized = true;
          user.monetizationPlan = req.packageId;
          user.earnings = (user.earnings || 0) + 12450;
          this.users.set(user.id, { ...user });
          this.persistUsers();
        }
      }
    } else if (req.serviceType === 'boost_post' || req.serviceType === 'boost_event') {
      const baseBudget = req.baseAmount || req.amount;
      if (req.targetEventId) {
        const ev = this.events.get(req.targetEventId);
        if (ev) {
          ev.isBoosted = true;
          ev.boostStatus = 'active';
          ev.boostBudget = (ev.boostBudget || 0) + baseBudget;
          ev.boostReach = (ev.boostReach || 0) + baseBudget * 40;
          ev.boostExpiresAt = 'Sponsored · Featured Event';
          this.events.set(ev.id, { ...ev });
          this.persistEvents();
        }
      } else if (req.targetPostId) {
        const post = this.posts.get(req.targetPostId);
        if (post) {
          post.isBoosted = true;
          post.boostBudget = (post.boostBudget || 0) + baseBudget;
          post.boostReach = (post.boostReach || 0) + baseBudget * 50;
          this.posts.set(post.id, { ...post });
          this.persistPosts();
        }
      } else if (req.targetGroupId) {
        const group = this.groups.get(req.targetGroupId);
        if (group) {
          group.isBoosted = true;
          group.boostExpiresAt = 'Active · Featured Campaign';
          this.groups.set(group.id, { ...group });
          this.persistGroups();
        }
      }
    } else if (req.serviceType === 'stars_purchase') {
      const targetUser = this.users.get(req.userId);
      if (targetUser) {
        const creditStars =
          req.starsAmount ||
          STAR_PACKAGES.find((p) => p.id === req.packageId)?.stars ||
          Math.max(10, Math.round(req.baseAmount || req.amount));
        targetUser.starsBalance = (targetUser.starsBalance || 0) + creditStars;
        this.users.set(targetUser.id, { ...targetUser });
        this.persistUsers();
      }
    } else if (req.serviceType === 'coin_topup') {
      const targetUser = this.users.get(req.userId);
      if (targetUser) {
        const usdAdded =
          req.usdAmount ||
          Math.max(1, Math.round(((req.baseAmount || req.amount) / USD_TO_BDT_RATE) * 100) / 100);
        const creditCoins =
          req.juktoraCoinsAmount ||
          Math.max(0.01, Math.round(usdAdded * COINS_PER_USD * 100) / 100);
        targetUser.juktoraCoins =
          Math.round(((targetUser.juktoraCoins || 0) + creditCoins) * 100) / 100;
        targetUser.totalUsdAdded = Math.round(((targetUser.totalUsdAdded || 0) + usdAdded) * 100) / 100;
        this.users.set(targetUser.id, { ...targetUser });
        this.persistUsers();

        const tx: CoinTransaction = {
          id: `ctx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          userId: targetUser.id,
          type: 'dollar_add',
          coinsDelta: creditCoins,
          usdAmount: usdAdded,
          description: `Added $${usdAdded} USD → +${creditCoins} Juktora Coin${creditCoins === 1 ? '' : 's'} ($1 = 1 Coin)`,
          createdAt: new Date().toISOString(),
        };
        this.coinTransactions = [tx, ...this.coinTransactions].slice(0, 300);
        this.persistCoinTransactions();
      }
    } else if (req.serviceType === 'external_link_share') {
      // Permit is issued via /api/links/pay-share after screenshot verification
    }
  }

  async submitAndVerifyScreenshotPayment(data: {
    userId: string;
    userName: string;
    userAvatar: string;
    serviceType: PaymentServiceType;
    packageId?: string;
    badgeType?: 'blue' | 'green' | 'red';
    targetPostId?: string;
    targetPageId?: string;
    targetGroupId?: string;
    targetEventId?: string;
    starsAmount?: number;
    usdAmount?: number;
    juktoraCoinsAmount?: number;
    baseAmount: number;
    sendMoneyFee: number;
    serviceTitle: string;
    amount: number;
    paymentMethod: PaymentMethod;
    senderPhone?: string;
    transactionId?: string;
    referenceNote?: string;
    screenshotVerifyDataUrl: string;
    screenshotThumbnailUrl: string;
    screenshotMimeType?: string;
    screenshotFingerprint: string;
  }): Promise<PaymentRequest> {
    const nowIso = new Date().toISOString();
    const isBn = this.language === 'bn';
    const expectedReceiver =
      data.paymentMethod === 'bank'
        ? this.paymentConfig.bankTransfer.accountNumber
        : this.paymentConfig[data.paymentMethod]?.number || '01883239867';

    const cleanUserTrx = (data.transactionId || '').trim().toUpperCase();
    const cleanSenderPhone = (data.senderPhone || '').trim();

    // Helper to record & notify on immediate duplicate detection
    const createRejectedDuplicate = (reasonBn: string, reasonEn: string, trxLabel: string): PaymentRequest => {
      const rejectedOrder: PaymentRequest = {
        id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: data.userId,
        userName: data.userName,
        userAvatar: data.userAvatar,
        serviceType: data.serviceType,
        packageId: data.packageId,
        badgeType: data.badgeType,
        targetPostId: data.targetPostId,
        targetPageId: data.targetPageId,
        targetGroupId: data.targetGroupId,
        targetEventId: data.targetEventId,
        starsAmount: data.starsAmount,
        usdAmount: data.usdAmount,
        juktoraCoinsAmount: data.juktoraCoinsAmount,
        baseAmount: data.baseAmount,
        sendMoneyFee: data.sendMoneyFee,
        serviceTitle: data.serviceTitle,
        amount: data.amount,
        paymentMethod: data.paymentMethod,
        senderPhone: cleanSenderPhone || '—',
        transactionId: trxLabel || 'DUPLICATE',
        referenceNote: data.referenceNote,
        screenshotDataUrl: data.screenshotThumbnailUrl,
        screenshotFingerprint: data.screenshotFingerprint,
        aiVerification: {
          verified: false,
          confidence: 100,
          reasonBn,
          reasonEn,
          checkedAt: nowIso,
        },
        rejectionReason: isBn ? reasonBn : reasonEn,
        status: 'rejected',
        createdAt: nowIso,
        reviewedAt: nowIso,
        reviewedByAdminId: 'ai_verifier',
        adminNote: reasonEn,
      };
      this.paymentRequests.set(rejectedOrder.id, rejectedOrder);
      this.persistPaymentRequests();

      this.addNotification({
        recipientId: data.userId,
        senderId: data.userId,
        type: 'payment_rejected',
        customText: isBn ? `❌ ${reasonBn}` : `❌ ${reasonEn}`,
      });

      dbEventBus.notify();
      return rejectedOrder;
    };

    // Anti-duplicate check 1: Exact same screenshot already used in an approved payment
    const existingApproved = Array.from(this.paymentRequests.values()).filter(
      (r) => r.status === 'approved'
    );
    if (
      data.screenshotFingerprint &&
      existingApproved.some((r) => r.screenshotFingerprint === data.screenshotFingerprint)
    ) {
      return createRejectedDuplicate(
        'পেমেন্ট অ্যাপ্রুভ করা হয়নি: এই স্ক্রিনশটটি আগে একবার জমা দিয়ে পেমেন্ট অ্যাপ্রুভ নেওয়া হয়েছে। অনুগ্রহ করে নতুন পেমেন্টের সাকসেস স্ক্রিনশট জমা দিন।',
        'Payment not approved: This exact payment screenshot has already been used for a previously approved order. Please submit a new payment receipt.',
        cleanUserTrx || 'USED-RECEIPT'
      );
    }

    // Anti-duplicate check 2: User-typed TrxID already used in an approved payment
    if (
      cleanUserTrx.length >= 4 &&
      existingApproved.some((r) => r.transactionId.toUpperCase() === cleanUserTrx)
    ) {
      return createRejectedDuplicate(
        `পেমেন্ট অ্যাপ্রুভ করা হয়নি: এই Transaction ID (${cleanUserTrx}) আগে একবার ব্যবহার করে অ্যাপ্রুভ নেওয়া হয়েছে।`,
        `Payment not approved: Transaction ID (${cleanUserTrx}) has already been used on a previously approved payment.`,
        cleanUserTrx
      );
    }

    // Call Server-Side Gemini Vision AI Screenshot Verifier
    let aiResult: {
      approved: boolean;
      detectedMethod?: string;
      detectedReceiver?: string;
      detectedAmount?: number;
      detectedTrxId?: string;
      detectedSender?: string;
      confidence?: number;
      reasonBn: string;
      reasonEn: string;
    };

    try {
      const resp = await fetch('/api/payments/verify-screenshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: data.screenshotVerifyDataUrl,
          mimeType: data.screenshotMimeType || 'image/jpeg',
          expectedReceiverNumber: expectedReceiver,
          expectedAmount: data.amount,
          baseAmount: data.baseAmount,
          sendMoneyFee: data.sendMoneyFee,
          expectedMethod: data.paymentMethod,
          serviceTitle: data.serviceTitle,
          userProvidedTrxId: cleanUserTrx,
          userProvidedSenderPhone: cleanSenderPhone,
        }),
      });
      const json = await resp.json();
      aiResult = {
        approved: Boolean(json.approved),
        detectedMethod: json.detectedMethod,
        detectedReceiver: json.detectedReceiver,
        detectedAmount: json.detectedAmount,
        detectedTrxId: json.detectedTrxId,
        detectedSender: json.detectedSender,
        confidence: json.confidence,
        reasonBn:
          json.reasonBn ||
          'পেমেন্ট অ্যাপ্রুভ করা হয়নি: স্ক্রিনশটটি যাচাই করা সম্ভব হয়নি।',
        reasonEn:
          json.reasonEn ||
          'Payment not approved: Could not verify the uploaded payment screenshot.',
      };
    } catch {
      aiResult = {
        approved: false,
        reasonBn:
          'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হওয়ায় স্ক্রিনশটটি যাচাই করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
        reasonEn:
          'Network error while verifying screenshot with AI. Please try submitting again.',
      };
    }

    // Anti-duplicate check 3: Extracted TrxID from screenshot already used in an approved payment
    const extractedTrx = (aiResult.detectedTrxId || cleanUserTrx || '').trim().toUpperCase();
    if (
      aiResult.approved &&
      extractedTrx.length >= 4 &&
      existingApproved.some((r) => r.transactionId.toUpperCase() === extractedTrx)
    ) {
      aiResult.approved = false;
      aiResult.reasonBn = `পেমেন্ট অ্যাপ্রুভ করা হয়নি: স্ক্রিনশটের Transaction ID (${extractedTrx}) আগে একবার ব্যবহার করে পেমেন্ট অ্যাপ্রুভ নেওয়া হয়েছে।`;
      aiResult.reasonEn = `Payment not approved: The Transaction ID (${extractedTrx}) visible in this screenshot was already used for a previous order.`;
    }

    const finalTrxId =
      extractedTrx ||
      `SCR-${Date.now().toString().slice(-6)}`;
    const finalSender =
      cleanSenderPhone ||
      (aiResult.detectedSender ? aiResult.detectedSender.trim() : '') ||
      'Screenshot Verified';

    const isApproved = Boolean(aiResult.approved);

    const newReq: PaymentRequest = {
      id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: data.userId,
      userName: data.userName,
      userAvatar: data.userAvatar,
      serviceType: data.serviceType,
      packageId: data.packageId,
      badgeType: data.badgeType,
      targetPostId: data.targetPostId,
      targetPageId: data.targetPageId,
      targetGroupId: data.targetGroupId,
      targetEventId: data.targetEventId,
      starsAmount: data.starsAmount,
      usdAmount: data.usdAmount,
      juktoraCoinsAmount: data.juktoraCoinsAmount,
      baseAmount: data.baseAmount,
      sendMoneyFee: data.sendMoneyFee,
      serviceTitle: data.serviceTitle,
      amount: data.amount,
      paymentMethod: data.paymentMethod,
      senderPhone: finalSender,
      transactionId: finalTrxId,
      referenceNote: data.referenceNote,
      screenshotDataUrl: data.screenshotThumbnailUrl,
      screenshotFingerprint: data.screenshotFingerprint,
      aiVerification: {
        verified: isApproved,
        confidence: aiResult.confidence,
        detectedReceiver: aiResult.detectedReceiver,
        detectedAmount: aiResult.detectedAmount,
        detectedMethod: aiResult.detectedMethod,
        detectedTrxId: aiResult.detectedTrxId,
        detectedSender: aiResult.detectedSender,
        reasonBn: aiResult.reasonBn,
        reasonEn: aiResult.reasonEn,
        checkedAt: nowIso,
      },
      rejectionReason: isApproved
        ? undefined
        : isBn
        ? aiResult.reasonBn
        : aiResult.reasonEn,
      status: isApproved ? 'approved' : 'rejected',
      createdAt: nowIso,
      reviewedAt: nowIso,
      reviewedByAdminId: 'ai_verifier',
      adminNote: isApproved ? aiResult.reasonEn : `AI Rejected: ${aiResult.reasonEn}`,
    };

    this.paymentRequests.set(newReq.id, newReq);

    const resolvedTargetView: NotificationItem['targetView'] =
      data.serviceType === 'stars_purchase' || data.serviceType === 'coin_topup'
        ? 'stars'
        : data.targetGroupId
        ? 'group'
        : data.targetPostId
        ? 'post'
        : data.targetEventId
        ? 'event'
        : data.targetPageId
        ? 'page'
        : 'profile';

    if (isApproved) {
      this.fulfillPaymentService(newReq);
      this.addNotification({
        recipientId: data.userId,
        senderId: data.userId,
        type: 'payment_approved',
        postId: data.targetPostId,
        groupId: data.targetGroupId,
        pageId: data.targetPageId,
        eventId: data.targetEventId,
        targetView: resolvedTargetView,
        customText: isBn
          ? `✅ পেমেন্ট অ্যাপ্রুভ হয়েছে (${data.serviceTitle})! ${aiResult.reasonBn}`
          : `✅ Payment Approved (${data.serviceTitle})! ${aiResult.reasonEn}`,
      });
    } else {
      this.addNotification({
        recipientId: data.userId,
        senderId: data.userId,
        type: 'payment_rejected',
        postId: data.targetPostId,
        groupId: data.targetGroupId,
        pageId: data.targetPageId,
        eventId: data.targetEventId,
        targetView: resolvedTargetView,
        customText: isBn
          ? `❌ ${aiResult.reasonBn}`
          : `❌ ${aiResult.reasonEn}`,
      });
    }

    this.persistPaymentRequests();

    const auditEntry: AdminAuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      adminId: 'ai_verifier',
      adminName: 'AI Screenshot Verifier',
      adminRole: 'finance_manager',
      action: isApproved
        ? `AI Approved Payment Screenshot (${newReq.serviceTitle})`
        : `AI Rejected Payment Screenshot (${newReq.serviceTitle})`,
      category: 'finance',
      targetType: 'payment_request',
      targetId: newReq.id,
      targetLabel: `${newReq.userName} — ${finalTrxId}`,
      reason: aiResult.reasonEn,
      createdAt: nowIso,
    };
    this.auditLogs = [auditEntry, ...this.auditLogs].slice(0, 500);
    try {
      localStorage.setItem(STORAGE_KEYS.ADMIN_AUDIT_LOGS, JSON.stringify(this.auditLogs));
    } catch {}

    dbEventBus.notify();
    return newReq;
  }

  getPaymentRequests(): PaymentRequest[] {
    return Array.from(this.paymentRequests.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  getPaymentRequestsForUser(userId: string): PaymentRequest[] {
    return Array.from(this.paymentRequests.values())
      .filter((r) => r.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  approvePaymentRequest(requestId: string, adminNote?: string): boolean {
    if (!this.hasAdminPermission('approve_payments')) return false;
    const req = this.paymentRequests.get(requestId);
    const admin = this.getCurrentUser();
    if (!req || req.status === 'approved') return false;

    req.status = 'approved';
    req.reviewedAt = new Date().toISOString();
    req.reviewedByAdminId = admin?.id || 'admin';
    req.rejectionReason = undefined;
    if (adminNote) req.adminNote = adminNote;

    this.fulfillPaymentService(req);

    this.paymentRequests.set(req.id, { ...req });
    this.persistPaymentRequests();

    const isBn = this.language === 'bn';
    this.addNotification({
      recipientId: req.userId,
      senderId: admin?.id || req.userId,
      type: 'payment_approved',
      customText: isBn
        ? `✅ আপনার পেমেন্ট (৳${req.amount.toLocaleString()} - ${req.serviceTitle}) অ্যাপ্রুভ করা হয়েছে এবং সার্ভিস চালু হয়েছে!`
        : `✅ Your payment (৳${req.amount.toLocaleString()} for ${req.serviceTitle}) has been approved and activated!`,
    });

    this.logAdminAction({
      action: `Approved Payment (${req.serviceTitle})`,
      category: 'finance',
      targetType: 'payment_request',
      targetId: req.id,
      targetLabel: `${req.userName} — TrxID: ${req.transactionId}`,
      reason: adminNote || `Verified ${req.paymentMethod.toUpperCase()} payment (${req.amount})`,
    });
    dbEventBus.notify();
    return true;
  }

  getUserStarsBalance(userId?: string): number {
    const target = userId ? this.users.get(userId) : this.getCurrentUser();
    return target?.starsBalance || 0;
  }

  getMediaStars(targetId: string): {
    count: number;
    gifts: {
      id: string;
      senderId: string;
      senderName: string;
      senderAvatar: string;
      stars: number;
      message?: string;
      createdAt: string;
    }[];
  } {
    const stored = this.mediaStars.get(targetId);
    const post = this.posts.get(targetId);
    if (stored) {
      return stored;
    }
    if (post && (post.starsCount || post.starGifts?.length)) {
      return {
        count: post.starsCount || 0,
        gifts: post.starGifts || [],
      };
    }
    return { count: 0, gifts: [] };
  }

  sendStarsGift(params: {
    targetId: string;
    targetType: 'post' | 'photo' | 'video' | 'reel' | 'long_video' | 'live' | 'profile';
    recipientId?: string;
    recipientName?: string;
    stars: number;
    message?: string;
  }): { success: boolean; error?: string; remainingBalance?: number; totalTargetStars?: number } {
    const sender = this.getCurrentUser();
    if (!sender) {
      return { success: false, error: 'Please log in to send Stars.' };
    }
    const cleanStars = Math.floor(Number(params.stars) || 0);
    if (cleanStars <= 0) {
      return { success: false, error: 'Select a valid Star gift amount.' };
    }
    const currentBalance = sender.starsBalance || 0;
    if (currentBalance < cleanStars) {
      return {
        success: false,
        error: `Insufficient Stars balance (${currentBalance} ⭐). Buy Stars first to send this gift.`,
      };
    }

    // Deduct from sender's giftable Stars balance
    sender.starsBalance = currentBalance - cleanStars;
    this.users.set(sender.id, { ...sender });

    const nowIso = new Date().toISOString();
    const giftEntry: StarReceivedGift = {
      id: `stargift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: sender.id,
      senderName: sender.name,
      senderAvatar: sender.avatar,
      stars: cleanStars,
      message: params.message?.trim() || undefined,
      targetId: params.targetId,
      targetType: params.targetType,
      createdAt: nowIso,
    };

    // Resolve recipient user by ID, post authorId, profile targetId, or name/username fallback
    const post = this.posts.get(params.targetId);
    let effectiveRecipientId =
      params.recipientId ||
      post?.authorId ||
      (params.targetType === 'profile' && this.users.has(params.targetId) ? params.targetId : undefined);

    if (!effectiveRecipientId && params.recipientName) {
      const needle = params.recipientName.trim().toLowerCase().replace(/^@+/, '');
      const matched = Array.from(this.users.values()).find(
        (u) => u.name.toLowerCase() === needle || u.username.toLowerCase() === needle
      );
      if (matched) effectiveRecipientId = matched.id;
    }

    if (effectiveRecipientId && this.users.has(effectiveRecipientId)) {
      const recipient = this.users.get(effectiveRecipientId)!;
      if (recipient.id !== sender.id) {
        recipient.starsReceived = (recipient.starsReceived || 0) + cleanStars;
        recipient.earnings = (recipient.earnings || 0) + cleanStars;
        recipient.receivedStarGifts = [
          giftEntry,
          ...(recipient.receivedStarGifts || []),
        ].slice(0, 100);
        this.users.set(recipient.id, { ...recipient });
      } else {
        // Self-gift (e.g. testing on own post/live) credits received Stars wallet too
        const selfUser = this.users.get(sender.id)!;
        selfUser.starsReceived = (selfUser.starsReceived || 0) + cleanStars;
        selfUser.receivedStarGifts = [
          giftEntry,
          ...(selfUser.receivedStarGifts || []),
        ].slice(0, 100);
        this.users.set(sender.id, { ...selfUser });
      }
    }
    this.persistUsers();

    const existingMedia = this.getMediaStars(params.targetId);
    const updatedMedia = {
      count: existingMedia.count + cleanStars,
      gifts: [giftEntry, ...existingMedia.gifts].slice(0, 50),
    };
    this.mediaStars.set(params.targetId, updatedMedia);
    this.persistMediaStars();

    if (post) {
      post.starsCount = updatedMedia.count;
      post.starGifts = updatedMedia.gifts;
      this.posts.set(post.id, { ...post });
      this.persistPosts();
    }

    if (effectiveRecipientId && effectiveRecipientId !== sender.id && this.users.has(effectiveRecipientId)) {
      const isBn = this.language === 'bn';
      this.addNotification({
        recipientId: effectiveRecipientId,
        senderId: sender.id,
        type: 'post_like',
        postId: post?.id,
        groupId: post?.groupId,
        targetView: post ? 'post' : 'stars',
        customText: isBn
          ? `আপনাকে ${cleanStars} ⭐ স্টার গিফট পাঠিয়েছেন${params.message ? `: "${params.message.trim()}"` : '!'} (আপনার Stars অপশনে জমা হয়েছে)`
          : `sent you ${cleanStars} ⭐ Stars${params.message ? `: "${params.message.trim()}"` : '!'} (added to your Stars wallet)`,
      });
    }

    dbEventBus.notify();
    return {
      success: true,
      remainingBalance: this.users.get(sender.id)?.starsBalance || 0,
      totalTargetStars: updatedMedia.count,
    };
  }

  getReceivedStarGifts(userId?: string): StarReceivedGift[] {
    const target = userId ? this.users.get(userId) : this.getCurrentUser();
    if (!target) return [];
    return target.receivedStarGifts || [];
  }

  getUserStarWithdrawals(userId?: string): StarWithdrawalRequest[] {
    const target = userId ? this.users.get(userId) : this.getCurrentUser();
    if (!target) return [];
    return Array.from(this.starWithdrawals.values())
      .filter((w) => w.userId === target.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  sellStarsAndWithdraw(params: {
    stars: number;
    method: 'bkash' | 'nagad' | 'rocket';
    accountNumber: string;
  }): { success: boolean; error?: string; request?: StarWithdrawalRequest } {
    const user = this.getCurrentUser();
    const isBn = this.language === 'bn';
    if (!user) {
      return { success: false, error: isBn ? 'অনুগ্রহ করে আগে লগইন করুন।' : 'Please log in first.' };
    }

    const cleanStars = Math.floor(Number(params.stars) || 0);
    if (cleanStars < 20) {
      return {
        success: false,
        error: isBn
          ? 'উইথড্র করার জন্য কমপক্ষে ২০ স্টার (৳২০) বিক্রি করতে হবে।'
          : 'Minimum 20 Stars (৳20 BDT) required to sell & withdraw.',
      };
    }

    const cleanAccount = params.accountNumber.trim().replace(/[\s-]/g, '');
    if (!/^01[3-9]\d{8,9}$/.test(cleanAccount)) {
      return {
        success: false,
        error: isBn
          ? 'সঠিক বিকাশ/নগদ/রকেট মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।'
          : 'Please enter a valid bKash/Nagad/Rocket number (e.g. 017XXXXXXXX).',
      };
    }

    const availableReceived = user.starsReceived || 0;
    if (availableReceived < cleanStars) {
      return {
        success: false,
        error: isBn
          ? `আপনার প্রাপ্ত স্টার ব্যালেন্স পর্যাপ্ত নয় (${availableReceived} ⭐ আছে)।`
          : `Insufficient received Stars (${availableReceived} ⭐ available).`,
      };
    }

    const amountBdt = cleanStars; // 1 Star = ৳1 BDT
    const nowIso = new Date().toISOString();
    const payoutId = `payout_star_${Date.now()}`;
    const reqId = `swd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    user.starsReceived = availableReceived - cleanStars;
    user.starsWithdrawnTotal = (user.starsWithdrawnTotal || 0) + amountBdt;
    this.users.set(user.id, { ...user });
    this.persistUsers();

    const withdrawal: StarWithdrawalRequest = {
      id: reqId,
      payoutId,
      userId: user.id,
      userName: user.name,
      userAvatar: user.avatar,
      starsSold: cleanStars,
      amountBdt,
      method: params.method,
      accountNumber: cleanAccount,
      status: 'pending',
      createdAt: nowIso,
    };
    this.starWithdrawals.set(reqId, withdrawal);
    this.persistStarWithdrawals();

    // Also record in Admin Payouts ledger so administrators can disburse & mark Paid
    const payoutRecord: PayoutRecord = {
      id: payoutId,
      recipientId: user.id,
      recipientName: user.name,
      amount: amountBdt,
      method: params.method,
      accountDetails: `${cleanAccount} (${cleanStars} ⭐ Stars Sold)`,
      status: 'pending',
      createdAt: nowIso,
    };
    this.payouts.set(payoutId, payoutRecord);
    this.persistAdminCollection(STORAGE_KEYS.ADMIN_PAYOUTS, Array.from(this.payouts.values()));

    this.addNotification({
      recipientId: user.id,
      senderId: user.id,
      type: 'payment_approved',
      targetView: 'stars',
      customText: isBn
        ? `💸 আপনার ${cleanStars} ⭐ স্টার বিক্রি (৳${amountBdt.toLocaleString()} - ${params.method.toUpperCase()} ${cleanAccount}) উইথড্র রিকোয়েস্ট জমা হয়েছে!`
        : `💸 Your withdrawal request for ${cleanStars} ⭐ Stars (৳${amountBdt.toLocaleString()} via ${params.method.toUpperCase()} ${cleanAccount}) has been submitted!`,
    });

    dbEventBus.notify();
    return { success: true, request: withdrawal };
  }

  convertBetweenWallets(params: {
    from: WalletCurrencyType;
    to: WalletCurrencyType;
    amount: number;
  }): {
    success: boolean;
    error?: string;
    starsReceived?: number;
    starsBalance?: number;
    juktoraCoins?: number;
    debitedAmount?: number;
    creditedAmount?: number;
  } {
    const user = this.getCurrentUser();
    const isBn = this.language === 'bn';
    if (!user) {
      return { success: false, error: isBn ? 'আগে লগইন করুন।' : 'Please log in first.' };
    }

    const { from, to, amount } = params;
    if (from === to) {
      return {
        success: false,
        error: isBn
          ? 'আলাদা দুটি ওয়ালেট নির্বাচন করুন।'
          : 'Please choose two different wallets to convert between.',
      };
    }

    const rawAmount = Number(amount) || 0;
    if (rawAmount <= 0) {
      return {
        success: false,
        error: isBn ? 'সঠিক পরিমাণ লিখুন।' : 'Please enter a valid amount.',
      };
    }

    const curReceived = Math.max(0, Math.floor(user.starsReceived || 0));
    const curGiftable = Math.max(0, Math.floor(user.starsBalance || 0));
    const curCoins = Math.max(0, Number((user.juktoraCoins || 0).toFixed(4)));

    const walletLabelEn: Record<WalletCurrencyType, string> = {
      received_stars: 'Received Stars',
      giftable_stars: 'Giftable Stars',
      juktora_coins: 'Juktora Coins',
    };

    // Case 1 & 2: Received Stars <-> Giftable Stars (1:1 instant conversion)
    if (
      (from === 'received_stars' && to === 'giftable_stars') ||
      (from === 'giftable_stars' && to === 'received_stars')
    ) {
      const cleanStars = Math.floor(rawAmount);
      if (cleanStars < 1) {
        return {
          success: false,
          error: isBn ? 'কমপক্ষে ১ স্টার লিখুন।' : 'Minimum 1 Star required.',
        };
      }

      const available = from === 'received_stars' ? curReceived : curGiftable;
      if (available < cleanStars) {
        return {
          success: false,
          error: isBn
            ? `পর্যাপ্ত স্টার নেই (${available.toLocaleString()} ⭐ উপলব্ধ)।`
            : `Not enough Stars (${available.toLocaleString()} ⭐ available).`,
        };
      }

      if (from === 'received_stars') {
        user.starsReceived = curReceived - cleanStars;
        user.starsBalance = curGiftable + cleanStars;
      } else {
        user.starsBalance = curGiftable - cleanStars;
        user.starsReceived = curReceived + cleanStars;
      }

      this.users.set(user.id, { ...user });
      this.persistUsers(true);

      const tx: CoinTransaction = {
        id: `ctx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        type: from === 'received_stars' ? 'received_to_giftable' : 'giftable_to_received',
        coinsDelta: 0,
        starsAmount: cleanStars,
        fromWallet: from,
        toWallet: to,
        description: `Converted ${cleanStars.toLocaleString()} ⭐ (${walletLabelEn[from]} → ${walletLabelEn[to]})`,
        createdAt: new Date().toISOString(),
      };
      this.coinTransactions = [tx, ...this.coinTransactions].slice(0, 300);
      this.persistCoinTransactions();

      dbEventBus.notify();
      return {
        success: true,
        starsReceived: user.starsReceived,
        starsBalance: user.starsBalance,
        juktoraCoins: user.juktoraCoins || 0,
        debitedAmount: cleanStars,
        creditedAmount: cleanStars,
      };
    }

    // Case 3 & 4: (Received Stars OR Giftable Stars) -> Juktora Coins
    if (
      (from === 'received_stars' || from === 'giftable_stars') &&
      to === 'juktora_coins'
    ) {
      const cleanStars = Math.floor(rawAmount);
      if (cleanStars < 1) {
        return {
          success: false,
          error: isBn
            ? `কমপক্ষে ১ স্টার দিন (${STARS_PER_COIN} ⭐ = ১ যুক্তরা কয়েন)।`
            : `Minimum 1 Star required (${STARS_PER_COIN} ⭐ = 1 Juktora Coin).`,
        };
      }

      const available = from === 'received_stars' ? curReceived : curGiftable;
      if (available < cleanStars) {
        return {
          success: false,
          error: isBn
            ? `পর্যাপ্ত স্টার নেই (${available.toLocaleString()} ⭐ উপলব্ধ)।`
            : `Not enough Stars (${available.toLocaleString()} ⭐ available).`,
        };
      }

      const coinsCredited = Number((cleanStars / STARS_PER_COIN).toFixed(4));
      if (from === 'received_stars') {
        user.starsReceived = curReceived - cleanStars;
      } else {
        user.starsBalance = curGiftable - cleanStars;
      }
      user.juktoraCoins = Number((curCoins + coinsCredited).toFixed(4));

      this.users.set(user.id, { ...user });
      this.persistUsers(true);

      const tx: CoinTransaction = {
        id: `ctx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        type: 'stars_to_coin',
        coinsDelta: coinsCredited,
        starsAmount: cleanStars,
        fromWallet: from,
        toWallet: 'juktora_coins',
        description: `Converted ${cleanStars.toLocaleString()} ⭐ (${walletLabelEn[from]}) → +${coinsCredited} Juktora Coin${coinsCredited === 1 ? '' : 's'}`,
        createdAt: new Date().toISOString(),
      };
      this.coinTransactions = [tx, ...this.coinTransactions].slice(0, 300);
      this.persistCoinTransactions();

      dbEventBus.notify();
      return {
        success: true,
        starsReceived: user.starsReceived,
        starsBalance: user.starsBalance,
        juktoraCoins: user.juktoraCoins,
        debitedAmount: cleanStars,
        creditedAmount: coinsCredited,
      };
    }

    // Case 5 & 6: Juktora Coins -> (Giftable Stars OR Received Stars)
    if (
      from === 'juktora_coins' &&
      (to === 'giftable_stars' || to === 'received_stars')
    ) {
      const cleanCoins = Number(rawAmount.toFixed(4));
      if (curCoins + 1e-6 < cleanCoins) {
        return {
          success: false,
          error: isBn
            ? `আপনার কাছে পর্যাপ্ত যুক্তরা কয়েন নেই (${curCoins} কয়েন উপলব্ধ)।`
            : `Insufficient Juktora Coins (${curCoins} available).`,
        };
      }

      const starsCredited = Math.floor(cleanCoins * STARS_PER_COIN + 0.05);
      if (starsCredited < 1) {
        const minCoin = Number((1 / STARS_PER_COIN).toFixed(4));
        return {
          success: false,
          error: isBn
            ? `কমপক্ষে ১ স্টার সমপরিমাণ কয়েন (${minCoin} কয়েন) দিন (১ কয়েন = ${STARS_PER_COIN} ⭐)।`
            : `Enter at least ${minCoin} Coin (= 1 ⭐ Star; 1 Coin = ${STARS_PER_COIN} ⭐).`,
        };
      }

      const coinsDebited = Math.min(curCoins, cleanCoins);
      user.juktoraCoins = Math.max(0, Number((curCoins - coinsDebited).toFixed(4)));
      if (to === 'giftable_stars') {
        user.starsBalance = curGiftable + starsCredited;
      } else {
        user.starsReceived = curReceived + starsCredited;
      }

      this.users.set(user.id, { ...user });
      this.persistUsers(true);

      const tx: CoinTransaction = {
        id: `ctx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        type: 'coin_to_stars',
        coinsDelta: -coinsDebited,
        starsAmount: starsCredited,
        fromWallet: 'juktora_coins',
        toWallet: to,
        description: `Converted ${coinsDebited} Juktora Coin${coinsDebited === 1 ? '' : 's'} → +${starsCredited.toLocaleString()} ⭐ (${walletLabelEn[to]})`,
        createdAt: new Date().toISOString(),
      };
      this.coinTransactions = [tx, ...this.coinTransactions].slice(0, 300);
      this.persistCoinTransactions();

      dbEventBus.notify();
      return {
        success: true,
        starsReceived: user.starsReceived,
        starsBalance: user.starsBalance,
        juktoraCoins: user.juktoraCoins,
        debitedAmount: coinsDebited,
        creditedAmount: starsCredited,
      };
    }

    return { success: false, error: 'Unsupported conversion pair.' };
  }

  convertStarsToJuktoraCoins(
    stars: number,
    source: 'received' | 'balance' = 'received'
  ): { success: boolean; error?: string; juktoraCoins?: number; coinsCredited?: number } {
    const res = this.convertBetweenWallets({
      from: source === 'received' ? 'received_stars' : 'giftable_stars',
      to: 'juktora_coins',
      amount: stars,
    });
    return {
      success: res.success,
      error: res.error,
      juktoraCoins: res.juktoraCoins,
      coinsCredited: res.creditedAmount,
    };
  }

  convertJuktoraCoinsToStars(
    coins: number,
    target: 'balance' | 'received' = 'balance'
  ): {
    success: boolean;
    error?: string;
    starsBalance?: number;
    starsReceived?: number;
    juktoraCoins?: number;
    starsCredited?: number;
  } {
    const res = this.convertBetweenWallets({
      from: 'juktora_coins',
      to: target === 'received' ? 'received_stars' : 'giftable_stars',
      amount: coins,
    });
    return {
      success: res.success,
      error: res.error,
      starsBalance: res.starsBalance,
      starsReceived: res.starsReceived,
      juktoraCoins: res.juktoraCoins,
      starsCredited: res.creditedAmount,
    };
  }

  getCoinTransactions(userId?: string): CoinTransaction[] {
    const target = userId ? this.users.get(userId) : this.getCurrentUser();
    if (!target) return [];
    return this.coinTransactions.filter((t) => t.userId === target.id);
  }

  rejectPaymentRequest(requestId: string, adminNote?: string): boolean {
    if (!this.hasAdminPermission('approve_payments')) return false;
    const req = this.paymentRequests.get(requestId);
    const admin = this.getCurrentUser();
    if (!req) return false;

    const reasonText =
      adminNote?.trim() ||
      (this.language === 'bn'
        ? 'সঠিক অ্যাকাউন্টে টাকা জমা হওয়ার প্রমাণ মেলেনি।'
        : 'Payment could not be verified in the designated account.');

    req.status = 'rejected';
    req.reviewedAt = new Date().toISOString();
    req.reviewedByAdminId = admin?.id || 'admin';
    req.rejectionReason = reasonText;
    req.adminNote = reasonText;

    this.paymentRequests.set(req.id, { ...req });
    this.persistPaymentRequests();

    const isBn = this.language === 'bn';
    this.addNotification({
      recipientId: req.userId,
      senderId: admin?.id || req.userId,
      type: 'payment_rejected',
      customText: isBn
        ? `❌ আপনার পেমেন্ট (${req.serviceTitle}) অ্যাপ্রুভ করা হয়নি। কারণ: ${reasonText}`
        : `❌ Your payment (${req.serviceTitle}) was not approved. Reason: ${reasonText}`,
    });

    this.logAdminAction({
      action: `Rejected Payment (${req.serviceTitle})`,
      category: 'finance',
      targetType: 'payment_request',
      targetId: req.id,
      targetLabel: `${req.userName} — TrxID: ${req.transactionId}`,
      reason: reasonText,
    });

    dbEventBus.notify();
    return true;
  }

  // --- Posts ---
  getPosts(filterGroupId?: string): Post[] {
    const current = this.getCurrentUser();
    const blockedUsers = new Set(current?.blockedUserIds || []);
    const blockedPages = new Set(current?.blockedPageIds || []);
    const nowMs = Date.now();

    const hiddenIds = new Set(current?.hiddenPostIds || []);
    const snoozedMap = current?.snoozedAuthors || {};

    let list = Array.from(this.posts.values()).filter((p) => {
      if (p.moderationStatus === 'removed') return false;
      if (hiddenIds.has(p.id)) return false;
      if (p.authorId !== current?.id) {
        const snoozeUntil = snoozedMap[p.authorId];
        if (typeof snoozeUntil === 'number' && snoozeUntil > nowMs) return false;
      }
      const author = this.users.get(p.authorId);
      if (author?.accountStatus === 'banned') return false;
      if (author?.accountStatus === 'suspended') {
        if (author.suspendedUntil && new Date(author.suspendedUntil).getTime() <= nowMs) {
          author.accountStatus = 'active';
          author.suspendedUntil = undefined;
          this.users.set(author.id, { ...author });
        } else {
          return false;
        }
      }
      if (blockedUsers.has(p.authorId)) return false;
      if (
        current &&
        p.authorId !== current.id &&
        !current.friendIds.includes(p.authorId) &&
        this.isMutuallyIgnoredProfile(p.authorId)
      ) {
        return false;
      }
      if (p.pageId && blockedPages.has(p.pageId)) return false;
      if (p.pageId && this.pages.get(p.pageId)?.isRestricted) return false;
      if (p.groupId && this.groups.get(p.groupId)?.isRestricted) return false;
      return true;
    });
    if (filterGroupId) {
      list = list.filter((p) => p.groupId === filterGroupId);
      return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    // ALGORITHM: Intelligent Social Feed Ranking
    // 1. Posts from friends and followed users / pages always appear in feed
    // 2. Boosted posts appear up to their chosen target reach (budget / impressions)
    // 3. Posts with more likes, comments, and shares spread virally to more users
    const myFriends = new Set(current?.friendIds || []);
    const myFollowing = new Set(current?.followingIds || []);

    const scorePostForViewer = (p: Post): number => {
      const isMine = current ? p.authorId === current.id : false;
      const isFriend = current ? myFriends.has(p.authorId) : false;
      const isFollowing = current ? myFollowing.has(p.authorId) || (p.pageId && myFollowing.has(p.pageId)) : false;

      // Base relationship weight
      let score = 0;
      if (isMine) score += 300;
      if (isFriend) score += 250;
      if (isFollowing) score += 200;

      // Privacy check: 'friends' only visible to author and actual friends
      if (p.privacy === 'friends' && !isMine && !isFriend) {
        return -999999;
      }
      if (p.privacy === 'only_me' && !isMine) {
        return -999999;
      }

      // Boost sponsorship weight: Exactly proportional to chosen target budget/reach
      if (p.isBoosted && p.boostStatus === 'active') {
        const boostBudget = Number(p.boostBudget) || 100;
        const targetReach = Number(p.boostReach) || boostBudget * 10;
        score += Math.min(600, 150 + targetReach / 20);
      }

      // Virality & Engagement Multiplier: Likes, Comments, Shares propel post to more people!
      const totalLikes = Object.keys(p.reactions || {}).length;
      const totalComments = p.commentsCount || (Array.isArray(p.comments) ? p.comments.length : 0);
      const totalShares = p.sharesCount || 0;
      const engagementScore = totalLikes * 8 + totalComments * 15 + totalShares * 25;
      score += engagementScore;

      // Freshness recency decay
      const ageHours = Math.max(0, (nowMs - new Date(p.createdAt).getTime()) / 3_600_000);
      const recencyBoost = Math.max(0, 120 - ageHours * 3);
      score += recencyBoost;

      // Feed preference adjustment
      if (p.feedPreference === 'interested') score += 100;
      if (p.feedPreference === 'not_interested') score -= 250;

      return score;
    };

    return list
      .filter((p) => scorePostForViewer(p) > -900000)
      .sort((a, b) => scorePostForViewer(b) - scorePostForViewer(a));
  }

  private dispatchPostCreateToServer(post: Post, permitToken?: string) {
    if (typeof window === 'undefined') return;
    if (!this.isBrowserOnline()) {
      this.markPendingOfflineSync(true);
      return;
    }
    void (async () => {
      try {
        const res = await fetch('/api/posts/create', {
          method: 'POST',
          headers: this.getViewerHeaders({
            'Content-Type': 'application/json',
            Accept: 'application/json',
          }),
          body: JSON.stringify({
            post,
            permitToken: permitToken || post.externalLinkPermitToken || '',
          }),
        });
        if (res.status === 402) {
          // Server rejected unpaid external link
          this.posts.delete(post.id);
          this.persistPosts();
          dbEventBus.notify();
          return;
        }
        if (res.ok && this.isJsonResponse(res)) {
          const data = await res.json();
          if (data?.ok && data.post) {
            this.applyServerPayload({ posts: [data.post] });
            if (data.post.mediaUrl) void cacheSingleMediaUrl(data.post.mediaUrl);
            return;
          }
        }
      } catch {}
      void savePostToCloudDirect(post);
    })();
  }

  private dispatchPostUpdateToServer(post: Post, permitToken?: string) {
    if (typeof window === 'undefined') return;
    if (!this.isBrowserOnline()) {
      this.markPendingOfflineSync(true);
      return;
    }
    const actorId = this.getCurrentUser()?.id || post.authorId;
    void (async () => {
      try {
        const res = await fetch('/api/posts/update', {
          method: 'POST',
          headers: this.getViewerHeaders({
            'Content-Type': 'application/json',
            Accept: 'application/json',
          }),
          body: JSON.stringify({
            post,
            actorId,
            permitToken: permitToken || post.externalLinkPermitToken || '',
          }),
        });
        if (res.ok && this.isJsonResponse(res)) {
          const data = await res.json();
          if (data?.ok && data.post) {
            this.applyServerPayload({ posts: [data.post] });
            return;
          }
        }
      } catch {}
      void savePostToCloudDirect(post);
    })();
  }

  createPost(data: {
    content: string;
    videoTitle?: string;
    videoDescription?: string;
    videoCategory?: string;
    videoFormat?: 'reel' | 'watch' | 'feed';
    activityType?: 'profile_photo' | 'cover_photo';
    mediaUrl?: string;
    mediaType?: 'image' | 'video';
    mediaDuration?: string;
    zipAttachment?: ZipAttachmentMeta;
    isLiveStream?: boolean;
    backgroundGradient?: string;
    feeling?: string;
    location?: string;
    privacy?: 'public' | 'friends' | 'only_me';
    groupId?: string;
    pageId?: string;
    taggedUserIds?: string[];
    productLink?: { title: string; url: string; price?: string };
    externalLinkPaid?: boolean;
    externalLinkPermitToken?: string;
  }): Post | null {
    const user = this.getCurrentUser();
    if (!user) return null;

    const nowMs = Date.now();
    // Keep the posting user permanently active and logged in just like Facebook
    const activePref = localStorage.getItem('juktora_active_status');
    user.isActive = activePref === 'false' ? false : true;
    user.lastActive = user.isActive ? 'Active now' : 'Offline';
    user.updatedAtMs = nowMs;
    this.users.set(user.id, { ...user });
    try {
      localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, user.id);
    } catch {}
    this.saveSessionSnapshot(user);

    const newPost: Post = {
      id: `post_${nowMs}_${Math.random().toString(36).substring(2, 7)}`,
      authorId: user.id,
      content: data.content,
      videoTitle: data.videoTitle?.trim() || undefined,
      videoDescription: data.videoDescription?.trim() || undefined,
      videoCategory: data.videoCategory?.trim() || undefined,
      videoFormat: data.videoFormat,
      activityType: data.activityType,
      mediaUrl: data.mediaUrl,
      mediaType: data.mediaType || (data.mediaUrl ? 'image' : undefined),
      mediaDuration: data.mediaDuration,
      zipAttachment: data.zipAttachment,
      allowDownload: false,
      isLiveStream: data.isLiveStream,
      backgroundGradient: data.backgroundGradient,
      feeling: data.feeling,
      location: data.location,
      privacy: data.privacy || 'public',
      createdAt: new Date(nowMs).toISOString(),
      updatedAtMs: nowMs,
      groupId: data.groupId,
      pageId: data.pageId,
      taggedUserIds: data.taggedUserIds,
      productLink: data.productLink,
      externalLinkPaid: Boolean(data.externalLinkPaid || data.externalLinkPermitToken),
      reactions: {},
      commentsCount: 0,
      sharesCount: 0,
      comments: [],
    };

    this.posts.set(newPost.id, newPost);
    this.persistPosts(true);
    this.dispatchPostCreateToServer(newPost, data.externalLinkPermitToken);
    if (newPost.mediaUrl) void cacheSingleMediaUrl(newPost.mediaUrl);
    if (newPost.zipAttachment?.url) void cacheSingleMediaUrl(newPost.zipAttachment.url);

    const isBn = this.language === 'bn';

    // Notify group members when a post is published inside a Group
    if (data.groupId) {
      const grp = this.groups.get(data.groupId);
      if (grp) {
        grp.memberIds.forEach((memberId) => {
          if (memberId !== user.id) {
            this.addNotification({
              recipientId: memberId,
              senderId: user.id,
              type: 'group_post',
              groupId: grp.id,
              postId: newPost.id,
              targetView: 'group',
              customText: isBn
                ? `"${grp.name}" গ্রুপে একটি নতুন পোস্ট শেয়ার করেছেন।`
                : `posted in "${grp.name}".`,
            });
          }
        });
      }
    }

    // Notify tagged friends in the post
    if (data.taggedUserIds && data.taggedUserIds.length > 0) {
      data.taggedUserIds.forEach((tid) => {
        if (tid !== user.id && this.users.has(tid)) {
          this.addNotification({
            recipientId: tid,
            senderId: user.id,
            type: 'post_like',
            postId: newPost.id,
            groupId: data.groupId,
            targetView: 'post',
            customText: isBn
              ? 'একটি পোস্টে আপনাকে ট্যাগ করেছেন।'
              : 'tagged you in a post.',
          });
        }
      });
    }

    dbEventBus.notify();
    return newPost;
  }

  updatePost(postId: string, data: Partial<Post>, permitToken?: string): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    const updated: Post = {
      ...post,
      ...data,
      id: post.id,
      externalLinkPaid: Boolean(post.externalLinkPaid || data.externalLinkPaid || permitToken),
      updatedAtMs: Date.now(),
    };
    this.posts.set(postId, updated);
    this.persistPosts(true);
    this.dispatchPostUpdateToServer(updated, permitToken);
    dbEventBus.notify();
    return true;
  }

  togglePinPost(postId: string): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    post.isPinned = !post.isPinned;
    this.posts.set(postId, { ...post });
    this.persistPosts();
    dbEventBus.notify();
    return !!post.isPinned;
  }

  togglePostAiContent(postId: string): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    post.isAiContent = !post.isAiContent;
    this.posts.set(postId, { ...post });
    this.persistPosts();
    dbEventBus.notify();
    return !!post.isAiContent;
  }

  togglePostNotifications(postId: string): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    post.notificationsMuted = !post.notificationsMuted;
    this.posts.set(postId, { ...post });
    this.persistPosts();
    dbEventBus.notify();
    return !!post.notificationsMuted;
  }

  toggleHideFromProfile(postId: string): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    post.hiddenFromProfile = !post.hiddenFromProfile;
    this.posts.set(postId, { ...post });
    this.persistPosts();
    dbEventBus.notify();
    return !!post.hiddenFromProfile;
  }

  toggleArchivePost(postId: string): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    post.isArchived = !post.isArchived;
    this.posts.set(postId, { ...post });
    this.persistPosts();
    dbEventBus.notify();
    return !!post.isArchived;
  }

  togglePostDownloadPermission(postId: string): boolean {
    const post = this.posts.get(postId);
    const current = this.getCurrentUser();
    if (!post || !current || post.authorId !== current.id) return false;
    post.allowDownload = !post.allowDownload;
    post.updatedAtMs = Date.now();
    this.posts.set(postId, { ...post });
    this.persistPosts(true);
    dbEventBus.notify();
    return !!post.allowDownload;
  }

  setPostFeedPreference(postId: string, preference: 'interested' | 'not_interested' | null): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    post.feedPreference = preference;
    this.posts.set(postId, { ...post });
    this.persistPosts();
    dbEventBus.notify();
    return true;
  }

  setPostProductLink(
    postId: string,
    productLink?: { title: string; url: string; price?: string },
    permitToken?: string
  ): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    post.productLink = productLink;
    if (permitToken) post.externalLinkPaid = true;
    post.updatedAtMs = Date.now();
    const updated = { ...post };
    this.posts.set(postId, updated);
    this.persistPosts(true);
    this.dispatchPostUpdateToServer(updated, permitToken);
    dbEventBus.notify();
    return true;
  }

  setPostCommentPrivacy(postId: string, privacy: 'public' | 'friends' | 'established' | 'mentioned'): boolean {
    const post = this.posts.get(postId);
    if (!post) return false;
    post.commentPrivacy = privacy;
    this.posts.set(postId, { ...post });
    this.persistPosts();
    dbEventBus.notify();
    return true;
  }

  reactToPost(postId: string, reaction: ReactionType) {
    const post = this.posts.get(postId);
    const user = this.getCurrentUser();
    if (!post || !user) return;

    if (post.reactions[user.id] === reaction) {
      delete post.reactions[user.id];
    } else {
      post.reactions[user.id] = reaction;
      if (post.authorId !== user.id) {
        this.addNotification({
          recipientId: post.authorId,
          senderId: user.id,
          type: 'post_like',
          postId: post.id,
          groupId: post.groupId,
          targetView: 'post',
          reactionType: reaction,
        });
      }
    }
    this.posts.set(postId, { ...post });
    this.persistPosts();
    dbEventBus.notify();
  }

  addComment(
    postId: string,
    text: string,
    parentCommentId?: string,
    permitToken?: string
  ): Comment | null {
    const post = this.posts.get(postId);
    const user = this.getCurrentUser();
    if (!post || !user) return null;

    const newComment: Comment = {
      id: `comm_${Date.now()}`,
      postId,
      authorId: user.id,
      text,
      createdAt: new Date().toISOString(),
      likes: [],
      replies: [],
    };

    let parentAuthorId: string | undefined;
    if (parentCommentId) {
      const findCommentById = (list: Comment[]): Comment | undefined => {
        for (const c of list) {
          if (c.id === parentCommentId) return c;
          if (c.replies && c.replies.length > 0) {
            const nested = findCommentById(c.replies);
            if (nested) return nested;
          }
        }
        return undefined;
      };
      const parent = findCommentById(post.comments);
      if (parent) {
        parentAuthorId = parent.authorId;
        if (!parent.replies) parent.replies = [];
        parent.replies.push(newComment);
      } else {
        post.comments.push(newComment);
      }
    } else {
      post.comments.push(newComment);
    }

    const countAllComments = (list: Comment[]): number =>
      list.reduce((sum, item) => sum + 1 + (item.replies ? countAllComments(item.replies) : 0), 0);

    post.commentsCount = countAllComments(post.comments);
    if (permitToken) post.externalLinkPaid = true;
    post.updatedAtMs = Date.now();
    const updatedPost = { ...post };
    this.posts.set(postId, updatedPost);
    this.persistPosts(true);
    this.dispatchPostUpdateToServer(updatedPost, permitToken);

    const isBn = this.language === 'bn';

    if (post.authorId !== user.id) {
      this.addNotification({
        recipientId: post.authorId,
        senderId: user.id,
        type: 'post_comment',
        postId,
        commentId: newComment.id,
        groupId: post.groupId,
        targetView: 'comments',
      });
    }

    if (parentAuthorId && parentAuthorId !== user.id && parentAuthorId !== post.authorId) {
      this.addNotification({
        recipientId: parentAuthorId,
        senderId: user.id,
        type: 'post_comment',
        postId,
        commentId: newComment.id,
        groupId: post.groupId,
        targetView: 'comments',
        customText: isBn
          ? 'আপনার মন্তব্যের উত্তর দিয়েছেন।'
          : 'replied to your comment.',
      });
    }

    // Notify @mentioned users in the comment
    const mentionMatches = text.match(/@([a-zA-Z0-9._\s]+)/g) || [];
    const notifiedMentions = new Set<string>([user.id, post.authorId, ...(parentAuthorId ? [parentAuthorId] : [])]);
    mentionMatches.forEach((rawMention) => {
      const cleanToken = rawMention.slice(1).trim().toLowerCase();
      const mentioned = Array.from(this.users.values()).find(
        (u) =>
          u.username.toLowerCase() === cleanToken ||
          u.name.toLowerCase() === cleanToken ||
          cleanToken.startsWith(u.username.toLowerCase())
      );
      if (mentioned && !notifiedMentions.has(mentioned.id)) {
        notifiedMentions.add(mentioned.id);
        this.addNotification({
          recipientId: mentioned.id,
          senderId: user.id,
          type: 'post_comment',
          postId,
          commentId: newComment.id,
          groupId: post.groupId,
          targetView: 'comments',
          customText: isBn
            ? 'একটি মন্তব্যে আপনাকে মেনশন করেছেন।'
            : 'mentioned you in a comment.',
        });
      }
    });

    dbEventBus.notify();
    return newComment;
  }

  likeComment(postId: string, commentId: string) {
    const post = this.posts.get(postId);
    const user = this.getCurrentUser();
    if (!post || !user) return;

    let likedCommentAuthorId: string | null = null;
    const findAndToggle = (comments: Comment[]): boolean => {
      for (const comm of comments) {
        if (comm.id === commentId) {
          const idx = comm.likes.indexOf(user.id);
          if (idx >= 0) {
            comm.likes.splice(idx, 1);
          } else {
            comm.likes.push(user.id);
            likedCommentAuthorId = comm.authorId;
          }
          return true;
        }
        if (comm.replies && findAndToggle(comm.replies)) return true;
      }
      return false;
    };

    findAndToggle(post.comments);
    this.posts.set(postId, { ...post });
    this.persistPosts();

    if (likedCommentAuthorId && likedCommentAuthorId !== user.id) {
      const isBn = this.language === 'bn';
      this.addNotification({
        recipientId: likedCommentAuthorId,
        senderId: user.id,
        type: 'post_comment',
        postId,
        commentId,
        groupId: post.groupId,
        targetView: 'comments',
        customText: isBn ? 'আপনার মন্তব্যে লাইক দিয়েছেন।' : 'liked your comment.',
      });
    }

    dbEventBus.notify();
  }

  editComment(postId: string, commentId: string, newText: string): boolean {
    const post = this.posts.get(postId);
    const user = this.getCurrentUser();
    const trimmed = newText.trim();
    if (!post || !user || !trimmed) return false;

    let edited = false;
    const walkEdit = (comments: Comment[]): boolean => {
      for (const comm of comments) {
        if (comm.id === commentId) {
          if (comm.authorId !== user.id && user.role !== 'admin') return false;
          comm.text = trimmed;
          edited = true;
          return true;
        }
        if (comm.replies && walkEdit(comm.replies)) return true;
      }
      return false;
    };

    if (!walkEdit(post.comments) || !edited) return false;
    post.updatedAtMs = Date.now();
    const updatedPost = { ...post };
    this.posts.set(postId, updatedPost);
    this.persistPosts(true);
    this.dispatchPostUpdateToServer(updatedPost);
    dbEventBus.notify();
    return true;
  }

  deleteComment(postId: string, commentId: string): boolean {
    const post = this.posts.get(postId);
    const user = this.getCurrentUser();
    if (!post || !user) return false;

    const countAll = (list: Comment[]): number =>
      list.reduce((sum, item) => sum + 1 + (item.replies ? countAll(item.replies) : 0), 0);

    let removed = false;
    const walkDelete = (comments: Comment[]): Comment[] => {
      const next: Comment[] = [];
      for (const comm of comments) {
        if (comm.id === commentId) {
          if (comm.authorId === user.id || post.authorId === user.id || user.role === 'admin') {
            removed = true;
            continue;
          }
        }
        if (comm.replies && comm.replies.length > 0) {
          comm.replies = walkDelete(comm.replies);
        }
        next.push(comm);
      }
      return next;
    };

    post.comments = walkDelete(post.comments);
    if (!removed) return false;
    post.commentsCount = countAll(post.comments);
    post.updatedAtMs = Date.now();
    const updatedPost = { ...post };
    this.posts.set(postId, updatedPost);
    this.persistPosts(true);
    this.dispatchPostUpdateToServer(updatedPost);
    dbEventBus.notify();
    return true;
  }

  hidePost(postId: string): boolean {
    const user = this.getCurrentUser();
    if (!user) return false;
    const nextHidden = Array.from(new Set([...(user.hiddenPostIds || []), postId]));
    user.hiddenPostIds = nextHidden;
    user.updatedAtMs = Date.now();
    this.users.set(user.id, { ...user });
    this.persistUsers();
    dbEventBus.notify();
    return true;
  }

  unhidePost(postId: string): boolean {
    const user = this.getCurrentUser();
    if (!user) return false;
    user.hiddenPostIds = (user.hiddenPostIds || []).filter((id) => id !== postId);
    user.updatedAtMs = Date.now();
    this.users.set(user.id, { ...user });
    this.persistUsers();
    dbEventBus.notify();
    return true;
  }

  snoozeAuthor(authorId: string, days = 30): boolean {
    const user = this.getCurrentUser();
    if (!user || !authorId || authorId === user.id) return false;
    const expiresAt = Date.now() + days * 24 * 60 * 60 * 1000;
    user.snoozedAuthors = { ...(user.snoozedAuthors || {}), [authorId]: expiresAt };
    user.updatedAtMs = Date.now();
    this.users.set(user.id, { ...user });
    this.persistUsers();
    dbEventBus.notify();
    return true;
  }

  unsnoozeAuthor(authorId: string): boolean {
    const user = this.getCurrentUser();
    if (!user) return false;
    const next = { ...(user.snoozedAuthors || {}) };
    delete next[authorId];
    user.snoozedAuthors = next;
    user.updatedAtMs = Date.now();
    this.users.set(user.id, { ...user });
    this.persistUsers();
    dbEventBus.notify();
    return true;
  }

  sharePost(postId: string) {
    const post = this.posts.get(postId);
    if (post) {
      post.sharesCount += 1;
      this.posts.set(postId, { ...post });
      this.persistPosts();
      dbEventBus.notify();
    }
  }

  sharePostWithTarget(
    postId: string,
    target: 'feed' | 'story' | 'group' | 'messenger',
    targetId?: string,
    caption?: string,
    permitToken?: string
  ): boolean {
    const post = this.posts.get(postId);
    const user = this.getCurrentUser();
    if (!post || !user) return false;

    // Increment share count
    post.sharesCount += 1;
    this.posts.set(postId, { ...post });

    const originalAuthor = this.getUser(post.authorId);
    const authorName = originalAuthor ? originalAuthor.name : 'A member';

    if (target === 'story') {
      this.createStory({
        type: post.mediaUrl ? 'image' : 'text',
        mediaUrl: post.mediaUrl || ASSETS.heroCover,
        text: post.content.slice(0, 140),
        caption: `Shared from ${authorName}`,
      });
    } else if (target === 'group' && targetId) {
      this.createPost({
        content: caption ? `${caption}\n\n[Shared from ${authorName}]` : `[Shared from ${authorName}]\n${post.content}`,
        mediaUrl: post.mediaUrl,
        mediaType: post.mediaType,
        mediaDuration: post.mediaDuration,
        zipAttachment: post.zipAttachment,
        groupId: targetId,
        externalLinkPaid: Boolean(permitToken || post.externalLinkPaid),
        externalLinkPermitToken: permitToken,
      });
    } else if (target === 'messenger' && targetId) {
      this.sendMessage(
        user.id,
        targetId,
        caption
          ? `${caption}\nShared a post by ${authorName}:\n"${post.content.slice(0, 100)}..."`
          : `Shared a post by ${authorName}:\n"${post.content.slice(0, 100)}..."`,
        post.mediaUrl,
        undefined,
        undefined,
        {
          mediaType: post.mediaType,
          zipAttachment: post.zipAttachment,
          externalLinkPaid: Boolean(permitToken || post.externalLinkPaid),
          externalLinkPermitToken: permitToken,
        }
      );
    } else {
      // Share to Feed preserving 100% original media resolution & ZIP attachment
      this.createPost({
        content: caption ? `${caption}\n\n[Shared from ${authorName}]` : `[Shared from ${authorName}]\n${post.content}`,
        mediaUrl: post.mediaUrl,
        mediaType: post.mediaType,
        mediaDuration: post.mediaDuration,
        zipAttachment: post.zipAttachment,
        externalLinkPaid: Boolean(permitToken || post.externalLinkPaid),
        externalLinkPermitToken: permitToken,
      });
    }

    this.persistPosts();
    dbEventBus.notify();
    return true;
  }

  toggleSavePost(postId: string): boolean {
    const post = this.posts.get(postId);
    if (post) {
      post.isSaved = !post.isSaved;
      this.posts.set(postId, { ...post });
      this.persistPosts();
      dbEventBus.notify();
      return !!post.isSaved;
    }
    return false;
  }

  deletePost(postId: string) {
    this.posts.delete(postId);
    this.persistPosts(true);
    dbEventBus.notify();
  }

  // --- Stories ---
  getStories(): Story[] {
    return Array.from(this.stories.values())
      .filter((s) => s.moderationStatus !== 'removed')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createStory(
    dataOrUrl:
      | string
      | {
          type?: 'image' | 'video' | 'text';
          mediaUrl?: string;
          text?: string;
          backgroundGradient?: string;
          caption?: string;
        },
    caption?: string
  ): Story | null {
    const user = this.getCurrentUser();
    if (!user) return null;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let newStory: Story;
    if (typeof dataOrUrl === 'string') {
      newStory = {
        id: `story_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        type: 'image',
        mediaUrl: dataOrUrl,
        caption,
        createdAt: nowIso,
        updatedAtMs: nowMs,
        seenByUserIds: [user.id],
        reactions: {},
        moderationStatus: 'published',
      };
    } else {
      newStory = {
        id: `story_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        userId: user.id,
        type: dataOrUrl.type || (dataOrUrl.text ? 'text' : 'image'),
        mediaUrl: dataOrUrl.mediaUrl,
        text: dataOrUrl.text,
        backgroundGradient: dataOrUrl.backgroundGradient,
        caption: dataOrUrl.caption,
        createdAt: nowIso,
        updatedAtMs: nowMs,
        seenByUserIds: [user.id],
        reactions: {},
        moderationStatus: 'published',
      };
    }

    if (newStory.mediaUrl) {
      void cacheSingleMediaUrl(newStory.mediaUrl);
    }

    this.stories.set(newStory.id, newStory);
    this.persistStories();
    dbEventBus.notify();
    return newStory;
  }

  markStorySeen(storyId: string) {
    const user = this.getCurrentUser();
    const story = this.stories.get(storyId);
    if (story && user && !story.seenByUserIds.includes(user.id)) {
      const updated: Story = {
        ...story,
        seenByUserIds: [...story.seenByUserIds, user.id],
        updatedAtMs: Date.now(),
      };
      this.stories.set(storyId, updated);
      this.persistStories();
      dbEventBus.notify();
    }
  }

  reactToStory(storyId: string, emoji: string) {
    const user = this.getCurrentUser();
    const story = this.stories.get(storyId);
    if (!story || !user) return;
    const nextReactions = { ...(story.reactions || {}), [user.id]: emoji };
    const updated: Story = {
      ...story,
      reactions: nextReactions,
      updatedAtMs: Date.now(),
    };
    this.stories.set(storyId, updated);
    this.persistStories();
    dbEventBus.notify();
  }

  deleteStory(storyId: string): boolean {
    const user = this.getCurrentUser();
    const story = this.stories.get(storyId);
    if (!story || !user || story.userId !== user.id) return false;
    const updated: Story = {
      ...story,
      moderationStatus: 'removed',
      updatedAtMs: Date.now(),
    };
    this.stories.set(storyId, updated);
    this.persistStories();
    dbEventBus.notify();
    return true;
  }

  // --- Groups ---
  getGroups(): Group[] {
    return Array.from(this.groups.values());
  }
  getGroup(groupId: string): Group | undefined {
    return this.groups.get(groupId);
  }
  createGroup(name: string, description: string, privacy: 'public' | 'private', category: string): Group | null {
    const user = this.getCurrentUser();
    if (!user) return null;
    const newGroup: Group = {
      id: `group_${Date.now()}`,
      name,
      description,
      coverUrl: ASSETS.techGroupCover,
      avatarUrl: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=150&auto=format&fit=crop&q=80',
      privacy,
      memberIds: [user.id],
      adminIds: [user.id],
      createdAt: new Date().toISOString(),
      category: category || 'General Community',
      rules: ['Respect fellow members', 'No spam', 'Stay on topic'],
    };
    this.groups.set(newGroup.id, newGroup);
    this.persistGroups();
    dbEventBus.notify();
    return newGroup;
  }
  toggleJoinGroup(groupId: string): 'joined' | 'left' | 'requested' | 'cancelled' | 'none' {
    const group = this.groups.get(groupId);
    const user = this.getCurrentUser();
    if (!group || !user) return 'none';
    const isBn = this.language === 'bn';
    const isMember = group.memberIds.includes(user.id);
    if (isMember) {
      // Leaving group (avoid orphaning if sole admin unless another member exists)
      group.memberIds = group.memberIds.filter((id) => id !== user.id);
      if (group.adminIds.includes(user.id) && group.adminIds.length === 1 && group.memberIds.length > 0) {
        group.adminIds = [group.memberIds[0]];
      } else {
        group.adminIds = group.adminIds.filter((id) => id !== user.id);
      }
      this.groups.set(groupId, { ...group });
      this.persistGroups();
      dbEventBus.notify();
      return 'left';
    }

    if (group.privacy === 'private') {
      const pending = new Set(group.pendingMemberIds || []);
      if (pending.has(user.id)) {
        pending.delete(user.id);
        group.pendingMemberIds = Array.from(pending);
        this.groups.set(groupId, { ...group });
        this.persistGroups();
        dbEventBus.notify();
        return 'cancelled';
      }
      pending.add(user.id);
      group.pendingMemberIds = Array.from(pending);
      this.groups.set(groupId, { ...group });
      this.persistGroups();
      group.adminIds.forEach((adminId) => {
        if (adminId !== user.id) {
          this.addNotification({
            recipientId: adminId,
            senderId: user.id,
            type: 'group_invite',
            groupId: group.id,
            targetView: 'group',
            customText: isBn
              ? `"${group.name}" প্রাইভেট গ্রুপে যোগ দেওয়ার অনুরোধ পাঠিয়েছেন।`
              : `requested to join your private group "${group.name}".`,
          });
        }
      });
      dbEventBus.notify();
      return 'requested';
    }

    group.memberIds = Array.from(new Set([...group.memberIds, user.id]));
    this.groups.set(groupId, { ...group });
    this.persistGroups();
    group.adminIds.forEach((adminId) => {
      if (adminId !== user.id) {
        this.addNotification({
          recipientId: adminId,
          senderId: user.id,
          type: 'group_invite',
          groupId: group.id,
          targetView: 'group',
          customText: isBn
            ? `"${group.name}" গ্রুপে যোগ দিয়েছেন।`
            : `joined your group "${group.name}".`,
        });
      }
    });
    dbEventBus.notify();
    return 'joined';
  }

  leaveGroup(groupId: string): boolean {
    const group = this.groups.get(groupId);
    const user = this.getCurrentUser();
    if (!group || !user || !group.memberIds.includes(user.id)) return false;
    group.memberIds = group.memberIds.filter((id) => id !== user.id);
    if (group.adminIds.includes(user.id) && group.adminIds.length === 1 && group.memberIds.length > 0) {
      group.adminIds = [group.memberIds[0]];
    } else {
      group.adminIds = group.adminIds.filter((id) => id !== user.id);
    }
    this.groups.set(groupId, { ...group });
    this.persistGroups();
    dbEventBus.notify();
    return true;
  }

  updateGroup(
    groupId: string,
    data: Partial<Pick<Group, 'name' | 'description' | 'privacy' | 'category' | 'rules' | 'coverUrl' | 'avatarUrl'>>
  ): Group | null {
    const group = this.groups.get(groupId);
    const user = this.getCurrentUser();
    if (!group || !user) return null;
    if (!group.adminIds.includes(user.id) && user.role !== 'admin') return null;
    const updated: Group = { ...group, ...data, id: group.id };
    this.groups.set(groupId, updated);
    this.persistGroups();
    dbEventBus.notify();
    return updated;
  }

  approveGroupJoinRequest(groupId: string, targetUserId: string): boolean {
    const group = this.groups.get(groupId);
    const user = this.getCurrentUser();
    if (!group || !user) return false;
    if (!group.adminIds.includes(user.id) && user.role !== 'admin') return false;
    group.pendingMemberIds = (group.pendingMemberIds || []).filter((id) => id !== targetUserId);
    group.memberIds = Array.from(new Set([...group.memberIds, targetUserId]));
    this.groups.set(groupId, { ...group });
    this.persistGroups();
    this.addNotification({
      recipientId: targetUserId,
      senderId: user.id,
      type: 'group_invite',
      groupId: group.id,
      targetView: 'group',
      customText:
        this.language === 'bn'
          ? `"${group.name}" গ্রুপে আপনার যোগদানের অনুরোধ অনুমোদিত হয়েছে।`
          : `approved your request to join "${group.name}".`,
    });
    dbEventBus.notify();
    return true;
  }

  declineGroupJoinRequest(groupId: string, targetUserId: string): boolean {
    const group = this.groups.get(groupId);
    const user = this.getCurrentUser();
    if (!group || !user) return false;
    if (!group.adminIds.includes(user.id) && user.role !== 'admin') return false;
    group.pendingMemberIds = (group.pendingMemberIds || []).filter((id) => id !== targetUserId);
    this.groups.set(groupId, { ...group });
    this.persistGroups();
    dbEventBus.notify();
    return true;
  }

  removeGroupMember(groupId: string, targetUserId: string): boolean {
    const group = this.groups.get(groupId);
    const user = this.getCurrentUser();
    if (!group || !user) return false;
    if (!group.adminIds.includes(user.id) && user.role !== 'admin') return false;
    group.memberIds = group.memberIds.filter((id) => id !== targetUserId);
    group.adminIds = group.adminIds.filter((id) => id !== targetUserId);
    this.groups.set(groupId, { ...group });
    this.persistGroups();
    dbEventBus.notify();
    return true;
  }

  toggleGroupAdmin(groupId: string, targetUserId: string): boolean {
    const group = this.groups.get(groupId);
    const user = this.getCurrentUser();
    if (!group || !user || !group.memberIds.includes(targetUserId)) return false;
    if (!group.adminIds.includes(user.id) && user.role !== 'admin') return false;
    if (group.adminIds.includes(targetUserId)) {
      if (group.adminIds.length <= 1) return false;
      group.adminIds = group.adminIds.filter((id) => id !== targetUserId);
    } else {
      group.adminIds = [...group.adminIds, targetUserId];
    }
    this.groups.set(groupId, { ...group });
    this.persistGroups();
    dbEventBus.notify();
    return true;
  }

  inviteUserToGroup(groupId: string, targetUserId: string): boolean {
    const group = this.groups.get(groupId);
    const user = this.getCurrentUser();
    if (!group || !user || !this.users.has(targetUserId) || user.id === targetUserId) return false;
    this.addNotification({
      recipientId: targetUserId,
      senderId: user.id,
      type: 'group_invite',
      groupId: group.id,
      targetView: 'group',
      customText:
        this.language === 'bn'
          ? `আপনাকে "${group.name}" গ্রুপে যোগ দেওয়ার আমন্ত্রণ জানিয়েছেন।`
          : `invited you to join "${group.name}".`,
    });
    return true;
  }

  // --- Pages ---
  getPages(): Page[] {
    const current = this.getCurrentUser();
    const blockedPages = new Set(current?.blockedPageIds || []);
    return Array.from(this.pages.values()).filter((p) => !blockedPages.has(p.id));
  }
  getPage(pageId: string): Page | undefined {
    return this.pages.get(pageId);
  }
  updatePage(pageId: string, data: Partial<Page>): Page | null {
    const p = this.pages.get(pageId);
    if (!p) return null;
    const updated: Page = { ...p, ...data, id: p.id };
    this.pages.set(pageId, updated);
    this.persistPages();
    dbEventBus.notify();
    return updated;
  }
  deletePage(pageId: string): boolean {
    const p = this.pages.get(pageId);
    const user = this.getCurrentUser();
    if (!p || !user) return false;
    if (p.ownerId !== user.id && user.role !== 'admin') return false;
    this.pages.delete(pageId);
    this.deletedPageIds.add(pageId);
    try {
      localStorage.setItem('juktora_deleted_pages_v4', JSON.stringify(Array.from(this.deletedPageIds)));
    } catch {}
    this.persistPages();
    dbEventBus.notify();
    return true;
  }
  toggleLikePage(pageId: string): boolean {
    const p = this.pages.get(pageId);
    const user = this.getCurrentUser();
    if (!p) return false;
    const followerSet = new Set(p.followerIds || []);
    if (user) {
      if (followerSet.has(user.id)) {
        followerSet.delete(user.id);
        p.isLikedByUser = false;
        p.likesCount = Math.max(0, p.likesCount - 1);
        p.followersCount = Math.max(0, p.followersCount - 1);
      } else {
        followerSet.add(user.id);
        p.isLikedByUser = true;
        p.likesCount += 1;
        p.followersCount += 1;
      }
      p.followerIds = Array.from(followerSet);
    } else {
      p.isLikedByUser = !p.isLikedByUser;
      p.likesCount = Math.max(0, p.likesCount + (p.isLikedByUser ? 1 : -1));
      p.followersCount = Math.max(0, p.followersCount + (p.isLikedByUser ? 1 : -1));
    }
    this.pages.set(pageId, { ...p });
    this.persistPages();
    dbEventBus.notify();
    return p.isLikedByUser;
  }
  isFollowingPage(pageId: string): boolean {
    const p = this.pages.get(pageId);
    const user = this.getCurrentUser();
    if (!p) return false;
    if (user && p.followerIds) return p.followerIds.includes(user.id);
    return !!p.isLikedByUser;
  }
  createPage(
    name: string,
    category: string,
    description: string,
    website?: string,
    location?: string,
    avatarUrl?: string,
    coverUrl?: string
  ): Page {
    const user = this.getCurrentUser();
    const newPage: Page = {
      id: `page_${Date.now()}`,
      name,
      category,
      description,
      avatarUrl: avatarUrl || 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=150',
      coverUrl: coverUrl || ASSETS.heroCover,
      followersCount: 1,
      followingCount: 0,
      followerIds: user ? [user.id] : [],
      likesCount: 1,
      isLikedByUser: true,
      ownerId: user?.id,
      location: location || user?.location || 'Online',
      website,
      createdAt: new Date().toISOString(),
    };
    this.pages.set(newPage.id, newPage);
    this.persistPages();
    dbEventBus.notify();
    return newPage;
  }

  // --- Events ---
  getEvents(): EventItem[] {
    const current = this.getCurrentUser();
    return Array.from(this.events.values())
      .map((ev) => {
        const goingIds = Array.isArray(ev.goingUserIds) ? ev.goingUserIds : [];
        const interestedIds = Array.isArray(ev.interestedUserIds) ? ev.interestedUserIds : [];
        const hasPerUserArrays = Array.isArray(ev.goingUserIds) || Array.isArray(ev.interestedUserIds);
        const computedStatus: 'going' | 'interested' | null = current && hasPerUserArrays
          ? goingIds.includes(current.id)
            ? 'going'
            : interestedIds.includes(current.id)
            ? 'interested'
            : null
          : ev.userStatus ?? null;
        return {
          ...ev,
          goingCount: hasPerUserArrays ? goingIds.length : ev.goingCount,
          interestedCount: hasPerUserArrays ? interestedIds.length : ev.interestedCount,
          userStatus: computedStatus,
        };
      })
      .sort((a, b) => {
        const aBoost = a.isBoosted && a.boostStatus !== 'paused' && a.boostStatus !== 'rejected' ? 1 : 0;
        const bBoost = b.isBoosted && b.boostStatus !== 'paused' && b.boostStatus !== 'rejected' ? 1 : 0;
        return bBoost - aBoost;
      });
  }
  setEventStatus(eventId: string, status: 'going' | 'interested' | null) {
    const ev = this.events.get(eventId);
    const current = this.getCurrentUser();
    if (!ev) return;
    if (current) {
      const goingSet = new Set(
        Array.isArray(ev.goingUserIds)
          ? ev.goingUserIds
          : ev.userStatus === 'going' && ev.organizerId
          ? [ev.organizerId]
          : []
      );
      const interestedSet = new Set(Array.isArray(ev.interestedUserIds) ? ev.interestedUserIds : []);
      goingSet.delete(current.id);
      interestedSet.delete(current.id);
      if (status === 'going') goingSet.add(current.id);
      if (status === 'interested') interestedSet.add(current.id);
      ev.goingUserIds = Array.from(goingSet);
      ev.interestedUserIds = Array.from(interestedSet);
      ev.goingCount = ev.goingUserIds.length;
      ev.interestedCount = ev.interestedUserIds.length;
      ev.userStatus = status;
    } else {
      if (ev.userStatus === 'going') ev.goingCount = Math.max(0, ev.goingCount - 1);
      if (ev.userStatus === 'interested') ev.interestedCount = Math.max(0, ev.interestedCount - 1);
      ev.userStatus = status;
      if (status === 'going') ev.goingCount += 1;
      if (status === 'interested') ev.interestedCount += 1;
    }
    ev.updatedAtMs = Date.now();
    this.events.set(eventId, { ...ev });
    this.persistEvents();
    dbEventBus.notify();
  }
  createEvent(
    title: string,
    description: string,
    date: string,
    time: string,
    location: string,
    pageId?: string,
    coverUrl?: string
  ): EventItem {
    const user = this.getCurrentUser();
    const page = pageId ? this.pages.get(pageId) : undefined;
    const now = Date.now();
    const newEvent: EventItem = {
      id: `event_${now}`,
      title,
      description,
      date,
      time,
      location,
      coverUrl: coverUrl || page?.coverUrl || ASSETS.techGroupCover,
      organizer: page ? page.name : user?.name || 'Juktora Community',
      organizerId: user?.id,
      pageId,
      goingCount: user ? 1 : 0,
      interestedCount: 0,
      goingUserIds: user ? [user.id] : [],
      interestedUserIds: [],
      invitedUserIds: [],
      userStatus: 'going',
      updatedAtMs: now,
    };
    this.events.set(newEvent.id, newEvent);
    this.persistEvents();
    dbEventBus.notify();
    return newEvent;
  }
  updateEvent(
    eventId: string,
    data: Partial<Pick<EventItem, 'title' | 'description' | 'date' | 'time' | 'location' | 'coverUrl'>>
  ): EventItem | null {
    const ev = this.events.get(eventId);
    const user = this.getCurrentUser();
    if (!ev || !user) return null;
    if (ev.organizerId !== user.id && user.role !== 'admin') return null;
    const updated: EventItem = { ...ev, ...data, id: ev.id, updatedAtMs: Date.now() };
    this.events.set(eventId, updated);
    this.persistEvents();
    dbEventBus.notify();
    return updated;
  }
  deleteEvent(eventId: string): boolean {
    const ev = this.events.get(eventId);
    const user = this.getCurrentUser();
    if (!ev || !user) return false;
    if (ev.organizerId !== user.id && user.role !== 'admin') return false;
    this.events.delete(eventId);
    this.deletedEventIds.add(eventId);
    try {
      localStorage.setItem('juktora_deleted_events_v4', JSON.stringify(Array.from(this.deletedEventIds)));
    } catch {}
    this.persistEvents();
    dbEventBus.notify();
    return true;
  }
  inviteToEvent(eventId: string, targetUserId: string): boolean {
    const ev = this.events.get(eventId);
    const user = this.getCurrentUser();
    if (!ev || !user || !this.users.has(targetUserId) || user.id === targetUserId) return false;
    ev.invitedUserIds = Array.from(new Set([...(ev.invitedUserIds || []), targetUserId]));
    ev.updatedAtMs = Date.now();
    this.events.set(eventId, { ...ev });
    this.persistEvents();
    this.addNotification({
      recipientId: targetUserId,
      senderId: user.id,
      type: 'group_invite',
      eventId: ev.id,
      targetView: 'event',
      customText:
        this.language === 'bn'
          ? `আপনাকে "${ev.title}" ইভেন্টে আমন্ত্রণ জানিয়েছেন।`
          : `invited you to the event "${ev.title}".`,
    });
    dbEventBus.notify();
    return true;
  }

  // --- Marketplace ---
  getMarketplaceItems(): MarketplaceItem[] {
    const current = this.getCurrentUser();
    const blocked = new Set(current?.blockedUserIds || []);
    return Array.from(this.marketplace.values())
      .filter((item) => !LEGACY_DEMO_USER_IDS.has(item.sellerId) && !blocked.has(item.sellerId))
      .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
  }
  createMarketplaceItem(data: {
    title: string;
    price: string;
    location: string;
    image?: string;
    category?: MarketplaceItem['category'];
    condition?: MarketplaceItem['condition'];
    description?: string;
  }): MarketplaceItem | null {
    const user = this.getCurrentUser();
    if (!user) return null;
    const now = Date.now();
    const item: MarketplaceItem = {
      id: `item_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: data.title.trim(),
      price: data.price.trim(),
      location: data.location.trim(),
      image:
        data.image?.trim() ||
        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80',
      sellerId: user.id,
      sellerName: user.name,
      category: data.category || 'Other',
      condition: data.condition || 'New',
      description: data.description?.trim() || '',
      isSold: false,
      savedByUserIds: [],
      createdAt: new Date(now).toISOString(),
      updatedAtMs: now,
    };
    this.marketplace.set(item.id, item);
    this.persistMarketplace();
    dbEventBus.notify();
    return item;
  }
  updateMarketplaceItem(
    itemId: string,
    data: Partial<Pick<MarketplaceItem, 'title' | 'price' | 'location' | 'image' | 'category' | 'condition' | 'description' | 'isSold'>>
  ): MarketplaceItem | null {
    const item = this.marketplace.get(itemId);
    const user = this.getCurrentUser();
    if (!item || !user) return null;
    if (item.sellerId !== user.id && user.role !== 'admin') return null;
    const updated: MarketplaceItem = { ...item, ...data, id: item.id, updatedAtMs: Date.now() };
    this.marketplace.set(itemId, updated);
    this.persistMarketplace();
    dbEventBus.notify();
    return updated;
  }
  toggleMarkSoldMarketplaceItem(itemId: string): boolean {
    const item = this.marketplace.get(itemId);
    const user = this.getCurrentUser();
    if (!item || !user) return false;
    if (item.sellerId !== user.id && user.role !== 'admin') return false;
    item.isSold = !item.isSold;
    item.updatedAtMs = Date.now();
    this.marketplace.set(itemId, { ...item });
    this.persistMarketplace();
    dbEventBus.notify();
    return !!item.isSold;
  }
  deleteMarketplaceItem(itemId: string): boolean {
    const item = this.marketplace.get(itemId);
    const user = this.getCurrentUser();
    if (!item || !user) return false;
    if (item.sellerId !== user.id && user.role !== 'admin') return false;
    this.marketplace.delete(itemId);
    this.deletedMarketplaceIds.add(itemId);
    try {
      localStorage.setItem(
        'juktora_deleted_marketplace_v4',
        JSON.stringify(Array.from(this.deletedMarketplaceIds))
      );
    } catch {}
    this.persistMarketplace();
    dbEventBus.notify();
    return true;
  }
  toggleSaveMarketplaceItem(itemId: string): boolean {
    const item = this.marketplace.get(itemId);
    const user = this.getCurrentUser();
    if (!item || !user) return false;
    const saved = new Set(item.savedByUserIds || []);
    let isSaved = false;
    if (saved.has(user.id)) {
      saved.delete(user.id);
    } else {
      saved.add(user.id);
      isSaved = true;
    }
    item.savedByUserIds = Array.from(saved);
    item.updatedAtMs = Date.now();
    this.marketplace.set(itemId, { ...item });
    this.persistMarketplace();
    dbEventBus.notify();
    return isSaved;
  }

  // --- Messaging ---
  getConversationSortTimestamp(conv?: Conversation | null): number {
    if (!conv) return 0;
    if (typeof conv.lastMessageAtMs === 'number' && conv.lastMessageAtMs > 0) {
      return conv.lastMessageAtMs;
    }
    if (conv.lastMessage?.createdAt) {
      const lmTs = new Date(conv.lastMessage.createdAt).getTime();
      if (Number.isFinite(lmTs) && lmTs > 0) return lmTs;
    }
    const msgs = this.messages.get(conv.id);
    if (msgs && msgs.length > 0) {
      const lastM = msgs[msgs.length - 1];
      const mTs = new Date(lastM.createdAt || 0).getTime();
      if (Number.isFinite(mTs) && mTs > 0) return mTs;
    }
    if (typeof conv.updatedAtMs === 'number' && conv.updatedAtMs > 0) {
      return conv.updatedAtMs;
    }
    return new Date(conv.updatedAt || 0).getTime() || 0;
  }

  getConversations(): Conversation[] {
    const user = this.getCurrentUser();
    if (!user) return [];
    return Array.from(this.conversations.values())
      .filter((c) => Array.isArray(c.participantIds) && c.participantIds.includes(user.id))
      .sort((a, b) => this.getConversationSortTimestamp(b) - this.getConversationSortTimestamp(a));
  }

  getMessages(conversationId: string): Message[] {
    const raw = this.messages.get(conversationId) || [];
    const now = Date.now();
    const alive = raw.filter((m) => !(typeof m.expiresAtMs === 'number' && m.expiresAtMs <= now));
    if (alive.length !== raw.length) {
      this.messages.set(conversationId, alive);
      this.persistMessages(true);
    }
    return alive;
  }

  purgeExpiredMessages(): boolean {
    const now = Date.now();
    let changed = false;
    for (const [cid, list] of this.messages.entries()) {
      const alive = list.filter((m) => !(typeof m.expiresAtMs === 'number' && m.expiresAtMs <= now));
      if (alive.length !== list.length) {
        this.messages.set(cid, alive);
        changed = true;
      }
    }
    if (changed) {
      this.persistMessages(true);
      dbEventBus.notify();
    }
    return changed;
  }

  setConversationSecurity(
    conversationId: string,
    updates: { autoDeleteSec?: number; protectContent?: boolean }
  ) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(conversationId);
    if (!user || !conv) return;
    const nextConv: Conversation = {
      ...conv,
      ...(typeof updates.autoDeleteSec === 'number'
        ? { autoDeleteSec: Math.max(0, updates.autoDeleteSec) }
        : {}),
      ...(typeof updates.protectContent === 'boolean'
        ? { protectContent: updates.protectContent }
        : {}),
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };
    this.conversations.set(conversationId, nextConv);
    this.persistConversations(true);
    dbEventBus.notify();
    void this.dispatchMessageActionToServer(
      {
        action: 'set_security',
        actorId: user.id,
        conversationId,
        ...updates,
      },
      conversationId
    );
  }

  clearConversationMessages(conversationId: string) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(conversationId);
    if (!user || !conv) return;
    const msgs = this.messages.get(conversationId) || [];
    const retained = msgs.filter((m) => Boolean(m.mediaUrl || m.zipAttachment));
    this.messages.set(conversationId, retained);
    this.persistMessages(true);
    dbEventBus.notify();
    void this.dispatchMessageActionToServer(
      {
        action: 'clear_chat',
        actorId: user.id,
        conversationId,
      },
      conversationId
    );
  }

  getOrCreateConversation(targetUserOrConvId: string): Conversation {
    if (
      (targetUserOrConvId.startsWith('group_chat_') || targetUserOrConvId.startsWith('conv_')) &&
      this.conversations.has(targetUserOrConvId)
    ) {
      return this.conversations.get(targetUserOrConvId)!;
    }

    const user = this.getCurrentUser();
    const currentId = user ? user.id : 'guest';
    const canonicalId = `conv_${[currentId, targetUserOrConvId].sort().join('_')}`;

    const directById = this.conversations.get(canonicalId);
    if (directById) return directById;

    const existing = Array.from(this.conversations.values()).find(
      (c) =>
        !c.id.startsWith('group_chat_') &&
        !c.groupName &&
        Array.isArray(c.participantIds) &&
        c.participantIds.length === 2 &&
        c.participantIds.includes(currentId) &&
        c.participantIds.includes(targetUserOrConvId)
    );
    if (existing) return existing;

    const nowMs = Date.now();
    const newConv: Conversation = {
      id: canonicalId,
      participantIds: [currentId, targetUserOrConvId],
      isEncrypted: true,
      updatedAt: new Date(nowMs).toISOString(),
      updatedAtMs: nowMs,
      unreadCount: { [currentId]: 0, [targetUserOrConvId]: 0 },
      theme: 'blue',
    };
    this.conversations.set(newConv.id, newConv);
    if (!this.messages.has(newConv.id)) {
      this.messages.set(newConv.id, []);
    }
    this.persistConversations(true);
    this.persistMessages(true);
    dbEventBus.notify();
    return newConv;
  }

  createGroupConversation(
    groupName: string,
    memberIds: string[],
    groupAvatar?: string
  ): Conversation | null {
    const user = this.getCurrentUser();
    const cleanName = groupName.trim();
    if (!user || !cleanName || memberIds.length === 0) return null;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const participantIds = Array.from(new Set([user.id, ...memberIds]));
    const unreadCount: Record<string, number> = {};
    participantIds.forEach((pid) => {
      unreadCount[pid] = 0;
    });

    const newConv: Conversation = {
      id: `group_chat_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      participantIds,
      adminIds: [user.id],
      createdBy: user.id,
      groupName: cleanName,
      groupAvatar: groupAvatar || undefined,
      isEncrypted: true,
      unreadCount,
      theme: 'blue',
      quickEmoji: '👍',
      updatedAt: nowIso,
      updatedAtMs: nowMs,
      lastMessage: {
        senderId: user.id,
        text: `${user.name} created the group "${cleanName}"`,
        createdAt: nowIso,
      },
    };

    this.conversations.set(newConv.id, newConv);
    this.messages.set(newConv.id, []);
    this.persistConversations(true);
    this.persistMessages(true);
    dbEventBus.notify();

    if (this.isBrowserOnline()) {
      void fetch('/api/messages/action', {
        method: 'POST',
        headers: this.getViewerHeaders({
          'Content-Type': 'application/json',
          Accept: 'application/json',
        }),
        body: JSON.stringify({
          action: 'create_group',
          actorId: user.id,
          conversationId: newConv.id,
          conversation: newConv,
        }),
      }).catch(() => {
        void saveConversationAndMessagesCloudDirect(newConv, []);
      });
    } else {
      this.markPendingOfflineSync(true);
    }

    this.sendMessage(
      user.id,
      newConv.id,
      `${user.name} created the group "${cleanName}".`,
      undefined,
      undefined,
      undefined,
      { isSystemNotice: true }
    );
    return newConv;
  }

  isGroupConversationAdmin(conv: Conversation | undefined | null, userId: string): boolean {
    if (!conv || !userId) return false;
    if (Array.isArray(conv.adminIds) && conv.adminIds.length > 0) {
      return conv.adminIds.includes(userId);
    }
    if (conv.createdBy) return conv.createdBy === userId;
    return conv.participantIds?.[0] === userId;
  }

  updateGroupConversationInfo(
    convId: string,
    updates: {
      groupName?: string;
      groupAvatar?: string;
      groupDescription?: string;
      groupInviteCode?: string;
      adminApprovalRequired?: boolean;
    }
  ) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(convId);
    if (!user || !conv) return;

    const amIAdmin = this.isGroupConversationAdmin(conv, user.id);
    // Non-admins cannot modify adminApprovalRequired or groupInviteCode
    if (!amIAdmin && (updates.adminApprovalRequired !== undefined || updates.groupInviteCode !== undefined)) {
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nextName =
      typeof updates.groupName === 'string' && updates.groupName.trim()
        ? updates.groupName.trim().slice(0, 80)
        : conv.groupName;
    const nextAvatar =
      typeof updates.groupAvatar === 'string'
        ? updates.groupAvatar || undefined
        : conv.groupAvatar;
    const nextDesc =
      typeof updates.groupDescription === 'string'
        ? updates.groupDescription.trim().slice(0, 500)
        : conv.groupDescription;
    const nextCode =
      typeof updates.groupInviteCode === 'string'
        ? updates.groupInviteCode.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32)
        : conv.groupInviteCode || conv.id.replace('group_chat_', '');
    const nextAdminApproval =
      typeof updates.adminApprovalRequired === 'boolean'
        ? updates.adminApprovalRequired
        : conv.adminApprovalRequired;

    const renamed = nextName && nextName !== conv.groupName;
    const avatarChanged =
      typeof updates.groupAvatar === 'string' && updates.groupAvatar !== (conv.groupAvatar || '');
    const descChanged = nextDesc !== conv.groupDescription;

    const updatedConv: Conversation = {
      ...conv,
      groupName: nextName,
      groupAvatar: nextAvatar,
      groupDescription: nextDesc,
      groupInviteCode: nextCode,
      adminApprovalRequired: nextAdminApproval,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };
    this.conversations.set(convId, updatedConv);
    this.persistConversations(true);
    dbEventBus.notify();

    void this.dispatchMessageActionToServer(
      {
        action: 'update_group_info',
        actorId: user.id,
        conversationId: convId,
        groupName: nextName,
        groupAvatar: typeof updates.groupAvatar === 'string' ? updates.groupAvatar : undefined,
        groupDescription: nextDesc,
        groupInviteCode: nextCode,
        adminApprovalRequired: nextAdminApproval,
      },
      convId
    );

    if (renamed) {
      this.sendMessage(
        user.id,
        convId,
        `${user.name} named the group "${nextName}".`,
        undefined,
        undefined,
        undefined,
        { isSystemNotice: true }
      );
    } else if (avatarChanged) {
      this.sendMessage(
        user.id,
        convId,
        `${user.name} changed the group photo.`,
        undefined,
        undefined,
        undefined,
        { isSystemNotice: true }
      );
    } else if (descChanged && nextDesc) {
      this.sendMessage(
        user.id,
        convId,
        `${user.name} updated the group description.`,
        undefined,
        undefined,
        undefined,
        { isSystemNotice: true }
      );
    }
  }

  joinGroupConversationByInviteCode(inviteCode: string): { success: boolean; requiresApproval?: boolean; convId?: string; message: string } {
    const user = this.getCurrentUser();
    if (!user) return { success: false, message: 'Please sign in first.' };
    const cleanCode = inviteCode.trim().toLowerCase();
    if (!cleanCode) return { success: false, message: 'Invalid invite link.' };

    const conv = Array.from(this.conversations.values()).find(
      (c) =>
        (c.id.startsWith('group_chat_') || Boolean(c.groupName)) &&
        ((c.groupInviteCode && c.groupInviteCode.toLowerCase() === cleanCode) ||
          c.id.replace('group_chat_', '').toLowerCase() === cleanCode)
    );

    if (!conv) {
      return { success: false, message: 'Group not found for this invite link.' };
    }

    if (conv.participantIds.includes(user.id)) {
      return { success: true, convId: conv.id, message: 'You are already a member of this group.' };
    }

    if (conv.adminApprovalRequired) {
      const pending = conv.pendingMemberIds || [];
      if (!pending.includes(user.id)) {
        conv.pendingMemberIds = [...pending, user.id];
        conv.updatedAtMs = Date.now();
        this.conversations.set(conv.id, { ...conv });
        this.persistConversations(true);
        dbEventBus.notify();
      }
      return {
        success: true,
        requiresApproval: true,
        convId: conv.id,
        message: 'Your join request was sent to group admins for approval.',
      };
    }

    this.addMembersToGroupConversation(conv.id, [user.id]);
    return { success: true, convId: conv.id, message: `Joined ${conv.groupName || 'Group Chat'}!` };
  }

  approvePendingGroupMember(convId: string, applicantId: string, approve: boolean) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(convId);
    if (!user || !conv) return;
    if (!this.isGroupConversationAdmin(conv, user.id)) return;

    const pending = (conv.pendingMemberIds || []).filter((id) => id !== applicantId);
    conv.pendingMemberIds = pending;
    conv.updatedAtMs = Date.now();
    this.conversations.set(convId, { ...conv });
    this.persistConversations(true);

    if (approve) {
      this.addMembersToGroupConversation(convId, [applicantId]);
    } else {
      dbEventBus.notify();
    }
  }

  addMembersToGroupConversation(convId: string, newMemberIds: string[]) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(convId);
    if (!user || !conv || !Array.isArray(newMemberIds) || newMemberIds.length === 0) return;

    const cleanAdd = newMemberIds.filter((id) => id && !conv.participantIds.includes(id));
    if (cleanAdd.length === 0) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nextUnread = { ...(conv.unreadCount || {}) };
    cleanAdd.forEach((pid) => {
      nextUnread[pid] = 1;
    });

    const updatedConv: Conversation = {
      ...conv,
      participantIds: Array.from(new Set([...conv.participantIds, ...cleanAdd])),
      unreadCount: nextUnread,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };
    this.conversations.set(convId, updatedConv);
    this.persistConversations(true);
    dbEventBus.notify();

    void this.dispatchMessageActionToServer(
      {
        action: 'add_group_members',
        actorId: user.id,
        conversationId: convId,
        memberIds: cleanAdd,
      },
      convId
    );

    const addedNames = cleanAdd
      .map((id) => this.getUser(id)?.name || 'a member')
      .join(', ');
    this.sendMessage(
      user.id,
      convId,
      `${user.name} added ${addedNames} to the group.`,
      undefined,
      undefined,
      undefined,
      { isSystemNotice: true }
    );
  }

  removeMemberFromGroupConversation(convId: string, targetUserId: string) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(convId);
    if (!user || !conv || !targetUserId || targetUserId === user.id) return;

    const targetName = this.getUser(targetUserId)?.name || 'a member';
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nextParticipants = conv.participantIds.filter((pid) => pid !== targetUserId);
    const nextAdmins = (conv.adminIds || []).filter((aid) => aid !== targetUserId);
    const nextUnread = { ...(conv.unreadCount || {}) };
    delete nextUnread[targetUserId];

    const updatedConv: Conversation = {
      ...conv,
      participantIds: nextParticipants,
      adminIds: nextAdmins.length > 0 ? nextAdmins : [user.id],
      unreadCount: nextUnread,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };
    this.conversations.set(convId, updatedConv);
    this.persistConversations(true);
    dbEventBus.notify();

    void this.dispatchMessageActionToServer(
      {
        action: 'remove_group_member',
        actorId: user.id,
        conversationId: convId,
        targetUserId,
      },
      convId
    );

    this.sendMessage(
      user.id,
      convId,
      `${user.name} removed ${targetName} from the group.`,
      undefined,
      undefined,
      undefined,
      { isSystemNotice: true }
    );
  }

  toggleGroupConversationAdmin(convId: string, targetUserId: string) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(convId);
    if (!user || !conv || !targetUserId) return;

    const currentAdmins =
      Array.isArray(conv.adminIds) && conv.adminIds.length > 0
        ? [...conv.adminIds]
        : conv.createdBy
        ? [conv.createdBy]
        : conv.participantIds[0]
        ? [conv.participantIds[0]]
        : [user.id];

    const isAlreadyAdmin = currentAdmins.includes(targetUserId);
    if (isAlreadyAdmin && currentAdmins.length <= 1) return;

    const nextAdmins = isAlreadyAdmin
      ? currentAdmins.filter((id) => id !== targetUserId)
      : Array.from(new Set([...currentAdmins, targetUserId]));

    const updatedConv: Conversation = {
      ...conv,
      adminIds: nextAdmins,
      updatedAtMs: Date.now(),
    };
    this.conversations.set(convId, updatedConv);
    this.persistConversations(true);
    dbEventBus.notify();

    void this.dispatchMessageActionToServer(
      {
        action: 'toggle_group_admin',
        actorId: user.id,
        conversationId: convId,
        targetUserId,
      },
      convId
    );
  }

  leaveGroupConversation(convId: string) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(convId);
    if (!user || !conv) return;

    this.sendMessage(
      user.id,
      convId,
      `${user.name} left the group.`,
      undefined,
      undefined,
      undefined,
      { isSystemNotice: true }
    );

    const nextParticipants = conv.participantIds.filter((pid) => pid !== user.id);
    const nextAdmins = (conv.adminIds || []).filter((aid) => aid !== user.id);
    const updatedConv: Conversation = {
      ...conv,
      participantIds: nextParticipants,
      adminIds:
        nextAdmins.length > 0
          ? nextAdmins
          : nextParticipants.length > 0
          ? [nextParticipants[0]]
          : [],
      updatedAtMs: Date.now(),
    };
    this.conversations.set(convId, updatedConv);
    this.persistConversations(true);
    dbEventBus.notify();

    void this.dispatchMessageActionToServer(
      {
        action: 'leave_group',
        actorId: user.id,
        conversationId: convId,
      },
      convId
    );
  }

  setGroupActiveMeet(convId: string, activeMeet: ActiveGroupMeetInfo | null) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(convId);
    if (!conv) return;
    const updatedConv: Conversation = {
      ...conv,
      activeMeet,
      updatedAtMs: Date.now(),
    };
    this.conversations.set(convId, updatedConv);
    this.persistConversations(true);
    dbEventBus.notify();

    if (user) {
      void this.dispatchMessageActionToServer(
        {
          action: 'set_group_meet',
          actorId: user.id,
          conversationId: convId,
          activeMeet,
        },
        convId
      );
    }
  }

  private async dispatchMessageActionToServer(body: Record<string, unknown>, convId: string) {
    if (typeof window === 'undefined') return;
    if (!this.isBrowserOnline()) {
      this.markPendingOfflineSync(true);
      return;
    }
    try {
      const res = await fetch('/api/messages/action', {
        method: 'POST',
        headers: this.getViewerHeaders({
          'Content-Type': 'application/json',
          Accept: 'application/json',
        }),
        body: JSON.stringify(body),
      });
      if (res.ok && this.isJsonResponse(res)) {
        const data = await res.json();
        if (data?.ok) {
          const serverMsgs = Array.isArray(data.messages)
            ? data.messages
            : data.message
            ? [data.message]
            : undefined;
          this.applyServerPayload({
            conversations: data.conversation ? [data.conversation] : undefined,
            messages: serverMsgs ? { [convId]: serverMsgs } : undefined,
            deletedMessage: data.deletedMessage,
          });
          return;
        }
      }
    } catch {}

    const conv = this.conversations.get(convId);
    const msgs = this.messages.get(convId) || [];
    if (conv) {
      const ok = await saveConversationAndMessagesCloudDirect(conv, msgs);
      if (!ok) this.markPendingOfflineSync(true);
    }
  }

  async relayCallSignalRealtime(signalPayload: Record<string, any>): Promise<void> {
    if (typeof window === 'undefined' || !signalPayload?.toUserId) return;
    const toUserId = String(signalPayload.toUserId).trim();
    const pkt = {
      ...signalPayload,
      id:
        signalPayload.id ||
        `sig_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Number(signalPayload.createdAt) || Date.now(),
    };
    const apiPromise = this.isBrowserOnline()
      ? fetch('/api/calls/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pkt),
        }).catch(() => {})
      : Promise.resolve();
    const pulsePromise =
      this.isBrowserOnline() &&
      !isBrowserCloudWriteQuotaExhausted() &&
      signalPayload.signalType !== 'ice'
        ? publishRealtimeUserPulse(toUserId, {
            kind: 'call',
            callSignal: pkt,
          }).catch(() => {})
        : Promise.resolve();
    await Promise.all([apiPromise, pulsePromise]);
  }

  getMessageDeliveryStage(
    msg: Message,
    participantIds: string[]
  ): 'sent' | 'delivered' | 'read' {
    const others = (participantIds || []).filter((id) => id && id !== msg.senderId);
    if (others.length === 0) return 'sent';
    const readSet = new Set(msg.readBy || []);
    if (others.some((id) => readSet.has(id))) {
      return 'read';
    }
    const deliveredSet = new Set(msg.deliveredTo || []);
    if (others.some((id) => deliveredSet.has(id))) {
      return 'delivered';
    }
    return 'sent';
  }

  getConversationOutgoingStatus(
    conv: Conversation | undefined | null,
    viewerId: string,
    fallbackParticipantIds?: string[]
  ): 'sent' | 'delivered' | 'read' | undefined {
    if (!conv || !viewerId) return undefined;
    const participantIds =
      Array.isArray(conv.participantIds) && conv.participantIds.length > 0
        ? conv.participantIds
        : fallbackParticipantIds || [];
    const msgs = this.messages.get(conv.id) || [];
    const latestMsg = msgs[msgs.length - 1];

    if (latestMsg && latestMsg.senderId === viewerId) {
      return this.getMessageDeliveryStage(latestMsg, participantIds);
    }

    const viewerUnread = conv.unreadCount?.[viewerId] || 0;
    if (viewerUnread === 0 && msgs.length > 0) {
      for (let i = msgs.length - 1; i >= 0; i -= 1) {
        if (msgs[i].senderId === viewerId) {
          return this.getMessageDeliveryStage(msgs[i], participantIds);
        }
      }
    }

    if (msgs.length === 0 && conv.lastMessage?.senderId === viewerId) {
      const others = participantIds.filter((id) => id && id !== viewerId);
      if (others.length > 0 && others.every((id) => (conv.unreadCount?.[id] ?? 1) === 0)) {
        return 'read';
      }
      return 'sent';
    }

    return undefined;
  }

  isReadReceiptsEnabled(): boolean {
    const user = this.getCurrentUser();
    if (user && typeof user.readReceiptsEnabled === 'boolean') {
      return user.readReceiptsEnabled;
    }
    if (typeof window !== 'undefined') {
      try {
        const pref = localStorage.getItem('juktora_read_receipts_enabled');
        if (pref !== null) return pref !== 'false';
      } catch {}
    }
    return true;
  }

  setReadReceiptsEnabled(enabled: boolean, activeConversationId?: string) {
    const user = this.getCurrentUser();
    try {
      localStorage.setItem('juktora_read_receipts_enabled', String(enabled));
    } catch {}
    if (!user) {
      dbEventBus.notify();
      return;
    }

    const nowMs = Date.now();
    const updatedUser: User = {
      ...user,
      readReceiptsEnabled: enabled,
      updatedAtMs: nowMs,
    };
    this.users.set(user.id, updatedUser);
    this.saveSessionSnapshot(updatedUser);
    this.persistUsers(false, true);

    let targetConv: Conversation | undefined;
    const changedMsgs: Message[] = [];
    if (activeConversationId && this.conversations.has(activeConversationId)) {
      const conv = this.conversations.get(activeConversationId)!;
      const isSpamConv = this.isConversationWithMessengerIgnoredUser(conv);
      const list = this.messages.get(activeConversationId) || [];
      const nextList = list.map((m) => {
        if (m.senderId === user.id) return m;
        const delivered = Array.from(new Set([...(m.deliveredTo || []), m.senderId, user.id]));
        let nextReadBy = Array.from(new Set([...(m.readBy || []), m.senderId]));
        if (enabled && !isSpamConv) {
          if (!nextReadBy.includes(user.id)) {
            nextReadBy.push(user.id);
            const nextM: Message = {
              ...m,
              deliveredTo: delivered,
              readBy: nextReadBy,
              updatedAtMs: nowMs,
            };
            changedMsgs.push(nextM);
            return nextM;
          }
        } else {
          if (nextReadBy.includes(user.id)) {
            nextReadBy = nextReadBy.filter((uid) => uid !== user.id);
            const nextM: Message = {
              ...m,
              deliveredTo: delivered,
              readBy: nextReadBy,
              updatedAtMs: nowMs,
            };
            changedMsgs.push(nextM);
            return nextM;
          }
        }
        return m;
      });
      if (changedMsgs.length > 0) {
        this.messages.set(activeConversationId, nextList);
        targetConv = { ...conv, updatedAtMs: nowMs };
        this.conversations.set(activeConversationId, targetConv);
        this.persistMessages(true);
        this.persistConversations(true);
      }
    }

    dbEventBus.notify();

    void this.dispatchMessageActionToServer(
      {
        action: 'set_read_visibility',
        actorId: user.id,
        readReceiptsEnabled: enabled,
        conversationId: activeConversationId || '',
        markActiveRead: true,
      },
      activeConversationId || ''
    );

    if (
      targetConv &&
      changedMsgs.length > 0 &&
      this.isBrowserOnline() &&
      !isBrowserCloudWriteQuotaExhausted() &&
      this.ws?.readyState !== WebSocket.OPEN
    ) {
      targetConv.participantIds
        .filter((pid) => pid !== user.id)
        .forEach((pid) => {
          void publishRealtimeUserPulse(pid, {
            kind: 'message_status',
            conversation: targetConv,
            messages: changedMsgs,
          });
        });
    }
  }

  acknowledgeConversationDelivered(conversationId: string) {
    const user = this.getCurrentUser();
    if (!user) return;
    const conv = this.conversations.get(conversationId);
    if (!conv) return;
    const msgs = this.messages.get(conversationId) || [];
    const nowMs = Date.now();
    const changedMsgs: Message[] = [];

    const nextMsgs = msgs.map((m) => {
      if (m.senderId === user.id) return m;
      const delivered = Array.isArray(m.deliveredTo) ? m.deliveredTo : [m.senderId];
      if (!delivered.includes(user.id)) {
        const updatedM: Message = {
          ...m,
          deliveredTo: Array.from(new Set([...delivered, user.id])),
          updatedAtMs: nowMs,
        };
        changedMsgs.push(updatedM);
        return updatedM;
      }
      return m;
    });

    if (changedMsgs.length === 0) return;

    this.messages.set(conversationId, nextMsgs);
    this.persistMessages(true);
    dbEventBus.notify();

    void this.dispatchMessageActionToServer(
      {
        action: 'deliver',
        actorId: user.id,
        conversationId,
      },
      conversationId
    );

    if (
      this.isBrowserOnline() &&
      !isBrowserCloudWriteQuotaExhausted() &&
      this.ws?.readyState !== WebSocket.OPEN
    ) {
      conv.participantIds
        .filter((pid) => pid !== user.id)
        .forEach((pid) => {
          void publishRealtimeUserPulse(pid, {
            kind: 'message_status',
            conversation: conv,
            messages: changedMsgs,
          });
        });
    }
  }

  sendMessage(
    senderId: string,
    recipientOrConvId: string,
    text: string,
    mediaUrl?: string,
    audioUrl?: string,
    audioDuration?: string,
    options?: {
      mediaType?: 'image' | 'video';
      zipAttachment?: ZipAttachmentMeta;
      liveLocation?: LiveLocationAttachment;
      meetInvite?: MeetInviteAttachment;
      isSystemNotice?: boolean;
      callLog?: Message['callLog'];
      externalLinkPaid?: boolean;
      externalLinkPermitToken?: string;
      selfDestructSec?: number;
    }
  ): Message {
    const conv = this.getOrCreateConversation(recipientOrConvId);
    const isGroup = Boolean(conv.id.startsWith('group_chat_') || conv.groupName || conv.participantIds.length > 2);
    const resolvedRecipientId = isGroup
      ? ''
      : conv.participantIds.find((pid) => pid !== senderId) || recipientOrConvId;

    // RULE: Users cannot send personal 1:1 messages unless they are friends in Juktora
    if (!isGroup && !options?.isSystemNotice) {
      const check = this.canMessageUser(senderId, resolvedRecipientId);
      if (!check.allowed) {
        throw new Error(check.reasonBn || check.reasonEn);
      }
    }

    conv.isEncrypted = true;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const msgId = `msg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const hasProtectedMedia = Boolean(mediaUrl || options?.zipAttachment);
    const effectiveSelfDestructSec =
      !options?.isSystemNotice && Number(options?.selfDestructSec ?? conv.autoDeleteSec ?? 0) > 0
        ? Number(options?.selfDestructSec ?? conv.autoDeleteSec ?? 0)
        : 0;

    const newMsg: Message = {
      id: msgId,
      conversationId: conv.id,
      senderId,
      text,
      mediaUrl,
      mediaType: options?.mediaType,
      zipAttachment: options?.zipAttachment,
      liveLocation: options?.liveLocation,
      meetInvite: options?.meetInvite,
      isSystemNotice: options?.isSystemNotice,
      callLog: options?.callLog,
      externalLinkPaid: Boolean(options?.externalLinkPaid || options?.externalLinkPermitToken),
      allowDownload: hasProtectedMedia ? false : undefined,
      receiverCanView: hasProtectedMedia ? true : undefined,
      updatedAtMs: nowMs,
      audioUrl,
      audioDuration,
      createdAt: nowIso,
      deliveredTo: [senderId],
      readBy: [senderId],
      reactions: {},
      ...(effectiveSelfDestructSec > 0
        ? {
            selfDestructSec: effectiveSelfDestructSec,
            expiresAtMs: nowMs + effectiveSelfDestructSec * 1000,
            isDisappearing: true,
          }
        : {}),
    };

    const convMessages = [...(this.messages.get(conv.id) || []), newMsg];
    this.messages.set(conv.id, convMessages);

    const previewFallback = audioUrl
      ? '🎤 Voice message'
      : options?.meetInvite
      ? `🎥 Meet: ${options.meetInvite.meetCode}`
      : options?.liveLocation
      ? '📍 Live Location'
      : options?.zipAttachment
      ? `📌 ${options.zipAttachment.fileName}`
      : mediaUrl
      ? options?.mediaType === 'video'
        ? '🎬 HD Video'
        : '📷 Original Photo'
      : text;

    const nextUnread: Record<string, number> = { ...(conv.unreadCount || {}) };
    conv.participantIds.forEach((pid) => {
      if (pid === senderId) {
        nextUnread[pid] = 0;
      } else {
        nextUnread[pid] = (nextUnread[pid] || 0) + 1;
      }
    });

    const updatedConv: Conversation = {
      ...conv,
      unreadCount: nextUnread,
      lastMessage: {
        text: previewFallback,
        senderId,
        createdAt: nowIso,
      },
      lastMessageAtMs: nowMs,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };
    this.conversations.set(conv.id, updatedConv);

    this.persistMessages(true);
    this.persistConversations(true);

    if (mediaUrl) void cacheSingleMediaUrl(mediaUrl);
    if (options?.zipAttachment?.url) void cacheSingleMediaUrl(options.zipAttachment.url);

    // 0ms immediate UI notification so the sender sees the bubble & #1 top conversation instantly
    dbEventBus.notify();

    // Encrypt text with AES-256-GCM and push immediately via /api/messages/send + Firestore Realtime Pulse
    void (async () => {
      let msgToSend: Message = { ...newMsg };
      let convToSend: Conversation = { ...(this.conversations.get(conv.id) || updatedConv) };

      if (text && text.trim()) {
        try {
          const cipherText = await encryptConversationText(conv.id, text);
          const list = this.messages.get(conv.id) || [];
          const idx = list.findIndex((m) => m.id === msgId);
          if (idx !== -1) {
            const encryptedMsg: Message = {
              ...list[idx],
              text: cipherText,
              updatedAtMs: Date.now(),
            };
            const nextList = [...list];
            nextList[idx] = encryptedMsg;
            this.messages.set(conv.id, nextList);
            msgToSend = encryptedMsg;
          } else {
            msgToSend = { ...msgToSend, text: cipherText, updatedAtMs: Date.now() };
          }

          const latestConv = this.conversations.get(conv.id);
          if (latestConv) {
            const nextLastMessage =
              latestConv.lastMessage &&
              latestConv.lastMessage.createdAt === nowIso &&
              !audioUrl &&
              !options?.zipAttachment &&
              !mediaUrl
                ? { ...latestConv.lastMessage, text: cipherText }
                : latestConv.lastMessage;
            convToSend = {
              ...latestConv,
              lastMessage: nextLastMessage,
              lastMessageAtMs: Math.max(latestConv.lastMessageAtMs || 0, nowMs),
              updatedAtMs: Date.now(),
            };
            this.conversations.set(conv.id, convToSend);
          }

          this.persistMessages(true);
          this.persistConversations(true);
          dbEventBus.notify();
        } catch {}
      }

      if (!this.isBrowserOnline()) {
        this.markPendingOfflineSync(true);
        return;
      }

      // Fire cross-instance Firestore Realtime Pulse IN PARALLEL with /api/messages/send when cloud quota is available
      if (!isBrowserCloudWriteQuotaExhausted()) {
        const recipientTargets = convToSend.participantIds.filter((pid) => pid && pid !== senderId);
        recipientTargets.forEach((pid) => {
          void publishRealtimeUserPulse(pid, {
            kind: 'message',
            conversation: convToSend,
            message: msgToSend,
          });
        });
      }

      try {
        const res = await fetch('/api/messages/send', {
          method: 'POST',
          headers: this.getViewerHeaders({
            'Content-Type': 'application/json',
            Accept: 'application/json',
          }),
          body: JSON.stringify({
            senderId,
            recipientId: resolvedRecipientId,
            conversationId: conv.id,
            conversation: convToSend,
            message: msgToSend,
            pushPreview: String(previewFallback || '').slice(0, 120),
            permitToken: options?.externalLinkPermitToken || '',
          }),
        });
        if (res.ok && this.isJsonResponse(res)) {
          const data = await res.json();
          if (data?.ok && data.conversation && data.message) {
            this.applyServerPayload({
              conversations: [data.conversation],
              messages: { [data.conversation.id]: [data.message] },
            });
            return;
          }
        }
      } catch {}

      const allMsgs = this.messages.get(conv.id) || [msgToSend];
      const savedDirect = await saveConversationAndMessagesCloudDirect(convToSend, allMsgs);
      if (!savedDirect) {
        this.markPendingOfflineSync(true);
      }
    })();

    return newMsg;
  }

  reactToMessage(conversationId: string, messageId: string, emoji: string) {
    const user = this.getCurrentUser();
    if (!user) return;
    const msgs = this.messages.get(conversationId) || [];
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx !== -1) {
      const target = { ...msgs[idx], reactions: { ...(msgs[idx].reactions || {}) } };
      if (target.reactions[user.id] === emoji) {
        delete target.reactions[user.id];
      } else {
        target.reactions[user.id] = emoji;
      }
      target.updatedAtMs = Date.now();
      const nextMsgs = [...msgs];
      nextMsgs[idx] = target;
      this.messages.set(conversationId, nextMsgs);
      this.persistMessages(true);
      dbEventBus.notify();
      void this.dispatchMessageActionToServer(
        {
          action: 'react',
          actorId: user.id,
          conversationId,
          messageId,
          emoji,
        },
        conversationId
      );
    }
  }

  deleteMessage(conversationId: string, messageId: string): boolean {
    const user = this.getCurrentUser();
    const msgs = this.messages.get(conversationId) || [];
    const target = msgs.find((m) => m.id === messageId);
    if (!target) return false;
    // STRICT POLICY: Once a photo, video, or media ZIP is sent, it CANNOT be deleted by anyone!
    if (target.mediaUrl || target.zipAttachment) {
      return false;
    }
    const filtered = msgs.filter((m) => m.id !== messageId);
    this.messages.set(conversationId, filtered);
    this.persistMessages(true);
    dbEventBus.notify();
    void this.dispatchMessageActionToServer(
      {
        action: 'delete',
        actorId: user?.id || '',
        conversationId,
        messageId,
      },
      conversationId
    );
    return true;
  }

  setMessageMediaControls(
    conversationId: string,
    messageId: string,
    updates: { receiverCanView?: boolean; allowDownload?: boolean }
  ): boolean {
    const user = this.getCurrentUser();
    if (!user) return false;
    const msgs = this.messages.get(conversationId) || [];
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) return false;
    const target = msgs[idx];
    // Only the sender of the photo/video/ZIP can control receiver viewing & download permissions
    if (target.senderId !== user.id) return false;

    const nowMs = Date.now();
    const updatedMsg: Message = {
      ...target,
      ...(typeof updates.receiverCanView === 'boolean'
        ? { receiverCanView: updates.receiverCanView }
        : {}),
      ...(typeof updates.allowDownload === 'boolean'
        ? { allowDownload: updates.allowDownload }
        : {}),
      updatedAtMs: nowMs,
    };
    const nextList = [...msgs];
    nextList[idx] = updatedMsg;
    this.messages.set(conversationId, nextList);

    const conv = this.conversations.get(conversationId);
    if (conv && conv.lastMessage && conv.lastMessage.createdAt === target.createdAt) {
      const nextConv: Conversation = {
        ...conv,
        lastMessage: {
          ...conv.lastMessage,
          text:
            updatedMsg.receiverCanView === false
              ? '🔒 প্রেরক ভিউ বন্ধ রেখেছেন'
              : updatedMsg.zipAttachment
              ? `📌 ${updatedMsg.zipAttachment.fileName}`
              : updatedMsg.mediaType === 'video'
              ? '🎬 HD Video'
              : '📷 Original Photo',
        },
        updatedAt: new Date(nowMs).toISOString(),
        updatedAtMs: nowMs,
      };
      this.conversations.set(conversationId, nextConv);
      this.persistConversations(true);
    }

    this.persistMessages(true);
    dbEventBus.notify();
    void this.dispatchMessageActionToServer(
      {
        action: 'media_controls',
        actorId: user.id,
        conversationId,
        messageId,
        ...updates,
      },
      conversationId
    );
    return true;
  }

  updateLiveLocationMessage(
    conversationId: string,
    messageId: string,
    coords: { lat: number; lng: number; accuracy?: number; address?: string }
  ) {
    const user = this.getCurrentUser();
    if (!user) return;
    const msgs = this.messages.get(conversationId) || [];
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    const target = msgs[idx];
    if (target.senderId !== user.id || !target.liveLocation) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const updatedMsg: Message = {
      ...target,
      liveLocation: {
        ...target.liveLocation,
        lat: coords.lat,
        lng: coords.lng,
        ...(typeof coords.accuracy === 'number' ? { accuracy: coords.accuracy } : {}),
        ...(typeof coords.address === 'string' && coords.address
          ? { address: coords.address }
          : {}),
        isLive: true,
        updatedAt: nowIso,
      },
      updatedAtMs: nowMs,
    };
    const nextList = [...msgs];
    nextList[idx] = updatedMsg;
    this.messages.set(conversationId, nextList);
    this.persistMessages(true);
    dbEventBus.notify();

    void this.dispatchMessageActionToServer(
      {
        action: 'update_live_location',
        actorId: user.id,
        conversationId,
        messageId,
        lat: coords.lat,
        lng: coords.lng,
        accuracy: coords.accuracy,
        address: coords.address,
      },
      conversationId
    );
  }

  stopLiveLocationMessage(conversationId: string, messageId: string) {
    const user = this.getCurrentUser();
    if (!user) return;
    const msgs = this.messages.get(conversationId) || [];
    const idx = msgs.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    const target = msgs[idx];
    if (target.senderId !== user.id || !target.liveLocation) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const updatedMsg: Message = {
      ...target,
      liveLocation: {
        ...target.liveLocation,
        isLive: false,
        updatedAt: nowIso,
      },
      updatedAtMs: nowMs,
    };
    const nextList = [...msgs];
    nextList[idx] = updatedMsg;
    this.messages.set(conversationId, nextList);
    this.persistMessages(true);
    dbEventBus.notify();

    void this.dispatchMessageActionToServer(
      {
        action: 'stop_live_location',
        actorId: user.id,
        conversationId,
        messageId,
      },
      conversationId
    );
  }

  setConversationTheme(conversationId: string, theme: string) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(conversationId);
    if (conv) {
      const nextConv: Conversation = { ...conv, theme, updatedAtMs: Date.now() };
      this.conversations.set(conversationId, nextConv);
      this.persistConversations(true);
      dbEventBus.notify();
      void this.dispatchMessageActionToServer(
        { action: 'theme', actorId: user?.id || '', conversationId, theme },
        conversationId
      );
    }
  }

  setConversationQuickEmoji(conversationId: string, emoji: string) {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(conversationId);
    if (!conv) return;

    // RULE: In Group Chats, only admins can change the quick reaction emoji!
    const isGroup = Boolean(conv.id.startsWith('group_chat_') || conv.groupName || conv.participantIds.length > 2);
    if (isGroup && user && !this.isGroupConversationAdmin(conv, user.id)) {
      return;
    }

    const nextConv: Conversation = { ...conv, quickEmoji: emoji, updatedAtMs: Date.now() };
    this.conversations.set(conversationId, nextConv);
    this.persistConversations(true);
    dbEventBus.notify();
    void this.dispatchMessageActionToServer(
      { action: 'quick_emoji', actorId: user?.id || '', conversationId, emoji },
      conversationId
    );
  }

  toggleConversationMute(conversationId: string): boolean {
    const user = this.getCurrentUser();
    const conv = this.conversations.get(conversationId);
    if (conv) {
      const nextMuted = !conv.isMuted;
      const nextConv: Conversation = { ...conv, isMuted: nextMuted, updatedAtMs: Date.now() };
      this.conversations.set(conversationId, nextConv);
      this.persistConversations(true);
      dbEventBus.notify();
      void this.dispatchMessageActionToServer(
        { action: 'mute', actorId: user?.id || '', conversationId, isMuted: nextMuted },
        conversationId
      );
      return nextMuted;
    }
    return false;
  }

  markConversationRead(conversationId: string) {
    const user = this.getCurrentUser();
    if (!user) return;
    const conv = this.conversations.get(conversationId);
    if (!conv) return;

    const nowMs = Date.now();
    const isSpamIgnoredConv = this.isConversationWithMessengerIgnoredUser(conv);
    // CRITICAL PRIVACY RULE: Reading a Spam/Ignored user's messages MUST NEVER send a Read receipt!
    const allowReadReceipt = !isSpamIgnoredConv && this.isReadReceiptsEnabled();
    let hasChanges = false;
    const nextUnread = { ...(conv.unreadCount || {}) };
    if ((nextUnread[user.id] || 0) > 0) {
      nextUnread[user.id] = 0;
      hasChanges = true;
    }

    const msgs = this.messages.get(conversationId) || [];
    const changedMsgs: Message[] = [];
    const nextMsgs = isSpamIgnoredConv
      ? msgs
      : msgs.map((m) => {
          const prevDelivered = Array.isArray(m.deliveredTo) ? m.deliveredTo : [m.senderId];
          const prevReadBy = Array.isArray(m.readBy) ? m.readBy : [m.senderId];
          let touched = false;
          let nextDelivered = prevDelivered;
          let nextReadBy = prevReadBy;

          if (m.senderId !== user.id && !prevDelivered.includes(user.id)) {
            nextDelivered = Array.from(new Set([...prevDelivered, user.id]));
            touched = true;
          }
          if (allowReadReceipt && !prevReadBy.includes(user.id)) {
            nextReadBy = Array.from(new Set([...prevReadBy, user.id]));
            touched = true;
          }

          if (touched) {
            hasChanges = true;
            const updatedM: Message = {
              ...m,
              deliveredTo: nextDelivered,
              readBy: nextReadBy,
              updatedAtMs: nowMs,
            };
            changedMsgs.push(updatedM);
            return updatedM;
          }
          return m;
        });

    if (hasChanges) {
      const nextConv: Conversation = {
        ...conv,
        unreadCount: nextUnread,
        updatedAtMs: nowMs,
      };
      this.conversations.set(conversationId, nextConv);
      this.messages.set(conversationId, nextMsgs);
      this.persistConversations(true);
      if (!isSpamIgnoredConv) {
        this.persistMessages(true);
      }
      dbEventBus.notify();
      void this.dispatchMessageActionToServer(
        {
          action: 'read',
          actorId: user.id,
          conversationId,
          sendReadReceipt: allowReadReceipt,
          silentSpamRead: isSpamIgnoredConv,
        },
        conversationId
      );
      if (
        !isSpamIgnoredConv &&
        changedMsgs.length > 0 &&
        this.isBrowserOnline() &&
        !isBrowserCloudWriteQuotaExhausted() &&
        this.ws?.readyState !== WebSocket.OPEN
      ) {
        nextConv.participantIds
          .filter((pid) => pid !== user.id)
          .forEach((pid) => {
            void publishRealtimeUserPulse(pid, {
              kind: 'message_status',
              conversation: nextConv,
              messages: changedMsgs,
            });
          });
      }
    }
  }

  // --- Friends (Instant 0ms Optimistic UI + Atomic Server & WebSocket Push) ---
  private purgeLocalFriendRequestNotifications(senderUid: string, recipientUid: string) {
    let removed = false;
    this.notifications.forEach((n, nid) => {
      if (n.type === 'friend_request' && n.senderId === senderUid && n.recipientId === recipientUid) {
        this.notifications.delete(nid);
        this.lastFingerprints.delete(`nt:${nid}`);
        removed = true;
      }
    });
    if (removed) {
      this.persistNotifications(true);
    }
  }

  private async dispatchFriendActionToServer(
    actorId: string,
    targetId: string,
    action:
      | 'send'
      | 'accept'
      | 'decline'
      | 'cancel'
      | 'unfriend'
      | 'follow'
      | 'unfollow'
      | 'ignore_profile'
      | 'unignore_profile'
      | 'messenger_ignore'
      | 'messenger_unignore',
    fallbackNotification?: NotificationItem | null
  ) {
    if (typeof window === 'undefined') return;
    this.userMutationGuardUntil.set(actorId, Date.now() + 6000);
    this.userMutationGuardUntil.set(targetId, Date.now() + 6000);

    if (!this.isBrowserOnline()) {
      this.markPendingOfflineSync(true);
      return;
    }

    try {
      const res = await fetch('/api/friends/action', {
        method: 'POST',
        headers: this.getViewerHeaders({
          'Content-Type': 'application/json',
          Accept: 'application/json',
        }),
        body: JSON.stringify({ actorId, targetId, action }),
      });
      if (res.ok && this.isJsonResponse(res)) {
        const data = await res.json();
        if (data?.ok) {
          this.userMutationGuardUntil.delete(actorId);
          this.userMutationGuardUntil.delete(targetId);
          this.applyServerPayload({
            users: [data.actor, data.target].filter(Boolean),
            notifications: data.notification ? [data.notification] : undefined,
            deletedNotificationIds: data.deletedNotificationIds,
          });
          return;
        }
      }
    } catch {}

    const actor = this.users.get(actorId);
    const target = this.users.get(targetId);
    if (actor && target) {
      const ok = await performFriendActionCloudDirect({
        actor,
        target,
        notification: fallbackNotification,
      });
      if (!ok) {
        this.markPendingOfflineSync(true);
      }
    } else {
      this.markPendingOfflineSync(true);
    }
  }

  getFriends(userId?: string): User[] {
    const target = userId ? this.users.get(userId) : this.getCurrentUser();
    if (!target || !Array.isArray(target.friendIds)) return [];
    return target.friendIds
      .map((fid) => this.users.get(fid))
      .filter((u): u is User => Boolean(u));
  }

  sendFriendRequest(targetUserId: string) {
    const current = this.getCurrentUser();
    const target = this.users.get(targetUserId);
    if (!current || !target || current.id === targetUserId) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    let createdNotif: NotificationItem | null = null;

    if (current.friendIds.includes(targetUserId) || target.friendIds.includes(current.id)) {
      if (!current.friendIds.includes(targetUserId)) current.friendIds = [...current.friendIds, targetUserId];
      if (!target.friendIds.includes(current.id)) target.friendIds = [...target.friendIds, current.id];
      current.pendingIncomingRequestIds = current.pendingIncomingRequestIds.filter((id) => id !== targetUserId);
      current.pendingOutgoingRequestIds = current.pendingOutgoingRequestIds.filter((id) => id !== targetUserId);
      target.pendingIncomingRequestIds = target.pendingIncomingRequestIds.filter((id) => id !== current.id);
      target.pendingOutgoingRequestIds = target.pendingOutgoingRequestIds.filter((id) => id !== current.id);
    } else if (current.pendingIncomingRequestIds.includes(targetUserId)) {
      // Mutual request -> auto-accept friendship just like Facebook!
      current.pendingIncomingRequestIds = current.pendingIncomingRequestIds.filter((id) => id !== targetUserId);
      current.pendingOutgoingRequestIds = current.pendingOutgoingRequestIds.filter((id) => id !== targetUserId);
      target.pendingOutgoingRequestIds = target.pendingOutgoingRequestIds.filter((id) => id !== current.id);
      target.pendingIncomingRequestIds = target.pendingIncomingRequestIds.filter((id) => id !== current.id);
      if (!current.friendIds.includes(targetUserId)) current.friendIds = [...current.friendIds, targetUserId];
      if (!target.friendIds.includes(current.id)) target.friendIds = [...target.friendIds, current.id];
      this.purgeLocalFriendRequestNotifications(targetUserId, current.id);
      createdNotif = {
        id: `notif_facc_${current.id}_${target.id}_${nowMs}`,
        recipientId: target.id,
        senderId: current.id,
        type: 'friend_accept',
        targetView: 'profile',
        createdAt: nowIso,
        updatedAtMs: nowMs,
        read: false,
      };
      this.notifications.set(createdNotif.id, createdNotif);
      this.persistNotifications(true);
    } else {
      if (!current.pendingOutgoingRequestIds.includes(targetUserId)) {
        current.pendingOutgoingRequestIds = [...current.pendingOutgoingRequestIds, targetUserId];
      }
      if (!target.pendingIncomingRequestIds.includes(current.id)) {
        target.pendingIncomingRequestIds = [...target.pendingIncomingRequestIds, current.id];
      }
      this.purgeLocalFriendRequestNotifications(current.id, target.id);
      createdNotif = {
        id: `notif_freq_${current.id}_${target.id}_${nowMs}`,
        recipientId: target.id,
        senderId: current.id,
        type: 'friend_request',
        targetView: 'profile',
        createdAt: nowIso,
        updatedAtMs: nowMs,
        read: false,
      };
      this.notifications.set(createdNotif.id, createdNotif);
      this.persistNotifications(true);
    }

    current.updatedAtMs = nowMs;
    current.relationshipUpdatedAtMs = nowMs;
    target.updatedAtMs = nowMs;
    target.relationshipUpdatedAtMs = nowMs;

    this.users.set(current.id, { ...current });
    this.users.set(target.id, { ...target });
    this.persistUsers(false, true);
    dbEventBus.notify();

    void this.dispatchFriendActionToServer(current.id, targetUserId, 'send', createdNotif);
  }

  acceptFriendRequest(requesterId: string) {
    const current = this.getCurrentUser();
    const requester = this.users.get(requesterId);
    if (!current || current.id === requesterId) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    current.pendingIncomingRequestIds = current.pendingIncomingRequestIds.filter((id) => id !== requesterId);
    current.pendingOutgoingRequestIds = current.pendingOutgoingRequestIds.filter((id) => id !== requesterId);
    if (!current.friendIds.includes(requesterId)) {
      current.friendIds = [...current.friendIds, requesterId];
    }
    current.updatedAtMs = nowMs;
    current.relationshipUpdatedAtMs = nowMs;
    this.users.set(current.id, { ...current });

    if (requester) {
      requester.pendingOutgoingRequestIds = requester.pendingOutgoingRequestIds.filter((id) => id !== current.id);
      requester.pendingIncomingRequestIds = requester.pendingIncomingRequestIds.filter((id) => id !== current.id);
      if (!requester.friendIds.includes(current.id)) {
        requester.friendIds = [...requester.friendIds, current.id];
      }
      requester.updatedAtMs = nowMs;
      requester.relationshipUpdatedAtMs = nowMs;
      this.users.set(requester.id, { ...requester });
    }

    this.purgeLocalFriendRequestNotifications(requesterId, current.id);
    this.purgeLocalFriendRequestNotifications(current.id, requesterId);

    const acceptNotif: NotificationItem = {
      id: `notif_facc_${current.id}_${requesterId}_${nowMs}`,
      recipientId: requesterId,
      senderId: current.id,
      type: 'friend_accept',
      targetView: 'profile',
      createdAt: nowIso,
      updatedAtMs: nowMs,
      read: false,
    };
    this.notifications.set(acceptNotif.id, acceptNotif);
    this.persistNotifications(true);
    this.persistUsers(false, true);
    dbEventBus.notify();

    void this.dispatchFriendActionToServer(current.id, requesterId, 'accept', acceptNotif);
  }

  deleteFriendRequest(requesterId: string) {
    const current = this.getCurrentUser();
    const requester = this.users.get(requesterId);
    if (!current) return;

    const nowMs = Date.now();
    current.pendingIncomingRequestIds = current.pendingIncomingRequestIds.filter((id) => id !== requesterId);
    current.updatedAtMs = nowMs;
    current.relationshipUpdatedAtMs = nowMs;
    this.users.set(current.id, { ...current });

    if (requester) {
      requester.pendingOutgoingRequestIds = requester.pendingOutgoingRequestIds.filter((id) => id !== current.id);
      requester.updatedAtMs = nowMs;
      requester.relationshipUpdatedAtMs = nowMs;
      this.users.set(requester.id, { ...requester });
    }

    this.purgeLocalFriendRequestNotifications(requesterId, current.id);
    this.persistUsers(false, true);
    dbEventBus.notify();

    void this.dispatchFriendActionToServer(current.id, requesterId, 'decline');
  }

  removeFriend(friendId: string) {
    const current = this.getCurrentUser();
    const friend = this.users.get(friendId);
    if (!current) return;

    const nowMs = Date.now();
    current.friendIds = current.friendIds.filter((id) => id !== friendId);
    current.pendingIncomingRequestIds = current.pendingIncomingRequestIds.filter((id) => id !== friendId);
    current.pendingOutgoingRequestIds = current.pendingOutgoingRequestIds.filter((id) => id !== friendId);
    if (Array.isArray(current.customFriendLists)) {
      current.customFriendLists = current.customFriendLists.map((list) => ({
        ...list,
        memberIds: list.memberIds.filter((id) => id !== friendId),
      }));
    }
    current.updatedAtMs = nowMs;
    current.relationshipUpdatedAtMs = nowMs;
    this.users.set(current.id, { ...current });

    if (friend) {
      friend.friendIds = friend.friendIds.filter((id) => id !== current.id);
      friend.pendingIncomingRequestIds = friend.pendingIncomingRequestIds.filter((id) => id !== current.id);
      friend.pendingOutgoingRequestIds = friend.pendingOutgoingRequestIds.filter((id) => id !== current.id);
      if (Array.isArray(friend.customFriendLists)) {
        friend.customFriendLists = friend.customFriendLists.map((list) => ({
          ...list,
          memberIds: list.memberIds.filter((id) => id !== current.id),
        }));
      }
      friend.updatedAtMs = nowMs;
      friend.relationshipUpdatedAtMs = nowMs;
      this.users.set(friend.id, { ...friend });
    }

    this.persistUsers(false, true);
    dbEventBus.notify();

    void this.dispatchFriendActionToServer(current.id, friendId, 'unfriend');
  }

  cancelFriendRequest(targetUserId: string) {
    const current = this.getCurrentUser();
    const target = this.users.get(targetUserId);
    if (!current) return;

    const nowMs = Date.now();
    current.pendingOutgoingRequestIds = current.pendingOutgoingRequestIds.filter((id) => id !== targetUserId);
    current.updatedAtMs = nowMs;
    current.relationshipUpdatedAtMs = nowMs;
    this.users.set(current.id, { ...current });

    if (target) {
      target.pendingIncomingRequestIds = target.pendingIncomingRequestIds.filter((id) => id !== current.id);
      target.updatedAtMs = nowMs;
      target.relationshipUpdatedAtMs = nowMs;
      this.users.set(target.id, { ...target });
    }

    this.purgeLocalFriendRequestNotifications(current.id, targetUserId);
    this.persistUsers(false, true);
    dbEventBus.notify();

    void this.dispatchFriendActionToServer(current.id, targetUserId, 'cancel');
  }

  /**
   * Returns true if the current user personally ignored `targetUserId` (for Friends -> Ignore Profile list).
   */
  isProfileIgnoredByMe(targetUserId: string): boolean {
    const current = this.getCurrentUser();
    if (!current || !targetUserId || current.id === targetUserId) return false;
    return Boolean(
      current.ignoredProfileIds?.includes(targetUserId) ||
        current.hiddenSuggestionIds?.includes(targetUserId)
    );
  }

  /**
   * Mutual permanent ignore check: if EITHER user ignored the other, neither ID will ever automatically surface in front of the other.
   */
  isMutuallyIgnoredProfile(targetUserId: string): boolean {
    const current = this.getCurrentUser();
    if (!current || !targetUserId || current.id === targetUserId) return false;
    if (
      current.ignoredProfileIds?.includes(targetUserId) ||
      current.hiddenSuggestionIds?.includes(targetUserId) ||
      current.ignoredByUserIds?.includes(targetUserId)
    ) {
      return true;
    }
    const target = this.users.get(targetUserId);
    if (
      target &&
      (target.ignoredProfileIds?.includes(current.id) ||
        target.hiddenSuggestionIds?.includes(current.id))
    ) {
      return true;
    }
    return false;
  }
  /**
   * Returns true if two users are confirmed friends in Juktora.
   */
  areUsersFriends(userIdA?: string, userIdB?: string): boolean {
    if (!userIdA || !userIdB || userIdA === userIdB) return false;
    const userA = this.users.get(userIdA);
    const userB = this.users.get(userIdB);
    const aHasB = Array.isArray(userA?.friendIds) && userA.friendIds.includes(userIdB);
    const bHasA = Array.isArray(userB?.friendIds) && userB.friendIds.includes(userIdA);
    return Boolean(aHasB || bHasA);
  }

  /**
   * Rule: In Juktora, only mutual friends can send personal 1:1 messages.
   * Group conversations are allowed if the sender is a member of the group.
   */
  canMessageUser(senderId: string, recipientOrConvId: string): { allowed: boolean; reasonBn: string; reasonEn: string } {
    if (!senderId || !recipientOrConvId) {
      return {
        allowed: false,
        reasonBn: 'মেসেজ পাঠানোর তথ্য অসম্পূর্ণ।',
        reasonEn: 'Incomplete message recipient information.',
      };
    }

    const conv = this.conversations.get(recipientOrConvId);
    const isGroup = Boolean(
      recipientOrConvId.startsWith('group_chat_') ||
      conv?.groupName ||
      (Array.isArray(conv?.participantIds) && conv.participantIds.length > 2)
    );

    if (isGroup) {
      if (conv && !conv.participantIds.includes(senderId)) {
        return {
          allowed: false,
          reasonBn: 'আপনি এই গ্রুপ চ্যাটের সদস্য নন।',
          reasonEn: 'You are not a member of this group chat.',
        };
      }
      return { allowed: true, reasonBn: '', reasonEn: '' };
    }

    const directRecipientId = conv
      ? conv.participantIds.find((pid) => pid !== senderId) || recipientOrConvId
      : recipientOrConvId;

    if (!directRecipientId || directRecipientId === senderId) {
      return {
        allowed: false,
        reasonBn: 'নিজের ইনবক্সে মেসেজ পাঠানো যাবে না।',
        reasonEn: 'Cannot message yourself.',
      };
    }

    if (this.areUsersFriends(senderId, directRecipientId)) {
      return { allowed: true, reasonBn: '', reasonEn: '' };
    }

    const recipientUser = this.users.get(directRecipientId);
    const recipientName = recipientUser?.name || 'ব্যবহারকারী';

    return {
      allowed: false,
      reasonBn: `${recipientName}-এর সাথে ফ্রেন্ড না হয়ে পার্সোনাল ইনবক্সে মেসেজ পাঠানো যাবে না। মেসেজ পাঠাতে প্রথমে ফ্রেন্ড রিকোয়েস্ট পাঠান।`,
      reasonEn: `You must be friends with ${recipientName} to message their personal inbox. Send a friend request first.`,
    };
  }

  /**
   * Returns all profiles that the current user personally ignored (shown in Friends -> Ignore Profile).
   */
  getIgnoredProfiles(): User[] {
    const current = this.getCurrentUser();
    if (!current) return [];
    const ignoredSet = new Set([
      ...(current.ignoredProfileIds || []),
      ...(current.hiddenSuggestionIds || []),
    ]);
    const list: User[] = [];
    ignoredSet.forEach((uid) => {
      if (!uid || uid === current.id) return;
      const u = this.users.get(uid);
      if (u && u.accountStatus !== 'banned') {
        list.push(u);
      }
    });
    return list;
  }

  /**
   * Permanently ignores `targetUserId` across devices with two-way mutual hiding so neither user's ID automatically surfaces to the other.
   */
  ignoreUserProfile(targetUserId: string) {
    const current = this.getCurrentUser();
    if (!current || !targetUserId || current.id === targetUserId) return;

    const nowMs = Date.now();
    const myIgnored = new Set([
      ...(current.ignoredProfileIds || []),
      ...(current.hiddenSuggestionIds || []),
      targetUserId,
    ]);
    current.ignoredProfileIds = Array.from(myIgnored);
    current.hiddenSuggestionIds = Array.from(myIgnored);
    current.pendingIncomingRequestIds = current.pendingIncomingRequestIds.filter(
      (id) => id !== targetUserId
    );
    current.pendingOutgoingRequestIds = current.pendingOutgoingRequestIds.filter(
      (id) => id !== targetUserId
    );
    current.updatedAtMs = nowMs;
    current.relationshipUpdatedAtMs = nowMs;
    this.users.set(current.id, { ...current });
    this.saveSessionSnapshot(current);

    const target = this.users.get(targetUserId);
    if (target) {
      const theirIgnoredBy = new Set([...(target.ignoredByUserIds || []), current.id]);
      target.ignoredByUserIds = Array.from(theirIgnoredBy);
      target.pendingIncomingRequestIds = target.pendingIncomingRequestIds.filter(
        (id) => id !== current.id
      );
      target.pendingOutgoingRequestIds = target.pendingOutgoingRequestIds.filter(
        (id) => id !== current.id
      );
      target.updatedAtMs = nowMs;
      target.relationshipUpdatedAtMs = nowMs;
      this.users.set(target.id, { ...target });
    }

    this.purgeLocalFriendRequestNotifications(current.id, targetUserId);
    this.purgeLocalFriendRequestNotifications(targetUserId, current.id);
    this.persistUsers(false, true);
    dbEventBus.notify();

    void this.dispatchFriendActionToServer(current.id, targetUserId, 'ignore_profile');
  }

  /**
   * Removes `targetUserId` from the current user's Ignored Profiles list.
   * Note: if the other user also independently ignored the current user, mutual hiding stays active!
   */
  unignoreUserProfile(targetUserId: string) {
    const current = this.getCurrentUser();
    if (!current || !targetUserId || current.id === targetUserId) return;

    const nowMs = Date.now();
    current.ignoredProfileIds = (current.ignoredProfileIds || []).filter(
      (id) => id !== targetUserId
    );
    current.hiddenSuggestionIds = (current.hiddenSuggestionIds || []).filter(
      (id) => id !== targetUserId
    );
    current.updatedAtMs = nowMs;
    current.relationshipUpdatedAtMs = nowMs;
    this.users.set(current.id, { ...current });
    this.saveSessionSnapshot(current);

    const target = this.users.get(targetUserId);
    if (target) {
      target.ignoredByUserIds = (target.ignoredByUserIds || []).filter((id) => id !== current.id);
      target.updatedAtMs = nowMs;
      target.relationshipUpdatedAtMs = nowMs;
      this.users.set(target.id, { ...target });
    }

    this.persistUsers(false, true);
    dbEventBus.notify();

    void this.dispatchFriendActionToServer(current.id, targetUserId, 'unignore_profile');
  }

  dismissFriendSuggestion(targetUserId: string) {
    this.ignoreUserProfile(targetUserId);
  }

  restoreHiddenSuggestions() {
    const ignored = this.getIgnoredProfiles();
    ignored.forEach((u) => this.unignoreUserProfile(u.id));
  }

  // --- Messenger Ignore & Spam Controls (Blocked Calls/Popups + Silent Spam Folder) ---
  isMessengerUserIgnored(targetUserId: string): boolean {
    const current = this.getCurrentUser();
    if (!current || !targetUserId || current.id === targetUserId) return false;
    return Boolean(current.messengerIgnoredUserIds?.includes(targetUserId));
  }

  isConversationWithMessengerIgnoredUser(conv?: Conversation | null): boolean {
    const current = this.getCurrentUser();
    if (!current || !conv || !Array.isArray(conv.participantIds)) return false;
    if (conv.id.startsWith('group_chat_') || conv.groupName || conv.participantIds.length > 2) {
      return false;
    }
    const partnerId = conv.participantIds.find((pid) => pid !== current.id);
    if (!partnerId) return false;
    return Boolean(current.messengerIgnoredUserIds?.includes(partnerId));
  }

  getMessengerIgnoredUsers(): User[] {
    const current = this.getCurrentUser();
    if (!current) return [];
    const list: User[] = [];
    for (const uid of current.messengerIgnoredUserIds || []) {
      if (!uid || uid === current.id) continue;
      const u = this.users.get(uid);
      if (u && u.accountStatus !== 'banned') {
        list.push(u);
      }
    }
    return list;
  }

  ignoreMessengerUser(targetUserId: string) {
    const current = this.getCurrentUser();
    if (!current || !targetUserId || current.id === targetUserId) return;
    const nowMs = Date.now();
    const set = new Set([...(current.messengerIgnoredUserIds || []), targetUserId]);
    current.messengerIgnoredUserIds = Array.from(set);
    current.updatedAtMs = nowMs;
    current.relationshipUpdatedAtMs = nowMs;
    this.users.set(current.id, { ...current });
    this.saveSessionSnapshot(current);
    this.persistUsers(false, true);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('juktora:messenger-user-ignored', { detail: { userId: targetUserId } })
      );
    }
    dbEventBus.notify();
    void this.dispatchFriendActionToServer(current.id, targetUserId, 'messenger_ignore');
  }

  unignoreMessengerUser(targetUserId: string) {
    const current = this.getCurrentUser();
    if (!current || !targetUserId || current.id === targetUserId) return;
    const nowMs = Date.now();
    current.messengerIgnoredUserIds = (current.messengerIgnoredUserIds || []).filter(
      (id) => id !== targetUserId
    );
    current.updatedAtMs = nowMs;
    current.relationshipUpdatedAtMs = nowMs;
    this.users.set(current.id, { ...current });
    this.saveSessionSnapshot(current);
    this.persistUsers(false, true);
    dbEventBus.notify();
    void this.dispatchFriendActionToServer(current.id, targetUserId, 'messenger_unignore');
  }

  /**
   * Silently logs an incoming audio/video call from an ignored Messenger user into their Spam thread without ringing.
   */
  recordFilteredSpamCall(callerId: string, callId: string, callType: 'audio' | 'video') {
    const current = this.getCurrentUser();
    if (!current || !callerId || !callId || current.id === callerId) return;
    const conv = this.getOrCreateConversation(callerId);
    const spamCallMsgId = `msg_spamcall_${callId}`;
    const existingMsgs = this.messages.get(conv.id) || [];
    if (existingMsgs.some((m) => m.id === spamCallMsgId)) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const callLabel = callType === 'video' ? '📹 Video call' : '📞 Audio call';
    const spamMsg: Message = {
      id: spamCallMsgId,
      conversationId: conv.id,
      senderId: callerId,
      text: callLabel,
      callLog: {
        callType,
        status: 'missed',
      },
      createdAt: nowIso,
      deliveredTo: [callerId],
      readBy: [callerId],
      reactions: {},
      updatedAtMs: nowMs,
    };

    const nextMsgs = [...existingMsgs, spamMsg];
    this.messages.set(conv.id, nextMsgs);
    const nextConv: Conversation = {
      ...conv,
      unreadCount: {
        ...(conv.unreadCount || {}),
        [current.id]: (conv.unreadCount?.[current.id] || 0) + 1,
      },
      lastMessage: {
        text: callLabel,
        senderId: callerId,
        createdAt: nowIso,
      },
      lastMessageAtMs: nowMs,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };
    this.conversations.set(conv.id, nextConv);
    this.persistMessages(true);
    this.persistConversations(true);
    dbEventBus.notify();
  }

  private ensureDefaultCustomLists(user: User): CustomFriendList[] {
    if (Array.isArray(user.customFriendLists) && user.customFriendLists.length > 0) {
      return user.customFriendLists;
    }
    const now = new Date().toISOString();
    const defaults: CustomFriendList[] = [
      {
        id: 'preset_close_friends',
        name: 'Close Friends',
        preset: 'close_friends',
        description: 'Your closest friends who matter most to you.',
        memberIds: [],
        createdAt: now,
      },
      {
        id: 'preset_acquaintances',
        name: 'Acquaintances',
        preset: 'acquaintances',
        description: 'People you want to stay connected with casually.',
        memberIds: [],
        createdAt: now,
      },
      {
        id: 'preset_restricted',
        name: 'Restricted',
        preset: 'restricted',
        description: 'Friends who can only see posts you share publicly.',
        memberIds: [],
        createdAt: now,
      },
    ];
    user.customFriendLists = defaults;
    this.users.set(user.id, { ...user });
    this.persistUsers();
    return defaults;
  }

  getCustomFriendLists(): CustomFriendList[] {
    const current = this.getCurrentUser();
    if (!current) return [];
    return this.ensureDefaultCustomLists(current);
  }

  createCustomFriendList(
    name: string,
    description = '',
    initialMemberIds: string[] = []
  ): CustomFriendList | null {
    const current = this.getCurrentUser();
    const trimmed = name.trim();
    if (!current || !trimmed) return null;
    const existing = this.ensureDefaultCustomLists(current);
    const validMembers = initialMemberIds.filter((id) => current.friendIds.includes(id));
    const newList: CustomFriendList = {
      id: `clist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      preset: 'custom',
      description: description.trim() || 'Custom friend list',
      memberIds: Array.from(new Set(validMembers)),
      createdAt: new Date().toISOString(),
    };
    current.customFriendLists = [...existing, newList];
    this.users.set(current.id, { ...current });
    this.persistUsers();
    dbEventBus.notify();
    return newList;
  }

  updateCustomFriendList(
    listId: string,
    updates: { name?: string; description?: string }
  ): boolean {
    const current = this.getCurrentUser();
    if (!current) return false;
    const existing = this.ensureDefaultCustomLists(current);
    const idx = existing.findIndex((l) => l.id === listId);
    if (idx === -1) return false;
    const target = existing[idx];
    const nextName =
      target.preset === 'custom' && updates.name && updates.name.trim()
        ? updates.name.trim()
        : target.name;
    const nextDesc =
      typeof updates.description === 'string'
        ? updates.description.trim()
        : target.description;
    const updated = [...existing];
    updated[idx] = { ...target, name: nextName, description: nextDesc };
    current.customFriendLists = updated;
    this.users.set(current.id, { ...current });
    this.persistUsers();
    dbEventBus.notify();
    return true;
  }

  deleteCustomFriendList(listId: string): boolean {
    const current = this.getCurrentUser();
    if (!current) return false;
    const existing = this.ensureDefaultCustomLists(current);
    const target = existing.find((l) => l.id === listId);
    if (!target || target.preset !== 'custom') return false;
    current.customFriendLists = existing.filter((l) => l.id !== listId);
    this.users.set(current.id, { ...current });
    this.persistUsers();
    dbEventBus.notify();
    return true;
  }

  toggleCustomListMember(listId: string, friendId: string): boolean {
    const current = this.getCurrentUser();
    if (!current || !current.friendIds.includes(friendId)) return false;
    const existing = this.ensureDefaultCustomLists(current);
    const idx = existing.findIndex((l) => l.id === listId);
    if (idx === -1) return false;
    const target = existing[idx];
    const members = new Set(target.memberIds);
    let added = false;
    if (members.has(friendId)) {
      members.delete(friendId);
      added = false;
    } else {
      members.add(friendId);
      added = true;
    }
    const updated = [...existing];
    updated[idx] = { ...target, memberIds: Array.from(members) };
    current.customFriendLists = updated;
    this.users.set(current.id, { ...current });
    this.persistUsers();
    dbEventBus.notify();
    return added;
  }

  // --- Follow & Block (Profiles & Pages) ---
  isFollowingUser(targetUserId: string): boolean {
    const current = this.getCurrentUser();
    if (!current) return false;
    return Boolean(current.followingIds?.includes(targetUserId));
  }

  toggleFollowUser(targetUserId: string): boolean {
    const current = this.getCurrentUser();
    const target = this.users.get(targetUserId);
    if (!current || !target || current.id === targetUserId) return false;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const myFollowing = new Set(current.followingIds || []);
    const theirFollowers = new Set(target.followerIds || []);
    let nowFollowing = false;

    if (myFollowing.has(targetUserId)) {
      myFollowing.delete(targetUserId);
      theirFollowers.delete(current.id);
      nowFollowing = false;
    } else {
      myFollowing.add(targetUserId);
      theirFollowers.add(current.id);
      nowFollowing = true;
    }

    current.followingIds = Array.from(myFollowing);
    current.updatedAtMs = nowMs;
    current.relationshipUpdatedAtMs = nowMs;
    target.followerIds = Array.from(theirFollowers);
    target.updatedAtMs = nowMs;
    target.relationshipUpdatedAtMs = nowMs;
    this.users.set(current.id, { ...current });
    this.users.set(target.id, { ...target });

    let followNotif: NotificationItem | null = null;
    if (nowFollowing) {
      followNotif = {
        id: `notif_fol_${current.id}_${target.id}_${nowMs}`,
        recipientId: target.id,
        senderId: current.id,
        type: 'user_follow',
        targetView: 'profile',
        createdAt: nowIso,
        updatedAtMs: nowMs,
        read: false,
      };
      this.notifications.set(followNotif.id, followNotif);
      this.persistNotifications(true);
    }

    this.persistUsers(false, true);
    dbEventBus.notify();

    void this.dispatchFriendActionToServer(
      current.id,
      targetUserId,
      nowFollowing ? 'follow' : 'unfollow',
      followNotif
    );
    return nowFollowing;
  }

  isUserBlocked(targetUserId: string): boolean {
    const current = this.getCurrentUser();
    if (!current) return false;
    return Boolean(current.blockedUserIds?.includes(targetUserId));
  }

  toggleBlockUser(targetUserId: string): boolean {
    const current = this.getCurrentUser();
    const target = this.users.get(targetUserId);
    if (!current || current.id === targetUserId) return false;

    const blocked = new Set(current.blockedUserIds || []);
    let isNowBlocked = false;
    if (blocked.has(targetUserId)) {
      blocked.delete(targetUserId);
      isNowBlocked = false;
    } else {
      blocked.add(targetUserId);
      isNowBlocked = true;
      current.friendIds = current.friendIds.filter((id) => id !== targetUserId);
      current.followingIds = (current.followingIds || []).filter((id) => id !== targetUserId);
      current.pendingOutgoingRequestIds = current.pendingOutgoingRequestIds.filter((id) => id !== targetUserId);
      current.pendingIncomingRequestIds = current.pendingIncomingRequestIds.filter((id) => id !== targetUserId);
      if (target) {
        target.friendIds = target.friendIds.filter((id) => id !== current.id);
        target.followerIds = (target.followerIds || []).filter((id) => id !== current.id);
        this.users.set(target.id, { ...target });
      }
    }

    current.blockedUserIds = Array.from(blocked);
    this.users.set(current.id, { ...current });
    this.persistUsers();
    dbEventBus.notify();
    return isNowBlocked;
  }

  isPageBlocked(pageId: string): boolean {
    const current = this.getCurrentUser();
    if (!current) return false;
    return Boolean(current.blockedPageIds?.includes(pageId));
  }

  toggleBlockPage(pageId: string): boolean {
    const current = this.getCurrentUser();
    if (!current) return false;
    const blocked = new Set(current.blockedPageIds || []);
    let isNowBlocked = false;
    if (blocked.has(pageId)) {
      blocked.delete(pageId);
      isNowBlocked = false;
    } else {
      blocked.add(pageId);
      isNowBlocked = true;
    }
    current.blockedPageIds = Array.from(blocked);
    this.users.set(current.id, { ...current });
    this.persistUsers();
    dbEventBus.notify();
    return isNowBlocked;
  }

  // --- Comprehensive Username / User ID / Name / Nickname Search Helpers ---
  private normalizeBengaliDigitsInText(str: string): string {
    if (!str) return '';
    const bn = '০১২৩৪৫৬৭৮৯';
    let out = '';
    for (const ch of str) {
      const idx = bn.indexOf(ch);
      out += idx !== -1 ? String(idx) : ch;
    }
    return out;
  }

  private parseUserSearchTokens(rawQuery: string): {
    q: string;
    handleQ: string;
    compactQ: string;
    profileIdQ: string;
    phoneDigitsQ: string;
    tokens: string[];
  } {
    let q = this.normalizeBengaliDigitsInText(rawQuery || '')
      .trim()
      .toLowerCase();
    let profileIdQ = '';
    const profileParamMatch = q.match(/[?&]profile=([a-z0-9_.-]+)/i);
    if (profileParamMatch) {
      profileIdQ = profileParamMatch[1].toLowerCase();
    } else if (q.includes('/') && !q.includes(' ')) {
      const lastSeg = q.split('/').filter(Boolean).pop() || '';
      if (lastSeg) {
        q = lastSeg;
      }
    }

    const handleQ = q.replace(/^@+\s*/, '').trim();
    const compactQ = handleQ.replace(/[\s._-]+/g, '');
    const phoneDigitsQ = handleQ.replace(/\D/g, '');
    const tokens = handleQ.split(/[\s._-]+/).filter((t) => t.length > 0);
    return { q, handleQ, compactQ, profileIdQ, phoneDigitsQ, tokens };
  }

  matchesUserQuery(u: User, rawQuery: string): boolean {
    if (!u || u.accountStatus === 'banned') return false;
    const { q, handleQ, compactQ, profileIdQ, phoneDigitsQ, tokens } =
      this.parseUserSearchTokens(rawQuery);
    if (!q && !handleQ && !profileIdQ) return false;

    const uid = (u.id || '').toLowerCase();
    if (profileIdQ && uid === profileIdQ) return true;
    if (handleQ && (uid === handleQ || uid.includes(handleQ))) return true;

    const uname = (u.username || '').toLowerCase();
    const compactUname = uname.replace(/[\s._-]+/g, '');
    const fullName = this.normalizeBengaliDigitsInText(u.name || '').toLowerCase();
    const compactName = fullName.replace(/[\s._-]+/g, '');
    const nick = this.normalizeBengaliDigitsInText(u.nickname || '').toLowerCase();
    const compactNick = nick.replace(/[\s._-]+/g, '');
    const email = (u.email || '').toLowerCase();
    const emailPrefix = email.includes('@') ? email.split('@')[0] : '';
    const phoneDigits = this.normalizeBengaliDigitsInText(u.phone || '').replace(/\D/g, '');

    if (handleQ.length > 0) {
      if (uname.includes(handleQ)) return true;
      if (fullName.includes(handleQ)) return true;
      if (nick && nick.includes(handleQ)) return true;
      if (email && (email === handleQ || emailPrefix.includes(handleQ))) return true;
    }

    if (compactQ.length >= 2) {
      if (compactUname.includes(compactQ)) return true;
      if (compactName.includes(compactQ)) return true;
      if (compactNick && compactNick.includes(compactQ)) return true;
    }

    // Multi-token match across username, full name, nickname, ID, email prefix, and phone
    if (tokens.length > 1) {
      const combinedPool = `${uname} ${compactUname} ${fullName} ${nick} ${uid} ${emailPrefix} ${phoneDigits}`;
      if (tokens.every((tok) => combinedPool.includes(tok))) {
        return true;
      }
    }

    if (phoneDigitsQ.length >= 4 && phoneDigits && phoneDigits.includes(phoneDigitsQ)) {
      return true;
    }

    if (q.length > 0 && !q.startsWith('@')) {
      if (u.bio && u.bio.toLowerCase().includes(q)) return true;
      if (u.location && u.location.toLowerCase().includes(q)) return true;
      if (u.workplace && u.workplace.toLowerCase().includes(q)) return true;
      if (u.education && u.education.toLowerCase().includes(q)) return true;
    }

    return false;
  }

  scoreUserQuery(u: User, rawQuery: string): number {
    const { q, handleQ, compactQ, profileIdQ, tokens } = this.parseUserSearchTokens(rawQuery);
    const uid = (u.id || '').toLowerCase();
    const uname = (u.username || '').toLowerCase();
    const compactUname = uname.replace(/[\s._-]+/g, '');
    const fullName = this.normalizeBengaliDigitsInText(u.name || '').toLowerCase();
    const nick = this.normalizeBengaliDigitsInText(u.nickname || '').toLowerCase();

    if (profileIdQ && uid === profileIdQ) return 1000;
    if (handleQ && uid === handleQ) return 990;
    if (handleQ && uname === handleQ) return 970;
    if (compactQ && compactUname === compactQ) return 940;
    if (handleQ && uname.startsWith(handleQ)) return 900;
    if (compactQ && compactUname.startsWith(compactQ)) return 860;
    if (handleQ && nick === handleQ) return 840;
    if (handleQ && fullName === handleQ) return 820;
    if (handleQ && uname.includes(handleQ)) return 780;
    if (tokens.length > 1 && tokens.every((tok) => uname.includes(tok))) return 760;
    if (handleQ && nick.startsWith(handleQ)) return 730;
    if (handleQ && fullName.startsWith(handleQ || q)) return 700;
    if (handleQ && nick.includes(handleQ)) return 650;
    if (handleQ && fullName.includes(handleQ || q)) return 620;
    return 100;
  }

  // --- Global Facebook-Style Unified Search (Posts, People, Photos, Videos, Marketplace, Pages, Groups, Events) ---
  globalSearch(rawQuery: string): {
    posts: Post[];
    people: User[];
    photos: Post[];
    videos: Post[];
    marketplace: MarketplaceSearchItem[];
    pages: Page[];
    groups: Group[];
    events: EventItem[];
  } {
    const trimmed = (rawQuery || '').trim();
    const q = trimmed.toLowerCase();
    const handleQ = q.replace(/^@+\s*/, '').trim();
    if (!q && !handleQ) {
      return {
        posts: [],
        people: [],
        photos: [],
        videos: [],
        marketplace: [],
        pages: [],
        groups: [],
        events: [],
      };
    }

    const current = this.getCurrentUser();
    const blockedUsers = new Set(current?.blockedUserIds || []);
    const blockedPages = new Set(current?.blockedPageIds || []);
    const term = handleQ || q;
    const tokens = term.split(/\s+/).filter(Boolean);

    const matchesTokens = (haystack: string): boolean => {
      if (!haystack) return false;
      const lower = haystack.toLowerCase();
      if (lower.includes(term)) return true;
      return tokens.length > 1 && tokens.every((tk) => lower.includes(tk));
    };

    const people = Array.from(this.users.values())
      .filter((u) => {
        if (blockedUsers.has(u.id)) return false;
        if (u.accountStatus === 'banned' || u.accountStatus === 'suspended') return false;
        if (this.isMutuallyIgnoredProfile(u.id)) return false;
        if (this.matchesUserQuery(u, trimmed)) return true;
        const extraBio = [
          u.location,
          u.hometown,
          u.workplace,
          u.workPosition,
          u.education,
          u.highSchool,
          u.bio,
        ]
          .filter(Boolean)
          .join(' ');
        return matchesTokens(extraBio);
      })
      .sort((a, b) => {
        const diff = this.scoreUserQuery(b, trimmed) - this.scoreUserQuery(a, trimmed);
        if (diff !== 0) return diff;
        return this.getUserCreatedTimeMs(b) - this.getUserCreatedTimeMs(a);
      });

    const pages = Array.from(this.pages.values()).filter((p) => {
      if (blockedPages.has(p.id)) return false;
      return matchesTokens(
        [p.name, p.category, p.description, p.location, p.website].filter(Boolean).join(' ')
      );
    });

    const groups = Array.from(this.groups.values()).filter((g) => {
      return matchesTokens([g.name, g.category, g.description].filter(Boolean).join(' '));
    });

    const allVisiblePosts = this.getPosts();

    const posts = allVisiblePosts.filter((post) => {
      const author = this.users.get(post.authorId);
      const page = post.pageId ? this.pages.get(post.pageId) : undefined;
      const group = post.groupId ? this.groups.get(post.groupId) : undefined;
      const combinedPostText = [
        post.content,
        post.videoTitle,
        post.videoDescription,
        post.videoCategory,
        post.location,
        post.feeling,
        post.productLink?.title,
        page?.name,
        group?.name,
      ]
        .filter(Boolean)
        .join(' ');
      return (
        matchesTokens(combinedPostText) || Boolean(author && this.matchesUserQuery(author, trimmed))
      );
    });

    const photos = posts.filter((p) => p.mediaType === 'image' && Boolean(p.mediaUrl));
    const videos = posts.filter((p) => p.mediaType === 'video' && Boolean(p.mediaUrl));

    const marketplace: MarketplaceSearchItem[] = this.getMarketplaceItems().filter((item) =>
      matchesTokens(
        [item.title, item.location, item.price, item.sellerName, item.category, item.description]
          .filter(Boolean)
          .join(' ')
      )
    );

    const events = this.getEvents().filter((ev) =>
      matchesTokens(
        [ev.title, ev.description, ev.location, ev.organizer, ev.date, ev.time]
          .filter(Boolean)
          .join(' ')
      )
    );

    return { posts, people, photos, videos, marketplace, pages, groups, events };
  }

  // --- Notifications ---
  getNotifications(): NotificationItem[] {
    const user = this.getCurrentUser();
    if (!user) return [];
    return Array.from(this.notifications.values())
      .filter((n) => n.recipientId === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  addNotification(data: {
    recipientId: string;
    senderId: string;
    type: NotificationItem['type'];
    postId?: string;
    commentId?: string;
    groupId?: string;
    pageId?: string;
    eventId?: string;
    targetView?: NotificationItem['targetView'];
    reactionType?: ReactionType;
    customText?: string;
  }) {
    const notif: NotificationItem = {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      recipientId: data.recipientId,
      senderId: data.senderId,
      type: data.type,
      postId: data.postId,
      commentId: data.commentId,
      groupId: data.groupId,
      pageId: data.pageId,
      eventId: data.eventId,
      targetView: data.targetView,
      reactionType: data.reactionType,
      customText: data.customText,
      createdAt: new Date().toISOString(),
      read: false,
    };
    this.notifications.set(notif.id, notif);
    this.persistNotifications();
    dbEventBus.notify();
  }

  markNotificationRead(notifId: string) {
    const n = this.notifications.get(notifId);
    if (n) {
      n.read = true;
      this.notifications.set(notifId, { ...n });
      this.persistNotifications();
      dbEventBus.notify();
    }
  }

  markAllNotificationsRead() {
    const user = this.getCurrentUser();
    if (!user) return;
    this.notifications.forEach((n) => {
      if (n.recipientId === user.id) n.read = true;
    });
    this.persistNotifications();
    dbEventBus.notify();
  }

  // =========================================================================
  // ENTERPRISE ADMIN PANEL SERVICE LAYER (RBAC, MODERATION, AUDIT & SETTINGS)
  // =========================================================================

  private persistAdminCollection(key: string, data: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {}
  }

  getAdminWorkspaceTheme(): 'light' | 'dark' {
    const stored = localStorage.getItem(STORAGE_KEYS.ADMIN_THEME);
    return stored === 'dark' ? 'dark' : 'light';
  }

  setAdminWorkspaceTheme(theme: 'light' | 'dark') {
    localStorage.setItem(STORAGE_KEYS.ADMIN_THEME, theme);
    dbEventBus.notify();
  }

  getEffectiveAdminRole(user?: User | null): AdminRoleType | null {
    const target = user !== undefined ? user : this.getCurrentUser();
    if (!target) return null;
    if (target.adminRole) return target.adminRole;
    if (target.role === 'admin') return 'super_admin';
    return null;
  }

  isAuthorizedAdmin(user?: User | null): boolean {
    return Boolean(this.getEffectiveAdminRole(user));
  }

  getRolePermissionsMap(): Record<AdminRoleType, AdminPermission[]> {
    return { ...this.rolePermissions };
  }

  hasAdminPermission(permission: AdminPermission): boolean {
    const role = this.getEffectiveAdminRole();
    if (!role) return false;
    if (role === 'super_admin') return true;
    const perms = this.rolePermissions[role] || [];
    return perms.includes(permission);
  }

  private assertPermission(permission: AdminPermission): {
    ok: boolean;
    admin?: User;
    role?: AdminRoleType;
    error?: string;
  } {
    const admin = this.getCurrentUser();
    const role = this.getEffectiveAdminRole(admin);
    if (!admin || !role) {
      return { ok: false, error: 'Unauthorized: Active administrator session required.' };
    }
    if (!this.hasAdminPermission(permission)) {
      this.createSecurityAlert(
        'medium',
        'Unauthorized Permission Attempt Blocked',
        `${admin.name} (${role}) attempted restricted operation requiring "${permission}".`
      );
      return {
        ok: false,
        error: `Forbidden: Your assigned role (${role.replace(/_/g, ' ')}) lacks "${permission}" permission.`,
      };
    }
    // Touch active session timestamp
    const sess = this.adminSessions.get(`sess_${admin.id}`);
    if (sess) {
      sess.lastActiveAt = new Date().toISOString();
      this.adminSessions.set(sess.id, { ...sess });
      this.persistAdminCollection(
        STORAGE_KEYS.ADMIN_SESSIONS,
        Array.from(this.adminSessions.values())
      );
    }
    return { ok: true, admin, role };
  }

  private recordAdminLogin(entry: Omit<AdminLoginRecord, 'id' | 'createdAt'>) {
    const rec: AdminLoginRecord = {
      id: `login_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...entry,
      createdAt: new Date().toISOString(),
    };
    this.loginHistory = [rec, ...this.loginHistory].slice(0, 250);
    this.persistAdminCollection(STORAGE_KEYS.ADMIN_LOGIN_HISTORY, this.loginHistory);
  }

  logAdminAction(params: {
    action: string;
    category: AdminAuditLog['category'];
    targetType: string;
    targetId: string;
    targetLabel: string;
    reason?: string;
    metadata?: string;
  }) {
    const admin = this.getCurrentUser();
    const role = this.getEffectiveAdminRole(admin) || 'read_only_auditor';
    const entry: AdminAuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      adminId: admin?.id || 'system',
      adminName: admin?.name || 'System Process',
      adminRole: role,
      action: params.action,
      category: params.category,
      targetType: params.targetType,
      targetId: params.targetId,
      targetLabel: params.targetLabel,
      reason: params.reason,
      metadata: params.metadata,
      createdAt: new Date().toISOString(),
    };
    this.auditLogs = [entry, ...this.auditLogs].slice(0, 500);
    this.persistAdminCollection(STORAGE_KEYS.ADMIN_AUDIT_LOGS, this.auditLogs);
  }

  createSecurityAlert(
    severity: SecurityAlert['severity'],
    title: string,
    description: string
  ): SecurityAlert {
    const alert: SecurityAlert = {
      id: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      severity,
      title,
      description,
      resolved: false,
      createdAt: new Date().toISOString(),
    };
    this.securityAlerts.set(alert.id, alert);
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_SECURITY_ALERTS,
      Array.from(this.securityAlerts.values())
    );
    return alert;
  }

  // --- Password-Redacted User Management ---
  getAdminSafeUsers(): SafeAdminUser[] {
    const auth = this.assertPermission('view_users');
    if (!auth.ok) return [];
    return Array.from(this.users.values()).map((u) => {
      const { password: _redacted, ...safe } = u;
      return {
        ...safe,
        accountStatus: u.accountStatus || 'active',
      };
    });
  }

  adminSetUserStatus(
    targetUserId: string,
    status: UserAccountStatus,
    reason: string,
    suspendDays?: number
  ): { success: boolean; error?: string } {
    const perm: AdminPermission = status === 'banned' ? 'ban_users' : 'manage_users';
    const auth = this.assertPermission(perm);
    if (!auth.ok) return { success: false, error: auth.error };
    if (!reason.trim()) {
      return { success: false, error: 'A valid administrative reason is required.' };
    }

    const target = this.users.get(targetUserId);
    if (!target) return { success: false, error: 'Target user not found.' };

    // Prevent banning/suspending oneself or a super_admin by a lower role
    if (target.id === auth.admin!.id && status !== 'active') {
      return { success: false, error: 'You cannot suspend or ban your own active administrator account.' };
    }
    if (this.getEffectiveAdminRole(target) === 'super_admin' && auth.role !== 'super_admin') {
      return { success: false, error: 'Privilege protection: Cannot restrict a Super Admin account.' };
    }

    target.accountStatus = status;
    target.statusReason = reason.trim();

    if (status === 'warned') {
      target.warningsCount = (target.warningsCount || 0) + 1;
      const history = target.warningHistory || [];
      history.unshift({
        id: `warn_${Date.now()}`,
        reason: reason.trim(),
        adminId: auth.admin!.id,
        adminName: auth.admin!.name,
        createdAt: new Date().toISOString(),
      });
      target.warningHistory = history;
    } else if (status === 'suspended') {
      const days = Math.max(1, suspendDays || 7);
      target.suspendedUntil = new Date(Date.now() + days * 86_400_000).toISOString();
    } else if (status === 'active') {
      target.suspendedUntil = undefined;
    }

    this.users.set(target.id, { ...target });
    this.persistUsers(true);
    if (this.isBrowserOnline()) {
      void saveUserToCloudDirect(target);
    }

    this.logAdminAction({
      action:
        status === 'active'
          ? 'Restored User Account'
          : status === 'warned'
          ? 'Issued Account Warning'
          : status === 'suspended'
          ? `Suspended User Account (${suspendDays || 7}d)`
          : 'Banned User Account',
      category: 'user',
      targetType: 'user',
      targetId: target.id,
      targetLabel: `${target.name} (@${target.username})`,
      reason: reason.trim(),
    });

    dbEventBus.notify();
    return { success: true };
  }

  adminSetUserVerification(
    targetUserId: string,
    verified: boolean,
    badgeType: 'blue' | 'green' | 'red',
    reason: string
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('verify_users');
    if (!auth.ok) return { success: false, error: auth.error };
    if (!reason.trim()) return { success: false, error: 'Verification note/reason is required.' };

    const target = this.users.get(targetUserId);
    if (!target) return { success: false, error: 'User not found.' };

    target.isVerified = verified;
    target.verifiedBadgeType = verified ? badgeType : undefined;
    target.verifiedPurchasedAt = verified ? new Date().toISOString() : undefined;
    target.updatedAtMs = Date.now();
    this.users.set(target.id, { ...target });
    this.persistUsers(true);
    if (this.isBrowserOnline()) {
      void saveUserToCloudDirect(target);
    }

    this.logAdminAction({
      action: verified ? `Granted ${badgeType.toUpperCase()} Verification` : 'Revoked Verification Badge',
      category: 'user',
      targetType: 'user',
      targetId: target.id,
      targetLabel: `${target.name} (@${target.username})`,
      reason: reason.trim(),
    });

    dbEventBus.notify();
    return { success: true };
  }

  adminAssignUserRole(
    targetUserId: string,
    newAdminRole: AdminRoleType | 'none',
    reason: string
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_roles');
    if (!auth.ok) return { success: false, error: auth.error };
    if (auth.role !== 'super_admin') {
      this.createSecurityAlert(
        'high',
        'Privilege Escalation Attempt Prevented',
        `${auth.admin!.name} (${auth.role}) attempted to modify administrative role assignments.`
      );
      return { success: false, error: 'Only a Super Admin can assign or revoke administrative roles.' };
    }
    if (!reason.trim()) return { success: false, error: 'Role assignment reason is required.' };

    const target = this.users.get(targetUserId);
    if (!target) return { success: false, error: 'User not found.' };

    // Prevent removing the last super_admin
    if (this.getEffectiveAdminRole(target) === 'super_admin' && newAdminRole !== 'super_admin') {
      const superAdmins = Array.from(this.users.values()).filter(
        (u) => this.getEffectiveAdminRole(u) === 'super_admin'
      );
      if (superAdmins.length <= 1) {
        return {
          success: false,
          error: 'Safety lock: Cannot demote the only Super Admin on the platform.',
        };
      }
    }

    if (newAdminRole === 'none') {
      target.role = 'user';
      target.adminRole = undefined;
    } else {
      target.role = 'admin';
      target.adminRole = newAdminRole;
    }
    target.updatedAtMs = Date.now();

    this.users.set(target.id, { ...target });
    this.persistUsers(true);
    if (this.isBrowserOnline()) {
      void saveUserToCloudDirect(target);
    }

    this.logAdminAction({
      action: newAdminRole === 'none' ? 'Revoked Admin Access' : `Assigned Role: ${newAdminRole}`,
      category: 'security',
      targetType: 'user',
      targetId: target.id,
      targetLabel: `${target.name} (@${target.username})`,
      reason: reason.trim(),
    });

    dbEventBus.notify();
    return { success: true };
  }

  adminUpdateRolePermissions(
    role: AdminRoleType,
    permissions: AdminPermission[]
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_roles');
    if (!auth.ok || auth.role !== 'super_admin') {
      return { success: false, error: 'Only a Super Admin can modify role permission matrices.' };
    }
    if (role === 'super_admin') {
      return { success: false, error: 'Super Admin permissions are immutable.' };
    }
    this.rolePermissions[role] = Array.from(new Set(permissions));
    this.persistAdminCollection(STORAGE_KEYS.ADMIN_ROLE_PERMISSIONS, this.rolePermissions);
    this.logAdminAction({
      action: `Updated Permission Matrix for ${role}`,
      category: 'security',
      targetType: 'role',
      targetId: role,
      targetLabel: role,
      reason: `Configured ${permissions.length} granular permissions`,
    });
    dbEventBus.notify();
    return { success: true };
  }

  // --- Content Management (Reversible Removal & Restoration) ---
  adminGetAllPosts(): Post[] {
    if (!this.assertPermission('view_content').ok) return [];
    return Array.from(this.posts.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  adminGetAllStories(): Story[] {
    if (!this.assertPermission('view_content').ok) return [];
    return Array.from(this.stories.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  adminModeratePost(
    postId: string,
    status: 'published' | 'removed' | 'flagged' | 'under_review',
    reason: string
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('moderate_content');
    if (!auth.ok) return { success: false, error: auth.error };
    if (!reason.trim()) return { success: false, error: 'Moderation reason is required.' };

    const post = this.posts.get(postId);
    if (!post) return { success: false, error: 'Post not found.' };

    post.moderationStatus = status;
    post.moderationReason = reason.trim();
    post.moderatedBy = auth.admin!.name;
    post.moderatedAt = new Date().toISOString();
    this.posts.set(post.id, { ...post });
    this.persistPosts(true);

    this.logAdminAction({
      action:
        status === 'removed'
          ? 'Removed Post (Reversible)'
          : status === 'published'
          ? 'Restored Post to Public Feed'
          : `Marked Post as ${status}`,
      category: 'content',
      targetType: 'post',
      targetId: post.id,
      targetLabel: post.content ? post.content.slice(0, 60) : `Media post (${post.id})`,
      reason: reason.trim(),
    });

    dbEventBus.notify();
    return { success: true };
  }

  adminModerateComment(
    postId: string,
    commentId: string,
    status: 'published' | 'removed' | 'flagged',
    reason: string
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('moderate_content');
    if (!auth.ok) return { success: false, error: auth.error };
    if (!reason.trim()) return { success: false, error: 'Moderation reason is required.' };

    const post = this.posts.get(postId);
    if (!post) return { success: false, error: 'Parent post not found.' };

    let targetText = '';
    const updateRecursive = (list: Comment[]): boolean => {
      for (const c of list) {
        if (c.id === commentId) {
          c.moderationStatus = status;
          c.moderationReason = reason.trim();
          c.moderatedBy = auth.admin!.name;
          c.moderatedAt = new Date().toISOString();
          targetText = c.text;
          return true;
        }
        if (c.replies && updateRecursive(c.replies)) return true;
      }
      return false;
    };

    if (!updateRecursive(post.comments)) {
      return { success: false, error: 'Comment not found.' };
    }

    this.posts.set(post.id, { ...post });
    this.persistPosts();

    this.logAdminAction({
      action: status === 'removed' ? 'Hidden/Removed Comment' : `Comment Status: ${status}`,
      category: 'content',
      targetType: 'comment',
      targetId: commentId,
      targetLabel: targetText.slice(0, 60) || commentId,
      reason: reason.trim(),
    });

    dbEventBus.notify();
    return { success: true };
  }

  adminModerateStory(
    storyId: string,
    status: 'published' | 'removed',
    reason: string
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('moderate_content');
    if (!auth.ok) return { success: false, error: auth.error };
    if (!reason.trim()) return { success: false, error: 'Moderation reason is required.' };

    const story = this.stories.get(storyId);
    if (!story) return { success: false, error: 'Story not found.' };

    story.moderationStatus = status;
    story.moderationReason = reason.trim();
    story.moderatedBy = auth.admin!.name;
    story.moderatedAt = new Date().toISOString();
    this.stories.set(story.id, { ...story });
    this.persistStories();

    this.logAdminAction({
      action: status === 'removed' ? 'Removed Story' : 'Restored Story',
      category: 'content',
      targetType: 'story',
      targetId: story.id,
      targetLabel: story.caption || story.text || story.id,
      reason: reason.trim(),
    });

    dbEventBus.notify();
    return { success: true };
  }

  // --- Pages & Groups Governance ---
  adminGetAllPages(): Page[] {
    if (!this.isAuthorizedAdmin()) return [];
    return Array.from(this.pages.values());
  }

  adminGetAllGroups(): Group[] {
    if (!this.isAuthorizedAdmin()) return [];
    return Array.from(this.groups.values());
  }

  adminUpdatePageGovernance(
    pageId: string,
    updates: {
      isVerified?: boolean;
      verificationStatus?: 'none' | 'pending' | 'verified' | 'rejected';
      isRestricted?: boolean;
      restrictionReason?: string;
      adminIds?: string[];
    },
    reason: string
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_pages');
    if (!auth.ok) return { success: false, error: auth.error };
    if (!reason.trim()) return { success: false, error: 'Administrative reason is required.' };

    const page = this.pages.get(pageId);
    if (!page) return { success: false, error: 'Page not found.' };

    Object.assign(page, updates);
    this.pages.set(page.id, { ...page });
    this.persistPages();

    this.logAdminAction({
      action:
        updates.isRestricted !== undefined
          ? updates.isRestricted
            ? 'Restricted Page'
            : 'Lifted Page Restriction'
          : updates.isVerified !== undefined
          ? updates.isVerified
            ? 'Verified Page'
            : 'Revoked Page Verification'
          : 'Updated Page Governance',
      category: 'page',
      targetType: 'page',
      targetId: page.id,
      targetLabel: page.name,
      reason: reason.trim(),
    });

    dbEventBus.notify();
    return { success: true };
  }

  adminUpdateGroupGovernance(
    groupId: string,
    updates: {
      isRestricted?: boolean;
      restrictionReason?: string;
      privacy?: 'public' | 'private';
      adminIds?: string[];
      memberIds?: string[];
      pendingMemberIds?: string[];
    },
    reason: string
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_groups');
    if (!auth.ok) return { success: false, error: auth.error };
    if (!reason.trim()) return { success: false, error: 'Administrative reason is required.' };

    const group = this.groups.get(groupId);
    if (!group) return { success: false, error: 'Group not found.' };

    Object.assign(group, updates);
    this.groups.set(group.id, { ...group });
    this.persistGroups();

    this.logAdminAction({
      action:
        updates.isRestricted !== undefined
          ? updates.isRestricted
            ? 'Restricted Group'
            : 'Restored Group'
          : 'Updated Group Governance',
      category: 'group',
      targetType: 'group',
      targetId: group.id,
      targetLabel: group.name,
      reason: reason.trim(),
    });

    dbEventBus.notify();
    return { success: true };
  }

  // --- Centralized Reports & Moderation Center ---
  submitModerationReport(data: {
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
    category: string;
    details?: string;
    priority?: ReportPriority;
  }): ModerationReport {
    const reporter = this.getCurrentUser();
    const autoPriority: ReportPriority =
      data.priority ||
      (/violence|harassment|abuse|impersonation|scam/i.test(data.category) ? 'high' : 'medium');
    const now = new Date().toISOString();
    const report: ModerationReport = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      targetType: data.targetType,
      targetId: data.targetId,
      targetLabel: data.targetLabel,
      reporterId: reporter?.id || 'anonymous',
      reporterName: reporter?.name || 'Community Member',
      category: data.category,
      details: data.details,
      priority: autoPriority,
      status: 'pending',
      investigationNotes: [],
      createdAt: now,
      updatedAt: now,
    };
    this.moderationReports.set(report.id, report);
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_REPORTS,
      Array.from(this.moderationReports.values())
    );
    dbEventBus.notify();
    return report;
  }

  getModerationReports(): ModerationReport[] {
    if (!this.isAuthorizedAdmin()) return [];
    return Array.from(this.moderationReports.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  adminUpdateReport(
    reportId: string,
    updates: {
      status?: ReportStatus;
      priority?: ReportPriority;
      assignedModeratorId?: string;
      assignedModeratorName?: string;
      note?: string;
      resolutionAction?: string;
      resolutionReason?: string;
    }
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_reports');
    if (!auth.ok) return { success: false, error: auth.error };

    const rep = this.moderationReports.get(reportId);
    if (!rep) return { success: false, error: 'Report not found.' };

    if (updates.status) rep.status = updates.status;
    if (updates.priority) rep.priority = updates.priority;
    if (updates.assignedModeratorId !== undefined) {
      rep.assignedModeratorId = updates.assignedModeratorId;
      rep.assignedModeratorName = updates.assignedModeratorName;
    }
    if (updates.resolutionAction) rep.resolutionAction = updates.resolutionAction;
    if (updates.resolutionReason) rep.resolutionReason = updates.resolutionReason;

    if (updates.note && updates.note.trim()) {
      rep.investigationNotes.unshift({
        id: `note_${Date.now()}`,
        authorId: auth.admin!.id,
        authorName: auth.admin!.name,
        note: updates.note.trim(),
        createdAt: new Date().toISOString(),
      });
    }

    rep.updatedAt = new Date().toISOString();
    this.moderationReports.set(rep.id, { ...rep });
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_REPORTS,
      Array.from(this.moderationReports.values())
    );

    this.logAdminAction({
      action: `Updated Report (${rep.status.replace(/_/g, ' ')})`,
      category: 'moderation',
      targetType: rep.targetType,
      targetId: rep.targetId,
      targetLabel: rep.targetLabel,
      reason: updates.resolutionReason || updates.note || `Status set to ${rep.status}`,
    });

    dbEventBus.notify();
    return { success: true };
  }

  // --- Appeals Management ---
  submitAppeal(data: {
    userId: string;
    userName: string;
    targetType: AccountAppeal['targetType'];
    targetId: string;
    appealStatement: string;
  }): AccountAppeal {
    const appeal: AccountAppeal = {
      id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      ...data,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.accountAppeals.set(appeal.id, appeal);
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_APPEALS,
      Array.from(this.accountAppeals.values())
    );
    dbEventBus.notify();
    return appeal;
  }

  getAccountAppeals(): AccountAppeal[] {
    if (!this.isAuthorizedAdmin()) return [];
    return Array.from(this.accountAppeals.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  adminResolveAppeal(
    appealId: string,
    decision: 'approved' | 'rejected',
    decisionNote: string
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_reports');
    if (!auth.ok) return { success: false, error: auth.error };
    if (!decisionNote.trim()) return { success: false, error: 'Decision rationale is required.' };

    const appeal = this.accountAppeals.get(appealId);
    if (!appeal) return { success: false, error: 'Appeal not found.' };

    appeal.status = decision;
    appeal.decisionNote = decisionNote.trim();
    appeal.reviewedByName = auth.admin!.name;
    appeal.reviewedAt = new Date().toISOString();
    this.accountAppeals.set(appeal.id, { ...appeal });
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_APPEALS,
      Array.from(this.accountAppeals.values())
    );

    // Automatically restore target when approved
    if (decision === 'approved') {
      if (appeal.targetType === 'account') {
        const u = this.users.get(appeal.targetId);
        if (u) {
          u.accountStatus = 'active';
          u.suspendedUntil = undefined;
          u.statusReason = 'Restored after appeal approval';
          this.users.set(u.id, { ...u });
          this.persistUsers();
        }
      } else if (appeal.targetType === 'post') {
        const p = this.posts.get(appeal.targetId);
        if (p) {
          p.moderationStatus = 'published';
          this.posts.set(p.id, { ...p });
          this.persistPosts();
        }
      }
    }

    this.logAdminAction({
      action: `Appeal ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
      category: 'moderation',
      targetType: appeal.targetType,
      targetId: appeal.targetId,
      targetLabel: appeal.userName,
      reason: decisionNote.trim(),
    });

    dbEventBus.notify();
    return { success: true };
  }

  // --- Communication: Messaging Service Telemetry (Privacy-Preserving), Announcements & Support ---
  adminGetMessagingTelemetry() {
    if (!this.isAuthorizedAdmin()) {
      return { totalConversations: 0, activeTodayConversations: 0, totalMessages: 0, mediaMessages: 0, voiceMessages: 0 };
    }
    const convs = Array.from(this.conversations.values());
    let totalMessages = 0;
    let mediaMessages = 0;
    let voiceMessages = 0;
    const dayAgo = Date.now() - 86_400_000;
    const activeTodayConversations = convs.filter(
      (c) => new Date(c.updatedAt).getTime() >= dayAgo
    ).length;

    this.messages.forEach((list) => {
      totalMessages += list.length;
      list.forEach((m) => {
        if (m.mediaUrl) mediaMessages += 1;
        if (m.audioUrl) voiceMessages += 1;
      });
    });

    return {
      totalConversations: convs.length,
      activeTodayConversations,
      totalMessages,
      mediaMessages,
      voiceMessages,
    };
  }

  adminGetNotificationStats() {
    if (!this.isAuthorizedAdmin()) {
      return { totalNotifications: 0, unreadNotifications: 0, byType: {} as Record<string, number> };
    }
    const all = Array.from(this.notifications.values());
    const byType: Record<string, number> = {};
    let unreadNotifications = 0;
    all.forEach((n) => {
      if (!n.read) unreadNotifications += 1;
      byType[n.type] = (byType[n.type] || 0) + 1;
    });
    return {
      totalNotifications: all.length,
      unreadNotifications,
      byType,
    };
  }

  getAnnouncements(): SystemAnnouncement[] {
    return Array.from(this.announcements.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  adminCreateAnnouncement(data: {
    title: string;
    message: string;
    audience: SystemAnnouncement['audience'];
    priority: SystemAnnouncement['priority'];
    broadcastNotification?: boolean;
  }): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_communication');
    if (!auth.ok) return { success: false, error: auth.error };
    if (!data.title.trim() || !data.message.trim()) {
      return { success: false, error: 'Announcement title and message are required.' };
    }

    const ann: SystemAnnouncement = {
      id: `ann_${Date.now()}`,
      title: data.title.trim(),
      message: data.message.trim(),
      audience: data.audience,
      priority: data.priority,
      isActive: true,
      createdBy: auth.admin!.name,
      createdAt: new Date().toISOString(),
    };
    this.announcements.set(ann.id, ann);
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_ANNOUNCEMENTS,
      Array.from(this.announcements.values())
    );

    if (data.broadcastNotification && this.adminSettings.inAppNotificationsEnabled) {
      this.users.forEach((u) => {
        if (
          data.audience === 'all' ||
          (data.audience === 'verified' && u.isVerified) ||
          (data.audience === 'creators' && u.isMonetized) ||
          (data.audience === 'admins' && Boolean(this.getEffectiveAdminRole(u)))
        ) {
          const notif: NotificationItem = {
            id: `notif_${Date.now()}_${u.id}`,
            recipientId: u.id,
            senderId: auth.admin!.id,
            type: 'friend_accept',
            customText: `${ann.title}: ${ann.message}`,
            createdAt: new Date().toISOString(),
            read: false,
          };
          this.notifications.set(notif.id, notif);
        }
      });
      this.persistNotifications();
    }

    this.logAdminAction({
      action: 'Published Platform Announcement',
      category: 'settings',
      targetType: 'announcement',
      targetId: ann.id,
      targetLabel: ann.title,
      reason: `Audience: ${ann.audience}`,
    });

    dbEventBus.notify();
    return { success: true };
  }

  adminToggleAnnouncement(id: string): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_communication');
    if (!auth.ok) return { success: false, error: auth.error };
    const ann = this.announcements.get(id);
    if (!ann) return { success: false, error: 'Announcement not found.' };
    ann.isActive = !ann.isActive;
    this.announcements.set(id, { ...ann });
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_ANNOUNCEMENTS,
      Array.from(this.announcements.values())
    );
    dbEventBus.notify();
    return { success: true };
  }

  getSupportTickets(): SupportTicket[] {
    if (!this.isAuthorizedAdmin()) return [];
    return Array.from(this.supportTickets.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  createSupportTicket(data: {
    subject: string;
    category: SupportTicket['category'];
    message: string;
    priority?: SupportTicket['priority'];
  }): SupportTicket | null {
    const u = this.getCurrentUser();
    if (!u) return null;
    const now = new Date().toISOString();
    const ticket: SupportTicket = {
      id: `sup_${Date.now()}`,
      userId: u.id,
      userName: u.name,
      subject: data.subject.trim(),
      category: data.category,
      message: data.message.trim(),
      status: 'open',
      priority: data.priority || 'normal',
      createdAt: now,
      updatedAt: now,
    };
    this.supportTickets.set(ticket.id, ticket);
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_SUPPORT,
      Array.from(this.supportTickets.values())
    );
    dbEventBus.notify();
    return ticket;
  }

  adminReplySupportTicket(
    ticketId: string,
    reply: string,
    status: SupportTicket['status']
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_communication');
    if (!auth.ok) return { success: false, error: auth.error };
    const ticket = this.supportTickets.get(ticketId);
    if (!ticket) return { success: false, error: 'Support ticket not found.' };

    ticket.adminReply = reply.trim();
    ticket.status = status;
    ticket.repliedBy = auth.admin!.name;
    ticket.updatedAt = new Date().toISOString();
    this.supportTickets.set(ticket.id, { ...ticket });
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_SUPPORT,
      Array.from(this.supportTickets.values())
    );

    this.logAdminAction({
      action: `Updated Support Ticket (${status})`,
      category: 'user',
      targetType: 'support_ticket',
      targetId: ticket.id,
      targetLabel: ticket.subject,
      reason: reply.trim().slice(0, 80),
    });

    dbEventBus.notify();
    return { success: true };
  }

  // --- Business, Ad Campaigns & Payouts ---
  adminUpdateBoostStatus(
    postId: string,
    boostStatus: 'active' | 'paused' | 'rejected',
    reason: string
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_monetization');
    if (!auth.ok) return { success: false, error: auth.error };
    const post = this.posts.get(postId);
    if (!post) return { success: false, error: 'Campaign post not found.' };

    post.boostStatus = boostStatus;
    if (boostStatus === 'rejected') post.isBoosted = false;
    else post.isBoosted = true;
    this.posts.set(post.id, { ...post });
    this.persistPosts();

    this.logAdminAction({
      action: `Set Ad Campaign Status: ${boostStatus}`,
      category: 'finance',
      targetType: 'post_campaign',
      targetId: post.id,
      targetLabel: post.content.slice(0, 50) || post.id,
      reason,
    });
    dbEventBus.notify();
    return { success: true };
  }

  getPayoutRecords(): PayoutRecord[] {
    if (!this.isAuthorizedAdmin()) return [];
    return Array.from(this.payouts.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  adminCreateOrUpdatePayout(data: {
    id?: string;
    recipientId: string;
    recipientName: string;
    amount: number;
    method: PaymentMethod;
    accountDetails: string;
    status: PayoutRecord['status'];
  }): { success: boolean; error?: string } {
    const auth = this.assertPermission('approve_payments');
    if (!auth.ok) return { success: false, error: auth.error };

    const id = data.id || `payout_${Date.now()}`;
    const existing = this.payouts.get(id);
    const record: PayoutRecord = {
      id,
      recipientId: data.recipientId,
      recipientName: data.recipientName,
      amount: data.amount,
      method: data.method,
      accountDetails: data.accountDetails,
      status: data.status,
      processedBy: auth.admin!.name,
      createdAt: existing?.createdAt || new Date().toISOString(),
      processedAt: data.status === 'paid' ? new Date().toISOString() : existing?.processedAt,
    };
    this.payouts.set(id, record);
    this.persistAdminCollection(STORAGE_KEYS.ADMIN_PAYOUTS, Array.from(this.payouts.values()));

    // Sync any linked user Star Withdrawal request & notify user
    this.starWithdrawals.forEach((sw, swId) => {
      if (sw.payoutId === id) {
        sw.status = data.status === 'paid' ? 'paid' : data.status === 'held' ? 'rejected' : 'pending';
        sw.processedAt = new Date().toISOString();
        this.starWithdrawals.set(swId, { ...sw });
        if (data.status === 'paid') {
          this.addNotification({
            recipientId: sw.userId,
            senderId: auth.admin!.id,
            type: 'payment_approved',
            customText:
              this.language === 'bn'
                ? `✅ আপনার ${sw.starsSold} ⭐ স্টার বিক্রির ৳${sw.amountBdt.toLocaleString()} উইথড্র (${sw.method.toUpperCase()} ${sw.accountNumber}) পরিশোধ করা হয়েছে!`
                : `✅ Your withdrawal of ৳${sw.amountBdt.toLocaleString()} (${sw.starsSold} ⭐ Stars) to ${sw.method.toUpperCase()} ${sw.accountNumber} has been paid!`,
          });
        }
      }
    });
    this.persistStarWithdrawals();

    this.logAdminAction({
      action: `Creator Payout (${data.status.toUpperCase()})`,
      category: 'finance',
      targetType: 'payout',
      targetId: id,
      targetLabel: `${data.recipientName} — BDT ${data.amount}`,
      reason: `Method: ${data.method.toUpperCase()}`,
    });
    dbEventBus.notify();
    return { success: true };
  }

  // --- Security, Sessions, Audit Logs & System Settings ---
  getAdminAuditLogs(): AdminAuditLog[] {
    if (!this.assertPermission('view_security').ok && !this.assertPermission('view_dashboard').ok) {
      return [];
    }
    return [...this.auditLogs];
  }

  getAdminLoginHistory(): AdminLoginRecord[] {
    if (!this.assertPermission('view_security').ok) return [];
    return [...this.loginHistory];
  }

  getAdminSessions(): AdminSession[] {
    if (!this.assertPermission('view_security').ok) return [];
    return Array.from(this.adminSessions.values()).sort(
      (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()
    );
  }

  adminRevokeSession(sessionId: string): { success: boolean; error?: string } {
    const auth = this.assertPermission('view_security');
    if (!auth.ok) return { success: false, error: auth.error };
    const sess = this.adminSessions.get(sessionId);
    if (!sess) return { success: false, error: 'Session not found.' };
    sess.isActive = false;
    this.adminSessions.set(sessionId, { ...sess });
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_SESSIONS,
      Array.from(this.adminSessions.values())
    );
    this.logAdminAction({
      action: 'Terminated Admin Session',
      category: 'security',
      targetType: 'session',
      targetId: sessionId,
      targetLabel: sess.adminName,
      reason: 'Manual session termination by security administrator',
    });
    dbEventBus.notify();
    return { success: true };
  }

  getSecurityAlerts(): SecurityAlert[] {
    if (!this.assertPermission('view_security').ok) return [];
    return Array.from(this.securityAlerts.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  adminResolveSecurityAlert(alertId: string): { success: boolean; error?: string } {
    const auth = this.assertPermission('view_security');
    if (!auth.ok) return { success: false, error: auth.error };
    const al = this.securityAlerts.get(alertId);
    if (!al) return { success: false, error: 'Alert not found.' };
    al.resolved = true;
    al.resolvedBy = auth.admin!.name;
    this.securityAlerts.set(alertId, { ...al });
    this.persistAdminCollection(
      STORAGE_KEYS.ADMIN_SECURITY_ALERTS,
      Array.from(this.securityAlerts.values())
    );
    dbEventBus.notify();
    return { success: true };
  }

  getAdminSystemSettings(): AdminSystemSettings {
    return { ...this.adminSettings };
  }

  adminUpdateSystemSettings(
    partial: Partial<AdminSystemSettings>,
    reason = 'System configuration updated'
  ): { success: boolean; error?: string } {
    const auth = this.assertPermission('manage_settings');
    if (!auth.ok) return { success: false, error: auth.error };

    this.adminSettings = { ...this.adminSettings, ...partial };
    this.persistAdminCollection(STORAGE_KEYS.ADMIN_SETTINGS, this.adminSettings);

    this.logAdminAction({
      action: 'Updated System Settings',
      category: 'settings',
      targetType: 'system_settings',
      targetId: 'global',
      targetLabel: Object.keys(partial).join(', '),
      reason,
    });

    dbEventBus.notify();
    return { success: true };
  }

  adminExportDatabaseSnapshot(): { success: boolean; json?: string; error?: string } {
    const auth = this.assertPermission('export_data');
    if (!auth.ok) return { success: false, error: auth.error };

    const safeUsers = this.getAdminSafeUsers();
    const snapshot = {
      exportedAt: new Date().toISOString(),
      exportedBy: auth.admin!.name,
      siteName: this.adminSettings.siteName,
      counts: {
        users: safeUsers.length,
        posts: this.posts.size,
        stories: this.stories.size,
        pages: this.pages.size,
        groups: this.groups.size,
        events: this.events.size,
        reports: this.moderationReports.size,
        paymentRequests: this.paymentRequests.size,
      },
      users: safeUsers,
      posts: Array.from(this.posts.values()),
      stories: Array.from(this.stories.values()),
      pages: Array.from(this.pages.values()),
      groups: Array.from(this.groups.values()),
      events: Array.from(this.events.values()),
      reports: Array.from(this.moderationReports.values()),
      appeals: Array.from(this.accountAppeals.values()),
      paymentRequests: Array.from(this.paymentRequests.values()),
      auditLogs: this.auditLogs,
      settings: this.adminSettings,
    };

    this.adminSettings.lastBackupAt = snapshot.exportedAt;
    this.persistAdminCollection(STORAGE_KEYS.ADMIN_SETTINGS, this.adminSettings);

    this.logAdminAction({
      action: 'Exported Redacted Platform Backup Snapshot',
      category: 'export',
      targetType: 'database_snapshot',
      targetId: 'snapshot',
      targetLabel: 'Full JSON Backup (Secrets Redacted)',
      reason: 'Authorized backup download',
    });

    dbEventBus.notify();
    return { success: true, json: JSON.stringify(snapshot, null, 2) };
  }

  getStorageHealthMetrics() {
    let usedBytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          const val = localStorage.getItem(key) || '';
          usedBytes += (key.length + val.length) * 2;
        }
      }
    } catch {}
    const quotaBytes = 5 * 1024 * 1024;
    return {
      usedBytes,
      usedKb: Math.round((usedBytes / 1024) * 10) / 10,
      quotaMb: 5,
      usagePercent: Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10),
    };
  }

  // =========================================================================
  // PAID EXTERNAL LINK SHARING & OLD-CONTACT OTP VERIFICATION
  // =========================================================================
  async payForExternalLinkShare(
    wallet: 'coins' | 'stars' | 'approved_payment'
  ): Promise<{ success: boolean; permitToken?: string; error?: string }> {
    const current = this.getCurrentUser();
    if (!current) {
      return { success: false, error: 'Please log in to share external website links.' };
    }
    try {
      const res = await fetch('/api/links/pay-share', {
        method: 'POST',
        headers: this.getViewerHeaders({
          'Content-Type': 'application/json',
          Accept: 'application/json',
        }),
        body: JSON.stringify({
          userId: current.id,
          wallet,
        }),
        cache: 'no-store',
      });
      const data = this.isJsonResponse(res) ? await res.json().catch(() => null) : null;
      if (data?.ok && data.permitToken) {
        if (data.user) {
          const updated = this.ensureUserIntegrity({
            ...current,
            ...data.user,
            updatedAtMs: Date.now(),
          });
          this.users.set(updated.id, updated);
          this.saveSessionSnapshot(updated);
          this.isApplyingRemoteSync = true;
          this.persistUsers(true);
          this.isApplyingRemoteSync = false;
        }
        if (wallet === 'coins' || wallet === 'stars') {
          const tx: CoinTransaction = {
            id: `ctx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            userId: current.id,
            type: 'external_link_spend',
            coinsDelta: wallet === 'coins' ? -1 : 0,
            starsAmount: wallet === 'stars' ? 120 : undefined,
            fromWallet: wallet === 'coins' ? 'juktora_coins' : 'giftable_stars',
            description:
              wallet === 'coins'
                ? 'External Website Link Share Fee (-1 Juktora Coin)'
                : 'External Website Link Share Fee (-120 Stars)',
            createdAt: new Date().toISOString(),
          };
          this.coinTransactions = [tx, ...this.coinTransactions].slice(0, 300);
          this.persistCoinTransactions();
        }
        dbEventBus.notify();
        return { success: true, permitToken: String(data.permitToken) };
      }
      return {
        success: false,
        error:
          data?.error ||
          'অন্য ওয়েবসাইটের লিংক শেয়ার করার পেমেন্ট সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।',
      };
    } catch {
      return {
        success: false,
        error: 'নেটওয়ার্ক সংযোগ প্রয়োজন। পেমেন্ট ছাড়া অন্য ওয়েবসাইটের লিংক শেয়ার করা যাবে না।',
      };
    }
  }

  async sendOldContactVerificationCode(
    channel?: 'email' | 'phone'
  ): Promise<{
    success: boolean;
    error?: string;
    noExistingContact?: boolean;
    changeToken?: string;
    channel?: 'email' | 'phone';
    maskedOldDestination?: string;
    hasOldEmail?: boolean;
    hasOldPhone?: boolean;
    maskedOldEmail?: string;
    maskedOldPhone?: string;
    securityCode?: string;
  }> {
    const current = this.getCurrentUser();
    if (!current) {
      return { success: false, error: 'Please log in first.' };
    }
    try {
      const res = await fetch('/api/auth/contact-change/send-code', {
        method: 'POST',
        headers: this.getViewerHeaders({
          'Content-Type': 'application/json',
          Accept: 'application/json',
        }),
        body: JSON.stringify({
          userId: current.id,
          channel: channel || (current.email ? 'email' : 'phone'),
        }),
        cache: 'no-store',
      });
      const data = this.isJsonResponse(res) ? await res.json().catch(() => null) : null;
      if (data?.ok) {
        return {
          success: true,
          noExistingContact: Boolean(data.noExistingContact),
          changeToken: data.changeToken,
          channel: data.channel,
          maskedOldDestination: data.maskedOldDestination,
          hasOldEmail: data.hasOldEmail,
          hasOldPhone: data.hasOldPhone,
          maskedOldEmail: data.maskedOldEmail,
          maskedOldPhone: data.maskedOldPhone,
          securityCode: data.securityCode,
        };
      }
      return {
        success: false,
        error: data?.error || 'Could not send verification code to your previous contact.',
      };
    } catch {
      return {
        success: false,
        error: 'Please check your internet connection to receive your verification code.',
      };
    }
  }

  async verifyOldContactCode(
    code: string
  ): Promise<{ success: boolean; changeToken?: string; error?: string }> {
    const current = this.getCurrentUser();
    if (!current) {
      return { success: false, error: 'Please log in first.' };
    }
    const cleanCode = this.convertBengaliToAscii(code || '').replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      return { success: false, error: '৬-ডিজিটের সঠিক ভেরিফিকেশন কোড দিন।' };
    }
    try {
      const res = await fetch('/api/auth/contact-change/verify-code', {
        method: 'POST',
        headers: this.getViewerHeaders({
          'Content-Type': 'application/json',
          Accept: 'application/json',
        }),
        body: JSON.stringify({
          userId: current.id,
          code: cleanCode,
        }),
        cache: 'no-store',
      });
      const data = this.isJsonResponse(res) ? await res.json().catch(() => null) : null;
      if (data?.ok && data.changeToken) {
        return { success: true, changeToken: String(data.changeToken) };
      }
      return {
        success: false,
        error: data?.error || 'ভেরিফিকেশন কোডটি সঠিক নয়। আবার চেষ্টা করুন।',
      };
    } catch {
      return {
        success: false,
        error: 'কোড ভেরিফাই করতে ইন্টারনেট সংযোগ প্রয়োজন।',
      };
    }
  }

  async updateAccountContact(params: {
    email: string;
    phone: string;
    changeToken?: string;
  }): Promise<{ success: boolean; error?: string; verificationRequired?: boolean; user?: User }> {
    const current = this.getCurrentUser();
    if (!current) {
      return { success: false, error: 'Please log in to update your contact details.' };
    }

    const rawEmail = this.convertBengaliToAscii(params.email || '').trim().toLowerCase();
    const rawPhone = this.convertBengaliToAscii(params.phone || '').trim();

    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    const canonicalPhone = rawPhone ? this.canonicalizePhoneInput(rawPhone) : '';
    if (rawPhone && !canonicalPhone) {
      return { success: false, error: 'Please enter a valid mobile number (e.g. 017XXXXXXXX).' };
    }
    if (!rawEmail && !canonicalPhone) {
      return {
        success: false,
        error: 'At least one email address or mobile number must remain on your account.',
      };
    }

    const prevEmail = current.email?.trim().toLowerCase() || '';
    const prevPhone = current.phone ? this.canonicalizePhoneInput(current.phone) || current.phone : '';
    if ((prevEmail || prevPhone) && (prevEmail !== rawEmail || prevPhone !== canonicalPhone) && !params.changeToken) {
      return {
        success: false,
        verificationRequired: true,
        error:
          'আপনার আগের ইমেইল বা নাম্বারে পাঠানো ৬-ডিজিটের কোড ভেরিফাই না করে ইমেইল বা নাম্বার পরিবর্তন করা যাবে না।',
      };
    }

    try {
      const res = await fetch('/api/auth/update-contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Juktora-Viewer': current.id,
        },
        body: JSON.stringify({
          userId: current.id,
          email: rawEmail,
          phone: canonicalPhone,
          changeToken: params.changeToken || '',
        }),
        cache: 'no-store',
      });
      const data = this.isJsonResponse(res) ? await res.json().catch(() => null) : null;
      if (data) {
        if (data.ok && data.user) {
          if (prevEmail && prevEmail !== rawEmail) {
            void releaseUserLookupIndexBrowser('email', prevEmail);
          }
          if (prevPhone && prevPhone !== canonicalPhone) {
            void releaseUserLookupIndexBrowser('phone', prevPhone);
          }

          const updatedUser = this.ensureUserIntegrity({
            ...current,
            ...data.user,
            email: rawEmail || undefined,
            phone: canonicalPhone || undefined,
            updatedAtMs: Date.now(),
          });
          if (!rawEmail) delete updatedUser.email;
          if (!canonicalPhone) delete updatedUser.phone;

          this.users.set(updatedUser.id, updatedUser);
          this.saveSessionSnapshot(updatedUser);
          this.isApplyingRemoteSync = true;
          this.persistUsers(true);
          this.isApplyingRemoteSync = false;
          dbEventBus.notify();
          return { success: true, user: updatedUser };
        }
        return {
          success: false,
          verificationRequired: Boolean(data.verificationRequired),
          error: String(data.error || 'Could not update contact details.'),
        };
      }
      return {
        success: false,
        error: 'Could not reach verification server. Please check your internet connection.',
      };
    } catch {
      return {
        success: false,
        error: 'ইমেইল বা নাম্বার পরিবর্তন করতে ইন্টারনেট সংযোগ প্রয়োজন।',
      };
    }
  }

  async changeAccountPassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> {
    const current = this.getCurrentUser();
    if (!current) {
      return { success: false, error: 'Please log in to change your password.' };
    }
    const cleanCurrent = currentPassword.trim();
    const cleanNew = newPassword.trim();
    if (!cleanCurrent) {
      return { success: false, error: 'Please enter your current password.' };
    }
    if (cleanNew.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters.' };
    }

    if (this.isBrowserOnline()) {
      try {
        const res = await fetch('/api/auth/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Juktora-Viewer': current.id,
          },
          body: JSON.stringify({
            userId: current.id,
            currentPassword: cleanCurrent,
            newPassword: cleanNew,
          }),
          cache: 'no-store',
        });
        const data = this.isJsonResponse(res) ? await res.json().catch(() => null) : null;
        if (data) {
          if (data.ok) {
            const refreshed = { ...current, updatedAtMs: Date.now() };
            this.users.set(refreshed.id, refreshed);
            this.saveSessionSnapshot(refreshed);
            void saveUserToCloudDirect(refreshed, cleanNew);
            dbEventBus.notify();
            return { success: true };
          }
          if (data.error) {
            return { success: false, error: String(data.error) };
          }
        }
      } catch {
        return {
          success: false,
          error: 'Network connection required to verify and change your password securely.',
        };
      }
    }

    return {
      success: false,
      error: 'Please connect to the internet to change your account password.',
    };
  }

  async findRecoveryAccount(identifier: string): Promise<{
    success: boolean;
    error?: string;
    account?: {
      id: string;
      name: string;
      username: string;
      avatar: string;
      hasEmail: boolean;
      hasPhone: boolean;
      maskedEmail: string;
      maskedPhone: string;
    };
  }> {
    const cleanId = this.convertBengaliToAscii(identifier || '').trim();
    if (!cleanId) {
      return {
        success: false,
        error: 'Please enter your email address, mobile number, or @username.',
      };
    }
    try {
      const res = await fetch('/api/auth/forgot-password/find', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ identifier: cleanId }),
        cache: 'no-store',
      });
      const data = this.isJsonResponse(res) ? await res.json().catch(() => null) : null;
      if (data?.ok && data.account) {
        return { success: true, account: data.account };
      }
      return {
        success: false,
        error: data?.error || 'No account found with that email address, mobile number, or username.',
      };
    } catch {
      return { success: false, error: 'Unable to reach recovery service. Please check your connection.' };
    }
  }

  async sendRecoveryCode(
    userId: string,
    channel: 'email' | 'phone'
  ): Promise<{
    success: boolean;
    error?: string;
    channel?: 'email' | 'phone';
    maskedDestination?: string;
    securityCode?: string;
  }> {
    try {
      const res = await fetch('/api/auth/forgot-password/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ userId, channel }),
        cache: 'no-store',
      });
      const data = this.isJsonResponse(res) ? await res.json().catch(() => null) : null;
      if (data?.ok) {
        return {
          success: true,
          channel: data.channel,
          maskedDestination: data.maskedDestination,
          securityCode: data.securityCode,
        };
      }
      return { success: false, error: data?.error || 'Could not send security code.' };
    } catch {
      return { success: false, error: 'Unable to send recovery code right now.' };
    }
  }

  async verifyRecoveryCode(
    userId: string,
    code: string
  ): Promise<{ success: boolean; error?: string; resetToken?: string }> {
    const cleanCode = this.convertBengaliToAscii(code || '').replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      return { success: false, error: 'Please enter the 6-digit security code.' };
    }
    try {
      const res = await fetch('/api/auth/forgot-password/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ userId, code: cleanCode }),
        cache: 'no-store',
      });
      const data = this.isJsonResponse(res) ? await res.json().catch(() => null) : null;
      if (data?.ok && data.resetToken) {
        return { success: true, resetToken: data.resetToken };
      }
      return { success: false, error: data?.error || 'Invalid security code.' };
    } catch {
      return { success: false, error: 'Failed to verify code. Please try again.' };
    }
  }

  async resetPasswordWithToken(
    userId: string,
    resetToken: string,
    newPassword: string,
    autoLogin = true
  ): Promise<{ success: boolean; error?: string; user?: User }> {
    const cleanNew = newPassword.trim();
    if (cleanNew.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters.' };
    }
    try {
      const res = await fetch('/api/auth/forgot-password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ userId, resetToken, newPassword: cleanNew }),
        cache: 'no-store',
      });
      const data = this.isJsonResponse(res) ? await res.json().catch(() => null) : null;
      if (data?.ok && data.user) {
        if (Array.isArray(data.users)) {
          this.applyServerPayload({ users: data.users });
        }
        const loggedUser = this.ensureUserIntegrity({
          ...data.user,
          isActive: true,
          lastActive: 'Active now',
        });
        this.users.set(loggedUser.id, loggedUser);
        if (autoLogin) {
          this.currentUserId = loggedUser.id;
          try {
            localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, loggedUser.id);
            localStorage.setItem('juktora_active_status', 'true');
          } catch {}
          this.saveSessionSnapshot(loggedUser);
          this.connectRealtimeSocket();
          this.authenticateRealtimeSocket();
        }
        this.isApplyingRemoteSync = true;
        this.persistUsers(true);
        this.isApplyingRemoteSync = false;
        void saveUserToCloudDirect(loggedUser, cleanNew);
        void this.syncFromServer(true);
        dbEventBus.notify();
        return { success: true, user: loggedUser };
      }
      return { success: false, error: data?.error || 'Could not reset password.' };
    } catch {
      return { success: false, error: 'Network error while resetting password.' };
    }
  }

  // =========================================================================
  // JOBS SECTION (Job Postings, Applications & Feed Integration)
  // =========================================================================
  getJobs(): JobPost[] {
    try {
      const raw = localStorage.getItem('juktora_jobs_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    // Default initial seeded jobs for instant usability
    const initialJobs: JobPost[] = [
      {
        id: 'job_seed_1',
        authorId: 'user_1793188006019',
        authorName: 'Juktora Careers',
        authorAvatar: '/pwa-192x192.png',
        companyName: 'Juktora Technologies Ltd.',
        title: 'Senior Full-Stack Engineer (React & Node.js)',
        jobType: 'full_time',
        location: 'Dhaka / Remote',
        salaryRange: '৳১,২০,০০০ - ৳১,৮০,০০০ / মাস',
        experienceLevel: '3+ Years',
        description: 'যুক্তরা প্ল্যাটফর্মের হাই-পারফর্মেন্স রিয়েলটাইম আর্কিটেকচার, ভিডিও স্ট্রিমিং ও মেসেঞ্জার সিস্টেম স্কেল করার জন্য সিনিয়র ইঞ্জিনিয়ার প্রয়োজন।',
        requirements: ['React 19, TypeScript, Tailwind CSS', 'Node.js & Realtime WebSockets', 'High throughput database optimization'],
        contactEmailOrPhone: 'careers@juktora.com',
        applicationDeadline: '2026-12-31',
        createdAt: new Date().toISOString(),
        applicantsCount: 4,
        appliedUserIds: [],
      },
      {
        id: 'job_seed_2',
        authorId: 'user_1793188006019',
        authorName: 'BD Digital Media',
        authorAvatar: 'https://images.unsplash.com/photo-1572021335469-31706a17aaef?w=120',
        companyName: 'BD Digital Media Group',
        title: 'Social Media & Community Manager',
        jobType: 'remote',
        location: 'Remote (Bangladesh)',
        salaryRange: '৳৪৫,০০০ - ৳৬৫,০০০ / মাস',
        experienceLevel: '1-2 Years',
        description: 'অনলাইন কমিউনিটি ম্যানেজমেন্ট, ক্রিয়েটর এনগেজমেন্ট এবং ব্র্যান্ড পার্টনারশিপ পরিচালনার জন্য সক্রিয় টিম মেম্বার খোঁজা হচ্ছে।',
        requirements: ['সোশ্যাল মিডিয়া কন্টেন্ট ও গ্রাফিক্স ধারণা', 'দ্রুত ইউজার এনগেজমেন্ট ও চমৎকার যোগাযোগ দক্ষতা', 'বাংলা ও ইংরেজিতে পারদর্শী'],
        contactEmailOrPhone: 'hr@bddigital.net',
        applicationDeadline: '2026-12-15',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        applicantsCount: 7,
        appliedUserIds: [],
      },
    ];
    try {
      localStorage.setItem('juktora_jobs_v1', JSON.stringify(initialJobs));
    } catch {}
    return initialJobs;
  }

  createJobPost(job: Omit<JobPost, 'id' | 'createdAt' | 'authorId' | 'authorName' | 'authorAvatar' | 'applicantsCount' | 'appliedUserIds'>): JobPost {
    const user = this.getCurrentUser();
    const jobs = this.getJobs();
    const newJob: JobPost = {
      ...job,
      id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorId: user?.id || 'anonymous',
      authorName: user?.name || job.companyName,
      authorAvatar: user?.avatar || '/pwa-192x192.png',
      createdAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
      applicantsCount: 0,
      appliedUserIds: [],
    };
    const nextList = [newJob, ...jobs];
    try {
      localStorage.setItem('juktora_jobs_v1', JSON.stringify(nextList));
    } catch {}

    // Cross-publish to Social Feed as a Job Post
    if (user) {
      this.createPost({
        content: `💼 [New Job Opening] ${newJob.companyName} is hiring: ${newJob.title}\n📍 Location: ${newJob.location} | 💰 Salary: ${newJob.salaryRange || 'Negotiable'}\n\n${newJob.description.slice(0, 200)}...\n\nApply now via Juktora Jobs!`,
        privacy: 'public',
        productLink: {
          title: `Apply: ${newJob.title} (${newJob.companyName})`,
          url: `/jobs/${newJob.id}`,
          price: newJob.salaryRange,
        },
      });
    }

    dbEventBus.notify();
    return newJob;
  }

  applyForJob(jobId: string, applicantData: { name: string; email: string; phone: string; note?: string }): boolean {
    const user = this.getCurrentUser();
    const jobs = this.getJobs();
    const idx = jobs.findIndex((j) => j.id === jobId);
    if (idx === -1) return false;

    const job = jobs[idx];
    const appliedIds = Array.isArray(job.appliedUserIds) ? job.appliedUserIds : [];
    if (user && appliedIds.includes(user.id)) return true; // Already applied

    job.applicantsCount = (job.applicantsCount || 0) + 1;
    if (user) {
      job.appliedUserIds = [...appliedIds, user.id];
    }
    jobs[idx] = { ...job, updatedAtMs: Date.now() };

    try {
      localStorage.setItem('juktora_jobs_v1', JSON.stringify(jobs));
      const appsRaw = localStorage.getItem('juktora_job_applications_v1') || '[]';
      const apps: JobApplication[] = JSON.parse(appsRaw);
      apps.push({
        id: `app_${Date.now()}`,
        jobId,
        applicantId: user?.id || 'guest',
        applicantName: applicantData.name,
        applicantEmail: applicantData.email,
        applicantPhone: applicantData.phone,
        coverNote: applicantData.note,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem('juktora_job_applications_v1', JSON.stringify(apps));
    } catch {}

    // Send in-app notification to the job poster
    if (job.authorId && user && job.authorId !== user.id) {
      this.addNotification({
        recipientId: job.authorId,
        senderId: user.id,
        type: 'post_comment',
        targetView: 'profile',
      });
    }

    dbEventBus.notify();
    return true;
  }

  // =========================================================================
  // NEWS SECTION (Google News-style Portal Aggregator & Feed Integration)
  // =========================================================================
  getNewsArticles(): NewsArticle[] {
    try {
      const raw = localStorage.getItem('juktora_news_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}

    const initialNews: NewsArticle[] = [
      {
        id: 'news_seed_1',
        portalName: 'Prothom Alo Tech',
        portalLogo: 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=100',
        title: 'যুক্তরা প্ল্যাটফর্মে নতুন গুগল মিট ও তাৎক্ষণিক মেসেজিং বিপ্লব',
        summary: 'বাংলাদেশের অন্যতম দ্রুত বর্ধনশীল সামাজিক যোগাযোগ মাধ্যম যুক্তরা উন্মোচন করেছে আধুনিক গ্রুপ ভিডিও মিটিং এবং এন্ড-টু-এন্ড এনক্রিপ্টেড চ্যাট ফিচার।',
        content: 'ব্যবহারকারীদের যোগাযোগ সহজ ও সুরক্ষিত করতে যুক্তরা প্ল্যাটফর্মে যুক্ত হলো বিশ্বমানের গুগল মিট ইন্টিগ্রেশন এবং হাই-স্পিড ফ্রেন্ডস মেসেঞ্জার।',
        category: 'technology',
        imageUrl: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800',
        sourceUrl: 'https://prothomalo.com',
        publishedAt: new Date().toISOString(),
        viewsCount: 1420,
      },
      {
        id: 'news_seed_2',
        portalName: 'The Daily Star',
        portalLogo: 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=100',
        title: 'Bangladesh IT Industry Experiences Rapid Growth in Remote Work and SaaS',
        summary: 'With thousands of tech talents entering global markets, local tech ecosystems are thriving through collaborative platforms and decentralized workflows.',
        content: 'The software industry in Dhaka continues to attract international venture interest with scalable infrastructure and innovative mobile applications.',
        category: 'business',
        imageUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800',
        sourceUrl: 'https://thedailystar.net',
        publishedAt: new Date(Date.now() - 3600000 * 3).toISOString(),
        viewsCount: 890,
      },
      {
        id: 'news_seed_3',
        portalName: 'ESPN Cricinfo',
        portalLogo: 'https://images.unsplash.com/photo-1531415074968-036ba1b575da?w=100',
        title: 'Bangladesh Cricket Team Gears Up for Crucial International Series',
        summary: 'Tigers intensify practice sessions at Mirpur Sher-e-Bangla Stadium with special focus on top-order stability and spin department.',
        content: 'Head coach expressed satisfaction with player fitness and strategic game-plans during the warm-up games in Dhaka.',
        category: 'sports',
        imageUrl: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=800',
        sourceUrl: 'https://espncricinfo.com',
        publishedAt: new Date(Date.now() - 3600000 * 6).toISOString(),
        viewsCount: 2310,
      },
    ];

    try {
      localStorage.setItem('juktora_news_v1', JSON.stringify(initialNews));
    } catch {}
    return initialNews;
  }

  submitNewsArticle(article: Omit<NewsArticle, 'id' | 'publishedAt' | 'viewsCount'>): NewsArticle {
    const user = this.getCurrentUser();
    const newArt: NewsArticle = {
      ...article,
      id: `news_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorId: user?.id || article.authorId || 'anonymous',
      authorName: user?.name || article.authorName || article.portalName,
      authorAvatar: user?.avatar || article.authorAvatar || article.portalLogo || '/pwa-192x192.png',
      publishedAt: new Date().toISOString(),
      viewsCount: 1,
    };
    const list = this.getNewsArticles();
    const nextList = [newArt, ...list];
    try {
      localStorage.setItem('juktora_news_v1', JSON.stringify(nextList));
    } catch {}

    // Suggest news in user social feeds as a rich news card authored by user profile
    if (user) {
      this.createPost({
        content: `📰 [${newArt.portalName}] ${newArt.title}\n\n${newArt.summary}\n\n🔗 সূত্র: ${newArt.sourceUrl}`,
        mediaUrl: newArt.imageUrl,
        privacy: 'public',
        productLink: {
          title: newArt.title,
          url: newArt.sourceUrl,
          price: newArt.portalName,
        },
      });
    }

    dbEventBus.notify();
    return newArt;
  }

  hasActivePublisherMembership(userId?: string): boolean {
    const u = userId ? this.getUser(userId) : this.getCurrentUser();
    if (!u) return false;
    if (u.role === 'admin') return true;
    const mem = u.publisherMembership;
    if (!mem || !mem.isActive) return false;
    return (mem.expiresAtMs || 0) > Date.now();
  }

  activatePublisherMembership(userId: string, plan: 'monthly' | 'yearly'): boolean {
    const u = this.getUser(userId);
    if (!u) return false;
    const now = Date.now();
    const durationMs = plan === 'yearly' ? 365 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
    const membership = {
      plan,
      activatedAt: new Date(now).toISOString(),
      expiresAtMs: now + durationMs,
      isActive: true,
    };
    u.publisherMembership = membership;
    this.updateUserProfile(userId, { publisherMembership: membership });
    dbEventBus.notify();
    return true;
  }

  // =========================================================================
  // USER SETTINGS PREFERENCES, DATA EXPORT, CACHE CLEAR & GAMING LEADERBOARD
  // =========================================================================
  getUserSettings(targetUserId?: string): UserSettingsPrefs {
    const uid = targetUserId || this.currentUserId || 'guest';
    const user = uid !== 'guest' ? this.users.get(uid) : undefined;
    const defaults: UserSettingsPrefs = {
      profileLocked: false,
      defaultPostPrivacy: 'public',
      friendRequestAudience: 'everyone',
      videoAutoplay: true,
      hdVideoUpload: true,
      pushNotifs: true,
      emailAlerts: false,
      soundEnabled: true,
      dataSaver: this.liteMode,
      closeFriendIds: [],
    };
    try {
      const raw = localStorage.getItem(`juktora_user_settings_v4_${uid}`);
      const stored = raw ? JSON.parse(raw) : {};
      return {
        ...defaults,
        ...(user?.privacyPrefs || {}),
        ...(stored || {}),
        closeFriendIds: Array.isArray(stored?.closeFriendIds)
          ? stored.closeFriendIds
          : Array.isArray(user?.privacyPrefs?.closeFriendIds)
          ? user!.privacyPrefs!.closeFriendIds
          : [],
      };
    } catch {
      return { ...defaults, ...(user?.privacyPrefs || {}) };
    }
  }

  updateUserSettings(patch: Partial<UserSettingsPrefs>): UserSettingsPrefs {
    const user = this.getCurrentUser();
    const uid = user?.id || 'guest';
    const next = { ...this.getUserSettings(uid), ...patch };
    try {
      localStorage.setItem(`juktora_user_settings_v4_${uid}`, JSON.stringify(next));
    } catch {}
    if (typeof patch.dataSaver === 'boolean') {
      this.setLiteMode(patch.dataSaver);
    }
    if (user) {
      this.updateUserProfile(user.id, { privacyPrefs: next });
    }
    dbEventBus.notify();
    return next;
  }

  exportUserDataJson(): string {
    const user = this.getCurrentUser();
    const uid = user?.id || '';
    const safeUser = user ? stripClientUserSecrets(user) : null;
    const myPosts = Array.from(this.posts.values()).filter((p) => p.authorId === uid);
    const savedPosts = Array.from(this.posts.values()).filter((p) => p.isSaved);
    const myFriends = (user?.friendIds || [])
      .map((fid) => this.users.get(fid))
      .filter((u): u is User => Boolean(u))
      .map((u) => ({ id: u.id, name: u.name, username: u.username }));
    const myGroups = Array.from(this.groups.values()).filter((g) => g.memberIds.includes(uid));
    const myPages = Array.from(this.pages.values()).filter((p) => p.ownerId === uid || p.followerIds?.includes(uid));
    const myEvents = this.getEvents().filter((e) => e.organizerId === uid || e.userStatus);
    const myNotifications = this.getNotifications();
    const myMarketplace = this.getMarketplaceItems().filter((m) => m.sellerId === uid);

    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        platform: 'Juktora',
        profile: safeUser,
        settings: this.getUserSettings(uid),
        friends: myFriends,
        posts: myPosts,
        savedPosts,
        groups: myGroups,
        pages: myPages,
        events: myEvents,
        marketplaceListings: myMarketplace,
        notifications: myNotifications,
      },
      null,
      2
    );
  }

  async clearAppCaches(): Promise<{ freedBytes: number }> {
    let freedBytes = 0;
    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        const keys = await window.caches.keys();
        for (const k of keys) {
          try {
            const cache = await window.caches.open(k);
            const reqs = await cache.keys();
            for (const req of reqs) {
              try {
                const resp = await cache.match(req);
                if (resp) {
                  const blob = await resp.clone().blob();
                  freedBytes += blob.size;
                }
              } catch {}
            }
            await window.caches.delete(k);
          } catch {}
        }
      }
      if (typeof sessionStorage !== 'undefined') {
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k) freedBytes += (sessionStorage.getItem(k) || '').length * 2;
        }
        sessionStorage.clear();
      }
      const preservePrefixes = ['juktora_'];
      if (typeof localStorage !== 'undefined') {
        const tempKeys: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          if (k.includes('cache') || !preservePrefixes.some((p) => k.startsWith(p))) {
            tempKeys.push(k);
            freedBytes += (localStorage.getItem(k) || '').length * 2;
          }
        }
        tempKeys.forEach((k) => {
          try {
            localStorage.removeItem(k);
          } catch {}
        });
      }
    } catch {}
    return { freedBytes };
  }

  getGameLeaderboard(): GameLeaderboardEntry[] {
    try {
      const raw = localStorage.getItem('juktora_game_scores_v4');
      if (raw) {
        const list: GameLeaderboardEntry[] = JSON.parse(raw);
        if (Array.isArray(list)) {
          return list
            .filter((e) => e && e.userId && typeof e.bestScore === 'number')
            .sort((a, b) => b.bestScore - a.bestScore);
        }
      }
    } catch {}
    return [];
  }

  recordGameScore(gameId: string, gameTitle: string, score: number): GameLeaderboardEntry | null {
    const user = this.getCurrentUser();
    if (!user || !Number.isFinite(score) || score <= 0) return null;
    const cleanScore = Math.round(score);
    const current = this.getGameLeaderboard();
    const existingIdx = current.findIndex((e) => e.userId === user.id && e.gameId === gameId);
    let updatedEntry: GameLeaderboardEntry;
    if (existingIdx >= 0) {
      const prev = current[existingIdx];
      updatedEntry = {
        ...prev,
        userName: user.name,
        userAvatar: user.avatar,
        gameTitle,
        bestScore: Math.max(prev.bestScore, cleanScore),
        updatedAt: new Date().toISOString(),
      };
      current[existingIdx] = updatedEntry;
    } else {
      updatedEntry = {
        userId: user.id,
        userName: user.name,
        userAvatar: user.avatar,
        gameId,
        gameTitle,
        bestScore: cleanScore,
        updatedAt: new Date().toISOString(),
      };
      current.push(updatedEntry);
    }
    const sorted = current.sort((a, b) => b.bestScore - a.bestScore).slice(0, 100);
    try {
      localStorage.setItem('juktora_game_scores_v4', JSON.stringify(sorted));
    } catch {}
    dbEventBus.notify();
    return updatedEntry;
  }
}

export const db = new JuktoraDB();
