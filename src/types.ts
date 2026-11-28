export type ReactionType = 'like' | 'love' | 'care' | 'haha' | 'wow' | 'sad' | 'angry';

export type AdminRoleType =
  | 'super_admin'
  | 'administrator'
  | 'user_support'
  | 'content_moderator'
  | 'community_manager'
  | 'finance_manager'
  | 'analyst'
  | 'read_only_auditor';

export type AdminPermission =
  | 'view_dashboard'
  | 'view_users'
  | 'manage_users'
  | 'verify_users'
  | 'ban_users'
  | 'view_content'
  | 'moderate_content'
  | 'manage_pages'
  | 'manage_groups'
  | 'manage_reports'
  | 'manage_communication'
  | 'manage_monetization'
  | 'approve_payments'
  | 'view_analytics'
  | 'export_data'
  | 'view_security'
  | 'manage_roles'
  | 'manage_settings';

export type UserAccountStatus = 'active' | 'warned' | 'suspended' | 'banned';

export interface User {
  id: string;
  name: string;
  username: string;
  email?: string;
  phone?: string;
  password?: string;
  avatar: string;
  coverPhoto: string;
  bio: string;
  location: string;
  country?: string;
  education?: string;
  workplace?: string;
  joinedDate: string;
  createdAtIso?: string;
  updatedAtMs?: number;
  relationshipUpdatedAtMs?: number;
  isActive: boolean;
  lastActive: string;
  friendIds: string[];
  pendingIncomingRequestIds: string[];
  pendingOutgoingRequestIds: string[];
  role?: 'admin' | 'user';
  adminRole?: AdminRoleType;
  accountStatus?: UserAccountStatus;
  statusReason?: string;
  suspendedUntil?: string;
  warningsCount?: number;
  warningHistory?: {
    id: string;
    reason: string;
    adminId: string;
    adminName: string;
    createdAt: string;
  }[];
  isVerified?: boolean;
  verifiedBadgeType?: 'blue' | 'green' | 'red';
  verifiedPurchasedAt?: string;
  isMonetized?: boolean;
  monetizationPlan?: string;
  earnings?: number;
  starsBalance?: number;
  starsReceived?: number;
  starsWithdrawnTotal?: number;
  juktoraCoins?: number;
  totalUsdAdded?: number;
  receivedStarGifts?: StarReceivedGift[];
  isNewlyRegistered?: boolean;
  relationshipStatus?: string;
  website?: string;
  nickname?: string;
  pronouns?: string;
  hometown?: string;
  workPosition?: string;
  highSchool?: string;
  instagram?: string;
  hobbies?: string[];
  socialLinks?: {
    instagram?: string;
    youtube?: string;
    twitter?: string;
    linkedin?: string;
    github?: string;
  };
  featuredPhotos?: string[];
  followerIds?: string[];
  followingIds?: string[];
  blockedUserIds?: string[];
  blockedPageIds?: string[];
  customFriendLists?: CustomFriendList[];
  hiddenSuggestionIds?: string[];
  ignoredProfileIds?: string[];
  ignoredByUserIds?: string[];
  messengerIgnoredUserIds?: string[];
  readReceiptsEnabled?: boolean;
  publisherMembership?: {
    plan: 'monthly' | 'yearly';
    activatedAt: string;
    expiresAtMs: number;
    isActive: boolean;
  };
  hiddenPostIds?: string[];
  snoozedAuthors?: Record<string, number>;
  privacyPrefs?: UserSettingsPrefs;
}

export interface StarReceivedGift {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  stars: number;
  message?: string;
  targetId?: string;
  targetType?: 'post' | 'photo' | 'video' | 'reel' | 'long_video' | 'live' | 'profile';
  createdAt: string;
}

export interface StarWithdrawalRequest {
  id: string;
  payoutId?: string;
  userId: string;
  userName: string;
  userAvatar: string;
  starsSold: number;
  amountBdt: number;
  method: 'bkash' | 'nagad' | 'rocket';
  accountNumber: string;
  status: 'pending' | 'paid' | 'rejected';
  note?: string;
  createdAt: string;
  processedAt?: string;
}

