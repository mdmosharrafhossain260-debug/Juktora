import React from 'react';
import {
  Settings,
  Wifi,
  WifiOff,
  LogOut,
  ChevronRight,
} from 'lucide-react';
import { ActiveTab, User } from '../types';
import { db, dbEventBus } from '../services/db';
import { getTranslation } from '../services/i18n';
import { getMenuAndFeaturesSections, SectionConfig } from '../config/sectionsConfig';
import { SectionIcon } from './SectionIcon';

interface MobileMenuViewProps {
  currentUser: User;
  allUsers: User[];
  onViewProfile: (userId: string) => void;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenAuthModal: () => void;
  onOpenSettings?: () => void;
  onOpenStarsModal?: () => void;
  onOpenJobs?: () => void;
  onOpenNews?: () => void;
  onOpenLiveTv?: () => void;
  onOpenMail?: () => void;
}

export const MobileMenuView: React.FC<MobileMenuViewProps> = ({
  currentUser,
  onViewProfile,
  onSelectTab,
  onOpenSettings,
  onOpenStarsModal,
  onOpenJobs,
  onOpenNews,
  onOpenLiveTv,
  onOpenMail,
}) => {
  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    const unsub = dbEventBus.subscribe(() => setTick((n) => n + 1));
    return () => unsub();
  }, []);

  const isLite = db.isLiteMode();
  const lang = db.getLanguage();
  const isBn = lang === 'bn';
  const t = (k: Parameters<typeof getTranslation>[1]) => getTranslation(lang, k);

  const menuSections = getMenuAndFeaturesSections();

  const handleLogout = () => {
    db.logout();
  };

  const handleOpenSection = (section: SectionConfig) => {
    switch (section.id) {
      case 'mail':
        if (onOpenMail) onOpenMail();
        else onSelectTab('mail');
        return;
      case 'live_tv':
        if (onOpenLiveTv) onOpenLiveTv();
        else onSelectTab('live_tv');
        return;
      case 'news':
        if (onOpenNews) onOpenNews();
        else onSelectTab('news');
        return;
      case 'jobs':
        if (onOpenJobs) onOpenJobs();
        else onSelectTab('jobs');
        return;
      case 'wallet':
        if (onOpenStarsModal) onOpenStarsModal();
        else onSelectTab('wallet');
        return;
      case 'settings':
        if (onOpenSettings) onOpenSettings();
        else onSelectTab('settings');
        return;
      default:
        onSelectTab(section.id);
    }
  };

  const getDynamicSubtitle = (section: SectionConfig): string => {
    if (section.id === 'friends') {
      return `${currentUser.friendIds.length} ${isBn ? 'বন্ধু' : 'friends'}`;
    }
    if (section.id === 'wallet') {
      return `⭐ ${currentUser.starsReceived || 0} ${isBn ? 'প্রাপ্ত' : 'Received'} • ${
        currentUser.starsBalance || 0
      } ${isBn ? 'গিফট' : 'Gift'} • 🪙 ${currentUser.juktoraCoins || 0}`;
    }
    return isBn ? section.subtitleBn : section.subtitleEn;
  };

  return (
    <div className="max-w-xl mx-auto w-full pb-28 px-3 pt-2 select-none">
      {/* Profile Tile */}
      <div
        onClick={() => onViewProfile(currentUser.id)}
        className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-xs border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer mb-4"
      >
        <div className="flex items-center gap-3">
          <img
            src={currentUser.avatar}
            alt={currentUser.name}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full object-cover ring-2 ring-slate-100 dark:ring-slate-800"
          />
          <div>
            <h2 className="font-extrabold text-base text-[#050505] dark:text-white">
              {currentUser.name}
              {currentUser.nickname?.trim() ? (
                <span className="ml-1.5 font-semibold text-sm text-slate-400">
                  ({currentUser.nickname.trim()})
                </span>
              ) : null}
            </h2>
            <p className="text-xs text-[#65676b] dark:text-slate-400">{t('seeProfile')}</p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400" />
      </div>

      {/* Config-Driven Menu & Features Grid */}
      <div className="mb-4">
        <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 px-1">
          {isBn ? 'মেনু ও ফিচারসমূহ' : 'Menu & Features'}
        </h3>
        <div className="grid grid-cols-2 gap-2.5">
          {menuSections.map((section, idx) => {
            const isOddLastCard =
              menuSections.length % 2 === 1 && idx === menuSections.length - 1;
            const title = isBn ? section.titleBn : section.titleEn;
            const subtitle = getDynamicSubtitle(section);
            const isWallet = section.id === 'wallet';

            return (
              <button
                key={section.id}
                type="button"
                onClick={() => handleOpenSection(section)}
                className={`bg-white dark:bg-slate-900 p-3.5 rounded-xl border ${
                  isWallet
                    ? 'border-amber-500/30'
                    : 'border-slate-200 dark:border-slate-800'
                } shadow-2xs flex ${
                  isOddLastCard ? 'col-span-2 items-center gap-3' : 'flex-col items-start'
                } text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors`}
              >
                <div
                  className={`w-8 h-8 rounded-full ${section.menuIconBgClass} flex items-center justify-center shrink-0 ${
                    isOddLastCard ? '' : 'mb-2'
                  }`}
                >
                  <SectionIcon iconKey={section.iconKey} className="w-4 h-4" />
                </div>
                <div className="min-w-0 w-full">
                  <span className="font-bold text-xs text-[#050505] dark:text-white block truncate">
                    {title}
                  </span>
                  <span
                    className={`text-[10px] ${
                      isWallet ? 'text-amber-500 font-bold' : `${section.subtitleClass} font-medium`
                    } block truncate mt-0.5`}
                  >
                    {subtitle}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Settings & System Utilities */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-2 shadow-xs border border-slate-200 dark:border-slate-800 space-y-1 mb-4">
        {/* Settings & Privacy */}
        <button
          onClick={() => onOpenSettings?.()}
          className="w-full text-left p-3 text-xs font-bold text-[#050505] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl flex items-center justify-between cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950 text-[#1877F2] flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-xs">{t('settingsPrivacy')}</p>
              <p className="text-[10px] text-slate-500">
                Language &amp; Translation, Accounts Center &amp; Privacy
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        {/* Lite Mode */}
        <div className="flex items-center justify-between p-2.5 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            {isLite ? (
              <WifiOff className="w-4 h-4 text-amber-600" />
            ) : (
              <Wifi className="w-4 h-4 text-[#1877F2]" />
            )}
            <div>
              <p className="text-xs font-semibold text-[#050505] dark:text-white">
                {t('liteMode')}
              </p>
              <p className="text-[10px] text-slate-500">Smooth on low internet</p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={isLite}
            onChange={() => db.toggleLiteMode()}
            className="w-4 h-4 accent-[#1877F2] cursor-pointer"
          />
        </div>

        {/* Real Log Out Button */}
        <button
          onClick={handleLogout}
          className="w-full text-left p-3 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl flex items-center justify-between border-t border-slate-100 dark:border-slate-800 cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <LogOut className="w-4 h-4" />
            <span>{t('logOut')}</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>

      <div className="text-center text-xs text-slate-400 pt-1">
        <p>Juktora Mobile Experience · v4.0</p>
      </div>
    </div>
  );
};
