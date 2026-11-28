import React, { useEffect, useMemo, useState } from 'react';
import {
  Eye,
  Film,
  Flag,
  Heart,
  Image as ImageIcon,
  MessageSquare,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { Comment, Post, ReactionType, Story } from '../../types';
import { db, LONG_VIDEOS, SMALL_VIDEOS } from '../../services/db';
import { exportAuthorizedCsv, formatDateTime } from './adminConfig';
import {
  ActionReasonModal,
  EmptyWorkspaceState,
  ExportCsvButton,
  HorizontalDistribution,
  TablePagination,
  WorkspaceSectionHeader,
} from './AdminSharedUI';

interface ContentModuleProps {
  subView: string;
  isDark: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface FlattenedComment {
  comment: Comment;
  parentPost: Post;
  isReply: boolean;
}

export const ContentModule: React.FC<ContentModuleProps> = ({ subView, isDark, onNotify }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [modFilter, setModFilter] = useState<'all' | 'published' | 'flagged' | 'removed'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [inspectedPostId, setInspectedPostId] = useState<string | null>(null);

  const [pendingModeration, setPendingModeration] = useState<{
    kind: 'post' | 'comment' | 'story';
    id: string;
    parentPostId?: string;
    nextStatus: 'published' | 'removed' | 'flagged';
    label: string;
  } | null>(null);

  useEffect(() => {
    setPage(1);
    if (subView === 'content_moderation') {
      setModFilter('all');
    }
  }, [subView]);

  const safeUsers = db.getAdminSafeUsers();
  const allPosts = db.adminGetAllPosts();
  const allStories = db.adminGetAllStories();
  const allReports = db.getModerationReports();

  const getUserName = (uid: string) => safeUsers.find((u) => u.id === uid)?.name || uid;

  // Flatten all comments & replies across posts
  const allComments = useMemo<FlattenedComment[]>(() => {
    const out: FlattenedComment[] = [];
    allPosts.forEach((p) => {
      p.comments.forEach((c) => {
        out.push({ comment: c, parentPost: p, isReply: false });
        (c.replies || []).forEach((rep) => {
          out.push({ comment: rep, parentPost: p, isReply: true });
        });
      });
    });
    return out.sort(
      (a, b) => new Date(b.comment.createdAt).getTime() - new Date(a.comment.createdAt).getTime()
    );
  }, [allPosts]);

  // Filter posts according to active subView
  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const reportedPostIds = new Set(
      allReports.filter((r) => r.targetType === 'post').map((r) => r.targetId)
    );

    return allPosts.filter((p) => {
      const status = p.moderationStatus || 'published';
      if (modFilter !== 'all' && status !== modFilter) return false;

      if (subView === 'photos_videos' && !p.mediaUrl) return false;
      if (subView === 'reels' && !(p.mediaType === 'video' || p.content.includes('#Reels'))) {
        return false;
      }
      if (
        subView === 'shared_content' &&
        !p.sharedFromPostId &&
        !p.content.includes('[Shared from')
      ) {
        return false;
      }
      if (subView === 'reported_content' && !reportedPostIds.has(p.id) && status === 'published') {
        return false;
      }
      if (
        subView === 'content_moderation' &&
        status === 'published' &&
        !reportedPostIds.has(p.id)
      ) {
        return false;
      }

      if (!q) return true;
      const author = getUserName(p.authorId).toLowerCase();
      return (
        p.content.toLowerCase().includes(q) ||
        author.includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.location && p.location.toLowerCase().includes(q))
      );
    });
  }, [allPosts, searchQuery, modFilter, subView, allReports, safeUsers]);

  const paginatedPosts = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredPosts.slice(start, start + pageSize);
  }, [filteredPosts, page, pageSize]);

  const inspectedPost = useMemo(
    () => allPosts.find((p) => p.id === inspectedPostId) || null,
    [allPosts, inspectedPostId]
  );

  // Reactions telemetry
  const reactionDistribution = useMemo(() => {
    const counts: Record<ReactionType, number> = {
      like: 0,
      love: 0,
      care: 0,
      haha: 0,
      wow: 0,
      sad: 0,
      angry: 0,
    };
    allPosts.forEach((p) => {
      Object.values(p.reactions || {}).forEach((r) => {
        if (counts[r] !== undefined) counts[r] += 1;
      });
    });
    return counts;
  }, [allPosts]);

  const handleConfirmModeration = ({ reason }: { reason: string }) => {
    if (!pendingModeration) return;
    if (pendingModeration.kind === 'post') {
      const res = db.adminModeratePost(
        pendingModeration.id,
        pendingModeration.nextStatus,
        reason
      );
      if (res.success) {
        onNotify(
          pendingModeration.nextStatus === 'removed'
            ? 'Post reversibly removed from public feeds.'
            : pendingModeration.nextStatus === 'published'
            ? 'Post restored to public feeds.'
            : 'Post flagged for review.'
        );
      } else {
        onNotify(res.error || 'Moderation failed.', 'error');
      }
    } else if (pendingModeration.kind === 'comment' && pendingModeration.parentPostId) {
      const res = db.adminModerateComment(
        pendingModeration.parentPostId,
        pendingModeration.id,
        pendingModeration.nextStatus,
        reason
      );
      if (res.success) onNotify('Comment moderation state updated.');
      else onNotify(res.error || 'Moderation failed.', 'error');
    } else if (pendingModeration.kind === 'story') {
      const res = db.adminModerateStory(
        pendingModeration.id,
        pendingModeration.nextStatus === 'removed' ? 'removed' : 'published',
        reason
      );
      if (res.success) onNotify('Story moderation state updated.');
      else onNotify(res.error || 'Moderation failed.', 'error');
    }
    setPendingModeration(null);
  };

  // Sub-view: Stories Management
  if (subView === 'stories') {
    const filteredStories = allStories.filter((s) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        getUserName(s.userId).toLowerCase().includes(q) ||
        (s.caption && s.caption.toLowerCase().includes(q)) ||
        (s.text && s.text.toLowerCase().includes(q))
      );
    });

    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Stories Management"
          subtitle="Inspect 24-hour user stories, view reach counts, and perform reversible removals."
          isDark={isDark}
        />

        {filteredStories.length === 0 ? (
          <EmptyWorkspaceState
            title="No user stories published"
            description="Stories shared by community members appear here with full preview and moderation controls."
            isDark={isDark}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredStories.map((st: Story) => {
              const isRemoved = st.moderationStatus === 'removed';
              return (
                <div
                  key={st.id}
                  className={`rounded-xl border overflow-hidden flex flex-col ${
                    isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-2xs'
                  }`}
                >
                  {st.mediaUrl ? (
                    <img
                      src={st.mediaUrl}
                      alt={st.caption || 'Story'}
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover"
                    />
                  ) : (
                    <div className="w-full h-44 bg-slate-800 flex items-center justify-center p-4 text-center text-white text-xs font-medium">
                      {st.text || st.caption || 'Text Story'}
                    </div>
                  )}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{getUserName(st.userId)}</span>
                        <span
                          className={
                            isRemoved ? 'text-red-500 font-semibold' : 'text-emerald-600 font-semibold'
                          }
                        >
                          {isRemoved ? 'Removed' : 'Published'}
                        </span>
                      </div>
                      {st.caption && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{st.caption}</p>
                      )}
                      <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        {st.seenByUserIds.length} views · {formatDateTime(st.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingModeration({
                          kind: 'story',
                          id: st.id,
                          nextStatus: isRemoved ? 'published' : 'removed',
                          label: st.caption || st.id,
                        })
                      }
                      className={`w-full py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        isRemoved
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-red-600 hover:bg-red-700 text-white'
                      }`}
                    >
                      {isRemoved ? 'Restore Story' : 'Remove Story'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <ActionReasonModal
          isOpen={Boolean(pendingModeration)}
          title={
            pendingModeration?.nextStatus === 'removed'
              ? 'Remove Story from Public Tray'
              : 'Restore Story'
          }
          description="Story removal is reversible and preserves metadata for audit review."
          confirmLabel="Confirm Story Action"
          variant={pendingModeration?.nextStatus === 'removed' ? 'danger' : 'primary'}
          isDark={isDark}
          onClose={() => setPendingModeration(null)}
          onConfirm={handleConfirmModeration}
        />
      </div>
    );
  }

  // Sub-view: Comments Management
  if (subView === 'comments') {
    const filteredComments = allComments.filter((fc) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        fc.comment.text.toLowerCase().includes(q) ||
        getUserName(fc.comment.authorId).toLowerCase().includes(q)
      );
    });

    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Comments & Replies Governance"
          subtitle="Search and moderate comments and nested replies across all community posts."
          isDark={isDark}
        />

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
              placeholder="Search comments by text or author..."
              className={`w-full pl-9 pr-4 py-2 rounded-lg border text-xs sm:text-sm outline-hidden ${
                isDark
                  ? 'bg-slate-950 border-slate-800 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
          </div>
        </div>

        {filteredComments.length === 0 ? (
          <EmptyWorkspaceState
            title="No comments recorded yet"
            description="Comments and replies posted by members will appear here with context and reversible moderation."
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
                    <th className="px-4 py-3 font-semibold">Author</th>
                    <th className="px-4 py-3 font-semibold">Comment Text</th>
                    <th className="px-4 py-3 font-semibold">Parent Post</th>
                    <th className="px-4 py-3 font-semibold">Status · Likes</th>
                    <th className="px-4 py-3 font-semibold">Created</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {filteredComments.map(({ comment, parentPost, isReply }) => {
                    const status = comment.moderationStatus || 'published';
                    return (
                      <tr key={comment.id}>
                        <td className="px-4 py-3 font-semibold">
                          {getUserName(comment.authorId)}
                          {isReply && <span className="text-slate-400 font-normal"> · Reply</span>}
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          <div className="line-clamp-2">{comment.text}</div>
                          {comment.moderationReason && (
                            <div className="text-[11px] text-amber-500 mt-0.5">
                              Note: {comment.moderationReason}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-500 max-w-xs truncate">
                          {parentPost.content.slice(0, 50) || parentPost.id}
                        </td>
                        <td className="px-4 py-3 capitalize tabular-nums">
                          {status} · {comment.likes.length} likes
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                          {formatDateTime(comment.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {status !== 'removed' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingModeration({
                                  kind: 'comment',
                                  id: comment.id,
                                  parentPostId: parentPost.id,
                                  nextStatus: 'removed',
                                  label: comment.text.slice(0, 40),
                                })
                              }
                              className="text-red-500 hover:underline font-semibold cursor-pointer"
                            >
                              Hide Comment
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingModeration({
                                  kind: 'comment',
                                  id: comment.id,
                                  parentPostId: parentPost.id,
                                  nextStatus: 'published',
                                  label: comment.text.slice(0, 40),
                                })
                              }
                              className="text-emerald-600 hover:underline font-semibold cursor-pointer"
                            >
                              Restore
                            </button>
                          )}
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
          isOpen={Boolean(pendingModeration)}
          title="Moderate Comment"
          description="Provide a moderation note for hiding or restoring this comment."
          confirmLabel="Apply Comment Action"
          variant={pendingModeration?.nextStatus === 'removed' ? 'danger' : 'primary'}
          isDark={isDark}
          onClose={() => setPendingModeration(null)}
          onConfirm={handleConfirmModeration}
        />
      </div>
    );
  }

  // Sub-view: Reactions Overview
  if (subView === 'reactions') {
    const totalR = Object.values(reactionDistribution).reduce((a, b) => a + b, 0);
    return (
      <div className="space-y-6">
        <WorkspaceSectionHeader
          title="Reactions Analytics & Distribution"
          subtitle="Real-time breakdown of all 7 Facebook-style reaction sentiments across published posts."
          isDark={isDark}
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <HorizontalDistribution
            title={`Reaction Sentiment Breakdown (${totalR} total)`}
            subtitle="Computed from live post reaction maps"
            isDark={isDark}
            items={[
              { label: 'Like', count: reactionDistribution.like, colorClass: 'bg-blue-600' },
              { label: 'Love', count: reactionDistribution.love, colorClass: 'bg-rose-500' },
              { label: 'Care', count: reactionDistribution.care, colorClass: 'bg-amber-500' },
              { label: 'Haha', count: reactionDistribution.haha, colorClass: 'bg-yellow-500' },
              { label: 'Wow', count: reactionDistribution.wow, colorClass: 'bg-purple-500' },
              { label: 'Sad', count: reactionDistribution.sad, colorClass: 'bg-cyan-500' },
              { label: 'Angry', count: reactionDistribution.angry, colorClass: 'bg-red-600' },
            ]}
          />

          <div
            className={`rounded-xl border p-5 ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <h3 className={`text-sm font-semibold mb-3 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Most Reacted Posts
            </h3>
            {allPosts.length === 0 ? (
              <p className="text-xs text-slate-500">No posts published yet.</p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {[...allPosts]
                  .sort(
                    (a, b) =>
                      Object.keys(b.reactions || {}).length -
                      Object.keys(a.reactions || {}).length
                  )
                  .slice(0, 6)
                  .map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium truncate">
                          {p.content.slice(0, 65) || 'Media post'}
                        </div>
                        <div className="text-[11px] text-slate-500">By {getUserName(p.authorId)}</div>
                      </div>
                      <span className="font-mono tabular-nums font-semibold">
                        {Object.keys(p.reactions || {}).length} reactions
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

  const handleExportPostsCsv = () => {
    const res = exportAuthorizedCsv(
      `juktora_content_${subView}_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Post ID',
        'Author',
        'Content Excerpt',
        'Media Type',
        'Privacy',
        'Reactions',
        'Comments',
        'Shares',
        'Moderation Status',
        'Created At',
      ],
      filteredPosts.map((p) => [
        p.id,
        getUserName(p.authorId),
        p.content.slice(0, 120),
        p.mediaType || 'text',
        p.privacy,
        Object.keys(p.reactions || {}).length,
        p.commentsCount || p.comments.length,
        p.sharesCount || 0,
        p.moderationStatus || 'published',
        p.createdAt,
      ])
    );
    if (!res.success) onNotify(res.error || 'Unauthorized export', 'error');
    else onNotify(`Exported ${filteredPosts.length} content items to CSV.`);
  };

  const viewTitles: Record<string, { title: string; subtitle: string }> = {
    all_posts: {
      title: 'All Platform Posts',
      subtitle: 'Search, inspect, flag, remove, or restore text, photo, and video posts. Removals are reversible.',
    },
    photos_videos: {
      title: 'Uploaded Photos & Videos',
      subtitle: 'Inspect visual media posts, verify policy compliance, and manage visibility.',
    },
    reels: {
      title: 'Reels & Short-Form Video Catalog',
      subtitle: 'User-uploaded #Reels clips alongside platform short-form & Watch video catalog entries.',
    },
    shared_content: {
      title: 'Shared & Reposted Content',
      subtitle: 'Track shared posts and viral reshares across timelines and groups.',
    },
    reported_content: {
      title: 'Reported Content Queue',
      subtitle: 'Posts flagged by community members or automated moderation checks.',
    },
    content_moderation: {
      title: 'Content Moderation Workspace',
      subtitle: 'Review flagged or removed content, inspect moderator notes, and restore items when appropriate.',
    },
  };

  const activeTitle = viewTitles[subView] || viewTitles.all_posts;

  return (
    <div className="space-y-6">
      <WorkspaceSectionHeader
        title={activeTitle.title}
        subtitle={activeTitle.subtitle}
        isDark={isDark}
        actions={
          <ExportCsvButton label="Export Content CSV" onClick={handleExportPostsCsv} isDark={isDark} />
        }
      />

      {/* Reels / Video Catalog Reference Strip when viewing Reels */}
      {subView === 'reels' && (
        <div
          className={`rounded-xl border p-4 ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold flex items-center gap-2">
              <Film className="w-4 h-4 text-blue-500" />
              <span>Curated Reels &amp; Watch Video Streams ({SMALL_VIDEOS.length + LONG_VIDEOS.length})</span>
            </h3>
            <span className="text-xs text-slate-500">5-Minute Policy Compliant</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[...SMALL_VIDEOS, ...LONG_VIDEOS].slice(0, 4).map((vid) => (
              <div
                key={vid.id}
                className={`p-3 rounded-lg border text-xs ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200/70'
                }`}
              >
                <div className="font-semibold line-clamp-1">{vid.title}</div>
                <div className="text-slate-500 mt-1">
                  {vid.author} · {vid.duration} · {vid.isLong ? 'Watch' : 'Reel'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Moderation Filter Toolbar */}
      <div
        className={`rounded-xl border p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ${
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
            placeholder="Search posts by caption, author, location, or post ID..."
            className={`w-full pl-9 pr-4 py-2 rounded-lg border text-xs sm:text-sm outline-hidden focus:border-blue-500 ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-white placeholder-slate-500'
                : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
            }`}
          />
        </div>

        <select
          value={modFilter}
          onChange={(e) => {
            setModFilter(e.target.value as any);
            setPage(1);
          }}
          className={`px-3 py-2 rounded-lg border text-xs font-medium outline-hidden cursor-pointer ${
            isDark
              ? 'bg-slate-950 border-slate-800 text-slate-200'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <option value="all">All Moderation States</option>
          <option value="published">Published</option>
          <option value="flagged">Flagged</option>
          <option value="removed">Removed (Hidden)</option>
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div
          className={`${
            inspectedPost ? 'xl:col-span-2' : 'xl:col-span-3'
          } rounded-xl border overflow-hidden ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90 shadow-2xs'
          }`}
        >
          {filteredPosts.length === 0 ? (
            <div className="p-8">
              <EmptyWorkspaceState
                title="No content items found"
                description="No posts match the current section or filter criteria."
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
                      <th className="px-4 py-3 font-semibold">Content &amp; Media</th>
                      <th className="px-4 py-3 font-semibold">Author</th>
                      <th className="px-4 py-3 font-semibold">Engagement</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Published</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {paginatedPosts.map((p) => {
                      const status = p.moderationStatus || 'published';
                      const rCount = Object.keys(p.reactions || {}).length;
                      const cCount = p.commentsCount || p.comments.length;
                      return (
                        <tr
                          key={p.id}
                          className={
                            isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/80'
                          }
                        >
                          <td className="px-4 py-3 max-w-xs">
                            <div className="flex items-center gap-3">
                              {p.mediaUrl && p.mediaType !== 'video' && (
                                <img
                                  src={p.mediaUrl}
                                  alt="Post media"
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded-lg object-cover shrink-0"
                                />
                              )}
                              {p.mediaType === 'video' && (
                                <div className="w-10 h-10 rounded-lg bg-blue-600/10 text-blue-500 flex items-center justify-center shrink-0">
                                  <Film className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div
                                  className={`font-medium line-clamp-2 ${
                                    isDark ? 'text-slate-200' : 'text-slate-800'
                                  }`}
                                >
                                  {p.content || 'Media-only publication'}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {p.mediaType || 'text'} · {p.privacy}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-medium">{getUserName(p.authorId)}</td>
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                            {rCount} react · {cCount} comm · {p.sharesCount || 0} sh
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-semibold capitalize ${
                                status === 'removed'
                                  ? 'text-red-500'
                                  : status === 'flagged'
                                  ? 'text-amber-500'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {status.replace(/_/g, ' ')}
                            </span>
                            {p.moderatedBy && (
                              <div className="text-[11px] text-slate-500">By {p.moderatedBy}</div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                            {formatDateTime(p.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectedPostId(p.id)}
                                title="Inspect Post"
                                className={`p-1.5 rounded-lg border cursor-pointer ${
                                  isDark
                                    ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                                    : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {status !== 'flagged' && status !== 'removed' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingModeration({
                                      kind: 'post',
                                      id: p.id,
                                      nextStatus: 'flagged',
                                      label: p.content.slice(0, 40) || p.id,
                                    })
                                  }
                                  title="Flag Post"
                                  className={`p-1.5 rounded-lg border cursor-pointer ${
                                    isDark
                                      ? 'border-slate-700 text-amber-400 hover:bg-slate-800'
                                      : 'border-slate-200 text-amber-600 hover:bg-amber-50'
                                  }`}
                                >
                                  <Flag className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {status !== 'removed' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingModeration({
                                      kind: 'post',
                                      id: p.id,
                                      nextStatus: 'removed',
                                      label: p.content.slice(0, 40) || p.id,
                                    })
                                  }
                                  title="Remove Post (Reversible)"
                                  className={`p-1.5 rounded-lg border cursor-pointer ${
                                    isDark
                                      ? 'border-slate-700 text-red-400 hover:bg-slate-800'
                                      : 'border-slate-200 text-red-600 hover:bg-red-50'
                                  }`}
                                >
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingModeration({
                                      kind: 'post',
                                      id: p.id,
                                      nextStatus: 'published',
                                      label: p.content.slice(0, 40) || p.id,
                                    })
                                  }
                                  title="Restore Post"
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
                totalItems={filteredPosts.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                isDark={isDark}
              />
            </>
          )}
        </div>

        {/* Post Inspector Panel */}
        {inspectedPost && (
          <div
            className={`rounded-xl border p-5 space-y-4 h-fit ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Content Inspector</h3>
              <button
                type="button"
                onClick={() => setInspectedPostId(null)}
                className="p-1 rounded-lg hover:bg-slate-500/10 cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            {inspectedPost.mediaUrl && inspectedPost.mediaType !== 'video' && (
              <img
                src={inspectedPost.mediaUrl}
                alt="Preview"
                referrerPolicy="no-referrer"
                className="w-full h-44 object-cover rounded-lg"
              />
            )}
            {inspectedPost.mediaUrl && inspectedPost.mediaType === 'video' && (
              <video
                src={inspectedPost.mediaUrl}
                controls
                className="w-full h-44 object-cover rounded-lg bg-black"
              />
            )}

            <p className={`text-xs whitespace-pre-line ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              {inspectedPost.content || 'No text caption'}
            </p>

            <div className="space-y-1.5 text-xs border-t border-b border-slate-200/70 dark:border-slate-800 py-3">
              <div className="flex justify-between">
                <span className="text-slate-500">Post ID</span>
                <span className="font-mono">{inspectedPost.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Author</span>
                <span className="font-medium">{getUserName(inspectedPost.authorId)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Published</span>
                <span className="font-mono tabular-nums">{formatDateTime(inspectedPost.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Moderation Status</span>
                <span className="font-semibold capitalize">
                  {inspectedPost.moderationStatus || 'published'}
                </span>
              </div>
              {inspectedPost.moderatedBy && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Last Moderator</span>
                  <span>{inspectedPost.moderatedBy}</span>
                </div>
              )}
              {inspectedPost.moderationReason && (
                <div className="pt-1 text-amber-500">
                  Reason: {inspectedPost.moderationReason}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              {(inspectedPost.moderationStatus || 'published') !== 'removed' ? (
                <button
                  type="button"
                  onClick={() =>
                    setPendingModeration({
                      kind: 'post',
                      id: inspectedPost.id,
                      nextStatus: 'removed',
                      label: inspectedPost.content.slice(0, 40) || inspectedPost.id,
                    })
                  }
                  className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Remove Post (Reversible)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setPendingModeration({
                      kind: 'post',
                      id: inspectedPost.id,
                      nextStatus: 'published',
                      label: inspectedPost.content.slice(0, 40) || inspectedPost.id,
                    })
                  }
                  className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Restore to Public Feed
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <ActionReasonModal
        isOpen={Boolean(pendingModeration)}
        title={
          pendingModeration?.nextStatus === 'removed'
            ? 'Reversible Content Removal'
            : pendingModeration?.nextStatus === 'published'
            ? 'Restore Content to Public Feed'
            : 'Flag Content for Review'
        }
        description="Content is hidden from public feeds without permanent deletion, preserving full evidence and restoration capability."
        confirmLabel="Confirm Moderation"
        variant={pendingModeration?.nextStatus === 'removed' ? 'danger' : 'primary'}
        isDark={isDark}
        onClose={() => setPendingModeration(null)}
        onConfirm={handleConfirmModeration}
      />
    </div>
  );
};
