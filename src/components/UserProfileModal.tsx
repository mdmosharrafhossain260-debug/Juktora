import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Search,
  MoreHorizontal,
  Share2,
  Camera,
  Edit,
  UserPlus,
  UserCheck,
  UserMinus,
  MessageCircle,
  Briefcase,
  GraduationCap,
  MapPin,
  Calendar,
  Globe,
  BadgeCheck,
  DollarSign,
  Check,
  X,
  Flag,
  Ban,
  Link2,
  Send,
  Users,
  Heart,
  Home,
  Image as ImageIcon,
  Clapperboard,
  Tv,
  AtSign,
  Tag,
  Plus,
  Rss,
  AlertTriangle,
  Mail,
  MessageSquare,
  BookOpen,
  Lock,
  Video,
  Rocket,
  Sparkles,
  Upload,
  Coins,
} from 'lucide-react';
import { User, Post, Group, Page, EventItem } from '../types';
import { db, dbEventBus } from '../services/db';
import { PostCard } from './PostCard';
import { VerificationModal } from './VerificationModal';
import { MonetizationModal } from './MonetizationModal';
import { EditProfileModal } from './EditProfileModal';
import { VerifiedBadge } from './VerifiedBadge';
import { BoostModal } from './BoostModal';
import { VideoUploadModal } from './VideoUploadModal';
import { compressImageFile } from '../utils/imageUpload';
import { extractExternalUrls } from '../utils/externalLinkGuard';
import { ExternalLinkPaymentModal } from './ExternalLinkPaymentModal';
import {
  FbShareMessengerIcon,
  WhatsAppBrandIcon,
  TelegramBrandIcon,
  XTwitterBrandIcon,
  FacebookBrandCircleIcon,
  MessengerBoltIcon,
  FacebookStarIcon,
} from './FacebookIcons';

type ProfileTabType =
  | 'all_posts'
  | 'photos'
  | 'small_video'
  | 'long_video'
  | 'events'
  | 'mentions'
  | 'tags';

interface UserProfileModalProps {
  userId?: string;
  pageId?: string;
  currentUser: User;
  allUsers: User[];
  allGroups: Group[];
  posts: Post[];
  onClose: () => void;
  onOpenChat: (userId: string) => void;
  onOpenMessenger?: () => void;
  onViewProfile: (userId: string) => void;
  onViewPage?: (pageId: string) => void;
  onViewGroup: (groupId: string) => void;
  onStartCall?: (user: User, isVideo: boolean) => void;
  onOpenStarsModal?: () => void;
  onOpenLiveBroadcast?: () => void;
}

