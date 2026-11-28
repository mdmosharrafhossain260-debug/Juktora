import { ActiveTab } from '../types';

/**
 * CENTRALIZED PLATFORM SECTIONS CONFIG
 * ---------------------------------------------------------------------------
 * Single source of truth for every section and portal across Juktora.
 * Any developer can reorder, rename, enable/disable, or toggle standalone /
 * bottom-navigation behavior for any option from this single file.
 */

export type SectionIconKey =
  | 'mail'
  | 'live_tv'
  | 'news'
  | 'jobs'
  | 'juktoratube'
  | 'reels'
  | 'friends'
  | 'wallet'
  | 'groups'
  | 'marketplace'
  | 'gaming'
  | 'pages'
  | 'events'
  | 'saved'
  | 'settings';

export interface SectionConfig {
  /** Must match ActiveTab in src/types.ts */
  id: ActiveTab;
  /** Flip to false to hide this section from all navigation menus */
  enabled: boolean;
  /** Controls display order across Menu & Features, Left Sidebar, and Mega Menu */
  order: number;
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  /** Browser document.title when this section is active */
  documentTitle: string;
  /** When true, opens like a standalone app/website (hides Juktora top bar, sidebars, & floating chat heads) */
  standalone: boolean;
  /** When true, keeps the mobile/tablet bottom navigation menu bar visible even in standalone mode */
  showBottomNav: boolean;
  iconKey: SectionIconKey;
  /** Tailored icon badge styling for dark sidebars / cards */
  iconBgClass: string;
  /** Tailored icon badge styling for light/dark menu cards */
  menuIconBgClass: string;
  subtitleClass: string;
  /** Which navigation surfaces include this section */
  showIn: {
    mobileMenu: boolean;
    sidebarLeft: boolean;
    megaMenu: boolean;
  };
}

