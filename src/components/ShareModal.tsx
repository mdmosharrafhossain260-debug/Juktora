import React, { useState } from 'react';
import {
  X,
  Share2,
  BookOpen,
  Users,
  MessageCircle,
  Copy,
  Check,
  Send,
  Sparkles
} from 'lucide-react';
import { Post, Group, User } from '../types';
import { db } from '../services/db';
import { extractExternalUrls } from '../utils/externalLinkGuard';
import { ExternalLinkPaymentModal } from './ExternalLinkPaymentModal';

interface ShareModalProps {
  post: Post;
  currentUser: User;
  allGroups: Group[];
  allUsers: User[];
  isOpen: boolean;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  post,
  currentUser,
  allGroups,
  allUsers,
  isOpen,
  onClose,
}) => {
  const [selectedTarget, setSelectedTarget] = useState<'feed' | 'story' | 'group' | 'messenger'>('feed');
  const [selectedGroupId, setSelectedGroupId] = useState<string>(allGroups[0]?.id || '');
  const [selectedFriendId, setSelectedFriendId] = useState<string>(allUsers.find((u) => u.id !== currentUser.id)?.id || '');
  const [customCaption, setCustomCaption] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [isShared, setIsShared] = useState(false);
  const [pendingExternalUrls, setPendingExternalUrls] = useState<string[] | null>(null);

  if (!isOpen) return null;

  const userGroups = allGroups.filter((g) => g.memberIds.includes(currentUser.id));
  const availableGroups = userGroups.length > 0 ? userGroups : allGroups;

  const commitShare = (permitToken?: string) => {
    const targetId = selectedTarget === 'group' ? selectedGroupId : selectedFriendId;
    db.sharePostWithTarget(post.id, selectedTarget, targetId, customCaption, permitToken);
    setIsShared(true);
    setTimeout(() => {
      setIsShared(false);
      onClose();
    }, 1000);
  };

  const handleShareSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const extUrls = Array.from(
      new Set([
        ...extractExternalUrls(customCaption),
        ...(!post.externalLinkPaid ? extractExternalUrls(post.content) : []),
      ])
    );
    if (extUrls.length > 0) {
      setPendingExternalUrls(extUrls);
      return;
    }
    commitShare();
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(window.location.origin + `#post_${post.id}`);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-black text-base text-[#050505] dark:text-white flex items-center gap-2">
            <Share2 className="w-5 h-5 text-[#1877F2]" />
            <span>Share Post</span>
          </h3>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isShared ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center mx-auto">
              <Check className="w-7 h-7" />
            </div>
            <h4 className="font-bold text-sm text-[#050505] dark:text-white">
              Successfully Shared! ✨
            </h4>
          </div>
        ) : (
          <form onSubmit={handleShareSubmit} className="p-5 space-y-4">
            {/* Share targets options */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Choose Where to Share
              </label>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTarget('feed')}
                  className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                    selectedTarget === 'feed'
                      ? 'border-[#1877F2] bg-[#1877F2]/10 font-bold text-[#1877F2]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Share2 className="w-4 h-4 shrink-0 text-[#1877F2]" />
                  <div className="min-w-0">
                    <p className="text-xs truncate">Your Feed</p>
                    <p className="text-[10px] text-slate-500">Public profile</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedTarget('story')}
                  className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                    selectedTarget === 'story'
                      ? 'border-[#1877F2] bg-[#1877F2]/10 font-bold text-[#1877F2]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <BookOpen className="w-4 h-4 shrink-0 text-purple-600" />
                  <div className="min-w-0">
                    <p className="text-xs truncate">Your Story</p>
                    <p className="text-[10px] text-slate-500">24-hour reel</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedTarget('group')}
                  className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                    selectedTarget === 'group'
                      ? 'border-[#1877F2] bg-[#1877F2]/10 font-bold text-[#1877F2]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0 text-cyan-600" />
                  <div className="min-w-0">
                    <p className="text-xs truncate">In a Group</p>
                    <p className="text-[10px] text-slate-500">Community post</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedTarget('messenger')}
                  className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                    selectedTarget === 'messenger'
                      ? 'border-[#1877F2] bg-[#1877F2]/10 font-bold text-[#1877F2]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <MessageCircle className="w-4 h-4 shrink-0 text-pink-600" />
                  <div className="min-w-0">
                    <p className="text-xs truncate">In Messenger</p>
                    <p className="text-[10px] text-slate-500">Send in chat</p>
                  </div>
                </button>
              </div>
            </div>

            {/* Target Selectors if Group or Messenger */}
            {selectedTarget === 'group' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Select Destination Group
                </label>
                <select
                  value={selectedGroupId}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-[#050505] dark:text-white outline-hidden"
                >
                  {availableGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedTarget === 'messenger' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Select Friend in Messenger
                </label>
                <select
                  value={selectedFriendId}
                  onChange={(e) => setSelectedFriendId(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-[#050505] dark:text-white outline-hidden"
                >
                  {allUsers
                    .filter((u) => u.id !== currentUser.id)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} (@{u.username})
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* Optional thought / caption */}
            <div>
              <input
                type="text"
                placeholder="Say something about this post..."
                value={customCaption}
                onChange={(e) => setCustomCaption(e.target.value)}
                className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-[#050505] dark:text-white outline-hidden"
              />
            </div>

            {/* Copy Link Row */}
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#f0f2f5] dark:bg-slate-800 text-xs">
              <span className="text-slate-600 dark:text-slate-400 truncate">
                {copiedLink ? 'Link copied to clipboard! ✓' : 'Direct link to this post'}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-xs font-bold flex items-center gap-1 hover:bg-slate-50 cursor-pointer text-[#050505] dark:text-white"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {/* Submit Share Button */}
            <button
              type="submit"
              className="w-full py-2.5 bg-[#1877F2] hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Share Now ({selectedTarget.toUpperCase()})</span>
            </button>
          </form>
        )}
      </div>

      {pendingExternalUrls && (
        <ExternalLinkPaymentModal
          externalUrls={pendingExternalUrls}
          onClose={() => setPendingExternalUrls(null)}
          onPaid={(permitToken) => {
            setPendingExternalUrls(null);
            commitShare(permitToken);
          }}
        />
      )}
    </div>
  );
};
