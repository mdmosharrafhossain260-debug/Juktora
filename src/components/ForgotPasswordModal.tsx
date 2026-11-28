import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  Mail,
  Phone,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { db } from '../services/db';
import { Language } from '../services/i18n';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRecovered?: () => void;
  initialIdentifier?: string;
  lang?: Language;
}

type RecoveryStep = 'find' | 'choose_method' | 'enter_code' | 'new_password';

interface MatchedAccount {
  id: string;
  name: string;
  username: string;
  avatar: string;
  hasEmail: boolean;
  hasPhone: boolean;
  maskedEmail: string;
  maskedPhone: string;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  isOpen,
  onClose,
  onRecovered,
  initialIdentifier = '',
  lang = 'en',
}) => {
  const isBn = lang === 'bn';
  const [step, setStep] = useState<RecoveryStep>('find');
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [matchedAccount, setMatchedAccount] = useState<MatchedAccount | null>(null);
  const [channel, setChannel] = useState<'email' | 'phone'>('email');
  const [maskedDestination, setMaskedDestination] = useState('');
  const [deliveredCode, setDeliveredCode] = useState('');
  const [enteredCode, setEnteredCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setStep('find');
      setIdentifier(initialIdentifier || '');
      setMatchedAccount(null);
      setDeliveredCode('');
      setEnteredCode('');
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPass(false);
      setLoading(false);
      setErrorMsg('');
      setSuccessMsg('');
    }
  }, [isOpen, initialIdentifier]);

  if (!isOpen) return null;

  const handleFindAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    const res = await db.findRecoveryAccount(identifier);
    setLoading(false);
    if (!res.success || !res.account) {
      setErrorMsg(
        res.error ||
          (isBn
            ? 'এই ইমেইল, মোবাইল নম্বর বা ইউজারনেম দিয়ে কোনো অ্যাকাউন্ট পাওয়া যায়নি।'
            : 'No account matched that email address, mobile number, or username.')
      );
      return;
    }
    setMatchedAccount(res.account);
    setChannel(res.account.hasEmail ? 'email' : res.account.hasPhone ? 'phone' : 'email');
    setStep('choose_method');
  };

  const handleSendCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!matchedAccount) return;
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);
    const res = await db.sendRecoveryCode(matchedAccount.id, channel);
    setLoading(false);
    if (!res.success) {
      setErrorMsg(
        res.error ||
          (isBn ? 'ভেরিফিকেশন কোড পাঠানো যায়নি।' : 'Could not send security code. Please try again.')
      );
      return;
    }
    setMaskedDestination(res.maskedDestination || '');
    setDeliveredCode(res.securityCode || '');
    setEnteredCode('');
    setStep('enter_code');
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedAccount) return;
    setErrorMsg('');
    setLoading(true);
    const res = await db.verifyRecoveryCode(matchedAccount.id, enteredCode);
    setLoading(false);
    if (!res.success || !res.resetToken) {
      setErrorMsg(
        res.error || (isBn ? 'সঠিক ৬ সংখ্যার কোড দিন।' : 'Invalid 6-digit security code.')
      );
      return;
    }
    setResetToken(res.resetToken);
    setStep('new_password');
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedAccount) return;
    setErrorMsg('');
    if (newPassword.trim().length < 6) {
      setErrorMsg(
        isBn
          ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'New password must be at least 6 characters long.'
      );
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setErrorMsg(
        isBn
          ? 'নতুন পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না।'
          : 'New password and confirmation password do not match.'
      );
      return;
    }

    setLoading(true);
    const res = await db.resetPasswordWithToken(
      matchedAccount.id,
      resetToken,
      newPassword.trim(),
      true
    );
    setLoading(false);

    if (!res.success) {
      setErrorMsg(
        res.error || (isBn ? 'পাসওয়ার্ড পরিবর্তন করা যায়নি।' : 'Could not reset password.')
      );
      return;
    }

    setSuccessMsg(
      isBn
        ? 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে! আপনার অ্যাকাউন্টে লগইন হচ্ছে...'
        : 'Password reset successful! Signing you in...'
    );
    setTimeout(() => {
      onClose();
      if (onRecovered) onRecovered();
    }, 500);
  };

  return (
    <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs overflow-y-auto select-none">
      <div className="bg-[#242526] rounded-2xl w-full max-w-md shadow-2xl border border-slate-700 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {step !== 'find' && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  if (step === 'choose_method') setStep('find');
                  else if (step === 'enter_code') setStep('choose_method');
                  else if (step === 'new_password') setStep('enter_code');
                }}
                className="p-1.5 rounded-full hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h3 className="text-lg font-black text-white">
              {step === 'find' && (isBn ? 'আপনার অ্যাকাউন্ট খুঁজুন' : 'Find Your Account')}
              {step === 'choose_method' && (isBn ? 'পাসওয়ার্ড রিসেট করুন' : 'Reset Your Password')}
              {step === 'enter_code' && (isBn ? 'সিকিউরিটি কোড লিখুন' : 'Enter Security Code')}
              {step === 'new_password' && (isBn ? 'নতুন পাসওয়ার্ড দিন' : 'Choose a New Password')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="mx-5 mt-4 p-3 rounded-xl bg-red-950/60 border border-red-800/80 text-red-200 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="mx-5 mt-4 p-3 rounded-xl bg-emerald-950/60 border border-emerald-800/80 text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* STEP 1: FIND YOUR ACCOUNT */}
        {step === 'find' && (
          <form onSubmit={handleFindAccount} className="p-5 space-y-4">
            <p className="text-xs text-slate-300 leading-relaxed">
              {isBn
                ? 'আপনার অ্যাকাউন্টটি খুঁজতে অনুগ্রহ করে আপনার ইমেইল অ্যাড্রেস, মোবাইল নম্বর অথবা @username লিখুন।'
                : 'Please enter your email address, mobile number, or @username to search for your account.'}
            </p>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                required
                autoFocus
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={
                  isBn
                    ? 'ইমেইল, মোবাইল নম্বর বা @username'
                    : 'Email address, mobile number, or @username'
                }
                className="w-full bg-[#18191a] border border-slate-700 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-slate-400 outline-hidden focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/30"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-colors shadow-sm cursor-pointer"
              >
                {loading ? (isBn ? 'খোঁজা হচ্ছে...' : 'Searching...') : isBn ? 'খুঁজুন' : 'Search'}
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: CHOOSE DELIVERY METHOD */}
        {step === 'choose_method' && matchedAccount && (
          <form onSubmit={handleSendCode} className="p-5 space-y-4">
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-[#18191a] border border-slate-700">
              <img
                src={matchedAccount.avatar}
                alt={matchedAccount.name}
                className="w-12 h-12 rounded-full object-cover border border-slate-600 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white truncate">{matchedAccount.name}</p>
                <p className="text-xs text-slate-400 truncate">@{matchedAccount.username}</p>
                <p className="text-[11px] text-[#1877F2] font-semibold mt-0.5">
                  {isBn ? 'Juktora ব্যবহারকারী' : 'Juktora Account'}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-200">
                {isBn
                  ? 'পাসওয়ার্ড রিসেট করার কোডটি কীভাবে পেতে চান?'
                  : 'How do you want to receive the code to reset your password?'}
              </p>

              {matchedAccount.hasEmail && (
                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    channel === 'email'
                      ? 'bg-[#1877F2]/10 border-[#1877F2]'
                      : 'bg-[#18191a] border-slate-700 hover:border-slate-600'
                  }`}
                >
                  <input
                    type="radio"
                    name="recovery_channel"
                    checked={channel === 'email'}
                    onChange={() => setChannel('email')}
                    className="mt-1 accent-[#1877F2]"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#1877F2]" />
                      <span>
                        {isBn ? 'ইমেইলের মাধ্যমে কোড পাঠান' : 'Send code via email'}
                      </span>
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">
                      {matchedAccount.maskedEmail}
                    </p>
                  </div>
                </label>
              )}

              {matchedAccount.hasPhone && (
                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    channel === 'phone'
                      ? 'bg-[#1877F2]/10 border-[#1877F2]'
                      : 'bg-[#18191a] border-slate-700 hover:border-slate-600'
                  }`}
                >
                  <input
                    type="radio"
                    name="recovery_channel"
                    checked={channel === 'phone'}
                    onChange={() => setChannel('phone')}
                    className="mt-1 accent-[#1877F2]"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-400" />
                      <span>
                        {isBn ? 'মোবাইল নম্বরে কোড পাঠান' : 'Send code via mobile number'}
                      </span>
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">
                      {matchedAccount.maskedPhone}
                    </p>
                  </div>
                </label>
              )}

              {!matchedAccount.hasEmail && !matchedAccount.hasPhone && (
                <div className="p-3 rounded-xl bg-[#18191a] border border-slate-700 text-xs text-slate-300">
                  {isBn
                    ? `অ্যাকাউন্ট ভেরিফিকেশন কোড প্রস্তুত হবে (@${matchedAccount.username})।`
                    : `Generate a direct Juktora security verification code for @${matchedAccount.username}.`}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMatchedAccount(null);
                  setStep('find');
                }}
                className="text-xs text-slate-400 hover:text-white font-semibold cursor-pointer"
              >
                {isBn ? 'এটি আপনি নন?' : 'Not you?'}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                {loading
                  ? isBn
                    ? 'পাঠানো হচ্ছে...'
                    : 'Sending...'
                  : isBn
                  ? 'চালিয়ে যান'
                  : 'Continue'}
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: ENTER 6-DIGIT SECURITY CODE */}
        {step === 'enter_code' && matchedAccount && (
          <form onSubmit={handleVerifyCode} className="p-5 space-y-4">
            <p className="text-xs text-slate-300 leading-relaxed">
              {isBn
                ? `আপনার অ্যাকাউন্ট যাচাই করার জন্য ${maskedDestination}-এ পাঠানো ৬ সংখ্যার সিকিউরিটি কোডটি লিখুন।`
                : `Please check for a 6-digit security code sent for ${maskedDestination}.`}
            </p>

            {deliveredCode && (
              <div className="p-3.5 rounded-xl bg-[#1877F2]/12 border border-[#1877F2]/40 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-blue-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#1877F2]" />
                    <span>
                      {isBn ? 'Juktora সিকিউরিটি কোড' : 'Juktora Security Notification'}
                    </span>
                  </p>
                  <p className="text-base font-black tracking-[0.22em] text-white mt-1">
                    {deliveredCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEnteredCode(deliveredCode)}
                  className="px-3 py-1.5 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-[11px] rounded-lg transition-colors shrink-0 cursor-pointer"
                >
                  {isBn ? 'কোড বসান' : 'Use Code'}
                </button>
              </div>
            )}

            <div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                autoFocus
                value={enteredCode}
                onChange={(e) => setEnteredCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={isBn ? '৬ সংখ্যার কোড লিখুন' : 'Enter 6-digit code'}
                className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-4 py-3 text-base font-bold tracking-[0.2em] text-center text-white placeholder-slate-500 outline-hidden focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/30"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleSendCode()}
                className="text-xs text-[#1877F2] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isBn ? 'পুনরায় কোড পাঠান' : "Didn't get a code?"}</span>
              </button>
              <button
                type="submit"
                disabled={loading || enteredCode.length !== 6}
                className="px-5 py-2 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                {loading
                  ? isBn
                    ? 'যাচাই হচ্ছে...'
                    : 'Verifying...'
                  : isBn
                  ? 'যাচাই করুন'
                  : 'Continue'}
              </button>
            </div>
          </form>
        )}

        {/* STEP 4: CHOOSE A NEW PASSWORD */}
        {step === 'new_password' && matchedAccount && (
          <form onSubmit={handleResetPassword} className="p-5 space-y-4">
            <p className="text-xs text-slate-300 leading-relaxed">
              {isBn
                ? 'কমপক্ষে ৬ অক্ষরের একটি শক্তিশালী নতুন পাসওয়ার্ড তৈরি করুন।'
                : 'Create a new password that is at least 6 characters long.'}
            </p>

            <div className="space-y-3">
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoFocus
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={isBn ? 'নতুন পাসওয়ার্ড লিখুন' : 'Enter new password'}
                  className="w-full bg-[#18191a] border border-slate-700 rounded-xl pl-10 pr-10 py-3 text-sm text-white placeholder-slate-400 outline-hidden focus:border-[#1877F2]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass(!showNewPass)}
                  className="absolute right-3 top-3.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={isBn ? 'নতুন পাসওয়ার্ড পুনরায় লিখুন' : 'Confirm new password'}
                  className="w-full bg-[#18191a] border border-slate-700 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-slate-400 outline-hidden focus:border-[#1877F2]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition-colors shadow-sm cursor-pointer"
              >
                {loading
                  ? isBn
                    ? 'সেভ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                  ? 'পাসওয়ার্ড পরিবর্তন করে লগইন করুন'
                  : 'Reset Password & Log In'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
