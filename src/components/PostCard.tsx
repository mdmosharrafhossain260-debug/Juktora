import React, { useState, useRef, useEffect } from 'react';
import {
  ThumbsUp,
  MessageSquare,
  Share2,
  MoreHorizontal,
  Globe,
  Users as UsersIcon,
  Lock,
  Send,
  Check,
  Bookmark,
  Link2,
  Trash2,
  Zap,
  BookOpen,
  MessageCircle,
  X,
  Sparkles,
  EyeOff,
  Pin,
  Edit3,
  Tag,
  BellOff,
  Bell,
  AtSign,
  ShoppingBag,
  PlusCircle,
  MinusCircle,
  Download,
  Maximize2,
  Copy,
  Code2,
  Clock,
  UserMinus,
  Flag,
  Archive,
  Gauge,
  PictureInPicture2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Mail,
  Briefcase
} from 'lucide-react';
import { Post, User, ReactionType, Group } from '../types';
import { db } from '../services/db';
import { getTranslation } from '../services/i18n';
import { useOfflineMediaUrl, getCachedBlobUrl } from '../services/offlineMediaCache';
import { BoostModal } from './BoostModal';
import { VerifiedBadge } from './VerifiedBadge';
import { StarsModal } from './StarsModal';
import { ZipAttachmentCard } from './ZipVaultComponents';
import { extractExternalUrls } from '../utils/externalLinkGuard';
import { ExternalLinkPaymentModal } from './ExternalLinkPaymentModal';
import {
  FbShareMessengerIcon,
  WhatsAppBrandIcon,
  TelegramBrandIcon,
  XTwitterBrandIcon,
  FacebookBrandCircleIcon,
  FacebookStarIcon,
  PremiumSendIcon,
  FacebookShareArrowIcon,
} from './FacebookIcons';

interface PostCardProps {
  post: Post;
  currentUser: User;
  allUsers: User[];
  allGroups: Group[];
  onViewProfile: (userId: string) => void;
  onViewPage?: (pageId: string) => void;
  onViewGroup: (groupId: string) => void;
  highlightPost?: boolean;
  forceOpenComments?: boolean;
  highlightCommentId?: string;
  autoFocusComment?: boolean;
}

const REACTION_CONFIG: Record<
  ReactionType,
  { label: string; emoji: string; color: string; textColor: string }
> = {
  like: { label: 'Like', emoji: '👍', color: '#1877F2', textColor: 'text-[#1877F2]' },
  love: { label: 'Love', emoji: '❤️', color: '#FA3E3E', textColor: 'text-red-500' },
  care: { label: 'Care', emoji: '🥰', color: '#F7B125', textColor: 'text-amber-500' },
  haha: { label: 'Haha', emoji: '😆', color: '#F7B125', textColor: 'text-amber-500' },
  wow: { label: 'Wow', emoji: '😮', color: '#F7B125', textColor: 'text-amber-500' },
  sad: { label: 'Sad', emoji: '😢', color: '#F7B125', textColor: 'text-amber-500' },
  angry: { label: 'Angry', emoji: '😡', color: '#E95922', textColor: 'text-orange-600' },
};

