import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Database,
  FileText,
  Flag,
  HardDrive,
  Heart,
  Image as ImageIcon,
  MessageSquare,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { db, dbEventBus } from '../../services/db';
import {
  AdminSectionId,
  DateRangeKey,
  formatDateTime,
  formatShortDate,
  isWithinDateRange,
} from './adminConfig';
import {
  DataBarChart,
  DateRangeSelector,
  EmptyWorkspaceState,
  HorizontalDistribution,
  KpiStatCard,
  WorkspaceSectionHeader,
} from './AdminSharedUI';

interface DashboardModuleProps {
  subView: string;
  isDark: boolean;
  onNavigate: (section: AdminSectionId, subView: string) => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  subView,
  isDark,
  onNavigate,
}) => {
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');
  const [dbTick, setDbTick] = useState(0);

  useEffect(() => {
    void db.syncUsersNow(true);
    void db.syncFromServer(true);
    const unsub = dbEventBus.subscribe(() => setDbTick((n) => n + 1));
    return () => unsub();
  }, []);

  const safeUsers = useMemo(() => db.getAdminSafeUsers(), [dbTick]);
  const allPosts = useMemo(() => db.adminGetAllPosts(), [dbTick]);
  const allStories = useMemo(() => db.adminGetAllStories(), [dbTick]);
  const allPages = useMemo(() => db.adminGetAllPages(), [dbTick]);
  const allGroups = useMemo(() => db.adminGetAllGroups(), [dbTick]);
  const reports = useMemo(() => db.getModerationReports(), [dbTick]);
  const appeals = useMemo(() => db.getAccountAppeals(), [dbTick]);
  const paymentRequests = useMemo(() => db.getPaymentRequests(), [dbTick]);
  const auditLogs = useMemo(() => db.getAdminAuditLogs(), [dbTick]);
  const securityAlerts = useMemo(() => db.getSecurityAlerts(), [dbTick]);
  const storageHealth = db.getStorageHealthMetrics();
  const sysSettings = db.getAdminSystemSettings();

  const filteredUsers = useMemo(
    () => safeUsers.filter((u) => isWithinDateRange(u.createdAtIso || u.joinedDate, dateRange)),
    [safeUsers, dateRange]
  );

  const filteredPosts = useMemo(
    () => allPosts.filter((p) => isWithinDateRange(p.createdAt, dateRange)),
    [allPosts, dateRange]
  );

  const activeUsersCount = safeUsers.filter(
    (u) => u.isActive && (u.accountStatus || 'active') === 'active'
  ).length;

  const totalReactions = useMemo(
    () =>
      filteredPosts.reduce(
        (acc, p) => acc + Object.keys(p.reactions || {}).length,
        0
      ),
    [filteredPosts]
  );

  const totalComments = useMemo(
    () => filteredPosts.reduce((acc, p) => acc + (p.commentsCount || p.comments.length || 0), 0),
    [filteredPosts]
  );

  const totalShares = useMemo(
    () => filteredPosts.reduce((acc, p) => acc + (p.sharesCount || 0), 0),
    [filteredPosts]
  );

  const mediaUploadedCount = useMemo(
    () =>
      filteredPosts.filter((p) => Boolean(p.mediaUrl)).length +
      allStories.filter((s) => Boolean(s.mediaUrl) && isWithinDateRange(s.createdAt, dateRange))
        .length,
    [filteredPosts, allStories, dateRange]
  );

  const pendingReportsCount = reports.filter(
    (r) => r.status === 'pending' || r.status === 'under_review' || r.status === 'escalated'
  ).length;

  const pendingReviewsCount =
    paymentRequests.filter((r) => r.status === 'pending').length +
    appeals.filter((a) => a.status === 'pending').length +
    allPages.filter((p) => p.verificationStatus === 'pending').length;

  // Build daily/period buckets from real timestamps (last 7 days or 6 buckets)
  const growthBuckets = useMemo(() => {
    const daysCount = dateRange === '7d' ? 7 : 6;
    const stepDays = dateRange === '7d' ? 1 : dateRange === '30d' ? 5 : 15;
    const now = Date.now();
    const buckets: { label: string; users: number; posts: number; interactions: number }[] = [];

    for (let i = daysCount - 1; i >= 0; i--) {
      const endMs = now - i * stepDays * 86_400_000;
      const startMs = endMs - stepDays * 86_400_000;
      const dLabel = new Date(endMs).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });

      const uCount = safeUsers.filter((u) => {
        const raw = u.createdAtIso || u.joinedDate;
        const ts = new Date(raw).getTime();
        return !Number.isNaN(ts) && ts > startMs && ts <= endMs;
      }).length;

      const pInBucket = allPosts.filter((p) => {
        const ts = new Date(p.createdAt).getTime();
        return !Number.isNaN(ts) && ts > startMs && ts <= endMs;
      });

      const interCount = pInBucket.reduce(
        (sum, p) =>
          sum +
          Object.keys(p.reactions || {}).length +
          (p.commentsCount || p.comments.length) +
          (p.sharesCount || 0),
        0
      );

      buckets.push({
        label: dLabel,
        users: uCount,
        posts: pInBucket.length,
        interactions: interCount,
      });
    }
    return buckets;
  }, [safeUsers, allPosts, dateRange]);

  // Unified real live platform activity feed
  const livePlatformStream = useMemo(() => {
    const events: {
      id: string;
      kind: string;
      summary: string;
      actor: string;
      createdAt: string;
    }[] = [];

    allPosts.slice(0, 12).forEach((p) => {
      const author = safeUsers.find((u) => u.id === p.authorId);
      events.push({
        id: `post_${p.id}`,
        kind: p.mediaType === 'video' ? 'Video Post' : p.mediaUrl ? 'Photo Post' : 'Post',
        summary: p.content ? p.content.slice(0, 90) : 'Published media update',
        actor: author?.name || p.authorId,
        createdAt: p.createdAt,
      });
    });

    reports.slice(0, 10).forEach((r) => {
      events.push({
        id: `rep_${r.id}`,
        kind: 'Moderation Report',
        summary: `${r.category} on ${r.targetType}: ${r.targetLabel}`,
        actor: r.reporterName,
        createdAt: r.createdAt,
      });
    });

    paymentRequests.slice(0, 10).forEach((pay) => {
      events.push({
        id: `pay_${pay.id}`,
        kind: 'Payment Submission',
        summary: `${pay.serviceTitle} (${pay.paymentMethod.toUpperCase()} · TrxID ${pay.transactionId})`,
        actor: pay.userName,
        createdAt: pay.createdAt,
      });
    });

    auditLogs.slice(0, 12).forEach((log) => {
      events.push({
        id: `aud_${log.id}`,
        kind: 'Admin Action',
        summary: `${log.action} — ${log.targetLabel}`,
        actor: log.adminName,
        createdAt: log.createdAt,
      });
    });

    return events
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 25);
  }, [allPosts, reports, paymentRequests, auditLogs, safeUsers]);

  if (subView === 'live_activity') {
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Live Platform Activity"
          subtitle="Real-time chronological stream of user publications, moderation reports, payments, and administrative actions."
          isDark={isDark}
        />

        {livePlatformStream.length === 0 ? (
          <EmptyWorkspaceState
            title="No platform events recorded yet"
            description="As members register, publish posts, submit payment requests, or file reports, events appear here immediately."
            isDark={isDark}
          />
        ) : (
          <div
            className={`rounded-xl border divide-y ${
              isDark
                ? 'bg-slate-900 border-slate-800 divide-slate-800'
                : 'bg-white border-slate-200 divide-slate-100'
            }`}
          >
            {livePlatformStream.map((ev) => (
              <div key={ev.id} className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-blue-600 dark:text-blue-400">{ev.kind}</span>
                    <span>·</span>
                    <span>{ev.actor}</span>
                  </div>
                  <p
                    className={`text-sm font-medium mt-0.5 truncate ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    {ev.summary}
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                  {formatDateTime(ev.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (subView === 'system_health') {
    const unresolvedAlerts = securityAlerts.filter((a) => !a.resolved).length;
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="System Health & Runtime Diagnostics"
          subtitle="Live persistence engine metrics, security posture, and active feature states."
          isDark={isDark}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiStatCard
            label="Storage Engine Usage"
            value={`${storageHealth.usedKb} KB`}
            subtext={`${storageHealth.usagePercent}% of ${storageHealth.quotaMb} MB browser persistence`}
            icon={<HardDrive className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Operational Mode"
            value={sysSettings.maintenanceMode ? 'Maintenance' : 'Operational'}
            subtext={
              sysSettings.allowNewRegistrations
                ? 'Public signups open'
                : 'Public signups paused'
            }
            icon={<CheckCircle2 className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Auto-Moderation Filter"
            value={sysSettings.autoModerationEnabled ? 'Active' : 'Disabled'}
            subtext={`${sysSettings.prohibitedKeywords.length} active keyword rules`}
            icon={<ShieldCheck className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Unresolved Security Alerts"
            value={unresolvedAlerts}
            subtext={
              sysSettings.lastBackupAt
                ? `Last backup ${formatShortDate(sysSettings.lastBackupAt)}`
                : 'No backup snapshot exported yet'
            }
            icon={<AlertCircle className="w-4 h-4" />}
            isDark={isDark}
            onClick={() => onNavigate('security', 'security_alerts')}
          />
        </div>

        <div
          className={`rounded-xl border p-5 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <h3 className={`text-sm font-semibold mb-4 ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Collection Record Integrity
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            {[
              { label: 'Users Collection', count: safeUsers.length },
              { label: 'Posts Collection', count: allPosts.length },
              { label: 'Stories Collection', count: allStories.length },
              { label: 'Pages Collection', count: allPages.length },
              { label: 'Groups Collection', count: allGroups.length },
              { label: 'Moderation Reports', count: reports.length },
              { label: 'Payment Ledgers', count: paymentRequests.length },
              { label: 'Audit Trail Entries', count: auditLogs.length },
            ].map((col) => (
              <div
                key={col.label}
                className={`p-3.5 rounded-lg border ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200/70'
                }`}
              >
                <div className="text-slate-500">{col.label}</div>
                <div
                  className={`text-lg font-bold tabular-nums mt-1 ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {col.count}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <WorkspaceSectionHeader
        title={subView === 'analytics' ? 'Executive Analytics Snapshot' : 'Executive Dashboard Overview'}
        subtitle="Real-time metrics computed directly from registered accounts, published content, moderation queues, and transactions."
        isDark={isDark}
        actions={
          <DateRangeSelector value={dateRange} onChange={setDateRange} isDark={isDark} />
        }
      />

      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onNavigate('users', 'all_users')}
          className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          Manage Users ({safeUsers.length})
        </button>
        <button
          type="button"
          onClick={() => onNavigate('moderation', 'pending_reports')}
          className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
            isDark
              ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Review Pending Reports ({pendingReportsCount})
        </button>
        <button
          type="button"
          onClick={() => onNavigate('business', 'transactions')}
          className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
            isDark
              ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Verify Payment TrxIDs ({paymentRequests.filter((r) => r.status === 'pending').length})
        </button>
        <button
          type="button"
          onClick={() => onNavigate('communication', 'announcements')}
          className={`px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
            isDark
              ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Publish Announcement
        </button>
      </div>

      {/* Primary KPI Grid (10 Real Platform Indicators) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiStatCard
          label="Total Registered Users"
          value={safeUsers.length}
          subtext={`${safeUsers.filter((u) => u.isVerified).length} verified accounts`}
          icon={<Users className="w-4 h-4" />}
          isDark={isDark}
          onClick={() => onNavigate('users', 'all_users')}
        />
        <KpiStatCard
          label="Active Users"
          value={activeUsersCount}
          subtext={`${safeUsers.filter((u) => u.accountStatus === 'suspended' || u.accountStatus === 'banned').length} restricted`}
          icon={<UserCheck className="w-4 h-4" />}
          isDark={isDark}
          onClick={() => onNavigate('analytics', 'active_users')}
        />
        <KpiStatCard
          label="New Registrations"
          value={filteredUsers.length}
          subtext={`In selected ${dateRange === 'all' ? 'lifetime' : dateRange} window`}
          icon={<UserPlus className="w-4 h-4" />}
          isDark={isDark}
          onClick={() => onNavigate('analytics', 'user_growth')}
        />
        <KpiStatCard
          label="Total Posts"
          value={filteredPosts.length}
          subtext={`${allPosts.filter((p) => p.moderationStatus === 'removed').length} removed by moderation`}
          icon={<FileText className="w-4 h-4" />}
          isDark={isDark}
          onClick={() => onNavigate('content', 'all_posts')}
        />
        <KpiStatCard
          label="Comments & Reactions"
          value={totalComments + totalReactions}
          subtext={`${totalComments} comments · ${totalReactions} reactions · ${totalShares} shares`}
          icon={<Heart className="w-4 h-4" />}
          isDark={isDark}
          onClick={() => onNavigate('content', 'reactions')}
        />
        <KpiStatCard
          label="Photos & Videos Uploaded"
          value={mediaUploadedCount}
          subtext={`${allStories.length} stories · ${filteredPosts.filter((p) => p.mediaType === 'video').length} videos`}
          icon={<ImageIcon className="w-4 h-4" />}
          isDark={isDark}
          onClick={() => onNavigate('content', 'photos_videos')}
        />
        <KpiStatCard
          label="Pages & Groups"
          value={allPages.length + allGroups.length}
          subtext={`${allPages.length} pages · ${allGroups.length} groups`}
          icon={<Flag className="w-4 h-4" />}
          isDark={isDark}
          onClick={() => onNavigate('pages', 'all_pages')}
        />
        <KpiStatCard
          label="Pending Reports"
          value={pendingReportsCount}
          subtext={`${reports.filter((r) => r.priority === 'high' || r.priority === 'critical').length} high/critical priority`}
          icon={<AlertCircle className="w-4 h-4" />}
          isDark={isDark}
          onClick={() => onNavigate('moderation', 'pending_reports')}
        />
        <KpiStatCard
          label="Awaiting Admin Review"
          value={pendingReviewsCount}
          subtext="Pending payments, appeals & page verifications"
          icon={<CreditCard className="w-4 h-4" />}
          isDark={isDark}
          onClick={() => onNavigate('business', 'transactions')}
        />
        <KpiStatCard
          label="System Storage Status"
          value={`${storageHealth.usedKb} KB`}
          subtext={sysSettings.maintenanceMode ? 'Maintenance mode enabled' : 'All local services healthy'}
          icon={<Database className="w-4 h-4" />}
          isDark={isDark}
          onClick={() => onNavigate('dashboard', 'system_health')}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <DataBarChart
          title="User Registration Trend"
          subtitle="Verified account signups across time buckets"
          points={growthBuckets.map((b) => ({ label: b.label, value: b.users }))}
          isDark={isDark}
          emptyMessage="No user registrations recorded in this period."
        />
        <DataBarChart
          title="Content Publication Trend"
          subtitle="Posts, photos, and videos published"
          points={growthBuckets.map((b) => ({ label: b.label, value: b.posts }))}
          isDark={isDark}
          emptyMessage="No posts published in this period."
        />
        <DataBarChart
          title="Platform Engagement Volume"
          subtitle="Combined reactions, comments, and shares"
          points={growthBuckets.map((b) => ({ label: b.label, value: b.interactions }))}
          isDark={isDark}
          emptyMessage="No engagement interactions recorded yet."
        />
      </div>

      {/* Moderation Breakdown & Recent Admin Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <HorizontalDistribution
          title="Moderation Queue Breakdown"
          subtitle="Current distribution of submitted reports"
          isDark={isDark}
          items={[
            {
              label: 'Pending Triage',
              count: reports.filter((r) => r.status === 'pending').length,
              colorClass: 'bg-amber-500',
            },
            {
              label: 'Under Review / Escalated',
              count: reports.filter((r) => r.status === 'under_review' || r.status === 'escalated')
                .length,
              colorClass: 'bg-blue-600',
            },
            {
              label: 'Action Taken',
              count: reports.filter((r) => r.status === 'action_taken').length,
              colorClass: 'bg-emerald-600',
            },
            {
              label: 'Dismissed',
              count: reports.filter((r) => r.status === 'dismissed').length,
              colorClass: 'bg-slate-400',
            },
          ]}
        />

        <div
          className={`lg:col-span-2 rounded-xl border p-5 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90 shadow-2xs'
          }`}
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Recent Administrative Activities
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Authenticated audit log of recent moderator and administrator actions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('security', 'audit_logs')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View Full Audit Log
            </button>
          </div>

          {auditLogs.length === 0 ? (
            <div
              className={`h-40 rounded-lg flex flex-col items-center justify-center text-center px-4 ${
                isDark ? 'bg-slate-950/60 text-slate-500' : 'bg-slate-50 text-slate-500'
              }`}
            >
              <Activity className="w-5 h-5 mb-1.5 opacity-60" />
              <p className="text-xs">No administrative mutations have been logged yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {auditLogs.slice(0, 6).map((entry) => (
                <div
                  key={entry.id}
                  className="py-2.5 flex items-start justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}
                      >
                        {entry.action}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 truncate">{entry.targetLabel}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      By {entry.adminName} ({entry.adminRole.replace(/_/g, ' ')})
                      {entry.reason ? ` — "${entry.reason}"` : ''}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                    {formatDateTime(entry.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
