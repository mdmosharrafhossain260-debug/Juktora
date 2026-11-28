import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Search,
  Phone,
  Video,
  Info,
  Send,
  ThumbsUp,
  Image as ImageIcon,
  Smile,
  Mic,
  MoreVertical,
  ArrowLeft,
  Circle,
  Palette,
  Trash2,
  Heart,
  Play,
  Pause,
  X,
  Settings,
  UserPlus,
  UserMinus,
  Users,
  Eye,
  EyeOff,
  Archive,
  Radio,
  MessageSquare,
  Shield,
  MessageCircle,
  HardDrive,
  Check,
  CheckCheck,
  Lock,
  Bell,
  BellOff,
  Sparkles,
  Plus,
  Pin,
  Download,
  ShieldAlert,
  PhoneIncoming,
  PhoneOff,
  Camera,
  MapPin,
  Copy,
  Crown,
  Edit3,
  LogOut,
  History,
  Link2,
  KeyRound,
  Timer,
  ShieldCheck,
  Monitor,
  Smartphone,
  RefreshCw,
} from 'lucide-react';
import { User, Conversation, Message, ZipAttachmentMeta, MeetInviteAttachment, CallMode } from '../types';
import { db, dbEventBus, ASSETS } from '../services/db';
import { CallModal, CallSignalIncoming, generateGoogleMeetCode } from './CallModal';
import { MessengerIcon, PremiumSendIcon } from './FacebookIcons';
import { VerifiedBadge } from './VerifiedBadge';
import { NewGroupChatIcon, ZipPinModal, ZipAttachmentCard } from './ZipVaultComponents';
import {
  useDecryptedMessageText,
  peekDecryptedText,
  getMessengerPasscodeConfig,
  saveMessengerPasscodeConfig,
  hashMessengerPasscode,
  verifyMessengerPasscode,
  computeConversationSafetyKey,
  MessengerPasscodeConfig,
} from '../utils/securityVault';
import { useOfflineMediaUrl } from '../services/offlineMediaCache';
import {
  useAntiCaptureGuard,
  suspendAntiCaptureTemporarily,
  isMessengerScreenshotGuardEnabled,
  setMessengerScreenshotGuardEnabled,
} from '../utils/antiCaptureGuard';
import { extractExternalUrls } from '../utils/externalLinkGuard';
import { ExternalLinkPaymentModal } from './ExternalLinkPaymentModal';
import { DirectCameraModal } from './DirectCameraModal';
import { QuickReactionEmojiPicker } from './QuickReactionEmojiPicker';
import { LiveLocationMessageCard, shareMessengerLiveLocation } from './LiveLocationMessageCard';
import {
  startCrossAppFloatingBubble,
  stopCrossAppFloatingBubble,
  isFloatingOverlayActive,
  isCrossAppOverlaySupported,
} from '../utils/floatingOverlayPip';
import {
  playLoudMessengerAlert,
  unlockMessengerAudioNow,
} from '../utils/messengerAlertSound';

const RECENT_MESSAGES_PAGE_SIZE = 25;

interface MessengerViewProps {
  currentUser: User;
  allUsers: User[];
  initialContactId?: string;
  onBackToFeed: () => void;
  incomingCallOffer?: {
    contact: User;
    isVideo: boolean;
    signal: CallSignalIncoming;
  } | null;
  onAcceptIncomingCall?: () => void;
  onDeclineIncomingCall?: () => void;
  onStartGlobalCall?: (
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
  ) => void;
  onViewProfile?: (userId: string) => void;
}

