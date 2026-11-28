import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Briefcase,
  GraduationCap,
  MapPin,
  Heart,
  Globe,
  BadgeCheck,
  DollarSign,
  Sparkles,
  Check,
  Home,
  Tag,
  Link as LinkIcon,
  Smile,
  Instagram,
  Youtube,
  Github,
  Twitter,
  Music,
  Code,
  Camera,
  Mail,
  Phone,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import { User } from '../types';
import { db } from '../services/db';
import { VerifiedBadge } from './VerifiedBadge';
import { compressImageFile } from '../utils/imageUpload';

interface EditProfileModalProps {
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
  onOpenVerification: () => void;
  onOpenMonetization: () => void;
}

const HOBBIES_LIST = [
  'Coding & Tech 💻',
  'Photography 📷',
  'Travelling ✈️',
  'Cricket 🏏',
  'Football ⚽',
  'Music & Guitar 🎸',
  'Reading Books 📚',
  'Cooking 🍳',
  'Gaming 🎮',
  'Art & Design 🎨',
];

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  currentUser,
  isOpen,
  onClose,
  onOpenVerification,
  onOpenMonetization,
}) => {
  const [name, setName] = useState(currentUser.name);
  const [nickname, setNickname] = useState(currentUser.nickname || '');
  const [username, setUsername] = useState(currentUser.username || '');
  const [usernameError, setUsernameError] = useState('');
  const [pronouns, setPronouns] = useState(currentUser.pronouns || 'he/him');
  const [bio, setBio] = useState(currentUser.bio || '');
  const [location, setLocation] = useState(currentUser.location || 'Dhaka, Bangladesh');
  const [hometown, setHometown] = useState(currentUser.hometown || 'Dhaka, Bangladesh');
  const [workplace, setWorkplace] = useState(currentUser.workplace || '');
  const [workPosition, setWorkPosition] = useState(currentUser.workPosition || '');
  const [education, setEducation] = useState(currentUser.education || '');
  const [highSchool, setHighSchool] = useState(currentUser.highSchool || '');
  const [relationshipStatus, setRelationshipStatus] = useState(
    currentUser.relationshipStatus || 'Single'
  );
  const [website, setWebsite] = useState(currentUser.website || '');
  const [instagram, setInstagram] = useState(currentUser.instagram || '');
  const [selectedHobbies, setSelectedHobbies] = useState<string[]>(
    currentUser.hobbies || ['Coding & Tech 💻', 'Travelling ✈️']
  );
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatar);
  const [coverUrl, setCoverUrl] = useState(currentUser.coverPhoto || '');
  const [contactEmail, setContactEmail] = useState(currentUser.email || '');
  const [contactPhone, setContactPhone] = useState(currentUser.phone || '');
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [photoUploading, setPhotoUploading] = useState<'avatar' | 'cover' | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const coverFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const latest = db.getUser(currentUser.id) || currentUser;
      setName(latest.name);
      setNickname(latest.nickname || '');
      setUsername(latest.username || '');
      setUsernameError('');
      setPronouns(latest.pronouns || 'he/him');
      setBio(latest.bio || '');
      setLocation(latest.location || 'Dhaka, Bangladesh');
      setHometown(latest.hometown || 'Dhaka, Bangladesh');
      setWorkplace(latest.workplace || '');
      setWorkPosition(latest.workPosition || '');
      setEducation(latest.education || '');
      setHighSchool(latest.highSchool || '');
      setRelationshipStatus(latest.relationshipStatus || 'Single');
      setWebsite(latest.website || '');
      setInstagram(latest.instagram || '');
      setSelectedHobbies(latest.hobbies || ['Coding & Tech 💻', 'Travelling ✈️']);
      setAvatarUrl(latest.avatar);
      setCoverUrl(latest.coverPhoto || '');
      setContactEmail(latest.email || '');
      setContactPhone(latest.phone || '');
      setContactError('');
      setOldVerifyChannel(latest.email ? 'email' : 'phone');
      setOldOtpSentInfo(null);
      setOldOtpInput('');
      setVerifiedChangeToken('');
    }
  }, [isOpen, currentUser]);

  if (!isOpen) return null;

  const handleQuickPhotoChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoUploading(kind);
    try {
      let permanentUrl = '';
      try {
        permanentUrl = await db.uploadMediaFile(file, file.name);
      } catch {
        permanentUrl = await compressImageFile(file);
      }
      if (kind === 'avatar') {
        setAvatarUrl(permanentUrl);
        db.updateUserProfile(currentUser.id, { avatar: permanentUrl });
        db.createPost({
          content: '',
          mediaUrl: permanentUrl,
          mediaType: 'image',
          privacy: 'public',
          activityType: 'profile_photo',
        });
      } else {
        setCoverUrl(permanentUrl);
        db.updateUserProfile(currentUser.id, { coverPhoto: permanentUrl });
        db.createPost({
          content: '',
          mediaUrl: permanentUrl,
          mediaType: 'image',
          privacy: 'public',
          activityType: 'cover_photo',
        });
      }
    } catch {
      // ignore invalid file
    } finally {
      setPhotoUploading(null);
    }
  };

  const toggleHobby = (hobby: string) => {
    if (selectedHobbies.includes(hobby)) {
      setSelectedHobbies(selectedHobbies.filter((h) => h !== hobby));
    } else {
      setSelectedHobbies([...selectedHobbies, hobby]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError('');
    let nextUsername = currentUser.username;
    if (username.trim() && db.normalizeUsername(username) !== currentUser.username) {
      const check = db.checkUsernameAvailability(username, currentUser.id);
      if (!check.valid) {
        setUsernameError(check.error || 'Invalid username.');
        return;
      }
      nextUsername = check.normalized;
    }
    setUsernameError('');

    const prevEmail = (currentUser.email || '').trim().toLowerCase();
    const prevPhone = (currentUser.phone || '').trim();
    const nextEmailClean = contactEmail.trim().toLowerCase();
    const nextPhoneClean = contactPhone.trim();

    if (nextEmailClean !== prevEmail || nextPhoneClean !== prevPhone) {
      if ((prevEmail || prevPhone) && !verifiedChangeToken) {
        setContactError(
          'আগের ইমেইল বা নাম্বারে পাঠানো ৬-সংখ্যার কোড দিয়ে ভেরিফাই করার পর নতুন ইমেইল বা নাম্বার সেভ করতে পারবেন।'
        );
        return;
      }
      setIsSubmitting(true);
      const contactRes = await db.updateAccountContact({
        email: nextEmailClean,
        phone: nextPhoneClean,
        changeToken: verifiedChangeToken || undefined,
      });
      setIsSubmitting(false);
      if (!contactRes.success) {
        setContactError(contactRes.error || 'Could not update email or mobile number.');
        return;
      }
    }

    db.updateUserProfile(currentUser.id, {
      name: name.trim() || currentUser.name,
      nickname: nickname.trim(),
      username: nextUsername,
      bio: bio.trim(),
      location: location.trim(),
      workplace: workplace.trim(),
      education: education.trim(),
      relationshipStatus: relationshipStatus.trim(),
      website: website.trim(),
      pronouns,
      hometown: hometown.trim(),
      workPosition: workPosition.trim(),
      highSchool: highSchool.trim(),
      instagram: instagram.trim(),
      hobbies: selectedHobbies,
    });

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 700);
  };

  return (
    <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none animate-in fade-in duration-150">
      <div className="bg-[#242526] rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-700 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
          <h2 className="text-lg font-black text-white">
            Edit Profile
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-700 rounded-full text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Facebook-style Profile Picture & Cover Photo Section */}
          <div className="space-y-5 pb-4 border-b border-slate-700">
            <input
              ref={avatarFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleQuickPhotoChange(e, 'avatar')}
              className="hidden"
            />
            <input
              ref={coverFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleQuickPhotoChange(e, 'cover')}
              className="hidden"
            />

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-[15px] font-bold text-[#E4E6EB]">Profile picture</h3>
                <button
                  type="button"
                  onClick={() => avatarFileRef.current?.click()}
                  disabled={photoUploading === 'avatar'}
                  className="text-sm font-semibold text-[#4599FF] hover:bg-[#3A3B3C] px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                >
                  {photoUploading === 'avatar' ? 'Uploading...' : 'Edit'}
                </button>
              </div>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => avatarFileRef.current?.click()}
                  className="relative group cursor-pointer"
                >
                  <img
                    src={avatarUrl}
                    alt={name}
                    referrerPolicy="no-referrer"
                    className="w-28 h-28 rounded-full object-cover ring-4 ring-[#3A3B3C]"
                  />
                  <span className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-[#3A3B3C] group-hover:bg-[#4E4F50] text-white flex items-center justify-center border border-slate-600 shadow-md">
                    <Camera className="w-4 h-4" />
                  </span>
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-[15px] font-bold text-[#E4E6EB]">Cover photo</h3>
                <button
                  type="button"
                  onClick={() => coverFileRef.current?.click()}
                  disabled={photoUploading === 'cover'}
                  className="text-sm font-semibold text-[#4599FF] hover:bg-[#3A3B3C] px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                >
                  {photoUploading === 'cover' ? 'Uploading...' : coverUrl ? 'Edit' : 'Add'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => coverFileRef.current?.click()}
                className="w-full h-36 sm:h-44 rounded-xl overflow-hidden bg-[#18191A] border border-slate-700 relative group cursor-pointer block"
              >
                {coverUrl ? (
                  <img
                    src={coverUrl}
                    alt="Cover"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:brightness-90 transition-all"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-1.5">
                    <Camera className="w-6 h-6" />
                    <span className="text-xs font-semibold">Click to upload cover photo</span>
                  </div>
                )}
              </button>
            </div>
          </div>

          {/* Quick Badges / Verified & Monetization Banners */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Verified Badge Option (Blue / Green / Red) */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenVerification();
              }}
              className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-700 via-indigo-700 to-purple-700 text-white flex items-center justify-between shadow-md hover:opacity-95 cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <BadgeCheck className="w-6 h-6 text-amber-300" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-black">Meta Verified Badge</p>
                    {currentUser.isVerified && (
                      <VerifiedBadge type={currentUser.verifiedBadgeType || 'blue'} size="sm" />
                    )}
                  </div>
                  <p className="text-[11px] text-blue-100">
                    {currentUser.isVerified
                      ? `Active: ${currentUser.verifiedBadgeType || 'blue'} tick`
                      : 'Blue 🔵 / Green 🟢 / Red 🔴 Packages'}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold bg-white/25 px-2.5 py-1 rounded-full group-hover:scale-105 transition-transform">
                {currentUser.isVerified ? 'Change' : 'Upgrade'}
              </span>
            </button>

            {/* Monetize Profile Banner */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMonetization();
              }}
              className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-600 text-white flex items-center justify-between shadow-md hover:opacity-95 cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <DollarSign className="w-6 h-6 text-amber-300" />
                </div>
                <div>
                  <p className="text-xs font-black">Monetize Profile</p>
                  <p className="text-[11px] text-emerald-100">
                    {currentUser.isMonetized
                      ? `Active · $${(currentUser.earnings || 12450).toLocaleString()} earned`
                      : 'In-Stream Ads & Payout Setup'}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold bg-white/25 px-2.5 py-1 rounded-full group-hover:scale-105 transition-transform">
                {currentUser.isMonetized ? 'Dashboard' : 'Activate'}
              </span>
            </button>
          </div>

          {/* Basic Information (Name, Nickname, Pronouns, Bio) */}
          <div className="space-y-3 pt-2 border-t border-slate-700">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
              Basic Info &amp; Bio
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white outline-hidden focus:border-[#1877F2]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Nickname (নামের পাশে দেখাবে)
                </label>
                <input
                  type="text"
                  maxLength={30}
                  placeholder="e.g. Rafi / শুভ"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white outline-hidden focus:border-[#1877F2]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Username (@ইউজারনেম সার্চ আইডি)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs font-bold text-[#4599FF]">@</span>
                  <input
                    type="text"
                    required
                    maxLength={24}
                    placeholder="username"
                    value={username}
                    onChange={(e) => {
                      const val = e.target.value.replace(/^@+/, '');
                      setUsername(val);
                      if (val.trim()) {
                        const chk = db.checkUsernameAvailability(val, currentUser.id);
                        setUsernameError(chk.valid ? '' : chk.error || '');
                      } else {
                        setUsernameError('');
                      }
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-7 pr-3 py-2 text-xs text-white outline-hidden focus:border-[#1877F2]"
                  />
                </div>
                {usernameError ? (
                  <p className="text-[10px] text-rose-400 mt-1">{usernameError}</p>
                ) : (
                  <p className="text-[10px] text-emerald-400 mt-1">
                    Searchable via @{db.normalizeUsername(username) || currentUser.username}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center justify-between">
                <span>Bio</span>
                <span className="font-mono text-[10px] text-slate-400">{bio.length}/160</span>
              </label>
              <textarea
                rows={2}
                maxLength={160}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Describe yourself to friends and followers..."
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white outline-hidden focus:border-[#1877F2]"
              />
            </div>
          </div>

          {/* 3. Detailed Facebook Details (Work, Education, Locations, Relationship) */}
          <div className="space-y-3 pt-2 border-t border-slate-700">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
              Customize Intro Details
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Workplace */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-[#1877F2]" />
                  <span>Workplace</span>
                </label>
                <input
                  type="text"
                  value={workplace}
                  onChange={(e) => setWorkplace(e.target.value)}
                  placeholder="e.g. Google, Tech Company, Self-Employed"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                />
              </div>

              {/* Work Position */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Job Title / Position</span>
                </label>
                <input
                  type="text"
                  value={workPosition}
                  onChange={(e) => setWorkPosition(e.target.value)}
                  placeholder="e.g. Software Engineer, Designer"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                />
              </div>

              {/* College / University */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-purple-400" />
                  <span>College / University</span>
                </label>
                <input
                  type="text"
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  placeholder="e.g. University of Dhaka"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                />
              </div>

              {/* High School */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-amber-400" />
                  <span>High School</span>
                </label>
                <input
                  type="text"
                  value={highSchool}
                  onChange={(e) => setHighSchool(e.target.value)}
                  placeholder="e.g. Dhaka College"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                />
              </div>

              {/* Current City */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  <span>Current City</span>
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Dhaka, Bangladesh"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                />
              </div>

              {/* Hometown */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Hometown</span>
                </label>
                <input
                  type="text"
                  value={hometown}
                  onChange={(e) => setHometown(e.target.value)}
                  placeholder="e.g. Chittagong / Sylhet"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                />
              </div>

              {/* Relationship Status */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-500" />
                  <span>Relationship Status</span>
                </label>
                <select
                  value={relationshipStatus}
                  onChange={(e) => setRelationshipStatus(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                >
                  <option value="Single">Single</option>
                  <option value="In a relationship">In a relationship</option>
                  <option value="Engaged">Engaged</option>
                  <option value="Married">Married</option>
                  <option value="It's complicated">It&apos;s complicated</option>
                </select>
              </div>

              {/* Pronouns */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Pronouns</label>
                <select
                  value={pronouns}
                  onChange={(e) => setPronouns(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                >
                  <option value="he/him">he/him</option>
                  <option value="she/her">she/her</option>
                  <option value="they/them">they/them</option>
                  <option value="Not specified">Not specified</option>
                </select>
              </div>
            </div>
          </div>

          {/* 4. Hobbies Selection */}
          <div className="space-y-2 pt-2 border-t border-slate-700">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
              Hobbies &amp; Interests
            </h3>
            <div className="flex flex-wrap gap-2 pt-1">
              {HOBBIES_LIST.map((hobby) => {
                const isSelected = selectedHobbies.includes(hobby);
                return (
                  <button
                    key={hobby}
                    type="button"
                    onClick={() => toggleHobby(hobby)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-[#1877F2] text-white shadow-sm'
                        : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {hobby} {isSelected && '✓'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Website & Social Links */}
          <div className="space-y-3 pt-2 border-t border-slate-700">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
              Websites &amp; Social Links
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Personal Website / Portfolio</span>
                </label>
                <input
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://yourwebsite.com"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Instagram className="w-3.5 h-3.5 text-pink-400" />
                  <span>Instagram / Social Handle</span>
                </label>
                <input
                  type="text"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="@username"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* 6. Account Contact Info (Email & Mobile Number — Requires Old Contact OTP Verification) */}
          <div className="space-y-3 pt-2 border-t border-slate-700">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
              Account Contact Info (Email &amp; Mobile Number)
            </h3>

            {contactError && (
              <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-800/80 text-red-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{contactError}</span>
              </div>
            )}

            {Boolean((currentUser.email && currentUser.email.trim()) || (currentUser.phone && currentUser.phone.trim())) &&
              !verifiedChangeToken && (
                <div className="p-3 rounded-xl bg-blue-950/35 border border-blue-500/40 space-y-2.5">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#4599FF] shrink-0 mt-0.5" />
                      <div className="text-xs text-slate-200">
                        <p className="font-bold text-white">
                          ইমেইল বা নাম্বার পরিবর্তন করতে আগের ইমেইল/নাম্বারের কোড ভেরিফাই করুন
                        </p>
                        <p className="text-[11px] text-slate-300 mt-0.5">
                          বর্তমান তথ্য: {[currentUser.email, currentUser.phone].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>
                  </div>

                  {currentUser.email && currentUser.phone && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOldVerifyChannel('email');
                          setOldOtpSentInfo(null);
                        }}
                        className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer truncate ${
                          oldVerifyChannel === 'email'
                            ? 'bg-[#1877F2]/25 border-[#1877F2] text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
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
                        className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer truncate ${
                          oldVerifyChannel === 'phone'
                            ? 'bg-[#1877F2]/25 border-[#1877F2] text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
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
                    className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    {oldOtpBusy
                      ? 'কোড পাঠানো হচ্ছে...'
                      : oldOtpSentInfo
                      ? 'পুনরায় কোড পাঠান'
                      : 'আগের ইমেইল / নাম্বারে ভেরিফিকেশন কোড পাঠান'}
                  </button>

                  {oldOtpSentInfo && (
                    <div className="space-y-2 pt-1">
                      <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-200">
                        <p>{oldOtpSentInfo.maskedDestination}-এ ৬-সংখ্যার কোড পাঠানো হয়েছে।</p>
                        {oldOtpSentInfo.codePreview && (
                          <p className="mt-1 font-mono font-black text-amber-300">
                            ভেরিফিকেশন কোড:{' '}
                            <span className="px-2 py-0.5 rounded bg-black/50 text-sm tracking-widest">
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
                          placeholder="৬-সংখ্যার কোড দিন"
                          className="flex-1 bg-slate-900 border border-slate-600 focus:border-[#1877F2] rounded-lg px-3 py-2 text-xs font-mono tracking-widest text-white outline-hidden"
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
                              setContactError(res.error || 'ভুল বা মেয়াদোত্তীর্ণ কোড।');
                              return;
                            }
                            setVerifiedChangeToken(res.changeToken);
                          }}
                          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
                        >
                          কোড ভেরিফাই করুন
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

            {verifiedChangeToken && (
              <div className="p-2.5 rounded-xl bg-emerald-950/45 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>আগের ইমেইল/নাম্বার ভেরিফাই হয়েছে ✓ এখন নতুন ইমেইল বা নাম্বার বসিয়ে সেভ করুন।</span>
              </div>
            )}

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
                Boolean((currentUser.email && currentUser.email.trim()) || (currentUser.phone && currentUser.phone.trim())) &&
                !verifiedChangeToken
                  ? 'opacity-55 pointer-events-none'
                  : ''
              }`}
            >
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#1877F2]" />
                  <span>Email Address</span>
                </label>
                <input
                  type="email"
                  disabled={
                    Boolean((currentUser.email && currentUser.email.trim()) || (currentUser.phone && currentUser.phone.trim())) &&
                    !verifiedChangeToken
                  }
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden focus:border-[#1877F2]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Mobile Number</span>
                </label>
                <input
                  type="tel"
                  disabled={
                    Boolean((currentUser.email && currentUser.email.trim()) || (currentUser.phone && currentUser.phone.trim())) &&
                    !verifiedChangeToken
                  }
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-hidden focus:border-[#1877F2]"
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-700">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
            >
              {savedSuccess ? (
                <>
                  <Check className="w-4 h-4 text-white" />
                  <span>Saved!</span>
                </>
              ) : isSubmitting ? (
                <span>Saving...</span>
              ) : (
                <span>Save Profile Changes</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
