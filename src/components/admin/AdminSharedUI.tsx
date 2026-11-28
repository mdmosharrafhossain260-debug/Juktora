import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Inbox,
  ShieldAlert,
  X,
} from 'lucide-react';
import { DateRangeKey } from './adminConfig';

export interface WorkspaceThemeProps {
  isDark: boolean;
}

export const DateRangeSelector: React.FC<{
  value: DateRangeKey;
  onChange: (val: DateRangeKey) => void;
  isDark: boolean;
}> = ({ value, onChange, isDark }) => {
  const options: { id: DateRangeKey; label: string }[] = [
    { id: '7d', label: '7 Days' },
    { id: '30d', label: '30 Days' },
    { id: '90d', label: '90 Days' },
    { id: 'all', label: 'All Time' },
  ];
  return (
    <div
      className={`inline-flex items-center p-1 rounded-lg border ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
      }`}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            value === opt.id
              ? isDark
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-900 shadow-xs'
              : isDark
              ? 'text-slate-400 hover:text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
};

export const WorkspaceSectionHeader: React.FC<{
  title: string;
  subtitle: string;
  isDark: boolean;
  actions?: React.ReactNode;
}> = ({ title, subtitle, isDark, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800">
    <div>
      <h1
        className={`text-xl sm:text-2xl font-bold tracking-tight ${
          isDark ? 'text-white' : 'text-slate-900'
        }`}
      >
        {title}
      </h1>
      <p className={`text-xs sm:text-sm mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
        {subtitle}
      </p>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
  </div>
);

export const KpiStatCard: React.FC<{
  label: string;
  value: string | number;
  subtext: string;
  icon: React.ReactNode;
  isDark: boolean;
  onClick?: () => void;
}> = ({ label, value, subtext, icon, isDark, onClick }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`text-left w-full rounded-xl p-4 sm:p-5 border transition-colors ${
        isDark
          ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
          : 'bg-white border-slate-200/90 hover:border-slate-300 shadow-2xs'
      } ${onClick ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
          {label}
        </span>
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
            isDark ? 'bg-slate-800 text-blue-400' : 'bg-blue-50 text-blue-600'
          }`}
        >
          {icon}
        </div>
      </div>
      <div
        className={`mt-2 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums ${
          isDark ? 'text-white' : 'text-slate-900'
        }`}
      >
        {value}
      </div>
      <p className={`mt-1.5 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{subtext}</p>
    </Tag>
  );
};

export const DataBarChart: React.FC<{
  title: string;
  subtitle?: string;
  points: { label: string; value: number; secondaryLabel?: string }[];
  isDark: boolean;
  emptyMessage?: string;
  valueFormatter?: (v: number) => string;
}> = ({
  title,
  subtitle,
  points,
  isDark,
  emptyMessage = 'No recorded activity for the selected period.',
  valueFormatter = (v) => String(v),
}) => {
  const maxVal = Math.max(...points.map((p) => p.value), 0);
  const totalSum = points.reduce((acc, p) => acc + p.value, 0);

  return (
    <div
      className={`rounded-xl p-5 border ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90 shadow-2xs'
      }`}
    >
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <h3 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {title}
          </h3>
          {subtitle && (
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {subtitle}
            </p>
          )}
        </div>
        <span
          className={`text-xs font-mono tabular-nums ${
            isDark ? 'text-slate-400' : 'text-slate-600'
          }`}
        >
          Total: {valueFormatter(totalSum)}
        </span>
      </div>

      {points.length === 0 || maxVal === 0 ? (
        <div
          className={`h-44 rounded-lg flex flex-col items-center justify-center text-center px-4 ${
            isDark ? 'bg-slate-950/60 text-slate-500' : 'bg-slate-50 text-slate-500'
          }`}
        >
          <Inbox className="w-6 h-6 mb-2 opacity-60" />
          <p className="text-xs font-medium">{emptyMessage}</p>
        </div>
      ) : (
        <div className="h-48 flex items-end gap-2 sm:gap-3 pt-4">
          {points.map((pt, idx) => {
            const heightPct = maxVal > 0 ? Math.max((pt.value / maxVal) * 100, pt.value > 0 ? 8 : 2) : 2;
            return (
              <div
                key={`${pt.label}-${idx}`}
                className="flex-1 min-w-0 flex flex-col items-center h-full justify-end group"
              >
                <span
                  className={`text-[11px] font-mono tabular-nums mb-1.5 transition-opacity ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  {valueFormatter(pt.value)}
                </span>
                <div
                  className={`w-full max-w-12 rounded-t-md transition-all ${
                    pt.value > 0
                      ? 'bg-blue-600 group-hover:bg-blue-500'
                      : isDark
                      ? 'bg-slate-800'
                      : 'bg-slate-200'
                  }`}
                  style={{ height: `${heightPct}%` }}
                  title={`${pt.label}: ${valueFormatter(pt.value)}`}
                />
                <span
                  className={`mt-2 text-[11px] truncate w-full text-center ${
                    isDark ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  {pt.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const HorizontalDistribution: React.FC<{
  title: string;
  subtitle?: string;
  items: { label: string; count: number; colorClass?: string }[];
  isDark: boolean;
}> = ({ title, subtitle, items, isDark }) => {
  const total = items.reduce((acc, i) => acc + i.count, 0);
  return (
    <div
      className={`rounded-xl p-5 border ${
        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90 shadow-2xs'
      }`}
    >
      <div className="mb-4">
        <h3 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
          {title}
        </h3>
        {subtitle && (
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {subtitle}
          </p>
        )}
      </div>

      {total === 0 ? (
        <div
          className={`h-36 rounded-lg flex flex-col items-center justify-center text-center px-4 ${
            isDark ? 'bg-slate-950/60 text-slate-500' : 'bg-slate-50 text-slate-500'
          }`}
        >
          <Inbox className="w-5 h-5 mb-1.5 opacity-60" />
          <p className="text-xs">No records recorded yet.</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => {
            const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
            return (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{item.label}</span>
                  <span
                    className={`font-mono tabular-nums ${
                      isDark ? 'text-slate-400' : 'text-slate-600'
                    }`}
                  >
                    {item.count} · {pct}%
                  </span>
                </div>
                <div
                  className={`h-2 rounded-full overflow-hidden ${
                    isDark ? 'bg-slate-800' : 'bg-slate-100'
                  }`}
                >
                  <div
                    className={`h-full rounded-full ${item.colorClass || 'bg-blue-600'}`}
                    style={{ width: `${Math.max(pct, item.count > 0 ? 4 : 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const EmptyWorkspaceState: React.FC<{
  title: string;
  description: string;
  isDark: boolean;
  action?: React.ReactNode;
}> = ({ title, description, isDark, action }) => (
  <div
    className={`rounded-xl border p-10 text-center flex flex-col items-center justify-center ${
      isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90'
    }`}
  >
    <div
      className={`w-12 h-12 rounded-xl flex items-center justify-center mb-3 ${
        isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
      }`}
    >
      <Inbox className="w-6 h-6" />
    </div>
    <h3 className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>{title}</h3>
    <p className={`text-xs mt-1 max-w-md ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
      {description}
    </p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const TablePagination: React.FC<{
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (next: number) => void;
  onPageSizeChange: (size: number) => void;
  isDark: boolean;
}> = ({ totalItems, page, pageSize, onPageChange, onPageSizeChange, isDark }) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  return (
    <div
      className={`px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 text-xs ${
        isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-600'
      }`}
    >
      <div className="flex items-center gap-3 tabular-nums">
        <span>
          Showing <strong>{startIdx}</strong>–<strong>{endIdx}</strong> of{' '}
          <strong>{totalItems}</strong>
        </span>
        <select
          value={pageSize}
          onChange={(e) => {
            onPageSizeChange(Number(e.target.value));
            onPageChange(1);
          }}
          className={`px-2 py-1 rounded-md border text-xs outline-hidden cursor-pointer ${
            isDark
              ? 'bg-slate-800 border-slate-700 text-slate-200'
              : 'bg-white border-slate-200 text-slate-700'
          }`}
        >
          <option value={10}>10 / page</option>
          <option value={25}>25 / page</option>
          <option value={50}>50 / page</option>
        </select>
      </div>

      <div className="flex items-center gap-1.5 tabular-nums">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className={`px-2.5 py-1.5 rounded-md border inline-flex items-center gap-1 font-medium transition-colors ${
            safePage <= 1
              ? 'opacity-40 cursor-not-allowed'
              : 'cursor-pointer hover:bg-blue-600 hover:text-white hover:border-blue-600'
          } ${isDark ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-700'}`}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <span className="px-2">
          Page {safePage} of {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className={`px-2.5 py-1.5 rounded-md border inline-flex items-center gap-1 font-medium transition-colors ${
            safePage >= totalPages
              ? 'opacity-40 cursor-not-allowed'
              : 'cursor-pointer hover:bg-blue-600 hover:text-white hover:border-blue-600'
          } ${isDark ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-700'}`}
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const ExportCsvButton: React.FC<{
  label?: string;
  onClick: () => void;
  isDark: boolean;
}> = ({ label = 'Export CSV', onClick, isDark }) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
      isDark
        ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-2xs'
    }`}
  >
    <Download className="w-3.5 h-3.5" />
    <span>{label}</span>
  </button>
);

export const ActionReasonModal: React.FC<{
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  variant?: 'primary' | 'warning' | 'danger';
  showSuspendDays?: boolean;
  showBadgeSelector?: boolean;
  isDark: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    reason: string;
    suspendDays?: number;
    badgeType?: 'blue' | 'green' | 'red';
  }) => void;
}> = ({
  isOpen,
  title,
  description,
  confirmLabel,
  variant = 'primary',
  showSuspendDays = false,
  showBadgeSelector = false,
  isDark,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [suspendDays, setSuspendDays] = useState(7);
  const [badgeType, setBadgeType] = useState<'blue' | 'green' | 'red'>('blue');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || reason.trim().length < 4) {
      setError('Please enter a clear administrative reason (minimum 4 characters) for the audit log.');
      return;
    }
    const payload = {
      reason: reason.trim(),
      suspendDays: showSuspendDays ? suspendDays : undefined,
      badgeType: showBadgeSelector ? badgeType : undefined,
    };
    setReason('');
    setError('');
    onConfirm(payload);
  };

  const btnColors =
    variant === 'danger'
      ? 'bg-red-600 hover:bg-red-700 text-white'
      : variant === 'warning'
      ? 'bg-amber-600 hover:bg-amber-700 text-white'
      : 'bg-blue-600 hover:bg-blue-700 text-white';

  return (
    <div className="fixed inset-0 z-80 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`px-5 py-4 border-b flex items-center justify-between ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {variant === 'danger' ? (
              <ShieldAlert className="w-5 h-5 text-red-500" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-blue-500" />
            )}
            <h3 className="font-bold text-base">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-500/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            {description}
          </p>

          {showSuspendDays && (
            <div>
              <label className="block text-xs font-semibold mb-1.5">Suspension Duration</label>
              <select
                value={suspendDays}
                onChange={(e) => setSuspendDays(Number(e.target.value))}
                className={`w-full px-3 py-2 rounded-lg border text-sm outline-hidden ${
                  isDark
                    ? 'bg-slate-950 border-slate-700 text-white'
                    : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              >
                <option value={1}>24 Hours (1 Day)</option>
                <option value={3}>3 Days</option>
                <option value={7}>7 Days</option>
                <option value={14}>14 Days</option>
                <option value={30}>30 Days</option>
              </select>
            </div>
          )}

          {showBadgeSelector && (
            <div>
              <label className="block text-xs font-semibold mb-1.5">Verification Badge Tier</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'blue', label: 'Blue Standard' },
                    { id: 'green', label: 'Green Creator' },
                    { id: 'red', label: 'Red Official' },
                  ] as const
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBadgeType(b.id)}
                    className={`py-2 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      badgeType === b.id
                        ? 'border-blue-600 bg-blue-600/10 text-blue-600 dark:text-blue-400'
                        : isDark
                        ? 'border-slate-700 text-slate-300'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Mandatory Audit Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError('');
              }}
              placeholder="Document policy reference, ticket ID, or verification notes..."
              className={`w-full px-3 py-2 rounded-lg border text-sm outline-hidden focus:border-blue-500 ${
                isDark
                  ? 'bg-slate-950 border-slate-700 text-white placeholder-slate-500'
                  : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400'
              }`}
            />
            {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                isDark
                  ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${btnColors}`}
            >
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
