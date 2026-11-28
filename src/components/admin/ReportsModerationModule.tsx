import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  ModerationReport,
  ReportPriority,
  ReportStatus,
  ReportTargetType,
} from '../../types';
import { checkContentModeration, db } from '../../services/db';
import { formatDateTime } from './adminConfig';
import {
  EmptyWorkspaceState,
  KpiStatCard,
  TablePagination,
  WorkspaceSectionHeader,
} from './AdminSharedUI';

interface ReportsModerationModuleProps {
  subView: string;
  isDark: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const ReportsModerationModule: React.FC<ReportsModerationModuleProps> = ({
  subView,
  isDark,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [targetFilter, setTargetFilter] = useState<'all' | ReportTargetType>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ReportPriority>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [noteInput, setNoteInput] = useState('');

  // File internal report modal
  const [showCreateReportModal, setShowCreateReportModal] = useState(false);
  const [newRepTargetType, setNewRepTargetType] = useState<ReportTargetType>('post');
  const [newRepTargetId, setNewRepTargetId] = useState('');
  const [newRepLabel, setNewRepLabel] = useState('');
  const [newRepCategory, setNewRepCategory] = useState('Spam or misleading content');
  const [newRepPriority, setNewRepPriority] = useState<ReportPriority>('medium');
  const [newRepDetails, setNewRepDetails] = useState('');

  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
    if (subView === 'pending_reports') {
      setStatusFilter('pending');
      setPriorityFilter('all');
    } else if (subView === 'high_priority_reports') {
      setStatusFilter('all');
      setPriorityFilter('high');
    } else {
      setStatusFilter('all');
      setPriorityFilter('all');
    }
  }, [subView]);

  const reports = db.getModerationReports();
  const appeals = db.getAccountAppeals();
  const auditLogs = db
    .getAdminAuditLogs()
    .filter((l) => l.category === 'moderation' || l.category === 'content' || l.category === 'user');
  const safeUsers = db.getAdminSafeUsers();
  const allPosts = db.adminGetAllPosts();
  const adminUsers = safeUsers.filter((u) => u.role === 'admin' || Boolean(u.adminRole));

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (subView === 'high_priority_reports') {
        if (r.priority !== 'high' && r.priority !== 'critical') return false;
      } else if (priorityFilter !== 'all' && r.priority !== priorityFilter) {
        return false;
      }
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (targetFilter !== 'all' && r.targetType !== targetFilter) return false;
      if (!q) return true;
      return (
        r.targetLabel.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [reports, searchQuery, statusFilter, targetFilter, priorityFilter, subView]);

