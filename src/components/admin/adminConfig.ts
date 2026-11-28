import { AdminPermission, AdminRoleType } from '../../types';
import { db } from '../../services/db';

export type DateRangeKey = '7d' | '30d' | '90d' | 'all';

export type AdminSectionId =
  | 'dashboard'
  | 'users'
  | 'content'
  | 'pages'
  | 'groups'
  | 'communication'
  | 'business'
  | 'moderation'
  | 'analytics'
  | 'security'
  | 'settings';

export interface AdminSubItem {
  id: string;
  label: string;
  requiredPermission?: AdminPermission;
}

export interface AdminNavSection {
  id: AdminSectionId;
  label: string;
  iconName: string;
  items: AdminSubItem[];
}

export const ADMIN_SIDEBAR_SECTIONS: AdminNavSection[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    iconName: 'LayoutDashboard',
    items: [
      { id: 'overview', label: 'Overview', requiredPermission: 'view_dashboard' },
      { id: 'analytics', label: 'Analytics', requiredPermission: 'view_dashboard' },
      { id: 'live_activity', label: 'Live Activity', requiredPermission: 'view_dashboard' },
      { id: 'system_health', label: 'System Health', requiredPermission: 'view_dashboard' },
    ],
  },
  {
    id: 'users',
    label: 'User Management',
    iconName: 'Users',
    items: [
      { id: 'all_users', label: 'All Users', requiredPermission: 'view_users' },
      { id: 'user_profiles', label: 'User Profiles', requiredPermission: 'view_users' },
      { id: 'verified_accounts', label: 'Verified Accounts', requiredPermission: 'view_users' },
      { id: 'suspended_accounts', label: 'Suspended Accounts', requiredPermission: 'view_users' },
      { id: 'banned_accounts', label: 'Banned Accounts', requiredPermission: 'view_users' },
      { id: 'user_reports', label: 'User Reports', requiredPermission: 'manage_reports' },
      { id: 'account_appeals', label: 'Account Appeals', requiredPermission: 'manage_reports' },
    ],
  },
  {
    id: 'content',
    label: 'Content Management',
    iconName: 'FileText',
    items: [
      { id: 'all_posts', label: 'All Posts', requiredPermission: 'view_content' },
      { id: 'photos_videos', label: 'Photos and Videos', requiredPermission: 'view_content' },
      { id: 'reels', label: 'Reels', requiredPermission: 'view_content' },
      { id: 'stories', label: 'Stories', requiredPermission: 'view_content' },
      { id: 'comments', label: 'Comments', requiredPermission: 'view_content' },
      { id: 'reactions', label: 'Reactions', requiredPermission: 'view_content' },
      { id: 'shared_content', label: 'Shared Content', requiredPermission: 'view_content' },
      { id: 'reported_content', label: 'Reported Content', requiredPermission: 'view_content' },
      { id: 'content_moderation', label: 'Content Moderation', requiredPermission: 'moderate_content' },
    ],
  },
  {
    id: 'pages',
    label: 'Pages Management',
    iconName: 'Flag',
    items: [
      { id: 'all_pages', label: 'All Pages' },
      { id: 'page_details', label: 'Page Details' },
      { id: 'page_verification', label: 'Page Verification', requiredPermission: 'manage_pages' },
      { id: 'page_admins', label: 'Page Administrators', requiredPermission: 'manage_pages' },
      { id: 'page_reports', label: 'Page Reports', requiredPermission: 'manage_reports' },
      { id: 'page_restrictions', label: 'Page Restrictions', requiredPermission: 'manage_pages' },
    ],
  },
  {
    id: 'groups',
    label: 'Groups Management',
    iconName: 'UsersRound',
    items: [
      { id: 'all_groups', label: 'All Groups' },
      { id: 'group_members', label: 'Group Members' },
      { id: 'group_admins', label: 'Group Administrators', requiredPermission: 'manage_groups' },
      { id: 'membership_requests', label: 'Membership Requests', requiredPermission: 'manage_groups' },
      { id: 'group_reports', label: 'Group Reports', requiredPermission: 'manage_reports' },
      { id: 'group_moderation', label: 'Group Moderation', requiredPermission: 'manage_groups' },
    ],
  },
  {
    id: 'communication',
    label: 'Communication',
    iconName: 'MessageSquare',
    items: [
      { id: 'messaging_monitoring', label: 'Messaging Service Monitoring', requiredPermission: 'manage_communication' },
      { id: 'notification_management', label: 'Notification Management', requiredPermission: 'manage_communication' },
      { id: 'email_notifications', label: 'Email Notifications', requiredPermission: 'manage_communication' },
      { id: 'push_notifications', label: 'Push Notifications', requiredPermission: 'manage_communication' },
      { id: 'announcements', label: 'Announcements', requiredPermission: 'manage_communication' },
      { id: 'support_requests', label: 'Support Requests', requiredPermission: 'manage_communication' },
    ],
  },
  {
    id: 'business',
    label: 'Business and Monetization',
    iconName: 'Briefcase',
    items: [
      { id: 'transactions', label: 'Transactions & Approvals', requiredPermission: 'approve_payments' },
      { id: 'advertisers', label: 'Advertisers', requiredPermission: 'manage_monetization' },
      { id: 'ad_campaigns', label: 'Ad Campaigns', requiredPermission: 'manage_monetization' },
      { id: 'ad_approvals', label: 'Ad Approvals', requiredPermission: 'manage_monetization' },
      { id: 'campaign_analytics', label: 'Campaign Analytics', requiredPermission: 'manage_monetization' },
      { id: 'creator_monetization', label: 'Creator Monetization', requiredPermission: 'manage_monetization' },
      { id: 'payouts', label: 'Payouts', requiredPermission: 'approve_payments' },
    ],
  },
  {
    id: 'moderation',
    label: 'Reports and Moderation',
    iconName: 'ShieldAlert',
    items: [
      { id: 'report_dashboard', label: 'Report Dashboard', requiredPermission: 'manage_reports' },
      { id: 'pending_reports', label: 'Pending Reports', requiredPermission: 'manage_reports' },
      { id: 'high_priority_reports', label: 'High-Priority Reports', requiredPermission: 'manage_reports' },
      { id: 'spam_detection', label: 'Spam Detection', requiredPermission: 'manage_reports' },
      { id: 'fake_account_review', label: 'Fake Account Review', requiredPermission: 'manage_reports' },
      { id: 'moderation_history', label: 'Moderation History', requiredPermission: 'manage_reports' },
      { id: 'appeals_management', label: 'Appeals Management', requiredPermission: 'manage_reports' },
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    iconName: 'BarChart3',
    items: [
      { id: 'user_growth', label: 'User Growth', requiredPermission: 'view_analytics' },
      { id: 'active_users', label: 'Active Users', requiredPermission: 'view_analytics' },
      { id: 'engagement_analytics', label: 'Engagement Analytics', requiredPermission: 'view_analytics' },
      { id: 'content_analytics', label: 'Content Analytics', requiredPermission: 'view_analytics' },
      { id: 'page_group_analytics', label: 'Page and Group Analytics', requiredPermission: 'view_analytics' },
      { id: 'revenue_analytics', label: 'Revenue Analytics', requiredPermission: 'view_analytics' },
      { id: 'exportable_reports', label: 'Exportable Reports', requiredPermission: 'export_data' },
    ],
  },
  {
    id: 'security',
    label: 'Security',
    iconName: 'Lock',
    items: [
      { id: 'admin_login_history', label: 'Admin Login History', requiredPermission: 'view_security' },
      { id: 'active_sessions', label: 'Active Sessions', requiredPermission: 'view_security' },
      { id: 'security_alerts', label: 'Security Alerts', requiredPermission: 'view_security' },
      { id: 'audit_logs', label: 'Audit Logs', requiredPermission: 'view_security' },
      { id: 'role_permission_management', label: 'Role and Permission Management', requiredPermission: 'manage_roles' },
      { id: 'api_integration_status', label: 'API and Integration Status', requiredPermission: 'view_security' },
    ],
  },
  {
    id: 'settings',
    label: 'System Settings',
    iconName: 'Settings',
    items: [
      { id: 'general_settings', label: 'General Settings', requiredPermission: 'manage_settings' },
      { id: 'branding_settings', label: 'Website Branding Settings', requiredPermission: 'manage_settings' },
      { id: 'registration_settings', label: 'Registration Settings', requiredPermission: 'manage_settings' },
      { id: 'content_policies', label: 'Content Policies', requiredPermission: 'manage_settings' },
      { id: 'notification_settings', label: 'Notification Settings', requiredPermission: 'manage_settings' },
      { id: 'upload_limits', label: 'Upload Limits', requiredPermission: 'manage_settings' },
      { id: 'feature_toggles', label: 'Feature Toggles', requiredPermission: 'manage_settings' },
      { id: 'maintenance_mode', label: 'Maintenance Mode', requiredPermission: 'manage_settings' },
      { id: 'backup_status', label: 'Backup Status', requiredPermission: 'manage_settings' },
      { id: 'language_timezone', label: 'Language and Time Zone', requiredPermission: 'manage_settings' },
    ],
  },
];