export const PostCard: React.FC<PostCardProps> = ({
  post,
  currentUser,
  allUsers,
  allGroups,
  onViewProfile,
  onViewPage,
  onViewGroup,
  highlightPost = false,
  forceOpenComments = false,
  highlightCommentId,
  autoFocusComment = false,
}) => {
  const [showReactionsDock, setShowReactionsDock] = useState(false);
  const [showReactionsHoverDock, setShowReactionsHoverDock] = useState(false);
  const [showReactionsModal, setShowReactionsModal] = useState(false);
  const [activeReactionFilter, setActiveReactionFilter] = useState<'all' | ReactionType>('all');
  const [showComments, setShowComments] = useState(true);
  const [commentSortMode, setCommentSortMode] = useState<'relevant' | 'newest' | 'all'>('relevant');
  const [showQuickCommentOptions, setShowQuickCommentOptions] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [replyInput, setReplyInput] = useState<{ [commentId: string]: string }>({});
  const [activeReplyId, setActiveReplyId] = useState<string | null>(null);
  const [replyTargetLabel, setReplyTargetLabel] = useState<string>('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentDraft, setEditCommentDraft] = useState<string>('');
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showStarsModal, setShowStarsModal] = useState(false);
  const commentInputRef = useRef<HTMLInputElement>(null);
  const commentComposerAreaRef = useRef<HTMLDivElement>(null);
  const reactionHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactionLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!showQuickCommentOptions) return;
    const handleOutside = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (target && commentComposerAreaRef.current?.contains(target)) return;
      setShowQuickCommentOptions(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [showQuickCommentOptions]);

  useEffect(() => {
    if (forceOpenComments || highlightCommentId || autoFocusComment) {
      setShowComments(true);
    }
    if (highlightCommentId) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`comment-${highlightCommentId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 150);
      return () => clearTimeout(timer);
    } else if (autoFocusComment) {
      const timer = setTimeout(() => {
        setShowQuickCommentOptions(true);
        commentInputRef.current?.focus();
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [forceOpenComments, highlightCommentId, autoFocusComment]);

  // Post Media Classification: Video vs Photo vs Text
  const isVideoPost =
    post.mediaType === 'video' || Boolean(post.mediaUrl && post.mediaUrl.startsWith('data:video'));
  const isPhotoPost = !isVideoPost && Boolean(post.mediaUrl) && !post.backgroundGradient;
  const isTextPost = !isVideoPost && !isPhotoPost;
  const postTypeLabel: 'video' | 'photo' | 'text' = isVideoPost
    ? 'video'
    : isPhotoPost
    ? 'photo'
    : 'text';
  const resolvedMediaUrl = useOfflineMediaUrl(post.mediaUrl) || post.mediaUrl;

  // Extract structured Facebook-style Video Title & Description (works for both new & legacy video posts)
  const parsedVideoMeta = (() => {
    if (!isVideoPost) return { title: '', description: '', category: '' };
    const catMatch = post.content.match(/^📺\s*#Video\s*\[([^\]]+)\]/i);
    const category = post.videoCategory || catMatch?.[1]?.trim() || '';
    if (post.videoTitle || post.videoDescription) {
      return {
        title: (post.videoTitle || '').trim(),
        description: (post.videoDescription || '').trim(),
        category,
      };
    }
    const stripped = post.content
      .replace(/^🎬\s*#Reels\s*/i, '')
      .replace(/^📺\s*#Video\s*(\[[^\]]+\])?\s*/i, '')
      .trim();
    const lines = stripped.split('\n');
    const title = (lines[0] || '').trim();
    const description = lines.slice(1).join('\n').trim();
    return { title, description, category };
  })();

  // Refs for outside click & video controls
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const videoElementRef = useRef<HTMLVideoElement>(null);

  // Video-specific controls
  const [videoSpeed, setVideoSpeed] = useState<number>(1);
  const [isMiniplayer, setIsMiniplayer] = useState(false);

  // Photo Lightbox Modal State (replaces window.open)
  const [showPhotoLightbox, setShowPhotoLightbox] = useState(false);
  const [photoZoom, setPhotoZoom] = useState<number>(1);

  // Facebook Feed Visibility States (Hide Post, Snooze, Unfollow)
  const [isHiddenFromFeed, setIsHiddenFromFeed] = useState(() =>
    Boolean(currentUser.hiddenPostIds?.includes(post.id))
  );
  const [isSnoozedAuthor, setIsSnoozedAuthor] = useState(() =>
    Boolean(currentUser.snoozedAuthors?.[post.authorId] && currentUser.snoozedAuthors[post.authorId] > Date.now())
  );
  const [isUnfollowedAuthor, setIsUnfollowedAuthor] = useState(() =>
    post.pageId
      ? !db.isFollowingPage(post.pageId)
      : !db.isFollowingUser(post.authorId)
  );

  // Facebook Share Modal State
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareCaption, setShareCaption] = useState('');
  const [shareTargetGroup, setShareTargetGroup] = useState<string>(allGroups[0]?.id || '');
  const [shareSuccessToast, setShareSuccessToast] = useState<string | null>(null);

  // Facebook 3-Dots Action Modals
  const [isEditingPost, setIsEditingPost] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [showEditAudienceModal, setShowEditAudienceModal] = useState(false);
  const [showProductLinkModal, setShowProductLinkModal] = useState(false);
  const [productTitleInput, setProductTitleInput] = useState(post.productLink?.title || '');
  const [productUrlInput, setProductUrlInput] = useState(post.productLink?.url || '');
  const [productPriceInput, setProductPriceInput] = useState(post.productLink?.price || '');
  const [showWhoCanCommentModal, setShowWhoCanCommentModal] = useState(false);
  const [showEmbedModal, setShowEmbedModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [selectedReportReason, setSelectedReportReason] = useState<string>('Spam or misleading');
  const [showTrashConfirmModal, setShowTrashConfirmModal] = useState(false);
  const [showMentionPicker, setShowMentionPicker] = useState(false);

  // Boost Post Modal State (accessible from 3-dot menu)
  const [showBoostModal, setShowBoostModal] = useState(false);
  const isPostBoosted = Boolean(post.isBoosted);
  const [pendingLinkModal, setPendingLinkModal] = useState<{
    urls: string[];
    onPaid: (permitToken: string) => void;
  } | null>(null);

  const isAuthor = currentUser.id === post.authorId;
  const isAdmin = db.isAuthorizedAdmin(currentUser);
  const canManagePost = isAuthor || isAdmin;
  const canDownloadPostMedia = isAuthor || Boolean(post.allowDownload);

  const lang = db.getLanguage();
  const t = (k: any) => getTranslation(lang, k);

  const pageAuthor = post.pageId ? db.getPage(post.pageId) : undefined;
  const author = allUsers.find((u) => u.id === post.authorId);
  const authorName = pageAuthor ? pageAuthor.name : author?.name || 'Juktora User';
  const authorAvatar = pageAuthor
    ? pageAuthor.avatarUrl
    : author?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100';
  const group = post.groupId ? allGroups.find((g) => g.id === post.groupId) : undefined;
  const currentReaction = post.reactions[currentUser.id];

  const reactionTypesPresent = Array.from(new Set(Object.values(post.reactions)));
  const totalReactionsCount = Object.keys(post.reactions).length;

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setShowOptionsMenu(false);
      }
    };
    if (showOptionsMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showOptionsMenu]);

  const triggerToast = (msg: string) => {
    setShareSuccessToast(msg);
    setTimeout(() => setShareSuccessToast(null), 3200);
  };

  // --- Facebook Post Option Handlers ---
  const handleTogglePin = () => {
    const isPinned = db.togglePinPost(post.id);
    setShowOptionsMenu(false);
    triggerToast(isPinned ? 'Post pinned to top of profile' : 'Post unpinned from profile');
  };

  const handleToggleSave = () => {
    const isSaved = db.toggleSavePost(post.id);
    post.isSaved = isSaved;
    setShowOptionsMenu(false);
    const itemNoun = isVideoPost ? 'Video' : isPhotoPost ? 'Photo' : 'Post';
    triggerToast(
      isSaved ? `${itemNoun} saved to your Saved items` : `${itemNoun} removed from Saved items`
    );
  };

  const handleFeedPreference = (pref: 'interested' | 'not_interested') => {
    const nextPref = post.feedPreference === pref ? null : pref;
    db.setPostFeedPreference(post.id, nextPref);
    post.feedPreference = nextPref;
    setShowOptionsMenu(false);
    if (nextPref === 'interested') {
      triggerToast('More of your posts in Feed will be like this');
    } else if (nextPref === 'not_interested') {
      triggerToast('Fewer posts in Feed will be like this');
    } else {
      triggerToast('Feed preference reset');
    }
  };

  const handleSetVideoSpeed = (speed: number) => {
    setVideoSpeed(speed);
    if (videoElementRef.current) {
      videoElementRef.current.playbackRate = speed;
    }
    setShowOptionsMenu(false);
    triggerToast(`Video playback speed set to ${speed}x`);
  };

  const handleTogglePictureInPicture = async () => {
    setShowOptionsMenu(false);
    try {
      if (videoElementRef.current && 'requestPictureInPicture' in videoElementRef.current) {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
          triggerToast('Exited Picture-in-Picture');
        } else {
          await videoElementRef.current.requestPictureInPicture();
          triggerToast('Playing in Picture-in-Picture');
        }
        return;
      }
    } catch {
      // Fallback to in-app floating miniplayer if browser blocks PiP before play
    }
    setIsMiniplayer((prev) => !prev);
    triggerToast(!isMiniplayer ? 'Miniplayer enabled' : 'Miniplayer closed');
  };

  const handleDownloadMedia = async () => {
    setShowOptionsMenu(false);
    if (!canDownloadPostMedia) {
      triggerToast(
        lang === 'bn'
          ? 'প্রেরকের অনুমতি ছাড়া ছবি বা ভিডিও ডাউনলোড করা যাবে না'
          : 'Sender permission is required to download this photo or video'
      );
      return;
    }
    if (!post.mediaUrl) return;
    const cachedBlob = await getCachedBlobUrl(post.mediaUrl);
    const extMatch = post.mediaUrl.match(/\.(mp4|webm|mov|png|webp|gif|jpeg|jpg)(\?|$)/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : isVideoPost ? 'mp4' : 'jpg';
    const link = document.createElement('a');
    link.href = cachedBlob || post.mediaUrl;
    link.download = `juktora-${postTypeLabel}-${post.id}.${ext}`;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast(isVideoPost ? 'Original video download started' : 'Original photo download started');
  };

  const handleTogglePostDownloadPermission = () => {
    if (!isAuthor) return;
    const allowed = db.togglePostDownloadPermission(post.id);
    post.allowDownload = allowed;
    setShowOptionsMenu(false);
    triggerToast(
      allowed
        ? lang === 'bn'
          ? 'ছবি/ভিডিও ডাউনলোডের অনুমতি চালু করা হয়েছে'
          : 'Download permission enabled for viewers'
        : lang === 'bn'
        ? 'ছবি/ভিডিও ডাউনলোডের অনুমতি বন্ধ করা হয়েছে'
        : 'Download permission turned OFF for viewers'
    );
  };

  const handleCopyPostText = () => {
    navigator.clipboard?.writeText(post.content || '');
    setShowOptionsMenu(false);
    triggerToast('Post text copied to clipboard');
  };

  const handleToggleAiContent = () => {
    const isAi = db.togglePostAiContent(post.id);
    setShowOptionsMenu(false);
    triggerToast(isAi ? 'AI info label added to post' : 'AI info label removed');
  };

  const handleToggleNotifications = () => {
    const isMuted = db.togglePostNotifications(post.id);
    setShowOptionsMenu(false);
    triggerToast(
      isMuted ? 'Notifications turned off for this post' : 'Notifications turned on for this post'
    );
  };

  const handleHideFromProfile = () => {
    const isHidden = db.toggleHideFromProfile(post.id);
    setShowOptionsMenu(false);
    triggerToast(isHidden ? 'Post hidden from profile timeline' : 'Post visible on profile timeline');
  };

  const handleToggleArchive = () => {
    const archived = db.toggleArchivePost(post.id);
    setShowOptionsMenu(false);
    triggerToast(archived ? 'Post moved to archive' : 'Post restored from archive');
  };

  const handleCopyLink = (label = 'Post link copied to clipboard') => {
    const postUrl = `${window.location.origin}/#post-${post.id}`;
    navigator.clipboard?.writeText(postUrl);
    setShowOptionsMenu(false);
    triggerToast(label);
  };

  const handleSharePartnershipCode = () => {
    const code = `JUKT-BRND-${post.id.slice(-6).toUpperCase()}`;
    navigator.clipboard?.writeText(code);
    setShowOptionsMenu(false);
    triggerToast(`Partnership ad code copied: ${code}`);
  };

  const handleUpdateAudience = (privacy: 'public' | 'friends' | 'only_me') => {
    db.updatePost(post.id, { privacy });
    post.privacy = privacy;
    setShowEditAudienceModal(false);
    const label = privacy === 'public' ? 'Public' : privacy === 'friends' ? 'Friends' : 'Only me';
    triggerToast(`Post audience updated to ${label}`);
  };

  const handleSaveEditPost = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = editContent.trim();
    if (!trimmed) return;
    const extUrls = extractExternalUrls(trimmed);
    const existingUrls = extractExternalUrls(post.content || '');
    const addedNewExtUrl = extUrls.some((u) => !existingUrls.includes(u)) || (extUrls.length > 0 && !post.externalLinkPaid);

    const commitEdit = (permitToken?: string) => {
      db.updatePost(
        post.id,
        {
          content: trimmed,
          ...(extUrls.length > 0 ? { externalLinkPaid: true } : {}),
        },
        permitToken
      );
      post.content = trimmed;
      if (extUrls.length > 0) post.externalLinkPaid = true;
      setIsEditingPost(false);
      triggerToast('Post updated');
    };

    if (addedNewExtUrl) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => commitEdit(permitToken),
      });
      return;
    }
    commitEdit();
  };

  const handleSaveProductLink = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!productTitleInput.trim() || !productUrlInput.trim()) {
      db.setPostProductLink(post.id, undefined);
      post.productLink = undefined;
      setShowProductLinkModal(false);
      triggerToast('Product link updated');
      return;
    }
    const link = {
      title: productTitleInput.trim(),
      url: productUrlInput.trim(),
      price: productPriceInput.trim() || undefined,
    };
    const extUrls = extractExternalUrls(link.url);
    const commitLink = (permitToken?: string) => {
      db.setPostProductLink(post.id, link, permitToken);
      post.productLink = link;
      if (extUrls.length > 0) post.externalLinkPaid = true;
      setShowProductLinkModal(false);
      triggerToast('Product link updated');
    };

    if (extUrls.length > 0 && post.productLink?.url !== link.url) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => commitLink(permitToken),
      });
      return;
    }
    commitLink();
  };

  const handleSelectCommentPrivacy = (
    privacy: 'public' | 'friends' | 'established' | 'mentioned'
  ) => {
    db.setPostCommentPrivacy(post.id, privacy);
    post.commentPrivacy = privacy;
    setShowWhoCanCommentModal(false);
    triggerToast(`Comment audience updated to ${privacy}`);
  };

  const handleConfirmDeletePost = () => {
    setShowTrashConfirmModal(false);
    setShowOptionsMenu(false);
    db.deletePost(post.id);
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    db.submitModerationReport({
      targetType: 'post',
      targetId: post.id,
      targetLabel: post.content ? post.content.slice(0, 75) : `Media Post (${post.id})`,
      category: selectedReportReason,
    });
    setShowReportModal(false);
    triggerToast(`Thanks for letting us know. Report submitted (${selectedReportReason}).`);
  };

  const handleInsertMention = (user: User) => {
    setCommentInput((prev) => `${prev}@${user.name} `);
    setShowMentionPicker(false);
  };

  const handleReactionClick = (type: ReactionType) => {
    db.reactToPost(post.id, type);
    setShowReactionsDock(false);
  };

  const handleDefaultLikeClick = () => {
    if (currentReaction) {
      db.reactToPost(post.id, currentReaction);
    } else {
      db.reactToPost(post.id, 'like');
    }
  };

  const handleAddComment = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = commentInput.trim();
    if (!trimmed) return;
    const extUrls = extractExternalUrls(trimmed);
    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => {
          db.addComment(post.id, trimmed, undefined, permitToken);
          setCommentInput('');
          setShowQuickCommentOptions(false);
        },
      });
      return;
    }
    db.addComment(post.id, trimmed);
    setCommentInput('');
    setShowQuickCommentOptions(false);
  };

  const handleAddReply = (parentCommentId: string) => {
    const text = replyInput[parentCommentId];
    if (!text || !text.trim()) return;
    const trimmed = text.trim();
    const extUrls = extractExternalUrls(trimmed);
    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => {
          db.addComment(post.id, trimmed, parentCommentId, permitToken);
          setReplyInput((prev) => ({ ...prev, [parentCommentId]: '' }));
          setActiveReplyId(null);
        },
      });
      return;
    }
    db.addComment(post.id, trimmed, parentCommentId);
    setReplyInput((prev) => ({ ...prev, [parentCommentId]: '' }));
    setActiveReplyId(null);
  };

  // Share Destinations (preserves 100% original photo/video resolution & protected ZIP attachments)
  const handleShareToFeed = () => {
    const combinedContent = shareCaption
      ? `${shareCaption}\n\n[Shared from ${authorName}]:\n"${post.content}"`
      : `[Shared from ${authorName}]:\n"${post.content}"`;
    const extUrls = [
      ...extractExternalUrls(shareCaption),
      ...(!post.externalLinkPaid ? extractExternalUrls(post.content) : []),
    ];

    const commitShareFeed = (permitToken?: string) => {
      db.sharePost(post.id);
      db.createPost({
        content: combinedContent,
        mediaUrl: post.mediaUrl,
        mediaType: post.mediaType,
        mediaDuration: post.mediaDuration,
        videoFormat: post.videoFormat,
        zipAttachment: post.zipAttachment,
        privacy: 'public',
        ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
      });
      setShowShareModal(false);
      setShareCaption('');
      triggerToast('Post shared to your Feed in original quality');
    };

    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: Array.from(new Set(extUrls)),
        onPaid: (permitToken) => commitShareFeed(permitToken),
      });
      return;
    }
    commitShareFeed();
  };

  const handleShareToStory = () => {
    const extUrls = [
      ...extractExternalUrls(shareCaption),
      ...(!post.externalLinkPaid ? extractExternalUrls(post.content) : []),
    ];
    const commitStory = () => {
      db.sharePost(post.id);
      db.createStory(
        post.mediaUrl || currentUser.avatar,
        `Shared post from ${authorName}: ${post.content.slice(0, 50)}...`
      );
      setShowShareModal(false);
      triggerToast('Post shared to your Story');
    };
    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: Array.from(new Set(extUrls)),
        onPaid: () => commitStory(),
      });
      return;
    }
    commitStory();
  };

  const handleShareToGroup = () => {
    if (!shareTargetGroup) return;
    const combinedContent = shareCaption
      ? `${shareCaption}\n\n[Shared post]:\n"${post.content}"`
      : `[Shared from ${authorName}]:\n"${post.content}"`;
    const extUrls = [
      ...extractExternalUrls(shareCaption),
      ...(!post.externalLinkPaid ? extractExternalUrls(post.content) : []),
    ];

    const commitShareGroup = (permitToken?: string) => {
      db.sharePost(post.id);
      db.createPost({
        content: combinedContent,
        mediaUrl: post.mediaUrl,
        mediaType: post.mediaType,
        mediaDuration: post.mediaDuration,
        videoFormat: post.videoFormat,
        zipAttachment: post.zipAttachment,
        privacy: 'public',
        groupId: shareTargetGroup,
        ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
      });
      setShowShareModal(false);
      triggerToast('Post shared to group in original quality');
    };

    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: Array.from(new Set(extUrls)),
        onPaid: (permitToken) => commitShareGroup(permitToken),
      });
      return;
    }
    commitShareGroup();
  };

  const handleSendViaMessenger = (targetUserId: string) => {
    const shareMsg = shareCaption.trim()
      ? `${shareCaption.trim()}\nCheck out this post by ${authorName}: "${post.content.slice(0, 80)}..."`
      : `Check out this post by ${authorName}: "${post.content.slice(0, 80)}..."`;
    const extUrls = [
      ...extractExternalUrls(shareCaption),
      ...(!post.externalLinkPaid ? extractExternalUrls(post.content) : []),
    ];

    const commitMessengerShare = (permitToken?: string) => {
      db.getOrCreateConversation(targetUserId);
      db.sendMessage(
        currentUser.id,
        targetUserId,
        shareMsg,
        post.mediaUrl,
        undefined,
        post.mediaDuration,
        {
          mediaType: isVideoPost ? 'video' : post.mediaUrl ? 'image' : undefined,
          zipAttachment: post.zipAttachment,
          ...(permitToken ? { externalLinkPaid: true, externalLinkPermitToken: permitToken } : {}),
        }
      );
      setShowShareModal(false);
      triggerToast('Post sent in Messenger in original quality');
    };

    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: Array.from(new Set(extUrls)),
        onPaid: (permitToken) => commitMessengerShare(permitToken),
      });
      return;
    }
    commitMessengerShare();
  };

  const renderCommentText = (text: string) => {
    const parts = text.split(/(@[\w\s.-]+(?=\s|$|[.,!?]))/g);
    return parts.map((part, idx) => {
      if (part.startsWith('@')) {
        const candidateName = part.slice(1).trim();
        const matched = allUsers.find(
          (u) =>
            u.name.toLowerCase() === candidateName.toLowerCase() ||
            u.username.toLowerCase() === candidateName.toLowerCase() ||
            candidateName.toLowerCase().startsWith(u.name.toLowerCase())
        );
        if (matched) {
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onViewProfile(matched.id)}
              className="text-[#1877F2] font-bold hover:underline cursor-pointer inline p-0 m-0 text-left align-baseline"
            >
              {part}
            </button>
          );
        }
        return (
          <span key={idx} className="text-[#1877F2] font-semibold">
            {part}
          </span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const formatTimestamp = (isoDate: string) => {
    const diffMs = Date.now() - new Date(isoDate).getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d`;
  };

  const embedCodeSnippet = `<iframe src="${window.location.origin}/#post-${post.id}" width="500" height="480" style="border:none;overflow:hidden" scrolling="no" frameborder="0" allowfullscreen="true"></iframe>`;

  // --- Facebook "Post Hidden" Collapsed State with Undo ---
  if (isHiddenFromFeed) {
    return (
      <article
        data-juktora-post-id={post.id}
        data-juktora-post-type={postTypeLabel}
        className="jk-post-card bg-[#242526] rounded-xl border border-[#3E4042]/80 p-4 mb-3 text-white select-none"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center text-slate-300 shrink-0">
              <EyeOff className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Post hidden</p>
              <p className="text-xs text-slate-400">
                Hiding posts helps Juktora personalize your Feed.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              db.unhidePost(post.id);
              setIsHiddenFromFeed(false);
            }}
            className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer transition-colors shrink-0"
          >
            Undo
          </button>
        </div>

        {!isAuthor && (
          <div className="mt-3 pt-3 border-t border-slate-800 flex flex-wrap gap-2">
            <button
              onClick={() => {
                if (isSnoozedAuthor) {
                  db.unsnoozeAuthor(post.authorId);
                  setIsSnoozedAuthor(false);
                  triggerToast(`Undo snooze for ${authorName}`);
                } else {
                  db.snoozeAuthor(post.authorId, 30);
                  setIsSnoozedAuthor(true);
                  triggerToast(`Snoozed ${authorName} for 30 days`);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {isSnoozedAuthor
                  ? `Snoozed ${authorName} (Undo)`
                  : `Snooze ${authorName} for 30 days`}
              </span>
            </button>
            <button
              onClick={() => setShowReportModal(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5 text-slate-400" />
              <span>Report post</span>
            </button>
          </div>
        )}
      </article>
    );
  }

  return (
    <article
      id={`post-${post.id}`}
      data-juktora-post-id={post.id}
      data-juktora-post-type={postTypeLabel}
      className={`jk-post-card bg-white dark:bg-[#242526] rounded-xl shadow-xs border mb-3 overflow-visible transition-all select-none ${
        highlightPost
          ? 'border-[#1877F2] ring-2 ring-[#1877F2] shadow-lg shadow-[#1877F2]/15'
          : 'border-slate-200 dark:border-[#3E4042]/80'
      }`}
    >
      {/* Toast Notification */}
      {shareSuccessToast && (
        <div className="bg-emerald-600 text-white text-[13px] font-semibold py-2 px-4 text-center rounded-t-xl flex items-center justify-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{shareSuccessToast}</span>
        </div>
      )}

      {/* Boost Badge if Active */}
      {isPostBoosted && (
        <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-amber-500 text-white text-[12px] font-semibold px-4 py-1.5 rounded-t-xl flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 fill-current text-amber-300" />
            <span>Sponsored · Boosted Post</span>
          </div>
          <span className="text-[11px] text-white/90 font-medium">
            Est. Reach: {post.boostReach ? `${(post.boostReach / 1000).toFixed(0)}K+` : '45K - 90K'}
          </span>
        </div>
      )}

      {/* Pinned Post Banner */}
      {post.isPinned && (
        <div className="bg-[#1877F2]/10 border-b border-[#1877F2]/25 px-4 py-1.5 flex items-center justify-between text-[13px] text-[#1877F2] font-semibold">
          <div className="flex items-center gap-1.5">
            <Pin className="w-3.5 h-3.5 fill-current" />
            <span>Pinned post</span>
          </div>
          <span className="text-[12px] text-slate-400 font-normal">Featured on profile</span>
        </div>
      )}

      {/* Archived Banner (if archived) */}
      {post.isArchived && (
        <div className="bg-amber-500/10 border-b border-amber-500/25 px-4 py-1.5 flex items-center justify-between text-[13px] text-amber-400 font-semibold">
          <div className="flex items-center gap-1.5">
            <Archive className="w-3.5 h-3.5" />
            <span>Archived post · Only visible to you</span>
          </div>
          <button
            onClick={handleToggleArchive}
            className="text-[12px] underline hover:text-amber-300 cursor-pointer"
          >
            Restore
          </button>
        </div>
      )}

      {/* Post Header */}
      <div className="jk-post-header px-4 pt-3 pb-2.5 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => {
              if (pageAuthor && onViewPage) {
                onViewPage(pageAuthor.id);
              } else if (author) {
                onViewProfile(author.id);
              }
            }}
            className="relative cursor-pointer focus:outline-hidden shrink-0"
          >
            <img
              src={authorAvatar}
              alt={authorName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700"
            />
            {!pageAuthor && author?.isActive && (
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-[#242526] rounded-full"></span>
            )}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap leading-snug">
              <button
                onClick={() => {
                  if (pageAuthor && onViewPage) {
                    onViewPage(pageAuthor.id);
                  } else if (author) {
                    onViewProfile(author.id);
                  }
                }}
                className="font-semibold text-[15px] text-[#050505] dark:text-[#E4E6EB] hover:underline cursor-pointer text-left flex items-center gap-1"
              >
                <span>{authorName}</span>
                {(pageAuthor || author?.isVerified) && (
                  <VerifiedBadge type={author?.verifiedBadgeType || 'blue'} size="sm" />
                )}
              </button>

              {/* Follow (for Pages ONLY) / Add Friend (for Profiles ONLY) — NO '+' and hidden once followed/requested/friends */}
              {pageAuthor ? (
                !db.isFollowingPage(pageAuthor.id) ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      db.toggleLikePage(pageAuthor.id);
                    }}
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#1877F2]/15 text-[#1877F2] hover:bg-[#1877F2] hover:text-white transition-colors cursor-pointer flex items-center gap-1"
                  >
                    {lang === 'bn' ? 'ফলো' : 'Follow'}
                  </button>
                ) : null
              ) : (
                author &&
                author.id !== currentUser.id &&
                !db.areUsersFriends(currentUser.id, author.id) &&
                !currentUser.pendingIncomingRequestIds?.includes(author.id) &&
                !currentUser.pendingOutgoingRequestIds?.includes(author.id) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      db.sendFriendRequest(author.id);
                    }}
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#1877F2]/15 text-[#1877F2] hover:bg-[#1877F2] hover:text-white transition-colors cursor-pointer flex items-center gap-1"
                  >
                    {lang === 'bn' ? 'অ্যাড ফ্রেন্ড' : 'Add Friend'}
                  </button>
                )
              )}

              {post.activityType === 'profile_photo' && (
                <span className="text-[15px] font-normal text-[#65676B] dark:text-[#B0B3B8]">
                  {lang === 'bn'
                    ? 'তাঁর প্রোফাইল ছবি পরিবর্তন করেছেন।'
                    : 'updated their profile picture.'}
                </span>
              )}

              {post.activityType === 'cover_photo' && (
                <span className="text-[15px] font-normal text-[#65676B] dark:text-[#B0B3B8]">
                  {lang === 'bn'
                    ? 'তাঁর কভার ফটো পরিবর্তন করেছেন।'
                    : 'updated their cover photo.'}
                </span>
              )}

              {post.taggedUserIds && post.taggedUserIds.length > 0 && (
                <span className="text-[14px] text-[#65676B] dark:text-[#B0B3B8]">
                  is with{' '}
                  <button
                    onClick={() => onViewProfile(post.taggedUserIds![0])}
                    className="font-semibold text-[#050505] dark:text-[#E4E6EB] hover:underline cursor-pointer"
                  >
                    {allUsers.find((u) => u.id === post.taggedUserIds![0])?.name || 'Friend'}
                  </button>
                  {post.taggedUserIds.length > 1 && (
                    <span> and {post.taggedUserIds.length - 1} others</span>
                  )}
                </span>
              )}

              {group && (
                <>
                  <span className="text-[14px] text-[#65676B] dark:text-[#B0B3B8]">in</span>
                  <button
                    onClick={() => onViewGroup(group.id)}
                    className="font-semibold text-[14px] text-[#050505] dark:text-[#E4E6EB] hover:underline cursor-pointer"
                  >
                    {group.name}
                  </button>
                </>
              )}

              {post.feeling && (
                <span className="text-[14px] text-[#65676B] dark:text-[#B0B3B8]">
                  is feeling{' '}
                  <strong className="font-medium text-[#050505] dark:text-[#E4E6EB]">
                    {post.feeling}
                  </strong>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[13px] text-[#65676B] dark:text-[#B0B3B8] mt-0.5">
              {isPostBoosted && (
                <>
                  <span className="font-semibold text-[#1877F2]">Sponsored</span>
                  <span>·</span>
                </>
              )}
              <span>{formatTimestamp(post.createdAt)}</span>
              <span>·</span>
              {post.location && (
                <>
                  <span className="truncate max-w-[140px]">{post.location}</span>
                  <span>·</span>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  if (canManagePost) setShowEditAudienceModal(true);
                }}
                title={
                  post.privacy === 'public'
                    ? 'Public'
                    : post.privacy === 'friends'
                    ? 'Friends'
                    : 'Only me'
                }
                className={`inline-flex items-center ${
                  canManagePost ? 'hover:text-white cursor-pointer' : 'cursor-default'
                }`}
              >
                {post.privacy === 'public' ? (
                  <Globe className="w-3.5 h-3.5 text-[#65676B] dark:text-[#B0B3B8]" />
                ) : post.privacy === 'friends' ? (
                  <UsersIcon className="w-3.5 h-3.5 text-[#65676B] dark:text-[#B0B3B8]" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[#65676B] dark:text-[#B0B3B8]" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Authentic Facebook Top-Right Controls: [•••] Options Menu + [✕] Hide Post */}
        <div ref={menuContainerRef} className="relative flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowOptionsMenu(!showOptionsMenu)}
            title="Actions for this post"
            aria-label="More options"
            className="w-9 h-9 flex items-center justify-center text-[#65676b] dark:text-slate-300 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              db.hidePost(post.id);
              setIsHiddenFromFeed(true);
            }}
            title="Hide post"
            aria-label="Hide post"
            className="w-9 h-9 flex items-center justify-center text-[#65676b] dark:text-slate-300 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {/* FIXED CENTERED POST OPTIONS MODAL (VIDEO / PHOTO / TEXT AWARE) */}
          {showOptionsMenu && (
            <div
              onClick={() => setShowOptionsMenu(false)}
              className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md max-h-[82vh] overflow-y-auto bg-[#242526] rounded-2xl shadow-2xl border border-slate-700/90 p-2.5 divide-y divide-slate-700/70 text-white"
              >
                <div className="flex items-center justify-between px-2.5 pb-2.5 mb-1">
                  <span className="font-extrabold text-sm text-white">Post Options</span>
                  <button
                    type="button"
                    onClick={() => setShowOptionsMenu(false)}
                    className="p-1 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {/* SECTION 1: Save & Feed Personalization */}
                <div className="pb-1.5 pt-1 space-y-0.5">
                {canManagePost && (
                  <button
                    onClick={handleTogglePin}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-start gap-3 transition-colors cursor-pointer"
                  >
                    <Pin className="w-5 h-5 text-slate-200 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-white leading-tight">
                        {post.isPinned ? 'Unpin post' : 'Pin post'}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {post.isPinned
                          ? 'Remove this post from the top of your profile.'
                          : 'Pin this post to the top of your profile.'}
                      </p>
                    </div>
                  </button>
                )}

                {/* Context-aware Facebook Save: Save video / Save photo / Save post */}
                <button
                  onClick={handleToggleSave}
                  className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <Bookmark
                    className={`w-5 h-5 mt-0.5 shrink-0 ${
                      post.isSaved ? 'text-[#1877F2] fill-[#1877F2]' : 'text-slate-200'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-semibold text-white leading-tight">
                      {post.isSaved
                        ? isVideoPost
                          ? 'Unsave video'
                          : isPhotoPost
                          ? 'Unsave photo'
                          : 'Unsave post'
                        : isVideoPost
                        ? 'Save video'
                        : isPhotoPost
                        ? 'Save photo'
                        : 'Save post'}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {post.isSaved
                        ? 'Remove this from your saved items.'
                        : isVideoPost
                        ? 'Add this to your saved videos.'
                        : 'Add this to your saved items.'}
                    </p>
                  </div>
                </button>

                {/* Facebook Interested / Not Interested */}
                <button
                  onClick={() => handleFeedPreference('interested')}
                  className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <PlusCircle
                    className={`w-5 h-5 mt-0.5 shrink-0 ${
                      post.feedPreference === 'interested' ? 'text-[#1877F2]' : 'text-slate-200'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-semibold text-white leading-tight">Interested</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      More of your posts will be like this.
                    </p>
                  </div>
                </button>

                <button
                  onClick={() => handleFeedPreference('not_interested')}
                  className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <MinusCircle
                    className={`w-5 h-5 mt-0.5 shrink-0 ${
                      post.feedPreference === 'not_interested' ? 'text-amber-400' : 'text-slate-200'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-semibold text-white leading-tight">Not interested</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Less of your posts will be like this.
                    </p>
                  </div>
                </button>
              </div>

              {/* SECTION 2: Media-Specific Facebook Options (Video vs Photo vs Text) */}
              <div className="py-1.5 space-y-0.5">
                {isVideoPost && (
                  <>
                    <div className="px-3 py-2 rounded-xl hover:bg-[#3a3b3c] transition-colors">
                      <div className="flex items-center gap-3 mb-1.5">
                        <Gauge className="w-5 h-5 text-slate-200 shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-white leading-tight">
                            Playback speed ({videoSpeed}x)
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Adjust video playback rate
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-5 gap-1 pl-8">
                        {[0.5, 1, 1.25, 1.5, 2].map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => handleSetVideoSpeed(spd)}
                            className={`py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                              videoSpeed === spd
                                ? 'bg-[#1877F2] text-white'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={handleTogglePictureInPicture}
                      className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                    >
                      <PictureInPicture2 className="w-5 h-5 text-slate-200 shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-white leading-tight">
                          {isMiniplayer ? 'Exit miniplayer' : 'Watch in Picture-in-Picture'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Keep watching while scrolling your Feed.
                        </p>
                      </div>
                    </button>

                    <button
                      onClick={() => handleCopyLink('Video URL copied to clipboard')}
                      className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                    >
                      <Link2 className="w-5 h-5 text-slate-200 shrink-0" />
                      <span className="text-sm font-semibold text-white">Copy video URL</span>
                    </button>

                    {canDownloadPostMedia ? (
                      <button
                        onClick={handleDownloadMedia}
                        className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <Download className="w-5 h-5 text-slate-200 shrink-0" />
                        <span className="text-sm font-semibold text-white">Download video</span>
                      </button>
                    ) : (
                      <div className="w-full px-3 py-2 rounded-xl flex items-center gap-3 opacity-70">
                        <Lock className="w-5 h-5 text-amber-400 shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-amber-300 leading-tight">
                            {lang === 'bn'
                              ? 'ডাউনলোড বন্ধ (প্রেরকের অনুমতি নেই)'
                              : 'Download locked by sender'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {lang === 'bn'
                              ? 'পোস্টদাতার অনুমতি ছাড়া ভিডিও ডাউনলোড করা যাবে না'
                              : 'Author has disabled video downloads'}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {isPhotoPost && (
                  <>
                    <button
                      onClick={() => {
                        setShowOptionsMenu(false);
                        setPhotoZoom(1);
                        setShowPhotoLightbox(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                    >
                      <Maximize2 className="w-5 h-5 text-slate-200 shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-white leading-tight">
                          View full screen
                        </p>
                        <p className="text-[11px] text-slate-400">Open photo in theater view</p>
                      </div>
                    </button>

                    {canDownloadPostMedia ? (
                      <button
                        onClick={handleDownloadMedia}
                        className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <Download className="w-5 h-5 text-slate-200 shrink-0" />
                        <span className="text-sm font-semibold text-white">Download photo</span>
                      </button>
                    ) : (
                      <div className="w-full px-3 py-2 rounded-xl flex items-center gap-3 opacity-70">
                        <Lock className="w-5 h-5 text-amber-400 shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-amber-300 leading-tight">
                            {lang === 'bn'
                              ? 'ডাউনলোড বন্ধ (প্রেরকের অনুমতি নেই)'
                              : 'Download locked by sender'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {lang === 'bn'
                              ? 'পোস্টদাতার অনুমতি ছাড়া ছবি ডাউনলোড করা যাবে না'
                              : 'Author has disabled photo downloads'}
                          </p>
                        </div>
                      </div>
                    )}

                    {post.content && (
                      <button
                        onClick={handleCopyPostText}
                        className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <Copy className="w-5 h-5 text-slate-200 shrink-0" />
                        <span className="text-sm font-semibold text-white">Copy caption text</span>
                      </button>
                    )}
                  </>
                )}

                {isTextPost && (
                  <button
                    onClick={handleCopyPostText}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Copy className="w-5 h-5 text-slate-200 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-white leading-tight">
                        Copy post text
                      </p>
                      <p className="text-[11px] text-slate-400">Copy written text to clipboard</p>
                    </div>
                  </button>
                )}
              </div>

              {/* SECTION 3: Author / Admin Post Management */}
              {canManagePost && (
                <div className="py-1.5 space-y-0.5">
                  {isAuthor && (post.mediaUrl || post.zipAttachment) && (
                    <button
                      onClick={handleTogglePostDownloadPermission}
                      className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-start gap-3 transition-colors cursor-pointer"
                    >
                      {post.allowDownload ? (
                        <Download className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
                      ) : (
                        <Lock className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <p className="text-sm font-semibold text-white leading-tight">
                          {post.allowDownload
                            ? lang === 'bn'
                              ? 'ডাউনলোড পারমিশন: চালু (বন্ধ করুন)'
                              : 'Media download permission: ON (Turn OFF)'
                            : lang === 'bn'
                            ? 'ডাউনলোড পারমিশন: বন্ধ (চালু করুন)'
                            : 'Media download permission: OFF (Allow Download)'}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {lang === 'bn'
                            ? 'অনুমতি না দিলে কেউ আপনার ছবি, ভিডিও বা ZIP ডাউনলোড করতে পারবে না'
                            : 'Without your permission, viewers cannot download this photo, video, or ZIP'}
                        </p>
                      </div>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setShowOptionsMenu(false);
                      setEditContent(post.content);
                      setIsEditingPost(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-5 h-5 text-slate-200 shrink-0" />
                    <span className="text-sm font-semibold text-white">Edit post</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowOptionsMenu(false);
                      setShowEditAudienceModal(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    {post.privacy === 'public' ? (
                      <Globe className="w-5 h-5 text-slate-200 shrink-0" />
                    ) : post.privacy === 'friends' ? (
                      <UsersIcon className="w-5 h-5 text-slate-200 shrink-0" />
                    ) : (
                      <Lock className="w-5 h-5 text-slate-200 shrink-0" />
                    )}
                    <span className="text-sm font-semibold text-white">Edit audience</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowOptionsMenu(false);
                      setShowWhoCanCommentModal(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-5 h-5 text-slate-200 shrink-0" />
                    <span className="text-sm font-semibold text-white">
                      Who can comment on your post?
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setShowOptionsMenu(false);
                      setProductTitleInput(post.productLink?.title || '');
                      setProductUrlInput(post.productLink?.url || '');
                      setProductPriceInput(post.productLink?.price || '');
                      setShowProductLinkModal(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Tag className="w-5 h-5 text-slate-200 shrink-0" />
                    <span className="text-sm font-semibold text-white">Manage product link</span>
                  </button>

                  <button
                    onClick={handleToggleAiContent}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-5 h-5 text-slate-200 shrink-0" />
                    <span className="text-sm font-semibold text-white">
                      {post.isAiContent ? 'Remove AI info label' : 'Add AI info label'}
                    </span>
                  </button>

                  <button
                    onClick={handleHideFromProfile}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <EyeOff className="w-5 h-5 text-slate-200 shrink-0" />
                    <span className="text-sm font-semibold text-white">
                      {post.hiddenFromProfile ? 'Unhide from profile' : 'Hide from profile'}
                    </span>
                  </button>

                  <button
                    onClick={handleSharePartnershipCode}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-5 h-5 text-slate-200 shrink-0" />
                    <span className="text-sm font-semibold text-white">
                      Share partnership ad code
                    </span>
                  </button>
                </div>
              )}

              {/* SECTION 4: Universal Facebook Notifications, Link, Embed, Hide, Snooze & Report */}
              <div className="py-1.5 space-y-0.5">
                <button
                  onClick={handleToggleNotifications}
                  className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                >
                  {post.notificationsMuted ? (
                    <Bell className="w-5 h-5 text-slate-200 shrink-0" />
                  ) : (
                    <BellOff className="w-5 h-5 text-slate-200 shrink-0" />
                  )}
                  <span className="text-sm font-semibold text-white">
                    {post.notificationsMuted
                      ? 'Turn on notifications for this post'
                      : 'Turn off notifications for this post'}
                  </span>
                </button>

                <button
                  onClick={() => handleCopyLink()}
                  className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Link2 className="w-5 h-5 text-slate-200 shrink-0" />
                  <span className="text-sm font-semibold text-white">Copy link</span>
                </button>

                <button
                  onClick={() => {
                    setShowOptionsMenu(false);
                    setShowEmbedModal(true);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Code2 className="w-5 h-5 text-slate-200 shrink-0" />
                  <span className="text-sm font-semibold text-white">Embed</span>
                </button>

                <button
                  onClick={() => {
                    setShowOptionsMenu(false);
                    db.hidePost(post.id);
                    setIsHiddenFromFeed(true);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <EyeOff className="w-5 h-5 text-slate-200 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-white leading-tight">Hide post</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      See fewer posts like this.
                    </p>
                  </div>
                </button>

                {!isAuthor && (
                  <>
                    <button
                      onClick={() => {
                        setShowOptionsMenu(false);
                        if (isSnoozedAuthor) {
                          db.unsnoozeAuthor(post.authorId);
                          setIsSnoozedAuthor(false);
                          triggerToast(`Un-snoozed ${authorName}`);
                        } else {
                          db.snoozeAuthor(post.authorId, 30);
                          setIsSnoozedAuthor(true);
                          triggerToast(`Snoozed ${authorName} for 30 days`);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-start gap-3 transition-colors cursor-pointer"
                    >
                      <Clock className="w-5 h-5 text-slate-200 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-white leading-tight">
                          {isSnoozedAuthor
                            ? `Undo snooze for ${authorName}`
                            : `Snooze ${authorName} for 30 days`}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Temporarily stop seeing posts.
                        </p>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setShowOptionsMenu(false);
                        if (post.pageId) {
                          const nowFollowing = db.toggleLikePage(post.pageId);
                          setIsUnfollowedAuthor(!nowFollowing);
                          triggerToast(nowFollowing ? `Following ${authorName}` : `Unfollowed ${authorName}`);
                        } else {
                          const nowFollowing = db.toggleFollowUser(post.authorId);
                          setIsUnfollowedAuthor(!nowFollowing);
                          triggerToast(nowFollowing ? `Following ${authorName}` : `Unfollowed ${authorName}`);
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-start gap-3 transition-colors cursor-pointer"
                    >
                      <UserMinus className="w-5 h-5 text-slate-200 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-white leading-tight">
                          {isUnfollowedAuthor ? `Follow ${authorName}` : `Unfollow ${authorName}`}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Stop seeing posts from this person in Feed.
                        </p>
                      </div>
                    </button>
                  </>
                )}

                <button
                  onClick={() => {
                    setShowOptionsMenu(false);
                    setShowReportModal(true);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <Flag className="w-5 h-5 text-slate-200 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-white leading-tight">Report post</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      We won&apos;t let {authorName} know who reported this.
                    </p>
                  </div>
                </button>

                <button
                  onClick={() => {
                    setShowOptionsMenu(false);
                    setShowBoostModal(true);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <Zap className="w-5 h-5 text-amber-400 fill-current shrink-0" />
                  <span className="text-sm font-bold text-amber-400">
                    Boost post &amp; advertise
                  </span>
                </button>
              </div>

              {/* SECTION 5: Archive & Move to Trash */}
              {canManagePost && (
                <div className="pt-1.5 space-y-0.5">
                  <button
                    onClick={handleToggleArchive}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#3a3b3c] flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Archive className="w-5 h-5 text-slate-200 shrink-0" />
                    <span className="text-sm font-semibold text-white">
                      {post.isArchived ? 'Restore from archive' : 'Move to archive'}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setShowOptionsMenu(false);
                      setShowTrashConfirmModal(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left hover:bg-red-950/40 flex items-start gap-3 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-5 h-5 text-red-400 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-red-400 leading-tight">
                        Delete permanently
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Remove this post or video permanently from Juktora.
                      </p>
                    </div>
                  </button>
                </div>
              )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Post Body Text / Video Title + Description / Colored Status Card */}
      <div className="jk-post-body">
        {post.backgroundGradient ? (
          <div
            className={`p-6 sm:p-10 bg-gradient-to-br ${post.backgroundGradient} text-white font-bold text-center text-[20px] sm:text-[22px] flex items-center justify-center min-h-[200px] shadow-inner select-text`}
          >
            <p className="max-w-xl whitespace-pre-line leading-relaxed drop-shadow-md">
              {post.content}
            </p>
          </div>
        ) : isVideoPost && (parsedVideoMeta.title || parsedVideoMeta.description) ? (
          <div className="px-4 pb-2.5 select-text space-y-1">
            {parsedVideoMeta.title && (
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-semibold text-[15px] text-[#050505] dark:text-[#E4E6EB] leading-snug">
                  {parsedVideoMeta.title}
                </h4>
                {parsedVideoMeta.category && (
                  <span className="text-[12px] font-medium px-2 py-0.5 rounded-md bg-[#3A3B3C] text-[#B0B3B8]">
                    {parsedVideoMeta.category}
                  </span>
                )}
              </div>
            )}
            {parsedVideoMeta.description && (
              <div className="text-[15px] text-[#050505] dark:text-[#E4E6EB] whitespace-pre-line leading-[1.45] font-normal">
                <p
                  className={
                    !isExpanded && parsedVideoMeta.description.length > 220 ? 'line-clamp-3' : ''
                  }
                >
                  {parsedVideoMeta.description}
                </p>
                {parsedVideoMeta.description.length > 220 && !isExpanded && (
                  <button
                    type="button"
                    onClick={() => setIsExpanded(true)}
                    className="mt-1 text-[#65676B] dark:text-[#B0B3B8] hover:underline font-semibold text-[15px] cursor-pointer"
                  >
                    {t('seeMore')}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          post.content && (
            <div className="px-4 pb-3 text-[15px] text-[#050505] dark:text-[#E4E6EB] whitespace-pre-line leading-[1.45] font-normal select-text">
              <p className={!isExpanded && post.content.length > 280 ? 'line-clamp-4' : ''}>
                {post.content}
              </p>
              {post.content.length > 280 && !isExpanded && (
                <div className="mt-1">
                  <button
                    onClick={() => setIsExpanded(true)}
                    className="text-[#65676B] dark:text-[#B0B3B8] font-semibold text-[15px] hover:underline cursor-pointer"
                  >
                    {t('seeMore')}
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </div>

      {/* AI Content Info Label */}
      {post.isAiContent && (
        <div className="mx-3.5 mb-2 px-3 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-between text-xs text-purple-300">
          <div className="flex items-center gap-1.5 font-bold">
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            <span>AI Info · Created or modified with AI</span>
          </div>
          <span className="text-[10px] text-slate-400">Transparency</span>
        </div>
      )}

      {/* Verified Job Circular Badge */}
      {post.content?.includes('[New Job Opening]') && (
        <div className="mx-3.5 mb-2.5 p-3 rounded-xl bg-gradient-to-r from-emerald-950/70 via-slate-900 to-slate-900 border border-emerald-500/40 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-white">Verified Job Circular · চাকরি বিজ্ঞপ্তি</p>
              <p className="text-[11px] text-emerald-300">Available on Juktora Jobs Portal</p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-white bg-emerald-600 px-3 py-1 rounded-lg">
            Active Job
          </span>
        </div>
      )}

      {/* Verified News Portal Story Badge */}
      {post.content?.includes('📰 [News Portal Story]') && (
        <div className="mx-3.5 mb-2.5 p-3 rounded-xl bg-gradient-to-r from-sky-950/70 via-slate-900 to-slate-900 border border-sky-500/40 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-white">Verified News Article · খবর ও পোর্টাল</p>
              <p className="text-[11px] text-sky-300">যুক্তরা নিউজ পোর্টাল · Verified Syndicate</p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-sky-300 bg-sky-900/60 border border-sky-500/30 px-2.5 py-1 rounded-lg">
            News Feed
          </span>
        </div>
      )}

      {/* Product Link Card */}
      {post.productLink && (
        <div className="mx-3.5 mb-2.5 p-3 rounded-xl bg-slate-800/90 border border-emerald-500/30 flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{post.productLink.title}</p>
              {post.productLink.price && (
                <span className="text-xs font-black text-emerald-400">
                  {post.productLink.price}
                </span>
              )}
            </div>
          </div>
          <a
            href={post.productLink.url}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0 transition-all"
          >
            Shop Now
          </a>
        </div>
      )}

      {/* Pinned Password-Protected .ZIP Attachment Card */}
      {post.zipAttachment && (
        <div className="mx-3.5 mb-2.5">
          <ZipAttachmentCard
            attachment={post.zipAttachment}
            isBn={lang === 'bn'}
            canDownload={canDownloadPostMedia}
          />
        </div>
      )}

      {/* Media Section (Photo or Video with Facebook Overlay Controls) */}
      {post.mediaUrl && !post.backgroundGradient && (
        <div className="jk-post-media relative bg-black/5 dark:bg-black/60 overflow-hidden group">
          {isVideoPost ? (
            <div
              onClick={() => {
                if (isMiniplayer) setIsMiniplayer(false);
              }}
              className={
                isMiniplayer
                  ? 'fixed inset-0 z-60 bg-black/85 flex items-center justify-center p-3 sm:p-4'
                  : 'relative w-full'
              }
            >
              <div
                onClick={(e) => {
                  if (isMiniplayer) e.stopPropagation();
                }}
                className={
                  isMiniplayer
                    ? 'w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl border border-slate-700 bg-black'
                    : 'relative w-full'
                }
              >
                {isMiniplayer && (
                  <div className="bg-[#242526] px-4 py-2.5 flex items-center justify-between text-xs text-white border-b border-slate-700">
                    <span className="font-bold truncate">{authorName} · Theater Player</span>
                    <button
                      type="button"
                      onClick={() => setIsMiniplayer(false)}
                      className="p-1 hover:bg-slate-700 rounded-full cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <video
                  ref={videoElementRef}
                  src={resolvedMediaUrl}
                  controls
                  playsInline
                  controlsList={canDownloadPostMedia ? undefined : 'nodownload noremoteplayback'}
                  onContextMenu={(e) => {
                    if (!canDownloadPostMedia) e.preventDefault();
                  }}
                  className="w-full max-h-[580px] object-contain bg-black"
                />
              </div>
              {!isMiniplayer && post.isLiveStream && (
                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-rose-600/95 text-white text-[11px] font-bold tracking-wide shadow-md pointer-events-none">
                  LIVE VIDEO
                </div>
              )}
              {!isMiniplayer && (
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => {
                      const speeds = [1, 1.25, 1.5, 2, 0.5];
                      const next = speeds[(speeds.indexOf(videoSpeed) + 1) % speeds.length];
                      handleSetVideoSpeed(next);
                    }}
                    className="px-2 py-1 rounded-md bg-black/75 hover:bg-black text-white text-[11px] font-bold backdrop-blur-xs cursor-pointer"
                    title="Change playback speed"
                  >
                    {videoSpeed}x
                  </button>
                  <button
                    type="button"
                    onClick={handleTogglePictureInPicture}
                    className="p-1.5 rounded-md bg-black/75 hover:bg-black text-white backdrop-blur-xs cursor-pointer"
                    title="Picture-in-Picture / Miniplayer"
                  >
                    <PictureInPicture2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : post.activityType === 'profile_photo' ? (
            <div className="relative bg-[#18191A] py-6 px-4 flex flex-col items-center justify-center">
              <div
                onClick={() => {
                  setPhotoZoom(1);
                  setShowPhotoLightbox(true);
                }}
                className="relative w-52 h-52 sm:w-64 sm:h-64 rounded-full p-1.5 bg-[#242526] ring-1 ring-[#3E4042] shadow-2xl cursor-pointer"
              >
                <img
                  src={resolvedMediaUrl}
                  alt={authorName}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onContextMenu={(e) => {
                    if (!canDownloadPostMedia) e.preventDefault();
                  }}
                  className="w-full h-full rounded-full object-cover hover:brightness-95 transition-all"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setPhotoZoom(1);
                  setShowPhotoLightbox(true);
                }}
                title="View full screen"
                className="absolute top-2.5 right-2.5 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <img
                src={resolvedMediaUrl}
                alt="Post photo"
                referrerPolicy="no-referrer"
                draggable={false}
                onContextMenu={(e) => {
                  if (!canDownloadPostMedia) e.preventDefault();
                }}
                className={`w-full ${
                  post.activityType === 'cover_photo'
                    ? 'aspect-[16/9] max-h-[360px]'
                    : 'max-h-[460px]'
                } object-cover hover:brightness-95 transition-all cursor-pointer`}
                onClick={() => {
                  setPhotoZoom(1);
                  setShowPhotoLightbox(true);
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setPhotoZoom(1);
                  setShowPhotoLightbox(true);
                }}
                title="View full screen"
                className="absolute top-2.5 right-2.5 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Floating Send Stars Pill on Photo / Video / Live Posts */}
          <button
            type="button"
            onClick={() => setShowStarsModal(true)}
            className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-black/75 hover:bg-black/90 border border-amber-400/50 text-amber-300 text-xs font-extrabold flex items-center gap-1.5 shadow-lg backdrop-blur-xs transition-all cursor-pointer"
            title="Send Stars to support creator"
          >
            <FacebookStarIcon className="w-4 h-4" />
            <span>
              {(post.starsCount || db.getMediaStars(post.id).count) > 0
                ? `${(post.starsCount || db.getMediaStars(post.id).count).toLocaleString()} · Give Stars`
                : 'Send Stars'}
            </span>
          </button>
        </div>
      )}

      {/* Reaction, Stars, Comments and Shares Summary Bar */}
      {(totalReactionsCount > 0 ||
        (post.starsCount || db.getMediaStars(post.id).count) > 0 ||
        post.commentsCount > 0 ||
        post.sharesCount > 0) && (
        <div className="px-4 py-2 flex items-center justify-between text-[14px] text-[#65676B] dark:text-[#B0B3B8] border-b border-slate-100 dark:border-[#3E4042]/70">
          <div className="flex items-center gap-3">
            {totalReactionsCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveReactionFilter('all');
                  setShowReactionsModal(true);
                }}
                className="flex items-center gap-1.5 cursor-pointer hover:underline text-left"
              >
                <div className="flex items-center -space-x-1">
                  {reactionTypesPresent.map((type) => (
                    <span
                      key={type}
                      className="w-5 h-5 rounded-full flex items-center justify-center text-xs shadow-2xs border border-white dark:border-[#242526] bg-white dark:bg-slate-800"
                    >
                      {REACTION_CONFIG[type].emoji}
                    </span>
                  ))}
                </div>
                <span className="tabular-nums">{totalReactionsCount}</span>
              </button>
            )}

            {(post.starsCount || db.getMediaStars(post.id).count) > 0 && (
              <button
                type="button"
                onClick={() => setShowStarsModal(true)}
                className="inline-flex items-center gap-1 font-semibold text-amber-500 hover:underline cursor-pointer tabular-nums"
              >
                <FacebookStarIcon className="w-4 h-4" />
                <span>
                  {(post.starsCount || db.getMediaStars(post.id).count).toLocaleString()} Stars
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 tabular-nums">
            {post.commentsCount > 0 && (
              <button
                onClick={() => setShowComments(!showComments)}
                className="hover:underline cursor-pointer"
              >
                {post.commentsCount} {post.commentsCount === 1 ? 'comment' : 'comments'}
              </button>
            )}
            {post.sharesCount > 0 && (
              <button
                onClick={() => setShowShareModal(true)}
                className="hover:underline cursor-pointer"
              >
                {post.sharesCount} {post.sharesCount === 1 ? 'share' : 'shares'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Facebook Action Bar: Like, Comment, Stars (on Photo/Video/Live), Share */}
      <div className="jk-post-actions px-3 py-1 flex items-center justify-between relative border-b border-slate-100 dark:border-[#3E4042]/70">
        {showReactionsDock && (
          <div
            onClick={() => setShowReactionsDock(false)}
            className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#242526] rounded-2xl shadow-2xl border border-slate-700 p-4 flex flex-col items-center gap-3"
            >
              <div className="w-full flex items-center justify-between gap-6">
                <span className="text-[13px] font-semibold text-slate-300">Choose a Reaction</span>
                <button
                  type="button"
                  onClick={() => setShowReactionsDock(false)}
                  className="p-1 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                {(Object.keys(REACTION_CONFIG) as ReactionType[]).map((type) => {
                  const cfg = REACTION_CONFIG[type];
                  return (
                    <button
                      key={type}
                      onClick={() => handleReactionClick(type)}
                      className="text-2xl hover:scale-125 active:scale-95 transition-transform p-1.5 rounded-xl hover:bg-slate-800 cursor-pointer"
                      title={cfg.label}
                    >
                      {cfg.emoji}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Like Button (Desktop hover floating dock + click Like + mobile long-press) */}
        <div
          className="flex-1 relative"
          onMouseEnter={() => {
            if (reactionLeaveTimerRef.current) clearTimeout(reactionLeaveTimerRef.current);
            reactionHoverTimerRef.current = setTimeout(() => setShowReactionsHoverDock(true), 240);
          }}
          onMouseLeave={() => {
            if (reactionHoverTimerRef.current) clearTimeout(reactionHoverTimerRef.current);
            reactionLeaveTimerRef.current = setTimeout(() => setShowReactionsHoverDock(false), 260);
          }}
        >
          {showReactionsHoverDock && (
            <div
              onMouseEnter={() => {
                if (reactionLeaveTimerRef.current) clearTimeout(reactionLeaveTimerRef.current);
              }}
              onMouseLeave={() => {
                reactionLeaveTimerRef.current = setTimeout(() => setShowReactionsHoverDock(false), 180);
              }}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#242526] border border-slate-700 shadow-2xl absolute bottom-full left-0 mb-1.5 z-40 animate-in fade-in zoom-in-95 duration-150"
            >
              {(Object.keys(REACTION_CONFIG) as ReactionType[]).map((type) => {
                const cfg = REACTION_CONFIG[type];
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleReactionClick(type);
                      setShowReactionsHoverDock(false);
                    }}
                    title={cfg.label}
                    className="text-2xl hover:scale-135 active:scale-95 transition-transform px-1 cursor-pointer"
                  >
                    {cfg.emoji}
                  </button>
                );
              })}
            </div>
          )}
          <button
            onClick={() => {
              setShowReactionsHoverDock(false);
              handleDefaultLikeClick();
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setShowReactionsDock(!showReactionsDock);
            }}
            onTouchStart={() => {
              const timer = setTimeout(() => setShowReactionsDock(true), 350);
              (window as any)._reactTouchTimer = timer;
            }}
            onTouchEnd={() => {
              if ((window as any)._reactTouchTimer) clearTimeout((window as any)._reactTouchTimer);
            }}
            className={`w-full py-1.5 rounded-md font-semibold text-[14px] sm:text-[15px] flex items-center justify-center gap-2 hover:bg-[#F2F2F2] dark:hover:bg-[#3A3B3C] transition-colors cursor-pointer ${
              currentReaction
                ? REACTION_CONFIG[currentReaction].textColor
                : 'text-[#65676B] dark:text-[#B0B3B8]'
            }`}
          >
            {currentReaction ? (
              <>
                <span className="text-[17px] leading-none">{REACTION_CONFIG[currentReaction].emoji}</span>
                <span>{REACTION_CONFIG[currentReaction].label}</span>
              </>
            ) : (
              <>
                <ThumbsUp className="w-[18px] h-[18px]" />
                <span>{t('like')}</span>
              </>
            )}
          </button>
        </div>

        {/* Comment Button */}
        <button
          onClick={() => {
            setShowComments(true);
            setShowQuickCommentOptions(true);
            setTimeout(() => {
              commentInputRef.current?.focus();
            }, 35);
          }}
          className="flex-1 py-1.5 rounded-md font-semibold text-[14px] sm:text-[15px] text-[#65676B] dark:text-[#B0B3B8] flex items-center justify-center gap-2 hover:bg-[#F2F2F2] dark:hover:bg-[#3A3B3C] transition-colors cursor-pointer"
        >
          <MessageSquare className="w-[18px] h-[18px]" />
          <span>{t('comment')}</span>
        </button>

        {/* Stars Gift Button (for Photo, Video, and Live Video posts) */}
        {(post.mediaUrl || post.isLiveStream) && (
          <button
            type="button"
            onClick={() => setShowStarsModal(true)}
            className="flex-1 py-1.5 rounded-md font-semibold text-[14px] sm:text-[15px] text-amber-500 dark:text-amber-400 flex items-center justify-center gap-1.5 hover:bg-amber-500/10 transition-colors cursor-pointer"
          >
            <FacebookStarIcon className="w-[18px] h-[18px]" />
            <span>Stars</span>
          </button>
        )}

        {/* Share Button */}
        <button
          onClick={() => setShowShareModal(true)}
          className="flex-1 py-1.5 rounded-md font-semibold text-[14px] sm:text-[15px] text-[#65676B] dark:text-[#B0B3B8] flex items-center justify-center gap-2 hover:bg-[#F2F2F2] dark:hover:bg-[#3A3B3C] transition-colors cursor-pointer"
        >
          <FacebookShareArrowIcon className="w-[18px] h-[18px]" />
          <span>{t('share')}</span>
        </button>
      </div>

      {/* Threaded Comments Section */}
      {showComments && (
        <div className="jk-post-comments px-4 py-3 bg-[#fafbfc] dark:bg-[#242526] border-t border-slate-100 dark:border-[#3E4042]/50 rounded-b-xl">
          <div ref={commentComposerAreaRef} className="mb-3">
            <form onSubmit={handleAddComment} className="flex items-start gap-2">
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover shrink-0 mt-0.5"
              />
              <div className="flex-1 relative">
                {showMentionPicker && (
                  <div
                    onClick={() => setShowMentionPicker(false)}
                    className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4"
                  >
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="w-full max-w-sm bg-[#242526] border border-slate-700 rounded-2xl shadow-2xl p-3 max-h-[70vh] flex flex-col"
                    >
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-700">
                        <span className="text-[14px] font-semibold text-white">
                          Mention a friend (@)
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowMentionPicker(false)}
                          className="p-1 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="overflow-y-auto divide-y divide-slate-800">
                        {allUsers.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => handleInsertMention(u)}
                            className="w-full flex items-center gap-2.5 p-2 hover:bg-slate-800 rounded-xl text-left cursor-pointer"
                          >
                            <img src={u.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                            <div className="min-w-0">
                              <p className="text-[14px] font-semibold text-white truncate">{u.name}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <input
                  ref={commentInputRef}
                  type="text"
                  placeholder={t('writeComment')}
                  value={commentInput}
                  onFocus={() => setShowQuickCommentOptions(true)}
                  onClick={() => setShowQuickCommentOptions(true)}
                  onChange={(e) => setCommentInput(e.target.value)}
                  className="w-full bg-[#F0F2F5] dark:bg-[#3A3B3C] border border-transparent focus:border-[#1877F2] rounded-full py-2 pl-4 pr-22 text-[15px] text-[#050505] dark:text-[#E4E6EB] placeholder-[#65676B] dark:placeholder-[#B0B3B8] outline-hidden transition-colors"
                />

                <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowMentionPicker(!showMentionPicker)}
                    title="Mention a friend (@)"
                    className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                      showMentionPicker
                        ? 'text-[#1877F2] bg-blue-500/20'
                        : 'text-[#65676B] dark:text-[#B0B3B8] hover:text-white'
                    }`}
                  >
                    <AtSign className="w-4 h-4" />
                  </button>
                  <button
                    type="submit"
                    disabled={!commentInput.trim()}
                    title="Send comment"
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer ${
                      commentInput.trim()
                        ? 'bg-gradient-to-tr from-[#0064E0] via-[#1877F2] to-[#3897FF] text-white shadow-sm shadow-[#1877F2]/35 hover:brightness-110 active:scale-90'
                        : 'bg-slate-200/80 dark:bg-slate-700/70 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <PremiumSendIcon className="w-3.5 h-3.5 translate-x-[0.5px]" />
                  </button>
                </div>
              </div>
            </form>

            {/* Quick Comment Options — Shown ONLY when user clicks Comment or focuses the comment box */}
            {showQuickCommentOptions && (
              <div className="mt-2 ml-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1.5 px-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C]/80 border border-slate-200/80 dark:border-[#3E4042] animate-in fade-in slide-in-from-top-1 duration-150">
                {['❤️', '👏', '🔥', '😂', '😮', '😢', '🙌'].map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      setCommentInput((prev) => prev + em);
                      commentInputRef.current?.focus();
                    }}
                    className="text-base hover:scale-125 active:scale-95 transition-transform px-1 py-0.5 cursor-pointer shrink-0"
                    title={`Insert ${em}`}
                  >
                    {em}
                  </button>
                ))}
                <span className="h-3.5 w-px bg-slate-300 dark:bg-slate-600 mx-0.5 shrink-0" />
                {['Nice! 👌', 'Love this ❤️', 'Awesome 🔥', 'অসাধারণ 👏'].map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      db.addComment(post.id, phrase);
                      setShowQuickCommentOptions(false);
                    }}
                    className="px-2.5 py-1 rounded-full bg-white dark:bg-[#242526] hover:bg-[#1877F2] hover:text-white text-[13px] font-medium text-[#050505] dark:text-[#E4E6EB] border border-slate-200 dark:border-[#3E4042] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            )}
          </div>

          {post.comments.length > 1 && (
            <div className="flex items-center justify-between mb-2">
              <select
                value={commentSortMode}
                onChange={(e) => setCommentSortMode(e.target.value as 'relevant' | 'newest' | 'all')}
                className="bg-transparent text-xs font-bold text-[#65676B] dark:text-[#B0B3B8] hover:text-white outline-hidden cursor-pointer"
              >
                <option value="relevant" className="bg-[#242526] text-white">
                  {lang === 'bn' ? 'সবচেয়ে প্রাসঙ্গিক মন্তব্য' : 'Most relevant ▼'}
                </option>
                <option value="newest" className="bg-[#242526] text-white">
                  {lang === 'bn' ? 'সর্বশেষ মন্তব্য' : 'Newest ▼'}
                </option>
                <option value="all" className="bg-[#242526] text-white">
                  {lang === 'bn' ? 'সব মন্তব্য' : 'All comments ▼'}
                </option>
              </select>
            </div>
          )}

          <div className="space-y-3">
            {[...post.comments]
              .sort((a, b) => {
                if (commentSortMode === 'newest') {
                  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                }
                if (commentSortMode === 'relevant') {
                  const scoreA = a.likes.length * 2 + (a.replies?.length || 0);
                  const scoreB = b.likes.length * 2 + (b.replies?.length || 0);
                  if (scoreB !== scoreA) return scoreB - scoreA;
                }
                return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
              })
              .map((comment) => {
                const cAuthor = allUsers.find((u) => u.id === comment.authorId);
                const isLiked = comment.likes.includes(currentUser.id);
                const isHighlightedComment = highlightCommentId === comment.id;
                const canEditComment = comment.authorId === currentUser.id || isAdmin;
                const canDeleteComment =
                  comment.authorId === currentUser.id || post.authorId === currentUser.id || isAdmin;

                return (
                  <div
                    key={comment.id}
                    id={`comment-${comment.id}`}
                    className="space-y-1.5 scroll-mt-24"
                  >
                    <div className="flex items-start gap-2">
                      <button
                        onClick={() => cAuthor && onViewProfile(cAuthor.id)}
                        className="cursor-pointer shrink-0"
                      >
                        <img
                          src={
                            cAuthor?.avatar ||
                            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80'
                          }
                          alt={cAuthor?.name}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover"
                        />
                      </button>

                      <div className="flex-1 min-w-0">
                        {editingCommentId === comment.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (db.editComment(post.id, comment.id, editCommentDraft)) {
                                setEditingCommentId(null);
                                setEditCommentDraft('');
                                triggerToast('Comment updated');
                              }
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              value={editCommentDraft}
                              onChange={(e) => setEditCommentDraft(e.target.value)}
                              autoFocus
                              className="flex-1 bg-[#F0F2F5] dark:bg-[#3A3B3C] rounded-full px-3 py-1.5 text-[14px] text-[#050505] dark:text-[#E4E6EB] outline-hidden border border-[#1877F2]"
                            />
                            <button
                              type="submit"
                              className="px-3 py-1.5 rounded-full bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCommentId(null);
                                setEditCommentDraft('');
                              }}
                              className="px-2.5 py-1.5 rounded-full bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
                          <>
                            <div
                              className={`rounded-2xl px-3.5 py-2 inline-block max-w-full transition-all ${
                                isHighlightedComment
                                  ? 'bg-[#1877F2]/15 dark:bg-[#1877F2]/25 ring-2 ring-[#1877F2]'
                                  : 'bg-[#F0F2F5] dark:bg-[#3A3B3C]'
                              }`}
                            >
                              <button
                                onClick={() => cAuthor && onViewProfile(cAuthor.id)}
                                className="font-semibold text-[13px] text-[#050505] dark:text-[#E4E6EB] hover:underline cursor-pointer flex items-center gap-1 text-left leading-snug"
                              >
                                <span>{cAuthor?.name || 'User'}</span>
                                {cAuthor?.isVerified && (
                                  <VerifiedBadge
                                    type={cAuthor?.verifiedBadgeType || 'blue'}
                                    size="sm"
                                  />
                                )}
                              </button>
                              <p className="text-[15px] leading-[1.35] font-normal text-[#050505] dark:text-[#E4E6EB] whitespace-pre-line mt-0.5">
                                {renderCommentText(comment.text)}
                              </p>
                            </div>

                            <div className="flex items-center gap-3 text-[12px] font-semibold text-[#65676B] dark:text-[#B0B3B8] mt-1 ml-3 flex-wrap">
                              <button
                                onClick={() => db.likeComment(post.id, comment.id)}
                                className={`hover:underline cursor-pointer ${
                                  isLiked ? 'text-[#1877F2]' : ''
                                }`}
                              >
                                {t('like')} {comment.likes.length > 0 && `(${comment.likes.length})`}
                              </button>
                              <button
                                onClick={() => {
                                  if (activeReplyId === comment.id) {
                                    setActiveReplyId(null);
                                  } else {
                                    setActiveReplyId(comment.id);
                                    setReplyTargetLabel(cAuthor?.name || '');
                                  }
                                }}
                                className="hover:underline cursor-pointer"
                              >
                                {t('reply')}
                              </button>
                              {canEditComment && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCommentId(comment.id);
                                    setEditCommentDraft(comment.text);
                                  }}
                                  className="hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                              )}
                              {canDeleteComment && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (db.deleteComment(post.id, comment.id)) {
                                      triggerToast('Comment deleted');
                                    }
                                  }}
                                  className="hover:underline text-rose-400 cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                              <span className="font-normal text-[#65676B] dark:text-[#B0B3B8]">
                                {formatTimestamp(comment.createdAt)}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {comment.replies && comment.replies.length > 0 && (
                      <div className="ml-10 space-y-2 border-l border-slate-200 dark:border-[#3E4042] pl-3 pt-1">
                        {comment.replies.map((reply) => {
                          const rAuthor = allUsers.find((u) => u.id === reply.authorId);
                          const isReplyLiked = reply.likes.includes(currentUser.id);
                          const isHighlightedReply = highlightCommentId === reply.id;
                          const canEditReply = reply.authorId === currentUser.id || isAdmin;
                          const canDeleteReply =
                            reply.authorId === currentUser.id || post.authorId === currentUser.id || isAdmin;
                          return (
                            <div
                              key={reply.id}
                              id={`comment-${reply.id}`}
                              className="flex items-start gap-2 scroll-mt-24"
                            >
                              <button
                                type="button"
                                onClick={() => rAuthor && onViewProfile(rAuthor.id)}
                                className="cursor-pointer shrink-0"
                              >
                                <img
                                  src={rAuthor?.avatar}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-6 h-6 rounded-full object-cover shrink-0"
                                />
                              </button>
                              <div className="flex-1 min-w-0">
                                {editingCommentId === reply.id ? (
                                  <form
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      if (db.editComment(post.id, reply.id, editCommentDraft)) {
                                        setEditingCommentId(null);
                                        setEditCommentDraft('');
                                        triggerToast('Reply updated');
                                      }
                                    }}
                                    className="flex items-center gap-1.5"
                                  >
                                    <input
                                      type="text"
                                      value={editCommentDraft}
                                      onChange={(e) => setEditCommentDraft(e.target.value)}
                                      autoFocus
                                      className="flex-1 bg-[#F0F2F5] dark:bg-[#3A3B3C] rounded-full px-3 py-1 text-[13px] text-[#050505] dark:text-[#E4E6EB] outline-hidden border border-[#1877F2]"
                                    />
                                    <button
                                      type="submit"
                                      className="px-2.5 py-1 rounded-full bg-[#1877F2] text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingCommentId(null);
                                        setEditCommentDraft('');
                                      }}
                                      className="px-2 py-1 rounded-full bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </form>
                                ) : (
                                  <>
                                    <div
                                      className={`rounded-2xl px-3 py-1.5 inline-block transition-all ${
                                        isHighlightedReply
                                          ? 'bg-[#1877F2]/15 dark:bg-[#1877F2]/25 ring-2 ring-[#1877F2]'
                                          : 'bg-[#F0F2F5] dark:bg-[#3A3B3C]'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => rAuthor && onViewProfile(rAuthor.id)}
                                        className="font-semibold text-[13px] text-[#050505] dark:text-[#E4E6EB] hover:underline cursor-pointer block text-left leading-snug"
                                      >
                                        {rAuthor?.name}
                                      </button>
                                      <p className="text-[14px] leading-[1.35] font-normal text-[#050505] dark:text-[#E4E6EB]">
                                        {renderCommentText(reply.text)}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2.5 text-[11px] font-semibold text-[#65676B] dark:text-[#B0B3B8] ml-2.5 mt-0.5 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => db.likeComment(post.id, reply.id)}
                                        className={`hover:underline cursor-pointer ${
                                          isReplyLiked ? 'text-[#1877F2]' : ''
                                        }`}
                                      >
                                        {t('like')} {reply.likes.length > 0 && `(${reply.likes.length})`}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveReplyId(comment.id);
                                          setReplyTargetLabel(rAuthor?.name || '');
                                          if (rAuthor?.name) {
                                            setReplyInput((prev) => ({
                                              ...prev,
                                              [comment.id]: `@${rAuthor.name} `,
                                            }));
                                          }
                                        }}
                                        className="hover:underline cursor-pointer"
                                      >
                                        {t('reply')}
                                      </button>
                                      {canEditReply && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingCommentId(reply.id);
                                            setEditCommentDraft(reply.text);
                                          }}
                                          className="hover:underline cursor-pointer"
                                        >
                                          Edit
                                        </button>
                                      )}
                                      {canDeleteReply && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (db.deleteComment(post.id, reply.id)) {
                                              triggerToast('Reply deleted');
                                            }
                                          }}
                                          className="hover:underline text-rose-400 cursor-pointer"
                                        >
                                          Delete
                                        </button>
                                      )}
                                      <span className="font-normal">{formatTimestamp(reply.createdAt)}</span>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {activeReplyId === comment.id && (
                      <div className="ml-10 flex items-center gap-2 mt-2">
                        <input
                          type="text"
                          placeholder={`Reply to ${replyTargetLabel || cAuthor?.name}...`}
                          value={replyInput[comment.id] || ''}
                          onChange={(e) =>
                            setReplyInput({ ...replyInput, [comment.id]: e.target.value })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAddReply(comment.id);
                          }}
                          className="flex-1 bg-[#F0F2F5] dark:bg-[#3A3B3C] rounded-full py-1.5 px-3.5 text-[14px] border border-transparent focus:border-[#1877F2] outline-hidden text-[#050505] dark:text-[#E4E6EB]"
                          autoFocus
                        />
                        <button
                          type="button"
                          disabled={!replyInput[comment.id]?.trim()}
                          onClick={() => handleAddReply(comment.id)}
                          className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                            replyInput[comment.id]?.trim()
                              ? 'bg-gradient-to-tr from-[#0064E0] via-[#1877F2] to-[#3897FF] text-white shadow-sm shadow-[#1877F2]/30 hover:brightness-110 active:scale-95'
                              : 'bg-slate-200 dark:bg-[#3A3B3C] text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <span>Reply</span>
                          <PremiumSendIcon className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* --- FACEBOOK PHOTO THEATER LIGHTBOX MODAL (Replaces window.open) --- */}
      {showPhotoLightbox && post.mediaUrl && (
        <div
          onClick={() => setShowPhotoLightbox(false)}
          className="fixed inset-0 z-60 bg-black/95 flex flex-col justify-between p-4 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between text-white"
          >
            <div className="flex items-center gap-2.5">
              <img
                src={author?.avatar}
                alt={authorName}
                className="w-8 h-8 rounded-full object-cover"
              />
              <div>
                <p className="text-xs font-bold">{authorName}</p>
                <p className="text-[11px] text-slate-400">{formatTimestamp(post.createdAt)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPhotoZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPhotoZoom(1)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Reset zoom"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPhotoZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {canDownloadPostMedia ? (
                <button
                  type="button"
                  onClick={handleDownloadMedia}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download</span>
                </button>
              ) : (
                <span className="px-3 py-1.5 rounded-full bg-white/10 text-amber-300 text-xs font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ডাউনলোড বন্ধ' : 'Download Locked'}</span>
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowPhotoLightbox(false)}
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 flex items-center justify-center overflow-auto my-3"
          >
            <img
              src={resolvedMediaUrl}
              alt="Full screen view"
              referrerPolicy="no-referrer"
              draggable={false}
              onContextMenu={(e) => {
                if (!canDownloadPostMedia) e.preventDefault();
              }}
              style={{ transform: `scale(${photoZoom})` }}
              className="max-h-[80vh] max-w-full object-contain transition-transform duration-150 select-none"
            />
          </div>

          {post.content && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-2xl mx-auto text-center text-xs sm:text-sm text-slate-200 line-clamp-2"
            >
              {post.content}
            </div>
          )}
        </div>
      )}

      {/* --- FACEBOOK SHARE MODAL (100% Pure English) --- */}
      {showShareModal && (
        <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <div className="bg-white dark:bg-[#242526] rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="font-black text-base text-[#050505] dark:text-white">Share post</h3>
              <button
                onClick={() => setShowShareModal(false)}
                className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              <div>
                <input
                  type="text"
                  placeholder="Say something about this (optional)..."
                  value={shareCaption}
                  onChange={(e) => setShareCaption(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-[#050505] dark:text-white outline-hidden focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>

              <div className="space-y-2">
                <button
                  onClick={handleShareToFeed}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 flex items-center justify-between text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#1877F2] flex items-center justify-center shrink-0">
                      <Globe className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-xs sm:text-sm text-[#050505] dark:text-white">
                        Share now (Public)
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Share immediately to your timeline and friends
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-[#1877F2] font-bold">Share</span>
                </button>

                <button
                  onClick={handleShareToStory}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 flex items-center justify-between text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-500 flex items-center justify-center shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-xs sm:text-sm text-[#050505] dark:text-white">
                        Share to your story
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Visible for 24 hours on your story tray
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-purple-400 font-bold">Share</span>
                </button>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-500 flex items-center justify-center shrink-0">
                      <UsersIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-xs sm:text-sm text-[#050505] dark:text-white">
                        Share to a group
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Post inside a community group you joined
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <select
                      value={shareTargetGroup}
                      onChange={(e) => setShareTargetGroup(e.target.value)}
                      className="flex-1 bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs text-[#050505] dark:text-white"
                    >
                      {allGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={handleShareToGroup}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer"
                    >
                      Share
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-500 flex items-center justify-center shrink-0">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-xs sm:text-sm text-[#050505] dark:text-white">
                        Send in Messenger
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Send directly to a friend in chat
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-1">
                    {allUsers
                      .filter((u) => u.id !== currentUser.id)
                      .slice(0, 6)
                      .map((friend) => (
                        <button
                          key={friend.id}
                          onClick={() => handleSendViaMessenger(friend.id)}
                          className="flex flex-col items-center gap-1 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl shrink-0 cursor-pointer"
                        >
                          <img
                            src={friend.avatar}
                            alt=""
                            className="w-9 h-9 rounded-full object-cover"
                          />
                          <span className="text-[10px] text-slate-300 max-w-[60px] truncate">
                            {friend.name.split(' ')[0]}
                          </span>
                        </button>
                      ))}
                  </div>
                </div>

                {/* Facebook-style "Share to" Social Apps Row (Messenger, WhatsApp, etc.) */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                  <p className="font-bold text-xs sm:text-sm text-[#050505] dark:text-white">
                    Share to
                  </p>
                  <div className="flex items-start gap-3 overflow-x-auto pb-1">
                    {/* Messenger */}
                    <button
                      type="button"
                      onClick={() => {
                        const firstFriend = allUsers.find((u) => u.id !== currentUser.id);
                        if (firstFriend) {
                          handleSendViaMessenger(firstFriend.id);
                        } else {
                          handleCopyLink('Post link copied — ready to paste in Messenger');
                          setShowShareModal(false);
                        }
                      }}
                      className="flex flex-col items-center gap-1.5 w-15 shrink-0 group cursor-pointer"
                    >
                      <FbShareMessengerIcon className="w-11 h-11 transition-transform group-hover:scale-105" />
                      <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 text-center">
                        Messenger
                      </span>
                    </button>

                    {/* WhatsApp */}
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `${authorName} on Juktora: "${(post.content || '').slice(0, 100)}" ${window.location.origin}/#post-${post.id}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => db.sharePost(post.id)}
                      className="flex flex-col items-center gap-1.5 w-15 shrink-0 group cursor-pointer"
                    >
                      <WhatsAppBrandIcon className="w-11 h-11 transition-transform group-hover:scale-105" />
                      <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 text-center">
                        WhatsApp
                      </span>
                    </a>

                    {/* Copy link */}
                    <button
                      type="button"
                      onClick={() => {
                        handleCopyLink();
                        setShowShareModal(false);
                      }}
                      className="flex flex-col items-center gap-1.5 w-15 shrink-0 group cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-full bg-slate-200 dark:bg-[#3a3b3c] text-slate-800 dark:text-white flex items-center justify-center transition-transform group-hover:scale-105">
                        <Link2 className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 text-center">
                        Copy link
                      </span>
                    </button>

                    {/* Facebook */}
                    <a
                      href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                        `${window.location.origin}/#post-${post.id}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => db.sharePost(post.id)}
                      className="flex flex-col items-center gap-1.5 w-15 shrink-0 group cursor-pointer"
                    >
                      <FacebookBrandCircleIcon className="w-11 h-11 transition-transform group-hover:scale-105" />
                      <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 text-center">
                        Facebook
                      </span>
                    </a>

                    {/* Telegram */}
                    <a
                      href={`https://t.me/share/url?url=${encodeURIComponent(
                        `${window.location.origin}/#post-${post.id}`
                      )}&text=${encodeURIComponent(`${authorName} on Juktora`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => db.sharePost(post.id)}
                      className="flex flex-col items-center gap-1.5 w-15 shrink-0 group cursor-pointer"
                    >
                      <TelegramBrandIcon className="w-11 h-11 transition-transform group-hover:scale-105" />
                      <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 text-center">
                        Telegram
                      </span>
                    </a>

                    {/* X */}
                    <a
                      href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(
                        `${window.location.origin}/#post-${post.id}`
                      )}&text=${encodeURIComponent(`${authorName} on Juktora`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => db.sharePost(post.id)}
                      className="flex flex-col items-center gap-1.5 w-15 shrink-0 group cursor-pointer"
                    >
                      <XTwitterBrandIcon className="w-11 h-11 transition-transform group-hover:scale-105" />
                      <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 text-center">
                        X
                      </span>
                    </a>

                    {/* Email */}
                    <a
                      href={`mailto:?subject=${encodeURIComponent(
                        `${authorName}'s post on Juktora`
                      )}&body=${encodeURIComponent(
                        `${post.content || ''}\n\n${window.location.origin}/#post-${post.id}`
                      )}`}
                      onClick={() => db.sharePost(post.id)}
                      className="flex flex-col items-center gap-1.5 w-15 shrink-0 group cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-full bg-rose-600 text-white flex items-center justify-center transition-transform group-hover:scale-105">
                        <Mail className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 text-center">
                        Email
                      </span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- BOOST POST MODAL --- */}
      <BoostModal
        type="post"
        targetId={post.id}
        title={post.content.slice(0, 40) || 'Post'}
        isOpen={showBoostModal}
        onClose={() => setShowBoostModal(false)}
      />

      {/* --- EDIT POST MODAL --- */}
      {isEditingPost && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <div className="bg-[#242526] rounded-2xl w-full max-w-lg shadow-2xl border border-slate-700 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-blue-400" />
                <span>Edit post</span>
              </h3>
              <button
                onClick={() => setIsEditingPost(false)}
                className="p-1 hover:bg-slate-700 rounded-full text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditPost} className="p-4 space-y-4">
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={5}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-white placeholder-slate-400 outline-hidden focus:ring-1 focus:ring-[#1877F2]"
                placeholder="What's on your mind?"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingPost(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editContent.trim()}
                  className="px-5 py-2 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- EDIT AUDIENCE MODAL (Facebook Public / Friends / Only Me) --- */}
      {showEditAudienceModal && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <div className="bg-[#242526] rounded-2xl w-full max-w-sm shadow-2xl border border-slate-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-base text-white">Select audience</h3>
              <button
                onClick={() => setShowEditAudienceModal(false)}
                className="p-1 hover:bg-slate-700 rounded-full text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 space-y-1.5">
              {[
                {
                  id: 'public',
                  label: 'Public',
                  desc: 'Anyone on or off Juktora',
                  icon: Globe,
                },
                {
                  id: 'friends',
                  label: 'Friends',
                  desc: 'Your friends on Juktora',
                  icon: UsersIcon,
                },
                {
                  id: 'only_me',
                  label: 'Only me',
                  desc: 'Only visible to you',
                  icon: Lock,
                },
              ].map((item) => {
                const IconComp = item.icon;
                const active = post.privacy === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleUpdateAudience(item.id as 'public' | 'friends' | 'only_me')}
                    className={`w-full p-3 rounded-xl text-left flex items-center justify-between hover:bg-slate-700 transition-colors cursor-pointer ${
                      active ? 'bg-[#1877F2]/20 border border-[#1877F2]/50' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center text-slate-200">
                        <IconComp className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white">{item.label}</p>
                        <p className="text-[11px] text-slate-400">{item.desc}</p>
                      </div>
                    </div>
                    {active && <Check className="w-4 h-4 text-[#1877F2]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* --- MANAGE PRODUCT LINK MODAL --- */}
      {showProductLinkModal && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <div className="bg-[#242526] rounded-2xl w-full max-w-md shadow-2xl border border-slate-700 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Tag className="w-5 h-5 text-emerald-400" />
                <span>Manage product link</span>
              </h3>
              <button
                onClick={() => setShowProductLinkModal(false)}
                className="p-1 hover:bg-slate-700 rounded-full text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProductLink} className="p-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Product / Item Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Wireless Noise-Canceling Headphones"
                  value={productTitleInput}
                  onChange={(e) => setProductTitleInput(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Target URL (Store / Website Link)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={productUrlInput}
                  onChange={(e) => setProductUrlInput(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Price Label (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. $29 or BDT 1,450"
                  value={productPriceInput}
                  onChange={(e) => setProductPriceInput(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setProductTitleInput('');
                    setProductUrlInput('');
                    setProductPriceInput('');
                    handleSaveProductLink();
                  }}
                  className="text-xs text-rose-400 hover:underline cursor-pointer"
                >
                  Remove link
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowProductLinkModal(false)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Save link
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- WHO CAN COMMENT MODAL --- */}
      {showWhoCanCommentModal && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <div className="bg-[#242526] rounded-2xl w-full max-w-sm shadow-2xl border border-slate-700 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-base text-white">Who can comment on your post?</h3>
              <button
                onClick={() => setShowWhoCanCommentModal(false)}
                className="p-1 hover:bg-slate-700 rounded-full text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 space-y-1">
              <p className="text-xs text-slate-400 px-2 pb-2">
                Choose who is allowed to comment on this post. Anyone mentioned can always comment.
              </p>
              {[
                { id: 'public', label: 'Public', desc: 'Anyone on or off Juktora' },
                { id: 'friends', label: 'Friends', desc: 'Your friends on Juktora' },
                {
                  id: 'established',
                  label: 'Established followers',
                  desc: 'Accounts following you for more than 24 hours',
                },
                {
                  id: 'mentioned',
                  label: 'Profiles and Pages you mention',
                  desc: 'Only people or Pages tagged in the post',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => handleSelectCommentPrivacy(opt.id as any)}
                  className={`w-full p-2.5 rounded-xl text-left flex items-center justify-between hover:bg-slate-700 transition-colors cursor-pointer ${
                    (post.commentPrivacy || 'public') === opt.id
                      ? 'bg-[#1877F2]/20 border border-[#1877F2]/50'
                      : ''
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-white">{opt.label}</p>
                    <p className="text-[11px] text-slate-400">{opt.desc}</p>
                  </div>
                  {(post.commentPrivacy || 'public') === opt.id && (
                    <Check className="w-4 h-4 text-[#1877F2] shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* --- FACEBOOK EMBED POST MODAL --- */}
      {showEmbedModal && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <div className="bg-[#242526] rounded-2xl w-full max-w-md shadow-2xl border border-slate-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Code2 className="w-5 h-5 text-blue-400" />
                <span>Embed post</span>
              </h3>
              <button
                onClick={() => setShowEmbedModal(false)}
                className="p-1 hover:bg-slate-700 rounded-full text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-slate-300">
                Copy and paste this HTML code into your website to embed this {postTypeLabel} post:
              </p>
              <textarea
                readOnly
                rows={3}
                value={embedCodeSnippet}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs font-mono text-slate-200 select-all outline-hidden"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmbedModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(embedCodeSnippet);
                    setShowEmbedModal(false);
                    triggerToast('Embed HTML code copied to clipboard');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
                >
                  Copy code
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- FACEBOOK REPORT POST MODAL --- */}
      {showReportModal && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <div className="bg-[#242526] rounded-2xl w-full max-w-md shadow-2xl border border-slate-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-base text-white">Report post</h3>
              <button
                onClick={() => setShowReportModal(false)}
                className="p-1 hover:bg-slate-700 rounded-full text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitReport} className="p-4 space-y-3">
              <p className="text-xs text-slate-300">
                Why are you reporting this post? Your report is anonymous.
              </p>
              <div className="space-y-1.5">
                {[
                  'Spam or misleading',
                  'Harassment or bullying',
                  'Violence or dangerous organizations',
                  'False information',
                  'Intellectual property violation',
                  'Something else',
                ].map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setSelectedReportReason(reason)}
                    className={`w-full px-3 py-2.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                      selectedReportReason === reason
                        ? 'bg-[#1877F2]/20 border border-[#1877F2]/50 text-white'
                        : 'bg-slate-800/80 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    <span>{reason}</span>
                    {selectedReportReason === reason && (
                      <Check className="w-4 h-4 text-[#1877F2]" />
                    )}
                  </button>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
                >
                  Submit report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- FACEBOOK MOVE TO TRASH CONFIRMATION MODAL (Replaces confirm()) --- */}
      {showTrashConfirmModal && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <div className="bg-[#242526] rounded-2xl w-full max-w-sm shadow-2xl border border-slate-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <h3 className="font-bold text-base text-white">Move to your trash?</h3>
              <button
                onClick={() => setShowTrashConfirmModal(false)}
                className="p-1 hover:bg-slate-700 rounded-full text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                This post will be permanently removed from your timeline and Feed.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTrashConfirmModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeletePost}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                >
                  Move
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showStarsModal && (
        <StarsModal
          currentUser={currentUser}
          target={{
            targetId: post.id,
            targetType: post.isLiveStream ? 'live' : isVideoPost ? 'video' : 'photo',
            recipientId: post.authorId,
            recipientName: authorName,
            recipientAvatar: authorAvatar,
            mediaPreviewTitle: post.content ? post.content.slice(0, 48) : undefined,
          }}
          onClose={() => setShowStarsModal(false)}
          onSuccessGift={(starsSent) => {
            triggerToast(`Sent ${starsSent} ⭐ Stars to ${authorName}!`);
          }}
        />
      )}
      {showReactionsModal && (
        <div
          onClick={() => setShowReactionsModal(false)}
          className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#242526] rounded-2xl w-full max-w-md shadow-2xl border border-slate-700 overflow-hidden flex flex-col max-h-[80vh]"
          >
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setActiveReactionFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    activeReactionFilter === 'all'
                      ? 'bg-[#1877F2]/20 text-[#4599FF] border-b-2 border-[#1877F2]'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  All ({totalReactionsCount})
                </button>
                {reactionTypesPresent.map((rtype) => {
                  const rCount = Object.values(post.reactions).filter((v) => v === rtype).length;
                  return (
                    <button
                      key={rtype}
                      type="button"
                      onClick={() => setActiveReactionFilter(rtype)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                        activeReactionFilter === rtype
                          ? 'bg-[#1877F2]/20 text-[#4599FF] border-b-2 border-[#1877F2]'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span>{REACTION_CONFIG[rtype].emoji}</span>
                      <span>{rCount}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setShowReactionsModal(false)}
                className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer shrink-0 ml-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 overflow-y-auto divide-y divide-slate-800/70">
              {Object.entries(post.reactions)
                .filter(([, type]) => activeReactionFilter === 'all' || type === activeReactionFilter)
                .map(([uid, rtype]) => {
                  const u = allUsers.find((usr) => usr.id === uid) || db.getUser(uid);
                  const isFriend = db.areUsersFriends(currentUser.id, uid);
                  return (
                    <div
                      key={uid}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setShowReactionsModal(false);
                          if (u) onViewProfile(u.id);
                        }}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                      >
                        <div className="relative shrink-0">
                          <img
                            src={u?.avatar || '/pwa-192x192.png'}
                            alt={u?.name || 'User'}
                            className="w-10 h-10 rounded-full object-cover"
                          />
                          <span className="absolute -bottom-0.5 -right-0.5 text-xs bg-[#242526] rounded-full px-0.5">
                            {REACTION_CONFIG[rtype]?.emoji}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white group-hover:underline truncate flex items-center gap-1">
                            <span>{u?.name || 'Juktora User'}</span>
                            {u?.isVerified && (
                              <VerifiedBadge type={u.verifiedBadgeType || 'blue'} size="sm" />
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {uid === currentUser.id ? 'You' : isFriend ? 'Friend' : 'Juktora member'}
                          </p>
                        </div>
                      </button>
                      {uid !== currentUser.id && !isFriend && (
                        <button
                          type="button"
                          onClick={() => db.sendFriendRequest(uid)}
                          disabled={currentUser.pendingOutgoingRequestIds?.includes(uid)}
                          className="px-3 py-1.5 rounded-lg bg-[#1877F2]/20 hover:bg-[#1877F2] text-[#4599FF] hover:text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {currentUser.pendingOutgoingRequestIds?.includes(uid)
                            ? 'Requested'
                            : 'Add Friend'}
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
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
    </article>
  );
};