export type WalletCurrencyType = 'received_stars' | 'giftable_stars' | 'juktora_coins';

export interface CoinTransaction {
  id: string;
  userId: string;
  type:
    | 'dollar_add'
    | 'stars_to_coin'
    | 'coin_to_stars'
    | 'received_to_giftable'
    | 'giftable_to_received'
    | 'boost_spend'
    | 'external_link_spend';
  coinsDelta: number;
  usdAmount?: number;
  starsAmount?: number;
  fromWallet?: WalletCurrencyType;
  toWallet?: WalletCurrencyType;
  description: string;
  createdAt: string;
}

export interface CustomFriendList {
  id: string;
  name: string;
  preset?: 'close_friends' | 'acquaintances' | 'restricted' | 'custom';
  description?: string;
  memberIds: string[];
  createdAt: string;
}

export type SafeAdminUser = Omit<User, 'password'>;

export interface PostReaction {
  userId: string;
  type: ReactionType;
  timestamp: string;
}

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  text: string;
  mediaUrl?: string;
  createdAt: string;
  likes: string[];
  replies?: Comment[];
  mentionedUserIds?: string[];
  moderationStatus?: 'published' | 'removed' | 'flagged';
  moderationReason?: string;
  moderatedBy?: string;
  moderatedAt?: string;
}

export interface ZipEntryPreview {
  name: string;
  size: number;
  type: string;
}

export interface ZipAttachmentMeta {
  url: string;
  fileName: string;
  originalBytes: number;
  compressedBytes: number;
  fileCount: number;
  isPasswordProtected: boolean;
  entries?: ZipEntryPreview[];
}

export interface Post {
  id: string;
  authorId: string;
  content: string;
  videoTitle?: string;
  videoDescription?: string;
  videoCategory?: string;
  videoFormat?: 'reel' | 'watch' | 'feed';
  activityType?: 'profile_photo' | 'cover_photo';
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  zipAttachment?: ZipAttachmentMeta;
  allowDownload?: boolean;
  backgroundGradient?: string;
  feeling?: string;
  location?: string;
  privacy: 'public' | 'friends' | 'only_me';
  createdAt: string;
  updatedAtMs?: number;
  groupId?: string;
  pageId?: string;
  reactions: Record<string, ReactionType>;
  commentsCount: number;
  sharesCount: number;
  comments: Comment[];
  isSaved?: boolean;
  isBoosted?: boolean;
  boostStatus?: 'pending' | 'active' | 'paused' | 'rejected';
  boostBudget?: number;
  boostReach?: number;
  sharedFromPostId?: string;
  sharedFromAuthorName?: string;
  mediaDuration?: string;
  isPinned?: boolean;
  taggedUserIds?: string[];
  productLink?: {
    title: string;
    url: string;
    price?: string;
  };
  commentPrivacy?: 'public' | 'friends' | 'established' | 'mentioned';
  isAiContent?: boolean;
  notificationsMuted?: boolean;
  hiddenFromProfile?: boolean;
  partnershipCode?: string;
  externalLinkPaid?: boolean;
  externalLinkPermitToken?: string;
  isArchived?: boolean;
  feedPreference?: 'interested' | 'not_interested' | null;
  isLiveStream?: boolean;
  starsCount?: number;
  starGifts?: {
    id: string;
    senderId: string;
    senderName: string;
    senderAvatar: string;
    stars: number;
    message?: string;
    createdAt: string;
  }[];
  moderationStatus?: 'published' | 'removed' | 'flagged' | 'under_review';
  moderationReason?: string;
  moderatedBy?: string;
  moderatedAt?: string;
}

export interface Story {
  id: string;
  userId: string;
  type?: 'image' | 'video' | 'text';
  mediaUrl?: string;
  text?: string;
  backgroundGradient?: string;
  caption?: string;
  createdAt: string;
  updatedAtMs?: number;
  seenByUserIds: string[];
  reactions?: Record<string, string>;
  moderationStatus?: 'published' | 'removed';
  moderationReason?: string;
  moderatedBy?: string;
  moderatedAt?: string;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  coverUrl: string;
  avatarUrl: string;
  privacy: 'public' | 'private';
  memberIds: string[];
  adminIds: string[];
  pendingMemberIds?: string[];
  createdAt: string;
  category: string;
  rules: string[];
  isBoosted?: boolean;
  boostExpiresAt?: string;
  isRestricted?: boolean;
  restrictionReason?: string;
}