export const ADMIN_ROLE_LABELS: Record<AdminRoleType, { title: string; summary: string }> = {
  super_admin: {
    title: 'Super Admin',
    summary: 'Unrestricted platform governance, security configuration, and role matrix authority.',
  },
  administrator: {
    title: 'Administrator',
    summary: 'Full operational management across users, content, communities, monetization, and settings.',
  },
  user_support: {
    title: 'User Support',
    summary: 'Handles account inquiries, user warnings, verification reviews, and support tickets.',
  },
  content_moderator: {
    title: 'Content Moderator',
    summary: 'Reviews reported posts, comments, stories, and media with reversible enforcement.',
  },
  community_manager: {
    title: 'Community Manager',
    summary: 'Oversees Pages, Groups, community announcements, and membership governance.',
  },
  finance_manager: {
    title: 'Finance Manager',
    summary: 'Verifies payment transactions, ad campaigns, creator monetization packages, and payouts.',
  },
  analyst: {
    title: 'Analyst',
    summary: 'Accesses growth, engagement, content, and revenue analytics with authorized CSV export.',
  },
  read_only_auditor: {
    title: 'Read-Only Auditor',
    summary: 'Inspects dashboards, audit logs, security history, and records without mutation rights.',
  },
};

export const ADMIN_PERMISSION_LABELS: { id: AdminPermission; label: string; group: string }[] = [
  { id: 'view_dashboard', label: 'View Dashboard', group: 'Core' },
  { id: 'view_users', label: 'View User Directory', group: 'Users' },
  { id: 'manage_users', label: 'Warn & Suspend Users', group: 'Users' },
  { id: 'verify_users', label: 'Grant & Revoke Verification', group: 'Users' },
  { id: 'ban_users', label: 'Ban & Unban Accounts', group: 'Users' },
  { id: 'view_content', label: 'Inspect Platform Content', group: 'Content' },
  { id: 'moderate_content', label: 'Remove & Restore Content', group: 'Content' },
  { id: 'manage_pages', label: 'Manage Pages & Verification', group: 'Communities' },
  { id: 'manage_groups', label: 'Manage Groups & Requests', group: 'Communities' },
  { id: 'manage_reports', label: 'Resolve Reports & Appeals', group: 'Moderation' },
  { id: 'manage_communication', label: 'Announcements & Support', group: 'Communication' },
  { id: 'manage_monetization', label: 'Manage Ads & Packages', group: 'Business' },
  { id: 'approve_payments', label: 'Approve Payments & Payouts', group: 'Business' },
  { id: 'view_analytics', label: 'View Platform Analytics', group: 'Analytics' },
  { id: 'export_data', label: 'Export CSV & Backups', group: 'Analytics' },
  { id: 'view_security', label: 'View Security & Audit Logs', group: 'Security' },
  { id: 'manage_roles', label: 'Assign Roles & Permissions', group: 'Security' },
  { id: 'manage_settings', label: 'Modify System Settings', group: 'Settings' },
];

