import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  PhoneOff,
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  Volume2,
  VolumeX,
  Minimize2,
  Maximize2,
  Lock,
  Unlock,
  PhoneCall,
  Gauge,
  UserPlus,
  Users,
  MonitorUp,
  MonitorOff,
  Search,
  X,
  Check,
  Hand,
  Smile,
  MessageSquare,
  Copy,
  Pin,
  Send,
  SwitchCamera,
  Sparkles,
  LayoutGrid,
  Link2,
  UserMinus,
  FileText,
  Shield,
  Bell,
} from 'lucide-react';
import { CallMode, User } from '../types';
import { db, ASSETS } from '../services/db';

export type VideoEffectMode = 'none' | 'blur' | 'warm' | 'cool' | 'vivid';

export interface CallRoomPeerSummary {
  id: string;
  name: string;
  avatar?: string;
}

export interface MeetChatItem {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  text: string;
  createdAt: string;
}

export interface CallSignalIncoming {
  id: string;
  callId: string;
  fromUserId: string;
  fromName: string;
  fromAvatar?: string;
  toUserId: string;
  callType: 'audio' | 'video';
  callMode?: CallMode;
  signalType:
    | 'offer'
    | 'answer'
    | 'renegotiate-offer'
    | 'renegotiate-answer'
    | 'ice'
    | 'hangup'
    | 'busy'
    | 'mode'
    | 'meet-event';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  lowDataMode?: boolean;
  cameraOn?: boolean;
  screenShareOn?: boolean;
  isMeshJoin?: boolean;
  groupTitle?: string;
  groupConvId?: string;
  meetCode?: string;
  handRaised?: boolean;
  reactionEmoji?: string;
  captionText?: string;
  forceMute?: boolean;
  kickUserId?: string;
  meetingLocked?: boolean;
  lowerAllHands?: boolean;
  meetNoteText?: string;
  meetChatMsg?: MeetChatItem;
  roomPeers?: CallRoomPeerSummary[];
  createdAt: number;
}

export function generateGoogleMeetCode(seed?: string): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz';
  if (seed) {
    const cleaned = seed.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleaned.length >= 10) {
      return `${cleaned.slice(0, 3)}-${cleaned.slice(3, 7)}-${cleaned.slice(7, 10)}`;
    }
  }
  const pick = (len: number) => {
    let out = '';
    for (let i = 0; i < len; i += 1) {
      out += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return out;
  };
  return `${pick(3)}-${pick(4)}-${pick(3)}`;
}

interface CallModalProps {
  currentUser: User;
  contact: User;
  isVideo: boolean;
  callMode?: CallMode;
  allUsers?: User[];
  initialParticipants?: User[];
  groupTitle?: string;
  groupConvId?: string;
  presetCallId?: string;
  presetMeetCode?: string;
  joinExistingMeet?: boolean;
  incomingSignal?: CallSignalIncoming | null;
  autoAccept?: boolean;
  onClose: () => void;
}

interface PeerSession {
  peerId: string;
  user: User;
  pc: RTCPeerConnection;
  videoSender: RTCRtpSender | null;
  audioStream: MediaStream;
  videoStream: MediaStream;
  pendingIce: RTCIceCandidateInit[];
  status: 'ringing' | 'connected' | 'left';
  cameraOn: boolean;
  screenShareOn: boolean;
  handRaised: boolean;
  hasVideoFrames: boolean;
}

interface PeerRenderState {
  peerId: string;
  user: User;
  status: 'ringing' | 'connected' | 'left';
  cameraOn: boolean;
  screenShareOn: boolean;
  handRaised: boolean;
  hasVideoFrames: boolean;
  audioStream: MediaStream;
  videoStream: MediaStream;
}

interface FloatingMeetReaction {
  id: string;
  emoji: string;
  senderName: string;
  leftPct: number;
}

const MEET_REACTION_EMOJIS = ['💖', '👍', '🎉', '👏', '😂', '😮', '🔥', '🙌'];

const VIDEO_EFFECTS: { id: VideoEffectMode; label: string; filterClass: string; badge: string }[] = [
  { id: 'none', label: 'Original', filterClass: '', badge: 'Normal' },
  { id: 'blur', label: 'Soft Focus', filterClass: 'brightness-105 contrast-105 saturate-110', badge: 'Glow' },
  { id: 'warm', label: 'Warm Studio', filterClass: 'sepia-[0.18] saturate-125 brightness-105', badge: 'Warm' },
  { id: 'cool', label: 'Cool Blue', filterClass: 'hue-rotate-[12deg] saturate-115 contrast-105', badge: 'Cool' },
  { id: 'vivid', label: 'Vivid HD', filterClass: 'contrast-115 saturate-135 brightness-105', badge: 'Vivid' },
];

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 4,
};

function tuneOpusLowBandwidthSdp(sdp?: string, ultraLowData = true): string | undefined {
  if (!sdp) return sdp;
  const targetAvgBitrate = ultraLowData ? 16000 : 28000;
  return sdp
    .split('\r\n')
    .map((line) => {
      if (line.startsWith('a=fmtp:') && line.includes('minptime=')) {
        const extras = `useinbandfec=1;usedtx=1;cbr=0;maxaveragebitrate=${targetAvgBitrate};maxplaybackrate=16000;stereo=0`;
        if (!line.includes('maxaveragebitrate=')) {
          return `${line};${extras}`;
        }
      }
      return line;
    })
    .join('\r\n');
}

