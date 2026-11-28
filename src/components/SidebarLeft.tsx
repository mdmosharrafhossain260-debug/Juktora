import React from 'react';
import { db } from '../services/db';
import { ActiveTab, User, Group } from '../types';
import { getTranslation } from '../services/i18n';
import { getSidebarLeftSections, SectionConfig } from '../config/sectionsConfig';
import { SectionIcon } from './SectionIcon';

interface SidebarLeftProps {
  currentUser: User;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onViewProfile: (userId: string) => void;
  onViewGroup: (groupId: string) => void;
  onOpenSettings?: () => void;
  onOpenStarsModal?: () => void;
  onOpenJobs?: () => void;
  onOpenNews?: () => void;
  onOpenLiveTv?: () => void;
  onOpenMail?: () => void;
}

export const SidebarLeft: React.FC<SidebarLeftProps> = ({
  currentUser,
  activeTab,
  setActiveTab,
  onViewProfile,
  onViewGroup,
  onOpenSettings,
  onOpenStarsModal,
  onOpenJobs,
  onOpenNews,
  onOpenLiveTv,
  onOpenMail,
}) => {
  const groups: Group[] = db.getGroups();
  const userGroups = groups.filter((g) => g.memberIds.includes(currentUser.id));
  const lang = db.getLanguage();
  const isBn = lang === 'bn';
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);

  const sidebarSections = getSidebarLeftSections();

  const handleOpenSection = (section: SectionConfig) => {
    switch (section.id) {
      case 'mail':
        if (onOpenMail) onOpenMail();
        else setActiveTab('mail');
        return;
      case 'live_tv':
        if (onOpenLiveTv) onOpenLiveTv();
        else setActiveTab('live_tv');
        return;
      case 'news':
        if (onOpenNews) onOpenNews();
        else setActiveTab('news');
        return;
      case 'jobs':
        if (onOpenJobs) onOpenJobs();
        else setActiveTab('jobs');
        return;
      case 'wallet':
        if (onOpenStarsModal) onOpenStarsModal();
        else setActiveTab('wallet');
        return;
      case 'settings':
        if (onOpenSettings) onOpenSettings();
        else setActiveTab('settings');
        return;
      default:
        setActiveTab(section.id);
    }
  };

  return (
    <aside
      data-juktora-section="sidebar-left"
      className="jk-sidebar-left w-[280px] xl:w-[320px] shrink-0 h-[calc(100vh-56px)] sticky top-14 overflow-y-auto px-2 py-3 hidden lg:block no-scrollbar select-none"
    >
      {/* User profile item */}
      <button
        onClick={() => onViewProfile(currentUser.id)}
        className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#3A3B3C]/65 transition-colors text-left font-medium text-[15px] text-[#E4E6EB] cursor-pointer"
      >
        <img
          src={currentUser.avatar}
          alt={currentUser.name}
          referrerPolicy="no-referrer"
          className="w-9 h-9 rounded-full object-cover shrink-0"
        />
        <span className="truncate">
          {currentUser.name}
          {currentUser.nickname?.trim() ? ` (${currentUser.nickname.trim()})` : ''}
        </span>
      </button>

      {/* Config-driven navigation shortcuts */}
      <div className="mt-0.5 space-y-0.5">
        {sidebarSections.map((section) => {
          const isActive = activeTab === section.id;
          const title = isBn ? section.titleBn : section.titleEn;
          const subtitle = isBn ? section.subtitleBn : section.subtitleEn;

          return (
            <button
              key={section.id}
              type="button"
              onClick={() => handleOpenSection(section)}
              className={`w-full flex items-center gap-3 p-2 rounded-lg transition-colors text-left font-medium text-[15px] cursor-pointer ${
                isActive
                  ? 'bg-[#1877F2]/15 text-[#1877F2] font-semibold'
                  : 'hover:bg-[#3A3B3C]/65 text-[#E4E6EB]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full ${section.iconBgClass} flex items-center justify-center shrink-0`}
              >
                <SectionIcon iconKey={section.iconKey} className="w-5 h-5" active={isActive} />
              </div>

              {section.id === 'friends' ? (
                <div className="flex-1 flex items-center justify-between min-w-0">
                  <span className="truncate">{title}</span>
                  {currentUser.pendingIncomingRequestIds.length > 0 && (
                    <span className="text-xs bg-[#E41E3F] text-white font-bold px-1.5 py-0.5 rounded-full">
                      {currentUser.pendingIncomingRequestIds.length}
                    </span>
                  )}
                </div>
              ) : section.id === 'wallet' ? (
                <div className="flex-1 flex items-center justify-between gap-1.5 min-w-0">
                  <div className="min-w-0">
                    <span className="block truncate font-medium">{title}</span>
                    {(currentUser.starsReceived || 0) > 0 && (
                      <span className="block text-[12px] text-emerald-400 font-medium truncate">
                        {isBn
                          ? `প্রাপ্ত: ${currentUser.starsReceived} ⭐`
                          : `Received: ${currentUser.starsReceived} ⭐`}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-[12px] font-semibold text-amber-300 tabular-nums">
                    <span>
                      ⭐ {(currentUser.starsReceived || 0) + (currentUser.starsBalance || 0)}
                    </span>
                    {(currentUser.juktoraCoins || 0) > 0 && (
                      <span className="text-purple-300">· 🪙 {currentUser.juktoraCoins}</span>
                    )}
                  </div>
                </div>
              ) : section.standalone || section.id === 'video_long' ? (
                <div className="flex-1 min-w-0">
                  <span className="block truncate font-medium">{title}</span>
                  <span className={`block text-[11px] truncate ${section.subtitleClass}`}>
                    {subtitle}
                  </span>
                </div>
              ) : (
                <span className="truncate">{title}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="h-px bg-[#3E4042]/70 my-3"></div>

      {/* Your Shortcuts (Groups) */}
      <div>
        <div className="flex items-center justify-between px-2 mb-1.5">
          <span className="text-[16px] font-semibold text-[#B0B3B8]">{t('yourShortcuts')}</span>
          <button
            onClick={() => setActiveTab('groups')}
            className="text-[15px] text-[#4599FF] hover:underline cursor-pointer"
          >
            {t('edit')}
          </button>
        </div>

        <div className="space-y-0.5">
          {userGroups.map((g) => (
            <button
              key={g.id}
              onClick={() => onViewGroup(g.id)}
              className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#3A3B3C]/65 transition-colors text-left font-medium text-[15px] text-[#E4E6EB] cursor-pointer"
            >
              <img
                src={g.avatarUrl || g.coverUrl}
                alt={g.name}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-cover shrink-0"
              />
              <span className="truncate">{g.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Subdued Clean Footer */}
      <div className="mt-5 px-2 text-[13px] text-[#B0B3B8] leading-relaxed">
        <p>Privacy · Terms · Advertising · Cookies · Juktora © 2026</p>
      </div>
    </aside>
  );
};
