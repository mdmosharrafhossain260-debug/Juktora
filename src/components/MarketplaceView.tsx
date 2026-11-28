import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Search,
  MessageCircle,
  Plus,
  X,
  ShoppingBag,
  Trash2,
  Bookmark,
  CheckCircle2,
  Camera,
  Pencil,
  Tag,
} from 'lucide-react';
import { MarketplaceItem, User } from '../types';
import { db, dbEventBus } from '../services/db';
import { compressImageFile } from '../utils/imageUpload';

interface MarketplaceViewProps {
  currentUser: User;
  onOpenChat: (userId: string) => void;
}

const CATEGORIES: Array<NonNullable<MarketplaceItem['category']>> = [
  'Electronics',
  'Vehicles',
  'Property',
  'Apparel',
  'Home & Furniture',
  'Other',
];

const CONDITIONS: Array<NonNullable<MarketplaceItem['condition']>> = [
  'New',
  'Like New',
  'Good',
  'Fair',
];

const parsePriceNumber = (priceStr: string): number => {
  const cleaned = priceStr.replace(/[^0-9.]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
};

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({ currentUser, onOpenChat }) => {
  const isBn = db.getLanguage() === 'bn';
  const [items, setItems] = useState<MarketplaceItem[]>(() => db.getMarketplaceItems());
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'saved' | NonNullable<MarketplaceItem['category']>>('all');
  const [selectedCondition, setSelectedCondition] = useState<'all' | NonNullable<MarketplaceItem['condition']>>('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  // Detail & Create/Edit Modals
  const [selectedItem, setSelectedItem] = useState<MarketplaceItem | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingItem, setEditingItem] = useState<MarketplaceItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formLocation, setFormLocation] = useState(currentUser.location || '');
  const [formCategory, setFormCategory] = useState<NonNullable<MarketplaceItem['category']>>('Electronics');
  const [formCondition, setFormCondition] = useState<NonNullable<MarketplaceItem['condition']>>('New');
  const [formDescription, setFormDescription] = useState('');
  const [formImage, setFormImage] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => {
      const latest = db.getMarketplaceItems();
      setItems(latest);
      setSelectedItem((prev) => (prev ? latest.find((x) => x.id === prev.id) || null : null));
    });
    return unsub;
  }, []);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3000);
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setFormTitle('');
    setFormPrice('');
    setFormLocation(currentUser.location || '');
    setFormCategory('Electronics');
    setFormCondition('New');
    setFormDescription('');
    setFormImage('');
    setShowFormModal(true);
  };

  const openEditModal = (item: MarketplaceItem) => {
    setEditingItem(item);
    setFormTitle(item.title);
    setFormPrice(item.price.replace(/^\$\s*/, ''));
    setFormLocation(item.location);
    setFormCategory(item.category || 'Other');
    setFormCondition(item.condition || 'New');
    setFormDescription(item.description || '');
    setFormImage(item.image || '');
    setSelectedItem(null);
    setShowFormModal(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1000,
        maxHeight: 1000,
        quality: 0.84,
      });
      setFormImage(compressed);
    } catch {
      // ignore invalid file
    }
    e.target.value = '';
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formPrice.trim()) return;
    const rawPrice = formPrice.trim().replace(/^\$\s*/, '');
    const formattedPrice = `$ ${rawPrice}`;

    if (editingItem) {
      db.updateMarketplaceItem(editingItem.id, {
        title: formTitle.trim(),
        price: formattedPrice,
        location: formLocation.trim() || currentUser.location || 'Online',
        category: formCategory,
        condition: formCondition,
        description: formDescription.trim(),
        image: formImage.trim() || editingItem.image,
      });
      triggerToast(isBn ? 'লিস্টিং আপডেট হয়েছে।' : 'Listing updated.');
    } else {
      db.createMarketplaceItem({
        title: formTitle.trim(),
        price: formattedPrice,
        location: formLocation.trim() || currentUser.location || 'Online',
        category: formCategory,
        condition: formCondition,
        description: formDescription.trim(),
        image: formImage.trim() || undefined,
      });
      triggerToast(isBn ? 'পণ্যটি মার্কেটপ্লেসে যুক্ত হয়েছে।' : 'Listing published to Marketplace!');
    }

    setShowFormModal(false);
    setEditingItem(null);
  };

  const handleMessageSeller = (item: MarketplaceItem) => {
    if (item.sellerId === currentUser.id) return;
    db.sendMessage(
      currentUser.id,
      item.sellerId,
      `Hi, is "${item.title}" (${item.price}) still available?`
    );
    setSelectedItem(null);
    onOpenChat(item.sellerId);
  };

  const filtered = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const min = minPrice.trim() ? parseFloat(minPrice) : null;
    const max = maxPrice.trim() ? parseFloat(maxPrice) : null;

    return items.filter((item) => {
      if (selectedCategory === 'saved') {
        if (!(item.savedByUserIds || []).includes(currentUser.id)) return false;
      } else if (selectedCategory !== 'all') {
        if ((item.category || 'Other') !== selectedCategory) return false;
      }
      if (selectedCondition !== 'all' && (item.condition || 'New') !== selectedCondition) {
        return false;
      }
      const pVal = parsePriceNumber(item.price);
      if (min !== null && Number.isFinite(min) && pVal < min) return false;
      if (max !== null && Number.isFinite(max) && pVal > max) return false;
      if (q) {
        const hay = `${item.title} ${item.location} ${item.description || ''} ${item.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filterQuery, selectedCategory, selectedCondition, minPrice, maxPrice, currentUser.id]);

  return (
    <div className="max-w-5xl mx-auto w-full pb-16 select-none">
      {toastMsg && (
        <div className="mb-3 bg-emerald-600 text-white text-xs font-bold py-2.5 px-4 rounded-xl text-center flex items-center justify-center gap-2 shadow-md">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800 p-4 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#050505] dark:text-white">
            {isBn ? 'মার্কেটপ্লেস' : 'Marketplace'}
          </h1>
          <p className="text-xs text-[#65676b] dark:text-slate-400">
            {isBn
              ? 'যুক্তরা সদস্যদের সাথে সরাসরি পণ্য কেনাবেচা করুন।'
              : 'Buy and sell items directly with verified Juktora members.'}
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="px-4 py-2.5 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isBn ? 'নতুন বিজ্ঞাপন দিন' : 'Create new listing'}</span>
        </button>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mb-3 pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[#1877F2] text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[#050505] dark:text-slate-300'
          }`}
        >
          {isBn ? 'সব পণ্য' : 'All Categories'}
        </button>
        <button
          type="button"
          onClick={() => setSelectedCategory('saved')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1 cursor-pointer ${
            selectedCategory === 'saved'
              ? 'bg-[#1877F2] text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[#050505] dark:text-slate-300'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>{isBn ? 'সংরক্ষিত' : 'Saved'}</span>
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
              selectedCategory === cat
                ? 'bg-[#1877F2] text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[#050505] dark:text-slate-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Search & Price/Condition Filters */}
      <div className="mb-4 grid grid-cols-1 md:grid-cols-12 gap-2">
        <div className="md:col-span-5 flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2">
          <Search className="w-4 h-4 text-[#65676b] dark:text-slate-400" />
          <input
            type="text"
            placeholder={isBn ? 'মার্কেটপ্লেসে খুঁজুন...' : 'Search Marketplace listings...'}
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            className="w-full bg-transparent border-none outline-hidden text-xs sm:text-sm text-[#050505] dark:text-white placeholder-[#65676b]"
          />
        </div>
        <select
          value={selectedCondition}
          onChange={(e) => setSelectedCondition(e.target.value as any)}
          className="md:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-[#050505] dark:text-white outline-hidden"
        >
          <option value="all">{isBn ? 'সব কন্ডিশন' : 'Any Condition'}</option>
          {CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          type="number"
          min="0"
          placeholder={isBn ? 'সর্বনিম্ন মূল্য' : 'Min price ($)'}
          value={minPrice}
          onChange={(e) => setMinPrice(e.target.value)}
          className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-[#050505] dark:text-white outline-hidden"
        />
        <input
          type="number"
          min="0"
          placeholder={isBn ? 'সর্বোচ্চ মূল্য' : 'Max price ($)'}
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-[#050505] dark:text-white outline-hidden"
        />
      </div>

      {/* Grid of Listings or Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#1877F2]/10 text-[#1877F2] flex items-center justify-center mx-auto mb-3">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#050505] dark:text-white">
            {filterQuery.trim() || selectedCategory !== 'all' || selectedCondition !== 'all'
              ? isBn
                ? 'কোনো পণ্য পাওয়া যায়নি'
                : 'No matching listings found'
              : isBn
              ? 'এখনো কোনো পণ্য পোস্ট করা হয়নি'
              : 'No items listed yet'}
          </h2>
          <p className="text-xs text-[#65676b] dark:text-slate-400 mt-1 max-w-sm mx-auto">
            {filterQuery.trim() || selectedCategory !== 'all'
              ? isBn
                ? 'ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।'
                : 'Try adjusting your search or filter criteria.'
              : isBn
              ? 'প্রথম পণ্যটি মার্কেটপ্লেসে যুক্ত করুন।'
              : 'Be the first member to publish an item for sale in the Juktora Marketplace.'}
          </p>
          {items.length === 0 && (
            <button
              onClick={openCreateModal}
              className="mt-4 px-4 py-2 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'প্রথম বিজ্ঞাপন দিন' : 'Publish First Listing'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filtered.map((item) => {
            const isOwner = item.sellerId === currentUser.id || currentUser.role === 'admin';
            const isSaved = (item.savedByUserIds || []).includes(currentUser.id);
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between group hover:shadow-md transition-shadow"
              >
                <div onClick={() => setSelectedItem(item)} className="cursor-pointer">
                  <div className="h-44 bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
                    <img
                      src={item.image}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${
                        item.isSold ? 'opacity-50 grayscale' : ''
                      }`}
                    />
                    {item.isSold && (
                      <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-black uppercase">
                        SOLD
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        db.toggleSaveMarketplaceItem(item.id);
                      }}
                      className={`absolute top-2 right-2 p-1.5 rounded-full backdrop-blur-xs cursor-pointer ${
                        isSaved
                          ? 'bg-[#1877F2] text-white'
                          : 'bg-black/55 text-white hover:bg-black/80'
                      }`}
                      title={isSaved ? 'Saved' : 'Save listing'}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <div className="p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-black text-base text-[#050505] dark:text-white">{item.price}</p>
                      {item.condition && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                          {item.condition}
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold text-xs text-[#050505] dark:text-slate-200 line-clamp-2 mt-0.5">
                      {item.title}
                    </h3>
                    <p className="text-[11px] text-[#65676b] dark:text-slate-400 flex items-center gap-1 mt-1">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {item.location} · {item.sellerName}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="p-2.5 pt-0 flex items-center gap-1.5">
                  {isOwner ? (
                    <>
                      <button
                        onClick={() => openEditModal(item)}
                        className="flex-1 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{isBn ? 'এডিট' : 'Edit'}</span>
                      </button>
                      <button
                        onClick={() => {
                          db.toggleMarkSoldMarketplaceItem(item.id);
                        }}
                        className={`flex-1 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                          item.isSold
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-amber-500/15 text-amber-500 hover:bg-amber-500/25'
                        }`}
                      >
                        {item.isSold ? 'Relist' : 'Mark Sold'}
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={item.isSold}
                      onClick={() => handleMessageSeller(item)}
                      className="w-full py-2 bg-[#1877F2]/10 dark:bg-[#1877F2]/20 hover:bg-[#1877F2]/30 disabled:opacity-50 text-[#1877F2] dark:text-blue-400 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{item.isSold ? 'Sold Out' : isBn ? 'বিক্রেতাকে মেসেজ দিন' : 'Message Seller'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Listing Detail Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-5 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2 max-h-[90vh]">
            <div className="bg-black flex items-center justify-center relative min-h-[240px]">
              <img
                src={selectedItem.image}
                alt={selectedItem.title}
                referrerPolicy="no-referrer"
                className="w-full h-full max-h-[420px] object-contain"
              />
              {selectedItem.isSold && (
                <span className="absolute top-3 left-3 px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-black">
                  SOLD
                </span>
              )}
            </div>

            <div className="p-5 flex flex-col justify-between overflow-y-auto space-y-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-2xl font-black text-[#050505] dark:text-white">{selectedItem.price}</p>
                    <h2 className="font-bold text-base text-[#050505] dark:text-slate-100 mt-0.5">
                      {selectedItem.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {selectedItem.category && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold flex items-center gap-1">
                      <Tag className="w-3 h-3" /> {selectedItem.category}
                    </span>
                  )}
                  {selectedItem.condition && (
                    <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-400 font-semibold">
                      {selectedItem.condition}
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{selectedItem.location}</span>
                </p>

                {selectedItem.description && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-slate-400 uppercase mb-1">Details</p>
                    <p className="text-xs sm:text-sm text-[#050505] dark:text-slate-200 whitespace-pre-line">
                      {selectedItem.description}
                    </p>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  Seller: <strong className="text-[#050505] dark:text-white">{selectedItem.sellerName}</strong>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                {selectedItem.sellerId === currentUser.id || currentUser.role === 'admin' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedItem)}
                      className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-[#050505] dark:text-white cursor-pointer"
                    >
                      Edit Listing
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        db.deleteMarketplaceItem(selectedItem.id);
                        setSelectedItem(null);
                        triggerToast('Listing removed.');
                      }}
                      className="py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white cursor-pointer flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={selectedItem.isSold}
                    onClick={() => handleMessageSeller(selectedItem)}
                    className="w-full py-2.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{selectedItem.isSold ? 'Item Sold' : 'Send message to seller'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Listing Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <form
            onSubmit={handleSubmitForm}
            className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3.5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-black text-base text-[#050505] dark:text-white">
                {editingItem ? 'Edit Listing' : 'Create Item Listing'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Device photo upload */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleImageUpload(e)}
              />
              {formImage ? (
                <div className="relative h-36 rounded-2xl overflow-hidden bg-slate-800">
                  <img src={formImage} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/75 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" /> Change Photo
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-[#f0f2f5] dark:bg-slate-800/70 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center justify-center gap-2 hover:border-[#1877F2] cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-[#1877F2]" />
                  <span>Upload Product Photo</span>
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Title</label>
              <input
                type="text"
                required
                placeholder="What are you selling?"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Price ($)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 250"
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Location</label>
                <input
                  type="text"
                  placeholder="e.g. Dhaka, BD"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Category</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as any)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Condition</label>
                <select
                  value={formCondition}
                  onChange={(e) => setFormCondition(e.target.value as any)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                >
                  {CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Description</label>
              <textarea
                rows={3}
                placeholder="Condition details, warranty, delivery options..."
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                {editingItem ? 'Save Changes' : 'Publish Listing'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
