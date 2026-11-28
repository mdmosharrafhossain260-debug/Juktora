import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Mail,
  Inbox,
  Star,
  Clock,
  Tag,
  Send,
  FileText,
  CalendarClock,
  Archive,
  AlertOctagon,
  Trash2,
  Search,
  RefreshCw,
  Settings,
  Plus,
  X,
  ArrowLeft,
  Paperclip,
  Bold,
  Italic,
  Underline,
  List,
  Link2,
  Eraser,
  Shield,
  Reply,
  ReplyAll,
  Forward,
  Printer,
  Check,
  Copy,
  Bookmark,
  ChevronDown,
  Undo2,
  Download,
  Lock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Users,
  Megaphone,
  MailOpen,
} from 'lucide-react';
import {
  MailAccount,
  MailAttachment,
  MailCategory,
  MailFolder,
  MailMessage,
  User,
} from '../types';
import { db, dbEventBus } from '../services/db';

interface MailViewProps {
  currentUser: User;
  onClose: () => void;
}

interface MailDirectoryEntry {
  userId: string;
  address: string;
  displayName: string;
  avatar?: string;
}

function formatMailTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sanitizeMailHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '#');
}

export const MailView: React.FC<MailViewProps> = ({ currentUser, onClose }) => {
  const isBn = db.getLanguage() === 'bn';

  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<MailAccount | null>(null);
  const [messages, setMessages] = useState<MailMessage[]>([]);
  const [directory, setDirectory] = useState<MailDirectoryEntry[]>([]);

  // Mailbox creation state
  const [setupHandle, setSetupHandle] = useState(() =>
    (currentUser.username || currentUser.name || 'member')
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 24) || 'user'
  );
  const [setupDisplayName, setSetupDisplayName] = useState(currentUser.name || '');
  const [handleCheck, setHandleCheck] = useState<{
    checking: boolean;
    available: boolean;
    reason: string;
  }>({ checking: false, available: true, reason: '' });
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  // Navigation & Filters
  const [activeFolder, setActiveFolder] = useState<MailFolder>('inbox');
  const [activeCategory, setActiveCategory] = useState<MailCategory>('primary');
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterUnread, setFilterUnread] = useState(false);
  const [filterHasAttachment, setFilterHasAttachment] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [expandedMsgIds, setExpandedMsgIds] = useState<string[]>([]);

  // Action menus & Popovers
  const [showSnoozeMenu, setShowSnoozeMenu] = useState(false);
  const [showLabelMenu, setShowLabelMenu] = useState(false);
  const [newLabelInput, setNewLabelInput] = useState('');
  const [showNewLabelBox, setShowNewLabelBox] = useState(false);

  // Confidential Passcode Prompt State
  const [unlockedConfIds, setUnlockedConfIds] = useState<string[]>([]);
  const [confPassInput, setConfPassInput] = useState<Record<string, string>>({});

  // Compose State
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeDraftId, setComposeDraftId] = useState<string | undefined>(undefined);
  const [composeThreadId, setComposeThreadId] = useState<string | undefined>(undefined);
  const [composeInReplyToId, setComposeInReplyToId] = useState<string | undefined>(undefined);
  const [composeFromAddress, setComposeFromAddress] = useState('');
  const [composeTo, setComposeTo] = useState<string[]>([]);
  const [composeCc, setComposeCc] = useState<string[]>([]);
  const [composeBcc, setComposeBcc] = useState<string[]>([]);
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [recipientDraftInput, setRecipientDraftInput] = useState('');
  const [ccDraftInput, setCcDraftInput] = useState('');
  const [bccDraftInput, setBccDraftInput] = useState('');
  const [activeRecipientField, setActiveRecipientField] = useState<'to' | 'cc' | 'bcc' | null>(null);
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBodyHtml, setComposeBodyHtml] = useState('');
  const [composeAttachments, setComposeAttachments] = useState<MailAttachment[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [confidentialHours, setConfidentialHours] = useState<number>(0);
  const [confidentialPasscode, setConfidentialPasscode] = useState('');
  const [showConfidentialPopover, setShowConfidentialPopover] = useState(false);
  const [scheduleDatetime, setScheduleDatetime] = useState('');
  const [showSchedulePopover, setShowSchedulePopover] = useState(false);
  const [showLinkInsertBox, setShowLinkInsertBox] = useState(false);
  const [linkInsertUrl, setLinkInsertUrl] = useState('');
  const [sendingMail, setSendingMail] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);

  // Toast + Undo Send
  const [toast, setToast] = useState<{
    text: string;
    undoMessageId?: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Settings form state
  const [settingsName, setSettingsName] = useState('');
  const [settingsSignature, setSettingsSignature] = useState('');
  const [settingsConvView, setSettingsConvView] = useState(true);
  const [settingsVacEnabled, setSettingsVacEnabled] = useState(false);
  const [settingsVacSubject, setSettingsVacSubject] = useState('');
  const [settingsVacMessage, setSettingsVacMessage] = useState('');
  const [newAliasHandle, setNewAliasHandle] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  const showToastMessage = (text: string, undoMessageId?: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ text, undoMessageId });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, undoMessageId ? 5200 : 3000);
  };

  const fetchMailbox = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/mail/messages?userId=${encodeURIComponent(currentUser.id)}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json = await res.json();
      if (!json?.ok) return;
      setAccount(json.account || null);
      setMessages(Array.isArray(json.messages) ? json.messages : []);
      setDirectory(Array.isArray(json.directory) ? json.directory : []);
      if (json.account) {
        setSettingsName(json.account.displayName || '');
        setSettingsSignature(json.account.signature || '');
        setSettingsConvView(json.account.conversationView !== false);
        setSettingsVacEnabled(Boolean(json.account.vacationResponder?.enabled));
        setSettingsVacSubject(json.account.vacationResponder?.subject || '');
        setSettingsVacMessage(json.account.vacationResponder?.message || '');
      }
    } catch {
      // ignore offline
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void fetchMailbox(false);
    const interval = window.setInterval(() => {
      void fetchMailbox(true);
    }, 15000);
    const unsub = dbEventBus.subscribe(() => {
      void fetchMailbox(true);
    });
    return () => {
      window.clearInterval(interval);
      unsub();
    };
  }, [currentUser.id]);

  // Live debounced handle availability check
  useEffect(() => {
    if (account) return;
    const clean = setupHandle.trim().toLowerCase().replace(/@juktora\.(mail|com)$/, '');
    if (!clean) {
      setHandleCheck({ checking: false, available: false, reason: 'Enter a username handle' });
      return;
    }
    setHandleCheck((prev) => ({ ...prev, checking: true }));
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/mail/check-address?handle=${encodeURIComponent(clean)}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const json = await res.json();
        setHandleCheck({
          checking: false,
          available: Boolean(json.available),
          reason: String(json.reason || ''),
        });
      } catch {
        setHandleCheck({ checking: false, available: true, reason: '' });
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [setupHandle, account]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    setCreatingAccount(true);
    try {
      const res = await fetch('/api/mail/account/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          handle: setupHandle.trim(),
          displayName: setupDisplayName.trim() || currentUser.name,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setSetupError(json?.error || 'Could not create mailbox.');
        return;
      }
      setAccount(json.account);
      await fetchMailbox(false);
    } catch {
      setSetupError('Network error while creating mailbox.');
    } finally {
      setCreatingAccount(false);
    }
  };

  // Folder counts
  const folderCounts = useMemo(() => {
    const unreadInbox = messages.filter(
      (m) => m.folder === 'inbox' && !m.snoozedUntilMs && !m.isRead
    ).length;
    const draftsCount = messages.filter((m) => m.folder === 'drafts').length;
    const scheduledCount = messages.filter((m) => m.folder === 'scheduled').length;
    const spamCount = messages.filter((m) => m.folder === 'spam').length;
    const snoozedCount = messages.filter((m) => Boolean(m.snoozedUntilMs)).length;
    const categoryUnread: Record<MailCategory, number> = {
      primary: messages.filter(
        (m) => m.folder === 'inbox' && !m.snoozedUntilMs && m.category === 'primary' && !m.isRead
      ).length,
      social: messages.filter(
        (m) => m.folder === 'inbox' && !m.snoozedUntilMs && m.category === 'social' && !m.isRead
      ).length,
      promotions: messages.filter(
        (m) => m.folder === 'inbox' && !m.snoozedUntilMs && m.category === 'promotions' && !m.isRead
      ).length,
    };
    return { unreadInbox, draftsCount, scheduledCount, spamCount, snoozedCount, categoryUnread };
  }, [messages]);

  // Filter messages according to active folder/label/category/search
  const filteredMessages = useMemo(() => {
    let q = searchQuery.trim().toLowerCase();
    let tokenHasAttach = filterHasAttachment;
    let tokenUnread = filterUnread;
    let tokenFrom = '';

    if (q.includes('has:attachment')) {
      tokenHasAttach = true;
      q = q.replace(/has:attachment/g, '').trim();
    }
    if (q.includes('is:unread')) {
      tokenUnread = true;
      q = q.replace(/is:unread/g, '').trim();
    }
    const fromMatch = q.match(/from:([^\s]+)/);
    if (fromMatch) {
      tokenFrom = fromMatch[1];
      q = q.replace(fromMatch[0], '').trim();
    }

    return messages.filter((m) => {
      if (selectedLabel) {
        if (!m.labels?.includes(selectedLabel) || m.folder === 'trash' || m.folder === 'spam') {
          return false;
        }
      } else if (activeFolder === 'inbox') {
        if (m.folder !== 'inbox' || Boolean(m.snoozedUntilMs)) return false;
        if (!q && m.category !== activeCategory) return false;
      } else if (activeFolder === 'starred') {
        if (!m.isStarred || m.folder === 'trash') return false;
      } else if (activeFolder === 'snoozed') {
        if (!m.snoozedUntilMs) return false;
      } else if (activeFolder === 'important') {
        if (!m.isImportant || m.folder === 'trash') return false;
      } else if (activeFolder === 'all') {
        if (m.folder === 'spam' || m.folder === 'trash') return false;
      } else {
        if (m.folder !== activeFolder) return false;
      }

      if (tokenUnread && m.isRead) return false;
      if (tokenHasAttach && (!m.attachments || m.attachments.length === 0)) return false;
      if (
        tokenFrom &&
        !m.fromAddress.toLowerCase().includes(tokenFrom) &&
        !m.fromName.toLowerCase().includes(tokenFrom)
      ) {
        return false;
      }
      if (q) {
        const hay = `${m.subject} ${m.bodyText} ${m.fromAddress} ${m.fromName} ${m.to.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    messages,
    activeFolder,
    activeCategory,
    selectedLabel,
    searchQuery,
    filterUnread,
    filterHasAttachment,
  ]);

  // Group into threads when conversationView is active
  const displayRows = useMemo(() => {
    const useThreads = account?.conversationView !== false && activeFolder !== 'drafts';
    if (!useThreads) {
      return filteredMessages.map((m) => ({
        threadId: m.id,
        latest: m,
        count: 1,
        hasUnread: !m.isRead,
        anyStarred: m.isStarred,
        anyImportant: m.isImportant,
        messageIds: [m.id],
      }));
    }
    const map = new Map<string, MailMessage[]>();
    for (const m of filteredMessages) {
      const key = m.threadId || m.id;
      const arr = map.get(key) || [];
      arr.push(m);
      map.set(key, arr);
    }
    return Array.from(map.entries())
      .map(([tid, list]) => {
        const sorted = [...list].sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        const latest = sorted[0];
        return {
          threadId: tid,
          latest,
          count: sorted.length,
          hasUnread: sorted.some((x) => !x.isRead),
          anyStarred: sorted.some((x) => x.isStarred),
          anyImportant: sorted.some((x) => x.isImportant),
          messageIds: sorted.map((x) => x.id),
        };
      })
      .sort((a, b) => (b.latest.updatedAtMs || 0) - (a.latest.updatedAtMs || 0));
  }, [filteredMessages, account?.conversationView, activeFolder]);

  const activeThreadMessages = useMemo(() => {
    if (!selectedThreadId) return [];
    const matched = messages
      .filter((m) => m.threadId === selectedThreadId || m.id === selectedThreadId)
      .sort((a, b) => (a.updatedAtMs || 0) - (b.updatedAtMs || 0));
    return matched;
  }, [messages, selectedThreadId]);

  const performMailAction = async (
    action: string,
    messageIds: string[],
    extra?: Record<string, any>
  ) => {
    if (messageIds.length === 0) return;
    // Optimistic update
    setMessages((prev) =>
      prev
        .map((m) => {
          if (!messageIds.includes(m.id)) return m;
          if (action === 'read') return { ...m, isRead: true };
          if (action === 'unread') return { ...m, isRead: false };
          if (action === 'star') return { ...m, isStarred: true };
          if (action === 'unstar') return { ...m, isStarred: false };
          if (action === 'important') return { ...m, isImportant: !m.isImportant };
          if (action === 'archive') return { ...m, folder: 'archive' as const };
          if (action === 'spam') return { ...m, folder: 'spam' as const };
          if (action === 'trash') return { ...m, folder: 'trash' as const };
          if (action === 'restore') return { ...m, folder: 'inbox' as const };
          if (action === 'snooze' && extra?.snoozedUntilMs) {
            return { ...m, snoozedUntilMs: extra.snoozedUntilMs };
          }
          if (action === 'toggle_label' && extra?.label) {
            const lbl = extra.label;
            const cur = m.labels || [];
            return {
              ...m,
              labels: cur.includes(lbl) ? cur.filter((x) => x !== lbl) : [...cur, lbl],
            };
          }
          return m;
        })
        .filter((m) => !(action === 'delete_forever' && messageIds.includes(m.id)))
    );

    try {
      await fetch('/api/mail/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          action,
          messageIds,
          ...extra,
        }),
      });
    } catch {
      // ignore
    }
  };

  const openThreadOrDraft = (row: (typeof displayRows)[number]) => {
    const latest = row.latest;
    if (latest.folder === 'drafts') {
      openCompose({
        draft: latest,
      });
      return;
    }
    setSelectedThreadId(row.threadId);
    setExpandedMsgIds([latest.id]);
    const unreadIds = row.messageIds.filter((id) => {
      const m = messages.find((x) => x.id === id);
      return m && !m.isRead;
    });
    if (unreadIds.length > 0) {
      void performMailAction('read', unreadIds);
    }
  };

  const openCompose = (opts?: {
    mode?: 'new' | 'reply' | 'reply_all' | 'forward';
    refMsg?: MailMessage;
    draft?: MailMessage;
  }) => {
    setComposeError(null);
    setShowConfidentialPopover(false);
    setShowSchedulePopover(false);
    setShowLinkInsertBox(false);
    setComposeFromAddress(account?.address || '');

    if (opts?.draft) {
      const d = opts.draft;
      setComposeDraftId(d.id);
      setComposeThreadId(d.threadId);
      setComposeInReplyToId(d.inReplyToId);
      setComposeTo(d.to || []);
      setComposeCc(d.cc || []);
      setComposeBcc(d.bcc || []);
      setShowCcBcc(Boolean((d.cc && d.cc.length) || (d.bcc && d.bcc.length)));
      setComposeSubject(d.subject || '');
      setComposeBodyHtml(d.bodyHtml || '');
      setComposeAttachments(d.attachments || []);
      setIsComposeOpen(true);
      window.setTimeout(() => {
        if (editorRef.current) editorRef.current.innerHTML = d.bodyHtml || '';
      }, 30);
      return;
    }

    const sigHtml = account?.signature
      ? `<br><br><div style="color:#94a3b8;font-size:12px;">${account.signature.replace(/\n/g, '<br>')}</div>`
      : '';

    const ref = opts?.refMsg;
    if (ref && (opts?.mode === 'reply' || opts?.mode === 'reply_all')) {
      const isReplyAll = opts.mode === 'reply_all';
      const baseTo =
        ref.fromAddress === account?.address ? ref.to : [ref.fromAddress];
      const baseCc = isReplyAll
        ? [...(ref.to || []), ...(ref.cc || [])].filter(
            (addr) => addr !== account?.address && !baseTo.includes(addr)
          )
        : [];
      setComposeDraftId(undefined);
      setComposeThreadId(ref.threadId);
      setComposeInReplyToId(ref.id);
      setComposeTo(baseTo);
      setComposeCc(baseCc);
      setComposeBcc([]);
      setShowCcBcc(baseCc.length > 0);
      setComposeSubject(ref.subject.startsWith('Re:') ? ref.subject : `Re: ${ref.subject}`);
      const quoted = `${sigHtml}<br><blockquote style="border-left:2px solid #475569;padding-left:10px;color:#94a3b8;">On ${new Date(
        ref.createdAt
      ).toLocaleString()}, ${ref.fromName} &lt;${ref.fromAddress}&gt; wrote:<br>${ref.bodyHtml || ref.bodyText}</blockquote>`;
      setComposeBodyHtml(quoted);
      setComposeAttachments([]);
      setIsComposeOpen(true);
      window.setTimeout(() => {
        if (editorRef.current) editorRef.current.innerHTML = quoted;
      }, 30);
      return;
    }

    if (ref && opts?.mode === 'forward') {
      setComposeDraftId(undefined);
      setComposeThreadId(undefined);
      setComposeInReplyToId(undefined);
      setComposeTo([]);
      setComposeCc([]);
      setComposeBcc([]);
      setShowCcBcc(false);
      setComposeSubject(ref.subject.startsWith('Fwd:') ? ref.subject : `Fwd: ${ref.subject}`);
      const fwd = `${sigHtml}<br><div style="color:#94a3b8;font-size:12px;">---------- Forwarded message ---------<br>From: ${ref.fromName} &lt;${ref.fromAddress}&gt;<br>Subject: ${ref.subject}<br><br>${ref.bodyHtml || ref.bodyText}</div>`;
      setComposeBodyHtml(fwd);
      setComposeAttachments(ref.attachments || []);
      setIsComposeOpen(true);
      window.setTimeout(() => {
        if (editorRef.current) editorRef.current.innerHTML = fwd;
      }, 30);
      return;
    }

    setComposeDraftId(undefined);
    setComposeThreadId(undefined);
    setComposeInReplyToId(undefined);
    setComposeTo([]);
    setComposeCc([]);
    setComposeBcc([]);
    setShowCcBcc(false);
    setComposeSubject('');
    setComposeBodyHtml(sigHtml);
    setComposeAttachments([]);
    setConfidentialHours(0);
    setConfidentialPasscode('');
    setScheduleDatetime('');
    setIsComposeOpen(true);
    window.setTimeout(() => {
      if (editorRef.current) editorRef.current.innerHTML = sigHtml;
    }, 30);
  };

  const addRecipientChip = (field: 'to' | 'cc' | 'bcc', raw: string) => {
    const clean = raw.trim().toLowerCase().replace(/,$/, '');
    if (!clean) return;
    const setter = field === 'to' ? setComposeTo : field === 'cc' ? setComposeCc : setComposeBcc;
    setter((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    if (field === 'to') setRecipientDraftInput('');
    if (field === 'cc') setCcDraftInput('');
    if (field === 'bcc') setBccDraftInput('');
  };

  const handleSaveDraft = async (silent = false) => {
    if (!account) return;
    const html = editorRef.current?.innerHTML ?? composeBodyHtml;
    const text = editorRef.current?.innerText ?? '';
    if (!composeTo.length && !composeSubject.trim() && !text.trim() && !composeAttachments.length) {
      return;
    }
    try {
      const res = await fetch('/api/mail/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          id: composeDraftId,
          threadId: composeThreadId,
          to: composeTo,
          cc: composeCc,
          bcc: composeBcc,
          subject: composeSubject,
          bodyHtml: html,
          bodyText: text,
          attachments: composeAttachments,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.draft?.id) setComposeDraftId(json.draft.id);
        if (!silent) {
          showToastMessage(isBn ? 'খসড়া সংরক্ষিত হয়েছে' : 'Draft saved');
          void fetchMailbox(true);
        }
      }
    } catch {
      // ignore
    }
  };

  const handleSendMail = async (scheduledAtOverride?: number) => {
    setComposeError(null);
    const pendingTo = recipientDraftInput.trim()
      ? [...composeTo, recipientDraftInput.trim().toLowerCase()]
      : composeTo;
    const pendingCc = ccDraftInput.trim()
      ? [...composeCc, ccDraftInput.trim().toLowerCase()]
      : composeCc;
    const pendingBcc = bccDraftInput.trim()
      ? [...composeBcc, bccDraftInput.trim().toLowerCase()]
      : composeBcc;

    if (pendingTo.length === 0 && pendingCc.length === 0 && pendingBcc.length === 0) {
      setComposeError(
        isBn ? 'অনুগ্রহ করে অন্তত একজন প্রাপকের ইমেইল লিখুন।' : 'Please specify at least one recipient.'
      );
      return;
    }

    const html = editorRef.current?.innerHTML ?? composeBodyHtml;
    const text = editorRef.current?.innerText ?? html.replace(/<[^>]+>/g, ' ').trim();
    setSendingMail(true);
    try {
      const res = await fetch('/api/mail/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          draftId: composeDraftId,
          threadId: composeThreadId,
          inReplyToId: composeInReplyToId,
          fromAddress: composeFromAddress || account?.address,
          to: pendingTo,
          cc: pendingCc,
          bcc: pendingBcc,
          subject: composeSubject.trim() || '(no subject)',
          bodyHtml: html,
          bodyText: text,
          attachments: composeAttachments,
          scheduledAtMs: scheduledAtOverride,
          confidentialExpiresAtMs:
            confidentialHours > 0 ? Date.now() + confidentialHours * 3600 * 1000 : undefined,
          confidentialPasscode: confidentialPasscode.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setComposeError(json?.error || 'Failed to send email.');
        return;
      }
      setIsComposeOpen(false);
      setRecipientDraftInput('');
      setCcDraftInput('');
      setBccDraftInput('');
      await fetchMailbox(true);
      showToastMessage(
        scheduledAtOverride
          ? isBn
            ? 'ইমেইল শিডিউল করা হয়েছে'
            : 'Message scheduled'
          : isBn
          ? 'মেইল পাঠানো হয়েছে'
          : 'Message sent',
        json.message?.id
      );
    } catch {
      setComposeError('Network error while sending email.');
    } finally {
      setSendingMail(false);
    }
  };

  const handleUndoSend = async (messageId: string) => {
    setToast(null);
    try {
      const res = await fetch('/api/mail/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          action: 'undo_send',
          messageId,
        }),
      });
      const json = await res.json();
      if (json?.recalledDraft) {
        await fetchMailbox(true);
        openCompose({ draft: json.recalledDraft });
      }
    } catch {
      // ignore
    }
  };

  const handleAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingAttachment(true);
    try {
      for (const file of Array.from(files)) {
        const readAsDataUrl = () =>
          new Promise<string>((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
            r.onerror = () => resolve('');
            r.readAsDataURL(file);
          });
        const dataUrl = await readAsDataUrl();
        let finalUrl = dataUrl;
        try {
          const uploadRes = await fetch('/api/media/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dataUrl, mimeType: file.type, fileName: file.name }),
          });
          if (uploadRes.ok) {
            const json = await uploadRes.json();
            if (json?.url) finalUrl = json.url;
          }
        } catch {
          // keep dataUrl fallback
        }
        if (finalUrl) {
          setComposeAttachments((prev) => [
            ...prev,
            {
              id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              size: file.size,
              mimeType: file.type || 'application/octet-stream',
              url: finalUrl,
            },
          ]);
        }
      }
    } finally {
      setUploadingAttachment(false);
      e.target.value = '';
    }
  };

  const handleSaveSettings = async (extraPayload?: Record<string, any>) => {
    if (!account) return;
    setSavingSettings(true);
    try {
      const res = await fetch('/api/mail/account/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          displayName: settingsName,
          signature: settingsSignature,
          conversationView: settingsConvView,
          vacationResponder: {
            enabled: settingsVacEnabled,
            subject: settingsVacSubject,
            message: settingsVacMessage,
          },
          ...extraPayload,
        }),
      });
      const json = await res.json();
      if (json?.ok && json.account) {
        setAccount(json.account);
        showToastMessage(isBn ? 'মেইল সেটিংস সংরক্ষিত হয়েছে' : 'Mail settings updated');
      } else if (json?.error) {
        showToastMessage(json.error);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const execEditorCmd = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
  };

  const recipientInputValue =
    activeRecipientField === 'cc'
      ? ccDraftInput
      : activeRecipientField === 'bcc'
      ? bccDraftInput
      : recipientDraftInput;

  const recipientSuggestions = useMemo(() => {
    if (!activeRecipientField) return [];
    const q = recipientInputValue.trim().toLowerCase();
    const already = new Set([...composeTo, ...composeCc, ...composeBcc]);
    return directory
      .filter(
        (d) =>
          !already.has(d.address) &&
          (!q ||
            d.address.toLowerCase().includes(q) ||
            d.displayName.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [activeRecipientField, recipientInputValue, directory, composeTo, composeCc, composeBcc]);

  if (loading) {
    return (
      <div className="min-h-screen w-full bg-[#111317] flex flex-col items-center justify-center p-6 text-center select-none">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#EA4335] via-[#FBBC05] to-[#1877F2] text-white flex items-center justify-center mb-4 shadow-xl animate-pulse">
          <Mail className="w-8 h-8" />
        </div>
        <p className="text-sm font-bold text-white">
          {isBn ? 'আপনার Juktora Mail লোড হচ্ছে...' : 'Loading your Juktora Mail workspace...'}
        </p>
      </div>
    );
  }

  // 1. Account Creation Screen if user hasn't registered their @juktora.com address yet
  if (!account) {
    return (
      <div className="min-h-screen w-full bg-[#111317] flex flex-col select-none">
        <header className="sticky top-0 z-30 bg-[#1a1d24] border-b border-white/10 px-4 sm:px-6 h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isBn ? 'যুক্তরায় ফিরুন' : 'Back to Juktora'}</span>
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#EA4335] via-[#1877F2] to-[#34A853] text-white flex items-center justify-center">
              <Mail className="w-4 h-4" />
            </div>
            <span className="text-sm font-extrabold text-white">Juktora Mail</span>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#1877F2]/20 text-[#4599FF] text-[11px] font-extrabold">
            @juktora.com
          </span>
        </header>

        <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full bg-[#1e2128] rounded-3xl border border-white/10 p-6 sm:p-8 shadow-2xl space-y-5">

          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#1877F2] via-sky-500 to-indigo-600 text-white flex items-center justify-center mx-auto shadow-lg">
              <Mail className="w-8 h-8" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white">
              {isBn
                ? 'আপনার নতুন Juktora Mail অ্যাকাউন্ট তৈরি করুন'
                : 'Create Your Personal @juktora.com Address'}
            </h1>
            <p className="text-xs sm:text-sm text-[#B0B3B8] max-w-md mx-auto">
              {isBn
                ? 'জিমেইলের সব আধুনিক ফিচারসহ নিজের ইমেইল ঠিকানা নিন এবং অন্য ইউজারদের সাথে দ্রুত মেইল আদান-প্রদান করুন।'
                : 'Claim your unique @juktora.com address with full Inbox tabs, Labels, Confidential expiring mail, Schedule Send, and instant delivery.'}
            </p>
          </div>

          <form onSubmit={handleCreateAccount} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-[#B0B3B8] block mb-1.5">
                {isBn ? 'আপনার নাম (Display Name)' : 'Display Name'}
              </label>
              <input
                type="text"
                required
                value={setupDisplayName}
                onChange={(e) => setSetupDisplayName(e.target.value)}
                placeholder="e.g. Tariqul Islam"
                className="w-full h-11 bg-[#18191a] border border-[#3E4042] rounded-xl px-3.5 text-sm text-white outline-hidden focus:border-[#1877F2]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[#B0B3B8] block mb-1.5">
                {isBn ? 'নতুন মেইল অ্যাড্রেস পছন্দ করুন' : 'Choose your new email address'}
              </label>
              <div className="flex items-center bg-[#18191a] border border-[#3E4042] focus-within:border-[#1877F2] rounded-xl overflow-hidden h-11">
                <input
                  type="text"
                  required
                  value={setupHandle}
                  onChange={(e) =>
                    setSetupHandle(
                      e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '')
                    )
                  }
                  placeholder="username"
                  className="flex-1 bg-transparent border-none outline-hidden px-3.5 text-sm text-white font-semibold"
                />
                <span className="px-3.5 h-full flex items-center bg-[#3A3B3C]/60 text-xs sm:text-sm font-bold text-[#4599FF] border-l border-[#3E4042]">
                  @juktora.com
                </span>
              </div>

              <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                {handleCheck.checking ? (
                  <span className="text-slate-400">Checking availability...</span>
                ) : handleCheck.available ? (
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {setupHandle}@juktora.com — {handleCheck.reason || 'Available!'}
                    </span>
                  </span>
                ) : (
                  <span className="text-rose-400 font-bold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{handleCheck.reason}</span>
                  </span>
                )}
              </div>
            </div>

            {setupError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs font-bold text-rose-300">
                {setupError}
              </div>
            )}

            <button
              type="submit"
              disabled={creatingAccount || !handleCheck.available}
              className="w-full py-3 rounded-xl bg-[#1877F2] hover:bg-blue-600 disabled:opacity-50 text-white text-sm font-extrabold cursor-pointer shadow-lg transition-colors"
            >
              {creatingAccount
                ? isBn
                  ? 'অ্যাকাউন্ট তৈরি হচ্ছে...'
                  : 'Creating Mailbox...'
                : isBn
                ? 'মেইল অ্যাকাউন্ট তৈরি করুন'
                : 'Create @juktora.com Account'}
            </button>
          </form>
          </div>
        </div>
      </div>
    );
  }

  // 2. Full Gmail-Style Workspace
  const folders: Array<{
    id: MailFolder;
    label: string;
    icon: any;
    badge?: number;
  }> = [
    { id: 'inbox', label: isBn ? 'ইনবক্স' : 'Inbox', icon: Inbox, badge: folderCounts.unreadInbox },
    { id: 'starred', label: isBn ? 'তারকাচিহ্নিত' : 'Starred', icon: Star },
    { id: 'snoozed', label: isBn ? 'স্নুজ করা' : 'Snoozed', icon: Clock, badge: folderCounts.snoozedCount },
    { id: 'important', label: isBn ? 'গুরুত্বপূর্ণ' : 'Important', icon: Bookmark },
    { id: 'sent', label: isBn ? 'পাঠানো মেইল' : 'Sent', icon: Send },
    { id: 'drafts', label: isBn ? 'খসড়া (Drafts)' : 'Drafts', icon: FileText, badge: folderCounts.draftsCount },
    { id: 'scheduled', label: isBn ? 'শিডিউল করা' : 'Scheduled', icon: CalendarClock, badge: folderCounts.scheduledCount },
    { id: 'all', label: isBn ? 'সব মেইল' : 'All Mail', icon: Mail },
    { id: 'spam', label: isBn ? 'স্প্যাম' : 'Spam', icon: AlertOctagon, badge: folderCounts.spamCount },
    { id: 'trash', label: isBn ? 'ট্র্যাশ' : 'Trash', icon: Trash2 },
  ];

  return (
    <div className="min-h-screen w-full bg-[#111317] flex flex-col select-none">
      {/* Standalone Gmail-Style Top App Bar */}
      <header className="sticky top-0 z-30 bg-[#1a1d24] border-b border-white/10 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            title={isBn ? 'যুক্তরায় ফিরুন' : 'Back to Juktora'}
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{isBn ? 'ফিরে যান' : 'Back'}</span>
          </button>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#EA4335] via-[#1877F2] to-[#34A853] text-white flex items-center justify-center shadow-md">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-extrabold text-white leading-none">
                Juktora Mail
              </h1>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(account.address).catch(() => {});
                  showToastMessage(isBn ? 'মেইল ঠিকানা কপি হয়েছে' : `Copied ${account.address}`);
                }}
                className="text-[11px] text-[#60A5FA] hover:underline flex items-center gap-1 mt-0.5 cursor-pointer"
              >
                <span className="truncate max-w-[160px] sm:max-w-none">{account.address}</span>
                <Copy className="w-2.5 h-2.5 shrink-0" />
              </button>
            </div>
          </div>
        </div>

        {/* Search Mail Bar (Gmail Pill Style) */}
        <div className="flex-1 min-w-[200px] max-w-2xl flex items-center gap-2.5 bg-[#262a34] focus-within:bg-[#2f3440] border border-white/10 focus-within:border-[#4599FF] rounded-full px-4 h-10 transition-colors">
          <Search className="w-4 h-4 text-[#B0B3B8] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isBn
                ? 'মেইলে খুঁজুন (from:, is:unread, has:attachment)...'
                : 'Search in mail (supports is:unread, has:attachment, from:)...'
            }
            className="bg-transparent border-none outline-hidden text-xs sm:text-sm text-white placeholder-[#B0B3B8] w-full"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterUnread((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer hidden md:inline-flex ${
              filterUnread ? 'bg-[#1877F2] text-white' : 'bg-white/10 hover:bg-white/15 text-[#E4E6EB]'
            }`}
          >
            is:unread
          </button>
          <button
            type="button"
            onClick={() => setFilterHasAttachment((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer hidden md:inline-flex ${
              filterHasAttachment ? 'bg-[#1877F2] text-white' : 'bg-white/10 hover:bg-white/15 text-[#E4E6EB]'
            }`}
          >
            has:attachment
          </button>
          <button
            type="button"
            onClick={() => void fetchMailbox(true)}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSettingsOpen((v) => !v);
              setSelectedThreadId(null);
            }}
            className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
              isSettingsOpen
                ? 'bg-[#1877F2] text-white'
                : 'bg-white/10 hover:bg-white/15 text-white'
            }`}
            title="Mail Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <img
            src={currentUser.avatar}
            alt={account.displayName}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full object-cover border border-white/20 hidden sm:block ml-1"
          />
        </div>
      </header>

      {/* Main Full-Height Split Gmail Workspace */}
      <div className="flex-1 flex flex-col md:flex-row w-full min-h-0 bg-[#111317]">
        {/* Left Navigation Rail */}
        <aside className="w-full md:w-64 shrink-0 bg-[#171920] border-b md:border-b-0 md:border-r border-white/10 p-3 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => openCompose({ mode: 'new' })}
              className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-[#1877F2] to-sky-500 hover:brightness-110 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'নতুন মেইল (Compose)' : 'Compose'}</span>
            </button>

            {/* Folders List (Horizontal scroll on mobile, vertical on desktop) */}
            <div className="flex md:flex-col gap-1 overflow-x-auto no-scrollbar pb-1">
              {folders.map((f) => {
                const Icon = f.icon;
                const active = !isSettingsOpen && !selectedLabel && activeFolder === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setIsSettingsOpen(false);
                      setSelectedLabel(null);
                      setActiveFolder(f.id);
                      setSelectedThreadId(null);
                      setSelectedMessageIds([]);
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#1877F2]/20 text-[#4599FF]'
                        : 'text-[#E4E6EB] hover:bg-[#3A3B3C]/65'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{f.label}</span>
                    </span>
                    {typeof f.badge === 'number' && f.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#1877F2] text-white text-[10px] font-extrabold">
                        {f.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Custom Labels Section */}
            <div className="pt-2 border-t border-[#3E4042]/70 hidden md:block">
              <div className="flex items-center justify-between px-2 mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#B0B3B8]">
                  {isBn ? 'লেবেলসমূহ' : 'Labels'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewLabelBox((v) => !v)}
                  className="p-1 rounded-md hover:bg-[#3A3B3C] text-[#4599FF] cursor-pointer"
                  title="Create Label"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {showNewLabelBox && (
                <div className="flex items-center gap-1 mb-2 px-1">
                  <input
                    type="text"
                    value={newLabelInput}
                    onChange={(e) => setNewLabelInput(e.target.value)}
                    placeholder="Label name"
                    className="flex-1 min-w-0 h-7 bg-[#18191a] border border-[#3E4042] rounded-lg px-2 text-xs text-white outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newLabelInput.trim();
                      if (!clean) return;
                      const nextLabels = Array.from(
                        new Set([...(account.customLabels || []), clean])
                      );
                      setAccount({ ...account, customLabels: nextLabels });
                      void handleSaveSettings({ customLabels: nextLabels });
                      setNewLabelInput('');
                      setShowNewLabelBox(false);
                    }}
                    className="px-2 h-7 rounded-lg bg-[#1877F2] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}

              <div className="space-y-0.5">
                {(account.customLabels || []).map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => {
                      setIsSettingsOpen(false);
                      setSelectedLabel(lbl);
                      setSelectedThreadId(null);
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      selectedLabel === lbl
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-[#B0B3B8] hover:bg-[#3A3B3C]/65 hover:text-white'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">{lbl}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Storage Quota Indicator */}
          <div className="hidden md:block p-2.5 rounded-xl bg-[#18191a]/80 border border-[#3E4042]/70 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#B0B3B8]">
              <span>{isBn ? 'স্টোরেজ' : 'Storage'}</span>
              <span>{messages.length} / 15 GB</span>
            </div>
            <div className="h-1.5 rounded-full bg-[#3A3B3C] overflow-hidden">
              <div
                className="h-full bg-[#1877F2] rounded-full"
                style={{ width: `${Math.min(100, Math.max(4, messages.length * 1.5))}%` }}
              />
            </div>
          </div>
        </aside>

        {/* Right Content Area */}
        <section className="flex-1 flex flex-col min-w-0">
          {isSettingsOpen ? (
            /* SETTINGS PANEL */
            <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
              <div className="flex items-center justify-between border-b border-[#3E4042]/70 pb-3">
                <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[#4599FF]" />
                  <span>{isBn ? 'Juktora Mail সেটিংস' : 'Juktora Mail Settings'}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-[#3A3B3C] text-xs font-bold text-white cursor-pointer"
                >
                  {isBn ? 'ইনবক্সে ফিরুন' : 'Back to Inbox'}
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[#242526] rounded-2xl border border-[#3E4042] p-4 space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#B0B3B8]">
                    {isBn ? 'প্রোফাইল ও সিগনেচার' : 'Identity & Signature'}
                  </h3>
                  <div>
                    <label className="text-xs font-bold text-slate-300 block mb-1">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={settingsName}
                      onChange={(e) => setSettingsName(e.target.value)}
                      className="w-full h-9 bg-[#18191a] border border-[#3E4042] rounded-xl px-3 text-xs text-white outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-300 block mb-1">
                      Email Signature
                    </label>
                    <textarea
                      rows={3}
                      value={settingsSignature}
                      onChange={(e) => setSettingsSignature(e.target.value)}
                      className="w-full bg-[#18191a] border border-[#3E4042] rounded-xl p-2.5 text-xs text-white outline-hidden"
                    />
                  </div>
                  <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
                    <span className="text-xs font-bold text-white">
                      {isBn
                        ? 'থ্রেড কনভারসেশন ভিউ চালু রাখুন'
                        : 'Conversation View (Group replies into threads)'}
                    </span>
                    <input
                      type="checkbox"
                      checked={settingsConvView}
                      onChange={(e) => setSettingsConvView(e.target.checked)}
                      className="w-4 h-4 accent-[#1877F2]"
                    />
                  </label>
                </div>

                {/* Aliases & Vacation Responder */}
                <div className="bg-[#242526] rounded-2xl border border-[#3E4042] p-4 space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#B0B3B8]">
                    {isBn ? 'মেইল অ্যালিয়াস ও ভ্যাকেশন রেসপন্ডার' : 'Aliases & Auto-Responder'}
                  </h3>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 block">
                      Additional @juktora.com Aliases ({account.aliases?.length || 0}/5)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newAliasHandle}
                        onChange={(e) =>
                          setNewAliasHandle(
                            e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '')
                          )
                        }
                        placeholder="alias-name"
                        className="flex-1 h-9 bg-[#18191a] border border-[#3E4042] rounded-xl px-3 text-xs text-white outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newAliasHandle.trim()) return;
                          void handleSaveSettings({ addAlias: newAliasHandle.trim() });
                          setNewAliasHandle('');
                        }}
                        className="px-3 h-9 rounded-xl bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
                      >
                        Add Alias
                      </button>
                    </div>
                    {(account.aliases || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {account.aliases.map((al) => (
                          <span
                            key={al}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#18191a] border border-[#3E4042] text-[11px] text-[#4599FF]"
                          >
                            <span>{al}</span>
                            <button
                              type="button"
                              onClick={() => void handleSaveSettings({ removeAlias: al })}
                              className="text-rose-400 hover:text-rose-300 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="h-px bg-[#3E4042]" />

                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-xs font-bold text-white">
                      {isBn ? 'ভ্যাকেশন অটো-রিপ্লাই চালু' : 'Vacation Auto-Responder ON'}
                    </span>
                    <input
                      type="checkbox"
                      checked={settingsVacEnabled}
                      onChange={(e) => setSettingsVacEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#1877F2]"
                    />
                  </label>
                  <input
                    type="text"
                    value={settingsVacSubject}
                    onChange={(e) => setSettingsVacSubject(e.target.value)}
                    placeholder="Auto-reply Subject"
                    className="w-full h-9 bg-[#18191a] border border-[#3E4042] rounded-xl px-3 text-xs text-white outline-hidden"
                  />
                  <textarea
                    rows={2}
                    value={settingsVacMessage}
                    onChange={(e) => setSettingsVacMessage(e.target.value)}
                    placeholder="Auto-reply message..."
                    className="w-full bg-[#18191a] border border-[#3E4042] rounded-xl p-2.5 text-xs text-white outline-hidden"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={savingSettings}
                onClick={() => void handleSaveSettings()}
                className="px-6 py-2.5 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-extrabold cursor-pointer"
              >
                {savingSettings ? 'Saving...' : isBn ? 'সব পরিবর্তন সংরক্ষণ করুন' : 'Save Settings'}
              </button>
            </div>
          ) : selectedThreadId && activeThreadMessages.length > 0 ? (
            /* THREAD / MESSAGE CONVERSATION READER */
            <div className="flex-1 flex flex-col min-w-0">
              <div className="px-4 py-2.5 border-b border-[#3E4042]/70 flex flex-wrap items-center justify-between gap-2 bg-[#242526]/40">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedThreadId(null)}
                    className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-[#E4E6EB] cursor-pointer"
                    title="Back"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void performMailAction(
                        'archive',
                        activeThreadMessages.map((m) => m.id)
                      );
                      setSelectedThreadId(null);
                      showToastMessage('Archived conversation');
                    }}
                    className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-[#E4E6EB] cursor-pointer"
                    title="Archive"
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void performMailAction(
                        'spam',
                        activeThreadMessages.map((m) => m.id)
                      );
                      setSelectedThreadId(null);
                      showToastMessage('Reported spam');
                    }}
                    className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-amber-400 cursor-pointer"
                    title="Report Spam"
                  >
                    <AlertOctagon className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const isTrash = activeFolder === 'trash';
                      void performMailAction(
                        isTrash ? 'delete_forever' : 'trash',
                        activeThreadMessages.map((m) => m.id)
                      );
                      setSelectedThreadId(null);
                      showToastMessage(isTrash ? 'Deleted forever' : 'Moved to Trash');
                    }}
                    className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-rose-400 cursor-pointer"
                    title={activeFolder === 'trash' ? 'Delete Forever' : 'Move to Trash'}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void performMailAction(
                        'unread',
                        [activeThreadMessages[activeThreadMessages.length - 1].id]
                      );
                      setSelectedThreadId(null);
                    }}
                    className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-[#E4E6EB] cursor-pointer"
                    title="Mark as Unread"
                  >
                    <MailOpen className="w-4 h-4" />
                  </button>

                  {/* Snooze Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowSnoozeMenu((s) => !s)}
                      className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-[#E4E6EB] cursor-pointer"
                      title="Snooze"
                    >
                      <Clock className="w-4 h-4" />
                    </button>
                    {showSnoozeMenu && (
                      <div className="absolute left-0 top-9 z-30 w-48 bg-[#242526] border border-[#3E4042] rounded-xl p-1.5 shadow-xl space-y-1">
                        {[
                          { label: 'Later today (+3h)', ms: Date.now() + 3 * 3600 * 1000 },
                          { label: 'Tomorrow morning', ms: Date.now() + 24 * 3600 * 1000 },
                          { label: 'Next week', ms: Date.now() + 7 * 24 * 3600 * 1000 },
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => {
                              setShowSnoozeMenu(false);
                              void performMailAction(
                                'snooze',
                                activeThreadMessages.map((m) => m.id),
                                { snoozedUntilMs: opt.ms }
                              );
                              setSelectedThreadId(null);
                              showToastMessage(`Snoozed (${opt.label})`);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#3A3B3C] text-xs font-semibold text-white cursor-pointer"
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Labels Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowLabelMenu((s) => !s)}
                      className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-[#E4E6EB] cursor-pointer"
                      title="Labels"
                    >
                      <Tag className="w-4 h-4" />
                    </button>
                    {showLabelMenu && (
                      <div className="absolute left-0 top-9 z-30 w-44 bg-[#242526] border border-[#3E4042] rounded-xl p-1.5 shadow-xl space-y-1">
                        {(account.customLabels || []).map((lbl) => {
                          const has = activeThreadMessages[0]?.labels?.includes(lbl);
                          return (
                            <button
                              key={lbl}
                              type="button"
                              onClick={() => {
                                void performMailAction(
                                  'toggle_label',
                                  activeThreadMessages.map((m) => m.id),
                                  { label: lbl }
                                );
                              }}
                              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#3A3B3C] text-xs text-white cursor-pointer"
                            >
                              <span>{lbl}</span>
                              {has && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1.5 rounded-lg bg-[#3A3B3C] hover:bg-[#4E4F50] text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[620px]">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-extrabold text-white">
                    {activeThreadMessages[0].subject}
                  </h2>
                  {activeThreadMessages[0].labels?.map((lbl) => (
                    <span
                      key={lbl}
                      className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold"
                    >
                      {lbl}
                    </span>
                  ))}
                </div>

                <div className="space-y-3">
                  {activeThreadMessages.map((msg) => {
                    const isExpanded =
                      expandedMsgIds.includes(msg.id) || activeThreadMessages.length === 1;
                    const needsConfUnlock =
                      Boolean(msg.confidentialPasscode) && !unlockedConfIds.includes(msg.id);
                    return (
                      <div
                        key={msg.id}
                        className="bg-[#242526] rounded-2xl border border-[#3E4042] overflow-hidden"
                      >
                        <div
                          onClick={() =>
                            setExpandedMsgIds((prev) =>
                              prev.includes(msg.id)
                                ? prev.filter((id) => id !== msg.id)
                                : [...prev, msg.id]
                            )
                          }
                          className="p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#2C2D2E]/70"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {msg.fromAvatar ? (
                              <img
                                src={msg.fromAvatar}
                                alt=""
                                className="w-9 h-9 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-[#1877F2]/25 text-[#4599FF] font-extrabold text-sm flex items-center justify-center shrink-0">
                                {(msg.fromName || msg.fromAddress).slice(0, 1).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                                {msg.fromName}{' '}
                                <span className="text-[11px] font-normal text-[#B0B3B8]">
                                  &lt;{msg.fromAddress}&gt;
                                </span>
                              </p>
                              <p className="text-[11px] text-[#B0B3B8] truncate">
                                to {msg.to.join(', ')}
                                {msg.cc && msg.cc.length > 0 ? ` · cc: ${msg.cc.join(', ')}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[11px] text-[#B0B3B8]">
                              {new Date(msg.createdAt).toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void performMailAction(msg.isStarred ? 'unstar' : 'star', [msg.id]);
                              }}
                              className="p-1 rounded-md hover:bg-white/10 cursor-pointer"
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  msg.isStarred ? 'fill-amber-400 text-amber-400' : 'text-slate-400'
                                }`}
                              />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="px-4 pb-4 pt-1 border-t border-[#3E4042]/60 space-y-3">
                            {msg.confidentialExpiresAtMs && (
                              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200 flex items-center gap-2">
                                <Shield className="w-4 h-4 text-amber-400 shrink-0" />
                                <span>
                                  Confidential Mode · Expires{' '}
                                  {new Date(msg.confidentialExpiresAtMs).toLocaleString()}
                                </span>
                              </div>
                            )}

                            {needsConfUnlock ? (
                              <div className="p-4 rounded-xl bg-[#18191a] border border-amber-500/30 space-y-2.5 max-w-sm">
                                <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Passcode required to view confidential content</span>
                                </p>
                                <div className="flex gap-2">
                                  <input
                                    type="password"
                                    value={confPassInput[msg.id] || ''}
                                    onChange={(e) =>
                                      setConfPassInput((prev) => ({
                                        ...prev,
                                        [msg.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Enter passcode"
                                    className="flex-1 h-8 bg-[#242526] border border-[#3E4042] rounded-lg px-2.5 text-xs text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (confPassInput[msg.id] === msg.confidentialPasscode) {
                                        setUnlockedConfIds((prev) => [...prev, msg.id]);
                                      } else {
                                        showToastMessage('Incorrect confidential passcode');
                                      }
                                    }}
                                    className="px-3 h-8 rounded-lg bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
                                  >
                                    Unlock
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div
                                className="text-sm text-[#E4E6EB] leading-relaxed prose prose-invert max-w-none"
                                dangerouslySetInnerHTML={{
                                  __html: sanitizeMailHtml(msg.bodyHtml || msg.bodyText),
                                }}
                              />
                            )}

                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className="pt-2 border-t border-[#3E4042]/60 flex flex-wrap gap-2">
                                {msg.attachments.map((att) => (
                                  <a
                                    key={att.id}
                                    href={att.url}
                                    download={att.name}
                                    className="px-3 py-2 rounded-xl bg-[#18191a] border border-[#3E4042] hover:border-[#1877F2] flex items-center gap-2 text-xs text-white"
                                  >
                                    <Paperclip className="w-3.5 h-3.5 text-[#4599FF]" />
                                    <span className="truncate max-w-[160px] font-semibold">
                                      {att.name}
                                    </span>
                                    <span className="text-[10px] text-[#B0B3B8]">
                                      ({formatFileSize(att.size)})
                                    </span>
                                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                                  </a>
                                ))}
                              </div>
                            )}

                            <div className="pt-2 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openCompose({ mode: 'reply', refMsg: msg })}
                                className="px-3.5 py-1.5 rounded-xl bg-[#3A3B3C] hover:bg-[#4E4F50] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                              >
                                <Reply className="w-3.5 h-3.5" />
                                <span>Reply</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openCompose({ mode: 'reply_all', refMsg: msg })}
                                className="px-3.5 py-1.5 rounded-xl bg-[#3A3B3C] hover:bg-[#4E4F50] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                              >
                                <ReplyAll className="w-3.5 h-3.5" />
                                <span>Reply All</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openCompose({ mode: 'forward', refMsg: msg })}
                                className="px-3.5 py-1.5 rounded-xl bg-[#3A3B3C] hover:bg-[#4E4F50] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                              >
                                <Forward className="w-3.5 h-3.5" />
                                <span>Forward</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* MESSAGE LIST VIEW */
            <div className="flex-1 flex flex-col min-w-0">
              {/* Bulk Action Toolbar */}
              <div className="px-3.5 py-2 border-b border-[#3E4042]/70 flex flex-wrap items-center justify-between gap-2 bg-[#242526]/40">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={
                      displayRows.length > 0 &&
                      displayRows.every((r) => r.messageIds.every((id) => selectedMessageIds.includes(id)))
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedMessageIds(displayRows.flatMap((r) => r.messageIds));
                      } else {
                        setSelectedMessageIds([]);
                      }
                    }}
                    className="w-4 h-4 accent-[#1877F2] cursor-pointer"
                  />

                  {selectedMessageIds.length > 0 ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          void performMailAction('archive', selectedMessageIds);
                          setSelectedMessageIds([]);
                          showToastMessage('Archived selected');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#3A3B3C] hover:bg-[#4E4F50] text-[11px] font-bold text-white cursor-pointer"
                      >
                        Archive
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void performMailAction('spam', selectedMessageIds);
                          setSelectedMessageIds([]);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#3A3B3C] hover:bg-[#4E4F50] text-[11px] font-bold text-amber-300 cursor-pointer"
                      >
                        Spam
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void performMailAction(
                            activeFolder === 'trash' ? 'delete_forever' : 'trash',
                            selectedMessageIds
                          );
                          setSelectedMessageIds([]);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#3A3B3C] hover:bg-[#4E4F50] text-[11px] font-bold text-rose-400 cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void performMailAction('read', selectedMessageIds);
                          setSelectedMessageIds([]);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#3A3B3C] hover:bg-[#4E4F50] text-[11px] font-bold text-white cursor-pointer"
                      >
                        Mark read
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-[#B0B3B8] capitalize">
                      {selectedLabel ? `Label: ${selectedLabel}` : activeFolder} ({displayRows.length})
                    </span>
                  )}
                </div>
              </div>

              {/* Inbox Primary / Social / Promotions Tabs */}
              {!selectedLabel && activeFolder === 'inbox' && !searchQuery.trim() && (
                <div className="grid grid-cols-3 border-b border-[#3E4042]/70 bg-[#242526]/25">
                  {[
                    {
                      id: 'primary' as const,
                      label: isBn ? 'প্রাইমারি' : 'Primary',
                      icon: Inbox,
                      count: folderCounts.categoryUnread.primary,
                    },
                    {
                      id: 'social' as const,
                      label: isBn ? 'সোশ্যাল' : 'Social',
                      icon: Users,
                      count: folderCounts.categoryUnread.social,
                    },
                    {
                      id: 'promotions' as const,
                      label: isBn ? 'প্রমোশনস' : 'Promotions',
                      icon: Megaphone,
                      count: folderCounts.categoryUnread.promotions,
                    },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeCategory === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveCategory(tab.id)}
                        className={`py-2.5 px-3 flex items-center justify-center gap-2 text-xs font-extrabold border-b-2 transition-colors cursor-pointer ${
                          active
                            ? 'border-[#1877F2] text-[#4599FF] bg-[#1877F2]/5'
                            : 'border-transparent text-[#B0B3B8] hover:bg-[#3A3B3C]/40'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{tab.label}</span>
                        {tab.count > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#1877F2] text-white text-[10px]">
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Rows List */}
              <div className="flex-1 overflow-y-auto divide-y divide-[#3E4042]/50">
                {displayRows.length === 0 ? (
                  <div className="p-12 text-center space-y-2">
                    <Inbox className="w-10 h-10 text-slate-600 mx-auto" />
                    <p className="text-sm font-bold text-[#E4E6EB]">
                      {isBn ? 'এই ফোল্ডারে কোনো মেইল নেই' : 'No conversations in this folder'}
                    </p>
                    <p className="text-xs text-[#B0B3B8]">
                      {isBn
                        ? 'নতুন মেইল পাঠাতে বাম দিকের Compose বাটনে ক্লিক করুন।'
                        : 'Click Compose to send an email to any @juktora.com member.'}
                    </p>
                  </div>
                ) : (
                  displayRows.map((row) => {
                    const m = row.latest;
                    const isChecked = row.messageIds.every((id) => selectedMessageIds.includes(id));
                    return (
                      <div
                        key={row.threadId}
                        onClick={() => openThreadOrDraft(row)}
                        className={`px-3.5 py-2.5 flex items-center gap-2.5 cursor-pointer transition-colors ${
                          row.hasUnread
                            ? 'bg-[#242526]/85 hover:bg-[#2C2D2E]'
                            : 'bg-[#18191a]/40 hover:bg-[#242526]/60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedMessageIds((prev) =>
                                Array.from(new Set([...prev, ...row.messageIds]))
                              );
                            } else {
                              setSelectedMessageIds((prev) =>
                                prev.filter((id) => !row.messageIds.includes(id))
                              );
                            }
                          }}
                          className="w-4 h-4 accent-[#1877F2] cursor-pointer shrink-0"
                        />

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void performMailAction(
                              row.anyStarred ? 'unstar' : 'star',
                              row.messageIds
                            );
                          }}
                          className="p-1 rounded-md hover:bg-white/10 cursor-pointer shrink-0"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              row.anyStarred ? 'fill-amber-400 text-amber-400' : 'text-slate-500'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void performMailAction('important', [m.id]);
                          }}
                          className="p-1 rounded-md hover:bg-white/10 cursor-pointer shrink-0 hidden sm:inline-flex"
                        >
                          <Bookmark
                            className={`w-3.5 h-3.5 ${
                              row.anyImportant ? 'fill-amber-500 text-amber-500' : 'text-slate-600'
                            }`}
                          />
                        </button>

                        {/* Sender */}
                        <div className="w-32 sm:w-44 truncate shrink-0 flex items-center gap-1.5">
                          <span
                            className={`text-xs truncate ${
                              m.folder === 'drafts'
                                ? 'text-rose-400 font-bold'
                                : row.hasUnread
                                ? 'font-extrabold text-white'
                                : 'font-medium text-slate-300'
                            }`}
                          >
                            {m.folder === 'drafts'
                              ? 'Draft'
                              : m.folder === 'sent'
                              ? `To: ${m.to[0] || ''}`
                              : m.fromName}
                          </span>
                          {row.count > 1 && (
                            <span className="text-[10px] font-bold text-[#B0B3B8]">
                              {row.count}
                            </span>
                          )}
                        </div>

                        {/* Subject + Snippet */}
                        <div className="flex-1 min-w-0 flex items-center gap-1.5">
                          {m.confidentialExpiresAtMs && (
                            <Shield className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          <span
                            className={`text-xs truncate max-w-[45%] sm:max-w-[38%] ${
                              row.hasUnread ? 'font-extrabold text-white' : 'font-semibold text-slate-200'
                            }`}
                          >
                            {m.subject || '(no subject)'}
                          </span>
                          <span className="text-xs text-[#B0B3B8] truncate flex-1">
                            — {m.bodyText}
                          </span>
                          {m.attachments && m.attachments.length > 0 && (
                            <Paperclip className="w-3.5 h-3.5 text-[#4599FF] shrink-0" />
                          )}
                        </div>

                        <span
                          className={`text-[11px] shrink-0 tabular-nums ${
                            row.hasUnread ? 'font-extrabold text-[#4599FF]' : 'text-[#B0B3B8]'
                          }`}
                        >
                          {formatMailTime(m.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Rich Gmail-Style Compose Panel (Docked Overlay for Drafting/Sending Email) */}
      {isComposeOpen && (
        <div
          onClick={() => void handleSaveDraft(true).then(() => setIsComposeOpen(false))}
          className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-[#242526] border border-[#3E4042] rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
          >
            {/* Compose Header */}
            <div className="px-4 py-3 bg-[#18191a] border-b border-[#3E4042] flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#4599FF]" />
                <span>{isBn ? 'নতুন ইমেইল' : 'New Message'}</span>
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSaveDraft(false)}
                  className="px-2.5 py-1 rounded-lg bg-[#3A3B3C] hover:bg-[#4E4F50] text-[11px] font-bold text-white cursor-pointer"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleSaveDraft(true);
                    setIsComposeOpen(false);
                  }}
                  className="p-1 rounded-full hover:bg-[#3A3B3C] text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-2 overflow-y-auto flex-1">
              {/* From Alias Selector */}
              {(account.aliases || []).length > 0 && (
                <div className="flex items-center gap-2 border-b border-[#3E4042]/60 pb-2 text-xs">
                  <span className="text-[#B0B3B8] font-bold w-12">From</span>
                  <select
                    value={composeFromAddress || account.address}
                    onChange={(e) => setComposeFromAddress(e.target.value)}
                    className="bg-transparent text-white font-semibold outline-hidden cursor-pointer"
                  >
                    <option value={account.address} className="bg-slate-900">
                      {account.address}
                    </option>
                    {account.aliases.map((al) => (
                      <option key={al} value={al} className="bg-slate-900">
                        {al}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* To Field with Autocomplete */}
              <div className="relative border-b border-[#3E4042]/60 pb-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-[#B0B3B8] font-bold w-8">To</span>
                  {composeTo.map((addr) => (
                    <span
                      key={addr}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1877F2]/20 border border-[#1877F2]/40 text-[11px] font-bold text-[#70B5FF]"
                    >
                      <span>{addr}</span>
                      <button
                        type="button"
                        onClick={() => setComposeTo((prev) => prev.filter((x) => x !== addr))}
                        className="hover:text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={recipientDraftInput}
                    onFocus={() => setActiveRecipientField('to')}
                    onChange={(e) => {
                      setActiveRecipientField('to');
                      setRecipientDraftInput(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addRecipientChip('to', recipientDraftInput);
                      }
                    }}
                    placeholder="user@juktora.com"
                    className="flex-1 min-w-[140px] bg-transparent border-none outline-hidden text-xs text-white"
                  />
                  {!showCcBcc && (
                    <button
                      type="button"
                      onClick={() => setShowCcBcc(true)}
                      className="text-[11px] font-bold text-[#4599FF] hover:underline cursor-pointer"
                    >
                      Cc/Bcc
                    </button>
                  )}
                </div>

                {/* Directory Autocomplete Suggestions */}
                {activeRecipientField && recipientSuggestions.length > 0 && (
                  <div className="absolute left-8 right-0 top-full mt-1 z-30 bg-[#18191a] border border-[#3E4042] rounded-xl shadow-2xl overflow-hidden">
                    {recipientSuggestions.map((entry) => (
                      <button
                        key={entry.address}
                        type="button"
                        onClick={() => {
                          addRecipientChip(activeRecipientField, entry.address);
                          setActiveRecipientField(null);
                        }}
                        className="w-full px-3 py-2 hover:bg-[#3A3B3C] flex items-center gap-2 text-left cursor-pointer"
                      >
                        {entry.avatar ? (
                          <img src={entry.avatar} alt="" className="w-6 h-6 rounded-full object-cover" />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-[#1877F2]/30 text-[#4599FF] text-[10px] font-bold flex items-center justify-center">
                            {entry.displayName.slice(0, 1)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{entry.displayName}</p>
                          <p className="text-[11px] text-[#4599FF] truncate">{entry.address}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {showCcBcc && (
                <>
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-[#3E4042]/60 pb-2">
                    <span className="text-xs text-[#B0B3B8] font-bold w-8">Cc</span>
                    {composeCc.map((addr) => (
                      <span
                        key={addr}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-700 text-[11px] text-white"
                      >
                        <span>{addr}</span>
                        <button
                          type="button"
                          onClick={() => setComposeCc((prev) => prev.filter((x) => x !== addr))}
                          className="cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={ccDraftInput}
                      onFocus={() => setActiveRecipientField('cc')}
                      onChange={(e) => setCcDraftInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          addRecipientChip('cc', ccDraftInput);
                        }
                      }}
                      placeholder="cc@juktora.com"
                      className="flex-1 min-w-[140px] bg-transparent border-none outline-hidden text-xs text-white"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-[#3E4042]/60 pb-2">
                    <span className="text-xs text-[#B0B3B8] font-bold w-8">Bcc</span>
                    {composeBcc.map((addr) => (
                      <span
                        key={addr}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-700 text-[11px] text-white"
                      >
                        <span>{addr}</span>
                        <button
                          type="button"
                          onClick={() => setComposeBcc((prev) => prev.filter((x) => x !== addr))}
                          className="cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={bccDraftInput}
                      onFocus={() => setActiveRecipientField('bcc')}
                      onChange={(e) => setBccDraftInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          addRecipientChip('bcc', bccDraftInput);
                        }
                      }}
                      placeholder="bcc@juktora.com"
                      className="flex-1 min-w-[140px] bg-transparent border-none outline-hidden text-xs text-white"
                    />
                  </div>
                </>
              )}

              {/* Subject */}
              <div className="border-b border-[#3E4042]/60 pb-2">
                <input
                  type="text"
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder={isBn ? 'বিষয় (Subject)' : 'Subject'}
                  className="w-full bg-transparent border-none outline-hidden text-sm font-bold text-white placeholder-[#B0B3B8]"
                />
              </div>

              {/* Formatting Toolbar */}
              <div className="flex flex-wrap items-center gap-1 py-1 border-b border-[#3E4042]/60">
                <button
                  type="button"
                  onClick={() => execEditorCmd('bold')}
                  className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-slate-200 cursor-pointer"
                  title="Bold"
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => execEditorCmd('italic')}
                  className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-slate-200 cursor-pointer"
                  title="Italic"
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => execEditorCmd('underline')}
                  className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-slate-200 cursor-pointer"
                  title="Underline"
                >
                  <Underline className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => execEditorCmd('insertUnorderedList')}
                  className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-slate-200 cursor-pointer"
                  title="Bullet List"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowLinkInsertBox((v) => !v)}
                  className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-slate-200 cursor-pointer"
                  title="Insert Link"
                >
                  <Link2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => execEditorCmd('removeFormat')}
                  className="p-1.5 rounded-lg hover:bg-[#3A3B3C] text-slate-200 cursor-pointer"
                  title="Clear Formatting"
                >
                  <Eraser className="w-3.5 h-3.5" />
                </button>
              </div>

              {showLinkInsertBox && (
                <div className="flex items-center gap-2 p-2 rounded-xl bg-[#18191a] border border-[#3E4042]">
                  <input
                    type="url"
                    value={linkInsertUrl}
                    onChange={(e) => setLinkInsertUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="flex-1 bg-transparent text-xs text-white outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (linkInsertUrl.trim()) {
                        execEditorCmd('createLink', linkInsertUrl.trim());
                      }
                      setLinkInsertUrl('');
                      setShowLinkInsertBox(false);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#1877F2] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Insert
                  </button>
                </div>
              )}

              {/* Rich Editor Area */}
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={(e) => setComposeBodyHtml(e.currentTarget.innerHTML)}
                className="min-h-[190px] max-h-[280px] overflow-y-auto p-2 text-sm text-[#E4E6EB] outline-hidden bg-[#18191a]/50 rounded-xl border border-[#3E4042]/60"
              />

              {/* Attachments Preview */}
              {composeAttachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {composeAttachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#18191a] border border-[#3E4042] text-xs text-white"
                    >
                      <Paperclip className="w-3 h-3 text-[#4599FF]" />
                      <span className="truncate max-w-[140px]">{att.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setComposeAttachments((prev) => prev.filter((x) => x.id !== att.id))
                        }
                        className="text-rose-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Confidential & Schedule Popovers */}
              {showConfidentialPopover && (
                <div className="p-3 rounded-xl bg-[#18191a] border border-amber-500/40 space-y-2">
                  <p className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                    <Shield className="w-4 h-4" />
                    <span>Confidential Mode Settings</span>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={confidentialHours}
                      onChange={(e) => setConfidentialHours(Number(e.target.value))}
                      className="h-8 bg-[#242526] border border-[#3E4042] rounded-lg px-2 text-xs text-white"
                    >
                      <option value={0}>No expiry (Off)</option>
                      <option value={1}>Expires in 1 hour</option>
                      <option value={24}>Expires in 1 day</option>
                      <option value={168}>Expires in 1 week</option>
                    </select>
                    <input
                      type="text"
                      value={confidentialPasscode}
                      onChange={(e) => setConfidentialPasscode(e.target.value)}
                      placeholder="Optional passcode"
                      className="h-8 bg-[#242526] border border-[#3E4042] rounded-lg px-2 text-xs text-white"
                    />
                  </div>
                </div>
              )}

              {showSchedulePopover && (
                <div className="p-3 rounded-xl bg-[#18191a] border border-[#1877F2]/40 flex flex-wrap items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#4599FF]" />
                  <input
                    type="datetime-local"
                    value={scheduleDatetime}
                    onChange={(e) => setScheduleDatetime(e.target.value)}
                    className="h-8 bg-[#242526] border border-[#3E4042] rounded-lg px-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const ts = new Date(scheduleDatetime).getTime();
                      if (!Number.isFinite(ts) || ts <= Date.now()) {
                        setComposeError('Pick a future date & time to schedule.');
                        return;
                      }
                      void handleSendMail(ts);
                    }}
                    className="px-3 h-8 rounded-lg bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
                  >
                    Confirm Schedule
                  </button>
                </div>
              )}

              {composeError && (
                <p className="text-xs font-bold text-rose-400">{composeError}</p>
              )}
            </div>

            {/* Compose Footer Actions */}
            <div className="px-4 py-3 bg-[#18191a] border-t border-[#3E4042] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={sendingMail}
                  onClick={() => void handleSendMail()}
                  className="px-5 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{sendingMail ? 'Sending...' : 'Send'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSchedulePopover((v) => !v)}
                  className="p-2 rounded-xl bg-[#3A3B3C] hover:bg-[#4E4F50] text-white cursor-pointer"
                  title="Schedule Send"
                >
                  <CalendarClock className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => attachInputRef.current?.click()}
                  className="p-2 rounded-xl bg-[#3A3B3C] hover:bg-[#4E4F50] text-white cursor-pointer"
                  title="Attach Files"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowConfidentialPopover((v) => !v)}
                  className={`p-2 rounded-xl cursor-pointer ${
                    confidentialHours > 0
                      ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                      : 'bg-[#3A3B3C] hover:bg-[#4E4F50] text-white'
                  }`}
                  title="Confidential Mode"
                >
                  <Shield className="w-4 h-4" />
                </button>
                {uploadingAttachment && (
                  <span className="text-[11px] text-[#4599FF]">Attaching...</span>
                )}
              </div>

              <button
                type="button"
                onClick={async () => {
                  if (composeDraftId) {
                    await fetch('/api/mail/draft', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        userId: currentUser.id,
                        id: composeDraftId,
                        delete: true,
                      }),
                    });
                    void fetchMailbox(true);
                  }
                  setIsComposeOpen(false);
                }}
                className="p-2 rounded-xl hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                title="Discard Draft"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <input
            ref={attachInputRef}
            type="file"
            multiple
            onChange={handleAttachFiles}
            className="hidden"
          />
        </div>
      )}

      {/* Undo Send / Feedback Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-80 bg-[#242526] border border-[#3E4042] text-white px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-3">
          <span className="text-xs font-bold">{toast.text}</span>
          {toast.undoMessageId && (
            <button
              type="button"
              onClick={() => void handleUndoSend(toast.undoMessageId!)}
              className="px-2.5 py-1 rounded-lg bg-[#1877F2] hover:bg-blue-600 text-xs font-extrabold flex items-center gap-1 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
