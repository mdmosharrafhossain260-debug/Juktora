import React, { useState, useRef, useEffect } from 'react';
import {
  Check,
  Heart,
  MessageCircle,
  UserPlus,
  UserCheck,
  Users,
  X,
  Bell,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  MoreHorizontal,
  ThumbsUp,
} from 'lucide-react';
import { NotificationItem, User } from '../types';
import { db } from '../services/db';
import { getTranslation } from '../services/i18n';

interface NotificationsPopoverProps {
  currentUser: User;
  allUsers: User[];
  notifications: NotificationItem[];
  onClose: () => void;
  onSelectNotification: (item: NotificationItem) => void;
  onViewProfile: (userId: string) => void;
}

export const NotificationsPopover: React.FC<NotificationsPopoverProps> = ({
  currentUser,
  allUsers,
  notifications,
  onClose,
  onSelectNotification,
  onViewProfile,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement>(null);

  const lang = db.getLanguage();
  const isBn = lang === 'bn';
  const t = (k: any) => getTranslation(lang, k);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setShowHeaderMenu(false);
      }
    };
    if (showHeaderMenu) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showHeaderMenu]);

  const posts = db.getPosts();
  const groups = db.getGroups();

  const filtered =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const newItems = filtered.filter((n) => !n.read);
  const earlierItems = filtered.filter((n) => n.read);

  const getUser = (id: string) => allUsers.find((u) => u.id === id);

  const formatTimestamp = (isoDate: string) => {
    const diffMs = Date.now() - new Date(isoDate).getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    if (diffMins < 1) return isBn ? 'এইমাত্র' : 'Just now';
    if (diffMins < 60) return isBn ? `${diffMins} মিনিট আগে` : `${diffMins}m`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return isBn ? `${diffHours} ঘণ্টা আগে` : `${diffHours}h`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return isBn ? `${diffDays} দিন আগে` : `${diffDays}d`;
    const diffWeeks = Math.floor(diffDays / 7);
    return isBn ? `${diffWeeks} সপ্তাহ আগে` : `${diffWeeks}w`;
  };

  const renderBadgeIcon = (item: NotificationItem) => {
    switch (item.type) {
      case 'friend_request':
      case 'user_follow':
        return (
          <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#1877F2] text-white flex items-center justify-center shadow-md ring-2 ring-[#242526]">
            {item.type === 'friend_request' ? (
              <UserPlus className="w-3.5 h-3.5 fill-white" />
            ) : (
              <UserCheck className="w-3.5 h-3.5" />
            )}
          </div>
        );
      case 'friend_accept':
        return (
          <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#1877F2] text-white flex items-center justify-center shadow-md ring-2 ring-[#242526]">
            <Users className="w-3.5 h-3.5 fill-white" />
          </div>
        );
      case 'post_like':
        if (item.targetView === 'stars') {
          return (
            <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-md ring-2 ring-[#242526]">
              <Sparkles className="w-3.5 h-3.5 fill-white" />
            </div>
          );
        }
        return (
          <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-gradient-to-b from-[#FF6680] to-[#E61739] text-white flex items-center justify-center shadow-md ring-2 ring-[#242526]">
            <Heart className="w-3.5 h-3.5 fill-white stroke-none" />
          </div>
        );
      case 'post_comment':
        return (
          <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#45BD62] text-white flex items-center justify-center shadow-md ring-2 ring-[#242526]">
            <MessageCircle className="w-3.5 h-3.5 fill-white stroke-none" />
          </div>
        );
      case 'group_invite':
      case 'group_post':
        return (
          <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#2ABBA7] text-white flex items-center justify-center shadow-md ring-2 ring-[#242526]">
            <Users className="w-3.5 h-3.5" />
          </div>
        );
      case 'payment_approved':
        return (
          <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#45BD62] text-white flex items-center justify-center shadow-md ring-2 ring-[#242526]">
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
        );
      case 'payment_rejected':
        return (
          <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#F02849] text-white flex items-center justify-center shadow-md ring-2 ring-[#242526]">
            <AlertCircle className="w-3.5 h-3.5" />
          </div>
        );
      default:
        return (
          <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#1877F2] text-white flex items-center justify-center shadow-md ring-2 ring-[#242526]">
            <ThumbsUp className="w-3.5 h-3.5 fill-white stroke-none" />
          </div>
        );
    }
  };

  const renderNotificationMessage = (item: NotificationItem) => {
    if (item.type === 'payment_approved' || item.type === 'payment_rejected') {
      if (item.customText) return item.customText;
      if (item.type === 'payment_approved') {
        return isBn
          ? 'আপনার পেমেন্ট স্ক্রিনশট যাচাই করে অ্যাপ্রুভ করা হয়েছে।'
          : 'verified and approved your payment.';
      }
      return isBn
        ? 'আপনার পেমেন্ট অ্যাপ্রুভ করা হয়নি। বিস্তারিত দেখুন।'
        : 'could not approve your payment. Tap to review.';
    }

    if (item.type === 'friend_accept' && item.customText && !item.targetView) {
      return isBn
        ? `একটি ঘোষণা প্রকাশ করেছেন: "${item.customText}"`
        : `posted an announcement: "${item.customText}"`;
    }

    if (item.customText) {
      return item.customText;
    }

    if (isBn) {
      switch (item.type) {
        case 'friend_request':
          return 'আপনাকে ফ্রেন্ড রিকোয়েস্ট পাঠিয়েছেন।';
        case 'friend_accept':
          return 'আপনার ফ্রেন্ড রিকোয়েস্ট গ্রহণ করেছেন।';
        case 'user_follow':
          return 'আপনাকে ফলো করা শুরু করেছেন।';
        case 'post_like':
          return 'আপনার পোস্টে রিয়্যাক্ট করেছেন।';
        case 'post_comment':
          return 'আপনার পোস্টে কমেন্ট করেছেন।';
        case 'group_invite':
          return 'আপনাকে একটি গ্রুপে যোগ দেওয়ার আমন্ত্রণ জানিয়েছেন।';
        case 'group_post':
          return 'গ্রুপে একটি নতুন পোস্ট শেয়ার করেছেন।';
      }
    }
    switch (item.type) {
      case 'friend_request':
        return 'sent you a friend request.';
      case 'friend_accept':
        return 'accepted your friend request.';
      case 'user_follow':
        return 'started following you.';
      case 'post_like':
        return 'reacted to your post.';
      case 'post_comment':
        return 'commented on your post.';
      case 'group_invite':
        return 'invited you to join a group.';
      case 'group_post':
        return 'posted in a group you joined.';
    }
  };

  const getInlinePreviewText = (item: NotificationItem): string | null => {
    const relatedPost = item.postId ? posts.find((p) => p.id === item.postId) : undefined;
    const relatedGroup = item.groupId ? groups.find((g) => g.id === item.groupId) : undefined;

    if (relatedPost && item.commentId) {
      for (const c of relatedPost.comments) {
        if (c.id === item.commentId) return `"${c.text}"`;
        const rep = c.replies?.find((r) => r.id === item.commentId);
        if (rep) return `"${rep.text}"`;
      }
    }

    if (relatedPost) {
      const clean = (relatedPost.videoTitle || relatedPost.content || '')
        .replace(/^🎬\s*#Reels\s*/i, '')
        .replace(/^📺\s*#Video\s*(\[[^\]]+\])?\s*/i, '')
        .trim();
      if (clean) {
        return `"${clean.slice(0, 65)}${clean.length > 65 ? '...' : ''}"`;
      }
    }

    if (relatedGroup) {
      return relatedGroup.name;
    }

    return null;
  };

  const renderRow = (item: NotificationItem) => {
    const sender = getUser(item.senderId);
    const preview = getInlinePreviewText(item);
    const hasPendingRequest =
      item.type === 'friend_request' &&
      currentUser.pendingIncomingRequestIds.includes(item.senderId);

    return (
      <div
        key={item.id}
        onClick={() => {
          db.markNotificationRead(item.id);
          onSelectNotification(item);
        }}
        className="px-2 py-2 mx-2 rounded-lg flex items-start gap-3 hover:bg-[#3A3B3C]/75 transition-colors cursor-pointer group"
      >
        {/* Facebook 56px Circular Avatar + 28px Badge */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            db.markNotificationRead(item.id);
            if (sender) {
              onViewProfile(sender.id);
            } else {
              onSelectNotification(item);
            }
          }}
          title={sender ? sender.name : undefined}
          className="relative shrink-0 cursor-pointer mt-0.5"
        >
          <img
            src={
              sender?.avatar ||
              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120'
            }
            alt={sender?.name || 'User'}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full object-cover bg-[#3A3B3C]"
          />
          {renderBadgeIcon(item)}
        </button>

        {/* Facebook Notification Copy + Timestamp + Confirm/Delete */}
        <div className="flex-1 min-w-0 pr-1">
          <p
            className={`text-[14px] leading-[1.35] line-clamp-3 ${
              !item.read ? 'text-[#E4E6EB]' : 'text-[#B0B3B8]'
            }`}
          >
            <strong className="font-semibold text-[#E4E6EB]">
              {sender?.name || 'Juktora'}
            </strong>{' '}
            <span>{renderNotificationMessage(item)}</span>
            {preview && (
              <span className="text-[#B0B3B8]"> {preview}</span>
            )}
          </p>

          <span
            className={`text-[12px] block mt-1 tabular-nums ${
              !item.read
                ? 'text-[#2E89FF] font-semibold'
                : 'text-[#B0B3B8] font-normal'
            }`}
          >
            {formatTimestamp(item.createdAt)}
          </span>

          {hasPendingRequest && (
            <div
              className="flex items-center gap-2 mt-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  db.acceptFriendRequest(item.senderId);
                  db.markNotificationRead(item.id);
                }}
                className="flex-1 sm:flex-none px-5 py-1.5 bg-[#1877F2] hover:bg-[#166FE5] text-white text-[13px] font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {t('confirm')}
              </button>
              <button
                type="button"
                onClick={() => {
                  db.deleteFriendRequest(item.senderId);
                  db.markNotificationRead(item.id);
                }}
                className="flex-1 sm:flex-none px-5 py-1.5 bg-[#3A3B3C] hover:bg-[#4E4F50] text-[#E4E6EB] text-[13px] font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {t('delete')}
              </button>
            </div>
          )}
        </div>

        {/* Right Unread Blue Dot (Authentic Facebook) */}
        <div className="w-4 flex items-center justify-center self-center shrink-0">
          {!item.read && (
            <span className="w-3 h-3 rounded-full bg-[#2E89FF] block" />
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Transparent click-away backdrop so the page behind stays visible just like Facebook */}
      <div
        onClick={onClose}
        className="fixed inset-0 z-40"
        aria-hidden="true"
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed top-14 right-2 sm:right-4 w-[calc(100vw-16px)] sm:w-[388px] max-h-[calc(100dvh-124px)] lg:max-h-[calc(100vh-72px)] bg-[#242526] rounded-xl shadow-[0_12px_28px_0_rgba(0,0,0,0.55),0_2px_4px_0_rgba(0,0,0,0.35)] border border-[#3E4042] z-50 overflow-hidden flex flex-col select-none animate-in fade-in slide-in-from-top-2 duration-150"
      >
        {/* Top Facebook Notifications Header */}
        <div className="px-4 pt-3.5 pb-2 flex items-center justify-between">
          <h2 className="text-[22px] font-bold text-[#E4E6EB] tracking-tight leading-none">
            {t('notifications')}
          </h2>

          <div ref={headerMenuRef} className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowHeaderMenu((v) => !v)}
              title={isBn ? 'নোটিফিকেশন অপশন' : 'Notification options'}
              className="w-8 h-8 rounded-full hover:bg-[#3A3B3C] text-[#B0B3B8] hover:text-[#E4E6EB] flex items-center justify-center transition-colors cursor-pointer"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              title={isBn ? 'বন্ধ করুন' : 'Close'}
              className="lg:hidden w-8 h-8 rounded-full hover:bg-[#3A3B3C] text-[#B0B3B8] hover:text-[#E4E6EB] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {showHeaderMenu && (
              <div className="absolute right-0 top-9 w-60 bg-[#242526] border border-[#3E4042] rounded-xl shadow-2xl p-1.5 z-20">
                <button
                  type="button"
                  onClick={() => {
                    db.markAllNotificationsRead();
                    setShowHeaderMenu(false);
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-[#3A3B3C] text-left text-[13px] font-semibold text-[#E4E6EB] flex items-center gap-2.5 cursor-pointer"
                >
                  <Check className="w-4 h-4 text-[#2E89FF]" />
                  <span>{t('markAllRead')}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Facebook All / Unread Filter Pills */}
        <div className="px-4 pb-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3.5 py-1.5 rounded-full text-[14px] font-semibold transition-colors cursor-pointer ${
              filter === 'all'
                ? 'bg-[#263951] text-[#4599FF]'
                : 'text-[#E4E6EB] hover:bg-[#3A3B3C]'
            }`}
          >
            {t('all')}
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`px-3.5 py-1.5 rounded-full text-[14px] font-semibold transition-colors cursor-pointer ${
              filter === 'unread'
                ? 'bg-[#263951] text-[#4599FF]'
                : 'text-[#E4E6EB] hover:bg-[#3A3B3C]'
            }`}
          >
            {t('unread')}
          </button>
        </div>

        {/* Scrollable Facebook Grouped Feed: New & Earlier */}
        <div className="flex-1 overflow-y-auto pb-3">
          {filtered.length === 0 ? (
            <div className="py-14 px-6 text-center flex flex-col items-center">
              <div className="w-14 h-14 rounded-full bg-[#3A3B3C] text-[#B0B3B8] flex items-center justify-center mb-3">
                <Bell className="w-7 h-7" />
              </div>
              <p className="text-[15px] font-bold text-[#E4E6EB]">
                {filter === 'unread'
                  ? isBn
                    ? 'কোনো অপঠিত নোটিফিকেশন নেই'
                    : 'You have no unread notifications'
                  : t('noNotifications')}
              </p>
              <p className="text-xs text-[#B0B3B8] mt-1">
                {isBn
                  ? 'নতুন রিয়্যাকশন, কমেন্ট বা ফ্রেন্ড রিকোয়েস্ট এলে এখানে দেখতে পাবেন।'
                  : 'When people react, comment, or connect with you, notifications appear here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {newItems.length > 0 && (
                <div>
                  <div className="px-4 py-1.5 flex items-center justify-between">
                    <span className="text-[16px] font-semibold text-[#E4E6EB]">
                      {isBn ? 'নতুন' : 'New'}
                    </span>
                    <button
                      type="button"
                      onClick={() => db.markAllNotificationsRead()}
                      className="text-[13px] font-normal text-[#4599FF] hover:bg-[#3A3B3C] px-2 py-1 rounded-md transition-colors cursor-pointer"
                    >
                      {t('markAllRead')}
                    </button>
                  </div>
                  <div className="space-y-0.5">{newItems.map(renderRow)}</div>
                </div>
              )}

              {earlierItems.length > 0 && (
                <div>
                  <div className="px-4 py-1.5 flex items-center justify-between">
                    <span className="text-[16px] font-semibold text-[#E4E6EB]">
                      {isBn ? 'আগের' : 'Earlier'}
                    </span>
                    {newItems.length === 0 && notifications.some((n) => !n.read) && (
                      <button
                        type="button"
                        onClick={() => db.markAllNotificationsRead()}
                        className="text-[13px] font-normal text-[#4599FF] hover:bg-[#3A3B3C] px-2 py-1 rounded-md transition-colors cursor-pointer"
                      >
                        {t('markAllRead')}
                      </button>
                    )}
                  </div>
                  <div className="space-y-0.5">{earlierItems.map(renderRow)}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

