import React, { useState } from 'react';
import {
  X,
  DollarSign,
  Check,
  Building2,
  Copy,
  BarChart3,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { User, Page, PaymentMethod, PaymentRequest } from '../types';
import { db, calculateSendMoneyBreakdown } from '../services/db';
import {
  PaymentScreenshotUploader,
  PaymentAiResultView,
  PreparedScreenshot,
} from './PaymentScreenshotUploader';

interface MonetizationModalProps {
  currentUser: User;
  targetType: 'profile' | 'page';
  targetPage?: Page;
  isOpen: boolean;
  onClose: () => void;
}

export const MonetizationModal: React.FC<MonetizationModalProps> = ({
  currentUser,
  targetType,
  targetPage,
  isOpen,
  onClose,
}) => {
  const isBn = db.getLanguage() === 'bn';
  const packages = db.getMonetizationPackages();
  const payConfig = db.getPaymentGatewayConfig();
  const [selectedPkgId, setSelectedPkgId] = useState<string>(
    packages[1]?.id || packages[0]?.id || 'pkg_instream'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash');
  const [senderPhone, setSenderPhone] = useState(currentUser.phone || '');
  const [transactionId, setTransactionId] = useState('');
  const [screenshot, setScreenshot] = useState<PreparedScreenshot | null>(null);
  const [formError, setFormError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<PaymentRequest | null>(null);
  const [showPayoutDialog, setShowPayoutDialog] = useState(false);

  if (!isOpen) return null;

  const liveUser = db.getCurrentUser() || currentUser;
  const livePage = targetPage
    ? db.getPages().find((p) => p.id === targetPage.id) || targetPage
    : undefined;
  const isAlreadyMonetized =
    !submittedOrder && (targetType === 'profile' ? liveUser.isMonetized : livePage?.isMonetized);
  const currentEarnings =
    targetType === 'profile' ? liveUser.earnings || 12450 : livePage?.earnings || 18900;
  const targetName = targetType === 'profile' ? liveUser.name : livePage?.name || 'Page';
  const selectedPkg = packages.find((p) => p.id === selectedPkgId) || packages[0];
  const isMobileWallet = paymentMethod !== 'bank';
  const feeInfo = calculateSendMoneyBreakdown(selectedPkg.price);
  const finalPayable = isMobileWallet ? feeInfo.totalPayable : selectedPkg.price;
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
      const targetId = targetType === 'profile' ? currentUser.id : targetPage?.id || '';
      const order = await db.submitAndVerifyScreenshotPayment({
        userId: currentUser.id,
        userName: currentUser.name,
        userAvatar: currentUser.avatar,
        serviceType: 'monetization',
        packageId: selectedPkgId,
        targetPageId: targetType === 'page' ? targetId : undefined,
        serviceTitle: `${selectedPkg.title} (${
          targetType === 'profile' ? 'Profile' : 'Page: ' + targetName
        })`,
        baseAmount: selectedPkg.price,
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
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-emerald-600 to-teal-600 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-sm">
              <DollarSign className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black leading-tight">
                Juktora Monetization Hub
              </h2>
              <p className="text-[11px] text-emerald-100">
                Monetize {targetType === 'profile' ? 'Profile' : 'Page'}:{' '}
                <strong className="text-white">{targetName}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-white/20 rounded-full text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {isAlreadyMonetized ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-500/30 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
                    Active &amp; Monetized ✓
                  </span>
                  <h3 className="text-xl sm:text-2xl font-black text-[#050505] dark:text-white mt-1.5">
                    ${currentEarnings.toLocaleString()}.00
                  </h3>
                  <p className="text-xs text-slate-500">Estimated Total Revenue (Current Month)</p>
                </div>
                <button
                  onClick={() => setShowPayoutDialog(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Withdraw Payout
                </button>
              </div>

              {showPayoutDialog && (
                <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-300 space-y-2">
                  <p className="font-bold flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-[#1877F2]" />
                    <span>Payout Schedule Information:</span>
                  </p>
                  <p>
                    Earnings are automatically transferred to your registered bank or mobile wallet
                    account on the 28th of every month upon reaching the $100 threshold.
                  </p>
                </div>
              )}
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
              extraActionButton={
                submittedOrder.status === 'approved' ? (
                  <button
                    type="button"
                    onClick={() => setSubmittedOrder(null)}
                    className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    {isBn ? 'ড্যাশবোর্ড দেখুন' : 'Open Revenue Hub'}
                  </button>
                ) : undefined
              }
            />
          ) : (
            <form onSubmit={handleSubmitPayment} className="space-y-4">
              {/* Packages Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  1. Select Monetization Package:
                </label>
                <div className="space-y-2.5">
                  {packages.map((pkg) => {
                    const isSelected = selectedPkgId === pkg.id;
                    return (
                      <div
                        key={pkg.id}
                        onClick={() => setSelectedPkgId(pkg.id)}
                        className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20 shadow-xs ring-2 ring-emerald-500/20'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-white dark:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div
                              className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                isSelected
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-400'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                            </div>
                            <span className="font-bold text-xs sm:text-sm text-[#050505] dark:text-white">
                              {pkg.title}
                            </span>
                          </div>
                          <span className="font-black text-sm text-emerald-600 dark:text-emerald-400">
                            ৳{pkg.price.toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 pl-6">
                          {pkg.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Payment Methods */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  2. {isBn ? 'পেমেন্ট মাধ্যম নির্বাচন করুন:' : 'Select Manual Payment Wallet:'}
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

              {/* Gateway Live Details Box */}
              <div className="bg-[#f0f2f5] dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs space-y-2">
                {paymentMethod !== 'bank' ? (
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] text-slate-500 uppercase font-bold">
                        {paymentMethod} Number ({payConfig[paymentMethod].type}):
                      </p>
                      <p className="font-mono font-bold text-base text-[#050505] dark:text-white">
                        {payConfig[paymentMethod].number}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-1">
                        {payConfig[paymentMethod].instructions}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(payConfig[paymentMethod].number, paymentMethod)}
                      className="px-2.5 py-1 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg text-xs font-semibold flex items-center gap-1 hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      {copiedKey === paymentMethod ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === paymentMethod ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-[10px] text-slate-500">Bank Name:</p>
                        <p className="font-bold text-[#050505] dark:text-white">
                          {payConfig.bankTransfer.bankName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(payConfig.bankTransfer.accountNumber, 'bank')}
                        className="px-2.5 py-1 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg text-xs font-semibold flex items-center gap-1 hover:bg-slate-50 cursor-pointer"
                      >
                        {copiedKey === 'bank' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === 'bank' ? 'Copied' : 'Copy Acc'}</span>
                      </button>
                    </div>
                    <p className="text-[11px]">
                      <span className="text-slate-500">Account Name:</span>{' '}
                      <strong className="text-[#050505] dark:text-white">
                        {payConfig.bankTransfer.accountName}
                      </strong>
                    </p>
                    <p className="text-[11px]">
                      <span className="text-slate-500">Account Number:</span>{' '}
                      <strong className="font-mono text-[#050505] dark:text-white">
                        {payConfig.bankTransfer.accountNumber}
                      </strong>
                    </p>
                  </div>
                )}

                {isMobileWallet && (
                  <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700 space-y-1 text-[11px]">
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>মূল টাকা (Package Price):</span>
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
                      <span className="font-mono text-sm text-emerald-600 dark:text-emerald-400">
                        ৳{feeInfo.totalPayable.toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {formError}
                </div>
              )}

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

              {/* Optional Inputs */}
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
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-[#050505] dark:text-white outline-hidden font-mono focus:ring-1 focus:ring-emerald-500"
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
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-[#050505] dark:text-white outline-hidden font-mono uppercase focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !screenshot}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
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
                        ? `স্ক্রিনশট জমা দিন ও মনিটাইজেশন চালু করুন (৳${finalPayable.toLocaleString()})`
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
