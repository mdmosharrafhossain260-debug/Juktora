import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Copy,
  Check,
  Sparkles,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Send,
  Wallet,
  PlusCircle,
  Gift,
  Info,
  Loader2,
  Coins,
  ArrowLeftRight,
  Banknote,
  DollarSign,
  TrendingUp,
  ArrowLeft,
} from 'lucide-react';
import { PaymentRequest, User, WalletCurrencyType } from '../types';
import {
  db,
  dbEventBus,
  STAR_PACKAGES,
  DOLLAR_COIN_PACKAGES,
  COINS_PER_USD,
  USD_TO_BDT_RATE,
  STARS_PER_COIN,
  calculateSendMoneyBreakdown,
} from '../services/db';
import { FacebookStarIcon } from './FacebookIcons';
import {
  PaymentScreenshotUploader,
  PaymentAiResultView,
  PreparedScreenshot,
} from './PaymentScreenshotUploader';

export interface StarsModalTarget {
  targetId: string;
  targetType: 'post' | 'photo' | 'video' | 'reel' | 'long_video' | 'live' | 'profile';
  recipientId?: string;
  recipientName: string;
  recipientAvatar?: string;
  mediaPreviewTitle?: string;
}

export type StarsModalTab = 'send' | 'wallet' | 'coins' | 'buy';

interface StarsModalProps {
  currentUser: User;
  target?: StarsModalTarget | null;
  initialTab?: StarsModalTab;
  onClose: () => void;
  onSuccessGift?: (starsSent: number, newTotal: number) => void;
  inline?: boolean;
}

const GIFT_PRESETS = [10, 50, 100, 250, 500, 1000];

