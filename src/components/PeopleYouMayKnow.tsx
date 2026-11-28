import React, { useState, useMemo } from 'react';
import {
  UserCheck,
  UserX,
  Users,
  ChevronRight,
} from 'lucide-react';
import { User } from '../types';
import { db, dbEventBus } from '../services/db';
import { VerifiedBadge } from './VerifiedBadge';

interface PeopleYouMayKnowProps {
  currentUser: User;
  onViewProfile: (userId: string) => void;
  onOpenChat?: (userId: string) => void;
  onStartCall?: (targetUser: User, isVideo: boolean) => void;
  onOpenFriendsHub?: () => void;
}

export const PeopleYouMayKnow: React.FC<PeopleYouMayKnowProps> = ({
  currentUser,
  onViewProfile,
  onOpenFriendsHub,
}) => {
  const [, setTick] = useState(0);
  const [slidingLeftIds, setSlidingLeftIds] = useState<Record<string, boolean>>({});

  const triggerSlideLeftAction = (userId: string, action: () => void) => {
    setSlidingLeftIds((prev) => ({ ...prev, [userId]: true }));
    window.setTimeout(() => {
      action();
      setSlidingLeftIds((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
    }, 240);
  };

  React.useEffect(() => {
    void db.syncUsersNow(true);
    void db.syncFromServer(true);
    const unsub = dbEventBus.subscribe(() => setTick((n) => n + 1));
    return () => unsub();
  }, [currentUser.id]);

  const lang = db.getLanguage();
  const isBn = lang === 'bn';

  const allUsers = db.getAllUsers();
  const blockedSet = useMemo(
    () => new Set(currentUser.blockedUserIds || []),
    [currentUser.blockedUserIds]
  );
  const myFriends = useMemo(
    () => new Set(currentUser.friendIds || []),
    [currentUser.friendIds]
  );
  const incomingSet = useMemo(
    () => new Set(currentUser.pendingIncomingRequestIds || []),
    [currentUser.pendingIncomingRequestIds]
  );
  const outgoingSet = useMemo(
    () => new Set(currentUser.pendingOutgoingRequestIds || []),
    [currentUser.pendingOutgoingRequestIds]
  );

  const displayUsers = useMemo(() => {
    const incomingUsers = allUsers.filter(
      (u) =>
        u.id !== currentUser.id &&
        incomingSet.has(u.id) &&
        !blockedSet.has(u.id) &&
        !db.isMutuallyIgnoredProfile(u.id) &&
        u.accountStatus !== 'banned' &&
        u.accountStatus !== 'suspended'
    );
    const suggested = db.getSuggestedUsers(200);
    const seen = new Set<string>();
    const combined: User[] = [];
    for (const item of [...incomingUsers, ...suggested]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }
    return combined;
  }, [
    allUsers,
    currentUser.id,
    blockedSet,
    incomingSet,
    currentUser.ignoredProfileIds,
    currentUser.ignoredByUserIds,
    currentUser.hiddenSuggestionIds,
  ]);

  if (displayUsers.length === 0) {
    return null;
  }

  return (
    <div className="bg-white dark:bg-[#242526] rounded-xl shadow-xs border border-gray-200 dark:border-[#3E4042]/80 p-3.5 mb-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#E7F3FF] dark:bg-[#1877F2]/20 text-[#1877F2] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <h3 className="text-[16px] font-semibold text-[#050505] dark:text-[#E4E6EB] leading-snug truncate">
            {isBn ? 'আপনার পরিচিত হতে পারেন' : 'People You May Know'}
          </h3>
        </div>
        {onOpenFriendsHub && (
          <button
            type="button"
            onClick={onOpenFriendsHub}
            className="text-[15px] font-normal text-[#1877F2] hover:bg-[#E7F3FF] dark:hover:bg-[#1877F2]/15 px-2.5 py-1.5 rounded-lg flex items-center gap-0.5 transition-colors cursor-pointer shrink-0"
          >
            {isBn ? 'সব দেখুন' : 'See all'}
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Horizontal Facebook-Style People You May Know Cards */}
      <div className="flex gap-2.5 overflow-x-auto pb-1.5 no-scrollbar overflow-y-hidden">
        {displayUsers.map((person) => {
          const isAlreadyFriend = myFriends.has(person.id);
          const isIncoming = incomingSet.has(person.id);
          const isSent = outgoingSet.has(person.id);
          const isSlidingLeft = Boolean(slidingLeftIds[person.id]);

          return (
            <div
              key={person.id}
              className={`shrink-0 rounded-xl border border-gray-200 dark:border-[#3E4042]/80 bg-white dark:bg-[#1C1D1E] overflow-hidden flex flex-col shadow-xs hover:shadow-md transition-all duration-250 ease-out animate-in slide-in-from-right-8 fade-in ${
                isSlidingLeft
                  ? '-translate-x-full opacity-0 scale-95 w-0 -mr-2.5 pointer-events-none border-transparent'
                  : 'w-[214px] sm:w-[222px] translate-x-0 opacity-100 scale-100'
              }`}
            >
              {/* 1. Profile Photo */}
              <div
                onClick={() => onViewProfile(person.id)}
                className="relative h-[164px] bg-gray-100 dark:bg-[#3A3B3C] cursor-pointer group"
              >
                <img
                  src={person.avatar}
                  alt={person.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />

                {person.isActive && (
                  <span
                    title={isBn ? 'এখন অনলাইনে আছেন' : 'Active now'}
                    className="absolute bottom-2.5 right-2.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-[#1C1D1E]"
                  />
                )}
              </div>

              {/* 2. User Name Above + Full Add Friend & Ignore Side-by-Side Below */}
              <div className="p-2.5 flex-1 flex flex-col justify-between gap-2.5">
                <div>
                  <button
                    type="button"
                    onClick={() => onViewProfile(person.id)}
                    className="font-semibold text-[15px] leading-snug text-[#050505] dark:text-[#E4E6EB] hover:underline text-left line-clamp-1 flex items-center gap-1 cursor-pointer w-full"
                  >
                    <span className="truncate">
                      {person.name}
                      {person.nickname ? ` (${person.nickname})` : ''}
                    </span>
                    {person.isVerified && (
                      <VerifiedBadge type={person.verifiedBadgeType} size="sm" />
                    )}
                  </button>
                </div>

                {/* Action Buttons: Full [Add Friend] + [Ignore] */}
                <div className="pt-0.5">
                  {isAlreadyFriend ? (
                    <button
                      type="button"
                      onClick={() => onViewProfile(person.id)}
                      className="w-full py-1.5 px-3 rounded-lg bg-emerald-500/15 text-emerald-400 font-semibold text-[13px] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4 shrink-0" />
                      <span className="whitespace-nowrap">{isBn ? 'ফ্রেন্ড আছেন' : 'Friends'}</span>
                    </button>
                  ) : isIncoming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => db.acceptFriendRequest(person.id)}
                        className="flex-[1.35] py-1.5 px-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] text-white font-semibold text-[13px] flex items-center justify-center whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        <span className="whitespace-nowrap">{isBn ? 'কনফার্ম' : 'Confirm'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerSlideLeftAction(person.id, () => {
                            db.deleteFriendRequest(person.id);
                            db.ignoreUserProfile(person.id);
                          })
                        }
                        className="flex-1 py-1.5 px-2 rounded-lg bg-[#E4E6EB] dark:bg-[#3A3B3C] hover:bg-[#D8DADF] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] font-semibold text-[13px] flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <span className="whitespace-nowrap">{isBn ? 'ইগনোর' : 'Ignore'}</span>
                      </button>
                    </div>
                  ) : isSent ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => db.cancelFriendRequest(person.id)}
                        className="flex-[1.35] py-1.5 px-2.5 rounded-lg bg-[#263951] hover:bg-[#2f4765] text-[#4599FF] font-semibold text-[13px] flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        <UserX className="w-3.5 h-3.5 shrink-0" />
                        <span className="whitespace-nowrap">{isBn ? 'বাতিল' : 'Cancel'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerSlideLeftAction(person.id, () => {
                            db.cancelFriendRequest(person.id);
                            db.ignoreUserProfile(person.id);
                          })
                        }
                        className="flex-1 py-1.5 px-2 rounded-lg bg-[#E4E6EB] dark:bg-[#3A3B3C] hover:bg-[#D8DADF] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] font-semibold text-[13px] flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <span className="whitespace-nowrap">{isBn ? 'ইগনোর' : 'Ignore'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          triggerSlideLeftAction(person.id, () => db.sendFriendRequest(person.id))
                        }
                        className="flex-[1.45] py-1.5 px-2.5 rounded-lg bg-[#E7F3FF] dark:bg-[#263951] hover:bg-[#DBE7F2] dark:hover:bg-[#2f4765] text-[#1877F2] dark:text-[#4599FF] font-semibold text-[13px] flex items-center justify-center whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        <span className="whitespace-nowrap">Add Friend</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerSlideLeftAction(person.id, () =>
                            db.ignoreUserProfile(person.id)
                          )
                        }
                        className="flex-1 py-1.5 px-2 rounded-lg bg-[#E4E6EB] dark:bg-[#3A3B3C] hover:bg-[#D8DADF] dark:hover:bg-[#4E4F50] text-[#050505] dark:text-[#E4E6EB] font-semibold text-[13px] flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <span className="whitespace-nowrap">Ignore</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
