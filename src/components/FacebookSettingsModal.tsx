import React, { useState } from 'react';
import {
  X,
  Settings,
  User,
  Lock,
  Bell,
  Globe,
  Film,
  Sliders,
  Smartphone,
  FileText,
  Download,
  Check,
  ChevronRight,
  ShieldCheck,
  Wifi,
  WifiOff,
  Moon,
  LogOut,
  ArrowLeft,
  MessageCircle,
  KeyRound,
  Mail,
  Phone,
  Eye,
  EyeOff,
  AlertCircle,
  Briefcase,
  Newspaper,
} from 'lucide-react';
import { User as UserType } from '../types';
import { db, dbEventBus } from '../services/db';
import { Language, getTranslation } from '../services/i18n';
import { VerifiedBadge } from './VerifiedBadge';

interface FacebookSettingsModalProps {
  currentUser: UserType;
  isOpen: boolean;
  onClose: () => void;
  onOpenProfile?: () => void;
  onOpenVerification?: () => void;
  onOpenJobs?: () => void;
  onOpenNews?: () => void;
  inline?: boolean;
}

type SettingsSection =
  | 'account_center'
  | 'password_security'
  | 'language'
  | 'preferences'
  | 'privacy'
  | 'notifications'
  | 'media'
  | 'permissions'
  | 'your_info'
  | 'legal'
  | 'jobs'
  | 'news';

