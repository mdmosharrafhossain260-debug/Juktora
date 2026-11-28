import React, { useState, useEffect } from 'react';
import {
  Download,
  Smartphone,
  Tablet,
  Monitor,
  X,
  Check,
  ExternalLink,
  Copy,
  Share,
  MoreVertical,
  PlusSquare,
} from 'lucide-react';
import { usePWAInstall, PWADeviceType } from '../hooks/usePWAInstall';
import { db, dbEventBus } from '../services/db';

interface PWAInstallButtonProps {
  variant?: 'login';
  onActionComplete?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'login',
  onActionComplete,
}) => {
  const { isInstalled, isInstallable, install, openInstallModal } = usePWAInstall();
  const [lang, setLang] = useState(db.getLanguage());

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => setLang(db.getLanguage()));
    return () => unsub();
  }, []);

  if (isInstalled || variant !== 'login') {
    return null;
  }

  const isBn = lang === 'bn';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      openInstallModal();
    }
    onActionComplete?.();
  };

  return (
    <div className="mt-4 bg-[#242526] border border-slate-700/90 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-md">
      <div className="flex items-center gap-3 min-w-0">
        <img
          src="/pwa-192x192.png"
          alt="Juktora App"
          className="w-10 h-10 rounded-xl object-cover shrink-0 shadow-xs"
        />
        <div className="min-w-0 text-left">
          <p className="text-xs sm:text-sm font-extrabold text-white truncate">
            {isBn ? 'Juktora অ্যাপ ডাউনলোড করুন' : 'Download Juktora App'}
          </p>
          <p className="text-[11px] text-slate-400 truncate">
            {isBn
              ? 'Android, iPhone, Tablet ও Desktop-এ ব্যবহার করুন'
              : 'Install on Mobile, Tablet & Desktop'}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleClick}
        className="px-3.5 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{isBn ? 'ডাউনলোড' : 'Download App'}</span>
      </button>
    </div>
  );
};

export const PWAInstallBanner: React.FC = () => null;

