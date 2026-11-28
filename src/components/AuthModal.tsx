import React, { useState } from 'react';
import { X, Lock, Mail, Phone, User as UserIcon, AlertCircle } from 'lucide-react';
import { db } from '../services/db';
import { User } from '../types';
import { ForgotPasswordModal } from './ForgotPasswordModal';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  allUsers: User[];
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [regNickname, setRegNickname] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [regIdentifier, setRegIdentifier] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showForgotModal, setShowForgotModal] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      void db.syncFromServer();
    }
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const usernameCheck = regUsername.trim()
    ? db.checkUsernameAvailability(regUsername)
    : null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await db.loginAsync(identifier, password);
    if (res.success) {
      onClose();
    } else {
      setErrorMsg(res.error || 'Failed to login');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!fullName.trim() || !regIdentifier.trim()) {
      setErrorMsg('Please enter your full name and mobile number or email.');
      return;
    }
    const res = await db.registerAsync(
      fullName.trim(),
      regIdentifier.trim(),
      regPassword,
      regUsername,
      regNickname
    );
    if (res.success) {
      onClose();
    } else {
      setErrorMsg(res.error || 'Registration failed');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 backdrop-blur-2xs select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 relative"
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-500 z-10 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Top Banner */}
        <div className="bg-[#1877F2] p-6 text-white text-center">
          <div className="w-12 h-12 rounded-full bg-white text-[#1877F2] font-black text-3xl flex items-center justify-center mx-auto mb-2 shadow-sm">
            J
          </div>
          <h2 className="text-2xl font-black tracking-tight">Juktora</h2>
          <p className="text-xs text-blue-100 mt-1">
            Connect and share with people across devices smoothly.
          </p>
        </div>

        {errorMsg && (
          <div className="mx-6 mt-4 p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs rounded-xl flex items-start gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {mode === 'login' ? (
          <div className="p-6">
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mobile Number or Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    placeholder="Enter phone number or email..."
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-[#050505] dark:text-white outline-hidden focus:bg-white dark:focus:bg-slate-900 focus:ring-1 focus:ring-[#1877F2]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    placeholder="Enter password..."
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-[#050505] dark:text-white outline-hidden focus:bg-white dark:focus:bg-slate-900 focus:ring-1 focus:ring-[#1877F2]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-sm rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                Log In
              </button>
            </form>

            <div className="text-center mt-3">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowForgotModal(true);
                }}
                className="text-xs text-[#1877F2] hover:underline font-semibold cursor-pointer"
              >
                Forgotten password?
              </button>
            </div>

            <div className="text-center my-3 text-xs text-slate-400 font-medium">or</div>

            <button
              onClick={() => setMode('register')}
              className="w-full py-2.5 bg-[#42b72a] hover:bg-[#36a420] text-white font-bold text-sm rounded-xl transition-colors cursor-pointer"
            >
              Create New Account
            </button>
          </div>
        ) : (
          <form onSubmit={handleRegister} className="p-6 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  placeholder="Enter your full name"
                  value={fullName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFullName(val);
                    if (!usernameTouched) {
                      const slug = db.normalizeUsername(val.replace(/\s+/g, '.'));
                      if (slug.length >= 3) setRegUsername(slug.slice(0, 20));
                    }
                  }}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-[#050505] dark:text-white outline-hidden focus:bg-white dark:focus:bg-slate-900 focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nickname (Optional — shown next to name)
              </label>
              <input
                type="text"
                maxLength={30}
                placeholder="e.g. Rafi / Alex"
                value={regNickname}
                onChange={(e) => setRegNickname(e.target.value)}
                className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-[#050505] dark:text-white outline-hidden focus:bg-white dark:focus:bg-slate-900 focus:ring-1 focus:ring-[#1877F2]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Username (@username)
              </label>
              <div className="relative flex items-center">
                <span className="text-sm font-bold text-[#1877F2] absolute left-3.5">@</span>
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
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-2.5 text-sm text-[#050505] dark:text-white outline-hidden focus:bg-white dark:focus:bg-slate-900 focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>
              {usernameCheck && (
                <p
                  className={`text-[11px] mt-1 font-medium ${
                    usernameCheck.valid ? 'text-emerald-500' : 'text-amber-500'
                  }`}
                >
                  {usernameCheck.valid
                    ? `✓ @${usernameCheck.normalized} is available`
                    : usernameCheck.error}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mobile Number or Email
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  placeholder="e.g. 017xxxxxxxx or name@example.com"
                  value={regIdentifier}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRegIdentifier(val);
                    if (!usernameTouched && regUsername.replace(/[._]/g, '').length < 3) {
                      if (val.includes('@')) {
                        const slug = db.normalizeUsername(val.split('@')[0]);
                        if (slug.length >= 3) setRegUsername(slug.slice(0, 20));
                      } else {
                        const digits = val.replace(/\D/g, '');
                        if (digits.length >= 4) setRegUsername(`user_${digits.slice(-6)}`);
                      }
                    }
                  }}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-[#050505] dark:text-white outline-hidden focus:bg-white dark:focus:bg-slate-900 focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                One account per phone number or email address.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  placeholder="Create a password (min 6 chars)"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-[#050505] dark:text-white outline-hidden focus:bg-white dark:focus:bg-slate-900 focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-[#42b72a] hover:bg-[#36a420] text-white font-bold text-sm rounded-xl transition-colors cursor-pointer"
            >
              Sign Up for Juktora
            </button>

            <div className="text-center mt-2">
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-xs text-[#1877F2] font-semibold hover:underline cursor-pointer"
              >
                Already have an account? Log in
              </button>
            </div>
          </form>
        )}
      </div>

      <ForgotPasswordModal
        isOpen={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        onRecovered={onClose}
        initialIdentifier={identifier}
        lang={db.getLanguage()}
      />
    </div>
  );
};
