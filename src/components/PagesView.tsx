import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Flag,
  Plus,
  X,
  BadgeCheck,
  DollarSign,
  Sparkles,
  Search,
  Camera,
  Trash2,
  MapPin,
} from 'lucide-react';
import { Page, User } from '../types';
import { db, dbEventBus } from '../services/db';
import { MonetizationModal } from './MonetizationModal';
import { compressImageFile } from '../utils/imageUpload';

interface PagesViewProps {
  currentUser: User;
  onViewPage?: (pageId: string) => void;
}

export const PagesView: React.FC<PagesViewProps> = ({ currentUser, onViewPage }) => {
  const isBn = db.getLanguage() === 'bn';
  const [pages, setPages] = useState<Page[]>(db.getPages());
  const [filterTab, setFilterTab] = useState<'all' | 'yours' | 'following'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create Page Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Creator · Digital Business');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');
  const [location, setLocation] = useState(currentUser.location || '');
  const [avatarPreview, setAvatarPreview] = useState('');
  const [coverPreview, setCoverPreview] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  // Delete confirmation + Monetization Modal
  const [deleteConfirmPage, setDeleteConfirmPage] = useState<Page | null>(null);
  const [monetizeTargetPage, setMonetizeTargetPage] = useState<Page | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => {
      setPages(db.getPages());
    });
    return unsub;
  }, []);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3500);
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(
        file,
        target === 'avatar'
          ? { maxWidth: 400, maxHeight: 400, quality: 0.85 }
          : { maxWidth: 1200, maxHeight: 630, quality: 0.84 }
      );
      if (target === 'avatar') setAvatarPreview(compressed);
      else setCoverPreview(compressed);
    } catch {
      // ignore invalid file
    }
    e.target.value = '';
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const createdPage = db.createPage(
      name.trim(),
      category.trim() || 'Creator',
      description.trim(),
      website.trim() || undefined,
      location.trim() || undefined,
      avatarPreview || undefined,
      coverPreview || undefined
    );
    setPages(db.getPages());
    setShowCreateModal(false);
    setName('');
    setDescription('');
    setWebsite('');
    setLocation(currentUser.location || '');
    setAvatarPreview('');
    setCoverPreview('');
    setMonetizeTargetPage(createdPage);
  };

  const handleToggleFollow = (pageId: string) => {
    db.toggleLikePage(pageId);
    setPages(db.getPages());
  };

  const handleDeletePage = (page: Page) => {
    const ok = db.deletePage(page.id);
    setDeleteConfirmPage(null);
    if (ok) {
      setPages(db.getPages());
      triggerToast(isBn ? `"${page.name}" পেজটি মুছে ফেলা হয়েছে।` : `Deleted "${page.name}".`);
    }
  };

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pages.filter((p) => {
      if (filterTab === 'yours' && p.ownerId !== currentUser.id) return false;
      if (filterTab === 'following' && !db.isFollowingPage(p.id)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [pages, filterTab, searchQuery, currentUser.id]);

  return (
    <div className="max-w-4xl mx-auto w-full pb-20 select-none">
      {toastMsg && (
        <div className="mb-4 bg-emerald-600 text-white text-xs sm:text-sm font-bold py-3 px-4 rounded-2xl text-center animate-in fade-in flex items-center justify-center gap-2 shadow-lg">
          <Sparkles className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800 p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#050505] dark:text-white">
            {isBn ? 'পেজ ও ক্রিয়েটর' : 'Pages & Creators'}
          </h1>
          <p className="text-xs text-[#65676b] dark:text-slate-400">
            {isBn
              ? 'পেজ তৈরি করুন, অনুসরণ করুন এবং ভিডিও ও ইন-স্ট্রিম অ্যাডস থেকে আয় করুন।'
              : 'Create pages, connect with followers, and monetize content.'}
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2.5 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isBn ? 'নতুন পেজ তৈরি করুন' : 'Create New Page'}</span>
        </button>
      </div>

      {/* Filter Tabs & Search */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          {[
            { id: 'all', labelEn: `All Pages (${pages.length})`, labelBn: `সব পেজ (${pages.length})` },
            {
              id: 'yours',
              labelEn: `Your Pages (${pages.filter((p) => p.ownerId === currentUser.id).length})`,
              labelBn: `আপনার পেজ (${pages.filter((p) => p.ownerId === currentUser.id).length})`,
            },
            {
              id: 'following',
              labelEn: `Following (${pages.filter((p) => db.isFollowingPage(p.id)).length})`,
              labelBn: `ফলো করা (${pages.filter((p) => db.isFollowingPage(p.id)).length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                filterTab === tab.id
                  ? 'bg-[#1877F2] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[#050505] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {isBn ? tab.labelBn : tab.labelEn}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 sm:w-64">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isBn ? 'পেজ খুঁজুন...' : 'Search pages...'}
            className="w-full bg-transparent text-xs outline-hidden text-[#050505] dark:text-white"
          />
        </div>
      </div>

      {/* Pages Grid */}
      {filteredPages.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center">
          <Flag className="w-10 h-10 text-[#1877F2] mx-auto mb-3" />
          <h2 className="text-base font-bold text-[#050505] dark:text-white">
            {searchQuery.trim()
              ? isBn
                ? 'কোনো পেজ পাওয়া যায়নি'
                : 'No matching pages found'
              : isBn
              ? 'কোনো পেজ নেই'
              : 'No pages found here'}
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            {isBn
              ? 'আপনার ব্র্যান্ড, কমিউনিটি বা ক্রিয়েটর চ্যানেলের জন্য নতুন পেজ খুলুন।'
              : 'Create an official Page for your brand, community, or creator channel on Juktora.'}
          </p>
          {!searchQuery.trim() && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-4 px-4 py-2 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'প্রথম পেজ খুলুন' : 'Create Page'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPages.map((p) => {
            const isFollowing = db.isFollowingPage(p.id);
            const isOwner = p.ownerId === currentUser.id || currentUser.role === 'admin';
            return (
              <div
                key={p.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div
                    onClick={() => onViewPage?.(p.id)}
                    className="h-32 bg-slate-800 relative cursor-pointer group"
                  >
                    <img
                      src={p.coverUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    {p.isMonetized && (
                      <span className="absolute top-3 right-3 bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                        <BadgeCheck className="w-3.5 h-3.5" />
                        <span>MONETIZED PAGE</span>
                      </span>
                    )}
                  </div>
                  <div className="p-4 relative pt-10">
                    <img
                      src={p.avatarUrl}
                      alt={p.name}
                      onClick={() => onViewPage?.(p.id)}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-full object-cover ring-4 ring-white dark:ring-slate-900 absolute -top-8 left-4 shadow-md cursor-pointer"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <button
                          type="button"
                          onClick={() => onViewPage?.(p.id)}
                          className="font-black text-base text-[#050505] dark:text-white hover:underline cursor-pointer text-left truncate"
                        >
                          {p.name}
                        </button>
                        <BadgeCheck className="w-4 h-4 text-[#1877F2] shrink-0" />
                      </div>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmPage(p)}
                          title={isBn ? 'পেজ ডিলিট করুন' : 'Delete Page'}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#65676b] dark:text-slate-400">{p.category}</p>
                    <p className="text-xs text-[#050505] dark:text-slate-300 mt-2 leading-relaxed line-clamp-2">
                      {p.description}
                    </p>

                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <span>{p.followersCount.toLocaleString()} followers</span>
                        {p.location && (
                          <>
                            <span>·</span>
                            <span className="flex items-center gap-0.5 truncate max-w-[120px]">
                              <MapPin className="w-3 h-3 shrink-0" />
                              {p.location}
                            </span>
                          </>
                        )}
                      </div>
                      {p.isMonetized && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                          <DollarSign className="w-3.5 h-3.5" />
                          <span>${(p.earnings || 18900).toLocaleString()}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-[#f0f2f5] dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggleFollow(p.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        isFollowing
                          ? 'bg-blue-100 dark:bg-blue-950 text-[#1877F2]'
                          : 'bg-[#1877F2] text-white hover:bg-blue-600'
                      }`}
                    >
                      <span>{isFollowing ? (isBn ? 'ফলোয়িং' : 'Following') : isBn ? 'ফলো' : 'Follow'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onViewPage?.(p.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-xs font-bold text-[#050505] dark:text-white transition-colors cursor-pointer"
                    >
                      {isBn ? 'পেজ দেখুন' : 'View Page'}
                    </button>
                  </div>

                  <button
                    onClick={() => setMonetizeTargetPage(p)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                      p.isMonetized
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                        : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-xs'
                    }`}
                  >
                    <BadgeCheck className="w-3.5 h-3.5" />
                    <span>{p.isMonetized ? 'Monetized ✓' : 'Monetize'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Page Confirmation Modal */}
      {deleteConfirmPage && (
        <div className="fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-sm p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-[#050505] dark:text-white">
              {isBn ? `"${deleteConfirmPage.name}" ডিলিট করবেন?` : `Delete "${deleteConfirmPage.name}"?`}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? 'এই পেজটি স্থায়ীভাবে মুছে ফেলা হবে এবং পুনরুদ্ধার করা যাবে না।'
                : 'This page will be permanently removed.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmPage(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleDeletePage(deleteConfirmPage)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white cursor-pointer"
              >
                {isBn ? 'ডিলিট করুন' : 'Delete Page'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Page Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md p-5 border border-slate-200 dark:border-slate-800 space-y-3.5 shadow-2xl animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-black text-base text-[#050505] dark:text-white">
                {isBn ? 'নতুন পেজ তৈরি করুন' : 'Create a Page'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Cover & Avatar Uploads */}
            <div>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleImageUpload(e, 'cover')}
              />
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleImageUpload(e, 'avatar')}
              />
              <div className="relative h-28 rounded-2xl bg-[#f0f2f5] dark:bg-slate-800 overflow-hidden border border-dashed border-slate-300 dark:border-slate-700">
                {coverPreview ? (
                  <img src={coverPreview} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                    {isBn ? 'কভার ফটো প্রিভিউ' : 'Cover photo preview'}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isBn ? 'কভার' : 'Cover'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="absolute bottom-2 left-2 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="" className="w-4 h-4 rounded-full object-cover" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <span>{isBn ? 'লোগো' : 'Avatar'}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-slate-300">Page Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Dhaka Creator Studio"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#f0f2f5] dark:bg-slate-800 rounded-xl p-2.5 text-xs outline-hidden dark:text-white border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-slate-300">Category</label>
                <input
                  type="text"
                  placeholder="e.g. Digital Creator"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 rounded-xl p-2.5 text-xs outline-hidden dark:text-white border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-slate-300">Location</label>
                <input
                  type="text"
                  placeholder="e.g. Dhaka, BD"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 rounded-xl p-2.5 text-xs outline-hidden dark:text-white border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-slate-300">Website (optional)</label>
              <input
                type="url"
                placeholder="https://..."
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="w-full bg-[#f0f2f5] dark:bg-slate-800 rounded-xl p-2.5 text-xs outline-hidden dark:text-white border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-slate-300">Description</label>
              <textarea
                rows={3}
                placeholder="Tell people what your page or content is about..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-[#f0f2f5] dark:bg-slate-800 rounded-xl p-2.5 text-xs outline-hidden dark:text-white border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#1877F2] hover:bg-blue-600 shadow-md cursor-pointer"
              >
                Create Page
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Monetization Modal */}
      {monetizeTargetPage && (
        <MonetizationModal
          currentUser={currentUser}
          targetType="page"
          targetPage={monetizeTargetPage}
          isOpen={!!monetizeTargetPage}
          onClose={() => {
            setMonetizeTargetPage(null);
            setPages(db.getPages());
          }}
        />
      )}
    </div>
  );
};
