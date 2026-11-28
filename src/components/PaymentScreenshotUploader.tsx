import React, { useRef } from 'react';
import {
  UploadCloud,
  Image as ImageIcon,
  X,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { PaymentRequest } from '../types';

export interface PreparedScreenshot {
  verifyDataUrl: string;
  storageThumbnailUrl: string;
  mimeType: string;
  fileName: string;
  fingerprint: string;
}

function quickHash(input: string): string {
  let h = 2166136261;
  const step = Math.max(1, Math.floor(input.length / 4000));
  for (let i = 0; i < input.length; i += step) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fp_${input.length}_${(h >>> 0).toString(16)}`;
}

export async function preparePaymentScreenshot(file: File): Promise<PreparedScreenshot> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload an image file (JPG, PNG, or WEBP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read screenshot file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image file.'));
    image.src = rawDataUrl;
  });

  // High-clarity OCR version for Gemini Vision (max 1280px)
  const renderScaled = (maxDim: number, quality: number): string => {
    const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  };

  const verifyDataUrl = renderScaled(1280, 0.86);
  const storageThumbnailUrl = renderScaled(560, 0.72);
  const fingerprint = quickHash(verifyDataUrl);

  return {
    verifyDataUrl,
    storageThumbnailUrl,
    mimeType: 'image/jpeg',
    fileName: file.name || 'payment_screenshot.jpg',
    fingerprint,
  };
}

interface PaymentScreenshotUploaderProps {
  screenshot: PreparedScreenshot | null;
  onSelectScreenshot: (prepared: PreparedScreenshot | null) => void;
  onError?: (msg: string) => void;
  isBn: boolean;
  receivingNumber: string;
  payableAmount: number;
  methodLabel: string;
  disabled?: boolean;
}

export const PaymentScreenshotUploader: React.FC<PaymentScreenshotUploaderProps> = ({
  screenshot,
  onSelectScreenshot,
  onError,
  isBn,
  receivingNumber,
  payableAmount,
  methodLabel,
  disabled = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const prepared = await preparePaymentScreenshot(file);
      onSelectScreenshot(prepared);
    } catch (err: any) {
      if (onError) {
        onError(
          isBn
            ? 'সঠিক ছবির ফাইল (JPG/PNG) আপলোড করুন।'
            : err?.message || 'Please upload a valid screenshot image.'
        );
      }
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-[#1877F2]" />
          <span>
            {isBn
              ? 'পেমেন্ট সাকসেস স্ক্রিনশট জমা দিন *'
              : 'Upload Payment Success Screenshot *'}
          </span>
        </label>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#1877F2]/15 text-[#1877F2] dark:text-[#4599FF]">
          <Sparkles className="w-3 h-3" />
          {isBn ? 'AI অটো যাচাই' : 'AI Auto-Verify'}
        </span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        disabled={disabled}
        className="hidden"
      />

      {screenshot ? (
        <div className="relative rounded-2xl border-2 border-[#1877F2]/50 bg-slate-900/95 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-xs font-bold text-white truncate">
                {screenshot.fileName}
              </span>
            </div>
            {!disabled && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                >
                  {isBn ? 'পরিবর্তন' : 'Change'}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectScreenshot(null)}
                  className="p-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                  title="Remove screenshot"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl overflow-hidden bg-black/60 border border-slate-700 max-h-56 flex items-center justify-center">
            <img
              src={screenshot.verifyDataUrl}
              alt="Payment receipt preview"
              className="max-h-56 w-auto object-contain"
            />
          </div>

          <p className="text-[11px] text-slate-300 leading-relaxed">
            {isBn
              ? `সাবমিট করলে AI এই স্ক্রিনশটটি চেক করে দেখবে ${receivingNumber} (${methodLabel}) নম্বরে ৳${payableAmount.toLocaleString()} সফলভাবে ঢুকেছে কি না।`
              : `AI will inspect this screenshot to confirm ৳${payableAmount.toLocaleString()} was sent to ${receivingNumber} (${methodLabel}).`}
          </p>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => fileInputRef.current?.click()}
          className="w-full rounded-2xl border-2 border-dashed border-[#1877F2]/50 hover:border-[#1877F2] bg-[#F0F7FF]/70 dark:bg-slate-800/70 hover:bg-[#E7F3FF] dark:hover:bg-slate-800 p-4 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5"
        >
          <div className="w-10 h-10 rounded-full bg-[#1877F2]/15 text-[#1877F2] dark:text-[#4599FF] flex items-center justify-center">
            <UploadCloud className="w-5 h-5" />
          </div>
          <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
            {isBn
              ? `${methodLabel} পেমেন্ট সাকসেস স্ক্রিনশট আপলোড করুন`
              : `Tap to Upload ${methodLabel} Payment Success Screenshot`}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
            {isBn
              ? `${receivingNumber} নম্বরে মোট ৳${payableAmount.toLocaleString()} টাকা Send Money সফল হওয়ার পর সেই স্ক্রিনের স্ক্রিনশট তুলে এখানে জমা দিন।`
              : `Send ৳${payableAmount.toLocaleString()} to ${receivingNumber}, take a screenshot of the success screen, and upload it here for instant AI approval.`}
          </p>
        </button>
      )}
    </div>
  );
};

interface PaymentAiResultViewProps {
  order: PaymentRequest;
  isBn: boolean;
  onRetry: () => void;
  onDone: () => void;
  extraActionButton?: React.ReactNode;
}

export const PaymentAiResultView: React.FC<PaymentAiResultViewProps> = ({
  order,
  isBn,
  onRetry,
  onDone,
  extraActionButton,
}) => {
  const isApproved = order.status === 'approved';
  const aiReason = isBn
    ? order.aiVerification?.reasonBn || order.rejectionReason || ''
    : order.aiVerification?.reasonEn || order.rejectionReason || '';

  return (
    <div className="space-y-4 animate-in zoom-in-95">
      {/* Top Status Banner */}
      <div
        className={`p-4 rounded-2xl border text-center space-y-2 ${
          isApproved
            ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-500/40'
            : 'bg-rose-50/80 dark:bg-rose-950/35 border-rose-500/40'
        }`}
      >
        <div
          className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto ${
            isApproved
              ? 'bg-emerald-500/20 text-emerald-500'
              : 'bg-rose-500/20 text-rose-500'
          }`}
        >
          {isApproved ? (
            <CheckCircle2 className="w-8 h-8" />
          ) : (
            <XCircle className="w-8 h-8" />
          )}
        </div>

        <h3
          className={`text-base sm:text-lg font-black ${
            isApproved
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-rose-700 dark:text-rose-300'
          }`}
        >
          {isApproved
            ? isBn
              ? 'পেমেন্ট যাচাই সম্পন্ন ও অ্যাপ্রুভ হয়েছে!'
              : 'Payment Verified & Approved!'
            : isBn
            ? 'পেমেন্ট অ্যাপ্রুভ করা হয়নি'
            : 'Payment Not Approved'}
        </h3>

        <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
          {aiReason ||
            (isApproved
              ? isBn
                ? 'AI আপনার স্ক্রিনশট মিলিয়ে নিশ্চিত হয়েছে এবং সাথে সাথে সার্ভিস চালু করে দিয়েছে।'
                : 'AI verified your payment receipt screenshot and activated your purchase immediately.'
              : isBn
              ? 'স্ক্রিনশট যাচাই করে সঠিক অ্যাকাউন্টে টাকা জমা হওয়ার প্রমাণ পাওয়া যায়নি।'
              : 'Screenshot verification showed the payment did not reach the designated account.')}
        </p>
      </div>

      {/* Receipt & AI Cross-Check Summary */}
      <div className="bg-[#18191a] p-4 rounded-2xl text-left text-xs space-y-2 border border-slate-700 text-white">
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">{isBn ? 'সার্ভিস:' : 'Service:'}</span>
          <span className="font-bold text-right">{order.serviceTitle}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">{isBn ? 'পেমেন্ট মাধ্যম:' : 'Wallet Method:'}</span>
          <span className="font-bold uppercase text-[#4599FF]">{order.paymentMethod}</span>
        </div>
        {order.aiVerification?.detectedReceiver && (
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">
              {isBn ? 'স্ক্রিনশটে প্রাপক নম্বর:' : 'Detected Receiver:'}
            </span>
            <span className="font-mono font-bold text-white">
              {order.aiVerification.detectedReceiver}
            </span>
          </div>
        )}
        {typeof order.aiVerification?.detectedAmount === 'number' &&
          order.aiVerification.detectedAmount > 0 && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">
                {isBn ? 'স্ক্রিনশটে টাকার পরিমাণ:' : 'Detected Amount:'}
              </span>
              <span className="font-mono font-bold text-amber-300">
                ৳{order.aiVerification.detectedAmount.toLocaleString()}
              </span>
            </div>
          )}
        <div className="flex justify-between gap-2">
          <span className="text-slate-400">TrxID:</span>
          <span className="font-mono font-bold text-emerald-400">
            {order.transactionId || '—'}
          </span>
        </div>
        <div className="flex justify-between border-t border-slate-700 pt-2 font-bold">
          <span>{isBn ? 'নির্ধারিত মোট টাকা:' : 'Required Total:'}</span>
          <span className="text-sm tabular-nums text-[#4599FF]">
            ৳{order.amount.toLocaleString()}
          </span>
        </div>
        <div className="flex justify-between items-center pt-1">
          <span className="text-slate-400">{isBn ? 'স্ট্যাটাস:' : 'Status:'}</span>
          {isApproved ? (
            <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-800">
              {isBn ? 'অ্যাপ্রুভড ও চালু ✓' : 'Approved & Active ✓'}
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-rose-950 text-rose-400 border border-rose-800">
              {isBn ? 'বাতিল (অ্যাপ্রুভ হয়নি)' : 'Not Approved'}
            </span>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        {!isApproved && (
          <button
            type="button"
            onClick={onRetry}
            className="flex-1 py-2.5 px-4 bg-[#1877F2] hover:bg-[#166FE5] text-white rounded-xl text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>
              {isBn
                ? 'সঠিক স্ক্রিনশট দিয়ে আবার জমা দিন'
                : 'Upload Correct Screenshot & Retry'}
            </span>
          </button>
        )}
        {extraActionButton}
        <button
          type="button"
          onClick={onDone}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            isApproved
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md'
              : 'bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
          }`}
        >
          {isBn ? 'ঠিক আছে (Done)' : 'Done'}
        </button>
      </div>
    </div>
  );
};
