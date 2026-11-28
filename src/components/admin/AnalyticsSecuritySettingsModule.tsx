import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Save,
  Search,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  AdminPermission,
  AdminRoleType,
  AdminSystemSettings,
} from '../../types';
import { db } from '../../services/db';
import {
  ADMIN_PERMISSION_LABELS,
  ADMIN_ROLE_LABELS,
  DateRangeKey,
  exportAuthorizedCsv,
  formatDateTime,
  isWithinDateRange,
} from './adminConfig';
import {
  DataBarChart,
  DateRangeSelector,
  EmptyWorkspaceState,
  ExportCsvButton,
  HorizontalDistribution,
  KpiStatCard,
  WorkspaceSectionHeader,
} from './AdminSharedUI';

interface AnalyticsSecuritySettingsModuleProps {
  mode: 'analytics' | 'security' | 'settings';
  subView: string;
  isDark: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AnalyticsSecuritySettingsModule: React.FC<AnalyticsSecuritySettingsModuleProps> = ({
  mode,
  subView,
  isDark,
  onNotify,
}) => {
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCategory, setAuditCategory] = useState('all');

  // Role & Permission editor states
  const [selectedRoleForMatrix, setSelectedRoleForMatrix] = useState<AdminRoleType>('administrator');
  const [roleAssignUserId, setRoleAssignUserId] = useState('');
  const [roleAssignTargetRole, setRoleAssignTargetRole] = useState<AdminRoleType | 'none'>(
    'content_moderator'
  );
  const [roleAssignReason, setRoleAssignReason] = useState('');

  // System settings local form state
  const [settingsForm, setSettingsForm] = useState<AdminSystemSettings>(() =>
    db.getAdminSystemSettings()
  );
  const [keywordInput, setKeywordInput] = useState('');

  const safeUsers = db.getAdminSafeUsers();
  const allPosts = db.adminGetAllPosts();
  const allStories = db.adminGetAllStories();
  const allPages = db.adminGetAllPages();
  const allGroups = db.adminGetAllGroups();
  const reports = db.getModerationReports();
  const paymentRequests = db.getPaymentRequests();
  const payouts = db.getPayoutRecords();

