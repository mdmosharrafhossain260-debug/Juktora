import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Calendar,
  MapPin,
  Plus,
  Check,
  Star,
  X,
  Rocket,
  Sparkles,
  Camera,
  TrendingUp,
  Search,
  Share2,
  UserPlus,
  Pencil,
  Trash2,
  Link2,
} from 'lucide-react';
import { EventItem, User } from '../types';
import { db, dbEventBus } from '../services/db';
import { BoostModal } from './BoostModal';
import { compressImageFile } from '../utils/imageUpload';

interface EventsViewProps {
  currentUser: User;
  autoOpenCreate?: boolean;
  onConsumedAutoOpen?: () => void;
}

export const EventsView: React.FC<EventsViewProps> = ({
  currentUser,
  autoOpenCreate = false,
  onConsumedAutoOpen,
}) => {
  const isBn = db.getLanguage() === 'bn';
  const [events, setEvents] = useState<EventItem[]>(db.getEvents());
  const [filterTab, setFilterTab] = useState<'discover' | 'your_events' | 'going' | 'interested' | 'hosting'>('discover');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit modal state
  const [showCreateModal, setShowCreateModal] = useState(Boolean(autoOpenCreate));
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('2026-12-12');
  const [time, setTime] = useState('16:00');
  const [location, setLocation] = useState('Dhaka, Bangladesh');
  const [coverPreview, setCoverPreview] = useState<string>('');
  const coverFileRef = useRef<HTMLInputElement>(null);

  // Detail, Share, Invite, Delete, Boost Modals
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [shareTargetEvent, setShareTargetEvent] = useState<EventItem | null>(null);
  const [inviteTargetEvent, setInviteTargetEvent] = useState<EventItem | null>(null);
  const [deleteTargetEvent, setDeleteTargetEvent] = useState<EventItem | null>(null);
  const [boostTargetEvent, setBoostTargetEvent] = useState<EventItem | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const friends = useMemo(() => db.getFriends(currentUser.id), [currentUser.id, events]);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    if (autoOpenCreate) {
      setShowCreateModal(true);
      onConsumedAutoOpen?.();
    }
  }, [autoOpenCreate]);

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => {
      const updated = db.getEvents();
      setEvents(updated);
      setSelectedEvent((prev) => (prev ? updated.find((e) => e.id === prev.id) || null : null));
      setInviteTargetEvent((prev) => (prev ? updated.find((e) => e.id === prev.id) || null : null));
    });
    return unsub;
  }, []);

  const handleStatusChange = (eventId: string, status: 'going' | 'interested' | null) => {
    db.setEventStatus(eventId, status);
    setEvents(db.getEvents());
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1200,
        maxHeight: 630,
        quality: 0.84,
      });
      setCoverPreview(compressed);
    } catch {
      // ignore invalid file
    }
    e.target.value = '';
  };

  const openCreateModal = () => {
    setEditingEvent(null);
    setTitle('');
    setDescription('');
    setDate('2026-12-12');
    setTime('16:00');
    setLocation(currentUser.location || 'Dhaka, Bangladesh');
    setCoverPreview('');
    setShowCreateModal(true);
  };

  const openEditModal = (ev: EventItem) => {
    setEditingEvent(ev);
    setTitle(ev.title);
    setDescription(ev.description);
    setDate(/^\d{4}-\d{2}-\d{2}$/.test(ev.date) ? ev.date : '2026-12-12');
    setTime(/^\d{2}:\d{2}$/.test(ev.time) ? ev.time : '16:00');
    setLocation(ev.location);
    setCoverPreview(ev.coverUrl);
    setSelectedEvent(null);
    setShowCreateModal(true);
  };

  const handleCreateOrUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (editingEvent) {
      db.updateEvent(editingEvent.id, {
        title: title.trim(),
        description: description.trim(),
        date,
        time,
        location: location.trim() || 'Online',
        coverUrl: coverPreview || editingEvent.coverUrl,
      });
      triggerToast(isBn ? 'ইভেন্ট আপডেট হয়েছে।' : 'Event updated.');
    } else {
      db.createEvent(
        title.trim(),
        description.trim(),
        date,
        time,
        location.trim() || 'Online',
        undefined,
        coverPreview || undefined
      );
      triggerToast(isBn ? 'নতুন ইভেন্ট তৈরি হয়েছে।' : 'Event created.');
    }
    setEvents(db.getEvents());
    setShowCreateModal(false);
    setEditingEvent(null);
    setTitle('');
    setDescription('');
    setCoverPreview('');
  };

  const handleShareEventToFeed = (ev: EventItem) => {
    db.createPost({
      content: `📅 ${ev.title}\n🗓️ ${ev.date} · ${ev.time}\n📍 ${ev.location}\n\n${ev.description}`,
      mediaUrl: ev.coverUrl,
      mediaType: 'image',
      privacy: 'public',
    });
    setShareTargetEvent(null);
    triggerToast(isBn ? 'ইভেন্টটি আপনার ফিডে শেয়ার হয়েছে।' : 'Event shared to your News Feed.');
  };

  const handleCopyEventLink = async (ev: EventItem) => {
    const link = `${window.location.origin}/?event=${encodeURIComponent(ev.id)}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // ignore clipboard fallback
    }
    setShareTargetEvent(null);
    triggerToast(isBn ? 'ইভেন্ট লিংক কপি হয়েছে।' : 'Event link copied!');
  };

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (filterTab === 'going' && ev.userStatus !== 'going') return false;
      if (filterTab === 'interested' && ev.userStatus !== 'interested') return false;
      if (filterTab === 'hosting' && ev.organizerId !== currentUser.id) return false;
      if (
        filterTab === 'your_events' &&
        ev.organizerId !== currentUser.id &&
        ev.userStatus !== 'going' &&
        ev.userStatus !== 'interested'
      ) {
        return false;
      }
      if (q) {
        const hay = `${ev.title} ${ev.location} ${ev.description} ${ev.organizer || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, filterTab, searchQuery, currentUser.id]);

  return (
    <div className="max-w-4xl mx-auto w-full pb-20 select-none">
      {toastMsg && (
        <div className="mb-3 bg-emerald-600 text-white text-xs font-bold py-2.5 px-4 rounded-xl text-center flex items-center justify-center gap-2 shadow-md">
          <Check className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800 p-4 mb-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold text-[#050505] dark:text-white">
            {isBn ? 'ইভেন্টস (Events)' : 'Events'}
          </h1>
          <p className="text-xs text-[#65676b] dark:text-slate-400">
            {isBn
              ? 'আশেপাশের ও অনলাইন ইভেন্ট খুঁজুন, নতুন ইভেন্ট তৈরি করুন এবং বুস্ট করুন।'
              : 'Discover upcoming events, host community gatherings, and boost your events.'}
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-sm rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isBn ? 'নতুন ইভেন্ট তৈরি করুন' : 'Create New Event'}</span>
        </button>
      </div>

      {/* Filter Tabs & Search */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'discover', en: 'Discover', bn: 'আবিষ্কার করুন' },
            { id: 'your_events', en: 'Your Events', bn: 'আপনার ইভেন্টস' },
            { id: 'going', en: 'Going', bn: 'যাব' },
            { id: 'interested', en: 'Interested', bn: 'আগ্রহী' },
            { id: 'hosting', en: 'Hosting', bn: 'হোস্টিং' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                filterTab === tab.id
                  ? 'bg-[#1877F2] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[#050505] dark:text-slate-300'
              }`}
            >
              {isBn ? tab.bn : tab.en}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 sm:w-60">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isBn ? 'ইভেন্ট খুঁজুন...' : 'Search events...'}
            className="w-full bg-transparent text-xs outline-hidden text-[#050505] dark:text-white"
          />
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
          <Calendar className="w-11 h-11 text-[#1877F2] mx-auto" />
          <h3 className="text-base font-extrabold text-[#050505] dark:text-white">
            {isBn ? 'কোনো ইভেন্ট পাওয়া যায়নি' : 'No events found here'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {isBn
              ? 'প্রথম ইভেন্ট তৈরি করুন এবং বেশি মানুষের কাছে পৌঁছাতে ইভেন্ট বুস্ট অপশন ব্যবহার করুন।'
              : 'Create a community or business event and invite your friends.'}
          </p>
          <button
            onClick={openCreateModal}
            className="px-5 py-2 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isBn ? 'ইভেন্ট তৈরি করুন' : 'Create Event'}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEvents.map((ev) => {
            const isEventBoosted =
              Boolean(ev.isBoosted) &&
              ev.boostStatus !== 'paused' &&
              ev.boostStatus !== 'rejected';
            const isHost = ev.organizerId === currentUser.id || currentUser.role === 'admin';
            return (
              <div
                key={ev.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border overflow-hidden shadow-xs flex flex-col justify-between transition-all ${
                  isEventBoosted
                    ? 'border-amber-500/60 ring-1 ring-amber-500/25'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div onClick={() => setSelectedEvent(ev)} className="cursor-pointer">
                  <div className="h-44 bg-slate-800 relative">
                    <img
                      src={ev.coverUrl}
                      alt={ev.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {isEventBoosted && (
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[11px] font-extrabold shadow-md flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isBn ? 'স্পন্সরড • বুস্টেড' : 'Sponsored • Boosted'}</span>
                      </div>
                    )}
                    {isHost && (
                      <div className="absolute top-3 right-3 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(ev);
                          }}
                          className="p-1.5 rounded-lg bg-black/65 hover:bg-black/85 text-white cursor-pointer"
                          title="Edit Event"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTargetEvent(ev);
                          }}
                          className="p-1.5 rounded-lg bg-black/65 hover:bg-rose-600 text-white cursor-pointer"
                          title="Delete Event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wide">
                        {ev.date} · {ev.time}
                      </p>
                      {isEventBoosted && ev.boostReach ? (
                        <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" />
                          {ev.boostReach.toLocaleString()} reach
                        </span>
                      ) : null}
                    </div>
                    <h3 className="font-extrabold text-base text-[#050505] dark:text-white mt-0.5 hover:underline">
                      {ev.title}
                    </h3>
                    <p className="text-xs text-[#65676b] dark:text-slate-400 flex items-center gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{ev.location}</span>
                    </p>
                    <p className="text-xs text-[#050505] dark:text-slate-300 mt-2 line-clamp-2">
                      {ev.description}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-2">
                      {ev.goingCount} going · {ev.interestedCount} interested
                      {ev.organizer ? ` · Hosted by ${ev.organizer}` : ''}
                    </p>
                  </div>
                </div>

                <div className="p-3 bg-[#f0f2f5] dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5 flex-wrap">
                  <button
                    onClick={() =>
                      handleStatusChange(ev.id, ev.userStatus === 'going' ? null : 'going')
                    }
                    className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      ev.userStatus === 'going'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white hover:bg-slate-100'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isBn ? 'যাবো' : 'Going'}</span>
                  </button>

                  <button
                    onClick={() =>
                      handleStatusChange(
                        ev.id,
                        ev.userStatus === 'interested' ? null : 'interested'
                      )
                    }
                    className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      ev.userStatus === 'interested'
                        ? 'bg-amber-500 text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white hover:bg-slate-100'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>{isBn ? 'আগ্রহী' : 'Interested'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteTargetEvent(ev)}
                    title={isBn ? 'বন্ধুদের ইনভাইট করুন' : 'Invite Friends'}
                    className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setShareTargetEvent(ev)}
                    title={isBn ? 'শেয়ার করুন' : 'Share Event'}
                    className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setBoostTargetEvent(ev)}
                    className="py-1.5 px-2.5 rounded-lg text-xs font-extrabold bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 text-white flex items-center justify-center gap-1 shadow-2xs transition-all cursor-pointer shrink-0"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    <span>{isBn ? 'বুস্ট' : 'Boost'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-lg border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
            <div className="h-48 bg-slate-800 relative shrink-0">
              <img src={selectedEvent.coverUrl} alt="" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/70 text-white hover:bg-black/90 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 overflow-y-auto">
              <p className="text-xs font-bold text-rose-500 uppercase">
                {selectedEvent.date} · {selectedEvent.time}
              </p>
              <h2 className="text-xl font-black text-[#050505] dark:text-white">{selectedEvent.title}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>{selectedEvent.location}</span>
              </p>
              <p className="text-xs sm:text-sm text-[#050505] dark:text-slate-200 whitespace-pre-line">
                {selectedEvent.description || 'No additional description provided.'}
              </p>
              <p className="text-xs text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                {selectedEvent.goingCount} going · {selectedEvent.interestedCount} interested
                {selectedEvent.organizer ? ` · Hosted by ${selectedEvent.organizer}` : ''}
              </p>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInviteTargetEvent(selectedEvent)}
                  className="flex-1 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{isBn ? 'বন্ধুদের ইনভাইট' : 'Invite Friends'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShareTargetEvent(selectedEvent)}
                  className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-[#050505] dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{isBn ? 'শেয়ার' : 'Share'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Invite Friends Modal */}
      {inviteTargetEvent && (
        <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-[#050505] dark:text-white">
                Invite Friends to {inviteTargetEvent.title}
              </h3>
              <button
                type="button"
                onClick={() => setInviteTargetEvent(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto space-y-2">
              {friends.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  Add friends first to invite them to your event.
                </p>
              ) : (
                friends.map((f) => {
                  const alreadyInvited = (inviteTargetEvent.invitedUserIds || []).includes(f.id);
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img src={f.avatar} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                        <span className="text-xs font-bold text-[#050505] dark:text-white truncate">{f.name}</span>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyInvited}
                        onClick={() => {
                          db.inviteToEvent(inviteTargetEvent.id, f.id);
                          triggerToast(`Invited ${f.name}!`);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          alreadyInvited
                            ? 'bg-emerald-500/20 text-emerald-400 cursor-default'
                            : 'bg-[#1877F2] hover:bg-blue-600 text-white'
                        }`}
                      >
                        {alreadyInvited ? 'Invited ✓' : 'Invite'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Share Event Modal */}
      {shareTargetEvent && (
        <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-sm p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-sm text-[#050505] dark:text-white">Share Event</h3>
              <button
                type="button"
                onClick={() => setShareTargetEvent(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => handleShareEventToFeed(shareTargetEvent)}
              className="w-full py-2.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>Share to News Feed</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyEventLink(shareTargetEvent)}
              className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-[#050505] dark:text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              <span>Copy Event Link</span>
            </button>
          </div>
        </div>
      )}

      {/* Delete Event Confirmation Modal */}
      {deleteTargetEvent && (
        <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-sm p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-[#050505] dark:text-white">
              Delete &quot;{deleteTargetEvent.title}&quot;?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              This event will be permanently removed for all invitees.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetEvent(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  db.deleteEvent(deleteTargetEvent.id);
                  setDeleteTargetEvent(null);
                  triggerToast('Event deleted.');
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Event Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3">
          <form
            onSubmit={handleCreateOrUpdate}
            className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md p-5 border border-slate-200 dark:border-slate-800 space-y-3.5 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-[#050505] dark:text-white">
                {editingEvent
                  ? isBn
                    ? 'ইভেন্ট এডিট করুন'
                    : 'Edit Event'
                  : isBn
                  ? 'নতুন ইভেন্ট তৈরি করুন'
                  : 'Create an Event'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingEvent(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Event Cover Photo Upload */}
            <div>
              <input
                ref={coverFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleCoverUpload}
              />
              {coverPreview ? (
                <div className="relative h-36 rounded-xl overflow-hidden border border-slate-700">
                  <img src={coverPreview} alt="Event cover" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => coverFileRef.current?.click()}
                    className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{isBn ? 'কভার পরিবর্তন' : 'Change Cover'}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => coverFileRef.current?.click()}
                  className="w-full py-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-[#f0f2f5] dark:bg-slate-800/70 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center justify-center gap-2 hover:border-[#1877F2] cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-[#1877F2]" />
                  <span>{isBn ? 'ইভেন্ট কভার ফটো আপলোড করুন' : 'Upload Event Cover Photo'}</span>
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Event Title
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Bangladesh Tech Conference"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-[#f0f2f5] dark:bg-slate-800 rounded-lg p-2.5 text-xs outline-hidden dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Date
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 rounded-lg p-2.5 text-xs outline-hidden dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Time
                </label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 rounded-lg p-2.5 text-xs outline-hidden dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full bg-[#f0f2f5] dark:bg-slate-800 rounded-lg p-2.5 text-xs outline-hidden dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-[#f0f2f5] dark:bg-slate-800 rounded-lg p-2.5 text-xs outline-hidden dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingEvent(null);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 dark:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-[#1877F2] hover:bg-blue-600 cursor-pointer"
              >
                {editingEvent ? 'Save Changes' : 'Create Event'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Boost Event Modal */}
      {boostTargetEvent && (
        <BoostModal
          type="event"
          targetId={boostTargetEvent.id}
          title={boostTargetEvent.title}
          isOpen={true}
          onClose={() => {
            setBoostTargetEvent(null);
            setEvents(db.getEvents());
          }}
        />
      )}
    </div>
  );
};