const CHAT_THEMES: Record<string, { bg: string; bubble: string; text: string }> = {
  blue: { bg: 'bg-[#1877F2]', bubble: 'bg-[#1877F2] text-white', text: 'text-[#1877F2]' },
  gradient: { bg: 'bg-gradient-to-r from-purple-600 to-indigo-600', bubble: 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white', text: 'text-indigo-400' },
  sunset: { bg: 'bg-gradient-to-r from-rose-500 to-amber-500', bubble: 'bg-gradient-to-r from-rose-500 to-amber-500 text-white', text: 'text-rose-400' },
  emerald: { bg: 'bg-gradient-to-r from-emerald-600 to-teal-600', bubble: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white', text: 'text-emerald-400' },
};

const MESSAGE_EMOJIS = ['❤️', '😆', '😮', '😢', '😡', '👍'];

const COMPOSER_EMOJIS = [
  '😀', '😂', '🤣', '🥰', '😍', '🤩', '😎', '😊',
  '😉', '🤔', '😮', '😢', '😭', '😡', '🥳', '🤗',
  '❤️', '🔥', '👏', '🙌', '👍', '👌', '🎉', '💯',
  '✨', '🌹', '🙏', '🤝', '💪', '⚡', '💖', '🌟',
];

const QUICK_REACTION_OPTIONS = [
  '👍', '❤️', '🔥', '😂', '🥰', '😮', '🙌', '🎉', '💯', '🌹', '⚡', '🙏',
];

const CHAT_THEME_LABELS: Record<string, { en: string; bn: string }> = {
  blue: { en: 'Classic Messenger Blue', bn: 'ক্লাসিক মেসেঞ্জার ব্লু' },
  gradient: { en: 'Berry Violet', bn: 'বেরি ভায়োলেট' },
  sunset: { en: 'Sunset Glow', bn: 'সানসেট গ্লো' },
  emerald: { en: 'Emerald Mint', bn: 'এমেরাল্ড মিন্ট' },
};

const MessengerDeliveryBadge: React.FC<{
  stage: 'sent' | 'delivered' | 'read';
  isBn?: boolean;
}> = ({ stage, isBn = false }) => {
  if (stage === 'sent') {
    return (
      <span
        className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-slate-800 border border-slate-600/90 text-[10px] font-extrabold text-slate-100 leading-none tracking-tight shrink-0 select-none"
        title={isBn ? 'মেসেজ পাঠানো হয়েছে (Sent)' : 'Sent'}
      >
        Sent
      </span>
    );
  }

  if (stage === 'delivered') {
    return (
      <span
        className="w-4 h-4 rounded-full bg-[#1877F2] flex items-center justify-center shadow-xs shrink-0 select-none"
        title={isBn ? 'রিসিভারের আইডিতে পৌঁছেছে (Send / Delivered)' : 'Delivered'}
      >
        <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
      </span>
    );
  }

  return (
    <span
      className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center shadow-xs shrink-0 select-none"
      title={isBn ? 'রিসিভার মেসেজটি পড়েছেন (Read)' : 'Read'}
    >
      <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
    </span>
  );
};

const SidebarLastMessagePreview: React.FC<{
  conversationId: string;
  rawText?: string;
  fallbackText: string;
  unread: boolean;
  isFromMe?: boolean;
  isReceiverHidden?: boolean;
  hidePreview?: boolean;
  isBn?: boolean;
}> = ({
  conversationId,
  rawText,
  fallbackText,
  unread,
  isFromMe = false,
  isReceiverHidden = false,
  hidePreview = false,
  isBn = false,
}) => {
  const decrypted = useDecryptedMessageText(conversationId, rawText || '');
  const prefix = isFromMe && rawText ? (isBn ? 'আপনি: ' : 'You: ') : '';
  return (
    <span
      className={`text-[12px] leading-tight truncate block ${
        unread ? 'font-bold text-[#4599FF]' : 'text-slate-400'
      }`}
    >
      {hidePreview
        ? isBn
          ? '🔒 বার্তা লুকানো (Security)'
          : '🔒 Message hidden'
        : isReceiverHidden
        ? isBn
          ? '🔒 মিডিয়া ভিউ বন্ধ'
          : '🔒 Media hidden'
        : rawText
        ? `${prefix}${decrypted || '...'}`
        : fallbackText}
    </span>
  );
};

export const MessengerGroupAvatar: React.FC<{
  conv: Conversation;
  currentUserId: string;
  allUsers: User[];
  size?: 'sm' | 'md' | 'lg';
}> = ({ conv, currentUserId, allUsers, size = 'sm' }) => {
  const dimClass =
    size === 'lg' ? 'w-18 h-18' : size === 'md' ? 'w-11 h-11' : 'w-8 h-8';
  const subDimClass =
    size === 'lg' ? 'w-12 h-12' : size === 'md' ? 'w-7.5 h-7.5' : 'w-5.5 h-5.5';

  if (conv.groupAvatar) {
    return (
      <div className={`relative ${dimClass} rounded-full shrink-0`}>
        <img
          src={conv.groupAvatar}
          alt={conv.groupName || 'Group Chat'}
          referrerPolicy="no-referrer"
          className={`${dimClass} rounded-full object-cover ring-1.5 ring-[#1877F2]/40`}
        />
        {conv.activeMeet && (
          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#242526] animate-pulse" />
        )}
      </div>
    );
  }

  const otherMembers = conv.participantIds
    .filter((pid) => pid !== currentUserId)
    .map((pid) => allUsers.find((u) => u.id === pid) || db.getUser(pid))
    .filter((u): u is User => Boolean(u));

  const firstAvatar = otherMembers[0]?.avatar || db.getUser(currentUserId)?.avatar || '/pwa-192x192.png';
  const secondAvatar =
    otherMembers[1]?.avatar ||
    db.getUser(currentUserId)?.avatar ||
    otherMembers[0]?.avatar ||
    '/pwa-192x192.png';

  return (
    <div className={`relative ${dimClass} shrink-0 select-none`}>
      <img
        src={firstAvatar}
        alt=""
        referrerPolicy="no-referrer"
        className={`absolute top-0 right-0 ${subDimClass} rounded-full object-cover border border-[#242526]`}
      />
      <img
        src={secondAvatar}
        alt=""
        referrerPolicy="no-referrer"
        className={`absolute bottom-0 left-0 ${subDimClass} rounded-full object-cover border-2 border-[#242526] shadow-xs`}
      />
      {conv.activeMeet && (
        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#242526] animate-pulse" />
      )}
    </div>
  );
};

const MessengerMessageRow: React.FC<{
  msg: Message;
  isMe: boolean;
  isGroupChat?: boolean;
  senderName?: string;
  showSenderName?: boolean;
  showSenderAvatar?: boolean;
  seenByUsers?: User[];
  isActiveMeetLive?: boolean;
  deliveryStage?: 'sent' | 'delivered' | 'read';
  contactAvatar: string;
  bubbleClass: string;
  isBn: boolean;
  protectContent?: boolean;
  nowMs?: number;
  onReact: (msgId: string, emoji: string) => void;
  onDelete: (msgId: string) => void;
  onToggleReceiverView: (msgId: string, nextVal: boolean) => void;
  onToggleAllowDownload: (msgId: string, nextVal: boolean) => void;
  onJoinMeet?: (invite: MeetInviteAttachment) => void;
  onCopyMeetCode?: (code: string) => void;
  onViewProfile?: (userId: string) => void;
}> = ({
  msg,
  isMe,
  isGroupChat = false,
  senderName,
  showSenderName = false,
  showSenderAvatar = true,
  seenByUsers = [],
  isActiveMeetLive = false,
  deliveryStage,
  contactAvatar,
  bubbleClass,
  isBn,
  protectContent = false,
  nowMs = Date.now(),
  onReact,
  onDelete,
  onToggleReceiverView,
  onToggleAllowDownload,
  onJoinMeet,
  onCopyMeetCode,
  onViewProfile,
}) => {
  const plainText = useDecryptedMessageText(msg.conversationId, msg.text);
  const resolvedMediaUrl = useOfflineMediaUrl(msg.mediaUrl);
  const hasProtectedMedia = Boolean(msg.mediaUrl || msg.zipAttachment);
  const receiverCanView = msg.receiverCanView !== false;
  const canDownload = !protectContent && (isMe || Boolean(msg.allowDownload));
  const isVideoMedia =
    msg.mediaType === 'video' ||
    Boolean(msg.mediaUrl && /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(msg.mediaUrl));
  const expiryLeftSec =
    typeof msg.expiresAtMs === 'number'
      ? Math.max(0, Math.ceil((msg.expiresAtMs - nowMs) / 1000))
      : null;
  const expiryBadgeText =
    expiryLeftSec !== null
      ? expiryLeftSec >= 3600
        ? `${Math.ceil(expiryLeftSec / 3600)}h`
        : expiryLeftSec >= 60
        ? `${Math.ceil(expiryLeftSec / 60)}m`
        : `${expiryLeftSec}s`
      : null;

  // Authentic Messenger Centered Group System Activity Notice
  if (msg.isSystemNotice) {
    return (
      <div className="flex items-center justify-center py-1 px-4 text-center select-none">
        <span className="text-[11px] font-medium text-slate-400 max-w-md leading-snug">
          {plainText || msg.text}
        </span>
      </div>
    );
  }

  // Receiver cannot view photo/video/ZIP at all when sender turns viewing permission OFF
  if (!isMe && hasProtectedMedia && !receiverCanView) {
    return (
      <div className="flex items-end gap-2 justify-start">
        {showSenderAvatar ? (
          <button
            type="button"
            onClick={() => onViewProfile?.(msg.senderId)}
            className="cursor-pointer hover:opacity-85 transition-opacity shrink-0 mb-1"
            title="View profile"
          >
            <img
              src={contactAvatar}
              alt=""
              referrerPolicy="no-referrer"
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="w-7 h-7 rounded-full object-cover"
            />
          </button>
        ) : (
          <div className="w-7 shrink-0" />
        )}
        <div className="max-w-[82%] sm:max-w-[68%] rounded-2xl border border-amber-500/35 bg-slate-900/95 px-3.5 py-2.5 text-xs text-amber-200 flex items-center gap-2 shadow-xs">
          <EyeOff className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            {isBn
              ? 'প্রেরক এই মুহূর্তে ছবি/ভিডিওটি দেখার অনুমতি বন্ধ রেখেছেন'
              : 'Sender has turned off viewing permission for this photo/video'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-0.5">
      <div className={`flex items-end gap-2 group ${isMe ? 'justify-end' : 'justify-start'}`}>
        {!isMe &&
          (showSenderAvatar ? (
            <button
              type="button"
              onClick={() => onViewProfile?.(msg.senderId)}
              className="cursor-pointer hover:opacity-85 transition-opacity shrink-0 mb-1"
              title="View profile"
            >
              <img
                src={contactAvatar}
                alt=""
                referrerPolicy="no-referrer"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="w-7 h-7 rounded-full object-cover"
              />
            </button>
          ) : (
            <div className="w-7 shrink-0" />
          ))}

        <div className="max-w-[82%] sm:max-w-[68%] space-y-1">
          {!isMe && isGroupChat && showSenderName && senderName && (
            <button
              type="button"
              onClick={() => onViewProfile?.(msg.senderId)}
              className="text-[11px] font-semibold text-slate-400 pl-2.5 leading-none pb-0.5 hover:underline hover:text-white cursor-pointer text-left block"
            >
              {senderName}
            </button>
          )}

          {isMe && hasProtectedMedia && !receiverCanView && (
            <div className="flex items-center justify-end gap-1 text-[10px] font-bold text-amber-300">
              <EyeOff className="w-3 h-3" />
              <span>
                {isBn
                  ? 'রিসিভারের জন্য দেখা বন্ধ আছে'
                  : 'Hidden from receiver (View OFF)'}
              </span>
            </div>
          )}

          {/* Interactive Call / Juktora Meet Invite Card */}
          {msg.meetInvite && (() => {
            const isJuktoraMeetInvite = msg.meetInvite.callMode === 'juktora_meet';
            return (
              <div
                className={`rounded-2xl overflow-hidden border p-3.5 shadow-lg space-y-2.5 min-w-[240px] ${
                  isJuktoraMeetInvite
                    ? 'border-emerald-500/35 bg-gradient-to-br from-[#1f2937] via-[#18222f] to-[#111827]'
                    : 'border-[#0084FF]/40 bg-gradient-to-br from-[#1c2333] via-[#171d2b] to-[#111622]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${
                      isJuktoraMeetInvite
                        ? 'bg-emerald-500/20 border-emerald-400/35 text-emerald-300'
                        : 'bg-[#0084FF]/20 border-[#0084FF]/40 text-[#70B5FF]'
                    }`}
                  >
                    {msg.meetInvite.isVideo ? (
                      <Video className={`w-3 h-3 ${isJuktoraMeetInvite ? 'text-emerald-400' : 'text-[#4599FF]'}`} />
                    ) : (
                      <Phone className="w-3 h-3 text-[#4599FF]" />
                    )}
                    <span>
                      {isJuktoraMeetInvite
                        ? 'Juktora Meet'
                        : msg.meetInvite.isVideo
                        ? isBn
                          ? 'মেসেঞ্জার গ্রুপ ভিডিও কল'
                          : 'Messenger Group Video'
                        : isBn
                        ? 'মেসেঞ্জার গ্রুপ অডিও কল'
                        : 'Messenger Group Audio'}
                    </span>
                  </span>
                  {msg.meetInvite.endedAt && !isActiveMeetLive ? (
                    <span className="text-[10px] font-bold text-slate-400">
                      {isBn ? 'শেষ হয়েছে' : 'Ended'}
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-extrabold ${
                        isJuktoraMeetInvite ? 'text-emerald-400' : 'text-[#4599FF]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full animate-ping ${
                          isJuktoraMeetInvite ? 'bg-emerald-400' : 'bg-[#4599FF]'
                        }`}
                      />
                      <span>{isBn ? 'চলছে' : 'LIVE NOW'}</span>
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-sm font-extrabold text-white leading-snug">
                    {msg.meetInvite.title}
                  </p>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    {isBn
                      ? `শুরু করেছেন: ${msg.meetInvite.hostName}`
                      : `Started by ${msg.meetInvite.hostName}`}
                  </p>
                </div>

                {isJuktoraMeetInvite && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-black/35 border border-white/10">
                    <span className="text-xs font-mono font-bold text-[#8AB4F8]">
                      {msg.meetInvite.meetCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopyMeetCode?.(msg.meetInvite!.meetCode)}
                      className="text-[11px] font-bold text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{isBn ? 'কপি' : 'Copy'}</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onJoinMeet?.(msg.meetInvite!)}
                  className={`w-full py-2 px-3 rounded-xl active:scale-[0.99] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition-all ${
                    isJuktoraMeetInvite
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-gradient-to-r from-[#0084FF] to-[#8C30F5] hover:brightness-110'
                  }`}
                >
                  {msg.meetInvite.isVideo ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                  <span>
                    {isJuktoraMeetInvite
                      ? isBn
                        ? 'Juktora Meet-এ যোগ দিন'
                        : 'Join Juktora Meet'
                      : isBn
                      ? 'গ্রুপ কলে যোগ দিন'
                      : 'Join Group Call'}
                  </span>
                </button>
              </div>
            );
          })()}

        {msg.mediaUrl && (
          <div
            className={`rounded-2xl overflow-hidden border bg-black/50 relative group/media ${
              isMe && !receiverCanView
                ? 'border-amber-500/50 opacity-85'
                : 'border-slate-700/80'
            }`}
          >
            {isVideoMedia ? (
              <video
                src={resolvedMediaUrl || msg.mediaUrl}
                controls
                playsInline
                preload="metadata"
                disablePictureInPicture
                controlsList={
                  canDownload
                    ? 'nofullscreen noremoteplayback'
                    : 'nodownload nofullscreen noremoteplayback'
                }
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="max-h-80 w-auto max-w-full object-contain bg-black"
              />
            ) : (
              <img
                src={resolvedMediaUrl || msg.mediaUrl}
                alt="Original attachment"
                loading="lazy"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="max-h-80 w-auto max-w-full object-contain select-none"
              />
            )}
            {canDownload ? (
              <a
                href={resolvedMediaUrl || msg.mediaUrl}
                download={`juktora_original_${msg.id}`}
                className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-black/75 hover:bg-black text-[10px] font-bold text-white flex items-center gap-1 opacity-0 group-hover/media:opacity-100 transition-opacity"
                title={isBn ? 'অরিজিনাল রেজোলিউশনে সেভ করুন' : 'Download Original Resolution'}
              >
                <Download className="w-3 h-3" />
                <span>HD</span>
              </a>
            ) : (
              <span
                className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-black/75 border border-white/10 text-[10px] font-bold text-amber-300 flex items-center gap-1 pointer-events-none"
                title={
                  isBn
                    ? 'প্রেরকের অনুমতি ছাড়া ডাউনলোড করা যাবে না'
                    : 'Download disabled by sender'
                }
              >
                <Lock className="w-3 h-3" />
                <span>{isBn ? 'ডাউনলোড বন্ধ' : 'No Download'}</span>
              </span>
            )}
          </div>
        )}

        {msg.liveLocation && (
          <LiveLocationMessageCard
            conversationId={msg.conversationId}
            messageId={msg.id}
            liveLocation={msg.liveLocation}
            isMe={isMe}
            isBn={isBn}
          />
        )}

        {msg.zipAttachment && (
          <ZipAttachmentCard
            attachment={msg.zipAttachment}
            isBn={isBn}
            compact
            canDownload={canDownload}
          />
        )}

        {/* Sender Live Controls for Sent Photos / Videos / ZIPs (Non-deletable, Sender-Controlled ON/OFF) */}
        {isMe && hasProtectedMedia && (
          <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => onToggleReceiverView(msg.id, !receiverCanView)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                receiverCanView
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-amber-500/20 border-amber-500/45 text-amber-300 hover:bg-amber-500/30'
              }`}
              title={
                isBn
                  ? 'রিসিভার এই ছবি/ভিডিও দেখতে পারবে কিনা তা অন/অফ করুন'
                  : 'Control whether receiver can view this photo/video (ON/OFF)'
              }
            >
              {receiverCanView ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              <span>
                {receiverCanView
                  ? isBn
                    ? 'রিসিভার ভিউ: চালু'
                    : 'View: ON'
                  : isBn
                  ? 'রিসিভার ভিউ: বন্ধ'
                  : 'View: OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onToggleAllowDownload(msg.id, !msg.allowDownload)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                msg.allowDownload
                  ? 'bg-[#1877F2]/20 border-[#1877F2]/45 text-[#4599FF] hover:bg-[#1877F2]/30'
                  : 'bg-slate-800/90 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
              title={
                isBn
                  ? 'রিসিভার ডাউনলোড করতে পারবে কিনা তা অন/অফ করুন'
                  : 'Allow or block receiver from downloading this media'
              }
            >
              {msg.allowDownload ? (
                <Download className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span>
                {msg.allowDownload
                  ? isBn
                    ? 'ডাউনলোড: চালু'
                    : 'Download: ON'
                  : isBn
                  ? 'ডাউনলোড: বন্ধ'
                  : 'Download: OFF'}
              </span>
            </button>
          </div>
        )}

        {msg.callLog ? (
          <div
            className={`px-3.5 py-2.5 rounded-2xl border flex items-center gap-2.5 shadow-xs ${
              msg.callLog.status === 'missed'
                ? 'bg-slate-800/95 border-rose-500/35 text-white'
                : 'bg-slate-800/95 border-slate-700 text-white'
            }`}
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                msg.callLog.status === 'missed'
                  ? 'bg-rose-500/20 text-rose-400'
                  : 'bg-emerald-500/20 text-emerald-400'
              }`}
            >
              {msg.callLog.callType === 'video' ? (
                <Video className="w-4 h-4" />
              ) : msg.callLog.status === 'missed' ? (
                <PhoneOff className="w-4 h-4" />
              ) : (
                <Phone className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-[13px] font-bold leading-snug">
                {msg.callLog.callType === 'video'
                  ? isBn
                    ? 'ভিডিও কল'
                    : 'Video Call'
                  : isBn
                  ? 'অডিও কল'
                  : 'Audio Call'}
              </p>
              <p className="text-[11px] text-slate-400">
                {msg.callLog.status === 'missed'
                  ? isBn
                    ? 'মিসড / ফিল্টার করা কল'
                    : 'Missed / Filtered call'
                  : msg.callLog.durationSec
                  ? `${Math.floor(msg.callLog.durationSec / 60)}:${String(
                      msg.callLog.durationSec % 60
                    ).padStart(2, '0')}`
                  : isBn
                  ? 'কল শেষ হয়েছে'
                  : 'Call ended'}{' '}
                · {msg.createdAt}
              </p>
            </div>
          </div>
        ) : !msg.meetInvite &&
          ((plainText && (!msg.liveLocation || plainText !== '📍 Live Location')) || msg.audioUrl) ? (
          <div
            onCopy={(e) => {
              if (protectContent) e.preventDefault();
            }}
            onContextMenu={(e) => {
              if (protectContent) e.preventDefault();
            }}
            className={`p-3 rounded-2xl relative text-sm break-words ${
              protectContent ? 'select-none' : ''
            } ${
              isMe
                ? `${bubbleClass} rounded-br-xs shadow-xs`
                : 'bg-slate-800 text-white rounded-bl-xs shadow-xs border border-slate-700'
            }`}
          >
            {msg.audioUrl && (
              <div className="flex items-center gap-2 py-0.5 text-xs font-semibold">
                <Mic className="w-4 h-4 shrink-0" />
                <span>
                  {isBn ? 'ভয়েস মেসেজ' : 'Voice message'} ({msg.audioDuration || '0:05'})
                </span>
              </div>
            )}
            {plainText && (!msg.liveLocation || plainText !== '📍 Live Location') && (
              <p className="whitespace-pre-wrap">{plainText}</p>
            )}

            {expiryBadgeText && (
              <div
                className={`mt-1 flex items-center gap-1 text-[10px] font-bold ${
                  isMe ? 'text-white/80 justify-end' : 'text-amber-300'
                }`}
              >
                <Timer className="w-3 h-3 shrink-0" />
                <span>{expiryBadgeText}</span>
              </div>
            )}

            {msg.reactions && Object.keys(msg.reactions).length > 0 && (
              <div
                className={`absolute -bottom-2.5 ${
                  isMe ? 'right-2' : 'left-2'
                } bg-slate-900 border border-slate-700 px-1.5 py-0.5 rounded-full text-xs flex items-center gap-1 shadow-sm`}
              >
                {Array.from(new Set(Object.values(msg.reactions))).map((emoji, idx) => (
                  <span key={idx}>{emoji}</span>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* 3-Stage Outgoing Message Delivery Status: Sent -> Blue Circle Tick -> Green Circle Tick */}
        {isMe && deliveryStage && !isGroupChat && (
          <div className="flex items-center justify-end pt-0.5 pr-0.5 select-none">
            <MessengerDeliveryBadge stage={deliveryStage} isBn={isBn} />
          </div>
        )}

        {/* Group Chat Seen-By Mini Avatars (Authentic Messenger Style) */}
        {isGroupChat && seenByUsers.length > 0 && (
          <div className="flex items-center justify-end gap-1 pt-0.5 pr-0.5 select-none">
            {seenByUsers.slice(0, 5).map((u) => (
              <img
                key={u.id}
                src={u.avatar}
                alt={u.name}
                title={`Seen by ${u.name}`}
                referrerPolicy="no-referrer"
                className="w-3.5 h-3.5 rounded-full object-cover ring-1 ring-[#18191a]"
              />
            ))}
            {seenByUsers.length > 5 && (
              <span className="text-[10px] font-bold text-slate-400">
                +{seenByUsers.length - 5}
              </span>
            )}
          </div>
        )}
        {isGroupChat && isMe && seenByUsers.length === 0 && deliveryStage && (
          <div className="flex items-center justify-end pt-0.5 pr-0.5 select-none">
            <MessengerDeliveryBadge stage={deliveryStage} isBn={isBn} />
          </div>
        )}

        {/* Quick Reactions Bar on Hover (Sent photos/videos/ZIPs cannot be deleted) */}
        <div
          className={`opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 ${
            isMe ? 'justify-end' : 'justify-start'
          }`}
        >
          {MESSAGE_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onReact(msg.id, emoji)}
              className="p-1 hover:bg-slate-800 rounded-full text-xs cursor-pointer"
            >
              {emoji}
            </button>
          ))}
          {isMe && !hasProtectedMedia && (
            <button
              type="button"
              onClick={() => onDelete(msg.id)}
              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-red-400 rounded-full cursor-pointer"
              title="Unsend"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};

export const MessengerView: React.FC<MessengerViewProps> = ({
  currentUser,
  allUsers,
  initialContactId,
  onBackToFeed,
  incomingCallOffer,
  onAcceptIncomingCall,
  onDeclineIncomingCall,
  onStartGlobalCall,
  onViewProfile,
}) => {
  const [conversations, setConversations] = useState<Conversation[]>(() => db.getConversations());
  const [activeContactId, setActiveContactId] = useState<string>(() => {
    if (initialContactId) return initialContactId;
    if (typeof window !== 'undefined') {
      try {
        const chatParam = new URLSearchParams(window.location.search).get('chat');
        if (chatParam) return chatParam;
        const saved = sessionStorage.getItem('juktora_messenger_contact_v1');
        if (saved !== null && saved !== '') return saved;
      } catch {}
      if (window.innerWidth >= 1024) {
        return (
          allUsers.find((u) => u.id !== currentUser.id && !db.isMessengerUserIgnored(u.id))?.id || ''
        );
      }
    }
    return '';
  });

  useEffect(() => {
    if (initialContactId) {
      setActiveContactId(initialContactId);
      setIsSettingsViewOpen(false);
    }
  }, [initialContactId]);

  useEffect(() => {
    try {
      sessionStorage.setItem('juktora_messenger_contact_v1', activeContactId || '');
    } catch {}
  }, [activeContactId]);
  // Synchronously initialize recent messages for activeContactId so first paint NEVER starts empty at scrollTop=0!
  const [messages, setMessages] = useState<Message[]>(() => {
    if (!activeContactId) return [];
    const conv = db.getOrCreateConversation(activeContactId);
    return db.getMessages(conv.id);
  });
  const [visibleMessageLimit, setVisibleMessageLimit] = useState<number>(RECENT_MESSAGES_PAGE_SIZE);
  const [, setSyncVersion] = useState(0);
  const [inputText, setInputText] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [inChatSearch, setInChatSearch] = useState('');
  const [showInChatSearch, setShowInChatSearch] = useState(false);
  const [showChatInfoModal, setShowChatInfoModal] = useState(false);
  const [customizeSection, setCustomizeSection] = useState<'none' | 'theme' | 'quick_reaction'>(
    'none'
  );
  const [activeCall, setActiveCall] = useState<{
    isVideo: boolean;
    callMode?: CallMode;
    groupConvId?: string;
    presetCallId?: string;
    presetMeetCode?: string;
    joinExistingMeet?: boolean;
  } | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  // Hidden Active Members state (user can hide anyone they want)
  const [hiddenActiveMemberIds, setHiddenActiveMemberIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('juktora_hidden_active_users');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Settings, Group Creation & Juktora Meet Hub Modals
  const [isSettingsViewOpen, setIsSettingsViewOpen] = useState(false);
  const [activeSettingsTab, setActiveSettingsTab] = useState<
    'main' | 'archive' | 'active_status' | 'requests' | 'spam' | 'privacy' | 'bubbles' | 'storage'
  >('main');
  const [isNewGroupModalOpen, setIsNewGroupModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupAvatarUrl, setNewGroupAvatarUrl] = useState<string>('');
  const [newGroupMemberSearch, setNewGroupMemberSearch] = useState('');
  const [selectedGroupMemberIds, setSelectedGroupMemberIds] = useState<string[]>([]);
  const [isUploadingGroupPhoto, setIsUploadingGroupPhoto] = useState(false);

  // Group Chat Info & Management States
  const [isEditingGroupName, setIsEditingGroupName] = useState(false);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [isEditingGroupDesc, setIsEditingGroupDesc] = useState(false);
  const [editingGroupDesc, setEditingGroupDesc] = useState('');
  const [isEditingInviteCode, setIsEditingInviteCode] = useState(false);
  const [editingInviteCode, setEditingInviteCode] = useState('');
  const [showAddGroupMembersPanel, setShowAddGroupMembersPanel] = useState(false);
  const [addGroupMemberSearch, setAddGroupMemberSearch] = useState('');

  // Standalone Juktora Meet Hub Modal States
  const [isJoinMeetModalOpen, setIsJoinMeetModalOpen] = useState(false);
  const [joinMeetCodeInput, setJoinMeetCodeInput] = useState('');
  const [juktoraMeetTitleInput, setJuktoraMeetTitleInput] = useState('');
  const [createdMeetRoom, setCreatedMeetRoom] = useState<{
    callId: string;
    meetCode: string;
    title: string;
  } | null>(null);
  const [activeJuktoraMeets, setActiveJuktoraMeets] = useState<
    Array<{
      callId: string;
      meetCode: string;
      title: string;
      hostId: string;
      hostName: string;
      isVideo: boolean;
      participants: Array<{ id: string; name: string; avatar?: string }>;
    }>
  >([]);
  const [isLoadingActiveMeets, setIsLoadingActiveMeets] = useState(false);
  const [isJoiningMeetByCode, setIsJoiningMeetByCode] = useState(false);

  // Settings Options State
  const [showActiveStatus, setShowActiveStatus] = useState<boolean>(() => {
    const pref = localStorage.getItem('juktora_active_status');
    if (pref !== null) return pref === 'true';
    return currentUser.isActive ?? true;
  });
  const [enableBubbles, setEnableBubbles] = useState<boolean>(() => {
    return localStorage.getItem('juktora_chat_bubbles_enabled') !== 'false';
  });
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState<boolean>(() =>
    db.isReadReceiptsEnabled()
  );
  const [screenshotProtectionEnabled, setScreenshotProtectionEnabled] = useState<boolean>(() =>
    isMessengerScreenshotGuardEnabled()
  );
  // Telegram-Grade High Security States
  const [passcodeCfg, setPasscodeCfg] = useState<MessengerPasscodeConfig>(() =>
    getMessengerPasscodeConfig(currentUser.id)
  );
  const [isMessengerLocked, setIsMessengerLocked] = useState<boolean>(() =>
    Boolean(getMessengerPasscodeConfig(currentUser.id).enabled)
  );
  const [unlockPinInput, setUnlockPinInput] = useState('');
  const [unlockPinError, setUnlockPinError] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinSetupError, setPinSetupError] = useState('');
  const [showPinSetupBox, setShowPinSetupBox] = useState(false);
  const [nowClock, setNowClock] = useState(() => Date.now());
  const [safetyKeyModalData, setSafetyKeyModalData] = useState<{
    title: string;
    emojis: string[];
    hexBlocks: string[];
  } | null>(null);
  const [activeSessions, setActiveSessions] = useState<
    Array<{
      sessionId: string;
      deviceName: string;
      platform: string;
      lastActiveAt: string;
      ipHint?: string;
    }>
  >([]);
  const currentSessionIdRef = useRef<string>('');
  if (!currentSessionIdRef.current && typeof window !== 'undefined') {
    let sid = localStorage.getItem('juktora_tg_device_session_id');
    if (!sid) {
      sid = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem('juktora_tg_device_session_id', sid);
    }
    currentSessionIdRef.current = sid;
  }

  const [dataSaver, setDataSaver] = useState(false);
  const [autoDownload, setAutoDownload] = useState<'wifi' | 'all' | 'never'>('wifi');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isZipPinOpen, setIsZipPinOpen] = useState(false);
  const [isDirectCameraOpen, setIsDirectCameraOpen] = useState(false);
  const [showComposerPlusMenu, setShowComposerPlusMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isUploadingChatMedia, setIsUploadingChatMedia] = useState(false);
  const [pendingLinkModal, setPendingLinkModal] = useState<{
    urls: string[];
    onPaid: (permitToken: string) => void;
  } | null>(null);
  const isBn = db.getLanguage() === 'bn';

  const threadScrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatMediaInputRef = useRef<HTMLInputElement>(null);
  const newGroupPhotoInputRef = useRef<HTMLInputElement>(null);
  const editGroupPhotoInputRef = useRef<HTMLInputElement>(null);
  const chatTextInputRef = useRef<HTMLInputElement>(null);
  const emojiPopoverRef = useRef<HTMLDivElement>(null);
  const composerPlusMenuRef = useRef<HTMLDivElement>(null);
  const lastTailMsgIdRef = useRef<string>('');
  const activeConvOpenedSnapRef = useRef<string>('');
  const pendingPrependRestoreRef = useRef<{
    prevScrollHeight: number;
    prevScrollTop: number;
  } | null>(null);

  // Long-press on profile in Messenger -> Floating Ignore / Unignore Popup
  const [longPressTarget, setLongPressTarget] = useState<{
    user: User;
    x: number;
    y: number;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);
  const longPressMenuRef = useRef<HTMLDivElement | null>(null);

  const clearProfileLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartPosRef.current = null;
  };

  const openProfileLongPressMenu = (targetUser: User, clientX: number, clientY: number) => {
    const menuWidth = 256;
    const menuHeight = 235;
    const clampedX =
      typeof window !== 'undefined'
        ? Math.max(12, Math.min(clientX, window.innerWidth - menuWidth - 12))
        : clientX;
    const clampedY =
      typeof window !== 'undefined'
        ? Math.max(64, Math.min(clientY, window.innerHeight - menuHeight - 16))
        : clientY;
    setLongPressTarget({ user: targetUser, x: clampedX, y: clampedY });
  };

  const handleProfilePointerDown = (targetUser: User, e: React.PointerEvent) => {
    if (e.button !== undefined && e.button !== 0) return;
    clearProfileLongPress();
    longPressTriggeredRef.current = false;
    const startX = e.clientX;
    const startY = e.clientY;
    longPressStartPosRef.current = { x: startX, y: startY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      openProfileLongPressMenu(targetUser, startX, startY);
    }, 420);
  };

  const handleProfilePointerMove = (e: React.PointerEvent) => {
    if (!longPressStartPosRef.current || longPressTimerRef.current === null) return;
    const dx = Math.abs(e.clientX - longPressStartPosRef.current.x);
    const dy = Math.abs(e.clientY - longPressStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      clearProfileLongPress();
    }
  };

  useEffect(() => {
    if (!showEmojiPicker && !showComposerPlusMenu && !longPressTarget) return;
    const handleOutside = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (showEmojiPicker && !emojiPopoverRef.current?.contains(target)) {
        setShowEmojiPicker(false);
      }
      if (showComposerPlusMenu && !composerPlusMenuRef.current?.contains(target)) {
        setShowComposerPlusMenu(false);
      }
      if (longPressTarget && !longPressMenuRef.current?.contains(target)) {
        setLongPressTarget(null);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [showEmojiPicker, showComposerPlusMenu, longPressTarget]);

  const pushSublayerHistory = () => {
    window.dispatchEvent(new CustomEvent('juktora:push-sublayer'));
  };

  useEffect(() => {
    const onCloseSublayer = (ev: Event) => {
      if (isDirectCameraOpen) {
        ev.preventDefault();
        setIsDirectCameraOpen(false);
        return;
      }
      if (isZipPinOpen) {
        ev.preventDefault();
        setIsZipPinOpen(false);
        return;
      }
      if (isNewGroupModalOpen) {
        ev.preventDefault();
        setIsNewGroupModalOpen(false);
        return;
      }
      if (showChatInfoModal) {
        ev.preventDefault();
        setShowChatInfoModal(false);
        return;
      }
      if (showEmojiPicker) {
        ev.preventDefault();
        setShowEmojiPicker(false);
        return;
      }
      if (longPressTarget) {
        ev.preventDefault();
        setLongPressTarget(null);
        return;
      }
      if (isSettingsViewOpen && activeSettingsTab !== 'main') {
        ev.preventDefault();
        setActiveSettingsTab('main');
        return;
      }
      if (isSettingsViewOpen) {
        ev.preventDefault();
        setIsSettingsViewOpen(false);
        return;
      }
      if (activeContactId && typeof window !== 'undefined' && window.innerWidth < 768) {
        ev.preventDefault();
        setActiveContactId('');
      }
    };
    window.addEventListener('juktora:close-sublayer', onCloseSublayer);
    return () => window.removeEventListener('juktora:close-sublayer', onCloseSublayer);
  }, [
    isDirectCameraOpen,
    isZipPinOpen,
    isNewGroupModalOpen,
    showChatInfoModal,
    showEmojiPicker,
    longPressTarget,
    isSettingsViewOpen,
    activeSettingsTab,
    activeContactId,
  ]);

  const triggerToast = (msg: string, ms = 3200) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), ms);
  };

  // Heartbeat current encrypted session + auto-lock + self-destruct 1s clock
  const refreshSessions = async () => {
    try {
      const res = await fetch(`/api/messenger/sessions/${encodeURIComponent(currentUser.id)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.sessions)) setActiveSessions(json.sessions);
      }
    } catch {}
  };

  useEffect(() => {
    const sendHeartbeat = async () => {
      try {
        const res = await fetch('/api/messenger/sessions/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser.id,
            sessionId: currentSessionIdRef.current,
            deviceName:
              typeof navigator !== 'undefined'
                ? navigator.userAgent.slice(0, 110)
                : 'Juktora Browser',
            platform: typeof navigator !== 'undefined' ? navigator.platform || 'Web' : 'Web',
          }),
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.sessions)) setActiveSessions(json.sessions);
        }
      } catch {}
    };
    void sendHeartbeat();
    const syncCfg = () => setPasscodeCfg(getMessengerPasscodeConfig(currentUser.id));
    window.addEventListener('juktora:messenger-security-change', syncCfg);
    return () => window.removeEventListener('juktora:messenger-security-change', syncCfg);
  }, [currentUser.id]);

  // Inactivity Auto-Lock Timer
  useEffect(() => {
    if (!passcodeCfg.enabled || !passcodeCfg.autoLockSec || isMessengerLocked) return;
    let timer = window.setTimeout(() => {
      setIsMessengerLocked(true);
    }, passcodeCfg.autoLockSec * 1000);
    const bump = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setIsMessengerLocked(true);
      }, passcodeCfg.autoLockSec * 1000);
    };
    window.addEventListener('pointerdown', bump);
    window.addEventListener('keydown', bump);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('keydown', bump);
    };
  }, [passcodeCfg.enabled, passcodeCfg.autoLockSec, isMessengerLocked]);

  // Real-time disappearing message ticker
  useEffect(() => {
    const hasExpiring = messages.some((m) => typeof m.expiresAtMs === 'number');
    if (!hasExpiring) return;
    const t = window.setInterval(() => {
      setNowClock(Date.now());
      db.purgeExpiredMessages();
    }, 1000);
    return () => window.clearInterval(t);
  }, [messages]);

  const activeConvProtectContent = activeContactId
    ? Boolean(
        conversations.find(
          (c) =>
            c.id === activeContactId ||
            (!activeContactId.startsWith('group_chat_') &&
              c.participantIds.length === 2 &&
              c.participantIds.includes(activeContactId) &&
              c.participantIds.includes(currentUser.id))
        )?.protectContent
      )
    : false;

  const {
    isShieldActive,
    violationReason,
    dismissShield,
    protectedSurfaceProps,
  } = useAntiCaptureGuard({
    enabled: screenshotProtectionEnabled || activeConvProtectContent,
    mode: 'chat',
    isBn,
    onViolation: (reason) => triggerToast(reason, 3600),
  });

  const loadData = () => {
    const convs = db.getConversations();
    setConversations(convs);
    setSyncVersion((v) => v + 1);
    setReadReceiptsEnabled(db.isReadReceiptsEnabled());

    if (activeContactId) {
      const conv = db.getOrCreateConversation(activeContactId);
      const nextMsgs = db.getMessages(conv.id);
      setMessages(nextMsgs);
      if ((conv.unreadCount?.[currentUser.id] || 0) > 0) {
        db.markConversationRead(conv.id);
      }
    }
  };

  // Reset pagination window to ONLY the latest 25 messages whenever switching conversations!
  useLayoutEffect(() => {
    setVisibleMessageLimit(RECENT_MESSAGES_PAGE_SIZE);
    pendingPrependRestoreRef.current = null;
    activeConvOpenedSnapRef.current = '';
    setIsEditingGroupName(false);
    setShowAddGroupMembersPanel(false);
    if (activeContactId) {
      const conv = db.getOrCreateConversation(activeContactId);
      const initialMsgs = db.getMessages(conv.id);
      setMessages(initialMsgs);
      lastTailMsgIdRef.current = initialMsgs[initialMsgs.length - 1]?.id || '';
    } else {
      setMessages([]);
      lastTailMsgIdRef.current = '';
    }
  }, [activeContactId]);

  useEffect(() => {
    loadData();
    if (activeContactId) {
      const conv = db.getOrCreateConversation(activeContactId);
      db.markConversationRead(conv.id);
    }
    const unsub = dbEventBus.subscribe(loadData);
    return () => unsub();
  }, [activeContactId, currentUser.id]);

  // Messenger Instant Bottom Scroll (0ms before browser paint on open/switch, zero top-to-bottom animation, and rock-steady scroll preservation on Load Older Messages!)
  useLayoutEffect(() => {
    const el = threadScrollContainerRef.current;
    if (!el || !activeContactId) return;

    // 1. If user clicked "Load older messages", preserve exact visual reading position!
    if (pendingPrependRestoreRef.current) {
      const { prevScrollHeight, prevScrollTop } = pendingPrependRestoreRef.current;
      pendingPrependRestoreRef.current = null;
      const heightAdded = el.scrollHeight - prevScrollHeight;
      el.scrollTop = Math.max(0, prevScrollTop + heightAdded);
      return;
    }

    // 2. First render of this conversation: snap to the very bottom INSTANTLY before paint!
    if (activeConvOpenedSnapRef.current !== activeContactId) {
      el.scrollTop = el.scrollHeight;
      activeConvOpenedSnapRef.current = activeContactId;
      lastTailMsgIdRef.current = messages[messages.length - 1]?.id || '';
      return;
    }

    // 3. Subsequent message updates: ONLY scroll down if a brand-new message arrived at the tail!
    const latestMsg = messages[messages.length - 1];
    const latestId = latestMsg?.id || '';
    if (latestId && latestId !== lastTailMsgIdRef.current) {
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const sentByMe = latestMsg?.senderId === currentUser.id;
      lastTailMsgIdRef.current = latestId;
      if (sentByMe || distanceFromBottom < 220) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [activeContactId, messages, visibleMessageLimit, currentUser.id]);

  const handleLoadOlderMessages = () => {
    const el = threadScrollContainerRef.current;
    if (el) {
      pendingPrependRestoreRef.current = {
        prevScrollHeight: el.scrollHeight,
        prevScrollTop: el.scrollTop,
      };
    }
    setVisibleMessageLimit((prev) => prev + RECENT_MESSAGES_PAGE_SIZE);
  };

  // Voice recording timer
  useEffect(() => {
    let interval: any;
    if (isRecordingVoice) {
      interval = setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    } else {
      setRecordingSeconds(0);
    }
    return () => clearInterval(interval);
  }, [isRecordingVoice]);

  const toggleHideActiveMember = (userId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    let updated: string[];
    if (hiddenActiveMemberIds.includes(userId)) {
      updated = hiddenActiveMemberIds.filter((id) => id !== userId);
      triggerToast('Active contact shown in active list');
    } else {
      updated = [...hiddenActiveMemberIds, userId];
      triggerToast('Hidden from active list');
    }
    setHiddenActiveMemberIds(updated);
    localStorage.setItem('juktora_hidden_active_users', JSON.stringify(updated));
  };

  const handleNewGroupPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingGroupPhoto(true);
    try {
      const uploaded = await db.uploadMediaFile(file, file.name);
      setNewGroupAvatarUrl(uploaded);
    } catch {
      triggerToast(isBn ? 'গ্রুপের ছবি আপলোড করা যায়নি' : 'Could not upload group photo');
    } finally {
      setIsUploadingGroupPhoto(false);
    }
  };

  const handleEditGroupPhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeGroupConv) return;
    setIsUploadingGroupPhoto(true);
    try {
      const uploaded = await db.uploadMediaFile(file, file.name);
      db.updateGroupConversationInfo(activeGroupConv.id, { groupAvatar: uploaded });
      triggerToast(isBn ? 'গ্রুপের ছবি পরিবর্তন করা হয়েছে' : 'Group photo updated');
    } catch {
      triggerToast(isBn ? 'গ্রুপের ছবি পরিবর্তন করা যায়নি' : 'Could not update group photo');
    } finally {
      setIsUploadingGroupPhoto(false);
    }
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim() || selectedGroupMemberIds.length === 0) return;

    const created = db.createGroupConversation(
      newGroupName.trim(),
      selectedGroupMemberIds,
      newGroupAvatarUrl || undefined
    );
    if (!created) return;

    setIsNewGroupModalOpen(false);
    setNewGroupName('');
    setNewGroupAvatarUrl('');
    setNewGroupMemberSearch('');
    setSelectedGroupMemberIds([]);
    setActiveContactId(created.id);
    triggerToast(
      isBn ? 'মেসেঞ্জার গ্রুপ চ্যাট তৈরি হয়েছে! 🎉' : 'Messenger group chat created! 🎉'
    );
    loadData();
  };

  const activeGroupConv = activeContactId.startsWith('group_chat_')
    ? conversations.find((c) => c.id === activeContactId)
    : undefined;
  const directContact = allUsers.find((u) => u.id === activeContactId);
  const activeGroupOnlineCount = activeGroupConv
    ? activeGroupConv.participantIds.filter((pid) => {
        if (pid === currentUser.id) return true;
        const u = allUsers.find((x) => x.id === pid) || db.getUser(pid);
        return Boolean(u?.isActive);
      }).length
    : 0;
  const activeContact: User | undefined =
    directContact ||
    (activeGroupConv
      ? {
          id: activeGroupConv.id,
          name: activeGroupConv.groupName || 'Group Chat',
          username: activeGroupConv.id,
          avatar:
            activeGroupConv.groupAvatar ||
            allUsers.find(
              (u) => u.id !== currentUser.id && activeGroupConv.participantIds.includes(u.id)
            )?.avatar ||
            currentUser.avatar,
          coverPhoto: currentUser.coverPhoto,
          bio: `${activeGroupConv.participantIds.length} members`,
          location: '',
          joinedDate: '',
          lastActive: `${activeGroupConv.participantIds.length} members · ${activeGroupOnlineCount} active`,
          friendIds: [],
          pendingIncomingRequestIds: [],
          pendingOutgoingRequestIds: [],
          isActive: activeGroupOnlineCount > 1,
        }
      : undefined);
  const currentConv = activeContactId ? db.getOrCreateConversation(activeContactId) : null;
  const currentThemeKey = currentConv?.theme || 'blue';
  const currentTheme = CHAT_THEMES[currentThemeKey] || CHAT_THEMES.blue;

  // Start or Join Integrated Messenger Group Call (Audio or Video) for a Group Chat!
  const handleStartOrJoinGroupMeet = (
    conv: Conversation,
    forceJoinInvite?: MeetInviteAttachment,
    requestedIsVideo = true
  ) => {
    const existingActive = conv.activeMeet;
    const isJoiningExisting = Boolean(forceJoinInvite || existingActive);
    const callId =
      forceJoinInvite?.callId ||
      existingActive?.callId ||
      `mgrp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const meetCode =
      forceJoinInvite?.meetCode || existingActive?.meetCode || generateGoogleMeetCode();
    const isVideoCall = forceJoinInvite
      ? Boolean(forceJoinInvite.isVideo)
      : existingActive
      ? Boolean(existingActive.isVideo)
      : requestedIsVideo;
    const callTitle =
      forceJoinInvite?.title ||
      existingActive?.title ||
      conv.groupName ||
      'Messenger Group Call';

    const groupPeers = conv.participantIds
      .filter((pid) => pid !== currentUser.id)
      .map((pid) => allUsers.find((u) => u.id === pid) || db.getUser(pid))
      .filter((u): u is User => Boolean(u));

    const primaryTarget = groupPeers[0] || currentUser;

    // When starting a brand-new Messenger Group Call, set activeMeet on the group AND post an interactive Group Call card in chat!
    if (!isJoiningExisting) {
      const nowIso = new Date().toISOString();
      db.setGroupActiveMeet(conv.id, {
        callId,
        meetCode,
        hostId: currentUser.id,
        hostName: currentUser.name,
        title: callTitle,
        isVideo: isVideoCall,
        startedAt: nowIso,
        participantIds: [currentUser.id],
        callMode: 'messenger_group',
      });
      db.sendMessage(
        currentUser.id,
        conv.id,
        isVideoCall
          ? `📹 Started a Messenger Group Video Call`
          : `📞 Started a Messenger Group Audio Call`,
        undefined,
        undefined,
        undefined,
        {
          meetInvite: {
            callId,
            meetCode,
            title: callTitle,
            hostId: currentUser.id,
            hostName: currentUser.name,
            isVideo: isVideoCall,
            startedAt: nowIso,
            callMode: 'messenger_group',
          },
        }
      );
    }

    if (onStartGlobalCall) {
      onStartGlobalCall(primaryTarget, isVideoCall, isJoiningExisting ? undefined : groupPeers, callTitle, {
        groupConvId: conv.id,
        presetCallId: callId,
        presetMeetCode: meetCode,
        joinExistingMeet: isJoiningExisting,
        callMode: 'messenger_group',
      });
    } else {
      setActiveCall({
        isVideo: isVideoCall,
        callMode: 'messenger_group',
        groupConvId: conv.id,
        presetCallId: callId,
        presetMeetCode: meetCode,
        joinExistingMeet: isJoiningExisting,
      });
    }
  };

  const refreshActiveJuktoraMeets = async () => {
    setIsLoadingActiveMeets(true);
    try {
      const res = await fetch('/api/meets/active');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.meets)) {
          setActiveJuktoraMeets(data.meets);
        }
      }
    } catch {}
    setIsLoadingActiveMeets(false);
  };

  useEffect(() => {
    if (isJoinMeetModalOpen) {
      void refreshActiveJuktoraMeets();
    }
  }, [isJoinMeetModalOpen]);

  const extractMeetCodeFromInput = (rawInput: string): string => {
    const trimmed = rawInput.trim();
    if (!trimmed) return '';
    try {
      if (trimmed.includes('meet=')) {
        const idx = trimmed.indexOf('meet=');
        const sub = trimmed.slice(idx + 5).split('&')[0];
        if (sub) return decodeURIComponent(sub).trim();
      }
    } catch {}
    const match = trimmed.match(/[a-z0-9]{3}-[a-z0-9]{4}-[a-z0-9]{3}/i);
    if (match) return match[0].toLowerCase();
    return trimmed;
  };

  // Join any Juktora Meet room by entering its xxx-xxxx-xxx code or invite link
  const handleJoinMeetByCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = extractMeetCodeFromInput(joinMeetCodeInput);
    if (!raw) return;
    setIsJoiningMeetByCode(true);
    try {
      const res = await fetch(`/api/meets/lookup/${encodeURIComponent(raw)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && data.meet) {
          const hostUser =
            allUsers.find((u) => u.id === data.meet.hostId) ||
            db.getUser(data.meet.hostId) ||
            currentUser;
          const resolvedMode: CallMode =
            data.meet.callMode || (data.meet.groupConvId ? 'messenger_group' : 'juktora_meet');
          setIsJoinMeetModalOpen(false);
          setJoinMeetCodeInput('');
          if (onStartGlobalCall) {
            onStartGlobalCall(hostUser, data.meet.isVideo ?? true, undefined, data.meet.title || 'Juktora Meet', {
              groupConvId: data.meet.groupConvId,
              presetCallId: data.meet.callId,
              presetMeetCode: data.meet.meetCode,
              joinExistingMeet: true,
              callMode: resolvedMode,
            });
          } else {
            setActiveCall({
              isVideo: data.meet.isVideo ?? true,
              callMode: resolvedMode,
              groupConvId: data.meet.groupConvId,
              presetCallId: data.meet.callId,
              presetMeetCode: data.meet.meetCode,
              joinExistingMeet: true,
            });
          }
          return;
        }
      }
      triggerToast(
        isBn
          ? 'এই কোডে কোনো সক্রিয় যুক্তরা মিট পাওয়া যায়নি। কোড বা লিংকটি আবার যাচাই করুন।'
          : 'No active Juktora Meet found with that code.'
      );
    } catch {
      triggerToast(isBn ? 'মিটিংয়ে যুক্ত হওয়া যায়নি' : 'Could not join Juktora Meet');
    } finally {
      setIsJoiningMeetByCode(false);
    }
  };

  const canMessageDirectTarget = React.useMemo(() => {
    if (!activeContactId) return { allowed: true, reasonBn: '', reasonEn: '' };
    return db.canMessageUser(currentUser.id, activeContactId);
  }, [activeContactId, currentUser.id, allUsers]);

  const handleSend = (textToSend?: string, mediaUrl?: string, audioUrl?: string, duration?: string) => {
    const text = textToSend !== undefined ? textToSend : inputText;
    if ((!text || !text.trim()) && !mediaUrl && !audioUrl) return;
    if (!activeContactId) return;

    // RULE: Cannot message personal inbox unless users are friends
    if (!canMessageDirectTarget.allowed) {
      triggerToast(isBn ? canMessageDirectTarget.reasonBn : canMessageDirectTarget.reasonEn, 4000);
      return;
    }

    const cleanText = (text || '').trim();
    const extUrls = extractExternalUrls(cleanText);
    if (extUrls.length > 0) {
      const targetId = activeContactId;
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => {
          try {
            db.sendMessage(currentUser.id, targetId, cleanText, mediaUrl, audioUrl, duration, {
              externalLinkPaid: true,
              externalLinkPermitToken: permitToken,
            });
            setInputText('');
          } catch (err) {
            triggerToast(err instanceof Error ? err.message : 'Cannot send message', 4000);
          }
        },
      });
      return;
    }

    try {
      db.sendMessage(currentUser.id, activeContactId, cleanText, mediaUrl, audioUrl, duration);
      setInputText('');
    } catch (err) {
      triggerToast(err instanceof Error ? err.message : 'Cannot send message', 4000);
    }
  };

  const handleChatMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!activeContactId || files.length === 0) return;
    setIsUploadingChatMedia(true);
    try {
      for (const file of files) {
        const isVid =
          file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name);
        const uploadedUrl = await db.uploadMediaFile(file, file.name);
        db.sendMessage(
          currentUser.id,
          activeContactId,
          '',
          uploadedUrl,
          undefined,
          undefined,
          { mediaType: isVid ? 'video' : 'image' }
        );
      }
      triggerToast(
        isBn
          ? 'অরিজিনাল ফুল রেজোলিউশনে পাঠানো হয়েছে'
          : 'Sent in 100% original resolution'
      );
    } catch (err) {
      triggerToast(
        err instanceof Error
          ? err.message
          : isBn
          ? 'ফাইল পাঠানো যায়নি'
          : 'Could not upload media',
        4500
      );
    } finally {
      setIsUploadingChatMedia(false);
    }
  };

  const handleAttachChatZip = (attachment: ZipAttachmentMeta, captionNote?: string) => {
    if (!activeContactId) return;
    db.sendMessage(
      currentUser.id,
      activeContactId,
      captionNote?.trim() || '',
      undefined,
      undefined,
      undefined,
      { zipAttachment: attachment }
    );
    setIsZipPinOpen(false);
    triggerToast(
      isBn
        ? 'পাসওয়ার্ড সুরক্ষিত ZIP ফাইল পাঠানো হয়েছে'
        : 'Password-protected ZIP file sent'
    );
  };

  const handleFinishVoiceRecord = () => {
    setIsRecordingVoice(false);
    const formatted = `0:${recordingSeconds < 10 ? '0' : ''}${recordingSeconds}`;
    handleSend('', undefined, 'mock_voice_url', formatted || '0:05');
  };

  const handleReactToMessage = (msgId: string, emoji: string) => {
    if (!currentConv) return;
    db.reactToMessage(currentConv.id, msgId, emoji);
  };

  const handleDeleteMessage = (msgId: string) => {
    if (!currentConv) return;
    const ok = db.deleteMessage(currentConv.id, msgId);
    if (!ok) {
      triggerToast(
        isBn
          ? 'পাঠানো ছবি/ভিডিও ডিলিট করা যায় না — ভিউ চালু/বন্ধ বাটন দিয়ে নিয়ন্ত্রণ করুন'
          : 'Sent photos/videos cannot be deleted — use Receiver View ON/OFF instead'
      );
    }
  };

  const handleToggleReceiverView = (msgId: string, nextVal: boolean) => {
    if (!currentConv) return;
    const updated = db.setMessageMediaControls(currentConv.id, msgId, {
      receiverCanView: nextVal,
    });
    if (updated) {
      triggerToast(
        nextVal
          ? isBn
            ? 'রিসিভার এখন ছবি/ভিডিওটি দেখতে পারবে'
            : 'Receiver viewing turned ON'
          : isBn
          ? 'রিসিভারের জন্য ছবি/ভিডিও দেখা বন্ধ করা হয়েছে'
          : 'Receiver viewing turned OFF'
      );
    }
  };

  const handleToggleAllowDownload = (msgId: string, nextVal: boolean) => {
    if (!currentConv) return;
    const updated = db.setMessageMediaControls(currentConv.id, msgId, {
      allowDownload: nextVal,
    });
    if (updated) {
      triggerToast(
        nextVal
          ? isBn
            ? 'রিসিভারকে ডাউনলোডের অনুমতি দেওয়া হয়েছে'
            : 'Receiver download permission enabled'
          : isBn
          ? 'রিসিভারের ডাউনলোড অনুমতি বন্ধ করা হয়েছে'
          : 'Receiver download permission turned OFF'
      );
    }
  };

  const handleChangeTheme = (themeName: string) => {
    if (!currentConv) return;
    db.setConversationTheme(currentConv.id, themeName);
    const label = CHAT_THEME_LABELS[themeName]
      ? isBn
        ? CHAT_THEME_LABELS[themeName].bn
        : CHAT_THEME_LABELS[themeName].en
      : themeName;
    triggerToast(isBn ? `চ্যাট থিম "${label}" সেট করা হয়েছে` : `Chat theme set to ${label}`);
  };

  const currentQuickEmoji = currentConv?.quickEmoji || '👍';

  const handleChangeQuickEmoji = (emoji: string) => {
    if (!currentConv) return;
    db.setConversationQuickEmoji(currentConv.id, emoji);
    triggerToast(
      isBn
        ? `কুইক রিঅ্যাকশন "${emoji}" সেট করা হয়েছে`
        : `Quick reaction set to ${emoji}`
    );
  };

  const handleDirectCameraCaptureSend = async (file: File, captionText: string) => {
    if (!activeContactId) return;
    setIsUploadingChatMedia(true);
    try {
      const uploadedUrl = await db.uploadMediaFile(file, file.name);
      db.sendMessage(
        currentUser.id,
        activeContactId,
        captionText,
        uploadedUrl,
        undefined,
        undefined,
        { mediaType: 'image' }
      );
      triggerToast(isBn ? 'ছবি সরাসরি পাঠানো হয়েছে' : 'Camera photo sent');
    } catch (err) {
      triggerToast(
        err instanceof Error
          ? err.message
          : isBn
          ? 'ছবি পাঠানো যায়নি'
          : 'Could not send photo',
        4500
      );
    } finally {
      setIsUploadingChatMedia(false);
    }
  };

  useEffect(() => {
    void db.syncFromServer();
  }, []);

  useEffect(() => {
    if (searchFilter.trim()) {
      void db.syncFromServer();
    }
  }, [searchFilter]);

  // Contacts list: Messenger ONLY shows confirmed friends (strangers cannot be messaged or found in Messenger)
  const otherUsers = allUsers.filter((u) => u.id !== currentUser.id && u.accountStatus !== 'banned');
  const confirmedFriendUsers = otherUsers.filter((u) => db.areUsersFriends(currentUser.id, u.id));
  const filteredUsers = searchFilter.trim()
    ? confirmedFriendUsers
        .filter((u) => db.matchesUserQuery(u, searchFilter))
        .sort((a, b) => db.scoreUserQuery(b, searchFilter) - db.scoreUserQuery(a, searchFilter))
    : confirmedFriendUsers;

  const formatChatRelativeTime = (tsMs: number): string => {
    if (!tsMs || tsMs <= 0) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
    if (diffSec < 45) return isBn ? 'এইমাত্র' : 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
    return `${Math.floor(diffSec / 86400)}d`;
  };

  // Unified sidebar list sorted strictly so the latest message conversation (1:1 or group) is ALWAYS #1 at the top!
  const sortedSidebarEntries = React.useMemo(() => {
    type SidebarEntry =
      | { kind: 'group'; conv: Conversation; sortTs: number }
      | { kind: 'user'; user: User; conv?: Conversation; sortTs: number; searchScore: number };

    const entries: SidebarEntry[] = [];
    const q = searchFilter.trim().toLowerCase();

    conversations.forEach((c) => {
      if (
        (c.id.startsWith('group_chat_') || Boolean(c.groupName)) &&
        c.participantIds.includes(currentUser.id) &&
        (!q || (c.groupName || 'Group Chat').toLowerCase().includes(q))
      ) {
        entries.push({
          kind: 'group',
          conv: c,
          sortTs: db.getConversationSortTimestamp(c),
        });
      }
    });

    filteredUsers.forEach((u, idx) => {
      if (db.isMessengerUserIgnored(u.id)) return;
      const conv = conversations.find(
        (c) =>
          !c.id.startsWith('group_chat_') &&
          !c.groupName &&
          c.participantIds.length === 2 &&
          c.participantIds.includes(u.id) &&
          c.participantIds.includes(currentUser.id)
      );
      const isFriend = db.areUsersFriends(currentUser.id, u.id);
      // RULE: Do not surface non-friends in Messenger chats list under any circumstances
      if (!isFriend) return;

      const sortTs = conv ? db.getConversationSortTimestamp(conv) : 0;
      entries.push({
        kind: 'user',
        user: u,
        conv,
        sortTs,
        searchScore: q ? db.scoreUserQuery(u, q) : -idx,
      });
    });

    return entries.sort((a, b) => {
      if (a.sortTs > 0 && b.sortTs > 0) return b.sortTs - a.sortTs;
      if (a.sortTs > 0) return -1;
      if (b.sortTs > 0) return 1;
      if (q && a.kind === 'user' && b.kind === 'user') {
        return b.searchScore - a.searchScore;
      }
      return 0;
    });
  }, [
    conversations,
    filteredUsers,
    currentUser.id,
    currentUser.messengerIgnoredUserIds,
    searchFilter,
  ]);

  // Spam / Ignored Messenger Accounts list (shows calls & messages from ignored users; reading never sends Read receipts)
  const spamSidebarEntries = React.useMemo(() => {
    const ignoredUsers = db.getMessengerIgnoredUsers();
    const q = searchFilter.trim();
    const pool = q ? ignoredUsers.filter((u) => db.matchesUserQuery(u, q)) : ignoredUsers;

    return pool
      .map((u) => {
        const conv = conversations.find(
          (c) =>
            !c.id.startsWith('group_chat_') &&
            !c.groupName &&
            c.participantIds.length === 2 &&
            c.participantIds.includes(u.id) &&
            c.participantIds.includes(currentUser.id)
        );
        const sortTs = conv ? db.getConversationSortTimestamp(conv) : 0;
        return { user: u, conv, sortTs };
      })
      .sort((a, b) => {
        if (a.sortTs !== b.sortTs) return b.sortTs - a.sortTs;
        return a.user.name.localeCompare(b.user.name);
      });
  }, [
    conversations,
    allUsers,
    currentUser.id,
    currentUser.messengerIgnoredUserIds,
    searchFilter,
  ]);

  const spamUnreadCount = React.useMemo(
    () =>
      spamSidebarEntries.reduce(
        (sum, entry) => sum + (entry.conv?.unreadCount?.[currentUser.id] || 0),
        0
      ),
    [spamSidebarEntries, currentUser.id]
  );

  const isCurrentContactMessengerIgnored = Boolean(
    directContact && db.isMessengerUserIgnored(directContact.id)
  );

  const handleIgnoreMessengerContact = (targetUser: User) => {
    db.ignoreMessengerUser(targetUser.id);
    setLongPressTarget(null);
    if (activeContactId === targetUser.id && !isSettingsViewOpen) {
      setActiveContactId('');
    }
    triggerToast(
      isBn
        ? `${targetUser.name}-কে ইগনোর করা হয়েছে — তার কল ও মেসেজ এখন Chat Settings → Spam-এ থাকবে`
        : `${targetUser.name} moved to Chat Settings → Spam`
    );
  };

  const handleUnignoreMessengerContact = (targetUser: User) => {
    db.unignoreMessengerUser(targetUser.id);
    setLongPressTarget(null);
    triggerToast(
      isBn
        ? `${targetUser.name}-কে ইগনোর থেকে সরিয়ে Chats-এ ফিরিয়ে আনা হয়েছে`
        : `${targetUser.name} restored to Chats`
    );
  };

  const handleToggleMyReadReceipt = () => {
    const nextVal = !readReceiptsEnabled;
    setReadReceiptsEnabled(nextVal);
    db.setReadReceiptsEnabled(nextVal, currentConv?.id);
    triggerToast(
      nextVal
        ? isBn
          ? 'মেসেজ Read স্ট্যাটাস চালু করা হয়েছে — রিসিভার দেখতে পাবে আপনি মেসেজ পড়েছেন'
          : 'Read Receipts turned ON'
        : isBn
        ? 'মেসেজ Read স্ট্যাটাস বন্ধ করা হয়েছে — মেসেজ পড়লেও প্রেরকের কাছে Delivered দেখাবে'
        : 'Read Receipts turned OFF (sender sees Delivered only)'
    );
  };

  // Active members row: ONLY confirmed friends who are active (minus hidden & ignored ones)
  const activeMembers = otherUsers.filter(
    (u) =>
      u.isActive &&
      db.areUsersFriends(currentUser.id, u.id) &&
      !hiddenActiveMemberIds.includes(u.id) &&
      !db.isMessengerUserIgnored(u.id)
  );

  const isSearchingInChat = Boolean(inChatSearch.trim());
  const olderHiddenCount = isSearchingInChat
    ? 0
    : Math.max(0, messages.length - visibleMessageLimit);
  const displayedMessages = isSearchingInChat
    ? messages.filter((m) =>
        peekDecryptedText(m.text).toLowerCase().includes(inChatSearch.toLowerCase())
      )
    : olderHiddenCount > 0
    ? messages.slice(-visibleMessageLimit)
    : messages;

  return (
    <div
      {...protectedSurfaceProps}
      className="juktora-protected-chat juktora-protected-surface relative flex-1 flex bg-[#18191a] max-w-7xl mx-auto w-full h-[calc(100dvh-112px)] lg:h-[calc(100vh-56px)] border-x border-slate-800 shadow-xl overflow-hidden select-none"
    >
      {/* Telegram-Grade Passcode Lock Screen Overlay */}
      {isMessengerLocked && passcodeCfg.enabled && (
        <div className="absolute inset-0 z-70 bg-[#0b0e14]/98 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center">
          <div className="w-full max-w-sm bg-[#1a1f29] border border-slate-700/80 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[#1877F2]/20 border border-[#1877F2]/40 text-[#4599FF] flex items-center justify-center mx-auto">
              <KeyRound className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-white">
                {isBn ? 'মেসেঞ্জার পাসকোড লক' : 'Messenger Passcode Locked'}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {isBn
                  ? 'আপনার চ্যাট আনলক করতে ৪–৮ সংখ্যার পাসকোড দিন'
                  : 'Enter your 4–8 digit Telegram-grade passcode to unlock chats'}
              </p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setUnlockPinError('');
                const ok = await verifyMessengerPasscode(
                  unlockPinInput.trim(),
                  currentUser.id,
                  passcodeCfg.pinHash
                );
                if (ok) {
                  setIsMessengerLocked(false);
                  setUnlockPinInput('');
                } else {
                  setUnlockPinError(
                    isBn ? 'ভুল পাসকোড! আবার চেষ্টা করুন।' : 'Incorrect passcode. Try again.'
                  );
                }
              }}
              className="space-y-3"
            >
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                autoFocus
                value={unlockPinInput}
                onChange={(e) => setUnlockPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full h-12 bg-[#0f131a] border border-slate-700 focus:border-[#1877F2] rounded-2xl text-center text-xl tracking-[0.5em] font-extrabold text-white outline-hidden"
              />
              {unlockPinError && (
                <p className="text-xs font-bold text-rose-400">{unlockPinError}</p>
              )}
              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-[#1877F2] hover:bg-blue-600 text-white text-sm font-extrabold cursor-pointer shadow-lg"
              >
                {isBn ? 'আনলক করুন' : 'Unlock Messenger'}
              </button>
            </form>
          </div>
        </div>
      )}

      {isShieldActive && (
        <div className="absolute inset-0 z-60 bg-[#0b0c0e]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center space-y-3">
          <div className="w-14 h-14 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-white">
            {isBn ? 'প্রাইভেসি শিল্ড সক্রিয়' : 'Privacy Shield Active'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed">
            {violationReason ||
              (isBn
                ? 'স্ক্রিনশট বা প্রিন্ট প্রতিরোধে চ্যাট সাময়িকভাবে লুকানো হয়েছে।'
                : 'Messages are shielded during screenshot or print attempts.')}
          </p>
          <button
            type="button"
            onClick={dismissShield}
            className="mt-1 px-5 py-2 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs sm:text-sm font-bold shadow-lg cursor-pointer"
          >
            {isBn ? 'চ্যাটে ফিরে যান' : 'Return to Chat'}
          </button>
        </div>
      )}

      {/* Prominent Messenger Incoming Call Banner */}
      {incomingCallOffer && (
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-55 w-[calc(100%-20px)] max-w-md bg-gradient-to-r from-[#1f2937] via-[#111827] to-[#1f2937] border border-emerald-500/50 rounded-2xl p-3 shadow-2xl flex items-center justify-between gap-3 animate-in slide-in-from-top-3 duration-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              <span className="absolute -inset-1 rounded-full bg-emerald-500/40 animate-ping pointer-events-none" />
              <img
                src={incomingCallOffer.contact.avatar}
                alt={incomingCallOffer.contact.name}
                referrerPolicy="no-referrer"
                className="relative w-11 h-11 rounded-full object-cover ring-2 ring-emerald-400"
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-white truncate">
                {incomingCallOffer.contact.name}
              </p>
              <p className="text-[11px] font-semibold text-emerald-300 truncate">
                {incomingCallOffer.isVideo
                  ? isBn
                    ? 'মেসেঞ্জার ভিডিও কল রিং হচ্ছে...'
                    : 'Incoming Messenger Video Call...'
                  : isBn
                  ? 'মেসেঞ্জার অডিও কল রিং হচ্ছে...'
                  : 'Incoming Messenger Audio Call...'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onDeclineIncomingCall}
              className="p-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white shadow-md cursor-pointer"
              title={isBn ? 'কেটে দিন' : 'Decline'}
            >
              <PhoneOff className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onAcceptIncomingCall}
              className="px-3.5 py-2 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md animate-pulse cursor-pointer"
              title={isBn ? 'রিসিভ করুন' : 'Accept Call'}
            >
              <PhoneIncoming className="w-4 h-4" />
              <span>{isBn ? 'রিসিভ' : 'Answer'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-70 max-w-[92vw] bg-blue-600 text-white text-xs sm:text-sm font-bold py-2 px-5 rounded-2xl shadow-2xl flex items-center gap-2 animate-in fade-in">
          <Check className="w-4 h-4 shrink-0" />
          <span className="line-clamp-2">{toastMsg}</span>
        </div>
      )}

      {/* ============================================================ */}
      {/* Left Chat List Column / Settings Screen                      */}
      {/* ============================================================ */}
      <div
        className={`w-full md:w-80 lg:w-96 border-r border-slate-800 flex flex-col h-full bg-[#242526] ${
          activeContactId && !isSettingsViewOpen ? 'hidden md:flex' : 'flex'
        }`}
      >
        {isSettingsViewOpen ? (
          /* ============================================================ */
          /* FULL FACEBOOK MESSENGER SETTINGS PANEL                       */
          /* Requirements: archive chats, active status, massage request, */
          /* privacy, bubbles, manage media storage                       */
          /* ============================================================ */
          <div className="flex flex-col h-full overflow-hidden">
            {/* Settings Header with Back Button */}
            <div className="p-3.5 border-b border-slate-700/80 flex items-center gap-3">
              <button
                onClick={() => {
                  if (activeSettingsTab === 'main') {
                    setIsSettingsViewOpen(false);
                  } else {
                    setActiveSettingsTab('main');
                  }
                }}
                className="p-1.5 hover:bg-slate-700 rounded-full text-slate-300 hover:text-white transition-colors cursor-pointer"
                title="Back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-lg font-black text-white">
                {activeSettingsTab === 'main' && 'Chats Settings'}
                {activeSettingsTab === 'archive' && 'Archived Chats'}
                {activeSettingsTab === 'active_status' && 'Active Status'}
                {activeSettingsTab === 'requests' && 'Message Requests'}
                {activeSettingsTab === 'spam' && 'Spam'}
                {activeSettingsTab === 'privacy' && 'Privacy & Safety'}
                {activeSettingsTab === 'bubbles' && 'Chat Bubbles'}
                {activeSettingsTab === 'storage' && 'Media & Storage'}
              </h2>
            </div>

            {/* Sub-tab: Archive Chats */}
            {activeSettingsTab === 'archive' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="p-3 bg-slate-800/80 rounded-2xl border border-slate-700 text-center">
                  <Archive className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="font-bold text-sm text-white">No Archived Chats</p>
                  <p className="text-xs text-slate-300 mt-1">
                    Swipe or hold any chat to archive. Archived chats stay hidden until a new message arrives.
                  </p>
                </div>
              </div>
            )}

            {/* Sub-tab: Active Status */}
            {activeSettingsTab === 'active_status' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <div className="p-4 bg-slate-800 rounded-2xl border border-slate-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm text-white">Show when you&apos;re active</p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Friends and contacts see a green dot when you are online.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={showActiveStatus}
                      onChange={() => {
                        const nextActive = !showActiveStatus;
                        setShowActiveStatus(nextActive);
                        db.toggleActiveStatus(nextActive);
                        triggerToast(nextActive ? 'Active status turned on' : 'Active status turned off');
                      }}
                      className="w-5 h-5 accent-emerald-500 cursor-pointer"
                    />
                  </div>

                  <div className="h-px bg-slate-700"></div>

                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm text-white">Show when you&apos;re active together</p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        See when you are both active in the same chat.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      defaultChecked
                      className="w-5 h-5 accent-[#1877F2] cursor-pointer"
                    />
                  </div>
                </div>

                <div className="p-3 bg-blue-950/40 border border-blue-900 rounded-2xl text-xs text-blue-200">
                  Tip: You can also hide specific friends from your active members row without turning off your active status completely.
                </div>
              </div>
            )}

            {/* Sub-tab: Message Requests */}
            {activeSettingsTab === 'requests' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="p-3.5 bg-slate-800 rounded-2xl border border-slate-700 space-y-2">
                  <p className="font-bold text-sm text-white">You may know (0)</p>
                  <p className="text-xs text-slate-300">
                    Messages from people who aren&apos;t on your friends list.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSettingsTab('spam')}
                  className="w-full text-left p-3.5 bg-slate-800 hover:bg-slate-700/80 rounded-2xl border border-amber-500/35 space-y-1.5 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-sm text-white flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-amber-400" />
                      <span>
                        {isBn
                          ? `Spam ফোল্ডার (${spamSidebarEntries.length})`
                          : `Spam Folder (${spamSidebarEntries.length})`}
                      </span>
                    </p>
                    <span className="text-xs font-bold text-[#4599FF]">
                      {isBn ? 'খুলুন →' : 'Open →'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    {isBn
                      ? 'ইগনোর করা ইউজারদের কল ও মেসেজ এখানে দেখুন। আপনি মেসেজ পড়লেও প্রেরক জানতে পারবে না।'
                      : 'View calls and messages from ignored profiles. Reading them never notifies the sender.'}
                  </p>
                </button>
              </div>
            )}

            {/* Sub-tab: Spam (Inside Chats Settings) */}
            {activeSettingsTab === 'spam' && (
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 leading-relaxed">
                  {isBn
                    ? 'Spam ফোল্ডার: ইগনোর করা ইউজারদের কল ও মেসেজ সামনে পপ-আপ হবে না, এখানে জমা থাকবে। আপনি মেসেজ বা কল পড়লেও ওই ইউজার কখনোই জানতে পারবে না।'
                    : 'Spam Folder: Calls & messages from ignored users stay muted here. Reading their messages or calls never notifies them.'}
                </div>

                {spamSidebarEntries.length === 0 ? (
                  <div className="py-10 px-4 text-center space-y-2">
                    <ShieldAlert className="w-9 h-9 text-slate-500 mx-auto" />
                    <p className="text-xs sm:text-sm font-bold text-white">
                      {isBn ? 'Spam ফোল্ডারে কোনো চ্যাট নেই' : 'No Ignored or Spam Chats'}
                    </p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {isBn
                        ? 'মেসেঞ্জারে যেকোনো ইউজারের প্রোফাইলের ওপর ক্লিক করে ধরে রাখলে (Long-press) Ignore অপশন আসবে।'
                        : 'Press and hold any user profile in Messenger to see the Ignore option and move them here.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {spamSidebarEntries.map(({ user, conv, sortTs }) => {
                      const isSelected = user.id === activeContactId;
                      const unread = conv?.unreadCount[currentUser.id] || 0;
                      const relTime = formatChatRelativeTime(sortTs);
                      return (
                        <div
                          key={user.id}
                          onPointerDown={(e) => handleProfilePointerDown(user, e)}
                          onPointerMove={handleProfilePointerMove}
                          onPointerUp={clearProfileLongPress}
                          onPointerLeave={clearProfileLongPress}
                          onPointerCancel={clearProfileLongPress}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            clearProfileLongPress();
                            openProfileLongPressMenu(user, e.clientX, e.clientY);
                          }}
                          onClick={() => {
                            if (longPressTriggeredRef.current) {
                              longPressTriggeredRef.current = false;
                              return;
                            }
                            if (typeof window !== 'undefined' && window.innerWidth < 768) {
                              pushSublayerHistory();
                              setIsSettingsViewOpen(false);
                            }
                            setActiveContactId(user.id);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition-colors text-left cursor-pointer border ${
                            isSelected
                              ? 'bg-amber-500/15 border-amber-500/45'
                              : 'border-slate-800 bg-slate-800/40 hover:bg-slate-800/90'
                          }`}
                        >
                          <div className="relative shrink-0">
                            <img
                              src={user.avatar}
                              alt={user.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover opacity-90"
                            />
                            <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center">
                              <EyeOff className="w-2.5 h-2.5" />
                            </span>
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="text-[13px] font-semibold text-white truncate leading-tight flex items-center gap-1">
                                <span className="truncate">{user.name}</span>
                              </p>
                              {relTime && (
                                <span className="text-[10px] font-semibold text-amber-300 shrink-0">
                                  {relTime}
                                </span>
                              )}
                            </div>

                            <div className="mt-0.5 min-w-0">
                              <SidebarLastMessagePreview
                                conversationId={conv?.id || ''}
                                rawText={conv?.lastMessage?.text}
                                fallbackText={
                                  isBn
                                    ? 'ইগনোর করা হয়েছে · কল ও মেসেজ এখানে আসবে'
                                    : 'Ignored · Calls & messages appear here'
                                }
                                unread={unread > 0}
                                isFromMe={conv?.lastMessage?.senderId === currentUser.id}
                                isReceiverHidden={false}
                                isBn={isBn}
                              />
                            </div>
                          </div>

                          {unread > 0 && (
                            <span className="min-w-4 h-4 px-1 bg-amber-500 text-slate-950 text-[10px] font-extrabold rounded-full flex items-center justify-center shrink-0">
                              {unread}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUnignoreMessengerContact(user);
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-[#4599FF] shrink-0 cursor-pointer"
                          >
                            {isBn ? 'ইগনোর সরান' : 'Unignore'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Sub-tab: Privacy & Safety */}
            {activeSettingsTab === 'privacy' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="p-3.5 bg-slate-800 rounded-2xl border border-slate-700 space-y-3">
                  {/* Receiver Read-Receipt ON/OFF Control */}
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-sm text-white flex items-center gap-1.5">
                        <CheckCheck className="w-4 h-4 text-[#4599FF]" />
                        <span>
                          {isBn ? 'মেসেজ Read স্ট্যাটাস (Read Receipts)' : 'Read Receipts'}
                        </span>
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {isBn
                          ? 'চালু থাকলে আপনি মেসেজ পড়লে প্রেরক Read দেখবে। বন্ধ করলে প্রেরক শুধু Delivered দেখবে।'
                          : 'Let others see when you have read their messages. Turn OFF to show Delivered only.'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={readReceiptsEnabled}
                      onChange={handleToggleMyReadReceipt}
                      className="w-5 h-5 accent-[#1877F2] cursor-pointer shrink-0"
                    />
                  </div>

                  <div className="h-px bg-slate-700"></div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-sm text-white flex items-center gap-1.5">
                        <Shield className="w-4 h-4 text-[#3897FF]" />
                        <span>{isBn ? 'স্ক্রিনশট প্রোটেকশন' : 'Screenshot Protection'}</span>
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {isBn
                          ? 'প্রিন্ট স্ক্রিন ও স্ক্রিন শেয়ার ক্যাপচার প্রতিরোধ করে (সাধারণ চ্যাটে কোনো বিঘ্ন ঘটায় না)।'
                          : 'Blocks PrintScreen and screen-share capture without interrupting normal chat.'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={screenshotProtectionEnabled}
                      onChange={() => {
                        const next = !screenshotProtectionEnabled;
                        setScreenshotProtectionEnabled(next);
                        setMessengerScreenshotGuardEnabled(next);
                        triggerToast(
                          next
                            ? isBn
                              ? 'স্ক্রিনশট প্রোটেকশন চালু করা হয়েছে'
                              : 'Screenshot Protection enabled'
                            : isBn
                            ? 'স্ক্রিনশট প্রোটেকশন বন্ধ করা হয়েছে'
                            : 'Screenshot Protection turned OFF'
                        );
                      }}
                      className="w-5 h-5 accent-[#1877F2] cursor-pointer shrink-0"
                    />
                  </div>

                  <div className="h-px bg-slate-700"></div>

                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm text-white flex items-center gap-1.5">
                        <Lock className="w-4 h-4 text-emerald-400" />
                        <span>End-to-End Encryption</span>
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Messages and calls are secured with private key encryption.
                      </p>
                    </div>
                    <span className="text-xs font-bold text-emerald-400">Enabled</span>
                  </div>

                  <div className="h-px bg-slate-700"></div>

                  <button
                    type="button"
                    onClick={() => setActiveSettingsTab('spam')}
                    className="w-full flex items-center justify-between text-left hover:bg-slate-700/50 -mx-1.5 px-1.5 py-1 rounded-xl transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="font-bold text-sm text-white">
                        {isBn ? 'ইগনোর ও স্প্যাম একাউন্ট' : 'Ignored / Spam Accounts'}
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {isBn
                          ? 'যাদের কল ও মেসেজ Spam ফোল্ডারে পাঠানো হয়েছে'
                          : 'People whose calls & messages go silently to Spam'}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[#4599FF]">
                      {spamSidebarEntries.length} →
                    </span>
                  </button>

                  <div className="h-px bg-slate-700"></div>

                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm text-white">Security Alerts</p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Get notified when a contact&apos;s security key changes.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      defaultChecked
                      className="w-5 h-5 accent-[#1877F2] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Telegram-Grade Passcode Lock & Hide Previews */}
                <div className="p-3.5 bg-slate-800 rounded-2xl border border-slate-700 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-white flex items-center gap-1.5">
                        <KeyRound className="w-4 h-4 text-emerald-400" />
                        <span>{isBn ? 'টেলিগ্রাম-গ্রেড পাসকোড লক' : 'Telegram Passcode Lock'}</span>
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {isBn
                          ? '৪–৮ সংখ্যার পাসকোড ও অটো-লক দিয়ে মেসেঞ্জার সুরক্ষিত রাখুন'
                          : 'Protect Messenger with a 4–8 digit passcode & auto-lock'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPinSetupError('');
                        setNewPinInput('');
                        setConfirmPinInput('');
                        setShowPinSetupBox((v) => !v);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      {passcodeCfg.enabled
                        ? isBn
                          ? 'পরিবর্তন'
                          : 'Manage'
                        : isBn
                        ? 'চালু করুন'
                        : 'Set PIN'}
                    </button>
                  </div>

                  {showPinSetupBox && (
                    <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-700 space-y-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={newPinInput}
                        onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ''))}
                        placeholder={isBn ? 'নতুন পাসকোড (৪–৮ সংখ্যা)' : 'New passcode (4–8 digits)'}
                        className="w-full h-9 bg-slate-800 border border-slate-700 rounded-lg px-3 text-xs text-white outline-hidden"
                      />
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={confirmPinInput}
                        onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, ''))}
                        placeholder={isBn ? 'পাসকোড নিশ্চিত করুন' : 'Confirm passcode'}
                        className="w-full h-9 bg-slate-800 border border-slate-700 rounded-lg px-3 text-xs text-white outline-hidden"
                      />
                      {pinSetupError && (
                        <p className="text-[11px] font-bold text-rose-400">{pinSetupError}</p>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            if (newPinInput.length < 4) {
                              setPinSetupError(
                                isBn ? 'কমপক্ষে ৪ সংখ্যার পিন দিন' : 'Enter at least 4 digits'
                              );
                              return;
                            }
                            if (newPinInput !== confirmPinInput) {
                              setPinSetupError(
                                isBn ? 'দুটি পাসকোড মেলেনি' : 'Passcodes do not match'
                              );
                              return;
                            }
                            const pinHash = await hashMessengerPasscode(newPinInput, currentUser.id);
                            const nextCfg: MessengerPasscodeConfig = {
                              ...passcodeCfg,
                              enabled: true,
                              pinHash,
                            };
                            saveMessengerPasscodeConfig(currentUser.id, nextCfg);
                            setPasscodeCfg(nextCfg);
                            setShowPinSetupBox(false);
                            triggerToast(
                              isBn ? 'পাসকোড লক চালু হয়েছে' : 'Passcode lock enabled'
                            );
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                        >
                          {isBn ? 'সংরক্ষণ' : 'Save PIN'}
                        </button>
                        {passcodeCfg.enabled && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextCfg: MessengerPasscodeConfig = {
                                ...passcodeCfg,
                                enabled: false,
                                pinHash: '',
                              };
                              saveMessengerPasscodeConfig(currentUser.id, nextCfg);
                              setPasscodeCfg(nextCfg);
                              setShowPinSetupBox(false);
                              triggerToast(
                                isBn ? 'পাসকোড লক বন্ধ করা হয়েছে' : 'Passcode lock turned OFF'
                              );
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-600/20 text-rose-300 text-xs font-bold cursor-pointer"
                          >
                            {isBn ? 'বন্ধ করুন' : 'Disable'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {passcodeCfg.enabled && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-bold text-slate-300">
                        {isBn ? 'অটো-লক সময়' : 'Auto-Lock After'}
                      </span>
                      <select
                        value={passcodeCfg.autoLockSec}
                        onChange={(e) => {
                          const nextCfg = {
                            ...passcodeCfg,
                            autoLockSec: Number(e.target.value),
                          };
                          saveMessengerPasscodeConfig(currentUser.id, nextCfg);
                          setPasscodeCfg(nextCfg);
                        }}
                        className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white outline-hidden"
                      >
                        <option value={60}>1 minute</option>
                        <option value={300}>5 minutes</option>
                        <option value={900}>15 minutes</option>
                        <option value={3600}>1 hour</option>
                        <option value={0}>Manual only</option>
                      </select>
                    </div>
                  )}

                  <div className="h-px bg-slate-700"></div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-sm text-white">
                        {isBn ? 'মেসেজ প্রিভিউ লুকান' : 'Hide Message Previews'}
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {isBn
                          ? 'ইনবক্স লিস্টে মেসেজের টেক্সট লুকিয়ে রাখুন'
                          : 'Mask last message snippets in the Messenger chat list'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={passcodeCfg.hidePreviews}
                      onChange={() => {
                        const nextCfg = {
                          ...passcodeCfg,
                          hidePreviews: !passcodeCfg.hidePreviews,
                        };
                        saveMessengerPasscodeConfig(currentUser.id, nextCfg);
                        setPasscodeCfg(nextCfg);
                      }}
                      className="w-5 h-5 accent-[#1877F2] cursor-pointer shrink-0"
                    />
                  </div>
                </div>

                {/* Active Sessions & Devices Manager */}
                <div className="p-3.5 bg-slate-800 rounded-2xl border border-slate-700 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-sm text-white flex items-center gap-1.5">
                      <Monitor className="w-4 h-4 text-sky-400" />
                      <span>
                        {isBn
                          ? `সক্রিয় ডিভাইস ও সেশন (${activeSessions.length})`
                          : `Active Sessions (${activeSessions.length})`}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => void refreshSessions()}
                      className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-300 cursor-pointer"
                      title="Refresh sessions"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {activeSessions.map((sess) => {
                      const isCurrent = sess.sessionId === currentSessionIdRef.current;
                      return (
                        <div
                          key={sess.sessionId}
                          className="p-2 rounded-xl bg-slate-900/80 border border-slate-700/70 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">
                                {sess.platform} {isCurrent ? '(This Device)' : ''}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate">
                                {sess.ipHint || 'Encrypted'} ·{' '}
                                {new Date(sess.lastActiveAt).toLocaleTimeString()}
                              </p>
                            </div>
                          </div>
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch('/api/messenger/sessions/terminate', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    userId: currentUser.id,
                                    targetSessionId: sess.sessionId,
                                  }),
                                });
                                void refreshSessions();
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-[10px] font-bold cursor-pointer shrink-0"
                            >
                              End
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {activeSessions.length > 1 && (
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/messenger/sessions/terminate', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            userId: currentUser.id,
                            keepSessionId: currentSessionIdRef.current,
                          }),
                        });
                        void refreshSessions();
                        triggerToast(
                          isBn
                            ? 'অন্যান্য সকল সেশন লগ-আউট করা হয়েছে'
                            : 'All other sessions terminated'
                        );
                      }}
                      className="w-full py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-extrabold cursor-pointer"
                    >
                      {isBn ? 'অন্যান্য সকল সেশন বন্ধ করুন' : 'Terminate All Other Sessions'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Sub-tab: Bubbles / Chat Heads */}
            {activeSettingsTab === 'bubbles' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="p-4 bg-slate-800 rounded-2xl border border-slate-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm text-white">Floating Chat Bubbles</p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {isBn
                          ? 'মেসেজ আসলে অটোমেটিক চ্যাট বাবল খুলে যাবে এবং উপরে ভাসমান মেসেঞ্জার ড্যাশবোর্ড হিসেবে কাজ করবে।'
                          : 'Automatically pop open floating chat bubbles & floating Messenger dashboard on mobile/tablet.'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enableBubbles}
                      onChange={() => {
                        const nextBubbles = !enableBubbles;
                        setEnableBubbles(nextBubbles);
                        localStorage.setItem('juktora_chat_bubbles_enabled', String(nextBubbles));
                        dbEventBus.notify();
                        triggerToast(nextBubbles ? 'Chat bubbles enabled' : 'Chat bubbles disabled');
                      }}
                      className="w-5 h-5 accent-emerald-500 cursor-pointer"
                    />
                  </div>

                  {/* Open Floating Messenger Dashboard Bubble (Mobile & Tablet) */}
                  <button
                    type="button"
                    onClick={() => {
                      unlockMessengerAudioNow();
                      if (!enableBubbles) {
                        setEnableBubbles(true);
                        localStorage.setItem('juktora_chat_bubbles_enabled', 'true');
                        dbEventBus.notify();
                      }
                      onBackToFeed();
                      window.setTimeout(() => {
                        window.dispatchEvent(new CustomEvent('juktora:open-floating-dashboard'));
                      }, 80);
                    }}
                    className="lg:hidden w-full py-2.5 px-3.5 rounded-xl bg-[#0084FF] hover:bg-[#0073E6] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {isBn
                        ? 'ভাসমান মেসেঞ্জার ড্যাশবোর্ড বাবল খুলুন'
                        : 'Open Floating Messenger Bubble Dashboard'}
                    </span>
                  </button>
                </div>

                {/* Cross-App Floating Bubble (Over YouTube, Home Screen & Other Apps) */}
                {isCrossAppOverlaySupported() && (
                  <div className="p-4 bg-slate-800 rounded-2xl border border-slate-700 space-y-2.5">
                    <div>
                      <p className="font-bold text-sm text-white">
                        {isBn
                          ? 'অন্য অ্যাপ ও ইউটিউবের উপরে ভাসমান বাবল'
                          : 'Float Chat Bubble Over YouTube & Other Apps'}
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {isBn
                          ? 'এটি চালু রাখলে ইউটিউবে ভিডিও দেখার সময় বা অন্য অ্যাপ ব্যবহারের সময়েও স্ক্রিনের উপরে লাইভ চ্যাট বাবল ভেসে থাকবে।'
                          : 'Keeps a live Messenger chat bubble floating on top of YouTube, Home Screen, and other apps.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        unlockMessengerAudioNow();
                        if (isFloatingOverlayActive()) {
                          await stopCrossAppFloatingBubble();
                          triggerToast(
                            isBn
                              ? 'অন্য অ্যাপের উপরের ভাসমান বাবল বন্ধ করা হয়েছে'
                              : 'Cross-app floating bubble stopped'
                          );
                          return;
                        }
                        const ok = await startCrossAppFloatingBubble({
                          sender: activeContact || currentUser,
                          senderId: activeContact?.id || currentUser.id,
                          senderName: activeContact?.name || 'Juktora Messenger',
                          avatarUrl: activeContact?.avatar || currentUser.avatar,
                          snippetText: isBn
                            ? 'অন্য অ্যাপ বা ইউটিউব চালানোর সময় নতুন মেসেজ এখানে ভেসে উঠবে!'
                            : 'New messages will pop up right here over YouTube & other apps!',
                          unreadCount: 0,
                          isBn,
                          onSelectChat: (sid) => {
                            window.focus();
                            window.dispatchEvent(
                              new CustomEvent('juktora:open-chat-head', {
                                detail: { senderId: sid },
                              })
                            );
                          },
                          onQuickReply: (sid, text) => {
                            if (sid && sid !== currentUser.id && text.trim()) {
                              db.sendMessage(currentUser.id, sid, text.trim());
                            }
                          },
                        });
                        triggerToast(
                          ok
                            ? isBn
                              ? 'চালু হয়েছে! এখন ইউটিউব বা অন্য অ্যাপে গেলেও চ্যাট বাবল উপরে ভাসবে'
                              : 'Cross-app floating bubble active over other apps!'
                            : isBn
                            ? 'ব্রাউজার অনুমতি দেয়নি — আবার চেষ্টা করুন'
                            : 'Overlay permission declined by browser'
                        );
                      }}
                      className="w-full py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>
                        {isBn
                          ? 'ইউটিউব ও অন্য অ্যাপের উপরে বাবল চালু/বন্ধ করুন'
                          : 'Toggle Bubble Over YouTube & Other Apps'}
                      </span>
                    </button>
                  </div>
                )}

                {/* Loud Messenger Sound + Closed-App Push Alert Verification */}
                <div className="p-4 bg-slate-800 rounded-2xl border border-slate-700 space-y-2.5">
                  <div>
                    <p className="font-bold text-sm text-white">
                      {isBn
                        ? 'জোরালো মেসেঞ্জার সাউন্ড ও ব্যাকগ্রাউন্ড অ্যালার্ট'
                        : 'Loud Messenger Chime & Closed-App Alerts'}
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {isBn
                        ? 'মোবাইল রেখে বসে থাকলে বা অ্যাপ বন্ধ থাকলেও জোরে শব্দ ও ভাইব্রেশনসহ নোটিফিকেশন আসবে।'
                        : 'Plays a loud Messenger chime with strong vibration even when idle, minimized, or closed.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      unlockMessengerAudioNow();
                      playLoudMessengerAlert(true);
                      if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
                        try {
                          await Notification.requestPermission();
                        } catch {}
                      }
                      triggerToast(
                        isBn
                          ? 'জোরালো মেসেঞ্জার নোটিফিকেশন সাউন্ড ও ব্যাকগ্রাউন্ড পুশ সক্রিয়!'
                          : 'Loud Messenger notification sound & background push armed!'
                      );
                    }}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Bell className="w-4 h-4 shrink-0 text-amber-300" />
                    <span>
                      {isBn
                        ? 'জোরালো সাউন্ড টেস্ট ও নোটিফিকেশন চালু করুন'
                        : 'Test Loud Chime & Enable Background Alerts'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Sub-tab: Media & Storage */}
            {activeSettingsTab === 'storage' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="p-4 bg-slate-800 rounded-2xl border border-slate-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm text-white">Data Saver</p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Reduce media quality on mobile network to save bandwidth.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={dataSaver}
                      onChange={() => {
                        setDataSaver(!dataSaver);
                        triggerToast(!dataSaver ? 'Data Saver enabled' : 'Data Saver disabled');
                      }}
                      className="w-5 h-5 accent-[#1877F2] cursor-pointer"
                    />
                  </div>

                  <div className="h-px bg-slate-700"></div>

                  <div>
                    <p className="font-bold text-sm text-white mb-1.5">Auto-Download Media</p>
                    <select
                      value={autoDownload}
                      onChange={(e) => setAutoDownload(e.target.value as any)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                    >
                      <option value="wifi">Wi-Fi Only</option>
                      <option value="all">Wi-Fi and Cellular Data</option>
                      <option value="never">Never</option>
                    </select>
                  </div>

                  <div className="h-px bg-slate-700"></div>

                  <div className="flex items-center justify-between pt-1">
                    <div>
                      <p className="font-bold text-sm text-white">Cached Files</p>
                      <p className="text-xs text-slate-300">Temporary images & voice clips (14.2 MB)</p>
                    </div>
                    <button
                      onClick={() => triggerToast('Cache cleared! 14.2 MB freed.')}
                      className="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 text-xs font-bold rounded-xl cursor-pointer"
                    >
                      Clear Cache
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Main Settings Menu */}
            {activeSettingsTab === 'main' && (
              <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {/* User Account Tile */}
                <div className="p-3 bg-slate-800 rounded-2xl border border-slate-700 flex items-center gap-3">
                  <img
                    src={currentUser.avatar}
                    alt=""
                    className="w-12 h-12 rounded-full object-cover ring-2 ring-[#1877F2]"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm text-white truncate flex items-center gap-1">
                      <span>{currentUser.name}</span>
                      {currentUser.isVerified && (
                        <VerifiedBadge type={currentUser.verifiedBadgeType || 'blue'} size="sm" />
                      )}
                    </p>
                    <p className="text-xs text-emerald-400 font-medium">Active Status On</p>
                  </div>
                </div>

                {/* Facebook Messenger Settings Items (including Spam inside Chat Settings) */}
                <div className="space-y-1">
                  {/* 1. Archive Chats */}
                  <button
                    onClick={() => setActiveSettingsTab('archive')}
                    className="w-full p-3 rounded-2xl hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-400 flex items-center justify-center">
                        <Archive className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-white">Archive chats</p>
                        <p className="text-xs text-slate-300">Hidden &amp; archived conversations</p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 group-hover:text-white">→</span>
                  </button>

                  {/* 2. Active Status */}
                  <button
                    onClick={() => setActiveSettingsTab('active_status')}
                    className="w-full p-3 rounded-2xl hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                        <Radio className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-white">Active status</p>
                        <p className="text-xs text-slate-300">Choose who sees you online</p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 group-hover:text-white">→</span>
                  </button>

                  {/* 3. Message Request */}
                  <button
                    onClick={() => setActiveSettingsTab('requests')}
                    className="w-full p-3 rounded-2xl hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center">
                        <MessageSquare className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-white">Message requests</p>
                        <p className="text-xs text-slate-300">Non-friend message requests</p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 group-hover:text-white">→</span>
                  </button>

                  {/* 4. Spam (Moved inside Chat Settings) */}
                  <button
                    onClick={() => setActiveSettingsTab('spam')}
                    className="w-full p-3 rounded-2xl hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                        <ShieldAlert className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-white">Spam</p>
                        <p className="text-xs text-slate-300">
                          {isBn
                            ? 'ইগনোর করা ইউজারদের কল ও মেসেজ'
                            : 'Ignored users\u2019 muted calls & messages'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {(spamUnreadCount > 0 || spamSidebarEntries.length > 0) && (
                        <span
                          className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] font-extrabold flex items-center justify-center ${
                            spamUnreadCount > 0
                              ? 'bg-rose-500 text-white'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                          }`}
                        >
                          {spamUnreadCount > 0 ? spamUnreadCount : spamSidebarEntries.length}
                        </span>
                      )}
                      <span className="text-xs text-slate-400 group-hover:text-white">→</span>
                    </div>
                  </button>

                  {/* 5. Privacy & Safety */}
                  <button
                    onClick={() => setActiveSettingsTab('privacy')}
                    className="w-full p-3 rounded-2xl hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center">
                        <Shield className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-white">Privacy &amp; safety</p>
                        <p className="text-xs text-slate-300">Read receipts &amp; encryption</p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 group-hover:text-white">→</span>
                  </button>

                  {/* 6. Bubbles */}
                  <button
                    onClick={() => setActiveSettingsTab('bubbles')}
                    className="w-full p-3 rounded-2xl hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center">
                        <MessageCircle className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-white">Bubbles</p>
                        <p className="text-xs text-slate-300">Floating chat heads &amp; alerts</p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 group-hover:text-white">→</span>
                  </button>

                  {/* 7. Manage Media & Storage */}
                  <button
                    onClick={() => setActiveSettingsTab('storage')}
                    className="w-full p-3 rounded-2xl hover:bg-slate-800/80 flex items-center justify-between text-left transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
                        <HardDrive className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-white">Manage media &amp; storage</p>
                        <p className="text-xs text-slate-300">Data saver, cache cleanup &amp; downloads</p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 group-hover:text-white">→</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ============================================================ */
          /* DEFAULT CHATS LIST WITH HEADER, SEARCH & ACTIVE MEMBERS      */
          /* ============================================================ */
          <>
            {/* Header: Normal Size Controls & Title */}
            <div className="px-3 py-2 border-b border-slate-700/80 flex items-center justify-between">
              {/* Left Back Button */}
              <button
                onClick={onBackToFeed}
                className="p-1.5 hover:bg-slate-700 rounded-full text-slate-300 hover:text-white transition-colors cursor-pointer"
                title="Back to Feed"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              {/* Middle Title */}
              <div className="flex items-center gap-2">
                <MessengerIcon className="w-5 h-5" />
                <h2 className="text-lg font-extrabold text-white tracking-tight">Chats</h2>
              </div>

              {/* Right Zone: Floating Bubble Pop-out (Mobile/Tablet), Settings & New Group Option */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    unlockMessengerAudioNow();
                    if (!enableBubbles) {
                      setEnableBubbles(true);
                      localStorage.setItem('juktora_chat_bubbles_enabled', 'true');
                      dbEventBus.notify();
                    }
                    onBackToFeed();
                    window.setTimeout(() => {
                      window.dispatchEvent(new CustomEvent('juktora:open-floating-dashboard'));
                    }, 80);
                  }}
                  className="lg:hidden w-8 h-8 flex items-center justify-center hover:bg-slate-700 rounded-full text-[#4599FF] hover:text-white transition-colors cursor-pointer"
                  title={
                    isBn
                      ? 'ভাসমান চ্যাট বাবল হিসেবে খুলুন'
                      : 'Pop Out Floating Messenger Bubble'
                  }
                >
                  <MessageCircle className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (passcodeCfg.enabled) {
                      setIsMessengerLocked(true);
                    } else {
                      pushSublayerHistory();
                      setIsSettingsViewOpen(true);
                      setActiveSettingsTab('privacy');
                      setShowPinSetupBox(true);
                    }
                  }}
                  className={`w-8 h-8 flex items-center justify-center hover:bg-slate-700 rounded-full transition-colors cursor-pointer ${
                    passcodeCfg.enabled ? 'text-emerald-400' : 'text-slate-300 hover:text-white'
                  }`}
                  title={
                    passcodeCfg.enabled
                      ? isBn
                        ? 'মেসেঞ্জার লক করুন'
                        : 'Lock Messenger Now'
                      : isBn
                      ? 'পাসকোড লক সেট করুন'
                      : 'Set Passcode Lock'
                  }
                >
                  <Lock className="w-4 h-4" />
                </button>

                <button
                  onClick={() => {
                    pushSublayerHistory();
                    setIsSettingsViewOpen(true);
                    setActiveSettingsTab('main');
                  }}
                  className="relative w-8 h-8 flex items-center justify-center hover:bg-slate-700 rounded-full text-slate-300 hover:text-white transition-colors cursor-pointer"
                  title="Chats Settings"
                >
                  <Settings className="w-4 h-4" />
                  {spamUnreadCount > 0 && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500" />
                  )}
                </button>

                <button
                  onClick={() => {
                    pushSublayerHistory();
                    setCreatedMeetRoom(null);
                    setIsJoinMeetModalOpen(true);
                  }}
                  className="h-8 px-2.5 flex items-center gap-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 rounded-full text-[11px] font-extrabold transition-colors cursor-pointer shrink-0"
                  title={
                    isBn
                      ? 'Juktora Meet — নতুন মিটিং বা কোড দিয়ে যুক্ত হোন'
                      : 'Juktora Meet — Start or join HD meeting'
                  }
                >
                  <Video className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isBn ? 'Juktora Meet' : 'Juktora Meet'}</span>
                </button>

                <button
                  onClick={() => {
                    pushSublayerHistory();
                    setIsNewGroupModalOpen(true);
                  }}
                  className="w-8 h-8 flex items-center justify-center bg-[#1877F2]/20 hover:bg-[#1877F2]/30 text-[#4599FF] rounded-full transition-colors cursor-pointer"
                  title="New Group Chat (+)"
                >
                  <NewGroupChatIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Normal-Sized Search Bar (Spam removed from front dashboard) */}
            <div className="px-2.5 py-2 border-b border-slate-800/80">
              <div className="flex items-center gap-2 bg-slate-800 rounded-full px-3 py-1.5 border border-slate-700/80 focus-within:border-[#1877F2]">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  placeholder="Search Messenger..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="bg-transparent border-none outline-hidden text-xs sm:text-[13px] text-white placeholder-slate-400 w-full"
                />
                {searchFilter && (
                  <button
                    onClick={() => setSearchFilter('')}
                    className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Compact Active Members Row */}
            <div className="px-2.5 py-1.5 border-b border-slate-700/80">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span>Active Now ({activeMembers.length})</span>
                </span>
                {hiddenActiveMemberIds.length > 0 && (
                  <button
                    onClick={() => {
                      setHiddenActiveMemberIds([]);
                      localStorage.removeItem('juktora_hidden_active_users');
                      triggerToast('Unhid all active members');
                    }}
                    className="text-[10px] text-[#1877F2] hover:underline cursor-pointer"
                  >
                    Unhide ({hiddenActiveMemberIds.length})
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                {activeMembers.length > 0 ? (
                  activeMembers.map((user) => (
                    <div
                      key={user.id}
                      onPointerDown={(e) => handleProfilePointerDown(user, e)}
                      onPointerMove={handleProfilePointerMove}
                      onPointerUp={clearProfileLongPress}
                      onPointerLeave={clearProfileLongPress}
                      onPointerCancel={clearProfileLongPress}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        clearProfileLongPress();
                        openProfileLongPressMenu(user, e.clientX, e.clientY);
                      }}
                      onClick={() => {
                        if (longPressTriggeredRef.current) {
                          longPressTriggeredRef.current = false;
                          return;
                        }
                        if (typeof window !== 'undefined' && window.innerWidth < 768) {
                          pushSublayerHistory();
                        }
                        setActiveContactId(user.id);
                      }}
                      className="flex flex-col items-center shrink-0 cursor-pointer group relative w-11"
                      title={user.name}
                    >
                      <div className="relative">
                        <img
                          src={user.avatar}
                          alt={user.name}
                          className="w-8 h-8 rounded-full object-cover ring-1.5 ring-emerald-500 group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-[#242526] rounded-full"></span>
                      </div>
                      <span className="text-[10px] font-medium text-slate-200 max-w-[44px] truncate text-center mt-0.5 leading-tight">
                        {user.name.split(' ')[0]}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-slate-400 py-0.5 italic">
                    No other active members visible right now
                  </p>
                )}
              </div>
            </div>

            {/* Messenger Dashboard Conversations List — Live 3-Stage Status Visible Directly on Dashboard */}
            <div className="flex-1 overflow-y-auto px-1.5 py-1 space-y-0.5">
              {sortedSidebarEntries.map((entry) => {
                if (entry.kind === 'group') {
                  const grpConv = entry.conv;
                  const isSelected = grpConv.id === activeContactId;
                  const unread = grpConv.unreadCount[currentUser.id] || 0;
                  const grpOutStage = db.getConversationOutgoingStatus(grpConv, currentUser.id);
                  const relTime = formatChatRelativeTime(entry.sortTs);
                  return (
                    <button
                      key={grpConv.id}
                      onClick={() => {
                        if (typeof window !== 'undefined' && window.innerWidth < 768) {
                          pushSublayerHistory();
                        }
                        setActiveContactId(grpConv.id);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-xl transition-colors text-left cursor-pointer ${
                        isSelected
                          ? 'bg-[#1877F2]/20 border border-[#1877F2]/40'
                          : 'hover:bg-slate-800/90'
                      }`}
                    >
                      <MessengerGroupAvatar
                        conv={grpConv}
                        currentUserId={currentUser.id}
                        allUsers={allUsers}
                        size="sm"
                      />

                      {/* Single-Line Profile + Message + Status */}
                      <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-hidden">
                        <span className="text-[13px] font-semibold text-white shrink-0 max-w-[38%] truncate leading-tight">
                          {grpConv.groupName || 'Group Chat'}
                        </span>
                        {grpConv.activeMeet && (
                          <span className="px-1.5 py-0.2 rounded-full bg-[#0084FF]/25 text-[9px] font-extrabold text-[#70B5FF] shrink-0">
                            CALL
                          </span>
                        )}
                        <span className="text-slate-500 text-[11px] shrink-0">·</span>
                        <div className="flex-1 min-w-0 overflow-hidden">
                          <SidebarLastMessagePreview
                            conversationId={grpConv.id}
                            rawText={grpConv.lastMessage?.text}
                            fallbackText={`${grpConv.participantIds.length} members`}
                            unread={unread > 0}
                            isFromMe={grpConv.lastMessage?.senderId === currentUser.id}
                            isReceiverHidden={false}
                            hidePreview={passcodeCfg.hidePreviews}
                            isBn={isBn}
                          />
                        </div>
                        {relTime && (
                          <span className="text-[10px] text-slate-400 shrink-0">{relTime}</span>
                        )}
                      </div>

                      {unread > 0 ? (
                        <span className="min-w-4 h-4 px-1 bg-[#1877F2] text-white text-[10px] font-bold rounded-full flex items-center justify-center shrink-0">
                          {unread}
                        </span>
                      ) : grpOutStage ? (
                        <MessengerDeliveryBadge stage={grpOutStage} isBn={isBn} />
                      ) : null}
                    </button>
                  );
                }

                const user = entry.user;
                const conv = entry.conv;
                const isSelected = user.id === activeContactId;
                const unread = conv?.unreadCount[currentUser.id] || 0;
                const convMsgs = conv ? db.getMessages(conv.id) : [];
                const latestMsg = convMsgs[convMsgs.length - 1];
                const isLatestHiddenForMe = Boolean(
                  latestMsg &&
                    latestMsg.senderId !== currentUser.id &&
                    (latestMsg.mediaUrl || latestMsg.zipAttachment) &&
                    latestMsg.receiverCanView === false
                );
                const dashboardOutStage = conv
                  ? db.getConversationOutgoingStatus(conv, currentUser.id, [
                      currentUser.id,
                      user.id,
                    ])
                  : undefined;
                const relTime = formatChatRelativeTime(entry.sortTs);

                return (
                  <button
                    key={user.id}
                    type="button"
                    onPointerDown={(e) => handleProfilePointerDown(user, e)}
                    onPointerMove={handleProfilePointerMove}
                    onPointerUp={clearProfileLongPress}
                    onPointerLeave={clearProfileLongPress}
                    onPointerCancel={clearProfileLongPress}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      clearProfileLongPress();
                      openProfileLongPressMenu(user, e.clientX, e.clientY);
                    }}
                    onClick={() => {
                      if (longPressTriggeredRef.current) {
                        longPressTriggeredRef.current = false;
                        return;
                      }
                      if (typeof window !== 'undefined' && window.innerWidth < 768) {
                        pushSublayerHistory();
                      }
                      setActiveContactId(user.id);
                    }}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-xl transition-colors text-left cursor-pointer ${
                      isSelected
                        ? 'bg-[#1877F2]/20 border border-[#1877F2]/40'
                        : 'hover:bg-slate-800/90'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <img
                        src={user.avatar}
                        alt={user.name}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover"
                      />
                      {user.isActive && (
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-[#242526] rounded-full"></span>
                      )}
                    </div>

                    {/* Single-Line Profile + Message + Status */}
                    <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-hidden">
                      <span className="text-[13px] font-semibold text-white shrink-0 max-w-[36%] truncate leading-tight flex items-center gap-1">
                        <span className="truncate">{user.name}</span>
                        {user.isVerified && (
                          <VerifiedBadge type={user.verifiedBadgeType || 'blue'} size="sm" />
                        )}
                      </span>
                      <span className="text-slate-500 text-[11px] shrink-0">·</span>
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <SidebarLastMessagePreview
                          conversationId={conv?.id || ''}
                          rawText={conv?.lastMessage?.text}
                          fallbackText={user.isActive ? 'Active now' : 'Tap to message'}
                          unread={unread > 0}
                          isFromMe={conv?.lastMessage?.senderId === currentUser.id}
                          isReceiverHidden={isLatestHiddenForMe}
                          hidePreview={passcodeCfg.hidePreviews}
                          isBn={isBn}
                        />
                      </div>
                      {relTime && (
                        <span
                          className={`text-[10px] font-semibold shrink-0 ${
                            unread > 0 ? 'text-[#4599FF]' : 'text-slate-400'
                          }`}
                        >
                          {relTime}
                        </span>
                      )}
                    </div>

                    {unread > 0 ? (
                      <span className="min-w-4 h-4 px-1 bg-[#1877F2] text-white text-[10px] font-bold rounded-full flex items-center justify-center shrink-0">
                        {unread}
                      </span>
                    ) : dashboardOutStage ? (
                      <MessengerDeliveryBadge stage={dashboardOutStage} isBn={isBn} />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Floating Long-Press Profile Context Menu (Closes on outside click) */}
      {longPressTarget && (
        <div
          ref={longPressMenuRef}
          style={{ left: `${longPressTarget.x}px`, top: `${longPressTarget.y}px` }}
          className="fixed z-80 w-60 rounded-2xl bg-[#242526] border border-slate-700 shadow-2xl p-2 space-y-1 animate-in zoom-in-95 fade-in duration-150"
        >
          <div className="flex items-center gap-2.5 px-2.5 py-2 border-b border-slate-800">
            <img
              src={longPressTarget.user.avatar}
              alt={longPressTarget.user.name}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-white truncate">
                {longPressTarget.user.name}
              </p>
              <p className="text-[10px] text-slate-400 truncate">
                {db.isMessengerUserIgnored(longPressTarget.user.id)
                  ? isBn
                    ? 'বর্তমানে Spam / Ignore তালিকায় আছে'
                    : 'Currently in Spam / Ignored'
                  : isBn
                  ? 'প্রোফাইল অপশন'
                  : 'Messenger Profile Options'}
              </p>
            </div>
          </div>

          {db.isMessengerUserIgnored(longPressTarget.user.id) ? (
            <button
              type="button"
              onClick={() => handleUnignoreMessengerContact(longPressTarget.user)}
              className="w-full px-3 py-2 rounded-xl hover:bg-slate-800 text-left flex items-center gap-2.5 text-xs font-bold text-[#4599FF] cursor-pointer transition-colors"
            >
              <Eye className="w-4 h-4 shrink-0" />
              <div>
                <p>{isBn ? 'ইগনোর সরান (Unignore)' : 'Unignore'}</p>
                <p className="text-[10px] font-normal text-slate-400">
                  {isBn ? 'আবার মূল Chats তালিকায় ফিরিয়ে আনুন' : 'Move back to main Chats'}
                </p>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleIgnoreMessengerContact(longPressTarget.user)}
              className="w-full px-3 py-2 rounded-xl hover:bg-rose-500/15 text-left flex items-center gap-2.5 text-xs font-bold text-rose-400 cursor-pointer transition-colors"
            >
              <EyeOff className="w-4 h-4 shrink-0" />
              <div>
                <p>{isBn ? 'Ignore করুন' : 'Ignore'}</p>
                <p className="text-[10px] font-normal text-slate-400">
                  {isBn
                    ? 'কল ও মেসেজ সামনে আসবে না, Spam-এ জমা হবে'
                    : 'Hide calls & messages into Spam'}
                </p>
              </div>
            </button>
          )}

          {/* Hide / Unhide from Active List via Profile Long-Press ONLY */}
          <button
            type="button"
            onClick={() => {
              const target = longPressTarget.user;
              setLongPressTarget(null);
              toggleHideActiveMember(target.id);
            }}
            className="w-full px-3 py-2 rounded-xl hover:bg-slate-800 text-left flex items-center gap-2.5 text-xs font-bold text-slate-200 cursor-pointer transition-colors"
          >
            {hiddenActiveMemberIds.includes(longPressTarget.user.id) ? (
              <Eye className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <EyeOff className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <div>
              <p>
                {hiddenActiveMemberIds.includes(longPressTarget.user.id)
                  ? isBn
                    ? 'Active List-এ আবার দেখান'
                    : 'Show in active list'
                  : isBn
                  ? 'Hide from active list'
                  : 'Hide from active list'}
              </p>
              <p className="text-[10px] font-normal text-slate-400">
                {hiddenActiveMemberIds.includes(longPressTarget.user.id)
                  ? isBn
                    ? 'উপরের Active তালিকায় প্রোফাইলটি ফিরিয়ে আনুন'
                    : 'Restore profile in Active Now row'
                  : isBn
                  ? 'উপরের Active তালিকা থেকে লুকিয়ে রাখুন'
                  : 'Hide this profile from Active Now row'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              const target = longPressTarget.user;
              setLongPressTarget(null);
              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                setIsSettingsViewOpen(false);
              }
              setActiveContactId(target.id);
            }}
            className="w-full px-3 py-2 rounded-xl hover:bg-slate-800 text-left flex items-center gap-2.5 text-xs font-semibold text-slate-200 cursor-pointer transition-colors"
          >
            <MessageCircle className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              {db.isMessengerUserIgnored(longPressTarget.user.id)
                ? isBn
                  ? 'Spam চ্যাট ও কল খুলুন'
                  : 'Open Muted Chat & Calls'
                : isBn
                ? 'চ্যাট খুলুন'
                : 'Open Chat'}
            </span>
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* Right Active Chat Workspace                                   */}
      {/* ============================================================ */}
      {activeContact ? (
        <div
          className={`flex-1 flex flex-col h-full bg-[#18191a] ${
            activeContactId && !isSettingsViewOpen ? 'flex' : 'hidden md:flex'
          }`}
        >
          {/* Normal-Sized Chat Header — Tap Contact Header or (i) Info Icon for Messenger-Style Customization */}
          <div className="h-13 px-3 bg-[#242526] border-b border-slate-800 flex items-center justify-between shadow-xs shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                onClick={() => setActiveContactId('')}
                className="md:hidden p-1.5 hover:bg-slate-700 rounded-full text-slate-300 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  pushSublayerHistory();
                  setCustomizeSection('none');
                  if (activeGroupConv) {
                    setEditingGroupName(activeGroupConv.groupName || '');
                  }
                  setShowChatInfoModal(true);
                }}
                className="flex items-center gap-2.5 min-w-0 px-1.5 py-1 rounded-xl hover:bg-slate-800/80 transition-colors text-left cursor-pointer"
                title={isBn ? 'চ্যাট ইনফো ও কাস্টমাইজেশন খুলুন' : 'Open Chat Info & Customize'}
              >
                {activeGroupConv ? (
                  <MessengerGroupAvatar
                    conv={activeGroupConv}
                    currentUserId={currentUser.id}
                    allUsers={allUsers}
                    size="sm"
                  />
                ) : (
                  <div className="relative shrink-0">
                    <img
                      src={activeContact.avatar}
                      alt={activeContact.name}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover"
                    />
                    {activeContact.isActive && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-[#242526] rounded-full"></span>
                    )}
                  </div>
                )}

                <div className="min-w-0">
                  <h3 className="font-bold text-[13px] sm:text-sm text-white flex items-center gap-1 truncate">
                    <span className="truncate">{activeContact.name}</span>
                    {activeContact.isVerified && (
                      <VerifiedBadge type={activeContact.verifiedBadgeType || 'blue'} size="sm" />
                    )}
                  </h3>
                  <p className="text-[11px] text-emerald-400 font-medium truncate">
                    {activeGroupConv
                      ? activeContact.lastActive
                      : activeContact.isActive
                      ? 'Active now'
                      : activeContact.lastActive}
                  </p>
                </div>
              </button>
            </div>

            {/* Normal-Sized Header Action Bar */}
            <div className="flex items-center gap-1 shrink-0">
              {(currentConv?.autoDeleteSec || 0) > 0 && (
                <span
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-[10px] font-extrabold text-amber-300"
                  title={isBn ? 'অটো-ডিলিট টাইমার চালু' : 'Self-destruct timer enabled'}
                >
                  <Timer className="w-3 h-3" />
                  <span>
                    {(currentConv?.autoDeleteSec || 0) >= 3600
                      ? `${Math.round((currentConv?.autoDeleteSec || 0) / 3600)}h`
                      : (currentConv?.autoDeleteSec || 0) >= 60
                      ? `${Math.round((currentConv?.autoDeleteSec || 0) / 60)}m`
                      : `${currentConv?.autoDeleteSec}s`}
                  </span>
                </span>
              )}
              {currentConv?.protectContent && (
                <span
                  className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-extrabold text-emerald-300"
                  title={isBn ? 'সেভ ও ফরোয়ার্ড সুরক্ষিত' : 'Saving & Copying Restricted'}
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>Protected</span>
                </span>
              )}
              {isCurrentContactMessengerIgnored ? (
                <>
                  <span
                    className="px-2 py-1 rounded-full text-[11px] font-bold border bg-amber-500/15 border-amber-500/40 text-amber-300 flex items-center gap-1"
                    title={
                      isBn
                        ? 'আপনি মেসেজ পড়লেও প্রেরক কখনোই জানতে পারবে না'
                        : 'Sender never sees Read when you view messages in Spam'
                    }
                  >
                    <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden sm:inline">
                      {isBn ? 'গোপন Read (অজানা)' : 'Silent Read'}
                    </span>
                  </span>
                  {directContact && (
                    <button
                      type="button"
                      onClick={() => handleUnignoreMessengerContact(directContact)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#1877F2]/20 hover:bg-[#1877F2] text-[#4599FF] hover:text-white transition-colors cursor-pointer"
                    >
                      {isBn ? 'ইগনোর সরান' : 'Unignore'}
                    </button>
                  )}
                </>
              ) : !activeGroupConv ? (
                <button
                  type="button"
                  onClick={handleToggleMyReadReceipt}
                  className={`px-2 py-1 rounded-full text-[11px] font-bold border flex items-center gap-1 transition-colors cursor-pointer ${
                    readReceiptsEnabled
                      ? 'bg-[#1877F2]/15 border-[#1877F2]/45 text-[#4599FF] hover:bg-[#1877F2]/25'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                  title={
                    isBn
                      ? 'আপনি মেসেজ পড়েছেন কিনা তা প্রেরক দেখতে পাবে কিনা অন/অফ করুন'
                      : 'Toggle whether sender sees Read when you read messages'
                  }
                >
                  {readReceiptsEnabled ? (
                    <CheckCheck className="w-3.5 h-3.5 text-[#4599FF]" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span className="hidden sm:inline">
                    {readReceiptsEnabled
                      ? isBn
                        ? 'Read: চালু'
                        : 'Read: ON'
                      : isBn
                      ? 'Read: বন্ধ'
                      : 'Read: OFF'}
                  </span>
                </button>
              ) : null}

              {/* Messenger 1:1 Call & Messenger Group Call Audio / Video Buttons */}
              <button
                onClick={() => {
                  if (activeGroupConv) {
                    handleStartOrJoinGroupMeet(activeGroupConv, undefined, false);
                    return;
                  }
                  if (onStartGlobalCall) {
                    onStartGlobalCall(activeContact, false, undefined, undefined, {
                      callMode: 'messenger_1on1',
                    });
                  } else {
                    setActiveCall({ isVideo: false, callMode: 'messenger_1on1' });
                  }
                }}
                className={`p-1.5 hover:bg-slate-700 text-[#0084FF] rounded-full transition-colors cursor-pointer ${
                  activeGroupConv?.activeMeet && !activeGroupConv.activeMeet.isVideo
                    ? 'bg-[#0084FF]/20 ring-2 ring-[#0084FF]/40 animate-pulse'
                    : ''
                }`}
                title={
                  activeGroupConv
                    ? activeGroupConv.activeMeet
                      ? isBn
                        ? 'গ্রুপ অডিও কলে যোগ দিন'
                        : 'Join Messenger Group Call'
                      : isBn
                      ? 'গ্রুপ অডিও কল শুরু করুন'
                      : 'Start Messenger Group Audio Call'
                    : isBn
                    ? 'মেসেঞ্জার অডিও কল'
                    : 'Messenger Audio Call'
                }
              >
                <Phone className="w-4 h-4" />
              </button>

              <button
                onClick={() => {
                  if (activeGroupConv) {
                    handleStartOrJoinGroupMeet(activeGroupConv, undefined, true);
                    return;
                  }
                  if (onStartGlobalCall) {
                    onStartGlobalCall(activeContact, true, undefined, undefined, {
                      callMode: 'messenger_1on1',
                    });
                  } else {
                    setActiveCall({ isVideo: true, callMode: 'messenger_1on1' });
                  }
                }}
                className={`p-1.5 hover:bg-slate-700 text-[#0084FF] rounded-full transition-colors cursor-pointer ${
                  activeGroupConv?.activeMeet?.isVideo
                    ? 'bg-[#0084FF]/20 ring-2 ring-[#0084FF]/40 animate-pulse'
                    : ''
                }`}
                title={
                  activeGroupConv
                    ? activeGroupConv.activeMeet
                      ? isBn
                        ? 'গ্রুপ ভিডিও কলে যোগ দিন'
                        : 'Join Messenger Group Video Call'
                      : isBn
                      ? 'গ্রুপ ভিডিও কল শুরু করুন'
                      : 'Start Messenger Group Video Call'
                    : isBn
                    ? 'মেসেঞ্জার ভিডিও কল'
                    : 'Messenger Video Call'
                }
              >
                <Video className="w-4 h-4" />
              </button>

              {/* Authentic Messenger Chat Info & Customize Button (i) */}
              <button
                type="button"
                onClick={() => {
                  pushSublayerHistory();
                  setCustomizeSection('none');
                  if (activeGroupConv) {
                    setEditingGroupName(activeGroupConv.groupName || '');
                  }
                  setShowChatInfoModal(true);
                }}
                className="p-1.5 hover:bg-slate-700 text-[#0084FF] rounded-full transition-colors cursor-pointer"
                title={isBn ? 'চ্যাট ইনফো ও কাস্টমাইজেশন' : 'Chat Info & Settings'}
              >
                <Info className="w-4 h-4" />
              </button>

              <button
                onClick={() => {
                  pushSublayerHistory();
                  setIsSettingsViewOpen(true);
                  setActiveSettingsTab('main');
                }}
                className="p-1.5 hover:bg-slate-700 text-slate-300 hover:text-white rounded-full transition-colors cursor-pointer"
                title="Chats Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Live Active Messenger Group Call Banner inside Group Chat */}
          {activeGroupConv?.activeMeet && (
            <div className="px-3.5 py-2 bg-gradient-to-r from-[#003a75]/90 via-[#1b1f38] to-[#2c1250]/90 border-b border-[#0084FF]/40 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#4599FF] animate-ping shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white truncate">
                    {isBn
                      ? `গ্রুপ ${activeGroupConv.activeMeet.isVideo ? 'ভিডিও' : 'অডিও'} কল চলছে · ${activeGroupConv.activeMeet.title}`
                      : `Messenger Group ${activeGroupConv.activeMeet.isVideo ? 'Video' : 'Audio'} Call · ${activeGroupConv.activeMeet.title}`}
                  </p>
                  <p className="text-[11px] text-[#9ecaff] font-medium truncate">
                    {isBn
                      ? `${activeGroupConv.activeMeet.participantIds?.length || 1} জন কলে আছেন`
                      : `${activeGroupConv.activeMeet.participantIds?.length || 1} in call`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStartOrJoinGroupMeet(activeGroupConv)}
                  className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#0084FF] to-[#8C30F5] hover:brightness-110 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  {activeGroupConv.activeMeet.isVideo ? (
                    <Video className="w-3.5 h-3.5" />
                  ) : (
                    <Phone className="w-3.5 h-3.5" />
                  )}
                  <span>{isBn ? 'কলে যোগ দিন' : 'Join Call'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Authentic Messenger Chat Details, Group Management & Customize Sheet */}
          {showChatInfoModal && (
            <div
              onClick={() => setShowChatInfoModal(false)}
              className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-[#242526] rounded-3xl border border-slate-700/90 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
              >
                <input
                  ref={editGroupPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleEditGroupPhotoPick}
                  className="hidden"
                />

                {/* Top Bar */}
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-sm font-extrabold text-white">
                    {activeGroupConv
                      ? isBn
                        ? 'গ্রুপ চ্যাট ইনফো ও সেটিংস'
                        : 'Group Info & Settings'
                      : isBn
                      ? 'চ্যাট কাস্টমাইজেশন'
                      : 'Customize Chat'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowChatInfoModal(false)}
                    className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 overflow-y-auto space-y-4">
                  {/* Messenger Profile / Group Header */}
                  <div className="flex flex-col items-center text-center pt-1 pb-2">
                    <div className="relative mb-2.5">
                      {activeGroupConv ? (
                        <>
                          <MessengerGroupAvatar
                            conv={activeGroupConv}
                            currentUserId={currentUser.id}
                            allUsers={allUsers}
                            size="lg"
                          />
                          <button
                            type="button"
                            disabled={isUploadingGroupPhoto}
                            onClick={() => editGroupPhotoInputRef.current?.click()}
                            className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#1877F2] hover:bg-blue-600 text-white flex items-center justify-center border-2 border-[#242526] shadow-md cursor-pointer"
                            title={isBn ? 'গ্রুপের ছবি পরিবর্তন করুন' : 'Change group photo'}
                          >
                            <Camera className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <img
                            src={activeContact.avatar}
                            alt={activeContact.name}
                            referrerPolicy="no-referrer"
                            className="w-18 h-18 rounded-full object-cover ring-2 ring-slate-700"
                          />
                          {activeContact.isActive && (
                            <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-[#242526] rounded-full" />
                          )}
                        </>
                      )}
                    </div>

                    {activeGroupConv && isEditingGroupName ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (editingGroupName.trim()) {
                            db.updateGroupConversationInfo(activeGroupConv.id, {
                              groupName: editingGroupName.trim(),
                            });
                            setIsEditingGroupName(false);
                            triggerToast(isBn ? 'গ্রুপের নাম আপডেট হয়েছে' : 'Group name updated');
                          }
                        }}
                        className="flex items-center gap-1.5 w-full max-w-xs mt-1"
                      >
                        <input
                          type="text"
                          value={editingGroupName}
                          onChange={(e) => setEditingGroupName(e.target.value)}
                          className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-hidden focus:border-[#1877F2]"
                          placeholder="Group name"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-xl bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      </form>
                    ) : (
                      <h4 className="text-base font-extrabold text-white flex items-center justify-center gap-1.5">
                        <span>{activeContact.name}</span>
                        {activeContact.isVerified && (
                          <VerifiedBadge type={activeContact.verifiedBadgeType || 'blue'} size="sm" />
                        )}
                        {activeGroupConv && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGroupName(activeGroupConv.groupName || '');
                              setIsEditingGroupName(true);
                            }}
                            className="p-1 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                            title="Rename group"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </h4>
                    )}

                    <span className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-800 text-[11px] font-semibold text-slate-300">
                      <Lock className="w-3 h-3 text-emerald-400" />
                      <span>
                        {activeGroupConv
                          ? `${activeGroupConv.participantIds.length} members · E2E encrypted`
                          : isBn
                          ? 'এন্ড-টু-এন্ড এনক্রিপ্টেড'
                          : 'End-to-end encrypted'}
                      </span>
                    </span>

                    {/* Messenger Group Quick Action Row (Video Call, Audio Call, Add People, Mute) */}
                    {activeGroupConv && (
                      <div className="grid grid-cols-4 gap-2 w-full mt-3.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setShowChatInfoModal(false);
                            handleStartOrJoinGroupMeet(activeGroupConv, undefined, true);
                          }}
                          className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-[#0084FF]/15 hover:bg-[#0084FF]/25 text-[#70B5FF] cursor-pointer"
                        >
                          <Video className="w-4 h-4 text-[#4599FF]" />
                          <span className="text-[11px] font-bold">
                            {activeGroupConv.activeMeet ? 'Join Call' : 'Video'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowChatInfoModal(false);
                            handleStartOrJoinGroupMeet(activeGroupConv, undefined, false);
                          }}
                          className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                        >
                          <Phone className="w-4 h-4 text-[#4599FF]" />
                          <span className="text-[11px] font-bold">Audio</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowAddGroupMembersPanel((prev) => !prev)}
                          className={`flex flex-col items-center gap-1 p-2 rounded-2xl cursor-pointer ${
                            showAddGroupMembersPanel
                              ? 'bg-[#1877F2] text-white'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                          }`}
                        >
                          <UserPlus className="w-4 h-4" />
                          <span className="text-[11px] font-bold">Add</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            db.toggleConversationMute(activeGroupConv.id);
                            triggerToast(
                              activeGroupConv.isMuted
                                ? 'Group notifications unmuted'
                                : 'Group notifications muted'
                            );
                          }}
                          className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                        >
                          {activeGroupConv.isMuted ? (
                            <BellOff className="w-4 h-4 text-amber-400" />
                          ) : (
                            <Bell className="w-4 h-4 text-slate-300" />
                          )}
                          <span className="text-[11px] font-bold">
                            {activeGroupConv.isMuted ? 'Muted' : 'Mute'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Add People to Group Panel */}
                  {activeGroupConv && showAddGroupMembersPanel && (
                    <div className="bg-slate-900/80 border border-slate-700 rounded-2xl p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white">
                          {isBn ? 'গ্রুপে নতুন সদস্য যুক্ত করুন' : 'Add People to Group'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAddGroupMembersPanel(false)}
                          className="text-xs text-slate-400 hover:text-white cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                      <input
                        type="text"
                        value={addGroupMemberSearch}
                        onChange={(e) => setAddGroupMemberSearch(e.target.value)}
                        placeholder={isBn ? 'বন্ধু খুঁজুন...' : 'Search people to add...'}
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-400 outline-hidden"
                      />
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {otherUsers
                          .filter(
                            (u) =>
                              db.areUsersFriends(currentUser.id, u.id) &&
                              !activeGroupConv.participantIds.includes(u.id) &&
                              (!addGroupMemberSearch.trim() ||
                                u.name
                                  .toLowerCase()
                                  .includes(addGroupMemberSearch.trim().toLowerCase()))
                          )
                          .slice(0, 15)
                          .map((u) => (
                            <div
                              key={u.id}
                              className="flex items-center justify-between p-1.5 rounded-xl hover:bg-slate-800"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <img
                                  src={u.avatar}
                                  alt=""
                                  className="w-7 h-7 rounded-full object-cover shrink-0"
                                />
                                <span className="text-xs font-semibold text-white truncate">
                                  {u.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  db.addMembersToGroupConversation(activeGroupConv.id, [u.id]);
                                  triggerToast(
                                    activeGroupConv.adminApprovalRequired &&
                                      !db.isGroupConversationAdmin(activeGroupConv, currentUser.id)
                                      ? isBn
                                        ? `${u.name}-কে যুক্ত করার জন্য অ্যাডমিন অনুমোদনের অনুরোধ পাঠানো হয়েছে`
                                        : `Request sent to admins to approve ${u.name}`
                                      : `${u.name} added to group`
                                  );
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#1877F2] hover:bg-blue-600 text-white text-[11px] font-bold cursor-pointer shrink-0"
                              >
                                Add
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Customize Chat Section (Authentic Messenger Rows: Theme + Quick Reaction) */}
                  <div className="space-y-1.5">
                    <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Customize chat
                    </p>

                    <div className="bg-slate-800/70 rounded-2xl border border-slate-700/80 divide-y divide-slate-700/70 overflow-hidden">
                      {/* 1. Theme Row */}
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setCustomizeSection((prev) => (prev === 'theme' ? 'none' : 'theme'))
                          }
                          className="w-full px-3.5 py-3 hover:bg-slate-800 flex items-center justify-between text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-6 h-6 rounded-full shrink-0 ring-2 ring-white/25 ${currentTheme.bg}`}
                            />
                            <div>
                              <p className="text-sm font-bold text-white">
                                {isBn ? 'থিম (Theme)' : 'Theme'}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {CHAT_THEME_LABELS[currentThemeKey]
                                  ? isBn
                                    ? CHAT_THEME_LABELS[currentThemeKey].bn
                                    : CHAT_THEME_LABELS[currentThemeKey].en
                                  : currentThemeKey}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-[#4599FF]">
                            {isBn ? 'পরিবর্তন' : 'Change'}
                          </span>
                        </button>

                        {customizeSection === 'theme' && (
                          <div className="px-3.5 pb-3.5 pt-1 grid grid-cols-2 gap-2 bg-slate-900/50">
                            {Object.keys(CHAT_THEMES).map((key) => {
                              const label = CHAT_THEME_LABELS[key]
                                ? isBn
                                  ? CHAT_THEME_LABELS[key].bn
                                  : CHAT_THEME_LABELS[key].en
                                : key;
                              const selected = currentThemeKey === key;
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => handleChangeTheme(key)}
                                  className={`p-2 rounded-xl border flex items-center gap-2.5 text-left cursor-pointer transition-all ${
                                    selected
                                      ? 'bg-[#1877F2]/20 border-[#1877F2]'
                                      : 'bg-slate-800 border-slate-700 hover:bg-slate-700/80'
                                  }`}
                                >
                                  <span
                                    className={`w-6 h-6 rounded-full shrink-0 ${CHAT_THEMES[key].bg}`}
                                  />
                                  <span className="text-xs font-semibold text-white truncate">
                                    {label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* 2. Quick Reaction Row (Messenger Like Button Customizer) */}
                      <div>
                        {activeGroupConv && !db.isGroupConversationAdmin(activeGroupConv, currentUser.id) ? (
                          <div className="w-full px-3.5 py-3 flex items-center justify-between text-left opacity-80">
                            <div className="flex items-center gap-3">
                              <span className="w-6 h-6 flex items-center justify-center text-lg leading-none shrink-0">
                                {currentQuickEmoji === '👍' ? (
                                  <ThumbsUp className="w-5 h-5 fill-[#1877F2] stroke-none" />
                                ) : (
                                  currentQuickEmoji
                                )}
                              </span>
                              <div>
                                <p className="text-sm font-bold text-white flex items-center gap-1.5">
                                  <span>{isBn ? 'কুইক রিঅ্যাকশন' : 'Quick reaction'}</span>
                                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {isBn
                                    ? 'শুধুমাত্র গ্রুপ অ্যাডমিন কুইক রিঅ্যাকশন পরিবর্তন করতে পারেন'
                                    : 'Only group admins can change the quick reaction emoji'}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-extrabold text-amber-400 bg-amber-500/15 px-2 py-0.5 rounded-full">
                              Admin only
                            </span>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setCustomizeSection((prev) =>
                                  prev === 'quick_reaction' ? 'none' : 'quick_reaction'
                                )
                              }
                              className="w-full px-3.5 py-3 hover:bg-slate-800 flex items-center justify-between text-left transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-3">
                                <span className="w-6 h-6 flex items-center justify-center text-lg leading-none shrink-0">
                                  {currentQuickEmoji === '👍' ? (
                                    <ThumbsUp className="w-5 h-5 fill-[#1877F2] stroke-none" />
                                  ) : (
                                    currentQuickEmoji
                                  )}
                                </span>
                                <div>
                                  <p className="text-sm font-bold text-white">
                                    {isBn ? 'কুইক রিঅ্যাকশন (Quick reaction)' : 'Quick reaction'}
                                  </p>
                                  <p className="text-[11px] text-slate-400">
                                    {isBn
                                      ? 'চ্যাটের লাইক বাটন ইমোজি পরিবর্তন করুন'
                                      : 'Change the chat Like button emoji'}
                                  </p>
                                </div>
                              </div>
                              <span className="text-xs font-bold text-[#4599FF]">
                                {isBn ? 'পরিবর্তন' : 'Change'}
                              </span>
                            </button>

                            {customizeSection === 'quick_reaction' && (
                              <div className="px-3.5 pb-3.5 pt-2 bg-slate-900/50">
                                <QuickReactionEmojiPicker
                                  currentEmoji={currentQuickEmoji}
                                  isBn={isBn}
                                  onSelectEmoji={(em) => {
                                    handleChangeQuickEmoji(em);
                                    setShowChatInfoModal(false);
                                  }}
                                />
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Group Description & Invite Link Section */}
                  {activeGroupConv && (
                    <div className="space-y-2">
                      {/* Group Description */}
                      <div className="bg-slate-800/70 rounded-2xl border border-slate-700/80 p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            {isBn ? 'গ্রুপের বিবরণ (Description)' : 'Group Description'}
                          </span>
                          {db.isGroupConversationAdmin(activeGroupConv, currentUser.id) && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGroupDesc(activeGroupConv.groupDescription || '');
                                setIsEditingGroupDesc((prev) => !prev);
                              }}
                              className="text-xs text-[#4599FF] hover:underline font-semibold cursor-pointer"
                            >
                              {isEditingGroupDesc ? (isBn ? 'বাতিল' : 'Cancel') : (isBn ? 'সম্পাদনা' : 'Edit')}
                            </button>
                          )}
                        </div>

                        {isEditingGroupDesc ? (
                          <div className="space-y-2 pt-1">
                            <textarea
                              rows={2}
                              value={editingGroupDesc}
                              onChange={(e) => setEditingGroupDesc(e.target.value)}
                              placeholder={isBn ? 'গ্রুপ সম্পর্কে লিখুন...' : 'Describe what this group is about...'}
                              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 outline-hidden focus:border-[#1877F2]"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setIsEditingGroupDesc(false)}
                                className="px-3 py-1 rounded-lg bg-slate-700 text-xs text-slate-300"
                              >
                                {isBn ? 'বাতিল' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  db.updateGroupConversationInfo(activeGroupConv.id, {
                                    groupDescription: editingGroupDesc.trim(),
                                  });
                                  setIsEditingGroupDesc(false);
                                  triggerToast(isBn ? 'গ্রুপের বিবরণ আপডেট হয়েছে' : 'Description updated');
                                }}
                                className="px-3.5 py-1 rounded-lg bg-[#1877F2] text-xs font-bold text-white shadow-xs cursor-pointer"
                              >
                                {isBn ? 'সংরক্ষণ' : 'Save'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-300 whitespace-pre-line leading-relaxed">
                            {activeGroupConv.groupDescription ||
                              (isBn ? 'কোনো বিবরণ যোগ করা হয়নি।' : 'No description provided yet.')}
                          </p>
                        )}
                      </div>

                      {/* Group Invite Link & Custom Link Code */}
                      <div className="bg-slate-800/70 rounded-2xl border border-slate-700/80 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            {isBn ? 'গ্রুপ ইনভাইট লিংক' : 'Group Invite Link'}
                          </span>
                          {db.isGroupConversationAdmin(activeGroupConv, currentUser.id) && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingInviteCode(activeGroupConv.groupInviteCode || activeGroupConv.id);
                                setIsEditingInviteCode((prev) => !prev);
                              }}
                              className="text-xs text-[#4599FF] hover:underline font-semibold cursor-pointer"
                            >
                              {isEditingInviteCode ? (isBn ? 'বাতিল' : 'Cancel') : (isBn ? 'কাস্টমাইজ লিংক' : 'Customize Code')}
                            </button>
                          )}
                        </div>

                        {isEditingInviteCode ? (
                          <div className="space-y-2 pt-1">
                            <label className="text-[11px] text-slate-400 block">
                              {isBn ? 'কাস্টম ইনভাইট কোড (যেমন: batch24 বা dream-team)' : 'Custom Invite Code'}
                            </label>
                            <input
                              type="text"
                              value={editingInviteCode}
                              onChange={(e) => setEditingInviteCode(e.target.value)}
                              placeholder="e.g. batch24"
                              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-hidden focus:border-[#1877F2]"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setIsEditingInviteCode(false)}
                                className="px-3 py-1 rounded-lg bg-slate-700 text-xs text-slate-300"
                              >
                                {isBn ? 'বাতিল' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const clean = editingInviteCode.trim().replace(/[^a-zA-Z0-9_-]/g, '');
                                  if (clean) {
                                    db.updateGroupConversationInfo(activeGroupConv.id, {
                                      groupInviteCode: clean,
                                    });
                                    setIsEditingInviteCode(false);
                                    triggerToast(isBn ? 'ইনভাইট কোড আপডেট হয়েছে' : 'Invite code updated');
                                  }
                                }}
                                className="px-3.5 py-1 rounded-lg bg-[#1877F2] text-xs font-bold text-white shadow-xs cursor-pointer"
                              >
                                {isBn ? 'সংরক্ষণ' : 'Save Code'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-slate-900 rounded-xl px-3 py-1.5 text-xs text-slate-300 font-mono truncate select-all">
                              {typeof window !== 'undefined'
                                ? `${window.location.origin}/?groupInvite=${activeGroupConv.groupInviteCode || activeGroupConv.id}`
                                : `https://juktora.com/?groupInvite=${activeGroupConv.groupInviteCode || activeGroupConv.id}`}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const url = `${window.location.origin}/?groupInvite=${activeGroupConv.groupInviteCode || activeGroupConv.id}`;
                                void navigator.clipboard?.writeText(url).catch(() => {});
                                triggerToast(isBn ? 'গ্রুপ ইনভাইট লিংক কপি হয়েছে' : 'Group invite link copied!');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer flex items-center gap-1 shrink-0"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>{isBn ? 'কপি' : 'Copy'}</span>
                            </button>
                          </div>
                        )}

                        {/* Admin Approval Switch */}
                        {db.isGroupConversationAdmin(activeGroupConv, currentUser.id) && (
                          <div className="pt-2 border-t border-slate-700/70 flex items-center justify-between">
                            <div>
                              <p className="text-xs font-bold text-white">
                                {isBn ? 'অ্যাডমিন অনুমোদন আবশ্যক (Admin Approval)' : 'Require Admin Approval'}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {isBn
                                  ? 'অন থাকলে নতুন সদস্যরা অ্যাডমিনের অনুমোদন ছাড়া যুক্ত হতে পারবে না'
                                  : 'New members must be approved by an admin before joining'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const nextVal = !activeGroupConv.adminApprovalRequired;
                                db.updateGroupConversationInfo(activeGroupConv.id, {
                                  adminApprovalRequired: nextVal,
                                });
                                triggerToast(
                                  nextVal
                                    ? isBn
                                      ? 'অ্যাডমিন অনুমোদন চালু করা হয়েছে'
                                      : 'Admin approval required turned ON'
                                    : isBn
                                    ? 'অ্যাডমিন অনুমোদন বন্ধ করা হয়েছে'
                                    : 'Admin approval required turned OFF'
                                );
                              }}
                              className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                                activeGroupConv.adminApprovalRequired ? 'bg-[#1877F2]' : 'bg-slate-700'
                              }`}
                            >
                              <div
                                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                                  activeGroupConv.adminApprovalRequired ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Pending Member Requests (Visible to Admins) */}
                      {db.isGroupConversationAdmin(activeGroupConv, currentUser.id) &&
                        activeGroupConv.pendingMemberIds &&
                        activeGroupConv.pendingMemberIds.length > 0 && (
                          <div className="bg-slate-800/70 rounded-2xl border border-amber-500/40 p-3.5 space-y-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                              <Crown className="w-3.5 h-3.5" />
                              <span>
                                {isBn
                                  ? `যোগদানের অপেক্ষমাণ অনুরোধ (${activeGroupConv.pendingMemberIds.length})`
                                  : `Pending Join Requests (${activeGroupConv.pendingMemberIds.length})`}
                              </span>
                            </span>
                            <div className="divide-y divide-slate-700/60 max-h-44 overflow-y-auto">
                              {activeGroupConv.pendingMemberIds.map((pUid) => {
                                const pUser = allUsers.find((u) => u.id === pUid) || db.getUser(pUid);
                                if (!pUser) return null;
                                return (
                                  <div key={pUid} className="py-2 flex items-center justify-between gap-2">
                                    <div
                                      onClick={() => {
                                        setShowChatInfoModal(false);
                                        onViewProfile?.(pUid);
                                      }}
                                      className="flex items-center gap-2 min-w-0 cursor-pointer hover:opacity-85"
                                    >
                                      <img
                                        src={pUser.avatar}
                                        alt=""
                                        className="w-7 h-7 rounded-full object-cover shrink-0"
                                      />
                                      <span className="text-xs font-semibold text-white truncate">
                                        {pUser.name}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          db.approvePendingGroupMember(activeGroupConv.id, pUid, true);
                                          triggerToast(isBn ? `${pUser.name} অনুমোদিত হয়েছে` : `Approved ${pUser.name}`);
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                                      >
                                        {isBn ? 'অনুমোদন' : 'Approve'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          db.approvePendingGroupMember(activeGroupConv.id, pUid, false);
                                          triggerToast(isBn ? 'অনুরোধ বাতিল করা হয়েছে' : 'Declined');
                                        }}
                                        className="px-2 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-[11px] cursor-pointer"
                                      >
                                        {isBn ? 'বাতিল' : 'Decline'}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                    </div>
                  )}

                  {/* Authentic Messenger Group Members & Admin Controls */}
                  {activeGroupConv && (
                    <div className="space-y-1.5">
                      <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Chat members ({activeGroupConv.participantIds.length})
                      </p>
                      <div className="bg-slate-800/70 rounded-2xl border border-slate-700/80 divide-y divide-slate-700/60 overflow-hidden">
                        {activeGroupConv.participantIds.map((pid) => {
                          const member =
                            pid === currentUser.id
                              ? currentUser
                              : allUsers.find((u) => u.id === pid) || db.getUser(pid);
                          if (!member) return null;
                          const isMemberAdmin = db.isGroupConversationAdmin(activeGroupConv, pid);
                          const amIAdmin = db.isGroupConversationAdmin(
                            activeGroupConv,
                            currentUser.id
                          );
                          return (
                            <div
                              key={pid}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                            >
                              <div
                                onClick={() => {
                                  setShowChatInfoModal(false);
                                  onViewProfile?.(member.id);
                                }}
                                className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-85 transition-opacity"
                                title={isBn ? 'প্রোফাইল দেখুন ও ফ্রেন্ড রিকোয়েস্ট পাঠান' : 'View Profile & Add Friend'}
                              >
                                <div className="relative shrink-0">
                                  <img
                                    src={member.avatar}
                                    alt={member.name}
                                    referrerPolicy="no-referrer"
                                    className="w-8 h-8 rounded-full object-cover"
                                  />
                                  {member.isActive && (
                                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[#242526]" />
                                  )}
                                </div>
                                <div className="min-w-0 text-left">
                                  <p className="text-xs font-bold text-white truncate flex items-center gap-1.5 hover:underline">
                                    <span className="truncate">
                                      {member.name}
                                      {pid === currentUser.id ? ' (You)' : ''}
                                    </span>
                                    {isMemberAdmin && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-amber-500/20 text-[9px] font-extrabold text-amber-300 shrink-0">
                                        <Crown className="w-2.5 h-2.5" />
                                        <span>Admin</span>
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[10px] text-slate-400 truncate">
                                    {member.isActive ? 'Active now' : `@${member.username}`}
                                  </p>
                                </div>
                              </div>

                              {amIAdmin && pid !== currentUser.id && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      db.toggleGroupConversationAdmin(activeGroupConv.id, pid)
                                    }
                                    className="px-2 py-1 rounded-lg bg-slate-700/80 hover:bg-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer"
                                    title={isMemberAdmin ? 'Remove Admin' : 'Make Admin'}
                                  >
                                    {isMemberAdmin ? 'Demote' : 'Make Admin'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      db.removeMemberFromGroupConversation(
                                        activeGroupConv.id,
                                        pid
                                      );
                                      triggerToast(`Removed ${member.name}`);
                                    }}
                                    className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                                    title={`Remove ${member.name}`}
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Leave Group Action */}
                      <button
                        type="button"
                        onClick={() => {
                          const gid = activeGroupConv.id;
                          setShowChatInfoModal(false);
                          setActiveContactId('');
                          db.leaveGroupConversation(gid);
                          triggerToast(isBn ? 'আপনি গ্রুপ থেকে বের হয়েছেন' : 'You left the group');
                        }}
                        className="w-full mt-2 px-3.5 py-2.5 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{isBn ? 'গ্রুপ ত্যাগ করুন (Leave Group)' : 'Leave Group'}</span>
                      </button>
                    </div>
                  )}

                  {/* Telegram-Grade Per-Chat High Security Controls */}
                  {currentConv && (
                    <div className="space-y-1.5">
                      <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{isBn ? 'টেলিগ্রাম হাই-সিকিউরিটি' : 'Telegram High Security'}</span>
                      </p>
                      <div className="bg-slate-800/70 rounded-2xl border border-slate-700/80 divide-y divide-slate-700/60 overflow-hidden">
                        {/* Self-Destruct / Disappearing Timer */}
                        <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-white flex items-center gap-1.5">
                              <Timer className="w-4 h-4 text-amber-400" />
                              <span>
                                {isBn ? 'অটো-ডিলিট (Disappearing)' : 'Disappearing Messages'}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {isBn
                                ? 'সময় শেষ হলে নতুন মেসেজ স্বয়ংক্রিয়ভাবে মুছে যাবে'
                                : 'Auto-delete new messages after timer expires'}
                            </p>
                          </div>
                          <select
                            value={currentConv.autoDeleteSec || 0}
                            onChange={(e) => {
                              const sec = Number(e.target.value);
                              db.setConversationSecurity(currentConv.id, { autoDeleteSec: sec });
                              triggerToast(
                                sec > 0
                                  ? `Auto-delete set to ${sec}s`
                                  : 'Disappearing messages turned OFF'
                              );
                            }}
                            className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white outline-hidden cursor-pointer"
                          >
                            <option value={0}>Off</option>
                            <option value={10}>10 sec</option>
                            <option value={30}>30 sec</option>
                            <option value={60}>1 min</option>
                            <option value={300}>5 min</option>
                            <option value={3600}>1 hour</option>
                            <option value={86400}>24 hours</option>
                          </select>
                        </div>

                        {/* Restrict Saving / Content Protection */}
                        <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-white flex items-center gap-1.5">
                              <Shield className="w-4 h-4 text-emerald-400" />
                              <span>
                                {isBn ? 'সেভ ও কপি সুরক্ষা' : 'Restrict Saving Content'}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {isBn
                                ? 'কপি, ডাউনলোড এবং স্ক্রিনশট প্রতিরোধ চালু রাখুন'
                                : 'Block text copy, media download & capture'}
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(currentConv.protectContent)}
                            onChange={() => {
                              const nextVal = !currentConv.protectContent;
                              db.setConversationSecurity(currentConv.id, { protectContent: nextVal });
                              triggerToast(
                                nextVal
                                  ? 'Content protection enabled for this chat'
                                  : 'Content protection turned OFF'
                              );
                            }}
                            className="w-5 h-5 accent-emerald-500 cursor-pointer shrink-0"
                          />
                        </div>

                        {/* Encryption Key Fingerprint Verification */}
                        <button
                          type="button"
                          onClick={async () => {
                            const keyData = await computeConversationSafetyKey(
                              currentConv.id,
                              currentConv.participantIds
                            );
                            setSafetyKeyModalData({
                              title: activeContact?.name || 'Encrypted Chat',
                              emojis: keyData.emojis,
                              hexBlocks: keyData.hexBlocks,
                            });
                          }}
                          className="w-full px-3.5 py-3 hover:bg-slate-800 flex items-center justify-between text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <Lock className="w-4 h-4 text-[#4599FF]" />
                            <div>
                              <p className="text-xs font-bold text-white">
                                {isBn ? 'এনক্রিপশন কী যাচাই করুন' : 'Verify Encryption Key'}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {isBn
                                  ? '২৫৬-বিট E2EE ফিঙ্গারপ্রিন্ট ও ইমোজি কোড দেখুন'
                                  : 'Inspect 256-bit SHA key fingerprint & 4 emojis'}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-[#4599FF]">Check →</span>
                        </button>

                        {/* Clear Text Chat History */}
                        <button
                          type="button"
                          onClick={() => {
                            db.clearConversationMessages(currentConv.id);
                            setShowChatInfoModal(false);
                            triggerToast(
                              isBn
                                ? 'সকল টেক্সট চ্যাট হিস্ট্রি মুছে ফেলা হয়েছে'
                                : 'Encrypted text history cleared'
                            );
                          }}
                          className="w-full px-3.5 py-3 hover:bg-rose-500/10 flex items-center gap-2.5 text-left text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" />
                          <span className="text-xs font-bold">
                            {isBn ? 'চ্যাট হিস্ট্রি মুছুন' : 'Clear Chat History'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Privacy & Support Section (1:1 Direct Chats) */}
                  {directContact && (
                    <div className="space-y-1.5">
                      <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Privacy & support
                      </p>
                      <div className="bg-slate-800/70 rounded-2xl border border-slate-700/80 overflow-hidden">
                        {isCurrentContactMessengerIgnored ? (
                          <button
                            type="button"
                            onClick={() => {
                              handleUnignoreMessengerContact(directContact);
                              setShowChatInfoModal(false);
                            }}
                            className="w-full px-3.5 py-3 hover:bg-slate-800 flex items-center gap-3 text-left text-[#4599FF] cursor-pointer"
                          >
                            <Eye className="w-4 h-4 shrink-0" />
                            <div>
                              <p className="text-sm font-bold">
                                {isBn ? 'ইগনোর সরান (Unignore)' : 'Unignore messages'}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {isBn ? 'মূল Chats তালিকায় ফিরিয়ে আনুন' : 'Move back to Chats'}
                              </p>
                            </div>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setShowChatInfoModal(false);
                              handleIgnoreMessengerContact(directContact);
                            }}
                            className="w-full px-3.5 py-3 hover:bg-rose-500/10 flex items-center gap-3 text-left text-rose-400 cursor-pointer"
                          >
                            <EyeOff className="w-4 h-4 shrink-0" />
                            <div>
                              <p className="text-sm font-bold">
                                {isBn ? 'Ignore মেসেজ (Spam-এ পাঠান)' : 'Ignore messages'}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {isBn
                                  ? 'কল ও মেসেজ পপ-আপ বন্ধ হয়ে Chat Settings → Spam-এ যাবে'
                                  : 'Move calls & messages silently to Chat Settings → Spam'}
                              </p>
                            </div>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Message Thread — Instant Bottom Load + Optional Load Older Messages */}
          <div
            ref={threadScrollContainerRef}
            className="flex-1 overflow-y-auto p-4 space-y-2.5"
          >
            {isCurrentContactMessengerIgnored && directContact && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-100 leading-relaxed">
                    {isBn
                      ? `Spam / Ignored প্রোফাইল: ${directContact.name}-এর দেওয়া কল ও মেসেজ পপ-আপ বন্ধ আছে। আপনি এখান থেকে মেসেজ বা কল দেখলেও তিনি কখনোই জানতে পারবেন না (Read স্ট্যাটাস গোপন থাকবে)।`
                      : `Spam / Ignored Profile: Calls and message alerts from ${directContact.name} are muted. Reading their messages or call logs here will never notify them (Read status stays hidden).`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnignoreMessengerContact(directContact)}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0"
                >
                  {isBn ? 'ইগনোর সরান' : 'Unignore'}
                </button>
              </div>
            )}

            {/* On-Demand "Load Older Messages" Button (Only shown when older history exists!) */}
            {olderHiddenCount > 0 ? (
              <div className="flex items-center justify-center py-1.5">
                <button
                  type="button"
                  onClick={handleLoadOlderMessages}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-[#4599FF] shadow-xs transition-colors cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>
                    {isBn
                      ? `পূর্ববর্তী মেসেজ লোড করুন (${olderHiddenCount}টি পুরোনো মেসেজ)`
                      : `Load older messages (${olderHiddenCount} earlier)`}
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center py-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-800/80 border border-slate-700/70 text-[11px] text-emerald-300 font-semibold">
                  <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span>
                    {isBn
                      ? '১০০% এন্ড-টু-এন্ড এনক্রিপ্টেড প্রাইভেট চ্যাট — আপনার তথ্য সম্পূর্ণ নিরাপদ'
                      : '100% End-to-End Encrypted Private Vault — Zero Data Leak Protection'}
                  </span>
                </span>
              </div>
            )}

            {displayedMessages.length > 0 ? (
              displayedMessages.map((msg, idx) => {
                const prevMsg = idx > 0 ? displayedMessages[idx - 1] : undefined;
                const nextMsg =
                  idx < displayedMessages.length - 1 ? displayedMessages[idx + 1] : undefined;
                const isFirstInSenderCluster =
                  !prevMsg ||
                  prevMsg.isSystemNotice ||
                  prevMsg.senderId !== msg.senderId;
                const isLastInSenderCluster =
                  !nextMsg ||
                  nextMsg.isSystemNotice ||
                  nextMsg.senderId !== msg.senderId;
                const senderUser = activeGroupConv
                  ? allUsers.find((u) => u.id === msg.senderId) || db.getUser(msg.senderId)
                  : undefined;
                const isLastDisplayedMsg = idx === displayedMessages.length - 1;
                const seenByUsers =
                  activeGroupConv && isLastDisplayedMsg
                    ? (msg.readBy || [])
                        .filter((uid) => uid !== currentUser.id && uid !== msg.senderId)
                        .map((uid) => allUsers.find((u) => u.id === uid) || db.getUser(uid))
                        .filter((u): u is User => Boolean(u))
                    : [];

                return (
                  <MessengerMessageRow
                    key={msg.id}
                    msg={msg}
                    isMe={msg.senderId === currentUser.id}
                    isGroupChat={Boolean(activeGroupConv)}
                    senderName={senderUser?.name?.split(' ')[0] || senderUser?.name}
                    showSenderName={Boolean(activeGroupConv && isFirstInSenderCluster)}
                    showSenderAvatar={activeGroupConv ? isLastInSenderCluster : true}
                    seenByUsers={seenByUsers}
                    isActiveMeetLive={Boolean(
                      msg.meetInvite &&
                        activeGroupConv?.activeMeet?.callId === msg.meetInvite.callId
                    )}
                    deliveryStage={
                      msg.senderId === currentUser.id
                        ? db.getMessageDeliveryStage(
                            msg,
                            currentConv?.participantIds || [currentUser.id, activeContact.id]
                          )
                        : undefined
                    }
                    contactAvatar={
                      activeGroupConv
                        ? senderUser?.avatar || activeContact.avatar
                        : activeContact.avatar
                    }
                    bubbleClass={currentTheme.bubble}
                    isBn={isBn}
                    protectContent={Boolean(currentConv?.protectContent)}
                    nowMs={nowClock}
                    onViewProfile={onViewProfile}
                    onReact={handleReactToMessage}
                    onDelete={handleDeleteMessage}
                    onToggleReceiverView={handleToggleReceiverView}
                    onToggleAllowDownload={handleToggleAllowDownload}
                    onCopyMeetCode={(code) => {
                      void navigator.clipboard?.writeText(code).catch(() => {});
                      triggerToast(`Meeting code copied: ${code}`);
                    }}
                    onJoinMeet={(invite) => {
                      if (activeGroupConv) {
                        handleStartOrJoinGroupMeet(activeGroupConv, invite, invite.isVideo);
                      } else {
                        const host =
                          allUsers.find((u) => u.id === invite.hostId) ||
                          db.getUser(invite.hostId) ||
                          activeContact;
                        const inviteMode: CallMode = invite.callMode || 'juktora_meet';
                        if (onStartGlobalCall) {
                          onStartGlobalCall(host, invite.isVideo, undefined, invite.title, {
                            presetCallId: invite.callId,
                            presetMeetCode: invite.meetCode,
                            joinExistingMeet: true,
                            callMode: inviteMode,
                          });
                        } else {
                          setActiveCall({
                            isVideo: invite.isVideo,
                            callMode: inviteMode,
                            presetCallId: invite.callId,
                            presetMeetCode: invite.meetCode,
                            joinExistingMeet: true,
                          });
                        }
                      }
                    }}
                  />
                );
              })
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                {activeGroupConv ? (
                  <div className="mb-3">
                    <MessengerGroupAvatar
                      conv={activeGroupConv}
                      currentUserId={currentUser.id}
                      allUsers={allUsers}
                      size="lg"
                    />
                  </div>
                ) : (
                  <img
                    src={activeContact.avatar}
                    alt=""
                    className="w-20 h-20 rounded-full object-cover mb-2 ring-4 ring-slate-800"
                  />
                )}
                <h4 className="font-extrabold text-base text-white">{activeContact.name}</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-xs">
                  {activeGroupConv
                    ? `${activeGroupConv.participantIds.length} members · Start chatting or start a Messenger group call!`
                    : 'You are connected on Juktora. Say hello to start the conversation!'}
                </p>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Bottom Message Input Bar */}
          <div className="relative px-2 py-2 sm:px-3 bg-[#242526] border-t border-slate-800 flex items-center gap-1 sm:gap-1.5 shrink-0">
            {!canMessageDirectTarget.allowed && directContact ? (
              <div className="flex-1 flex flex-col sm:flex-row items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/35">
                <div className="flex items-center gap-2 min-w-0">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                  <p className="text-xs text-amber-200">
                    {isBn
                      ? `${directContact.name}-এর সাথে ফ্রেন্ড না হয়ে পার্সোনাল ইনবক্সে মেসেজ করা যাবে না।`
                      : `You must be friends with ${directContact.name} to send personal messages.`}
                  </p>
                </div>
                {currentUser.pendingOutgoingRequestIds?.includes(directContact.id) ? (
                  <span className="px-3 py-1 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold shrink-0">
                    {isBn ? 'রিকোয়েস্ট পাঠানো হয়েছে' : 'Request Sent'}
                  </span>
                ) : currentUser.pendingIncomingRequestIds?.includes(directContact.id) ? (
                  <button
                    type="button"
                    onClick={() => {
                      db.acceptFriendRequest(directContact.id);
                      triggerToast(isBn ? 'ফ্রেন্ড রিকোয়েস্ট গ্রহণ করা হয়েছে' : 'Friend request accepted');
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    {isBn ? 'অ্যাকসেপ্ট করুন' : 'Accept Request'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      db.sendFriendRequest(directContact.id);
                      triggerToast(isBn ? 'ফ্রেন্ড রিকোয়েস্ট পাঠানো হয়েছে' : 'Friend request sent');
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    {isBn ? 'ফ্রেন্ড রিকোয়েস্ট পাঠান' : 'Add Friend'}
                  </button>
                )}
              </div>
            ) : (
              <>
            <input
              ref={chatMediaInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleChatMediaUpload}
              className="hidden"
            />

            {!activeGroupConv && !db.areUsersFriends(currentUser.id, activeContact.id) ? (
              <div className="flex-1 flex items-center justify-between bg-slate-800/90 border border-slate-700 rounded-2xl px-3.5 py-2">
                <div className="flex items-center gap-2 text-xs text-slate-300 min-w-0">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">
                    {isBn
                      ? 'ফ্রেন্ড না হয়ে পার্সোনাল ইনবক্সে মেসেজ করা যায় না।'
                      : 'You must be confirmed friends to send direct messages.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onViewProfile) {
                      onViewProfile(activeContact.id);
                    } else {
                      db.sendFriendRequest(activeContact.id);
                      triggerToast(isBn ? 'ফ্রেন্ড রিকোয়েস্ট পাঠানো হয়েছে' : 'Friend request sent');
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
                >
                  {isBn ? 'ফ্রেন্ড রিকোয়েস্ট পাঠান' : 'Add Friend'}
                </button>
              </div>
            ) : isRecordingVoice ? (
              <div className="flex-1 flex items-center justify-between bg-rose-950/60 border border-rose-800 rounded-full px-4 py-1.5">
                <div className="flex items-center gap-2 text-rose-400 font-mono text-xs">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></span>
                  <span>
                    Recording 0:{recordingSeconds < 10 ? '0' : ''}
                    {recordingSeconds}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsRecordingVoice(false)}
                    className="text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleFinishVoiceRecord}
                    className="px-3 py-1 bg-rose-600 text-white rounded-full text-xs font-bold cursor-pointer"
                  >
                    Send Audio
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Single Plus (+) button collapsing Camera, Voice, Pin ZIP, Photo/Video, Live Location */}
                <div className="relative shrink-0" ref={composerPlusMenuRef}>
                  <button
                    type="button"
                    onClick={() => setShowComposerPlusMenu((prev) => !prev)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      showComposerPlusMenu
                        ? 'bg-[#1877F2] text-white rotate-45 shadow-md shadow-[#1877F2]/30'
                        : 'bg-slate-800 hover:bg-slate-700 text-[#1877F2] hover:text-[#4599FF]'
                    }`}
                    title={
                      isBn
                        ? 'অতিরিক্ত অপশন (ছবি, ক্যামেরা, ভয়েস, জিপ, লোকেশন)'
                        : 'More options (Media, Camera, Voice, ZIP, Location)'
                    }
                  >
                    <Plus className="w-5 h-5 transition-transform duration-200" />
                  </button>

                  {/* Popover Menu with Options */}
                  {showComposerPlusMenu && (
                    <div className="absolute bottom-12 left-0 z-50 bg-[#242526] border border-slate-700/80 rounded-2xl p-2 shadow-2xl animate-in fade-in zoom-in-95 duration-150 min-w-[210px] flex flex-col gap-1">
                      {/* 1. Camera */}
                      <button
                        type="button"
                        disabled={isUploadingChatMedia}
                        onClick={() => {
                          setShowComposerPlusMenu(false);
                          pushSublayerHistory();
                          setIsDirectCameraOpen(true);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-800 text-left cursor-pointer transition-colors"
                      >
                        <div className="w-7 h-7 rounded-full bg-blue-500/20 text-[#3897FF] flex items-center justify-center shrink-0">
                          <Camera className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            {isBn ? 'ক্যামেরা' : 'Camera'}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {isBn ? 'ছবি তুলে সরাসরি পাঠান' : 'Take instant photo'}
                          </p>
                        </div>
                      </button>

                      {/* 2. Voice Message */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowComposerPlusMenu(false);
                          setIsRecordingVoice(true);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-800 text-left cursor-pointer transition-colors"
                      >
                        <div className="w-7 h-7 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                          <Mic className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            {isBn ? 'ভয়েস মেসেজ' : 'Voice Message'}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {isBn ? 'অডিও রেকর্ড করে পাঠান' : 'Record voice audio'}
                          </p>
                        </div>
                      </button>

                      {/* 3. Photos & Videos */}
                      <button
                        type="button"
                        disabled={isUploadingChatMedia}
                        onClick={() => {
                          setShowComposerPlusMenu(false);
                          suspendAntiCaptureTemporarily(15000);
                          chatMediaInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-800 text-left cursor-pointer transition-colors"
                      >
                        <div className="w-7 h-7 rounded-full bg-emerald-500/20 text-[#45BD62] flex items-center justify-center shrink-0">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            {isBn ? 'ছবি ও ভিডিও' : 'Photos & Videos'}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {isBn ? 'গ্যালারি থেকে সিলেক্ট করুন' : 'Attach high-res media'}
                          </p>
                        </div>
                      </button>

                      {/* 4. PIN-protected ZIP file */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowComposerPlusMenu(false);
                          pushSublayerHistory();
                          setIsZipPinOpen(true);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-800 text-left cursor-pointer transition-colors"
                      >
                        <div className="w-7 h-7 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                          <Pin className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            {isBn ? 'লকড ZIP ভল্ট' : 'Encrypted ZIP'}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {isBn ? 'পাসওয়ার্ড সুরক্ষিত ফাইল' : 'PIN-protected files'}
                          </p>
                        </div>
                      </button>

                      {/* 5. Live Location */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowComposerPlusMenu(false);
                          void shareMessengerLiveLocation({
                            senderId: currentUser.id,
                            recipientOrConvId: activeContactId,
                            durationMinutes: 60,
                            isBn,
                            onError: (msg: string) => triggerToast(msg),
                          });
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-800 text-left cursor-pointer transition-colors"
                      >
                        <div className="w-7 h-7 rounded-full bg-teal-500/20 text-teal-400 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            {isBn ? 'লাইভ লোকেশন' : 'Live Location'}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {isBn ? '৬০ মিনিটের লোকেশন শেয়ার' : 'Share 60m live coordinates'}
                          </p>
                        </div>
                      </button>
                    </div>
                  )}
                </div>

                {/* Message Input Pill with Inline Emoji Picker Option on Right */}
                <div ref={emojiPopoverRef} className="flex-1 relative min-w-0">
                  {showEmojiPicker && (
                    <div className="absolute bottom-11 right-0 z-50 w-64 bg-[#242526] border border-slate-700 rounded-2xl shadow-2xl p-2.5 animate-in fade-in zoom-in-95 duration-150">
                      <div className="flex items-center justify-between px-1 pb-1.5 mb-1.5 border-b border-slate-800">
                        <span className="text-[11px] font-bold text-slate-300">
                          {isBn ? 'ইমোজি বেছে নিন' : 'Choose Emoji'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowEmojiPicker(false)}
                          className="text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-8 gap-1">
                        {COMPOSER_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              setInputText((prev) => prev + em);
                              chatTextInputRef.current?.focus();
                            }}
                            className="h-7 rounded-lg hover:bg-slate-700 text-base flex items-center justify-center transition-transform active:scale-90 cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSend();
                    }}
                    className="flex items-center bg-slate-800 rounded-full pl-3.5 pr-2 py-1.5 border border-slate-700/80 focus-within:border-[#1877F2]"
                  >
                    <input
                      ref={chatTextInputRef}
                      type="text"
                      placeholder="Aa"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      className="bg-transparent border-none outline-hidden text-xs sm:text-sm text-white placeholder-slate-400 w-full min-w-0"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker((prev) => !prev)}
                      className={`ml-1.5 p-1 rounded-full transition-colors cursor-pointer shrink-0 ${
                        showEmojiPicker
                          ? 'text-[#3897FF] bg-[#1877F2]/20'
                          : 'text-[#3897FF] hover:bg-slate-700'
                      }`}
                      title={isBn ? 'ইমোজি যুক্ত করুন' : 'Insert Emoji'}
                    >
                      <Smile className="w-[18px] h-[18px]" />
                    </button>
                  </form>
                </div>

                {/* Rightmost Slot: Clean Messenger Send Button when typing; Pure Like / Quick Reaction Button when empty */}
                <div className="shrink-0 flex items-center">
                  {inputText.trim() ? (
                    <button
                      type="button"
                      onClick={() => handleSend()}
                      className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#0064E0] via-[#1877F2] to-[#3897FF] hover:brightness-110 active:scale-90 text-white shadow-md shadow-[#1877F2]/35 flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0"
                      title={isBn ? 'মেসেজ পাঠান' : 'Send Message'}
                    >
                      <PremiumSendIcon className="w-4 h-4 translate-x-[0.5px]" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSend(currentQuickEmoji)}
                      className="w-9 h-9 text-[#1877F2] hover:bg-slate-700 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-125 shrink-0"
                      title={isBn ? `${currentQuickEmoji} পাঠান` : `Send ${currentQuickEmoji}`}
                    >
                      {currentQuickEmoji === '👍' ? (
                        <ThumbsUp className="w-5 h-5 fill-[#1877F2] stroke-none" />
                      ) : (
                        <span className="text-lg leading-none">{currentQuickEmoji}</span>
                      )}
                    </button>
                  )}
                </div>
              </>
            )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center text-slate-400 bg-[#18191a]">
          <div className="w-20 h-20 rounded-full bg-slate-800 flex items-center justify-center mb-3 text-[#1877F2]">
            <MessengerIcon className="w-10 h-10" />
          </div>
          <h3 className="font-extrabold text-xl text-white">Select a Chat</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            Choose from your existing chats or start a new group conversation with friends.
          </p>
        </div>
      )}

      {/* ============================================================ */}
      {/* Create New Messenger Group Chat Modal                        */}
      {/* ============================================================ */}
      {isNewGroupModalOpen && (
        <div
          onClick={() => setIsNewGroupModalOpen(false)}
          className="fixed inset-0 z-70 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none animate-in fade-in duration-150"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateGroup}
            className="bg-[#242526] rounded-3xl w-full max-w-md shadow-2xl border border-slate-700 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <input
              ref={newGroupPhotoInputRef}
              type="file"
              accept="image/*"
              onChange={handleNewGroupPhotoPick}
              className="hidden"
            />

            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <NewGroupChatIcon className="w-5 h-5 text-[#4599FF]" />
                <h3 className="font-black text-base text-white">New Messenger Group</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewGroupModalOpen(false)}
                className="p-1 hover:bg-slate-700 rounded-full text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Group Photo + Group Name Row */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={isUploadingGroupPhoto}
                  onClick={() => newGroupPhotoInputRef.current?.click()}
                  className="relative w-14 h-14 rounded-full bg-slate-800 border border-slate-700 hover:border-[#1877F2] flex items-center justify-center shrink-0 overflow-hidden cursor-pointer"
                  title="Upload Group Photo"
                >
                  {newGroupAvatarUrl ? (
                    <img
                      src={newGroupAvatarUrl}
                      alt="Group"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-5 h-5 text-[#4599FF]" />
                  )}
                </button>
                <div className="flex-1">
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Group Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Project Meet & Friends"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-hidden focus:border-[#1877F2]"
                  />
                </div>
              </div>

              <div className="px-3 py-2 rounded-xl bg-[#0084FF]/10 border border-[#0084FF]/25 flex items-center gap-2 text-[11px] text-[#70B5FF]">
                <Video className="w-4 h-4 text-[#4599FF] shrink-0" />
                <span>
                  {isBn
                    ? 'গ্রুপ চ্যাটে ১-ক্লিকেই মেসেঞ্জার গ্রুপ অডিও/ভিডিও কল, স্ক্রিন শেয়ার ও ইন-কল চ্যাট ব্যবহার করা যাবে।'
                    : 'Includes built-in Messenger Group Audio/Video calls, screen share, effects & in-call chat.'}
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-300">
                    Add People ({selectedGroupMemberIds.length} selected)
                  </label>
                </div>

                <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 mb-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={newGroupMemberSearch}
                    onChange={(e) => setNewGroupMemberSearch(e.target.value)}
                    placeholder="Search friends..."
                    className="w-full bg-transparent text-xs text-white placeholder-slate-500 outline-hidden"
                  />
                </div>

                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  {otherUsers
                    .filter(
                      (u) =>
                        db.areUsersFriends(currentUser.id, u.id) &&
                        (!newGroupMemberSearch.trim() ||
                          u.name.toLowerCase().includes(newGroupMemberSearch.trim().toLowerCase()) ||
                          u.username.toLowerCase().includes(newGroupMemberSearch.trim().toLowerCase()))
                    )
                    .map((u) => {
                      const isChecked = selectedGroupMemberIds.includes(u.id);
                      return (
                        <label
                          key={u.id}
                          className={`p-2 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-[#1877F2]/20 border-[#1877F2]'
                              : 'bg-slate-800/80 border-slate-700 hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={u.avatar}
                              alt=""
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-white truncate">{u.name}</p>
                              <p className="text-[10px] text-slate-400 truncate">
                                {u.isActive ? 'Active now' : u.location || `@${u.username}`}
                              </p>
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              if (isChecked) {
                                setSelectedGroupMemberIds(
                                  selectedGroupMemberIds.filter((id) => id !== u.id)
                                );
                              } else {
                                setSelectedGroupMemberIds([...selectedGroupMemberIds, u.id]);
                              }
                            }}
                            className="w-4 h-4 accent-[#1877F2] shrink-0"
                          />
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-700 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsNewGroupModalOpen(false)}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newGroupName.trim() || selectedGroupMemberIds.length === 0}
                className="px-5 py-2 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Group</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================ */}
      {/* Juktora Meet Hub — Dedicated Google-Meet-Style Suite         */}
      {/* ============================================================ */}
      {isJoinMeetModalOpen && (
        <div
          onClick={() => setIsJoinMeetModalOpen(false)}
          className="fixed inset-0 z-70 bg-black/80 flex items-center justify-center p-4 backdrop-blur-xs select-none animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#202124] rounded-3xl w-full max-w-md shadow-2xl border border-white/10 overflow-hidden p-5 space-y-4 max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                  <Video className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-extrabold text-sm text-white">Juktora Meet</h3>
                  <p className="text-[11px] text-slate-400">
                    {isBn
                      ? 'স্ক্রিন শেয়ার, ক্যাপশন, মিটিং নোটস, হ্যান্ড রেইজ ও হোস্ট কন্ট্রোল'
                      : 'HD Video · Screen Share · Captions · Notes · Host Controls'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsJoinMeetModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Optional Meeting Title */}
            <div>
              <input
                type="text"
                value={juktoraMeetTitleInput}
                onChange={(e) => setJuktoraMeetTitleInput(e.target.value)}
                placeholder={isBn ? 'মিটিংয়ের নাম (ঐচ্ছিক)...' : 'Meeting title (optional)...'}
                maxLength={80}
                className="w-full bg-[#292A2D] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-400 outline-hidden focus:border-emerald-500"
              />
            </div>

            {/* Primary Actions: Start Instant Meeting + Create Shareable Link */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const code = generateGoogleMeetCode();
                  const callId = `meet_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
                  const title = juktoraMeetTitleInput.trim() || `${currentUser.name}'s Juktora Meet`;
                  setIsJoinMeetModalOpen(false);
                  setJuktoraMeetTitleInput('');
                  setCreatedMeetRoom(null);
                  if (onStartGlobalCall) {
                    onStartGlobalCall(currentUser, true, undefined, title, {
                      presetCallId: callId,
                      presetMeetCode: code,
                      joinExistingMeet: true,
                      callMode: 'juktora_meet',
                    });
                  } else {
                    setActiveCall({
                      isVideo: true,
                      callMode: 'juktora_meet',
                      presetCallId: callId,
                      presetMeetCode: code,
                      joinExistingMeet: true,
                    });
                  }
                }}
                className="py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
              >
                <Video className="w-4 h-4" />
                <span>{isBn ? 'তাৎক্ষণিক মিটিং' : 'Instant Meeting'}</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const code = generateGoogleMeetCode();
                  const callId = `meet_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
                  const title = juktoraMeetTitleInput.trim() || `${currentUser.name}'s Juktora Meet`;
                  setCreatedMeetRoom({ callId, meetCode: code, title });
                  try {
                    await fetch('/api/meets/upsert', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        callId,
                        meetCode: code,
                        callMode: 'juktora_meet',
                        userId: currentUser.id,
                        userName: currentUser.name,
                        userAvatar: currentUser.avatar,
                        hostId: currentUser.id,
                        hostName: currentUser.name,
                        title,
                        isVideo: true,
                      }),
                    });
                    const shareUrl = `${window.location.origin}/?meet=${encodeURIComponent(code)}`;
                    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
                    triggerToast(isBn ? `মিটিং লিংক কপি হয়েছে: ${code}` : `Meet link copied: ${code}`);
                    void refreshActiveJuktoraMeets();
                  } catch {}
                }}
                className="py-2.5 px-3.5 rounded-xl bg-[#292A2D] hover:bg-white/10 border border-white/15 text-slate-100 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Link2 className="w-4 h-4 text-emerald-400" />
                <span>{isBn ? 'লিংক তৈরি করুন' : 'Create Link'}</span>
              </button>
            </div>

            {createdMeetRoom && (
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-emerald-300">
                    {isBn ? 'আপনার Juktora Meet লিংক তৈরি হয়েছে' : 'Your Juktora Meet link is ready'}
                  </span>
                  <span className="text-xs font-mono font-extrabold text-white">
                    {createdMeetRoom.meetCode}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const shareUrl = `${window.location.origin}/?meet=${encodeURIComponent(
                        createdMeetRoom.meetCode
                      )}`;
                      void navigator.clipboard?.writeText(shareUrl).catch(() => {});
                      triggerToast(isBn ? 'লিংক কপি হয়েছে' : 'Meeting link copied');
                    }}
                    className="flex-1 py-1.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{isBn ? 'লিংক কপি' : 'Copy Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = createdMeetRoom;
                      setIsJoinMeetModalOpen(false);
                      setCreatedMeetRoom(null);
                      setJuktoraMeetTitleInput('');
                      if (onStartGlobalCall) {
                        onStartGlobalCall(currentUser, true, undefined, target.title, {
                          presetCallId: target.callId,
                          presetMeetCode: target.meetCode,
                          joinExistingMeet: true,
                          callMode: 'juktora_meet',
                        });
                      } else {
                        setActiveCall({
                          isVideo: true,
                          callMode: 'juktora_meet',
                          presetCallId: target.callId,
                          presetMeetCode: target.meetCode,
                          joinExistingMeet: true,
                        });
                      }
                    }}
                    className="flex-1 py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>{isBn ? 'প্রবেশ করুন' : 'Join Room'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-white/10" />
              <span className="shrink-0 mx-3 text-[11px] text-slate-400">
                {isBn ? 'অথবা কোড বা লিংক দিয়ে যুক্ত হোন' : 'or join with a code or link'}
              </span>
              <div className="flex-grow border-t border-white/10" />
            </div>

            <form onSubmit={handleJoinMeetByCodeSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={joinMeetCodeInput}
                onChange={(e) => setJoinMeetCodeInput(e.target.value)}
                placeholder="abc-defg-hij or ?meet=..."
                className="flex-1 bg-[#292A2D] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white placeholder-slate-500 outline-hidden focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={!joinMeetCodeInput.trim() || isJoiningMeetByCode}
                className="px-4 py-2.5 rounded-xl bg-[#8AB4F8] hover:bg-[#a8c7fa] disabled:opacity-45 text-[#202124] text-xs font-extrabold cursor-pointer shrink-0"
              >
                {isJoiningMeetByCode ? 'Joining…' : isBn ? 'যুক্ত হোন' : 'Join'}
              </button>
            </form>

            {/* Live Active Juktora Meet Rooms */}
            <div className="pt-1 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  {isBn ? 'চলমান Juktora Meet রুম' : 'Live Juktora Meet Rooms'}
                </p>
                <button
                  type="button"
                  onClick={() => void refreshActiveJuktoraMeets()}
                  className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                >
                  {isLoadingActiveMeets ? '...' : isBn ? 'রিফ্রেশ' : 'Refresh'}
                </button>
              </div>
              {activeJuktoraMeets.length === 0 ? (
                <p className="text-[11px] text-slate-500 py-1">
                  {isBn
                    ? 'এই মুহূর্তে কোনো লাইভ Juktora Meet রুম চালু নেই।'
                    : 'No active Juktora Meet rooms right now.'}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {activeJuktoraMeets.map((rm) => (
                    <div
                      key={rm.callId}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#292A2D] border border-white/10"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{rm.title}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {rm.meetCode} · {rm.hostName} · {rm.participants?.length || 1} in room
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const hostUser =
                            allUsers.find((u) => u.id === rm.hostId) ||
                            db.getUser(rm.hostId) ||
                            currentUser;
                          setIsJoinMeetModalOpen(false);
                          if (onStartGlobalCall) {
                            onStartGlobalCall(hostUser, rm.isVideo ?? true, undefined, rm.title, {
                              presetCallId: rm.callId,
                              presetMeetCode: rm.meetCode,
                              joinExistingMeet: true,
                              callMode: 'juktora_meet',
                            });
                          } else {
                            setActiveCall({
                              isVideo: rm.isVideo ?? true,
                              callMode: 'juktora_meet',
                              presetCallId: rm.callId,
                              presetMeetCode: rm.meetCode,
                              joinExistingMeet: true,
                            });
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
                      >
                        {isBn ? 'যোগ দিন' : 'Join'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Direct Camera Capture Modal */}
      <DirectCameraModal
        isOpen={isDirectCameraOpen}
        onClose={() => setIsDirectCameraOpen(false)}
        onCaptureSend={handleDirectCameraCaptureSend}
        recipientName={activeContact?.name}
        isBn={isBn}
      />

      {/* Pin Protected Compressed ZIP Modal */}
      <ZipPinModal
        isOpen={isZipPinOpen}
        onClose={() => setIsZipPinOpen(false)}
        contextLabel="chat"
        isBn={isBn}
        onAttach={handleAttachChatZip}
      />

      {/* Real Call / Juktora Meet Modal */}
      {activeCall && activeContact && (
        <CallModal
          currentUser={currentUser}
          contact={activeContact}
          isVideo={activeCall.isVideo}
          callMode={activeCall.callMode}
          allUsers={allUsers}
          initialParticipants={
            activeGroupConv && !activeCall.joinExistingMeet
              ? activeGroupConv.participantIds
                  .filter((pid) => pid !== currentUser.id)
                  .map((pid) => allUsers.find((u) => u.id === pid) || db.getUser(pid))
                  .filter((u): u is User => Boolean(u))
              : undefined
          }
          groupTitle={activeGroupConv?.groupName}
          groupConvId={activeCall.groupConvId || activeGroupConv?.id}
          presetCallId={activeCall.presetCallId}
          presetMeetCode={activeCall.presetMeetCode}
          joinExistingMeet={activeCall.joinExistingMeet}
          onClose={() => setActiveCall(null)}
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

      {/* Telegram-Style E2EE Encryption Key Verification Modal */}
      {safetyKeyModalData && (
        <div
          onClick={() => setSafetyKeyModalData(null)}
          className="fixed inset-0 z-75 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#1f242e] border border-slate-700 rounded-3xl p-5 shadow-2xl space-y-4 text-center"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Encryption Key</span>
              </span>
              <button
                type="button"
                onClick={() => setSafetyKeyModalData(null)}
                className="p-1 rounded-full hover:bg-slate-800 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-2xl bg-[#11151d] border border-slate-700/80 space-y-3">
              <div className="flex items-center justify-center gap-3 text-4xl py-1">
                {safetyKeyModalData.emojis.map((em, i) => (
                  <span key={i}>{em}</span>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px] font-bold text-[#4599FF]">
                {safetyKeyModalData.hexBlocks.slice(0, 8).map((blk, i) => (
                  <span key={i} className="px-1.5 py-1 rounded bg-slate-800/80">
                    {blk}
                  </span>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isBn
                ? `এই ৪টি ইমোজি ও কোড যদি ${safetyKeyModalData.title}-এর ডিভাইসের সাথে মিলে যায়, তবে চ্যাটটি ১০০% এন্ড-টু-এন্ড সুরক্ষিত।`
                : `If these 4 emojis and hex blocks match on ${safetyKeyModalData.title}'s screen, your conversation is 100% end-to-end encrypted.`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