export const FacebookSettingsModal: React.FC<FacebookSettingsModalProps> = ({
  currentUser,
  isOpen,
  onClose,
  onOpenProfile,
  onOpenVerification,
  onOpenJobs,
  onOpenNews,
  inline = false,
}) => {
  // In inline MobileMenuView-style mode, null shows the 2-column tile grid first; clicking any tile opens its detail card inline.
  const [selectedInlineSection, setSelectedInlineSection] = useState<SettingsSection | null>(() => {
    try {
      const saved = sessionStorage.getItem('juktora_settings_section_v1');
      if (saved) return saved as SettingsSection;
    } catch {}
    return null;
  });
  const [activeSection, setActiveSection] = useState<SettingsSection>(() => {
    try {
      const saved = sessionStorage.getItem('juktora_settings_section_v1');
      if (saved) return saved as SettingsSection;
    } catch {}
    return 'account_center';
  });

  React.useEffect(() => {
    try {
      if (inline) {
        sessionStorage.setItem('juktora_settings_section_v1', selectedInlineSection || '');
      }
    } catch {}
  }, [inline, selectedInlineSection]);
  const [currentLang, setCurrentLang] = useState<Language>(db.getLanguage());
  const [isLite, setIsLite] = useState<boolean>(db.isLiteMode());
  const [chatBubblesEnabled, setChatBubblesEnabled] = useState<boolean>(() => {
    return localStorage.getItem('juktora_chat_bubbles_enabled') !== 'false';
  });

  React.useEffect(() => {
    const sync = () => {
      setCurrentLang(db.getLanguage());
      setIsLite(db.isLiteMode());
      setChatBubblesEnabled(localStorage.getItem('juktora_chat_bubbles_enabled') !== 'false');
    };
    sync();
    const unsub = dbEventBus.subscribe(sync);
    return () => unsub();
  }, []);

  // Interactive settings state hydrated from db.getUserSettings()
  const initialPrefs = db.getUserSettings(currentUser.id);
  const [profileLocked, setProfileLocked] = useState(initialPrefs.profileLocked);
  const [defaultPostPrivacy, setDefaultPostPrivacy] = useState<'public' | 'friends' | 'only_me'>(
    initialPrefs.defaultPostPrivacy
  );
  const [friendRequestAudience, setFriendRequestAudience] = useState<'everyone' | 'friends_of_friends'>(
    initialPrefs.friendRequestAudience
  );
  const [videoAutoplay, setVideoAutoplay] = useState<'wifi' | 'cellular_wifi' | 'never'>(
    initialPrefs.videoAutoplay ? 'wifi' : 'never'
  );
  const [hdVideoUpload, setHdVideoUpload] = useState(initialPrefs.hdVideoUpload);
  const [pushNotifs, setPushNotifs] = useState(initialPrefs.pushNotifs);
  const [emailAlerts, setEmailAlerts] = useState(initialPrefs.emailAlerts);
  const [soundEnabled, setSoundEnabled] = useState(initialPrefs.soundEnabled);
  const [dataSaver, setDataSaver] = useState(initialPrefs.dataSaver);
  const [closeFriendIds, setCloseFriendIds] = useState<string[]>(initialPrefs.closeFriendIds);
  const [showFavoritesModal, setShowFavoritesModal] = useState(false);
  const [successToast, setSuccessToast] = useState('');

  // Contact Info (Email & Mobile Number) editor state + Old Contact OTP Verification
  const [contactEmail, setContactEmail] = useState(currentUser.email || '');
  const [contactPhone, setContactPhone] = useState(currentUser.phone || '');
  const [isEditingContact, setIsEditingContact] = useState(false);
  const [contactSaving, setContactSaving] = useState(false);
  const [contactError, setContactError] = useState('');
  const [oldVerifyChannel, setOldVerifyChannel] = useState<'email' | 'phone'>(
    currentUser.email ? 'email' : 'phone'
  );
  const [oldOtpSentInfo, setOldOtpSentInfo] = useState<{
    maskedDestination: string;
    codePreview?: string;
  } | null>(null);
  const [oldOtpInput, setOldOtpInput] = useState('');
  const [oldOtpBusy, setOldOtpBusy] = useState(false);
  const [verifiedChangeToken, setVerifiedChangeToken] = useState('');

  // Change Password state
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [confirmPassInput, setConfirmPassInput] = useState('');
  const [showPassFields, setShowPassFields] = useState(false);
  const [passSaving, setPassSaving] = useState(false);
  const [passError, setPassError] = useState('');

  React.useEffect(() => {
    setContactEmail(currentUser.email || '');
    setContactPhone(currentUser.phone || '');
    setOldVerifyChannel(currentUser.email ? 'email' : 'phone');
  }, [currentUser.id, currentUser.email, currentUser.phone]);

  if (!isOpen) return null;

  const t = (k: any) => getTranslation(currentLang, k);

  const triggerToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(''), 3000);
  };

  const toggleChatBubbles = () => {
    const next = !chatBubblesEnabled;
    localStorage.setItem('juktora_chat_bubbles_enabled', next ? 'true' : 'false');
    setChatBubblesEnabled(next);
    dbEventBus.notify();
    triggerToast(
      next
        ? 'Messenger Chat Bubbles enabled'
        : 'Messenger Chat Bubbles disabled'
    );
  };

  const isBn = currentLang === 'bn';

  const SECTIONS: {
    id: SettingsSection;
    label: string;
    subtitle: string;
    icon: any;
    iconBg: string;
    iconColor: string;
    tag?: string;
  }[] = [
    {
      id: 'account_center',
      label: isBn ? 'অ্যাকাউন্টস সেন্টার' : 'Accounts Center',
      subtitle: isBn ? 'নাম, ইমেইল ও মোবাইল নম্বর পরিবর্তন' : 'Name, email & mobile number',
      icon: User,
      iconBg: 'bg-blue-500/20',
      iconColor: 'text-[#1877F2]',
    },
    {
      id: 'password_security',
      label: isBn ? 'পাসওয়ার্ড ও নিরাপত্তা' : 'Password & Security',
      subtitle: isBn ? 'পাসওয়ার্ড পরিবর্তন ও লগইন সুরক্ষা' : 'Change password & login security',
      icon: KeyRound,
      iconBg: 'bg-sky-500/20',
      iconColor: 'text-sky-400',
    },
    {
      id: 'language',
      label: isBn ? 'ভাষা ও অনুবাদ' : 'Language & Translation',
      subtitle: isBn ? 'বাংলা (সক্রিয়)' : 'English (US)',
      icon: Globe,
      iconBg: 'bg-emerald-500/20',
      iconColor: 'text-emerald-400',
    },
    {
      id: 'preferences',
      label: isBn ? 'পছন্দসমূহ' : 'Preferences',
      subtitle: isBn ? 'থিম ও ফিড পছন্দ' : 'Theme & feed favorites',
      icon: Sliders,
      iconBg: 'bg-indigo-500/20',
      iconColor: 'text-indigo-400',
    },
    {
      id: 'privacy',
      label: isBn ? 'অডিয়েন্স ও প্রাইভেসি' : 'Audience & Visibility',
      subtitle: isBn ? 'প্রোফাইল লক ও পোস্ট প্রাইভেসি' : 'Profile lock & post privacy',
      icon: Lock,
      iconBg: 'bg-amber-500/20',
      iconColor: 'text-amber-400',
    },
    {
      id: 'notifications',
      label: isBn ? 'নোটিফিকেশন' : 'Notifications',
      subtitle: isBn ? 'পুশ, সাউন্ড ও ইমেইল অ্যালার্ট' : 'Push, sound & email alerts',
      icon: Bell,
      iconBg: 'bg-rose-500/20',
      iconColor: 'text-rose-400',
    },
    {
      id: 'media',
      label: isBn ? 'মিডিয়া ও ৫ মি. নীতিমালা' : 'Media & 5m Policy',
      subtitle: isBn ? 'এইচডি কোয়ালিটি ও অটোপ্লে' : 'HD quality & autoplay',
      icon: Film,
      iconBg: 'bg-cyan-500/20',
      iconColor: 'text-cyan-400',
    },
    {
      id: 'permissions',
      label: isBn ? 'পারমিশনসমূহ' : 'Permissions',
      subtitle: isBn ? 'ক্যামেরা, মাইক ও স্টোরেজ' : 'Camera, mic & storage',
      icon: Smartphone,
      iconBg: 'bg-purple-500/20',
      iconColor: 'text-purple-400',
    },
    {
      id: 'your_info',
      label: isBn ? 'আপনার তথ্য' : 'Your Information',
      subtitle: isBn ? 'তথ্য ডাউনলোড ও ক্যাশ পরিষ্কার' : 'Download copy & clear cache',
      icon: Download,
      iconBg: 'bg-teal-500/20',
      iconColor: 'text-teal-400',
    },
    {
      id: 'legal',
      label: isBn ? 'কমিউনিটি নীতিমালা' : 'Community Standards',
      subtitle: isBn ? 'প্ল্যাটফর্মের নিয়ম ও নিরাপত্তা' : 'Platform rules & safety',
      icon: FileText,
      iconBg: 'bg-orange-500/20',
      iconColor: 'text-orange-400',
    },
    {
      id: 'jobs',
      label: isBn ? 'জবস ও চাকরি' : 'Jobs & Careers',
      subtitle: isBn ? 'চাকরি খুঁজুন ও সার্কুলার পোস্ট করুন' : 'Search jobs, post openings & apply',
      icon: Briefcase,
      iconBg: 'bg-blue-600/20',
      iconColor: 'text-[#1877F2]',
    },
    {
      id: 'news',
      label: isBn ? 'নিউজ হাব' : 'News Hub',
      subtitle: isBn ? 'শীর্ষ পোর্টালের খবর ও নিউজ সাবমিট' : 'Live portal news & stories',
      icon: Newspaper,
      iconBg: 'bg-emerald-500/20',
      iconColor: 'text-emerald-400',
    },
  ];

  const renderSectionContent = (section: SettingsSection) => (
    <div className="space-y-4">
      {/* 1. Accounts Center */}
      {section === 'account_center' && (
        <div className="space-y-4">
          <div className="border border-slate-700/80 rounded-2xl p-4 bg-[#18191a]">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#1877F2] text-white flex items-center justify-center font-black text-sm">
                  J
                </div>
                <span className="font-extrabold text-sm text-white">Juktora Accounts Center</span>
              </div>
              <span className="text-xs text-[#1877F2] font-bold">Active Account</span>
            </div>
            <p className="text-xs text-slate-300 mb-4">
              Control settings for connected experiences across Juktora profiles, pages, and verified services.
            </p>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/60 border border-slate-700/60">
                <div>
                  <p className="text-xs font-bold text-white">Full Name</p>
                  <p className="text-xs text-slate-400">{currentUser.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenProfile) {
                      if (!inline) onClose();
                      onOpenProfile();
                    }
                  }}
                  className="text-xs text-[#1877F2] hover:underline font-bold cursor-pointer"
                >
                  Edit
                </button>
              </div>

              {/* Editable Email & Mobile Number Section (Requires Old Email/Phone OTP Verification) */}
              <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-white">
                      {isBn ? 'যোগাযোগের তথ্য (ইমেইল ও মোবাইল নম্বর)' : 'Contact Info (Email & Mobile Number)'}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {[currentUser.email, currentUser.phone].filter(Boolean).join(' · ') ||
                        (isBn ? 'ইমেইল বা মোবাইল নম্বর যোগ করুন' : 'Add your email or mobile number')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setContactError('');
                      setContactEmail(currentUser.email || '');
                      setContactPhone(currentUser.phone || '');
                      setOldOtpSentInfo(null);
                      setOldOtpInput('');
                      setVerifiedChangeToken('');
                      setOldVerifyChannel(currentUser.email ? 'email' : 'phone');
                      setIsEditingContact(!isEditingContact);
                    }}
                    className="text-xs text-[#1877F2] hover:underline font-bold cursor-pointer shrink-0"
                  >
                    {isEditingContact ? (isBn ? 'বন্ধ করুন' : 'Close') : isBn ? 'পরিবর্তন করুন' : 'Edit'}
                  </button>
                </div>

                {isEditingContact && (() => {
                  const hasExistingContact = Boolean(
                    (currentUser.email && currentUser.email.trim()) ||
                      (currentUser.phone && currentUser.phone.trim())
                  );
                  const needsOldVerification = hasExistingContact && !verifiedChangeToken;

                  return (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setContactError('');
                        if (needsOldVerification) {
                          setContactError(
                            isBn
                              ? 'ইমেইল বা নাম্বার পরিবর্তনের আগে আপনার আগের ইমেইল বা নাম্বারে পাঠানো কোড দিয়ে ভেরিফাই করুন।'
                              : 'Please verify the code sent to your previous email or mobile number first.'
                          );
                          return;
                        }
                        setContactSaving(true);
                        const res = await db.updateAccountContact({
                          email: contactEmail,
                          phone: contactPhone,
                          changeToken: verifiedChangeToken || undefined,
                        });
                        setContactSaving(false);
                        if (!res.success) {
                          setContactError(
                            res.error ||
                              (isBn ? 'যোগাযোগের তথ্য আপডেট করা যায়নি।' : 'Could not update contact info.')
                          );
                          return;
                        }
                        setIsEditingContact(false);
                        setVerifiedChangeToken('');
                        setOldOtpSentInfo(null);
                        setOldOtpInput('');
                        triggerToast(
                          isBn
                            ? 'ইমেইল ও মোবাইল নম্বর সফলভাবে আপডেট হয়েছে!'
                            : 'Email & mobile number updated successfully!'
                        );
                      }}
                      className="pt-2 border-t border-slate-700/70 space-y-3"
                    >
                      {contactError && (
                        <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-800/70 text-red-200 text-xs flex items-start gap-1.5">
                          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                          <span>{contactError}</span>
                        </div>
                      )}

                      {/* Step 1: Verify Previous Email / Mobile Number via 6-digit Code */}
                      {hasExistingContact && !verifiedChangeToken && (
                        <div className="p-3 rounded-xl bg-blue-950/35 border border-blue-500/40 space-y-2.5">
                          <div className="flex items-start gap-2">
                            <ShieldCheck className="w-4 h-4 text-[#4599FF] shrink-0 mt-0.5" />
                            <div className="text-xs text-slate-200 space-y-0.5">
                              <p className="font-bold text-white">
                                {isBn
                                  ? 'আগের ইমেইল বা নাম্বার ভেরিফিকেশন আবশ্যক'
                                  : 'Verify Previous Email or Mobile Number'}
                              </p>
                              <p className="text-[11px] text-slate-300">
                                {isBn
                                  ? 'নতুন ইমেইল বা নাম্বার বসানোর আগে আপনার বর্তমান ইমেইল বা নাম্বারে যাওয়া ৬-সংখ্যার কোড দিয়ে ভেরিফাই করুন।'
                                  : 'Before changing your email or mobile number, verify the 6-digit code sent to your current email or phone.'}
                              </p>
                            </div>
                          </div>

                          {currentUser.email && currentUser.phone && (
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setOldVerifyChannel('email');
                                  setOldOtpSentInfo(null);
                                }}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer truncate ${
                                  oldVerifyChannel === 'email'
                                    ? 'bg-[#1877F2]/25 border-[#1877F2] text-white'
                                    : 'bg-[#18191a] border-slate-700 text-slate-300'
                                }`}
                              >
                                📧 {currentUser.email}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOldVerifyChannel('phone');
                                  setOldOtpSentInfo(null);
                                }}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer truncate ${
                                  oldVerifyChannel === 'phone'
                                    ? 'bg-[#1877F2]/25 border-[#1877F2] text-white'
                                    : 'bg-[#18191a] border-slate-700 text-slate-300'
                                }`}
                              >
                                📱 {currentUser.phone}
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={oldOtpBusy}
                            onClick={async () => {
                              setContactError('');
                              setOldOtpBusy(true);
                              const ch =
                                currentUser.email && currentUser.phone
                                  ? oldVerifyChannel
                                  : currentUser.email
                                  ? 'email'
                                  : 'phone';
                              const res = await db.sendOldContactVerificationCode(ch);
                              setOldOtpBusy(false);
                              if (!res.success) {
                                setContactError(res.error || 'Could not send verification code.');
                                return;
                              }
                              if (res.noExistingContact && res.changeToken) {
                                setVerifiedChangeToken(res.changeToken);
                                return;
                              }
                              setOldOtpSentInfo({
                                maskedDestination: res.maskedOldDestination || '',
                                codePreview: res.securityCode,
                              });
                            }}
                            className="w-full py-2 rounded-lg bg-[#1877F2] hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            {oldOtpBusy
                              ? isBn
                                ? 'কোড পাঠানো হচ্ছে...'
                                : 'Sending code...'
                              : oldOtpSentInfo
                              ? isBn
                                ? 'পুনরায় কোড পাঠান'
                                : 'Resend Verification Code'
                              : isBn
                              ? 'আগের ইমেইল / নাম্বারে কোড পাঠান'
                              : 'Send Code to Previous Email / Number'}
                          </button>

                          {oldOtpSentInfo && (
                            <div className="space-y-2 pt-1">
                              <div className="p-2 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-[11px] text-emerald-200">
                                <p>
                                  {isBn
                                    ? `${oldOtpSentInfo.maskedDestination}-এ ৬-সংখ্যার ভেরিফিকেশন কোড পাঠানো হয়েছে।`
                                    : `6-digit code sent to ${oldOtpSentInfo.maskedDestination}.`}
                                </p>
                                {oldOtpSentInfo.codePreview && (
                                  <p className="mt-1 font-mono font-black text-amber-300">
                                    {isBn ? 'আপনার ভেরিফিকেশন কোড:' : 'Security Code:'}{' '}
                                    <span className="px-1.5 py-0.5 rounded bg-black/50 text-sm tracking-widest">
                                      {oldOtpSentInfo.codePreview}
                                    </span>
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  maxLength={6}
                                  value={oldOtpInput}
                                  onChange={(e) => setOldOtpInput(e.target.value.replace(/\D/g, ''))}
                                  placeholder={isBn ? '৬-সংখ্যার কোড দিন' : 'Enter 6-digit code'}
                                  className="flex-1 bg-[#18191a] border border-slate-600 focus:border-[#1877F2] rounded-lg px-3 py-2 text-xs font-mono tracking-widest text-white outline-hidden"
                                />
                                <button
                                  type="button"
                                  disabled={oldOtpBusy || oldOtpInput.length < 6}
                                  onClick={async () => {
                                    setContactError('');
                                    setOldOtpBusy(true);
                                    const res = await db.verifyOldContactCode(oldOtpInput);
                                    setOldOtpBusy(false);
                                    if (!res.success || !res.changeToken) {
                                      setContactError(
                                        res.error ||
                                          (isBn
                                            ? 'ভুল বা মেয়াদোত্তীর্ণ কোড।'
                                            : 'Invalid or expired verification code.')
                                      );
                                      return;
                                    }
                                    setVerifiedChangeToken(res.changeToken);
                                  }}
                                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
                                >
                                  {isBn ? 'ভেরিফাই করুন' : 'Verify Code'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {verifiedChangeToken && (
                        <div className="p-2.5 rounded-xl bg-emerald-950/45 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>
                            {isBn
                              ? 'আগের ইমেইল/নাম্বার সফলভাবে ভেরিফাই হয়েছে! এখন নতুন ইমেইল বা নাম্বার দিয়ে সেভ করুন।'
                              : 'Previous contact verified! Enter your new email or mobile number and save.'}
                          </span>
                        </div>
                      )}

                      <div className={needsOldVerification ? 'opacity-50 pointer-events-none space-y-3' : 'space-y-3'}>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 text-[#1877F2]" />
                            <span>{isBn ? 'নতুন ইমেইল অ্যাড্রেস' : 'Email Address'}</span>
                          </label>
                          <input
                            type="email"
                            disabled={needsOldVerification}
                            value={contactEmail}
                            onChange={(e) => setContactEmail(e.target.value)}
                            placeholder="name@example.com"
                            className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-hidden focus:border-[#1877F2]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{isBn ? 'নতুন মোবাইল নম্বর' : 'Mobile Number'}</span>
                          </label>
                          <input
                            type="tel"
                            disabled={needsOldVerification}
                            value={contactPhone}
                            onChange={(e) => setContactPhone(e.target.value)}
                            placeholder="017XXXXXXXX"
                            className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-hidden focus:border-[#1877F2]"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsEditingContact(false)}
                          className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                        >
                          {isBn ? 'বাতিল' : 'Cancel'}
                        </button>
                        <button
                          type="submit"
                          disabled={contactSaving || needsOldVerification}
                          className="px-4 py-1.5 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                        >
                          {contactSaving
                            ? isBn
                              ? 'সেভ হচ্ছে...'
                              : 'Saving...'
                            : isBn
                            ? 'সেভ করুন'
                            : 'Save Contact Info'}
                        </button>
                      </div>
                    </form>
                  );
                })()}
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/60 border border-slate-700/60">
                <div>
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>Verification Badge</span>
                    {currentUser.isVerified ? (
                      <VerifiedBadge type={currentUser.verifiedBadgeType || 'blue'} size="sm" />
                    ) : (
                      <span className="text-[10px] text-slate-400">(Not verified)</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-400">
                    {currentUser.isVerified
                      ? `Active package: ${currentUser.verifiedBadgeType?.toUpperCase()} TICK`
                      : '3 packages available: Blue, Green, Red Tick'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenVerification) {
                      if (!inline) onClose();
                      onOpenVerification();
                    } else if (onOpenProfile) {
                      onOpenProfile();
                    }
                  }}
                  className="px-3 py-1 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                >
                  {currentUser.isVerified ? 'Manage' : 'Get Verified'}
                </button>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-800/60 border border-slate-700/60">
                <div>
                  <p className="text-xs font-bold text-white">
                    {isBn ? 'পাসওয়ার্ড ও নিরাপত্তা' : 'Password & Security'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {isBn
                      ? 'আপনার অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন করুন'
                      : 'Change your account password anytime'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPassError('');
                    if (inline) {
                      setSelectedInlineSection('password_security');
                    } else {
                      setActiveSection('password_security');
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  {isBn ? 'পাসওয়ার্ড পরিবর্তন' : 'Change Password'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1A. Dedicated Password & Security Section */}
      {section === 'password_security' && (
        <div className="space-y-4">
          <div className="border border-slate-700/80 rounded-2xl p-4 sm:p-5 bg-[#18191a] space-y-4">
            <div>
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#1877F2]" />
                <span>{isBn ? 'পাসওয়ার্ড পরিবর্তন করুন' : 'Change Password'}</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {isBn
                  ? 'আপনার পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে এবং অন্যদের অনুমান করা কঠিন এমন অক্ষর ও সংখ্যার সমন্বয় ব্যবহার করুন।'
                  : 'Your password must be at least 6 characters and should include a strong combination of letters and numbers.'}
              </p>
            </div>

            {passError && (
              <div className="p-3 rounded-xl bg-red-950/50 border border-red-800/70 text-red-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{passError}</span>
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPassError('');
                if (newPassInput.trim().length < 6) {
                  setPassError(
                    isBn
                      ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
                      : 'New password must be at least 6 characters long.'
                  );
                  return;
                }
                if (newPassInput.trim() !== confirmPassInput.trim()) {
                  setPassError(
                    isBn
                      ? 'নতুন পাসওয়ার্ড এবং পুনরায় লেখা পাসওয়ার্ড মিলছে না।'
                      : 'New password and re-typed password do not match.'
                  );
                  return;
                }
                setPassSaving(true);
                const res = await db.changeAccountPassword(
                  currentPassInput,
                  newPassInput
                );
                setPassSaving(false);
                if (!res.success) {
                  setPassError(
                    res.error ||
                      (isBn
                        ? 'পাসওয়ার্ড পরিবর্তন করা যায়নি। বর্তমান পাসওয়ার্ড সঠিক কি না দেখুন।'
                        : 'Could not change password. Please verify your current password.')
                  );
                  return;
                }
                setCurrentPassInput('');
                setNewPassInput('');
                setConfirmPassInput('');
                triggerToast(
                  isBn
                    ? 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!'
                    : 'Your password has been updated successfully!'
                );
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  {isBn ? 'বর্তমান পাসওয়ার্ড' : 'Current Password'}
                </label>
                <div className="relative">
                  <input
                    type={showPassFields ? 'text' : 'password'}
                    required
                    value={currentPassInput}
                    onChange={(e) => setCurrentPassInput(e.target.value)}
                    placeholder={isBn ? 'বর্তমান পাসওয়ার্ড লিখুন' : 'Enter current password'}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 pr-10 text-xs text-white placeholder-slate-500 outline-hidden focus:border-[#1877F2]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassFields(!showPassFields)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPassFields ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  {isBn ? 'নতুন পাসওয়ার্ড' : 'New Password'}
                </label>
                <input
                  type={showPassFields ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassInput}
                  onChange={(e) => setNewPassInput(e.target.value)}
                  placeholder={isBn ? 'নতুন পাসওয়ার্ড লিখুন (কমপক্ষে ৬ অক্ষর)' : 'New password (min 6 characters)'}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 outline-hidden focus:border-[#1877F2]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  {isBn ? 'নতুন পাসওয়ার্ড পুনরায় লিখুন' : 'Re-type New Password'}
                </label>
                <input
                  type={showPassFields ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassInput}
                  onChange={(e) => setConfirmPassInput(e.target.value)}
                  placeholder={isBn ? 'নতুন পাসওয়ার্ড পুনরায় লিখুন' : 'Confirm new password'}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 outline-hidden focus:border-[#1877F2]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={passSaving}
                  className="px-5 py-2.5 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-colors shadow-sm cursor-pointer"
                >
                  {passSaving
                    ? isBn
                      ? 'আপডেট হচ্ছে...'
                      : 'Updating...'
                    : isBn
                    ? 'পাসওয়ার্ড পরিবর্তন করুন'
                    : 'Update Password'}
                </button>
              </div>
            </form>
          </div>

          <div className="border border-slate-700/80 rounded-2xl p-4 bg-[#18191a] flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-white">
                {isBn ? 'ইমেইল ও মোবাইল নম্বর পরিচালনা' : 'Login Email & Mobile Number'}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                {[currentUser.email, currentUser.phone].filter(Boolean).join(' · ') ||
                  (isBn ? 'ইমেইল বা মোবাইল নম্বর সেট করা নেই' : 'Manage recovery email & phone')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsEditingContact(true);
                if (inline) {
                  setSelectedInlineSection('account_center');
                } else {
                  setActiveSection('account_center');
                }
              }}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-[#1877F2] font-bold text-xs rounded-lg transition-colors cursor-pointer shrink-0"
            >
              {isBn ? 'পরিবর্তন করুন' : 'Change'}
            </button>
          </div>
        </div>
      )}

      {/* 1B. Dedicated Language & Translation Section */}
      {section === 'language' && (
        <div className="space-y-4">
          <div>
            <h3 className="font-extrabold text-base text-white">
              Language &amp; Translation (ভাষা ও অনুবাদ)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Choose the language for buttons, menus, titles, and navigation across Juktora.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                db.setLanguage('en');
                triggerToast('Language changed to English (US)');
              }}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                currentLang === 'en'
                  ? 'bg-[#1877F2]/15 border-[#1877F2] text-white'
                  : 'bg-[#18191a] border-slate-700/80 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div>
                <p className="font-extrabold text-sm text-white">English (US)</p>
                <p className="text-xs text-slate-400 mt-0.5">Default international English</p>
              </div>
              {currentLang === 'en' && (
                <span className="w-6 h-6 rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                db.setLanguage('bn');
                triggerToast('ভাষা বাংলায় পরিবর্তন করা হয়েছে (Switched to Bengali)');
              }}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                currentLang === 'bn'
                  ? 'bg-[#1877F2]/15 border-[#1877F2] text-white'
                  : 'bg-[#18191a] border-slate-700/80 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div>
                <p className="font-extrabold text-sm text-white">বাংলা (Bengali)</p>
                <p className="text-xs text-slate-400 mt-0.5">সম্পূর্ণ ওয়েবসাইট বাংলায় দেখুন</p>
              </div>
              {currentLang === 'bn' && (
                <span className="w-6 h-6 rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* 2. Preferences */}
      {section === 'preferences' && (
        <div className="space-y-4">
          <h3 className="font-extrabold text-base text-white">Feed &amp; Content Preferences</h3>

          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-xs text-white">Appearance / Theme</p>
                <p className="text-xs text-slate-400">Dark Mode is permanently active with clear white text</p>
              </div>
              <span className="px-3 py-1 bg-slate-800 text-emerald-400 text-xs font-bold rounded-lg border border-slate-700 flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5" />
                <span>Permanent Dark</span>
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-xs text-white">Messenger Floating Chat Bubbles</p>
                <p className="text-xs text-slate-400">
                  Show Facebook Messenger style floating chat heads on screen
                </p>
              </div>
              <input
                type="checkbox"
                checked={chatBubblesEnabled}
                onChange={toggleChatBubbles}
                className="w-5 h-5 accent-[#1877F2] cursor-pointer shrink-0"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-xs text-white">Favorites on Feed</p>
                <p className="text-xs text-slate-400">
                  Prioritize posts from close friends ({closeFriendIds.length} selected)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFavoritesModal(true)}
                className="text-xs font-bold text-[#1877F2] hover:underline cursor-pointer"
              >
                Manage Favorites
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Audience & Visibility */}
      {section === 'privacy' && (
        <div className="space-y-4">
          <h3 className="font-extrabold text-base text-white">Audience and Visibility</h3>

          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-xs text-white flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-amber-400" />
                  <span>Lock Profile</span>
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Only your friends will see full-size photos and posts on your timeline
                </p>
              </div>
              <input
                type="checkbox"
                checked={profileLocked}
                onChange={(e) => {
                  const val = e.target.checked;
                  setProfileLocked(val);
                  db.updateUserSettings({ profileLocked: val });
                  triggerToast(val ? 'Profile Locked' : 'Profile Unlocked');
                }}
                className="w-5 h-5 accent-[#1877F2] cursor-pointer"
              />
            </div>

            <div className="p-4 rounded-2xl bg-[#18191a] border border-slate-700/80">
              <p className="font-bold text-xs text-white mb-1">
                Who can see your future posts?
              </p>
              <p className="text-xs text-slate-400 mb-3">
                Choose the default audience for new posts, stories and uploaded clips.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['public', 'friends', 'only_me'] as const).map((aud) => (
                  <button
                    key={aud}
                    type="button"
                    onClick={() => {
                      setDefaultPostPrivacy(aud);
                      db.updateUserSettings({ defaultPostPrivacy: aud });
                      triggerToast(`Default privacy set to ${aud}`);
                    }}
                    className={`p-2.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                      defaultPostPrivacy === aud
                        ? 'bg-[#1877F2] border-[#1877F2] text-white shadow-sm'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    {aud === 'public' && '🌍 Public'}
                    {aud === 'friends' && '👥 Friends'}
                    {aud === 'only_me' && '🔒 Only Me'}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-xs text-white">Who can send you friend requests?</p>
                <p className="text-xs text-slate-400">Control who can connect with your profile</p>
              </div>
              <select
                value={friendRequestAudience}
                onChange={(e) => {
                  const val = e.target.value as 'everyone' | 'friends_of_friends';
                  setFriendRequestAudience(val);
                  db.updateUserSettings({ friendRequestAudience: val });
                  triggerToast('Friend request privacy updated');
                }}
                className="bg-slate-800 border border-slate-700 text-xs font-bold text-white rounded-xl p-2 outline-hidden"
              >
                <option value="everyone">Everyone</option>
                <option value="friends_of_friends">Friends of friends</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* 4. Notifications */}
      {section === 'notifications' && (
        <div className="space-y-4">
          <h3 className="font-extrabold text-base text-white">Notification Settings</h3>

          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-xs text-white">Push Notifications</p>
                <p className="text-xs text-slate-400">Receive alerts when friends like, comment or message</p>
              </div>
              <input
                type="checkbox"
                checked={pushNotifs}
                onChange={(e) => {
                  setPushNotifs(e.target.checked);
                  db.updateUserSettings({ pushNotifs: e.target.checked });
                  triggerToast('Notification preference saved');
                }}
                className="w-5 h-5 accent-[#1877F2] cursor-pointer"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-xs text-white">Sound &amp; Vibrations</p>
                <p className="text-xs text-slate-400">Play sound on new messages and reactions</p>
              </div>
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => {
                  setSoundEnabled(e.target.checked);
                  db.updateUserSettings({ soundEnabled: e.target.checked });
                  triggerToast('Sound setting saved');
                }}
                className="w-5 h-5 accent-[#1877F2] cursor-pointer"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-xs text-white">Email Notifications</p>
                <p className="text-xs text-slate-400">Periodic security and account summary emails</p>
              </div>
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => {
                  setEmailAlerts(e.target.checked);
                  db.updateUserSettings({ emailAlerts: e.target.checked });
                  triggerToast('Email alerts updated');
                }}
                className="w-5 h-5 accent-[#1877F2] cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* 5. Media & 5m Video Policy */}
      {section === 'media' && (
        <div className="space-y-4">
          <h3 className="font-extrabold text-base text-white">Media Quality &amp; 5-Min Video Policy</h3>

          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-800 text-emerald-200">
              <div className="flex items-center gap-2 mb-1">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <span className="font-bold text-sm text-white">5 Minute Video Policy Status: ACTIVE</span>
              </div>
              <p className="text-xs text-slate-300">
                All video uploads across Juktora Reels, Feed, and Watch operate under the strict 5-minute policy for high-performance and zero buffering across Bangladesh networks.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-xs text-white">Autoplay Videos</p>
                <p className="text-xs text-slate-400">Autoplay videos as you scroll the feed</p>
              </div>
              <select
                value={videoAutoplay}
                onChange={(e) => {
                  const val = e.target.value as 'wifi' | 'cellular_wifi' | 'never';
                  setVideoAutoplay(val);
                  db.updateUserSettings({ videoAutoplay: val !== 'never' });
                  triggerToast('Video autoplay setting saved');
                }}
                className="bg-slate-800 border border-slate-700 text-xs font-bold text-white rounded-xl p-2 outline-hidden"
              >
                <option value="wifi">On Wi-Fi only</option>
                <option value="cellular_wifi">On Mobile Data &amp; Wi-Fi</option>
                <option value="never">Never Autoplay</option>
              </select>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-xs text-white">Data Saver Mode</p>
                <p className="text-xs text-slate-400">Reduces video resolution to save mobile internet</p>
              </div>
              <input
                type="checkbox"
                checked={dataSaver}
                onChange={(e) => {
                  setDataSaver(e.target.checked);
                  db.updateUserSettings({ dataSaver: e.target.checked });
                  triggerToast(e.target.checked ? 'Data Saver enabled' : 'Data Saver disabled');
                }}
                className="w-5 h-5 accent-[#1877F2] cursor-pointer"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-xs text-white">Upload Videos in HD</p>
                <p className="text-xs text-slate-400">Maintains 1080p full definition quality</p>
              </div>
              <input
                type="checkbox"
                checked={hdVideoUpload}
                onChange={(e) => {
                  setHdVideoUpload(e.target.checked);
                  db.updateUserSettings({ hdVideoUpload: e.target.checked });
                  triggerToast('HD upload setting saved');
                }}
                className="w-5 h-5 accent-[#1877F2] cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* 6. Permissions */}
      {section === 'permissions' && (
        <div className="space-y-4">
          <h3 className="font-extrabold text-base text-white">Device Permissions</h3>

          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-xs text-white">Camera &amp; Microphone</p>
                <p className="text-xs text-slate-400">Used for Live Broadcasts and Messenger Audio/Video Calls</p>
              </div>
              <span className="px-3 py-1 bg-emerald-950/70 border border-emerald-800 text-emerald-400 text-xs font-bold rounded-lg">
                Allowed
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-xs text-white">Device Storage &amp; Photos</p>
                <p className="text-xs text-slate-400">Used for uploading posts, stories, reels and profile photos</p>
              </div>
              <span className="px-3 py-1 bg-emerald-950/70 border border-emerald-800 text-emerald-400 text-xs font-bold rounded-lg">
                Allowed
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 7. Your Information */}
      {section === 'your_info' && (
        <div className="space-y-4">
          <h3 className="font-extrabold text-base text-white">Your Information and Log</h3>

          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-xs text-white">Download Your Information</p>
                <p className="text-xs text-slate-400">Download a copy of your posts, messages, photos and activity</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const json = db.exportUserDataJson();
                  const blob = new Blob([json], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `juktora-account-data-${currentUser.username || currentUser.id}.json`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                  triggerToast('Your Juktora data copy has been downloaded!');
                }}
                className="px-3.5 py-1.5 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer shrink-0"
              >
                Download JSON
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#18191a] border border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-xs text-white">Clear Cached App Data</p>
                <p className="text-xs text-slate-400">Cleans temporary image cache and boosts speed</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const { freedBytes } = await db.clearAppCaches();
                  const label =
                    freedBytes >= 1024 * 1024
                      ? `${(freedBytes / (1024 * 1024)).toFixed(2)} MB`
                      : `${Math.max(1, Math.round(freedBytes / 1024))} KB`;
                  triggerToast(`Cleared ${label} cached data`);
                }}
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl border border-slate-700 transition-colors cursor-pointer shrink-0"
              >
                Clear Cache
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. Legal & Standards */}
      {section === 'legal' && (
        <div className="space-y-4">
          <h3 className="font-extrabold text-base text-white">Community Standards &amp; Policies</h3>

          <div className="p-4 rounded-2xl bg-[#18191a] border border-slate-700/80 space-y-3 text-xs text-slate-300 leading-relaxed">
            <p>
              <strong className="text-white">1. Community Standards:</strong> Hate speech, harassment, violence, and abusive language are strictly prohibited and filtered automatically by content moderation.
            </p>
            <p>
              <strong className="text-white">2. 5-Minute Video Policy:</strong> In compliance with the user-defined policy, video durations are limited to 5 minutes to maintain optimal performance.
            </p>
            <p>
              <strong className="text-white">3. Verified Badges:</strong> Green, Blue, and Red verification ticks are officially reviewed and granted by system administrators.
            </p>
          </div>
        </div>
      )}

      {/* Close Friends / Favorites Picker Modal */}
      {showFavoritesModal && (
        <div
          onClick={() => setShowFavoritesModal(false)}
          className="fixed inset-0 z-70 bg-black/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#242526] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
          >
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <h4 className="font-extrabold text-sm text-white">Manage Favorites (Close Friends)</h4>
              <button
                type="button"
                onClick={() => setShowFavoritesModal(false)}
                className="p-1 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto divide-y divide-slate-800/70 space-y-1">
              {db.getFriends(currentUser.id).length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  Add friends first to prioritize them in your Favorites feed.
                </p>
              ) : (
                db.getFriends(currentUser.id).map((friend) => {
                  const isFav = closeFriendIds.includes(friend.id);
                  return (
                    <label
                      key={friend.id}
                      className="flex items-center justify-between py-2 px-1 cursor-pointer hover:bg-slate-800/40 rounded-lg"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={friend.avatar}
                          alt={friend.name}
                          className="w-8 h-8 rounded-full object-cover"
                        />
                        <span className="text-xs font-bold text-white">{friend.name}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={isFav}
                        onChange={() => {
                          const next = isFav
                            ? closeFriendIds.filter((id) => id !== friend.id)
                            : [...closeFriendIds, friend.id];
                          setCloseFriendIds(next);
                          db.updateUserSettings({ closeFriendIds: next });
                          triggerToast(isFav ? `Removed ${friend.name}` : `Added ${friend.name} to Favorites`);
                        }}
                        className="w-4 h-4 accent-[#1877F2] cursor-pointer"
                      />
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // =========================================================================
  // INLINE MOBILE-MENU-STYLE VIEW (Rendered inside <main> on Settings click)
  // =========================================================================
  if (inline) {
    const activeSecMeta = selectedInlineSection
      ? SECTIONS.find((s) => s.id === selectedInlineSection)
      : null;

    return (
      <div className="max-w-xl mx-auto w-full pb-28 px-3 pt-2 select-none">
        {/* Inline Confirmation Banner */}
        {successToast && (
          <div className="mb-3 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successToast}</span>
          </div>
        )}

        {/* Top Profile Tile — Identical to MobileMenuView */}
        <div
          onClick={() => onOpenProfile?.()}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-xs border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer mb-4 hover:border-slate-700 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover ring-2 ring-slate-100 dark:ring-slate-800 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="font-extrabold text-base text-[#050505] dark:text-white truncate flex items-center gap-1.5">
                <span className="truncate">
                  {currentUser.name}
                  {currentUser.nickname?.trim() ? (
                    <span className="ml-1.5 font-semibold text-sm text-slate-400">
                      ({currentUser.nickname.trim()})
                    </span>
                  ) : null}
                </span>
                {currentUser.isVerified && (
                  <VerifiedBadge type={currentUser.verifiedBadgeType || 'blue'} size="sm" />
                )}
              </h2>
              <p className="text-xs text-[#65676b] dark:text-slate-400">{t('seeProfile')}</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
        </div>

        {/* Drill-down Section View OR 2-Column Mobile-Menu-Style Tile Grid */}
        {selectedInlineSection ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-xs border border-slate-200 dark:border-slate-800 space-y-4 mb-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedInlineSection(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{currentLang === 'bn' ? 'সেটিংসে ফিরে যান' : 'Back to Settings'}</span>
              </button>
              {activeSecMeta && (
                <span className="text-xs font-extrabold text-slate-300 truncate ml-2">
                  {activeSecMeta.label}
                </span>
              )}
            </div>

            {renderSectionContent(selectedInlineSection)}
          </div>
        ) : (
          <>
            {/* 2-Column Settings & Privacy Grid (Matches MobileMenuView Shortcuts Grid) */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2 px-1">
                <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  {t('settingsPrivacy')}
                </h3>
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-bold text-[#1877F2] hover:underline cursor-pointer"
                >
                  {currentLang === 'bn' ? 'হোমে ফিরুন' : 'Back to Home'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {SECTIONS.map((sec, idx) => {
                  const Icon = sec.icon;
                  const isFullSpan = idx === SECTIONS.length - 1 && SECTIONS.length % 2 === 1;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => {
                        if (sec.id === 'jobs') {
                          onOpenJobs?.();
                          onClose();
                        } else if (sec.id === 'news') {
                          onOpenNews?.();
                          onClose();
                        } else {
                          setSelectedInlineSection(sec.id);
                        }
                      }}
                      className={`bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col items-start text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                        isFullSpan ? 'col-span-2' : ''
                      }`}
                    >
                      {isFullSpan ? (
                        <div className="flex items-center gap-3 w-full">
                          <div
                            className={`w-8 h-8 rounded-full ${sec.iconBg} ${sec.iconColor} flex items-center justify-center shrink-0`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="font-bold text-xs text-[#050505] dark:text-white block">
                              {sec.label}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
                              {sec.subtitle}
                            </span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </div>
                      ) : (
                        <>
                          <div
                            className={`w-8 h-8 rounded-full ${sec.iconBg} ${sec.iconColor} flex items-center justify-center mb-2`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="font-bold text-xs text-[#050505] dark:text-white">
                            {sec.label}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                            {sec.subtitle}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick System Utilities Card (Matches MobileMenuView Bottom Card) */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-2 shadow-xs border border-slate-200 dark:border-slate-800 space-y-1 mb-4">
              {/* Instant Language Switcher */}
              <div className="flex items-center justify-between p-2.5">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#050505] dark:text-white">
                      {currentLang === 'bn' ? 'ভাষা (Language)' : 'Language / ভাষা'}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {currentLang === 'bn' ? 'বাংলা সক্রিয় আছে' : 'English (US) active'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl border border-slate-700">
                  <button
                    type="button"
                    onClick={() => {
                      db.setLanguage('en');
                      triggerToast('Language set to English');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      currentLang === 'en' ? 'bg-[#1877F2] text-white' : 'text-slate-300'
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      db.setLanguage('bn');
                      triggerToast('ভাষা বাংলায় পরিবর্তন করা হয়েছে');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      currentLang === 'bn' ? 'bg-[#1877F2] text-white' : 'text-slate-300'
                    }`}
                  >
                    বাংলা
                  </button>
                </div>
              </div>

              {/* Messenger Floating Chat Bubbles Toggle */}
              <div className="flex items-center justify-between p-2.5 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-blue-500/20 text-[#1877F2] flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#050505] dark:text-white">
                      {currentLang === 'bn' ? 'মেসেঞ্জার চ্যাট বাবলস' : 'Messenger Chat Bubbles'}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {currentLang === 'bn'
                        ? 'মেসেজ এলে চ্যাট বাবল ও অন্য অ্যাপের উপর নোটিফিকেশন দেখাবে'
                        : 'Appears on new message & alerts over other apps'}
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={chatBubblesEnabled}
                  onChange={toggleChatBubbles}
                  className="w-4 h-4 accent-[#1877F2] cursor-pointer"
                />
              </div>

              {/* Lite Mode */}
              <div className="flex items-center justify-between p-2.5 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center shrink-0">
                    {isLite ? (
                      <WifiOff className="w-4 h-4 text-amber-500" />
                    ) : (
                      <Wifi className="w-4 h-4 text-[#1877F2]" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#050505] dark:text-white">{t('liteMode')}</p>
                    <p className="text-[10px] text-slate-500">Smooth on low internet</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isLite}
                  onChange={() => db.toggleLiteMode()}
                  className="w-4 h-4 accent-[#1877F2] cursor-pointer"
                />
              </div>

              {/* Real Log Out Button */}
              <button
                type="button"
                onClick={() => db.logout()}
                className="w-full text-left p-3 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl flex items-center justify-between border-t border-slate-100 dark:border-slate-800 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <LogOut className="w-4 h-4" />
                  <span>{t('logOut')}</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="text-center text-xs text-slate-400 pt-1">
              <p>Juktora Settings &amp; Privacy · v4.0</p>
            </div>
          </>
        )}
      </div>
    );
  }

  // Fixed centered modal fallback if inline={false}
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#242526] rounded-3xl w-full max-w-4xl shadow-2xl border border-slate-700 overflow-hidden flex flex-col h-[90vh] max-h-[820px]"
      >
        <div className="px-5 py-4 border-b border-slate-700/80 flex items-center justify-between bg-[#1e1f20]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#1877F2]/20 flex items-center justify-center text-[#1877F2]">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-black text-lg text-white">Settings &amp; Privacy</h2>
              <p className="text-xs text-slate-300">
                Manage your account, privacy controls, media policies, and security
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-700 rounded-full text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {successToast && (
          <div className="bg-emerald-600 text-white px-4 py-2 text-xs font-bold text-center flex items-center justify-center gap-2">
            <Check className="w-4 h-4" />
            <span>{successToast}</span>
          </div>
        )}

        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          <div className="w-full md:w-64 lg:w-72 bg-[#18191a] border-b md:border-b-0 md:border-r border-slate-800 p-2 md:p-3 overflow-y-auto no-scrollbar shrink-0">
            <div className="space-y-1">
              {SECTIONS.map((sec) => {
                const Icon = sec.icon;
                const isActive = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    onClick={() => {
                      if (sec.id === 'jobs') {
                        onOpenJobs?.();
                        onClose();
                      } else if (sec.id === 'news') {
                        onOpenNews?.();
                        onClose();
                      } else {
                        setActiveSection(sec.id);
                      }
                    }}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                      isActive
                        ? 'bg-[#1877F2] text-white shadow-md'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{sec.label}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 p-4 sm:p-6 overflow-y-auto bg-[#242526] space-y-6">
            {renderSectionContent(activeSection)}
          </div>
        </div>
      </div>
    </div>
  );
};
