import React, { useState } from 'react';
import {
  Bell,
  Briefcase,
  Check,
  CreditCard,
  DollarSign,
  Headphones,
  Mail,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  Settings,
  Smartphone,
  TrendingUp,
  Wallet,
  X,
  Eye,
  Sparkles,
} from 'lucide-react';
import {
  PaymentGatewayConfig,
  PaymentMethod,
  SupportTicket,
  SystemAnnouncement,
} from '../../types';
import { db } from '../../services/db';
import { exportAuthorizedCsv, formatDateTime } from './adminConfig';
import {
  EmptyWorkspaceState,
  ExportCsvButton,
  KpiStatCard,
  WorkspaceSectionHeader,
} from './AdminSharedUI';

interface CommunicationBusinessModuleProps {
  mode: 'communication' | 'business';
  subView: string;
  isDark: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const CommunicationBusinessModule: React.FC<CommunicationBusinessModuleProps> = ({
  mode,
  subView,
  isDark,
  onNotify,
}) => {
  // Communication states
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annAudience, setAnnAudience] = useState<SystemAnnouncement['audience']>('all');
  const [annPriority, setAnnPriority] = useState<SystemAnnouncement['priority']>('info');
  const [annBroadcast, setAnnBroadcast] = useState(true);
  const [replyTextMap, setReplyTextMap] = useState<Record<string, string>>({});
  const [newTicketSubject, setNewTicketSubject] = useState('');
  const [newTicketMsg, setNewTicketMsg] = useState('');

  // Business & Payment Gateway states
  const [payFilter, setPayFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [adminNoteMap, setAdminNoteMap] = useState<Record<string, string>>({});
  const [showGatewaySettings, setShowGatewaySettings] = useState(false);
  const [previewScreenshotUrl, setPreviewScreenshotUrl] = useState<string | null>(null);
  const [gatewayForm, setGatewayForm] = useState<PaymentGatewayConfig>(() =>
    db.getPaymentGatewayConfig()
  );

  // Package & Payout states
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgPrice, setPkgPrice] = useState('1900');
  const [pkgDesc, setPkgDesc] = useState('');
  const [payoutRecipientId, setPayoutRecipientId] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<PaymentMethod>('bkash');
  const [payoutAccount, setPayoutAccount] = useState('');

  const safeUsers = db.getAdminSafeUsers();
  const allPosts = db.adminGetAllPosts();
  const allPages = db.adminGetAllPages();

  // =========================================================================
  // COMMUNICATION MODULE
  // =========================================================================
  if (mode === 'communication') {
    const msgTelemetry = db.adminGetMessagingTelemetry();
    const notifStats = db.adminGetNotificationStats();
    const announcements = db.getAnnouncements();
    const tickets = db.getSupportTickets();
    const sysSettings = db.getAdminSystemSettings();

    if (subView === 'messaging_monitoring') {
      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title="Messaging Service Monitoring"
            subtitle="Privacy-preserving operational telemetry for Messenger conversations, media attachments, and voice notes. Private message text is never exposed without legal/abuse escalation."
            isDark={isDark}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <KpiStatCard
              label="Total Conversations"
              value={msgTelemetry.totalConversations}
              subtext="Encrypted 1:1 threads"
              icon={<MessageSquare className="w-4 h-4" />}
              isDark={isDark}
            />
            <KpiStatCard
              label="Active Threads (24h)"
              value={msgTelemetry.activeTodayConversations}
              subtext="Updated within 24 hours"
              icon={<TrendingUp className="w-4 h-4" />}
              isDark={isDark}
            />
            <KpiStatCard
              label="Total Messages Sent"
              value={msgTelemetry.totalMessages}
              subtext="Aggregate platform volume"
              icon={<Send className="w-4 h-4" />}
              isDark={isDark}
            />
            <KpiStatCard
              label="Media Attachments"
              value={msgTelemetry.mediaMessages}
              subtext="Shared photos & previews"
              icon={<Smartphone className="w-4 h-4" />}
              isDark={isDark}
            />
            <KpiStatCard
              label="Voice Notes"
              value={msgTelemetry.voiceMessages}
              subtext="Audio clips delivered"
              icon={<Headphones className="w-4 h-4" />}
              isDark={isDark}
            />
          </div>
        </div>
      );
    }

