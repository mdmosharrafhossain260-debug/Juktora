import React from 'react';
import { Bookmark, Image as ImageIcon, Trash2 } from 'lucide-react';
import {
  ActiveTab,
  CallMode,
  Group,
  Post,
  SearchCategory,
  Story,
  User,
} from '../types';
import { db } from '../services/db';
import { getTranslation, Language } from '../services/i18n';
import { StoriesTray } from './StoriesTray';
import { LiveNowBanner } from './LiveNowBanner';
import { LiveSportsAndWeatherWidget } from './LiveSportsAndWeatherWidget';
import { PeopleYouMayKnow } from './PeopleYouMayKnow';
import { PostCard } from './PostCard';
import { FriendsView } from './FriendsView';
import { SmallVideoView } from './SmallVideoView';
import { LongVideoView } from './LongVideoView';
import { GroupsView } from './GroupsView';
import { MarketplaceView } from './MarketplaceView';
import { GamingView } from './GamingView';
import { PagesView } from './PagesView';
import { EventsView } from './EventsView';
import { SearchResultsView } from './SearchResultsView';
import { MessengerView } from './MessengerView';
import { MobileMenuView } from './MobileMenuView';
import { FacebookSettingsModal } from './FacebookSettingsModal';
import { JobsSectionModal } from './JobsSectionModal';
import { NewsSectionModal } from './NewsSectionModal';
import { StarsModal } from './StarsModal';
import { LiveTvView } from './LiveTvView';
import { MailView } from './MailView';
import { CallSignalIncoming } from './CallModal';

export interface SectionRouterProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  exitStandalonePortal: () => void;
  currentUser: User;
  allUsers: User[];
  groups: Group[];
  posts: Post[];
  stories: Story[];
  savedPosts: Post[];
  currentLang: Language;
  selectedGroupId: string | null;
  setSelectedGroupId: (gid: string | null) => void;
  messengerTargetUserId?: string;
  incomingCallOffer: {
    contact: User;
    isVideo: boolean;
    signal: CallSignalIncoming;
  } | null;
  setAutoAcceptIncomingCall: (v: boolean) => void;
  handleDeclineGlobalIncomingCall: () => void;
  searchState: { query: string; category: SearchCategory };
  autoOpenCreateEvent: boolean;
  setAutoOpenCreateEvent: (v: boolean) => void;
  focusedNotificationPost: {
    postId: string;
    openComments?: boolean;
    highlightCommentId?: string;
  } | null;
  feedPhotoInputRef: React.RefObject<HTMLInputElement | null>;
  handleOpenUserProfile: (uid: string) => void;
  handleOpenPageProfile: (pid: string) => void;
  handleViewGroup: (gid: string) => void;
  handleOpenChat: (uid: string) => void;
  handleStartCall: (
    contact: User,
    isVideo: boolean,
    participants?: User[],
    groupTitle?: string,
    meetOptions?: {
      groupConvId?: string;
      presetCallId?: string;
      presetMeetCode?: string;
      joinExistingMeet?: boolean;
      callMode?: CallMode;
    }
  ) => void;
  handleOpenCreatePost: (groupId?: string, mode?: 'text' | 'photo') => void;
  setIsCreatePostOpen: (open: boolean) => void;
  setIsCreateStoryOpen: (open: boolean) => void;
  setIsLiveBroadcastOpen: (open: boolean) => void;
  setIsAuthModalOpen: (open: boolean) => void;
  handleOpenSettingsPage: () => void;
}

/**
 * CENTRALIZED SECTION ROUTER
 * ---------------------------------------------------------------------------
 * Maps every ActiveTab to its dedicated module cleanly.
 * To add or swap a section component, update the switch/case or block below
 * alongside src/config/sectionsConfig.ts.
 */