  const paginatedReports = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredReports.slice(start, start + pageSize);
  }, [filteredReports, page, pageSize]);

  const activeReport: ModerationReport | null =
    reports.find((r) => r.id === selectedReportId) || null;

  // Live Spam Detection Scanner (Real content inspection)
  const spamScanResults = useMemo(() => {
    const hits: {
      id: string;
      kind: 'Post' | 'Comment';
      authorName: string;
      excerpt: string;
      postId: string;
      commentId?: string;
      reason: string;
    }[] = [];

    allPosts.forEach((p) => {
      if (p.moderationStatus === 'removed') return;
      const author = safeUsers.find((u) => u.id === p.authorId)?.name || p.authorId;
      const check = checkContentModeration(p.content);
      const urlMatches = p.content.match(/https?:\/\//gi);
      if (!check.isClean) {
        hits.push({
          id: p.id,
          kind: 'Post',
          authorName: author,
          excerpt: p.content.slice(0, 100),
          postId: p.id,
          reason: 'Prohibited keyword match',
        });
      } else if (urlMatches && urlMatches.length >= 3) {
        hits.push({
          id: p.id,
          kind: 'Post',
          authorName: author,
          excerpt: p.content.slice(0, 100),
          postId: p.id,
          reason: `High external link density (${urlMatches.length} URLs)`,
        });
      }

      p.comments.forEach((c) => {
        if (c.moderationStatus === 'removed') return;
        const cCheck = checkContentModeration(c.text);
        if (!cCheck.isClean) {
          hits.push({
            id: c.id,
            kind: 'Comment',
            authorName: safeUsers.find((u) => u.id === c.authorId)?.name || c.authorId,
            excerpt: c.text.slice(0, 100),
            postId: p.id,
            commentId: c.id,
            reason: 'Prohibited keyword in comment',
          });
        }
      });
    });
    return hits;
  }, [allPosts, safeUsers]);

  // Fake / Suspicious Account Heuristic Review
  const suspiciousAccounts = useMemo(() => {
    return safeUsers.filter((u) => {
      const repCount = reports.filter((r) => r.targetType === 'user' && r.targetId === u.id).length;
      return repCount >= 1 || (u.warningsCount || 0) >= 1;
    });
  }, [safeUsers, reports]);

  // Sub-view: Spam Detection
  if (subView === 'spam_detection') {
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Automated Spam & Policy Scanner"
          subtitle="Live scan across published posts and comments using prohibited keyword rules and link-density heuristics."
          isDark={isDark}
        />

        {spamScanResults.length === 0 ? (
          <EmptyWorkspaceState
            title="Zero spam or policy violations detected"
            description="All currently published posts and comments pass active keyword and link-density rules."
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
            {spamScanResults.map((hit) => (
              <div key={hit.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold">
                    {hit.kind} by {hit.authorName} ·{' '}
                    <span className="text-amber-500">{hit.reason}</span>
                  </div>
                  <p className="text-slate-500 mt-1">{hit.excerpt}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const res =
                      hit.kind === 'Post'
                        ? db.adminModeratePost(hit.postId, 'removed', hit.reason)
                        : db.adminModerateComment(
                            hit.postId,
                            hit.commentId!,
                            'removed',
                            hit.reason
                          );
                    if (res.success) onNotify(`${hit.kind} removed via Spam Scanner.`);
                    else onNotify(res.error || 'Error', 'error');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer shrink-0"
                >
                  Remove {hit.kind}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Sub-view: Fake Account Review
  if (subView === 'fake_account_review') {
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Fake & Impersonation Account Review"
          subtitle="Accounts with community impersonation reports or active warning flags requiring identity review."
          isDark={isDark}
        />

        {suspiciousAccounts.length === 0 ? (
          <EmptyWorkspaceState
            title="No accounts flagged for impersonation review"
            description="Accounts reported for fake identity or carrying warning flags appear here automatically."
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
            {suspiciousAccounts.map((u) => (
              <div key={u.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-3">
                  <img
                    src={u.avatar}
                    alt={u.name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover"
                  />
                  <div>
                    <div className="font-semibold text-sm">{u.name}</div>
                    <div className="text-slate-500">
                      @{u.username} · {u.warningsCount || 0} warning(s) · Status:{' '}
                      {u.accountStatus || 'active'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = db.adminSetUserStatus(
                        u.id,
                        'suspended',
                        'Suspended pending identity/impersonation verification',
                        7
                      );
                      if (res.success) onNotify(`${u.name} suspended for 7 days.`);
                      else onNotify(res.error || 'Error', 'error');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                  >
                    Suspend 7d
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Sub-view: Moderation History
  if (subView === 'moderation_history') {
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Complete Moderation History"
          subtitle="Chronological ledger of content removals, restorations, account warnings, and report resolutions."
          isDark={isDark}
        />

        {auditLogs.length === 0 ? (
          <EmptyWorkspaceState
            title="No moderation history entries yet"
            description="Every content removal, restoration, report resolution, and account warning is permanently logged here."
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
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Target</th>
                    <th className="px-4 py-3 font-semibold">Moderator</th>
                    <th className="px-4 py-3 font-semibold">Reason</th>
                    <th className="px-4 py-3 font-semibold">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3 font-semibold">{l.action}</td>
                      <td className="px-4 py-3">{l.targetLabel}</td>
                      <td className="px-4 py-3">{l.adminName}</td>
                      <td className="px-4 py-3 text-slate-500">{l.reason || '—'}</td>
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

  // Sub-view: Appeals Management
  if (subView === 'appeals_management') {
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Centralized Appeals Management"
          subtitle="Review appeals across accounts, posts, Pages, and Groups."
          isDark={isDark}
        />

        {appeals.length === 0 ? (
          <EmptyWorkspaceState
            title="No appeals filed"
            description="Appeals submitted against content removals or account restrictions appear here."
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
            {appeals.map((ap) => (
              <div key={ap.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold text-sm">
                    {ap.userName} · <span className="capitalize">{ap.targetType}</span>
                  </div>
                  <p className="text-slate-500 mt-1">{ap.appealStatement}</p>
                </div>
                {ap.status === 'pending' ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const r = db.adminResolveAppeal(
                          ap.id,
                          'approved',
                          'Approved via Moderation Center'
                        );
                        if (r.success) onNotify('Appeal approved and target restored.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const r = db.adminResolveAppeal(
                          ap.id,
                          'rejected',
                          'Original enforcement upheld after review'
                        );
                        if (r.success) onNotify('Appeal rejected.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  <span className="capitalize font-semibold text-slate-500">{ap.status}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Main Reports Triage Queue (report_dashboard, pending_reports, high_priority_reports)
  const handleBulkStatus = (status: ReportStatus) => {
    let count = 0;
    selectedIds.forEach((id) => {
      const r = db.adminUpdateReport(id, {
        status,
        resolutionReason: `Bulk updated to ${status}`,
      });
      if (r.success) count += 1;
    });
    setSelectedIds([]);
    onNotify(`Updated ${count} report(s) to ${status.replace(/_/g, ' ')}.`);
  };

  return (
    <div className="space-y-6">
      <WorkspaceSectionHeader
        title={
          subView === 'pending_reports'
            ? 'Pending Moderation Reports'
            : subView === 'high_priority_reports'
            ? 'High-Priority & Critical Escalations'
            : 'Centralized Reports & Moderation Center'
        }
        subtitle="Triage reported users, posts, comments, Pages, and Groups with moderator assignments and investigation notes."
        isDark={isDark}
        actions={
          <button
            type="button"
            onClick={() => setShowCreateReportModal(true)}
            className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Case Report</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <KpiStatCard
          label="Total Reports"
          value={reports.length}
          subtext="All submitted cases"
          icon={<ClipboardList className="w-4 h-4" />}
          isDark={isDark}
        />
        <KpiStatCard
          label="Pending Triage"
          value={reports.filter((r) => r.status === 'pending').length}
          subtext="Unreviewed reports"
          icon={<AlertTriangle className="w-4 h-4" />}
          isDark={isDark}
        />
        <KpiStatCard
          label="High / Critical Priority"
          value={reports.filter((r) => r.priority === 'high' || r.priority === 'critical').length}
          subtext="Immediate attention"
          icon={<ShieldAlert className="w-4 h-4" />}
          isDark={isDark}
        />
        <KpiStatCard
          label="Action Taken"
          value={reports.filter((r) => r.status === 'action_taken').length}
          subtext={`${reports.filter((r) => r.status === 'dismissed').length} dismissed`}
          icon={<CheckCircle2 className="w-4 h-4" />}
          isDark={isDark}
        />
      </div>

      {/* Filters */}
      <div
        className={`rounded-xl border p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search reports by target, category, reporter, or case ID..."
            className={`w-full pl-9 pr-4 py-2 rounded-lg border text-xs sm:text-sm outline-hidden ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className={`px-3 py-2 rounded-lg border text-xs font-medium outline-hidden ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-200'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="under_review">Under Review</option>
            <option value="escalated">Escalated</option>
            <option value="action_taken">Action Taken</option>
            <option value="dismissed">Dismissed</option>
            <option value="appealed">Appealed</option>
          </select>

          <select
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value as any)}
            className={`px-3 py-2 rounded-lg border text-xs font-medium outline-hidden ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-200'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <option value="all">All Target Types</option>
            <option value="user">Users</option>
            <option value="post">Posts</option>
            <option value="comment">Comments</option>
            <option value="page">Pages</option>
            <option value="group">Groups</option>
          </select>
        </div>
      </div>

      {/* Bulk Review Bar */}
      {selectedIds.length > 0 && (
        <div
          className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 ${
            isDark ? 'bg-blue-950/30 border-blue-800/60' : 'bg-blue-50 border-blue-200'
          }`}
        >
          <span className="text-xs font-semibold tabular-nums">
            {selectedIds.length} report(s) selected
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleBulkStatus('under_review')}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              Mark Under Review
            </button>
            <button
              type="button"
              onClick={() => handleBulkStatus('escalated')}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
            >
              Escalate
            </button>
            <button
              type="button"
              onClick={() => handleBulkStatus('dismissed')}
              className="px-3 py-1.5 rounded-lg bg-slate-600 text-white text-xs font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div
          className={`${
            activeReport ? 'xl:col-span-2' : 'xl:col-span-3'
          } rounded-xl border overflow-hidden ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          {filteredReports.length === 0 ? (
            <div className="p-8">
              <EmptyWorkspaceState
                title="No reports matching filter"
                description="User-submitted reports on posts, profiles, Pages, and Groups appear here in real time."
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
                            paginatedReports.length > 0 &&
                            paginatedReports.every((r) => selectedIds.includes(r.id))
                          }
                          onChange={() => {
                            const ids = paginatedReports.map((r) => r.id);
                            const allSel = ids.every((i) => selectedIds.includes(i));
                            setSelectedIds(
                              allSel
                                ? selectedIds.filter((i) => !ids.includes(i))
                                : Array.from(new Set([...selectedIds, ...ids]))
                            );
                          }}
                          className="accent-blue-600 cursor-pointer"
                        />
                      </th>
                      <th className="px-4 py-3 font-semibold">Target</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-semibold">Priority</th>
                      <th className="px-4 py-3 font-semibold">Status · Assignee</th>
                      <th className="px-4 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {paginatedReports.map((rep) => (
                      <tr key={rep.id}>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(rep.id)}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                prev.includes(rep.id)
                                  ? prev.filter((x) => x !== rep.id)
                                  : [...prev, rep.id]
                              )
                            }
                            className="accent-blue-600 cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold">{rep.targetLabel}</div>
                          <div className="text-[11px] text-slate-500 capitalize">
                            {rep.targetType} · Reported by {rep.reporterName}
                          </div>
                        </td>
                        <td className="px-4 py-3">{rep.category}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold capitalize ${
                              rep.priority === 'critical' || rep.priority === 'high'
                                ? 'text-red-500'
                                : rep.priority === 'medium'
                                ? 'text-amber-500'
                                : 'text-slate-500'
                            }`}
                          >
                            {rep.priority}
                          </span>
                        </td>
                        <td className="px-4 py-3 capitalize">
                          <div>{rep.status.replace(/_/g, ' ')}</div>
                          <div className="text-[11px] text-slate-500">
                            {rep.assignedModeratorName || 'Unassigned'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedReportId(rep.id)}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                          >
                            Investigate
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TablePagination
                totalItems={filteredReports.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                isDark={isDark}
              />
            </>
          )}
        </div>

        {/* Investigation Panel */}
        {activeReport && (
          <div
            className={`rounded-xl border p-5 space-y-4 h-fit ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Case Investigation</h3>
              <button
                type="button"
                onClick={() => setSelectedReportId(null)}
                className="p-1 rounded-lg hover:bg-slate-500/10 cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="font-semibold text-sm">{activeReport.targetLabel}</div>
              <div className="text-slate-500">
                Type: <span className="capitalize">{activeReport.targetType}</span> · Category:{' '}
                {activeReport.category}
              </div>
              {activeReport.details && (
                <p className="p-2.5 rounded-lg bg-slate-500/10 mt-1">{activeReport.details}</p>
              )}
            </div>

            {/* Moderator Assignment & Status */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block font-semibold mb-1">Status</label>
                <select
                  value={activeReport.status}
                  onChange={(e) => {
                    const res = db.adminUpdateReport(activeReport.id, {
                      status: e.target.value as ReportStatus,
                    });
                    if (res.success) onNotify('Case status updated.');
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg border outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <option value="pending">Pending</option>
                  <option value="under_review">Under Review</option>
                  <option value="escalated">Escalated</option>
                  <option value="action_taken">Action Taken</option>
                  <option value="dismissed">Dismissed</option>
                  <option value="appealed">Appealed</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Assign Moderator</label>
                <select
                  value={activeReport.assignedModeratorId || ''}
                  onChange={(e) => {
                    const mod = adminUsers.find((a) => a.id === e.target.value);
                    const res = db.adminUpdateReport(activeReport.id, {
                      assignedModeratorId: mod?.id || '',
                      assignedModeratorName: mod?.name || 'Unassigned',
                    });
                    if (res.success) onNotify('Moderator assigned.');
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg border outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <option value="">Unassigned</option>
                  {adminUsers.map((adm) => (
                    <option key={adm.id} value={adm.id}>
                      {adm.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Investigation Notes */}
            <div>
              <h4 className="text-xs font-semibold mb-1.5">
                Investigation Notes ({activeReport.investigationNotes.length})
              </h4>
              <div className="space-y-1.5 max-h-32 overflow-y-auto mb-2">
                {activeReport.investigationNotes.map((n) => (
                  <div
                    key={n.id}
                    className={`p-2 rounded-lg text-xs ${
                      isDark ? 'bg-slate-950' : 'bg-slate-50'
                    }`}
                  >
                    <div>{n.note}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {n.authorName} · {formatDateTime(n.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add investigation note..."
                  className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!noteInput.trim()) return;
                    const res = db.adminUpdateReport(activeReport.id, {
                      note: noteInput.trim(),
                      status:
                        activeReport.status === 'pending' ? 'under_review' : activeReport.status,
                    });
                    if (res.success) {
                      setNoteInput('');
                      onNotify('Note added to case file.');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>

            {/* Direct Target Enforcement */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
              {activeReport.targetType === 'post' && (
                <button
                  type="button"
                  onClick={() => {
                    db.adminModeratePost(
                      activeReport.targetId,
                      'removed',
                      `Removed via Case ${activeReport.id}`
                    );
                    db.adminUpdateReport(activeReport.id, {
                      status: 'action_taken',
                      resolutionAction: 'Post Removed',
                    });
                    onNotify('Target post removed & case marked Action Taken.');
                  }}
                  className="py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Remove Post
                </button>
              )}
              {activeReport.targetType === 'user' && (
                <button
                  type="button"
                  onClick={() => {
                    db.adminSetUserStatus(
                      activeReport.targetId,
                      'warned',
                      `Warning issued via Case ${activeReport.id}`
                    );
                    db.adminUpdateReport(activeReport.id, {
                      status: 'action_taken',
                      resolutionAction: 'User Warned',
                    });
                    onNotify('Warning issued & case resolved.');
                  }}
                  className="py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Warn User
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  db.adminUpdateReport(activeReport.id, {
                    status: 'dismissed',
                    resolutionAction: 'No Violation Found',
                  });
                  onNotify('Case dismissed.');
                }}
                className="py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Dismiss Report
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Case Report Modal */}
      {showCreateReportModal && (
        <div className="fixed inset-0 z-80 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`w-full max-w-md rounded-2xl border shadow-2xl p-5 space-y-4 ${
              isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Log Internal Moderation Case</h3>
              <button
                type="button"
                onClick={() => setShowCreateReportModal(false)}
                className="p-1 rounded-lg hover:bg-slate-500/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Target Type</label>
                <select
                  value={newRepTargetType}
                  onChange={(e) => setNewRepTargetType(e.target.value as ReportTargetType)}
                  className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <option value="post">Post</option>
                  <option value="user">User</option>
                  <option value="comment">Comment</option>
                  <option value="page">Page</option>
                  <option value="group">Group</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Priority</label>
                <select
                  value={newRepPriority}
                  onChange={(e) => setNewRepPriority(e.target.value as ReportPriority)}
                  className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Target Label / Name</label>
                <input
                  type="text"
                  value={newRepLabel}
                  onChange={(e) => setNewRepLabel(e.target.value)}
                  placeholder="e.g., Post excerpt or @username"
                  className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Target ID (Optional)</label>
                <input
                  type="text"
                  value={newRepTargetId}
                  onChange={(e) => setNewRepTargetId(e.target.value)}
                  placeholder="post_... or user_..."
                  className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Violation Category</label>
                <input
                  type="text"
                  value={newRepCategory}
                  onChange={(e) => setNewRepCategory(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Investigation Context</label>
                <textarea
                  rows={2}
                  value={newRepDetails}
                  onChange={(e) => setNewRepDetails(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateReportModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!newRepLabel.trim()) return;
                  db.submitModerationReport({
                    targetType: newRepTargetType,
                    targetId: newRepTargetId.trim() || `manual_${Date.now()}`,
                    targetLabel: newRepLabel.trim(),
                    category: newRepCategory.trim(),
                    details: newRepDetails.trim() || undefined,
                    priority: newRepPriority,
                  });
                  setShowCreateReportModal(false);
                  setNewRepLabel('');
                  setNewRepTargetId('');
                  setNewRepDetails('');
                  onNotify('Moderation case logged.');
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer"
              >
                Create Case
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