export function isWithinDateRange(dateInput: string | undefined, range: DateRangeKey): boolean {
  if (range === 'all' || !dateInput) return true;
  const ts = new Date(dateInput).getTime();
  if (Number.isNaN(ts)) return true;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  return Date.now() - ts <= days * 86_400_000;
}

export function formatShortDate(isoOrText?: string): string {
  if (!isoOrText) return '—';
  const d = new Date(isoOrText);
  if (Number.isNaN(d.getTime())) return isoOrText;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(isoOrText?: string): string {
  if (!isoOrText) return '—';
  const d = new Date(isoOrText);
  if (Number.isNaN(d.getTime())) return isoOrText;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function exportAuthorizedCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | undefined | null)[][]
): { success: boolean; error?: string } {
  if (!db.hasAdminPermission('export_data')) {
    return { success: false, error: 'Your administrative role does not have data export permission.' };
  }
  const escapeCell = (val: string | number | boolean | undefined | null) => {
    const str = val === undefined || val === null ? '' : String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  db.logAdminAction({
    action: 'Exported CSV Report',
    category: 'export',
    targetType: 'csv_export',
    targetId: filename,
    targetLabel: `${filename} (${rows.length} rows)`,
    reason: 'Authorized administrative CSV export',
  });
  return { success: true };
}