export const PLATFORM_SECTIONS: SectionConfig[] = [
  // =========================================================================
  // TOP PRIORITY PORTALS & VIDEO (Pinned at the top of Menu & Features)
  // =========================================================================
  {
    id: 'mail',
    enabled: true,
    order: 1,
    titleEn: 'Juktora Mail',
    titleBn: 'যুক্তরা মেইল',
    subtitleEn: '@juktora.com Inbox',
    subtitleBn: '@juktora.com ইনবক্স',
    documentTitle: 'Juktora Mail',
    standalone: true,
    showBottomNav: false,
    iconKey: 'mail',
    iconBgClass: 'bg-blue-500/20 text-sky-400',
    menuIconBgClass: 'bg-sky-100 dark:bg-sky-950 text-sky-500',
    subtitleClass: 'text-sky-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'live_tv',
    enabled: true,
    order: 2,
    titleEn: 'Live TV & Series',
    titleBn: 'লাইভ টিভি ও সিরিজ',
    subtitleEn: 'Global Channels & Sports',
    subtitleBn: 'লাইভ স্পোর্টস ও চ্যানেল',
    documentTitle: 'Juktora Live TV & Series',
    standalone: true,
    showBottomNav: true, // Bottom menu remains visible in Live TV
    iconKey: 'live_tv',
    iconBgClass: 'bg-rose-500/20 text-rose-400',
    menuIconBgClass: 'bg-rose-100 dark:bg-rose-950 text-rose-500',
    subtitleClass: 'text-rose-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'news',
    enabled: true,
    order: 3,
    titleEn: 'News Hub',
    titleBn: 'সংবাদ ও পোর্টাল',
    subtitleEn: 'Latest Headlines',
    subtitleBn: 'তাজা খবর ও পোর্টাল',
    documentTitle: 'Juktora News Hub',
    standalone: true,
    showBottomNav: false,
    iconKey: 'news',
    iconBgClass: 'bg-sky-500/20 text-sky-400',
    menuIconBgClass: 'bg-sky-100 dark:bg-sky-950 text-sky-600',
    subtitleClass: 'text-sky-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'jobs',
    enabled: true,
    order: 4,
    titleEn: 'Jobs & Careers',
    titleBn: 'চাকরি ও ক্যারিয়ার',
    subtitleEn: 'Post & Apply',
    subtitleBn: 'সার্কুলার ও আবেদন',
    documentTitle: 'Juktora Jobs & Careers',
    standalone: true,
    showBottomNav: false,
    iconKey: 'jobs',
    iconBgClass: 'bg-emerald-500/20 text-emerald-400',
    menuIconBgClass: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600',
    subtitleClass: 'text-emerald-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'video_long',
    enabled: true,
    order: 5,
    titleEn: 'JuktoraTube',
    titleBn: 'যুক্তরাটিউব (JuktoraTube)',
    subtitleEn: 'Videos, Shows & Live Replays',
    subtitleBn: 'লং ভিডিও, শো ও লাইভ',
    documentTitle: 'JuktoraTube — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'juktoratube',
    iconBgClass: 'bg-red-500/20 text-red-400',
    menuIconBgClass: 'bg-red-100 dark:bg-red-950/60 text-red-500',
    subtitleClass: 'text-red-400',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },

  // =========================================================================
  // CORE SOCIAL & COMMUNITY FEATURES
  // =========================================================================
  {
    id: 'small_video',
    enabled: true,
    order: 6,
    titleEn: 'Small Video / Reels',
    titleBn: 'স্মল ভিডিও / রিলস',
    subtitleEn: 'Vertical clips under 5m',
    subtitleBn: 'শর্ট ও ভার্টিক্যাল ভিডিও',
    documentTitle: 'Reels — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'reels',
    iconBgClass: 'bg-rose-500/20 text-rose-400',
    menuIconBgClass: 'bg-rose-500/20 text-rose-400',
    subtitleClass: 'text-slate-400',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'friends',
    enabled: true,
    order: 7,
    titleEn: 'Friends',
    titleBn: 'বন্ধুগণ',
    subtitleEn: 'Requests & connections',
    subtitleBn: 'ফ্রেন্ড রিকোয়েস্ট ও তালিকা',
    documentTitle: 'Friends — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'friends',
    iconBgClass: 'bg-blue-500/20 text-[#1877F2]',
    menuIconBgClass: 'bg-blue-100 dark:bg-blue-950 text-[#1877F2]',
    subtitleClass: 'text-slate-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'wallet',
    enabled: true,
    order: 8,
    titleEn: 'Stars & Juktora Coin',
    titleBn: 'স্টার ও যুক্তরা কয়েন',
    subtitleEn: 'Creator wallet & gifts',
    subtitleBn: 'ওয়ালেট ও গিফট ব্যালেন্স',
    documentTitle: 'Stars & Wallet — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'wallet',
    iconBgClass: 'bg-amber-500/20 text-amber-400',
    menuIconBgClass: 'bg-amber-500/20 text-amber-400',
    subtitleClass: 'text-amber-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'groups',
    enabled: true,
    order: 9,
    titleEn: 'Groups',
    titleBn: 'গ্রুপসমূহ',
    subtitleEn: 'Communities',
    subtitleBn: 'কমিউনিটি ও আলোচনা',
    documentTitle: 'Groups — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'groups',
    iconBgClass: 'bg-cyan-500/20 text-cyan-400',
    menuIconBgClass: 'bg-cyan-100 dark:bg-cyan-950 text-cyan-600',
    subtitleClass: 'text-slate-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'marketplace',
    enabled: true,
    order: 10,
    titleEn: 'Marketplace',
    titleBn: 'মার্কেটপ্লেস',
    subtitleEn: 'Local deals & buy',
    subtitleBn: 'কেনাকাটা ও লোকাল ডিল',
    documentTitle: 'Marketplace — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'marketplace',
    iconBgClass: 'bg-blue-500/20 text-blue-400',
    menuIconBgClass: 'bg-amber-100 dark:bg-amber-950 text-amber-600',
    subtitleClass: 'text-slate-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'gaming',
    enabled: true,
    order: 11,
    titleEn: 'Gaming',
    titleBn: 'গেমিং',
    subtitleEn: 'Interactive & multiplayer games',
    subtitleBn: 'অনলাইন ও মাল্টিপ্লেয়ার গেমস',
    documentTitle: 'Gaming — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'gaming',
    iconBgClass: 'bg-indigo-500/20 text-indigo-400',
    menuIconBgClass: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-600',
    subtitleClass: 'text-slate-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'pages',
    enabled: true,
    order: 12,
    titleEn: 'Pages',
    titleBn: 'পেজসমূহ',
    subtitleEn: 'Brands & creators',
    subtitleBn: 'ব্র্যান্ড ও ক্রিয়েটর পেজ',
    documentTitle: 'Pages — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'pages',
    iconBgClass: 'bg-orange-500/20 text-orange-400',
    menuIconBgClass: 'bg-orange-100 dark:bg-orange-950 text-orange-600',
    subtitleClass: 'text-slate-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'events',
    enabled: true,
    order: 13,
    titleEn: 'Events',
    titleBn: 'ইভেন্টসমূহ',
    subtitleEn: 'Local meetups',
    subtitleBn: 'আয়োজন ও মিটআপ',
    documentTitle: 'Events — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'events',
    iconBgClass: 'bg-rose-500/20 text-rose-400',
    menuIconBgClass: 'bg-rose-100 dark:bg-rose-950 text-rose-600',
    subtitleClass: 'text-slate-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'saved',
    enabled: true,
    order: 14,
    titleEn: 'Saved',
    titleBn: 'সংরক্ষিত',
    subtitleEn: 'Saved articles and posts',
    subtitleBn: 'সংরক্ষিত পোস্ট ও ভিডিও',
    documentTitle: 'Saved — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'saved',
    iconBgClass: 'bg-purple-500/20 text-purple-400',
    menuIconBgClass: 'bg-purple-100 dark:bg-purple-950 text-purple-600',
    subtitleClass: 'text-slate-500',
    showIn: { mobileMenu: true, sidebarLeft: true, megaMenu: true },
  },
  {
    id: 'settings',
    enabled: true,
    order: 15,
    titleEn: 'Settings & Privacy',
    titleBn: 'সেটিংস ও প্রাইভেসি',
    subtitleEn: 'Account, language & security',
    subtitleBn: 'অ্যাকাউন্ট, ভাষা ও নিরাপত্তা',
    documentTitle: 'Settings — Juktora',
    standalone: false,
    showBottomNav: true,
    iconKey: 'settings',
    iconBgClass: 'bg-[#3A3B3C] text-[#1877F2]',
    menuIconBgClass: 'bg-blue-100 dark:bg-blue-950 text-[#1877F2]',
    subtitleClass: 'text-slate-500',
    showIn: { mobileMenu: false, sidebarLeft: true, megaMenu: false },
  },
];

export function getSortedSections(): SectionConfig[] {
  return PLATFORM_SECTIONS.filter((s) => s.enabled).sort((a, b) => a.order - b.order);
}

export function getMenuAndFeaturesSections(): SectionConfig[] {
  return getSortedSections().filter((s) => s.showIn.mobileMenu);
}

export function getSidebarLeftSections(): SectionConfig[] {
  return getSortedSections().filter((s) => s.showIn.sidebarLeft);
}

export function getMegaMenuSections(): SectionConfig[] {
  return getSortedSections().filter((s) => s.showIn.megaMenu);
}

export function getSectionConfig(tab: ActiveTab): SectionConfig | undefined {
  return PLATFORM_SECTIONS.find((s) => s.id === tab);
}

export function isStandaloneSection(tab: ActiveTab): boolean {
  return Boolean(getSectionConfig(tab)?.standalone);
}

export function shouldShowBottomNav(tab: ActiveTab): boolean {
  const cfg = getSectionConfig(tab);
  if (!cfg) return true;
  return !cfg.standalone || cfg.showBottomNav;
}

export function getSectionDocumentTitle(tab: ActiveTab): string {
  return getSectionConfig(tab)?.documentTitle || 'Juktora — Connect, Share & Explore';
}
