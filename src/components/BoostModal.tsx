import React, { useState } from 'react';
import {
  X,
  Rocket,
  Check,
  Building2,
  Copy,
  Loader2,
  ShieldCheck,
  Coins,
  CheckCircle2,
} from 'lucide-react';
import { PaymentMethod, PaymentRequest } from '../types';
import { db, calculateSendMoneyBreakdown } from '../services/db';
import {
  PaymentScreenshotUploader,
  PaymentAiResultView,
  PreparedScreenshot,
} from './PaymentScreenshotUploader';

interface BoostModalProps {
  type: 'post' | 'group' | 'event';
  targetId: string;
  title: string;
  isOpen: boolean;
  onClose: () => void;
}

const BUDGET_OPTIONS = [
  {
    id: 'b_360',
    budget: 360,
    coins: 3,
    days: 3,
    reach: '12K - 18K people',
    label: '৳360 / 3 Coins ($3) · 3 Days',
  },
  {
    id: 'b_600',
    budget: 600,
    coins: 5,
    days: 7,
    reach: '30K - 45K people',
    label: '৳600 / 5 Coins ($5) · 7 Days',
    isRecommended: true,
  },
  {
    id: 'b_1200',
    budget: 1200,
    coins: 10,
    days: 14,
    reach: '80K - 120K people',
    label: '৳1,200 / 10 Coins ($10) · 14 Days',
  },
];

