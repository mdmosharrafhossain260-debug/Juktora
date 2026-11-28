import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Radio,
  Eye,
  Heart,
  Send,
  Video,
  Mic,
  MicOff,
  VideoOff,
  RefreshCw,
  Check,
  Globe,
  Users,
  Sliders,
  AlertCircle,
  Camera,
  Monitor,
  MonitorOff,
  Crop,
  Maximize2,
} from 'lucide-react';
import { User } from '../types';
import { db } from '../services/db';
import { FacebookStarIcon } from './FacebookIcons';
import { StarsModal } from './StarsModal';

interface LiveBroadcastModalProps {
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
}

interface LiveComment {
  id: string;
  userId?: string;
  user: string;
  userAvatar?: string;
  text: string;
}

interface FloatingReaction {
  id: string;
  emoji: string;
}

export const LiveBroadcastModal: React.FC<LiveBroadcastModalProps> = ({
  currentUser,
  isOpen,
  onClose,
}) => {
  const lang = db.getLanguage();
  const isBn = lang === 'bn';

  const [isLive, setIsLive] = useState(false);
  const [liveSessionId, setLiveSessionId] = useState(() => `live_${Date.now()}`);
  const [liveTitle, setLiveTitle] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'friends'>('public');

  const [viewerCount, setViewerCount] = useState(0);
  const [peakViewers, setPeakViewers] = useState(0);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [commentInput, setCommentInput] = useState('');

  // Camera & Microphone hardware states
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCamOn, setIsCamOn] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraReady, setCameraReady] = useState(false);
  const [micReady, setMicReady] = useState(false);
  const [micLevel, setMicLevel] = useState(0); // 0 - 100 real WebAudio mic input level
  const [permissionError, setPermissionError] = useState<string>('');
  const [isInitializingMedia, setIsInitializingMedia] = useState(false);

  // Device lists for multi-cam / multi-mic selection
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState<string>('');
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState<string>('');
  const [showDeviceMenu, setShowDeviceMenu] = useState(false);

  // Screen Share & Live Screen Customization States
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [screenAspect, setScreenAspect] = useState<'fit' | 'cover' | '16_9' | '4_3'>('fit');
  const [enableScreenPiP, setEnableScreenPiP] = useState(true);
  const [showScreenCustomizeMenu, setShowScreenCustomizeMenu] = useState(false);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const [endedMessage, setEndedMessage] = useState(false);
  const [isSavingReplay, setIsSavingReplay] = useState(false);
  const [confirmEndLive, setConfirmEndLive] = useState(false);
  const [showStarsModal, setShowStarsModal] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fallbackStreamRef = useRef<MediaStream | null>(null);
  const liveStartedAtMsRef = useRef<number>(0);
  const liveMicLevelRef = useRef<number>(0);
  const liveTitleRef = useRef<string>('');
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordedSizeBytesRef = useRef<number>(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserAnimRef = useRef<number | null>(null);
  const seenReactionIdsRef = useRef<Set<string>>(new Set());
  const commentsEndRef = useRef<HTMLDivElement>(null);

  const stopAudioMeter = useCallback(() => {
    if (analyserAnimRef.current !== null) {
      cancelAnimationFrame(analyserAnimRef.current);
      analyserAnimRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const startAudioMeter = useCallback(
    (stream: MediaStream) => {
      stopAudioMeter();
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        setMicReady(false);
        return;
      }
      setMicReady(true);
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.75;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateMeter = () => {
          if (!audioContextRef.current) return;
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          const normalized = Math.min(100, Math.round((avg / 95) * 100));
          liveMicLevelRef.current = normalized;
          setMicLevel(normalized);
          analyserAnimRef.current = requestAnimationFrame(updateMeter);
        };
        analyserAnimRef.current = requestAnimationFrame(updateMeter);
      } catch {
        // Web Audio meter optional fallback
      }
    },
    [stopAudioMeter]
  );

  const stopFallbackCanvasStream = useCallback(() => {
    if (fallbackIntervalRef.current) {
      clearInterval(fallbackIntervalRef.current);
      fallbackIntervalRef.current = null;
    }
    if (fallbackStreamRef.current) {
      fallbackStreamRef.current.getVideoTracks().forEach((t) => t.stop());
      fallbackStreamRef.current = null;
    }
  }, []);

  const stopAllMedia = useCallback(() => {
    stopAudioMeter();
    stopFallbackCanvasStream();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setMicReady(false);
  }, [stopAudioMeter, stopFallbackCanvasStream]);

  const attachStreamToVideo = useCallback((stream: MediaStream | null) => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.srcObject !== stream) {
      vid.srcObject = stream;
    }
    if (stream && stream.getVideoTracks().length > 0) {
      vid.play().catch(() => {});
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices.filter((d) => d.kind === 'videoinput');
      const auds = devices.filter((d) => d.kind === 'audioinput');
      setVideoDevices(vids);
      setAudioDevices(auds);
    } catch {}
  }, []);

  const initCameraAndMic = useCallback(
    async (opts?: {
      nextFacing?: 'user' | 'environment';
      videoDeviceId?: string;
      audioDeviceId?: string;
    }) => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setPermissionError(
          isBn
            ? 'আপনার ব্রাউজারে ক্যামেরা ও মাইক্রোফোন সাপোর্ট করছে না (HTTPS বা আধুনিক ব্রাউজার ব্যবহার করুন)।'
            : 'Camera & Microphone are not supported in this browser context.'
        );
        return;
      }

      setIsInitializingMedia(true);
      setPermissionError('');

      const targetFacing = opts?.nextFacing ?? facingMode;
      const vidId = opts?.videoDeviceId ?? selectedVideoDeviceId;
      const audId = opts?.audioDeviceId ?? selectedAudioDeviceId;

      const videoConstraints: MediaTrackConstraints = vidId
        ? { deviceId: { exact: vidId }, width: { ideal: 1280 }, height: { ideal: 720 } }
        : { facingMode: { ideal: targetFacing }, width: { ideal: 1280 }, height: { ideal: 720 } };

      const audioConstraints: MediaTrackConstraints = audId
        ? {
            deviceId: { exact: audId },
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          }
        : {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          };

      let newStream: MediaStream | null = null;
      let camOk = false;
      let micOk = false;

      // 1. Try combined Camera + Microphone first
      try {
        newStream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: audioConstraints,
        });
        camOk = newStream.getVideoTracks().length > 0;
        micOk = newStream.getAudioTracks().length > 0;
      } catch (bothErr: any) {
        // 2. Fallback: Try Camera only (in case no mic is plugged in)
        try {
          newStream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false,
          });
          camOk = newStream.getVideoTracks().length > 0;
        } catch {
          // 3. Fallback: Try Microphone only (audio live room if no webcam)
          try {
            newStream = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: audioConstraints,
            });
            micOk = newStream.getAudioTracks().length > 0;
          } catch (finalErr: any) {
            const errName = finalErr?.name || bothErr?.name || '';
            if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
              setPermissionError(
                isBn
                  ? 'ক্যামেরা ও মাইক্রোফোন পারমিশন ব্লক করা আছে। ব্রাউজারের অ্যাড্রেস বার থেকে Allow করে "আবার চেষ্টা করুন" চাপুন।'
                  : 'Camera & Microphone permission was blocked. Please allow access in your browser bar and tap Retry.'
              );
            } else {
              setPermissionError(
                isBn
                  ? 'ক্যামেরা বা মাইক্রোফোন পাওয়া যায়নি। ডিভাইস সংযুক্ত আছে কি না দেখুন।'
                  : 'No accessible camera or microphone found on this device.'
              );
            }
          }
        }
      }

      if (newStream) {
        // Stop old stream tracks before replacing
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        // Respect current mute/cam toggle states
        newStream.getAudioTracks().forEach((t) => {
          t.enabled = isMicOn;
        });
        newStream.getVideoTracks().forEach((t) => {
          t.enabled = isCamOn;
        });

        mediaStreamRef.current = newStream;
        setCameraReady(camOk);
        setMicReady(micOk);
        attachStreamToVideo(newStream);

        if (micOk) {
          startAudioMeter(newStream);
        } else {
          stopAudioMeter();
        }

        const activeVidTrack = newStream.getVideoTracks()[0];
        if (activeVidTrack?.getSettings()?.deviceId) {
          setSelectedVideoDeviceId(activeVidTrack.getSettings().deviceId || '');
        }
        const activeAudTrack = newStream.getAudioTracks()[0];
        if (activeAudTrack?.getSettings()?.deviceId) {
          setSelectedAudioDeviceId(activeAudTrack.getSettings().deviceId || '');
        }

        await refreshDevices();
      }

      setIsInitializingMedia(false);
    },
    [
      attachStreamToVideo,
      facingMode,
      isBn,
      isCamOn,
      isMicOn,
      refreshDevices,
      selectedAudioDeviceId,
      selectedVideoDeviceId,
      startAudioMeter,
      stopAudioMeter,
    ]
  );

  // Open / close lifecycle
  useEffect(() => {
    if (!isOpen) {
      stopAllMedia();
      setIsLive(false);
      setDurationSeconds(0);
      setViewerCount(0);
      setPeakViewers(0);
      setComments([]);
      setFloatingReactions([]);
      setConfirmEndLive(false);
      setShowDeviceMenu(false);
      seenReactionIdsRef.current.clear();
      return;
    }

    const freshId = `live_${Date.now()}`;
    setLiveSessionId(freshId);
    setIsMicOn(true);
    setIsCamOn(true);
    void initCameraAndMic({ nextFacing: 'user', videoDeviceId: '', audioDeviceId: '' });

    return () => {
      stopAllMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Ensure video element stays bound whenever cameraReady / isCamOn changes
  useEffect(() => {
    if (isOpen && mediaStreamRef.current) {
      attachStreamToVideo(mediaStreamRef.current);
    }
  }, [isOpen, cameraReady, isCamOn, isLive, attachStreamToVideo]);

  // Auto-scroll live comments
  useEffect(() => {
    commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [comments.length]);

  const captureVideoSnapshot = useCallback((maxW = 480, quality = 0.55): string | undefined => {
    const vid = videoRef.current;
    if (!vid || !cameraReady || !isCamOn || vid.readyState < 2 || vid.videoWidth === 0) {
      return undefined;
    }
    try {
      if (!captureCanvasRef.current) {
        captureCanvasRef.current = document.createElement('canvas');
      }
      const canvas = captureCanvasRef.current;
      const ratio = vid.videoHeight / vid.videoWidth;
      canvas.width = maxW;
      canvas.height = Math.max(180, Math.round(maxW * ratio));
      const ctx = canvas.getContext('2d');
      if (!ctx) return undefined;
      ctx.save();
      if (facingMode === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      ctx.restore();
      return canvas.toDataURL('image/jpeg', quality);
    } catch {
      return undefined;
    }
  }, [cameraReady, facingMode, isCamOn]);

  const spawnFloatingEmoji = useCallback((emoji: string, id?: string) => {
    const reactId = id || `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (seenReactionIdsRef.current.has(reactId)) return;
    seenReactionIdsRef.current.add(reactId);
    setFloatingReactions((prev) => [...prev.slice(-12), { id: reactId, emoji }]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((item) => item.id !== reactId));
    }, 2200);
  }, []);

  // Real-time duration timer + server heartbeat when Live
  useEffect(() => {
    if (!isLive) return;

    const timer = setInterval(() => {
      setDurationSeconds((s) => s + 1);
    }, 1000);

    const pushHeartbeat = async () => {
      try {
        const frame = captureVideoSnapshot(480, 0.52);
        const stars = db.getMediaStars(liveSessionId).count;
        const resp = await fetch('/api/live/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            streamId: liveSessionId,
            isCamOn: cameraReady && isCamOn,
            isMicOn: micReady && isMicOn,
            title: liveTitle,
            starsCount: stars,
            latestFrameDataUrl: frame,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data?.stream) {
            setViewerCount(Number(data.stream.viewerCount) || 0);
            setPeakViewers((prev) => Math.max(prev, Number(data.stream.peakViewers) || 0));
            if (Array.isArray(data.stream.comments)) {
              setComments(data.stream.comments);
            }
            if (Array.isArray(data.stream.recentReactions)) {
              for (const r of data.stream.recentReactions) {
                if (r && r.id) {
                  spawnFloatingEmoji(r.emoji || '❤️', r.id);
                }
              }
            }
          }
        }
      } catch {}
    };

    void pushHeartbeat();
    const hbInterval = setInterval(pushHeartbeat, 2000);

    return () => {
      clearInterval(timer);
      clearInterval(hbInterval);
    };
  }, [
    isLive,
    liveSessionId,
    cameraReady,
    isCamOn,
    micReady,
    isMicOn,
    liveTitle,
    captureVideoSnapshot,
    spawnFloatingEmoji,
  ]);

  if (!isOpen) return null;

  const buildLiveRecordingStream = (): MediaStream | null => {
    const activeCamTracks =
      mediaStreamRef.current
        ?.getVideoTracks()
        .filter((t) => t.readyState === 'live' && t.enabled) || [];

    if (activeCamTracks.length > 0 && mediaStreamRef.current) {
      return mediaStreamRef.current;
    }

    // Fallback animated studio canvas stream so Live broadcasts ALWAYS produce a real playable video post
    // even when camera is toggled off or no physical webcam is connected!
    try {
      stopFallbackCanvasStream();
      const canvas = fallbackCanvasRef.current || document.createElement('canvas');
      fallbackCanvasRef.current = canvas;
      canvas.width = 480;
      canvas.height = 854;
      const ctx = canvas.getContext('2d');
      if (!ctx || typeof canvas.captureStream !== 'function') {
        return mediaStreamRef.current;
      }

      const drawStageFrame = () => {
        const w = canvas.width;
        const h = canvas.height;
        const elapsedSec = Math.max(0, Math.floor((Date.now() - liveStartedAtMsRef.current) / 1000));
        const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
        const ss = String(elapsedSec % 60).padStart(2, '0');
        const pulse = (Math.sin(Date.now() / 280) + 1) / 2;
        const level = liveMicLevelRef.current;

        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(0.5, '#1e1b4b');
        grad.addColorStop(1, '#090d16');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Animated audio-reactive rings
        const cx = w / 2;
        const cy = h * 0.43;
        const baseR = 78 + (level / 100) * 32 + pulse * 10;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR + 26, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(228, 30, 63, 0.16)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(24, 119, 242, 0.25)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, 62, 0, Math.PI * 2);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        // Host Initials inside center emblem
        const initials = (currentUser.name || 'J')
          .split(' ')
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 36px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials, cx, cy);

        // Top LIVE badge + Timer
        ctx.fillStyle = '#E41E3F';
        ctx.fillRect(28, 32, 86, 34);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('● LIVE', 71, 49);

        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(124, 32, 82, 34);
        ctx.fillStyle = '#fcd34d';
        ctx.font = 'bold 15px monospace';
        ctx.fillText(`${mm}:${ss}`, 165, 49);

        // Host name & Broadcast title
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText(currentUser.name, cx, cy + 118);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '16px sans-serif';
        ctx.fillText(`@${currentUser.username} · Juktora Live`, cx, cy + 148);

        const caption = (liveTitleRef.current || `${currentUser.name} is Live on Juktora`).slice(0, 44);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText(caption, cx, h - 90);
      };

      liveStartedAtMsRef.current = Date.now();
      liveTitleRef.current = liveTitle.trim();
      drawStageFrame();
      fallbackIntervalRef.current = setInterval(drawStageFrame, 66);

      const canvasVideoStream = canvas.captureStream(15);
      const audioTracks = mediaStreamRef.current?.getAudioTracks() || [];
      const combined = new MediaStream([
        ...canvasVideoStream.getVideoTracks(),
        ...audioTracks,
      ]);
      fallbackStreamRef.current = combined;
      return combined;
    } catch {
      return mediaStreamRef.current;
    }
  };

  const handleGoLive = async () => {
    if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume().catch(() => {});
    }

    liveStartedAtMsRef.current = Date.now();
    liveTitleRef.current = liveTitle.trim();

    // Start real MediaRecorder on Camera/Canvas + Microphone stream for permanent Live Video post
    recordedChunksRef.current = [];
    recordedSizeBytesRef.current = 0;
    const recordingStream = buildLiveRecordingStream();
    if (recordingStream && typeof MediaRecorder !== 'undefined') {
      try {
        const mimeCandidates = [
          'video/webm;codecs=vp8,opus',
          'video/webm',
          'video/mp4',
        ];
        const supportedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
        const recorder = supportedMime
          ? new MediaRecorder(recordingStream, {
              mimeType: supportedMime,
              videoBitsPerSecond: 650_000,
              audioBitsPerSecond: 64_000,
            })
          : new MediaRecorder(recordingStream);

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recordedChunksRef.current.push(ev.data);
            recordedSizeBytesRef.current += ev.data.size;
          }
        };
        recorder.start(1000);
        mediaRecorderRef.current = recorder;
      } catch {
        mediaRecorderRef.current = null;
      }
    }

    const initialFrame = captureVideoSnapshot(480, 0.58);
    setIsLive(true);
    setDurationSeconds(0);

    try {
      await fetch('/api/live/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: liveSessionId,
          hostId: currentUser.id,
          hostName: currentUser.name,
          hostUsername: currentUser.username,
          hostAvatar: currentUser.avatar,
          hostCover: currentUser.coverPhoto,
          hostVerified: Boolean(currentUser.isVerified),
          hostBadgeType: currentUser.verifiedBadgeType,
          title:
            liveTitle.trim() ||
            (isBn ? `${currentUser.name} লাইভে আছেন 🔴` : `${currentUser.name} is Live 🔴`),
          privacy,
          isCamOn: cameraReady && isCamOn,
          isMicOn: micReady && isMicOn,
          latestFrameDataUrl: initialFrame,
          starsCount: 0,
        }),
      });
    } catch {}
  };

  const toggleMic = () => {
    const next = !isMicOn;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = next;
      });
    }
    setIsMicOn(next);
  };

  const toggleCam = () => {
    const next = !isCamOn;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = next;
      });
    }
    setIsCamOn(next);
  };

  const handleFlipCamera = async () => {
    if (videoDevices.length > 1 && selectedVideoDeviceId) {
      const idx = videoDevices.findIndex((d) => d.deviceId === selectedVideoDeviceId);
      const nextDev = videoDevices[(idx + 1) % videoDevices.length];
      setSelectedVideoDeviceId(nextDev.deviceId);
      await initCameraAndMic({ videoDeviceId: nextDev.deviceId });
    } else {
      const nextFacing = facingMode === 'user' ? 'environment' : 'user';
      setFacingMode(nextFacing);
      setSelectedVideoDeviceId('');
      await initCameraAndMic({ nextFacing, videoDeviceId: '' });
    }
  };

  const handleToggleScreenShare = async () => {
    if (isSharingScreen) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      setIsSharingScreen(false);
      setShowScreenCustomizeMenu(false);
      await initCameraAndMic();
      return;
    }

    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setPermissionError(
          isBn
            ? 'আপনার ব্রাউজারে স্ক্রিন শেয়ার সমর্থন করে না।'
            : 'Screen share is not supported in this browser context.'
        );
        return;
      }

      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: ({ cursor: 'always' } as any),
        audio: true,
      });

      screenStreamRef.current = screenStream;
      setIsSharingScreen(true);
      setShowScreenCustomizeMenu(true);

      const videoTrack = screenStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          setIsSharingScreen(false);
          setShowScreenCustomizeMenu(false);
          void initCameraAndMic();
        };
      }

      const currentAudioTrack = mediaStreamRef.current?.getAudioTracks()[0];
      const combinedTracks = [...screenStream.getVideoTracks()];
      if (currentAudioTrack) {
        combinedTracks.push(currentAudioTrack);
      } else if (screenStream.getAudioTracks().length > 0) {
        combinedTracks.push(screenStream.getAudioTracks()[0]);
      }

      const combined = new MediaStream(combinedTracks);
      mediaStreamRef.current = combined;
      setCameraReady(true);
      attachStreamToVideo(combined);
    } catch (err: any) {
      if (err?.name !== 'NotAllowedError') {
        console.warn('Screen share failed', err);
      }
    }
  };

  const handleSendLiveComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = commentInput.trim();
    if (!text) return;
    setCommentInput('');

    const optimistic: LiveComment = {
      id: `local_c_${Date.now()}`,
      userId: currentUser.id,
      user: currentUser.name,
      userAvatar: currentUser.avatar,
      text,
    };
    setComments((prev) => [...prev, optimistic]);

    try {
      const resp = await fetch('/api/live/comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamId: liveSessionId,
          userId: currentUser.id,
          user: currentUser.name,
          userAvatar: currentUser.avatar,
          text,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data?.stream?.comments)) {
          setComments(data.stream.comments);
        }
      }
    } catch {}
  };

  const handleSendReaction = async (emoji = '❤️') => {
    spawnFloatingEmoji(emoji);
    try {
      await fetch('/api/live/react', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streamId: liveSessionId,
          userId: currentUser.id,
          emoji,
        }),
      });
    } catch {}
  };

  const handleEndLive = async () => {
    if (isSavingReplay) return;
    setIsSavingReplay(true);
    setConfirmEndLive(false);

    // Capture a clean snapshot frame before stopping camera tracks
    const finalSnapshot = captureVideoSnapshot(840, 0.82);

    // Flush & stop recorder to collect full recorded video+audio blob
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        const rec = mediaRecorderRef.current!;
        const safetyTimer = setTimeout(() => resolve(), 2500);
        rec.onstop = () => {
          clearTimeout(safetyTimer);
          resolve();
        };
        try {
          if (rec.state === 'recording' && typeof rec.requestData === 'function') {
            rec.requestData();
          }
          rec.stop();
        } catch {
          clearTimeout(safetyTimer);
          resolve();
        }
      });
    }
    mediaRecorderRef.current = null;

    let uploadedVideoUrl: string | undefined;
    if (recordedChunksRef.current.length > 0 && recordedSizeBytesRef.current > 0) {
      try {
        const rawMime = recordedChunksRef.current[0]?.type || 'video/webm';
        const cleanMime = rawMime.startsWith('video/') ? rawMime : 'video/webm';
        const ext = cleanMime.includes('mp4') ? 'mp4' : 'webm';
        const replayBlob = new Blob(recordedChunksRef.current, { type: cleanMime });
        uploadedVideoUrl = await db.uploadMediaFile(
          replayBlob,
          `live_${liveSessionId}.${ext}`
        );
      } catch {
        uploadedVideoUrl = undefined;
      }
    }

    // End live session on server
    try {
      await fetch('/api/live/end', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ streamId: liveSessionId }),
      });
    } catch {}

    stopAllMedia();

    const liveStars = db.getMediaStars(liveSessionId);
    const totalReachedViewers = Math.max(peakViewers, viewerCount);
    const effectiveSecs = Math.max(1, durationSeconds);
    const formattedDur = formatDuration(effectiveSecs);
    const captionHeader = liveTitle.trim()
      ? `🔴 ${liveTitle.trim()}\n`
      : `🔴 ${isBn ? 'যুক্তরায় লাইভ ভিডিও' : 'Broadcasted Live on Juktora!'}\n`;

    const replayMediaUrl =
      uploadedVideoUrl || finalSnapshot || currentUser.coverPhoto || currentUser.avatar;
    const replayMediaType: 'video' | 'image' = uploadedVideoUrl ? 'video' : 'image';

    const createdPost = db.createPost({
      content: `${captionHeader}${currentUser.name} was live for ${formattedDur}${
        totalReachedViewers > 0
          ? ` · ${totalReachedViewers} viewer${totalReachedViewers > 1 ? 's' : ''}`
          : ''
      }${liveStars.count > 0 ? ` · Received ${liveStars.count} ⭐ Stars!` : ''}`,
      mediaUrl: replayMediaUrl,
      mediaType: replayMediaType,
      mediaDuration: formattedDur,
      isLiveStream: true,
      privacy,
      feeling: 'live 🔴',
    });

    if (createdPost && liveStars.count > 0) {
      db.updatePost(createdPost.id, {
        starsCount: liveStars.count,
        starGifts: liveStars.gifts,
      });
    }

    setIsSavingReplay(false);
    setEndedMessage(true);
    setTimeout(() => {
      setEndedMessage(false);
      setIsLive(false);
      onClose();
    }, 1200);
  };

  const formatDuration = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-60 bg-[#18191a] flex flex-col w-full h-full select-none animate-in fade-in duration-150 overflow-hidden">
      <div className="relative w-full h-full bg-slate-950 flex flex-col justify-between overflow-hidden">
        {/* Always-mounted <video> so stream attaches reliably without race conditions */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full transition-opacity duration-200 ${
            cameraReady && isCamOn ? 'opacity-100' : 'opacity-0 pointer-events-none'
          } ${
            isSharingScreen
              ? screenAspect === 'fit'
                ? 'object-contain'
                : screenAspect === '16_9'
                ? 'object-contain aspect-video'
                : screenAspect === '4_3'
                ? 'object-contain aspect-4/3'
                : 'object-cover'
              : 'object-cover'
          } ${!isSharingScreen && facingMode === 'user' ? '-scale-x-100' : ''}`}
        />

        {/* Fallback Backdrop when Camera is Off or Not Connected */}
        {(!cameraReady || !isCamOn) && (
          <div className="absolute inset-0 bg-slate-900">
            <img
              src={currentUser.coverPhoto || currentUser.avatar}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-45 blur-xs"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/75" />
          </div>
        )}

        {/* Readability Gradient Scrim */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/65 pointer-events-none" />

        {/* TOP BAR */}
        <div className="relative z-20 p-3.5 sm:p-4 flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md ${
                isLive ? 'bg-[#E41E3F] text-white' : 'bg-black/65 border border-white/15 text-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isLive ? 'bg-white animate-ping' : cameraReady || micReady ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span>{isLive ? 'LIVE' : isBn ? 'প্রিভিউ' : 'PREVIEW'}</span>
            </span>

            {isLive && (
              <>
                <div className="flex items-center gap-1 bg-black/65 border border-white/15 px-2.5 py-1 rounded-lg text-xs font-bold backdrop-blur-xs tabular-nums">
                  <Eye className="w-3.5 h-3.5 text-[#4599FF]" />
                  <span>{viewerCount}</span>
                </div>
                <span className="bg-black/65 border border-white/15 px-2.5 py-1 rounded-lg text-xs font-mono text-amber-300 backdrop-blur-xs tabular-nums">
                  {formatDuration(durationSeconds)}
                </span>
                <button
                  type="button"
                  onClick={() => setShowStarsModal(true)}
                  className="flex items-center gap-1 bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 px-2.5 py-1 rounded-lg text-xs font-extrabold text-amber-300 backdrop-blur-xs cursor-pointer"
                >
                  <FacebookStarIcon className="w-3.5 h-3.5" />
                  <span>{db.getMediaStars(liveSessionId).count.toLocaleString()}</span>
                </button>
              </>
            )}

            {/* Real-time Microphone Audio Level Pill */}
            <div
              className="flex items-center gap-1.5 bg-black/65 border border-white/15 px-2.5 py-1 rounded-lg text-[11px] font-semibold backdrop-blur-xs"
              title={isMicOn && micReady ? 'Real-time microphone audio active' : 'Microphone muted'}
            >
              {isMicOn && micReady ? (
                <Mic className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <MicOff className="w-3.5 h-3.5 text-rose-400" />
              )}
              <div className="w-12 h-1.5 bg-white/20 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${
                    isMicOn && micReady ? 'bg-emerald-400' : 'bg-rose-500/40'
                  }`}
                  style={{ width: `${isMicOn && micReady ? Math.max(8, micLevel) : 0}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Device settings button */}
            <button
              type="button"
              onClick={() => setShowDeviceMenu((v) => !v)}
              title={isBn ? 'ক্যামেরা ও মাইক্রোফোন সেটিংস' : 'Camera & Mic Devices'}
              className={`p-2 rounded-full backdrop-blur-xs cursor-pointer transition-colors ${
                showDeviceMenu ? 'bg-[#1877F2] text-white' : 'bg-black/55 hover:bg-black/80 text-white'
              }`}
            >
              <Sliders className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (isLive) {
                  setConfirmEndLive(true);
                } else {
                  onClose();
                }
              }}
              className="p-2 bg-black/55 hover:bg-black/80 rounded-full text-white backdrop-blur-xs cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Camera & Microphone Device Selector Popover */}
        {showDeviceMenu && (
          <div className="relative z-30 mx-4 p-3.5 rounded-2xl bg-[#242526]/95 border border-slate-700 text-white space-y-3 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                {isBn ? 'ক্যামেরা ও মাইক্রোফোন ডিভাইস' : 'Camera & Microphone Setup'}
              </span>
              <button
                type="button"
                onClick={() => setShowDeviceMenu(false)}
                className="text-xs text-[#4599FF] font-bold cursor-pointer"
              >
                {isBn ? 'বন্ধ করুন' : 'Done'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  {isBn ? 'ক্যামেরা (Video Input)' : 'Camera Source'}
                </label>
                <select
                  value={selectedVideoDeviceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedVideoDeviceId(id);
                    void initCameraAndMic({ videoDeviceId: id });
                  }}
                  className="w-full bg-[#3a3b3c] border border-slate-600 rounded-xl px-2.5 py-1.5 text-xs text-white outline-hidden"
                >
                  {videoDevices.length === 0 ? (
                    <option value="">{cameraReady ? 'Default Camera' : 'No Camera Detected'}</option>
                  ) : (
                    videoDevices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Camera ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  {isBn ? 'মাইক্রোফোন (Audio Input)' : 'Microphone Source'}
                </label>
                <select
                  value={selectedAudioDeviceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedAudioDeviceId(id);
                    void initCameraAndMic({ audioDeviceId: id });
                  }}
                  className="w-full bg-[#3a3b3c] border border-slate-600 rounded-xl px-2.5 py-1.5 text-xs text-white outline-hidden"
                >
                  {audioDevices.length === 0 ? (
                    <option value="">{micReady ? 'Default Microphone' : 'No Microphone Detected'}</option>
                  ) : (
                    audioDevices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Microphone ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Permission Warning / Retry Banner */}
        {permissionError && (
          <div className="relative z-30 mx-4 p-3 rounded-2xl bg-amber-500/20 border border-amber-400/50 text-amber-100 flex items-center justify-between gap-3 backdrop-blur-md">
            <div className="flex items-start gap-2 text-xs">
              <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>{permissionError}</span>
            </div>
            <button
              type="button"
              onClick={() => void initCameraAndMic()}
              className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold shrink-0 cursor-pointer hover:bg-amber-300"
            >
              {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
            </button>
          </div>
        )}

        {/* Confirm End Live Banner */}
        {confirmEndLive && (
          <div className="relative z-30 mx-4 p-3.5 rounded-2xl bg-slate-900/95 border border-slate-700 text-white flex items-center justify-between gap-3 shadow-2xl">
            <span className="text-xs font-bold">
              {isBn
                ? 'লাইভ ভিডিও শেষ করে প্রোফাইল ও ফিডে সেভ করবেন?'
                : 'End live video and publish replay to feed?'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmEndLive(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-semibold cursor-pointer"
              >
                {isBn ? 'চালিয়ে যান' : 'Keep Live'}
              </button>
              <button
                type="button"
                disabled={isSavingReplay}
                onClick={() => void handleEndLive()}
                className="px-3 py-1.5 rounded-xl bg-[#E41E3F] hover:bg-red-600 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {isSavingReplay ? (isBn ? 'সেভ হচ্ছে...' : 'Saving...') : isBn ? 'লাইভ শেষ করুন' : 'End Now'}
              </button>
            </div>
          </div>
        )}

        {/* Floating Reactions Container */}
        <div className="absolute bottom-32 right-4 z-20 pointer-events-none flex flex-col items-center gap-1">
          {floatingReactions.map((r) => (
            <div
              key={r.id}
              className="text-2xl animate-bounce drop-shadow-lg"
            >
              {r.emoji}
            </div>
          ))}
        </div>

        {/* Center Avatar State when Camera is Off or Audio-Only Live */}
        {(!cameraReady || !isCamOn) && (
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-6 text-center text-white">
            <div className="relative mb-3">
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className={`w-24 h-24 rounded-full object-cover ring-4 ${
                  isMicOn && micReady && micLevel > 15
                    ? 'ring-emerald-400 scale-105'
                    : 'ring-[#E41E3F]'
                } shadow-2xl transition-transform duration-150`}
              />
              {isLive && (
                <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 bg-[#E41E3F] text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase whitespace-nowrap">
                  {isCamOn ? 'Live' : 'Audio Live'}
                </div>
              )}
            </div>
            <h3 className="font-extrabold text-lg text-white">
              {liveTitle.trim() || `${currentUser.name} ${isBn ? 'লাইভ' : 'Live'}`}
            </h3>
            <p className="text-xs text-slate-300 mt-1 max-w-xs">
              {isInitializingMedia
                ? isBn
                  ? 'ক্যামেরা ও মাইক্রোফোন চালু হচ্ছে...'
                  : 'Connecting your camera & microphone...'
                : !isCamOn
                ? isBn
                  ? 'ক্যামেরা বন্ধ রাখা হয়েছে — মাইক্রোফোন দিয়ে কথা বলা যাচ্ছে।'
                  : 'Camera is turned off — broadcasting with microphone.'
                : isBn
                ? 'লাইভ শুরু করার আগে ক্যামেরা ও মাইক্রোফোন চেক করে নিন।'
                : 'Check your camera & microphone before going live.'}
            </p>
            {!cameraReady && !isInitializingMedia && (
              <button
                type="button"
                onClick={() => void initCameraAndMic()}
                className="mt-3 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#4599FF]" />
                <span>{isBn ? 'ক্যামেরা ও মাইক্রোফোন চালু করুন' : 'Enable Camera & Mic'}</span>
              </button>
            )}
          </div>
        )}

        {/* Spacer when camera video is visible */}
        {cameraReady && isCamOn && <div className="flex-1" />}

        {/* Ended Confirmation Overlay */}
        {endedMessage && (
          <div className="absolute inset-0 z-40 bg-black/90 flex flex-col items-center justify-center text-white text-center p-6">
            <div className="w-16 h-16 rounded-full bg-emerald-600 flex items-center justify-center mb-3">
              <Check className="w-8 h-8 text-white" />
            </div>
            <h3 className="text-xl font-black">
              {isBn ? 'লাইভ সম্পন্ন হয়েছে!' : 'Live Broadcast Ended!'}
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              {isBn
                ? 'আপনার লাইভ ভিডিওটি প্রোফাইল এবং নিউজ ফিডে পোস্ট করা হয়েছে।'
                : 'Your live broadcast replay has been shared to your timeline.'}
            </p>
          </div>
        )}

        {/* Live Comments Feed Overlay */}
        {isLive && (
          <div className="relative z-20 px-4 max-h-44 overflow-y-auto space-y-1.5 mb-2 no-scrollbar pointer-events-auto">
            {liveTitle.trim() && (
              <div className="bg-black/55 backdrop-blur-md px-3 py-1.5 rounded-xl text-xs text-white/95 font-semibold inline-block border border-white/10">
                📌 {liveTitle.trim()}
              </div>
            )}
            {comments.length === 0 ? (
              <p className="text-[11px] text-white/70 bg-black/40 inline-block px-3 py-1 rounded-full">
                {isBn
                  ? 'আপনি এখন লাইভে আছেন! দর্শকদের কমেন্ট এখানে সাথে সাথে দেখা যাবে।'
                  : 'You are live! Viewer comments will appear here in real time.'}
              </p>
            ) : (
              comments.slice(-15).map((c) => (
                <div
                  key={c.id}
                  className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-2xl text-xs text-white max-w-sm flex items-start gap-2 shadow-sm border border-white/10"
                >
                  {c.userAvatar && (
                    <img
                      src={c.userAvatar}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover shrink-0 mt-0.5"
                    />
                  )}
                  <div className="min-w-0">
                    <span className="font-bold text-amber-300 mr-1.5">{c.user}:</span>
                    <span className="text-slate-100 break-words">{c.text}</span>
                  </div>
                </div>
              ))
            )}
            <div ref={commentsEndRef} />
          </div>
        )}

        {/* Screen Customizer Modal Drawer */}
        {showScreenCustomizeMenu && (
          <div className="absolute inset-x-3 bottom-24 z-40 bg-[#1e2022]/95 border border-emerald-500/40 rounded-2xl p-4 backdrop-blur-md shadow-2xl animate-in fade-in zoom-in-95 duration-150 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-700/80 pb-2">
              <div className="flex items-center gap-2">
                <Crop className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold text-white">
                  {isBn ? 'স্ক্রিন ডিসপ্লে ও ফ্রেম কাস্টমাইজেশন' : 'Screen Display & Area Customizer'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowScreenCustomizeMenu(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                {isBn ? 'স্ক্রিনের ফ্রেম ও রেশিও (Aspect & Cropping)' : 'Display Crop & Scaling'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'fit', labelEn: 'Fit Entire Screen', labelBn: 'ফুল স্ক্রিন ফিট' },
                  { id: 'cover', labelEn: 'Fill / Zoom Crop', labelBn: 'জুম ফিল' },
                  { id: '16_9', labelEn: '16:9 Widescreen', labelBn: '১৬:৯ ওয়াইড' },
                  { id: '4_3', labelEn: '4:3 Standard', labelBn: '৪:৩ স্ট্যান্ডার্ড' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setScreenAspect(m.id as any)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border text-center transition-colors cursor-pointer ${
                      screenAspect === m.id
                        ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300 font-bold'
                        : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {isBn ? m.labelBn : m.labelEn}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-400">
                {isBn
                  ? 'উইন্ডো, ব্রাউজার ট্যাব অথবা পুরো ডেস্কটপ স্ক্রিন শেয়ারের জন্য প্রযোজ্য'
                  : 'Applies to full screen, application window, or browser tab'}
              </span>
              <button
                type="button"
                onClick={() => setShowScreenCustomizeMenu(false)}
                className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                {isBn ? 'সম্পন্ন' : 'Done'}
              </button>
            </div>
          </div>
        )}

        {/* BOTTOM FACEBOOK LIVE CONTROLS */}
        <div className="relative z-20 p-3.5 sm:p-4 border-t border-white/10 bg-black/75 backdrop-blur-md flex flex-col gap-2.5">
          {isLive ? (
            <div className="space-y-2.5">
              {/* In-Live Hardware Controls Row (Mic, Cam, Flip Camera, End) */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMic}
                    className={`p-2 rounded-full cursor-pointer transition-colors ${
                      isMicOn ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-[#E41E3F] text-white'
                    }`}
                    title={isMicOn ? 'Mute Microphone' : 'Unmute Microphone'}
                  >
                    {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={toggleCam}
                    className={`p-2 rounded-full cursor-pointer transition-colors ${
                      isCamOn ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-[#E41E3F] text-white'
                    }`}
                    title={isCamOn ? 'Turn Camera Off' : 'Turn Camera On'}
                  >
                    {isCamOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleScreenShare()}
                    className={`p-2 rounded-full cursor-pointer transition-colors ${
                      isSharingScreen
                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/30'
                        : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                    title={isSharingScreen ? 'Stop Screen Sharing' : 'Share Screen in Live Stream'}
                  >
                    {isSharingScreen ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
                  </button>

                  {isSharingScreen && (
                    <button
                      type="button"
                      onClick={() => setShowScreenCustomizeMenu((prev) => !prev)}
                      className="p-2 rounded-full bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-400/30 cursor-pointer"
                      title={isBn ? 'স্ক্রিন সাইজ কাস্টমাইজ করুন' : 'Customize Screen Frame'}
                    >
                      <Crop className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleFlipCamera()}
                    className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
                    title={isBn ? 'ক্যামেরা ঘোরান (Front/Back)' : 'Switch Camera'}
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowStarsModal(true)}
                    className="px-2.5 py-1.5 bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/60 text-amber-300 rounded-full text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <FacebookStarIcon className="w-3.5 h-3.5" />
                    <span>Stars</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmEndLive(true)}
                    className="px-3.5 py-1.5 bg-[#E41E3F] hover:bg-red-600 text-white rounded-full text-xs font-extrabold cursor-pointer transition-colors shadow-md"
                  >
                    {isBn ? 'লাইভ শেষ করুন' : 'Finish'}
                  </button>
                </div>
              </div>

              {/* Comment & Quick Reaction Row */}
              <div className="flex items-center gap-2">
                <form onSubmit={handleSendLiveComment} className="flex-1 flex items-center gap-2">
                  <input
                    type="text"
                    placeholder={isBn ? 'লাইভে কমেন্ট লিখুন...' : 'Write a live comment...'}
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    className="flex-1 bg-white/15 border border-white/20 rounded-full px-3.5 py-2 text-xs text-white placeholder-white/60 outline-hidden focus:border-[#1877F2]"
                  />
                  <button
                    type="submit"
                    className="p-2 bg-[#1877F2] text-white rounded-full hover:bg-blue-600 cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => void handleSendReaction('❤️')}
                  className="p-2 bg-rose-600 hover:bg-rose-700 text-white rounded-full cursor-pointer transition-transform active:scale-125 shrink-0"
                  title="Send Love"
                >
                  <Heart className="w-4 h-4 fill-white stroke-none" />
                </button>
              </div>
            </div>
          ) : (
            /* PRE-LIVE FACEBOOK STUDIO SETUP */
            <div className="space-y-3">
              {/* Live Title & Privacy */}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={liveTitle}
                  onChange={(e) => setLiveTitle(e.target.value)}
                  placeholder={
                    isBn
                      ? 'আপনার লাইভ ভিডিও সম্পর্কে কিছু লিখুন...'
                      : 'Tap to add a description for your live video...'
                  }
                  className="flex-1 bg-white/12 border border-white/20 focus:border-[#1877F2] rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white placeholder-white/60 outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => setPrivacy((p) => (p === 'public' ? 'friends' : 'public'))}
                  className="px-3 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  {privacy === 'public' ? (
                    <>
                      <Globe className="w-3.5 h-3.5 text-[#4599FF]" />
                      <span>{isBn ? 'পাবলিক (Public)' : 'Public'}</span>
                    </>
                  ) : (
                    <>
                      <Users className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{isBn ? 'শুধু ফ্রেন্ডস (Friends)' : 'Friends'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Camera & Microphone Controls */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={toggleMic}
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isMicOn
                        ? 'bg-white/20 text-white hover:bg-white/30'
                        : 'bg-[#E41E3F] text-white'
                    }`}
                  >
                    {isMicOn ? <Mic className="w-4 h-4 text-emerald-400" /> : <MicOff className="w-4 h-4" />}
                    <span>{isMicOn ? (isBn ? 'মাইক অন' : 'Mic On') : isBn ? 'মাইক মিউট' : 'Muted'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleCam}
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isCamOn
                        ? 'bg-white/20 text-white hover:bg-white/30'
                        : 'bg-[#E41E3F] text-white'
                    }`}
                  >
                    {isCamOn ? <Video className="w-4 h-4 text-[#4599FF]" /> : <VideoOff className="w-4 h-4" />}
                    <span>{isCamOn ? (isBn ? 'ক্যামেরা অন' : 'Camera On') : isBn ? 'ক্যামেরা অফ' : 'Cam Off'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleScreenShare()}
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isSharingScreen
                        ? 'bg-emerald-600 text-white shadow-md'
                        : 'bg-white/20 hover:bg-white/30 text-white'
                    }`}
                    title={isBn ? 'স্ক্রিন শেয়ার করে লাইভ করুন' : 'Share Screen Live'}
                  >
                    {isSharingScreen ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4 text-emerald-400" />}
                    <span>{isSharingScreen ? (isBn ? 'স্ক্রিন অন' : 'Screen On') : isBn ? 'স্ক্রিন শেয়ার' : 'Screen Share'}</span>
                  </button>

                  {isSharingScreen && (
                    <button
                      type="button"
                      onClick={() => setShowScreenCustomizeMenu((prev) => !prev)}
                      className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-400/30 cursor-pointer"
                      title={isBn ? 'স্ক্রিন সাইজ ও ফ্রেম কাস্টমাইজ' : 'Customize Screen Frame'}
                    >
                      <Crop className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleFlipCamera()}
                    className="p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white cursor-pointer transition-colors"
                    title={isBn ? 'ক্যামেরা পরিবর্তন করুন' : 'Flip Camera'}
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>

                <span className="text-[11px] text-slate-300 font-semibold hidden sm:inline">
                  {cameraReady && micReady
                    ? isBn
                      ? 'ক্যামেরা ও মাইক্রোফোন প্রস্তুত ✓'
                      : 'Camera & Mic Ready ✓'
                    : cameraReady
                    ? isBn
                      ? 'ক্যামেরা যুক্ত ✓'
                      : 'Camera Connected ✓'
                    : micReady
                    ? isBn
                      ? 'মাইক্রোফোন যুক্ত ✓'
                      : 'Microphone Ready ✓'
                    : isBn
                    ? 'ডিভাইস প্রস্তুত হচ্ছে...'
                    : 'Preparing media...'}
                </span>
              </div>

              {/* Primary Facebook Live Start Button */}
              <button
                type="button"
                onClick={() => void handleGoLive()}
                className="w-full py-3 bg-[#1877F2] hover:bg-blue-600 text-white rounded-xl font-black text-sm transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
              >
                <Radio className="w-5 h-5 text-white animate-pulse" />
                <span>{isBn ? 'লাইভ শুরু করুন (Go Live)' : 'Go Live Now'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {showStarsModal && (
        <StarsModal
          currentUser={currentUser}
          target={{
            targetId: liveSessionId,
            targetType: 'live',
            recipientId: currentUser.id,
            recipientName: currentUser.name,
            recipientAvatar: currentUser.avatar,
            mediaPreviewTitle: liveTitle.trim() || 'Live Stream Broadcast',
          }}
          onClose={() => setShowStarsModal(false)}
          onSuccessGift={(starsSent) => {
            const giftText = `sent ${starsSent} ⭐ Stars! 🎉`;
            setComments((prev) => [
              ...prev,
              {
                id: `c_star_${Date.now()}`,
                userId: currentUser.id,
                user: `⭐ ${currentUser.name}`,
                userAvatar: currentUser.avatar,
                text: giftText,
              },
            ]);
          }}
        />
      )}
    </div>
  );
};
