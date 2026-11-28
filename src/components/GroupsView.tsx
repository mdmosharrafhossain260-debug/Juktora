import React, { useMemo, useRef, useState } from 'react';
import {
  Users,
  Lock,
  Globe,
  Share2,
  ShieldCheck,
  Check,
  Search,
  ArrowLeft,
  X,
  Zap,
  UserPlus,
  Camera,
  LogOut,
  Pencil,
  Trash2,
  Image as ImageIcon,
  Info,
  Clock,
  Crown,
  Link2,
  Plus,
} from 'lucide-react';
import { Group, Post, User } from '../types';
import { db } from '../services/db';
import { PostCard } from './PostCard';
import { BoostModal } from './BoostModal';
import { compressImageFile } from '../utils/imageUpload';

interface GroupsViewProps {
  currentUser: User;
  allUsers: User[];
  groups: Group[];
  posts: Post[];
  selectedGroupId?: string | null;
  onSelectGroup: (groupId: string | null) => void;
  onOpenCreatePost: (groupId?: string) => void;
  onViewProfile: (userId: string) => void;
}

export const GroupsView: React.FC<GroupsViewProps> = ({
  currentUser,
  allUsers,
  groups,
  posts,
  selectedGroupId,
  onSelectGroup,
  onOpenCreatePost,
  onViewProfile,
}) => {
  const isBn = db.getLanguage() === 'bn';
  const [activeSubTab, setActiveSubTab] = useState<'feed' | 'your_groups' | 'discover'>('feed');
  const [groupInnerTab, setGroupInnerTab] = useState<'discussion' | 'members' | 'media' | 'about'>('discussion');

  // Create Group Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupPrivacy, setNewGroupPrivacy] = useState<'public' | 'private'>('public');
  const [newGroupCategory, setNewGroupCategory] = useState('Technology & Programming');
  const [groupSearch, setGroupSearch] = useState('');

  // Edit Group Modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPrivacy, setEditPrivacy] = useState<'public' | 'private'>('public');
  const [editCategory, setEditCategory] = useState('Technology & Programming');
  const [editRulesText, setEditRulesText] = useState('');
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const editCoverInputRef = useRef<HTMLInputElement>(null);

  // Share / Leave / Boost / Invite Modals
  const [showBoostModal, setShowBoostModal] = useState(false);
  const [boostTargetGroup, setBoostTargetGroup] = useState<Group | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [invitedUserIds, setInvitedUserIds] = useState<string[]>([]);
  const [shareTargetGroup, setShareTargetGroup] = useState<Group | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const currentGroup = selectedGroupId ? groups.find((g) => g.id === selectedGroupId) : null;

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3000);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;

    const created = db.createGroup(
      newGroupName.trim(),
      newGroupDesc.trim() || 'A community on Juktora',
      newGroupPrivacy,
      newGroupCategory
    );

    setShowCreateModal(false);
    setNewGroupName('');
    setNewGroupDesc('');
    if (created) {
      setGroupInnerTab('discussion');
      onSelectGroup(created.id);
    }
  };

  const handleOpenEditGroup = (group: Group) => {
    setEditName(group.name);
    setEditDesc(group.description);
    setEditPrivacy(group.privacy);
    setEditCategory(group.category);
    setEditRulesText((group.rules || []).join('\n'));
    setEditCoverUrl(group.coverUrl);
    setShowEditModal(true);
  };

  const handleEditCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 1200,
        maxHeight: 630,
        quality: 0.84,
      });
      setEditCoverUrl(compressed);
    } catch {
      // ignore invalid image
    }
    e.target.value = '';
  };

  const handleSaveGroupEdits = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGroup || !editName.trim()) return;
    const parsedRules = editRulesText
      .split('\n')
      .map((r) => r.trim())
      .filter(Boolean);
    db.updateGroup(currentGroup.id, {
      name: editName.trim(),
      description: editDesc.trim() || currentGroup.description,
      privacy: editPrivacy,
      category: editCategory,
      rules: parsedRules,
      coverUrl: editCoverUrl || currentGroup.coverUrl,
    });
    setShowEditModal(false);
    triggerToast(isBn ? 'গ্রুপের তথ্য আপডেট হয়েছে।' : 'Group settings updated.');
  };

  const handleOpenBoostModal = (g: Group) => {
    setBoostTargetGroup(g);
    setShowBoostModal(true);
  };

  const handleShareGroupToFeed = (group: Group) => {
    db.createPost({
      content: `👥 ${isBn ? 'গ্রুপে যোগ দিন:' : 'Check out this group:'} ${group.name}\n${group.description}`,
      mediaUrl: group.coverUrl,
      mediaType: 'image',
      privacy: 'public',
    });
    setShareTargetGroup(null);
    triggerToast(isBn ? 'গ্রুপটি আপনার ফিডে শেয়ার করা হয়েছে।' : 'Group shared to your feed.');
  };

  const handleCopyGroupLink = async (group: Group) => {
    const link = `${window.location.origin}/?group=${encodeURIComponent(group.id)}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // fallback ignored
    }
    setShareTargetGroup(null);
    triggerToast(isBn ? 'গ্রুপ লিংক কপি হয়েছে।' : 'Group link copied to clipboard.');
  };

  const userGroups = useMemo(
    () => groups.filter((g) => g.memberIds.includes(currentUser.id)),
    [groups, currentUser.id]
  );

  const feedGroupPosts = useMemo(() => {
    const joinedSet = new Set(userGroups.map((g) => g.id));
    return posts
      .filter((p) => p.groupId && joinedSet.has(p.groupId))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [posts, userGroups]);

  // If a single group is selected, show full Facebook-style group view
  if (currentGroup) {
    const isMember = currentGroup.memberIds.includes(currentUser.id);
    const isPending = (currentGroup.pendingMemberIds || []).includes(currentUser.id);
    const isGroupAdmin =
      currentGroup.adminIds.includes(currentUser.id) || currentUser.role === 'admin';
    const isPrivateRestricted = currentGroup.privacy === 'private' && !isMember && !isGroupAdmin;

    const groupPosts = posts.filter((p) => p.groupId === currentGroup.id);
    const groupMediaPosts = groupPosts.filter((p) => Boolean(p.mediaUrl));
    const isBoosted = Boolean(currentGroup.isBoosted);

    const pendingUsers = (currentGroup.pendingMemberIds || [])
      .map((uid) => allUsers.find((u) => u.id === uid))
      .filter(Boolean) as User[];

    const membersList = currentGroup.memberIds
      .map((uid) => allUsers.find((u) => u.id === uid))
      .filter(Boolean) as User[];

    const filteredMembers = memberSearch.trim()
      ? membersList.filter(
          (m) =>
            m.name.toLowerCase().includes(memberSearch.toLowerCase()) ||
            m.username.toLowerCase().includes(memberSearch.toLowerCase())
        )
      : membersList;

    return (
      <div className="max-w-4xl mx-auto w-full pb-16 select-none">
        {toastMsg && (
          <div className="mb-3 bg-emerald-600 text-white text-xs font-bold py-2.5 px-4 rounded-xl text-center animate-in fade-in flex items-center justify-center gap-2 shadow-md">
            <Check className="w-4 h-4" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Back navigation */}
        <button
          onClick={() => {
            setGroupInnerTab('discussion');
            onSelectGroup(null);
          }}
          className="mb-3 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs sm:text-sm font-semibold text-[#050505] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isBn ? 'গ্রুপে ফিরে যান' : 'Back to Groups'}</span>
        </button>

        {/* Group Header Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800 overflow-hidden mb-4">
          <div className="h-48 sm:h-72 w-full relative bg-slate-800">
            <img
              src={currentGroup.coverUrl}
              alt={currentGroup.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
            {isBoosted && (
              <span className="absolute top-4 right-4 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-black text-xs px-3 py-1 rounded-full shadow-lg flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 fill-current" />
                <span>BOOSTED GROUP</span>
              </span>
            )}
          </div>

          <div className="p-4 sm:p-6 pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-[#050505] dark:text-white">
                  {currentGroup.name}
                </h1>
                <div className="flex items-center gap-2 text-xs sm:text-sm text-[#65676b] dark:text-slate-400 mt-1 flex-wrap">
                  {currentGroup.privacy === 'public' ? (
                    <span className="flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5" /> {isBn ? 'পাবলিক গ্রুপ' : 'Public group'}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5" /> {isBn ? 'প্রাইভেট গ্রুপ' : 'Private group'}
                    </span>
                  )}
                  <span>·</span>
                  <span>
                    {currentGroup.memberIds.length} {isBn ? 'সদস্য' : 'members'}
                  </span>
                  <span>·</span>
                  <span>{currentGroup.category}</span>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 flex-wrap">
                {isMember ? (
                  <button
                    type="button"
                    onClick={() => setShowLeaveConfirm(true)}
                    className="px-4 py-2 rounded-xl font-bold text-xs sm:text-sm bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4 text-emerald-500" />
                    <span>{isBn ? 'যুক্ত আছেন' : 'Joined'}</span>
                  </button>
                ) : isPending ? (
                  <button
                    type="button"
                    onClick={() => {
                      db.toggleJoinGroup(currentGroup.id);
                      triggerToast(isBn ? 'রিকোয়েস্ট বাতিল হয়েছে।' : 'Join request cancelled.');
                    }}
                    className="px-4 py-2 rounded-xl font-bold text-xs sm:text-sm bg-slate-200 dark:bg-slate-800 hover:bg-rose-500/20 hover:text-rose-400 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Clock className="w-4 h-4" />
                    <span>{isBn ? 'রিকোয়েস্ট পাঠানো হয়েছে' : 'Requested (Cancel)'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const res = db.toggleJoinGroup(currentGroup.id);
                      if (res === 'requested') {
                        triggerToast(isBn ? 'গ্রুপে যোগদানের রিকোয়েস্ট পাঠানো হয়েছে।' : 'Join request sent to group admins.');
                      } else if (res === 'joined') {
                        triggerToast(isBn ? 'গ্রুপে যুক্ত হয়েছেন!' : 'Joined group!');
                      }
                    }}
                    className="px-5 py-2 rounded-xl font-bold text-xs sm:text-sm bg-[#1877F2] hover:bg-blue-600 text-white shadow-xs transition-all cursor-pointer"
                  >
                    {currentGroup.privacy === 'private'
                      ? isBn
                        ? 'যোগদানের অনুরোধ করুন'
                        : 'Request to Join'
                      : isBn
                      ? 'গ্রুপে যোগ দিন'
                      : 'Join Group'}
                  </button>
                )}

                {isMember && (
                  <button
                    type="button"
                    onClick={() => setShowInviteModal(true)}
                    className="px-3.5 py-2 bg-[#1877F2]/10 dark:bg-[#1877F2]/20 hover:bg-[#1877F2]/30 text-[#1877F2] dark:text-blue-400 font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{isBn ? 'ইনভাইট' : 'Invite'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShareTargetGroup(currentGroup)}
                  className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{isBn ? 'শেয়ার' : 'Share'}</span>
                </button>

                {isGroupAdmin && (
                  <button
                    type="button"
                    onClick={() => handleOpenEditGroup(currentGroup)}
                    className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Pencil className="w-4 h-4" />
                    <span>{isBn ? 'এডিট' : 'Edit'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenBoostModal(currentGroup)}
                  className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold text-xs sm:text-sm rounded-xl transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Zap className="w-4 h-4 fill-current" />
                  <span>{isBn ? 'বুস্ট' : 'Boost'}</span>
                </button>
              </div>
            </div>

            {/* Facebook-style Inner Group Navigation Tabs */}
            <div className="flex items-center gap-1 border-t border-slate-100 dark:border-slate-800 mt-4 pt-2 overflow-x-auto no-scrollbar">
              {[
                { id: 'discussion', labelEn: 'Discussion', labelBn: 'আলোচনা', icon: Users },
                {
                  id: 'members',
                  labelEn: `Members (${currentGroup.memberIds.length})`,
                  labelBn: `সদস্য (${currentGroup.memberIds.length})`,
                  icon: ShieldCheck,
                  badge: isGroupAdmin && pendingUsers.length > 0 ? pendingUsers.length : 0,
                },
                { id: 'media', labelEn: `Media (${groupMediaPosts.length})`, labelBn: `মিডিয়া (${groupMediaPosts.length})`, icon: ImageIcon },
                { id: 'about', labelEn: 'About', labelBn: 'সম্পর্কে', icon: Info },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = groupInnerTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGroupInnerTab(tab.id as any)}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#E7F3FF] dark:bg-[#1877F2]/20 text-[#1877F2] dark:text-blue-400'
                        : 'text-[#65676b] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{isBn ? tab.labelBn : tab.labelEn}</span>
                    {tab.badge ? (
                      <span className="ml-1 px-1.5 py-0.5 text-[10px] font-black rounded-full bg-rose-500 text-white">
                        {tab.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Pending Join Requests Admin Panel */}
        {isGroupAdmin && pendingUsers.length > 0 && groupInnerTab === 'members' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-500/40 p-4 mb-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#050505] dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" />
                <span>
                  {isBn
                    ? `অপেক্ষমাণ যোগদানের অনুরোধ (${pendingUsers.length})`
                    : `Pending Join Requests (${pendingUsers.length})`}
                </span>
              </h3>
            </div>
            <div className="space-y-2">
              {pendingUsers.map((pu) => (
                <div
                  key={pu.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#f0f2f5] dark:bg-slate-800/70"
                >
                  <button
                    type="button"
                    onClick={() => onViewProfile(pu.id)}
                    className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                  >
                    <img
                      src={pu.avatar}
                      alt={pu.name}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#050505] dark:text-white truncate">{pu.name}</p>
                      <p className="text-[11px] text-slate-400 truncate">@{pu.username}</p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        db.approveGroupJoinRequest(currentGroup.id, pu.id);
                        triggerToast(`${pu.name} approved!`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {isBn ? 'অনুমোদন' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        db.declineGroupJoinRequest(currentGroup.id, pu.id);
                        triggerToast(`${pu.name} declined.`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      {isBn ? 'বাতিল' : 'Decline'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB CONTENT: DISCUSSION */}
        {groupInnerTab === 'discussion' && (
          <>
            {isPrivateRestricted ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
                <Lock className="w-10 h-10 text-slate-400 mx-auto" />
                <h3 className="font-bold text-base text-[#050505] dark:text-white">
                  {isBn ? 'এটি একটি প্রাইভেট গ্রুপ' : 'This group is private'}
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {isBn
                    ? 'পোস্ট দেখতে এবং আলোচনায় অংশ নিতে এই গ্রুপে যোগ দিন।'
                    : 'Join this group to see posts, comments, and member discussions.'}
                </p>
              </div>
            ) : (
              <>
                {isMember ? (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-3.5 mb-4 flex items-center gap-3">
                    <img
                      src={currentUser.avatar}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover"
                    />
                    <button
                      onClick={() => onOpenCreatePost(currentGroup.id)}
                      className="flex-1 bg-[#f0f2f5] dark:bg-slate-800 hover:bg-[#e4e6eb] dark:hover:bg-slate-700 rounded-full py-2.5 px-4 text-xs sm:text-sm text-left text-[#65676b] dark:text-slate-300 transition-colors cursor-pointer"
                    >
                      {isBn ? `${currentGroup.name}-এ কিছু লিখুন...` : `Write something in ${currentGroup.name}...`}
                    </button>
                  </div>
                ) : (
                  <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-2xl p-4 mb-4 text-center">
                    <p className="text-xs sm:text-sm font-medium text-[#1877F2] dark:text-blue-300">
                      {isBn
                        ? 'এই গ্রুপে পোস্ট করতে ও আলোচনায় অংশ নিতে যোগ দিন।'
                        : 'Join this group to participate in discussions and post updates.'}
                    </p>
                  </div>
                )}

                <div className="space-y-3">
                  {groupPosts.length > 0 ? (
                    groupPosts.map((post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        currentUser={currentUser}
                        allUsers={allUsers}
                        allGroups={groups}
                        onViewProfile={onViewProfile}
                        onViewGroup={onSelectGroup}
                      />
                    ))
                  ) : (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center text-slate-500 border border-slate-200 dark:border-slate-800">
                      <Users className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                      <p className="font-semibold text-slate-700 dark:text-slate-300">
                        {isBn ? 'এখনো কোনো পোস্ট নেই' : 'No posts yet'}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {isBn ? 'প্রথম পোস্টটি আপনিই করুন!' : 'Be the first to share something in this group!'}
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* TAB CONTENT: MEMBERS */}
        {groupInnerTab === 'members' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-[#050505] dark:text-white">
                {isBn ? `গ্রুপ সদস্য (${membersList.length})` : `Members · ${membersList.length}`}
              </h3>
              <div className="flex items-center gap-2 bg-[#f0f2f5] dark:bg-slate-800 rounded-xl px-3 py-1.5 w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder={isBn ? 'সদস্য খুঁজুন...' : 'Find a member...'}
                  className="bg-transparent text-xs outline-hidden w-full text-[#050505] dark:text-white"
                />
              </div>
            </div>

            {isPrivateRestricted ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                {isBn ? 'সদস্য তালিকা দেখতে গ্রুপে যোগ দিন।' : 'Join this private group to view all members.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMembers.map((member) => {
                  const isTargetAdmin = currentGroup.adminIds.includes(member.id);
                  const isSelf = member.id === currentUser.id;
                  return (
                    <div key={member.id} className="py-2.5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onViewProfile(member.id)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <img
                          src={member.avatar}
                          alt={member.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs sm:text-sm font-bold text-[#050505] dark:text-white truncate">
                              {member.name}
                            </span>
                            {isTargetAdmin && (
                              <span className="px-2 py-0.5 rounded-full bg-[#1877F2]/15 text-[#1877F2] text-[10px] font-bold flex items-center gap-1">
                                <Crown className="w-3 h-3" /> Admin
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">@{member.username}</p>
                        </div>
                      </button>

                      {isGroupAdmin && !isSelf && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const ok = db.toggleGroupAdmin(currentGroup.id, member.id);
                              if (ok) {
                                triggerToast(
                                  isTargetAdmin
                                    ? `${member.name} removed from admins.`
                                    : `${member.name} is now a group admin.`
                                );
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            {isTargetAdmin
                              ? isBn
                                ? 'এডমিন সরান'
                                : 'Remove Admin'
                              : isBn
                              ? 'এডমিন বানান'
                              : 'Make Admin'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              db.removeGroupMember(currentGroup.id, member.id);
                              triggerToast(`${member.name} removed from group.`);
                            }}
                            className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 cursor-pointer"
                            title={isBn ? 'গ্রুপ থেকে সরান' : 'Remove member'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB CONTENT: MEDIA */}
        {groupInnerTab === 'media' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
            <h3 className="font-bold text-sm text-[#050505] dark:text-white mb-3">
              {isBn ? 'গ্রুপের ছবি ও ভিডিও' : 'Group Photos & Videos'}
            </h3>
            {isPrivateRestricted ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                {isBn ? 'মিডিয়া দেখতে গ্রুপে যোগ দিন।' : 'Join this group to view shared media.'}
              </p>
            ) : groupMediaPosts.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                {isBn ? 'এখনো কোনো ছবি বা ভিডিও পোস্ট হয়নি।' : 'No photos or videos posted in this group yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {groupMediaPosts.map((mp) => (
                  <div
                    key={mp.id}
                    onClick={() => setGroupInnerTab('discussion')}
                    className="aspect-square rounded-xl overflow-hidden bg-slate-800 relative cursor-pointer group"
                  >
                    {mp.mediaType === 'video' ? (
                      <video
                        src={mp.mediaUrl}
                        className="w-full h-full object-cover"
                        muted
                      />
                    ) : (
                      <img
                        src={mp.mediaUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB CONTENT: ABOUT */}
        {groupInnerTab === 'about' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div>
              <h3 className="font-bold text-sm text-[#050505] dark:text-white mb-1">
                {isBn ? 'এই গ্রুপ সম্পর্কে' : 'About this group'}
              </h3>
              <p className="text-xs sm:text-sm text-[#050505] dark:text-slate-300 leading-relaxed">
                {currentGroup.description}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-start gap-2.5">
                {currentGroup.privacy === 'public' ? (
                  <Globe className="w-4 h-4 text-[#1877F2] mt-0.5" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-500 mt-0.5" />
                )}
                <div>
                  <p className="font-bold text-[#050505] dark:text-white">
                    {currentGroup.privacy === 'public' ? 'Public' : 'Private'}
                  </p>
                  <p className="text-slate-400">
                    {currentGroup.privacy === 'public'
                      ? 'Anyone can see who is in the group and what they post.'
                      : 'Only members can see who is in the group and what they post.'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Users className="w-4 h-4 text-emerald-500 mt-0.5" />
                <div>
                  <p className="font-bold text-[#050505] dark:text-white">
                    {currentGroup.memberIds.length} total members
                  </p>
                  <p className="text-slate-400">Category: {currentGroup.category}</p>
                </div>
              </div>
            </div>

            {currentGroup.rules && currentGroup.rules.length > 0 && (
              <div className="bg-[#f0f2f5] dark:bg-slate-800/80 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-700">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>{isBn ? 'গ্রুপের নিয়মাবলী' : 'Group Rules'}</span>
                </p>
                <ul className="text-xs text-slate-600 dark:text-slate-300 list-disc list-inside space-y-1">
                  {currentGroup.rules.map((rule, idx) => (
                    <li key={idx}>{rule}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Leave Group Confirmation Modal */}
        {showLeaveConfirm && (
          <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-sm p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
              <h3 className="font-bold text-base text-[#050505] dark:text-white flex items-center gap-2">
                <LogOut className="w-4 h-4 text-rose-500" />
                <span>{isBn ? 'গ্রুপ ছেড়ে যেতে চান?' : `Leave ${currentGroup.name}?`}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'আপনি গ্রুপ ছেড়ে গেলে আর নতুন পোস্ট ও নোটিফিকেশন পাবেন না।'
                  : 'You will stop receiving notifications and member access for this group.'}
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowLeaveConfirm(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {isBn ? 'থাকব' : 'Stay'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    db.leaveGroup(currentGroup.id);
                    setShowLeaveConfirm(false);
                    triggerToast(isBn ? 'গ্রুপ থেকে বের হয়েছেন।' : 'You left the group.');
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white cursor-pointer"
                >
                  {isBn ? 'গ্রুপ ছাড়ুন' : 'Leave Group'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Share Group Modal */}
        {shareTargetGroup && (
          <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-sm p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <h3 className="font-bold text-sm text-[#050505] dark:text-white">
                  {isBn ? 'গ্রুপ শেয়ার করুন' : 'Share Group'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShareTargetGroup(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleShareGroupToFeed(shareTargetGroup)}
                className="w-full py-2.5 px-3 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>{isBn ? 'নিউজ ফিডে শেয়ার করুন' : 'Share to News Feed'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyGroupLink(shareTargetGroup)}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-[#050505] dark:text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <Link2 className="w-4 h-4" />
                <span>{isBn ? 'গ্রুপ লিংক কপি করুন' : 'Copy Group Link'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Edit Group Modal */}
        {showEditModal && (
          <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
            <form
              onSubmit={handleSaveGroupEdits}
              className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-black text-base text-[#050505] dark:text-white">
                  {isBn ? 'গ্রুপ এডিট করুন' : 'Edit Group Settings'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full cursor-pointer"
                >
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              <div className="p-5 space-y-3.5 overflow-y-auto">
                <div>
                  <input
                    ref={editCoverInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleEditCoverUpload}
                  />
                  <div className="relative h-32 rounded-2xl overflow-hidden bg-slate-800">
                    <img src={editCoverUrl} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => editCoverInputRef.current?.click()}
                      className="absolute bottom-2 right-2 px-3 py-1.5 rounded-xl bg-black/75 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{isBn ? 'কভার পরিবর্তন' : 'Change Cover'}</span>
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Group Name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Privacy</label>
                    <select
                      value={editPrivacy}
                      onChange={(e) => setEditPrivacy(e.target.value as 'public' | 'private')}
                      className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                    >
                      <option value="public">Public Group</option>
                      <option value="private">Private Group</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Category</label>
                    <input
                      type="text"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Group Rules (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={editRulesText}
                    onChange={(e) => setEditRulesText(e.target.value)}
                    placeholder="Be kind and respectful&#10;No spam or self-promotion"
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                  />
                </div>
              </div>
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Invite Friends to Group Modal */}
        {showInviteModal && (
          <div className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-bold text-sm sm:text-base text-[#050505] dark:text-white">
                  Invite Friends to {currentGroup.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 max-h-80 overflow-y-auto space-y-2">
                {allUsers.filter((u) => u.id !== currentUser.id && !currentGroup.memberIds.includes(u.id)).length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    All members are already in this group.
                  </p>
                ) : (
                  allUsers
                    .filter((u) => u.id !== currentUser.id && !currentGroup.memberIds.includes(u.id))
                    .map((u) => {
                      const alreadyInvited = invitedUserIds.includes(u.id);
                      return (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={u.avatar}
                              alt={u.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#050505] dark:text-white truncate">
                                {u.name}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">@{u.username}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={alreadyInvited}
                            onClick={() => {
                              db.inviteUserToGroup(currentGroup.id, u.id);
                              setInvitedUserIds((prev) => [...prev, u.id]);
                              triggerToast(`Sent group invite notification to ${u.name}!`);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                              alreadyInvited
                                ? 'bg-emerald-500/20 text-emerald-400 cursor-default'
                                : 'bg-[#1877F2] hover:bg-blue-600 text-white'
                            }`}
                          >
                            {alreadyInvited ? 'Invited ✓' : 'Send Invite'}
                          </button>
                        </div>
                      );
                    })
                )}
              </div>
            </div>
          </div>
        )}

        {/* Shared Boost Modal */}
        {showBoostModal && boostTargetGroup && (
          <BoostModal
            type="group"
            targetId={boostTargetGroup.id}
            title={boostTargetGroup.name}
            isOpen={showBoostModal}
            onClose={() => {
              setShowBoostModal(false);
              setBoostTargetGroup(null);
            }}
          />
        )}
      </div>
    );
  }

  // Main Groups Hub
  const otherGroups = groups.filter((g) => !g.memberIds.includes(currentUser.id));
  const filteredOtherGroups = groupSearch.trim()
    ? otherGroups.filter(
        (g) =>
          g.name.toLowerCase().includes(groupSearch.toLowerCase()) ||
          g.category.toLowerCase().includes(groupSearch.toLowerCase())
      )
    : otherGroups;

  return (
    <div className="max-w-5xl mx-auto w-full pb-16 select-none">
      {toastMsg && (
        <div className="mb-3 bg-emerald-600 text-white text-xs font-bold py-2.5 px-4 rounded-xl text-center animate-in fade-in flex items-center justify-center gap-2 shadow-md">
          <Check className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Controls */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800 p-4 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#050505] dark:text-white">
            {isBn ? 'গ্রুপস' : 'Groups'}
          </h1>
          <p className="text-xs text-[#65676b] dark:text-slate-400">
            {isBn
              ? 'কমিউনিটিতে যুক্ত হোন, আলোচনা করুন এবং গ্রুপ বুস্ট করুন।'
              : 'Explore communities, share interests, and boost reach.'}
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2.5 bg-[#1877F2] hover:bg-blue-600 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>{isBn ? 'নতুন গ্রুপ তৈরি করুন' : 'Create New Group'}</span>
        </button>
      </div>

      {/* Tabs: Your feed | Your Groups | Discover Groups */}
      <div className="flex items-center gap-2 mb-4 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveSubTab('feed')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeSubTab === 'feed'
              ? 'bg-[#1877F2] text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[#050505] dark:text-slate-200 border border-slate-200 dark:border-slate-800'
          }`}
        >
          {isBn ? 'আপনার ফিড' : 'Your feed'}
        </button>
        <button
          onClick={() => setActiveSubTab('your_groups')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeSubTab === 'your_groups'
              ? 'bg-[#1877F2] text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[#050505] dark:text-slate-200 border border-slate-200 dark:border-slate-800'
          }`}
        >
          {isBn ? `আপনার গ্রুপ (${userGroups.length})` : `Your Groups (${userGroups.length})`}
        </button>
        <button
          onClick={() => setActiveSubTab('discover')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
            activeSubTab === 'discover'
              ? 'bg-[#1877F2] text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[#050505] dark:text-slate-200 border border-slate-200 dark:border-slate-800'
          }`}
        >
          {isBn ? 'গ্রুপ খুঁজুন' : 'Discover Groups'}
        </button>
      </div>

      {/* Subtab Content */}
      {activeSubTab === 'feed' && (
        <div className="max-w-2xl mx-auto space-y-3">
          {feedGroupPosts.length > 0 ? (
            feedGroupPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={currentUser}
                allUsers={allUsers}
                allGroups={groups}
                onViewProfile={onViewProfile}
                onViewGroup={onSelectGroup}
              />
            ))
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-slate-200 dark:border-slate-800 space-y-2">
              <Users className="w-10 h-10 text-[#1877F2] mx-auto" />
              <p className="font-bold text-sm text-[#050505] dark:text-white">
                {userGroups.length === 0
                  ? isBn
                    ? 'আপনার কোনো গ্রুপ ফিড নেই'
                    : 'Join groups to see your feed'
                  : isBn
                  ? 'আপনার গ্রুপগুলোতে এখনো কোনো পোস্ট নেই'
                  : 'No recent posts from your groups'}
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab('discover')}
                className="px-4 py-2 rounded-xl bg-[#1877F2] text-white text-xs font-bold cursor-pointer"
              >
                {isBn ? 'গ্রুপ খুঁজুন' : 'Discover Groups'}
              </button>
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'your_groups' && (
        <div>
          <h2 className="text-sm font-bold text-[#050505] dark:text-white mb-3">
            {isBn ? 'আপনার পরিচালিত বা যুক্ত থাকা গ্রুপসমূহ' : 'Groups you manage or joined'}
          </h2>
          {userGroups.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-slate-200 dark:border-slate-800">
              <p className="text-sm font-bold text-[#050505] dark:text-white">
                {isBn ? 'আপনি এখনো কোনো গ্রুপে যোগ দেননি' : "You haven't joined any groups yet"}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {userGroups.map((g) => {
                const isBoosted = Boolean(g.isBoosted);
                return (
                  <div
                    key={g.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800 overflow-hidden hover:shadow-md transition-all group flex flex-col justify-between"
                  >
                    <div onClick={() => onSelectGroup(g.id)} className="cursor-pointer">
                      <div className="h-32 bg-slate-800 overflow-hidden relative">
                        <img
                          src={g.coverUrl}
                          alt={g.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        {isBoosted && (
                          <span className="absolute top-2 right-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold text-[10px] px-2 py-0.5 rounded-full shadow-md flex items-center gap-1">
                            <Zap className="w-3 h-3 fill-current" />
                            <span>BOOSTED</span>
                          </span>
                        )}
                      </div>
                      <div className="p-3.5">
                        <h3 className="font-bold text-sm text-[#050505] dark:text-white line-clamp-1">{g.name}</h3>
                        <p className="text-xs text-[#65676b] dark:text-slate-400 mt-0.5">
                          {g.memberIds.length} members · {g.category}
                        </p>
                        <p className="text-xs text-[#050505] dark:text-slate-300 line-clamp-2 mt-2 leading-relaxed">
                          {g.description}
                        </p>
                      </div>
                    </div>

                    <div className="p-2.5 bg-[#f0f2f5] dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <button
                        onClick={() => onSelectGroup(g.id)}
                        className="text-xs font-bold text-[#1877F2] hover:underline cursor-pointer"
                      >
                        {isBn ? 'গ্রুপ খুলুন →' : 'Open Group →'}
                      </button>
                      <button
                        onClick={() => handleOpenBoostModal(g)}
                        className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <Zap className="w-3 h-3 fill-current" />
                        <span>Boost</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'discover' && (
        <div>
          <div className="mb-4">
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5">
              <Search className="w-4 h-4 text-[#65676b] dark:text-slate-400" />
              <input
                type="text"
                placeholder={isBn ? 'নাম বা ক্যাটাগরি দিয়ে গ্রুপ খুঁজুন...' : 'Search groups by topic or name...'}
                value={groupSearch}
                onChange={(e) => setGroupSearch(e.target.value)}
                className="w-full bg-transparent border-none outline-hidden text-xs sm:text-sm text-[#050505] dark:text-white placeholder-[#65676b]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredOtherGroups.map((g) => {
              const isReqPending = (g.pendingMemberIds || []).includes(currentUser.id);
              return (
                <div
                  key={g.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="h-32 bg-slate-800 overflow-hidden relative">
                      <img
                        src={g.coverUrl}
                        alt={g.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {g.privacy === 'private' && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-bold flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Private
                        </span>
                      )}
                    </div>
                    <div className="p-3.5">
                      <h3 className="font-bold text-sm text-[#050505] dark:text-white line-clamp-1">{g.name}</h3>
                      <p className="text-xs text-[#65676b] dark:text-slate-400 mt-0.5">
                        {g.memberIds.length} members · {g.category}
                      </p>
                      <p className="text-xs text-[#050505] dark:text-slate-300 line-clamp-2 mt-2 leading-relaxed">
                        {g.description}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <button
                      onClick={() => onSelectGroup(g.id)}
                      className="flex-1 py-1.5 bg-[#f0f2f5] dark:bg-slate-800 hover:bg-[#e4e6eb] dark:hover:bg-slate-700 text-xs font-semibold rounded-xl text-[#050505] dark:text-white transition-colors cursor-pointer"
                    >
                      {isBn ? 'দেখুন' : 'Preview'}
                    </button>
                    <button
                      onClick={() => {
                        const res = db.toggleJoinGroup(g.id);
                        if (res === 'requested') {
                          triggerToast(isBn ? 'রিকোয়েস্ট পাঠানো হয়েছে।' : 'Join request sent.');
                        }
                      }}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer ${
                        isReqPending
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                          : 'bg-[#1877F2] hover:bg-blue-600 text-white'
                      }`}
                    >
                      {isReqPending
                        ? isBn
                          ? 'অনুরোধিত'
                          : 'Requested'
                        : g.privacy === 'private'
                        ? isBn
                          ? 'অনুরোধ করুন'
                          : 'Request'
                        : isBn
                        ? 'যোগ দিন'
                        : 'Join Group'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-60 bg-black/70 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none">
          <form
            onSubmit={handleCreateGroup}
            className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-black text-base text-[#050505] dark:text-white">Create Group</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Group name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bangladesh Tech Freelancers"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden focus:bg-white dark:focus:bg-slate-900 focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  rows={3}
                  placeholder="What is this group about?"
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden focus:bg-white dark:focus:bg-slate-900 focus:ring-1 focus:ring-[#1877F2]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Privacy</label>
                  <select
                    value={newGroupPrivacy}
                    onChange={(e) => setNewGroupPrivacy(e.target.value as any)}
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                  >
                    <option value="public">🌍 Public Group</option>
                    <option value="private">🔒 Private Group</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Category</label>
                  <select
                    value={newGroupCategory}
                    onChange={(e) => setNewGroupCategory(e.target.value)}
                    className="w-full bg-[#f0f2f5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-[#050505] dark:text-white outline-hidden"
                  >
                    <option value="Technology & Programming">Technology & Dev</option>
                    <option value="Arts & Photography">Photography & Art</option>
                    <option value="Business & Networking">Business & Startups</option>
                    <option value="Education & Science">Education & Science</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Create Group
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Shared Group Boost Modal */}
      {showBoostModal && boostTargetGroup && (
        <BoostModal
          type="group"
          targetId={boostTargetGroup.id}
          title={boostTargetGroup.name}
          isOpen={showBoostModal}
          onClose={() => {
            setShowBoostModal(false);
            setBoostTargetGroup(null);
          }}
        />
      )}
    </div>
  );
};