    if (subView === 'notification_management') {
      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title="In-App Notification Management"
            subtitle="Monitor real-time notification delivery across friend requests, reactions, comments, and announcements."
            isDark={isDark}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiStatCard
              label="Total Notifications Dispatched"
              value={notifStats.totalNotifications}
              subtext={`${notifStats.unreadNotifications} currently unread`}
              icon={<Bell className="w-4 h-4" />}
              isDark={isDark}
            />
            <KpiStatCard
              label="In-App Delivery Engine"
              value={sysSettings.inAppNotificationsEnabled ? 'Enabled' : 'Paused'}
              subtext="Real-time popover & badge counter"
              icon={<Settings className="w-4 h-4" />}
              isDark={isDark}
            />
            <KpiStatCard
              label="Active Announcements"
              value={announcements.filter((a) => a.isActive).length}
              subtext="Broadcast notices"
              icon={<Megaphone className="w-4 h-4" />}
              isDark={isDark}
            />
          </div>

          <div
            className={`rounded-xl border p-5 flex items-center justify-between ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div>
              <h3 className="text-sm font-semibold">Global In-App Notification Dispatch</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Controls whether new broadcast announcements and social events trigger user bell alerts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const res = db.adminUpdateSystemSettings(
                  { inAppNotificationsEnabled: !sysSettings.inAppNotificationsEnabled },
                  'Toggled global in-app notification engine'
                );
                if (res.success) onNotify('Notification setting updated.');
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                sysSettings.inAppNotificationsEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-600 text-white'
              }`}
            >
              {sysSettings.inAppNotificationsEnabled ? 'Enabled (Click to Pause)' : 'Paused (Click to Enable)'}
            </button>
          </div>
        </div>
      );
    }

    if (subView === 'email_notifications' || subView === 'push_notifications') {
      const isEmail = subView === 'email_notifications';
      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title={isEmail ? 'Email Notifications Gateway' : 'Web Push Notifications Gateway'}
            subtitle={
              isEmail
                ? 'Transactional email configuration and sender identity.'
                : 'Browser Web Push (VAPID / FCM) channel configuration.'
            }
            isDark={isDark}
          />
          <div
            className={`rounded-xl border p-6 space-y-4 ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center shrink-0">
                {isEmail ? <Mail className="w-5 h-5" /> : <Smartphone className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="font-bold text-sm">
                  {isEmail
                    ? 'External SMTP Relay Not Connected (In-App Mode Active)'
                    : 'External Web Push Server Not Connected (In-App Bell Active)'}
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
                  {isEmail
                    ? `Juktora currently runs as a static-ready client application with support address "${sysSettings.supportEmail}". Outbound SMTP emails require connecting a backend mail provider; meanwhile, all user alerts and announcements are delivered reliably via In-App Notifications.`
                    : 'Real-time notifications are delivered immediately inside the web app header bell. Background OS push delivery when the tab is closed requires an external VAPID push worker.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (subView === 'support_requests') {
      return (
        <div className="space-y-6">
          <WorkspaceSectionHeader
            title="Member Support Requests & Helpdesk"
            subtitle="Respond to account, verification, billing, and technical support tickets."
            isDark={isDark}
          />

          {/* Log Support Request Form */}
          <div
            className={`rounded-xl border p-5 space-y-3 ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <h3 className="text-xs font-semibold">Log Support Ticket on Behalf of Member</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                value={newTicketSubject}
                onChange={(e) => setNewTicketSubject(e.target.value)}
                placeholder="Ticket subject (e.g., Verification inquiry)"
                className={`px-3 py-2 rounded-lg border outline-hidden ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                }`}
              />
              <input
                type="text"
                value={newTicketMsg}
                onChange={(e) => setNewTicketMsg(e.target.value)}
                placeholder="Member message details..."
                className={`px-3 py-2 rounded-lg border outline-hidden ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                }`}
              />
              <button
                type="button"
                onClick={() => {
                  if (!newTicketSubject.trim() || !newTicketMsg.trim()) return;
                  db.createSupportTicket({
                    subject: newTicketSubject,
                    category: 'account',
                    message: newTicketMsg,
                  });
                  setNewTicketSubject('');
                  setNewTicketMsg('');
                  onNotify('Support ticket created.');
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
              >
                Create Ticket
              </button>
            </div>
          </div>

          {tickets.length === 0 ? (
            <EmptyWorkspaceState
              title="No open support tickets"
              description="Support tickets submitted by users or logged by support staff appear here."
              isDark={isDark}
            />
          ) : (
            <div className="space-y-3">
              {tickets.map((tk: SupportTicket) => (
                <div
                  key={tk.id}
                  className={`rounded-xl border p-5 space-y-3 ${
                    isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-sm">{tk.subject}</span>
                      <span className="text-slate-500 ml-2">
                        · {tk.userName} · {tk.category} · {formatDateTime(tk.createdAt)}
                      </span>
                    </div>
                    <span className="font-semibold capitalize text-blue-600 dark:text-blue-400">
                      {tk.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{tk.message}</p>
                  {tk.adminReply && (
                    <div className="p-3 rounded-lg bg-blue-600/10 text-xs">
                      <strong>Official Reply ({tk.repliedBy}):</strong> {tk.adminReply}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyTextMap[tk.id] || ''}
                      onChange={(e) =>
                        setReplyTextMap((prev) => ({ ...prev, [tk.id]: e.target.value }))
                      }
                      placeholder="Write support response..."
                      className={`flex-1 px-3 py-2 rounded-lg border text-xs outline-hidden ${
                        isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const text = replyTextMap[tk.id] || 'Resolved by support team.';
                        const res = db.adminReplySupportTicket(tk.id, text, 'resolved');
                        if (res.success) {
                          setReplyTextMap((prev) => ({ ...prev, [tk.id]: '' }));
                          onNotify('Support reply sent & ticket marked resolved.');
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Reply &amp; Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    // Default Communication view: Platform Announcements
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Platform Announcements & Broadcasts"
          subtitle="Publish official announcements and optionally deliver instant in-app notifications to targeted member segments."
          isDark={isDark}
        />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const res = db.adminCreateAnnouncement({
              title: annTitle,
              message: annMessage,
              audience: annAudience,
              priority: annPriority,
              broadcastNotification: annBroadcast,
            });
            if (res.success) {
              setAnnTitle('');
              setAnnMessage('');
              onNotify('Platform announcement published.');
            } else {
              onNotify(res.error || 'Failed to publish.', 'error');
            }
          }}
          className={`rounded-xl border p-5 space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <h3 className="text-sm font-semibold">Compose New Announcement</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement headline..."
              className={`sm:col-span-1 px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            />
            <select
              value={annAudience}
              onChange={(e) => setAnnAudience(e.target.value as any)}
              className={`px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <option value="all">Audience: All Registered Users</option>
              <option value="verified">Audience: Verified Accounts Only</option>
              <option value="creators">Audience: Monetized Creators Only</option>
              <option value="admins">Audience: Administrators Only</option>
            </select>
            <select
              value={annPriority}
              onChange={(e) => setAnnPriority(e.target.value as any)}
              className={`px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <option value="info">Priority: Informational</option>
              <option value="warning">Priority: Policy / Update Notice</option>
              <option value="critical">Priority: Critical Alert</option>
            </select>
          </div>
          <textarea
            rows={3}
            value={annMessage}
            onChange={(e) => setAnnMessage(e.target.value)}
            placeholder="Write clear announcement details..."
            className={`w-full px-3 py-2 rounded-lg border text-xs outline-hidden ${
              isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
            }`}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={annBroadcast}
                onChange={(e) => setAnnBroadcast(e.target.checked)}
                className="accent-blue-600"
              />
              <span>Deliver to recipients&apos; In-App Notification Bell immediately</span>
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Publish Announcement
            </button>
          </div>
        </form>

        {announcements.length === 0 ? (
          <EmptyWorkspaceState
            title="No announcements published yet"
            description="Published platform announcements appear here with active toggle controls."
            isDark={isDark}
          />
        ) : (
          <div className="space-y-3">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className={`rounded-xl border p-4 flex items-center justify-between gap-4 text-xs ${
                  isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div>
                  <div className="font-bold text-sm">{ann.title}</div>
                  <p className="text-slate-500 mt-0.5">{ann.message}</p>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Audience: {ann.audience} · By {ann.createdBy} · {formatDateTime(ann.createdAt)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    db.adminToggleAnnouncement(ann.id);
                    onNotify('Announcement visibility toggled.');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    ann.isActive
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-500/20 text-slate-500'
                  }`}
                >
                  {ann.isActive ? 'Active' : 'Archived'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // BUSINESS & MONETIZATION MODULE
  // =========================================================================
  const paymentRequests = db.getPaymentRequests();
  const packages = db.getMonetizationPackages();
  const payouts = db.getPayoutRecords();
  const boostedPosts = allPosts.filter((p) => p.isBoosted || (p.boostBudget && p.boostBudget > 0));
  const monetizedUsers = safeUsers.filter((u) => u.isMonetized);
  const monetizedPages = allPages.filter((p) => p.isMonetized);

  const approvedRevenue = paymentRequests
    .filter((r) => r.status === 'approved')
    .reduce((sum, r) => sum + r.amount, 0);

  // Sub-view: Advertisers / Ad Campaigns / Ad Approvals / Campaign Analytics
  if (
    subView === 'advertisers' ||
    subView === 'ad_campaigns' ||
    subView === 'ad_approvals' ||
    subView === 'campaign_analytics'
  ) {
    const totalSpend = boostedPosts.reduce((s, p) => s + (p.boostBudget || 0), 0);
    const totalReach = boostedPosts.reduce((s, p) => s + (p.boostReach || 0), 0);
    const advertiserIds = Array.from(new Set(boostedPosts.map((p) => p.authorId)));

    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title={
            subView === 'advertisers'
              ? 'Active Advertisers Directory'
              : subView === 'ad_approvals'
              ? 'Ad & Boost Campaign Approvals'
              : subView === 'campaign_analytics'
              ? 'Ad Campaign Reach & Budget Analytics'
              : 'Sponsored Ad Campaigns'
          }
          subtitle="Manage boosted posts, review advertiser spend, and approve, pause, or reject sponsored campaigns."
          isDark={isDark}
        />

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <KpiStatCard
            label="Active Advertisers"
            value={advertiserIds.length}
            subtext="Accounts running boosts"
            icon={<Briefcase className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Boosted Campaigns"
            value={boostedPosts.length}
            subtext="Sponsored feed placements"
            icon={<Megaphone className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Total Campaign Spend"
            value={`BDT ${totalSpend.toLocaleString()}`}
            subtext="Verified boost budgets"
            icon={<DollarSign className="w-4 h-4" />}
            isDark={isDark}
          />
          <KpiStatCard
            label="Estimated Impressions"
            value={totalReach.toLocaleString()}
            subtext="Sponsored feed reach"
            icon={<TrendingUp className="w-4 h-4" />}
            isDark={isDark}
          />
        </div>

        {boostedPosts.length === 0 ? (
          <EmptyWorkspaceState
            title="No sponsored ad campaigns active"
            description="When users boost posts or have boost payment requests approved, their campaigns appear here."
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
                    <th className="px-4 py-3 font-semibold">Campaign Content</th>
                    <th className="px-4 py-3 font-semibold">Advertiser</th>
                    <th className="px-4 py-3 font-semibold">Budget · Reach</th>
                    <th className="px-4 py-3 font-semibold">Delivery Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {boostedPosts.map((p) => {
                    const author = safeUsers.find((u) => u.id === p.authorId)?.name || p.authorId;
                    const status = p.boostStatus || 'active';
                    return (
                      <tr key={p.id}>
                        <td className="px-4 py-3 max-w-xs truncate">
                          {p.content || 'Sponsored media post'}
                        </td>
                        <td className="px-4 py-3 font-medium">{author}</td>
                        <td className="px-4 py-3 font-mono tabular-nums">
                          BDT {(p.boostBudget || 0).toLocaleString()} ·{' '}
                          {(p.boostReach || 0).toLocaleString()} reach
                        </td>
                        <td className="px-4 py-3 capitalize font-semibold">{status}</td>
                        <td className="px-4 py-3 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              db.adminUpdateBoostStatus(p.id, 'active', 'Campaign approved');
                              onNotify('Campaign set to Active.');
                            }}
                            className="px-2.5 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              db.adminUpdateBoostStatus(p.id, 'paused', 'Paused by admin');
                              onNotify('Campaign paused.');
                            }}
                            className="px-2.5 py-1 rounded-md bg-amber-600 text-white font-semibold cursor-pointer"
                          >
                            Pause
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              db.adminUpdateBoostStatus(p.id, 'rejected', 'Policy non-compliance');
                              onNotify('Campaign rejected.');
                            }}
                            className="px-2.5 py-1 rounded-md bg-red-600 text-white font-semibold cursor-pointer"
                          >
                            Reject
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
      </div>
    );
  }

  // Sub-view: Creator Monetization
  if (subView === 'creator_monetization') {
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Creator Monetization & Plans"
          subtitle="Manage enrolled creators, monetized Pages, and subscription/ad-share tiers."
          isDark={isDark}
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div
            className={`rounded-xl border p-5 space-y-4 ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <h3 className="text-sm font-semibold">
              Active Monetization Packages ({packages.length})
            </h3>
            <div className="space-y-2.5">
              {packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className={`p-3.5 rounded-lg border text-xs flex items-center justify-between ${
                    isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div>
                    <div className="font-bold">{pkg.title}</div>
                    <div className="text-slate-500 mt-0.5">{pkg.description}</div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400 shrink-0 ml-3">
                    BDT {pkg.price.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5 text-xs">
              <h4 className="font-semibold">Create New Monetization Tier</h4>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={pkgTitle}
                  onChange={(e) => setPkgTitle(e.target.value)}
                  placeholder="Tier title..."
                  className={`px-3 py-2 rounded-lg border outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                />
                <input
                  type="number"
                  value={pkgPrice}
                  onChange={(e) => setPkgPrice(e.target.value)}
                  placeholder="Price (BDT)"
                  className={`px-3 py-2 rounded-lg border outline-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                />
              </div>
              <input
                type="text"
                value={pkgDesc}
                onChange={(e) => setPkgDesc(e.target.value)}
                placeholder="Tier benefits summary..."
                className={`w-full px-3 py-2 rounded-lg border outline-hidden ${
                  isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                }`}
              />
              <button
                type="button"
                onClick={() => {
                  if (!pkgTitle.trim()) return;
                  db.addMonetizationPackage({
                    id: `pkg_${Date.now()}`,
                    title: pkgTitle.trim(),
                    price: Number(pkgPrice) || 1500,
                    description: pkgDesc.trim() || 'Creator revenue program',
                    features: ['Ad revenue share', 'Creator analytics', 'Monthly payouts'],
                    forType: 'both',
                  });
                  setPkgTitle('');
                  setPkgDesc('');
                  onNotify('Monetization package published.');
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
              >
                Add Package
              </button>
            </div>
          </div>

          <div
            className={`rounded-xl border p-5 space-y-3 ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <h3 className="text-sm font-semibold">
              Enrolled Creators &amp; Pages ({monetizedUsers.length + monetizedPages.length})
            </h3>
            {monetizedUsers.length === 0 && monetizedPages.length === 0 ? (
              <p className="text-xs text-slate-500">
                No creators or Pages are currently enrolled in monetization.
              </p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                {monetizedUsers.map((u) => (
                  <div key={u.id} className="py-2.5 flex justify-between">
                    <span>{u.name} (Profile)</span>
                    <span className="font-mono tabular-nums">
                      Balance: BDT {(u.earnings || 0).toLocaleString()}
                    </span>
                  </div>
                ))}
                {monetizedPages.map((pg) => (
                  <div key={pg.id} className="py-2.5 flex justify-between">
                    <span>{pg.name} (Page)</span>
                    <span className="font-mono tabular-nums">
                      Balance: BDT {(pg.earnings || 0).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Sub-view: Payouts Ledger
  if (subView === 'payouts') {
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Creator Payouts & Disbursements"
          subtitle="Record and track creator earnings disbursements across bKash, Nagad, Rocket, and Bank Transfer."
          isDark={isDark}
        />

        <div
          className={`rounded-xl border p-5 space-y-3 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <h3 className="text-xs font-semibold">Schedule / Record Creator Payout</h3>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
            <select
              value={payoutRecipientId}
              onChange={(e) => setPayoutRecipientId(e.target.value)}
              className={`px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <option value="">Select Recipient...</option>
              {safeUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} (@{u.username})
                </option>
              ))}
            </select>
            <input
              type="number"
              value={payoutAmount}
              onChange={(e) => setPayoutAmount(e.target.value)}
              placeholder="Amount (BDT)"
              className={`px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            />
            <select
              value={payoutMethod}
              onChange={(e) => setPayoutMethod(e.target.value as PaymentMethod)}
              className={`px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <option value="bkash">bKash</option>
              <option value="nagad">Nagad</option>
              <option value="rocket">Rocket</option>
              <option value="bank">Bank Transfer</option>
            </select>
            <input
              type="text"
              value={payoutAccount}
              onChange={(e) => setPayoutAccount(e.target.value)}
              placeholder="Receiving wallet / account..."
              className={`px-3 py-2 rounded-lg border outline-hidden ${
                isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            />
            <button
              type="button"
              onClick={() => {
                const u = safeUsers.find((x) => x.id === payoutRecipientId);
                if (!u || !payoutAmount || !payoutAccount.trim()) return;
                const res = db.adminCreateOrUpdatePayout({
                  recipientId: u.id,
                  recipientName: u.name,
                  amount: Number(payoutAmount),
                  method: payoutMethod,
                  accountDetails: payoutAccount.trim(),
                  status: 'paid',
                });
                if (res.success) {
                  setPayoutAmount('');
                  setPayoutAccount('');
                  onNotify('Creator payout recorded.');
                } else {
                  onNotify(res.error || 'Error', 'error');
                }
              }}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer"
            >
              Record Payout
            </button>
          </div>
        </div>

        {payouts.length === 0 ? (
          <EmptyWorkspaceState
            title="No creator payouts recorded yet"
            description="Processed disbursements appear in this permanent financial ledger."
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
                  <th className="px-4 py-3 font-semibold">Recipient</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Method &amp; Account</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Processed At</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {payouts.map((po) => (
                  <tr key={po.id}>
                    <td className="px-4 py-3 font-semibold">{po.recipientName}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      BDT {po.amount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span className="uppercase font-semibold">{po.method}</span> ·{' '}
                      {po.accountDetails}
                    </td>
                    <td
                      className={`px-4 py-3 capitalize font-semibold ${
                        po.status === 'paid'
                          ? 'text-emerald-600'
                          : po.status === 'held'
                          ? 'text-rose-600'
                          : 'text-amber-500'
                      }`}
                    >
                      {po.status}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                      {formatDateTime(po.processedAt || po.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      {po.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => {
                            db.adminCreateOrUpdatePayout({
                              id: po.id,
                              recipientId: po.recipientId,
                              recipientName: po.recipientName,
                              amount: po.amount,
                              method: po.method,
                              accountDetails: po.accountDetails,
                              status: 'paid',
                            });
                            onNotify(`Marked payout of BDT ${po.amount} to ${po.recipientName} as Paid.`);
                          }}
                          className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                        >
                          Mark Paid
                        </button>
                      )}
                      {po.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => {
                            db.adminCreateOrUpdatePayout({
                              id: po.id,
                              recipientId: po.recipientId,
                              recipientName: po.recipientName,
                              amount: po.amount,
                              method: po.method,
                              accountDetails: po.accountDetails,
                              status: 'held',
                            });
                            onNotify(`Held payout for ${po.recipientName}.`, 'error');
                          }}
                          className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                      )}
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

  // Default Business Sub-view: Transactions & Manual Payment Approvals + Gateway Settings
  const filteredPayments = paymentRequests.filter((r) =>
    payFilter === 'all' ? true : r.status === payFilter
  );

  return (
    <div className="space-y-6">
      <WorkspaceSectionHeader
        title="Transactions, Payment Approvals & Gateways"
        subtitle="Verify bKash, Nagad, Rocket Personal (01883239867), and Bank Transfer TrxID submissions for Stars Gifts, Verified Badges, Monetization, and Post Boosts."
        isDark={isDark}
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowGatewaySettings((prev) => !prev)}
              className={`px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>{showGatewaySettings ? 'Hide Gateway Numbers' : 'Configure Payment Gateways'}</span>
            </button>
            <ExportCsvButton
              label="Export Ledger CSV"
              onClick={() => {
                const res = exportAuthorizedCsv(
                  `juktora_transactions_${new Date().toISOString().slice(0, 10)}.csv`,
                  ['Request ID', 'Member', 'Service', 'Amount', 'Method', 'Sender Phone', 'TrxID', 'Status', 'Date'],
                  filteredPayments.map((r) => [
                    r.id,
                    r.userName,
                    r.serviceTitle,
                    r.amount,
                    r.paymentMethod,
                    r.senderPhone,
                    r.transactionId,
                    r.status,
                    r.createdAt,
                  ])
                );
                if (res.success) onNotify('Exported transaction ledger.');
                else onNotify(res.error || 'Unauthorized', 'error');
              }}
              isDark={isDark}
            />
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <KpiStatCard
          label="Approved Platform Revenue"
          value={`BDT ${approvedRevenue.toLocaleString()}`}
          subtext="Verified manual settlements"
          icon={<DollarSign className="w-4 h-4" />}
          isDark={isDark}
        />
        <KpiStatCard
          label="Pending TrxID Approvals"
          value={paymentRequests.filter((r) => r.status === 'pending').length}
          subtext="Awaiting finance verification"
          icon={<CreditCard className="w-4 h-4" />}
          isDark={isDark}
        />
        <KpiStatCard
          label="Approved Settlements"
          value={paymentRequests.filter((r) => r.status === 'approved').length}
          subtext="Fulfilled automatically"
          icon={<Check className="w-4 h-4" />}
          isDark={isDark}
        />
        <KpiStatCard
          label="Rejected Submissions"
          value={paymentRequests.filter((r) => r.status === 'rejected').length}
          subtext="Invalid or mismatched TrxID"
          icon={<X className="w-4 h-4" />}
          isDark={isDark}
        />
      </div>

      {/* Collapsible Payment Gateway Merchant Numbers Configuration */}
      {showGatewaySettings && (
        <div
          className={`rounded-xl border p-5 space-y-4 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">
                Manual Receiving Accounts Configuration (AI Screenshot Cross-Check Targets)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                AI Vision automatically checks every submitted payment screenshot against these active numbers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                db.updatePaymentGatewayConfig(gatewayForm);
                onNotify('Payment receiving numbers saved.');
              }}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Save Gateway Config
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {(['bkash', 'nagad', 'rocket'] as const).map((gw) => (
              <div
                key={gw}
                className={`p-3.5 rounded-lg border space-y-2 ${
                  isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between font-bold uppercase">
                  <span>{gw}</span>
                  <input
                    type="checkbox"
                    checked={gatewayForm[gw].isActive}
                    onChange={(e) =>
                      setGatewayForm({
                        ...gatewayForm,
                        [gw]: { ...gatewayForm[gw], isActive: e.target.checked },
                      })
                    }
                    className="accent-blue-600"
                  />
                </div>
                <input
                  type="text"
                  value={gatewayForm[gw].number}
                  onChange={(e) =>
                    setGatewayForm({
                      ...gatewayForm,
                      [gw]: { ...gatewayForm[gw], number: e.target.value },
                    })
                  }
                  placeholder="Wallet number"
                  className={`w-full px-2.5 py-1.5 rounded-md border outline-hidden ${
                    isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                />
                <select
                  value={gatewayForm[gw].type}
                  onChange={(e) =>
                    setGatewayForm({
                      ...gatewayForm,
                      [gw]: { ...gatewayForm[gw], type: e.target.value as 'Personal' | 'Merchant' },
                    })
                  }
                  className={`w-full px-2.5 py-1.5 rounded-md border outline-hidden ${
                    isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  <option value="Personal">Personal</option>
                  <option value="Merchant">Merchant</option>
                </select>
              </div>
            ))}

            <div
              className={`p-3.5 rounded-lg border space-y-2 ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <span>BANK TRANSFER</span>
                <input
                  type="checkbox"
                  checked={gatewayForm.bankTransfer.isActive}
                  onChange={(e) =>
                    setGatewayForm({
                      ...gatewayForm,
                      bankTransfer: {
                        ...gatewayForm.bankTransfer,
                        isActive: e.target.checked,
                      },
                    })
                  }
                  className="accent-blue-600"
                />
              </div>
              <input
                type="text"
                value={gatewayForm.bankTransfer.bankName}
                onChange={(e) =>
                  setGatewayForm({
                    ...gatewayForm,
                    bankTransfer: { ...gatewayForm.bankTransfer, bankName: e.target.value },
                  })
                }
                placeholder="Bank Name"
                className={`w-full px-2.5 py-1.5 rounded-md border outline-hidden ${
                  isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                }`}
              />
              <input
                type="text"
                value={gatewayForm.bankTransfer.accountNumber}
                onChange={(e) =>
                  setGatewayForm({
                    ...gatewayForm,
                    bankTransfer: { ...gatewayForm.bankTransfer, accountNumber: e.target.value },
                  })
                }
                placeholder="Account Number"
                className={`w-full px-2.5 py-1.5 rounded-md border outline-hidden ${
                  isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                }`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-2">
        {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setPayFilter(st)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
              payFilter === st
                ? 'bg-blue-600 text-white'
                : isDark
                ? 'bg-slate-900 text-slate-400 border border-slate-800'
                : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {filteredPayments.length === 0 ? (
        <EmptyWorkspaceState
          title="No payment requests in this view"
          description="Incoming bKash, Nagad, Rocket, and Bank Transfer verification requests appear here immediately."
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
                  <th className="px-4 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold">Service &amp; Amount</th>
                  <th className="px-4 py-3 font-semibold">Method &amp; Screenshot</th>
                  <th className="px-4 py-3 font-semibold">TrxID &amp; AI Verdict</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Admin Override</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {filteredPayments.map((req) => (
                  <tr key={req.id}>
                    <td className="px-4 py-3 font-semibold">{req.userName}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{req.serviceTitle}</div>
                      <div className="font-mono tabular-nums text-blue-600 dark:text-blue-400 font-semibold">
                        BDT {req.amount.toLocaleString()}
                        {req.sendMoneyFee ? (
                          <span className="ml-1.5 text-[11px] text-amber-500 font-normal">
                            (Base ৳{req.baseAmount?.toLocaleString()} + Fee ৳{req.sendMoneyFee})
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="uppercase font-semibold">
                        {req.paymentMethod} · {req.senderPhone}
                      </div>
                      {req.screenshotDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewScreenshotUrl(req.screenshotDataUrl || null)}
                          className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600/15 text-blue-500 hover:bg-blue-600/25 text-[11px] font-semibold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>View Screenshot</span>
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="font-mono font-bold">{req.transactionId}</div>
                      {req.aiVerification && (
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-start gap-1">
                          <Sparkles className="w-3 h-3 text-blue-500 shrink-0 mt-0.5" />
                          <span className="line-clamp-2">{req.aiVerification.reasonBn}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 capitalize font-semibold">
                      <span
                        className={
                          req.status === 'approved'
                            ? 'text-emerald-500'
                            : req.status === 'rejected'
                            ? 'text-rose-500'
                            : 'text-amber-500'
                        }
                      >
                        {req.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {req.status !== 'approved' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="text"
                            value={adminNoteMap[req.id] || ''}
                            onChange={(e) =>
                              setAdminNoteMap((p) => ({ ...p, [req.id]: e.target.value }))
                            }
                            placeholder="Note..."
                            className={`w-24 px-2 py-1 rounded-md border text-xs outline-hidden ${
                              isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (db.approvePaymentRequest(req.id, adminNoteMap[req.id])) {
                                onNotify(`Approved ${req.serviceTitle} for ${req.userName}.`);
                              } else {
                                onNotify('Insufficient permission to approve payments.', 'error');
                              }
                            }}
                            className="px-2.5 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                          {req.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (db.rejectPaymentRequest(req.id, adminNoteMap[req.id])) {
                                  onNotify(`Rejected payment request ${req.transactionId}.`);
                                } else {
                                  onNotify('Insufficient permission.', 'error');
                                }
                              }}
                              className="px-2.5 py-1 rounded-md bg-red-600 text-white font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-500">{formatDateTime(req.reviewedAt)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Screenshot Lightbox Modal for Admins */}
      {previewScreenshotUrl && (
        <div
          className="fixed inset-0 z-[160] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewScreenshotUrl(null)}
        >
          <div
            className="relative max-w-lg w-full bg-slate-900 border border-slate-700 rounded-2xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-white">
              <span className="text-sm font-bold">Submitted Payment Screenshot</span>
              <button
                type="button"
                onClick={() => setPreviewScreenshotUrl(null)}
                className="p-1 rounded-full hover:bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-black flex items-center justify-center max-h-[75vh]">
              <img
                src={previewScreenshotUrl}
                alt="Submitted receipt screenshot"
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