const parseDurationSeconds = (dur?: string): number => {
  if (!dur) return 0;
  const parts = dur.split(':').map((n) => parseInt(n, 10) || 0);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
};

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  userId,
  pageId,
  currentUser,
  allUsers,
  allGroups,
  posts,
  onClose,
  onOpenChat,
  onOpenMessenger,
  onViewProfile,
  onViewPage,
  onViewGroup,
  onOpenStarsModal,
  onOpenLiveBroadcast,
}) => {
  const [, setDbTick] = useState(0);

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => setDbTick((n) => n + 1));
    return () => unsub();
  }, []);

  const isPageMode = Boolean(pageId);
  const pageEntity: Page | undefined = pageId ? db.getPage(pageId) : undefined;
  const liveCurrentUser: User = db.getCurrentUser() || currentUser;
  const resolvedTargetUser: User | undefined = !isPageMode
    ? userId
      ? db.getUser(userId) || allUsers.find((u) => u.id === userId)
      : liveCurrentUser
    : liveCurrentUser;
  const profileUser: User = resolvedTargetUser || liveCurrentUser;

  const isMe = !isPageMode && profileUser.id === liveCurrentUser.id;
  const isPageOwner = Boolean(isPageMode && pageEntity && pageEntity.ownerId === liveCurrentUser.id);
  const canManageEntity = isMe || isPageOwner;

  const entityId = isPageMode ? pageEntity?.id || '' : profileUser.id;
  const entityName = isPageMode ? pageEntity?.name || 'Page' : profileUser.name;
  const entityNickname = !isPageMode && profileUser.nickname?.trim() ? profileUser.nickname.trim() : '';
  const entityUsername = isPageMode
    ? (pageEntity?.name || 'page').toLowerCase().replace(/\s+/g, '')
    : profileUser.username;
  const entityAvatar = isPageMode ? pageEntity?.avatarUrl || '' : profileUser.avatar;
  const entityCover = isPageMode ? pageEntity?.coverUrl || '' : profileUser.coverPhoto;
  const entityBio = isPageMode
    ? pageEntity?.description || 'Welcome to our official Page on Juktora.'
    : profileUser.bio || 'Hey there! I am connecting on Juktora.';

  const lang = db.getLanguage();
  const isBn = lang === 'bn';

  // Live directory of all active users for resolving Following, Followers & Friends
  const userLookupMap = React.useMemo(() => {
    const map = new Map<string, User>();
    allUsers.forEach((u) => {
      if (u && u.id && u.accountStatus !== 'banned') map.set(u.id, u);
    });
    db.getAllUsers().forEach((u) => {
      if (u && u.id && u.accountStatus !== 'banned') map.set(u.id, u);
    });
    return map;
  }, [allUsers, currentUser, userId, pageId]);

  const profileFriendsList: User[] = React.useMemo(() => {
    if (isPageMode) return [];
    const ids = new Set<string>(profileUser.friendIds || []);
    userLookupMap.forEach((u) => {
      if (u.id !== profileUser.id && u.friendIds?.includes(profileUser.id)) {
        ids.add(u.id);
      }
    });
    ids.delete(profileUser.id);
    return Array.from(ids)
      .map((id) => userLookupMap.get(id))
      .filter((u): u is User => Boolean(u));
  }, [isPageMode, profileUser, userLookupMap]);

  const profileFollowersList: User[] = React.useMemo(() => {
    if (isPageMode) {
      const pIds = new Set<string>(pageEntity?.followerIds || []);
      return Array.from(pIds)
        .map((id) => userLookupMap.get(id))
        .filter((u): u is User => Boolean(u));
    }
    const ids = new Set<string>([
      ...(profileUser.followerIds || []),
      ...(profileUser.friendIds || []),
    ]);
    userLookupMap.forEach((u) => {
      if (
        u.id !== profileUser.id &&
        (u.followingIds?.includes(profileUser.id) || u.friendIds?.includes(profileUser.id))
      ) {
        ids.add(u.id);
      }
    });
    ids.delete(profileUser.id);
    return Array.from(ids)
      .map((id) => userLookupMap.get(id))
      .filter((u): u is User => Boolean(u));
  }, [isPageMode, pageEntity, profileUser, userLookupMap]);

  const profileFollowingUsersList: User[] = React.useMemo(() => {
    if (isPageMode) return [];
    const ids = new Set<string>([
      ...(profileUser.followingIds || []),
      ...(profileUser.friendIds || []),
    ]);
    userLookupMap.forEach((u) => {
      if (
        u.id !== profileUser.id &&
        (u.followerIds?.includes(profileUser.id) || u.friendIds?.includes(profileUser.id))
      ) {
        ids.add(u.id);
      }
    });
    ids.delete(profileUser.id);
    return Array.from(ids)
      .map((id) => userLookupMap.get(id))
      .filter((u): u is User => Boolean(u));
  }, [isPageMode, profileUser, userLookupMap]);

  const profileFollowedPagesList: Page[] = React.useMemo(() => {
    if (isPageMode) return [];
    return db.getPages().filter((pg) => pg.followerIds?.includes(profileUser.id));
  }, [isPageMode, profileUser.id]);

  // Followers, Following & Friends counts
  const friendsCount = isPageMode ? 0 : profileFriendsList.length;

  const followersCount = isPageMode
    ? Math.max(pageEntity?.followersCount || 0, profileFollowersList.length)
    : profileFollowersList.length;

  const followingCount = isPageMode
    ? pageEntity?.followingCount || 0
    : profileFollowingUsersList.length + profileFollowedPagesList.length;

  // Relationship states (always read from liveCurrentUser for 0ms reactivity)
  const isFriend = !isPageMode && liveCurrentUser.friendIds.includes(profileUser.id);
  const isPendingOutgoing =
    !isPageMode && liveCurrentUser.pendingOutgoingRequestIds.includes(profileUser.id);
  const isPendingIncoming =
    !isPageMode && liveCurrentUser.pendingIncomingRequestIds.includes(profileUser.id);
  const isFollowing = isPageMode
    ? pageId
      ? db.isFollowingPage(pageId)
      : false
    : db.isFollowingUser(profileUser.id) || isFriend;
  const isBlocked = isPageMode
    ? pageId
      ? db.isPageBlocked(pageId)
      : false
    : db.isUserBlocked(profileUser.id);

  // UI States
  const [activeTab, setActiveTab] = useState<ProfileTabType>('all_posts');
  const [showInProfileSearch, setShowInProfileSearch] = useState(false);
  const [inProfileQuery, setInProfileQuery] = useState('');
  const [showTopDotsMenu, setShowTopDotsMenu] = useState(false);
  const [showActionMoreMenu, setShowActionMoreMenu] = useState(false);

  // Interactive Sub-Modals
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareCaption, setShareCaption] = useState('');
  const [sharePrivacy, setSharePrivacy] = useState<'public' | 'friends' | 'only_me'>('public');
  const [showShareMessengerPanel, setShowShareMessengerPanel] = useState(false);
  const [messengerSearchQuery, setMessengerSearchQuery] = useState('');
  const [sentMessengerIds, setSentMessengerIds] = useState<string[]>([]);
  const [showShareGroupPanel, setShowShareGroupPanel] = useState(false);
  const [selectedShareGroupId, setSelectedShareGroupId] = useState(allGroups[0]?.id || '');
  const [linkCopiedBadge, setLinkCopiedBadge] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [selectedReportReason, setSelectedReportReason] = useState('Fake account or impersonation');
  const [reportDetails, setReportDetails] = useState('');
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [invitedUserIds, setInvitedUserIds] = useState<string[]>([]);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);
  const [connectionsModalTab, setConnectionsModalTab] = useState<
    'following' | 'followers' | 'friends' | null
  >(null);
  const [connectionsSearch, setConnectionsSearch] = useState('');
  const [confirmUnfriendUserId, setConfirmUnfriendUserId] = useState<string | null>(null);
  const [showFriendsActionMenu, setShowFriendsActionMenu] = useState(false);
  const [showUnfriendHeaderConfirm, setShowUnfriendHeaderConfirm] = useState(false);
  const friendsMenuRef = useRef<HTMLDivElement>(null);
  const [pendingLinkModal, setPendingLinkModal] = useState<{
    urls: string[];
    onPaid: (permitToken: string) => void;
  } | null>(null);

  // Owner Modals (Edit Profile / Edit Page / Verification / Monetization / Quick Post / Quick Event)
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [isEditingNickname, setIsEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState(entityNickname);
  const [showEditPageModal, setShowEditPageModal] = useState(false);
  const [editPageName, setEditPageName] = useState(pageEntity?.name || '');
  const [editPageCategory, setEditPageCategory] = useState(pageEntity?.category || '');
  const [editPageBio, setEditPageBio] = useState(pageEntity?.description || '');
  const [editPageLocation, setEditPageLocation] = useState(pageEntity?.location || '');
  const [editPageWebsite, setEditPageWebsite] = useState(pageEntity?.website || '');
  const [editPageAvatar, setEditPageAvatar] = useState(pageEntity?.avatarUrl || '');
  const [editPageCover, setEditPageCover] = useState(pageEntity?.coverUrl || '');

  const [showVerifiedModal, setShowVerifiedModal] = useState(false);
  const [showMonetizeModal, setShowMonetizeModal] = useState(false);

  // Inline Composer & Event Creation
  const [composerText, setComposerText] = useState('');
  const [composerVideoTitle, setComposerVideoTitle] = useState('');
  const [composerMediaUrl, setComposerMediaUrl] = useState('');
  const [composerMediaType, setComposerMediaType] = useState<'image' | 'video'>('image');
  const [composerDuration, setComposerDuration] = useState('01:15');
  const [composerUploading, setComposerUploading] = useState(false);
  const [showMediaInput, setShowMediaInput] = useState(false);
  const [profileVideoUploadType, setProfileVideoUploadType] = useState<'small_video' | 'video_long' | null>(null);
  const composerFileInputRef = useRef<HTMLInputElement>(null);

  const [showCreateEventModal, setShowCreateEventModal] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('18:00');
  const [eventLocation, setEventLocation] = useState('');
  const [eventDesc, setEventDesc] = useState('');
  const [eventCoverPreview, setEventCoverPreview] = useState('');
  const [boostTargetEvent, setBoostTargetEvent] = useState<EventItem | null>(null);

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const topDotsRef = useRef<HTMLDivElement>(null);
  const actionMoreRef = useRef<HTMLDivElement>(null);
  const directCoverInputRef = useRef<HTMLInputElement>(null);
  const directAvatarInputRef = useRef<HTMLInputElement>(null);
  const pageAvatarInputRef = useRef<HTMLInputElement>(null);
  const pageCoverInputRef = useRef<HTMLInputElement>(null);
  const eventCoverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setActiveTab('all_posts');
    setInProfileQuery('');
    setShowInProfileSearch(false);
    setShowTopDotsMenu(false);
    setShowActionMoreMenu(false);
    setConnectionsModalTab(null);
    setConnectionsSearch('');
    setConfirmUnfriendUserId(null);
    setIsEditingNickname(false);
    void db.syncUsersNow(true);
    void db.syncFromServer(true);
  }, [userId, pageId]);

  const handleSaveDirectNickname = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isMe) return;
    const cleaned = nicknameDraft.trim();
    const check = checkNicknameSafe(cleaned);
    if (!check) {
      triggerToast(isBn ? 'অনুগ্রহ করে সঠিক ডাকনাম দিন' : 'Please enter a valid nickname');
      return;
    }
    db.updateUserProfile(liveCurrentUser.id, { nickname: cleaned });
    setIsEditingNickname(false);
    triggerToast(
      cleaned
        ? isBn
          ? `ডাকনাম "${cleaned}" সংরক্ষণ করা হয়েছে`
          : `Nickname updated to "${cleaned}"`
        : isBn
        ? 'ডাকনাম মুছে ফেলা হয়েছে'
        : 'Nickname removed'
    );
  };

  const checkNicknameSafe = (val: string) => val.length <= 32;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (topDotsRef.current && !topDotsRef.current.contains(e.target as Node)) {
        setShowTopDotsMenu(false);
      }
      if (actionMoreRef.current && !actionMoreRef.current.contains(e.target as Node)) {
        setShowActionMoreMenu(false);
      }
      if (friendsMenuRef.current && !friendsMenuRef.current.contains(e.target as Node)) {
        setShowFriendsActionMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  if ((isPageMode && !pageEntity) || (!isPageMode && userId && !resolvedTargetUser)) {
    return (
      <div className="fixed inset-0 z-50 bg-[#18191a] flex flex-col text-white select-none">
        <div className="h-14 px-4 bg-[#242526] border-b border-slate-800 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isBn ? 'ফিরে যান' : 'Back'}</span>
          </button>
          <span className="text-sm font-bold text-slate-300">
            {isBn ? 'প্রোফাইল লোড হচ্ছে...' : 'Loading profile...'}
          </span>
        </div>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-10 h-10 rounded-full border-3 border-[#1877F2] border-t-transparent animate-spin" />
        </div>
      </div>
    );
  }

  const shareUrl = isPageMode
    ? `${window.location.origin}/?page=${entityId}`
    : `${window.location.origin}/?profile=${entityId}`;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setShowTopDotsMenu(false);
    setShowActionMoreMenu(false);
    setShowShareModal(false);
    triggerToast(`${isPageMode ? 'Page' : 'Profile'} link copied to clipboard`);
  };

  const handleToggleFollow = () => {
    if (isPageMode && pageId) {
      const nowFollowing = db.toggleLikePage(pageId);
      triggerToast(nowFollowing ? `Following ${entityName}` : `Unfollowed ${entityName}`);
    } else if (!isMe) {
      const nowFollowing = db.toggleFollowUser(profileUser.id);
      triggerToast(nowFollowing ? `Following ${entityName}` : `Unfollowed ${entityName}`);
    }
  };

  const handleDirectMessage = () => {
    if (isPageMode) {
      const targetOwnerId = pageEntity?.ownerId;
      if (targetOwnerId && targetOwnerId !== currentUser.id) {
        onOpenChat(targetOwnerId);
        onClose();
      } else {
        triggerToast(`Page inbox is active for ${entityName}`);
      }
    } else if (!isMe) {
      if (!isFriend) {
        triggerToast(
          isBn
            ? `${profileUser.name}-এর সাথে ফ্রেন্ড না হয়ে পার্সোনাল ইনবক্সে মেসেজ করা যাবে না। প্রথমে ফ্রেন্ড রিকোয়েস্ট পাঠান।`
            : `You must be friends with ${profileUser.name} to send personal messages. Send a friend request first.`
        );
        return;
      }
      onOpenChat(profileUser.id);
      onClose();
    } else {
      triggerToast('Open Messenger from the top bar to view your messages');
    }
  };

  const entityLabel = isPageMode ? 'Page' : 'Profile';
  const shareMessageText = `Check out ${entityName}'s ${entityLabel} on Juktora: ${shareUrl}`;
  const encodedShareUrl = encodeURIComponent(shareUrl);
  const encodedShareMessage = encodeURIComponent(shareMessageText);
  const encodedShareTitle = encodeURIComponent(`Check out ${entityName} on Juktora`);

  const handleCopyShareLinkInline = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setLinkCopiedBadge(true);
    setTimeout(() => setLinkCopiedBadge(false), 2500);
    triggerToast(`${entityLabel} link copied to clipboard`);
  };

  const handleShareToFeed = (e: React.FormEvent) => {
    e.preventDefault();
    const extUrls = extractExternalUrls(shareCaption);
    const commitFeedShare = (permitToken?: string) => {
      db.createPost({
        content: shareCaption.trim()
          ? `${shareCaption.trim()}\n\nCheck out ${entityName}'s ${entityLabel} on Juktora: ${shareUrl}`
          : `Check out ${entityName}'s ${entityLabel} on Juktora!\n${entityBio}\n${shareUrl}`,
        mediaUrl: entityCover || entityAvatar,
        mediaType: 'image',
        privacy: sharePrivacy,
        ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
      });
      setShareCaption('');
      setShowShareModal(false);
      triggerToast(`${entityLabel} shared to your Feed`);
    };
    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => commitFeedShare(permitToken),
      });
      return;
    }
    commitFeedShare();
  };

  const handleShareToStory = () => {
    db.createStory({
      type: entityCover || entityAvatar ? 'image' : 'text',
      mediaUrl: entityCover || entityAvatar || undefined,
      text: `${entityName} (@${entityUsername})`,
      caption: shareCaption.trim() || `Check out ${entityName}'s ${entityLabel} on Juktora`,
    });
    setShowShareModal(false);
    triggerToast(`Shared ${entityName}'s ${entityLabel.toLowerCase()} to your Story`);
  };

  const handleShareToGroup = () => {
    const targetGrpId = selectedShareGroupId || allGroups[0]?.id;
    if (!targetGrpId) {
      triggerToast('Join or create a group first to share into a group');
      return;
    }
    const targetGrp = allGroups.find((g) => g.id === targetGrpId);
    const extUrls = extractExternalUrls(shareCaption);
    const commitGroupShare = (permitToken?: string) => {
      db.createPost({
        content: shareCaption.trim()
          ? `${shareCaption.trim()}\n\nCheck out ${entityName}'s ${entityLabel}: ${shareUrl}`
          : `Check out ${entityName}'s ${entityLabel} on Juktora!\n${entityBio}\n${shareUrl}`,
        mediaUrl: entityCover || entityAvatar,
        mediaType: 'image',
        groupId: targetGrpId,
        ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
      });
      setShowShareGroupPanel(false);
      setShowShareModal(false);
      triggerToast(`Shared to ${targetGrp?.name || 'group'}`);
    };
    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => commitGroupShare(permitToken),
      });
      return;
    }
    commitGroupShare();
  };

  const handleShareToFriend = (friendId: string) => {
    const extUrls = extractExternalUrls(shareCaption);
    const commitFriendShare = (permitToken?: string) => {
      if (!sentMessengerIds.includes(friendId)) {
        setSentMessengerIds((prev) => [...prev, friendId]);
      }
      db.sendMessage(
        currentUser.id,
        friendId,
        shareCaption.trim()
          ? `${shareCaption.trim()}\n${shareMessageText}`
          : `Shared ${entityName}'s ${entityLabel}: ${shareUrl}`,
        entityAvatar,
        undefined,
        undefined,
        permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : undefined
      );
      triggerToast(`Sent ${entityName}'s ${entityLabel.toLowerCase()} in Messenger`);
    };
    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => commitFriendShare(permitToken),
      });
      return;
    }
    commitFriendShare();
  };

  const handleNativeMoreShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${entityName} on Juktora`,
          text: `Check out ${entityName}'s ${entityLabel} on Juktora`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share failed in iframe; fall back cleanly to copy link
      }
    }
    handleCopyShareLinkInline();
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    db.submitModerationReport({
      targetType: isPageMode ? 'page' : 'user',
      targetId: entityId,
      targetLabel: entityName,
      category: selectedReportReason,
      details: reportDetails.trim() || undefined,
    });
    setShowReportModal(false);
    setReportDetails('');
    triggerToast(
      `Thank you. Your report for this ${isPageMode ? 'page' : 'profile'} has been submitted for review.`
    );
  };

  const handleConfirmBlock = () => {
    if (isPageMode && pageId) {
      const nowBlocked = db.toggleBlockPage(pageId);
      setShowBlockModal(false);
      triggerToast(nowBlocked ? `${entityName} has been blocked` : `${entityName} unblocked`);
      if (nowBlocked) onClose();
    } else if (!isMe) {
      const nowBlocked = db.toggleBlockUser(profileUser.id);
      setShowBlockModal(false);
      triggerToast(nowBlocked ? `${entityName} has been blocked` : `${entityName} unblocked`);
      if (nowBlocked) onClose();
    }
  };

  const handleInviteFriend = (targetUserId: string) => {
    if (invitedUserIds.includes(targetUserId)) return;
    setInvitedUserIds((prev) => [...prev, targetUserId]);
    db.sendMessage(
      currentUser.id,
      targetUserId,
      `Hi! I invited you to check out ${entityName}'s ${isPageMode ? 'Page' : 'Profile'} on Juktora: ${shareUrl}`
    );
    triggerToast('Invitation sent');
  };

  const handleComposerDeviceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isVid = file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|ogg)$/i.test(file.name);
    setComposerUploading(true);
    setShowMediaInput(true);
    if (isVid && !composerVideoTitle.trim()) {
      setComposerVideoTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
    }
    try {
      let detectedDur = '00:30';
      if (isVid) {
        detectedDur = await db.probeVideoDuration(file);
      }
      const permanentUrl = await db.uploadMediaFile(file, file.name);
      setComposerMediaType(isVid ? 'video' : 'image');
      setComposerMediaUrl(permanentUrl);
      if (isVid) setComposerDuration(detectedDur);
      triggerToast(isVid ? 'Video uploaded permanently — ready to post!' : 'Photo uploaded — ready to post!');
    } catch {
      triggerToast('Upload failed. Please try again.');
    } finally {
      setComposerUploading(false);
    }
  };

  const publishEntityPostNow = (permitToken?: string) => {
    if (composerUploading) return;
    if (!composerText.trim() && !composerMediaUrl.trim() && !composerVideoTitle.trim()) return;
    const hasVideo = Boolean(composerMediaUrl.trim() && composerMediaType === 'video');
    const cleanTitle = hasVideo
      ? composerVideoTitle.trim() || composerText.trim().split('\n')[0] || (isBn ? 'ভিডিও পোস্ট' : 'Video')
      : undefined;
    const cleanDesc = hasVideo ? composerText.trim() : undefined;
    const postBody = hasVideo
      ? cleanDesc
        ? composerVideoTitle.trim()
          ? `${cleanTitle}\n${cleanDesc}`
          : cleanDesc
        : cleanTitle || ''
      : composerText.trim();

    const extUrls = extractExternalUrls(postBody);
    if (extUrls.length > 0 && !permitToken) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (paidToken) => publishEntityPostNow(paidToken),
      });
      return;
    }

    db.createPost({
      content: postBody,
      mediaUrl: composerMediaUrl.trim() || undefined,
      mediaType: composerMediaUrl.trim() ? composerMediaType : undefined,
      mediaDuration: hasVideo ? composerDuration : undefined,
      videoTitle: cleanTitle,
      videoDescription: cleanDesc,
      videoFormat: hasVideo
        ? parseDurationSeconds(composerDuration) < 180
          ? 'reel'
          : 'watch'
        : undefined,
      pageId: isPageMode ? pageId : undefined,
      privacy: 'public',
      ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
    });
    setComposerText('');
    setComposerVideoTitle('');
    setComposerMediaUrl('');
    setShowMediaInput(false);
    setDbTick((n) => n + 1);
    triggerToast(
      hasVideo
        ? isBn
          ? 'ভিডিও আপনার প্রোফাইল ও ফিডে স্থায়ীভাবে পোস্ট হয়েছে!'
          : 'Video published permanently to your profile!'
        : isBn
        ? 'পোস্ট আপনার প্রোফাইলে প্রকাশিত হয়েছে!'
        : 'Post published permanently to profile'
    );
  };

  const handlePublishEntityPost = (e: React.FormEvent) => {
    e.preventDefault();
    publishEntityPostNow();
  };

  const handleDirectPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    isCover: boolean
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(
        file,
        isCover
          ? { maxWidth: 1280, maxHeight: 640, quality: 0.84 }
          : { maxWidth: 640, maxHeight: 640, quality: 0.86 }
      );
      let permanentUrl = compressed;
      try {
        permanentUrl = await db.uploadMediaFile(file, file.name);
      } catch {
        permanentUrl = compressed;
      }

      if (isPageMode && pageId) {
        if (isCover) {
          db.updatePage(pageId, { coverUrl: permanentUrl });
          setEditPageCover(permanentUrl);
          db.createPost({
            content: '',
            mediaUrl: permanentUrl,
            mediaType: 'image',
            pageId,
            privacy: 'public',
            activityType: 'cover_photo',
          });
          triggerToast('Page cover photo updated!');
        } else {
          db.updatePage(pageId, { avatarUrl: permanentUrl });
          setEditPageAvatar(permanentUrl);
          db.createPost({
            content: '',
            mediaUrl: permanentUrl,
            mediaType: 'image',
            pageId,
            privacy: 'public',
            activityType: 'profile_photo',
          });
          triggerToast('Page profile photo updated!');
        }
      } else if (isMe) {
        if (isCover) {
          db.updateUserProfile(liveCurrentUser.id, { coverPhoto: permanentUrl });
          db.createPost({
            content: '',
            mediaUrl: permanentUrl,
            mediaType: 'image',
            privacy: 'public',
            activityType: 'cover_photo',
          });
          triggerToast(
            isBn
              ? 'কভার ফটো আপডেট হয়েছে এবং প্রোফাইল ফিডে পোস্ট হয়েছে!'
              : 'Cover photo updated & shared to your profile feed!'
          );
        } else {
          db.updateUserProfile(liveCurrentUser.id, { avatar: permanentUrl });
          db.createPost({
            content: '',
            mediaUrl: permanentUrl,
            mediaType: 'image',
            privacy: 'public',
            activityType: 'profile_photo',
          });
          triggerToast(
            isBn
              ? 'প্রোফাইল ছবি আপডেট হয়েছে এবং প্রোফাইল ফিডে পোস্ট হয়েছে!'
              : 'Profile picture updated & shared to your profile feed!'
          );
        }
      }
      setDbTick((n) => n + 1);
    } catch {
      triggerToast('Please select a valid image file.');
    }
  };

  const handlePageModalFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    isCover: boolean
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(
        file,
        isCover
          ? { maxWidth: 1280, maxHeight: 640, quality: 0.85 }
          : { maxWidth: 512, maxHeight: 512, quality: 0.86 }
      );
      if (isCover) setEditPageCover(compressed);
      else setEditPageAvatar(compressed);
      triggerToast(isCover ? 'Cover photo selected' : 'Profile photo selected');
    } catch {
      triggerToast('Could not read image file');
    }
    e.target.value = '';
  };

  const handleEventCoverFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1200,
        maxHeight: 630,
        quality: 0.84,
      });
      setEventCoverPreview(compressed);
    } catch {
      // ignore
    }
    e.target.value = '';
  };

  const handleSavePageDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageId || !editPageName.trim()) return;
    db.updatePage(pageId, {
      name: editPageName.trim(),
      category: editPageCategory.trim() || 'Community Page',
      description: editPageBio.trim(),
      location: editPageLocation.trim(),
      website: editPageWebsite.trim(),
      avatarUrl: editPageAvatar.trim() || pageEntity?.avatarUrl,
      coverUrl: editPageCover.trim() || pageEntity?.coverUrl,
    });
    setShowEditPageModal(false);
    triggerToast('Page details updated');
  };

  const handleCreateEntityEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim() || !eventDate.trim()) return;
    db.createEvent(
      eventTitle.trim(),
      eventDesc.trim() || `Hosted by ${entityName}`,
      eventDate.trim(),
      eventTime.trim() || '18:00',
      eventLocation.trim() || 'Online',
      isPageMode ? pageId : undefined,
      eventCoverPreview || undefined
    );
    setEventTitle('');
    setEventDate('');
    setEventLocation('');
    setEventDesc('');
    setEventCoverPreview('');
    setShowCreateEventModal(false);
    triggerToast('Event published');
  };

  // --- Filtered Data for the 7 Tabs ---
  const q = inProfileQuery.trim().toLowerCase();
  const matchesSearch = (p: Post) =>
    !q ||
    p.content.toLowerCase().includes(q) ||
    (p.videoTitle && p.videoTitle.toLowerCase().includes(q)) ||
    (p.videoDescription && p.videoDescription.toLowerCase().includes(q)) ||
    (p.location && p.location.toLowerCase().includes(q)) ||
    (p.feeling && p.feeling.toLowerCase().includes(q));

  const isViewerLockedOut = Boolean(
    !isPageMode &&
      !isMe &&
      !isFriend &&
      (profileUser.privacyPrefs?.profileLocked || db.getUserSettings(profileUser.id).profileLocked)
  );

  // 1. All Posts by this Profile or Page
  const entityPosts = (isViewerLockedOut ? [] : posts)
    .filter((p) => {
      if (isPageMode) return p.pageId === pageId;
      return p.authorId === profileUser.id && !p.pageId && !p.hiddenFromProfile;
    })
    .filter(matchesSearch)
    .sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  // 2. Photos
  const photoPosts = entityPosts.filter(
    (p) => p.mediaUrl && p.mediaType !== 'video' && !p.mediaUrl.startsWith('data:video')
  );
  const allPhotos: string[] = isViewerLockedOut
    ? []
    : [
        ...(entityCover ? [entityCover] : []),
        ...(entityAvatar ? [entityAvatar] : []),
        ...(!isPageMode && profileUser.featuredPhotos ? profileUser.featuredPhotos : []),
        ...photoPosts.map((p) => p.mediaUrl!),
      ].filter((url, idx, arr) => Boolean(url) && arr.indexOf(url) === idx);

  // 3. Small Video (Reels & short clips) & 4. Watch / Live Videos (while ALL posts & videos show in All Posts feed)
  const videoPosts = entityPosts.filter(
    (p) => p.mediaType === 'video' || Boolean(p.mediaUrl && p.mediaUrl.startsWith('data:video'))
  );
  const smallVideos = videoPosts.filter(
    (p) =>
      p.videoFormat === 'reel' ||
      p.content.startsWith('🎬 #Reels') ||
      (p.videoFormat !== 'watch' &&
        !p.content.startsWith('📺 #Video') &&
        !p.isLiveStream &&
        parseDurationSeconds(p.mediaDuration) < 300)
  );
  const longVideos = videoPosts.filter(
    (p) =>
      p.videoFormat === 'watch' ||
      p.content.startsWith('📺 #Video') ||
      Boolean(p.isLiveStream) ||
      (p.videoFormat !== 'reel' && parseDurationSeconds(p.mediaDuration) >= 300)
  );

  // 5. Events
  const allEvents: EventItem[] = db.getEvents().filter((ev) => {
    const belongs = isPageMode
      ? ev.pageId === pageId || ev.organizer.toLowerCase() === entityName.toLowerCase()
      : ev.organizerId === profileUser.id ||
        ev.organizer.toLowerCase() === profileUser.name.toLowerCase();
    if (!belongs) return false;
    if (!q) return true;
    return (
      ev.title.toLowerCase().includes(q) ||
      ev.description.toLowerCase().includes(q) ||
      ev.location.toLowerCase().includes(q)
    );
  });

  // 6. Mentions (@Name or @username in posts or comments)
  const nameLower = `@${entityName.toLowerCase()}`;
  const usernameLower = `@${entityUsername.toLowerCase()}`;
  const mentionPosts = posts
    .filter((p) => {
      const textLower = p.content.toLowerCase();
      const inPostText = textLower.includes(nameLower) || textLower.includes(usernameLower);
      const inComments = p.comments.some((c) => {
        const cLow = c.text.toLowerCase();
        return (
          cLow.includes(nameLower) ||
          cLow.includes(usernameLower) ||
          (!isPageMode && c.mentionedUserIds?.includes(profileUser.id))
        );
      });
      return inPostText || inComments;
    })
    .filter(matchesSearch);

  // 7. Tags (posts where taggedUserIds includes this user/page)
  const taggedPosts = posts
    .filter((p) => p.taggedUserIds?.includes(entityId))
    .filter(matchesSearch);

  const invitableMembers = allUsers.filter((u) => u.id !== currentUser.id && u.id !== entityId);

  const tabs: { id: ProfileTabType; label: string; count?: number }[] = [
    { id: 'all_posts', label: 'All Posts', count: entityPosts.length },
    { id: 'photos', label: 'Photos', count: allPhotos.length },
    { id: 'small_video', label: 'Small Video', count: smallVideos.length },
    { id: 'long_video', label: 'Long Video', count: longVideos.length },
    { id: 'events', label: 'Events', count: allEvents.length },
    { id: 'mentions', label: 'Mentions', count: mentionPosts.length },
    { id: 'tags', label: 'Tags', count: taggedPosts.length },
  ];

  const reportReasons = isPageMode
    ? [
        'Fake page or impersonating a business',
        'Scam, fraud, or misleading information',
        'Posting inappropriate or abusive content',
        'Spam or intellectual property violation',
        'Something else',
      ]
    : [
        'Fake account or pretending to be someone',
        'Posting inappropriate or offensive content',
        'Harassment, bullying, or hate speech',
        'Scam, spam, or suspicious links',
        'Something else',
      ];

  return (
    <div className="fixed inset-0 z-50 bg-[#18191a] overflow-y-auto select-none text-white">
      {/* =================================================================== */}
      {/* STICKY FACEBOOK TOP BAR: Left [Back] | Right [Search] [•••] [Share] */}
      {/* =================================================================== */}
      <div className="sticky top-0 z-40 bg-[#242526]/95 backdrop-blur-md border-b border-slate-800">
        {toastMsg && (
          <div className="bg-emerald-600 text-white text-xs font-bold py-1.5 px-4 text-center flex items-center justify-center gap-2">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Top-Left: Back Option */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              title="Back"
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-full bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <div className="min-w-0">
              <p className="font-bold text-sm sm:text-base text-white truncate flex items-center gap-1.5">
                <span className="truncate">
                  {entityName}
                  {entityNickname ? ` (${entityNickname})` : ''}
                </span>
                {!isPageMode && profileUser.isVerified && (
                  <VerifiedBadge type={profileUser.verifiedBadgeType || 'blue'} size="sm" />
                )}
                {isPageMode && <BadgeCheck className="w-4 h-4 text-[#1877F2] shrink-0" />}
              </p>
            </div>
          </div>

          {/* Top-Right: Search, 3-Dot Menu, Profile/Page Share */}
          <div className="flex items-center gap-2 shrink-0">
            {/* 1. Search inside Profile / Page */}
            <button
              type="button"
              onClick={() => setShowInProfileSearch(!showInProfileSearch)}
              title={`Search in ${entityName}`}
              aria-label="Search profile"
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                showInProfileSearch
                  ? 'bg-[#1877F2] text-white'
                  : 'bg-[#3a3b3c] hover:bg-slate-600 text-slate-100'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            {/* 2. 3-Dot Menu (Report profile / Report page, Block, Invite friends, Copy link) */}
            <div ref={topDotsRef} className="relative">
              <button
                type="button"
                onClick={() => setShowTopDotsMenu(!showTopDotsMenu)}
                title="More options"
                aria-label="Profile options"
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  showTopDotsMenu
                    ? 'bg-[#1877F2] text-white'
                    : 'bg-[#3a3b3c] hover:bg-slate-600 text-slate-100'
                }`}
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              {showTopDotsMenu && (
                <div
                  onClick={() => setShowTopDotsMenu(false)}
                  className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-3 sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm bg-[#242526] rounded-2xl shadow-2xl border border-slate-700 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between px-2 pb-2 mb-1 border-b border-slate-800">
                      <span className="font-extrabold text-sm text-white">
                        {isPageMode ? 'Page Options' : 'Profile Options'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowTopDotsMenu(false)}
                        className="p-1 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Context-aware Report Profile vs Report Page */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowTopDotsMenu(false);
                        setShowReportModal(true);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-3 text-left transition-colors cursor-pointer"
                    >
                      <Flag className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {isPageMode ? 'Report page' : 'Report profile'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Report an issue with this {isPageMode ? 'page' : 'profile'}
                        </p>
                      </div>
                    </button>

                    {/* Block Option */}
                    {!isMe && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowTopDotsMenu(false);
                          setShowBlockModal(true);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-3 text-left transition-colors cursor-pointer"
                      >
                        <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-white">
                            {isBlocked ? `Unblock ${entityName}` : 'Block'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {isPageMode
                              ? 'Stop seeing posts and updates from this page'
                              : 'Prevent them from seeing your profile or messaging you'}
                          </p>
                        </div>
                      </button>
                    )}

                    {/* Invite Friends */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowTopDotsMenu(false);
                        setShowInviteModal(true);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-3 text-left transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4 text-[#1877F2] shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-white">Invite friends</p>
                        <p className="text-[11px] text-slate-400">
                          Invite friends to connect with this {isPageMode ? 'page' : 'profile'}
                        </p>
                      </div>
                    </button>

                    {/* Copy Link */}
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-3 text-left transition-colors cursor-pointer"
                    >
                      <Link2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-white">Copy link</p>
                        <p className="text-[11px] text-slate-400">
                          Copy direct link to {isPageMode ? 'page' : 'profile'}
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Share Profile / Page Option */}
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              title={`Share ${isPageMode ? 'page' : 'profile'}`}
              aria-label="Share"
              className="w-9 h-9 rounded-full bg-[#3a3b3c] hover:bg-slate-600 text-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expandable In-Profile Search Input Bar */}
        {showInProfileSearch && (
          <div className="max-w-5xl mx-auto px-3 sm:px-6 pb-3">
            <div className="flex items-center gap-2 bg-[#3a3b3c] rounded-full px-4 py-2">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={inProfileQuery}
                onChange={(e) => setInProfileQuery(e.target.value)}
                placeholder={`Search ${entityName}'s posts, videos, events, or mentions...`}
                className="w-full bg-transparent border-none outline-hidden text-xs sm:text-sm text-white placeholder-slate-400"
              />
              {inProfileQuery && (
                <button
                  type="button"
                  onClick={() => setInProfileQuery('')}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* MAIN PROFILE / PAGE CONTAINER                                       */}
      {/* =================================================================== */}
      <div className="max-w-5xl mx-auto shadow-2xl bg-[#18191a] pb-20">
        {/* 1. COVER PHOTO */}
        <div className="h-52 sm:h-80 w-full relative bg-slate-900 overflow-hidden group">
          <img
            src={entityCover}
            alt="Cover"
            onClick={() => {
              if (canManageEntity) {
                directCoverInputRef.current?.click();
              } else if (entityCover) {
                setLightboxPhoto(entityCover);
              }
            }}
            title={canManageEntity ? 'Click to change cover photo' : 'View cover photo'}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover cursor-pointer transition-transform duration-300 group-hover:scale-[1.01]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20 pointer-events-none" />

          {entityCover && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxPhoto(entityCover);
              }}
              className="absolute top-3 right-3 z-30 pointer-events-auto px-2.5 py-1.5 bg-black/60 hover:bg-black/85 text-white text-[11px] font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer border border-white/15 backdrop-blur-xs"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>View cover</span>
            </button>
          )}

          {canManageEntity && (
            <label
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-3.5 right-3.5 sm:bottom-4 sm:right-4 z-30 pointer-events-auto px-3.5 sm:px-4 py-2 sm:py-2.5 bg-white hover:bg-slate-100 text-[#050505] text-xs sm:text-sm font-extrabold rounded-xl shadow-xl flex items-center gap-2 transition-all active:scale-95 cursor-pointer select-none"
              title="Upload a new cover photo"
            >
              <input
                ref={directCoverInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => handleDirectPhotoUpload(e, true)}
              />
              <Camera className="w-4 h-4 text-[#050505] shrink-0" />
              <span>Change cover photo</span>
            </label>
          )}
        </div>

        {/* 2. AVATAR -> NAME + NICKNAME + FOLLOWING & FOLLOWERS -> BIO -> ACTIONS -> DETAILS -> TABS */}
        <div className="bg-[#242526] px-4 sm:px-8 pb-2 border-b border-slate-800">
          {/* Overlapping Profile / Page Avatar (pointer-events-none on negative-margin wrapper so cover button stays clickable) */}
          <div className="flex flex-col items-start -mt-16 sm:-mt-20 relative z-20 pointer-events-none">
            <div className="relative pointer-events-auto">
              <img
                src={entityAvatar}
                alt={entityName}
                onClick={() => entityAvatar && setLightboxPhoto(entityAvatar)}
                referrerPolicy="no-referrer"
                className="w-32 h-32 sm:w-40 sm:h-40 rounded-full object-cover ring-4 ring-[#242526] shadow-2xl bg-slate-900 cursor-pointer"
              />
              {!isPageMode && profileUser.isActive && (
                <span
                  title="Active now"
                  className="absolute bottom-3 right-3 w-5 h-5 bg-emerald-500 border-4 border-[#242526] rounded-full pointer-events-none"
                />
              )}
              {canManageEntity && (
                <label
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-2 right-2 p-2.5 bg-[#3a3b3c] hover:bg-[#1877F2] rounded-full shadow-md text-white cursor-pointer border border-slate-700 transition-colors flex items-center justify-center"
                  title="Upload profile photo directly"
                >
                  <input
                    ref={directAvatarInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => handleDirectPhotoUpload(e, false)}
                  />
                  <Camera className="w-4 h-4" />
                </label>
              )}
            </div>

            {/* Below Avatar: Name + (Nickname) + Direct Nickname Editor + Following & Followers */}
            <div className="mt-3 min-w-0 w-full pointer-events-auto">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-baseline flex-wrap gap-x-2">
                  <span>{entityName}</span>
                  {entityNickname && (
                    isMe ? (
                      <button
                        type="button"
                        onClick={() => {
                          setNicknameDraft(entityNickname);
                          setIsEditingNickname(true);
                        }}
                        title={isBn ? 'সরাসরি ডাকনাম পরিবর্তন করুন' : 'Click to change nickname directly'}
                        className="text-lg sm:text-2xl font-semibold text-slate-300 hover:text-[#4599FF] transition-colors cursor-pointer inline-flex items-center gap-1 group"
                      >
                        <span>({entityNickname})</span>
                        <Edit className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" />
                      </button>
                    ) : (
                      <span className="text-lg sm:text-2xl font-semibold text-slate-300">
                        ({entityNickname})
                      </span>
                    )
                  )}
                </h1>
                {!isPageMode && profileUser.isVerified && (
                  <VerifiedBadge type={profileUser.verifiedBadgeType || 'blue'} size="lg" />
                )}
                {isPageMode && <BadgeCheck className="w-5 h-5 text-[#1877F2]" />}
              </div>

              {!isPageMode && (
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(`@${profileUser.username}`).catch(() => {});
                      triggerToast(`Copied @${profileUser.username}`);
                    }}
                    title="Click to copy @username"
                    className="text-xs sm:text-sm font-semibold text-[#4599FF] hover:underline cursor-pointer"
                  >
                    @{profileUser.username}
                  </button>
                  {profileUser.pronouns && profileUser.pronouns !== 'Not specified' && (
                    <span className="text-xs text-slate-400 font-medium">
                      · {profileUser.pronouns}
                    </span>
                  )}
                  {isMe && !isEditingNickname && (
                    <button
                      type="button"
                      onClick={() => {
                        setNicknameDraft(entityNickname);
                        setIsEditingNickname(true);
                      }}
                      className="text-xs font-semibold text-slate-300 hover:text-[#4599FF] underline-offset-2 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      {entityNickname ? (
                        <>
                          <Edit className="w-3 h-3" />
                          <span>{isBn ? 'ডাকনাম পরিবর্তন' : 'Change nickname'}</span>
                        </>
                      ) : (
                        <span>{isBn ? '+ ডাকনাম যুক্ত করুন' : '+ Add nickname'}</span>
                      )}
                    </button>
                  )}
                </div>
              )}

              {/* Direct Inline Nickname Input Box */}
              {isMe && isEditingNickname && (
                <form
                  onSubmit={handleSaveDirectNickname}
                  className="mt-2 flex items-center gap-1.5 flex-wrap max-w-md bg-[#18191a] border border-slate-700 rounded-xl p-1.5 shadow-lg"
                >
                  <input
                    type="text"
                    autoFocus
                    maxLength={32}
                    value={nicknameDraft}
                    onChange={(e) => setNicknameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setIsEditingNickname(false);
                      }
                    }}
                    placeholder={isBn ? 'নতুন ডাকনাম লিখুন...' : 'Enter nickname...'}
                    className="flex-1 min-w-[150px] bg-transparent px-2.5 py-1 text-xs sm:text-sm text-white placeholder-slate-400 outline-hidden"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1 bg-[#1877F2] hover:bg-blue-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isBn ? 'সেভ' : 'Save'}</span>
                  </button>
                  {entityNickname && (
                    <button
                      type="button"
                      onClick={() => {
                        db.updateUserProfile(liveCurrentUser.id, { nickname: '' });
                        setNicknameDraft('');
                        setIsEditingNickname(false);
                        triggerToast(isBn ? 'ডাকনাম মুছে ফেলা হয়েছে' : 'Nickname removed');
                      }}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-rose-950/70 text-slate-300 hover:text-rose-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {isBn ? 'মুছুন' : 'Remove'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsEditingNickname(false)}
                    className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    title="Cancel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </form>
              )}

              {/* Clickable Following, Followers & Friends Counts */}
              <div className="flex items-center gap-1.5 text-sm text-slate-300 mt-1.5 flex-wrap tabular-nums">
                <button
                  type="button"
                  onClick={() => {
                    setConnectionsSearch('');
                    setConfirmUnfriendUserId(null);
                    setConnectionsModalTab('following');
                    void db.syncUsersNow();
                  }}
                  className="px-2 py-0.5 -ml-2 rounded-lg hover:bg-[#3a3b3c]/70 hover:text-white transition-colors cursor-pointer group"
                  title={isBn ? 'ফলোয়িং তালিকা দেখুন' : 'View Following'}
                >
                  <strong className="font-bold text-white group-hover:text-[#4599FF] transition-colors">
                    {followingCount.toLocaleString()}
                  </strong>{' '}
                  <span className="group-hover:underline">
                    {isBn ? 'following' : 'following'}
                  </span>
                </button>

                <span aria-hidden="true" className="text-slate-500">
                  ·
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setConnectionsSearch('');
                    setConfirmUnfriendUserId(null);
                    setConnectionsModalTab('followers');
                    void db.syncUsersNow();
                  }}
                  className="px-2 py-0.5 rounded-lg hover:bg-[#3a3b3c]/70 hover:text-white transition-colors cursor-pointer group"
                  title={isBn ? 'ফলোয়ার তালিকা দেখুন' : 'View Followers'}
                >
                  <strong className="font-bold text-white group-hover:text-[#4599FF] transition-colors">
                    {followersCount.toLocaleString()}
                  </strong>{' '}
                  <span className="group-hover:underline">
                    {followersCount === 1 ? 'follower' : 'followers'}
                  </span>
                </button>

                {!isPageMode && (
                  <>
                    <span aria-hidden="true" className="text-slate-500">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setConnectionsSearch('');
                        setConfirmUnfriendUserId(null);
                        setConnectionsModalTab('friends');
                        void db.syncUsersNow();
                      }}
                      className="px-2 py-0.5 rounded-lg hover:bg-[#3a3b3c]/70 hover:text-white transition-colors cursor-pointer group"
                      title={isBn ? 'ফ্রেন্ড তালিকা দেখুন' : 'View Friends'}
                    >
                      <strong className="font-bold text-white group-hover:text-[#4599FF] transition-colors">
                        {friendsCount.toLocaleString()}
                      </strong>{' '}
                      <span className="group-hover:underline">
                        {friendsCount === 1 ? 'friend' : 'friends'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Bio Section */}
          <div className="mt-3 max-w-2xl">
            <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-line">
              {entityBio}
            </p>
          </div>

          {/* ================================================================= */}
          {/* PRIMARY ACTION ROW: Follow / Add Friend + Message + Call + More   */}
          {/* ================================================================= */}
          <div className="mt-4 flex items-center gap-2 flex-wrap">
            {isPageMode ? (
              <>
                {/* Page Follow Button */}
                <button
                  type="button"
                  onClick={handleToggleFollow}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                    isFollowing
                      ? 'bg-[#3a3b3c] hover:bg-slate-600 text-white'
                      : 'bg-[#1877F2] hover:bg-blue-600 text-white'
                  }`}
                >
                  <Rss className="w-4 h-4" />
                  <span>{isFollowing ? 'Following' : 'Follow'}</span>
                </button>

                {/* Page Message Button */}
                <button
                  type="button"
                  onClick={handleDirectMessage}
                  className="px-4 py-2 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <MessengerBoltIcon className="w-4 h-4 text-[#0084FF]" />
                  <span>Message</span>
                </button>

                {isPageOwner && (
                  <button
                    type="button"
                    onClick={() => setShowEditPageModal(true)}
                    className="px-4 py-2 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Edit className="w-4 h-4" />
                    <span>Edit page</span>
                  </button>
                )}
              </>
            ) : isMe ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowEditProfileModal(true)}
                  className="px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Edit className="w-4 h-4" />
                  <span>Edit profile</span>
                </button>

                <button
                  type="button"
                  onClick={handleDirectMessage}
                  className="px-4 py-2 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <MessengerBoltIcon className="w-4 h-4 text-[#0084FF]" />
                  <span>Message</span>
                </button>

                {onOpenStarsModal && (
                  <button
                    type="button"
                    onClick={onOpenStarsModal}
                    className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FacebookStarIcon className="w-4 h-4" />
                    <span>
                      {(currentUser.starsReceived || 0) + (currentUser.starsBalance || 0)} Stars
                      {(currentUser.juktoraCoins || 0) > 0
                        ? ` · 🪙 ${currentUser.juktoraCoins}`
                        : ''}
                    </span>
                  </button>
                )}
              </>
            ) : (
              <>
                {/* 1. Add Friend / Request / Friends Dropdown Button */}
                {isFriend ? (
                  <div ref={friendsMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setShowFriendsActionMenu((prev) => !prev)}
                      className="px-4 py-2 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4 text-emerald-400" />
                      <span>Friends</span>
                    </button>
                    {showFriendsActionMenu && (
                      <div className="absolute left-0 top-full mt-1.5 w-52 bg-[#242526] border border-slate-700 rounded-xl shadow-2xl p-1.5 z-50 space-y-0.5">
                        {(() => {
                          const prefs = db.getUserSettings();
                          const isFav = prefs.closeFriendIds.includes(profileUser.id);
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                const nextFavs = isFav
                                  ? prefs.closeFriendIds.filter((id) => id !== profileUser.id)
                                  : [...prefs.closeFriendIds, profileUser.id];
                                db.updateUserSettings({ closeFriendIds: nextFavs });
                                setShowFriendsActionMenu(false);
                                triggerToast(
                                  isFav
                                    ? `Removed ${profileUser.name} from Favorites`
                                    : `Added ${profileUser.name} to Favorites`
                                );
                              }}
                              className="w-full px-3 py-2 rounded-lg hover:bg-[#3a3b3c] text-left text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
                            >
                              <Sparkles className={`w-4 h-4 ${isFav ? 'text-amber-400' : 'text-slate-400'}`} />
                              <span>{isFav ? 'Remove from Favorites' : 'Favorites'}</span>
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => {
                            handleToggleFollow();
                            setShowFriendsActionMenu(false);
                          }}
                          className="w-full px-3 py-2 rounded-lg hover:bg-[#3a3b3c] text-left text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
                        >
                          <Rss className="w-4 h-4 text-[#1877F2]" />
                          <span>{isFollowing ? 'Unfollow' : 'Follow'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowFriendsActionMenu(false);
                            setShowUnfriendHeaderConfirm(true);
                          }}
                          className="w-full px-3 py-2 rounded-lg hover:bg-rose-950/60 text-left text-xs font-semibold text-rose-400 flex items-center gap-2 cursor-pointer"
                        >
                          <UserMinus className="w-4 h-4" />
                          <span>Unfriend</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : isPendingIncoming ? (
                  <button
                    type="button"
                    onClick={() => {
                      db.acceptFriendRequest(profileUser.id);
                      triggerToast(`You are now friends with ${profileUser.name}`);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>Confirm request</span>
                  </button>
                ) : isPendingOutgoing ? (
                  <button
                    type="button"
                    onClick={() => {
                      db.cancelFriendRequest(profileUser.id);
                      triggerToast('Friend request cancelled');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <UserMinus className="w-4 h-4" />
                    <span>Cancel request</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      db.sendFriendRequest(profileUser.id);
                      triggerToast(`Friend request sent to ${profileUser.name}`);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>Add friend</span>
                  </button>
                )}

                {/* 2. Message Button */}
                <button
                  type="button"
                  onClick={handleDirectMessage}
                  className="px-4 py-2 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <MessengerBoltIcon className="w-4 h-4 text-[#0084FF]" />
                  <span>Message</span>
                </button>
              </>
            )}

            {/* 3. Action Bar "More" Button */}
            <div ref={actionMoreRef} className="relative">
              <button
                type="button"
                onClick={() => setShowActionMoreMenu(!showActionMoreMenu)}
                className="px-3.5 py-2 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
                <span>More</span>
              </button>

              {showActionMoreMenu && (
                <div
                  onClick={() => setShowActionMoreMenu(false)}
                  className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-3 sm:p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm bg-[#242526] rounded-2xl shadow-2xl border border-slate-700 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between px-2 pb-2 mb-1 border-b border-slate-800">
                      <span className="font-extrabold text-sm text-white">More Actions</span>
                      <button
                        type="button"
                        onClick={() => setShowActionMoreMenu(false)}
                        className="p-1 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {isMe && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setShowActionMoreMenu(false);
                            setShowVerifiedModal(true);
                          }}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-white text-left cursor-pointer"
                        >
                          <BadgeCheck className="w-4 h-4 text-[#1877F2]" />
                          <span>Get Verified badge</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowActionMoreMenu(false);
                            setShowMonetizeModal(true);
                          }}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-white text-left cursor-pointer"
                        >
                          <DollarSign className="w-4 h-4 text-emerald-400" />
                          <span>Monetize profile</span>
                        </button>
                      </>
                    )}

                    {isPageOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowActionMoreMenu(false);
                          setShowMonetizeModal(true);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-white text-left cursor-pointer"
                      >
                        <DollarSign className="w-4 h-4 text-emerald-400" />
                        <span>Monetize page</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowActionMoreMenu(false);
                        setShowInviteModal(true);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-white text-left cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4 text-[#1877F2]" />
                      <span>Invite friends</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowActionMoreMenu(false);
                        setShowShareModal(true);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-white text-left cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 text-slate-300" />
                      <span>Share {isPageMode ? 'page' : 'profile'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-white text-left cursor-pointer"
                    >
                      <Link2 className="w-4 h-4 text-emerald-400" />
                      <span>Copy link</span>
                    </button>

                    {!isMe && !isPageMode && (
                      <button
                        type="button"
                        onClick={() => {
                          handleToggleFollow();
                          setShowActionMoreMenu(false);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-white text-left cursor-pointer"
                      >
                        <Rss className="w-4 h-4 text-[#1877F2]" />
                        <span>{isFollowing ? 'Unfollow' : 'Follow'}</span>
                      </button>
                    )}

                    {!isMe && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setShowActionMoreMenu(false);
                            setShowReportModal(true);
                          }}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-amber-400 text-left cursor-pointer"
                        >
                          <Flag className="w-4 h-4" />
                          <span>{isPageMode ? 'Report page' : 'Report profile'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowActionMoreMenu(false);
                            setShowBlockModal(true);
                          }}
                          className="w-full px-3 py-2.5 rounded-xl hover:bg-[#3a3b3c] flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-rose-400 text-left cursor-pointer"
                        >
                          <Ban className="w-4 h-4" />
                          <span>{isBlocked ? 'Unblock' : 'Block'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ================================================================= */}
          {/* DETAILS SECTION (Below Action Row, Above Content Tabs)            */}
          {/* ================================================================= */}
          <div className="mt-4 pt-3.5 pb-3.5 border-t border-slate-800/80">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-sm font-extrabold text-white tracking-tight">Details</h2>
              {canManageEntity && (
                <button
                  type="button"
                  onClick={() =>
                    isPageMode ? setShowEditPageModal(true) : setShowEditProfileModal(true)
                  }
                  className="text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer"
                >
                  Edit details
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs sm:text-sm text-slate-300">
              <div className="flex items-center gap-2.5">
                <Flag className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  {isPageMode ? (
                    <>
                      Page · <strong className="text-white">{pageEntity?.category}</strong>
                    </>
                  ) : (
                    <>
                      Profile ·{' '}
                      <strong className="text-white">
                        {profileUser.isMonetized ? 'Digital Creator' : 'Personal Account'}
                      </strong>
                    </>
                  )}
                </span>
              </div>

              {!isPageMode && profileUser.workplace && (
                <div className="flex items-center gap-2.5">
                  <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Works at <strong className="text-white">{profileUser.workplace}</strong>
                  </span>
                </div>
              )}

              {!isPageMode && profileUser.education && (
                <div className="flex items-center gap-2.5">
                  <GraduationCap className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Studied at <strong className="text-white">{profileUser.education}</strong>
                  </span>
                </div>
              )}

              {(isPageMode ? pageEntity?.location : profileUser.location) && (
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    {isPageMode ? 'Located in ' : 'Lives in '}
                    <strong className="text-white">
                      {isPageMode ? pageEntity?.location : profileUser.location}
                    </strong>
                  </span>
                </div>
              )}

              {!isPageMode && profileUser.hometown && (
                <div className="flex items-center gap-2.5">
                  <Home className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    From <strong className="text-white">{profileUser.hometown}</strong>
                  </span>
                </div>
              )}

              {!isPageMode && profileUser.relationshipStatus && (
                <div className="flex items-center gap-2.5">
                  <Heart className="w-4 h-4 text-slate-400 shrink-0" />
                  <strong className="text-white">{profileUser.relationshipStatus}</strong>
                </div>
              )}

              {(isPageMode ? pageEntity?.website : profileUser.website) && (
                <div className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-slate-400 shrink-0" />
                  <a
                    href={isPageMode ? pageEntity?.website : profileUser.website}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#1877F2] hover:underline truncate"
                  >
                    {isPageMode ? pageEntity?.website : profileUser.website}
                  </a>
                </div>
              )}

              {!isPageMode && (
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Joined {profileUser.joinedDate}</span>
                </div>
              )}
            </div>
          </div>

          {/* ================================================================= */}
          {/* 7 CONTENT SUB-TABS (Below Details):                               */}
          {/* All Posts | Photos | Small Video | Long Video | Events | Mentions | Tags */}
          {/* ================================================================= */}
          <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-800 pt-1 no-scrollbar">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#1877F2] text-[#1877F2]'
                      : 'border-transparent text-slate-300 hover:text-white hover:bg-[#3a3b3c]/40 rounded-t-lg'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && tab.count > 0 && (
                    <span className="ml-1.5 text-xs opacity-75">({tab.count})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ================================================================= */}
        {/* TAB CONTENT AREA                                                  */}
        {/* ================================================================= */}
        <div className="p-3 sm:p-6">
          {/* 1. ALL POSTS TAB */}
          {activeTab === 'all_posts' && (
            <div className="max-w-2xl mx-auto space-y-4">
              {/* Inline Single-Line Premium Post Composer for Own Profile or Page Owner */}
              {canManageEntity && (
                <form
                  onSubmit={handlePublishEntityPost}
                  className="bg-gradient-to-b from-[#27292c] to-[#242526] rounded-2xl border border-[#3E4042]/90 shadow-[0_6px_20px_rgba(0,0,0,0.28)] px-3 py-2.5 sm:px-3.5 sm:py-3 space-y-2.5"
                >
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap">
                    <img
                      src={entityAvatar}
                      alt={entityName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover shrink-0 ring-2 ring-[#1877F2]/35"
                    />

                    <div className="flex-1 min-w-0 flex items-center bg-[#3A3B3C]/90 hover:bg-[#444648] focus-within:bg-[#3A3B3C] focus-within:ring-1 focus-within:ring-[#1877F2]/70 rounded-full pl-3.5 pr-1.5 h-10 transition-all">
                      <input
                        type="text"
                        value={composerText}
                        onChange={(e) => setComposerText(e.target.value)}
                        placeholder={
                          isBn
                            ? `${entityName.split(' ')[0]}, আপনার মনে কী চলছে?`
                            : `What's on your mind, ${entityName.split(' ')[0]}?`
                        }
                        className="w-full min-w-0 bg-transparent text-[13px] sm:text-[14px] text-[#E4E6EB] placeholder-[#B0B3B8] outline-hidden"
                      />

                      <div className="flex items-center gap-0.5 shrink-0 ml-1">
                        <button
                          type="button"
                          onClick={() => composerFileInputRef.current?.click()}
                          disabled={composerUploading}
                          title={isBn ? 'ছবি / ভিডিও যোগ করুন' : 'Photo / Video'}
                          className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-emerald-400 transition-colors cursor-pointer shrink-0"
                        >
                          <ImageIcon className="w-4 h-4" />
                        </button>

                        {!isPageMode && (
                          <button
                            type="button"
                            onClick={() => setProfileVideoUploadType('video_long')}
                            title={isBn ? 'রিলস বা ভিডিও আপলোড' : 'Upload Reel / Video'}
                            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#4599FF] transition-colors cursor-pointer shrink-0"
                          >
                            <Clapperboard className="w-4 h-4" />
                          </button>
                        )}

                        {onOpenLiveBroadcast && !isPageMode && (
                          <button
                            type="button"
                            onClick={onOpenLiveBroadcast}
                            title={isBn ? 'লাইভ ভিডিও' : 'Live Video'}
                            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-rose-500 transition-colors cursor-pointer shrink-0"
                          >
                            <Video className="w-4 h-4" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('events');
                            setShowCreateEventModal(true);
                          }}
                          title={isBn ? 'ইভেন্ট তৈরি করুন' : 'Life Event'}
                          className="hidden xs:flex sm:flex w-8 h-8 rounded-full hover:bg-white/10 items-center justify-center text-amber-400 transition-colors cursor-pointer shrink-0"
                        >
                          <Calendar className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={composerUploading || (!composerText.trim() && !composerMediaUrl.trim())}
                      className="h-10 px-3.5 sm:px-4 rounded-full bg-gradient-to-r from-[#1877F2] to-[#2884FF] hover:brightness-110 disabled:opacity-40 text-white text-xs sm:text-[13px] font-bold shadow-sm transition-all shrink-0 cursor-pointer"
                    >
                      {composerUploading ? '...' : isBn ? 'পোস্ট' : 'Post'}
                    </button>
                  </div>

                  <input
                    ref={composerFileInputRef}
                    type="file"
                    accept="image/*,video/*"
                    onChange={handleComposerDeviceFileUpload}
                    className="hidden"
                  />

                  {(showMediaInput || composerMediaUrl) && (
                    <div className="p-3 bg-[#18191a] rounded-xl border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => composerFileInputRef.current?.click()}
                            disabled={composerUploading}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white flex items-center gap-1.5 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {composerUploading ? 'Uploading media...' : 'Change Photo / Video'}
                            </span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setComposerMediaUrl('');
                            setShowMediaInput(false);
                          }}
                          className="text-xs text-slate-400 hover:text-white cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>

                      {composerMediaType === 'video' && (
                        <input
                          type="text"
                          value={composerVideoTitle}
                          onChange={(e) => setComposerVideoTitle(e.target.value)}
                          placeholder={isBn ? 'ভিডিওর টাইটেল লিখুন...' : 'Video title (shown on your profile & Watch)...'}
                          className="w-full bg-[#242526] border border-slate-700 focus:border-[#1877F2] rounded-xl px-3 py-2 text-xs font-semibold text-white outline-hidden"
                        />
                      )}

                      {composerMediaUrl && composerMediaType === 'video' && (
                        <video
                          src={composerMediaUrl}
                          controls
                          playsInline
                          className="w-full max-h-56 rounded-xl bg-black object-contain"
                        />
                      )}
                      {composerMediaUrl && composerMediaType === 'image' && (
                        <img
                          src={composerMediaUrl}
                          alt="Preview"
                          referrerPolicy="no-referrer"
                          className="w-full max-h-56 rounded-xl object-cover"
                        />
                      )}
                    </div>
                  )}
                </form>
              )}

              {isViewerLockedOut ? (
                <div className="bg-[#242526] p-8 rounded-2xl text-center border border-slate-800 space-y-2">
                  <div className="w-12 h-12 rounded-full bg-[#1877F2]/20 text-[#4599FF] flex items-center justify-center mx-auto">
                    <Lock className="w-6 h-6" />
                  </div>
                  <p className="font-bold text-base text-white">
                    {profileUser.name} locked their profile
                  </p>
                  <p className="text-xs text-slate-400">
                    Only friends can see what they share on their profile.
                  </p>
                </div>
              ) : entityPosts.length > 0 ? (
                entityPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUser={currentUser}
                    allUsers={allUsers}
                    allGroups={allGroups}
                    onViewProfile={onViewProfile}
                    onViewPage={onViewPage}
                    onViewGroup={onViewGroup}
                  />
                ))
              ) : (
                <div className="bg-[#242526] p-10 rounded-2xl text-center border border-slate-800">
                  <p className="font-bold text-white">No posts yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {inProfileQuery
                      ? `No posts matched "${inProfileQuery}".`
                      : `Posts published by ${entityName} will appear here.`}
                  </p>
                </div>
              )}

              {showUnfriendHeaderConfirm && (
                <div
                  onClick={() => setShowUnfriendHeaderConfirm(false)}
                  className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm bg-[#242526] border border-slate-700 rounded-2xl p-5 space-y-4 shadow-2xl"
                  >
                    <h3 className="text-base font-extrabold text-white">
                      Unfriend {profileUser.name}?
                    </h3>
                    <p className="text-xs text-slate-300">
                      Are you sure you want to remove {profileUser.name} as your friend?
                    </p>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowUnfriendHeaderConfirm(false)}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          db.removeFriend(profileUser.id);
                          setShowUnfriendHeaderConfirm(false);
                          triggerToast(`Removed ${profileUser.name} from friends`);
                        }}
                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. PHOTOS TAB */}
          {activeTab === 'photos' && (
            <div className="bg-[#242526] rounded-2xl border border-slate-800 p-4 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-base text-white">Photos ({allPhotos.length})</h3>
              </div>

              {allPhotos.length === 0 ? (
                <div className="py-10 text-center text-slate-400">
                  <ImageIcon className="w-10 h-10 text-slate-500 mx-auto mb-2" />
                  <p className="font-semibold text-white">No photos uploaded yet</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {allPhotos.map((photoUrl, idx) => (
                    <button
                      key={`${photoUrl}_${idx}`}
                      type="button"
                      onClick={() => setLightboxPhoto(photoUrl)}
                      className="aspect-square rounded-xl overflow-hidden bg-slate-900 group cursor-pointer border border-slate-800"
                    >
                      <img
                        src={photoUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. SMALL VIDEO TAB (< 5 min / Reels) */}
          {activeTab === 'small_video' && (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="bg-[#242526] rounded-2xl border border-slate-800 p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Clapperboard className="w-5 h-5 text-rose-500" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-white">
                      Juktora Small Videos &amp; Reels
                    </h3>
                    <p className="text-xs text-slate-400">
                      Permanent Reels and short vertical clips
                    </p>
                  </div>
                </div>
                {canManageEntity && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isPageMode) {
                        setProfileVideoUploadType('small_video');
                      } else {
                        setActiveTab('all_posts');
                        setShowMediaInput(true);
                        setComposerMediaType('video');
                        composerFileInputRef.current?.click();
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isBn ? 'স্মল ভিডিও আপলোড' : 'Upload Small Video'}</span>
                  </button>
                )}
              </div>

              {smallVideos.length === 0 ? (
                <div className="bg-[#242526] p-10 rounded-2xl text-center border border-slate-800">
                  <Clapperboard className="w-10 h-10 text-slate-500 mx-auto mb-2" />
                  <p className="font-bold text-white">No small videos yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Short clips and reels shared by {entityName} will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {smallVideos.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      currentUser={currentUser}
                      allUsers={allUsers}
                      allGroups={allGroups}
                      onViewProfile={onViewProfile}
                      onViewPage={onViewPage}
                      onViewGroup={onViewGroup}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. LONG VIDEO TAB (>= 5 min) */}
          {activeTab === 'long_video' && (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="bg-[#242526] rounded-2xl border border-slate-800 p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Tv className="w-5 h-5 text-[#1877F2]" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-white">
                      Watch &amp; Live Videos
                    </h3>
                    <p className="text-xs text-slate-400">
                      Permanent Watch uploads and Live broadcasts
                    </p>
                  </div>
                </div>
                {canManageEntity && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isPageMode) {
                        setProfileVideoUploadType('video_long');
                      } else {
                        setActiveTab('all_posts');
                        setShowMediaInput(true);
                        setComposerMediaType('video');
                        composerFileInputRef.current?.click();
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isBn ? 'ভিডিও আপলোড' : 'Upload Video'}</span>
                  </button>
                )}
              </div>

              {longVideos.length === 0 ? (
                <div className="bg-[#242526] p-10 rounded-2xl text-center border border-slate-800">
                  <Tv className="w-10 h-10 text-slate-500 mx-auto mb-2" />
                  <p className="font-bold text-white">No long videos yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Long-form videos published by {entityName} will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {longVideos.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      currentUser={currentUser}
                      allUsers={allUsers}
                      allGroups={allGroups}
                      onViewProfile={onViewProfile}
                      onViewPage={onViewPage}
                      onViewGroup={onViewGroup}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. EVENTS TAB */}
          {activeTab === 'events' && (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="bg-[#242526] rounded-2xl border border-slate-800 p-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-5 h-5 text-rose-500" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-white">Events</h3>
                    <p className="text-xs text-slate-400">
                      Upcoming and past events hosted by {entityName}
                    </p>
                  </div>
                </div>

                {canManageEntity && (
                  <button
                    type="button"
                    onClick={() => setShowCreateEventModal(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Event</span>
                  </button>
                )}
              </div>

              {allEvents.length === 0 ? (
                <div className="bg-[#242526] p-10 rounded-2xl text-center border border-slate-800">
                  <Calendar className="w-10 h-10 text-slate-500 mx-auto mb-2" />
                  <p className="font-bold text-white">No events scheduled yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Events hosted by {entityName} will be listed here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {allEvents.map((ev) => {
                    const isEvBoosted =
                      Boolean(ev.isBoosted) &&
                      ev.boostStatus !== 'paused' &&
                      ev.boostStatus !== 'rejected';
                    return (
                      <div
                        key={ev.id}
                        className={`bg-[#242526] rounded-2xl border overflow-hidden flex flex-col justify-between ${
                          isEvBoosted ? 'border-amber-500/60' : 'border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="relative h-36 bg-slate-900">
                            <img
                              src={ev.coverUrl}
                              alt={ev.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            {isEvBoosted && (
                              <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-extrabold flex items-center gap-1 shadow-md">
                                <Sparkles className="w-3 h-3" />
                                <span>Sponsored · Boosted</span>
                              </div>
                            )}
                          </div>
                          <div className="p-4">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-rose-400">
                                {ev.date} · {ev.time}
                              </p>
                              {isEvBoosted && ev.boostReach ? (
                                <span className="text-[10px] font-bold text-amber-400">
                                  {ev.boostReach.toLocaleString()} reach
                                </span>
                              ) : null}
                            </div>
                            <h4 className="font-bold text-sm sm:text-base text-white mt-0.5">
                              {ev.title}
                            </h4>
                            <p className="text-xs text-slate-400 mt-1">{ev.location}</p>
                            <p className="text-xs text-slate-300 mt-2 line-clamp-2">
                              {ev.description}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-2">
                              {ev.goingCount} going · {ev.interestedCount} interested
                            </p>
                          </div>
                        </div>

                        <div className="p-3 pt-0 flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              db.setEventStatus(ev.id, ev.userStatus === 'going' ? null : 'going')
                            }
                            className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              ev.userStatus === 'going'
                                ? 'bg-[#1877F2] text-white'
                                : 'bg-[#3a3b3c] text-slate-200 hover:bg-slate-600'
                            }`}
                          >
                            {ev.userStatus === 'going' ? 'Going ✓' : 'Going'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              db.setEventStatus(
                                ev.id,
                                ev.userStatus === 'interested' ? null : 'interested'
                              )
                            }
                            className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              ev.userStatus === 'interested'
                                ? 'bg-[#1877F2]/25 text-[#1877F2]'
                                : 'bg-[#3a3b3c] text-slate-200 hover:bg-slate-600'
                            }`}
                          >
                            {ev.userStatus === 'interested' ? 'Interested ✓' : 'Interested'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setBoostTargetEvent(ev)}
                            className="py-1.5 px-3 rounded-lg text-xs font-extrabold bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Rocket className="w-3.5 h-3.5" />
                            <span>Boost Event</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 6. MENTIONS TAB */}
          {activeTab === 'mentions' && (
            <div className="max-w-2xl mx-auto space-y-4">
              <div className="bg-[#242526] rounded-2xl border border-slate-800 p-4 flex items-center gap-2.5">
                <AtSign className="w-5 h-5 text-[#1877F2]" />
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-white">Mentions</h3>
                  <p className="text-xs text-slate-400">
                    Public posts and comments mentioning @{entityUsername} or {entityName}
                  </p>
                </div>
              </div>

              {mentionPosts.length === 0 ? (
                <div className="bg-[#242526] p-10 rounded-2xl text-center border border-slate-800">
                  <AtSign className="w-10 h-10 text-slate-500 mx-auto mb-2" />
                  <p className="font-bold text-white">No mentions yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    When someone mentions @{entityUsername} in a post or comment, it will show up here.
                  </p>
                </div>
              ) : (
                mentionPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUser={currentUser}
                    allUsers={allUsers}
                    allGroups={allGroups}
                    onViewProfile={onViewProfile}
                    onViewPage={onViewPage}
                    onViewGroup={onViewGroup}
                  />
                ))
              )}
            </div>
          )}

          {/* 7. TAGS TAB */}
          {activeTab === 'tags' && (
            <div className="max-w-2xl mx-auto space-y-4">
              <div className="bg-[#242526] rounded-2xl border border-slate-800 p-4 flex items-center gap-2.5">
                <Tag className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-white">Tagged Posts</h3>
                  <p className="text-xs text-slate-400">
                    Posts, photos, and videos {entityName} is tagged in
                  </p>
                </div>
              </div>

              {taggedPosts.length === 0 ? (
                <div className="bg-[#242526] p-10 rounded-2xl text-center border border-slate-800">
                  <Tag className="w-10 h-10 text-slate-500 mx-auto mb-2" />
                  <p className="font-bold text-white">No tagged posts yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Posts where {entityName} is tagged with friends will appear here.
                  </p>
                </div>
              ) : (
                taggedPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    currentUser={currentUser}
                    allUsers={allUsers}
                    allGroups={allGroups}
                    onViewProfile={onViewProfile}
                    onViewPage={onViewPage}
                    onViewGroup={onViewGroup}
                  />
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* FACEBOOK-STYLE SHARE PROFILE / PAGE SHEET                           */}
      {/* =================================================================== */}
      {showShareModal && (
        <div
          onClick={() => setShowShareModal(false)}
          className="fixed inset-0 z-70 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#242526] rounded-t-2xl sm:rounded-2xl border border-slate-700/90 w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            {/* Modal Header */}
            <div className="relative flex items-center justify-center px-5 py-3.5 border-b border-slate-800 shrink-0">
              <h3 className="font-bold text-base sm:text-lg text-white">Share</h3>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                aria-label="Close share sheet"
                className="absolute right-4 w-8 h-8 rounded-full bg-[#3a3b3c] hover:bg-slate-600 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto divide-y divide-slate-800">
              {/* 1. Share to Feed Composer Box */}
              <form onSubmit={handleShareToFeed} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={currentUser.avatar}
                      alt={currentUser.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-700"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-white truncate">{currentUser.name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSharePrivacy((prev) =>
                              prev === 'public' ? 'friends' : prev === 'friends' ? 'only_me' : 'public'
                            )
                          }
                          className="px-2 py-0.5 rounded-md bg-[#3a3b3c] hover:bg-slate-600 text-[11px] font-semibold text-slate-200 flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          {sharePrivacy === 'public' ? (
                            <>
                              <Globe className="w-3 h-3" />
                              <span>Feed · Public</span>
                            </>
                          ) : sharePrivacy === 'friends' ? (
                            <>
                              <Users className="w-3 h-3" />
                              <span>Feed · Friends</span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" />
                              <span>Feed · Only me</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={shareCaption}
                  onChange={(e) => setShareCaption(e.target.value)}
                  placeholder={`Say something about ${entityName}...`}
                  className="w-full bg-transparent text-sm text-white placeholder-slate-400 outline-hidden resize-none"
                />

                {/* Attached Profile / Page Preview Card */}
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#18191a] border border-slate-800">
                  <img
                    src={entityAvatar}
                    alt={entityName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover shrink-0 border border-slate-700"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <p className="font-bold text-sm text-white truncate">{entityName}</p>
                      {!isPageMode && profileUser.isVerified && (
                        <VerifiedBadge type={profileUser.verifiedBadgeType || 'blue'} size="sm" />
                      )}
                      {isPageMode && <BadgeCheck className="w-3.5 h-3.5 text-[#1877F2] shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-400 truncate">
                      {isPageMode
                        ? `Page · ${pageEntity?.category} · ${followersCount} followers`
                        : `@${entityUsername} · ${followersCount} followers`}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg bg-[#1877F2] hover:bg-blue-600 text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                  >
                    Share now
                  </button>
                </div>
              </form>

              {/* 2. Send in Messenger Section */}
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs sm:text-sm font-bold text-slate-200">Send in Messenger</p>
                  {invitableMembers.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setShowShareMessengerPanel((prev) => !prev)}
                      className="text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer"
                    >
                      {showShareMessengerPanel ? 'Hide search' : 'Search people'}
                    </button>
                  )}
                </div>

                {showShareMessengerPanel && invitableMembers.length > 0 && (
                  <div className="flex items-center gap-2 bg-[#3a3b3c] rounded-full px-3.5 py-1.5">
                    <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={messengerSearchQuery}
                      onChange={(e) => setMessengerSearchQuery(e.target.value)}
                      placeholder="Search people on Juktora..."
                      className="w-full bg-transparent text-xs text-white placeholder-slate-400 outline-hidden"
                    />
                    {messengerSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setMessengerSearchQuery('')}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {invitableMembers.length === 0 ? (
                  <div className="flex items-center justify-between gap-3 py-1.5 px-3 rounded-xl bg-[#18191a] border border-slate-800">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FbShareMessengerIcon className="w-9 h-9 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white">Share in Messenger</p>
                        <p className="text-[11px] text-slate-400 truncate">
                          Copy link and open Messenger chats
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(shareUrl).catch(() => {});
                        setShowShareModal(false);
                        if (onOpenMessenger) {
                          onOpenMessenger();
                          onClose();
                        } else {
                          triggerToast('Link copied — ready to paste in Messenger');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#3a3b3c] hover:bg-slate-600 text-xs font-bold text-white shrink-0 cursor-pointer transition-colors"
                    >
                      Open
                    </button>
                  </div>
                ) : showShareMessengerPanel ? (
                  <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                    {invitableMembers
                      .filter(
                        (m) =>
                          !messengerSearchQuery.trim() ||
                          m.name.toLowerCase().includes(messengerSearchQuery.toLowerCase()) ||
                          m.username.toLowerCase().includes(messengerSearchQuery.toLowerCase())
                      )
                      .map((m) => {
                        const isSent = sentMessengerIds.includes(m.id);
                        return (
                          <div
                            key={m.id}
                            className="flex items-center justify-between py-1.5 px-2 rounded-xl hover:bg-[#3a3b3c]/50"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={m.avatar}
                                alt={m.name}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-white truncate">{m.name}</p>
                                <p className="text-[11px] text-slate-400 truncate">@{m.username}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleShareToFriend(m.id)}
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                                isSent
                                  ? 'bg-[#1877F2]/20 text-[#1877F2]'
                                  : 'bg-[#3a3b3c] hover:bg-slate-600 text-white'
                              }`}
                            >
                              {isSent ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Sent</span>
                                </>
                              ) : (
                                <>
                                  <Send className="w-3 h-3" />
                                  <span>Send</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  <div className="flex items-start gap-3 overflow-x-auto pb-1">
                    {invitableMembers.slice(0, 10).map((m) => {
                      const isSent = sentMessengerIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleShareToFriend(m.id)}
                          className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                        >
                          <div className="relative">
                            <img
                              src={m.avatar}
                              alt={m.name}
                              referrerPolicy="no-referrer"
                              className={`w-12 h-12 rounded-full object-cover border-2 transition-transform group-hover:scale-105 ${
                                isSent ? 'border-[#1877F2]' : 'border-slate-700'
                              }`}
                            />
                            <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#242526] p-0.5 flex items-center justify-center">
                              {isSent ? (
                                <span className="w-full h-full rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                                  <Check className="w-2.5 h-2.5" />
                                </span>
                              ) : (
                                <FbShareMessengerIcon className="w-full h-full" />
                              )}
                            </span>
                          </div>
                          <span className="text-[11px] font-medium text-slate-200 text-center leading-tight line-clamp-2 w-full">
                            {isSent ? 'Sent' : m.name.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Optional Inline Group Picker when "Group" icon is clicked */}
              {showShareGroupPanel && (
                <div className="p-4 bg-[#18191a] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-white">Share to a group</p>
                    <button
                      type="button"
                      onClick={() => setShowShareGroupPanel(false)}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  {allGroups.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No groups available yet. Create or join a group from the Groups tab first.
                    </p>
                  ) : (
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedShareGroupId || allGroups[0]?.id || ''}
                        onChange={(e) => setSelectedShareGroupId(e.target.value)}
                        className="flex-1 bg-[#242526] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                      >
                        {allGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleShareToGroup}
                        className="px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                      >
                        Post to group
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 3. Facebook "Share to" App & Channel Bar (Messenger, WhatsApp, Story, Copy Link, Group, Telegram, X, SMS, Email, More) */}
              <div className="p-4 space-y-3">
                <p className="text-xs sm:text-sm font-bold text-slate-200">Share to</p>

                <div className="flex items-start gap-3 overflow-x-auto pb-1.5">
                  {/* Messenger */}
                  <button
                    type="button"
                    onClick={() => {
                      if (invitableMembers.length > 0) {
                        setShowShareMessengerPanel((prev) => !prev);
                      } else if (onOpenMessenger) {
                        navigator.clipboard?.writeText(shareUrl).catch(() => {});
                        setShowShareModal(false);
                        onOpenMessenger();
                        onClose();
                      } else {
                        handleCopyShareLinkInline();
                      }
                    }}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full flex items-center justify-center transition-transform group-hover:scale-105">
                      <FbShareMessengerIcon className="w-12 h-12" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      Messenger
                    </span>
                  </button>

                  {/* WhatsApp */}
                  <a
                    href={`https://wa.me/?text=${encodedShareMessage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => triggerToast('Opening WhatsApp...')}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full flex items-center justify-center transition-transform group-hover:scale-105">
                      <WhatsAppBrandIcon className="w-12 h-12" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      WhatsApp
                    </span>
                  </a>

                  {/* Your Story */}
                  <button
                    type="button"
                    onClick={handleShareToStory}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-[#3a3b3c] group-hover:bg-slate-600 text-white flex items-center justify-center transition-all group-hover:scale-105">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      Your story
                    </span>
                  </button>

                  {/* Copy Link */}
                  <button
                    type="button"
                    onClick={handleCopyShareLinkInline}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center transition-all group-hover:scale-105 ${
                        linkCopiedBadge
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#3a3b3c] group-hover:bg-slate-600 text-white'
                      }`}
                    >
                      {linkCopiedBadge ? (
                        <Check className="w-5 h-5" />
                      ) : (
                        <Link2 className="w-5 h-5" />
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      {linkCopiedBadge ? 'Copied!' : 'Copy link'}
                    </span>
                  </button>

                  {/* Group */}
                  <button
                    type="button"
                    onClick={() => setShowShareGroupPanel((prev) => !prev)}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center transition-all group-hover:scale-105 ${
                        showShareGroupPanel
                          ? 'bg-[#1877F2] text-white'
                          : 'bg-[#3a3b3c] group-hover:bg-slate-600 text-white'
                      }`}
                    >
                      <Users className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      Group
                    </span>
                  </button>

                  {/* Facebook */}
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodedShareUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => triggerToast('Opening Facebook Share...')}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full flex items-center justify-center transition-transform group-hover:scale-105">
                      <FacebookBrandCircleIcon className="w-12 h-12" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      Facebook
                    </span>
                  </a>

                  {/* Telegram */}
                  <a
                    href={`https://t.me/share/url?url=${encodedShareUrl}&text=${encodedShareTitle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => triggerToast('Opening Telegram...')}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full flex items-center justify-center transition-transform group-hover:scale-105">
                      <TelegramBrandIcon className="w-12 h-12" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      Telegram
                    </span>
                  </a>

                  {/* X / Twitter */}
                  <a
                    href={`https://twitter.com/intent/tweet?url=${encodedShareUrl}&text=${encodedShareTitle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => triggerToast('Opening X...')}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full flex items-center justify-center transition-transform group-hover:scale-105">
                      <XTwitterBrandIcon className="w-12 h-12" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      X
                    </span>
                  </a>

                  {/* Messages / SMS */}
                  <a
                    href={`sms:?&body=${encodedShareMessage}`}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-emerald-600 group-hover:bg-emerald-500 text-white flex items-center justify-center transition-all group-hover:scale-105">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      Messages
                    </span>
                  </a>

                  {/* Email */}
                  <a
                    href={`mailto:?subject=${encodedShareTitle}&body=${encodedShareMessage}`}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-rose-600 group-hover:bg-rose-500 text-white flex items-center justify-center transition-all group-hover:scale-105">
                      <Mail className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      Email
                    </span>
                  </a>

                  {/* More Options (Web Share API) */}
                  <button
                    type="button"
                    onClick={handleNativeMoreShare}
                    className="flex flex-col items-center gap-1.5 w-16 shrink-0 group cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full bg-[#3a3b3c] group-hover:bg-slate-600 text-white flex items-center justify-center transition-all group-hover:scale-105">
                      <MoreHorizontal className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 text-center leading-tight">
                      More
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* REPORT PROFILE OR PAGE MODAL                                        */}
      {/* =================================================================== */}
      {showReportModal && (
        <div className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitReport}
            className="bg-[#242526] rounded-2xl border border-slate-700 w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-base text-white">
                  {isPageMode ? 'Report page' : 'Report profile'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="p-1.5 rounded-full hover:bg-[#3a3b3c] text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Please select a problem to report <strong>{entityName}</strong>:
            </p>

            <div className="space-y-2">
              {reportReasons.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                    selectedReportReason === reason
                      ? 'border-[#1877F2] bg-[#1877F2]/10'
                      : 'border-slate-800 bg-[#18191a] hover:bg-[#3a3b3c]/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="report_reason"
                    checked={selectedReportReason === reason}
                    onChange={() => setSelectedReportReason(reason)}
                    className="accent-[#1877F2]"
                  />
                  <span className="text-xs sm:text-sm text-white font-medium">{reason}</span>
                </label>
              ))}
            </div>

            <textarea
              rows={2}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Additional context (optional)..."
              className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs text-white placeholder-slate-400 outline-hidden resize-none"
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="px-4 py-2 rounded-xl bg-[#3a3b3c] text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* BLOCK CONFIRMATION MODAL                                            */}
      {/* =================================================================== */}
      {showBlockModal && (
        <div className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-[#242526] rounded-2xl border border-slate-700 w-full max-w-sm p-5 space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-white">
              {isBlocked ? `Unblock ${entityName}?` : `Block ${entityName}?`}
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isBlocked
                ? `${entityName} will be able to see your public posts and interact with you again.`
                : isPageMode
                ? `You will no longer see posts, events, or updates from ${entityName} on your feed.`
                : `${entityName} will no longer be able to see things you post on your timeline, tag you, invite you to events or groups, or message you.`}
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowBlockModal(false)}
                className="px-4 py-2 rounded-xl bg-[#3a3b3c] text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBlock}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                {isBlocked ? 'Unblock' : 'Block'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* INVITE FRIENDS MODAL                                                */}
      {/* =================================================================== */}
      {showInviteModal && (
        <div className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-[#242526] rounded-2xl border border-slate-700 w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="font-bold text-base text-white">Invite friends</h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="p-1.5 rounded-full hover:bg-[#3a3b3c] text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {invitableMembers.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <Users className="w-9 h-9 text-slate-500 mx-auto" />
                <p className="text-sm font-semibold text-white">No other members available yet</p>
                <p className="text-xs text-slate-400">
                  Copy the link below to invite friends from anywhere!
                </p>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="mt-2 px-4 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Copy Invite Link</span>
                </button>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-800">
                {invitableMembers.map((member) => {
                  const invited = invitedUserIds.includes(member.id);
                  return (
                    <div key={member.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={member.avatar}
                          alt={member.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{member.name}</p>
                          <p className="text-xs text-slate-400 truncate">
                            {member.location || `@${member.username}`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={invited}
                        onClick={() => handleInviteFriend(member.id)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          invited
                            ? 'bg-slate-800 text-emerald-400 cursor-default'
                            : 'bg-[#1877F2] hover:bg-blue-600 text-white'
                        }`}
                      >
                        {invited ? 'Invited ✓' : 'Invite'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* CREATE EVENT MODAL (FOR PROFILE OR PAGE)                            */}
      {/* =================================================================== */}
      {showCreateEventModal && (
        <div className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreateEntityEvent}
            className="bg-[#242526] rounded-2xl border border-slate-700 w-full max-w-md p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="font-bold text-base text-white">Create Event</h3>
              <button
                type="button"
                onClick={() => setShowCreateEventModal(false)}
                className="p-1.5 rounded-full hover:bg-[#3a3b3c] text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <input
                ref={eventCoverInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleEventCoverFileUpload}
              />
              {eventCoverPreview ? (
                <div className="relative h-32 rounded-xl overflow-hidden border border-slate-700">
                  <img
                    src={eventCoverPreview}
                    alt="Event cover"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => eventCoverInputRef.current?.click()}
                    className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Change Cover</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => eventCoverInputRef.current?.click()}
                  className="w-full py-3 rounded-xl border border-dashed border-slate-600 bg-[#3a3b3c]/60 text-xs font-bold text-slate-200 flex items-center justify-center gap-2 hover:border-[#1877F2] cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-[#4599FF]" />
                  <span>Upload Event Cover Photo</span>
                </button>
              )}
            </div>

            <input
              type="text"
              required
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="Event name"
              className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs sm:text-sm text-white placeholder-slate-400 outline-hidden"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs text-white outline-hidden"
              />
              <input
                type="time"
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs text-white outline-hidden"
              />
            </div>
            <input
              type="text"
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
              placeholder="Location or Online link"
              className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs sm:text-sm text-white placeholder-slate-400 outline-hidden"
            />
            <textarea
              rows={3}
              value={eventDesc}
              onChange={(e) => setEventDesc(e.target.value)}
              placeholder="Describe your event..."
              className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs sm:text-sm text-white placeholder-slate-400 outline-hidden resize-none"
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowCreateEventModal(false)}
                className="px-4 py-2 rounded-xl bg-[#3a3b3c] text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
              >
                Publish Event
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* EDIT PAGE MODAL (FOR PAGE OWNERS)                                   */}
      {/* =================================================================== */}
      {showEditPageModal && isPageMode && (
        <div className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSavePageDetails}
            className="bg-[#242526] rounded-2xl border border-slate-700 w-full max-w-md p-5 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="font-bold text-base text-white">Edit Page Details</h3>
              <button
                type="button"
                onClick={() => setShowEditPageModal(false)}
                className="p-1.5 rounded-full hover:bg-[#3a3b3c] text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Page Name</label>
              <input
                type="text"
                required
                value={editPageName}
                onChange={(e) => setEditPageName(e.target.value)}
                className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs text-white outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Category</label>
              <input
                type="text"
                value={editPageCategory}
                onChange={(e) => setEditPageCategory(e.target.value)}
                className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs text-white outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Bio / Description</label>
              <textarea
                rows={3}
                value={editPageBio}
                onChange={(e) => setEditPageBio(e.target.value)}
                className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs text-white outline-hidden resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Location</label>
              <input
                type="text"
                value={editPageLocation}
                onChange={(e) => setEditPageLocation(e.target.value)}
                className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs text-white outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Website</label>
              <input
                type="url"
                value={editPageWebsite}
                onChange={(e) => setEditPageWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full bg-[#3a3b3c] rounded-xl p-2.5 text-xs text-white outline-hidden"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowEditPageModal(false)}
                className="px-4 py-2 rounded-xl bg-[#3a3b3c] text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* FOLLOWING / FOLLOWERS / FRIENDS WINDOW MODAL                        */}
      {/* =================================================================== */}
      {connectionsModalTab && (
        <div
          onClick={() => {
            setConnectionsModalTab(null);
            setConfirmUnfriendUserId(null);
          }}
          className="fixed inset-0 z-75 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#242526] rounded-2xl w-full max-w-xl border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
          >
            {/* Window Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={entityAvatar}
                  alt={entityName}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover ring-1 ring-slate-700 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate flex items-center gap-1.5">
                    <span className="truncate">{entityName}</span>
                    {!isPageMode && profileUser.isVerified && (
                      <VerifiedBadge type={profileUser.verifiedBadgeType || 'blue'} size="sm" />
                    )}
                  </h3>
                  <p className="text-xs text-[#4599FF] font-semibold truncate">
                    @{entityUsername}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConnectionsModalTab(null);
                  setConfirmUnfriendUserId(null);
                }}
                className="w-8 h-8 rounded-full bg-[#3a3b3c] hover:bg-slate-600 text-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Switchable Tabs: Following | Followers | Friends */}
            <div className="px-3 sm:px-4 pt-2 border-b border-slate-800 flex items-center gap-1 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setConnectionsModalTab('following');
                  setConfirmUnfriendUserId(null);
                }}
                className={`flex-1 py-2.5 px-3 text-xs sm:text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  connectionsModalTab === 'following'
                    ? 'border-[#1877F2] text-[#4599FF]'
                    : 'border-transparent text-slate-400 hover:text-white hover:bg-[#3a3b3c]/40 rounded-t-lg'
                }`}
              >
                {isBn ? 'ফলোয়িং' : 'Following'} ({followingCount})
              </button>

              <button
                type="button"
                onClick={() => {
                  setConnectionsModalTab('followers');
                  setConfirmUnfriendUserId(null);
                }}
                className={`flex-1 py-2.5 px-3 text-xs sm:text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  connectionsModalTab === 'followers'
                    ? 'border-[#1877F2] text-[#4599FF]'
                    : 'border-transparent text-slate-400 hover:text-white hover:bg-[#3a3b3c]/40 rounded-t-lg'
                }`}
              >
                {isBn ? 'ফলোয়ার' : 'Followers'} ({followersCount})
              </button>

              {!isPageMode && (
                <button
                  type="button"
                  onClick={() => {
                    setConnectionsModalTab('friends');
                    setConfirmUnfriendUserId(null);
                  }}
                  className={`flex-1 py-2.5 px-3 text-xs sm:text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    connectionsModalTab === 'friends'
                      ? 'border-[#1877F2] text-[#4599FF]'
                      : 'border-transparent text-slate-400 hover:text-white hover:bg-[#3a3b3c]/40 rounded-t-lg'
                  }`}
                >
                  {isBn ? 'ফ্রেন্ডস' : 'Friends'} ({friendsCount})
                </button>
              )}
            </div>

            {/* Search Filter Input */}
            <div className="p-3 sm:px-4 border-b border-slate-800/80 bg-[#1c1d1e]">
              <div className="flex items-center gap-2.5 bg-[#3a3b3c] rounded-full px-3.5 py-2">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={connectionsSearch}
                  onChange={(e) => setConnectionsSearch(e.target.value)}
                  placeholder={
                    isBn
                      ? 'নাম, @username বা ডাকনাম দিয়ে খুঁজুন...'
                      : `Search ${connectionsModalTab} by name or @username...`
                  }
                  className="w-full bg-transparent border-none outline-hidden text-xs sm:text-sm text-white placeholder-slate-400"
                />
                {connectionsSearch && (
                  <button
                    type="button"
                    onClick={() => setConnectionsSearch('')}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable User / Page List */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
              {(() => {
                const rawUsers =
                  connectionsModalTab === 'following'
                    ? profileFollowingUsersList
                    : connectionsModalTab === 'followers'
                    ? profileFollowersList
                    : profileFriendsList;

                const qTrim = connectionsSearch.trim();
                const filteredUsers = qTrim
                  ? rawUsers.filter((u) => db.matchesUserQuery(u, qTrim))
                  : rawUsers;

                const filteredFollowedPages =
                  connectionsModalTab === 'following'
                    ? profileFollowedPagesList.filter((pg) =>
                        !qTrim
                          ? true
                          : pg.name.toLowerCase().includes(qTrim.toLowerCase()) ||
                            pg.category.toLowerCase().includes(qTrim.toLowerCase())
                      )
                    : [];

                const myFriendSet = new Set(liveCurrentUser.friendIds || []);
                const myOutgoingSet = new Set(liveCurrentUser.pendingOutgoingRequestIds || []);
                const myIncomingSet = new Set(liveCurrentUser.pendingIncomingRequestIds || []);

                if (filteredUsers.length === 0 && filteredFollowedPages.length === 0) {
                  return (
                    <div className="py-12 px-4 text-center">
                      <div className="w-12 h-12 rounded-full bg-[#3a3b3c] text-slate-400 flex items-center justify-center mx-auto mb-3">
                        <Users className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-bold text-white">
                        {qTrim
                          ? isBn
                            ? `"${connectionsSearch}" দিয়ে কাউকে পাওয়া যায়নি`
                            : `No matches found for "${connectionsSearch}"`
                          : connectionsModalTab === 'following'
                          ? isBn
                            ? 'এখনো কাউকে ফলো করা হয়নি'
                            : 'Not following anyone yet'
                          : connectionsModalTab === 'followers'
                          ? isBn
                            ? 'এখনো কোনো ফলোয়ার নেই'
                            : 'No followers yet'
                          : isBn
                          ? 'এখনো কোনো ফ্রেন্ড যুক্ত হয়নি'
                          : 'No friends added yet'}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        {connectionsModalTab === 'following'
                          ? isBn
                            ? 'যাদের ফলো বা ফ্রেন্ড করা হবে তাদের এখানে দেখাবে।'
                            : 'Accounts and pages followed will appear here.'
                          : connectionsModalTab === 'followers'
                          ? isBn
                            ? 'যারা এই প্রোফাইল ফলো করবে তাদের তালিকা এখানে দেখাবে।'
                            : 'People who follow this profile will appear here.'
                          : isBn
                          ? 'ফ্রেন্ড লিস্টের সকল সদস্যকে এখানে দেখাবে।'
                          : 'All connected friends will appear here.'}
                      </p>
                    </div>
                  );
                }

                return (
                  <>
                    {filteredUsers.map((person) => {
                      const isPersonMe = person.id === liveCurrentUser.id;
                      const isMyFriend = myFriendSet.has(person.id);
                      const isSentReq = myOutgoingSet.has(person.id);
                      const isIncomingReq = myIncomingSet.has(person.id);
                      const iFollowPerson = db.isFollowingUser(person.id);
                      const mutualCount = (person.friendIds || []).filter((id) =>
                        myFriendSet.has(id)
                      ).length;

                      return (
                        <div
                          key={person.id}
                          className="p-2.5 rounded-xl bg-[#1c1d1e] hover:bg-[#2c2d2f] border border-slate-800/80 flex items-center justify-between gap-3 transition-colors"
                        >
                          {/* Clickable User Identity -> Opens Profile */}
                          <button
                            type="button"
                            onClick={() => {
                              setConnectionsModalTab(null);
                              setConfirmUnfriendUserId(null);
                              onViewProfile(person.id);
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                          >
                            <div className="relative shrink-0">
                              <img
                                src={person.avatar}
                                alt={person.name}
                                referrerPolicy="no-referrer"
                                className="w-11 h-11 rounded-full object-cover ring-1 ring-slate-700"
                              />
                              {person.isActive && (
                                <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-[#1c1d1e] rounded-full" />
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold text-white group-hover:underline truncate flex items-center gap-1">
                                <span className="truncate">
                                  {person.name}
                                  {person.nickname ? ` (${person.nickname})` : ''}
                                </span>
                                {person.isVerified && (
                                  <VerifiedBadge
                                    type={person.verifiedBadgeType || 'blue'}
                                    size="sm"
                                  />
                                )}
                                {isPersonMe && (
                                  <span className="ml-1 px-1.5 py-0.5 rounded bg-[#1877F2]/20 text-[#4599FF] text-[10px] font-bold shrink-0">
                                    {isBn ? 'আপনি' : 'You'}
                                  </span>
                                )}
                              </p>
                              <p className="text-xs font-semibold text-[#4599FF] truncate">
                                @{person.username}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {mutualCount > 0
                                  ? isBn
                                    ? `${mutualCount} জন মিউচুয়াল ফ্রেন্ড`
                                    : `${mutualCount} mutual friend${mutualCount > 1 ? 's' : ''}`
                                  : person.location || 'Juktora'}
                              </p>
                            </div>
                          </button>

                          {/* Action Buttons */}
                          {!isPersonMe && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              {/* Message Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setConnectionsModalTab(null);
                                  onOpenChat(person.id);
                                  onClose();
                                }}
                                title={isBn ? 'মেসেজ পাঠান' : 'Message'}
                                className="p-2 rounded-lg bg-[#3a3b3c] hover:bg-slate-600 text-white transition-colors cursor-pointer"
                              >
                                <MessengerBoltIcon className="w-4 h-4 text-[#0084FF]" />
                              </button>

                              {/* Own Profile -> Unfollow / Unfriend Controls */}
                              {isMe && connectionsModalTab === 'following' && iFollowPerson ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    db.toggleFollowUser(person.id);
                                    triggerToast(`Unfollowed ${person.name}`);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#3a3b3c] hover:bg-rose-600/25 hover:text-rose-300 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                                >
                                  {isBn ? 'আনফলো' : 'Following'}
                                </button>
                              ) : isMe && connectionsModalTab === 'friends' && isMyFriend ? (
                                confirmUnfriendUserId === person.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        db.removeFriend(person.id);
                                        setConfirmUnfriendUserId(null);
                                        triggerToast(`Removed ${person.name} from friends`);
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      {isBn ? 'নিশ্চিত' : 'Confirm'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmUnfriendUserId(null)}
                                      className="px-2 py-1.5 rounded-lg bg-[#3a3b3c] text-slate-300 text-[11px] font-bold cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmUnfriendUserId(person.id)}
                                    className="px-3 py-1.5 rounded-lg bg-[#3a3b3c] hover:bg-slate-600 text-slate-200 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                  >
                                    <UserCheck className="w-3.5 h-3.5 text-[#4599FF]" />
                                    <span>{isBn ? 'ফ্রেন্ড' : 'Friends'}</span>
                                  </button>
                                )
                              ) : isMyFriend ? (
                                <span className="px-3 py-1.5 rounded-lg bg-[#3a3b3c] text-slate-200 text-xs font-bold flex items-center gap-1">
                                  <UserCheck className="w-3.5 h-3.5 text-[#4599FF]" />
                                  <span>{isBn ? 'ফ্রেন্ড' : 'Friends'}</span>
                                </span>
                              ) : isIncomingReq ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    db.acceptFriendRequest(person.id);
                                    triggerToast(`You and ${person.name} are now friends!`);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold transition-colors cursor-pointer"
                                >
                                  {isBn ? 'কনফার্ম' : 'Confirm'}
                                </button>
                              ) : isSentReq ? (
                                <button
                                  type="button"
                                  onClick={() => db.cancelFriendRequest(person.id)}
                                  className="px-3 py-1.5 rounded-lg bg-[#3a3b3c] hover:bg-slate-600 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                                >
                                  {isBn ? 'রিকোয়েস্ট পাঠানো' : 'Requested'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    db.sendFriendRequest(person.id);
                                    triggerToast(`Friend request sent to ${person.name}`);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#1877F2]/20 hover:bg-[#1877F2]/30 text-[#4599FF] text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                  <span>{isBn ? 'ফ্রেন্ড করুন' : 'Add friend'}</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Followed Pages (shown inside Following tab if any) */}
                    {filteredFollowedPages.map((pg) => {
                      const iFollowPage = db.isFollowingPage(pg.id);
                      return (
                        <div
                          key={pg.id}
                          className="p-2.5 rounded-xl bg-[#1c1d1e] hover:bg-[#2c2d2f] border border-slate-800/80 flex items-center justify-between gap-3 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setConnectionsModalTab(null);
                              onViewPage?.(pg.id);
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                          >
                            <img
                              src={pg.avatarUrl}
                              alt={pg.name}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-full object-cover ring-1 ring-slate-700 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold text-white group-hover:underline truncate flex items-center gap-1">
                                <span className="truncate">{pg.name}</span>
                                <BadgeCheck className="w-4 h-4 text-[#1877F2] shrink-0" />
                              </p>
                              <p className="text-xs text-slate-400 truncate">
                                Page · {pg.category} · {pg.followersCount} followers
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => db.toggleLikePage(pg.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                              iFollowPage
                                ? 'bg-[#3a3b3c] hover:bg-slate-600 text-slate-200'
                                : 'bg-[#1877F2] hover:bg-blue-600 text-white'
                            }`}
                          >
                            {iFollowPage
                              ? isBn
                                ? 'ফলোয়িং'
                                : 'Following'
                              : isBn
                              ? 'ফলো করুন'
                              : 'Follow'}
                          </button>
                        </div>
                      );
                    })}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* FULL-SCREEN PHOTO LIGHTBOX                                          */}
      {/* =================================================================== */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-80 bg-black/95 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxPhoto}
            alt="Full view"
            onClick={(e) => e.stopPropagation()}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[88vh] object-contain rounded-lg"
          />
        </div>
      )}

      {/* Owner Profile Modals */}
      {!isPageMode && (
        <>
          <EditProfileModal
            currentUser={currentUser}
            isOpen={showEditProfileModal}
            onClose={() => setShowEditProfileModal(false)}
            onOpenVerification={() => setShowVerifiedModal(true)}
            onOpenMonetization={() => setShowMonetizeModal(true)}
          />
          <VerificationModal
            currentUser={currentUser}
            isOpen={showVerifiedModal}
            onClose={() => setShowVerifiedModal(false)}
          />
        </>
      )}

      <MonetizationModal
        currentUser={currentUser}
        targetType={isPageMode ? 'page' : 'profile'}
        targetPage={isPageMode ? pageEntity : undefined}
        isOpen={showMonetizeModal}
        onClose={() => setShowMonetizeModal(false)}
      />

      {boostTargetEvent && (
        <BoostModal
          type="event"
          targetId={boostTargetEvent.id}
          title={boostTargetEvent.title}
          isOpen={true}
          onClose={() => setBoostTargetEvent(null)}
        />
      )}

      {profileVideoUploadType !== null && !isPageMode && (
        <VideoUploadModal
          currentUser={liveCurrentUser}
          isOpen={true}
          initialType={profileVideoUploadType}
          onClose={() => setProfileVideoUploadType(null)}
          onSuccess={() => {
            setDbTick((n) => n + 1);
            triggerToast(
              isBn
                ? 'ভিডিও আপনার প্রোফাইল ও ফিডে প্রকাশিত হয়েছে!'
                : 'Video published to your profile!'
            );
          }}
        />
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
    </div>
  );
};
