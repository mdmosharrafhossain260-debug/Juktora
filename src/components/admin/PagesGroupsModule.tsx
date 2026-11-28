import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Flag,
  Lock,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Group, Page } from '../../types';
import { db } from '../../services/db';
import { formatDateTime } from './adminConfig';
import {
  ActionReasonModal,
  EmptyWorkspaceState,
  KpiStatCard,
  WorkspaceSectionHeader,
} from './AdminSharedUI';

interface PagesGroupsModuleProps {
  mode: 'pages' | 'groups';
  subView: string;
  isDark: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const PagesGroupsModule: React.FC<PagesGroupsModuleProps> = ({
  mode,
  subView,
  isDark,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [newAdminUserId, setNewAdminUserId] = useState('');

  const [pendingAction, setPendingAction] = useState<{
    entityType: 'page' | 'group';
    id: string;
    name: string;
    op: 'verify_page' | 'unverify_page' | 'restrict' | 'unrestrict';
  } | null>(null);

  const safeUsers = db.getAdminSafeUsers();
  const allPages = db.adminGetAllPages();
  const allGroups = db.adminGetAllGroups();
  const allPosts = db.adminGetAllPosts();
  const reports = db.getModerationReports();

  const getUserName = (uid?: string) =>
    (uid && safeUsers.find((u) => u.id === uid)?.name) || uid || 'Platform Creator';

  // =========================================================================
  // PAGES MANAGEMENT
  // =========================================================================
  if (mode === 'pages') {
    const pageReports = reports.filter((r) => r.targetType === 'page');
    const filteredPages = allPages.filter((p) => {
      if (subView === 'page_verification' && !p.isVerified && p.verificationStatus !== 'pending') {
        // Show all pages in verification tab so admins can grant/revoke verification, prioritizing pending
      }
      if (subView === 'page_restrictions' && !p.isRestricted) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });

    const activePage: Page | null =
      allPages.find((p) => p.id === selectedPageId) ||
      (subView === 'page_details' || subView === 'page_admins' ? allPages[0] || null : null);

    if (subView === 'page_reports') {
      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title="Reported Pages"
            subtitle="Investigate reports filed against public Pages and enforce restrictions where warranted."
            isDark={isDark}
          />
          {pageReports.length === 0 ? (
            <EmptyWorkspaceState
              title="No page reports submitted"
              description="Reports submitted via the 'Report page' option on any Page appear here."
              isDark={isDark}
            />
          ) : (
            <div
              className={`rounded-xl border divide-y ${
                isDark
                  ? 'bg-slate-900 border-slate-800 divide-slate-800'
                  : 'bg-white border-slate-200 divide-slate-200'
              }`}
            >
              {pageReports.map((rep) => (
                <div key={rep.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-sm">{rep.targetLabel}</div>
                    <div className="text-slate-500 mt-0.5">
                      {rep.category} · Reported by {rep.reporterName} · {formatDateTime(rep.createdAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPendingAction({
                          entityType: 'page',
                          id: rep.targetId,
                          name: rep.targetLabel,
                          op: 'restrict',
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                    >
                      Restrict Page
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title={
            subView === 'page_verification'
              ? 'Page Verification Center'
              : subView === 'page_admins'
              ? 'Page Ownership & Administrators'
              : subView === 'page_restrictions'
              ? 'Restricted Pages'
              : 'Pages Management & Analytics'
          }
          subtitle="Manage creator and brand Pages, verify official entities, inspect administrators, and review Page reach."
          isDark={isDark}
        />

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <KpiStatCard
            label="Total Pages"
            value={allPages.length}
            subtext="Created across platform"
            icon={<Flag className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Verified Pages"
            value={allPages.filter((p) => p.isVerified).length}
            subtext="Official badge enabled"
            icon={<ShieldCheck className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Restricted Pages"
            value={allPages.filter((p) => p.isRestricted).length}
            subtext="Hidden from public feed"
            icon={<ShieldAlert className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Total Page Followers"
            value={allPages.reduce((s, p) => s + (p.followersCount || 0), 0)}
            subtext="Combined audience reach"
            icon={<Users className="w-4 h-4" />}
            isDark={isDark}
          />
        </div>

        {/* Search */}
        <div
          className={`rounded-xl border p-4 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Pages by name, category, or Page ID..."
              className={`w-full pl-9 pr-4 py-2 rounded-lg border text-xs sm:text-sm outline-hidden ${
                isDark
                  ? 'bg-slate-950 border-slate-800 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div
            className={`${
              activePage ? 'xl:col-span-2' : 'xl:col-span-3'
            } rounded-xl border overflow-hidden ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            {filteredPages.length === 0 ? (
              <div className="p-8">
                <EmptyWorkspaceState
                  title="No Pages found"
                  description="Pages created by users in the Pages tab appear here automatically."
                  isDark={isDark}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead
                    className={`border-b ${
                      isDark
                        ? 'bg-slate-950/60 border-slate-800 text-slate-400'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <tr>
                      <th className="px-4 py-3 font-semibold">Page</th>
                      <th className="px-4 py-3 font-semibold">Owner</th>
                      <th className="px-4 py-3 font-semibold">Followers · Posts</th>
                      <th className="px-4 py-3 font-semibold">Governance Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {filteredPages.map((pg) => {
                      const postCount = allPosts.filter((p) => p.pageId === pg.id).length;
                      return (
                        <tr key={pg.id}>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={pg.avatarUrl}
                                alt={pg.name}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover"
                              />
                              <div>
                                <div className="font-semibold flex items-center gap-1.5">
                                  <span>{pg.name}</span>
                                  {pg.isVerified && (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-500" />
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500">{pg.category}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-500">{getUserName(pg.ownerId)}</td>
                          <td className="px-4 py-3 font-mono tabular-nums">
                            {pg.followersCount} followers · {postCount} posts
                          </td>
                          <td className="px-4 py-3">
                            {pg.isRestricted ? (
                              <span className="text-red-500 font-semibold">Restricted</span>
                            ) : pg.isVerified ? (
                              <span className="text-blue-600 dark:text-blue-400 font-semibold">
                                Verified Official
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                Standard Active
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right space-x-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedPageId(pg.id)}
                              className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                                isDark
                                  ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                                  : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              Inspect
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({
                                  entityType: 'page',
                                  id: pg.id,
                                  name: pg.name,
                                  op: pg.isVerified ? 'unverify_page' : 'verify_page',
                                })
                              }
                              className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                            >
                              {pg.isVerified ? 'Unverify' : 'Verify'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({
                                  entityType: 'page',
                                  id: pg.id,
                                  name: pg.name,
                                  op: pg.isRestricted ? 'unrestrict' : 'restrict',
                                })
                              }
                              className={`px-2.5 py-1 rounded-md font-semibold text-white cursor-pointer ${
                                pg.isRestricted
                                  ? 'bg-emerald-600 hover:bg-emerald-700'
                                  : 'bg-amber-600 hover:bg-amber-700'
                              }`}
                            >
                              {pg.isRestricted ? 'Restore' : 'Restrict'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Page Details & Admins Inspector */}
          {activePage && (
            <div
              className={`rounded-xl border p-5 space-y-4 h-fit ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">Page Details &amp; Admins</h3>
                <button
                  type="button"
                  onClick={() => setSelectedPageId(null)}
                  className="p-1 rounded-lg hover:bg-slate-500/10 cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>
              <div className="flex items-center gap-3">
                <img
                  src={activePage.avatarUrl}
                  alt={activePage.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover"
                />
                <div>
                  <div className="font-bold text-sm">{activePage.name}</div>
                  <div className="text-xs text-slate-500">{activePage.category}</div>
                </div>
              </div>
              <p className="text-xs text-slate-500">{activePage.description || 'No description'}</p>
              <div className="space-y-1.5 text-xs border-t border-b border-slate-200/70 dark:border-slate-800 py-3">
                <div className="flex justify-between">
                  <span className="text-slate-500">Primary Owner</span>
                  <span className="font-medium">{getUserName(activePage.ownerId)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Followers / Likes</span>
                  <span className="tabular-nums">
                    {activePage.followersCount} / {activePage.likesCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Monetization</span>
                  <span>{activePage.isMonetized ? 'Enabled' : 'Not enrolled'}</span>
                </div>
              </div>

              {/* Page Administrators */}
              <div>
                <h4 className="text-xs font-semibold mb-2">Assigned Page Administrators</h4>
                <div className="space-y-1.5 mb-3">
                  {Array.from(
                    new Set([
                      ...(activePage.ownerId ? [activePage.ownerId] : []),
                      ...(activePage.adminIds || []),
                    ])
                  ).map((aid) => (
                    <div
                      key={aid}
                      className={`px-3 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                        isDark ? 'bg-slate-950' : 'bg-slate-50'
                      }`}
                    >
                      <span>{getUserName(aid)}</span>
                      <span className="text-[11px] text-slate-500">
                        {aid === activePage.ownerId ? 'Owner' : 'Admin'}
                      </span>
                    </div>
                  ))}
                </div>
                {safeUsers.length > 0 && (
                  <div className="flex gap-2">
                    <select
                      value={newAdminUserId}
                      onChange={(e) => setNewAdminUserId(e.target.value)}
                      className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs outline-hidden ${
                        isDark
                          ? 'bg-slate-950 border-slate-700 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`}
                    >
                      <option value="">Add Page Admin...</option>
                      {safeUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} (@{u.username})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newAdminUserId) return;
                        const nextAdmins = Array.from(
                          new Set([...(activePage.adminIds || []), newAdminUserId])
                        );
                        const res = db.adminUpdatePageGovernance(
                          activePage.id,
                          { adminIds: nextAdmins },
                          `Added ${getUserName(newAdminUserId)} as Page administrator`
                        );
                        if (res.success) {
                          setNewAdminUserId('');
                          onNotify('Page administrator added.');
                        } else {
                          onNotify(res.error || 'Error', 'error');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <ActionReasonModal
          isOpen={Boolean(pendingAction)}
          title={
            pendingAction?.op === 'verify_page'
              ? `Verify ${pendingAction.name}`
              : pendingAction?.op === 'unverify_page'
              ? `Revoke Verification for ${pendingAction.name}`
              : pendingAction?.op === 'restrict'
              ? `Restrict ${pendingAction.name}`
              : `Lift Restriction on ${pendingAction?.name}`
          }
          description="Provide an audit reason for this Page governance update."
          confirmLabel="Confirm Page Action"
          variant={pendingAction?.op === 'restrict' ? 'warning' : 'primary'}
          isDark={isDark}
          onClose={() => setPendingAction(null)}
          onConfirm={({ reason }) => {
            if (!pendingAction) return;
            const updates =
              pendingAction.op === 'verify_page'
                ? { isVerified: true, verificationStatus: 'verified' as const }
                : pendingAction.op === 'unverify_page'
                ? { isVerified: false, verificationStatus: 'none' as const }
                : pendingAction.op === 'restrict'
                ? { isRestricted: true, restrictionReason: reason }
                : { isRestricted: false, restrictionReason: undefined };
            const res = db.adminUpdatePageGovernance(pendingAction.id, updates, reason);
            setPendingAction(null);
            if (res.success) onNotify('Page governance updated.');
            else onNotify(res.error || 'Action failed.', 'error');
          }}
        />
      </div>
    );
  }

  // =========================================================================
  // GROUPS MANAGEMENT
  // =========================================================================
  const groupReports = reports.filter((r) => r.targetType === 'group');
  const filteredGroups = allGroups.filter((g) => {
    if (subView === 'membership_requests' && (!g.pendingMemberIds || g.pendingMemberIds.length === 0)) {
      // Still allow viewing groups if none have pending requests, or filter when requests exist
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return g.name.toLowerCase().includes(q) || g.category.toLowerCase().includes(q);
  });

  const activeGroup: Group | null =
    allGroups.find((g) => g.id === selectedGroupId) || allGroups[0] || null;

  if (subView === 'group_reports') {
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Reported Community Groups"
          subtitle="Review group-level policy reports and restrict non-compliant groups."
          isDark={isDark}
        />
        {groupReports.length === 0 ? (
          <EmptyWorkspaceState
            title="No group reports pending"
            description="Reports targeting community groups appear here for moderator investigation."
            isDark={isDark}
          />
        ) : (
          <div
            className={`rounded-xl border divide-y ${
              isDark
                ? 'bg-slate-900 border-slate-800 divide-slate-800'
                : 'bg-white border-slate-200 divide-slate-200'
            }`}
          >
            {groupReports.map((rep) => (
              <div key={rep.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold text-sm">{rep.targetLabel}</div>
                  <div className="text-slate-500 mt-0.5">
                    {rep.category} · By {rep.reporterName} · {formatDateTime(rep.createdAt)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPendingAction({
                      entityType: 'group',
                      id: rep.targetId,
                      name: rep.targetLabel,
                      op: 'restrict',
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                >
                  Restrict Group
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <WorkspaceSectionHeader
        title={
          subView === 'group_members'
            ? 'Group Membership Directory'
            : subView === 'group_admins'
            ? 'Group Administrators'
            : subView === 'membership_requests'
            ? 'Pending Group Membership Requests'
            : subView === 'group_moderation'
            ? 'Group Content & Restrictions'
            : 'Groups Management & Analytics'
        }
        subtitle="Manage public and private communities, inspect group administrators and members, and moderate group activity."
        isDark={isDark}
      />

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <KpiStatCard
          label="Total Groups"
          value={allGroups.length}
          subtext={`${allGroups.filter((g) => g.privacy === 'private').length} private communities`}
          icon={<Users className="w-4 h-4" />}
          isDark={isDark}
        />
        <KpiStatCard
          label="Total Group Memberships"
          value={allGroups.reduce((s, g) => s + g.memberIds.length, 0)}
          subtext="Across all active groups"
          icon={<UserPlus className="w-4 h-4" />}
          isDark={isDark}
        />
        <KpiStatCard
          label="Pending Join Requests"
          value={allGroups.reduce((s, g) => s + (g.pendingMemberIds?.length || 0), 0)}
          subtext="Awaiting admin approval"
          icon={<Lock className="w-4 h-4" />}
          isDark={isDark}
        />
        <KpiStatCard
          label="Group Posts Published"
          value={allPosts.filter((p) => Boolean(p.groupId)).length}
          subtext={`${allGroups.filter((g) => g.isRestricted).length} restricted groups`}
          icon={<ShieldAlert className="w-4 h-4" />}
          isDark={isDark}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div
          className={`${
            activeGroup ? 'xl:col-span-2' : 'xl:col-span-3'
          } rounded-xl border overflow-hidden ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          {filteredGroups.length === 0 ? (
            <div className="p-8">
              <EmptyWorkspaceState
                title="No community groups created yet"
                description="Groups created by members in the Groups tab appear here with full membership and moderation controls."
                isDark={isDark}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead
                  className={`border-b ${
                    isDark
                      ? 'bg-slate-950/60 border-slate-800 text-slate-400'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <tr>
                    <th className="px-4 py-3 font-semibold">Group</th>
                    <th className="px-4 py-3 font-semibold">Privacy</th>
                    <th className="px-4 py-3 font-semibold">Members · Admins</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {filteredGroups.map((grp) => (
                    <tr key={grp.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{grp.name}</div>
                        <div className="text-[11px] text-slate-500">{grp.category}</div>
                      </td>
                      <td className="px-4 py-3 capitalize">{grp.privacy}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        {grp.memberIds.length} members · {grp.adminIds.length} admins
                      </td>
                      <td className="px-4 py-3">
                        {grp.isRestricted ? (
                          <span className="text-red-500 font-semibold">Restricted</span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedGroupId(grp.id)}
                          className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                            isDark
                              ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          Manage
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingAction({
                              entityType: 'group',
                              id: grp.id,
                              name: grp.name,
                              op: grp.isRestricted ? 'unrestrict' : 'restrict',
                            })
                          }
                          className={`px-2.5 py-1 rounded-md font-semibold text-white cursor-pointer ${
                            grp.isRestricted
                              ? 'bg-emerald-600 hover:bg-emerald-700'
                              : 'bg-amber-600 hover:bg-amber-700'
                          }`}
                        >
                          {grp.isRestricted ? 'Restore' : 'Restrict'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {activeGroup && (
          <div
            className={`rounded-xl border p-5 space-y-4 h-fit ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <h3 className="font-bold text-sm">{activeGroup.name}</h3>
            <p className="text-xs text-slate-500">{activeGroup.description}</p>

            {/* Group Admins */}
            <div>
              <h4 className="text-xs font-semibold mb-1.5">
                Group Administrators ({activeGroup.adminIds.length})
              </h4>
              <div className="space-y-1">
                {activeGroup.adminIds.map((aid) => (
                  <div
                    key={aid}
                    className={`px-3 py-1.5 rounded-lg text-xs ${
                      isDark ? 'bg-slate-950' : 'bg-slate-50'
                    }`}
                  >
                    {getUserName(aid)}
                  </div>
                ))}
              </div>
            </div>

            {/* Pending Join Requests */}
            <div>
              <h4 className="text-xs font-semibold mb-1.5">
                Pending Membership Requests ({activeGroup.pendingMemberIds?.length || 0})
              </h4>
              {activeGroup.pendingMemberIds && activeGroup.pendingMemberIds.length > 0 ? (
                <div className="space-y-1.5">
                  {activeGroup.pendingMemberIds.map((uid) => (
                    <div
                      key={uid}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-500/10"
                    >
                      <span>{getUserName(uid)}</span>
                      <div className="space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextMembers = Array.from(
                              new Set([...activeGroup.memberIds, uid])
                            );
                            const nextPending = (activeGroup.pendingMemberIds || []).filter(
                              (x) => x !== uid
                            );
                            const res = db.adminUpdateGroupGovernance(
                              activeGroup.id,
                              { memberIds: nextMembers, pendingMemberIds: nextPending },
                              `Approved membership request for ${getUserName(uid)}`
                            );
                            if (res.success) onNotify('Member request approved.');
                          }}
                          className="text-emerald-600 font-semibold hover:underline cursor-pointer"
                        >
                          Approve
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No pending join requests.</p>
              )}
            </div>

            {/* Active Members */}
            <div>
              <h4 className="text-xs font-semibold mb-1.5">
                Group Members ({activeGroup.memberIds.length})
              </h4>
              <div className="max-h-36 overflow-y-auto space-y-1">
                {activeGroup.memberIds.map((uid) => (
                  <div
                    key={uid}
                    className="flex items-center justify-between text-xs py-1 border-b border-slate-200/50 dark:border-slate-800/60"
                  >
                    <span>{getUserName(uid)}</span>
                    {!activeGroup.adminIds.includes(uid) && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextMembers = activeGroup.memberIds.filter((x) => x !== uid);
                          const res = db.adminUpdateGroupGovernance(
                            activeGroup.id,
                            { memberIds: nextMembers },
                            `Removed ${getUserName(uid)} from group`
                          );
                          if (res.success) onNotify('Member removed from group.');
                        }}
                        className="text-red-500 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <ActionReasonModal
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.op === 'restrict'
            ? `Restrict ${pendingAction.name}`
            : `Restore ${pendingAction?.name}`
        }
        description="Restricted groups have their feed distributions paused until restored."
        confirmLabel="Confirm Group Action"
        variant={pendingAction?.op === 'restrict' ? 'warning' : 'primary'}
        isDark={isDark}
        onClose={() => setPendingAction(null)}
        onConfirm={({ reason }) => {
          if (!pendingAction) return;
          const res = db.adminUpdateGroupGovernance(
            pendingAction.id,
            {
              isRestricted: pendingAction.op === 'restrict',
              restrictionReason: pendingAction.op === 'restrict' ? reason : undefined,
            },
            reason
          );
          setPendingAction(null);
          if (res.success) onNotify('Group restriction updated.');
          else onNotify(res.error || 'Failed', 'error');
        }}
      />
    </div>
  );
};
