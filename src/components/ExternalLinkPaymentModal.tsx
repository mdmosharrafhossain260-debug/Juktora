import React, { useState } from 'react';
import {
  X,
  Globe,
  Coins,
  Sparkles,
  Smartphone,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ShieldCheck,
  Copy,
  Check,
} from 'lucide-react';
import { db } from '../services/db';
import { PaymentMethod } from '../types';
import {
  EXTERNAL_LINK_SHARE_FEE_BDT,
  EXTERNAL_LINK_SHARE_COINS,
  EXTERNAL_LINK_SHARE_STARS,
} from '../utils/externalLinkGuard';

interface ExternalLinkPaymentModalProps {
  externalUrls: string[];
  onClose: () => void;
  onPaid: (permitToken: string) => void;
}

async function prepareScreenshotPayload(file: File): Promise<{
  verifyDataUrl: string;
  thumbnailUrl: string;
  mimeType: string;
  fingerprint: string;
}> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read screenshot file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file.'));
    el.src = dataUrl;
  });

  const makeScaled = (maxDim: number, quality: number) => {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  };

  const verifyDataUrl = makeScaled(1200, 0.85);
  const thumbnailUrl = makeScaled(420, 0.72);
  const fpSource = `${file.name}:${file.size}:${verifyDataUrl.slice(-180)}`;
  let hash = 0;
  for (let i = 0; i < fpSource.length; i++) {
    hash = (hash * 31 + fpSource.charCodeAt(i)) >>> 0;
  }

  return {
    verifyDataUrl,
    thumbnailUrl,
    mimeType: 'image/jpeg',
    fingerprint: `fp_${hash.toString(16)}_${file.size}`,
  };
}