  // =========================================================================
  // 1. ANALYTICS & EXPORTABLE REPORTS
  // =========================================================================
  if (mode === 'analytics') {
    const usersInWindow = safeUsers.filter((u) =>
      isWithinDateRange(u.createdAtIso || u.joinedDate, dateRange)
    );
    const postsInWindow = allPosts.filter((p) => isWithinDateRange(p.createdAt, dateRange));
    const paymentsInWindow = paymentRequests.filter((r) =>
      isWithinDateRange(r.createdAt, dateRange)
    );

    const timeSeries = useMemo(() => {
      const bucketsCount = 6;
      const stepDays = dateRange === '7d' ? 1 : dateRange === '30d' ? 5 : 15;
      const now = Date.now();
      return Array.from({ length: bucketsCount }).map((_, idx) => {
        const reverseIdx = bucketsCount - 1 - idx;
        const endMs = now - reverseIdx * stepDays * 86_400_000;
        const startMs = endMs - stepDays * 86_400_000;
        const label = new Date(endMs).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        });

        const uCount = safeUsers.filter((u) => {
          const ts = new Date(u.createdAtIso || u.joinedDate).getTime();
          return !Number.isNaN(ts) && ts > startMs && ts <= endMs;
        }).length;

        const pBucket = allPosts.filter((p) => {
          const ts = new Date(p.createdAt).getTime();
          return !Number.isNaN(ts) && ts > startMs && ts <= endMs;
        });

        const engagement = pBucket.reduce(
          (s, p) =>
            s +
            Object.keys(p.reactions || {}).length +
            (p.commentsCount || p.comments.length) +
            (p.sharesCount || 0),
          0
        );

        const rev = paymentRequests
          .filter((r) => {
            const ts = new Date(r.createdAt).getTime();
            return r.status === 'approved' && !Number.isNaN(ts) && ts > startMs && ts <= endMs;
          })
          .reduce((s, r) => s + r.amount, 0);

        return { label, users: uCount, posts: pBucket.length, engagement, revenue: rev };
      });
    }, [safeUsers, allPosts, paymentRequests, dateRange]);

    if (subView === 'exportable_reports') {
      const exportCards = [
        {
          title: 'User Directory & Governance Report (CSV)',
          description: `${safeUsers.length} registered accounts with verification, warning count, and status metadata (passwords stripped).`,
          onExport: () => {
            const r = exportAuthorizedCsv(
              'juktora_users_report.csv',
              ['ID', 'Name', 'Username', 'Status', 'Verified', 'Friends', 'Joined'],
              safeUsers.map((u) => [
                u.id,
                u.name,
                u.username,
                u.accountStatus || 'active',
                Boolean(u.isVerified),
                u.friendIds.length,
                u.joinedDate,
              ])
            );
            if (r.success) onNotify('Downloaded User Directory CSV.');
            else onNotify(r.error || 'Export blocked', 'error');
          },
        },
        {
          title: 'Content & Engagement Performance Report (CSV)',
          description: `${allPosts.length} posts with media type, reaction counts, comment totals, share volume, and moderation state.`,
          onExport: () => {
            const r = exportAuthorizedCsv(
              'juktora_content_analytics.csv',
              ['Post ID', 'Author ID', 'Media Type', 'Reactions', 'Comments', 'Shares', 'Status', 'Created'],
              allPosts.map((p) => [
                p.id,
                p.authorId,
                p.mediaType || 'text',
                Object.keys(p.reactions || {}).length,
                p.commentsCount || p.comments.length,
                p.sharesCount || 0,
                p.moderationStatus || 'published',
                p.createdAt,
              ])
            );
            if (r.success) onNotify('Downloaded Content Analytics CSV.');
            else onNotify(r.error || 'Export blocked', 'error');
          },
        },
        {
          title: 'Moderation & Safety Incident Report (CSV)',
          description: `${reports.length} moderation cases with priority, target type, assigned moderator, and resolution status.`,
          onExport: () => {
            const r = exportAuthorizedCsv(
              'juktora_moderation_cases.csv',
              ['Case ID', 'Target Type', 'Target Label', 'Category', 'Priority', 'Status', 'Assignee', 'Created'],
              reports.map((rep) => [
                rep.id,
                rep.targetType,
                rep.targetLabel,
                rep.category,
                rep.priority,
                rep.status,
                rep.assignedModeratorName || 'Unassigned',
                rep.createdAt,
              ])
            );
            if (r.success) onNotify('Downloaded Moderation Cases CSV.');
            else onNotify(r.error || 'Export blocked', 'error');
          },
        },
        {
          title: 'Financial Settlements & Revenue Ledger (CSV)',
          description: `${paymentRequests.length} payment submissions and ${payouts.length} creator payouts.`,
          onExport: () => {
            const r = exportAuthorizedCsv(
              'juktora_revenue_settlements.csv',
              ['Request ID', 'User', 'Service', 'Amount BDT', 'Method', 'TrxID', 'Status', 'Reviewed At'],
              paymentRequests.map((pay) => [
                pay.id,
                pay.userName,
                pay.serviceTitle,
                pay.amount,
                pay.paymentMethod,
                pay.transactionId,
                pay.status,
                pay.reviewedAt || '',
              ])
            );
            if (r.success) onNotify('Downloaded Financial Settlements CSV.');
            else onNotify(r.error || 'Export blocked', 'error');
          },
        },
      ];

      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title="Authorized Exportable Reports"
            subtitle="Generate audited CSV data exports directly from live platform records. Every export is logged in Security Audit Logs."
            isDark={isDark}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {exportCards.map((card) => (
              <div
                key={card.title}
                className={`rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                  isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-2xs'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <FileSpreadsheet className="w-5 h-5 text-blue-600" />
                    <h3 className="font-bold text-sm">{card.title}</h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">{card.description}</p>
                </div>
                <div>
                  <ExportCsvButton label="Download Authorized CSV" onClick={card.onExport} isDark={isDark} />
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const approvedTotal = paymentsInWindow
      .filter((r) => r.status === 'approved')
      .reduce((s, r) => s + r.amount, 0);

    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title={
            subView === 'active_users'
              ? 'Daily & Monthly Active Users'
              : subView === 'engagement_analytics'
              ? 'Engagement Trends & Interaction Ratios'
              : subView === 'content_analytics'
              ? 'Content & Media Publication Analytics'
              : subView === 'page_group_analytics'
              ? 'Pages & Community Groups Growth'
              : subView === 'revenue_analytics'
              ? 'Revenue & Monetization Performance'
              : 'User Growth & Retention Analytics'
          }
          subtitle="Computed exclusively from real platform records with zero fabricated metrics."
          isDark={isDark}
          actions={<DateRangeSelector value={dateRange} onChange={setDateRange} isDark={isDark} />}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiStatCard
            label="Users in Window"
            value={usersInWindow.length}
            subtext={`${safeUsers.filter((u) => u.isActive).length} currently online`}
            icon={<Users className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Posts Published"
            value={postsInWindow.length}
            subtext={`${allStories.length} total stories`}
            icon={<BarChart3 className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Communities Active"
            value={allPages.length + allGroups.length}
            subtext={`${allPages.length} Pages · ${allGroups.length} Groups`}
            icon={<TrendingUp className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Approved Revenue"
            value={`BDT ${approvedTotal.toLocaleString()}`}
            subtext={`${paymentsInWindow.filter((r) => r.status === 'approved').length} settled transactions`}
            icon={<Activity className="w-4 h-4" />}
            isDark={isDark}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <DataBarChart
            title="New User Registrations"
            subtitle="Verified account creation by interval"
            points={timeSeries.map((b) => ({ label: b.label, value: b.users }))}
            isDark={isDark}
          />
          <DataBarChart
            title="Engagement Interactions"
            subtitle="Reactions, comments, and reshares"
            points={timeSeries.map((b) => ({ label: b.label, value: b.engagement }))}
            isDark={isDark}
          />
          <DataBarChart
            title="Content & Media Volume"
            subtitle="Published text, photo, and video posts"
            points={timeSeries.map((b) => ({ label: b.label, value: b.posts }))}
            isDark={isDark}
          />
          <DataBarChart
            title="Approved Revenue (BDT)"
            subtitle="Settled verification, monetization, and boost payments"
            points={timeSeries.map((b) => ({ label: b.label, value: b.revenue }))}
            valueFormatter={(v) => `${v.toLocaleString()}`}
            isDark={isDark}
          />
        </div>

        <HorizontalDistribution
          title="Content Format Mix"
          subtitle="Breakdown across all published items"
          isDark={isDark}
          items={[
            {
              label: 'Text Updates',
              count: allPosts.filter((p) => !p.mediaUrl).length,
              colorClass: 'bg-slate-500',
            },
            {
              label: 'Photo Publications',
              count: allPosts.filter((p) => p.mediaUrl && p.mediaType !== 'video').length,
              colorClass: 'bg-blue-600',
            },
            {
              label: 'Video & Reels Uploads',
              count: allPosts.filter((p) => p.mediaType === 'video').length,
              colorClass: 'bg-purple-600',
            },
            {
              label: '24h Stories',
              count: allStories.length,
              colorClass: 'bg-emerald-600',
            },
          ]}
        />
      </div>
    );
  }

  // =========================================================================
  // 2. SECURITY, RBAC MATRIX, SESSIONS & AUDIT LOGS
  // =========================================================================
  if (mode === 'security') {
    const loginHistory = db.getAdminLoginHistory();
    const sessions = db.getAdminSessions();
    const alerts = db.getSecurityAlerts();
    const auditLogs = db.getAdminAuditLogs();
    const roleMap = db.getRolePermissionsMap();

    if (subView === 'admin_login_history') {
      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title="Admin Authentication & Login History"
            subtitle="Tracks every successful admin unlock, invalid security key attempt, and rate-limit lockout."
            isDark={isDark}
          />
          {loginHistory.length === 0 ? (
            <EmptyWorkspaceState
              title="No admin login attempts logged yet"
              description="Every admin sign-in and failed security key attempt is recorded here."
              isDark={isDark}
            />
          ) : (
            <div
              className={`rounded-xl border overflow-hidden ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <table className="w-full text-left text-xs">
                <thead
                  className={`border-b ${
                    isDark
                      ? 'bg-slate-950/60 border-slate-800 text-slate-400'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <tr>
                    <th className="px-4 py-3 font-semibold">User</th>
                    <th className="px-4 py-3 font-semibold">Role</th>
                    <th className="px-4 py-3 font-semibold">Outcome</th>
                    <th className="px-4 py-3 font-semibold">Client / Note</th>
                    <th className="px-4 py-3 font-semibold">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {loginHistory.map((rec) => (
                    <tr key={rec.id}>
                      <td className="px-4 py-3 font-semibold">{rec.userName}</td>
                      <td className="px-4 py-3 capitalize">{rec.role.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-semibold capitalize ${
                            rec.status === 'success'
                              ? 'text-emerald-600'
                              : rec.status === 'rate_limited'
                              ? 'text-amber-500'
                              : 'text-red-500'
                          }`}
                        >
                          {rec.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 max-w-xs truncate">
                        {rec.note || rec.userAgent}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                        {formatDateTime(rec.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      );
    }

    if (subView === 'active_sessions') {
      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title="Active Administrator Sessions"
            subtitle="Inspect authenticated admin sessions and terminate stale or unauthorized sessions."
            isDark={isDark}
          />
          {sessions.length === 0 ? (
            <EmptyWorkspaceState
              title="No recorded admin sessions"
              description="Active administrator sessions appear here with client metadata and revocation controls."
              isDark={isDark}
            />
          ) : (
            <div className="space-y-3">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className={`rounded-xl border p-4 flex items-center justify-between gap-4 text-xs ${
                    isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div>
                    <div className="font-bold text-sm">
                      {s.adminName} ·{' '}
                      <span className="capitalize font-normal text-blue-600 dark:text-blue-400">
                        {s.role.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-slate-500 mt-0.5">{s.userAgent}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                      Started: {formatDateTime(s.startedAt)} · Last active:{' '}
                      {formatDateTime(s.lastActiveAt)}
                    </div>
                  </div>
                  {s.isActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        const res = db.adminRevokeSession(s.id);
                        if (res.success) onNotify('Admin session terminated.');
                        else onNotify(res.error || 'Error', 'error');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
                    >
                      Revoke Session
                    </button>
                  ) : (
                    <span className="text-slate-400 font-semibold">Terminated</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (subView === 'security_alerts') {
      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title="Security Alerts & Privilege Escalation Monitor"
            subtitle="Automated alerts triggered by brute-force admin unlock attempts or blocked privilege escalations."
            isDark={isDark}
          />
          {alerts.length === 0 ? (
            <EmptyWorkspaceState
              title="Zero security alerts triggered"
              description="Rate-limit lockouts and unauthorized permission attempts automatically generate high-priority alerts here."
              isDark={isDark}
            />
          ) : (
            <div className="space-y-3">
              {alerts.map((al) => (
                <div
                  key={al.id}
                  className={`rounded-xl border p-4 flex items-center justify-between gap-4 text-xs ${
                    isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div>
                    <div className="font-bold text-sm flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                      <span>{al.title}</span>
                      <span className="uppercase text-[11px] text-red-500">[{al.severity}]</span>
                    </div>
                    <p className="text-slate-500 mt-1">{al.description}</p>
                    <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                      {formatDateTime(al.createdAt)}
                    </div>
                  </div>
                  {!al.resolved ? (
                    <button
                      type="button"
                      onClick={() => {
                        const res = db.adminResolveSecurityAlert(al.id);
                        if (res.success) onNotify('Security alert marked resolved.');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      Mark Resolved
                    </button>
                  ) : (
                    <span className="text-emerald-600 font-semibold">
                      Resolved by {al.resolvedBy}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (subView === 'role_permission_management') {
      const currentPerms = roleMap[selectedRoleForMatrix] || [];
      const togglePerm = (perm: AdminPermission) => {
        if (selectedRoleForMatrix === 'super_admin') {
          onNotify('Super Admin permissions are immutable.', 'error');
          return;
        }
        const next = currentPerms.includes(perm)
          ? currentPerms.filter((p) => p !== perm)
          : [...currentPerms, perm];
        const res = db.adminUpdateRolePermissions(selectedRoleForMatrix, next);
        if (res.success) onNotify(`Updated ${selectedRoleForMatrix} permissions.`);
        else onNotify(res.error || 'Only Super Admin can edit roles.', 'error');
      };

      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title="Role-Based Access Control (RBAC) & Permissions"
            subtitle="Configure granular permissions across all 8 administrative roles and assign roles with privilege-escalation protection."
            isDark={isDark}
          />

          {/* Assign Role to User */}
          <div
            className={`rounded-xl border p-5 space-y-3 ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <h3 className="text-sm font-semibold">Assign or Revoke Administrative Role</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <select
                value={roleAssignUserId}
                onChange={(e) => setRoleAssignUserId(e.target.value)}
                className={`px-3 py-2 rounded-lg border outline-hidden ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <option value="">Select Registered User...</option>
                {safeUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} (@{u.username}) —{' '}
                    {u.adminRole || (u.role === 'admin' ? 'super_admin' : 'member')}
                  </option>
                ))}
              </select>

              <select
                value={roleAssignTargetRole}
                onChange={(e) => setRoleAssignTargetRole(e.target.value as any)}
                className={`px-3 py-2 rounded-lg border outline-hidden ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                }`}
              >
                {(Object.keys(ADMIN_ROLE_LABELS) as AdminRoleType[]).map((rKey) => (
                  <option key={rKey} value={rKey}>
                    {ADMIN_ROLE_LABELS[rKey].title}
                  </option>
                ))}
                <option value="none">Revoke Admin Access (Standard User)</option>
              </select>

              <input
                type="text"
                value={roleAssignReason}
                onChange={(e) => setRoleAssignReason(e.target.value)}
                placeholder="Authorization reason..."
                className={`px-3 py-2 rounded-lg border outline-hidden ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                }`}
              />

              <button
                type="button"
                onClick={() => {
                  if (!roleAssignUserId) return;
                  const res = db.adminAssignUserRole(
                    roleAssignUserId,
                    roleAssignTargetRole,
                    roleAssignReason || 'Role updated by Super Admin'
                  );
                  if (res.success) {
                    setRoleAssignReason('');
                    onNotify('Administrative role assignment updated.');
                  } else {
                    onNotify(res.error || 'Role assignment denied.', 'error');
                  }
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
              >
                Apply Role Assignment
              </button>
            </div>
          </div>

          {/* Interactive 8-Role Permission Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div
              className={`rounded-xl border p-4 space-y-2 ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <h3 className="text-xs font-semibold px-2 pb-1 text-slate-500">
                Select Role to Inspect / Edit
              </h3>
              {(Object.keys(ADMIN_ROLE_LABELS) as AdminRoleType[]).map((roleKey) => {
                const info = ADMIN_ROLE_LABELS[roleKey];
                const active = selectedRoleForMatrix === roleKey;
                return (
                  <button
                    key={roleKey}
                    type="button"
                    onClick={() => setSelectedRoleForMatrix(roleKey)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-600/10'
                        : isDark
                        ? 'border-slate-800 hover:bg-slate-800/60'
                        : 'border-slate-200/70 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center justify-between">
                      <span>{info.title}</span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500">
                        {(roleMap[roleKey] || []).length} perms
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">{info.summary}</p>
                  </button>
                );
              })}
            </div>

            <div
              className={`lg:col-span-2 rounded-xl border p-5 ${
                isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold">
                    {ADMIN_ROLE_LABELS[selectedRoleForMatrix].title} — Granular Permission Matrix
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enforced at the service layer before every read, moderation, export, or settings mutation.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ADMIN_PERMISSION_LABELS.map((perm) => {
                  const checked = currentPerms.includes(perm.id);
                  return (
                    <label
                      key={perm.id}
                      className={`p-3 rounded-lg border flex items-center justify-between gap-3 text-xs cursor-pointer ${
                        isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div>
                        <div className="font-semibold">{perm.label}</div>
                        <div className="text-[11px] text-slate-500">{perm.group}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={selectedRoleForMatrix === 'super_admin'}
                        onChange={() => togglePerm(perm.id)}
                        className="w-4 h-4 accent-blue-600"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (subView === 'api_integration_status') {
      const gw = db.getPaymentGatewayConfig();
      const storage = db.getStorageHealthMetrics();
      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title="API, Storage & Integration Status"
            subtitle="Transparent architectural status of active local modules and external gateway connectors."
            isDark={isDark}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {[
              {
                name: 'JuktoraDB Persistence Engine (v4)',
                status: 'Connected & Healthy',
                detail: `Using ${storage.usedKb} KB (${storage.usagePercent}%) with automatic demo-record sanitization.`,
              },
              {
                name: 'Manual Payment Settlement Gateways',
                status: 'Active',
                detail: `bKash (${gw.bkash.isActive ? 'On' : 'Off'}), Nagad (${gw.nagad.isActive ? 'On' : 'Off'}), Rocket (${gw.rocket.isActive ? 'On' : 'Off'}), Bank (${gw.bankTransfer.isActive ? 'On' : 'Off'}).`,
              },
              {
                name: 'Automated Content Moderation Filter',
                status: settingsForm.autoModerationEnabled ? 'Active' : 'Disabled',
                detail: `Enforcing ${settingsForm.prohibitedKeywords.length} prohibited keyword rules across posts, comments, and video uploads.`,
              },
              {
                name: 'External SMTP / Push Relay',
                status: 'Not Configured (Static Client Mode)',
                detail: 'All user notifications operate via real-time In-App Notification Bell.',
              },
            ].map((item) => (
              <div
                key={item.name}
                className={`rounded-xl border p-5 space-y-1.5 ${
                  isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{item.name}</span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    {item.status}
                  </span>
                </div>
                <p className="text-slate-500 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // Default Security Sub-view: Audit Logs
    const filteredLogs = auditLogs.filter((l) => {
      if (auditCategory !== 'all' && l.category !== auditCategory) return false;
      const q = auditSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.adminName.toLowerCase().includes(q) ||
        l.targetLabel.toLowerCase().includes(q) ||
        (l.reason && l.reason.toLowerCase().includes(q))
      );
    });

    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Immutable Administrative Audit Logs"
          subtitle="Complete chronological trail of administrative actions, actor roles, target records, and reasons."
          isDark={isDark}
          actions={
            <ExportCsvButton
              label="Export Audit Log CSV"
              onClick={() => {
                const r = exportAuthorizedCsv(
                  'juktora_audit_logs.csv',
                  ['Audit ID', 'Admin', 'Role', 'Category', 'Action', 'Target', 'Reason', 'Timestamp'],
                  filteredLogs.map((l) => [
                    l.id,
                    l.adminName,
                    l.adminRole,
                    l.category,
                    l.action,
                    l.targetLabel,
                    l.reason || '',
                    l.createdAt,
                  ])
                );
                if (r.success) onNotify('Exported Audit Logs CSV.');
                else onNotify(r.error || 'Unauthorized', 'error');
              }}
              isDark={isDark}
            />
          }
        />

        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row gap-3 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search audit logs by admin, action, target, or reason..."
              className={`w-full pl-9 pr-4 py-2 rounded-lg border text-xs sm:text-sm outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200'
              }`}
            />
          </div>
          <select
            value={auditCategory}
            onChange={(e) => setAuditCategory(e.target.value)}
            className={`px-3 py-2 rounded-lg border text-xs font-medium outline-hidden ${
              isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <option value="all">All Categories</option>
            <option value="auth">Authentication</option>
            <option value="user">User Governance</option>
            <option value="content">Content</option>
            <option value="moderation">Moderation</option>
            <option value="page">Pages</option>
            <option value="group">Groups</option>
            <option value="finance">Finance</option>
            <option value="security">Security &amp; RBAC</option>
            <option value="settings">Settings</option>
            <option value="export">Data Exports</option>
          </select>
        </div>

        {filteredLogs.length === 0 ? (
          <EmptyWorkspaceState
            title="No audit log entries match your filter"
            description="Every sensitive administrative action is automatically recorded here."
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
                    isDark
                      ? 'bg-slate-950/60 border-slate-800 text-slate-400'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <tr>
                    <th className="px-4 py-3 font-semibold">Administrator</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Action &amp; Target</th>
                    <th className="px-4 py-3 font-semibold">Reason</th>
                    <th className="px-4 py-3 font-semibold">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {filteredLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{l.adminName}</div>
                        <div className="text-[11px] text-slate-500 capitalize">
                          {l.adminRole.replace(/_/g, ' ')}
                        </div>
                      </td>
                      <td className="px-4 py-3 capitalize font-medium">{l.category}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{l.action}</div>
                        <div className="text-[11px] text-slate-500">{l.targetLabel}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-500 max-w-xs">{l.reason || '—'}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                        {formatDateTime(l.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 3. SYSTEM SETTINGS & BACKUP SNAPSHOTS
  // =========================================================================
  const saveSettings = (reasonText: string) => {
    const res = db.adminUpdateSystemSettings(settingsForm, reasonText);
    if (res.success) onNotify('System settings saved and logged.');
    else onNotify(res.error || 'Permission denied.', 'error');
  };

  if (subView === 'backup_status') {
    const storage = db.getStorageHealthMetrics();
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Backup Status & Redacted Snapshot Export"
          subtitle="Export a complete, password-redacted JSON snapshot of users, posts, Pages, Groups, reports, payments, and settings."
          isDark={isDark}
        />

        <div
          className={`rounded-xl border p-6 space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-base">Platform Database Snapshot</h3>
              <p className="text-xs text-slate-500 mt-1">
                Storage Footprint: <strong>{storage.usedKb} KB</strong> · Last Snapshot Export:{' '}
                <strong>
                  {settingsForm.lastBackupAt
                    ? formatDateTime(settingsForm.lastBackupAt)
                    : 'Never exported'}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const res = db.adminExportDatabaseSnapshot();
                if (!res.success || !res.json) {
                  onNotify(res.error || 'Unauthorized backup export.', 'error');
                  return;
                }
                const blob = new Blob([res.json], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `juktora_backup_${new Date().toISOString().slice(0, 10)}.json`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                setSettingsForm(db.getAdminSystemSettings());
                onNotify('Redacted JSON backup downloaded.');
              }}
              className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download Redacted JSON Backup</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <WorkspaceSectionHeader
        title="Platform Configuration & System Policies"
        subtitle="Manage general identity, branding, registration rules, automated moderation keywords, upload limits, feature flags, and maintenance mode."
        isDark={isDark}
        actions={
          <button
            type="button"
            onClick={() => saveSettings(`Saved settings from ${subView}`)}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Configuration</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        {/* General & Branding */}
        <div
          className={`rounded-xl border p-5 space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <h3 className="text-sm font-bold">General, Branding &amp; Localization</h3>
          <div>
            <label className="block font-semibold mb-1">Platform Name</label>
            <input
              type="text"
              value={settingsForm.siteName}
              onChange={(e) => setSettingsForm({ ...settingsForm, siteName: e.target.value })}
              className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Platform Tagline</label>
            <input
              type="text"
              value={settingsForm.siteTagline}
              onChange={(e) => setSettingsForm({ ...settingsForm, siteTagline: e.target.value })}
              className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Official Support Email</label>
              <input
                type="email"
                value={settingsForm.supportEmail}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, supportEmail: e.target.value })
                }
                className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                }`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Primary Brand Color</label>
              <input
                type="text"
                value={settingsForm.primaryBrandColor}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, primaryBrandColor: e.target.value })
                }
                className={`w-full px-3 py-2 rounded-lg border font-mono outline-hidden ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                }`}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Default Language</label>
              <input
                type="text"
                value={settingsForm.defaultLanguage}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, defaultLanguage: e.target.value })
                }
                className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                }`}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Default Time Zone</label>
              <input
                type="text"
                value={settingsForm.defaultTimezone}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, defaultTimezone: e.target.value })
                }
                className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Registration, Upload Limits & Maintenance */}
        <div
          className={`rounded-xl border p-5 space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <h3 className="text-sm font-bold">Registration, Upload Limits &amp; Maintenance Mode</h3>

          <label className="flex items-center justify-between py-1.5 cursor-pointer">
            <span>Allow New Public Account Registrations</span>
            <input
              type="checkbox"
              checked={settingsForm.allowNewRegistrations}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, allowNewRegistrations: e.target.checked })
              }
              className="w-4 h-4 accent-blue-600"
            />
          </label>

          <label className="flex items-center justify-between py-1.5 cursor-pointer">
            <span>Enforce Strong Minimum Password Length (6+ chars)</span>
            <input
              type="checkbox"
              checked={settingsForm.requireStrongPasswords}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, requireStrongPasswords: e.target.checked })
              }
              className="w-4 h-4 accent-blue-600"
            />
          </label>

          <div>
            <label className="block font-semibold mb-1">Max Media Upload Size (MB)</label>
            <input
              type="number"
              value={settingsForm.maxUploadSizeMb}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, maxUploadSizeMb: Number(e.target.value) || 50 })
              }
              className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            />
          </div>

          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-bold text-amber-600 dark:text-amber-400">
                Enable Platform Maintenance Mode (Admins Exempt)
              </span>
              <input
                type="checkbox"
                checked={settingsForm.maintenanceMode}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, maintenanceMode: e.target.checked })
                }
                className="w-4 h-4 accent-amber-600"
              />
            </label>
            <textarea
              rows={2}
              value={settingsForm.maintenanceMessage}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, maintenanceMessage: e.target.value })
              }
              placeholder="Maintenance notice displayed during non-admin login..."
              className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            />
          </div>
        </div>

        {/* Content Policies & Prohibited Keywords */}
        <div
          className={`rounded-xl border p-5 space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Content Policies &amp; Auto-Moderation Rules</h3>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <span>Auto-Filter</span>
              <input
                type="checkbox"
                checked={settingsForm.autoModerationEnabled}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, autoModerationEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-blue-600"
              />
            </label>
          </div>
          <p className="text-slate-500">
            Active blocked terms ({settingsForm.prohibitedKeywords.length}) enforced during post, comment, and video creation.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="Add blocked keyword..."
              className={`flex-1 px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            />
            <button
              type="button"
              onClick={() => {
                const clean = keywordInput.trim().toLowerCase();
                if (!clean) return;
                setSettingsForm({
                  ...settingsForm,
                  prohibitedKeywords: Array.from(
                    new Set([clean, ...settingsForm.prohibitedKeywords])
                  ),
                });
                setKeywordInput('');
              }}
              className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              Add Rule
            </button>
          </div>
          <div className="max-h-28 overflow-y-auto flex flex-wrap gap-1.5 pt-1">
            {settingsForm.prohibitedKeywords.map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() =>
                  setSettingsForm({
                    ...settingsForm,
                    prohibitedKeywords: settingsForm.prohibitedKeywords.filter((x) => x !== kw),
                  })
                }
                className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer ${
                  isDark ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-700'
                }`}
                title="Click to remove rule"
              >
                {kw} ×
              </button>
            ))}
          </div>
        </div>

        {/* Feature Toggles */}
        <div
          className={`rounded-xl border p-5 space-y-3 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <h3 className="text-sm font-bold">Module &amp; Feature Toggles</h3>
          {(
            [
              { key: 'enableStories', label: '24-Hour Stories Tray' },
              { key: 'enableReels', label: 'Small Video / Reels Feed' },
              { key: 'enableGroups', label: 'Community Groups' },
              { key: 'enablePages', label: 'Public Pages' },
              { key: 'enableMarketplace', label: 'Marketplace Listings' },
              { key: 'enableMonetization', label: 'Creator Monetization & Boosts' },
              { key: 'enableLiveVideo', label: 'Live Camera Broadcasts' },
              { key: 'inAppNotificationsEnabled', label: 'In-App Notification Bell' },
            ] as { key: keyof AdminSystemSettings; label: string }[]
          ).map((feat) => (
            <label
              key={feat.key}
              className="flex items-center justify-between py-1.5 border-b border-slate-200/50 dark:border-slate-800/60 last:border-none cursor-pointer"
            >
              <span>{feat.label}</span>
              <input
                type="checkbox"
                checked={Boolean(settingsForm[feat.key])}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, [feat.key]: e.target.checked })
                }
                className="w-4 h-4 accent-blue-600"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};
