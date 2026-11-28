import React, { useState } from 'react';
import {
  X,
  BadgeCheck,
  Copy,
  Check,
  Building2,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { User, PaymentMethod, PaymentRequest } from '../types';
import { db, calculateSendMoneyBreakdown } from '../services/db';
import {
  PaymentScreenshotUploader,
  PaymentAiResultView,
  PreparedScreenshot,
} from './PaymentScreenshotUploader';

interface VerificationModalProps {
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
}

export const VerificationModal: React.FC<VerificationModalProps> = ({
  currentUser,
  isOpen,
  onClose,
}) => {
  const isBn = db.getLanguage() === 'bn';
  const payConfig = db.getPaymentGatewayConfig();
  const [selectedBadge, setSelectedBadge] = useState<'blue' | 'green' | 'red'>('blue');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash');
  const [senderPhone, setSenderPhone] = useState(currentUser.phone || '');
  const [transactionId, setTransactionId] = useState('');
  const [screenshot, setScreenshot] = useState<PreparedScreenshot | null>(null);
  const [formError, setFormError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<PaymentRequest | null>(null);

  if (!isOpen) return null;

  const BADGE_PACKAGES = [
    {
      type: 'blue' as const,
      title: 'Blue Verified Badge',
      sub: 'Official Public Figure / Creator',
      price: 990,
      badgeColor: 'text-[#1877F2]',
      borderActive: 'border-[#1877F2] bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-[#1877F2]',
      desc: 'Official Meta-style blue verification badge for public figures and content creators.',
    },
    {
      type: 'green' as const,
      title: 'Green Verified Badge',
      sub: 'Verified Business / VIP Organization',
      price: 1450,
      badgeColor: 'text-emerald-500',
      borderActive: 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500',
      desc: 'Dedicated green verification badge for brands, verified businesses, and organizations.',
    },
    {
      type: 'red' as const,
      title: 'Red Verified Badge',
      sub: 'Elite Celebrity / Icon Status',
      price: 1990,
      badgeColor: 'text-rose-500',
      borderActive: 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/40 ring-2 ring-rose-500',
      desc: 'Exclusive red verification badge for top influencers, celebrities, and special artists.',
    },
  ];

  const currentPkg = BADGE_PACKAGES.find((p) => p.type === selectedBadge) || BADGE_PACKAGES[0];
  const isMobileWallet = paymentMethod !== 'bank';
  const feeInfo = calculateSendMoneyBreakdown(currentPkg.price);
  const finalPayable = isMobileWallet ? feeInfo.totalPayable : currentPkg.price;
  const activeReceivingNumber =
    paymentMethod === 'bank'
      ? payConfig.bankTransfer.accountNumber
      : payConfig[paymentMethod]?.number || '01883239867';

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!screenshot) {
      setFormError(
        isBn
          ? 'টাকা পাঠানোর পর পেমেন্ট সাকসেস স্ক্রিনশট আপলোড করুন।'
          : 'Please upload your payment success screenshot for AI verification.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const order = await db.submitAndVerifyScreenshotPayment({
        userId: currentUser.id,
        userName: currentUser.name,
        userAvatar: currentUser.avatar,
        serviceType: 'verification',
        serviceTitle: currentPkg.title,
        badgeType: selectedBadge,
        baseAmount: currentPkg.price,
        sendMoneyFee: isMobileWallet ? feeInfo.sendMoneyFee : 0,
        amount: finalPayable,
        paymentMethod,
        senderPhone: senderPhone.trim(),
        transactionId: transactionId.trim().toUpperCase(),
        screenshotVerifyDataUrl: screenshot.verifyDataUrl,
        screenshotThumbnailUrl: screenshot.storageThumbnailUrl,
        screenshotMimeType: screenshot.mimeType,
        screenshotFingerprint: screenshot.fingerprint,
      });
      setSubmittedOrder(order);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col relative max-h-[92vh]">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-3.5 right-3.5 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer z-10"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Top Gradient Banner */}
        <div
          className={`p-5 text-white text-center relative overflow-hidden transition-all duration-300 ${
            selectedBadge === 'green'
              ? 'bg-gradient-to-tr from-emerald-700 via-teal-600 to-emerald-500'
              : selectedBadge === 'red'
              ? 'bg-gradient-to-tr from-rose-700 via-red-600 to-amber-600'
              : 'bg-gradient-to-tr from-blue-700 via-indigo-600 to-blue-500'
          }`}
        >
          <div className="w-14 h-14 rounded-full bg-white/15 backdrop-blur-md border border-white/30 flex items-center justify-center mx-auto mb-2 shadow-lg">
            <BadgeCheck
              className={`w-8 h-8 ${
                selectedBadge === 'green'
                  ? 'text-emerald-300'
                  : selectedBadge === 'red'
                  ? 'text-rose-300'
                  : 'text-amber-300'
              }`}
            />
          </div>
          <h2 className="text-xl font-black">{currentPkg.title}</h2>
          <p className="text-xs text-white/90 mt-0.5">{currentPkg.desc}</p>
          <div className="mt-2.5 inline-flex items-center gap-1.5 px-3.5 py-1 bg-white/20 rounded-full text-xs font-bold backdrop-blur-xs">
            <span>Package Fee: ৳{currentPkg.price} / month</span>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {submittedOrder ? (
            <PaymentAiResultView
              order={submittedOrder}
              isBn={isBn}
              onRetry={() => {
                setSubmittedOrder(null);
                setScreenshot(null);
                setFormError('');
              }}
              onDone={onClose}
            />
          ) : (
            <form onSubmit={handleSubmitPayment} className="space-y-4">
              {/* Badge Package Selection Cards */}
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-white mb-2">
                  {isBn
                    ? '১. ভেরিফাইড ব্যাজ প্যাকেজ নির্বাচন করুন:'
                    : '1. Select Verification Badge Package:'}
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {BADGE_PACKAGES.map((pkg) => (
                    <button
                      key={pkg.type}
                      type="button"
                      onClick={() => setSelectedBadge(pkg.type)}
                      className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                        selectedBadge === pkg.type
                          ? pkg.borderActive
                          : 'border-slate-800 bg-[#242526] hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <BadgeCheck className={`w-5 h-5 ${pkg.badgeColor}`} />
                          <span className="font-mono font-black text-xs text-white">৳{pkg.price}</span>
                        </div>
                        <h4 className="font-extrabold text-xs text-white leading-tight">{pkg.title}</h4>
                        <p className="text-[10px] text-slate-400 mt-1 leading-normal">{pkg.sub}</p>
                      </div>
                      <div className="mt-2 pt-1 border-t border-slate-700/60 flex items-center justify-between text-[10px]">
                        <span className={selectedBadge === pkg.type ? 'font-bold text-white' : 'text-slate-500'}>
                          {selectedBadge === pkg.type ? '✓ Selected' : 'Choose'}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Payment Gateway Tabs (bKash, Nagad, Rocket, Bank Transfer) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  {isBn
                    ? '২. পেমেন্ট মাধ্যম নির্বাচন করুন (Personal Send Money):'
                    : '2. Select Manual Payment Wallet:'}
                </label>

                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bkash')}
                    className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                      paymentMethod === 'bkash'
                        ? 'border-pink-500 bg-pink-50 dark:bg-pink-950/30 text-pink-600 font-bold ring-2 ring-pink-500/20'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span className="font-black text-xs text-pink-600">bKash</span>
                    <span className="text-[10px]">Personal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('nagad')}
                    className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                      paymentMethod === 'nagad'
                        ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30 text-orange-600 font-bold ring-2 ring-orange-500/20'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span className="font-black text-xs text-orange-600">Nagad</span>
                    <span className="text-[10px]">Personal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('rocket')}
                    className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                      paymentMethod === 'rocket'
                        ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/30 text-purple-600 font-bold ring-2 ring-purple-500/20'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span className="font-black text-xs text-purple-600">Rocket</span>
                    <span className="text-[10px]">Personal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bank')}
                    className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                      paymentMethod === 'bank'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 font-bold ring-2 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-[10px]">Bank</span>
                  </button>
                </div>
              </div>

              {/* Gateway Details Box with Admin's Live Number */}
              <div className="bg-[#f0f2f5] dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs space-y-2">
                {paymentMethod !== 'bank' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold">
                          Official {paymentMethod} Number ({payConfig[paymentMethod].type}):
                        </p>
                        <p className="font-mono font-bold text-base text-[#050505] dark:text-white mt-0.5">
                          {payConfig[paymentMethod].number}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(payConfig[paymentMethod].number, paymentMethod)}
                        className="px-2.5 py-1 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg text-xs font-semibold flex items-center gap-1 hover:bg-slate-50 cursor-pointer text-[#050505] dark:text-white"
                      >
                        {copiedKey === paymentMethod ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === paymentMethod ? 'Copied!' : 'Copy'}</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {payConfig[paymentMethod].instructions}
                    </p>
                  </>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-[10px] text-slate-500">Bank Name:</p>
                        <p className="font-bold text-[#050505] dark:text-white">{payConfig.bankTransfer.bankName}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(payConfig.bankTransfer.accountNumber, 'bank')}
                        className="px-2.5 py-1 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg text-xs font-semibold flex items-center gap-1 hover:bg-slate-50 cursor-pointer text-[#050505] dark:text-white"
                      >
                        {copiedKey === 'bank' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === 'bank' ? 'Copied Acc!' : 'Copy Acc'}</span>
                      </button>
                    </div>
                    <p className="text-[11px]"><span className="text-slate-500">Account Name:</span> <strong className="text-[#050505] dark:text-white">{payConfig.bankTransfer.accountName}</strong></p>
                    <p className="text-[11px]"><span className="text-slate-500">Account Number:</span> <strong className="font-mono text-[#050505] dark:text-white">{payConfig.bankTransfer.accountNumber}</strong></p>
                    <p className="text-[11px]"><span className="text-slate-500">Branch:</span> {payConfig.bankTransfer.branch}</p>
                  </div>
                )}

                {isMobileWallet && (
                  <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700 space-y-1 text-[11px]">
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>মূল টাকা (Package Price):</span>
                      <span className="font-mono font-semibold">৳{feeInfo.baseAmount.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-amber-600 dark:text-amber-400 font-semibold">
                      <span>সেন্ড মানি খরচ (হাজারে ২০ টাকা):</span>
                      <span className="font-mono">+ ৳{feeInfo.sendMoneyFee.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center pt-1 border-t border-slate-200/80 dark:border-slate-700/80 font-black text-xs text-[#050505] dark:text-white">
                      <span>মোট পাঠাতে হবে (Total Send Money):</span>
                      <span className="font-mono text-sm text-[#1877F2]">৳{feeInfo.totalPayable.toLocaleString()}</span>
                    </div>
                  </div>
                )}
              </div>

              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {formError}
                </div>
              )}

              {/* Screenshot Upload */}
              <PaymentScreenshotUploader
                screenshot={screenshot}
                onSelectScreenshot={(prep) => {
                  setScreenshot(prep);
                  setFormError('');
                }}
                onError={(msg) => setFormError(msg)}
                isBn={isBn}
                receivingNumber={activeReceivingNumber}
                payableAmount={finalPayable}
                methodLabel={paymentMethod.toUpperCase()}
                disabled={isSubmitting}
              />

              {/* Optional Sender & TrxID */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'আপনার নম্বর (ঐচ্ছিক):' : 'Sender Number (Optional):'}
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitting}
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    placeholder="e.g. 017xxxxxxxx"
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-[#050505] dark:text-white outline-hidden font-mono focus:ring-1 focus:ring-[#1877F2]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'TrxID (ঐচ্ছিক — AI পড়ে নিবে):' : 'TrxID (Optional — AI reads):'}
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitting}
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="e.g. 9J4K2L8M"
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-[#050505] dark:text-white outline-hidden font-mono uppercase focus:ring-1 focus:ring-[#1877F2]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !screenshot}
                className="w-full py-3 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {isBn
                        ? 'AI আপনার স্ক্রিনশট মিলিয়ে দেখছে...'
                        : 'AI is verifying your payment screenshot...'}
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-amber-300" />
                    <span>
                      {isBn
                        ? `স্ক্রিনশট জমা দিন ও ব্যাজ অ্যাপ্রুভ নিন (৳${finalPayable.toLocaleString()})`
                        : `Submit Screenshot & Verify (৳${finalPayable.toLocaleString()})`}
                    </span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