export interface Page {
  id: string;
  name: string;
  category: string;
  description: string;
  avatarUrl: string;
  coverUrl: string;
  followersCount: number;
  followingCount?: number;
  followerIds?: string[];
  likesCount: number;
  isLikedByUser: boolean;
  ownerId?: string;
  adminIds?: string[];
  location?: string;
  website?: string;
  createdAt?: string;
  isVerified?: boolean;
  verificationStatus?: 'none' | 'pending' | 'verified' | 'rejected';
  isRestricted?: boolean;
  restrictionReason?: string;
  isMonetized?: boolean;
  monetizationPlan?: string;
  earnings?: number;
  isBoosted?: boolean;
}

export interface EventItem {
  id: string;
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  coverUrl: string;
  organizer: string;
  organizerId?: string;
  pageId?: string;
  goingCount: number;
  interestedCount: number;
  goingUserIds?: string[];
  interestedUserIds?: string[];
  invitedUserIds?: string[];
  userStatus?: 'going' | 'interested' | null;
  updatedAtMs?: number;
  isBoosted?: boolean;
  boostStatus?: 'pending' | 'active' | 'paused' | 'rejected';
  boostBudget?: number;
  boostReach?: number;
  boostExpiresAt?: string;
}

export interface MessageReaction {
  userId: string;
  emoji: string;
}

export interface LiveLocationAttachment {
  lat: number;
  lng: number;
  accuracy?: number;
  address?: string;
  isLive: boolean;
  startedAt: string;
  updatedAt: string;
  expiresAt: string;
}

export type CallMode = 'messenger_1on1' | 'messenger_group' | 'juktora_meet';

export interface ActiveGroupMeetInfo {
  callId: string;
  meetCode: string;
  hostId: string;
  hostName: string;
  title: string;
  isVideo: boolean;
  startedAt: string;
  participantIds: string[];
  callMode?: CallMode;
}

export interface MeetInviteAttachment {
  callId: string;
  meetCode: string;
  title: string;
  hostId: string;
  hostName: string;
  isVideo: boolean;
  startedAt: string;
  endedAt?: string;
  callMode?: CallMode;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  zipAttachment?: ZipAttachmentMeta;
  liveLocation?: LiveLocationAttachment;
  meetInvite?: MeetInviteAttachment;
  isSystemNotice?: boolean;
  allowDownload?: boolean;
  receiverCanView?: boolean;
  externalLinkPaid?: boolean;
  externalLinkPermitToken?: string;
  updatedAtMs?: number;
  audioUrl?: string;
  audioDuration?: string;
  createdAt: string;
  deliveredTo?: string[];
  readBy: string[];
  reactions?: Record<string, string>;
  selfDestructSec?: number;
  expiresAtMs?: number;
  isDisappearing?: boolean;
  callLog?: {
    callType: 'audio' | 'video';
    status: 'completed' | 'missed' | 'declined';
    durationSec?: number;
  };
}

export interface Conversation {
  id: string;
  participantIds: string[];
  adminIds?: string[];
  createdBy?: string;
  groupName?: string;
  groupAvatar?: string;
  groupDescription?: string;
  groupInviteCode?: string;
  adminApprovalRequired?: boolean;
  pendingMemberIds?: string[];
  activeMeet?: ActiveGroupMeetInfo | null;
  lastMessage?: {
    text: string;
    senderId: string;
    createdAt: string;
  };
  lastMessageAtMs?: number;
  updatedAt: string;
  updatedAtMs?: number;
  unreadCount: Record<string, number>;
  theme?: string;
  quickEmoji?: string;
  isEncrypted?: boolean;
  isMuted?: boolean;
  autoDeleteSec?: number;
  protectContent?: boolean;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  senderId: string;
  type:
    | 'friend_request'
    | 'friend_accept'
    | 'user_follow'
    | 'post_like'
    | 'post_comment'
    | 'group_invite'
    | 'group_post'
    | 'payment_approved'
    | 'payment_rejected';
  postId?: string;
  commentId?: string;
  groupId?: string;
  pageId?: string;
  eventId?: string;
  targetView?: 'profile' | 'post' | 'comments' | 'group' | 'stars' | 'page' | 'event';
  reactionType?: ReactionType;
  customText?: string;
  createdAt: string;
  updatedAtMs?: number;
  read: boolean;
}