export const BoostModal: React.FC<BoostModalProps> = ({
  type,
  targetId,
  title,
  isOpen,
  onClose,
}) => {
  const isBn = db.getLanguage() === 'bn';
  const payConfig = db.getPaymentGatewayConfig();
  const currentUser = db.getCurrentUser();
  const userCoins = currentUser?.juktoraCoins || 0;

  const [selectedBudget, setSelectedBudget] = useState(BUDGET_OPTIONS[1]);
  const [payMode, setPayMode] = useState<'manual' | 'coins'>(
    userCoins >= 3 ? 'coins' : 'manual'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash');
  const [senderPhone, setSenderPhone] = useState(currentUser?.phone || '');
  const [transactionId, setTransactionId] = useState('');
  const [screenshot, setScreenshot] = useState<PreparedScreenshot | null>(null);
  const [formError, setFormError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<PaymentRequest | null>(null);
  const [coinBoostSuccess, setCoinBoostSuccess] = useState<string>('');

  if (!isOpen) return null;

  const targetTypeLabel =
    type === 'event'
      ? isBn
        ? 'ইভেন্ট বুস্ট (Boost Event)'
        : 'Boost Event'
      : type === 'group'
      ? isBn
        ? 'গ্রুপ বুস্ট (Boost Group)'
        : 'Boost Group'
      : isBn
      ? 'পোস্ট বুস্ট (Boost Post)'
      : 'Boost Post';

  const isMobileWallet = paymentMethod !== 'bank';
  const feeInfo = calculateSendMoneyBreakdown(selectedBudget.budget);
  const finalPayable = isMobileWallet ? feeInfo.totalPayable : selectedBudget.budget;
  const activeReceivingNumber =
    paymentMethod === 'bank'
      ? payConfig.bankTransfer.accountNumber
      : payConfig[paymentMethod]?.number || '01883239867';

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleCoinBoost = () => {
    setFormError('');
    const res = db.boostWithJuktoraCoins({
      type,
      targetId,
      budgetBdt: selectedBudget.budget,
      costCoins: selectedBudget.coins,
      title,
    });
    if (!res.success) {
      setFormError(res.error || 'Could not boost with Juktora Coins.');
      return;
    }
    setCoinBoostSuccess(
      isBn
        ? `🎉 অভিনন্দন! ${selectedBudget.coins} যুক্তরা কয়েন ($${selectedBudget.coins}) খরচ করে আপনার ${
            type === 'event' ? 'ইভেন্ট' : type === 'group' ? 'গ্রুপ' : 'পোস্ট'
          } সফলভাবে বুস্ট করা হয়েছে!`
        : `🎉 Boost activated using ${selectedBudget.coins} Juktora Coins ($${selectedBudget.coins})!`
    );
  };

  const handleBoostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!currentUser) return;

    if (payMode === 'coins') {
      handleCoinBoost();
      return;
    }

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
        serviceType: type === 'event' ? 'boost_event' : 'boost_post',
        targetPostId: type === 'post' ? targetId : undefined,
        targetGroupId: type === 'group' ? targetId : undefined,
        targetEventId: type === 'event' ? targetId : undefined,
        serviceTitle: `Boost ${
          type === 'event' ? 'Event' : type === 'group' ? 'Group' : 'Post'
        }: "${title.slice(0, 30)}" (৳${selectedBudget.budget})`,
        baseAmount: selectedBudget.budget,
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
    <div className="fixed inset-0 z-[130] bg-black/75 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center">
              <Rocket className="w-5 h-5 text-white animate-bounce [animation-duration:2s]" />
            </div>
            <div>
              <h2 className="text-base font-black">{targetTypeLabel}</h2>
              <p className="text-[11px] text-orange-100 truncate max-w-[260px]">
                Target: {title}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-white/20 rounded-full text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {coinBoostSuccess ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                {coinBoostSuccess}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-extrabold cursor-pointer"
              >
                {isBn ? 'ঠিক আছে (Done)' : 'Done'}
              </button>
            </div>
          ) : submittedOrder ? (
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
            <form onSubmit={handleBoostSubmit} className="space-y-4">
              {/* Budget options */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  1. {isBn ? 'বুস্ট প্যাকেজ ও রিচ বেছে নিন:' : 'Choose Boost Budget & Reach:'}
                </label>
                <div className="space-y-2">
                  {BUDGET_OPTIONS.map((opt) => (
                    <div
                      key={opt.id}
                      onClick={() => setSelectedBudget(opt)}
                      className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                        selectedBudget.id === opt.id
                          ? 'border-orange-500 bg-orange-50/50 dark:bg-orange-950/20 ring-2 ring-orange-500/20'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs sm:text-sm text-[#050505] dark:text-white">
                          {opt.label}
                        </span>
                        <span className="text-xs font-black text-orange-600 dark:text-orange-400">
                          {opt.reach}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment Mode Toggle: Manual Send Money vs Juktora Coins */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  2. {isBn ? 'পেমেন্ট পদ্ধতি বেছে নিন:' : 'Select Payment Mode:'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPayMode('manual');
                      setFormError('');
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                      payMode === 'manual'
                        ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30 text-orange-600 dark:text-orange-300 ring-1 ring-orange-500/30'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isBn ? 'bKash / Nagad / Rocket' : 'Manual + AI Verify'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayMode('coins');
                      setFormError('');
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      payMode === 'coins'
                        ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/30 text-purple-600 dark:text-purple-300 ring-1 ring-purple-500/30'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Coins className="w-3.5 h-3.5 text-amber-500" />
                    <span>
                      {isBn ? `যুক্তরা কয়েন (${userCoins})` : `Juktora Coin (${userCoins})`}
                    </span>
                  </button>
                </div>
              </div>

              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {formError}
                </div>
              )}

              {payMode === 'coins' ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-purple-950/20 border border-purple-500/30 text-xs space-y-2">
                    <div className="flex justify-between text-slate-700 dark:text-slate-200">
                      <span>{isBn ? 'আপনার যুক্তরা কয়েন ($1 = 1 কয়েন):' : 'Your Juktora Coins ($1 = 1 Coin):'}</span>
                      <strong className="font-mono">{userCoins.toLocaleString()} 🪙</strong>
                    </div>
                    <div className="flex justify-between text-slate-700 dark:text-slate-200">
                      <span>{isBn ? 'বুস্ট খরচ:' : 'Boost Cost:'}</span>
                      <strong className="font-mono text-purple-600 dark:text-purple-300">
                        {selectedBudget.coins} 🪙 (${selectedBudget.coins})
                      </strong>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-purple-500/20">
                      {isBn
                        ? 'যুক্তরা কয়েন দিয়ে পেমেন্ট করলে সাথে সাথেই আপনার বুস্ট চালু হয়ে যাবে।'
                        : 'Paying with Juktora Coins activates your Boost campaign immediately.'}
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={userCoins < selectedBudget.coins}
                    className="w-full py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Coins className="w-4 h-4 text-amber-300" />
                    <span>
                      {isBn
                        ? `${selectedBudget.coins} যুক্তরা কয়েন ($${selectedBudget.coins}) দিয়ে বুস্ট চালু করুন`
                        : `Boost Now with ${selectedBudget.coins} Juktora Coins ($${selectedBudget.coins})`}
                    </span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Manual Payment Wallets */}
                  <div className="grid grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('bkash')}
                      className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                        paymentMethod === 'bkash'
                          ? 'border-pink-500 bg-pink-50 dark:bg-pink-950/30 text-pink-600 font-bold'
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
                          ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30 text-orange-600 font-bold'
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
                          ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/30 text-purple-600 font-bold'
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
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 font-bold'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Building2 className="w-4 h-4 text-emerald-600" />
                      <span className="text-[10px]">Bank</span>
                    </button>
                  </div>

                  {/* Gateway Live Box */}
                  <div className="bg-[#f0f2f5] dark:bg-slate-800 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs">
                    {paymentMethod !== 'bank' ? (
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] text-slate-500 uppercase font-bold">
                            {paymentMethod} ({payConfig[paymentMethod].type}):{' '}
                            <strong className="font-mono text-sm text-[#050505] dark:text-white">
                              {payConfig[paymentMethod].number}
                            </strong>
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            {payConfig[paymentMethod].instructions}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(payConfig[paymentMethod].number, paymentMethod)}
                          className="px-2 py-1 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg text-xs font-semibold flex items-center gap-1 hover:bg-slate-50 cursor-pointer shrink-0"
                        >
                          {copiedKey === paymentMethod ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <div>
                        <p className="text-[10px] text-slate-500">
                          Bank: <strong>{payConfig.bankTransfer.bankName}</strong>
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Account Number:{' '}
                          <strong className="font-mono">
                            {payConfig.bankTransfer.accountNumber}
                          </strong>
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Branch: {payConfig.bankTransfer.branch}
                        </p>
                      </div>
                    )}

                    {isMobileWallet && (
                      <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-700 space-y-1 text-[11px]">
                        <div className="flex justify-between text-slate-600 dark:text-slate-300">
                          <span>মূল টাকা (Boost Budget):</span>
                          <span className="font-mono font-semibold">
                            ৳{feeInfo.baseAmount.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between text-amber-600 dark:text-amber-400 font-semibold">
                          <span>সেন্ড মানি খরচ (হাজারে ২০ টাকা):</span>
                          <span className="font-mono">+ ৳{feeInfo.sendMoneyFee.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center pt-1 border-t border-slate-200/80 dark:border-slate-700/80 font-black text-xs text-[#050505] dark:text-white">
                          <span>মোট পাঠাতে হবে (Total Send Money):</span>
                          <span className="font-mono text-sm text-orange-600 dark:text-orange-400">
                            ৳{feeInfo.totalPayable.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                        className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-[#050505] dark:text-white outline-hidden font-mono focus:ring-1 focus:ring-orange-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {isBn ? 'TrxID (ঐচ্ছিক — AI পড়ে নিবে):' : 'TrxID (Optional):'}
                      </label>
                      <input
                        type="text"
                        disabled={isSubmitting}
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        placeholder="e.g. 9J4K2L8M"
                        className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-[#050505] dark:text-white outline-hidden font-mono uppercase focus:ring-1 focus:ring-orange-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || !screenshot}
                    className="w-full py-3 bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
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
                            ? `স্ক্রিনশট জমা দিন ও বুস্ট চালু করুন (৳${finalPayable.toLocaleString()})`
                            : `Submit Screenshot & Boost (৳${finalPayable.toLocaleString()})`}
                        </span>
                      </>
                    )}
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
