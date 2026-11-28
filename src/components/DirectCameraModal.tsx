import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, RotateCcw, X, Image as ImageIcon, Loader2 } from 'lucide-react';
import { PremiumSendIcon } from './FacebookIcons';
import { suspendAntiCaptureTemporarily, resumeAntiCaptureNow } from '../utils/antiCaptureGuard';

interface DirectCameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCaptureSend: (file: File, caption: string) => Promise<void> | void;
  recipientName?: string;
  isBn?: boolean;
}

export const DirectCameraModal: React.FC<DirectCameraModalProps> = ({
  isOpen,
  onClose,
  onCaptureSend,
  recipientName,
  isBn = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [isSending, setIsSending] = useState(false);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      if (capturedPreviewUrl) {
        URL.revokeObjectURL(capturedPreviewUrl);
      }
      setCapturedFile(null);
      setCapturedPreviewUrl(null);
      setCaption('');
      setCameraError(null);
      setIsSending(false);
      resumeAntiCaptureNow();
      return;
    }

    suspendAntiCaptureTemporarily(120000);
    let cancelled = false;

    const startCamera = async () => {
      if (capturedFile) return;
      stopCameraStream();
      setCameraError(null);

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setCameraError(
          isBn
            ? 'এই ব্রাউজারে লাইভ ক্যামেরা পাওয়া যায়নি। নিচের বাটনে ট্যাপ করে সরাসরি ছবি তুলুন।'
            : 'Live camera unavailable in this browser. Tap below to open your device camera.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch {
        if (!cancelled) {
          setCameraError(
            isBn
              ? 'ক্যামেরা পারমিশন পাওয়া যায়নি। নিচের ডিভাইস ক্যামেরা অপশন থেকে ছবি তুলে পাঠান।'
              : 'Camera permission unavailable. Use Device Camera below to snap and send instantly.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [isOpen, facingMode, capturedFile]);

  if (!isOpen) return null;

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const fileName = `camera_${Date.now()}.jpg`;
        const file = new File([blob], fileName, { type: 'image/jpeg' });
        const preview = URL.createObjectURL(blob);
        stopCameraStream();
        setCapturedFile(file);
        setCapturedPreviewUrl(preview);
      },
      'image/jpeg',
      0.94
    );
  };

  const handleFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    stopCameraStream();
    if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
    setCapturedFile(f);
    setCapturedPreviewUrl(URL.createObjectURL(f));
  };

  const handleRetake = () => {
    if (capturedPreviewUrl) URL.revokeObjectURL(capturedPreviewUrl);
    setCapturedPreviewUrl(null);
    setCapturedFile(null);
  };

  const handleConfirmSend = async () => {
    if (!capturedFile || isSending) return;
    setIsSending(true);
    try {
      await onCaptureSend(capturedFile, caption.trim());
      onClose();
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-80 bg-black/90 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#111317] rounded-3xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
      >
        <input
          ref={fallbackInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFallbackFile}
          className="hidden"
        />

        {/* Top Bar */}
        <div className="px-4 py-3 bg-[#18191a] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-[#1877F2]/20 text-[#4599FF] flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                {isBn ? 'ডিরেক্ট ক্যামেরা' : 'Direct Camera'}
              </p>
              {recipientName && (
                <p className="text-[11px] text-slate-400 truncate">
                  {isBn ? `${recipientName}-কে সরাসরি পাঠান` : `Send directly to ${recipientName}`}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {!capturedFile && (
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
                title={isBn ? 'সামনে/পেছনের ক্যামেরা বদলান' : 'Switch Front/Back Camera'}
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title={isBn ? 'বন্ধ করুন' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Camera Viewfinder or Captured Photo Preview */}
        <div className="relative bg-black aspect-[3/4] max-h-[62dvh] w-full flex items-center justify-center overflow-hidden">
          {capturedPreviewUrl ? (
            <img
              src={capturedPreviewUrl}
              alt="Captured preview"
              className="w-full h-full object-contain"
            />
          ) : cameraError ? (
            <div className="p-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-slate-800 text-[#4599FF] flex items-center justify-center mx-auto">
                <Camera className="w-7 h-7" />
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xs mx-auto">
                {cameraError}
              </p>
              <button
                type="button"
                onClick={() => {
                  suspendAntiCaptureTemporarily(30000);
                  fallbackInputRef.current?.click();
                }}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#0064E0] to-[#1877F2] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-lg cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>{isBn ? 'ক্যামেরা ওপেন করুন' : 'Open Device Camera'}</span>
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`w-full h-full object-cover ${
                  facingMode === 'user' ? '-scale-x-100' : ''
                }`}
              />
              {!cameraReady && (
                <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 text-slate-300 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-[#4599FF]" />
                  <span>{isBn ? 'ক্যামেরা চালু হচ্ছে...' : 'Opening camera...'}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Shutter / Send Controls */}
        <div className="p-3.5 bg-[#18191a] border-t border-slate-800">
          {capturedFile ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleConfirmSend();
                    }
                  }}
                  placeholder={isBn ? 'ছবির সাথে কিছু লিখুন (ঐচ্ছিক)...' : 'Add a caption (optional)...'}
                  className="flex-1 bg-slate-800/90 border border-slate-700 focus:border-[#1877F2] rounded-full px-3.5 py-2 text-xs sm:text-sm text-white placeholder-slate-400 outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  disabled={isSending}
                  onClick={handleRetake}
                  className="px-4 py-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isBn ? 'আবার তুলুন' : 'Retake'}</span>
                </button>

                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => void handleConfirmSend()}
                  className="px-5 py-2 rounded-full bg-gradient-to-tr from-[#0064E0] via-[#1877F2] to-[#3897FF] hover:brightness-110 active:scale-95 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-lg shadow-[#1877F2]/30 transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isBn ? 'পাঠানো হচ্ছে...' : 'Sending...'}</span>
                    </>
                  ) : (
                    <>
                      <span>{isBn ? 'সরাসরি পাঠান' : 'Send Photo'}</span>
                      <PremiumSendIcon className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between px-2">
              <button
                type="button"
                onClick={() => {
                  suspendAntiCaptureTemporarily(30000);
                  fallbackInputRef.current?.click();
                }}
                className="p-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                title={isBn ? 'ডিভাইস ক্যামেরা/গ্যালারি' : 'Device Camera'}
              >
                <ImageIcon className="w-5 h-5" />
              </button>

              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleSnapPhoto}
                aria-label="Take Photo"
                className="w-16 h-16 rounded-full border-4 border-white p-1 flex items-center justify-center active:scale-90 transition-transform cursor-pointer disabled:opacity-40"
              >
                <span className="w-full h-full rounded-full bg-white hover:bg-slate-200 transition-colors" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="p-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                title={isBn ? 'ক্যামেরা ঘোরান' : 'Flip Camera'}
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
