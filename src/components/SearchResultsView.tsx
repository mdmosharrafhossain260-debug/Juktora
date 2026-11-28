import React, { useState, useEffect } from 'react';
import {
  Search,
  Users,
  FileText,
  Flag,
  Compass,
  UserCheck,
  Check,
  ArrowLeft,
  Globe,
  Lock,
  Phone,
  Video,
  Image as ImageIcon,
  Store,
  Calendar,
  MapPin,
  Star,
  X,
  Play,
} from 'lucide-react';
import { User, Post, Group, Page, SearchCategory, EventItem } from '../types';
import { db, dbEventBus } from '../services/db';
import { PostCard } from './PostCard';
import { VerifiedBadge } from './VerifiedBadge';
import { MessengerBoltIcon } from './FacebookIcons';

interface SearchResultsViewProps {
  initialQuery: string;
  initialCategory?: SearchCategory;
  currentUser: User;
  allUsers: User[];
  allGroups: Group[];
  onViewProfile: (userId: string) => void;
  onViewPage: (pageId: string) => void;
  onViewGroup: (groupId: string) => void;
  onOpenChat: (userId: string) => void;
  onStartCall?: (user: User, isVideo: boolean) => void;
  onBack: () => void;
}

export const SearchResultsView: React.FC<SearchResultsViewProps> = ({
  initialQuery,
  initialCategory = 'all',
  currentUser,
  allUsers,
  allGroups,
  onViewProfile,
  onViewPage,
  onViewGroup,
  onOpenChat,
  onStartCall,
  onBack,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<SearchCategory>(initialCategory);
  const [lightboxPhoto, setLightboxPhoto] = useState<Post | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    setQuery(initialQuery);
    void db.syncFromServer();
  }, [initialQuery]);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => setTick((n) => n + 1));
    void db.syncUsersNow();
    void db.syncFromServer();
    return () => unsub();
  }, []);

  useEffect(() => {
    if (query.trim()) {
      void db.syncUsersNow();
      void db.syncFromServer();
    }
  }, [query]);

  const results = db.globalSearch(query);
  const totalCount =
    results.posts.length +
    results.people.length +
    results.photos.length +
    results.videos.length +
    results.marketplace.length +
    results.pages.length +
    results.groups.length +
    results.events.length;

  const filterTabs: { id: SearchCategory; label: string; count: number; icon: React.ReactNode }[] = [
    { id: 'all', label: 'All', count: totalCount, icon: <Search className="w-4 h-4" /> },
    { id: 'posts', label: 'Posts', count: results.posts.length, icon: <FileText className="w-4 h-4" /> },
    { id: 'people', label: 'People', count: results.people.length, icon: <Users className="w-4 h-4" /> },
    { id: 'photos', label: 'Photos', count: results.photos.length, icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'videos', label: 'Videos', count: results.videos.length, icon: <Video className="w-4 h-4" /> },
    {
      id: 'marketplace',
      label: 'Marketplace',
      count: results.marketplace.length,
      icon: <Store className="w-4 h-4" />,
    },
    { id: 'pages', label: 'Pages', count: results.pages.length, icon: <Flag className="w-4 h-4" /> },
    { id: 'groups', label: 'Groups', count: results.groups.length, icon: <Compass className="w-4 h-4" /> },
    { id: 'events', label: 'Events', count: results.events.length, icon: <Calendar className="w-4 h-4" /> },
  ];

  const activeCategoryHasNothing =
    (category === 'posts' && results.posts.length === 0) ||
    (category === 'photos' && results.photos.length === 0) ||
    (category === 'videos' && results.videos.length === 0) ||
    (category === 'marketplace' && results.marketplace.length === 0) ||
    (category === 'pages' && results.pages.length === 0) ||
    (category === 'groups' && results.groups.length === 0) ||
    (category === 'events' && results.events.length === 0);

  const showPeople =
    (category === 'all' ||
      category === 'people' ||
      query.trim().startsWith('@') ||
      activeCategoryHasNothing) &&
    results.people.length > 0;
  const showPages = (category === 'all' || category === 'pages') && results.pages.length > 0;
  const showGroups = (category === 'all' || category === 'groups') && results.groups.length > 0;
  const showPhotos = (category === 'all' || category === 'photos') && results.photos.length > 0;
  const showVideos = (category === 'all' || category === 'videos') && results.videos.length > 0;
  const showMarketplace =
    (category === 'all' || category === 'marketplace') && results.marketplace.length > 0;
  const showEvents = (category === 'all' || category === 'events') && results.events.length > 0;
  const showPosts = (category === 'all' || category === 'posts') && results.posts.length > 0;

  return (
    <div className="max-w-5xl mx-auto w-full pb-20 select-none">
      {/* Top Facebook Search & Filter Header Card */}
      <div className="bg-white dark:bg-[#242526] rounded-2xl border border-[#CED0D4] dark:border-[#3E4042]/80 p-3.5 sm:p-4 mb-4 shadow-xs">
        <div className="flex items-center gap-2.5 mb-3">
          <button
            onClick={onBack}
            className="w-9 h-9 rounded-full bg-[#F0F2F5] dark:bg-[#3A3B3C] hover:bg-[#E4E6EB] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex-1 flex items-center gap-2.5 bg-[#F0F2F5] dark:bg-[#3A3B3C] rounded-full px-4 h-10">
            <Search className="w-4 h-4 text-[#65676B] dark:text-[#B0B3B8] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people, posts, photos, videos, Marketplace, pages, groups, or events..."
              className="w-full bg-transparent border-none outline-hidden text-[15px] text-[#050505] dark:text-[#E4E6EB] placeholder-[#65676B] dark:placeholder-[#B0B3B8]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="w-5 h-5 rounded-full bg-[#D8DADF] dark:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Facebook Horizontal Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          {filterTabs.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setCategory(tab.id)}
                className={`px-3.5 py-2 rounded-full text-[13px] sm:text-[14px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1877F2] text-white'
                    : 'bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] hover:bg-[#D8DADF] dark:hover:bg-[#4E4F50]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className={`text-xs ${active ? 'text-blue-100' : 'text-[#65676B] dark:text-[#B0B3B8]'}`}>
                    ({tab.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty Query or Zero Results */}
      {!query.trim() ? (
        <div className="bg-white dark:bg-[#242526] rounded-2xl border border-[#CED0D4] dark:border-[#3E4042]/80 p-10 text-center">
          <Search className="w-10 h-10 text-[#65676B] dark:text-[#B0B3B8] mx-auto mb-3" />
          <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
            Search across Juktora
          </h2>
          <p className="text-xs sm:text-sm text-[#65676B] dark:text-[#B0B3B8] mt-1">
            Search people, posts, photos, videos, Marketplace items, pages, groups, and events in one place.
          </p>
        </div>
      ) : totalCount === 0 ? (
        <div className="bg-white dark:bg-[#242526] rounded-2xl border border-[#CED0D4] dark:border-[#3E4042]/80 p-10 text-center">
          <Search className="w-10 h-10 text-[#65676B] dark:text-[#B0B3B8] mx-auto mb-3" />
          <h2 className="text-base font-bold text-[#050505] dark:text-[#E4E6EB]">
            We didn&apos;t find any results for &quot;{query}&quot;
          </h2>
          <p className="text-xs sm:text-sm text-[#65676B] dark:text-[#B0B3B8] mt-1">
            Make sure everything is spelled correctly or try different keywords.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. PEOPLE RESULTS */}
          {showPeople && (
            <section className="bg-white dark:bg-[#242526] rounded-2xl border border-[#CED0D4] dark:border-[#3E4042]/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-[#050505] dark:text-[#E4E6EB]">
                  People
                </h2>
                {category === 'all' && results.people.length > 6 && (
                  <button
                    onClick={() => setCategory('people')}
                    className="text-[14px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#E4E6EB] dark:divide-[#3E4042]/70">
                {(category === 'all' && !query.trim().startsWith('@')
                  ? results.people.slice(0, 6)
                  : results.people
                ).map((person) => {
                  const isMe = person.id === currentUser.id;
                  const isFriend = currentUser.friendIds.includes(person.id);
                  const isOutgoing = currentUser.pendingOutgoingRequestIds.includes(person.id);
                  const followersTotal = new Set([
                    ...(person.followerIds || []),
                    ...person.friendIds,
                  ]).size;

                  return (
                    <div
                      key={person.id}
                      className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <button
                        onClick={() => onViewProfile(person.id)}
                        className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                      >
                        <img
                          src={person.avatar}
                          alt={person.name}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-full object-cover shrink-0 ring-1 ring-slate-700/40"
                        />
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-[#050505] dark:text-[#E4E6EB] group-hover:underline flex items-center gap-1.5 truncate">
                            <span className="truncate">{person.name}</span>
                            {person.nickname && (
                              <span className="text-xs font-normal text-[#65676B] dark:text-[#B0B3B8] shrink-0">
                                ({person.nickname})
                              </span>
                            )}
                            {person.isVerified && (
                              <VerifiedBadge type={person.verifiedBadgeType || 'blue'} size="sm" />
                            )}
                          </p>
                          <p className="text-[13px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                            {isFriend
                              ? 'Friend'
                              : person.workplace
                              ? `Works at ${person.workplace}`
                              : person.location
                              ? `Lives in ${person.location}`
                              : 'Member on Juktora'}
                            {' · '}
                            {followersTotal} {followersTotal === 1 ? 'follower' : 'followers'}
                          </p>
                        </div>
                      </button>

                      {isMe ? (
                        <button
                          onClick={() => onViewProfile(person.id)}
                          className="px-3.5 py-2 bg-[#E7F3FF] dark:bg-[#263951] text-[#1877F2] dark:text-[#4599FF] text-[13px] font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
                        >
                          View Profile
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isFriend ? (
                            <button
                              onClick={() => onOpenChat(person.id)}
                              className="px-3.5 py-2 bg-[#E7F3FF] dark:bg-[#263951] hover:opacity-90 text-[#1877F2] dark:text-[#4599FF] text-[13px] font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <MessengerBoltIcon className="w-3.5 h-3.5" />
                              <span>Message</span>
                            </button>
                          ) : isOutgoing ? (
                            <button
                              onClick={() => db.cancelFriendRequest(person.id)}
                              className="px-3.5 py-2 bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB] text-[13px] font-semibold rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Requested</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => db.sendFriendRequest(person.id)}
                              className="px-3.5 py-2 bg-[#E7F3FF] dark:bg-[#263951] hover:bg-[#DBE7F2] dark:hover:bg-[#2f4765] text-[#1877F2] dark:text-[#4599FF] text-[13px] font-semibold rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <span>Add Friend</span>
                            </button>
                          )}

                          {!isFriend && (
                            <button
                              onClick={() => onOpenChat(person.id)}
                              className="px-3 py-2 bg-[#E4E6EB] dark:bg-[#3A3B3C] hover:bg-[#D8DADF] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] text-[13px] font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <MessengerBoltIcon className="w-3.5 h-3.5 text-[#0084FF]" />
                              <span>Message</span>
                            </button>
                          )}

                          {onStartCall && (
                            <>
                              <button
                                onClick={() => onStartCall(person, false)}
                                title="Audio Call"
                                className="p-2 bg-[#E4E6EB] dark:bg-[#3A3B3C] hover:opacity-85 text-[#050505] dark:text-[#E4E6EB] rounded-lg transition-colors cursor-pointer"
                              >
                                <Phone className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => onStartCall(person, true)}
                                title="Video Call"
                                className="p-2 bg-[#E4E6EB] dark:bg-[#3A3B3C] hover:opacity-85 text-[#050505] dark:text-[#E4E6EB] rounded-lg transition-colors cursor-pointer"
                              >
                                <Video className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. PHOTOS GRID RESULTS */}
          {showPhotos && (
            <section className="bg-white dark:bg-[#242526] rounded-2xl border border-[#CED0D4] dark:border-[#3E4042]/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-[#050505] dark:text-[#E4E6EB]">
                  Public Photos
                </h2>
                {category === 'all' && results.photos.length > 6 && (
                  <button
                    onClick={() => setCategory('photos')}
                    className="text-[14px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all photos
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(category === 'all' ? results.photos.slice(0, 6) : results.photos).map((photoPost) => (
                  <button
                    key={`grid_ph_${photoPost.id}`}
                    type="button"
                    onClick={() => setLightboxPhoto(photoPost)}
                    className="group relative aspect-square rounded-xl overflow-hidden bg-[#18191A] cursor-pointer"
                  >
                    <img
                      src={photoPost.mediaUrl}
                      alt={photoPost.content || 'Photo'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 3. VIDEOS & REELS RESULTS */}
          {showVideos && (
            <section className="bg-white dark:bg-[#242526] rounded-2xl border border-[#CED0D4] dark:border-[#3E4042]/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-[#050505] dark:text-[#E4E6EB]">
                  Videos & Reels
                </h2>
                {category === 'all' && results.videos.length > 4 && (
                  <button
                    onClick={() => setCategory('videos')}
                    className="text-[14px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all videos
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(category === 'all' ? results.videos.slice(0, 4) : results.videos).map((videoPost) => {
                  const author = db.getUser(videoPost.authorId);
                  const cleanTitle = (videoPost.videoTitle || videoPost.content || 'Video')
                    .replace(/^🎬\s*#Reels\s*/i, '')
                    .replace(/^📺\s*#Video\s*(\[[^\]]+\])?\s*/i, '')
                    .trim();

                  return (
                    <div
                      key={`vid_res_${videoPost.id}`}
                      className="rounded-xl border border-[#E4E6EB] dark:border-[#3E4042]/80 bg-[#F0F2F5] dark:bg-[#18191A] overflow-hidden flex flex-col"
                    >
                      <div className="relative aspect-video bg-black">
                        <video
                          src={videoPost.mediaUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-contain"
                        />
                        {videoPost.mediaDuration && (
                          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[11px] font-semibold pointer-events-none">
                            {videoPost.mediaDuration}
                          </span>
                        )}
                      </div>
                      <div className="p-3 flex items-start gap-2.5">
                        {author && (
                          <img
                            src={author.avatar}
                            alt={author.name}
                            referrerPolicy="no-referrer"
                            onClick={() => onViewProfile(author.id)}
                            className="w-9 h-9 rounded-full object-cover shrink-0 cursor-pointer"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold text-[#050505] dark:text-[#E4E6EB] line-clamp-2">
                            {cleanTitle}
                          </p>
                          <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] mt-0.5 truncate">
                            {author?.name || 'Juktora Creator'} ·{' '}
                            {videoPost.videoFormat === 'reel' ? 'Reel' : 'Watch'}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. MARKETPLACE RESULTS */}
          {showMarketplace && (
            <section className="bg-white dark:bg-[#242526] rounded-2xl border border-[#CED0D4] dark:border-[#3E4042]/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-[#050505] dark:text-[#E4E6EB]">
                  Marketplace
                </h2>
                {category === 'all' && results.marketplace.length > 4 && (
                  <button
                    onClick={() => setCategory('marketplace')}
                    className="text-[14px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all items
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(category === 'all' ? results.marketplace.slice(0, 4) : results.marketplace).map(
                  (item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#E4E6EB] dark:border-[#3E4042]/80 bg-[#F0F2F5] dark:bg-[#18191A] overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <img
                          src={item.image}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full aspect-square object-cover"
                        />
                        <div className="p-2.5">
                          <p className="text-[15px] font-bold text-[#050505] dark:text-[#E4E6EB] truncate">
                            {item.price}
                          </p>
                          <p className="text-[13px] font-medium text-[#050505] dark:text-[#E4E6EB] truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[#65676B] dark:text-[#B0B3B8] truncate mt-0.5">
                            {item.location}
                          </p>
                        </div>
                      </div>

                      {item.sellerId !== currentUser.id && (
                        <div className="px-2.5 pb-2.5">
                          <button
                            type="button"
                            onClick={() => onOpenChat(item.sellerId)}
                            className="w-full py-1.5 rounded-lg bg-[#E7F3FF] dark:bg-[#263951] text-[#1877F2] dark:text-[#4599FF] text-xs font-semibold cursor-pointer"
                          >
                            Message Seller
                          </button>
                        </div>
                      )}
                    </div>
                  )
                )}
              </div>
            </section>
          )}

          {/* 5. PAGES RESULTS */}
          {showPages && (
            <section className="bg-white dark:bg-[#242526] rounded-2xl border border-[#CED0D4] dark:border-[#3E4042]/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-[#050505] dark:text-[#E4E6EB]">Pages</h2>
                {category === 'all' && results.pages.length > 4 && (
                  <button
                    onClick={() => setCategory('pages')}
                    className="text-[14px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all pages
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#E4E6EB] dark:divide-[#3E4042]/70">
                {(category === 'all' ? results.pages.slice(0, 4) : results.pages).map((page: Page) => {
                  const following = db.isFollowingPage(page.id);
                  return (
                    <div
                      key={page.id}
                      className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                    >
                      <button
                        onClick={() => onViewPage(page.id)}
                        className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                      >
                        <img
                          src={page.avatarUrl}
                          alt={page.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-full object-cover shrink-0 ring-1 ring-slate-700/40"
                        />
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-[#050505] dark:text-[#E4E6EB] group-hover:underline truncate">
                            {page.name}
                          </p>
                          <p className="text-[13px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                            Page · {page.category} · {page.followersCount.toLocaleString()} followers
                          </p>
                        </div>
                      </button>

                      <button
                        onClick={() => db.toggleLikePage(page.id)}
                        className={`px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-colors shrink-0 cursor-pointer ${
                          following
                            ? 'bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB]'
                            : 'bg-[#E7F3FF] dark:bg-[#263951] text-[#1877F2] dark:text-[#4599FF]'
                        }`}
                      >
                        {following ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 6. GROUPS RESULTS */}
          {showGroups && (
            <section className="bg-white dark:bg-[#242526] rounded-2xl border border-[#CED0D4] dark:border-[#3E4042]/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-[#050505] dark:text-[#E4E6EB]">Groups</h2>
                {category === 'all' && results.groups.length > 4 && (
                  <button
                    onClick={() => setCategory('groups')}
                    className="text-[14px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all groups
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#E4E6EB] dark:divide-[#3E4042]/70">
                {(category === 'all' ? results.groups.slice(0, 4) : results.groups).map((group) => {
                  const isMember = group.memberIds.includes(currentUser.id);
                  return (
                    <div
                      key={group.id}
                      className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                    >
                      <button
                        onClick={() => onViewGroup(group.id)}
                        className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                      >
                        <img
                          src={group.avatarUrl || group.coverUrl}
                          alt={group.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-xl object-cover shrink-0 ring-1 ring-slate-700/40"
                        />
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-[#050505] dark:text-[#E4E6EB] group-hover:underline truncate">
                            {group.name}
                          </p>
                          <p className="text-[13px] text-[#65676B] dark:text-[#B0B3B8] flex items-center gap-1 truncate">
                            {group.privacy === 'public' ? (
                              <Globe className="w-3 h-3 inline shrink-0" />
                            ) : (
                              <Lock className="w-3 h-3 inline shrink-0" />
                            )}
                            <span>
                              {group.privacy === 'public' ? 'Public' : 'Private'} group ·{' '}
                              {group.memberIds.length} members
                            </span>
                          </p>
                        </div>
                      </button>

                      <button
                        onClick={() => db.toggleJoinGroup(group.id)}
                        className={`px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-colors shrink-0 cursor-pointer ${
                          isMember
                            ? 'bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB]'
                            : 'bg-[#E7F3FF] dark:bg-[#263951] text-[#1877F2] dark:text-[#4599FF]'
                        }`}
                      >
                        {isMember ? 'Joined' : 'Join'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 7. EVENTS RESULTS */}
          {showEvents && (
            <section className="bg-white dark:bg-[#242526] rounded-2xl border border-[#CED0D4] dark:border-[#3E4042]/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold text-[#050505] dark:text-[#E4E6EB]">Events</h2>
                {category === 'all' && results.events.length > 4 && (
                  <button
                    onClick={() => setCategory('events')}
                    className="text-[14px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all events
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#E4E6EB] dark:divide-[#3E4042]/70">
                {(category === 'all' ? results.events.slice(0, 4) : results.events).map(
                  (ev: EventItem) => (
                    <div
                      key={ev.id}
                      className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={ev.coverUrl}
                          alt={ev.title}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#3A3B3C]"
                        />
                        <div className="min-w-0">
                          <p className="text-[12px] font-bold text-rose-500 uppercase truncate">
                            {ev.date} · {ev.time}
                          </p>
                          <p className="text-[15px] font-semibold text-[#050505] dark:text-[#E4E6EB] truncate">
                            {ev.title}
                          </p>
                          <p className="text-[13px] text-[#65676B] dark:text-[#B0B3B8] flex items-center gap-1 truncate">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{ev.location}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            db.setEventStatus(
                              ev.id,
                              ev.userStatus === 'interested' ? null : 'interested'
                            )
                          }
                          className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                            ev.userStatus === 'interested'
                              ? 'bg-[#E7F3FF] dark:bg-[#263951] text-[#1877F2] dark:text-[#4599FF]'
                              : 'bg-[#E4E6EB] dark:bg-[#3A3B3C] text-[#050505] dark:text-[#E4E6EB]'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>Interested</span>
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            </section>
          )}

          {/* 8. POSTS RESULTS */}
          {showPosts && (
            <section className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[17px] font-bold text-[#050505] dark:text-[#E4E6EB]">Posts</h2>
                {category === 'all' && results.posts.length > 5 && (
                  <button
                    onClick={() => setCategory('posts')}
                    className="text-[14px] font-semibold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    See all posts
                  </button>
                )}
              </div>

              {(category === 'all' ? results.posts.slice(0, 5) : results.posts).map((post: Post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={currentUser}
                  allUsers={allUsers}
                  allGroups={allGroups}
                  onViewProfile={onViewProfile}
                  onViewPage={onViewPage}
                  onViewGroup={onViewGroup}
                />
              ))}
            </section>
          )}
        </div>
      )}

      {/* Fullscreen Photo Lightbox for Search Photo Grid */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-80 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl max-h-[88vh] flex flex-col items-center gap-3"
          >
            <img
              src={lightboxPhoto.mediaUrl}
              alt={lightboxPhoto.content || 'Photo'}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[78vh] rounded-xl object-contain"
            />
            {lightboxPhoto.content && (
              <p className="text-sm text-white/90 text-center max-w-xl">{lightboxPhoto.content}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
