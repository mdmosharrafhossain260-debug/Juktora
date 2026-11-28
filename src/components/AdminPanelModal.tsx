import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Briefcase,
  ChevronDown,
  ChevronRight,
  FileText,
  Flag,
  KeyRound,
  LayoutDashboard,
  Lock,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { Post, User } from '../types';
import { db, dbEventBus } from '../services/db';
import {
  ADMIN_ROLE_LABELS,
  ADMIN_SIDEBAR_SECTIONS,
  AdminSectionId,
} from './admin/adminConfig';
import { DashboardModule } from './admin/DashboardModule';
import { UsersModule } from './admin/UsersModule';
import { ContentModule } from './admin/ContentModule';
import { PagesGroupsModule } from './admin/PagesGroupsModule';
import { ReportsModerationModule } from './admin/ReportsModerationModule';
import { CommunicationBusinessModule } from './admin/CommunicationBusinessModule';
import { AnalyticsSecuritySettingsModule } from './admin/AnalyticsSecuritySettingsModule';

interface AdminPanelModalProps {
  currentUser: User | null;
  allUsers: User[];
  posts: Post[];
  isOpen: boolean;
  onClose: () => void;
}

const SECTION_ICONS: Record<string, React.FC<{ className?: string }>> = {
  LayoutDashboard,
  Users,
  FileText,
  Flag,
  UsersRound,
  MessageSquare,
  Briefcase,
  ShieldAlert,
  BarChart3,
  Lock,
  Settings,
};

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  currentUser,
  isOpen,
  onClose,
}) => {
  const [adminTheme, setAdminTheme] = useState<'light' | 'dark'>(() =>
    db.getAdminWorkspaceTheme()
  );
  const initialAdminNav = useMemo(() => {
    try {
      const raw = sessionStorage.getItem('juktora_admin_nav_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          typeof parsed.section === 'string' &&
          ADMIN_SIDEBAR_SECTIONS.some((s) => s.id === parsed.section)
        ) {
          return {
            section: parsed.section as AdminSectionId,
            subView: typeof parsed.subView === 'string' && parsed.subView ? parsed.subView : 'overview',
          };
        }
      }
    } catch {}
    return { section: 'dashboard' as AdminSectionId, subView: 'overview' };
  }, []);

  const [activeSection, setActiveSection] = useState<AdminSectionId>(initialAdminNav.section);
  const [activeSubView, setActiveSubView] = useState<string>(initialAdminNav.subView);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    dashboard: true,
    users: true,
    content: false,
    pages: false,
    groups: false,
    communication: false,
    business: true,
    moderation: true,
    analytics: false,
    security: false,
    settings: false,
    [initialAdminNav.section]: true,
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(
        'juktora_admin_nav_v1',
        JSON.stringify({ section: activeSection, subView: activeSubView })
      );
    } catch {}
  }, [activeSection, activeSubView]);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Top bar popovers & global search
  const [globalQuery, setGlobalQuery] = useState('');
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);

  // Admin unlock gate state
  const [securityKeyInput, setSecurityKeyInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [, setTick] = useState(0);

  // Toast feedback
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    const unsub = dbEventBus.subscribe(() => {
      setAdminTheme(db.getAdminWorkspaceTheme());
      setTick((t) => t + 1);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void db.syncUsersNow(true);
    void db.syncFromServer(true);
    const interval = window.setInterval(() => {
      void db.syncUsersNow(true);
    }, 4000);
    return () => window.clearInterval(interval);
  }, [isOpen]);

  if (!isOpen) return null;

  const isDark = adminTheme === 'dark';
  const effectiveRole = db.getEffectiveAdminRole(currentUser);
  const isAuthorized = Boolean(currentUser && effectiveRole);
  const rateLimit = db.isAdminRateLimited();

  const triggerToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const navigateTo = (section: AdminSectionId, subView: string) => {
    setActiveSection(section);
    setActiveSubView(subView);
    setExpandedSections((prev) => ({ ...prev, [section]: true }));
    setIsMobileSidebarOpen(false);
    setShowGlobalSearch(false);
    setShowNotifDropdown(false);
    setShowProfileDropdown(false);
  };

  // =========================================================================
  // GATE 1: Require Signed-in Account + Authorized Admin Role / Security Key
  // =========================================================================
  if (!currentUser || !isAuthorized) {
    return (
      <div className="fixed inset-0 z-70 bg-[#0B1426]/95 backdrop-blur-md flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 text-white space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-lg">Juktora Admin Suite</h2>
                <p className="text-xs text-slate-400">Enterprise Governance &amp; Moderation</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {!currentUser ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                Administrator authentication requires an active Juktora member session first. Please sign in to your account on the login page, then return to the Admin Suite.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Return to Sign In
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAuthError('');
                const rl = db.isAdminRateLimited();
                if (rl.locked) {
                  setAuthError(
                    `Too many failed attempts. Try again in ${rl.secondsRemaining}s.`
                  );
                  return;
                }
                const ok = db.loginAsAdmin(securityKeyInput);
                if (ok) {
                  setSecurityKeyInput('');
                  triggerToast('Administrator session verified.');
                } else {
                  const nextRl = db.isAdminRateLimited();
                  setAuthError(
                    nextRl.locked
                      ? `Rate limit engaged for ${nextRl.secondsRemaining}s after 5 failed attempts.`
                      : 'Invalid administrator security key. Attempt logged.'
                  );
                }
              }}
              className="space-y-4"
            >
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3 text-xs">
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover"
                />
                <div className="min-w-0">
                  <div className="font-semibold truncate">{currentUser.name}</div>
                  <div className="text-slate-400 truncate">@{currentUser.username}</div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Administrator Security Key
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={securityKeyInput}
                    onChange={(e) => setSecurityKeyInput(e.target.value)}
                    disabled={rateLimit.locked}
                    placeholder="Enter administrator security PIN or key..."
                    className="w-full pl-9 pr-4 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white outline-hidden focus:border-blue-500"
                  />
                </div>
                {authError && <p className="text-xs text-red-400 mt-1.5">{authError}</p>}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rateLimit.locked}
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  Verify &amp; Enter Suite
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Live badge counts for header & sidebar
  const pendingReportsCount = db
    .getModerationReports()
    .filter((r) => r.status === 'pending').length;
  const pendingPaymentsCount = db
    .getPaymentRequests()
    .filter((r) => r.status === 'pending').length;
  const unresolvedSecurityCount = db
    .getSecurityAlerts()
    .filter((a) => !a.resolved).length;
  const totalAdminAlerts = pendingReportsCount + pendingPaymentsCount + unresolvedSecurityCount;

  // Global Admin Search results
  const qLower = globalQuery.trim().toLowerCase();
  const globalMatches = !qLower
    ? { modules: [], users: [], posts: [], payments: [] }
    : {
        modules: ADMIN_SIDEBAR_SECTIONS.flatMap((sec) =>
          sec.items
            .filter(
              (it) =>
                it.label.toLowerCase().includes(qLower) ||
                sec.label.toLowerCase().includes(qLower)
            )
            .map((it) => ({ sectionId: sec.id, sectionLabel: sec.label, item: it }))
        ).slice(0, 5),
        users: db
          .getAdminSafeUsers()
          .filter(
            (u) =>
              u.name.toLowerCase().includes(qLower) ||
              u.username.toLowerCase().includes(qLower) ||
              u.id.toLowerCase().includes(qLower)
          )
          .slice(0, 4),
        posts: db
          .adminGetAllPosts()
          .filter((p) => p.content.toLowerCase().includes(qLower) || p.id.includes(qLower))
          .slice(0, 3),
        payments: db
          .getPaymentRequests()
          .filter(
            (pay) =>
              pay.transactionId.toLowerCase().includes(qLower) ||
              pay.userName.toLowerCase().includes(qLower)
          )
          .slice(0, 3),
      };

  const currentSectionObj =
    ADMIN_SIDEBAR_SECTIONS.find((s) => s.id === activeSection) || ADMIN_SIDEBAR_SECTIONS[0];
  const currentSubObj =
    currentSectionObj.items.find((i) => i.id === activeSubView) || currentSectionObj.items[0];

  const renderSidebarNav = (mobile = false) => (
    <div className="flex flex-col h-full bg-[#0B1426] text-slate-200 select-none">
      {/* Brand Header */}
      <div className="h-16 px-4 border-b border-slate-800/80 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1877F2] flex items-center justify-center text-white font-black text-base shrink-0">
            J
          </div>
          {(!isSidebarCollapsed || mobile) && (
            <div className="min-w-0">
              <div className="font-bold text-sm text-white truncate">Juktora Admin</div>
              <div className="text-[11px] text-slate-400 truncate">Business &amp; Safety Suite</div>
            </div>
          )}
        </div>
        {mobile ? (
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((prev) => !prev)}
            title={isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 cursor-pointer"
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Scrollable Navigation Sections */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
        {ADMIN_SIDEBAR_SECTIONS.map((sec) => {
          const IconComp = SECTION_ICONS[sec.iconName] || LayoutDashboard;
          const isSecActive = activeSection === sec.id;
          const isExpanded = expandedSections[sec.id];
          const badgeVal =
            sec.id === 'moderation'
              ? pendingReportsCount
              : sec.id === 'business'
              ? pendingPaymentsCount
              : sec.id === 'security'
              ? unresolvedSecurityCount
              : 0;

          return (
            <div key={sec.id}>
              <button
                type="button"
                onClick={() => {
                  if (isSidebarCollapsed && !mobile) {
                    navigateTo(sec.id, sec.items[0].id);
                  } else {
                    setExpandedSections((prev) => ({ ...prev, [sec.id]: !prev[sec.id] }));
                    if (!isSecActive) {
                      setActiveSection(sec.id);
                      setActiveSubView(sec.items[0].id);
                    }
                  }
                }}
                title={sec.label}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  isSecActive
                    ? 'bg-blue-600/20 text-white'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <IconComp
                    className={`w-4 h-4 shrink-0 ${
                      isSecActive ? 'text-blue-400' : 'text-slate-400'
                    }`}
                  />
                  {(!isSidebarCollapsed || mobile) && (
                    <span className="truncate">{sec.label}</span>
                  )}
                </div>
                {(!isSidebarCollapsed || mobile) && (
                  <div className="flex items-center gap-1.5">
                    {badgeVal > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-amber-400">
                        {badgeVal}
                      </span>
                    )}
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                    )}
                  </div>
                )}
              </button>

              {(!isSidebarCollapsed || mobile) && isExpanded && (
                <div className="mt-1 ml-4 pl-3 border-l border-slate-800 space-y-0.5">
                  {sec.items.map((item) => {
                    const hasPerm =
                      !item.requiredPermission ||
                      db.hasAdminPermission(item.requiredPermission);
                    const isSubActive = isSecActive && activeSubView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!hasPerm}
                        onClick={() => navigateTo(sec.id, item.id)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                          !hasPerm
                            ? 'opacity-40 cursor-not-allowed text-slate-500'
                            : isSubActive
                            ? 'bg-blue-600 text-white font-semibold cursor-pointer'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800/50 cursor-pointer'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom Return to Public Website Action */}
      <div className="p-3 border-t border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 px-3 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {(!isSidebarCollapsed || mobile) && <span>Exit to Public Website</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={`fixed inset-0 z-70 flex overflow-hidden font-sans ${
        isDark ? 'bg-[#0F172A] text-slate-100 dark' : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      {/* Desktop Collapsible Midnight Navy Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 border-r border-slate-800 ${
          isSidebarCollapsed ? 'w-18' : 'w-68'
        }`}
      >
        {renderSidebarNav(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-80 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">{renderSidebarNav(true)}</div>
          <div
            onClick={() => setIsMobileSidebarOpen(false)}
            className="flex-1 bg-slate-950/60 backdrop-blur-xs"
          />
        </div>
      )}

      {/* Main Workspace Container */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Enterprise Navigation Bar */}
        <header
          className={`h-16 px-4 sm:px-6 border-b flex items-center justify-between gap-4 shrink-0 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90'
          }`}
        >
          {/* Left: Mobile Menu + Breadcrumbs */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-slate-500/10 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-500 truncate hidden sm:inline">
                {currentSectionObj.label}
              </span>
              <span className="text-slate-400 hidden sm:inline">/</span>
              <span className="font-semibold truncate">{currentSubObj?.label}</span>
            </nav>
          </div>

          {/* Center: Global Admin Search */}
          <div className="relative flex-1 max-w-md hidden md:block">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalQuery}
              onFocus={() => setShowGlobalSearch(true)}
              onChange={(e) => {
                setGlobalQuery(e.target.value);
                setShowGlobalSearch(true);
              }}
              placeholder="Search modules, users, posts, or TrxID..."
              className={`w-full pl-9 pr-8 py-2 rounded-lg border text-xs outline-hidden focus:border-blue-500 ${
                isDark
                  ? 'bg-slate-950 border-slate-800 text-white placeholder-slate-500'
                  : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
              }`}
            />
            {globalQuery && (
              <button
                type="button"
                onClick={() => {
                  setGlobalQuery('');
                  setShowGlobalSearch(false);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {showGlobalSearch && qLower && (
              <div
                className={`absolute top-11 left-0 right-0 rounded-xl border shadow-2xl p-3 z-50 space-y-3 text-xs max-h-96 overflow-y-auto ${
                  isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                }`}
              >
                {globalMatches.modules.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold text-slate-400 px-2 mb-1">
                      Admin Modules
                    </div>
                    {globalMatches.modules.map((m) => (
                      <button
                        key={`${m.sectionId}-${m.item.id}`}
                        type="button"
                        onClick={() => navigateTo(m.sectionId, m.item.id)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-600/10 flex justify-between cursor-pointer"
                      >
                        <span className="font-medium">{m.item.label}</span>
                        <span className="text-slate-400">{m.sectionLabel}</span>
                      </button>
                    ))}
                  </div>
                )}

                {globalMatches.users.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold text-slate-400 px-2 mb-1">
                      Users
                    </div>
                    {globalMatches.users.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => navigateTo('users', 'all_users')}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-600/10 flex justify-between cursor-pointer"
                      >
                        <span className="font-medium">{u.name}</span>
                        <span className="text-slate-400">@{u.username}</span>
                      </button>
                    ))}
                  </div>
                )}

                {globalMatches.payments.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold text-slate-400 px-2 mb-1">
                      Transactions
                    </div>
                    {globalMatches.payments.map((pay) => (
                      <button
                        key={pay.id}
                        type="button"
                        onClick={() => navigateTo('business', 'transactions')}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-600/10 flex justify-between cursor-pointer"
                      >
                        <span className="font-mono font-semibold">{pay.transactionId}</span>
                        <span className="text-slate-400">{pay.userName}</span>
                      </button>
                    ))}
                  </div>
                )}

                {globalMatches.modules.length === 0 &&
                  globalMatches.users.length === 0 &&
                  globalMatches.posts.length === 0 &&
                  globalMatches.payments.length === 0 && (
                    <div className="p-3 text-center text-slate-500">
                      No matching admin modules or records for &ldquo;{globalQuery}&rdquo;
                    </div>
                  )}
              </div>
            )}
          </div>

          {/* Right Controls: Theme Toggle, Alerts Dropdown, Admin Profile Menu */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Workspace Light / Dark Toggle */}
            <button
              type="button"
              onClick={() =>
                db.setAdminWorkspaceTheme(adminTheme === 'light' ? 'dark' : 'light')
              }
              title={`Switch to ${adminTheme === 'light' ? 'Dark' : 'Light'} Workspace`}
              className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-amber-400 hover:bg-slate-700'
                  : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Admin Alerts Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotifDropdown((p) => !p);
                  setShowProfileDropdown(false);
                }}
                className={`relative p-2 rounded-lg border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Bell className="w-4 h-4" />
                {totalAdminAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {totalAdminAlerts}
                  </span>
                )}
              </button>

              {showNotifDropdown && (
                <div
                  className={`absolute right-0 top-11 w-80 rounded-xl border shadow-2xl p-4 z-50 space-y-3 text-xs ${
                    isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="font-bold text-sm">Administrative Action Queue</div>
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => navigateTo('moderation', 'pending_reports')}
                      className="w-full p-2.5 rounded-lg hover:bg-blue-600/10 flex items-center justify-between cursor-pointer"
                    >
                      <span>Pending Moderation Reports</span>
                      <span className="font-mono font-bold tabular-nums">
                        {pendingReportsCount}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('business', 'transactions')}
                      className="w-full p-2.5 rounded-lg hover:bg-blue-600/10 flex items-center justify-between cursor-pointer"
                    >
                      <span>Pending Payment TrxIDs</span>
                      <span className="font-mono font-bold tabular-nums">
                        {pendingPaymentsCount}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('security', 'security_alerts')}
                      className="w-full p-2.5 rounded-lg hover:bg-blue-600/10 flex items-center justify-between cursor-pointer"
                    >
                      <span>Unresolved Security Alerts</span>
                      <span className="font-mono font-bold tabular-nums">
                        {unresolvedSecurityCount}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Admin Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowProfileDropdown((p) => !p);
                  setShowNotifDropdown(false);
                }}
                className={`flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl border cursor-pointer ${
                  isDark
                    ? 'bg-slate-800/80 border-slate-700 hover:bg-slate-800'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover"
                />
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-semibold leading-tight truncate max-w-28">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                    {ADMIN_ROLE_LABELS[effectiveRole!].title}
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {showProfileDropdown && (
                <div
                  className={`absolute right-0 top-12 w-64 rounded-xl border shadow-2xl p-3 z-50 space-y-2 text-xs ${
                    isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="px-2 py-1.5 border-b border-slate-200/70 dark:border-slate-800">
                    <div className="font-bold text-sm">{currentUser.name}</div>
                    <div className="text-slate-500">
                      Role: {ADMIN_ROLE_LABELS[effectiveRole!].title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('security', 'role_permission_management')}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-blue-600/10 font-medium cursor-pointer"
                  >
                    Roles &amp; Permissions Matrix
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('security', 'audit_logs')}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-blue-600/10 font-medium cursor-pointer"
                  >
                    View Security Audit Logs
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('settings', 'backup_status')}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-blue-600/10 font-medium cursor-pointer"
                  >
                    Export Database Backup
                  </button>
                  <div className="border-t border-slate-200/70 dark:border-slate-800 pt-1">
                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full text-left px-2.5 py-2 rounded-lg text-blue-600 dark:text-blue-400 font-semibold hover:bg-blue-600/10 cursor-pointer"
                    >
                      Return to Public Website
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto">
            {activeSection === 'dashboard' && (
              <DashboardModule
                subView={activeSubView}
                isDark={isDark}
                onNavigate={navigateTo}
              />
            )}
            {activeSection === 'users' && (
              <UsersModule
                subView={activeSubView}
                isDark={isDark}
                onNotify={triggerToast}
              />
            )}
            {activeSection === 'content' && (
              <ContentModule
                subView={activeSubView}
                isDark={isDark}
                onNotify={triggerToast}
              />
            )}
            {activeSection === 'pages' && (
              <PagesGroupsModule
                mode="pages"
                subView={activeSubView}
                isDark={isDark}
                onNotify={triggerToast}
              />
            )}
            {activeSection === 'groups' && (
              <PagesGroupsModule
                mode="groups"
                subView={activeSubView}
                isDark={isDark}
                onNotify={triggerToast}
              />
            )}
            {activeSection === 'communication' && (
              <CommunicationBusinessModule
                mode="communication"
                subView={activeSubView}
                isDark={isDark}
                onNotify={triggerToast}
              />
            )}
            {activeSection === 'business' && (
              <CommunicationBusinessModule
                mode="business"
                subView={activeSubView}
                isDark={isDark}
                onNotify={triggerToast}
              />
            )}
            {activeSection === 'moderation' && (
              <ReportsModerationModule
                subView={activeSubView}
                isDark={isDark}
                onNotify={triggerToast}
              />
            )}
            {activeSection === 'analytics' && (
              <AnalyticsSecuritySettingsModule
                mode="analytics"
                subView={activeSubView}
                isDark={isDark}
                onNotify={triggerToast}
              />
            )}
            {activeSection === 'security' && (
              <AnalyticsSecuritySettingsModule
                mode="security"
                subView={activeSubView}
                isDark={isDark}
                onNotify={triggerToast}
              />
            )}
            {activeSection === 'settings' && (
              <AnalyticsSecuritySettingsModule
                mode="settings"
                subView={activeSubView}
                isDark={isDark}
                onNotify={triggerToast}
              />
            )}
          </div>
        </main>
      </div>

      {/* Feedback Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-90 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold ${
            toast.type === 'error'
              ? 'bg-red-600 border-red-500 text-white'
              : 'bg-slate-900 border-slate-700 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
};
