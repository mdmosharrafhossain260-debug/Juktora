import React, { useState, useEffect } from 'react';
import { Search, MoreHorizontal, Video, ExternalLink, Users, Sparkles, X } from 'lucide-react';
import { User } from '../types';
import { db } from '../services/db';
import { getTranslation } from '../services/i18n';

interface SidebarRightProps {
  currentUser: User;
  allUsers: User[];
  onOpenChat: (userId: string) => void;
  onViewGroup: (groupId: string) => void;
}

export const SidebarRight: React.FC<SidebarRightProps> = ({
  currentUser,
  allUsers,
  onOpenChat,
  onViewGroup,
}) => {
  const [contactSearch, setContactSearch] = useState('');
  const [showSearchInput, setShowSearchInput] = useState(false);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const lang = db.getLanguage();
  const isBn = lang === 'bn';
  const t = (k: any) => getTranslation(lang, k);

  useEffect(() => {
    void db.syncFromServer();
  }, []);

  useEffect(() => {
    if (contactSearch.trim()) {
      void db.syncFromServer();
    }
  }, [contactSearch]);

  const showNotice = (msg: string) => {
    setInfoNotice(msg);
    setTimeout(() => setInfoNotice(null), 3000);
  };

  const otherUsers = allUsers.filter((u) => u.id !== currentUser.id && u.accountStatus !== 'banned');

  const filteredContacts = contactSearch.trim()
    ? otherUsers
        .filter((u) => db.matchesUserQuery(u, contactSearch))
        .sort((a, b) => db.scoreUserQuery(b, contactSearch) - db.scoreUserQuery(a, contactSearch))
    : otherUsers.filter(
        (u) => !db.isMutuallyIgnoredProfile(u.id) && !db.isMessengerUserIgnored(u.id)
      );

  const suggestedUsers = db.getSuggestedUsers(8);
  const groups = db.getGroups();

  return (
    <aside className="jk-sidebar-right w-[280px] xl:w-[320px] shrink-0 h-[calc(100vh-56px)] sticky top-14 overflow-y-auto px-2.5 py-3 hidden xl:block no-scrollbar select-none">
      {/* Inline status notice */}
      {infoNotice && (
        <div className="mb-3 px-3 py-2 rounded-lg bg-[#3A3B3C] border border-[#4E4F50] text-[13px] text-[#E4E6EB]">
          {infoNotice}
        </div>
      )}

      {/* Sponsored Notice / Announcement */}
      <div className="mb-3">
        <span className="text-[16px] font-semibold text-[#B0B3B8] block px-1 mb-2">{t('sponsored')}</span>
        <button
          type="button"
          onClick={() => showNotice('Juktora Cloud Protocol: Optimized for fast, low-bandwidth social networking.')}
          className="w-full text-left flex items-center gap-3 p-2 rounded-lg hover:bg-[#3A3B3C]/65 transition-colors group cursor-pointer"
        >
          <img
            src="https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=200&auto=format&fit=crop&q=80"
            alt="Sponsored"
            referrerPolicy="no-referrer"
            className="w-24 h-24 rounded-lg object-cover shadow-2xs shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-medium text-[#E4E6EB] group-hover:underline line-clamp-2 leading-snug">
              Fast & Smooth Low-Network Social Protocol
            </p>
            <p className="text-[13px] text-[#B0B3B8] mt-1 truncate flex items-center gap-1">
              juktora.org <ExternalLink className="w-3.5 h-3.5 inline" />
            </p>
          </div>
        </button>
      </div>

      {/* Suggested New Accounts */}
      {suggestedUsers.length > 0 && (
        <>
          <div className="h-px bg-[#3E4042]/70 my-2.5"></div>
          <div className="mb-3">
            <div className="flex items-center justify-between px-1 mb-1.5">
              <span className="text-[16px] font-semibold text-[#B0B3B8] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#1877F2]" />
                {isBn ? 'সাজেস্টেড ইউজার' : 'Suggested Users'} ({suggestedUsers.length})
              </span>
            </div>
            <div className="space-y-0.5">
              {suggestedUsers.slice(0, 6).map((sug) => {
                const isSent = currentUser.pendingOutgoingRequestIds.includes(sug.id);
                return (
                  <div
                    key={sug.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-[#3A3B3C]/65 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenChat(sug.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <img
                        src={sug.avatar}
                        alt={sug.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-[#E4E6EB] truncate">
                          {sug.name}
                          {sug.nickname ? ` (${sug.nickname})` : ''}
                        </p>
                      </div>
                    </button>
                    {isSent ? (
                      <button
                        type="button"
                        onClick={() => db.cancelFriendRequest(sug.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#3A3B3C] hover:bg-[#4E4F50] text-[12px] font-semibold text-[#E4E6EB] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5 shrink-0" />
                        <span className="whitespace-nowrap">{isBn ? 'বাতিল' : 'Cancel'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => db.sendFriendRequest(sug.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white text-[12px] font-semibold flex items-center justify-center whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        <span className="whitespace-nowrap">Add Friend</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      <div className="h-px bg-[#3E4042]/70 my-2.5"></div>

      {/* Contacts Header */}
      <div className="flex items-center justify-between mb-1.5 px-1">
        <span className="text-[16px] font-semibold text-[#B0B3B8]">{t('contacts')}</span>
        <div className="flex items-center gap-1 text-[#B0B3B8]">
          <button
            onClick={() => setShowSearchInput(!showSearchInput)}
            className="p-1.5 hover:bg-[#3A3B3C] rounded-full transition-colors cursor-pointer"
            title="Search contacts"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            onClick={() => showNotice('Select a contact below to start a voice or video call.')}
            className="p-1.5 hover:bg-[#3A3B3C] rounded-full transition-colors cursor-pointer"
            title="New Call"
          >
            <Video className="w-4 h-4" />
          </button>
          <button
            onClick={() => showNotice('Active status and contact privacy are managed in Settings.')}
            className="p-1.5 hover:bg-[#3A3B3C] rounded-full transition-colors cursor-pointer"
            title="Options"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Inline contact search */}
      {showSearchInput && (
        <div className="mb-2 px-1">
          <input
            type="text"
            placeholder="Search contacts..."
            value={contactSearch}
            onChange={(e) => setContactSearch(e.target.value)}
            className="w-full bg-[#3A3B3C] border border-[#4E4F50] rounded-full px-3.5 py-1.5 text-[14px] text-[#E4E6EB] placeholder-[#B0B3B8] outline-hidden focus:ring-1 focus:ring-[#1877F2]"
            autoFocus
          />
        </div>
      )}

      {/* Contacts List with User Activity Status */}
      <div className="space-y-0.5">
        {filteredContacts.length === 0 ? (
          <div className="px-2 py-4 text-center">
            <Users className="w-6 h-6 text-slate-500 mx-auto mb-1.5 opacity-70" />
            <p className="text-[13px] text-[#B0B3B8]">
              {contactSearch.trim()
                ? isBn
                  ? `"${contactSearch}" দিয়ে কাউকে পাওয়া যায়নি`
                  : `No user found for "${contactSearch}"`
                : 'No active contacts yet. Registered members will appear here.'}
            </p>
          </div>
        ) : (
          filteredContacts.map((contact) => (
            <button
              key={contact.id}
              onClick={() => onOpenChat(contact.id)}
              className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#3A3B3C]/65 transition-colors text-left group cursor-pointer"
            >
              <div className="relative shrink-0">
                <img
                  src={contact.avatar}
                  alt={contact.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover"
                />
                {contact.isActive ? (
                  <span
                    title="Active Now"
                    className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-[#18191A] rounded-full"
                  ></span>
                ) : (
                  <span
                    title={contact.lastActive}
                    className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-slate-500 border-2 border-[#18191A] rounded-full"
                  ></span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-medium text-[#E4E6EB] truncate group-hover:text-white leading-tight">
                  {contact.name}
                  {contact.nickname ? ` (${contact.nickname})` : ''}
                </p>
                <p className="text-[12px] text-[#B0B3B8] truncate mt-0.5">
                  {contact.isActive ? (
                    <span className="text-emerald-400 font-medium">Active now</span>
                  ) : (
                    <span>{contact.lastActive}</span>
                  )}
                </p>
              </div>
            </button>
          ))
        )}
      </div>

      <div className="h-px bg-[#3E4042]/70 my-3"></div>

      {/* Group Conversations */}
      <div className="px-1">
        <span className="text-[16px] font-semibold text-[#B0B3B8] block mb-2">{t('groupConversations')}</span>
        {groups.length === 0 ? (
          <p className="text-[13px] text-[#B0B3B8] px-1 py-2">
            No groups created yet. Visit Groups to create or join a community.
          </p>
        ) : (
          <div className="space-y-0.5">
            {groups.slice(0, 4).map((group) => (
              <button
                key={group.id}
                onClick={() => onViewGroup(group.id)}
                className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#3A3B3C]/65 transition-colors text-left cursor-pointer"
              >
                <img
                  src={group.avatarUrl || group.coverUrl}
                  alt={group.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-lg object-cover shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-medium text-[#E4E6EB] truncate leading-tight">{group.name}</p>
                  <p className="text-[12px] text-[#B0B3B8] mt-0.5">{group.memberIds.length} members</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
