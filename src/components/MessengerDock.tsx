import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import {
  X,
  Minus,
  Maximize2,
  ThumbsUp,
  Image as ImageIcon,
  Phone,
  Video,
  Smile,
  PictureInPicture2,
  Pin,
  Eye,
  EyeOff,
  Lock,
  Download,
  ShieldAlert,
  AlertCircle,
  Check,
  CheckCheck,
  Camera,
  Mic,
  Info,
  Search,
  BellRing,
  Volume2,
  Users,
  ChevronRight,
  ChevronDown,
  MapPin,
} from 'lucide-react';
import { User, Message, Conversation, ZipAttachmentMeta, CallMode } from '../types';
import { db, dbEventBus } from '../services/db';
import { CallModal } from './CallModal';
import { ZipPinModal, ZipAttachmentCard } from './ZipVaultComponents';
import {
  useDecryptedMessageText,
  decryptConversationText,
  peekDecryptedText,
  getMessengerPasscodeConfig,
} from '../utils/securityVault';
import { useOfflineMediaUrl } from '../services/offlineMediaCache';
import { useAntiCaptureGuard, suspendAntiCaptureTemporarily } from '../utils/antiCaptureGuard';
import { extractExternalUrls } from '../utils/externalLinkGuard';
import { ExternalLinkPaymentModal } from './ExternalLinkPaymentModal';
import { DirectCameraModal } from './DirectCameraModal';
import { PremiumSendIcon, MessengerIcon } from './FacebookIcons';
import { QuickReactionEmojiPicker } from './QuickReactionEmojiPicker';
import { LiveLocationMessageCard, shareMessengerLiveLocation } from './LiveLocationMessageCard';
import { MessengerGroupAvatar } from './MessengerView';
import {
  initMessengerAlertSystem,
  playLoudMessengerAlert,
  unlockMessengerAudioNow,
} from '../utils/messengerAlertSound';
import {
  startCrossAppFloatingBubble,
  stopCrossAppFloatingBubble,
  updateFloatingOverlayBubble,
  isFloatingOverlayActive,
  isCrossAppOverlaySupported,
} from '../utils/floatingOverlayPip';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function ensureBackgroundPushSubscription(userId: string): Promise<boolean> {
  if (!userId || typeof window === 'undefined') return false;
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
  if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') return false;

  try {
    let reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) {
      reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<ServiceWorkerRegistration | undefined>((resolve) =>
          window.setTimeout(() => resolve(undefined), 2500)
        ),
      ]);
    }
    if (!reg) {
      reg = await navigator.serviceWorker.register('/sw-notifications.js', { scope: '/' });
    }
    if (!reg?.pushManager) return false;

    const keyRes = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
    if (!keyRes.ok) return false;
    const keyJson = await keyRes.json();
    const publicKey = String(keyJson?.publicKey || '').trim();
    if (!publicKey) return false;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
      });
    }

    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, subscription: sub.toJSON() }),
    });
    return saveRes.ok;
  } catch {
    return false;
  }
}

const DOCK_COMPOSER_EMOJIS = [
  '😀', '😂', '🥰', '😍', '😎', '😮', '😢', '😡',
  '❤️', '🔥', '👏', '🙌', '👍', '🎉', '💯', '🙏',
];

const DOCK_CHAT_THEMES: Record<
  string,
  { bg: string; bubble: string; accentText: string; labelEn: string; labelBn: string }
> = {
  blue: {
    bg: 'bg-[#0084FF]',
    bubble: 'bg-[#0084FF] text-white',
    accentText: 'text-[#0084FF]',
    labelEn: 'Messenger Blue',
    labelBn: 'মেসেঞ্জার ব্লু',
  },
  gradient: {
    bg: 'bg-gradient-to-tr from-[#006AFF] via-[#7638FA] to-[#FF0069]',
    bubble: 'bg-gradient-to-r from-[#6E3AFF] to-[#B829FF] text-white',
    accentText: 'text-[#8B5CF6]',
    labelEn: 'Berry Violet',
    labelBn: 'বেরি ভায়োলেট',
  },
  sunset: {
    bg: 'bg-gradient-to-r from-rose-500 to-amber-500',
    bubble: 'bg-gradient-to-r from-rose-500 to-amber-500 text-white',
    accentText: 'text-rose-500',
    labelEn: 'Sunset Glow',
    labelBn: 'সানসেট গ্লো',
  },
  emerald: {
    bg: 'bg-gradient-to-r from-emerald-600 to-teal-600',
    bubble: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white',
    accentText: 'text-emerald-500',
    labelEn: 'Emerald Mint',
    labelBn: 'এমেরাল্ড মিন্ট',
  },
};

interface MessengerDockProps {
  currentUser: User;
  allUsers: User[];
  activeChatUserIds: string[];
  hideVisuals?: boolean;
  onOpenChat?: (userId: string) => void;
  onCloseChat: (userId: string) => void;
  onOpenFullMessenger: (targetId?: string) => void;
  onStartCall?: (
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
}

const NOTIFIED_MSG_STORAGE_KEY = 'juktora_notified_incoming_msgs_v3';
const COLLAPSED_POS_STORAGE_KEY = 'juktora_chat_head_pos_v1';
const DASHBOARD_BUBBLE_ID = '__dashboard__';
const BUBBLE_SIZE_PX = 40;
const EDGE_MARGIN_PX = 8;
const DOCK_RECENT_PAGE_SIZE = 25;

function formatShortRelativeTime(iso?: string, isBn = false): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return isBn ? 'এইমাত্র' : 'Now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isBn ? `${mins}মি.` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isBn ? `${hrs}ঘ.` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return isBn ? `${days}দি.` : `${days}d`;
}

async function triggerCrossAppIncomingNotification(params: {
  messageId?: string;
  sender: User | undefined;
  senderId: string;
  text: string;
  unreadCount?: number;
  isBn: boolean;
}) {
  const { messageId = '', sender, senderId, text, unreadCount = 1, isBn } = params;
  const senderName = sender?.name || 'Juktora Messenger';
  const body = text || (isBn ? 'আপনাকে একটি নতুন মেসেজ পাঠিয়েছেন' : 'Sent you a message');
  const icon = sender?.avatar || '/pwa-192x192.png';

  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const payload = {
        type: 'SHOW_MESSAGE_NOTIFICATION',
        messageId,
        senderName,
        title: senderName,
        body,
        senderId,
        avatar: icon,
        icon,
        unreadCount,
        isBn,
      };
      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage(payload);
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      if (reg?.active) {
        reg.active.postMessage(payload);
        return;
      }
    }
  } catch {}

  try {
    const n = new Notification(senderName, {
      body,
      icon,
      badge: '/pwa-192x192.png',
      tag: `juktora-chat-bubble-${senderId}`,
      silent: false,
    });
    n.onclick = () => {
      window.focus();
      n.close();
      window.dispatchEvent(
        new CustomEvent('juktora:open-chat-head', { detail: { senderId } })
      );
    };
  } catch {}
}

/**
 * Authentic Facebook Messenger Gradient Bubble Glyph
 */
const AuthenticMessengerGlyph: React.FC<{ className?: string; idSuffix?: string }> = ({
  className = 'w-7 h-7',
  idSuffix = 'dock',
}) => {
  const gradId = `fb_msg_grad_${idSuffix}`;
  return (
    <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <defs>
        <linearGradient id={gradId} x1="18" y1="2" x2="18" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00B2FF" />
          <stop offset="100%" stopColor="#006AFF" />
        </linearGradient>
      </defs>
      <path
        d="M18 2C9.163 2 2 8.636 2 17.5c0 4.656 1.908 8.686 5.018 11.454.262.233.42.563.432.914l.088 2.852a1.28 1.28 0 001.797 1.132l3.184-1.404a1.28 1.28 0 01.855-.063c1.464.403 3.018.615 4.626.615 8.837 0 16-6.636 16-15.5S26.837 2 18 2z"
        fill={`url(#${gradId})`}
      />
      <path
        d="M8.39 22.04l4.704-7.466a2.4 2.4 0 013.473-.64l3.738 2.804a.96.96 0 001.156-.004l5.049-3.834c.673-.511 1.552.295 1.102 1.008l-4.706 7.464a2.4 2.4 0 01-3.473.64l-3.738-2.803a.96.96 0 00-1.156.003L9.49 23.048c-.673.511-1.551-.295-1.1-1.008z"
        fill="#FFFFFF"
      />
    </svg>
  );
};

const FloatingDashboardConvPreview: React.FC<{
  conv: Conversation;
  isFromMe: boolean;
  hidePreview?: boolean;
  isBn: boolean;
}> = ({ conv, isFromMe, hidePreview = false, isBn }) => {
  const rawLastText = conv.lastMessage?.text || '';
  const decrypted = useDecryptedMessageText(conv.id, rawLastText);
  if (hidePreview) {
    return (
      <span data-no-ui-translate="true" className="truncate">
        {isBn ? '🔒 বার্তা লুকানো' : '🔒 Message hidden'}
      </span>
    );
  }
  const display =
    decrypted || (isBn ? 'মেসেঞ্জারে যুক্ত আছেন' : 'Connected on Messenger');
  return (
    <span data-no-ui-translate="true" className="truncate">
      {isFromMe ? (isBn ? 'আপনি: ' : 'You: ') : ''}
      {display}
    </span>
  );
};

/**
 * Authentic Facebook Messenger Consecutive-Grouped Message Row
 */
