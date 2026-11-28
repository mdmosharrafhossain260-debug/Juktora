import React, { useState, useEffect } from 'react';
import {
  X,
  Newspaper,
  Search,
  ExternalLink,
  Plus,
  Globe,
  Clock,
  Eye,
  Bookmark,
  Share2,
  TrendingUp,
  Send,
  Building2,
  CheckCircle,
  Sparkles,
  ArrowLeft,
  Crown,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { NewsArticle, User } from '../types';
import { db } from '../services/db';

interface NewsSectionModalProps {
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
  onViewProfile?: (userId: string) => void;
  inline?: boolean;
}

const CATEGORIES: { id: NewsArticle['category'] | 'all'; labelEn: string; labelBn: string }[] = [
  { id: 'all', labelEn: 'Top Stories', labelBn: 'প্রধান খবর' },
  { id: 'national', labelEn: 'National', labelBn: 'জাতীয়' },
  { id: 'international', labelEn: 'World', labelBn: 'আন্তর্জাতিক' },
  { id: 'technology', labelEn: 'Technology', labelBn: 'প্রযুক্তি' },
  { id: 'sports', labelEn: 'Sports', labelBn: 'খেলাধুলা' },
  { id: 'business', labelEn: 'Business', labelBn: 'বাণিজ্য' },
  { id: 'entertainment', labelEn: 'Entertainment', labelBn: 'বিনোদন' },
];

export const NewsSectionModal: React.FC<NewsSectionModalProps> = ({
  currentUser,
  isOpen,
  onClose,
  onViewProfile,
  inline = false,
}) => {
  const isBn = db.getLanguage() === 'bn';
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<NewsArticle['category'] | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [readingArticle, setReadingArticle] = useState<NewsArticle | null>(null);

  // Membership & Submit-News Gating
  const [showMembershipGate, setShowMembershipGate] = useState(false);
  const [membershipPlan, setMembershipPlan] = useState<'monthly' | 'yearly'>('yearly');

  // Submit News Article State
  const [isSubmittingNews, setIsSubmittingNews] = useState(false);
  const [portalName, setPortalName] = useState('');
  const [portalUrl, setPortalUrl] = useState('');
  const [newsTitle, setNewsTitle] = useState('');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [newsCategory, setNewsCategory] = useState<NewsArticle['category']>('national');
  const [newsImageUrl, setNewsImageUrl] = useState('');
  const [newsSourceUrl, setNewsSourceUrl] = useState('');
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    refreshArticles();
  }, [isOpen]);

  const refreshArticles = () => {
    const list = db.getNewsArticles();
    setArticles(list);
  };

  if (!isOpen) return null;

  const filteredArticles = articles.filter((art) => {
    const matchesCategory = selectedCategory === 'all' || art.category === selectedCategory;
    const matchesQuery =
      !searchQuery.trim() ||
      art.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.portalName.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesQuery;
  });

  const handleSubmitNews = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!portalName.trim() || !newsTitle.trim() || !newsSummary.trim() || !newsSourceUrl.trim()) {
      setSubmitError(isBn ? 'সব আবশ্যক তথ্য পূরণ করুন।' : 'Please fill all required fields.');
      return;
    }

    const newArt = db.submitNewsArticle({
      portalName: portalName.trim(),
      portalUrl: portalUrl.trim() || undefined,
      title: newsTitle.trim(),
      summary: newsSummary.trim(),
      content: newsContent.trim() || newsSummary.trim(),
      category: newsCategory,
      imageUrl: newsImageUrl.trim() || undefined,
      sourceUrl: newsSourceUrl.trim(),
      authorId: currentUser.id,
    });

    setIsSubmittingNews(false);
    setPortalName('');
    setNewsTitle('');
    setNewsSummary('');
    setNewsContent('');
    setNewsImageUrl('');
    setNewsSourceUrl('');
    refreshArticles();
    setReadingArticle(newArt);
  };

  const formatNewsTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  };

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
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-cyan-500 flex items-center justify-center text-white shadow-md shrink-0">
              <Newspaper className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 truncate">
                <span>{isBn ? 'যুক্তরা নিউজ হাব' : 'Juktora News Hub'}</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold uppercase shrink-0">
                  {isBn ? 'সংবাদ পোর্টাল' : 'Verified Portal'}
                </span>
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {isBn
                  ? 'শীর্ষস্থানীয় নিউজপোর্টালের সর্বশেষ ব্রেকিং নিউজ ও কাস্টম সংবাদ প্রকাশ'
                  : 'Live verified headlines from trusted news portals and publishers'}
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
                setIsSubmittingNews(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'সংবাদ সাবমিট করুন' : 'Submit News'}</span>
            </button>
          </div>
        </header>

        {/* Membership Subscription Gate for News Publishers */}
        {showMembershipGate && (
          <div className="p-4 sm:p-6 bg-[#18191a] flex items-center justify-center border-b border-slate-700/80">
            <div className="max-w-xl w-full bg-[#242526] border border-amber-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-white shadow-lg">
                  <Crown className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-extrabold text-white">
                    {isBn ? 'নিউজ পাবলিশার মেম্বারশিপ প্রয়োজন' : 'News Publisher Membership Required'}
                  </h3>
                  <p className="text-xs text-amber-300 font-medium">
                    {isBn
                      ? 'যুক্তরা নিউজ হাবে সংবাদ প্রকাশের জন্য মাসিক অথবা বাৎসরিক মেম্বারশিপ নিন'
                      : 'Active monthly or yearly membership is required to publish and submit news articles.'}
                  </p>
                </div>
              </div>

              <div className="bg-[#18191a] p-4 rounded-2xl border border-slate-700/70 mb-5 space-y-2 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{isBn ? 'আপনার প্রোফাইল থেকে ভেরিফাইড সংবাদ প্রচার ও পাঠকদের ফলোয়ার বৃদ্ধি' : 'Articles published directly through your personal profile & gain followers'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{isBn ? 'ইউজার সোশ্যাল ফিডে আর্টিকেল রিকমেন্ডেশন ও গুগল এসইও ইনডেক্সিং' : 'Feed recommendations with instant Google Search indexing & Schema markup'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{isBn ? 'নিউজপোর্টাল লোগো ও অফিসিয়াল সোর্স লিংক যুক্ত করার সুবিধা' : 'Custom portal branding and direct source attribution'}</span>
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
                  <p className="text-[11px] text-slate-400 mt-1">{isBn ? 'ফ্লেক্সিবল মাসিক পাবলিশিং' : 'Flexible monthly news publishing'}</p>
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
                  <p className="text-[11px] text-slate-400 mt-1">{isBn ? '৩৬৫ দিন আনলিমিটেড সংবাদ প্রকাশ (বাৎসরিক ছাড়)' : 'Full 1-year unlimited access'}</p>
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
                    setIsSubmittingNews(true);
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

        {/* Categories Bar */}
        <div className="px-4 py-2 border-b border-slate-700/80 bg-[#1e2022] flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 shrink-0">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setReadingArticle(null);
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                {isBn ? cat.labelBn : cat.labelEn}
              </button>
            ))}
          </div>

          <div className="relative min-w-[160px] sm:min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder={isBn ? 'সংবাদ খুঁজুন...' : 'Search headlines...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#18191a] border border-slate-700 rounded-full pl-8 pr-3 py-1 text-xs text-white placeholder-slate-400 outline-hidden focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Content Area */}
        {isSubmittingNews ? (
          /* News Portal Submission Form */
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#18191a]">
            <div className="max-w-2xl mx-auto bg-[#242526] border border-slate-700/80 rounded-2xl p-5 sm:p-7 shadow-lg space-y-5">
              <div className="flex items-center justify-between border-b border-slate-700/60 pb-3">
                <div className="flex items-center gap-2">
                  <Newspaper className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-base font-bold text-white">
                    {isBn ? 'নিউজপোর্টাল সংবাদ সাবমিশন' : 'Publish / Submit News Article'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSubmittingNews(false)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium">
                  {submitError}
                </div>
              )}

              <form onSubmit={handleSubmitNews} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {isBn ? 'নিউজপোর্টাল / পত্রিকার নাম *' : 'Portal / Publication Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Prothom Alo / Daily Star / BBC"
                      value={portalName}
                      onChange={(e) => setPortalName(e.target.value)}
                      className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {isBn ? 'সংবাদের ক্যাটাগরি' : 'News Category'}
                    </label>
                    <select
                      value={newsCategory}
                      onChange={(e) => setNewsCategory(e.target.value as NewsArticle['category'])}
                      className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:border-emerald-500 outline-hidden cursor-pointer"
                    >
                      {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                        <option key={c.id} value={c.id}>
                          {isBn ? c.labelBn : c.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    {isBn ? 'সংবাদের মূল শিরোনাম (Headline) *' : 'News Headline *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. পদ্মা সেতু দিয়ে নতুন মেগা প্রকল্প চালু হচ্ছে"
                    value={newsTitle}
                    onChange={(e) => setNewsTitle(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    {isBn ? 'সংক্ষিপ্ত সারসংক্ষেপ (Summary) *' : 'Brief Summary *'}
                  </label>
                  <textarea
                    rows={2}
                    required
                    placeholder={isBn ? 'খবরের মূল পয়েন্ট ২-৩ লাইনে লিখুন...' : 'Key highlights of the news in 2-3 sentences...'}
                    value={newsSummary}
                    onChange={(e) => setNewsSummary(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-xl p-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    {isBn ? 'বিস্তারিত সংবাদ (Detailed Content)' : 'Full Article Body'}
                  </label>
                  <textarea
                    rows={5}
                    placeholder={isBn ? 'সম্পূর্ণ প্রতিবেদনের বিবরণ...' : 'Full reporting text and paragraphs...'}
                    value={newsContent}
                    onChange={(e) => setNewsContent(e.target.value)}
                    className="w-full bg-[#18191a] border border-slate-700 rounded-xl p-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 outline-hidden"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {isBn ? 'ছবি লিংক (Image URL)' : 'Cover Image URL'}
                    </label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={newsImageUrl}
                      onChange={(e) => setNewsImageUrl(e.target.value)}
                      className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {isBn ? 'মূল নিউজ সোর্স লিংক *' : 'Original Source URL *'}
                    </label>
                    <input
                      type="url"
                      required
                      placeholder="https://newsportal.com/story/..."
                      value={newsSourceUrl}
                      onChange={(e) => setNewsSourceUrl(e.target.value)}
                      className="w-full bg-[#18191a] border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 outline-hidden"
                    />
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-700/60">
                  <button
                    type="button"
                    onClick={() => setIsSubmittingNews(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs sm:text-sm font-bold text-white cursor-pointer shadow-md flex items-center gap-1.5"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isBn ? 'সংবাদ প্রকাশ করুন' : 'Publish Article'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : readingArticle ? (
          /* Single Article Reader View */
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#18191a]">
            <div className="max-w-3xl mx-auto bg-[#242526] border border-slate-700/80 rounded-2xl p-5 sm:p-8 space-y-5 shadow-lg">
              <button
                onClick={() => setReadingArticle(null)}
                className="text-xs text-emerald-400 hover:underline flex items-center gap-1 font-bold cursor-pointer"
              >
                ← {isBn ? 'সংবাদ তালিকায় ফিরে যান' : 'Back to News Stories'}
              </button>

              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold uppercase">
                    {readingArticle.category}
                  </span>
                  <span className="text-xs text-slate-400 font-bold">{readingArticle.portalName}</span>
                  <span className="text-slate-500">•</span>
                  <span className="text-xs text-slate-400">{formatNewsTime(readingArticle.publishedAt)}</span>
                </div>
                <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-white leading-tight">
                  {readingArticle.title}
                </h1>
              </div>

              {readingArticle.imageUrl && (
                <div className="rounded-xl overflow-hidden max-h-[380px] bg-black">
                  <img
                    src={readingArticle.imageUrl}
                    alt={readingArticle.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <p className="text-sm sm:text-base font-semibold text-slate-200 border-l-4 border-emerald-500 pl-4 py-1 italic bg-slate-800/40 rounded-r-xl">
                {readingArticle.summary}
              </p>

              <div className="text-sm sm:text-base text-slate-300 leading-relaxed whitespace-pre-line space-y-4 pt-2">
                {readingArticle.content}
              </div>

              <div className="pt-4 border-t border-slate-700/80 flex items-center justify-between flex-wrap gap-3">
                <a
                  href={readingArticle.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors shadow-sm"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>{isBn ? 'মূল পোর্টালে বিস্তারিত পড়ুন' : 'Read Full Story on Source Portal'}</span>
                </a>

                {readingArticle.authorId && (
                  <button
                    onClick={() => onViewProfile?.(readingArticle.authorId!)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    {isBn ? 'প্রকাশক প্রোফাইল দেখুন' : 'View Publisher Profile'}
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Google News Style Grid */
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#18191a]">
            {filteredArticles.length === 0 ? (
              <div className="text-center py-16 text-slate-400 space-y-2">
                <Newspaper className="w-10 h-10 mx-auto text-slate-500 opacity-60" />
                <p className="text-sm">{isBn ? 'কোনো সংবাদ পাওয়া যায়নি।' : 'No news articles found in this category.'}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredArticles.map((art, idx) => (
                  <div
                    key={art.id}
                    onClick={() => setReadingArticle(art)}
                    className="bg-[#242526] border border-slate-700/80 hover:border-emerald-500/50 rounded-2xl p-4 flex flex-col justify-between hover:shadow-xl transition-all cursor-pointer group"
                  >
                    <div className="space-y-2.5">
                      {art.imageUrl && (
                        <div className="w-full h-40 rounded-xl overflow-hidden bg-slate-800">
                          <img
                            src={art.imageUrl}
                            alt=""
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        </div>
                      )}

                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span className="font-bold text-emerald-400 truncate max-w-[120px]">
                          {art.portalName}
                        </span>
                        <span>•</span>
                        <span className="capitalize">{art.category}</span>
                      </div>

                      <h3 className="text-sm font-bold text-white group-hover:text-emerald-300 transition-colors line-clamp-2 leading-snug">
                        {art.title}
                      </h3>

                      <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                        {art.summary}
                      </p>
                    </div>

                    <div className="pt-3 mt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-500" />
                        <span>{formatNewsTime(art.publishedAt)}</span>
                      </span>
                      <span className="font-semibold text-emerald-400 group-hover:underline flex items-center gap-1">
                        <span>{isBn ? 'পড়ুন' : 'Read'}</span>
                        <span>→</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
