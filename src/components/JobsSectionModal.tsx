import React, { useState, useEffect } from 'react';
import {
  X,
  Briefcase,
  Search,
  MapPin,
  Building2,
  DollarSign,
  Clock,
  Plus,
  Send,
  CheckCircle2,
  ExternalLink,
  ChevronRight,
  Filter,
  UserCheck,
  FileText,
  Sparkles,
  ArrowLeft,
  Crown,
  ShieldCheck,
} from 'lucide-react';
import { JobPost, User } from '../types';
import { db } from '../services/db';

interface JobsSectionModalProps {
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
  onViewProfile?: (userId: string) => void;
  inline?: boolean;
}

const JOB_TYPES: { id: JobPost['jobType']; labelEn: string; labelBn: string }[] = [
  { id: 'full_time', labelEn: 'Full-time', labelBn: 'ফুল-টাইম' },
  { id: 'part_time', labelEn: 'Part-time', labelBn: 'পার্ট-টাইম' },
  { id: 'remote', labelEn: 'Remote / WFH', labelBn: 'রিমোট / বাসা থেকে' },
  { id: 'contract', labelEn: 'Contract', labelBn: 'চুক্তিভিত্তিক' },
  { id: 'internship', labelEn: 'Internship', labelBn: 'ইন্টার্নশিপ' },
];

