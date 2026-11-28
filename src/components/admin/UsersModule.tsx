import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Ban,
  CheckCircle2,
  Eye,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { AccountAppeal, AdminRoleType, SafeAdminUser, UserAccountStatus } from '../../types';
import { db, dbEventBus } from '../../services/db';
import { VerifiedBadge } from '../VerifiedBadge';
import {
  ADMIN_ROLE_LABELS,
  exportAuthorizedCsv,
  formatDateTime,
  formatShortDate,
} from './adminConfig';
import {
  ActionReasonModal,
  EmptyWorkspaceState,
  ExportCsvButton,
  TablePagination,
  WorkspaceSectionHeader,
} from './AdminSharedUI';

interface UsersModuleProps {
  subView: string;
  isDark: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const UsersModule: React.FC<UsersModuleProps> = ({ subView, isDark, onNotify }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | UserAccountStatus>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'user'>('all');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'friends' | 'warnings'>('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);

  // Action modal state
  const [pendingAction, setPendingAction] = useState<{
    type: 'warn' | 'suspend' | 'ban' | 'restore' | 'verify' | 'unverify' | 'bulk_warn' | 'bulk_suspend' | 'bulk_restore';
    targetUser?: SafeAdminUser;
  } | null>(null);

  // Appeal modal state
  const [appealDecisionModal, setAppealDecisionModal] = useState<{
    appeal: AccountAppeal;
    decision: 'approved' | 'rejected';
  } | null>(null);

  const [dbTick, setDbTick] = useState(0);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);

  useEffect(() => {
    void db.syncUsersNow(true);
    void db.syncFromServer(true);
    const unsub = dbEventBus.subscribe(() => setDbTick((n) => n + 1));
    const interval = window.setInterval(() => {
      void db.syncUsersNow(true);
    }, 3500);
    return () => {
      unsub();
      window.clearInterval(interval);
    };
  }, []);

  // Sync subView preset filters
  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
    void db.syncUsersNow(true);
    if (subView === 'verified_accounts') {
      setVerifiedFilter('verified');
      setStatusFilter('all');
    } else if (subView === 'suspended_accounts') {
      setStatusFilter('suspended');
      setVerifiedFilter('all');
    } else if (subView === 'banned_accounts') {
      setStatusFilter('banned');
      setVerifiedFilter('all');
    } else {
      setStatusFilter('all');
      setVerifiedFilter('all');
    }
  }, [subView]);

  const safeUsers = useMemo(() => db.getAdminSafeUsers(), [dbTick]);
  const allPosts = useMemo(() => db.adminGetAllPosts(), [dbTick]);
  const userReports = useMemo(
    () => db.getModerationReports().filter((r) => r.targetType === 'user'),
    [dbTick]
  );
  const accountAppeals = useMemo(() => db.getAccountAppeals(), [dbTick]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = safeUsers.filter((u) => {
      const effectiveStatus = u.accountStatus || 'active';
      if (statusFilter !== 'all' && effectiveStatus !== statusFilter) return false;
      if (roleFilter === 'admin' && u.role !== 'admin' && !u.adminRole) return false;
      if (roleFilter === 'user' && (u.role === 'admin' || Boolean(u.adminRole))) return false;
      if (verifiedFilter === 'verified' && !u.isVerified) return false;
      if (verifiedFilter === 'unverified' && u.isVerified) return false;

      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.phone && u.phone.toLowerCase().includes(q)) ||
        u.id.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'friends') return b.friendIds.length - a.friendIds.length;
      if (sortBy === 'warnings') return (b.warningsCount || 0) - (a.warningsCount || 0);
      const tA = new Date(a.createdAtIso || a.joinedDate).getTime() || 0;
      const tB = new Date(b.createdAtIso || b.joinedDate).getTime() || 0;
      return tB - tA;
    });
  }, [safeUsers, searchQuery, statusFilter, roleFilter, verifiedFilter, sortBy]);

  const paginatedUsers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, page, pageSize]);

  const inspectedUser = useMemo(
    () =>
      safeUsers.find((u) => u.id === inspectedUserId) ||
      (subView === 'user_profiles' ? filteredUsers[0] || null : null),
    [safeUsers, inspectedUserId, subView, filteredUsers]
  );

  const toggleSelectUser = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllOnPage = () => {
    const pageIds = paginatedUsers.map((u) => u.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleExportUsersCsv = () => {
    const res = exportAuthorizedCsv(
      `juktora_users_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'User ID',
        'Full Name',
        'Username',
        'Contact (Email/Phone)',
        'Status',
        'Verified',
        'Admin Role',
        'Friends',
        'Warnings',
        'Joined Date',
      ],
      filteredUsers.map((u) => [
        u.id,
        u.name,
        `@${u.username}`,
        u.email || u.phone || '—',
        u.accountStatus || 'active',
        u.isVerified ? u.verifiedBadgeType || 'blue' : 'no',
        u.adminRole || (u.role === 'admin' ? 'super_admin' : 'member'),
        u.friendIds.length,
        u.warningsCount || 0,
        u.joinedDate,
      ])
    );
    if (!res.success) onNotify(res.error || 'Export unauthorized', 'error');
    else onNotify(`Exported ${filteredUsers.length} user records (secrets redacted).`);
  };

  const executeConfirmedAction = (payload: {
    reason: string;
    suspendDays?: number;
    badgeType?: 'blue' | 'green' | 'red';
  }) => {
    if (!pendingAction) return;
    const { type, targetUser } = pendingAction;

    if (type === 'bulk_warn' || type === 'bulk_suspend' || type === 'bulk_restore') {
      const nextStatus: UserAccountStatus =
        type === 'bulk_warn' ? 'warned' : type === 'bulk_suspend' ? 'suspended' : 'active';
      let okCount = 0;
      let lastErr = '';
      selectedIds.forEach((uid) => {
        const res = db.adminSetUserStatus(uid, nextStatus, payload.reason, payload.suspendDays);
        if (res.success) okCount += 1;
        else if (res.error) lastErr = res.error;
      });
      setPendingAction(null);
      setSelectedIds([]);
      if (okCount > 0) onNotify(`Updated ${okCount} account(s) successfully.`);
      else onNotify(lastErr || 'Bulk action failed.', 'error');
      return;
    }

    if (!targetUser) return;

    if (type === 'verify' || type === 'unverify') {
      const res = db.adminSetUserVerification(
        targetUser.id,
        type === 'verify',
        payload.badgeType || 'blue',
        payload.reason
      );
      setPendingAction(null);
      if (res.success) {
        onNotify(
          type === 'verify'
            ? `Verification granted to ${targetUser.name}.`
            : `Verification revoked from ${targetUser.name}.`
        );
      } else {
        onNotify(res.error || 'Action failed.', 'error');
      }
      return;
    }

    const statusMap: Record<'warn' | 'suspend' | 'ban' | 'restore', UserAccountStatus> = {
      warn: 'warned',
      suspend: 'suspended',
      ban: 'banned',
      restore: 'active',
    };
    const res = db.adminSetUserStatus(
      targetUser.id,
      statusMap[type],
      payload.reason,
      payload.suspendDays
    );
    setPendingAction(null);
    if (res.success) {
      onNotify(`Account status for ${targetUser.name} updated to ${statusMap[type]}.`);
    } else {
      onNotify(res.error || 'Permission denied.', 'error');
    }
  };

  // Sub-view: User Reports
  if (subView === 'user_reports') {
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Reported User Accounts"
          subtitle="Investigate reports submitted against user profiles for impersonation, harassment, or policy violations."
          isDark={isDark}
        />
        {userReports.length === 0 ? (
          <EmptyWorkspaceState
            title="No user reports on file"
            description="Reports submitted via the 'Report profile' menu on user profiles appear here automatically."
            isDark={isDark}
          />
        ) : (
          <div
            className={`rounded-xl border overflow-hidden ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead
                  className={`border-b ${
                    isDark ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <tr>
                    <th className="px-4 py-3 font-semibold">Reported Account</th>
                    <th className="px-4 py-3 font-semibold">Reason Category</th>
                    <th className="px-4 py-3 font-semibold">Reporter</th>
                    <th className="px-4 py-3 font-semibold">Priority · Status</th>
                    <th className="px-4 py-3 font-semibold">Submitted</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {userReports.map((rep) => {
                    const targetU = safeUsers.find((u) => u.id === rep.targetId);
                    return (
                      <tr key={rep.id}>
                        <td className="px-4 py-3 font-semibold">{rep.targetLabel}</td>
                        <td className="px-4 py-3">
                          <div>{rep.category}</div>
                          {rep.details && <div className="text-slate-500 mt-0.5">{rep.details}</div>}
                        </td>
                        <td className="px-4 py-3 text-slate-500">{rep.reporterName}</td>
                        <td className="px-4 py-3 capitalize">
                          {rep.priority} · {rep.status.replace(/_/g, ' ')}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                          {formatDateTime(rep.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          {targetU && (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({ type: 'suspend', targetUser: targetU })
                              }
                              className="text-amber-600 hover:underline font-semibold cursor-pointer"
                            >
                              Suspend User
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const r = db.adminUpdateReport(rep.id, {
                                status: 'dismissed',
                                resolutionReason: 'Reviewed in User Reports',
                              });
                              if (r.success) onNotify('Report dismissed.');
                              else onNotify(r.error || 'Error', 'error');
                            }}
                            className="text-slate-500 hover:underline font-semibold cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <ActionReasonModal
          isOpen={Boolean(pendingAction)}
          title="Suspend Reported User"
          description="Specify suspension duration and audit reason."
          confirmLabel="Confirm Suspension"
          variant="warning"
          showSuspendDays
          isDark={isDark}
          onClose={() => setPendingAction(null)}
          onConfirm={executeConfirmedAction}
        />
      </div>
    );
  }

  // Sub-view: Account Appeals
  if (subView === 'account_appeals') {
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Account & Restriction Appeals"
          subtitle="Review user appeals for suspended or banned accounts. Approving an account appeal automatically restores active status."
          isDark={isDark}
        />

        {accountAppeals.length === 0 ? (
          <EmptyWorkspaceState
            title="No account appeals awaiting decision"
            description="When restricted members submit an appeal for review, their statement and case history appear here."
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
            {accountAppeals.map((app) => (
              <div key={app.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      {app.userName}
                    </span>
                    <span>·</span>
                    <span className="capitalize">Target: {app.targetType}</span>
                    <span>·</span>
                    <span className="capitalize">Status: {app.status}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{formatDateTime(app.createdAt)}</span>
                  </div>
                  <p className={`text-sm mt-1.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    &ldquo;{app.appealStatement}&rdquo;
                  </p>
                  {app.decisionNote && (
                    <p className="text-xs text-slate-500 mt-1">
                      Decision by {app.reviewedByName}: {app.decisionNote}
                    </p>
                  )}
                </div>
                {app.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAppealDecisionModal({ appeal: app, decision: 'approved' })}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Approve &amp; Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setAppealDecisionModal({ appeal: app, decision: 'rejected' })}
                      className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Reject Appeal
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <ActionReasonModal
          isOpen={Boolean(appealDecisionModal)}
          title={
            appealDecisionModal?.decision === 'approved'
              ? 'Approve Appeal & Restore Account'
              : 'Reject Account Appeal'
          }
          description={`Provide the official decision rationale for ${appealDecisionModal?.appeal.userName || 'this user'}.`}
          confirmLabel={
            appealDecisionModal?.decision === 'approved' ? 'Approve Appeal' : 'Reject Appeal'
          }
          variant={appealDecisionModal?.decision === 'approved' ? 'primary' : 'danger'}
          isDark={isDark}
          onClose={() => setAppealDecisionModal(null)}
          onConfirm={({ reason }) => {
            if (!appealDecisionModal) return;
            const res = db.adminResolveAppeal(
              appealDecisionModal.appeal.id,
              appealDecisionModal.decision,
              reason
            );
            setAppealDecisionModal(null);
            if (res.success) onNotify('Appeal decision recorded.');
            else onNotify(res.error || 'Failed to resolve appeal.', 'error');
          }}
        />
      </div>
    );
  }

  const headerTitles: Record<string, { title: string; subtitle: string }> = {
    all_users: {
      title: 'User Directory & Governance',
      subtitle: 'Search, inspect, verify, warn, suspend, or restore registered accounts. Passwords and auth secrets are strictly redacted.',
    },
    user_profiles: {
      title: 'User Profile Inspector',
      subtitle: 'Detailed account verification, activity footprint, warning history, and role metadata.',
    },
    verified_accounts: {
      title: 'Verified Accounts',
      subtitle: 'Manage Blue, Green, and Red verified badges across public figures, creators, and organizations.',
    },
    suspended_accounts: {
      title: 'Temporarily Suspended Accounts',
      subtitle: 'Accounts under time-bound suspension with scheduled or manual restoration controls.',
    },
    banned_accounts: {
      title: 'Permanently Banned Accounts',
      subtitle: 'Accounts removed from public access for severe Community Standards violations.',
    },
  };

  const currentHeader = headerTitles[subView] || headerTitles.all_users;

  return (
    <div className="space-y-6">
      <WorkspaceSectionHeader
        title={`${currentHeader.title} (${safeUsers.length})`}
        subtitle={currentHeader.subtitle}
        isDark={isDark}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={async () => {
                setIsSyncingCloud(true);
                await db.syncUsersNow(true);
                await db.syncFromServer(true);
                setDbTick((n) => n + 1);
                setIsSyncingCloud(false);
                onNotify(`Synced ${db.getAdminSafeUsers().length} accounts from Cloud Database.`);
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
              <span>{isSyncingCloud ? 'Syncing...' : 'Sync Users'}</span>
            </button>
            <ExportCsvButton label="Export Users CSV" onClick={handleExportUsersCsv} isDark={isDark} />
          </div>
        }
      />

      {/* Search & Filter Toolbar */}
      <div
        className={`rounded-xl border p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90 shadow-2xs'
        }`}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by full name, @username, email, phone, or user ID..."
            className={`w-full pl-9 pr-4 py-2 rounded-lg border text-xs sm:text-sm outline-hidden focus:border-blue-500 ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-white placeholder-slate-500'
                : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
            }`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as any);
              setPage(1);
            }}
            className={`px-3 py-2 rounded-lg border text-xs font-medium outline-hidden cursor-pointer ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-200'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="warned">Warned</option>
            <option value="suspended">Suspended</option>
            <option value="banned">Banned</option>
          </select>

          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as any);
              setPage(1);
            }}
            className={`px-3 py-2 rounded-lg border text-xs font-medium outline-hidden cursor-pointer ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-200'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <option value="all">All Roles</option>
            <option value="admin">Administrators</option>
            <option value="user">Standard Members</option>
          </select>

          <select
            value={verifiedFilter}
            onChange={(e) => {
              setVerifiedFilter(e.target.value as any);
              setPage(1);
            }}
            className={`px-3 py-2 rounded-lg border text-xs font-medium outline-hidden cursor-pointer ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-200'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <option value="all">All Verification</option>
            <option value="verified">Verified Only</option>
            <option value="unverified">Unverified Only</option>
          </select>

          <button
            type="button"
            onClick={() =>
              setSortBy((prev) =>
                prev === 'newest'
                  ? 'name'
                  : prev === 'name'
                  ? 'friends'
                  : prev === 'friends'
                  ? 'warnings'
                  : 'newest'
              )
            }
            className={`px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-200 hover:bg-slate-800'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Sort: {sortBy}</span>
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            isDark ? 'bg-blue-950/30 border-blue-800/60' : 'bg-blue-50 border-blue-200'
          }`}
        >
          <span className="text-xs font-semibold tabular-nums">
            {selectedIds.length} account(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPendingAction({ type: 'bulk_warn' })}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
            >
              Issue Warning
            </button>
            <button
              type="button"
              onClick={() => setPendingAction({ type: 'bulk_suspend' })}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
            >
              Suspend Selected
            </button>
            <button
              type="button"
              onClick={() => setPendingAction({ type: 'bulk_restore' })}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              Restore Active
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1.5 text-xs text-slate-500 hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Main Content Layout: Table + Optional Profile Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div
          className={`${
            inspectedUser ? 'xl:col-span-2' : 'xl:col-span-3'
          } rounded-xl border overflow-hidden ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90 shadow-2xs'
          }`}
        >
          {filteredUsers.length === 0 ? (
            <div className="p-8">
              <EmptyWorkspaceState
                title="No matching user accounts"
                description="No registered users match the active search query or status filters."
                isDark={isDark}
              />
            </div>
          ) : (
            <>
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
                      <th className="px-4 py-3 w-8">
                        <input
                          type="checkbox"
                          checked={
                            paginatedUsers.length > 0 &&
                            paginatedUsers.every((u) => selectedIds.includes(u.id))
                          }
                          onChange={toggleSelectAllOnPage}
                          className="accent-blue-600 cursor-pointer"
                        />
                      </th>
                      <th className="px-4 py-3 font-semibold">User</th>
                      <th className="px-4 py-3 font-semibold">Contact &amp; Role</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Joined</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {paginatedUsers.map((u) => {
                      const status = u.accountStatus || 'active';
                      const effectiveRole: AdminRoleType | null =
                        u.adminRole || (u.role === 'admin' ? 'super_admin' : null);
                      return (
                        <tr
                          key={u.id}
                          className={`transition-colors ${
                            inspectedUser?.id === u.id
                              ? isDark
                                ? 'bg-blue-950/20'
                                : 'bg-blue-50/60'
                              : isDark
                              ? 'hover:bg-slate-800/40'
                              : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(u.id)}
                              onChange={() => toggleSelectUser(u.id)}
                              className="accent-blue-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setInspectedUserId(u.id)}
                              className="flex items-center gap-3 text-left cursor-pointer"
                            >
                              <img
                                src={u.avatar}
                                alt={u.name}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <div
                                  className={`font-semibold truncate flex items-center gap-1 ${
                                    isDark ? 'text-white' : 'text-slate-900'
                                  }`}
                                >
                                  <span>{u.name}</span>
                                  {u.isVerified && (
                                    <VerifiedBadge
                                      type={u.verifiedBadgeType || 'blue'}
                                      size="sm"
                                    />
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  @{u.username} · ID: {u.id.slice(0, 12)}
                                </div>
                              </div>
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <div className={isDark ? 'text-slate-300' : 'text-slate-700'}>
                              {u.email || u.phone || '—'}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {effectiveRole
                                ? ADMIN_ROLE_LABELS[effectiveRole].title
                                : 'Community Member'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div
                              className={`font-semibold capitalize ${
                                status === 'banned'
                                  ? 'text-red-500'
                                  : status === 'suspended'
                                  ? 'text-amber-500'
                                  : status === 'warned'
                                  ? 'text-orange-500'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {status}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {u.warningsCount || 0} warning(s)
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                            {formatShortDate(u.createdAtIso || u.joinedDate)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectedUserId(u.id)}
                                title="Inspect Profile"
                                className={`p-1.5 rounded-lg border cursor-pointer ${
                                  isDark
                                    ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                                    : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {!u.isVerified ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingAction({ type: 'verify', targetUser: u })
                                  }
                                  title="Verify User"
                                  className={`p-1.5 rounded-lg border cursor-pointer ${
                                    isDark
                                      ? 'border-slate-700 text-blue-400 hover:bg-slate-800'
                                      : 'border-slate-200 text-blue-600 hover:bg-blue-50'
                                  }`}
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingAction({ type: 'unverify', targetUser: u })
                                  }
                                  title="Revoke Verification"
                                  className={`p-1.5 rounded-lg border cursor-pointer ${
                                    isDark
                                      ? 'border-slate-700 text-slate-400 hover:bg-slate-800'
                                      : 'border-slate-200 text-slate-500 hover:bg-slate-100'
                                  }`}
                                >
                                  <UserX className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {status === 'active' || status === 'warned' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingAction({ type: 'suspend', targetUser: u })
                                    }
                                    title="Suspend Account"
                                    className={`p-1.5 rounded-lg border cursor-pointer ${
                                      isDark
                                        ? 'border-slate-700 text-amber-400 hover:bg-slate-800'
                                        : 'border-slate-200 text-amber-600 hover:bg-amber-50'
                                    }`}
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingAction({ type: 'ban', targetUser: u })}
                                    title="Ban Account"
                                    className={`p-1.5 rounded-lg border cursor-pointer ${
                                      isDark
                                        ? 'border-slate-700 text-red-400 hover:bg-slate-800'
                                        : 'border-slate-200 text-red-600 hover:bg-red-50'
                                    }`}
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingAction({ type: 'restore', targetUser: u })
                                  }
                                  title="Restore Account"
                                  className={`p-1.5 rounded-lg border cursor-pointer ${
                                    isDark
                                      ? 'border-slate-700 text-emerald-400 hover:bg-slate-800'
                                      : 'border-slate-200 text-emerald-600 hover:bg-emerald-50'
                                  }`}
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <TablePagination
                totalItems={filteredUsers.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                isDark={isDark}
              />
            </>
          )}
        </div>

        {/* User Profile Inspector Drawer / Column */}
        {inspectedUser && (
          <div
            className={`rounded-xl border p-5 space-y-5 h-fit ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90 shadow-2xs'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={inspectedUser.avatar}
                  alt={inspectedUser.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover"
                />
                <div>
                  <h3
                    className={`font-bold text-base flex items-center gap-1.5 ${
                      isDark ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    <span>{inspectedUser.name}</span>
                    {inspectedUser.isVerified && (
                      <VerifiedBadge type={inspectedUser.verifiedBadgeType || 'blue'} size="sm" />
                    )}
                  </h3>
                  <p className="text-xs text-slate-500">@{inspectedUser.username}</p>
                </div>
              </div>
              {subView !== 'user_profiles' && (
                <button
                  type="button"
                  onClick={() => setInspectedUserId(null)}
                  className="p-1 rounded-lg hover:bg-slate-500/10 cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              )}
            </div>

            {inspectedUser.bio && (
              <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {inspectedUser.bio}
              </p>
            )}

            <div className="space-y-2 text-xs border-t border-b border-slate-200/70 dark:border-slate-800 py-3.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Account ID</span>
                <span className="font-mono tabular-nums">{inspectedUser.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Contact</span>
                <span>{inspectedUser.email || inspectedUser.phone || 'Not provided'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Password / Auth Secret</span>
                <span className="font-mono text-slate-400">Redacted (Protected)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Account Status</span>
                <span className="font-semibold capitalize">
                  {inspectedUser.accountStatus || 'active'}
                </span>
              </div>
              {inspectedUser.suspendedUntil && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Suspended Until</span>
                  <span className="font-mono tabular-nums">
                    {formatShortDate(inspectedUser.suspendedUntil)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Location</span>
                <span>{inspectedUser.location || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Activity Footprint</span>
                <span className="tabular-nums">
                  {allPosts.filter((p) => p.authorId === inspectedUser.id).length} posts ·{' '}
                  {inspectedUser.friendIds.length} friends
                </span>
              </div>
            </div>

            {/* Warning History */}
            <div>
              <h4 className="text-xs font-semibold mb-2">
                Warning &amp; Enforcement History ({inspectedUser.warningHistory?.length || 0})
              </h4>
              {inspectedUser.warningHistory && inspectedUser.warningHistory.length > 0 ? (
                <div className="space-y-2 max-h-36 overflow-y-auto">
                  {inspectedUser.warningHistory.map((w) => (
                    <div
                      key={w.id}
                      className={`p-2.5 rounded-lg text-xs ${
                        isDark ? 'bg-slate-950 text-slate-300' : 'bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div>{w.reason}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        By {w.adminName} · {formatShortDate(w.createdAt)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No formal warnings issued.</p>
              )}
            </div>

            {/* Quick Enforcement Controls */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingAction({ type: 'warn', targetUser: inspectedUser })}
                className="py-2 px-3 rounded-lg border border-amber-500/40 text-amber-600 dark:text-amber-400 text-xs font-semibold hover:bg-amber-500/10 cursor-pointer"
              >
                Issue Warning
              </button>
              <button
                type="button"
                onClick={() =>
                  setPendingAction({
                    type: inspectedUser.isVerified ? 'unverify' : 'verify',
                    targetUser: inspectedUser,
                  })
                }
                className="py-2 px-3 rounded-lg border border-blue-500/40 text-blue-600 dark:text-blue-400 text-xs font-semibold hover:bg-blue-500/10 cursor-pointer"
              >
                {inspectedUser.isVerified ? 'Revoke Badge' : 'Verify Badge'}
              </button>
              {(inspectedUser.accountStatus || 'active') === 'active' ||
              inspectedUser.accountStatus === 'warned' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setPendingAction({ type: 'suspend', targetUser: inspectedUser })}
                    className="py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Suspend User
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingAction({ type: 'ban', targetUser: inspectedUser })}
                    className="py-2 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Ban User
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setPendingAction({ type: 'restore', targetUser: inspectedUser })}
                  className="col-span-2 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Restore Account Access</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mandatory Reason & Authorization Confirmation Modal */}
      <ActionReasonModal
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'ban'
            ? `Ban ${pendingAction.targetUser?.name}`
            : pendingAction?.type === 'suspend' || pendingAction?.type === 'bulk_suspend'
            ? 'Temporary Account Suspension'
            : pendingAction?.type === 'verify'
            ? `Grant Verification Badge`
            : pendingAction?.type === 'unverify'
            ? `Revoke Verification Badge`
            : pendingAction?.type === 'restore' || pendingAction?.type === 'bulk_restore'
            ? 'Restore Account Access'
            : 'Issue Official Account Warning'
        }
        description="Sensitive user governance actions require authorization and a recorded audit reason."
        confirmLabel="Confirm & Log Action"
        variant={
          pendingAction?.type === 'ban'
            ? 'danger'
            : pendingAction?.type === 'suspend' ||
              pendingAction?.type === 'warn' ||
              pendingAction?.type === 'bulk_suspend' ||
              pendingAction?.type === 'bulk_warn'
            ? 'warning'
            : 'primary'
        }
        showSuspendDays={
          pendingAction?.type === 'suspend' || pendingAction?.type === 'bulk_suspend'
        }
        showBadgeSelector={pendingAction?.type === 'verify'}
        isDark={isDark}
        onClose={() => setPendingAction(null)}
        onConfirm={executeConfirmedAction}
      />
    </div>
  );
};