export const StarsModal: React.FC<StarsModalProps> = ({
  currentUser,
  target,
  initialTab,
  onClose,
  onSuccessGift,
  inline = false,
}) => {
  const lang = db.getLanguage();
  const isBn = lang === 'bn';

  const [tick, setTick] = useState(0);
  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => setTick((t) => t + 1));
    return unsub;
  }, []);

  const [activeTab, setActiveTab] = useState<StarsModalTab>(
    initialTab || (target ? 'send' : 'wallet')
  );

  const liveUser = useMemo(() => db.getCurrentUser() || currentUser, [currentUser, tick]);
  const starsBalance = liveUser.starsBalance || 0;
  const starsReceived = liveUser.starsReceived || 0;
  const juktoraCoins = liveUser.juktoraCoins || 0;
  const payConfig = db.getPaymentConfig();

  // ---------------- 1. SEND GIFT STATE ----------------
  const [selectedGiftStars, setSelectedGiftStars] = useState<number>(50);
  const [customGiftStars, setCustomGiftStars] = useState<string>('');
  const [giftMessage, setGiftMessage] = useState<string>('');
  const [giftError, setGiftError] = useState<string>('');
  const [giftSuccessBanner, setGiftSuccessBanner] = useState<string>('');

  // ---------------- 2. RECEIVED STARS, SELL & WITHDRAW STATE ----------------
  const [sellStarsInput, setSellStarsInput] = useState<string>('');
  const [withdrawMethod, setWithdrawMethod] = useState<'bkash' | 'nagad' | 'rocket'>('bkash');
  const [withdrawPhone, setWithdrawPhone] = useState<string>(liveUser.phone || '');
  const [withdrawError, setWithdrawError] = useState<string>('');
  const [withdrawSuccess, setWithdrawSuccess] = useState<string>('');

  // ---------------- 3. 3-WAY WALLET CONVERSION STATE (Received ⭐ <-> Giftable ⭐ <-> Coin 🪙) ----------------
  const [convertFrom, setConvertFrom] = useState<WalletCurrencyType>(
    starsReceived > 0 ? 'received_stars' : starsBalance > 0 ? 'giftable_stars' : 'juktora_coins'
  );
  const [convertTo, setConvertTo] = useState<WalletCurrencyType>(
    starsReceived > 0 ? 'giftable_stars' : starsBalance > 0 ? 'juktora_coins' : 'giftable_stars'
  );
  const [convertAmountInput, setConvertAmountInput] = useState<string>('');
  const [convertMsg, setConvertMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // ---------------- 4. ADD DOLLAR ($1 = 100 JUKTORA COINS) STATE ----------------
  const [selectedUsdPkgId, setSelectedUsdPkgId] = useState<string>('usd_5');
  const [customUsdInput, setCustomUsdInput] = useState<string>('');
  const [coinPayMethod, setCoinPayMethod] = useState<'bkash' | 'nagad' | 'rocket'>('bkash');
  const [coinSenderPhone, setCoinSenderPhone] = useState<string>(liveUser.phone || '');
  const [coinTrxId, setCoinTrxId] = useState<string>('');
  const [coinScreenshot, setCoinScreenshot] = useState<PreparedScreenshot | null>(null);
  const [coinError, setCoinError] = useState<string>('');
  const [isVerifyingCoin, setIsVerifyingCoin] = useState<boolean>(false);
  const [verifiedCoinOrder, setVerifiedCoinOrder] = useState<PaymentRequest | null>(null);

  // ---------------- 5. BUY STARS STATE ----------------
  const [selectedPackageId, setSelectedPackageId] = useState<string>('stars_500');
  const [customBuyStars, setCustomBuyStars] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'bkash' | 'nagad' | 'rocket'>('bkash');
  const [senderPhone, setSenderPhone] = useState<string>(liveUser.phone || '');
  const [transactionId, setTransactionId] = useState<string>('');
  const [screenshot, setScreenshot] = useState<PreparedScreenshot | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [buyError, setBuyError] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [verifiedOrder, setVerifiedOrder] = useState<PaymentRequest | null>(null);

  const mediaStarsInfo = useMemo(() => {
    if (!target) return { count: 0, gifts: [] };
    return db.getMediaStars(target.targetId);
  }, [target, starsBalance, giftSuccessBanner, tick]);

  const receivedGifts = useMemo(
    () => db.getReceivedStarGifts(liveUser.id),
    [liveUser.id, starsReceived, tick]
  );

  const withdrawals = useMemo(
    () => db.getUserStarWithdrawals(liveUser.id),
    [liveUser.id, starsReceived, tick]
  );

  const coinHistory = useMemo(
    () => db.getCoinTransactions(liveUser.id).slice(0, 10),
    [liveUser.id, juktoraCoins, starsReceived, starsBalance, tick]
  );

  const formattedCoins = useMemo(
    () => Number(juktoraCoins.toFixed(4)).toLocaleString(undefined, { maximumFractionDigits: 4 }),
    [juktoraCoins]
  );

  const effectiveGiftStars = customGiftStars.trim()
    ? Math.max(0, Math.floor(Number(customGiftStars) || 0))
    : selectedGiftStars;

  // Buy Stars calculation
  const selectedPkg = useMemo(
    () => STAR_PACKAGES.find((p) => p.id === selectedPackageId) || STAR_PACKAGES[2],
    [selectedPackageId]
  );
  const customBuyQty = Math.max(0, Math.floor(Number(customBuyStars) || 0));
  const isUsingCustomBuy = customBuyStars.trim().length > 0 && customBuyQty >= 20;
  const purchaseStarsCount = isUsingCustomBuy ? customBuyQty : selectedPkg.stars;
  const baseBdtAmount = isUsingCustomBuy ? customBuyQty : selectedPkg.priceBdt;
  const feeBreakdown = useMemo(
    () => calculateSendMoneyBreakdown(baseBdtAmount),
    [baseBdtAmount]
  );

  // Add Dollar ($1 = 1 Juktora Coin) calculation
  const selectedUsdPkg = useMemo(
    () => DOLLAR_COIN_PACKAGES.find((p) => p.id === selectedUsdPkgId) || DOLLAR_COIN_PACKAGES[2],
    [selectedUsdPkgId]
  );
  const parsedCustomUsd = Math.max(0, Math.round((Number(customUsdInput) || 0) * 100) / 100);
  const isUsingCustomUsd = customUsdInput.trim().length > 0 && parsedCustomUsd >= 1;
  const activeUsdAmount = isUsingCustomUsd ? parsedCustomUsd : selectedUsdPkg.usd;
  const activeCoinsToCredit = Math.round(activeUsdAmount * COINS_PER_USD * 100) / 100; // $1 = 1 Coin
  const coinBaseBdt = Math.round(activeUsdAmount * USD_TO_BDT_RATE);
  const coinFeeBreakdown = useMemo(
    () => calculateSendMoneyBreakdown(coinBaseBdt),
    [coinBaseBdt]
  );

  const activeWallet = payConfig[paymentMethod];
  const receivingNumber = activeWallet?.number || '01883239867';
  const receivingType = activeWallet?.type || 'Personal';

  const coinActiveWallet = payConfig[coinPayMethod];
  const coinReceivingNumber = coinActiveWallet?.number || '01883239867';
  const coinReceivingType = coinActiveWallet?.type || 'Personal';

  const myStarOrders = useMemo(
    () =>
      db
        .getPaymentRequestsForUser(liveUser.id)
        .filter((r) => r.serviceType === 'stars_purchase')
        .slice(0, 5),
    [liveUser.id, verifiedOrder, starsBalance, tick]
  );

  const myCoinOrders = useMemo(
    () =>
      db
        .getPaymentRequestsForUser(liveUser.id)
        .filter((r) => r.serviceType === 'coin_topup')
        .slice(0, 5),
    [liveUser.id, verifiedCoinOrder, juktoraCoins, tick]
  );

  const copyText = (val: string, field: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  // --- Handlers ---
  const handleSendStars = (e: React.FormEvent) => {
    e.preventDefault();
    setGiftError('');
    setGiftSuccessBanner('');
    if (!target) return;

    if (effectiveGiftStars <= 0) {
      setGiftError(
        isBn ? 'অনুগ্রহ করে স্টারের সংখ্যা নির্বাচন করুন।' : 'Please select how many Stars to send.'
      );
      return;
    }

    if (starsBalance < effectiveGiftStars) {
      setGiftError(
        isBn
          ? `আপনার গিফট স্টার ব্যালেন্স পর্যাপ্ত নেই (${starsBalance} ⭐)। স্টার কিনুন অথবা যুক্তরা কয়েন থেকে কনভার্ট করুন।`
          : `Not enough giftable Stars (${starsBalance} ⭐). Buy Stars or convert Juktora Coins.`
      );
      return;
    }

    const res = db.sendStarsGift({
      targetId: target.targetId,
      targetType: target.targetType,
      recipientId: target.recipientId,
      recipientName: target.recipientName,
      stars: effectiveGiftStars,
      message: giftMessage,
    });

    if (!res.success) {
      setGiftError(res.error || 'Could not send Stars.');
      return;
    }

    setGiftMessage('');
    setCustomGiftStars('');
    setGiftSuccessBanner(
      isBn
        ? `অভিনন্দন! আপনি ${target.recipientName}-কে ${effectiveGiftStars} ⭐ স্টার পাঠিয়েছেন! এটি সাথে সাথে তার Stars অপশনে জমা হয়েছে।`
        : `Sent ${effectiveGiftStars} ⭐ Stars to ${target.recipientName}! Credited to their Stars wallet.`
    );
    if (onSuccessGift) {
      onSuccessGift(effectiveGiftStars, res.totalTargetStars || effectiveGiftStars);
    }
  };

  const handleSellAndWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError('');
    setWithdrawSuccess('');

    const qty = Math.floor(Number(sellStarsInput) || 0);
    const res = db.sellStarsAndWithdraw({
      stars: qty,
      method: withdrawMethod,
      accountNumber: withdrawPhone,
    });

    if (!res.success) {
      setWithdrawError(res.error || 'Could not submit withdrawal.');
      return;
    }

    setSellStarsInput('');
    setWithdrawSuccess(
      isBn
        ? `✅ আপনার ${qty.toLocaleString()} ⭐ স্টার বিক্রি করে ৳${qty.toLocaleString()} টাকা (${withdrawMethod.toUpperCase()}: ${withdrawPhone}) উইথড্র রিকোয়েস্ট সফলভাবে জমা হয়েছে!`
        : `✅ Sold ${qty.toLocaleString()} ⭐ Stars for ৳${qty.toLocaleString()} BDT! Withdrawal queued to ${withdrawMethod.toUpperCase()} (${withdrawPhone}).`
    );
  };

  const getWalletMeta = (w: WalletCurrencyType) => {
    if (w === 'received_stars') {
      return {
        label: isBn ? 'প্রাপ্ত স্টার (Received)' : 'Received Stars',
        shortLabel: isBn ? 'প্রাপ্ত স্টার' : 'Received ⭐',
        balance: starsReceived,
        displayBalance: `${starsReceived.toLocaleString()} ⭐`,
        unit: '⭐',
        isCoin: false,
      };
    }
    if (w === 'giftable_stars') {
      return {
        label: isBn ? 'গিফট স্টার (Giftable)' : 'Giftable Stars',
        shortLabel: isBn ? 'গিফট স্টার' : 'Giftable ⭐',
        balance: starsBalance,
        displayBalance: `${starsBalance.toLocaleString()} ⭐`,
        unit: '⭐',
        isCoin: false,
      };
    }
    return {
      label: isBn ? 'যুক্তরা কয়েন (Coin)' : 'Juktora Coin',
      shortLabel: isBn ? 'যুক্তরা কয়েন' : 'Juktora Coin 🪙',
      balance: Number(juktoraCoins.toFixed(4)),
      displayBalance: `${formattedCoins} 🪙`,
      unit: '🪙',
      isCoin: true,
    };
  };

  const selectConvertFrom = (nextFrom: WalletCurrencyType) => {
    setConvertMsg(null);
    if (nextFrom === convertTo) {
      setConvertTo(convertFrom);
    }
    setConvertFrom(nextFrom);
    setConvertAmountInput('');
  };

  const selectConvertTo = (nextTo: WalletCurrencyType) => {
    setConvertMsg(null);
    if (nextTo === convertFrom) {
      setConvertFrom(convertTo);
    }
    setConvertTo(nextTo);
  };

  const handleSwapWallets = () => {
    setConvertMsg(null);
    const prevFrom = convertFrom;
    setConvertFrom(convertTo);
    setConvertTo(prevFrom);
    setConvertAmountInput('');
  };

  const jumpToConvertPair = (
    from: WalletCurrencyType,
    to: WalletCurrencyType,
    prefillAmount?: number,
    tab: StarsModalTab = 'coins'
  ) => {
    setConvertFrom(from);
    setConvertTo(to);
    setConvertMsg(null);
    if (prefillAmount !== undefined && prefillAmount > 0) {
      setConvertAmountInput(String(prefillAmount));
    } else {
      setConvertAmountInput('');
    }
    setActiveTab(tab);
  };

  const liveConvertPreview = useMemo(() => {
    const raw = Number(convertAmountInput) || 0;
    if (raw <= 0 || convertFrom === convertTo) return 0;
    if (
      (convertFrom === 'received_stars' && convertTo === 'giftable_stars') ||
      (convertFrom === 'giftable_stars' && convertTo === 'received_stars')
    ) {
      return Math.floor(raw);
    }
    if (convertTo === 'juktora_coins') {
      return Number((Math.floor(raw) / STARS_PER_COIN).toFixed(4));
    }
    return Math.floor(Number(raw.toFixed(4)) * STARS_PER_COIN + 0.05);
  }, [convertAmountInput, convertFrom, convertTo]);

  const activeRateHint = useMemo(() => {
    if (
      (convertFrom === 'received_stars' && convertTo === 'giftable_stars') ||
      (convertFrom === 'giftable_stars' && convertTo === 'received_stars')
    ) {
      return isBn ? '১ স্টার = ১ স্টার (কোনো চার্জ নেই)' : '1 ⭐ = 1 ⭐ (Instant 1:1, Zero Fee)';
    }
    if (convertTo === 'juktora_coins') {
      return isBn
        ? `${STARS_PER_COIN} ⭐ স্টার = ১ যুক্তরা কয়েন ($1)`
        : `${STARS_PER_COIN} ⭐ Stars = 1 Juktora Coin ($1)`;
    }
    return isBn
      ? `১ যুক্তরা কয়েন = ${STARS_PER_COIN} ⭐ স্টার`
      : `1 Juktora Coin = ${STARS_PER_COIN} ⭐ Stars`;
  }, [convertFrom, convertTo, isBn]);

  const handleConvertSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setConvertMsg(null);
    const rawNum = Number(convertAmountInput) || 0;
    if (rawNum <= 0) {
      setConvertMsg({
        type: 'err',
        text: isBn ? 'কনভার্ট করার পরিমাণ লিখুন।' : 'Enter a valid amount to convert.',
      });
      return;
    }

    const fromMeta = getWalletMeta(convertFrom);
    const toMeta = getWalletMeta(convertTo);

    const res = db.convertBetweenWallets({
      from: convertFrom,
      to: convertTo,
      amount: rawNum,
    });

    if (!res.success) {
      setConvertMsg({ type: 'err', text: res.error || 'Conversion failed.' });
      return;
    }

    setConvertAmountInput('');
    const debitedStr = (res.debitedAmount ?? rawNum).toLocaleString(undefined, {
      maximumFractionDigits: 4,
    });
    const creditedStr = (res.creditedAmount ?? 0).toLocaleString(undefined, {
      maximumFractionDigits: 4,
    });

    setConvertMsg({
      type: 'ok',
      text: isBn
        ? `🎉 সফলভাবে ${debitedStr} ${fromMeta.shortLabel} থেকে ${creditedStr} ${toMeta.shortLabel}-এ কনভার্ট হয়েছে!`
        : `🎉 Converted ${debitedStr} ${fromMeta.shortLabel} → ${creditedStr} ${toMeta.shortLabel}!`,
    });
  };

  const handleSubmitCoinTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    setCoinError('');

    if (!coinScreenshot) {
      setCoinError(
        isBn
          ? 'টাকা পাঠানোর পর পেমেন্ট সাকসেস স্ক্রিনশট আপলোড করুন। AI যাচাই করে সাথে সাথেই যুক্তরা কয়েন যোগ করে দিবে।'
          : 'Please upload the payment success screenshot so AI can verify and credit your Juktora Coins.'
      );
      return;
    }

    setIsVerifyingCoin(true);
    try {
      const order = await db.submitAndVerifyScreenshotPayment({
        userId: liveUser.id,
        userName: liveUser.name,
        userAvatar: liveUser.avatar,
        serviceType: 'coin_topup',
        packageId: isUsingCustomUsd ? 'custom_usd' : selectedUsdPkg.id,
        usdAmount: activeUsdAmount,
        juktoraCoinsAmount: activeCoinsToCredit,
        baseAmount: coinFeeBreakdown.baseAmount,
        sendMoneyFee: coinFeeBreakdown.sendMoneyFee,
        serviceTitle: `Add $${activeUsdAmount} USD (${activeCoinsToCredit} Juktora Coin${activeCoinsToCredit === 1 ? '' : 's'})`,
        amount: coinFeeBreakdown.totalPayable,
        paymentMethod: coinPayMethod,
        senderPhone: coinSenderPhone.trim(),
        transactionId: coinTrxId.trim().toUpperCase(),
        referenceNote: `$${activeUsdAmount} USD = ${activeCoinsToCredit} Juktora Coin${activeCoinsToCredit === 1 ? '' : 's'} ($1 = 1 Coin) | Total: ৳${coinFeeBreakdown.totalPayable}`,
        screenshotVerifyDataUrl: coinScreenshot.verifyDataUrl,
        screenshotThumbnailUrl: coinScreenshot.storageThumbnailUrl,
        screenshotMimeType: coinScreenshot.mimeType,
        screenshotFingerprint: coinScreenshot.fingerprint,
      });

      setVerifiedCoinOrder(order);
      if (order.status === 'approved') {
        setCoinScreenshot(null);
        setCoinTrxId('');
      }
    } finally {
      setIsVerifyingCoin(false);
    }
  };

  const handleSubmitPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuyError('');

    if (!screenshot) {
      setBuyError(
        isBn
          ? 'টাকা পাঠানোর পর পেমেন্ট সাকসেস স্ক্রিনশট আপলোড করুন। AI স্ক্রিনশটটি মিলিয়ে অ্যাপ্রুভ করবে।'
          : 'Please upload the payment success screenshot so AI can verify and approve your Stars.'
      );
      return;
    }

    setIsVerifying(true);
    try {
      const order = await db.submitAndVerifyScreenshotPayment({
        userId: liveUser.id,
        userName: liveUser.name,
        userAvatar: liveUser.avatar,
        serviceType: 'stars_purchase',
        packageId: isUsingCustomBuy ? 'custom_stars' : selectedPkg.id,
        starsAmount: purchaseStarsCount,
        baseAmount: feeBreakdown.baseAmount,
        sendMoneyFee: feeBreakdown.sendMoneyFee,
        serviceTitle: `${purchaseStarsCount.toLocaleString()} Stars Pack`,
        amount: feeBreakdown.totalPayable,
        paymentMethod,
        senderPhone: senderPhone.trim(),
        transactionId: transactionId.trim().toUpperCase(),
        referenceNote: `Stars: ${purchaseStarsCount} | Base: ৳${feeBreakdown.baseAmount} + Fee: ৳${feeBreakdown.sendMoneyFee} = Total: ৳${feeBreakdown.totalPayable}`,
        screenshotVerifyDataUrl: screenshot.verifyDataUrl,
        screenshotThumbnailUrl: screenshot.storageThumbnailUrl,
        screenshotMimeType: screenshot.mimeType,
        screenshotFingerprint: screenshot.fingerprint,
      });

      setVerifiedOrder(order);
      if (order.status === 'approved') {
        setScreenshot(null);
        setTransactionId('');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const targetTypeLabel = useMemo(() => {
    if (!target) return '';
    switch (target.targetType) {
      case 'photo':
        return isBn ? 'ছবি (Photo)' : 'Photo';
      case 'video':
        return isBn ? 'ভিডিও (Video)' : 'Video';
      case 'reel':
        return isBn ? 'রিলস ভিডিও (Reel)' : 'Reel Video';
      case 'long_video':
        return isBn ? 'ওয়াচ ভিডিও (Watch Video)' : 'Watch Video';
      case 'live':
        return isBn ? 'লাইভ ভিডিও (Live Stream)' : 'Live Video';
      case 'profile':
        return isBn ? 'প্রোফাইল গিফট (Profile)' : 'Creator Profile';
      default:
        return isBn ? 'পোস্ট (Post)' : 'Post';
    }
  }, [target, isBn]);

  const sellQtyPreview = Math.max(0, Math.floor(Number(sellStarsInput) || 0));

  const renderUniversalConverterCard = () => {
    const fromMeta = getWalletMeta(convertFrom);
    const toMeta = getWalletMeta(convertTo);
    const walletOptions: WalletCurrencyType[] = [
      'received_stars',
      'giftable_stars',
      'juktora_coins',
    ];
    const quickAmounts = fromMeta.isCoin ? [0.1, 0.5, 1, 5] : [10, 50, 120, 500];

    return (
      <form
        onSubmit={handleConvertSubmit}
        className="rounded-2xl border border-purple-500/35 bg-gradient-to-br from-purple-50/70 via-white to-indigo-50/50 dark:from-purple-950/20 dark:via-[#1C1D1E] dark:to-indigo-950/20 p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-xs sm:text-sm font-extrabold text-gray-900 dark:text-white flex items-center gap-1.5">
            <ArrowLeftRight className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
            <span>
              {isBn
                ? 'প্রাপ্ত স্টার ⇄ গিফট স্টার ⇄ কয়েন কনভার্টার'
                : 'Received Stars ⇄ Giftable Stars ⇄ Coin Converter'}
            </span>
          </h3>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-700 dark:text-purple-300">
            {activeRateHint}
          </span>
        </div>

        {/* From -> Swap -> To Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 items-center">
          {/* FROM Wallet */}
          <div className="rounded-xl border border-gray-200 dark:border-[#3E4042] bg-white dark:bg-[#242526] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-gray-500 dark:text-[#B0B3B8]">
                {isBn ? 'কোথা থেকে (From)' : 'Convert From'}
              </span>
              <span className="font-extrabold text-purple-600 dark:text-purple-300 tabular-nums">
                {fromMeta.displayBalance}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {walletOptions.map((opt) => {
                const m = getWalletMeta(opt);
                const active = convertFrom === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => selectConvertFrom(opt)}
                    className={`py-1.5 px-1.5 rounded-lg text-[10px] sm:text-[11px] font-extrabold transition-all cursor-pointer truncate ${
                      active
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'bg-gray-100 dark:bg-[#3A3B3C] text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-[#4E4F50]'
                    }`}
                  >
                    {m.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* SWAP Button */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleSwapWallets}
              title={isBn ? 'অদলবদল করুন' : 'Swap Wallets'}
              className="w-9 h-9 rounded-full bg-purple-600/15 hover:bg-purple-600/25 border border-purple-500/35 text-purple-700 dark:text-purple-300 flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          {/* TO Wallet */}
          <div className="rounded-xl border border-gray-200 dark:border-[#3E4042] bg-white dark:bg-[#242526] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-gray-500 dark:text-[#B0B3B8]">
                {isBn ? 'কোথায় নিবেন (To)' : 'Convert To'}
              </span>
              <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {toMeta.displayBalance}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {walletOptions.map((opt) => {
                const m = getWalletMeta(opt);
                const active = convertTo === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => selectConvertTo(opt)}
                    className={`py-1.5 px-1.5 rounded-lg text-[10px] sm:text-[11px] font-extrabold transition-all cursor-pointer truncate ${
                      active
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-gray-100 dark:bg-[#3A3B3C] text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-[#4E4F50]'
                    }`}
                  >
                    {m.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick Preset Chips + Max */}
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {quickAmounts.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setConvertAmountInput(String(preset));
                  setConvertMsg(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#242526] border border-gray-200 dark:border-[#3E4042] hover:border-purple-400 text-[11px] font-bold text-gray-700 dark:text-gray-200 cursor-pointer"
              >
                {preset} {fromMeta.unit}
              </button>
            ))}
            {fromMeta.balance > 0 && (
              <button
                type="button"
                onClick={() => {
                  setConvertAmountInput(String(fromMeta.balance));
                  setConvertMsg(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-purple-600/15 hover:bg-purple-600/25 border border-purple-500/35 text-[11px] font-extrabold text-purple-700 dark:text-purple-300 cursor-pointer"
              >
                {isBn ? `সব (${fromMeta.displayBalance})` : `Max (${fromMeta.displayBalance})`}
              </button>
            )}
          </div>

          {Number(convertAmountInput) > 0 && (
            <div className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {isBn ? 'পাবেন:' : 'You get:'}{' '}
              {liveConvertPreview.toLocaleString(undefined, { maximumFractionDigits: 4 })}{' '}
              {toMeta.shortLabel}
            </div>
          )}
        </div>

        {convertMsg && (
          <p
            className={`text-xs font-semibold px-3 py-2 rounded-xl border ${
              convertMsg.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                : 'bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-300 border-red-200 dark:border-red-500/30'
            }`}
          >
            {convertMsg.text}
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="number"
            min={fromMeta.isCoin ? 0.0083 : 1}
            step={fromMeta.isCoin ? 'any' : '1'}
            placeholder={
              isBn
                ? `কত ${fromMeta.shortLabel} থেকে ${toMeta.shortLabel}-এ নিবেন?`
                : `Enter ${fromMeta.shortLabel} amount to convert to ${toMeta.shortLabel}`
            }
            value={convertAmountInput}
            onChange={(e) => setConvertAmountInput(e.target.value)}
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-xs sm:text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <button
            type="submit"
            className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-sm"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>{isBn ? 'এখনই কনভার্ট করুন' : 'Convert Now'}</span>
          </button>
        </div>
      </form>
    );
  };

  const outerWrapperClass = inline
    ? 'max-w-3xl mx-auto w-full pb-20 select-none animate-fadeIn'
    : 'fixed inset-0 z-[130] bg-[#18191a] flex flex-col overflow-y-auto text-[#e4e6eb] select-none animate-fadeIn';

  const cardClass = inline
    ? 'w-full bg-white dark:bg-[#242526] rounded-2xl shadow-xl border border-gray-200 dark:border-[#3E4042] overflow-hidden'
    : 'w-full max-w-[620px] bg-white dark:bg-[#242526] rounded-2xl shadow-2xl border border-gray-200 dark:border-[#3E4042] overflow-hidden my-auto mx-auto';

  return (
    <div
      className={outerWrapperClass}
      onClick={inline ? undefined : onClose}
    >
      <div
        className={cardClass}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative bg-gradient-to-r from-[#1877F2] via-[#2563EB] to-[#7C3AED] px-4 sm:px-5 py-4 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur flex items-center justify-center shadow-inner shrink-0">
                <FacebookStarIcon className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-[17px] sm:text-[18px] font-extrabold leading-tight flex items-center gap-1.5">
                  {isBn ? 'স্টারস, উইথড্র ও যুক্তরা কয়েন ওয়ালেট' : 'Stars, Withdraw & Juktora Coin Hub'}
                </h2>
                <p className="text-[11px] sm:text-xs text-white/85">
                  {isBn
                    ? 'প্রাপ্ত স্টার বিক্রি ও টাকা উইথড্র করুন • স্টার ও ডলার ($1 = 1 কয়েন) যুক্তরা কয়েনে রূপান্তর করুন'
                    : 'Sell received Stars & withdraw Taka • Convert Stars & Add Dollars ($1 = 1 Juktora Coin)'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer shrink-0 text-white"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isBn ? 'ফিরে যান' : 'Back'}</span>
            </button>
          </div>

          {/* 3-Column Live Wallet Summary Bar */}
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('wallet')}
              className={`text-left rounded-xl px-2.5 py-2 border transition-all cursor-pointer ${
                activeTab === 'wallet'
                  ? 'bg-white/20 border-amber-300 shadow-sm'
                  : 'bg-black/25 border-white/15 hover:bg-black/35'
              }`}
            >
              <p className="text-[10px] font-semibold text-white/80 truncate">
                {isBn ? 'প্রাপ্ত স্টার (Received)' : 'Received Stars'}
              </p>
              <p className="text-sm sm:text-[15px] font-black text-emerald-300 flex items-center gap-1 tabular-nums mt-0.5">
                {starsReceived.toLocaleString()} <FacebookStarIcon className="w-3.5 h-3.5" />
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('buy')}
              className={`text-left rounded-xl px-2.5 py-2 border transition-all cursor-pointer ${
                activeTab === 'buy'
                  ? 'bg-white/20 border-amber-300 shadow-sm'
                  : 'bg-black/25 border-white/15 hover:bg-black/35'
              }`}
            >
              <p className="text-[10px] font-semibold text-white/80 truncate">
                {isBn ? 'গিফট স্টার (Balance)' : 'Giftable Stars'}
              </p>
              <p className="text-sm sm:text-[15px] font-black text-amber-300 flex items-center gap-1 tabular-nums mt-0.5">
                {starsBalance.toLocaleString()} <FacebookStarIcon className="w-3.5 h-3.5" />
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('coins');
                setVerifiedCoinOrder(null);
              }}
              className={`text-left rounded-xl px-2.5 py-2 border transition-all cursor-pointer ${
                activeTab === 'coins'
                  ? 'bg-white/20 border-cyan-300 shadow-sm'
                  : 'bg-black/25 border-white/15 hover:bg-black/35'
              }`}
            >
              <p className="text-[10px] font-semibold text-white/80 truncate">
                {isBn ? 'যুক্তরা কয়েন ($1=1)' : 'Juktora Coins ($1=1)'}
              </p>
              <p className="text-sm sm:text-[15px] font-black text-cyan-200 flex items-center gap-1 tabular-nums mt-0.5">
                <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                {formattedCoins}
              </p>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className={`grid ${
            target ? 'grid-cols-4' : 'grid-cols-3'
          } border-b border-gray-200 dark:border-[#3E4042] bg-gray-50 dark:bg-[#1C1D1E] text-xs sm:text-[13px]`}
        >
          {target && (
            <button
              type="button"
              onClick={() => setActiveTab('send')}
              className={`py-2.5 px-1.5 font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'send'
                  ? 'border-[#F59E0B] text-[#D97706] dark:text-amber-400 bg-white dark:bg-[#242526]'
                  : 'border-transparent text-gray-600 dark:text-[#B0B3B8] hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <Gift className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isBn ? 'গিফট পাঠান' : 'Send Gift'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('wallet')}
            className={`py-2.5 px-1.5 font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'wallet'
                ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#242526]'
                : 'border-transparent text-gray-600 dark:text-[#B0B3B8] hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Banknote className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {isBn ? 'আমার স্টার ও উইথড্র' : 'My Stars & Withdraw'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('coins');
              setVerifiedCoinOrder(null);
            }}
            className={`py-2.5 px-1.5 font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'coins'
                ? 'border-purple-500 text-purple-600 dark:text-purple-400 bg-white dark:bg-[#242526]'
                : 'border-transparent text-gray-600 dark:text-[#B0B3B8] hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {isBn ? 'যুক্তরা কয়েন ($1=1)' : 'Juktora Coin ($1=1)'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('buy');
              setVerifiedOrder(null);
            }}
            className={`py-2.5 px-1.5 font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'buy'
                ? 'border-[#1877F2] text-[#1877F2] dark:text-[#4599FF] bg-white dark:bg-[#242526]'
                : 'border-transparent text-gray-600 dark:text-[#B0B3B8] hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isBn ? 'স্টার কিনুন' : 'Buy Stars'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 max-h-[75vh] overflow-y-auto space-y-4">
          {/* ===================================================================== */}
          {/* TAB 1: SEND STARS GIFT                                                */}
          {/* ===================================================================== */}
          {activeTab === 'send' && target && (
            <form onSubmit={handleSendStars} className="space-y-4">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25">
                <div className="flex items-center gap-3 min-w-0">
                  {target.recipientAvatar ? (
                    <img
                      src={target.recipientAvatar}
                      alt={target.recipientName}
                      className="w-11 h-11 rounded-full object-cover ring-2 ring-amber-400 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-amber-500 text-white font-bold flex items-center justify-center shrink-0">
                      {target.recipientName.charAt(0)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900 dark:text-[#E4E6EB] truncate">
                      {target.recipientName}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-[#B0B3B8] truncate">
                      {targetTypeLabel}
                      {target.mediaPreviewTitle ? ` • ${target.mediaPreviewTitle}` : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-extrabold">
                    <FacebookStarIcon className="w-3.5 h-3.5" />
                    {mediaStarsInfo.count.toLocaleString()}
                  </div>
                  <p className="text-[10px] text-gray-500 dark:text-[#B0B3B8] mt-0.5">
                    {isBn ? 'মোট প্রাপ্ত স্টার' : 'Total Stars'}
                  </p>
                </div>
              </div>

              {giftSuccessBanner && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 flex items-center gap-2.5 text-emerald-800 dark:text-emerald-300 text-sm font-semibold">
                  <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>{giftSuccessBanner}</span>
                </div>
              )}

              {giftError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 space-y-2">
                  <p className="text-xs font-semibold text-red-700 dark:text-red-300">{giftError}</p>
                  {starsBalance < effectiveGiftStars && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('buy')}
                        className="text-xs font-bold bg-[#1877F2] hover:bg-[#166FE5] text-white px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        {isBn ? 'স্টার কিনুন' : 'Buy Stars Now'}
                      </button>
                      {starsReceived > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            jumpToConvertPair(
                              'received_stars',
                              'giftable_stars',
                              Math.min(starsReceived, effectiveGiftStars - starsBalance),
                              'wallet'
                            )
                          }
                          className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                          {isBn ? 'প্রাপ্ত স্টার → গিফট স্টার' : 'Convert Received Stars'}
                        </button>
                      )}
                      {juktoraCoins > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            jumpToConvertPair('juktora_coins', 'giftable_stars', undefined, 'coins')
                          }
                          className="text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Coins className="w-3.5 h-3.5" />
                          {isBn ? 'যুক্তরা কয়েন → গিফট স্টার' : 'Convert Coins to Stars'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-[#B0B3B8] mb-2">
                  {isBn ? 'স্টার গিফট প্যাক বেছে নিন' : 'Choose Stars to Gift'}
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {GIFT_PRESETS.map((amt) => {
                    const isSelected = !customGiftStars.trim() && selectedGiftStars === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setSelectedGiftStars(amt);
                          setCustomGiftStars('');
                          setGiftError('');
                        }}
                        className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                          isSelected
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/15 ring-2 ring-amber-400/40'
                            : 'border-gray-200 dark:border-[#3E4042] bg-gray-50 dark:bg-[#3A3B3C]/60 hover:border-amber-400'
                        }`}
                      >
                        <div className="flex items-center justify-center gap-1.5 font-extrabold text-[16px] text-gray-900 dark:text-white">
                          <FacebookStarIcon className="w-4 h-4" />
                          {amt}
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-[#B0B3B8] mt-0.5">
                          {amt >= 500 ? '🔥 Super Gift' : amt >= 100 ? '✨ Popular' : '⭐ Gift'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-[#E4E6EB] mb-1">
                    {isBn ? 'কাস্টম স্টার সংখ্যা (ঐচ্ছিক)' : 'Custom Stars (Optional)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder={isBn ? 'যেমন: 75' : 'e.g. 75'}
                    value={customGiftStars}
                    onChange={(e) => setCustomGiftStars(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-[#E4E6EB] mb-1">
                    {isBn ? 'গিফট মেসেজ (ঐচ্ছিক)' : 'Gift Note (Optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    placeholder={isBn ? 'অসাধারণ ভিডিও! ❤️' : 'Awesome content! ❤️'}
                    value={giftMessage}
                    onChange={(e) => setGiftMessage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {isBn
                    ? `${effectiveGiftStars} ⭐ স্টার গিফট পাঠান`
                    : `Send ${effectiveGiftStars} ⭐ Stars`}
                </button>
                {starsBalance < effectiveGiftStars && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('buy')}
                    className="py-3 px-4 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white font-bold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" />
                    {isBn ? 'স্টার কিনুন' : 'Buy Stars'}
                  </button>
                )}
              </div>

              {mediaStarsInfo.gifts.length > 0 && (
                <div className="pt-2 border-t border-gray-200 dark:border-[#3E4042]">
                  <p className="text-xs font-bold text-gray-500 dark:text-[#B0B3B8] mb-2">
                    {isBn ? 'সাম্প্রতিক স্টার গিফটদাতা' : 'Recent Star Supporters'}
                  </p>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                    {mediaStarsInfo.gifts.slice(0, 6).map((g) => (
                      <div
                        key={g.id}
                        className="flex items-center justify-between text-xs bg-gray-50 dark:bg-[#3A3B3C]/60 px-2.5 py-1.5 rounded-lg"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={g.senderAvatar}
                            alt={g.senderName}
                            className="w-5 h-5 rounded-full object-cover"
                          />
                          <span className="font-bold text-gray-800 dark:text-[#E4E6EB] truncate">
                            {g.senderName}
                          </span>
                          {g.message && (
                            <span className="text-gray-500 dark:text-[#B0B3B8] truncate">
                              “{g.message}”
                            </span>
                          )}
                        </div>
                        <span className="font-extrabold text-amber-600 dark:text-amber-400 shrink-0 flex items-center gap-1">
                          +{g.stars} <FacebookStarIcon className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>
          )}

          {/* ===================================================================== */}
          {/* TAB 2: MY RECEIVED STARS, SELL & WITHDRAW TAKA + CONVERT TO COINS      */}
          {/* ===================================================================== */}
          {activeTab === 'wallet' && (
            <div className="space-y-4">
              {/* Received Stars Hero Card */}
              <div className="rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 p-4 text-white shadow-md">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-emerald-100">
                      {isBn
                        ? 'আপনার প্রাপ্ত স্টার ব্যালেন্স (বিক্রি ও উইথড্রযোগ্য)'
                        : 'Received Stars Available to Sell / Convert'}
                    </p>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-3xl font-black tabular-nums flex items-center gap-1.5">
                        {starsReceived.toLocaleString()} <FacebookStarIcon className="w-6 h-6" />
                      </span>
                      <span className="text-sm font-bold text-amber-200">
                        = ৳{starsReceived.toLocaleString()} BDT
                      </span>
                    </div>
                  </div>
                    <div className="flex flex-wrap gap-1.5 justify-end shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          jumpToConvertPair(
                            'received_stars',
                            'giftable_stars',
                            starsReceived > 0 ? starsReceived : undefined,
                            'wallet'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] font-extrabold flex items-center gap-1 transition-colors cursor-pointer border border-white/25"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        <span>{isBn ? 'গিফট স্টারে নিন' : 'To Giftable ⭐'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          jumpToConvertPair(
                            'received_stars',
                            'juktora_coins',
                            starsReceived > 0 ? starsReceived : undefined,
                            'wallet'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] font-extrabold flex items-center gap-1 transition-colors cursor-pointer border border-white/25"
                      >
                        <Coins className="w-3.5 h-3.5 text-amber-300" />
                        <span>{isBn ? 'কয়েনে নিন' : 'To Coin'}</span>
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-emerald-100 mt-2 leading-relaxed">
                    {isBn
                      ? 'প্রাপ্ত স্টার, গিফট স্টার ও যুক্তরা কয়েন — এই ৩টির মধ্যে আপনি যখন ইচ্ছা যেকোনোটিতে ইনস্ট্যান্ট কনভার্ট করতে পারবেন অথবা ১ স্টার = ৳১ রেটে বিকাশ/নগদ/রকেটে উইথড্র করতে পারবেন।'
                      : 'Convert freely anytime between Received Stars, Giftable Stars, and Juktora Coins — or sell Received Stars at 1 Star = ৳1 BDT to withdraw.'}
                  </p>
                </div>

                {/* Universal 3-Way Converter right inside Wallet tab */}
                {renderUniversalConverterCard()}

              {/* Sell Stars & Withdraw Taka Form */}
              <form
                onSubmit={handleSellAndWithdraw}
                className="rounded-2xl border border-gray-200 dark:border-[#3E4042] bg-gray-50/70 dark:bg-[#1C1D1E] p-4 space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-gray-900 dark:text-white flex items-center gap-1.5">
                    <Banknote className="w-4 h-4 text-emerald-500" />
                    {isBn
                      ? 'স্টার বিক্রি করে টাকা উইথড্র করুন (Sell Stars & Withdraw)'
                      : 'Sell Stars & Withdraw Taka (BDT)'}
                  </h3>
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    1 ⭐ = ৳1 BDT
                  </span>
                </div>

                {withdrawError && (
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 px-3 py-2 rounded-xl border border-red-200 dark:border-red-500/25">
                    {withdrawError}
                  </p>
                )}

                {withdrawSuccess && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-3 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-500/30">
                    {withdrawSuccess}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-gray-700 dark:text-[#E4E6EB]">
                        {isBn ? 'কত স্টার বিক্রি করবেন? (কমপক্ষে ২০)' : 'Stars to Sell (Min 20)'}
                      </label>
                      {starsReceived >= 20 && (
                        <button
                          type="button"
                          onClick={() => setSellStarsInput(String(starsReceived))}
                          className="text-[11px] font-extrabold text-[#1877F2] dark:text-[#4599FF] hover:underline cursor-pointer"
                        >
                          {isBn ? `সব (${starsReceived})` : `Max (${starsReceived})`}
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      min={20}
                      placeholder={isBn ? 'যেমন: 100' : 'e.g. 100'}
                      value={sellStarsInput}
                      onChange={(e) => setSellStarsInput(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-[#E4E6EB] mb-1">
                      {isBn ? 'উইথড্র পাবেন (টাকায়)' : 'You Will Receive (BDT)'}
                    </label>
                    <div className="px-3.5 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-sm font-black tabular-nums">
                      ৳{sellQtyPreview.toLocaleString()} {isBn ? 'টাকা' : 'BDT'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'bkash', label: 'bKash', activeCls: 'border-[#E2136E] bg-[#E2136E]/10 text-[#E2136E]' },
                      { id: 'nagad', label: 'Nagad', activeCls: 'border-[#F7941D] bg-[#F7941D]/10 text-[#D97706]' },
                      { id: 'rocket', label: 'Rocket', activeCls: 'border-[#8C3494] bg-[#8C3494]/10 text-[#8C3494]' },
                    ] as const
                  ).map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWithdrawMethod(w.id)}
                      className={`py-2 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                        withdrawMethod === w.id
                          ? `${w.activeCls} ring-2 ring-current/20`
                          : 'border-gray-200 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C]/60 text-gray-700 dark:text-gray-200'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="tel"
                    placeholder={
                      isBn
                        ? `টাকা নেওয়ার ${withdrawMethod.toUpperCase()} নম্বর (01XXXXXXXXX)`
                        : `Your ${withdrawMethod.toUpperCase()} Number (01XXXXXXXXX)`
                    }
                    value={withdrawPhone}
                    onChange={(e) => setWithdrawPhone(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-xs sm:text-sm font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={starsReceived < 20}
                    className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm shadow-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <Banknote className="w-4 h-4" />
                    <span>
                      {isBn
                        ? `বিক্রি ও উইথড্র করুন${sellQtyPreview >= 20 ? ` (৳${sellQtyPreview})` : ''}`
                        : `Sell & Withdraw${sellQtyPreview >= 20 ? ` (৳${sellQtyPreview})` : ''}`}
                    </span>
                  </button>
                </div>
              </form>

              {/* Incoming Received Stars History */}
              <div className="rounded-2xl border border-gray-200 dark:border-[#3E4042] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 dark:text-[#B0B3B8]">
                    {isBn
                      ? `প্রাপ্ত স্টার তালিকা (${receivedGifts.length})`
                      : `Received Star Gifts (${receivedGifts.length})`}
                  </h4>
                  <span className="text-[11px] text-amber-500 font-bold">
                    {isBn ? 'অটোমেটিক আপডেট হয়' : 'Live Synced'}
                  </span>
                </div>

                {receivedGifts.length === 0 ? (
                  <p className="text-xs text-gray-500 dark:text-[#B0B3B8] py-3 text-center">
                    {isBn
                      ? 'এখনো কেউ স্টার পাঠায়নি। কেউ আপনার পোস্ট, ছবি বা ভিডিওতে স্টার পাঠালেই সাথে সাথে এখানে দেখা যাবে।'
                      : 'No Stars received yet. When someone sends Stars to your posts, photos, videos, or profile, they will appear here automatically.'}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {receivedGifts.map((gift) => (
                      <div
                        key={gift.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-gray-50 dark:bg-[#3A3B3C]/60 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={gift.senderAvatar}
                            alt={gift.senderName}
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-gray-900 dark:text-white truncate">
                              {gift.senderName}
                            </p>
                            <p className="text-[11px] text-gray-500 dark:text-[#B0B3B8] truncate">
                              {gift.message ? `“${gift.message}” • ` : ''}
                              {new Date(gift.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 font-black shrink-0 flex items-center gap-1">
                          +{gift.stars} <FacebookStarIcon className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Withdrawal History */}
              {withdrawals.length > 0 && (
                <div className="rounded-2xl border border-gray-200 dark:border-[#3E4042] p-3.5 space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 dark:text-[#B0B3B8]">
                    {isBn ? 'আপনার উইথড্র ইতিহাস' : 'Your Withdrawal Requests'}
                  </h4>
                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {withdrawals.map((wd) => (
                      <div
                        key={wd.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-gray-50 dark:bg-[#3A3B3C]/60 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 dark:text-white">
                            ৳{wd.amountBdt.toLocaleString()} ({wd.starsSold} ⭐) •{' '}
                            <span className="uppercase">{wd.method}</span>
                          </p>
                          <p className="text-[11px] text-gray-500 dark:text-[#B0B3B8] font-mono">
                            {wd.accountNumber} • {new Date(wd.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg font-bold shrink-0 ${
                            wd.status === 'paid'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : wd.status === 'rejected'
                              ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          }`}
                        >
                          {wd.status === 'paid'
                            ? isBn
                              ? 'পরিশোধিত'
                              : 'Paid'
                            : wd.status === 'rejected'
                            ? isBn
                              ? 'বাতিল'
                              : 'Rejected'
                            : isBn
                            ? 'প্রসেসিং'
                            : 'Pending'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 3: JUKTORA COIN & ADD DOLLAR ($1 = 100 JUKTORA COINS)              */}
          {/* ===================================================================== */}
          {activeTab === 'coins' && (
            <div className="space-y-4">
              {verifiedCoinOrder ? (
                <PaymentAiResultView
                  order={verifiedCoinOrder}
                  isBn={isBn}
                  onRetry={() => {
                    setVerifiedCoinOrder(null);
                    setCoinScreenshot(null);
                    setCoinError('');
                  }}
                  onDone={onClose}
                  extraActionButton={
                    verifiedCoinOrder.status === 'approved' ? (
                      <button
                        type="button"
                        onClick={() => setVerifiedCoinOrder(null)}
                        className="flex-1 py-2.5 px-4 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                      >
                        {isBn ? 'আরও ডলার/কয়েন যোগ করুন' : 'Add More Dollars'}
                      </button>
                    ) : undefined
                  }
                />
              ) : (
                <>
                  {/* Juktora Coin Vault Banner */}
                  <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 p-4 text-white shadow-md">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-purple-100">
                          {isBn ? 'আপনার যুক্তরা কয়েন ব্যালেন্স' : 'Your Juktora Coin Balance'}
                        </p>
                        <div className="flex items-baseline gap-2 mt-1">
                          <span className="text-3xl font-black tabular-nums flex items-center gap-1.5">
                            <Coins className="w-7 h-7 text-amber-300" />
                            {formattedCoins}
                          </span>
                          <span className="text-xs font-bold bg-black/25 px-2.5 py-1 rounded-full text-amber-200">
                            = ${(juktoraCoins / COINS_PER_USD).toFixed(2)} USD
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 bg-white/15 px-3 py-2 rounded-xl border border-white/20">
                        <p className="text-[10px] uppercase font-bold text-purple-100">
                          {isBn ? 'ফিক্সড রেট' : 'Official Rate'}
                        </p>
                        <p className="text-sm font-black text-amber-300">$1 = 1 Coin</p>
                      </div>
                    </div>
                    <p className="text-[11px] text-purple-100 mt-2 leading-relaxed">
                      {isBn
                        ? `প্রাপ্ত স্টার, গিফট স্টার ও যুক্তরা কয়েন — এই ৩টির মধ্যে যখন ইচ্ছা যেকোনোটিতে কনভার্ট করুন (${STARS_PER_COIN} ⭐ = ১ কয়েন, ১ প্রাপ্ত ⭐ = ১ গিফট ⭐)।`
                        : `Convert anytime between Received Stars, Giftable Stars & Juktora Coins (${STARS_PER_COIN} ⭐ = 1 Coin, 1 Received ⭐ = 1 Giftable ⭐).`}
                    </p>
                  </div>

                  {/* Universal 3-Way Converter inside Coins tab */}
                  {renderUniversalConverterCard()}

                  {/* Add Dollar ($) -> Juktora Coin ($1 = 1 Coin) */}
                  <div className="space-y-3.5 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-extrabold uppercase tracking-wider text-gray-600 dark:text-[#B0B3B8] flex items-center gap-1.5">
                        <DollarSign className="w-4 h-4 text-emerald-500" />
                        {isBn
                          ? 'ডলার অ্যাড করুন ($1 = 1 যুক্তরা কয়েন)'
                          : 'Add Dollars ($1 = 1 Juktora Coin)'}
                      </label>
                      <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400">
                        $1 = 1 Coin = ৳{USD_TO_BDT_RATE}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {DOLLAR_COIN_PACKAGES.map((pkg) => {
                        const selected = !isUsingCustomUsd && selectedUsdPkgId === pkg.id;
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => {
                              setSelectedUsdPkgId(pkg.id);
                              setCustomUsdInput('');
                            }}
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              selected
                                ? 'border-purple-500 bg-purple-50 dark:bg-purple-500/15 ring-2 ring-purple-500/30'
                                : 'border-gray-200 dark:border-[#3E4042] bg-gray-50 dark:bg-[#3A3B3C]/50 hover:border-purple-400'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                                ${pkg.usd}
                              </span>
                              {pkg.badge && (
                                <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-700 dark:text-purple-300">
                                  {pkg.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-extrabold text-gray-900 dark:text-white mt-1 flex items-center gap-1">
                              <Coins className="w-3.5 h-3.5 text-amber-500" />
                              {pkg.coins.toLocaleString()}{' '}
                              {isBn ? 'যুক্তরা কয়েন' : pkg.coins === 1 ? 'Coin' : 'Coins'}
                            </p>
                            <p className="text-[11px] text-gray-500 dark:text-[#B0B3B8] mt-0.5">
                              ৳{pkg.baseBdt.toLocaleString()} + Send Money ফি
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom Dollar ($) Input with Live Coin Preview */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                      <input
                        type="number"
                        min={1}
                        step="1"
                        placeholder={
                          isBn
                            ? 'অথবা কাস্টম ডলার লিখুন (যেমন: $3 = 3 কয়েন)'
                            : 'Or custom Dollar amount (e.g. $3 = 3 Coins)'
                        }
                        value={customUsdInput}
                        onChange={(e) => setCustomUsdInput(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-xs sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                      <div className="px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-extrabold text-amber-700 dark:text-amber-300 flex items-center justify-between">
                        <span>${activeUsdAmount} USD =</span>
                        <span className="text-sm font-black flex items-center gap-1">
                          <Coins className="w-4 h-4" />
                          {activeCoinsToCredit.toLocaleString()}{' '}
                          {isBn ? 'যুক্তরা কয়েন' : activeCoinsToCredit === 1 ? 'Coin' : 'Coins'}
                        </span>
                      </div>
                    </div>

                    {/* Select Manual Wallet for Dollar Add */}
                    <div className="grid grid-cols-3 gap-2.5">
                      {(
                        [
                          { id: 'bkash', label: 'bKash', color: 'border-[#E2136E] text-[#E2136E] bg-[#E2136E]/10' },
                          { id: 'nagad', label: 'Nagad', color: 'border-[#F7941D] text-[#D97706] bg-[#F7941D]/10' },
                          { id: 'rocket', label: 'Rocket', color: 'border-[#8C3494] text-[#8C3494] bg-[#8C3494]/10' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setCoinPayMethod(m.id)}
                          className={`py-2 px-3 rounded-xl border font-extrabold text-xs sm:text-sm transition-all flex flex-col items-center justify-center cursor-pointer ${
                            coinPayMethod === m.id
                              ? `${m.color} ring-2 ring-current/25`
                              : 'border-gray-200 dark:border-[#3E4042] text-gray-700 dark:text-[#E4E6EB] bg-gray-50 dark:bg-[#3A3B3C]/50'
                          }`}
                        >
                          <span>{m.label}</span>
                          <span className="text-[10px] font-semibold opacity-80">Personal</span>
                        </button>
                      ))}
                    </div>

                    {/* Send Money Breakdown Card for Dollar -> Juktora Coin */}
                    <div className="rounded-2xl border-2 border-purple-500/35 bg-purple-50/60 dark:bg-purple-500/10 p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-purple-500/20">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-300">
                            {coinPayMethod.toUpperCase()} {coinReceivingType} Account
                          </p>
                          <p className="text-lg font-black tracking-wide font-mono text-gray-900 dark:text-white">
                            {coinReceivingNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(coinReceivingNumber, 'coin_number')}
                          className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedField === 'coin_number' ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              {isBn ? 'কপি হয়েছে' : 'Copied'}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              {isBn ? 'নম্বর কপি' : 'Copy'}
                            </>
                          )}
                        </button>
                      </div>

                      <div className="space-y-1 text-xs sm:text-sm">
                        <div className="flex justify-between text-gray-700 dark:text-[#E4E6EB]">
                          <span>
                            ${activeUsdAmount} USD →{' '}
                            <strong>{activeCoinsToCredit.toLocaleString()} Juktora Coins</strong>:
                          </span>
                          <span className="font-bold">৳{coinFeeBreakdown.baseAmount.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between text-amber-700 dark:text-amber-300 font-semibold">
                          <span>{isBn ? 'Send Money খরচ (হাজারে ২০ টাকা):' : 'Send Money Fee (৳20/1,000):'}</span>
                          <span>+ ৳{coinFeeBreakdown.sendMoneyFee.toLocaleString()}</span>
                        </div>
                        <div className="pt-1.5 border-t border-purple-500/20 flex justify-between items-center font-extrabold text-gray-900 dark:text-white">
                          <span>{isBn ? 'মোট পাঠাতে হবে:' : 'Total Send Money:'}</span>
                          <span className="text-base font-black text-purple-600 dark:text-purple-300">
                            ৳{coinFeeBreakdown.totalPayable.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    <form onSubmit={handleSubmitCoinTopup} className="space-y-3">
                      {coinError && (
                        <p className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 px-3 py-2 rounded-xl border border-red-200 dark:border-red-500/25">
                          {coinError}
                        </p>
                      )}

                      <PaymentScreenshotUploader
                        screenshot={coinScreenshot}
                        onSelectScreenshot={(prep) => {
                          setCoinScreenshot(prep);
                          setCoinError('');
                        }}
                        onError={(msg) => setCoinError(msg)}
                        isBn={isBn}
                        receivingNumber={coinReceivingNumber}
                        payableAmount={coinFeeBreakdown.totalPayable}
                        methodLabel={coinPayMethod.toUpperCase()}
                        disabled={isVerifyingCoin}
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="tel"
                          disabled={isVerifyingCoin}
                          placeholder={isBn ? 'আপনার নম্বর (ঐচ্ছিক)' : 'Sender Number (Optional)'}
                          value={coinSenderPhone}
                          onChange={(e) => setCoinSenderPhone(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                        />
                        <input
                          type="text"
                          disabled={isVerifyingCoin}
                          placeholder={isBn ? 'TrxID (ঐচ্ছিক — AI পড়ে নিবে)' : 'TrxID (Optional)'}
                          value={coinTrxId}
                          onChange={(e) => setCoinTrxId(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-xs uppercase font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isVerifyingCoin || !coinScreenshot}
                        className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 disabled:opacity-55 text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        {isVerifyingCoin ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>
                              {isBn
                                ? 'AI স্ক্রিনশট মিলিয়ে দেখছে...'
                                : 'AI is verifying your screenshot...'}
                            </span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-4 h-4 text-amber-300" />
                            <span>
                              {isBn
                                ? `$${activeUsdAmount} অ্যাড করুন → ${activeCoinsToCredit.toLocaleString()} যুক্তরা কয়েন নিন`
                                : `Verify & Add $${activeUsdAmount} (${activeCoinsToCredit.toLocaleString()} Coins)`}
                            </span>
                          </>
                        )}
                      </button>
                    </form>

                    {/* Recent Coin Activity */}
                    {(coinHistory.length > 0 || myCoinOrders.length > 0) && (
                      <div className="pt-3 border-t border-gray-200 dark:border-[#3E4042] space-y-2">
                        <p className="text-xs font-bold text-gray-500 dark:text-[#B0B3B8]">
                          {isBn ? 'যুক্তরা কয়েন লেনদেন ইতিহাস' : 'Recent Juktora Coin Activity'}
                        </p>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {coinHistory.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 p-2 rounded-xl bg-gray-50 dark:bg-[#3A3B3C]/60 text-xs"
                            >
                                <span className="text-gray-800 dark:text-gray-200 truncate">
                                  {item.description}
                                </span>
                                {item.type === 'received_to_giftable' ||
                                item.type === 'giftable_to_received' ? (
                                  <span className="font-black shrink-0 text-amber-500">
                                    {(item.starsAmount || 0).toLocaleString()} ⭐ ⇄
                                  </span>
                                ) : (
                                  <span
                                    className={`font-black shrink-0 ${
                                      item.coinsDelta >= 0 ? 'text-emerald-500' : 'text-rose-500'
                                    }`}
                                  >
                                    {item.coinsDelta >= 0
                                      ? `+${item.coinsDelta}`
                                      : item.coinsDelta}{' '}
                                    🪙
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 4: BUY STARS (MANUAL SEND MONEY + AI VERIFY)                      */}
          {/* ===================================================================== */}
          {activeTab === 'buy' && (
            <>
              {verifiedOrder ? (
                <PaymentAiResultView
                  order={verifiedOrder}
                  isBn={isBn}
                  onRetry={() => {
                    setVerifiedOrder(null);
                    setScreenshot(null);
                    setBuyError('');
                  }}
                  onDone={() => {
                    if (verifiedOrder.status === 'approved' && target) {
                      setVerifiedOrder(null);
                      setActiveTab('send');
                    } else {
                      onClose();
                    }
                  }}
                  extraActionButton={
                    verifiedOrder.status === 'approved' ? (
                      <button
                        type="button"
                        onClick={() => setVerifiedOrder(null)}
                        className="flex-1 py-2.5 px-4 bg-[#1877F2] hover:bg-[#166FE5] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                      >
                        {isBn ? 'আরও স্টার কিনুন' : 'Buy More Stars'}
                      </button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="space-y-4">
                  {/* Quick Convert Banner if user already has Received Stars or Juktora Coins */}
                  {(starsReceived > 0 || juktoraCoins > 0) && (
                    <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-purple-800 dark:text-purple-200">
                        {isBn
                          ? 'আপনি প্রাপ্ত স্টার বা যুক্তরা কয়েন থেকেও যখন ইচ্ছা গিফট স্টারে কনভার্ট করতে পারবেন!'
                          : 'Convert your Received Stars or Juktora Coins into Giftable Stars anytime!'}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {starsReceived > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              jumpToConvertPair(
                                'received_stars',
                                'giftable_stars',
                                starsReceived,
                                'wallet'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                          >
                            {isBn ? 'প্রাপ্ত ⭐ → গিফট ⭐' : 'Received → Gift ⭐'}
                          </button>
                        )}
                        {juktoraCoins > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              jumpToConvertPair(
                                'juktora_coins',
                                'giftable_stars',
                                undefined,
                                'coins'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold cursor-pointer"
                          >
                            {isBn ? 'কয়েন → স্টার' : 'Coin → Stars'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Step 1: Select Star Package */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-[#B0B3B8] mb-2">
                      {isBn ? '১. স্টার প্যাকেজ নির্বাচন করুন' : '1. Choose Star Package'}
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {STAR_PACKAGES.map((pkg) => {
                        const selected = !isUsingCustomBuy && selectedPackageId === pkg.id;
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => {
                              setSelectedPackageId(pkg.id);
                              setCustomBuyStars('');
                            }}
                            className={`relative p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              selected
                                ? 'border-[#1877F2] bg-[#E7F3FF]/60 dark:bg-[#1877F2]/15 ring-2 ring-[#1877F2]/30'
                                : 'border-gray-200 dark:border-[#3E4042] bg-gray-50 dark:bg-[#3A3B3C]/50 hover:border-[#1877F2]/60'
                            }`}
                          >
                            {pkg.badge && (
                              <span className="inline-block text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 mb-1">
                                {pkg.badge}
                              </span>
                            )}
                            <div className="flex items-center gap-1.5 font-extrabold text-[15px] text-gray-900 dark:text-white">
                              <FacebookStarIcon className="w-4 h-4" />
                              {pkg.stars.toLocaleString()}
                            </div>
                            <p className="text-xs font-bold text-[#1877F2] dark:text-[#4599FF] mt-0.5">
                              ৳{pkg.priceBdt.toLocaleString()}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-2.5">
                      <input
                        type="number"
                        min={20}
                        placeholder={
                          isBn
                            ? 'অথবা কাস্টম স্টার সংখ্যা লিখুন (কমপক্ষে ২০ স্টার, ১ স্টার = ৳১)'
                            : 'Or enter custom Stars quantity (min 20 Stars, 1 Star = ৳1)'
                        }
                        value={customBuyStars}
                        onChange={(e) => setCustomBuyStars(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-xs sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                      />
                    </div>
                  </div>

                  {/* Step 2: Select Wallet (bKash / Nagad / Rocket Personal) */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-[#B0B3B8] mb-2">
                      {isBn
                        ? '২. পেমেন্ট মাধ্যম নির্বাচন করুন (Personal Send Money)'
                        : '2. Select Wallet (Personal Send Money)'}
                    </label>
                    <div className="grid grid-cols-3 gap-2.5">
                      {(
                        [
                          {
                            id: 'bkash',
                            label: 'bKash',
                            color: 'border-[#E2136E] text-[#E2136E] bg-[#E2136E]/10',
                          },
                          {
                            id: 'nagad',
                            label: 'Nagad',
                            color: 'border-[#F7941D] text-[#D97706] bg-[#F7941D]/10',
                          },
                          {
                            id: 'rocket',
                            label: 'Rocket',
                            color: 'border-[#8C3494] text-[#8C3494] bg-[#8C3494]/10',
                          },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPaymentMethod(m.id)}
                          className={`py-2.5 px-3 rounded-xl border font-extrabold text-sm transition-all flex flex-col items-center justify-center cursor-pointer ${
                            paymentMethod === m.id
                              ? `${m.color} ring-2 ring-current/25`
                              : 'border-gray-200 dark:border-[#3E4042] text-gray-700 dark:text-[#E4E6EB] bg-gray-50 dark:bg-[#3A3B3C]/50'
                          }`}
                        >
                          <span>{m.label}</span>
                          <span className="text-[10px] font-semibold opacity-80">Personal</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Breakdown Card */}
                  <div className="rounded-2xl border-2 border-[#1877F2]/35 bg-[#F0F7FF] dark:bg-[#1877F2]/10 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#1877F2]/20">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#1877F2] dark:text-[#4599FF]">
                          {paymentMethod.toUpperCase()} {receivingType} Account
                        </p>
                        <p className="text-xl font-black tracking-wide font-mono text-gray-900 dark:text-white">
                          {receivingNumber}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(receivingNumber, 'number')}
                        className="px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                      >
                        {copiedField === 'number' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            {isBn ? 'কপি হয়েছে' : 'Copied'}
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            {isBn ? 'নম্বর কপি' : 'Copy Number'}
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-1.5 text-sm">
                      <div className="flex items-center justify-between text-gray-700 dark:text-[#E4E6EB]">
                        <span>
                          {isBn
                            ? `স্টার প্যাকেজ (${purchaseStarsCount.toLocaleString()} ⭐):`
                            : `Stars Price (${purchaseStarsCount.toLocaleString()} ⭐):`}
                        </span>
                        <span className="font-bold tabular-nums">
                          ৳{feeBreakdown.baseAmount.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-amber-700 dark:text-amber-300">
                        <span className="flex items-center gap-1 text-xs sm:text-sm font-semibold">
                          <Info className="w-3.5 h-3.5 shrink-0" />
                          {isBn
                            ? 'Send Money খরচ (হাজারে ২০ টাকা):'
                            : 'Send Money Charge (৳20 per ৳1,000):'}
                        </span>
                        <span className="font-bold tabular-nums">
                          + ৳{feeBreakdown.sendMoneyFee.toLocaleString()}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-[#1877F2]/20 flex items-center justify-between">
                        <span className="font-extrabold text-gray-900 dark:text-white">
                          {isBn ? 'সর্বমোট পাঠাতে হবে:' : 'Total Amount to Send:'}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-black tabular-nums text-[#1877F2] dark:text-[#4599FF]">
                            ৳{feeBreakdown.totalPayable.toLocaleString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(String(feeBreakdown.totalPayable), 'amount')}
                            className="p-1.5 rounded-lg bg-white dark:bg-[#3A3B3C] border border-gray-200 dark:border-[#4E4F50] text-gray-700 dark:text-gray-200 hover:bg-gray-100 cursor-pointer"
                            title="Copy total payable amount"
                          >
                            {copiedField === 'amount' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Step 3: Screenshot Upload & AI Verification Form */}
                  <form onSubmit={handleSubmitPurchase} className="space-y-3.5">
                    {buyError && (
                      <p className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 px-3 py-2.5 rounded-xl border border-red-200 dark:border-red-500/25">
                        {buyError}
                      </p>
                    )}

                    <PaymentScreenshotUploader
                      screenshot={screenshot}
                      onSelectScreenshot={(prep) => {
                        setScreenshot(prep);
                        setBuyError('');
                      }}
                      onError={(msg) => setBuyError(msg)}
                      isBn={isBn}
                      receivingNumber={receivingNumber}
                      payableAmount={feeBreakdown.totalPayable}
                      methodLabel={paymentMethod.toUpperCase()}
                      disabled={isVerifying}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-[#E4E6EB] mb-1">
                          {isBn
                            ? `আপনার ${paymentMethod.toUpperCase()} নম্বর (ঐচ্ছিক)`
                            : `Sender ${paymentMethod.toUpperCase()} Number (Optional)`}
                        </label>
                        <input
                          type="tel"
                          disabled={isVerifying}
                          placeholder="01XXXXXXXXX"
                          value={senderPhone}
                          onChange={(e) => setSenderPhone(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-xs sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-[#E4E6EB] mb-1">
                          {isBn
                            ? 'TrxID (ঐচ্ছিক — AI স্ক্রিনশট থেকে পড়ে নিবে)'
                            : 'TrxID (Optional — AI reads screenshot)'}
                        </label>
                        <input
                          type="text"
                          disabled={isVerifying}
                          placeholder="e.g. BKA89X72KL"
                          value={transactionId}
                          onChange={(e) => setTransactionId(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-gray-300 dark:border-[#3E4042] bg-white dark:bg-[#3A3B3C] text-xs sm:text-sm uppercase font-mono text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isVerifying || !screenshot}
                      className="w-full py-3 px-4 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-55 text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {isVerifying ? (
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
                          <ShieldCheck className="w-4 h-4" />
                          <span>
                            {isBn
                              ? `স্ক্রিনশট জমা দিন ও ${purchaseStarsCount.toLocaleString()} ⭐ অ্যাপ্রুভ নিন`
                              : `Submit Screenshot & Verify ৳${feeBreakdown.totalPayable.toLocaleString()}`}
                          </span>
                        </>
                      )}
                    </button>
                  </form>

                  {/* Recent Star Purchase History */}
                  {myStarOrders.length > 0 && (
                    <div className="pt-3 border-t border-gray-200 dark:border-[#3E4042]">
                      <p className="text-xs font-bold text-gray-500 dark:text-[#B0B3B8] mb-2">
                        {isBn ? 'আপনার সাম্প্রতিক স্টার পেমেন্ট সমূহ' : 'Your Recent Star Payments'}
                      </p>
                      <div className="space-y-2">
                        {myStarOrders.map((ord) => (
                          <div
                            key={ord.id}
                            className="p-2.5 rounded-xl bg-gray-50 dark:bg-[#3A3B3C]/60 border border-gray-200/70 dark:border-[#3E4042] text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-bold text-gray-900 dark:text-white truncate">
                                  {ord.starsAmount?.toLocaleString() || ''} ⭐ • ৳
                                  {ord.amount.toLocaleString()} ({ord.paymentMethod.toUpperCase()})
                                </p>
                                <p className="text-[11px] text-gray-500 dark:text-[#B0B3B8] font-mono truncate">
                                  TrxID: {ord.transactionId}
                                </p>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 shrink-0 ${
                                  ord.status === 'approved'
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : ord.status === 'rejected'
                                    ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {ord.status === 'approved' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : ord.status === 'rejected' ? (
                                  <XCircle className="w-3.5 h-3.5" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5" />
                                )}
                                {ord.status === 'approved'
                                  ? isBn
                                    ? 'অ্যাপ্রুভড'
                                    : 'Approved'
                                  : ord.status === 'rejected'
                                  ? isBn
                                    ? 'অ্যাপ্রুভ হয়নি'
                                    : 'Rejected'
                                  : isBn
                                  ? 'পেন্ডিং'
                                  : 'Pending'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
