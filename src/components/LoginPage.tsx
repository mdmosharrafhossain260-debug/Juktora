import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { db, dbEventBus } from '../services/db';
import { getTranslation, Language } from '../services/i18n';
import { PWAInstallButton } from './PWAInstallPrompt';
import { ForgotPasswordModal } from './ForgotPasswordModal';

interface LoginPageProps {
  onLoginSuccess: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [lang, setLang] = useState<Language>(db.getLanguage());

  // Register Modal State
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);

  useEffect(() => {
    void db.syncFromServer(true);
    const unsub = dbEventBus.subscribe(() => setLang(db.getLanguage()));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (showRegisterModal) {
      void db.syncFromServer(true);
    }
  }, [showRegisterModal]);

  const t = (k: any) => getTranslation(lang, k);
  const [regFirstName, setRegFirstName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regNickname, setRegNickname] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [regIdentifier, setRegIdentifier] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regCity, setRegCity] = useState('');
  const [regCountry, setRegCountry] = useState('Bangladesh');
  const [regDobDay, setRegDobDay] = useState('15');
  const [regDobMonth, setRegDobMonth] = useState('Oct');
  const [regDobYear, setRegDobYear] = useState('2000');
  const [regGender, setRegGender] = useState('male');
  const [regErrorMsg, setRegErrorMsg] = useState('');

  const usernameCheck = regUsername.trim()
    ? db.checkUsernameAvailability(regUsername)
    : null;

  const syncAutoUsername = (first: string, last: string, ident = regIdentifier) => {
    if (usernameTouched) return;
    const rawSlug = db.normalizeUsername(`${first}${last ? '.' + last : ''}`);
    if (rawSlug.replace(/[._]/g, '').length >= 3) {
      setRegUsername(rawSlug.slice(0, 20));
      return;
    }
    const trimIdent = ident.trim();
    if (trimIdent.includes('@')) {
      const emailSlug = db.normalizeUsername(trimIdent.split('@')[0]);
      if (emailSlug.length >= 3) {
        setRegUsername(emailSlug.slice(0, 20));
      }
    } else {
      const digits = trimIdent.replace(/\D/g, '');
      if (digits.length >= 4) {
        setRegUsername(`user_${digits.slice(-6)}`);
      }
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const res = await db.loginAsync(identifier, password);
    if (res.success) {
      onLoginSuccess();
    } else {
      setErrorMsg(res.error || 'Failed to log in. Please check your credentials.');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegErrorMsg('');
    const fullName = `${regFirstName.trim()} ${regLastName.trim()}`.trim();
    const res = await db.registerAsync(
      fullName,
      regIdentifier,
      regPassword,
      regUsername,
      regNickname,
      regCity,
      regCountry
    );
    if (res.success) {
      setShowRegisterModal(false);
      onLoginSuccess();
    } else {
      setRegErrorMsg(res.error || 'Registration failed');
    }
  };

  return (
    <div className="jk-login-page min-h-screen bg-[#18191a] text-white flex flex-col justify-between select-none">
      {/* Main Container */}
      <div className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-5xl flex flex-col lg:flex-row items-center justify-between gap-10 lg:gap-16">
          {/* Left Brand Hero (Clean — No Demo Accounts) */}
          <div className="text-center lg:text-left max-w-lg">
            <div className="flex items-center justify-center lg:justify-start gap-3 mb-3">
              <div className="w-14 h-14 rounded-full bg-[#1877F2] flex items-center justify-center text-white shadow-md">
                <span className="font-black text-4xl">J</span>
              </div>
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-[#1877F2]">
                Juktora
              </h1>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-white leading-snug mt-3">
              {t('tagline')}
            </p>
            <p className="text-sm text-slate-300 mt-3 leading-relaxed">
              {lang === 'bn'
                ? 'ছবি শেয়ার করুন, রিলস ও ভিডিও দেখুন, কমিউনিটিতে যোগ দিন এবং বন্ধুদের সাথে রিয়েল-টাইমে চ্যাট করুন। আপনার নিবন্ধিত ইমেইল বা মোবাইল নম্বর দিয়ে সাইন ইন করুন অথবা নতুন অ্যাকাউন্ট তৈরি করুন।'
                : 'Share photos, watch videos and reels, join communities, and chat with friends in real time. Sign in with your registered email or mobile number, or create a new account to get started.'}
            </p>
          </div>

          {/* Right Login Card (Authentic Facebook Style) */}
          <div className="w-full max-w-md">
            <div className="bg-[#242526] rounded-2xl p-5 sm:p-7 shadow-xl border border-slate-700">
              {errorMsg && (
                <div className="mb-4 p-3 bg-red-950/60 border border-red-700 text-red-300 text-xs rounded-xl flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="mb-4 p-3 bg-blue-950/50 border border-blue-800 text-blue-200 text-xs rounded-xl">
                  {infoMsg}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-3.5">
                <div>
                  <input
                    type="text"
                    required
                    placeholder={t('emailOrPhone')}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-400 outline-hidden focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/30"
                    autoFocus
                  />
                </div>

                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder={t('passwordPlaceholder')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-400 outline-hidden focus:border-[#1877F2] focus:ring-2 focus:ring-[#1877F2]/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3.5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-base rounded-xl transition-all shadow-md active:scale-[0.99] cursor-pointer"
                >
                  {t('loginBtn')}
                </button>
              </form>

              <div className="text-center mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setInfoMsg('');
                    setShowForgotModal(true);
                  }}
                  className="text-xs text-[#1877F2] hover:underline font-medium cursor-pointer"
                >
                  {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgotten password?'}
                </button>
              </div>

              <div className="h-px bg-slate-800 my-5"></div>

              {/* Create new account button */}
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(true)}
                  className="px-6 py-3 bg-[#42b72a] hover:bg-[#36a420] text-white font-bold text-sm rounded-xl transition-all shadow-sm active:scale-95 cursor-pointer"
                >
                  {t('createNewAccount')}
                </button>
              </div>
            </div>

            <p className="text-center text-xs text-slate-400 mt-4">
              <strong className="text-slate-200 font-semibold">Create a Page</strong> for a celebrity, brand or business after signing in.
            </p>

            {/* Install Juktora App Card (Mobile, Tablet & Desktop) */}
            <PWAInstallButton variant="login" />
          </div>
        </div>
      </div>

      {/* Registration Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-[#242526] rounded-2xl w-full max-w-md max-h-[92dvh] shadow-2xl border border-slate-700 overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-700 flex items-start justify-between relative">
              <div>
                <h2 className="text-2xl font-black text-white">Sign Up</h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  It&apos;s quick and easy. One account per mobile or email.
                </p>
              </div>
              <button
                onClick={() => setShowRegisterModal(false)}
                className="p-1 hover:bg-slate-700 rounded-full text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegister} className="p-4 space-y-3.5">
              {regErrorMsg && (
                <div className="p-2.5 bg-red-950/60 border border-red-700 text-red-300 text-xs rounded-xl flex items-start gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{regErrorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="First name"
                  value={regFirstName}
                  onChange={(e) => {
                    setRegFirstName(e.target.value);
                    syncAutoUsername(e.target.value, regLastName);
                  }}
                  className="w-full bg-[#18191a] border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-400 outline-hidden focus:ring-1 focus:ring-[#1877F2]"
                />
                <input
                  type="text"
                  required
                  placeholder="Surname"
                  value={regLastName}
                  onChange={(e) => {
                    setRegLastName(e.target.value);
                    syncAutoUsername(regFirstName, e.target.value);
                  }}
                  className="w-full bg-[#18191a] border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-400 outline-hidden focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {lang === 'bn'
                    ? 'নিকনেম / ডাকনাম (অপশনাল — প্রোফাইলে নামের পাশে দেখাবে)'
                    : 'Nickname (optional — shown next to your name on profile)'}
                </label>
                <input
                  type="text"
                  maxLength={30}
                  placeholder={lang === 'bn' ? 'যেমন: রাফি / শুভ' : 'e.g. Rafi / Alex'}
                  value={regNickname}
                  onChange={(e) => setRegNickname(e.target.value)}
                  className="w-full bg-[#18191a] border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-400 outline-hidden focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {lang === 'bn' ? 'ইউজারনেম সেট করুন (@username)' : 'Choose Username (@username)'}
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-bold text-[#1877F2]">@</span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    placeholder="your_username"
                    value={regUsername}
                    onChange={(e) => {
                      setUsernameTouched(true);
                      setRegUsername(db.normalizeUsername(e.target.value));
                    }}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-lg pl-7 pr-2.5 py-2.5 text-xs text-white placeholder-slate-400 outline-hidden focus:ring-1 focus:ring-[#1877F2]"
                  />
                </div>
                {usernameCheck && (
                  <p
                    className={`text-[11px] mt-1 font-medium ${
                      usernameCheck.valid ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {usernameCheck.valid
                      ? `✓ @${usernameCheck.normalized} is available`
                      : usernameCheck.error}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Mobile number or email address
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 017xxxxxxxx or name@example.com"
                  value={regIdentifier}
                  onChange={(e) => {
                    setRegIdentifier(e.target.value);
                    syncAutoUsername(regFirstName, regLastName, e.target.value);
                  }}
                  className="w-full bg-[#18191a] border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-400 outline-hidden focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  New password (at least 6 characters)
                </label>
                <input
                  type="password"
                  required
                  placeholder="New password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full bg-[#18191a] border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-400 outline-hidden focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {lang === 'bn' ? 'শহর / লোকেশন' : 'City / Location'}
                  </label>
                  <input
                    type="text"
                    maxLength={50}
                    placeholder={lang === 'bn' ? 'যেমন: ঢাকা' : 'e.g. Dhaka'}
                    value={regCity}
                    onChange={(e) => setRegCity(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-400 outline-hidden focus:ring-1 focus:ring-[#1877F2]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {lang === 'bn' ? 'দেশ (Country)' : 'Country'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    placeholder={lang === 'bn' ? 'যেমন: বাংলাদেশ' : 'e.g. Bangladesh'}
                    value={regCountry}
                    onChange={(e) => setRegCountry(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-lg p-2.5 text-xs text-white placeholder-slate-400 outline-hidden focus:ring-1 focus:ring-[#1877F2]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Date of birth
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={regDobDay}
                    onChange={(e) => setRegDobDay(e.target.value)}
                    className="bg-[#18191a] border border-slate-700 rounded-lg p-2 text-xs text-white"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={regDobMonth}
                    onChange={(e) => setRegDobMonth(e.target.value)}
                    className="bg-[#18191a] border border-slate-700 rounded-lg p-2 text-xs text-white"
                  >
                    {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={regDobYear}
                    onChange={(e) => setRegDobYear(e.target.value)}
                    className="bg-[#18191a] border border-slate-700 rounded-lg p-2 text-xs text-white"
                  >
                    {Array.from({ length: 70 }, (_, i) => 2026 - i).map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Gender
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <label className="flex items-center justify-between border border-slate-700 p-2 rounded-lg bg-[#18191a] text-white cursor-pointer">
                    <span>Female</span>
                    <input
                      type="radio"
                      name="gender"
                      value="female"
                      checked={regGender === 'female'}
                      onChange={() => setRegGender('female')}
                      className="accent-[#1877F2]"
                    />
                  </label>
                  <label className="flex items-center justify-between border border-slate-700 p-2 rounded-lg bg-[#18191a] text-white cursor-pointer">
                    <span>Male</span>
                    <input
                      type="radio"
                      name="gender"
                      value="male"
                      checked={regGender === 'male'}
                      onChange={() => setRegGender('male')}
                      className="accent-[#1877F2]"
                    />
                  </label>
                  <label className="flex items-center justify-between border border-slate-700 p-2 rounded-lg bg-[#18191a] text-white cursor-pointer">
                    <span>Custom</span>
                    <input
                      type="radio"
                      name="gender"
                      value="custom"
                      checked={regGender === 'custom'}
                      onChange={() => setRegGender('custom')}
                      className="accent-[#1877F2]"
                    />
                  </label>
                </div>
              </div>

              <p className="text-[10px] text-slate-500 leading-tight">
                By clicking Sign Up, you agree to our Terms, Privacy Policy and Cookies Policy.
              </p>

              <div className="text-center pt-2">
                <button
                  type="submit"
                  className="px-10 py-2.5 bg-[#42b72a] hover:bg-[#36a420] text-white font-bold text-sm rounded-xl transition-all shadow-md active:scale-95 cursor-pointer"
                >
                  Sign Up
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ForgotPasswordModal
        isOpen={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        onRecovered={onLoginSuccess}
        initialIdentifier={identifier}
        lang={lang}
      />

      {/* Footer */}
      <footer className="bg-slate-900 border-t border-slate-800 py-6 px-4 text-center text-xs text-slate-400 space-y-2">
        <p className="text-[11px] text-slate-400">
          Juktora © 2026 · Connect with friends and communities worldwide.
        </p>
      </footer>
    </div>
  );
};