export const JobsSectionModal: React.FC<JobsSectionModalProps> = ({
  currentUser,
  isOpen,
  onClose,
  onViewProfile,
  inline = false,
}) => {
  const isBn = db.getLanguage() === 'bn';
  const [jobs, setJobs] = useState<JobPost[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedLocation, setSelectedLocation] = useState<string>('all');
  const [activeJob, setActiveJob] = useState<JobPost | null>(null);

  // Membership & Post-Job Gating
  const [showMembershipGate, setShowMembershipGate] = useState(false);
  const [membershipPlan, setMembershipPlan] = useState<'monthly' | 'yearly'>('yearly');

  // Post a Job Form
  const [isPostingJob, setIsPostingJob] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [title, setTitle] = useState('');
  const [jobType, setJobType] = useState<JobPost['jobType']>('full_time');
  const [location, setLocation] = useState('');
  const [salaryRange, setSalaryRange] = useState('');
  const [description, setDescription] = useState('');
  const [requirementsInput, setRequirementsInput] = useState('');
  const [contactEmailOrPhone, setContactEmailOrPhone] = useState(currentUser.email || currentUser.phone || '');
  const [formError, setFormError] = useState('');

  // Apply Form
  const [isApplying, setIsApplying] = useState(false);
  const [applicantName, setApplicantName] = useState(currentUser.name);
  const [applicantEmail, setApplicantEmail] = useState(currentUser.email || '');
  const [applicantPhone, setApplicantPhone] = useState(currentUser.phone || '');
  const [applicantNote, setApplicantNote] = useState('');
  const [appliedSuccess, setAppliedSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    refreshJobs();
  }, [isOpen]);

  const refreshJobs = () => {
    const list = db.getJobs();
    setJobs(list);
    if (list.length > 0 && !activeJob) {
      setActiveJob(list[0]);
    }
  };

  if (!isOpen) return null;

  const filteredJobs = jobs.filter((job) => {
    const matchesSearch =
      !searchQuery.trim() ||
      job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.companyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.description.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesType = selectedType === 'all' || job.jobType === selectedType;
    const matchesLocation =
      selectedLocation === 'all' ||
      (selectedLocation === 'remote'
        ? job.jobType === 'remote' || job.location.toLowerCase().includes('remote')
        : job.location.toLowerCase().includes(selectedLocation.toLowerCase()));

    return matchesSearch && matchesType && matchesLocation;
  });

  const handleCreateJob = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!companyName.trim() || !title.trim() || !description.trim() || !contactEmailOrPhone.trim()) {
      setFormError(isBn ? 'অনুগ্রহ করে সব প্রয়োজনীয় তথ্য পূরণ করুন।' : 'Please fill all required fields.');
      return;
    }

    const requirements = requirementsInput
      .split('\n')
      .map((r) => r.trim())
      .filter(Boolean);

    const newJob = db.createJobPost({
      companyName: companyName.trim(),
      title: title.trim(),
      jobType,
      location: location.trim() || (jobType === 'remote' ? 'Remote' : 'Bangladesh'),
      salaryRange: salaryRange.trim() || undefined,
      description: description.trim(),
      requirements: requirements.length > 0 ? requirements : ['Self-motivated', 'Relevant experience'],
      contactEmailOrPhone: contactEmailOrPhone.trim(),
    });

    setIsPostingJob(false);
    // Reset form
    setCompanyName('');
    setTitle('');
    setDescription('');
    setRequirementsInput('');
    setSalaryRange('');
    setLocation('');
    refreshJobs();
    setActiveJob(newJob);
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJob) return;

    if (!applicantName.trim() || !applicantEmail.trim() || !applicantPhone.trim()) {
      setFormError(isBn ? 'নাম, ইমেইল এবং ফোন নম্বর আবশ্যক।' : 'Name, email, and phone are required.');
      return;
    }
    setFormError('');

    const ok = db.applyForJob(activeJob.id, {
      name: applicantName.trim(),
      email: applicantEmail.trim(),
      phone: applicantPhone.trim(),
      note: applicantNote.trim() || undefined,
    });

    if (ok) {
      setAppliedSuccess(true);
      setTimeout(() => {
        setAppliedSuccess(false);
        setIsApplying(false);
        refreshJobs();
        const updated = db.getJobs().find((j) => j.id === activeJob.id);
        if (updated) setActiveJob(updated);
      }, 1800);
    }
  };

  const hasAppliedToActiveJob =
    activeJob && Array.isArray(activeJob.appliedUserIds) && activeJob.appliedUserIds.includes(currentUser.id);

  const containerClass = inline
    ? 'min-h-screen w-full bg-[#0e1015] flex flex-col text-[#e4e6eb] select-none animate-in fade-in duration-150'
    : 'fixed inset-0 z-50 bg-[#18191a] flex flex-col overflow-y-auto text-[#e4e6eb] select-none animate-in fade-in duration-150';

  const innerCardClass = inline
    ? 'w-full flex-1 flex flex-col'
    : 'max-w-5xl mx-auto w-full my-auto sm:my-3 bg-[#1c1e21] border border-slate-700/80 rounded-2xl flex flex-col shadow-2xl overflow-hidden min-h-[92vh]';

  return (
    <div className={containerClass}>
      <div className={innerCardClass}>
        {/* Header */}
        <header className="sticky top-0 z-30 px-4 sm:px-6 py-3 border-b border-white/10 flex items-center justify-between gap-3 bg-[#161920]/95 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onClose}
              className="h-9 px-3.5 rounded-full bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title={isBn ? 'যুক্তরায় ফিরুন' : 'Back to Juktora'}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isBn ? 'ফিরে যান' : 'Back'}</span>
            </button>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shrink-0">
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 truncate">
                <span>{isBn ? 'যুক্তরা জবস ও ক্যারিয়ার' : 'Juktora Jobs & Careers'}</span>
                <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 text-[10px] font-extrabold uppercase shrink-0">
                  Portal
                </span>
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {isBn
                  ? 'চাকরি খুঁজুন, সিভি দিয়ে আবেদন করুন অথবা নিজের প্রতিষ্ঠানে নিয়োগ পোস্ট করুন'
                  : 'Search verified jobs, apply directly, or hire top talent easily'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                if (!db.hasActivePublisherMembership(currentUser.id)) {
                  setShowMembershipGate(true);
                  return;
                }
                setIsPostingJob(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'জব পোস্ট করুন' : 'Post a Job'}</span>
            </button>
          </div>
        </header>

        {/* Membership Subscription Gate for Job Publishers */}
        {showMembershipGate && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#18191a] flex items-center justify-center">
            <div className="max-w-xl w-full bg-[#242526] border border-amber-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-white shadow-lg">
                  <Crown className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-extrabold text-white">
                    {isBn ? 'পাবলিশার মেম্বারশিপ প্রয়োজন' : 'Publisher Membership Required'}
                  </h3>
                  <p className="text-xs text-amber-300 font-medium">
                    {isBn
                      ? 'জব ও নিউজ সার্কুলার পোস্ট করার জন্য মান্থলি অথবা ইয়ারলি মেম্বারশিপ নিন'
                      : 'Active monthly or yearly membership is required to post jobs and publish news.'}
                  </p>
                </div>
              </div>

              <div className="bg-[#18191a] p-4 rounded-2xl border border-slate-700/70 mb-5 space-y-2 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{isBn ? 'আপনার প্রোফাইল থেকে সরাসরি চাকরি পোস্ট ও অটো সোশ্যাল ফিড শেয়ার' : 'Direct job publishing from your profile with feed distribution'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{isBn ? 'আনলিমিটেড প্রার্থী আবেদন গ্রহণ ও সিভি যাচাই' : 'Unlimited applicant CV reviews & candidate outreach'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{isBn ? 'ভেরিফাইড এমপ্লয়ার ব্লু ব্যাজ ও সার্চ র্যাঙ্কিং বুস্ট' : 'Verified employer badge and prioritized feed recommendations'}</span>
                </div>
              </div>

              {/* Plans Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                <div
                  onClick={() => setMembershipPlan('monthly')}
                  className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                    membershipPlan === 'monthly'
                      ? 'border-[#1877F2] bg-[#1877F2]/10 ring-2 ring-[#1877F2]/30'
                      : 'border-slate-700 bg-[#18191a] hover:border-slate-600'
                  }`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-bold text-white text-sm">{isBn ? 'মাসিক প্যাকেজ' : 'Monthly Plan'}</span>
                    <span className="text-[10px] uppercase font-extrabold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                      30 Days
                    </span>
                  </div>
                  <p className="text-xl font-black text-[#1877F2]">৳৪৯৯ <span className="text-xs font-normal text-slate-400">/ মাস</span></p>
                  <p className="text-[11px] text-slate-400 mt-1">{isBn ? 'ফ্লেক্সিবল মাসিক সাবস্ক্রিপশন' : 'Flexible monthly recruitment'}</p>
                </div>

                <div
                  onClick={() => setMembershipPlan('yearly')}
                  className={`p-4 rounded-2xl border-2 cursor-pointer transition-all relative overflow-hidden ${
                    membershipPlan === 'yearly'
                      ? 'border-amber-400 bg-amber-400/10 ring-2 ring-amber-400/30'
                      : 'border-slate-700 bg-[#18191a] hover:border-slate-600'
                  }`}
                >
                  <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white font-black text-[9px] uppercase tracking-wide">
                    {isBn ? '২ মাস ফ্রি' : 'Best Value'}
                  </div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-bold text-white text-sm">{isBn ? 'বাৎসরিক প্যাকেজ' : 'Yearly Plan'}</span>
                  </div>
                  <p className="text-xl font-black text-amber-400">৳৪,৪৯৯ <span className="text-xs font-normal text-slate-400">/ বছর</span></p>
                  <p className="text-[11px] text-slate-400 mt-1">{isBn ? '৩৬৫ দিন আনলিমিটেড পোস্ট (বাৎসরিক ছাড়)' : 'Full 1-year unlimited access'}</p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowMembershipGate(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
                >
                  {isBn ? 'পরে করব' : 'Maybe Later'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    db.activatePublisherMembership(currentUser.id, membershipPlan);
                    setShowMembershipGate(false);
                    setIsPostingJob(true);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-extrabold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-amber-500/25 transition-transform active:scale-95 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {isBn
                      ? `${membershipPlan === 'yearly' ? 'বাৎসরিক' : 'মাসিক'} মেম্বারশিপ সক্রিয় করুন`
                      : `Activate ${membershipPlan === 'yearly' ? 'Yearly' : 'Monthly'} Membership`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Content Body */}
        {isPostingJob ? (
          /* Post a Job Form View */
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#18191a]">
            <div className="max-w-2xl mx-auto bg-[#242526] border border-slate-700/80 rounded-2xl p-5 sm:p-7 shadow-lg space-y-5">
              <div className="flex items-center justify-between border-b border-slate-700/60 pb-3">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-blue-400" />
                  <h3 className="text-base font-bold text-white">
                    {isBn ? 'নতুন জব সার্কুলার প্রকাশ করুন' : 'Post a New Job Opportunity'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPostingJob(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium">
                  {formError}
                </div>
              )}

              <form onSubmit={handleCreateJob} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {isBn ? 'কোম্পানি / প্রতিষ্ঠানের নাম *' : 'Company Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Acme Tech Ltd."
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#1877F2] outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {isBn ? 'পদের নাম (Job Title) *' : 'Job Title *'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Senior Frontend Developer"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#1877F2] outline-hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {isBn ? 'কাজের ধরন' : 'Job Type'}
                    </label>
                    <select
                      value={jobType}
                      onChange={(e) => setJobType(e.target.value as JobPost['jobType'])}
                      className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:border-[#1877F2] outline-hidden cursor-pointer"
                    >
                      {JOB_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {isBn ? t.labelBn : t.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {isBn ? 'কাজের স্থান (Location)' : 'Location'}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Dhaka, Bangladesh / Remote"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#1877F2] outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {isBn ? 'বেতন পরিসীমা (ঐচ্ছিক)' : 'Salary Range (Optional)'}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. ৳45,000 - ৳70,000 / Negotiable"
                      value={salaryRange}
                      onChange={(e) => setSalaryRange(e.target.value)}
                      className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#1877F2] outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    {isBn ? 'কাজের বিবরণ (Job Description) *' : 'Job Description *'}
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder={
                      isBn
                        ? 'দায়িত্ব ও কাজের ভূমিকা বিস্তারিত লিখুন...'
                        : 'Describe key responsibilities, role expectations, and company culture...'
                    }
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-xl p-3 text-sm text-white placeholder-slate-500 focus:border-[#1877F2] outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    {isBn ? 'প্রয়োজনীয় যোগ্যতা (প্রতি লাইনে একটি)' : 'Requirements (One per line)'}
                  </label>
                  <textarea
                    rows={3}
                    placeholder="2+ years experience in React/TypeScript&#10;Good team collaboration skills&#10;Fluent in Bengali and English"
                    value={requirementsInput}
                    onChange={(e) => setRequirementsInput(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-xl p-3 text-sm text-white placeholder-slate-500 focus:border-[#1877F2] outline-hidden font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    {isBn ? 'যোগাযোগের ইমেইল বা ফোন *' : 'Contact Email or Phone *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="jobs@company.com or +8801..."
                    value={contactEmailOrPhone}
                    onChange={(e) => setContactEmailOrPhone(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#1877F2] outline-hidden"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    {isBn
                      ? 'পোস্ট করার সাথে সাথে এটি ইউজারদের ফিডেও শেয়ার হয়ে যাবে।'
                      : 'This job will also automatically post to the community feed for maximum reach.'}
                  </p>
                </div>

                <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-700/60">
                  <button
                    type="button"
                    onClick={() => setIsPostingJob(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 transition-colors cursor-pointer"
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-xs sm:text-sm font-bold text-white transition-colors cursor-pointer shadow-md flex items-center gap-1.5"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isBn ? 'প্রকাশ করুন' : 'Publish Job'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : (
          /* Jobs Explorer View: Two Column Layout */
          <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-[#18191a]">
            {/* Left Column: Search & Job Listings */}
            <div className="w-full md:w-5/12 lg:w-4/12 border-r border-slate-700/80 flex flex-col h-full bg-[#242526]/50">
              {/* Search & Filter Bar */}
              <div className="p-3 border-b border-slate-700/80 space-y-2 bg-[#242526]">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder={isBn ? 'পদ, কোম্পানি বা স্কিল দিয়ে খুঁজুন...' : 'Search title, company, skills...'}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-400 outline-hidden focus:border-[#1877F2]"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  <button
                    onClick={() => setSelectedType('all')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      selectedType === 'all'
                        ? 'bg-[#1877F2] text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {isBn ? 'সকল' : 'All'}
                  </button>
                  {JOB_TYPES.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setSelectedType(t.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        selectedType === t.id
                          ? 'bg-[#1877F2] text-white'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {isBn ? t.labelBn : t.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              {/* Jobs List */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80 p-1.5">
                {filteredJobs.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 space-y-2">
                    <Briefcase className="w-8 h-8 mx-auto text-slate-500 opacity-60" />
                    <p className="text-xs">
                      {isBn ? 'কোনো চাকরি পাওয়া যায়নি।' : 'No job opportunities found.'}
                    </p>
                  </div>
                ) : (
                  filteredJobs.map((job) => {
                    const isSelected = activeJob?.id === job.id;
                    return (
                      <div
                        key={job.id}
                        onClick={() => {
                          setActiveJob(job);
                          setIsApplying(false);
                        }}
                        className={`p-3 rounded-xl cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-[#1877F2]/15 border border-[#1877F2]/40 shadow-xs'
                            : 'hover:bg-slate-800/60 border border-transparent'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-white leading-tight line-clamp-1">
                            {job.title}
                          </h4>
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-800 text-[10px] font-medium text-slate-300 shrink-0">
                            {job.jobType.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs text-blue-400 font-medium mt-0.5">{job.companyName}</p>
                        <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-400">
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-500" />
                            <span className="truncate max-w-[110px]">{job.location}</span>
                          </span>
                          {job.salaryRange && (
                            <span className="flex items-center gap-1 font-semibold text-emerald-400">
                              <DollarSign className="w-3 h-3 text-emerald-500" />
                              <span className="truncate max-w-[100px]">{job.salaryRange}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Detailed Job View & Application */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#18191a] flex flex-col">
              {activeJob ? (
                <div className="space-y-6 max-w-3xl">
                  {/* Job Header */}
                  <div className="bg-[#242526] border border-slate-700/80 rounded-2xl p-5 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-400 text-[11px] font-bold uppercase tracking-wider mb-1.5">
                          {activeJob.jobType.replace('_', ' ')}
                        </span>
                        <h2 className="text-xl sm:text-2xl font-black text-white">{activeJob.title}</h2>
                        <div className="flex items-center gap-2 mt-1">
                          <Building2 className="w-4 h-4 text-slate-400" />
                          <span className="text-sm font-bold text-slate-200">{activeJob.companyName}</span>
                          <span className="text-slate-500">•</span>
                          <span className="text-xs text-slate-400">{activeJob.location}</span>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        {hasAppliedToActiveJob ? (
                          <div className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            <span>{isBn ? 'আবেদন সম্পন্ন হয়েছে' : 'Applied'}</span>
                          </div>
                        ) : (
                          <button
                            onClick={() => setIsApplying(true)}
                            className="px-5 py-2.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs sm:text-sm transition-all shadow-md active:scale-95 cursor-pointer flex items-center gap-2"
                          >
                            <Send className="w-4 h-4" />
                            <span>{isBn ? 'এখনই আবেদন করুন' : 'Apply Now'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Metadata Pills */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-700/60 text-xs">
                      <div className="bg-slate-800/70 p-2.5 rounded-xl">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">
                          {isBn ? 'বেতন' : 'Salary'}
                        </span>
                        <span className="font-semibold text-emerald-400">
                          {activeJob.salaryRange || (isBn ? 'আলোচনা সাপেক্ষে' : 'Negotiable')}
                        </span>
                      </div>
                      <div className="bg-slate-800/70 p-2.5 rounded-xl">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">
                          {isBn ? 'আবেদনকারী' : 'Applicants'}
                        </span>
                        <span className="font-semibold text-white">
                          {activeJob.applicantsCount || 0} {isBn ? 'জন' : 'people'}
                        </span>
                      </div>
                      <div className="bg-slate-800/70 p-2.5 rounded-xl">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">
                          {isBn ? 'পোস্টকারী' : 'Posted By'}
                        </span>
                        <button
                          onClick={() => onViewProfile?.(activeJob.authorId)}
                          className="font-semibold text-blue-400 hover:underline truncate block w-full text-left cursor-pointer"
                        >
                          {activeJob.authorName}
                        </button>
                      </div>
                      <div className="bg-slate-800/70 p-2.5 rounded-xl">
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">
                          {isBn ? 'যোগাযোগ' : 'Contact'}
                        </span>
                        <span className="font-semibold text-slate-200 truncate block">
                          {activeJob.contactEmailOrPhone}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Apply Modal Drawer */}
                  {isApplying && (
                    <div className="bg-[#242526] border border-blue-500/40 rounded-2xl p-5 shadow-xl animate-in zoom-in-95 duration-150 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-700 pb-2">
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          <UserCheck className="w-4 h-4 text-blue-400" />
                          <span>{isBn ? 'আবেদনপত্র জমা দিন' : 'Submit Job Application'}</span>
                        </h3>
                        <button
                          onClick={() => setIsApplying(false)}
                          className="text-xs text-slate-400 hover:text-white"
                        >
                          {isBn ? 'বাতিল' : 'Cancel'}
                        </button>
                      </div>

                      {appliedSuccess ? (
                        <div className="p-4 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-center font-bold text-sm flex items-center justify-center gap-2">
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                          <span>
                            {isBn
                              ? 'আপনার আবেদন সফলভাবে জমা নেওয়া হয়েছে! কর্তৃপক্ষ শীঘ্রই যোগাযোগ করবেন।'
                              : 'Application submitted successfully! The recruiter will review your profile.'}
                          </span>
                        </div>
                      ) : (
                        <form onSubmit={handleApply} className="space-y-3">
                          {formError && (
                            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium">
                              {formError}
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                                {isBn ? 'আপনার পূর্ণ নাম *' : 'Full Name *'}
                              </label>
                              <input
                                type="text"
                                required
                                value={applicantName}
                                onChange={(e) => setApplicantName(e.target.value)}
                                className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-hidden focus:border-[#1877F2]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                                {isBn ? 'ইমেইল এড্রেস *' : 'Email Address *'}
                              </label>
                              <input
                                type="email"
                                required
                                value={applicantEmail}
                                onChange={(e) => setApplicantEmail(e.target.value)}
                                className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-hidden focus:border-[#1877F2]"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                                {isBn ? 'ফোন নম্বর *' : 'Phone Number *'}
                              </label>
                              <input
                                type="text"
                                required
                                value={applicantPhone}
                                onChange={(e) => setApplicantPhone(e.target.value)}
                                className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-hidden focus:border-[#1877F2]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                                {isBn ? 'কভার নোট / কেন আপনি উপযুক্ত' : 'Cover Note / Summary'}
                              </label>
                              <input
                                type="text"
                                placeholder={isBn ? 'সংক্ষেপে লিখুন...' : 'Brief note to employer...'}
                                value={applicantNote}
                                onChange={(e) => setApplicantNote(e.target.value)}
                                className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-hidden focus:border-[#1877F2]"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setIsApplying(false)}
                              className="px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-300"
                            >
                              {isBn ? 'বাতিল' : 'Cancel'}
                            </button>
                            <button
                              type="submit"
                              className="px-4 py-1.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold shadow-md cursor-pointer flex items-center gap-1.5"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{isBn ? 'আবেদন পাঠান' : 'Submit Application'}</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Description Section */}
                  <div className="bg-[#242526] border border-slate-700/80 rounded-2xl p-5 space-y-3">
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-400" />
                      <span>{isBn ? 'কাজের বিবরণ ও দায়িত্ব' : 'About the Job & Role'}</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 whitespace-pre-line leading-relaxed">
                      {activeJob.description}
                    </p>
                  </div>

                  {/* Requirements Section */}
                  {activeJob.requirements && activeJob.requirements.length > 0 && (
                    <div className="bg-[#242526] border border-slate-700/80 rounded-2xl p-5 space-y-3">
                      <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>{isBn ? 'প্রয়োজনীয় যোগ্যতা ও শর্তাবলী' : 'Qualifications & Requirements'}</span>
                      </h3>
                      <ul className="space-y-2">
                        {activeJob.requirements.map((req, i) => (
                          <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#1877F2] mt-1.5 shrink-0" />
                            <span>{req}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-500">
                  <Briefcase className="w-12 h-12 mb-2 opacity-50" />
                  <p className="text-sm">{isBn ? 'একটি জব সিলেক্ট করুন' : 'Select a job to view full details'}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