const DockChatMessageRow: React.FC<{
  message: Message;
  isMe: boolean;
  prevSameSender: boolean;
  nextSameSender: boolean;
  isLastOutgoing: boolean;
  deliveryStage?: 'sent' | 'delivered' | 'read';
  bubbleClass?: string;
  contactAvatar: string;
  isBn: boolean;
}> = ({
  message,
  isMe,
  prevSameSender,
  nextSameSender,
  isLastOutgoing,
  deliveryStage,
  bubbleClass = 'bg-[#0084FF] text-white',
  contactAvatar,
  isBn,
}) => {
  const plainText = useDecryptedMessageText(message.conversationId, message.text);
  const offlineMediaUrl = useOfflineMediaUrl(message.mediaUrl) || message.mediaUrl;
  const hasProtectedMedia = Boolean(message.mediaUrl || message.zipAttachment);
  const receiverCanView = message.receiverCanView !== false;
  const canDownload = isMe || Boolean(message.allowDownload);
  const isVideoMedia =
    message.mediaType === 'video' ||
    Boolean(message.mediaUrl && /\.(mp4|webm|mov|mkv|ogg)(\?|$)/i.test(message.mediaUrl));
  const isEmojiOnly =
    !message.mediaUrl &&
    !message.zipAttachment &&
    !message.liveLocation &&
    (plainText === '👍' || plainText === '❤️' || (plainText.length > 0 && plainText.length <= 2));

  // Authentic Messenger grouped corner geometry: 18px outer corners, 4px tight inner corners
  const cornerClasses = isMe
    ? `${prevSameSender ? 'rounded-tr-[4px]' : 'rounded-tr-[18px]'} ${
        nextSameSender ? 'rounded-br-[4px]' : 'rounded-br-[18px]'
      } rounded-l-[18px]`
    : `${prevSameSender ? 'rounded-tl-[4px]' : 'rounded-tl-[18px]'} ${
        nextSameSender ? 'rounded-bl-[4px]' : 'rounded-bl-[18px]'
      } rounded-r-[18px]`;

  if (!isMe && hasProtectedMedia && !receiverCanView) {
    return (
      <div className={`flex items-end gap-2 justify-start ${prevSameSender ? 'mt-0.5' : 'mt-2.5'}`}>
        {!nextSameSender ? (
          <img
            src={contactAvatar}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
            className="w-7 h-7 rounded-full object-cover shrink-0"
          />
        ) : (
          <div className="w-7 shrink-0" />
        )}
        <div className="max-w-[78%] rounded-[18px] border border-amber-500/35 bg-amber-50 dark:bg-slate-900 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
          <EyeOff className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>
            {isBn
              ? 'প্রেরক মিডিয়া দেখার অনুমতি বন্ধ রেখেছেন'
              : 'Sender turned off media viewing'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex items-end gap-2 ${isMe ? 'justify-end' : 'justify-start'} ${
        prevSameSender ? 'mt-[2px]' : 'mt-2.5'
      }`}
    >
      {/* Authentic Messenger: Contact avatar sits ONLY on the bottom message of a consecutive incoming cluster */}
      {!isMe &&
        (!nextSameSender ? (
          <img
            src={contactAvatar}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
            className="w-7 h-7 rounded-full object-cover shrink-0 mb-0.5"
          />
        ) : (
          <div className="w-7 shrink-0" />
        ))}

      <div className={`max-w-[76%] flex flex-col ${isMe ? 'items-end' : 'items-start'} space-y-1`}>
        {message.liveLocation && (
          <LiveLocationMessageCard
            conversationId={message.conversationId}
            messageId={message.id}
            liveLocation={message.liveLocation}
            isMe={isMe}
            isBn={isBn}
            compact
          />
        )}

        {message.zipAttachment && (
          <ZipAttachmentCard
            attachment={message.zipAttachment}
            isBn={isBn}
            compact
            canDownload={canDownload}
          />
        )}

        {offlineMediaUrl && (
          <div
            className={`rounded-[18px] overflow-hidden border bg-black relative group/dockmedia ${
              isMe && !receiverCanView
                ? 'border-amber-500/50 opacity-85'
                : 'border-black/10 dark:border-white/10'
            }`}
          >
            {isVideoMedia ? (
              <video
                src={offlineMediaUrl}
                controls
                playsInline
                disablePictureInPicture
                controlsList={
                  canDownload
                    ? 'nofullscreen noremoteplayback'
                    : 'nodownload nofullscreen noremoteplayback'
                }
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="max-h-52 w-full object-contain bg-black"
              />
            ) : (
              <img
                src={offlineMediaUrl}
                alt="Shared media"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="max-h-52 w-full object-contain bg-black select-none"
              />
            )}
            {canDownload ? (
              <a
                href={offlineMediaUrl}
                download={`juktora_original_${message.id}`}
                className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-bold text-white flex items-center gap-1 opacity-0 group-hover/dockmedia:opacity-100 transition-opacity"
              >
                <Download className="w-3 h-3" />
                <span>HD</span>
              </a>
            ) : (
              <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-bold text-amber-300 flex items-center gap-1 pointer-events-none">
                <Lock className="w-3 h-3" />
                <span>{isBn ? 'লক' : 'Locked'}</span>
              </span>
            )}
          </div>
        )}

        {isMe && hasProtectedMedia && (
          <div className="flex flex-wrap items-center justify-end gap-1">
            <button
              type="button"
              onClick={() =>
                db.setMessageMediaControls(message.conversationId, message.id, {
                  receiverCanView: !receiverCanView,
                })
              }
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                receiverCanView
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                  : 'bg-amber-500/20 border-amber-500/45 text-amber-700 dark:text-amber-300'
              }`}
            >
              {receiverCanView ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>{receiverCanView ? (isBn ? 'ভিউ চালু' : 'View ON') : isBn ? 'ভিউ বন্ধ' : 'View OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                db.setMessageMediaControls(message.conversationId, message.id, {
                  allowDownload: !message.allowDownload,
                })
              }
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                message.allowDownload
                  ? 'bg-[#0084FF]/15 border-[#0084FF]/40 text-[#0084FF] dark:text-[#4599FF]'
                  : 'bg-slate-200/80 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {message.allowDownload ? <Download className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
              <span>{message.allowDownload ? 'DL ON' : 'DL OFF'}</span>
            </button>
          </div>
        )}

        {plainText && (!message.liveLocation || plainText !== '📍 Live Location') && (
          <div
            data-no-ui-translate="true"
            className={
              isEmojiOnly
                ? 'text-3xl leading-none py-0.5 px-1 select-none'
                : `${cornerClasses} px-3.5 py-2 text-[14px] leading-[1.35] shadow-[0_1px_1px_rgba(0,0,0,0.04)] ${
                    isMe
                      ? bubbleClass
                      : 'bg-[#E4E6EB] dark:bg-[#303030] text-[#050505] dark:text-[#E4E6EB]'
                  }`
            }
          >
            <p className="whitespace-pre-wrap break-words">{plainText}</p>
          </div>
        )}

        {/* Messenger delivery indicator shown cleanly on latest outgoing message */}
        {isMe && isLastOutgoing && deliveryStage && (
          <div className="flex items-center justify-end pt-0.5 pr-0.5 select-none">
            {deliveryStage === 'sent' && (
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                Sent
              </span>
            )}
            {deliveryStage === 'delivered' && (
              <span
                className="w-3.5 h-3.5 rounded-full bg-[#0084FF] flex items-center justify-center"
                title={isBn ? 'রিসিভারের আইডিতে পৌঁছেছে' : 'Delivered'}
              >
                <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
              </span>
            )}
            {deliveryStage === 'read' && (
              <span
                className="w-3.5 h-3.5 rounded-full bg-emerald-500 flex items-center justify-center"
                title={isBn ? 'রিসিভার মেসেজটি পড়েছেন (Read)' : 'Read'}
              >
                <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const MessengerDock: React.FC<MessengerDockProps> = ({
  currentUser,
  allUsers,
  activeChatUserIds,
  hideVisuals = false,
  onOpenChat,
  onCloseChat,
  onOpenFullMessenger,
  onStartCall,
}) => {
  const [messagesMap, setMessagesMap] = useState<Record<string, Message[]>>({});
  const [conversationsList, setConversationsList] = useState<Conversation[]>([]);
  const [unreadMap, setUnreadMap] = useState<Record<string, number>>({});
  const [incomingBubbleUserIds, setIncomingBubbleUserIds] = useState<string[]>([]);
  const [latestIncomingSnippetMap, setLatestIncomingSnippetMap] = useState<Record<string, string>>({});
  const [dismissedMsgStampMap, setDismissedMsgStampMap] = useState<Record<string, string>>({});
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [dashboardSearchQuery, setDashboardSearchQuery] = useState('');
  const [inputTextMap, setInputTextMap] = useState<Record<string, string>>({});
  const [composerToolsExpanded, setComposerToolsExpanded] = useState(false);
  const [showCollapsedSpeechPreview, setShowCollapsedSpeechPreview] = useState(false);
  const [localCallTarget, setLocalCallTarget] = useState<{
    contact: User;
    isVideo: boolean;
    callMode?: CallMode;
  } | null>(null);
  const [isZipPinOpen, setIsZipPinOpen] = useState(false);
  const [isDirectCameraOpen, setIsDirectCameraOpen] = useState(false);
  const [showDockEmojiPicker, setShowDockEmojiPicker] = useState(false);
  const [showDockCustomizeSheet, setShowDockCustomizeSheet] = useState(false);
  const [dockCustomizeSection, setDockCustomizeSection] = useState<
    'none' | 'theme' | 'quick_reaction'
  >('none');
  const [isRecordingDockVoice, setIsRecordingDockVoice] = useState(false);
  const [dockRecordingSec, setDockRecordingSec] = useState(0);
  const [isUploadingDockMedia, setIsUploadingDockMedia] = useState(false);
  const [dockErrorMsg, setDockErrorMsg] = useState<string | null>(null);
  const [pendingLinkModal, setPendingLinkModal] = useState<{
    urls: string[];
    onPaid: (permitToken: string) => void;
  } | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [isOverlayFloating, setIsOverlayFloating] = useState<boolean>(() =>
    isFloatingOverlayActive()
  );

  // Authentic Facebook Messenger Edge-Snapped Collapsed Bubble Position
  const [collapsedAnchor, setCollapsedAnchor] = useState<{ side: 'left' | 'right'; y: number }>(() => {
    if (typeof window === 'undefined') return { side: 'right', y: 136 };
    try {
      const raw = localStorage.getItem(COLLAPSED_POS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const side = parsed?.side === 'left' ? 'left' : 'right';
        const maxSafeY = Math.max(90, window.innerHeight - 150);
        const y = Math.min(maxSafeY, Math.max(68, Number(parsed?.y) || 136));
        return { side, y };
      }
    } catch {}
    return { side: 'right', y: 136 };
  });

  // Real-time 2D drag state for Collapsed Floating Chat Head
  const [collapsedDragPos, setCollapsedDragPos] = useState<{
    x: number;
    y: number;
    overCloseZone: boolean;
  } | null>(null);
  const collapsedDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const dockMediaInputRef = useRef<HTMLInputElement>(null);
  const dockTextInputRef = useRef<HTMLInputElement>(null);
  const speechPreviewTimerRef = useRef<number | null>(null);
  const [enableBubbles, setEnableBubbles] = useState<boolean>(() => {
    return localStorage.getItem('juktora_chat_bubbles_enabled') !== 'false';
  });
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState<boolean>(() =>
    db.isReadReceiptsEnabled()
  );
  const [lang, setLang] = useState(() => db.getLanguage());
  const isBn = lang === 'bn';

  const expandedUserIdRef = useRef<string | null>(null);
  expandedUserIdRef.current = expandedUserId;
  const inputTextMapRef = useRef<Record<string, string>>({});
  inputTextMapRef.current = inputTextMap;
  const hideVisualsRef = useRef<boolean>(hideVisuals);
  hideVisualsRef.current = hideVisuals;

  useEffect(() => {
    initMessengerAlertSystem();
    const timer = window.setInterval(() => {
      if (expandedUserIdRef.current) {
        db.purgeExpiredMessages();
      }
    }, 1000);
    return () => {
      window.clearInterval(timer);
      if (speechPreviewTimerRef.current) {
        window.clearTimeout(speechPreviewTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isRecordingDockVoice) {
      setDockRecordingSec(0);
      return;
    }
    const id = window.setInterval(() => setDockRecordingSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecordingDockVoice]);

  const isExpandedDirectChat = Boolean(expandedUserId && expandedUserId !== DASHBOARD_BUBBLE_ID);

  const {
    isShieldActive,
    violationReason,
    dismissShield,
    protectedSurfaceProps,
  } = useAntiCaptureGuard({
    enabled: isExpandedDirectChat && !hideVisuals,
    mode: 'chat',
    isBn,
    suspendBlurLock: isZipPinOpen || isDirectCameraOpen,
  });

  // Mobile & Tablet ONLY (< 1024px) — Chat bubbles never appear on Desktop!
  const [isMobileOrTablet, setIsMobileOrTablet] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : true
  );
  useEffect(() => {
    const handleResize = () => {
      const mobileTab = window.innerWidth < 1024;
      setIsMobileOrTablet(mobileTab);
      if (!mobileTab) {
        setExpandedUserId(null);
      } else {
        setCollapsedAnchor((prev) => ({
          ...prev,
          y: Math.min(Math.max(68, prev.y), Math.max(90, window.innerHeight - 150)),
        }));
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Ordered Bubble Queue: newest incoming message pops into #1 front spot & shifts older bubbles aside!
  const [bubbleOrderIds, setBubbleOrderIds] = useState<string[]>([]);

  // Top-bar expanded individual Chat Head drag-down-to-close state
  const [draggingBubble, setDraggingBubble] = useState<{
    id: string;
    dx: number;
    dy: number;
    overCloseZone: boolean;
  } | null>(null);
  const bubbleDragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const prevActiveIdsRef = useRef<string[]>([]);
  const messagesEndRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dockThreadScrollRef = useRef<HTMLDivElement | null>(null);
  const [dockVisibleCountMap, setDockVisibleCountMap] = useState<Record<string, number>>({});
  const dockPrevPrependRef = useRef<{
    userId: string;
    prevScrollHeight: number;
    prevScrollTop: number;
  } | null>(null);
  const dockInitialSnappedUserRef = useRef<string | null>(null);
  const dockLastTailMsgIdRef = useRef<Record<string, string | null>>({});
  const initializedBootStampRef = useRef<boolean>(false);
  const dockCardRef = useRef<HTMLDivElement | null>(null);
  const bubblesRowRef = useRef<HTMLDivElement | null>(null);

  const triggerSpeechPreviewPop = () => {
    setShowCollapsedSpeechPreview(true);
    if (speechPreviewTimerRef.current) {
      window.clearTimeout(speechPreviewTimerRef.current);
    }
    speechPreviewTimerRef.current = window.setTimeout(() => {
      setShowCollapsedSpeechPreview(false);
    }, 5500);
  };

  const pushUserToBubbleFront = (uid: string) => {
    if (!uid || uid === currentUser.id || uid === DASHBOARD_BUBBLE_ID || db.isMessengerUserIgnored(uid)) {
      return;
    }
    setBubbleOrderIds((prev) => [uid, ...prev.filter((x) => x !== uid)].slice(0, 5));
  };

  const openSenderInFloatingBubble = (senderId: string, autoExpandBox = true) => {
    if (!senderId || senderId === currentUser.id || db.isMessengerUserIgnored(senderId)) return;
    setDismissedMsgStampMap((prev) => {
      if (!prev[senderId]) return prev;
      const next = { ...prev };
      delete next[senderId];
      return next;
    });
    pushUserToBubbleFront(senderId);
    onOpenChat?.(senderId);
    if (autoExpandBox && typeof window !== 'undefined' && window.innerWidth < 1024) {
      setExpandedUserId(senderId);
      setShowDockCustomizeSheet(false);
      setShowDockEmojiPicker(false);
    } else {
      triggerSpeechPreviewPop();
    }
  };

  // Cold-boot / URL check for ?openBubble=<senderId> when Juktora wakes from closed-app OS notification!
  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser.id) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const bubbleTarget = params.get('openBubble') || params.get('openChat');
      if (bubbleTarget && bubbleTarget !== currentUser.id) {
        if (bubbleTarget === DASHBOARD_BUBBLE_ID) {
          if (window.innerWidth < 1024) {
            setExpandedUserId(DASHBOARD_BUBBLE_ID);
          }
        } else {
          openSenderInFloatingBubble(bubbleTarget, true);
        }
        if (params.has('openBubble')) {
          params.delete('openBubble');
          const nextSearch = params.toString() ? `?${params.toString()}` : '';
          window.history.replaceState(
            window.history.state,
            '',
            `${window.location.pathname}${nextSearch}`
          );
        }
      }
    } catch {}
  }, [currentUser.id]);

  // Outside-click dismissal for expanded chat window / floating Messenger dashboard
  useEffect(() => {
    if (
      !expandedUserId ||
      hideVisuals ||
      !isMobileOrTablet ||
      isZipPinOpen ||
      isDirectCameraOpen ||
      localCallTarget
    ) {
      return;
    }
    const handleOutsidePointer = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (dockCardRef.current?.contains(target)) return;
      if (bubblesRowRef.current?.contains(target)) return;
      setExpandedUserId(null);
      setShowDockEmojiPicker(false);
      setShowDockCustomizeSheet(false);
    };
    document.addEventListener('pointerdown', handleOutsidePointer);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer);
  }, [expandedUserId, hideVisuals, isMobileOrTablet, isZipPinOpen, isDirectCameraOpen, localCallTarget]);

  // Register Web Push & request OS notification permission
  useEffect(() => {
    if (!currentUser.id) return;
    if (typeof Notification !== 'undefined') {
      setNotifPermission(Notification.permission);
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      void ensureBackgroundPushSubscription(currentUser.id);
      return;
    }
    if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
    const askOnce = () => {
      unlockMessengerAudioNow();
      if (Notification.permission === 'default') {
        Notification.requestPermission()
          .then((perm) => {
            setNotifPermission(perm);
            if (perm === 'granted') {
              void ensureBackgroundPushSubscription(currentUser.id);
            }
          })
          .catch(() => {});
      }
      window.removeEventListener('pointerdown', askOnce);
    };
    window.addEventListener('pointerdown', askOnce, { once: true });
    return () => window.removeEventListener('pointerdown', askOnce);
  }, [currentUser.id]);

  // Listen to Service Worker / OS Notification click & background wake events
  useEffect(() => {
    const onSwMessage = (event: MessageEvent) => {
      const msgType = event.data?.type;
      if (msgType === 'JUKTORA_OPEN_CHAT_HEAD' || msgType === 'OPEN_CHAT_HEAD') {
        if (event.data?.senderId) {
          openSenderInFloatingBubble(event.data.senderId, true);
        } else if (window.innerWidth < 1024) {
          setExpandedUserId(DASHBOARD_BUBBLE_ID);
        }
      } else if (msgType === 'JUKTORA_BACKGROUND_MESSAGE_WAKE') {
        const wakeMsgId = String(event.data?.messageId || '').trim();
        const wakeSenderId = String(event.data?.senderId || '').trim();
        const dedupeKey = wakeMsgId || (wakeSenderId ? `wake_${wakeSenderId}` : '');
        playLoudMessengerAlert(false, dedupeKey);
        void db.syncFromServer(true);
        if (wakeSenderId && wakeSenderId !== currentUser.id) {
          const curExp = expandedUserIdRef.current;
          const typingOther =
            Boolean(curExp && curExp !== DASHBOARD_BUBBLE_ID && curExp !== wakeSenderId) &&
            Boolean((inputTextMapRef.current[curExp!] || '').trim());
          openSenderInFloatingBubble(wakeSenderId, !typingOther);
        }
      }
    };

    const onCustomOpen = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      if (detail?.senderId === DASHBOARD_BUBBLE_ID) {
        if (window.innerWidth < 1024) {
          setExpandedUserId(DASHBOARD_BUBBLE_ID);
        }
      } else if (detail?.senderId) {
        openSenderInFloatingBubble(detail.senderId, true);
      }
    };

    const onOpenFloatingDashboard = () => {
      if (window.innerWidth < 1024) {
        setExpandedUserId((prev) => (prev === DASHBOARD_BUBBLE_ID ? null : DASHBOARD_BUBBLE_ID));
      }
    };

    const onMessengerIgnored = (event: Event) => {
      const ignoredId = (event as CustomEvent<{ userId?: string }>)?.detail?.userId;
      if (!ignoredId) return;
      setIncomingBubbleUserIds((prev) => prev.filter((id) => id !== ignoredId));
      setBubbleOrderIds((prev) => prev.filter((id) => id !== ignoredId));
      setExpandedUserId((prev) => (prev === ignoredId ? null : prev));
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    window.addEventListener('juktora:open-chat-head', onCustomOpen);
    window.addEventListener('juktora:open-floating-dashboard', onOpenFloatingDashboard);
    window.addEventListener('juktora:messenger-user-ignored', onMessengerIgnored);

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      window.removeEventListener('juktora:open-chat-head', onCustomOpen);
      window.removeEventListener('juktora:open-floating-dashboard', onOpenFloatingDashboard);
      window.removeEventListener('juktora:messenger-user-ignored', onMessengerIgnored);
    };
  }, [currentUser.id, onOpenChat]);

  // Unthrottled Inline Web Worker Heartbeat when app is minimized / on Home Screen / watching YouTube
  useEffect(() => {
    let bgWorker: Worker | null = null;
    try {
      const workerCode = `
        let timer = null;
        self.onmessage = (e) => {
          if (e.data === 'start') {
            if (timer) clearInterval(timer);
            timer = setInterval(() => self.postMessage('tick'), 1800);
          } else if (e.data === 'stop') {
            if (timer) { clearInterval(timer); timer = null; }
          }
        };
      `;
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      bgWorker = new Worker(blobUrl);
      bgWorker.onmessage = () => {
        if (document.visibilityState === 'hidden') {
          void db.syncFromServer(true);
        }
      };
      URL.revokeObjectURL(blobUrl);
    } catch {}

    const syncBg = () => {
      void db.syncFromServer();
      setIsOverlayFloating(isFloatingOverlayActive());
    };
    const intervalId = window.setInterval(syncBg, 3500);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        bgWorker?.postMessage('start');
      } else {
        bgWorker?.postMessage('stop');
        if (typeof Notification !== 'undefined') {
          setNotifPermission(Notification.permission);
          if (Notification.permission === 'granted' && currentUser.id) {
            void ensureBackgroundPushSubscription(currentUser.id);
          }
        }
      }
      void db.syncFromServer(true);
    };

    if (document.visibilityState === 'hidden') {
      bgWorker?.postMessage('start');
    }
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      bgWorker?.postMessage('stop');
      bgWorker?.terminate();
    };
  }, [currentUser.id]);

  // Auto-expand when user explicitly clicks "Message" on a contact (Mobile & Tablet)
  useEffect(() => {
    const newlyOpened = activeChatUserIds.find((id) => !prevActiveIdsRef.current.includes(id));
    if (newlyOpened) {
      setDismissedMsgStampMap((prev) => {
        const next = { ...prev };
        delete next[newlyOpened];
        return next;
      });
      pushUserToBubbleFront(newlyOpened);
      if (isMobileOrTablet) {
        setExpandedUserId(newlyOpened);
      }
    }
    prevActiveIdsRef.current = activeChatUserIds;
  }, [activeChatUserIds, isMobileOrTablet]);

  const markNotifiedStampInStorage = (partnerId: string, stamp: string) => {
    if (!partnerId || !stamp) return;
    try {
      const storageKey = `${NOTIFIED_MSG_STORAGE_KEY}_${currentUser.id}`;
      const raw = localStorage.getItem(storageKey);
      const map: Record<string, string> = raw ? JSON.parse(raw) : {};
      if (map[partnerId] !== stamp) {
        map[partnerId] = stamp;
        localStorage.setItem(storageKey, JSON.stringify(map));
      }
    } catch {}
  };

  const refreshMessages = () => {
    setLang(db.getLanguage());
    setReadReceiptsEnabled(db.isReadReceiptsEnabled());
    const bubblePref = localStorage.getItem('juktora_chat_bubbles_enabled');
    if (bubblePref !== null) {
      setEnableBubbles(bubblePref !== 'false');
    }

    let notifiedMap: Record<string, string> = {};
    try {
      const raw = localStorage.getItem(`${NOTIFIED_MSG_STORAGE_KEY}_${currentUser.id}`);
      if (raw) notifiedMap = JSON.parse(raw);
    } catch {}

    const convs = db.getConversations();
    setConversationsList(convs.filter((c) => !db.isConversationWithMessengerIgnoredUser(c)));

    const unreadCounts: Record<string, number> = {};
    const unreadSenders: string[] = [];
    const snippetByPartner: Record<string, string> = {};
    let mapChanged = false;

    convs.forEach((c) => {
      const isGroup = Boolean(
        c.id.startsWith('group_chat_') || c.groupName || c.participantIds.length > 2
      );
      const partnerId = isGroup
        ? c.id
        : c.participantIds.find((pid) => pid !== currentUser.id) || '';
      if (!partnerId) return;
      if (!isGroup && db.isMessengerUserIgnored(partnerId)) return;

      const uCount = c.unreadCount?.[currentUser.id] || 0;
      if (!isGroup) {
        unreadCounts[partnerId] = uCount;
      }

      const convMsgs = db.getMessages(c.id);
      const latestMsgObj = convMsgs.length > 0 ? convMsgs[convMsgs.length - 1] : undefined;
      const lastMsg = c.lastMessage;
      const msgStamp = latestMsgObj?.id
        ? latestMsgObj.id
        : lastMsg
        ? `${lastMsg.senderId}_${lastMsg.createdAt}`
        : '';

      if (!initializedBootStampRef.current) {
        if (msgStamp && !notifiedMap[partnerId]) {
          notifiedMap[partnerId] = msgStamp;
          mapChanged = true;
        }
      } else if (
        lastMsg &&
        lastMsg.senderId !== currentUser.id &&
        msgStamp &&
        notifiedMap[partnerId] !== msgStamp
      ) {
        notifiedMap[partnerId] = msgStamp;
        mapChanged = true;

        // Play single crisp Messenger chime STRICTLY ONCE for this message ID!
        playLoudMessengerAlert(false, msgStamp);

        if (!isGroup) {
          const curExpanded = expandedUserIdRef.current;
          const activelyTypingToSomeoneElse =
            Boolean(curExpanded && curExpanded !== DASHBOARD_BUBBLE_ID && curExpanded !== partnerId) &&
            Boolean((inputTextMapRef.current[curExpanded!] || '').trim());

          openSenderInFloatingBubble(partnerId, !activelyTypingToSomeoneElse);

          const readableInitial = peekDecryptedText(lastMsg.text);
          snippetByPartner[partnerId] = readableInitial;
          const senderObj = allUsers.find((u) => u.id === partnerId) || db.getUser(partnerId);

          void decryptConversationText(c.id, lastMsg.text).then((decryptedSnippet) => {
            setLatestIncomingSnippetMap((prev) => ({ ...prev, [partnerId]: decryptedSnippet }));

            void updateFloatingOverlayBubble(
              {
                sender: senderObj,
                senderId: partnerId,
                senderName: senderObj?.name || 'Juktora Messenger',
                avatarUrl: senderObj?.avatar || '/pwa-192x192.png',
                snippetText: decryptedSnippet,
                unreadCount: uCount || 1,
                isBn: db.getLanguage() === 'bn',
                onSelectChat: (sid) => openSenderInFloatingBubble(sid, true),
                onQuickReply: (sid, replyTxt) => {
                  db.sendMessage(currentUser.id, sid, replyTxt);
                },
              },
              true
            );

            if (document.visibilityState === 'hidden') {
              void triggerCrossAppIncomingNotification({
                messageId: msgStamp,
                sender: senderObj,
                senderId: partnerId,
                text: decryptedSnippet,
                unreadCount: uCount || 1,
                isBn: db.getLanguage() === 'bn',
              });
            }
          });
        } else {
          const groupSender = db.getUser(lastMsg.senderId);
          void decryptConversationText(c.id, lastMsg.text).then((decryptedSnippet) => {
            if (document.visibilityState === 'hidden') {
              void triggerCrossAppIncomingNotification({
                messageId: msgStamp,
                sender: groupSender,
                senderId: c.id,
                text: decryptedSnippet,
                unreadCount: uCount || 1,
                isBn: db.getLanguage() === 'bn',
              });
            }
          });
        }
      }

      if (!isGroup && uCount > 0 && (!lastMsg || lastMsg.senderId !== currentUser.id)) {
        unreadSenders.push(partnerId);
        if (lastMsg?.text) {
          snippetByPartner[partnerId] = peekDecryptedText(lastMsg.text);
          void decryptConversationText(c.id, lastMsg.text).then((decryptedSnippet) => {
            setLatestIncomingSnippetMap((prev) =>
              prev[partnerId] === decryptedSnippet
                ? prev
                : { ...prev, [partnerId]: decryptedSnippet }
            );
          });
        }
      }
    });

    if (!initializedBootStampRef.current) {
      initializedBootStampRef.current = true;
    }

    if (mapChanged) {
      try {
        localStorage.setItem(
          `${NOTIFIED_MSG_STORAGE_KEY}_${currentUser.id}`,
          JSON.stringify(notifiedMap)
        );
      } catch {}
    }

    const totalUnread = Object.values(unreadCounts).reduce((s, n) => s + n, 0);
    try {
      const navAny = navigator as any;
      if (totalUnread > 0 && typeof navAny.setAppBadge === 'function') {
        navAny.setAppBadge(totalUnread).catch(() => {});
      } else if (totalUnread === 0 && typeof navAny.clearAppBadge === 'function') {
        navAny.clearAppBadge().catch(() => {});
      }
    } catch {}

    setUnreadMap(unreadCounts);
    setIncomingBubbleUserIds(unreadSenders);
    if (Object.keys(snippetByPartner).length > 0) {
      setLatestIncomingSnippetMap((prev) => ({ ...prev, ...snippetByPartner }));
    }

    const trackedIds = Array.from(
      new Set([...activeChatUserIds, ...unreadSenders, ...bubbleOrderIds])
    ).filter((id) => id && id !== DASHBOARD_BUBBLE_ID);
    const newMap: Record<string, Message[]> = {};
    trackedIds.forEach((targetId) => {
      const conv = db.getOrCreateConversation(targetId);
      newMap[targetId] = db.getMessages(conv.id);
    });
    setMessagesMap(newMap);
  };

  // Instant 0ms listener for incoming real-time WebSocket message events
  useEffect(() => {
    const onRealtimeIncomingMsg = (ev: Event) => {
      const detail = (ev as CustomEvent<{ conversationId: string; message: Message }>)?.detail;
      if (!detail?.message || detail.message.senderId === currentUser.id) return;
      const senderId = detail.message.senderId;
      if (db.isMessengerUserIgnored(senderId)) return;

      const msgIdKey = detail.message.id || `${senderId}_${detail.message.createdAt}`;
      const conv = db.getOrCreateConversation(detail.conversationId || senderId);
      const isGroup = Boolean(
        conv.id.startsWith('group_chat_') || conv.groupName || conv.participantIds.length > 2
      );
      const partnerKey = isGroup ? conv.id : senderId;

      // Record stamp BEFORE refreshMessages so refreshMessages never fires a duplicate alert!
      markNotifiedStampInStorage(partnerKey, msgIdKey);
      playLoudMessengerAlert(false, msgIdKey);

      if (!isGroup) {
        const curExpanded = expandedUserIdRef.current;
        const activelyTypingToSomeoneElse =
          Boolean(curExpanded && curExpanded !== DASHBOARD_BUBBLE_ID && curExpanded !== senderId) &&
          Boolean((inputTextMapRef.current[curExpanded!] || '').trim());
        openSenderInFloatingBubble(senderId, !activelyTypingToSomeoneElse);
      }
      refreshMessages();
    };
    window.addEventListener('juktora:incoming-message', onRealtimeIncomingMsg);
    return () => window.removeEventListener('juktora:incoming-message', onRealtimeIncomingMsg);
  }, [currentUser.id]);

  useEffect(() => {
    refreshMessages();
    const unsub = dbEventBus.subscribe(refreshMessages);
    return () => unsub();
  }, [activeChatUserIds, bubbleOrderIds.length, currentUser.id]);

  // Mark conversation read when expanded in chat head (only when visible on Mobile/Tablet)
  useEffect(() => {
    if (
      !expandedUserId ||
      expandedUserId === DASHBOARD_BUBBLE_ID ||
      hideVisuals ||
      !isMobileOrTablet ||
      document.visibilityState === 'hidden'
    ) {
      return;
    }
    const conv = db.getOrCreateConversation(expandedUserId);
    db.markConversationRead(conv.id);
  }, [expandedUserId, messagesMap, hideVisuals, isMobileOrTablet]);

  // Reset pagination window to recent messages whenever chat bubble closes or switches
  useEffect(() => {
    if (!expandedUserId || expandedUserId === DASHBOARD_BUBBLE_ID) {
      dockInitialSnappedUserRef.current = null;
      return;
    }
    setDockVisibleCountMap((prev) =>
      prev[expandedUserId] === DOCK_RECENT_PAGE_SIZE
        ? prev
        : { ...prev, [expandedUserId]: DOCK_RECENT_PAGE_SIZE }
    );
  }, [expandedUserId]);

  // Instant 0ms synchronous bottom snap on chat open/switch + scroll-preserving older message prepend
  useLayoutEffect(() => {
    if (
      !expandedUserId ||
      expandedUserId === DASHBOARD_BUBBLE_ID ||
      hideVisuals ||
      !isMobileOrTablet
    ) {
      return;
    }
    const el = dockThreadScrollRef.current;
    if (!el) return;

    const fullList = messagesMap[expandedUserId] || [];
    const tailMsg = fullList.length > 0 ? fullList[fullList.length - 1] : undefined;
    const tailId = tailMsg?.id || null;

    // 1. Preserve scroll offset if user just clicked "Load older messages"
    if (dockPrevPrependRef.current && dockPrevPrependRef.current.userId === expandedUserId) {
      const { prevScrollHeight, prevScrollTop } = dockPrevPrependRef.current;
      dockPrevPrependRef.current = null;
      const delta = el.scrollHeight - prevScrollHeight;
      el.scrollTop = Math.max(0, prevScrollTop + delta);
      dockLastTailMsgIdRef.current[expandedUserId] = tailId;
      return;
    }

    // 2. First paint of newly opened/switched chat bubble -> snap directly to bottom (0ms, no scroll from top!)
    if (dockInitialSnappedUserRef.current !== expandedUserId) {
      el.scrollTop = el.scrollHeight;
      if (fullList.length > 0) {
        dockInitialSnappedUserRef.current = expandedUserId;
        dockLastTailMsgIdRef.current[expandedUserId] = tailId;
      }
      return;
    }

    // 3. Only scroll down when a genuinely NEW tail message arrives
    const prevTailId = dockLastTailMsgIdRef.current[expandedUserId] ?? null;
    if (tailId && tailId !== prevTailId) {
      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const sentByMe = tailMsg?.senderId === currentUser.id;
      if (sentByMe || distFromBottom < 150) {
        el.scrollTop = el.scrollHeight;
      }
      dockLastTailMsgIdRef.current[expandedUserId] = tailId;
    }
  }, [expandedUserId, messagesMap, dockVisibleCountMap, hideVisuals, isMobileOrTablet, currentUser.id]);

  // Ordered horizontal Chat Heads: newest incoming message first (#1), older ones shifted right
  const bubbleUserIds = useMemo(() => {
    const validCandidates = new Set<string>();

    incomingBubbleUserIds.forEach((id) => {
      if (!id || id === currentUser.id || db.isMessengerUserIgnored(id)) return;
      const conv = db.getOrCreateConversation(id);
      const stamp = conv.lastMessage
        ? `${conv.lastMessage.senderId}_${conv.lastMessage.createdAt}`
        : 'unread';
      if (dismissedMsgStampMap[id] !== stamp) {
        validCandidates.add(id);
      }
    });

    activeChatUserIds.forEach((id) => {
      if (!id || id === currentUser.id || db.isMessengerUserIgnored(id)) return;
      validCandidates.add(id);
    });

    bubbleOrderIds.forEach((id) => {
      if (!id || id === currentUser.id || db.isMessengerUserIgnored(id)) return;
      validCandidates.add(id);
    });

    const ordered: string[] = [];
    for (const id of bubbleOrderIds) {
      if (validCandidates.has(id) && !ordered.includes(id)) {
        ordered.push(id);
      }
    }
    const rest = Array.from(validCandidates)
      .filter((id) => !ordered.includes(id))
      .sort((a, b) => {
        const ca = db.getOrCreateConversation(a);
        const cb = db.getOrCreateConversation(b);
        return db.getConversationSortTimestamp(cb) - db.getConversationSortTimestamp(ca);
      });

    return [...ordered, ...rest].slice(0, 4);
  }, [
    incomingBubbleUserIds,
    activeChatUserIds,
    bubbleOrderIds,
    dismissedMsgStampMap,
    currentUser.id,
  ]);

  const isPointOverBottomCloseCircle = (clientX: number, clientY: number, dyFromStart = 0) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 400;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const targetCenterX = vw / 2;
    const targetCenterY = vh - 68;
    const distToCircle = Math.hypot(clientX - targetCenterX, clientY - targetCenterY);
    return distToCircle <= 78 || (clientY >= vh - 125 && dyFromStart >= 90);
  };

  const handleDismissAllBubbles = () => {
    setExpandedUserId(null);
    setShowCollapsedSpeechPreview(false);
    const nextDismissed: Record<string, string> = { ...dismissedMsgStampMap };
    bubbleUserIds.forEach((uid) => {
      const conv = db.getOrCreateConversation(uid);
      const stamp = conv.lastMessage
        ? `${conv.lastMessage.senderId}_${conv.lastMessage.createdAt}`
        : 'unread';
      nextDismissed[uid] = stamp;
      onCloseChat(uid);
    });
    setDismissedMsgStampMap(nextDismissed);
    setBubbleOrderIds([]);
  };

  // =========================================================================
  // 1. COLLAPSED FLOATING CHAT HEAD 2D DRAG + MAGNETIC EDGE SNAP + CLOSE ZONE
  // =========================================================================
  const getCollapsedRestingXY = () => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const x =
      collapsedAnchor.side === 'left'
        ? EDGE_MARGIN_PX
        : Math.max(EDGE_MARGIN_PX, vw - BUBBLE_SIZE_PX - EDGE_MARGIN_PX);
    return { x, y: collapsedAnchor.y };
  };

  const startCollapsedPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    unlockMessengerAudioNow();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const rest = getCollapsedRestingXY();
    collapsedDragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: rest.x,
      originY: rest.y,
      moved: false,
    };
  };

  const moveCollapsedPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = collapsedDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) > 7) {
      drag.moved = true;
      setShowCollapsedSpeechPreview(false);
    }
    if (drag.moved) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const overClose = isPointOverBottomCloseCircle(e.clientX, e.clientY, dy);
      // Magnetic pull toward center of bottom X circle when hovering close target!
      const rawX = Math.min(vw - BUBBLE_SIZE_PX, Math.max(0, drag.originX + dx));
      const rawY = Math.min(vh - BUBBLE_SIZE_PX, Math.max(12, drag.originY + dy));
      const magnetX = overClose ? vw / 2 - BUBBLE_SIZE_PX / 2 : rawX;
      const magnetY = overClose ? vh - 68 - BUBBLE_SIZE_PX / 2 : rawY;
      setCollapsedDragPos({
        x: magnetX,
        y: magnetY,
        overCloseZone: overClose,
      });
    }
  };

  const endCollapsedPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = collapsedDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const wasMoved = drag.moved || Math.hypot(dx, dy) > 7;
    const overClose = wasMoved && isPointOverBottomCloseCircle(e.clientX, e.clientY, dy);

    collapsedDragRef.current = null;
    setCollapsedDragPos(null);

    if (!wasMoved) {
      // Tap on Collapsed Chat Head -> Spring open top horizontal Chat Heads + active conversation!
      const targetToOpen = bubbleUserIds[0] || DASHBOARD_BUBBLE_ID;
      setShowCollapsedSpeechPreview(false);
      setShowDockCustomizeSheet(false);
      setShowDockEmojiPicker(false);
      if (targetToOpen !== DASHBOARD_BUBBLE_ID) {
        onOpenChat?.(targetToOpen);
      }
      setExpandedUserId(targetToOpen);
      return;
    }

    if (overClose) {
      handleDismissAllBubbles();
      return;
    }

    // Snap horizontally to nearest screen edge (Left or Right), preserving vertical Y!
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const finalCenterX = drag.originX + dx + BUBBLE_SIZE_PX / 2;
    const nextSide: 'left' | 'right' = finalCenterX < vw / 2 ? 'left' : 'right';
    const nextY = Math.min(Math.max(68, drag.originY + dy), Math.max(90, vh - 148));
    const nextAnchor = { side: nextSide, y: Math.round(nextY) };
    setCollapsedAnchor(nextAnchor);
    try {
      localStorage.setItem(COLLAPSED_POS_STORAGE_KEY, JSON.stringify(nextAnchor));
    } catch {}
  };

  const cancelCollapsedPointer = () => {
    collapsedDragRef.current = null;
    setCollapsedDragPos(null);
  };

  // =========================================================================
  // 2. EXPANDED TOP-ROW INDIVIDUAL CHAT HEAD DRAG-DOWN-TO-CLOSE GESTURES
  // =========================================================================
  const startBubblePointerGesture = (id: string, e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    unlockMessengerAudioNow();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    bubbleDragRef.current = {
      id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  };

  const moveBubblePointerGesture = (e: React.PointerEvent<HTMLElement>) => {
    const drag = bubbleDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 8) {
      drag.moved = true;
    }
    if (drag.moved) {
      setDraggingBubble({
        id: drag.id,
        dx,
        dy: Math.max(-24, dy),
        overCloseZone: isPointOverBottomCloseCircle(e.clientX, e.clientY, dy),
      });
    }
  };

  const endBubblePointerGesture = (e: React.PointerEvent<HTMLElement>) => {
    const drag = bubbleDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const wasMoved = drag.moved || Math.hypot(dx, dy) > 8;
    const overClose = wasMoved && isPointOverBottomCloseCircle(e.clientX, e.clientY, dy);

    bubbleDragRef.current = null;
    setDraggingBubble(null);

    if (!wasMoved) {
      if (drag.id === DASHBOARD_BUBBLE_ID) {
        setShowDockCustomizeSheet(false);
        setShowDockEmojiPicker(false);
        setExpandedUserId((prev) => (prev === DASHBOARD_BUBBLE_ID ? null : DASHBOARD_BUBBLE_ID));
      } else {
        handleBubbleClick(drag.id);
      }
      return;
    }

    if (overClose) {
      if (drag.id === DASHBOARD_BUBBLE_ID) {
        handleDismissAllBubbles();
      } else {
        handleDismissBubble(drag.id);
      }
    }
  };

  const cancelBubblePointerGesture = () => {
    bubbleDragRef.current = null;
    setDraggingBubble(null);
  };

  const handleEnableBackgroundNotifications = async () => {
    unlockMessengerAudioNow();
    playLoudMessengerAlert(true);
    if (typeof Notification === 'undefined') return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted' && currentUser.id) {
        await ensureBackgroundPushSubscription(currentUser.id);
      }
    } catch {}
  };

  const handleToggleFloatOverOtherApps = async (preferredContact?: User) => {
    unlockMessengerAudioNow();
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission()
        .then((perm) => {
          setNotifPermission(perm);
          if (perm === 'granted' && currentUser.id) {
            void ensureBackgroundPushSubscription(currentUser.id);
          }
        })
        .catch(() => {});
    }

    if (isFloatingOverlayActive()) {
      await stopCrossAppFloatingBubble();
      setIsOverlayFloating(false);
      return;
    }

    const fallbackId = preferredContact?.id || bubbleUserIds[0] || '';
    const contact =
      preferredContact ||
      (fallbackId ? allUsers.find((u) => u.id === fallbackId) || db.getUser(fallbackId) : undefined);

    const started = await startCrossAppFloatingBubble({
      sender: contact,
      senderId: contact?.id || '',
      senderName: contact?.name || (isBn ? 'Juktora মেসেঞ্জার বাবল' : 'Juktora Chat Bubble'),
      avatarUrl: contact?.avatar || currentUser.avatar || '/pwa-192x192.png',
      snippetText:
        (contact?.id && latestIncomingSnippetMap[contact.id]) ||
        (isBn
          ? 'ইউটিউব বা অন্য অ্যাপের উপরে চ্যাট বাবল সক্রিয় আছে!'
          : 'Chat bubble active on top of YouTube & other apps!'),
      unreadCount: contact?.id ? unreadMap[contact.id] || 0 : 0,
      isBn,
      onSelectChat: (sid) => openSenderInFloatingBubble(sid, true),
      onQuickReply: (sid, replyTxt) => {
        if (sid) db.sendMessage(currentUser.id, sid, replyTxt);
      },
    });
    setIsOverlayFloating(started);
  };

  const handleBubbleClick = (userId: string) => {
    if (expandedUserId === userId) {
      setExpandedUserId(null);
      setShowDockCustomizeSheet(false);
      setShowDockEmojiPicker(false);
    } else {
      onOpenChat?.(userId);
      setExpandedUserId(userId);
      setShowDockCustomizeSheet(false);
      setShowDockEmojiPicker(false);
    }
  };

  const handleDismissBubble = (userId: string) => {
    if (expandedUserId === userId) {
      const remaining = bubbleUserIds.filter((id) => id !== userId);
      setExpandedUserId(remaining.length > 0 ? remaining[0] : null);
    }
    const conv = db.getOrCreateConversation(userId);
    const stamp = conv.lastMessage
      ? `${conv.lastMessage.senderId}_${conv.lastMessage.createdAt}`
      : 'unread';
    setDismissedMsgStampMap((prev) => ({ ...prev, [userId]: stamp }));
    setBubbleOrderIds((prev) => prev.filter((id) => id !== userId));
    onCloseChat(userId);
  };

  const handleSendMessage = (targetUserId: string, text?: string) => {
    const messageToSend = text || inputTextMap[targetUserId];
    if (!messageToSend || !messageToSend.trim()) return;
    const cleanText = messageToSend.trim();

    const extUrls = extractExternalUrls(cleanText);
    if (extUrls.length > 0) {
      setPendingLinkModal({
        urls: extUrls,
        onPaid: (permitToken) => {
          db.sendMessage(currentUser.id, targetUserId, cleanText, undefined, undefined, undefined, {
            externalLinkPermitToken: permitToken,
          });
          setInputTextMap((prev) => ({ ...prev, [targetUserId]: '' }));
          setComposerToolsExpanded(false);
          setShowDockEmojiPicker(false);
          refreshMessages();
        },
      });
      return;
    }

    try {
      db.sendMessage(currentUser.id, targetUserId, cleanText);
      setInputTextMap((prev) => ({ ...prev, [targetUserId]: '' }));
      setComposerToolsExpanded(false);
      setShowDockEmojiPicker(false);
      refreshMessages();
    } catch (err) {
      setDockErrorMsg(err instanceof Error ? err.message : 'Cannot send message');
      window.setTimeout(() => setDockErrorMsg(null), 4000);
    }
  };

  const handleSendQuickEmoji = (targetUserId: string, emoji: string) => {
    try {
      db.sendMessage(currentUser.id, targetUserId, emoji);
      setShowDockEmojiPicker(false);
      refreshMessages();
    } catch (err) {
      setDockErrorMsg(err instanceof Error ? err.message : 'Cannot send message');
      window.setTimeout(() => setDockErrorMsg(null), 4000);
    }
  };

  const handleDockCameraCaptureSend = async (file: File, captionText: string) => {
    if (!expandedUserId || expandedUserId === DASHBOARD_BUBBLE_ID) return;
    const targetId = expandedUserId;
    setIsUploadingDockMedia(true);
    setDockErrorMsg(null);
    try {
      const uploadedUrl = await db.uploadMediaFile(file, file.name);
      db.sendMessage(currentUser.id, targetId, captionText, uploadedUrl, undefined, undefined, {
        mediaType: 'image',
      });
      refreshMessages();
    } catch (err) {
      setDockErrorMsg(
        err instanceof Error
          ? err.message
          : isBn
          ? 'ছবি পাঠানো যায়নি'
          : 'Could not send photo'
      );
    } finally {
      setIsUploadingDockMedia(false);
    }
  };

  const handleAttachDockZip = (zipMeta: ZipAttachmentMeta) => {
    if (!expandedUserId || expandedUserId === DASHBOARD_BUBBLE_ID) return;
    db.sendMessage(currentUser.id, expandedUserId, '', undefined, undefined, undefined, {
      zipAttachment: zipMeta,
    });
    refreshMessages();
  };

  const handleDockMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    e.target.value = '';
    if (!expandedUserId || expandedUserId === DASHBOARD_BUBBLE_ID || files.length === 0) return;

    const targetId = expandedUserId;
    setIsUploadingDockMedia(true);
    setDockErrorMsg(null);
    try {
      const caption = (inputTextMap[targetId] || '').trim();
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const isVid =
          file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v|ogv)$/i.test(file.name);
        const uploadedUrl = await db.uploadMediaFile(file, file.name);
        db.sendMessage(
          currentUser.id,
          targetId,
          i === 0 ? caption : '',
          uploadedUrl,
          undefined,
          undefined,
          { mediaType: isVid ? 'video' : 'image' }
        );
      }
      if (caption) {
        setInputTextMap((prev) => ({ ...prev, [targetId]: '' }));
      }
      refreshMessages();
    } catch (err) {
      setDockErrorMsg(
        err instanceof Error
          ? err.message
          : isBn
          ? 'ফাইল পাঠানো যায়নি'
          : 'Could not send media'
      );
    } finally {
      setIsUploadingDockMedia(false);
    }
  };

  const activeOnlineUsers = useMemo(() => {
    return allUsers
      .filter(
        (u) =>
          u.id !== currentUser.id &&
          u.accountStatus !== 'banned' &&
          db.areUsersFriends(currentUser.id, u.id) &&
          !db.isMessengerUserIgnored(u.id) &&
          Boolean(u.isActive)
      )
      .slice(0, 16);
  }, [allUsers, currentUser.id]);

  const filteredDashboardItems = useMemo(() => {
    const q = dashboardSearchQuery.trim().toLowerCase();
    const directConvs = conversationsList.filter((c) => {
      const isGroup = Boolean(
        c.id.startsWith('group_chat_') || c.groupName || c.participantIds.length > 2
      );
      if (isGroup) {
        if (!q) return true;
        return String(c.groupName || '').toLowerCase().includes(q);
      }
      const partnerId = c.participantIds.find((pid) => pid !== currentUser.id);
      if (!partnerId || db.isMessengerUserIgnored(partnerId)) return false;
      const partner = allUsers.find((u) => u.id === partnerId) || db.getUser(partnerId);
      if (!partner) return false;
      if (!q) return true;
      return (
        partner.name.toLowerCase().includes(q) ||
        String(partner.username || '').toLowerCase().includes(q)
      );
    });

    if (!q) {
      return { conversations: directConvs, extraPeople: [] as User[] };
    }

    const existingPartnerIds = new Set(
      directConvs.flatMap((c) => c.participantIds.filter((pid) => pid !== currentUser.id))
    );
    const extraPeople = allUsers
      .filter(
        (u) =>
          u.id !== currentUser.id &&
          u.accountStatus !== 'banned' &&
          db.areUsersFriends(currentUser.id, u.id) &&
          !existingPartnerIds.has(u.id) &&
          !db.isMessengerUserIgnored(u.id) &&
          (u.name.toLowerCase().includes(q) || String(u.username || '').toLowerCase().includes(q))
      )
      .slice(0, 12);

    return { conversations: directConvs, extraPeople };
  }, [conversationsList, dashboardSearchQuery, allUsers, currentUser.id]);

  // STRICT RULE: Floating Chat Bubbles are ONLY for Mobile & Tablet (< 1024px) — NEVER on Desktop!
  if (
    !isMobileOrTablet ||
    hideVisuals ||
    !enableBubbles ||
    (bubbleUserIds.length === 0 && !expandedUserId)
  ) {
    return null;
  }

  const isDashboardOpen = expandedUserId === DASHBOARD_BUBBLE_ID;
  const activeExpandedContact =
    expandedUserId && expandedUserId !== DASHBOARD_BUBBLE_ID
      ? allUsers.find((u) => u.id === expandedUserId) || db.getUser(expandedUserId)
      : undefined;
  const allActiveMsgs =
    expandedUserId && expandedUserId !== DASHBOARD_BUBBLE_ID
      ? messagesMap[expandedUserId] || []
      : [];
  const activeVisibleLimit =
    expandedUserId && expandedUserId !== DASHBOARD_BUBBLE_ID
      ? dockVisibleCountMap[expandedUserId] || DOCK_RECENT_PAGE_SIZE
      : DOCK_RECENT_PAGE_SIZE;
  const hasOlderDockMsgs = allActiveMsgs.length > activeVisibleLimit;
  const hiddenOlderDockCount = Math.max(0, allActiveMsgs.length - activeVisibleLimit);
  const activeMsgs = hasOlderDockMsgs
    ? allActiveMsgs.slice(-activeVisibleLimit)
    : allActiveMsgs;
  const lastOutgoingMsgId = [...allActiveMsgs]
    .reverse()
    .find((m) => m.senderId === currentUser.id)?.id;
  const activeExpandedConv =
    expandedUserId && expandedUserId !== DASHBOARD_BUBBLE_ID
      ? db.getOrCreateConversation(expandedUserId)
      : null;
  const isExpandedContactFriend =
    activeExpandedContact && !activeExpandedConv?.id.startsWith('group_chat_')
      ? db.areUsersFriends(currentUser.id, activeExpandedContact.id)
      : true;
  const dockQuickEmoji = activeExpandedConv?.quickEmoji || '👍';
  const dockThemeKey = activeExpandedConv?.theme || 'blue';
  const dockTheme = DOCK_CHAT_THEMES[dockThemeKey] || DOCK_CHAT_THEMES.blue;
  const supportsCrossAppPip = isCrossAppOverlaySupported();
  const totalUnreadAcrossBubbles = Object.values(unreadMap).reduce((sum, n) => sum + n, 0);

  const primaryCollapsedUserId = bubbleUserIds[0] || '';
  const primaryCollapsedContact = primaryCollapsedUserId
    ? allUsers.find((u) => u.id === primaryCollapsedUserId) || db.getUser(primaryCollapsedUserId)
    : undefined;
  const secondaryCollapsedContacts = bubbleUserIds
    .slice(1, 3)
    .map((uid) => allUsers.find((u) => u.id === uid) || db.getUser(uid))
    .filter((u): u is User => Boolean(u));

  const restingCollapsedPos = getCollapsedRestingXY();
  const currentCollapsedX = collapsedDragPos ? collapsedDragPos.x : restingCollapsedPos.x;
  const currentCollapsedY = collapsedDragPos ? collapsedDragPos.y : restingCollapsedPos.y;
  const anyBubbleDragging = Boolean(collapsedDragPos || draggingBubble);
  const isOverAnyCloseZone = Boolean(
    collapsedDragPos?.overCloseZone || draggingBubble?.overCloseZone
  );

  const currentComposerText = expandedUserId ? inputTextMap[expandedUserId] || '' : '';
  const isTypingText = currentComposerText.trim().length > 0;
  const showFullComposerTools = !isTypingText || composerToolsExpanded;

  return (
    <>
      {/* ===================================================================== */}
      {/* MODE A: AUTHENTIC COLLAPSED FLOATING EDGE-SNAPPED MESSENGER CHAT HEAD */}
      {/* ===================================================================== */}
      {!expandedUserId && primaryCollapsedContact && (
        <div
          onPointerDown={startCollapsedPointerDown}
          onPointerMove={moveCollapsedPointer}
          onPointerUp={endCollapsedPointer}
          onPointerCancel={cancelCollapsedPointer}
          style={{
            transform: `translate3d(${currentCollapsedX}px, ${currentCollapsedY}px, 0) scale(${
              collapsedDragPos?.overCloseZone ? 0.86 : collapsedDragPos ? 1.05 : 1
            })`,
            transition: collapsedDragPos
              ? 'none'
              : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
            width: `${BUBBLE_SIZE_PX}px`,
            height: `${BUBBLE_SIZE_PX}px`,
          }}
          className="fixed top-0 left-0 z-55 touch-none select-none cursor-pointer lg:hidden"
          title={primaryCollapsedContact.name}
        >
          {/* Stacked background Chat Head circles when 2+ conversations are active */}
          {secondaryCollapsedContacts
            .slice()
            .reverse()
            .map((secUser, revIdx) => {
              const stackDepth = secondaryCollapsedContacts.length - revIdx;
              const offsetDir = collapsedAnchor.side === 'right' ? -1 : 1;
              const shiftPx = stackDepth * 4 * offsetDir;
              return (
                <img
                  key={`stack_bg_${secUser.id}`}
                  src={secUser.avatar}
                  alt=""
                  referrerPolicy="no-referrer"
                  draggable={false}
                  style={{
                    transform: `translate3d(${shiftPx}px, -${stackDepth * 1.5}px, 0) scale(${
                      1 - stackDepth * 0.06
                    })`,
                  }}
                  className="absolute inset-0 w-full h-full rounded-full object-cover ring-1.5 ring-white dark:ring-[#18191A] shadow-md pointer-events-none opacity-95"
                />
              );
            })}

          {/* Primary Frontmost Compact Circular Messenger Chat Head (40x40px) */}
          <div className="relative w-full h-full rounded-full bg-[#242526] ring-[1.5px] ring-white/85 dark:ring-white/25 shadow-[0_6px_18px_rgba(0,0,0,0.42),0_2px_5px_rgba(0,0,0,0.25)]">
            <img
              src={primaryCollapsedContact.avatar}
              alt={primaryCollapsedContact.name}
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full rounded-full object-cover pointer-events-none"
            />

            {/* Authentic Messenger Active Green Dot (#31A24C) */}
            {primaryCollapsedContact.isActive && (
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[#31A24C] border-[1.5px] border-white dark:border-[#18191A] rounded-full pointer-events-none" />
            )}

            {/* Authentic Messenger Red Unread Counter Pill (#FA383E) */}
            {totalUnreadAcrossBubbles > 0 && (
              <span
                className={`absolute -top-1 ${
                  collapsedAnchor.side === 'right' ? '-left-1' : '-right-1'
                } min-w-4 h-4 px-1 bg-[#FA383E] text-white text-[10px] font-bold rounded-full flex items-center justify-center border-[1.5px] border-white dark:border-[#18191A] shadow-xs pointer-events-none leading-none`}
              >
                {totalUnreadAcrossBubbles > 99 ? '99+' : totalUnreadAcrossBubbles}
              </span>
            )}
          </div>

          {/* Authentic Messenger Speech-Bubble Preview Popout beside Floating Chat Head */}
          {!collapsedDragPos &&
            (showCollapsedSpeechPreview || (unreadMap[primaryCollapsedUserId] || 0) > 0) &&
            latestIncomingSnippetMap[primaryCollapsedUserId] && (
              <div
                data-no-ui-translate="true"
                className={`absolute top-1/2 -translate-y-1/2 ${
                  collapsedAnchor.side === 'right' ? 'right-[48px]' : 'left-[48px]'
                } w-max max-w-[205px] bg-white dark:bg-[#242526] text-[#050505] dark:text-white px-3 py-1.5 rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.28)] border border-black/5 dark:border-white/10 pointer-events-auto animate-in fade-in zoom-in-95 duration-150`}
              >
                <p className="text-[11px] font-bold text-[#050505] dark:text-white truncate">
                  {primaryCollapsedContact.name}
                </p>
                <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                  {latestIncomingSnippetMap[primaryCollapsedUserId]}
                </p>
                <span
                  className={`absolute top-1/2 -translate-y-1/2 w-2 h-2 rotate-45 bg-white dark:bg-[#242526] ${
                    collapsedAnchor.side === 'right'
                      ? '-right-1 border-r border-t border-black/5 dark:border-white/10'
                      : '-left-1 border-l border-b border-black/5 dark:border-white/10'
                  }`}
                />
              </div>
            )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE B: AUTHENTIC EXPANDED MESSENGER CHAT HEADS OVERLAY + WINDOW      */}
      {/* ===================================================================== */}
      {expandedUserId && (isDashboardOpen || activeExpandedContact) && (
        <>
          {/* Messenger Dark Translucent Backdrop */}
          <div
            onClick={() => {
              setExpandedUserId(null);
              setShowDockCustomizeSheet(false);
              setShowDockEmojiPicker(false);
            }}
            className="fixed inset-0 z-54 bg-black/55 lg:hidden animate-in fade-in duration-150"
          />

          <div className="fixed inset-x-0 top-2 z-55 px-2 sm:px-3 flex flex-col items-center pointer-events-none select-none lg:hidden">
            {/* 1. TOP HORIZONTAL COMPACT MESSENGER CHAT HEADS ROW (38x38px) */}
            <div
              ref={bubblesRowRef}
              className="pointer-events-auto w-full max-w-[420px] flex flex-row items-center justify-end gap-2 px-1 pt-0.5 pb-1.5"
            >
              {/* Far-Left: Compact Messenger Chats / Inbox Dashboard Bubble */}
              <div className="relative flex flex-col items-center shrink-0 mr-auto">
                <button
                  type="button"
                  onPointerDown={(e) => startBubblePointerGesture(DASHBOARD_BUBBLE_ID, e)}
                  onPointerMove={moveBubblePointerGesture}
                  onPointerUp={endBubblePointerGesture}
                  onPointerCancel={cancelBubblePointerGesture}
                  style={
                    draggingBubble?.id === DASHBOARD_BUBBLE_ID
                      ? {
                          transform: `translate3d(${draggingBubble.dx}px, ${draggingBubble.dy}px, 0) scale(${
                            draggingBubble.overCloseZone ? 0.86 : 1.06
                          })`,
                          zIndex: 80,
                        }
                      : undefined
                  }
                  className={`relative w-[38px] h-[38px] rounded-full bg-white dark:bg-[#242526] flex items-center justify-center touch-none cursor-pointer transition-transform active:scale-95 shadow-[0_4px_14px_rgba(0,0,0,0.36)] ${
                    isDashboardOpen
                      ? 'ring-2 ring-white scale-105'
                      : 'opacity-90 hover:opacity-100'
                  }`}
                  title={isBn ? 'ভাসমান মেসেঞ্জার চ্যাট লিস্ট' : 'Chats'}
                >
                  <AuthenticMessengerGlyph className="w-5 h-5" idSuffix="top_dash" />
                  {totalUnreadAcrossBubbles > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-[#FA383E] text-white text-[10px] font-bold rounded-full flex items-center justify-center border-[1.5px] border-white dark:border-[#242526] leading-none">
                      {totalUnreadAcrossBubbles > 99 ? '99+' : totalUnreadAcrossBubbles}
                    </span>
                  )}
                </button>
                {isDashboardOpen && draggingBubble?.id !== DASHBOARD_BUBBLE_ID && (
                  <span className="absolute -bottom-2.5 w-2.5 h-2.5 rotate-45 bg-white dark:bg-[#242526] z-20 pointer-events-none" />
                )}
              </div>

              {/* Horizontal Active User Chat Heads (Compact 38x38px Circles, Drag Down to Close) */}
              {bubbleUserIds.map((targetId) => {
                const contact = allUsers.find((u) => u.id === targetId) || db.getUser(targetId);
                if (!contact) return null;
                const unread = unreadMap[targetId] || 0;
                const isSelected = expandedUserId === targetId;
                const isDraggingThis = draggingBubble?.id === targetId;

                return (
                  <div
                    key={`chat_head_${targetId}`}
                    onPointerDown={(e) => startBubblePointerGesture(targetId, e)}
                    onPointerMove={moveBubblePointerGesture}
                    onPointerUp={endBubblePointerGesture}
                    onPointerCancel={cancelBubblePointerGesture}
                    style={
                      isDraggingThis
                        ? {
                            transform: `translate3d(${draggingBubble.dx}px, ${draggingBubble.dy}px, 0) scale(${
                              draggingBubble.overCloseZone ? 0.85 : 1.07
                            })`,
                            zIndex: 80,
                          }
                        : undefined
                    }
                    className="relative flex flex-col items-center touch-none cursor-pointer shrink-0 animate-in zoom-in-95 fade-in duration-150"
                    title={contact.name}
                  >
                    <div
                      className={`relative w-[38px] h-[38px] rounded-full transition-all shadow-[0_4px_14px_rgba(0,0,0,0.4)] ${
                        isSelected
                          ? 'ring-2 ring-white scale-105 opacity-100'
                          : 'ring-1 ring-white/30 opacity-85 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={contact.avatar}
                        alt={contact.name}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="w-full h-full rounded-full object-cover pointer-events-none select-none"
                      />

                      {contact.isActive && (
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[#31A24C] border-[1.5px] border-white dark:border-[#18191A] rounded-full pointer-events-none" />
                      )}

                      {unread > 0 && !isSelected && (
                        <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-[#FA383E] text-white text-[10px] font-bold rounded-full flex items-center justify-center border-[1.5px] border-white dark:border-[#18191A] pointer-events-none leading-none">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </div>

                    {isSelected && !isDraggingThis && (
                      <span className="absolute -bottom-2.5 w-2.5 h-2.5 rotate-45 bg-white dark:bg-[#242526] z-20 pointer-events-none" />
                    )}
                  </div>
                );
              })}
            </div>

            {/* 2A. FLOATING MESSENGER CHATS DASHBOARD SHEET */}
            {isDashboardOpen && (
              <div
                ref={dockCardRef}
                className="relative pointer-events-auto w-full max-w-[420px] h-[min(540px,calc(100dvh-70px))] bg-white dark:bg-[#242526] rounded-[20px] shadow-[0_16px_48px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-150"
              >
                {/* Clean Authentic Messenger Chats Header */}
                <div className="h-[52px] px-3.5 bg-white dark:bg-[#242526] flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AuthenticMessengerGlyph className="w-6 h-6 shrink-0" idSuffix="dash_hdr" />
                    <span className="font-extrabold text-[18px] tracking-tight text-[#050505] dark:text-white truncate">
                      {isBn ? 'চ্যাটস' : 'Chats'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {supportsCrossAppPip && (
                      <button
                        type="button"
                        onClick={() => void handleToggleFloatOverOtherApps()}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          isOverlayFloating
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#050505] dark:text-white'
                        }`}
                        title={
                          isBn
                            ? 'ইউটিউব ও অন্য অ্যাপের উপরে ভাসমান বাবল'
                            : 'Float over YouTube & other apps'
                        }
                      >
                        <PictureInPicture2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleEnableBackgroundNotifications()}
                      className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        notifPermission === 'granted'
                          ? 'bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#0084FF]'
                          : 'bg-amber-500/20 text-amber-500'
                      }`}
                      title={
                        isBn
                          ? 'নোটিফিকেশন সাউন্ড টেস্ট ও ব্যাকগ্রাউন্ড পুশ'
                          : 'Test Chime & Background Alerts'
                      }
                    >
                      {notifPermission === 'granted' ? (
                        <Volume2 className="w-4 h-4" />
                      ) : (
                        <BellRing className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedUserId(null);
                        onOpenFullMessenger();
                      }}
                      className="w-8 h-8 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#050505] dark:text-white flex items-center justify-center transition-colors cursor-pointer"
                      title={isBn ? 'ফুল মেসেঞ্জার খুলুন' : 'Open Full Messenger'}
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedUserId(null)}
                      className="w-8 h-8 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] text-[#050505] dark:text-white flex items-center justify-center transition-colors cursor-pointer"
                      title={isBn ? 'মিনিমাইজ করুন' : 'Minimize'}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Authentic Messenger Pill Search Bar */}
                <div className="px-3.5 pb-2.5 bg-white dark:bg-[#242526] shrink-0">
                  <div className="flex items-center gap-2 bg-[#F0F2F5] dark:bg-[#3A3B3C] rounded-full px-3.5 py-2">
                    <Search className="w-4 h-4 text-[#65676B] dark:text-[#B0B3B8] shrink-0" />
                    <input
                      type="text"
                      value={dashboardSearchQuery}
                      onChange={(e) => setDashboardSearchQuery(e.target.value)}
                      placeholder={isBn ? 'সার্চ করুন' : 'Search'}
                      className="flex-1 bg-transparent text-[14px] text-[#050505] dark:text-white placeholder-[#65676B] dark:placeholder-[#B0B3B8] outline-hidden min-w-0"
                    />
                    {dashboardSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setDashboardSearchQuery('')}
                        className="text-[#65676B] dark:text-[#B0B3B8] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Authentic Messenger Active Online Strip */}
                {!dashboardSearchQuery.trim() && activeOnlineUsers.length > 0 && (
                  <div className="px-3.5 pb-3 flex items-center gap-3 overflow-x-auto no-scrollbar shrink-0">
                    {activeOnlineUsers.map((person) => (
                      <button
                        key={`dock_online_${person.id}`}
                        type="button"
                        onClick={() => openSenderInFloatingBubble(person.id, true)}
                        className="flex flex-col items-center gap-1 w-13 shrink-0 cursor-pointer"
                      >
                        <div className="relative w-12 h-12 rounded-full">
                          <img
                            src={person.avatar}
                            alt={person.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-full object-cover"
                          />
                          <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-[#31A24C] border-2 border-white dark:border-[#242526] rounded-full" />
                        </div>
                        <span className="text-[11px] text-[#050505] dark:text-[#E4E6EB] truncate w-full text-center">
                          {person.name.split(' ')[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Authentic Messenger Conversations List */}
                <div className="flex-1 overflow-y-auto bg-white dark:bg-[#242526] px-1.5 pb-2">
                  {filteredDashboardItems.conversations.map((conv) => {
                    const isGroup = Boolean(
                      conv.id.startsWith('group_chat_') ||
                        conv.groupName ||
                        conv.participantIds.length > 2
                    );
                    const partnerId = isGroup
                      ? ''
                      : conv.participantIds.find((pid) => pid !== currentUser.id) || '';
                    const partner = partnerId
                      ? allUsers.find((u) => u.id === partnerId) || db.getUser(partnerId)
                      : undefined;

                    if (!isGroup && !partner) return null;

                    const uCount = conv.unreadCount?.[currentUser.id] || 0;
                    const isFromMe = conv.lastMessage?.senderId === currentUser.id;
                    const outgoingStage = db.getConversationOutgoingStatus(
                      conv,
                      currentUser.id,
                      conv.participantIds
                    );
                    const displayName = isGroup
                      ? conv.groupName || (isBn ? 'গ্রুপ চ্যাট' : 'Group Chat')
                      : partner?.name || 'User';
                    const relTime = formatShortRelativeTime(
                      conv.lastMessage?.createdAt || conv.updatedAt,
                      isBn
                    );

                    return (
                      <button
                        key={`float_dash_conv_${conv.id}`}
                        type="button"
                        onClick={() => {
                          if (isGroup) {
                            setExpandedUserId(null);
                            onOpenFullMessenger(conv.id);
                          } else if (partnerId) {
                            openSenderInFloatingBubble(partnerId, true);
                          }
                        }}
                        className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C]/60 active:scale-[0.99] transition-all text-left cursor-pointer"
                      >
                        <div className="relative w-8 h-8 rounded-full shrink-0">
                          {isGroup ? (
                            <MessengerGroupAvatar
                              conv={conv}
                              currentUserId={currentUser.id}
                              allUsers={allUsers}
                              size="sm"
                            />
                          ) : (
                            <>
                              <img
                                src={partner?.avatar}
                                alt={displayName}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover"
                              />
                              {partner?.isActive && (
                                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[#31A24C] border-2 border-white dark:border-[#242526] rounded-full" />
                              )}
                            </>
                          )}
                        </div>

                        {/* Single-Line Profile + Message + Status */}
                        <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-hidden">
                          <span
                            className={`text-[13px] shrink-0 max-w-[38%] truncate ${
                              uCount > 0
                                ? 'font-bold text-[#050505] dark:text-white'
                                : 'font-semibold text-[#050505] dark:text-[#E4E6EB]'
                            }`}
                          >
                            {displayName}
                          </span>
                          {isGroup && conv.activeMeet && (
                            <span className="px-1.5 py-0.5 rounded bg-[#0084FF] text-white text-[9px] font-bold uppercase tracking-wide shrink-0">
                              CALL
                            </span>
                          )}
                          <span className="text-[#65676B] dark:text-[#B0B3B8] text-[11px] shrink-0">
                            ·
                          </span>
                          <div
                            className={`flex-1 min-w-0 truncate text-[12px] ${
                              uCount > 0
                                ? 'font-bold text-[#050505] dark:text-white'
                                : 'text-[#65676B] dark:text-[#B0B3B8]'
                            }`}
                          >
                            <FloatingDashboardConvPreview
                              conv={conv}
                              isFromMe={Boolean(isFromMe)}
                              hidePreview={getMessengerPasscodeConfig(currentUser.id).hidePreviews}
                              isBn={isBn}
                            />
                          </div>
                          {relTime && (
                            <span className="text-[10px] text-[#65676B] dark:text-[#B0B3B8] shrink-0">
                              {relTime}
                            </span>
                          )}
                        </div>

                        <div className="shrink-0 flex items-center">
                          {uCount > 0 ? (
                            <span className="min-w-4 h-4 px-1 rounded-full bg-[#0084FF] text-white text-[10px] font-bold flex items-center justify-center">
                              {uCount}
                            </span>
                          ) : (
                            outgoingStage && (
                              <>
                                {outgoingStage === 'sent' && (
                                  <span className="text-[10px] font-semibold text-[#65676B] dark:text-[#B0B3B8]">
                                    Sent
                                  </span>
                                )}
                                {outgoingStage === 'delivered' && (
                                  <span className="w-4 h-4 rounded-full bg-[#0084FF] flex items-center justify-center">
                                    <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
                                  </span>
                                )}
                                {outgoingStage === 'read' && (
                                  <span className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center">
                                    <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
                                  </span>
                                )}
                              </>
                            )
                          )}
                        </div>
                      </button>
                    );
                  })}

                  {filteredDashboardItems.extraPeople.map((person) => (
                    <button
                      key={`float_dash_person_${person.id}`}
                      type="button"
                      onClick={() => openSenderInFloatingBubble(person.id, true)}
                      className="w-full px-2.5 py-2 rounded-xl flex items-center gap-3 hover:bg-[#F0F2F5] dark:hover:bg-[#3A3B3C]/60 transition-colors text-left cursor-pointer"
                    >
                      <div className="relative w-12 h-12 rounded-full shrink-0">
                        <img
                          src={person.avatar}
                          alt={person.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-full object-cover"
                        />
                        {person.isActive && (
                          <span className="absolute bottom-0 right-0 w-3 h-3 bg-[#31A24C] border-2 border-white dark:border-[#242526] rounded-full" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] font-semibold text-[#050505] dark:text-white truncate">
                          {person.name}
                        </p>
                        <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8]">
                          {isBn ? 'মেসেজ পাঠান' : 'Tap to message'}
                        </p>
                      </div>
                    </button>
                  ))}

                  {filteredDashboardItems.conversations.length === 0 &&
                    filteredDashboardItems.extraPeople.length === 0 && (
                      <div className="py-12 px-4 text-center text-[13px] text-[#65676B] dark:text-[#B0B3B8]">
                        {isBn
                          ? 'কোনো চ্যাট পাওয়া যায়নি। উপরে নাম লিখে সার্চ করুন।'
                          : 'No chats yet. Search a friend above to start messaging.'}
                      </div>
                    )}
                </div>
              </div>
            )}

            {/* 2B. 100% AUTHENTIC FACEBOOK MESSENGER DIRECT CHAT HEAD SHEET */}
            {!isDashboardOpen && activeExpandedContact && expandedUserId && (
              <div
                ref={dockCardRef}
                {...protectedSurfaceProps}
                className="juktora-protected-chat juktora-protected-surface relative pointer-events-auto w-full max-w-[420px] h-[min(540px,calc(100dvh-70px))] bg-white dark:bg-[#242526] rounded-[20px] shadow-[0_16px_48px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-150"
              >
                {isShieldActive && (
                  <div className="absolute inset-0 z-30 bg-[#0b0c0e]/95 backdrop-blur-md flex flex-col items-center justify-center p-4 text-center space-y-2.5">
                    <div className="w-10 h-10 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center">
                      <ShieldAlert className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-extrabold text-white">
                      {isBn ? 'প্রাইভেসি শিল্ড সক্রিয়' : 'Privacy Shield Active'}
                    </p>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {violationReason ||
                        (isBn
                          ? 'গোপনীয়তা রক্ষার্থে চ্যাট সাময়িকভাবে লুকানো হয়েছে।'
                          : 'Chat shielded to prevent screenshot capture.')}
                    </p>
                    <button
                      type="button"
                      onClick={dismissShield}
                      className="px-4 py-1.5 rounded-full bg-[#0084FF] text-white text-xs font-bold cursor-pointer"
                    >
                      {isBn ? 'চ্যাটে ফিরুন' : 'Return to Chat'}
                    </button>
                  </div>
                )}

                {/* Authentic 4-Action Facebook Messenger Header */}
                <div className="h-[54px] px-3 bg-white dark:bg-[#242526] border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDockEmojiPicker(false);
                      setDockCustomizeSection('none');
                      setShowDockCustomizeSheet((prev) => !prev);
                    }}
                    className="flex items-center gap-2.5 min-w-0 py-1 pr-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors text-left cursor-pointer"
                  >
                    <div className="relative shrink-0">
                      <img
                        src={activeExpandedContact.avatar}
                        alt={activeExpandedContact.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover"
                      />
                      {activeExpandedContact.isActive && (
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[#31A24C] border-2 border-white dark:border-[#242526] rounded-full" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-[15px] leading-tight text-[#050505] dark:text-white truncate">
                        {activeExpandedContact.name}
                      </p>
                      <p className="text-[11px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                        {activeExpandedContact.isActive
                          ? isBn
                            ? 'Active now'
                            : 'Active now'
                          : activeExpandedContact.lastActive || 'Messenger'}
                      </p>
                    </div>
                  </button>

                  {/* Iconic 4 Messenger Top-Right Controls: Call, Video, Info, Minimize */}
                  <div className={`flex items-center gap-0.5 shrink-0 ${dockTheme.accentText}`}>
                    <button
                      type="button"
                      onClick={() => {
                        if (onStartCall) {
                          onStartCall(activeExpandedContact, false, undefined, undefined, {
                            callMode: 'messenger_1on1',
                          });
                        } else {
                          setLocalCallTarget({
                            contact: activeExpandedContact,
                            isVideo: false,
                            callMode: 'messenger_1on1',
                          });
                        }
                      }}
                      className="w-9 h-9 hover:bg-black/5 dark:hover:bg-white/10 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                      title={isBn ? 'অডিও কল' : 'Audio call'}
                    >
                      <Phone className="w-[19px] h-[19px] fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onStartCall) {
                          onStartCall(activeExpandedContact, true, undefined, undefined, {
                            callMode: 'messenger_1on1',
                          });
                        } else {
                          setLocalCallTarget({
                            contact: activeExpandedContact,
                            isVideo: true,
                            callMode: 'messenger_1on1',
                          });
                        }
                      }}
                      className="w-9 h-9 hover:bg-black/5 dark:hover:bg-white/10 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                      title={isBn ? 'ভিডিও কল' : 'Video call'}
                    >
                      <Video className="w-[20px] h-[20px] fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDockEmojiPicker(false);
                        setDockCustomizeSection('none');
                        setShowDockCustomizeSheet((prev) => !prev);
                      }}
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        showDockCustomizeSheet
                          ? 'bg-[#0084FF]/15'
                          : 'hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                      title={isBn ? 'চ্যাট সেটিংস ও কাস্টমাইজ' : 'Chat info & customization'}
                    >
                      <Info className="w-[19px] h-[19px]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedUserId(null)}
                      className="w-9 h-9 hover:bg-black/5 dark:hover:bg-white/10 rounded-full text-[#65676B] dark:text-[#B0B3B8] flex items-center justify-center transition-colors cursor-pointer"
                      title={isBn ? 'মিনিমাইজ করে বাবলে রাখুন' : 'Minimize to Chat Head'}
                    >
                      <Minus className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Messenger Chat Info & Customization Sheet */}
                {showDockCustomizeSheet && (
                  <div
                    onClick={() => setShowDockCustomizeSheet(false)}
                    className="absolute inset-x-0 top-[54px] bottom-0 z-35 bg-black/55 p-3 flex flex-col justify-start overflow-y-auto"
                  >
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="bg-white dark:bg-[#242526] border border-black/10 dark:border-white/10 rounded-2xl p-3.5 shadow-2xl space-y-2"
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-black/5 dark:border-white/10">
                        <span className="text-[14px] font-bold text-[#050505] dark:text-white">
                          Chat settings
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowDockCustomizeSheet(false)}
                          className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#65676B] dark:text-[#B0B3B8] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Theme */}
                      <div className="rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C]/60 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            setDockCustomizeSection((prev) =>
                              prev === 'theme' ? 'none' : 'theme'
                            )
                          }
                          className="w-full px-3 py-2.5 flex items-center justify-between text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className={`w-6 h-6 rounded-full ${dockTheme.bg}`} />
                            <div>
                              <p className="text-[13px] font-semibold text-[#050505] dark:text-white">
                                Theme
                              </p>
                              <p className="text-[11px] text-[#65676B] dark:text-[#B0B3B8]">
                                {isBn ? dockTheme.labelBn : dockTheme.labelEn}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#0084FF]">Change</span>
                        </button>
                        {dockCustomizeSection === 'theme' && (
                          <div className="px-3 pb-3 pt-1 flex items-center justify-around">
                            {Object.keys(DOCK_CHAT_THEMES).map((key) => (
                              <button
                                key={key}
                                type="button"
                                onClick={() => {
                                  if (activeExpandedConv) {
                                    db.setConversationTheme(activeExpandedConv.id, key);
                                  }
                                  setShowDockCustomizeSheet(false);
                                }}
                                className={`w-8 h-8 rounded-full cursor-pointer transition-transform ${
                                  DOCK_CHAT_THEMES[key].bg
                                } ${
                                  dockThemeKey === key
                                    ? 'ring-2 ring-[#050505] dark:ring-white scale-110'
                                    : 'hover:scale-105'
                                }`}
                                title={DOCK_CHAT_THEMES[key].labelEn}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Quick Reaction */}
                      <div className="rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C]/60 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            setDockCustomizeSection((prev) =>
                              prev === 'quick_reaction' ? 'none' : 'quick_reaction'
                            )
                          }
                          className="w-full px-3 py-2.5 flex items-center justify-between text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="w-6 h-6 flex items-center justify-center text-lg leading-none">
                              {dockQuickEmoji === '👍' ? (
                                <ThumbsUp className="w-4 h-4 fill-[#0084FF] stroke-none" />
                              ) : (
                                dockQuickEmoji
                              )}
                            </span>
                            <div>
                              <p className="text-[13px] font-semibold text-[#050505] dark:text-white">
                                Quick reaction
                              </p>
                              <p className="text-[11px] text-[#65676B] dark:text-[#B0B3B8]">
                                {isBn ? 'যেকোনো ইমোজি সেট করুন' : 'Choose any emoji'}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#0084FF]">Change</span>
                        </button>
                        {dockCustomizeSection === 'quick_reaction' && (
                          <div className="px-2.5 pb-2.5 pt-1">
                            <QuickReactionEmojiPicker
                              compact
                              currentEmoji={dockQuickEmoji}
                              isBn={isBn}
                              onSelectEmoji={(em) => {
                                if (activeExpandedConv) {
                                  db.setConversationQuickEmoji(activeExpandedConv.id, em);
                                }
                                setShowDockCustomizeSheet(false);
                              }}
                            />
                          </div>
                        )}
                      </div>

                      {/* Read Receipts Toggle */}
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !readReceiptsEnabled;
                          setReadReceiptsEnabled(nextVal);
                          db.setReadReceiptsEnabled(nextVal, activeExpandedConv?.id);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C]/60 flex items-center justify-between text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <CheckCheck className="w-5 h-5 text-[#0084FF]" />
                          <div>
                            <p className="text-[13px] font-semibold text-[#050505] dark:text-white">
                              Read receipts
                            </p>
                            <p className="text-[11px] text-[#65676B] dark:text-[#B0B3B8]">
                              {readReceiptsEnabled ? 'On' : 'Off'}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            readReceiptsEnabled ? 'text-emerald-500' : 'text-slate-400'
                          }`}
                        >
                          {readReceiptsEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      {/* Float Over YouTube & Other Apps */}
                      {supportsCrossAppPip && (
                        <button
                          type="button"
                          onClick={() => {
                            void handleToggleFloatOverOtherApps(activeExpandedContact);
                            setShowDockCustomizeSheet(false);
                          }}
                          className="w-full px-3 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C]/60 flex items-center justify-between text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <PictureInPicture2 className="w-5 h-5 text-[#0084FF]" />
                            <div>
                              <p className="text-[13px] font-semibold text-[#050505] dark:text-white">
                                {isBn
                                  ? 'অন্য অ্যাপের উপরে বাবল'
                                  : 'Float over other apps'}
                              </p>
                              <p className="text-[11px] text-[#65676B] dark:text-[#B0B3B8]">
                                {isOverlayFloating ? 'Active' : 'Tap to float over YouTube & apps'}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#0084FF]">
                            {isOverlayFloating ? 'Stop' : 'Start'}
                          </span>
                        </button>
                      )}

                      {/* Open in Full Messenger */}
                      <button
                        type="button"
                        onClick={() => {
                          setShowDockCustomizeSheet(false);
                          setExpandedUserId(null);
                          onOpenFullMessenger(activeExpandedContact.id);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#3A3B3C]/60 flex items-center justify-between text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <Maximize2 className="w-4 h-4 text-[#0084FF]" />
                          <span className="text-[13px] font-semibold text-[#050505] dark:text-white">
                            {isBn ? 'ফুল মেসেঞ্জারে খুলুন' : 'Open in Messenger'}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#65676B]" />
                      </button>
                    </div>
                  </div>
                )}

                {dockErrorMsg && (
                  <div className="px-3 py-1.5 bg-rose-950/90 border-b border-rose-800 text-[11px] text-rose-200 flex items-start gap-1.5 shrink-0">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    <span>{dockErrorMsg}</span>
                  </div>
                )}

                {/* Authentic Messenger Messages Thread (Recent-First + 0ms Bottom Snap) */}
                <div
                  ref={dockThreadScrollRef}
                  className="flex-1 px-3 py-3 overflow-y-auto bg-white dark:bg-[#18191A]"
                >
                  {hasOlderDockMsgs ? (
                    <div className="flex justify-center pt-1 pb-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!expandedUserId) return;
                          const el = dockThreadScrollRef.current;
                          if (el) {
                            dockPrevPrependRef.current = {
                              userId: expandedUserId,
                              prevScrollHeight: el.scrollHeight,
                              prevScrollTop: el.scrollTop,
                            };
                          }
                          setDockVisibleCountMap((prev) => ({
                            ...prev,
                            [expandedUserId]:
                              (prev[expandedUserId] || DOCK_RECENT_PAGE_SIZE) +
                              DOCK_RECENT_PAGE_SIZE,
                          }));
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-[12px] font-semibold text-[#0084FF] transition-colors cursor-pointer"
                      >
                        {isBn
                          ? `পূর্ববর্তী মেসেজ লোড করুন (${hiddenOlderDockCount})`
                          : `Load older messages (${hiddenOlderDockCount})`}
                      </button>
                    </div>
                  ) : (
                    /* Messenger Profile Intro Card at Top of Thread (shown when at earliest history) */
                    <div className="text-center pt-2 pb-4">
                      <img
                        src={activeExpandedContact.avatar}
                        alt={activeExpandedContact.name}
                        referrerPolicy="no-referrer"
                        className="w-15 h-15 rounded-full mx-auto mb-2 object-cover shadow-xs"
                      />
                      <p className="font-bold text-[16px] text-[#050505] dark:text-white">
                        {activeExpandedContact.name}
                      </p>
                      <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] mt-0.5">
                        {isBn
                          ? 'Juktora · মেসেঞ্জারে আপনারা যুক্ত আছেন'
                          : "Juktora · You're connected on Messenger"}
                      </p>
                    </div>
                  )}

                  {activeMsgs.map((m, idx) => {
                    const prevMsg = idx > 0 ? activeMsgs[idx - 1] : undefined;
                    const nextMsg = idx < activeMsgs.length - 1 ? activeMsgs[idx + 1] : undefined;
                    const prevSameSender = Boolean(prevMsg && prevMsg.senderId === m.senderId);
                    const nextSameSender = Boolean(nextMsg && nextMsg.senderId === m.senderId);

                    return (
                      <DockChatMessageRow
                        key={m.id}
                        message={m}
                        isMe={m.senderId === currentUser.id}
                        prevSameSender={prevSameSender}
                        nextSameSender={nextSameSender}
                        isLastOutgoing={m.id === lastOutgoingMsgId}
                        deliveryStage={
                          m.senderId === currentUser.id
                            ? db.getMessageDeliveryStage(
                                m,
                                activeExpandedConv?.participantIds || [
                                  currentUser.id,
                                  activeExpandedContact.id,
                                ]
                              )
                            : undefined
                        }
                        bubbleClass={dockTheme.bubble}
                        contactAvatar={activeExpandedContact.avatar}
                        isBn={isBn}
                      />
                    );
                  })}
                  <div
                    ref={(el) => {
                      if (expandedUserId) messagesEndRefs.current[expandedUserId] = el;
                    }}
                  />
                </div>

                {/* Authentic Messenger Bottom Composer Bar */}
                <div className="relative px-2 py-2 border-t border-black/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#242526] flex items-center gap-1 shrink-0">
                  {!isExpandedContactFriend && activeExpandedContact ? (
                    <div className="flex-1 flex items-center justify-between gap-1.5 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-200">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="truncate">
                          {isBn
                            ? `${activeExpandedContact.name}-এর সাথে ফ্রেন্ড না হয়ে মেসেজ করা যাবে না।`
                            : `Must be friends with ${activeExpandedContact.name} to message.`}
                        </span>
                      </div>
                      {currentUser.pendingOutgoingRequestIds?.includes(activeExpandedContact.id) ? (
                        <span className="px-2 py-0.5 rounded-lg bg-black/20 dark:bg-white/10 text-[10px] font-bold text-slate-300 shrink-0">
                          {isBn ? 'রিকোয়েস্ট পাঠানো হয়েছে' : 'Sent'}
                        </span>
                      ) : currentUser.pendingIncomingRequestIds?.includes(activeExpandedContact.id) ? (
                        <button
                          type="button"
                          onClick={() => {
                            db.acceptFriendRequest(activeExpandedContact.id);
                            refreshMessages();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#0084FF] text-white text-[10px] font-bold cursor-pointer shrink-0"
                        >
                          {isBn ? 'অ্যাকসেপ্ট' : 'Accept'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            db.sendFriendRequest(activeExpandedContact.id);
                            refreshMessages();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#0084FF] text-white text-[10px] font-bold cursor-pointer shrink-0"
                        >
                          {isBn ? 'ফ্রেন্ড রিকোয়েস্ট' : 'Add Friend'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                  <input
                    ref={dockMediaInputRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    onChange={handleDockMediaUpload}
                    className="hidden"
                  />

                  {isRecordingDockVoice ? (
                    <div className="flex-1 flex items-center justify-between bg-[#0084FF]/10 border border-[#0084FF]/40 rounded-full px-3.5 py-1.5">
                      <span className="text-xs font-mono font-bold text-[#0084FF]">
                        ● 0:{dockRecordingSec < 10 ? '0' : ''}
                        {dockRecordingSec}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsRecordingDockVoice(false)}
                          className="text-xs font-semibold text-[#65676B] dark:text-[#B0B3B8] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const fmt = `0:${dockRecordingSec < 10 ? '0' : ''}${dockRecordingSec}`;
                            setIsRecordingDockVoice(false);
                            db.sendMessage(
                              currentUser.id,
                              expandedUserId,
                              '',
                              undefined,
                              'mock_voice_url',
                              fmt || '0:04'
                            );
                          }}
                          className="px-3 py-1 rounded-full bg-[#0084FF] text-white text-xs font-bold cursor-pointer"
                        >
                          Send
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Authentic Messenger Collapsible Left Media Bar (Collapses into `>` when typing!) */}
                      {showFullComposerTools ? (
                        <div className={`flex items-center gap-0.5 shrink-0 ${dockTheme.accentText}`}>
                          <button
                            type="button"
                            disabled={isUploadingDockMedia}
                            onClick={() => setIsDirectCameraOpen(true)}
                            className="w-8 h-8 hover:bg-black/5 dark:hover:bg-white/10 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                            title={isBn ? 'ক্যামেরা' : 'Camera'}
                          >
                            <Camera className="w-[19px] h-[19px]" />
                          </button>

                          <button
                            type="button"
                            disabled={isUploadingDockMedia}
                            onClick={() => {
                              suspendAntiCaptureTemporarily(15000);
                              dockMediaInputRef.current?.click();
                            }}
                            className="w-8 h-8 hover:bg-black/5 dark:hover:bg-white/10 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                            title={isBn ? 'ছবি ও ভিডিও' : 'Photo & Video'}
                          >
                            <ImageIcon className="w-[19px] h-[19px]" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setIsRecordingDockVoice(true)}
                            className="w-8 h-8 hover:bg-black/5 dark:hover:bg-white/10 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                            title={isBn ? 'ভয়েস মেসেজ' : 'Voice'}
                          >
                            <Mic className="w-[19px] h-[19px]" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setIsZipPinOpen(true)}
                            className="w-8 h-8 hover:bg-black/5 dark:hover:bg-white/10 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                            title={isBn ? 'পিন ফাইল (.ZIP)' : 'Pin .ZIP'}
                          >
                            <Pin className="w-[18px] h-[18px]" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              void shareMessengerLiveLocation({
                                senderId: currentUser.id,
                                recipientOrConvId: expandedUserId,
                                durationMinutes: 60,
                                isBn,
                                onError: (msg: string) => {
                                  setDockErrorMsg(msg);
                                  window.setTimeout(() => {
                                    setDockErrorMsg((prev) => (prev === msg ? null : prev));
                                  }, 3200);
                                },
                              });
                            }}
                            className="w-8 h-8 hover:bg-black/5 dark:hover:bg-white/10 rounded-full flex items-center justify-center transition-colors cursor-pointer text-emerald-500"
                            title={isBn ? 'লাইভ লোকেশন পাঠান' : 'Send Live Location'}
                          >
                            <MapPin className="w-[18px] h-[18px]" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setComposerToolsExpanded(true)}
                          className={`w-8 h-8 hover:bg-black/5 dark:hover:bg-white/10 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${dockTheme.accentText}`}
                          title={isBn ? 'আরও অপশন' : 'More options'}
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      )}

                      {/* Authentic Messenger Rounded "Aa" Pill Input with Inline Emoji Button */}
                      <div className="flex-1 flex items-center bg-[#F0F2F5] dark:bg-[#3A3B3C] rounded-full pl-3.5 pr-2 py-1.5 min-w-0">
                        <input
                          ref={dockTextInputRef}
                          type="text"
                          placeholder="Aa"
                          value={currentComposerText}
                          onFocus={() => {
                            if (isTypingText) setComposerToolsExpanded(false);
                          }}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val.trim().length > 0 && composerToolsExpanded) {
                              setComposerToolsExpanded(false);
                            }
                            setInputTextMap({ ...inputTextMap, [expandedUserId]: val });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSendMessage(expandedUserId);
                          }}
                          className="flex-1 bg-transparent text-[14px] text-[#050505] dark:text-white placeholder-[#65676B] dark:placeholder-[#B0B3B8] outline-hidden min-w-0"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setShowDockCustomizeSheet(false);
                            setShowDockEmojiPicker((prev) => !prev);
                          }}
                          className={`p-0.5 rounded-full cursor-pointer shrink-0 ${dockTheme.accentText}`}
                          title={isBn ? 'ইমোজি' : 'Emoji'}
                        >
                          <Smile className="w-[19px] h-[19px]" />
                        </button>
                      </div>

                      {showDockEmojiPicker && (
                        <div className="absolute bottom-13 right-2 z-40 w-56 bg-white dark:bg-[#242526] border border-black/10 dark:border-white/10 rounded-2xl shadow-2xl p-2">
                          <div className="grid grid-cols-8 gap-1">
                            {DOCK_COMPOSER_EMOJIS.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => {
                                  setInputTextMap((prev) => ({
                                    ...prev,
                                    [expandedUserId]: (prev[expandedUserId] || '') + em,
                                  }));
                                  dockTextInputRef.current?.focus();
                                }}
                                className="h-7 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-base flex items-center justify-center cursor-pointer"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Rightmost Morphing Send / Custom Quick-Reaction Button */}
                      {isTypingText ? (
                        <button
                          type="button"
                          onClick={() => handleSendMessage(expandedUserId)}
                          className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer shrink-0 ${dockTheme.accentText}`}
                          title={isBn ? 'পাঠান' : 'Send'}
                        >
                          <PremiumSendIcon className="w-5 h-5 translate-x-[0.5px]" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSendQuickEmoji(expandedUserId, dockQuickEmoji)}
                          className={`w-9 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center transition-transform active:scale-125 cursor-pointer shrink-0 ${dockTheme.accentText}`}
                          title={isBn ? `${dockQuickEmoji} পাঠান` : `Send ${dockQuickEmoji}`}
                        >
                          {dockQuickEmoji === '👍' ? (
                            <ThumbsUp className="w-5 h-5 fill-current stroke-none" />
                          ) : (
                            <span className="text-xl leading-none">{dockQuickEmoji}</span>
                          )}
                        </button>
                      )}
                    </>
                  )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* AUTHENTIC MESSENGER BOTTOM VIGNETTE + MAGNETIC CIRCULAR `×` TARGET    */}
      {/* ===================================================================== */}
      {anyBubbleDragging && (
        <div className="fixed inset-x-0 bottom-0 h-44 z-75 bg-gradient-to-t from-black/75 via-black/35 to-transparent flex flex-col items-center justify-end pb-9 pointer-events-none lg:hidden animate-in fade-in duration-150">
          <div
            className={`w-15 h-15 rounded-full flex items-center justify-center border-2 transition-all duration-150 ${
              isOverAnyCloseZone
                ? 'bg-[#FA383E] border-white text-white scale-115 shadow-[0_0_28px_rgba(250,56,62,0.65)]'
                : 'bg-black/45 border-white/85 text-white scale-100 backdrop-blur-xs'
            }`}
          >
            <X className="w-7 h-7 stroke-[2.2]" />
          </div>
        </div>
      )}

      {localCallTarget && (
        <CallModal
          currentUser={currentUser}
          contact={localCallTarget.contact}
          isVideo={localCallTarget.isVideo}
          callMode={localCallTarget.callMode || 'messenger_1on1'}
          allUsers={allUsers}
          onClose={() => setLocalCallTarget(null)}
        />
      )}

      <DirectCameraModal
        isOpen={isDirectCameraOpen}
        onClose={() => setIsDirectCameraOpen(false)}
        onCaptureSend={handleDockCameraCaptureSend}
        recipientName={activeExpandedContact?.name}
        isBn={isBn}
      />

      <ZipPinModal
        isOpen={isZipPinOpen}
        onClose={() => setIsZipPinOpen(false)}
        contextLabel="chat"
        isBn={isBn}
        onAttach={handleAttachDockZip}
      />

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
    </>
  );
};