export const ExternalLinkPaymentModal: React.FC<ExternalLinkPaymentModalProps> = ({
  externalUrls,
  onClose,
  onPaid,
}) => {
  const currentUser = db.getCurrentUser();
  const isBn = db.getLanguage() === 'bn';
  const gateway = db.getPaymentConfig();

  const coinsBalance = Number(currentUser?.juktoraCoins) || 0;
  const totalStarsBalance =
    (Number(currentUser?.starsBalance) || 0) + (Number(currentUser?.starsReceived) || 0);

  const [tab, setTab] = useState<'wallet' | 'mobile_banking'>(
    coinsBalance >= EXTERNAL_LINK_SHARE_COINS || totalStarsBalance >= EXTERNAL_LINK_SHARE_STARS
      ? 'wallet'
      : 'mobile_banking'
  );
  const [method, setMethod] = useState<PaymentMethod>('bkash');
  const [senderPhone, setSenderPhone] = useState('');
  const [trxId, setTrxId] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedNumber, setCopiedNumber] = useState(false);

  const sendMoneyFee = method === 'bank' ? 0 : 5;
  const totalPayableBdt = EXTERNAL_LINK_SHARE_FEE_BDT + sendMoneyFee;

  const activeNumber =
    method === 'bank'
      ? gateway.bankTransfer.accountNumber
      : gateway[method]?.number || '01883239867';

  const handleWalletPay = async (wallet: 'coins' | 'stars') => {
    setErrorMsg('');
    setBusy(true);
    const res = await db.payForExternalLinkShare(wallet);
    setBusy(false);
    if (res.success && res.permitToken) {
      onPaid(res.permitToken);
    } else {
      setErrorMsg(res.error || 'Payment failed.');
    }
  };

  const handleScreenshotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!screenshotFile) {
      setErrorMsg(
        isBn
          ? 'পেমেন্ট সফল হওয়ার স্ক্রিনশট আপলোড করুন।'
          : 'Please upload your payment confirmation screenshot.'
      );
      return;
    }
    setErrorMsg('');
    setBusy(true);
    try {
      const shot = await prepareScreenshotPayload(screenshotFile);
      const reqRecord = await db.submitAndVerifyScreenshotPayment({
        userId: currentUser.id,
        userName: currentUser.name,
        userAvatar: currentUser.avatar,
        serviceType: 'external_link_share',
        baseAmount: EXTERNAL_LINK_SHARE_FEE_BDT,
        sendMoneyFee,
        serviceTitle: `External Website Link Share (${externalUrls[0] || 'Link'})`,
        amount: totalPayableBdt,
        paymentMethod: method,
        senderPhone: senderPhone.trim(),
        transactionId: trxId.trim(),
        screenshotVerifyDataUrl: shot.verifyDataUrl,
        screenshotThumbnailUrl: shot.thumbnailUrl,
        screenshotMimeType: shot.mimeType,
        screenshotFingerprint: shot.fingerprint,
      });

      if (reqRecord.status === 'approved') {
        const permitRes = await db.payForExternalLinkShare('approved_payment');
        setBusy(false);
        if (permitRes.success && permitRes.permitToken) {
          onPaid(permitRes.permitToken);
          return;
        }
        setErrorMsg(permitRes.error || 'Could not issue link share permit.');
      } else {
        setBusy(false);
        setErrorMsg(
          reqRecord.rejectionReason ||
            (isBn
              ? 'পেমেন্ট যাচাই সফল হয়নি। সঠিক Send Money স্ক্রিনশট দিন।'
              : 'Payment verification failed. Please upload a valid Send Money screenshot.')
        );
      }
    } catch (err: any) {
      setBusy(false);
      setErrorMsg(err?.message || 'Verification failed.');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-90 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border border-slate-700/90 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/95">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white leading-tight">
                {isBn ? 'এক্সটার্নাল লিংক শেয়ার পেমেন্ট' : 'External Website Link Share'}
              </h3>
              <p className="text-xs text-slate-400">
                {isBn
                  ? 'পেমেন্ট ছাড়া অন্য ওয়েবসাইটের লিংক শেয়ার করা যাবে না'
                  : 'Payment is required to share external website links'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Detected External URLs Notice */}
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {isBn
                  ? 'শনাক্তকৃত অন্য ওয়েবসাইটের লিংক:'
                  : 'Detected external website link(s):'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {externalUrls.slice(0, 3).map((u, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-md bg-slate-950/80 border border-slate-700 text-[11px] font-mono text-sky-300 truncate max-w-full"
                >
                  {u}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-amber-200/90 leading-relaxed">
              {isBn
                ? `অন্য ওয়েবসাইটের লিংক শেয়ার করতে হলে ৳${EXTERNAL_LINK_SHARE_FEE_BDT} (${EXTERNAL_LINK_SHARE_COINS} Juktora Coin অথবা ${EXTERNAL_LINK_SHARE_STARS} Stars) পে করতে হবে। পে না করলে লিংকটি শেয়ার হবে না।`
                : `Sharing links to external websites requires a fee of ৳${EXTERNAL_LINK_SHARE_FEE_BDT} (${EXTERNAL_LINK_SHARE_COINS} Juktora Coin or ${EXTERNAL_LINK_SHARE_STARS} Stars). Without payment, external links cannot be shared.`}
            </p>
          </div>

          {/* Payment Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 bg-slate-800/80 p-1 rounded-xl border border-slate-700/70">
            <button
              type="button"
              onClick={() => {
                setTab('wallet');
                setErrorMsg('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                tab === 'wallet'
                  ? 'bg-[#1877F2] text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span>{isBn ? 'ওয়ালেট দিয়ে পে' : 'Pay with Wallet'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('mobile_banking');
                setErrorMsg('');
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                tab === 'mobile_banking'
                  ? 'bg-[#1877F2] text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>bKash / Nagad / Rocket</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {tab === 'wallet' ? (
            <div className="space-y-3">
              {/* Pay with Juktora Coin */}
              <div className="p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-white flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-amber-400" />
                    <span>{EXTERNAL_LINK_SHARE_COINS} Juktora Coin ($1)</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isBn ? 'আপনার ব্যালেন্স:' : 'Your balance:'}{' '}
                    <span className="font-bold text-slate-200">{coinsBalance.toFixed(2)} Coins</span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy || coinsBalance < EXTERNAL_LINK_SHARE_COINS}
                  onClick={() => handleWalletPay('coins')}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-45 text-slate-950 font-bold text-xs transition-colors cursor-pointer shrink-0 flex items-center gap-1.5"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{isBn ? 'Coin দিয়ে পে করুন' : 'Pay 1 Coin'}</span>
                </button>
              </div>

              {/* Pay with Stars */}
              <div className="p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-yellow-400" />
                    <span>{EXTERNAL_LINK_SHARE_STARS} Stars</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isBn ? 'আপনার মোট Stars:' : 'Your total Stars:'}{' '}
                    <span className="font-bold text-slate-200">{totalStarsBalance} ⭐</span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy || totalStarsBalance < EXTERNAL_LINK_SHARE_STARS}
                  onClick={() => handleWalletPay('stars')}
                  className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-45 text-white font-bold text-xs transition-colors cursor-pointer shrink-0 flex items-center gap-1.5"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{isBn ? 'Stars দিয়ে পে করুন' : 'Pay 120 Stars'}</span>
                </button>
              </div>

              {coinsBalance < EXTERNAL_LINK_SHARE_COINS &&
                totalStarsBalance < EXTERNAL_LINK_SHARE_STARS && (
                  <p className="text-xs text-center text-slate-400 pt-1">
                    {isBn
                      ? 'ওয়ালেটে ব্যালেন্স না থাকলে উপরে "bKash / Nagad / Rocket" ট্যাবে ক্লিক করে সরাসরি পেমেন্ট করুন।'
                      : 'Insufficient wallet balance — switch to the bKash / Nagad / Rocket tab above to pay directly.'}
                  </p>
                )}
            </div>
          ) : (
            <form onSubmit={handleScreenshotSubmit} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {(['bkash', 'nagad', 'rocket'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`py-2 rounded-lg border text-xs font-bold uppercase tracking-wide cursor-pointer transition-colors ${
                      method === m
                        ? 'bg-[#1877F2]/20 border-[#1877F2] text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    {method.toUpperCase()} Personal (Send Money):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeNumber).catch(() => {});
                      setCopiedNumber(true);
                      setTimeout(() => setCopiedNumber(false), 1500);
                    }}
                    className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedNumber ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{activeNumber}</span>
                  </button>
                </div>
                <div className="text-xs font-bold text-emerald-400">
                  {isBn
                    ? `মোট পাঠাতে হবে: ৳${totalPayableBdt} (ফি ৳${EXTERNAL_LINK_SHARE_FEE_BDT} + চার্জ ৳${sendMoneyFee})`
                    : `Total Send Money: ৳${totalPayableBdt} (৳${EXTERNAL_LINK_SHARE_FEE_BDT} + ৳${sendMoneyFee} fee)`}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  placeholder={isBn ? 'আপনার নাম্বার (ঐচ্ছিক)' : 'Sender Number'}
                  className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-[#1877F2]"
                />
                <input
                  type="text"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder={isBn ? 'TrxID (ঐচ্ছিক)' : 'Transaction ID'}
                  className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-hidden focus:border-[#1877F2]"
                />
              </div>

              <label className="block border border-dashed border-slate-600 hover:border-[#1877F2] rounded-xl p-3 text-center cursor-pointer bg-slate-800/40 transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setScreenshotFile(f);
                      setScreenshotPreview(URL.createObjectURL(f));
                    }
                  }}
                />
                {screenshotPreview ? (
                  <div className="flex items-center justify-center gap-2.5">
                    <img
                      src={screenshotPreview}
                      alt="Payment Screenshot"
                      className="w-12 h-12 rounded-lg object-cover border border-slate-600"
                    />
                    <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      {isBn ? 'স্ক্রিনশট যুক্ত হয়েছে' : 'Screenshot attached'}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1 text-slate-300">
                    <Upload className="w-5 h-5 text-[#1877F2]" />
                    <span className="text-xs font-semibold">
                      {isBn
                        ? 'Send Money সফল হওয়ার স্ক্রিনশট আপলোড করুন'
                        : 'Upload Send Money confirmation screenshot'}
                    </span>
                  </div>
                )}
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>
                  {busy
                    ? isBn
                      ? 'পেমেন্ট যাচাই হচ্ছে...'
                      : 'Verifying Payment...'
                    : isBn
                    ? `পেমেন্ট যাচাই করে লিংক শেয়ার করুন (৳${totalPayableBdt})`
                    : `Verify Payment & Share Link (৳${totalPayableBdt})`}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