export const SectionRouter: React.FC<SectionRouterProps> = ({
  activeTab,
  setActiveTab,
  exitStandalonePortal,
  currentUser,
  allUsers,
  groups,
  posts,
  stories,
  savedPosts,
  currentLang,
  selectedGroupId,
  setSelectedGroupId,
  messengerTargetUserId,
  incomingCallOffer,
  setAutoAcceptIncomingCall,
  handleDeclineGlobalIncomingCall,
  searchState,
  autoOpenCreateEvent,
  setAutoOpenCreateEvent,
  focusedNotificationPost,
  feedPhotoInputRef,
  handleOpenUserProfile,
  handleOpenPageProfile,
  handleViewGroup,
  handleOpenChat,
  handleStartCall,
  handleOpenCreatePost,
  setIsCreatePostOpen,
  setIsCreateStoryOpen,
  setIsLiveBroadcastOpen,
  setIsAuthModalOpen,
  handleOpenSettingsPage,
}) => {
  const [savedFilter, setSavedFilter] = React.useState<'all' | 'posts' | 'photos' | 'videos'>('all');
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(currentLang, key);
  const isBn = currentLang === 'bn';

  const filteredSavedPosts = React.useMemo(() => {
    if (savedFilter === 'photos') return savedPosts.filter((p) => p.mediaType === 'image' && Boolean(p.mediaUrl));
    if (savedFilter === 'videos') return savedPosts.filter((p) => p.mediaType === 'video' && Boolean(p.mediaUrl));
    if (savedFilter === 'posts') return savedPosts.filter((p) => !p.mediaUrl);
    return savedPosts;
  }, [savedPosts, savedFilter]);

  switch (activeTab) {
    case 'feed':
      return (
        <div className="jk-feed-stream space-y-3 pb-10">
          {/* Compact Single-Line Feed Post Bar */}
          <div
            data-juktora-section="create-post-box"
            className="jk-create-post-box bg-[#242526] rounded-xl shadow-xs border border-[#3E4042]/70 px-2.5 sm:px-3 py-1.5 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={() => handleOpenUserProfile(currentUser.id)}
              className="cursor-pointer shrink-0"
              title={currentUser.name}
            >
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover"
              />
            </button>

            <button
              type="button"
              onClick={() => handleOpenCreatePost(undefined, 'text')}
              className="flex-1 min-w-0 h-8 bg-[#3A3B3C] hover:bg-[#4E4F50]/80 rounded-full px-3 text-[13.5px] sm:text-[14px] text-left text-[#B0B3B8] font-normal truncate transition-colors flex items-center cursor-pointer"
            >
              <span className="truncate">
                {t('whatsOnYourMind')}, {currentUser.name.split(' ')[0]}?
              </span>
            </button>

            <button
              type="button"
              onClick={() => feedPhotoInputRef.current?.click()}
              title={currentLang === 'bn' ? 'ফটো পোস্ট করুন' : 'Photo Post'}
              className="w-8 h-8 rounded-full hover:bg-[#3A3B3C] text-[#45BD62] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <ImageIcon className="w-5 h-5" />
            </button>
          </div>

          <StoriesTray
            currentUser={currentUser}
            stories={stories}
            allUsers={allUsers}
            onOpenCreateStory={() => setIsCreateStoryOpen(true)}
          />

          <LiveNowBanner
            currentUser={currentUser}
            onOpenGoLive={() => setIsLiveBroadcastOpen(true)}
            onViewProfile={handleOpenUserProfile}
          />

          <LiveSportsAndWeatherWidget />

          <PeopleYouMayKnow
            currentUser={currentUser}
            onViewProfile={handleOpenUserProfile}
            onOpenChat={handleOpenChat}
            onStartCall={handleStartCall}
            onOpenFriendsHub={() => setActiveTab('friends')}
          />

          <div className="space-y-3">
            {posts.length === 0 ? (
              <div className="jk-post-card bg-[#242526] rounded-xl border border-[#3E4042]/70 p-7 text-center shadow-xs">
                <h3 className="text-[17px] font-semibold text-[#E4E6EB]">{t('welcomeFeedTitle')}</h3>
                <p className="text-[15px] text-[#B0B3B8] mt-1.5 max-w-md mx-auto">
                  {t('welcomeFeedSub')}
                </p>
                <button
                  onClick={() => setIsCreatePostOpen(true)}
                  className="mt-4 px-5 py-2 bg-[#1877F2] hover:bg-[#166FE5] text-white text-[15px] font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  {t('createFirstPost')}
                </button>
              </div>
            ) : (
              posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={currentUser}
                  allUsers={allUsers}
                  allGroups={groups}
                  onViewProfile={handleOpenUserProfile}
                  onViewPage={handleOpenPageProfile}
                  onViewGroup={handleViewGroup}
                  highlightPost={focusedNotificationPost?.postId === post.id}
                  forceOpenComments={
                    focusedNotificationPost?.postId === post.id &&
                    focusedNotificationPost.openComments
                  }
                  highlightCommentId={
                    focusedNotificationPost?.postId === post.id
                      ? focusedNotificationPost.highlightCommentId
                      : undefined
                  }
                />
              ))
            )}
          </div>
        </div>
      );

    case 'friends':
      return (
        <FriendsView
          currentUser={currentUser}
          allUsers={allUsers}
          onOpenChat={handleOpenChat}
          onViewProfile={(uid) => handleOpenUserProfile(uid)}
          onStartCall={handleStartCall}
        />
      );

    case 'small_video':
      return (
        <SmallVideoView
          currentUser={currentUser}
          allUsers={allUsers}
          onOpenChat={handleOpenChat}
          onViewProfile={handleOpenUserProfile}
          onViewPage={handleOpenPageProfile}
          onSwitchToLongVideo={() => setActiveTab('video_long')}
        />
      );

    case 'video_long':
      return (
        <LongVideoView
          currentUser={currentUser}
          allUsers={allUsers}
          onOpenChat={handleOpenChat}
          onViewProfile={handleOpenUserProfile}
          onViewPage={handleOpenPageProfile}
          onSwitchToSmallVideo={() => setActiveTab('small_video')}
        />
      );

    case 'groups':
      return (
        <GroupsView
          currentUser={currentUser}
          allUsers={allUsers}
          groups={groups}
          posts={posts}
          selectedGroupId={selectedGroupId}
          onSelectGroup={(gid) => setSelectedGroupId(gid)}
          onOpenCreatePost={handleOpenCreatePost}
          onViewProfile={(uid) => handleOpenUserProfile(uid)}
        />
      );

    case 'marketplace':
      return <MarketplaceView currentUser={currentUser} onOpenChat={handleOpenChat} />;

    case 'gaming':
      return (
        <GamingView
          currentUser={currentUser}
          allUsers={allUsers}
          onOpenChat={handleOpenChat}
          onViewProfile={handleOpenUserProfile}
        />
      );

    case 'pages':
      return <PagesView currentUser={currentUser} onViewPage={handleOpenPageProfile} />;

    case 'events':
      return (
        <EventsView
          currentUser={currentUser}
          autoOpenCreate={autoOpenCreateEvent}
          onConsumedAutoOpen={() => setAutoOpenCreateEvent(false)}
        />
      );

    case 'search':
      return (
        <SearchResultsView
          initialQuery={searchState.query}
          initialCategory={searchState.category}
          currentUser={currentUser}
          allUsers={allUsers}
          allGroups={groups}
          onViewProfile={handleOpenUserProfile}
          onViewPage={handleOpenPageProfile}
          onViewGroup={handleViewGroup}
          onOpenChat={handleOpenChat}
          onStartCall={handleStartCall}
          onBack={() => setActiveTab('feed')}
        />
      );

    case 'saved':
      return (
        <div className="max-w-2xl mx-auto w-full pb-20">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 mb-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-extrabold text-[#050505] dark:text-white flex items-center gap-2">
                  <Bookmark className="w-6 h-6 text-purple-600" />
                  <span>
                    {t('savedPostsTitle')} ({savedPosts.length})
                  </span>
                </h1>
                <p className="text-xs text-[#65676b] dark:text-slate-400">
                  {t('savedPostsSub')}
                </p>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
              {[
                { id: 'all', en: `All (${savedPosts.length})`, bn: `সব (${savedPosts.length})` },
                {
                  id: 'posts',
                  en: `Text Posts (${savedPosts.filter((p) => !p.mediaUrl).length})`,
                  bn: `পোস্ট (${savedPosts.filter((p) => !p.mediaUrl).length})`,
                },
                {
                  id: 'photos',
                  en: `Photos (${savedPosts.filter((p) => p.mediaType === 'image' && Boolean(p.mediaUrl)).length})`,
                  bn: `ছবি (${savedPosts.filter((p) => p.mediaType === 'image' && Boolean(p.mediaUrl)).length})`,
                },
                {
                  id: 'videos',
                  en: `Videos (${savedPosts.filter((p) => p.mediaType === 'video' && Boolean(p.mediaUrl)).length})`,
                  bn: `ভিডিও (${savedPosts.filter((p) => p.mediaType === 'video' && Boolean(p.mediaUrl)).length})`,
                },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setSavedFilter(pill.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    savedFilter === pill.id
                      ? 'bg-[#1877F2] text-white'
                      : 'bg-[#f0f2f5] dark:bg-slate-800 text-[#050505] dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {isBn ? pill.bn : pill.en}
                </button>
              ))}
            </div>
          </div>

          {filteredSavedPosts.length > 0 ? (
            <div className="space-y-3">
              {filteredSavedPosts.map((post) => (
                <div key={post.id} className="space-y-1">
                  <div className="flex justify-end px-1">
                    <button
                      type="button"
                      onClick={() => db.toggleSavePost(post.id)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/15 hover:text-rose-500 text-slate-500 dark:text-slate-400 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{isBn ? 'সেভড থেকে সরান' : 'Unsave'}</span>
                    </button>
                  </div>
                  <PostCard
                    post={post}
                    currentUser={currentUser}
                    allUsers={allUsers}
                    allGroups={groups}
                    onViewProfile={handleOpenUserProfile}
                    onViewPage={handleOpenPageProfile}
                    onViewGroup={handleViewGroup}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl text-center text-slate-500 border border-slate-200 dark:border-slate-800">
              <p className="font-semibold text-slate-700 dark:text-slate-300">
                {savedPosts.length === 0
                  ? isBn
                    ? 'এখনো কোনো সেভ করা পোস্ট নেই'
                    : 'No saved posts yet'
                  : isBn
                  ? 'এই ফিল্টারে কোনো সেভ করা পোস্ট নেই'
                  : 'No saved items match this filter'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {isBn
                  ? 'যেকোনো পোস্টের ৩ ডট মেনু থেকে "Save post" বেছে নিন।'
                  : 'Click the 3 dots on any post and choose "Save post", "Save photo", or "Save video".'}
              </p>
            </div>
          )}
        </div>
      );

    case 'messages':
      return (
        <MessengerView
          currentUser={currentUser}
          allUsers={allUsers}
          initialContactId={messengerTargetUserId}
          onBackToFeed={() => setActiveTab('feed')}
          incomingCallOffer={incomingCallOffer}
          onAcceptIncomingCall={() => setAutoAcceptIncomingCall(true)}
          onDeclineIncomingCall={handleDeclineGlobalIncomingCall}
          onStartGlobalCall={handleStartCall}
          onViewProfile={(uid) => handleOpenUserProfile(uid)}
        />
      );

    case 'menu':
      return (
        <MobileMenuView
          currentUser={currentUser}
          allUsers={allUsers}
          onViewProfile={(uid) => handleOpenUserProfile(uid)}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab === 'groups') setSelectedGroupId(null);
          }}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
          onOpenSettings={handleOpenSettingsPage}
          onOpenStarsModal={() => setActiveTab('wallet')}
          onOpenJobs={() => setActiveTab('jobs')}
          onOpenNews={() => setActiveTab('news')}
          onOpenLiveTv={() => setActiveTab('live_tv')}
          onOpenMail={() => setActiveTab('mail')}
        />
      );

    case 'settings':
      return (
        <FacebookSettingsModal
          inline
          isOpen
          currentUser={currentUser}
          onClose={() => setActiveTab('feed')}
          onOpenProfile={() => handleOpenUserProfile(currentUser.id)}
          onOpenJobs={() => setActiveTab('jobs')}
          onOpenNews={() => setActiveTab('news')}
        />
      );

    case 'jobs':
      return (
        <JobsSectionModal
          inline
          currentUser={currentUser}
          isOpen
          onClose={exitStandalonePortal}
          onViewProfile={(uid) => handleOpenUserProfile(uid)}
        />
      );

    case 'news':
      return (
        <NewsSectionModal
          inline
          currentUser={currentUser}
          isOpen
          onClose={exitStandalonePortal}
          onViewProfile={(uid) => handleOpenUserProfile(uid)}
        />
      );

    case 'wallet':
      return (
        <StarsModal
          inline
          currentUser={currentUser}
          onClose={() => setActiveTab('feed')}
        />
      );

    case 'live_tv':
      return <LiveTvView currentUser={currentUser} onClose={exitStandalonePortal} />;

    case 'mail':
      return <MailView currentUser={currentUser} onClose={exitStandalonePortal} />;

    default:
      return null;
  }
};