export interface VideoItem {
  id: string;
  title: string;
  author: string;
  authorId?: string;
  postId?: string;
  channelAvatar?: string;
  channelSubscribers?: string;
  views: string;
  duration: string;
  thumbnail: string;
  videoUrl?: string;
  likes: number;
  comments: number;
  isLong: boolean;
  category?: string;
  description?: string;
  starsCount?: number;
  moderationStatus?: 'published' | 'removed';
  moderationReason?: string;
}

export interface MonetizationPackage {
  id: string;
  title: string;
  price: number;
  description: string;
  features: string[];
  forType: 'profile' | 'page' | 'both';
  isPopular?: boolean;
}

export type SearchCategory =
  | 'all'
  | 'posts'
  | 'people'
  | 'photos'
  | 'videos'
  | 'marketplace'
  | 'pages'
  | 'groups'
  | 'events';

export interface MarketplaceItem {
  id: string;
  title: string;
  price: string;
  location: string;
  image: string;
  sellerId: string;
  sellerName: string;
  category?: 'Electronics' | 'Vehicles' | 'Property' | 'Apparel' | 'Home & Furniture' | 'Other';
  condition?: 'New' | 'Like New' | 'Good' | 'Fair';
  description?: string;
  isSold?: boolean;
  savedByUserIds?: string[];
  createdAt?: string;
  updatedAtMs?: number;
}

export type MarketplaceSearchItem = MarketplaceItem;

export interface UserSettingsPrefs {
  profileLocked: boolean;
  defaultPostPrivacy: 'public' | 'friends' | 'only_me';
  friendRequestAudience: 'everyone' | 'friends_of_friends';
  videoAutoplay: boolean;
  hdVideoUpload: boolean;
  pushNotifs: boolean;
  emailAlerts: boolean;
  soundEnabled: boolean;
  dataSaver: boolean;
  closeFriendIds: string[];
}

export interface GameLeaderboardEntry {
  userId: string;
  userName: string;
  userAvatar: string;
  gameId: string;
  gameTitle: string;
  bestScore: number;
  updatedAt: string;
}

export type ActiveTab =
  | 'feed'
  | 'friends'
  | 'video_long'
  | 'small_video'
  | 'marketplace'
  | 'groups'
  | 'gaming'
  | 'pages'
  | 'events'
  | 'saved'
  | 'memories'
  | 'notifications'
  | 'menu'
  | 'profile'
  | 'messages'
  | 'search'
  | 'settings'
  | 'jobs'
  | 'news'
  | 'wallet'
  | 'live_tv'
  | 'mail'
  | 'live_studio'
  | 'admin';

export interface PaymentGatewayConfig {
  bkash: {
    number: string;
    type: 'Personal' | 'Merchant';
    instructions: string;
    isActive: boolean;
  };
  nagad: {
    number: string;
    type: 'Personal' | 'Merchant';
    instructions: string;
    isActive: boolean;
  };
  rocket: {
    number: string;
    type: 'Personal' | 'Merchant';
    instructions: string;
    isActive: boolean;
  };
  bankTransfer: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    branch: string;
    routingNumber?: string;
    instructions: string;
    isActive: boolean;
  };
}

export type PaymentServiceType =
  | 'verification'
  | 'monetization'
  | 'boost_post'
  | 'boost_event'
  | 'stars_purchase'
  | 'coin_topup'
  | 'external_link_share';
export type PaymentMethod = 'bkash' | 'nagad' | 'rocket' | 'bank';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentAiVerification {
  verified: boolean;
  confidence?: number;
  detectedReceiver?: string;
  detectedAmount?: number;
  detectedMethod?: string;
  detectedTrxId?: string;
  detectedSender?: string;
  reasonBn: string;
  reasonEn: string;
  checkedAt: string;
}