export const PWAInstallModal: React.FC = () => {
  const {
    isInstalled,
    isInstallable,
    isModalOpen,
    deviceType,
    isIOS,
    isInIframe,
    install,
    closeInstallModal,
  } = usePWAInstall();
  const [selectedTab, setSelectedTab] = useState<PWADeviceType>(deviceType);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [lang, setLang] = useState(db.getLanguage());

  useEffect(() => {
    setSelectedTab(deviceType);
  }, [deviceType, isModalOpen]);

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => setLang(db.getLanguage()));
    return () => unsub();
  }, []);

  if (!isModalOpen || isInstalled) {
    return null;
  }

  const isBn = lang === 'bn';
  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = () => {
    navigator.clipboard?.writeText(appUrl).catch(() => {});
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2500);
  };

  return (
    <div
      onClick={closeInstallModal}
      className="fixed inset-0 z-80 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#242526] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-white"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Juktora App"
              className="w-12 h-12 rounded-2xl object-cover shadow-md shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold text-white truncate">
                {isBn ? 'Juktora অ্যাপ ইনস্টল করুন' : 'Install Juktora App'}
              </h3>
              <p className="text-xs text-slate-400 truncate">
                {isBn
                  ? 'মোবাইল, ট্যাবলেট এবং কম্পিউটারের জন্য অফিসিয়াল ওয়েব অ্যাপ'
                  : 'Works on Android, iPhone, iPad, Windows & Mac'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeInstallModal}
            className="w-8 h-8 rounded-full bg-[#3a3b3c] hover:bg-slate-600 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Direct 1-Click Native Prompt if browser has queued beforeinstallprompt */}
          {isInstallable && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs sm:text-sm font-bold text-emerald-300">
                  {isBn ? '১-ক্লিক ইনস্টল প্রস্তুত!' : '1-Click Direct Install Ready!'}
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  {isBn
                    ? 'নিচের বাটনে চাপ দিলেই সরাসরি আপনার ডিভাইসে ইনস্টল হবে।'
                    : 'Click Install Now to add Juktora directly to your device.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => install()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isBn ? 'এখনই ইনস্টল করুন' : 'Install Now'}</span>
              </button>
            </div>
          )}

          {/* Embedded Preview Notice (if viewed inside an iframe where browsers block prompt) */}
          {isInIframe && !isInstallable && (
            <div className="p-3.5 rounded-xl bg-[#1877F2]/15 border border-[#1877F2]/40 space-y-2.5">
              <p className="text-xs font-bold text-blue-200 leading-relaxed">
                {isBn
                  ? 'সরাসরি অ্যাপ ইনস্টল করতে নিচের বাটনে ক্লিক করে ব্রাউজারের নতুন ট্যাবে (Chrome / Edge / Safari) ওয়েবসাইটটি খুলুন, তারপর "Install App" চাপুন:'
                  : 'To install directly on your device, open Juktora in a full browser tab (Chrome, Edge, or Safari) and tap "Install App":'}
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                <a
                  href={appUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isBn ? 'নতুন ট্যাবে খুলে ইনস্টল করুন' : 'Open in Browser Tab'}</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="px-3 py-2 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{isBn ? 'লিঙ্ক কপি হয়েছে!' : 'Link Copied!'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{isBn ? 'অ্যাপ লিঙ্ক কপি করুন' : 'Copy App Link'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Device Selector Tabs: Mobile | Tablet | Desktop */}
          <div className="grid grid-cols-3 gap-2 bg-[#18191a] p-1.5 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setSelectedTab('mobile')}
              className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                selectedTab === 'mobile'
                  ? 'bg-[#1877F2] text-white'
                  : 'text-slate-300 hover:bg-[#3a3b3c]'
              }`}
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'মোবাইল' : 'Mobile'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedTab('tablet')}
              className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                selectedTab === 'tablet'
                  ? 'bg-[#1877F2] text-white'
                  : 'text-slate-300 hover:bg-[#3a3b3c]'
              }`}
            >
              <Tablet className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'ট্যাবলেট' : 'Tablet'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedTab('desktop')}
              className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                selectedTab === 'desktop'
                  ? 'bg-[#1877F2] text-white'
                  : 'text-slate-300 hover:bg-[#3a3b3c]'
              }`}
            >
              <Monitor className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'ডেস্কটপ' : 'Desktop'}</span>
            </button>
          </div>

          {/* Step-by-Step Instructions for Selected Device */}
          {selectedTab === 'mobile' && (
            <div className="space-y-3">
              {/* Android Mobile */}
              <div className="p-3.5 rounded-xl bg-[#18191a] border border-slate-800 space-y-2">
                <p className="text-xs font-extrabold text-emerald-400 uppercase tracking-wide">
                  Android Phone (Chrome / Samsung Internet / Edge)
                </p>
                <ol className="text-xs text-slate-200 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    {isBn ? (
                      <>
                        Chrome ব্রাউজারে ওয়েবসাইটটি খুলে উপরে থাকা <strong>Install App</strong> বাটনে চাপুন, অথবা উপরের ডান কোণায় <MoreVertical className="w-3.5 h-3.5 inline text-slate-300" /> (৩-ডট মেনু) চাপুন।
                      </>
                    ) : (
                      <>
                        Open in Chrome and tap <strong>Install App</strong>, or tap the top-right <MoreVertical className="w-3.5 h-3.5 inline text-slate-300" /> menu.
                      </>
                    )}
                  </li>
                  <li>
                    {isBn ? (
                      <>
                        <strong>Install app</strong> বা <strong>Add to Home screen</strong> সিলেক্ট করে <strong>Install</strong> চাপুন — ফোনের অ্যাপ লিস্টে <strong>Juktora</strong> যুক্ত হয়ে যাবে!
                      </>
                    ) : (
                      <>
                        Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>) and confirm.
                      </>
                    )}
                  </li>
                </ol>
              </div>

              {/* iPhone Safari */}
              <div className="p-3.5 rounded-xl bg-[#18191a] border border-slate-800 space-y-2">
                <p className="text-xs font-extrabold text-[#4599FF] uppercase tracking-wide">
                  iPhone (Safari Browser) {isIOS ? '· Your Device' : ''}
                </p>
                <ol className="text-xs text-slate-200 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    {isBn ? (
                      <>
                        Safari ব্রাউজারের নিচে থাকা <strong>Share</strong> বাটনে (<Share className="w-3.5 h-3.5 inline text-[#4599FF]" />) ট্যাপ করুন।
                      </>
                    ) : (
                      <>
                        Tap the <strong>Share</strong> button (<Share className="w-3.5 h-3.5 inline text-[#4599FF]" />) in the Safari toolbar.
                      </>
                    )}
                  </li>
                  <li>
                    {isBn ? (
                      <>
                        নিচে স্ক্রল করে <strong>Add to Home Screen</strong> (<PlusSquare className="w-3.5 h-3.5 inline text-slate-300" />) চাপুন এবং উপরে <strong>Add</strong> চাপুন।
                      </>
                    ) : (
                      <>
                        Scroll down, tap <strong>Add to Home Screen</strong> (<PlusSquare className="w-3.5 h-3.5 inline text-slate-300" />), then tap <strong>Add</strong>.
                      </>
                    )}
                  </li>
                </ol>
              </div>
            </div>
          )}

          {selectedTab === 'tablet' && (
            <div className="space-y-3">
              {/* Android Tablet */}
              <div className="p-3.5 rounded-xl bg-[#18191a] border border-slate-800 space-y-2">
                <p className="text-xs font-extrabold text-emerald-400 uppercase tracking-wide">
                  Android Tablet (Chrome / Edge)
                </p>
                <ol className="text-xs text-slate-200 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    {isBn ? (
                      <>
                        অ্যাড্রেস বারের ডান পাশের ইনস্টল আইকন অথবা উপরের <MoreVertical className="w-3.5 h-3.5 inline text-slate-300" /> মেনুতে ট্যাপ করুন।
                      </>
                    ) : (
                      <>
                        Tap the install icon in the address bar or open the <MoreVertical className="w-3.5 h-3.5 inline text-slate-300" /> browser menu.
                      </>
                    )}
                  </li>
                  <li>
                    {isBn ? (
                      <>
                        <strong>Install app</strong> নির্বাচন করে কনফার্ম করলেই ট্যাবের হোম স্ক্রিনে <strong>Juktora</strong> অ্যাপ চলে আসবে।
                      </>
                    ) : (
                      <>
                        Select <strong>Install app</strong> to add Juktora as a full-screen tablet app.
                      </>
                    )}
                  </li>
                </ol>
              </div>

              {/* iPad Safari */}
              <div className="p-3.5 rounded-xl bg-[#18191a] border border-slate-800 space-y-2">
                <p className="text-xs font-extrabold text-[#4599FF] uppercase tracking-wide">
                  iPad (iPadOS Safari)
                </p>
                <ol className="text-xs text-slate-200 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    {isBn ? (
                      <>
                        Safari-এর উপরের টুলবারে <strong>Share</strong> আইকনে (<Share className="w-3.5 h-3.5 inline text-[#4599FF]" />) ট্যাপ করুন।
                      </>
                    ) : (
                      <>
                        Tap the <strong>Share</strong> icon (<Share className="w-3.5 h-3.5 inline text-[#4599FF]" />) at the top-right of Safari.
                      </>
                    )}
                  </li>
                  <li>
                    {isBn ? (
                      <>
                        <strong>Add to Home Screen</strong> নির্বাচন করে <strong>Add</strong> চাপুন।
                      </>
                    ) : (
                      <>
                        Tap <strong>Add to Home Screen</strong> and confirm with <strong>Add</strong>.
                      </>
                    )}
                  </li>
                </ol>
              </div>
            </div>
          )}

          {selectedTab === 'desktop' && (
            <div className="p-3.5 rounded-xl bg-[#18191a] border border-slate-800 space-y-2.5">
              <p className="text-xs font-extrabold text-[#4599FF] uppercase tracking-wide">
                Windows · macOS · Linux · Chromebook (Chrome / Edge / Brave)
              </p>
              <ol className="text-xs text-slate-200 space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  {isBn ? (
                    <>
                      ব্রাউজারের অ্যাড্রেস বারের (URL বারের) ডান পাশে থাকা <strong>Install Juktora</strong> (<Download className="w-3.5 h-3.5 inline text-[#4599FF]" />) আইকনে ক্লিক করুন।
                    </>
                  ) : (
                    <>
                      Click the <strong>Install Juktora</strong> icon (<Download className="w-3.5 h-3.5 inline text-[#4599FF]" />) on the right side of your browser&apos;s address bar.
                    </>
                  )}
                </li>
                <li>
                  {isBn ? (
                    <>
                      অথবা ব্রাউজারের <MoreVertical className="w-3.5 h-3.5 inline text-slate-300" /> মেনু থেকে <strong>Cast, save, and share → Install Juktora...</strong> অপশনে ক্লিক করুন।
                    </>
                  ) : (
                    <>
                      Or open the browser <MoreVertical className="w-3.5 h-3.5 inline text-slate-300" /> menu → <strong>Cast, save, and share → Install page as app</strong>.
                    </>
                  )}
                </li>
                <li>
                  {isBn ? (
                    <>
                      ইনস্টল হলে কম্পিউটারের Desktop ও Taskbar/Dock থেকে সরাসরি আলাদা সফটওয়্যার/অ্যাপের মতো Juktora ওপেন হবে!
                    </>
                  ) : (
                    <>
                      Once installed, Juktora launches in its own standalone desktop window from your Desktop, Start Menu, or Dock!
                    </>
                  )}
                </li>
              </ol>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-800 bg-[#18191a]/60 flex items-center justify-end">
          <button
            type="button"
            onClick={closeInstallModal}
            className="px-5 py-2 rounded-xl bg-[#3a3b3c] hover:bg-slate-600 text-xs font-bold text-white transition-colors cursor-pointer"
          >
            {isBn ? 'ঠিক আছে' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => null;