function formatUnlimitedCallDuration(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const PeerMediaTile: React.FC<{
  peer: PeerRenderState;
  isSpeakerOn: boolean;
  featured?: boolean;
  isPinned?: boolean;
  onTogglePin?: () => void;
}> = ({ peer, isSpeakerOn, featured = false, isPinned = false, onTogglePin }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const showLiveVideo =
    peer.status === 'connected' &&
    (peer.screenShareOn || peer.cameraOn) &&
    peer.videoStream.getVideoTracks().length > 0;

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (audioEl.srcObject !== peer.audioStream) {
      audioEl.srcObject = peer.audioStream;
    }
    audioEl.muted = !isSpeakerOn;
    void audioEl.play().catch(() => {});
  }, [peer.audioStream, isSpeakerOn, peer.status]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (showLiveVideo) {
      if (videoEl.srcObject !== peer.videoStream) {
        videoEl.srcObject = peer.videoStream;
      }
      void videoEl.play().catch(() => {});
    }
  }, [peer.videoStream, showLiveVideo, peer.screenShareOn, peer.cameraOn]);

  return (
    <div
      className={`group relative rounded-2xl overflow-hidden bg-[#202124] border transition-colors flex items-center justify-center ${
        peer.handRaised
          ? 'border-amber-400/80 ring-2 ring-amber-400/30'
          : isPinned
          ? 'border-[#8AB4F8]/70'
          : 'border-white/10'
      } ${featured ? 'w-full h-full min-h-[240px]' : 'w-full h-full min-h-[160px]'}`}
    >
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      {/* Top-Left Raised Hand Badge (Google Meet Style) */}
      {peer.handRaised && (
        <div className="absolute top-2.5 left-2.5 z-15 px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1 shadow-lg">
          <Hand className="w-3.5 h-3.5 fill-slate-950" />
          <span>Hand raised</span>
        </div>
      )}

      {/* Top-Right Pin / Unpin to Stage Button */}
      {onTogglePin && (
        <button
          type="button"
          onClick={onTogglePin}
          className={`absolute top-2.5 right-2.5 z-15 p-1.5 rounded-full backdrop-blur-md transition-opacity cursor-pointer ${
            isPinned
              ? 'bg-[#8AB4F8] text-slate-950 opacity-100'
              : 'bg-black/55 text-white opacity-0 group-hover:opacity-100 hover:bg-black/80'
          }`}
          title={isPinned ? 'Unpin from stage' : 'Pin to main stage'}
        >
          <Pin className="w-3.5 h-3.5" />
        </button>
      )}

      {showLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full ${
            peer.screenShareOn ? 'object-contain bg-black' : 'object-cover'
          }`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center p-4 text-center">
          <div className="relative mb-2.5">
            {peer.status === 'ringing' && (
              <span className="absolute -inset-2 rounded-full bg-[#1877F2]/25 animate-ping" />
            )}
            <img
              src={peer.user.avatar}
              alt={peer.user.name}
              referrerPolicy="no-referrer"
              className="relative w-18 h-18 sm:w-22 sm:h-22 rounded-full object-cover ring-3 ring-white/15 shadow-xl"
            />
          </div>
          <p className="text-sm sm:text-base font-bold text-white truncate max-w-[180px]">
            {peer.user.name}
          </p>
          <p className="text-[11px] font-medium text-emerald-400 mt-0.5">
            {peer.status === 'ringing' ? 'Ringing…' : 'Connected'}
          </p>
        </div>
      )}

      {/* Bottom Name & Mode Pill */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-[11px] font-semibold text-white truncate max-w-[78%]">
          {peer.user.name}
          {peer.screenShareOn ? ' · Presenting' : ''}
        </span>
        {peer.status === 'ringing' && (
          <span className="px-2 py-0.5 rounded-full bg-amber-500/25 border border-amber-400/40 text-[10px] font-bold text-amber-200">
            Calling…
          </span>
        )}
      </div>
    </div>
  );
};

export const CallModal: React.FC<CallModalProps> = ({
  currentUser,
  contact,
  isVideo,
  callMode: explicitCallMode,
  allUsers,
  initialParticipants,
  groupTitle,
  groupConvId,
  presetCallId,
  presetMeetCode,
  joinExistingMeet = false,
  incomingSignal = null,
  autoAccept = false,
  onClose,
}) => {
  const isBn = db.getLanguage() === 'bn';
  const isIncomingInitial = Boolean(incomingSignal);

  const [callState, setCallState] = useState<'incoming' | 'ringing' | 'connected' | 'ended'>(
    isIncomingInitial ? 'incoming' : joinExistingMeet ? 'connected' : 'ringing'
  );
  const callStateRef = useRef<'incoming' | 'ringing' | 'connected' | 'ended'>(
    isIncomingInitial ? 'incoming' : joinExistingMeet ? 'connected' : 'ringing'
  );
  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  const [seconds, setSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  // Personal camera starts OFF until call is connected, then auto-starts if isVideo (or user toggles anytime)
  const [isVideoOn, setIsVideoOn] = useState(false);
  const isVideoOnRef = useRef(false);
  useEffect(() => {
    isVideoOnRef.current = isVideoOn;
  }, [isVideoOn]);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [videoEffect, setVideoEffect] = useState<VideoEffectMode>('none');
  const [showEffectsBar, setShowEffectsBar] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'auto' | 'grid'>('auto');
  const [swapLocalRemote, setSwapLocalRemote] = useState(false);

  // Real Screen Share supported in BOTH Audio Calls and Video Calls!
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const isScreenSharingRef = useRef(false);
  useEffect(() => {
    isScreenSharingRef.current = isScreenSharing;
  }, [isScreenSharing]);

  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [isMinimized, setIsMinimized] = useState(false);
  const [inviteSearch, setInviteSearch] = useState('');
  const [lowDataMode, setLowDataMode] = useState<boolean>(
    incomingSignal?.lowDataMode !== undefined ? Boolean(incomingSignal.lowDataMode) : true
  );
  const lowDataModeRef = useRef<boolean>(lowDataMode);
  useEffect(() => {
    lowDataModeRef.current = lowDataMode;
  }, [lowDataMode]);

  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [peerList, setPeerList] = useState<PeerRenderState[]>([]);
  const [meetingTitle, setMeetingTitle] = useState<string | undefined>(
    groupTitle || incomingSignal?.groupTitle
  );
  const [resolvedGroupConvId, setResolvedGroupConvId] = useState<string | undefined>(
    groupConvId || incomingSignal?.groupConvId
  );

  // Call & Meeting Interactive States
  const callIdRef = useRef<string>(
    incomingSignal?.callId ||
      presetCallId ||
      `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  );
  const [meetCode, setMeetCode] = useState<string>(() =>
    incomingSignal?.meetCode || presetMeetCode || generateGoogleMeetCode()
  );
  const meetCodeRef = useRef<string>(meetCode);
  useEffect(() => {
    meetCodeRef.current = meetCode;
  }, [meetCode]);

  const [codeCopied, setCodeCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [isMeetingLocked, setIsMeetingLocked] = useState(false);
  const [meetNotes, setMeetNotes] = useState('');
  const [myHandRaised, setMyHandRaised] = useState(false);
  const myHandRaisedRef = useRef(false);
  useEffect(() => {
    myHandRaisedRef.current = myHandRaised;
  }, [myHandRaised]);

  const [showReactionsBar, setShowReactionsBar] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<FloatingMeetReaction[]>([]);
  const [sideDrawer, setSideDrawer] = useState<'none' | 'people' | 'chat' | 'notes'>('none');
  const sideDrawerRef = useRef<'none' | 'people' | 'chat' | 'notes'>('none');
  useEffect(() => {
    sideDrawerRef.current = sideDrawer;
  }, [sideDrawer]);

  const [meetChatMessages, setMeetChatMessages] = useState<MeetChatItem[]>([]);
  const [unreadMeetChatCount, setUnreadMeetChatCount] = useState(0);
  const [meetChatInput, setMeetChatInput] = useState('');
  const meetChatEndRef = useRef<HTMLDivElement>(null);

  const [pinnedPeerId, setPinnedPeerId] = useState<string | null>(null);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [liveCaptionLine, setLiveCaptionLine] = useState<{
    speaker: string;
    text: string;
  } | null>(null);
  const speechRecRef = useRef<any>(null);
  const autoCameraStartedRef = useRef(false);

  const peersRef = useRef<Map<string, PeerSession>>(new Map());
  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const processedSignalIdsRef = useRef<Set<string>>(
    new Set(incomingSignal?.id ? [incomingSignal.id] : [])
  );
  const lastPollTsRef = useRef<number>(
    incomingSignal?.createdAt ? Math.max(0, incomingSignal.createdAt - 5000) : Date.now() - 3000
  );
  const callHistoryRecordedRef = useRef<boolean>(false);
  const secondsRef = useRef<number>(0);
  const autoAcceptedRef = useRef<boolean>(false);

  const localPreviewVideoRef = useRef<HTMLVideoElement>(null);
  const localScreenPreviewRef = useRef<HTMLVideoElement>(null);
  const ringtoneTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);

  useEffect(() => {
    if (sideDrawer === 'chat') {
      setUnreadMeetChatCount(0);
      meetChatEndRef.current?.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
    }
  }, [sideDrawer, meetChatMessages.length]);

  const knownUsers = useMemo<User[]>(() => {
    return allUsers && allUsers.length > 0 ? allUsers : db.getAllUsers();
  }, [allUsers]);

  const resolvePeerUser = useCallback(
    (peerId: string, fallbackName?: string, fallbackAvatar?: string): User => {
      if (peerId === contact.id) return contact;
      const found = knownUsers.find((u) => u.id === peerId) || db.getUser(peerId);
      if (found) return found;
      return {
        id: peerId,
        name: fallbackName || 'Member',
        username: peerId,
        avatar: fallbackAvatar || '/pwa-192x192.png',
        coverPhoto: ASSETS.heroCover,
        bio: '',
        location: '',
        joinedDate: 'Member',
        lastActive: 'Active now',
        friendIds: [],
        pendingIncomingRequestIds: [],
        pendingOutgoingRequestIds: [],
        isActive: true,
      };
    },
    [contact, knownUsers]
  );

  const syncPeersState = useCallback(() => {
    const arr: PeerRenderState[] = [];
    peersRef.current.forEach((session) => {
      if (session.status !== 'left') {
        arr.push({
          peerId: session.peerId,
          user: session.user,
          status: session.status,
          cameraOn: session.cameraOn,
          screenShareOn: session.screenShareOn,
          handRaised: session.handRaised,
          hasVideoFrames: session.hasVideoFrames,
          audioStream: session.audioStream,
          videoStream: session.videoStream,
        });
      }
    });
    setPeerList(arr);
  }, []);

  const flashNotice = useCallback((msg: string) => {
    setMediaNotice(msg);
    window.setTimeout(() => {
      setMediaNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const spawnFloatingReaction = useCallback((emoji: string, senderName: string) => {
    const id = `react_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const leftPct = 16 + Math.floor(Math.random() * 68);
    setFloatingReactions((prev) => [...prev.slice(-14), { id, emoji, senderName, leftPct }]);
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2800);
  }, []);

  const stopRingtone = useCallback(() => {
    if (ringtoneTimerRef.current) {
      window.clearInterval(ringtoneTimerRef.current);
      ringtoneTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const startRingtone = useCallback(
    (incoming: boolean) => {
      stopRingtone();
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx: AudioContext = new AudioCtx();
        audioCtxRef.current = ctx;

        const playPulse = () => {
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          const now = ctx.currentTime;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();

          osc1.type = 'sine';
          osc2.type = 'sine';
          osc1.frequency.setValueAtTime(incoming ? 523.25 : 440, now);
          osc2.frequency.setValueAtTime(incoming ? 659.25 : 480, now);

          gain.gain.setValueAtTime(0.001, now);
          gain.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + (incoming ? 0.65 : 0.85));

          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(ctx.destination);

          osc1.start(now);
          osc2.start(now);
          osc1.stop(now + 0.9);
          osc2.stop(now + 0.9);
        };

        playPulse();
        ringtoneTimerRef.current = window.setInterval(playPulse, incoming ? 1600 : 2500);
      } catch {
        // Ignore autoplay restrictions
      }
    },
    [stopRingtone]
  );

  const buildCurrentRoomPeers = useCallback(
    (extraUsers: User[] = []): CallRoomPeerSummary[] => {
      const map = new Map<string, CallRoomPeerSummary>();
      map.set(currentUser.id, {
        id: currentUser.id,
        name: currentUser.name,
        avatar: currentUser.avatar,
      });
      peersRef.current.forEach((p) => {
        if (p.status !== 'left') {
          map.set(p.peerId, {
            id: p.peerId,
            name: p.user.name,
            avatar: p.user.avatar,
          });
        }
      });
      for (const u of extraUsers) {
        if (u?.id) {
          map.set(u.id, { id: u.id, name: u.name, avatar: u.avatar });
        }
      }
      return Array.from(map.values());
    },
    [currentUser.avatar, currentUser.id, currentUser.name]
  );

  const resolvedCallMode: CallMode = useMemo(() => {
    const baseMode = explicitCallMode || incomingSignal?.callMode;
    if (baseMode === 'juktora_meet') return 'juktora_meet';
    if (baseMode === 'messenger_group') return 'messenger_group';
    if (baseMode === 'messenger_1on1') {
      // If user added more participants mid-call, smoothly upgrade 1:1 to Messenger Group Call
      return peerList.length > 1 ? 'messenger_group' : 'messenger_1on1';
    }
    if (presetMeetCode || (joinExistingMeet && !resolvedGroupConvId)) return 'juktora_meet';
    if (
      resolvedGroupConvId ||
      (initialParticipants && initialParticipants.length > 1) ||
      peerList.length > 1
    ) {
      return 'messenger_group';
    }
    return 'messenger_1on1';
  }, [
    explicitCallMode,
    incomingSignal?.callMode,
    initialParticipants,
    joinExistingMeet,
    peerList.length,
    presetMeetCode,
    resolvedGroupConvId,
  ]);

  const upsertActiveMeetOnServer = useCallback(async () => {
    if (callStateRef.current === 'ended' || callStateRef.current === 'incoming') return;
    if (resolvedCallMode === 'messenger_1on1' && !resolvedGroupConvId) return;
    try {
      const participants = [
        { id: currentUser.id, name: currentUser.name, avatar: currentUser.avatar },
        ...Array.from(peersRef.current.values())
          .filter((p) => p.status === 'connected')
          .map((p) => ({ id: p.peerId, name: p.user.name, avatar: p.user.avatar })),
      ];
      const res = await fetch('/api/meets/upsert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callId: callIdRef.current,
          meetCode: meetCodeRef.current,
          groupConvId: resolvedGroupConvId,
          callMode: resolvedCallMode,
          userId: currentUser.id,
          userName: currentUser.name,
          userAvatar: currentUser.avatar,
          title:
            meetingTitle ||
            (resolvedCallMode === 'juktora_meet'
              ? `${currentUser.name}'s Juktora Meet`
              : `${currentUser.name}'s Group Call`),
          isVideo,
          participants,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.meet?.meetCode && data.meet.meetCode !== meetCodeRef.current) {
          setMeetCode(data.meet.meetCode);
        }
      }
    } catch {}
  }, [
    currentUser.avatar,
    currentUser.id,
    currentUser.name,
    isVideo,
    meetingTitle,
    resolvedCallMode,
    resolvedGroupConvId,
  ]);

  useEffect(() => {
    if (callState === 'ended' || callState === 'incoming') return;
    void upsertActiveMeetOnServer();
    const timer = window.setInterval(() => {
      void upsertActiveMeetOnServer();
    }, 14_000);
    return () => window.clearInterval(timer);
  }, [callState, peerList.length, upsertActiveMeetOnServer]);

  const sendSignalToPeer = useCallback(
    async (
      toUserId: string,
      payload: Omit<
        CallSignalIncoming,
        'id' | 'callId' | 'fromUserId' | 'fromName' | 'fromAvatar' | 'toUserId' | 'createdAt'
      >
    ) => {
      try {
        await fetch('/api/calls/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            callId: callIdRef.current,
            meetCode: meetCodeRef.current,
            groupConvId: resolvedGroupConvId,
            callMode: resolvedCallMode,
            fromUserId: currentUser.id,
            fromName: currentUser.name,
            fromAvatar: currentUser.avatar,
            toUserId,
            ...payload,
          }),
        });
      } catch {
        // Resilient to brief packet loss
      }
    },
    [currentUser.avatar, currentUser.id, currentUser.name, resolvedCallMode, resolvedGroupConvId]
  );

  const broadcastMeetEventToAllPeers = useCallback(
    async (
      eventFields: Partial<
        Pick<
          CallSignalIncoming,
          | 'handRaised'
          | 'reactionEmoji'
          | 'captionText'
          | 'meetChatMsg'
          | 'forceMute'
          | 'kickUserId'
          | 'meetingLocked'
          | 'lowerAllHands'
          | 'meetNoteText'
        >
      >,
      specificPeerId?: string
    ) => {
      const targets = specificPeerId
        ? [specificPeerId]
        : Array.from(peersRef.current.values())
            .filter((s) => s.status !== 'left')
            .map((s) => s.peerId);
      await Promise.all(
        targets.map((pid) =>
          sendSignalToPeer(pid, {
            callType: isVideo ? 'video' : 'audio',
            signalType: 'meet-event',
            ...eventFields,
          })
        )
      );
    },
    [isVideo, sendSignalToPeer]
  );

  const ensureLocalMicrophone = useCallback(async (): Promise<MediaStream | null> => {
    if (
      localAudioStreamRef.current &&
      localAudioStreamRef.current.getAudioTracks().some((t) => t.readyState === 'live')
    ) {
      return localAudioStreamRef.current;
    }
    if (!navigator.mediaDevices?.getUserMedia) return null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 16000,
        },
        video: false,
      });
      localAudioStreamRef.current = stream;
      return stream;
    } catch {
      flashNotice('Microphone unavailable — connected in listen mode');
      return null;
    }
  }, [flashNotice]);

  const getActiveOutgoingVideoTrack = useCallback((): MediaStreamTrack | null => {
    const scrTrack = screenStreamRef.current?.getVideoTracks()?.[0];
    if (isScreenSharingRef.current && scrTrack && scrTrack.readyState === 'live') {
      return scrTrack;
    }
    const camTrack = cameraTrackRef.current;
    if (isVideoOnRef.current && camTrack && camTrack.readyState === 'live') {
      return camTrack;
    }
    return null;
  }, []);

  const applySenderBitrateParameters = useCallback(
    async (sender: RTCRtpSender | null, isScreen: boolean) => {
      if (!sender) return;
      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        if (isScreen) {
          params.encodings[0].maxBitrate = 850_000;
          params.encodings[0].maxFramerate = 24;
        } else {
          params.encodings[0].maxBitrate = lowDataModeRef.current ? 140_000 : 380_000;
          params.encodings[0].maxFramerate = lowDataModeRef.current ? 15 : 24;
        }
        await sender.setParameters(params);
      } catch {}
    },
    []
  );

  const createOrGetPeerSession = useCallback(
    async (peerUser: User): Promise<PeerSession> => {
      const existing = peersRef.current.get(peerUser.id);
      if (existing && existing.pc.signalingState !== 'closed' && existing.status !== 'left') {
        return existing;
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const audioStream = new MediaStream();
      const videoStream = new MediaStream();

      const micStream = await ensureLocalMicrophone();
      if (micStream) {
        micStream.getAudioTracks().forEach((track) => {
          track.enabled = !isMuted;
          pc.addTrack(track, micStream);
        });
      } else {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }

      const activeVidTrack = getActiveOutgoingVideoTrack();
      const videoTransceiver = pc.addTransceiver('video', {
        direction: activeVidTrack ? 'sendrecv' : 'recvonly',
      });
      if (activeVidTrack) {
        await videoTransceiver.sender.replaceTrack(activeVidTrack);
        await applySenderBitrateParameters(videoTransceiver.sender, isScreenSharingRef.current);
      }

      const session: PeerSession = {
        peerId: peerUser.id,
        user: peerUser,
        pc,
        videoSender: videoTransceiver.sender,
        audioStream,
        videoStream,
        pendingIce: [],
        status: 'ringing',
        cameraOn: false,
        screenShareOn: false,
        handRaised: false,
        hasVideoFrames: false,
      };

      pc.ontrack = (event) => {
        if (event.track.kind === 'audio') {
          if (!session.audioStream.getTracks().some((t) => t.id === event.track.id)) {
            session.audioStream.addTrack(event.track);
          }
          syncPeersState();
        } else if (event.track.kind === 'video') {
          session.videoStream.getVideoTracks().forEach((old) => {
            if (old.id !== event.track.id) session.videoStream.removeTrack(old);
          });
          if (!session.videoStream.getTracks().some((t) => t.id === event.track.id)) {
            session.videoStream.addTrack(event.track);
          }
          session.hasVideoFrames = true;
          event.track.onunmute = () => {
            session.hasVideoFrames = true;
            syncPeersState();
          };
          syncPeersState();
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignalToPeer(peerUser.id, {
            callType: isVideo ? 'video' : 'audio',
            signalType: 'ice',
            candidate: event.candidate.toJSON(),
            lowDataMode: lowDataModeRef.current,
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        if (st === 'connected') {
          stopRingtone();
          session.status = 'connected';
          setCallState('connected');
          syncPeersState();
          if (myHandRaisedRef.current) {
            void broadcastMeetEventToAllPeers({ handRaised: true }, peerUser.id);
          }
        } else if (st === 'failed' || st === 'closed') {
          session.status = 'left';
          syncPeersState();
        }
      };

      peersRef.current.set(peerUser.id, session);
      syncPeersState();
      return session;
    },
    [
      applySenderBitrateParameters,
      broadcastMeetEventToAllPeers,
      ensureLocalMicrophone,
      getActiveOutgoingVideoTrack,
      isMuted,
      isVideo,
      sendSignalToPeer,
      stopRingtone,
      syncPeersState,
    ]
  );

  const flushPeerIce = async (session: PeerSession) => {
    if (!session.pc.remoteDescription) return;
    while (session.pendingIce.length > 0) {
      const cand = session.pendingIce.shift();
      if (cand) {
        try {
          await session.pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {}
      }
    }
  };

  const invitePeerToCall = useCallback(
    async (
      targetUser: User,
      options: { isMeshJoin?: boolean; roomSnapshot?: CallRoomPeerSummary[] } = {}
    ) => {
      if (!targetUser?.id || targetUser.id === currentUser.id) return;
      if (db.isMessengerUserIgnored(targetUser.id)) return;

      const session = await createOrGetPeerSession(targetUser);
      const offer = await session.pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      const tunedOffer: RTCSessionDescriptionInit = {
        type: offer.type,
        sdp: tuneOpusLowBandwidthSdp(offer.sdp, lowDataModeRef.current),
      };
      await session.pc.setLocalDescription(tunedOffer);

      const roomPeersPayload = options.roomSnapshot || buildCurrentRoomPeers([targetUser]);
      await sendSignalToPeer(targetUser.id, {
        callType: isVideo ? 'video' : 'audio',
        callMode: resolvedCallMode,
        signalType: 'offer',
        sdp: tunedOffer,
        lowDataMode: lowDataModeRef.current,
        cameraOn: isVideoOnRef.current,
        screenShareOn: isScreenSharingRef.current,
        isMeshJoin: Boolean(options.isMeshJoin),
        groupTitle: meetingTitle,
        groupConvId: resolvedGroupConvId,
        meetCode: meetCodeRef.current,
        roomPeers: roomPeersPayload,
      });
    },
    [
      buildCurrentRoomPeers,
      createOrGetPeerSession,
      currentUser.id,
      isVideo,
      meetingTitle,
      resolvedCallMode,
      resolvedGroupConvId,
      sendSignalToPeer,
    ]
  );

  const broadcastOutgoingVideoTrackToPeers = useCallback(
    async (track: MediaStreamTrack | null, cameraActive: boolean, screenActive: boolean) => {
      const sessions = Array.from(peersRef.current.values()).filter(
        (s) => s.status !== 'left' && s.pc.signalingState !== 'closed'
      );

      for (const session of sessions) {
        try {
          if (session.videoSender) {
            await session.videoSender.replaceTrack(track);
            const transceiver = session.pc
              .getTransceivers()
              .find((tr) => tr.sender === session.videoSender);
            if (transceiver) {
              transceiver.direction = track ? 'sendrecv' : 'recvonly';
            }
            if (track) {
              await applySenderBitrateParameters(session.videoSender, screenActive);
            }
          }

          if (session.pc.signalingState === 'stable') {
            const offer = await session.pc.createOffer();
            const tunedOffer: RTCSessionDescriptionInit = {
              type: offer.type,
              sdp: tuneOpusLowBandwidthSdp(offer.sdp, lowDataModeRef.current),
            };
            await session.pc.setLocalDescription(tunedOffer);
            await sendSignalToPeer(session.peerId, {
              callType: isVideo ? 'video' : 'audio',
              signalType: 'renegotiate-offer',
              sdp: tunedOffer,
              lowDataMode: lowDataModeRef.current,
              cameraOn: cameraActive,
              screenShareOn: screenActive,
            });
          }

          await sendSignalToPeer(session.peerId, {
            callType: isVideo ? 'video' : 'audio',
            signalType: 'mode',
            cameraOn: cameraActive,
            screenShareOn: screenActive,
            lowDataMode: lowDataModeRef.current,
          });
        } catch {}
      }
    },
    [applySenderBitrateParameters, isVideo, sendSignalToPeer]
  );

  const stopScreenShareInternal = useCallback(
    async (notifyPeers = true) => {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
        screenStreamRef.current = null;
      }
      isScreenSharingRef.current = false;
      setIsScreenSharing(false);

      if (notifyPeers) {
        const fallbackTrack =
          isVideoOnRef.current && cameraTrackRef.current?.readyState === 'live'
            ? cameraTrackRef.current
            : null;
        await broadcastOutgoingVideoTrackToPeers(fallbackTrack, isVideoOnRef.current, false);
      }
    },
    [broadcastOutgoingVideoTrackToPeers]
  );

  const cleanupAllResources = useCallback(() => {
    stopRingtone();
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {}
      speechRecRef.current = null;
    }
    peersRef.current.forEach((session) => {
      try {
        session.pc.ontrack = null;
        session.pc.onicecandidate = null;
        session.pc.onconnectionstatechange = null;
        session.pc.close();
      } catch {}
    });
    peersRef.current.clear();

    if (localAudioStreamRef.current) {
      localAudioStreamRef.current.getTracks().forEach((t) => t.stop());
      localAudioStreamRef.current = null;
    }
    if (cameraTrackRef.current) {
      cameraTrackRef.current.stop();
      cameraTrackRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
    }
  }, [stopRingtone]);

  // Accept Incoming Call (1:1 or Group Call / Meeting)
  const handleAcceptIncomingCall = useCallback(async () => {
    if (!incomingSignal?.sdp) return;
    stopRingtone();
    setCallState('connected');

    try {
      const callerUser = resolvePeerUser(
        incomingSignal.fromUserId,
        incomingSignal.fromName,
        incomingSignal.fromAvatar
      );
      const session = await createOrGetPeerSession(callerUser);
      session.status = 'connected';
      session.cameraOn = Boolean(incomingSignal.cameraOn);
      session.screenShareOn = Boolean(incomingSignal.screenShareOn);

      await session.pc.setRemoteDescription(new RTCSessionDescription(incomingSignal.sdp));
      await flushPeerIce(session);

      const answer = await session.pc.createAnswer();
      const tunedAnswer: RTCSessionDescriptionInit = {
        type: answer.type,
        sdp: tuneOpusLowBandwidthSdp(answer.sdp, lowDataModeRef.current),
      };
      await session.pc.setLocalDescription(tunedAnswer);

      await sendSignalToPeer(callerUser.id, {
        callType: isVideo ? 'video' : 'audio',
        signalType: 'answer',
        sdp: tunedAnswer,
        lowDataMode: lowDataModeRef.current,
        cameraOn: false,
        screenShareOn: false,
      });

      syncPeersState();

      // Mesh connect with any additional participants already in the room!
      const extraPeers = (incomingSignal.roomPeers || []).filter(
        (p) => p.id && p.id !== currentUser.id && p.id !== callerUser.id
      );
      for (const peerMeta of extraPeers) {
        const peerObj = resolvePeerUser(peerMeta.id, peerMeta.name, peerMeta.avatar);
        void invitePeerToCall(peerObj, { isMeshJoin: true });
      }
    } catch {
      flashNotice('Could not establish call session');
    }
  }, [
    createOrGetPeerSession,
    currentUser.id,
    flashNotice,
    incomingSignal,
    invitePeerToCall,
    isVideo,
    resolvePeerUser,
    sendSignalToPeer,
    stopRingtone,
    syncPeersState,
  ]);

  useEffect(() => {
    if (autoAccept && isIncomingInitial && callState === 'incoming' && !autoAcceptedRef.current) {
      autoAcceptedRef.current = true;
      void handleAcceptIncomingCall();
    }
  }, [autoAccept, isIncomingInitial, callState, handleAcceptIncomingCall]);

  // Boot Outgoing Call, Join-Existing-Meet (1-tap Group Meet / Code Join), or Incoming Ringtone
  useEffect(() => {
    let active = true;

    const boot = async () => {
      if (isIncomingInitial) {
        if (!autoAccept) {
          startRingtone(true);
        }
        return;
      }

      // Google Meet Seamless Join: connect directly to active participants without ringing everyone's phone!
      if (joinExistingMeet) {
        await ensureLocalMicrophone();
        setCallState('connected');
        try {
          const lookupKey = presetCallId || presetMeetCode || callIdRef.current;
          const res = await fetch(`/api/meets/lookup/${encodeURIComponent(lookupKey)}`);
          if (res.ok) {
            const data = await res.json();
            if (data?.ok && data.meet) {
              callIdRef.current = data.meet.callId;
              setMeetCode(data.meet.meetCode);
              if (data.meet.title) setMeetingTitle(data.meet.title);
              if (data.meet.groupConvId) setResolvedGroupConvId(data.meet.groupConvId);

              const livePeers: CallRoomPeerSummary[] = Array.isArray(data.meet.participants)
                ? data.meet.participants.filter(
                    (p: CallRoomPeerSummary) => p.id && p.id !== currentUser.id
                  )
                : [];

              for (const peerMeta of livePeers) {
                if (!active) break;
                const peerObj = resolvePeerUser(peerMeta.id, peerMeta.name, peerMeta.avatar);
                await invitePeerToCall(peerObj, { isMeshJoin: true });
              }
              await upsertActiveMeetOnServer();
              return;
            }
          }
        } catch {}

        // If room wasn't active on server yet, start/re-open it cleanly
        await upsertActiveMeetOnServer();
        if (contact.id !== currentUser.id) {
          await invitePeerToCall(contact, { isMeshJoin: false });
        }
        return;
      }

      startRingtone(false);
      const targetsMap = new Map<string, User>();
      if (contact.id !== currentUser.id) {
        targetsMap.set(contact.id, contact);
      }
      if (initialParticipants && initialParticipants.length > 0) {
        for (const p of initialParticipants) {
          if (p.id && p.id !== currentUser.id && !db.isMessengerUserIgnored(p.id)) {
            targetsMap.set(p.id, p);
          }
        }
      }
      const targetUsers = Array.from(targetsMap.values());
      const snapshot = buildCurrentRoomPeers(targetUsers);

      await upsertActiveMeetOnServer();

      for (const u of targetUsers) {
        if (!active) break;
        await invitePeerToCall(u, { isMeshJoin: false, roomSnapshot: snapshot });
      }
    };

    void boot();
    return () => {
      active = false;
      cleanupAllResources();
    };
  }, []);

  // Handle Incoming WebRTC & Google Meet Signals
  useEffect(() => {
    let active = true;

    const processPacket = async (pkt: CallSignalIncoming) => {
      if (!active || !pkt || pkt.callId !== callIdRef.current) return;
      if (processedSignalIdsRef.current.has(pkt.id)) return;
      processedSignalIdsRef.current.add(pkt.id);

      if (pkt.createdAt > lastPollTsRef.current) {
        lastPollTsRef.current = pkt.createdAt;
      }

      if (pkt.groupTitle && !meetingTitle) {
        setMeetingTitle(pkt.groupTitle);
      }
      if (pkt.meetCode && pkt.meetCode !== meetCodeRef.current) {
        setMeetCode(pkt.meetCode);
      }
      if (pkt.groupConvId && !resolvedGroupConvId) {
        setResolvedGroupConvId(pkt.groupConvId);
      }

      // 1. Seamless Mesh Join Offer from another participant joining this active Group Call / Google Meet
      if (pkt.signalType === 'offer' && pkt.isMeshJoin && pkt.sdp) {
        if (callStateRef.current === 'ended') return;
        stopRingtone();
        const joiner = resolvePeerUser(pkt.fromUserId, pkt.fromName, pkt.fromAvatar);
        const session = await createOrGetPeerSession(joiner);
        session.status = 'connected';
        session.cameraOn = Boolean(pkt.cameraOn);
        session.screenShareOn = Boolean(pkt.screenShareOn);

        try {
          await session.pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
          await flushPeerIce(session);
          const ans = await session.pc.createAnswer();
          const tunedAns: RTCSessionDescriptionInit = {
            type: ans.type,
            sdp: tuneOpusLowBandwidthSdp(ans.sdp, lowDataModeRef.current),
          };
          await session.pc.setLocalDescription(tunedAns);
          await sendSignalToPeer(joiner.id, {
            callType: isVideo ? 'video' : 'audio',
            signalType: 'answer',
            sdp: tunedAns,
            lowDataMode: lowDataModeRef.current,
            cameraOn: isVideoOnRef.current,
            screenShareOn: isScreenSharingRef.current,
          });
          setCallState('connected');
          syncPeersState();
          flashNotice(`${joiner.name} joined the meeting`);
        } catch {}
        return;
      }

      const session = peersRef.current.get(pkt.fromUserId);

      // 2. Real-Time Call & Meet Events (Raise Hand, Reactions, Chat, Captions, Host Mute/Kick/Lock/Notes)
      if (pkt.signalType === 'meet-event') {
        if (typeof pkt.handRaised === 'boolean' && session) {
          session.handRaised = pkt.handRaised;
          syncPeersState();
          if (pkt.handRaised) {
            flashNotice(`✋ ${pkt.fromName} raised their hand`);
          }
        }
        if (pkt.lowerAllHands) {
          setMyHandRaised(false);
          peersRef.current.forEach((p) => {
            p.handRaised = false;
          });
          syncPeersState();
          flashNotice(`${pkt.fromName} lowered all hands`);
        }
        if (pkt.reactionEmoji) {
          spawnFloatingReaction(pkt.reactionEmoji, pkt.fromName);
        }
        if (pkt.captionText) {
          setLiveCaptionLine({ speaker: pkt.fromName, text: pkt.captionText });
        }
        if (typeof pkt.meetingLocked === 'boolean') {
          setIsMeetingLocked(pkt.meetingLocked);
          flashNotice(
            pkt.meetingLocked ? 'Host locked the meeting' : 'Host unlocked the meeting'
          );
        }
        if (typeof pkt.meetNoteText === 'string') {
          setMeetNotes(pkt.meetNoteText);
        }
        if (pkt.forceMute) {
          setIsMuted(true);
          localAudioStreamRef.current?.getAudioTracks().forEach((t) => {
            t.enabled = false;
          });
          flashNotice(`${pkt.fromName} muted your microphone`);
        }
        if (pkt.kickUserId && pkt.kickUserId === currentUser.id) {
          stopRingtone();
          flashNotice(`${pkt.fromName} removed you from the call`);
          setCallState('ended');
          cleanupAllResources();
          window.setTimeout(onClose, 900);
          return;
        }
        if (pkt.meetChatMsg) {
          const incomingMsg = pkt.meetChatMsg;
          setMeetChatMessages((prev) =>
            prev.some((m) => m.id === incomingMsg.id) ? prev : [...prev, incomingMsg]
          );
          if (sideDrawerRef.current !== 'chat') {
            setUnreadMeetChatCount((c) => c + 1);
            flashNotice(`💬 ${incomingMsg.senderName}: ${incomingMsg.text.slice(0, 40)}`);
          }
        }
        return;
      }

      // 3. Peer Answer
      if (pkt.signalType === 'answer' && pkt.sdp && session) {
        stopRingtone();
        session.status = 'connected';
        session.cameraOn = Boolean(pkt.cameraOn);
        session.screenShareOn = Boolean(pkt.screenShareOn);
        if (session.pc.signalingState === 'have-local-offer') {
          await session.pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
          await flushPeerIce(session);
        }
        setCallState('connected');
        syncPeersState();
        return;
      }

      // 4. Mid-Call Renegotiation (Camera ON/OFF or Screen Share ON/OFF)
      if (pkt.signalType === 'renegotiate-offer' && pkt.sdp && session) {
        if (pkt.cameraOn !== undefined) session.cameraOn = Boolean(pkt.cameraOn);
        if (pkt.screenShareOn !== undefined) session.screenShareOn = Boolean(pkt.screenShareOn);
        try {
          await session.pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
          await flushPeerIce(session);
          const ans = await session.pc.createAnswer();
          const tunedAns: RTCSessionDescriptionInit = {
            type: ans.type,
            sdp: tuneOpusLowBandwidthSdp(ans.sdp, lowDataModeRef.current),
          };
          await session.pc.setLocalDescription(tunedAns);
          await sendSignalToPeer(session.peerId, {
            callType: isVideo ? 'video' : 'audio',
            signalType: 'renegotiate-answer',
            sdp: tunedAns,
            lowDataMode: lowDataModeRef.current,
            cameraOn: isVideoOnRef.current,
            screenShareOn: isScreenSharingRef.current,
          });
        } catch {}
        syncPeersState();
        return;
      }

      if (pkt.signalType === 'renegotiate-answer' && pkt.sdp && session) {
        if (pkt.cameraOn !== undefined) session.cameraOn = Boolean(pkt.cameraOn);
        if (pkt.screenShareOn !== undefined) session.screenShareOn = Boolean(pkt.screenShareOn);
        if (session.pc.signalingState === 'have-local-offer') {
          try {
            await session.pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
            await flushPeerIce(session);
          } catch {}
        }
        syncPeersState();
        return;
      }

      // 5. ICE Candidate
      if (pkt.signalType === 'ice' && pkt.candidate && session) {
        if (session.pc.remoteDescription) {
          try {
            await session.pc.addIceCandidate(new RTCIceCandidate(pkt.candidate));
          } catch {}
        } else {
          session.pendingIce.push(pkt.candidate);
        }
        return;
      }

      // 6. Mode Update (Camera / Screen Share / Low-Data)
      if (pkt.signalType === 'mode' && session) {
        if (pkt.cameraOn !== undefined) session.cameraOn = Boolean(pkt.cameraOn);
        if (pkt.screenShareOn !== undefined) session.screenShareOn = Boolean(pkt.screenShareOn);
        if (pkt.lowDataMode !== undefined) setLowDataMode(Boolean(pkt.lowDataMode));
        syncPeersState();
        return;
      }

      // 7. Peer Hangup / Busy / End-for-all
      if (pkt.signalType === 'hangup' || pkt.signalType === 'busy') {
        const isEndForAll = Boolean((pkt as any).endForAll);
        if (session) {
          try {
            session.pc.close();
          } catch {}
          session.status = 'left';
          syncPeersState();
        }

        const remainingActive = Array.from(peersRef.current.values()).filter(
          (p) => p.status !== 'left'
        );

        // If host ended meeting for everyone, or all participants have left the room:
        if (isEndForAll || remainingActive.length === 0) {
          stopRingtone();
          if (resolvedGroupConvId && isEndForAll) {
            db.setGroupActiveMeet(resolvedGroupConvId, null);
          }
          flashNotice(
            isEndForAll
              ? 'Admin ended the meeting for everyone'
              : 'All participants left. Meeting ended.'
          );
          setCallState('ended');
          cleanupAllResources();
          window.setTimeout(onClose, 850);
          return;
        } else if (session) {
          flashNotice(`${session.user.name} left the meeting`);
        }
      }
    };

    const onRealtimeSignal = (ev: Event) => {
      const detail = (ev as CustomEvent<CallSignalIncoming>).detail;
      if (detail) {
        void processPacket(detail);
      }
    };
    window.addEventListener('juktora:incoming-call-signal', onRealtimeSignal);

    const pollSignals = async () => {
      if (!active || !navigator.onLine) return;
      try {
        const res = await fetch(
          `/api/calls/poll/${encodeURIComponent(currentUser.id)}?since=${lastPollTsRef.current}&callId=${encodeURIComponent(callIdRef.current)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        const signals: CallSignalIncoming[] = Array.isArray(data?.signals) ? data.signals : [];
        for (const s of signals) {
          await processPacket(s);
        }
      } catch {}
    };

    void pollSignals();
    const interval = window.setInterval(pollSignals, 900);
    return () => {
      active = false;
      window.removeEventListener('juktora:incoming-call-signal', onRealtimeSignal);
      window.clearInterval(interval);
    };
  }, [
    cleanupAllResources,
    contact.id,
    createOrGetPeerSession,
    currentUser.id,
    flashNotice,
    isIncomingInitial,
    isVideo,
    meetingTitle,
    onClose,
    resolvedGroupConvId,
    resolvePeerUser,
    sendSignalToPeer,
    spawnFloatingReaction,
    stopRingtone,
    syncPeersState,
  ]);

  // Unlimited Call / Meeting Timer
  useEffect(() => {
    if (callState !== 'connected') return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [callState]);

  // Auto-clear stale caption line after 6s
  useEffect(() => {
    if (!liveCaptionLine) return;
    const t = window.setTimeout(() => setLiveCaptionLine(null), 6000);
    return () => window.clearTimeout(t);
  }, [liveCaptionLine]);

  // Sync Local Camera Preview Element
  useEffect(() => {
    if (localPreviewVideoRef.current) {
      if (isVideoOn && cameraTrackRef.current && cameraTrackRef.current.readyState === 'live') {
        localPreviewVideoRef.current.srcObject = new MediaStream([cameraTrackRef.current]);
        void localPreviewVideoRef.current.play().catch(() => {});
      } else {
        localPreviewVideoRef.current.srcObject = null;
      }
    }
  }, [isVideoOn, isMinimized]);

  // Sync Local Screen Share Preview Element
  useEffect(() => {
    if (localScreenPreviewRef.current) {
      if (isScreenSharing && screenStreamRef.current) {
        localScreenPreviewRef.current.srcObject = screenStreamRef.current;
        void localScreenPreviewRef.current.play().catch(() => {});
      } else {
        localScreenPreviewRef.current.srcObject = null;
      }
    }
  }, [isScreenSharing, isMinimized]);

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    localAudioStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
  };

  const startCameraTrack = useCallback(
    async (targetFacing: 'user' | 'environment' = facingMode, silent = false) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!silent) flashNotice('Camera not supported on this device');
        return;
      }
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: lowDataMode
            ? {
                width: { ideal: 320, max: 480 },
                height: { ideal: 240, max: 360 },
                frameRate: { ideal: 15, max: 18 },
                facingMode: targetFacing,
              }
            : {
                width: { ideal: 640, max: 960 },
                height: { ideal: 480, max: 540 },
                frameRate: { ideal: 24, max: 24 },
                facingMode: targetFacing,
              },
          audio: false,
        });
        const camTrack = camStream.getVideoTracks()[0];
        if (!camTrack) return;

        if (cameraTrackRef.current && cameraTrackRef.current.id !== camTrack.id) {
          cameraTrackRef.current.stop();
        }
        cameraTrackRef.current = camTrack;
        isVideoOnRef.current = true;
        setIsVideoOn(true);

        if (localPreviewVideoRef.current) {
          localPreviewVideoRef.current.srcObject = new MediaStream([camTrack]);
          void localPreviewVideoRef.current.play().catch(() => {});
        }

        if (!isScreenSharingRef.current) {
          await broadcastOutgoingVideoTrackToPeers(camTrack, true, false);
        } else {
          const scrTrack = screenStreamRef.current?.getVideoTracks()?.[0] || camTrack;
          await broadcastOutgoingVideoTrackToPeers(scrTrack, true, true);
        }
      } catch {
        if (!silent) flashNotice('Camera permission denied');
      }
    },
    [broadcastOutgoingVideoTrackToPeers, facingMode, flashNotice, lowDataMode]
  );

  // Automatically enable camera on video calls when connected
  useEffect(() => {
    if (
      isVideo &&
      callState === 'connected' &&
      !autoCameraStartedRef.current &&
      !isVideoOnRef.current
    ) {
      autoCameraStartedRef.current = true;
      void startCameraTrack(facingMode, true);
    }
  }, [callState, facingMode, isVideo, startCameraTrack]);

  const handleToggleCamera = async () => {
    if (callState !== 'connected') {
      flashNotice('Camera can be turned on once the call connects');
      return;
    }

    if (isVideoOn) {
      if (cameraTrackRef.current) {
        cameraTrackRef.current.stop();
        cameraTrackRef.current = null;
      }
      isVideoOnRef.current = false;
      setIsVideoOn(false);
      if (!isScreenSharingRef.current) {
        await broadcastOutgoingVideoTrackToPeers(null, false, false);
      } else {
        const scrTrack = screenStreamRef.current?.getVideoTracks()?.[0] || null;
        await broadcastOutgoingVideoTrackToPeers(scrTrack, false, true);
      }
      return;
    }

    await startCameraTrack(facingMode, false);
  };

  const handleFlipCamera = async () => {
    const nextFacing: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    if (isVideoOnRef.current && callState === 'connected') {
      await startCameraTrack(nextFacing, false);
      flashNotice(nextFacing === 'environment' ? 'Switched to back camera' : 'Switched to front camera');
    }
  };

  const handleToggleScreenShare = async () => {
    if (callState !== 'connected') {
      flashNotice('Screen share is available as soon as the call connects');
      return;
    }

    if (isScreenSharing) {
      await stopScreenShareInternal(true);
      flashNotice('Screen sharing stopped');
      return;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      flashNotice('Screen sharing is not supported by this browser');
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 20, max: 30 } },
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      screenStreamRef.current = displayStream;
      isScreenSharingRef.current = true;
      setIsScreenSharing(true);

      screenTrack.onended = () => {
        void stopScreenShareInternal(true);
      };

      await broadcastOutgoingVideoTrackToPeers(screenTrack, isVideoOnRef.current, true);
      flashNotice('Sharing your screen live');
    } catch {
      // User cancelled picker
    }
  };

  // Google Meet: Toggle Raise Hand
  const handleToggleRaiseHand = () => {
    const next = !myHandRaised;
    setMyHandRaised(next);
    void broadcastMeetEventToAllPeers({ handRaised: next });
    flashNotice(next ? '✋ You raised your hand' : 'Hand lowered');
  };

  // Google Meet: Send Live Floating Reaction
  const handleSendReaction = (emoji: string) => {
    spawnFloatingReaction(emoji, 'You');
    void broadcastMeetEventToAllPeers({ reactionEmoji: emoji });
    setShowReactionsBar(false);
  };

  // Google Meet: Toggle Live Captions (CC) via Web Speech API
  const handleToggleCaptions = () => {
    if (captionsEnabled) {
      setCaptionsEnabled(false);
      if (speechRecRef.current) {
        try {
          speechRecRef.current.onend = null;
          speechRecRef.current.stop();
        } catch {}
        speechRecRef.current = null;
      }
      setLiveCaptionLine(null);
      return;
    }

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setCaptionsEnabled(true);
      flashNotice('Live captions enabled (receiving peer captions)');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = db.getLanguage() === 'bn' ? 'bn-BD' : 'en-US';
      rec.onresult = (ev: any) => {
        let latest = '';
        for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
          latest += ev.results[i][0].transcript;
        }
        const trimmed = latest.trim();
        if (trimmed) {
          setLiveCaptionLine({ speaker: 'You', text: trimmed });
          void broadcastMeetEventToAllPeers({ captionText: trimmed });
        }
      };
      rec.onend = () => {
        if (speechRecRef.current === rec) {
          try {
            rec.start();
          } catch {}
        }
      };
      speechRecRef.current = rec;
      rec.start();
      setCaptionsEnabled(true);
      flashNotice('Live captions (CC) turned on');
    } catch {
      setCaptionsEnabled(true);
    }
  };

  // Send In-Call Chat Message
  const handleSendMeetChat = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = meetChatInput.trim();
    if (!txt) return;
    const item: MeetChatItem = {
      id: `mchat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar,
      text: txt,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMeetChatMessages((prev) => [...prev, item]);
    setMeetChatInput('');
    void broadcastMeetEventToAllPeers({ meetChatMsg: item });

    // Also persist to linked Messenger Group Chat or 1:1 Messenger chat!
    if (resolvedGroupConvId) {
      db.sendMessage(
        currentUser.id,
        resolvedGroupConvId,
        resolvedCallMode === 'juktora_meet' ? `[Juktora Meet] ${txt}` : txt
      );
    } else if (resolvedCallMode === 'messenger_1on1' && contact.id !== currentUser.id) {
      db.sendMessage(currentUser.id, contact.id, txt);
    }
  };

  const handleCopyMeetCode = async () => {
    try {
      await navigator.clipboard.writeText(meetCode);
      setCodeCopied(true);
      flashNotice(`Juktora Meet code copied: ${meetCode}`);
      window.setTimeout(() => setCodeCopied(false), 2200);
    } catch {
      flashNotice(`Juktora Meet code: ${meetCode}`);
    }
  };

  const handleCopyMeetLink = async () => {
    const url = `${window.location.origin}/?meet=${encodeURIComponent(meetCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      flashNotice('Juktora Meet invite link copied');
      window.setTimeout(() => setLinkCopied(false), 2200);
    } catch {
      flashNotice(`Invite link: ${url}`);
    }
  };

  const handleToggleLockMeeting = () => {
    const next = !isMeetingLocked;
    setIsMeetingLocked(next);
    void broadcastMeetEventToAllPeers({ meetingLocked: next });
    flashNotice(next ? 'Meeting locked — only invited people can join' : 'Meeting unlocked');
  };

  const handleMuteAllPeers = () => {
    void broadcastMeetEventToAllPeers({ forceMute: true });
    flashNotice('Muted all participants');
  };

  const handleLowerAllHands = () => {
    setMyHandRaised(false);
    peersRef.current.forEach((p) => {
      p.handRaised = false;
    });
    syncPeersState();
    void broadcastMeetEventToAllPeers({ lowerAllHands: true });
    flashNotice('Lowered all raised hands');
  };

  const handleKickPeer = (peerId: string, peerName: string) => {
    void broadcastMeetEventToAllPeers({ kickUserId: peerId }, peerId);
    const session = peersRef.current.get(peerId);
    if (session) {
      try {
        session.pc.close();
      } catch {}
      session.status = 'left';
      syncPeersState();
    }
    flashNotice(`Removed ${peerName} from the call`);
  };

  const handleToggleLowData = () => {
    const next = !lowDataMode;
    setLowDataMode(next);
    peersRef.current.forEach((s) => {
      if (s.status !== 'left') {
        void applySenderBitrateParameters(s.videoSender, isScreenSharingRef.current);
        void sendSignalToPeer(s.peerId, {
          callType: isVideo ? 'video' : 'audio',
          signalType: 'mode',
          lowDataMode: next,
          cameraOn: isVideoOnRef.current,
          screenShareOn: isScreenSharingRef.current,
        });
      }
    });
  };

  const handleHangup = async (endForEveryone = false) => {
    setCallState('ended');

    // Notify server Meet registry that this participant left (or ended meeting for everyone)
    void fetch('/api/meets/leave', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callId: callIdRef.current,
        userId: currentUser.id,
        groupConvId: resolvedGroupConvId,
        endForAll: endForEveryone,
      }),
    }).catch(() => {});

    // If admin is ending for everyone, clear group active meet state
    if (resolvedGroupConvId && endForEveryone) {
      db.setGroupActiveMeet(resolvedGroupConvId, null);
    }

    if (!callHistoryRecordedRef.current && !resolvedGroupConvId) {
      callHistoryRecordedRef.current = true;
      if (secondsRef.current > 0) {
        db.sendMessage(
          currentUser.id,
          contact.id,
          '📞 Call ended',
          undefined,
          undefined,
          undefined,
          {
            callLog: {
              callType: isVideo ? 'video' : 'audio',
              status: 'completed',
              durationSec: secondsRef.current,
            },
          }
        );
      } else if (!isIncomingInitial && !joinExistingMeet) {
        db.sendMessage(
          currentUser.id,
          contact.id,
          '📞 Missed call',
          undefined,
          undefined,
          undefined,
          {
            callLog: {
              callType: isVideo ? 'video' : 'audio',
              status: 'missed',
              durationSec: 0,
            },
          }
        );
      }
    }

    const activePeerIds = Array.from(peersRef.current.values())
      .filter((s) => s.status !== 'left')
      .map((s) => s.peerId);

    if (isIncomingInitial && callState === 'incoming' && !activePeerIds.includes(contact.id)) {
      activePeerIds.push(contact.id);
    }

    // If no active peers remain, endForAll is implicitly true
    const shouldEndForAll = endForEveryone || activePeerIds.length === 0;
    if (resolvedGroupConvId && shouldEndForAll) {
      db.setGroupActiveMeet(resolvedGroupConvId, null);
    }

    await Promise.all(
      activePeerIds.map((pid) =>
        sendSignalToPeer(pid, {
          callType: isVideo ? 'video' : 'audio',
          signalType: 'hangup',
          lowDataMode: lowDataModeRef.current,
          endForAll: shouldEndForAll,
        } as any)
      )
    );

    cleanupAllResources();
    window.setTimeout(onClose, 220);
  };

  // Invite unlimited friends/members into the ongoing call/meeting
  const invitableUsers = useMemo(() => {
    const activeIds = new Set<string>([currentUser.id]);
    peerList.forEach((p) => activeIds.add(p.peerId));
    const q = inviteSearch.trim().toLowerCase();

    return knownUsers
      .filter((u) => !activeIds.has(u.id) && !db.isMessengerUserIgnored(u.id))
      .filter((u) => {
        if (!q) return true;
        return u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aFriend = currentUser.friendIds.includes(a.id) ? 0 : 1;
        const bFriend = currentUser.friendIds.includes(b.id) ? 0 : 1;
        if (aFriend !== bFriend) return aFriend - bFriend;
        return (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0);
      });
  }, [currentUser.friendIds, currentUser.id, inviteSearch, knownUsers, peerList]);

  const handleAddPersonToMeeting = async (person: User) => {
    await invitePeerToCall(person, { isMeshJoin: false });
    flashNotice(`Inviting ${person.name} to join…`);
  };

  const isGroupMeeting =
    peerList.length > 1 || Boolean(meetingTitle) || Boolean(resolvedGroupConvId) || joinExistingMeet;

  // Determine if the current user is an Admin of this meeting / group:
  const isMeetingAdmin = useMemo(() => {
    if (currentUser.role === 'admin') return true;
    if (resolvedGroupConvId) {
      const conv = db.getConversations().find((c) => c.id === resolvedGroupConvId);
      if (conv) {
        if (db.isGroupConversationAdmin(conv, currentUser.id)) return true;
        if (conv.activeMeet?.hostId === currentUser.id) return true;
      }
    }
    // Initiator of the call/meet is the admin
    if (!joinExistingMeet && !isIncomingInitial) return true;
    return false;
  }, [currentUser.id, currentUser.role, isIncomingInitial, joinExistingMeet, resolvedGroupConvId]);

  const remotePresentingPeer = peerList.find(
    (p) => p.status === 'connected' && p.screenShareOn
  );
  const pinnedPeer = pinnedPeerId
    ? peerList.find((p) => p.peerId === pinnedPeerId)
    : undefined;
  const spotlightPeer = remotePresentingPeer || pinnedPeer;
  const raisedHandsCount =
    (myHandRaised ? 1 : 0) + peerList.filter((p) => p.handRaised).length;
  const totalParticipantsCount = peerList.length + 1;
  const isJuktoraMeet = resolvedCallMode === 'juktora_meet';
  const isMessengerGroupCall = resolvedCallMode === 'messenger_group';
  const isMessenger1on1 = resolvedCallMode === 'messenger_1on1';

  const activeEffectObj = VIDEO_EFFECTS.find((ef) => ef.id === videoEffect) || VIDEO_EFFECTS[0];

  const headerDisplayTitle =
    meetingTitle ||
    (peerList.length > 1
      ? `${peerList[0].user.name.split(' ')[0]} & ${peerList.length - 1} others`
      : peerList[0]?.user.name || contact.name);

  // Minimized Picture-in-Picture Floating Call Widget
  if (isMinimized) {
    return (
      <div className="fixed bottom-20 right-4 z-70 w-72 rounded-2xl overflow-hidden shadow-2xl border border-slate-700 bg-[#202124] text-white">
        <div className="p-3 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={contact.avatar}
              alt={contact.name}
              referrerPolicy="no-referrer"
              className={`w-10 h-10 rounded-full object-cover ring-2 shrink-0 ${
                isJuktoraMeet ? 'ring-emerald-500' : 'ring-[#0084FF]'
              }`}
            />
            <div className="min-w-0">
              <p className="font-bold text-xs truncate">{headerDisplayTitle}</p>
              <p
                className={`text-[11px] font-mono truncate ${
                  isJuktoraMeet ? 'text-emerald-400' : 'text-[#4599FF]'
                }`}
              >
                {callState === 'connected'
                  ? isJuktoraMeet
                    ? `${formatUnlimitedCallDuration(seconds)} · ${meetCode}`
                    : `${formatUnlimitedCallDuration(seconds)} · Messenger`
                  : callState === 'incoming'
                  ? 'Incoming call…'
                  : 'Ringing…'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setIsMinimized(false)}
              className="p-2 bg-slate-800 hover:bg-slate-700 rounded-full cursor-pointer"
              title="Expand"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => void handleHangup(isMessenger1on1)}
              className="p-2 bg-rose-600 hover:bg-rose-700 rounded-full cursor-pointer"
              title={isMessenger1on1 ? 'End call' : 'Leave'}
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-70 bg-[#131314]/96 backdrop-blur-md flex items-center justify-center p-0 sm:p-2.5 select-none">
      <div className="relative w-full max-w-6xl h-full sm:h-[93vh] sm:max-h-[840px] sm:rounded-3xl overflow-hidden bg-[#202124] border border-white/10 shadow-2xl flex flex-col justify-between text-white">
        {/* Top Mode-Specific Header Bar (Messenger 1:1 / Messenger Group Call / Juktora Meet) */}
        <div
          className={`relative z-20 px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2 border-b border-white/10 shrink-0 ${
            isJuktoraMeet
              ? 'bg-[#202124]'
              : 'bg-gradient-to-r from-[#182235] via-[#1b1f2e] to-[#241b35]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              {isJuktoraMeet ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-extrabold text-emerald-300 shrink-0">
                  <VideoIcon className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Juktora Meet</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#0084FF]/25 to-[#A033FF]/25 border border-[#0084FF]/40 text-[11px] font-extrabold text-[#7CC4FF] shrink-0">
                  {isVideo ? (
                    <VideoIcon className="w-3.5 h-3.5 text-[#4599FF]" />
                  ) : (
                    <PhoneCall className="w-3.5 h-3.5 text-[#4599FF]" />
                  )}
                  <span>
                    {isMessengerGroupCall
                      ? isBn
                        ? 'মেসেঞ্জার গ্রুপ কল'
                        : 'Messenger Group'
                      : isVideo
                      ? isBn
                        ? 'মেসেঞ্জার ভিডিও'
                        : 'Messenger Video'
                      : isBn
                      ? 'মেসেঞ্জার অডিও'
                      : 'Messenger Audio'}
                  </span>
                </span>
              )}

              <span className="font-bold text-xs sm:text-sm text-white truncate max-w-[140px] sm:max-w-[240px]">
                {headerDisplayTitle}
              </span>
            </div>

            {/* Juktora Meet Only: Copyable Code & Invite Link */}
            {isJuktoraMeet && callState !== 'ended' && (
              <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyMeetCode()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/14 border border-white/10 text-[11px] font-mono text-slate-200 transition-colors cursor-pointer"
                  title="Copy Juktora Meet code"
                >
                  <span>{meetCode}</span>
                  {codeCopied ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3 text-slate-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyMeetLink()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 transition-colors cursor-pointer"
                  title="Copy Meeting Link"
                >
                  <Link2 className="w-3 h-3" />
                  <span>{linkCopied ? 'Copied' : 'Link'}</span>
                </button>
              </div>
            )}

            {isJuktoraMeet && isMeetingLocked && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-300 shrink-0">
                <Lock className="w-2.5 h-2.5" />
                <span className="hidden sm:inline">Locked</span>
              </span>
            )}

            {callState === 'connected' && (
              <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/8 text-[11px] font-mono text-slate-300 shrink-0">
                <Lock className="w-2.5 h-2.5 text-emerald-400" />
                <span>{formatUnlimitedCallDuration(seconds)}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Multi-person Layout Toggle (Messenger Group & Juktora Meet) */}
            {(isJuktoraMeet || isMessengerGroupCall) && peerList.length > 0 && (
              <button
                type="button"
                onClick={() => setLayoutMode((prev) => (prev === 'auto' ? 'grid' : 'auto'))}
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                  layoutMode === 'grid'
                    ? 'bg-white/20 border-white/35 text-white'
                    : 'bg-white/8 border-white/15 text-slate-300 hover:bg-white/14'
                }`}
                title="Switch Grid / Auto Spotlight Layout"
              >
                <LayoutGrid className="w-3 h-3" />
                <span>{layoutMode === 'grid' ? 'Grid' : 'Auto'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleLowData}
              className={`hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                lowDataMode
                  ? 'bg-sky-500/20 border-sky-400/40 text-sky-300'
                  : 'bg-white/8 border-white/15 text-slate-300'
              }`}
              title="Toggle Ultra-Low Bandwidth Saver"
            >
              <Gauge className="w-3 h-3" />
              <span>{lowDataMode ? 'Low-Data' : 'HD'}</span>
            </button>

            {callState !== 'incoming' && callState !== 'ended' && (
              <button
                type="button"
                onClick={() =>
                  setSideDrawer((prev) => (prev === 'people' ? 'none' : 'people'))
                }
                className={`px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  sideDrawer === 'people'
                    ? 'bg-[#8AB4F8] text-slate-950'
                    : 'bg-[#1877F2] hover:bg-[#166FE5] text-white'
                }`}
                title={
                  isMessenger1on1
                    ? 'Add people to make it a group call'
                    : 'People & Call Controls'
                }
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {isMessenger1on1 ? 'Add' : 'People'}
                </span>
                <span className="px-1.5 py-0.2 rounded-full bg-black/25 text-[10px]">
                  {totalParticipantsCount}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              className="p-2 bg-white/10 hover:bg-white/20 rounded-full transition-colors cursor-pointer"
              title="Minimize to PiP"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Workspace: Video/Audio Stage + Optional Side Drawer (People / In-Call Chat / Meet Notes) */}
        <div className="relative z-10 flex-1 min-h-0 flex overflow-hidden">
          {/* Conference Stage */}
          <div className="relative flex-1 overflow-y-auto p-3 sm:p-4 flex flex-col justify-center">
            {/* Floating Live Reactions */}
            <div className="pointer-events-none absolute inset-x-0 bottom-12 top-8 overflow-hidden z-30">
              {floatingReactions.map((r) => (
                <div
                  key={r.id}
                  style={{ left: `${r.leftPct}%` }}
                  className="absolute bottom-4 -translate-x-1/2 flex flex-col items-center gap-0.5 animate-bounce"
                >
                  <span className="text-3xl sm:text-4xl drop-shadow-lg">{r.emoji}</span>
                  <span className="px-2 py-0.5 rounded-full bg-black/75 text-[10px] font-bold text-white whitespace-nowrap">
                    {r.senderName}
                  </span>
                </div>
              ))}
            </div>

            {callState === 'incoming' ? (
              <div className="flex flex-col items-center justify-center text-center py-8">
                <div className="relative mb-5">
                  <span
                    className={`absolute -inset-4 rounded-full animate-ping ${
                      isJuktoraMeet ? 'bg-emerald-500/25' : 'bg-[#0084FF]/30'
                    }`}
                  />
                  <img
                    src={contact.avatar}
                    alt={contact.name}
                    referrerPolicy="no-referrer"
                    className="relative w-28 h-28 rounded-full object-cover ring-4 ring-white/20 shadow-2xl"
                  />
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight">{headerDisplayTitle}</h2>
                <p
                  className={`text-sm font-semibold mt-1.5 ${
                    isJuktoraMeet ? 'text-emerald-400' : 'text-[#4599FF]'
                  }`}
                >
                  {isJuktoraMeet
                    ? `Incoming Juktora Meet (${incomingSignal?.meetCode || meetCode})…`
                    : isMessengerGroupCall
                    ? `Incoming Messenger Group ${isVideo ? 'Video' : 'Audio'} Call (${
                        incomingSignal?.roomPeers?.length || 2
                      } people)…`
                    : isVideo
                    ? 'Incoming Messenger Video Call…'
                    : 'Incoming Messenger Audio Call…'}
                </p>
              </div>
            ) : spotlightPeer && layoutMode === 'auto' ? (
              /* Spotlight / Presenting Stage + Filmstrip */
              <div className="w-full h-full flex flex-col gap-3">
                <div className="flex-1 min-h-[240px]">
                  <PeerMediaTile
                    peer={spotlightPeer}
                    isSpeakerOn={isSpeakerOn}
                    featured
                    isPinned={pinnedPeerId === spotlightPeer.peerId}
                    onTogglePin={() =>
                      setPinnedPeerId((prev) =>
                        prev === spotlightPeer.peerId ? null : spotlightPeer.peerId
                      )
                    }
                  />
                </div>
                {peerList.length > 1 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 h-32 shrink-0">
                    {peerList
                      .filter((p) => p.peerId !== spotlightPeer.peerId)
                      .map((p) => (
                        <PeerMediaTile
                          key={p.peerId}
                          peer={p}
                          isSpeakerOn={isSpeakerOn}
                          isPinned={pinnedPeerId === p.peerId}
                          onTogglePin={() =>
                            setPinnedPeerId((prev) => (prev === p.peerId ? null : p.peerId))
                          }
                        />
                      ))}
                  </div>
                )}
              </div>
            ) : isScreenSharing ? (
              /* Local User Presenting Screen Stage + Remote Participants */
              <div className="w-full h-full flex flex-col gap-3">
                <div className="relative flex-1 min-h-[230px] rounded-2xl overflow-hidden bg-black border border-[#8AB4F8]/50 flex items-center justify-center">
                  <video
                    ref={localScreenPreviewRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-contain"
                  />
                  <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-[#1877F2] text-white text-xs font-bold flex items-center gap-1.5 shadow-md">
                    <MonitorUp className="w-3.5 h-3.5" />
                    <span>
                      {isJuktoraMeet
                        ? 'You are presenting to everyone'
                        : 'Sharing your screen'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void stopScreenShareInternal(true)}
                    className="absolute bottom-3 right-3 px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shadow-lg"
                  >
                    Stop Sharing
                  </button>
                </div>
                {peerList.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 h-34 shrink-0">
                    {peerList.map((p) => (
                      <PeerMediaTile
                        key={p.peerId}
                        peer={p}
                        isSpeakerOn={isSpeakerOn}
                        isPinned={pinnedPeerId === p.peerId}
                        onTogglePin={() =>
                          setPinnedPeerId((prev) => (prev === p.peerId ? null : p.peerId))
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : isMessenger1on1 && swapLocalRemote && isVideoOn && peerList.length === 1 ? (
              /* Messenger 1:1 Tap-to-Swap View (Self Video Main + Remote Floating PiP) */
              <div className="relative w-full h-full rounded-2xl overflow-hidden bg-black border border-white/10">
                <video
                  ref={localPreviewVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  } ${activeEffectObj.filterClass}`}
                />
                {videoEffect === 'blur' && (
                  <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_85px_30px_rgba(0,0,0,0.45)]" />
                )}
                <button
                  type="button"
                  onClick={() => setSwapLocalRemote(false)}
                  className="absolute bottom-4 right-4 z-25 w-28 h-38 rounded-2xl overflow-hidden border-2 border-[#0084FF] shadow-2xl cursor-pointer"
                  title="Tap to swap back"
                >
                  <PeerMediaTile peer={peerList[0]} isSpeakerOn={isSpeakerOn} />
                </button>
              </div>
            ) : (
              /* Dynamic Responsive Conference Grid */
              <div
                className={`w-full h-full grid gap-3 ${
                  peerList.length <= 1
                    ? 'grid-cols-1'
                    : peerList.length === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : peerList.length <= 4
                    ? 'grid-cols-2'
                    : 'grid-cols-2 sm:grid-cols-3'
                }`}
              >
                {peerList.length > 0 ? (
                  peerList.map((peer) => (
                    <PeerMediaTile
                      key={peer.peerId}
                      peer={peer}
                      isSpeakerOn={isSpeakerOn}
                      featured={peerList.length === 1}
                      isPinned={pinnedPeerId === peer.peerId}
                      onTogglePin={
                        isMessenger1on1
                          ? undefined
                          : () =>
                              setPinnedPeerId((prev) =>
                                prev === peer.peerId ? null : peer.peerId
                              )
                      }
                    />
                  ))
                ) : (
                  <div
                    className={`rounded-2xl border border-white/10 flex flex-col items-center justify-center text-center p-6 ${
                      isJuktoraMeet
                        ? 'bg-[#292A2D]'
                        : 'bg-gradient-to-b from-[#1a2234] to-[#18191a]'
                    }`}
                  >
                    <div className="relative mb-4">
                      {callState === 'ringing' && (
                        <span
                          className={`absolute -inset-3 rounded-full animate-ping ${
                            isJuktoraMeet ? 'bg-emerald-500/20' : 'bg-[#0084FF]/25'
                          }`}
                        />
                      )}
                      <img
                        src={joinExistingMeet ? currentUser.avatar : contact.avatar}
                        alt={headerDisplayTitle}
                        referrerPolicy="no-referrer"
                        className="relative w-24 h-24 rounded-full object-cover ring-4 ring-white/15 shadow-2xl"
                      />
                    </div>
                    <h3 className="text-lg sm:text-xl font-bold">
                      {joinExistingMeet ? headerDisplayTitle : contact.name}
                    </h3>
                    <p
                      className={`text-xs font-medium mt-1 ${
                        isJuktoraMeet ? 'text-emerald-400' : 'text-[#4599FF]'
                      }`}
                    >
                      {callState === 'ended'
                        ? isJuktoraMeet
                          ? 'Juktora Meet ended'
                          : 'Call ended'
                        : isJuktoraMeet && joinExistingMeet
                        ? `Ready in Juktora Meet (${meetCode}) — share code or invite people`
                        : isMessengerGroupCall
                        ? 'Calling group members…'
                        : 'Calling on Messenger…'}
                    </p>
                    {isJuktoraMeet && joinExistingMeet && (
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyMeetCode()}
                          className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy code: {meetCode}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyMeetLink()}
                          className="px-3.5 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Copy link</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSideDrawer('people')}
                          className="px-3.5 py-1.5 rounded-full bg-[#8AB4F8] text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Add people</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Self Camera Floating PiP Preview (Tap to Swap in 1:1 Messenger Call!) */}
            {isVideoOn && !(isMessenger1on1 && swapLocalRemote && peerList.length === 1) && (
              <div
                onClick={() => {
                  if (isMessenger1on1 && peerList.length === 1) {
                    setSwapLocalRemote(true);
                  }
                }}
                className={`absolute bottom-4 right-4 z-25 w-24 h-34 sm:w-30 sm:h-42 rounded-2xl overflow-hidden border-2 border-white/30 shadow-2xl bg-slate-950 ${
                  isMessenger1on1 && peerList.length === 1 ? 'cursor-pointer hover:border-[#0084FF]' : ''
                }`}
                title={isMessenger1on1 ? 'Tap to swap camera view' : undefined}
              >
                <video
                  ref={localPreviewVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  } ${activeEffectObj.filterClass}`}
                />
                {videoEffect === 'blur' && (
                  <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_24px_8px_rgba(0,0,0,0.45)]" />
                )}
                <span className="absolute bottom-1.5 left-2 text-[10px] font-bold bg-black/65 px-1.5 py-0.5 rounded text-white flex items-center gap-1">
                  <span>You</span>
                  {videoEffect !== 'none' && (
                    <span className="text-[9px] text-[#8AB4F8]">· {activeEffectObj.badge}</span>
                  )}
                  {myHandRaised && <span>✋</span>}
                </span>
              </div>
            )}

            {/* Juktora Meet Live Captions (CC) Subtitle Overlay */}
            {isJuktoraMeet && (captionsEnabled || liveCaptionLine) && liveCaptionLine && (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 max-w-[88%] sm:max-w-xl px-4 py-2 rounded-xl bg-black/85 border border-white/15 text-xs sm:text-sm text-white shadow-xl text-center">
                <span className="font-bold text-[#8AB4F8] mr-1.5">
                  {liveCaptionLine.speaker}:
                </span>
                <span>{liveCaptionLine.text}</span>
              </div>
            )}

            {/* Messenger Call Effects / Video Filter Picker Popover */}
            {showEffectsBar && callState !== 'incoming' && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-35 px-3 py-2 rounded-2xl bg-[#292A2D] border border-white/15 shadow-2xl flex items-center gap-1.5 flex-wrap justify-center max-w-[92%]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1.5">
                  Effects:
                </span>
                {VIDEO_EFFECTS.map((ef) => (
                  <button
                    key={ef.id}
                    type="button"
                    onClick={() => {
                      setVideoEffect(ef.id);
                      setShowEffectsBar(false);
                      flashNotice(`Call effect: ${ef.label}`);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                      videoEffect === ef.id
                        ? 'bg-[#0084FF] text-white'
                        : 'bg-white/10 hover:bg-white/20 text-slate-200'
                    }`}
                  >
                    {ef.label}
                  </button>
                ))}
              </div>
            )}

            {/* Emoji Reaction Picker Popover */}
            {showReactionsBar && callState !== 'incoming' && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-35 px-3 py-1.5 rounded-full bg-[#292A2D] border border-white/15 shadow-2xl flex items-center gap-1.5">
                {MEET_REACTION_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => handleSendReaction(em)}
                    className="w-9 h-9 rounded-full hover:bg-white/15 text-xl flex items-center justify-center transition-transform hover:scale-125 active:scale-95 cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {mediaNotice && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-full bg-slate-950/90 border border-white/15 text-xs font-semibold text-amber-300 shadow-lg">
                {mediaNotice}
              </div>
            )}
          </div>

          {/* Right Side Drawer: People / In-Call Chat / Juktora Meet Notes */}
          {sideDrawer !== 'none' && (
            <div className="w-full sm:w-84 bg-[#292A2D] border-l border-white/10 flex flex-col h-full shrink-0 absolute sm:relative inset-0 sm:inset-auto z-40">
              {sideDrawer === 'people' ? (
                <>
                  <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#8AB4F8]" />
                      <h3 className="font-bold text-sm text-white">
                        People ({totalParticipantsCount})
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSideDrawer('none')}
                      className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Juktora Meet Only: Shareable Joining Code & Link + Host Controls */}
                  <div className="p-3 border-b border-white/10 space-y-2">
                    {isJuktoraMeet && (
                      <div className="p-2.5 rounded-xl bg-[#202124] border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                              Joining info · Juktora Meet
                            </p>
                            <p className="text-xs font-mono font-bold text-emerald-400 truncate">
                              {meetCode}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleCopyMeetCode()}
                              className="px-2 py-1 rounded-lg bg-[#8AB4F8]/15 hover:bg-[#8AB4F8]/25 text-[#8AB4F8] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              <span>{codeCopied ? 'Copied' : 'Code'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyMeetLink()}
                              className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Link2 className="w-3 h-3" />
                              <span>{linkCopied ? 'Copied' : 'Link'}</span>
                            </button>
                          </div>
                        </div>

                        {isMeetingAdmin && (
                          <div className="pt-1.5 border-t border-white/10 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleMuteAllPeers}
                              className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                            >
                              <MicOff className="w-3 h-3 text-rose-400" />
                              <span>Mute All</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleToggleLockMeeting}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                isMeetingLocked
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-white/8 hover:bg-white/15 text-slate-200'
                              }`}
                            >
                              {isMeetingLocked ? (
                                <Lock className="w-3 h-3" />
                              ) : (
                                <Unlock className="w-3 h-3" />
                              )}
                              <span>{isMeetingLocked ? 'Unlock' : 'Lock Meet'}</span>
                            </button>
                            {raisedHandsCount > 0 && (
                              <button
                                type="button"
                                onClick={handleLowerAllHands}
                                className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-bold text-amber-300 flex items-center gap-1 cursor-pointer"
                              >
                                <Hand className="w-3 h-3" />
                                <span>Lower All</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Messenger Group Call Admin Quick Controls */}
                    {isMessengerGroupCall && isMeetingAdmin && peerList.length > 0 && (
                      <div className="p-2 rounded-xl bg-[#202124] border border-white/10 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-[#4599FF]" />
                          <span>Host Controls</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleMuteAllPeers}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                        >
                          <MicOff className="w-3 h-3 text-rose-400" />
                          <span>Mute All</span>
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2 bg-[#202124] border border-white/10 rounded-full px-3 py-1.5">
                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        value={inviteSearch}
                        onChange={(e) => setInviteSearch(e.target.value)}
                        placeholder={
                          isJuktoraMeet
                            ? 'Add people to meeting…'
                            : 'Ring or add friends to call…'
                        }
                        className="flex-1 bg-transparent text-xs text-white placeholder-slate-400 outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-3">
                    {/* Raised Hands Section */}
                    {raisedHandsCount > 0 && (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 space-y-1.5">
                        <p className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                          <Hand className="w-3.5 h-3.5" />
                          <span>Raised hands ({raisedHandsCount})</span>
                        </p>
                        {myHandRaised && (
                          <div className="text-xs text-white flex items-center justify-between">
                            <span>You</span>
                            <button
                              type="button"
                              onClick={handleToggleRaiseHand}
                              className="text-[11px] text-amber-300 hover:underline cursor-pointer"
                            >
                              Lower
                            </button>
                          </div>
                        )}
                        {peerList
                          .filter((p) => p.handRaised)
                          .map((p) => (
                            <div
                              key={`hand_${p.peerId}`}
                              className="text-xs text-white flex items-center justify-between"
                            >
                              <span>{p.user.name}</span>
                              <span>✋</span>
                            </div>
                          ))}
                      </div>
                    )}

                    {/* In This Call / Meeting */}
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 px-1">
                        {isJuktoraMeet
                          ? `In meeting (${totalParticipantsCount})`
                          : `In call (${totalParticipantsCount})`}
                      </p>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between p-2 rounded-xl bg-white/5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={currentUser.avatar}
                              alt=""
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">
                                {currentUser.name} (You)
                              </p>
                              <p className="text-[10px] text-emerald-400">
                                {isMeetingAdmin ? 'Host / active' : 'Active'}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 text-slate-300">
                            {isMuted ? (
                              <MicOff className="w-3.5 h-3.5 text-rose-400" />
                            ) : (
                              <Mic className="w-3.5 h-3.5 text-emerald-400" />
                            )}
                          </div>
                        </div>

                        {peerList.map((p) => (
                          <div
                            key={p.peerId}
                            className="flex items-center justify-between p-2 rounded-xl bg-white/5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={p.user.avatar}
                                alt=""
                                className="w-8 h-8 rounded-full object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-white truncate">
                                  {p.user.name}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {p.status === 'connected'
                                    ? p.screenShareOn
                                      ? 'Presenting screen'
                                      : 'Connected'
                                    : 'Ringing…'}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setPinnedPeerId((prev) =>
                                    prev === p.peerId ? null : p.peerId
                                  )
                                }
                                className={`p-1.5 rounded-full cursor-pointer ${
                                  pinnedPeerId === p.peerId
                                    ? 'bg-[#8AB4F8] text-slate-950'
                                    : 'hover:bg-white/10 text-slate-300'
                                }`}
                                title="Pin to stage"
                              >
                                <Pin className="w-3.5 h-3.5" />
                              </button>
                              {isMeetingAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void broadcastMeetEventToAllPeers(
                                        { forceMute: true },
                                        p.peerId
                                      );
                                      flashNotice(`Muted ${p.user.name}`);
                                    }}
                                    className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 cursor-pointer"
                                    title={`Mute ${p.user.name}`}
                                  >
                                    <MicOff className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleKickPeer(p.peerId, p.user.name)}
                                    className="p-1.5 rounded-full hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                                    title={`Remove ${p.user.name}`}
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Add / Ring More People */}
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 px-1">
                        {isJuktoraMeet ? 'Invite to meeting' : 'Ring / Add to call'}
                      </p>
                      <div className="space-y-1">
                        {invitableUsers.slice(0, 20).map((person) => (
                          <div
                            key={person.id}
                            className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-white/5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={person.avatar}
                                alt={person.name}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-white truncate">
                                  {person.name}
                                </p>
                                <p className="text-[10px] text-slate-400 truncate">
                                  {person.isActive ? 'Active now' : `@${person.username}`}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleAddPersonToMeeting(person)}
                              className="px-3 py-1 rounded-full bg-[#8AB4F8] hover:brightness-105 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              {!isJuktoraMeet && <Bell className="w-3 h-3" />}
                              <span>{isJuktoraMeet ? 'Invite' : 'Ring'}</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : sideDrawer === 'notes' ? (
                /* Juktora Meet Shared Meeting Notes Drawer */
                <>
                  <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-emerald-400" />
                      <h3 className="font-bold text-sm text-white">Meeting Notes</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSideDrawer('none')}
                      className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="px-3.5 py-2 bg-white/5 text-[11px] text-slate-300 border-b border-white/10">
                    Shared agenda & action items synced with everyone in Juktora Meet.
                  </div>
                  <div className="flex-1 p-3 flex flex-col gap-2">
                    <textarea
                      value={meetNotes}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMeetNotes(val);
                        void broadcastMeetEventToAllPeers({ meetNoteText: val });
                      }}
                      placeholder="Write agenda, key points, or action items here..."
                      className="flex-1 w-full bg-[#202124] border border-white/15 rounded-2xl p-3 text-xs text-white placeholder-slate-500 outline-hidden focus:border-emerald-400 resize-none leading-relaxed"
                    />
                  </div>
                </>
              ) : (
                /* In-Call Messages Drawer */
                <>
                  <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[#8AB4F8]" />
                      <h3 className="font-bold text-sm text-white">In-call messages</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSideDrawer('none')}
                      className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="px-3.5 py-2 bg-white/5 text-[11px] text-slate-300 border-b border-white/10">
                    {isJuktoraMeet
                      ? 'Messages are visible to everyone in the Meet.'
                      : resolvedGroupConvId
                      ? 'Messages are also sent to your Messenger group chat.'
                      : 'Messages are also sent to your Messenger chat.'}
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                    {meetChatMessages.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-10">
                        No messages yet. Send a quick message without leaving the call.
                      </p>
                    ) : (
                      meetChatMessages.map((msg) => {
                        const mine = msg.senderId === currentUser.id;
                        return (
                          <div key={msg.id} className="space-y-0.5">
                            <div className="flex items-baseline gap-2">
                              <span className="text-xs font-bold text-white">
                                {mine ? 'You' : msg.senderName}
                              </span>
                              <span className="text-[10px] text-slate-400">{msg.createdAt}</span>
                            </div>
                            <p className="text-xs text-slate-200 bg-[#202124] px-3 py-2 rounded-xl break-words">
                              {msg.text}
                            </p>
                          </div>
                        );
                      })
                    )}
                    <div ref={meetChatEndRef} />
                  </div>

                  <form
                    onSubmit={handleSendMeetChat}
                    className="p-3 border-t border-white/10 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={meetChatInput}
                      onChange={(e) => setMeetChatInput(e.target.value)}
                      placeholder="Send a message…"
                      className="flex-1 bg-[#202124] border border-white/15 rounded-full px-3.5 py-2 text-xs text-white placeholder-slate-400 outline-hidden focus:border-[#8AB4F8]"
                    />
                    <button
                      type="submit"
                      disabled={!meetChatInput.trim()}
                      className="w-9 h-9 rounded-full bg-[#8AB4F8] disabled:opacity-40 text-slate-950 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </div>

        {/* Bottom Mode-Aware Control Bar */}
        <div className="relative z-20 px-3 sm:px-5 py-3 bg-[#202124] border-t border-white/10 shrink-0">
          {callState === 'incoming' ? (
            <div className="flex items-center justify-center gap-10">
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleHangup(false)}
                  className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-xl transition-transform active:scale-95 cursor-pointer"
                >
                  <PhoneOff className="w-6 h-6" />
                </button>
                <span className="text-xs text-slate-300 font-semibold">Decline</span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleAcceptIncomingCall()}
                  className="w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-xl ring-4 ring-emerald-500/30 transition-transform active:scale-95 cursor-pointer"
                >
                  <PhoneCall className="w-6 h-6" />
                </button>
                <span className="text-xs text-emerald-300 font-bold">Answer</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 sm:gap-2.5 flex-wrap">
              {/* 1. Mic */}
              <button
                type="button"
                onClick={handleToggleMute}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  isMuted
                    ? 'bg-rose-500 text-white shadow-lg'
                    : 'bg-[#3C4043] hover:bg-[#4A4E51] text-white'
                }`}
                title={isMuted ? 'Turn on microphone' : 'Turn off microphone'}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {/* 2. Camera */}
              <button
                type="button"
                onClick={() => void handleToggleCamera()}
                disabled={callState !== 'connected'}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 ${
                  isVideoOn
                    ? 'bg-[#8AB4F8] text-slate-950 shadow-lg'
                    : 'bg-[#3C4043] hover:bg-[#4A4E51] text-white'
                }`}
                title={isVideoOn ? 'Turn off camera' : 'Turn on camera'}
              >
                {isVideoOn ? <VideoIcon className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>

              {/* 2B. Flip Camera (Front / Back) when camera is ON */}
              {isVideoOn && (
                <button
                  type="button"
                  onClick={() => void handleFlipCamera()}
                  className="w-11 h-11 rounded-full bg-[#3C4043] hover:bg-[#4A4E51] text-white flex items-center justify-center transition-all cursor-pointer"
                  title="Switch Front / Back Camera"
                >
                  <SwitchCamera className="w-5 h-5" />
                </button>
              )}

              {/* 3. Call Effects & Background Filter (Messenger + Meet) */}
              <button
                type="button"
                onClick={() => {
                  setShowReactionsBar(false);
                  setShowEffectsBar((prev) => !prev);
                }}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  showEffectsBar || videoEffect !== 'none'
                    ? 'bg-[#A033FF] text-white shadow-lg'
                    : 'bg-[#3C4043] hover:bg-[#4A4E51] text-white'
                }`}
                title="Video Effects & Filters"
              >
                <Sparkles className="w-5 h-5" />
              </button>

              {/* 4. Live Captions (CC) — Juktora Meet Feature */}
              {isJuktoraMeet && (
                <button
                  type="button"
                  onClick={handleToggleCaptions}
                  className={`w-11 h-11 rounded-full flex items-center justify-center text-xs font-extrabold transition-all cursor-pointer ${
                    captionsEnabled
                      ? 'bg-[#8AB4F8] text-slate-950'
                      : 'bg-[#3C4043] hover:bg-[#4A4E51] text-white'
                  }`}
                  title="Turn on/off live captions (CC)"
                >
                  CC
                </button>
              )}

              {/* 5. Emoji Reactions */}
              <button
                type="button"
                onClick={() => {
                  setShowEffectsBar(false);
                  setShowReactionsBar((prev) => !prev);
                }}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  showReactionsBar
                    ? 'bg-[#8AB4F8] text-slate-950'
                    : 'bg-[#3C4043] hover:bg-[#4A4E51] text-white'
                }`}
                title="Send a reaction"
              >
                <Smile className="w-5 h-5" />
              </button>

              {/* 6. Share / Present Screen (Available in 1:1, Group, and Juktora Meet!) */}
              <button
                type="button"
                onClick={() => void handleToggleScreenShare()}
                disabled={callState !== 'connected'}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 ${
                  isScreenSharing
                    ? 'bg-emerald-500 text-white ring-2 ring-emerald-300/60 shadow-lg'
                    : 'bg-[#3C4043] hover:bg-[#4A4E51] text-white'
                }`}
                title={
                  isScreenSharing
                    ? 'Stop sharing screen'
                    : isJuktoraMeet
                    ? 'Present screen now'
                    : 'Share screen'
                }
              >
                {isScreenSharing ? (
                  <MonitorOff className="w-5 h-5" />
                ) : (
                  <MonitorUp className="w-5 h-5" />
                )}
              </button>

              {/* 7. Raise Hand (Juktora Meet & Messenger Group Call) */}
              {(isJuktoraMeet || isMessengerGroupCall) && (
                <button
                  type="button"
                  onClick={handleToggleRaiseHand}
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                    myHandRaised
                      ? 'bg-amber-400 text-slate-950 shadow-lg'
                      : 'bg-[#3C4043] hover:bg-[#4A4E51] text-white'
                  }`}
                  title={myHandRaised ? 'Lower hand' : 'Raise hand'}
                >
                  <Hand className="w-5 h-5" />
                </button>
              )}

              {/* 8. Shared Meeting Notes (Juktora Meet Feature) */}
              {isJuktoraMeet && (
                <button
                  type="button"
                  onClick={() => setSideDrawer((prev) => (prev === 'notes' ? 'none' : 'notes'))}
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                    sideDrawer === 'notes'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-[#3C4043] hover:bg-[#4A4E51] text-white'
                  }`}
                  title="Meeting Notes"
                >
                  <FileText className="w-5 h-5" />
                </button>
              )}

              {/* 9. In-Call Chat Drawer */}
              <button
                type="button"
                onClick={() => setSideDrawer((prev) => (prev === 'chat' ? 'none' : 'chat'))}
                className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  sideDrawer === 'chat'
                    ? 'bg-[#8AB4F8] text-slate-950'
                    : 'bg-[#3C4043] hover:bg-[#4A4E51] text-white'
                }`}
                title="In-call messages"
              >
                <MessageSquare className="w-5 h-5" />
                {unreadMeetChatCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4.5 h-4.5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadMeetChatCount}
                  </span>
                )}
              </button>

              {/* 10. Speaker Output */}
              <button
                type="button"
                onClick={() => setIsSpeakerOn((prev) => !prev)}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  isSpeakerOn
                    ? 'bg-[#3C4043] hover:bg-[#4A4E51] text-white'
                    : 'bg-white/10 text-slate-400 hover:bg-white/20'
                }`}
                title={isSpeakerOn ? 'Mute speaker' : 'Unmute speaker'}
              >
                {isSpeakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </button>

              {/* 11. Exit Actions:
                  - 1:1 Call: Single End Call button
                  - Group Call / Juktora Meet Admin: Leave AND End Call/Meeting
                  - Group Call / Juktora Meet Member: Single Leave button */}
              {isMessenger1on1 ? (
                <button
                  type="button"
                  onClick={() => void handleHangup(true)}
                  className="px-4 h-11 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xl shadow-rose-600/30 transition-transform active:scale-95 cursor-pointer"
                  title={isBn ? 'কল শেষ করুন' : 'End call'}
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>{isBn ? 'শেষ করুন' : 'End'}</span>
                </button>
              ) : isMeetingAdmin ? (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => void handleHangup(false)}
                    className="px-3.5 h-11 rounded-full bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg transition-transform active:scale-95 cursor-pointer"
                    title={isBn ? 'লিভ নিন (চলু থাকবে)' : 'Leave (continues for others)'}
                  >
                    <PhoneOff className="w-4 h-4 text-amber-400" />
                    <span>{isBn ? 'লিভ' : 'Leave'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleHangup(true)}
                    className="px-3.5 h-11 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xl shadow-rose-600/40 transition-transform active:scale-95 cursor-pointer"
                    title={
                      isJuktoraMeet
                        ? isBn
                          ? 'মিটিং শেষ করুন (সবার জন্য বন্ধ)'
                          : 'End meeting for everyone'
                        : isBn
                        ? 'কল শেষ করুন (সবার জন্য বন্ধ)'
                        : 'End call for everyone'
                    }
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>
                      {isJuktoraMeet
                        ? isBn
                          ? 'মিটিং শেষ করুন'
                          : 'End Meeting'
                        : isBn
                        ? 'কল শেষ করুন'
                        : 'End Call'}
                    </span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleHangup(false)}
                  className="px-4 h-11 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xl shadow-rose-600/30 transition-transform active:scale-95 cursor-pointer"
                  title={isBn ? 'লিভ নিন' : 'Leave'}
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>{isBn ? 'লিভ' : 'Leave'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