export interface PaymentRequest {
  id: string;
  userId: string;
  userName: string;
  userAvatar: string;
  serviceType: PaymentServiceType;
  packageId?: string;
  starsAmount?: number;
  usdAmount?: number;
  juktoraCoinsAmount?: number;
  baseAmount?: number;
  sendMoneyFee?: number;
  badgeType?: 'blue' | 'green' | 'red';
  targetPostId?: string;
  targetPageId?: string;
  targetGroupId?: string;
  targetEventId?: string;
  serviceTitle: string;
  amount: number;
  paymentMethod: PaymentMethod;
  senderPhone: string;
  transactionId: string;
  referenceNote?: string;
  screenshotDataUrl?: string;
  screenshotFingerprint?: string;
  aiVerification?: PaymentAiVerification;
  rejectionReason?: string;
  status: PaymentStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewedByAdminId?: string;
  adminNote?: string;
}

export type ReportTargetType = 'user' | 'post' | 'comment' | 'page' | 'group';
export type ReportStatus =
  | 'pending'
  | 'under_review'
  | 'escalated'
  | 'action_taken'
  | 'dismissed'
  | 'appealed';
export type ReportPriority = 'low' | 'medium' | 'high' | 'critical';

export interface ModerationReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reporterId: string;
  reporterName: string;
  category: string;
  details?: string;
  priority: ReportPriority;
  status: ReportStatus;
  assignedModeratorId?: string;
  assignedModeratorName?: string;
  investigationNotes: {
    id: string;
    authorId: string;
    authorName: string;
    note: string;
    createdAt: string;
  }[];
  resolutionAction?: string;
  resolutionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccountAppeal {
  id: string;
  userId: string;
  userName: string;
  targetType: 'account' | 'post' | 'page' | 'group';
  targetId: string;
  appealStatement: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByName?: string;
  decisionNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface SystemAnnouncement {
  id: string;
  title: string;
  message: string;
  audience: 'all' | 'verified' | 'creators' | 'admins';
  priority: 'info' | 'warning' | 'critical';
  isActive: boolean;
  createdBy: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  subject: string;
  category: 'account' | 'billing' | 'verification' | 'technical' | 'safety';
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'normal' | 'high';
  adminReply?: string;
  repliedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditLog {
  id: string;
  adminId: string;
  adminName: string;
  adminRole: AdminRoleType;
  action: string;
  category:
    | 'auth'
    | 'user'
    | 'content'
    | 'moderation'
    | 'page'
    | 'group'
    | 'finance'
    | 'security'
    | 'settings'
    | 'export';
  targetType: string;
  targetId: string;
  targetLabel: string;
  reason?: string;
  metadata?: string;
  createdAt: string;
}

export interface AdminLoginRecord {
  id: string;
  userId: string;
  userName: string;
  role: AdminRoleType | 'unauthenticated';
  status: 'success' | 'failed' | 'rate_limited';
  userAgent: string;
  note?: string;
  createdAt: string;
}

export interface AdminSession {
  id: string;
  adminId: string;
  adminName: string;
  role: AdminRoleType;
  startedAt: string;
  lastActiveAt: string;
  userAgent: string;
  isActive: boolean;
}

export interface SecurityAlert {
  id: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  resolved: boolean;
  resolvedBy?: string;
  createdAt: string;
}

export interface PayoutRecord {
  id: string;
  recipientId: string;
  recipientName: string;
  amount: number;
  method: PaymentMethod;
  accountDetails: string;
  status: 'pending' | 'paid' | 'held';
  processedBy?: string;
  createdAt: string;
  processedAt?: string;
}

export interface AdminSystemSettings {
  siteName: string;
  siteTagline: string;
  supportEmail: string;
  logoText: string;
  primaryBrandColor: string;
  allowNewRegistrations: boolean;
  requireStrongPasswords: boolean;
  autoModerationEnabled: boolean;
  prohibitedKeywords: string[];
  inAppNotificationsEnabled: boolean;
  maxUploadSizeMb: number;
  allowedMediaFormats: string[];
  enableStories: boolean;
  enableReels: boolean;
  enableGroups: boolean;
  enablePages: boolean;
  enableMarketplace: boolean;
  enableMonetization: boolean;
  enableLiveVideo: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  defaultLanguage: string;
  defaultTimezone: string;
  lastBackupAt?: string;
}

export interface JobPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  companyName: string;
  companyLogo?: string;
  title: string;
  jobType: 'full_time' | 'part_time' | 'contract' | 'remote' | 'internship';
  location: string;
  salaryRange?: string;
  experienceLevel?: string;
  description: string;
  requirements: string[];
  contactEmailOrPhone: string;
  applicationDeadline?: string;
  createdAt: string;
  updatedAtMs?: number;
  applicantsCount?: number;
  appliedUserIds?: string[];
}

export interface JobApplication {
  id: string;
  jobId: string;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  resumeUrl?: string;
  coverNote?: string;
  createdAt: string;
}

export interface NewsArticle {
  id: string;
  portalName: string;
  portalLogo?: string;
  portalUrl?: string;
  authorId?: string;
  authorName?: string;
  authorAvatar?: string;
  title: string;
  summary: string;
  content: string;
  category: 'national' | 'international' | 'technology' | 'sports' | 'entertainment' | 'business';
  imageUrl?: string;
  sourceUrl: string;
  publishedAt: string;
  viewsCount?: number;
}

export interface TvChannel {
  id: string;
  name: string;
  category: 'sports' | 'news' | 'movies' | 'entertainment' | 'documentary' | 'kids' | 'music';
  country: string;
  language: string;
  streamUrl: string;
  fallbackStreamUrl?: string;
  posterUrl?: string;
  isLive: boolean;
  isPremium: boolean;
  nowPlaying: string;
  nextPlaying: string;
  epgSchedule: Array<{ time: string; title: string; duration: string }>;
  viewersLabel: string;
  resolution: '4K HDR' | '1080p HD' | '720p HD';
}

export interface TvSeriesEpisode {
  id: string;
  season: number;
  episode: number;
  title: string;
  duration: string;
  streamUrl: string;
  synopsis: string;
}

export interface TvSeries {
  id: string;
  title: string;
  genre: string;
  year: string;
  rating: string;
  isPremium: boolean;
  posterGradient: string;
  synopsis: string;
  episodes: TvSeriesEpisode[];
}

export interface TvSubscriptionInfo {
  userId: string;
  plan: 'free' | 'monthly' | 'yearly';
  isActive: boolean;
  activatedAt?: string;
  expiresAtMs?: number;
  paymentMethod?: string;
  paymentRef?: string;
}

export type MailFolder =
  | 'inbox'
  | 'starred'
  | 'snoozed'
  | 'important'
  | 'sent'
  | 'drafts'
  | 'scheduled'
  | 'all'
  | 'spam'
  | 'trash';

export type MailCategory = 'primary' | 'social' | 'promotions';

export interface MailAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  url: string;
}

export interface MailAccount {
  userId: string;
  address: string;
  displayName: string;
  avatar?: string;
  aliases: string[];
  signature: string;
  customLabels: string[];
  conversationView: boolean;
  vacationResponder: {
    enabled: boolean;
    subject: string;
    message: string;
  };
  createdAt: string;
  updatedAtMs: number;
}

export interface MailMessage {
  id: string;
  ownerUserId: string;
  threadId: string;
  fromAddress: string;
  fromName: string;
  fromAvatar?: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  bodyHtml: string;
  bodyText: string;
  attachments: MailAttachment[];
  folder: 'inbox' | 'sent' | 'drafts' | 'scheduled' | 'spam' | 'trash' | 'archive';
  category: MailCategory;
  isRead: boolean;
  isStarred: boolean;
  isImportant: boolean;
  labels: string[];
  snoozedUntilMs?: number;
  scheduledAtMs?: number;
  confidentialExpiresAtMs?: number;
  confidentialPasscode?: string;
  inReplyToId?: string;
  createdAt: string;
  updatedAtMs: number;
}



