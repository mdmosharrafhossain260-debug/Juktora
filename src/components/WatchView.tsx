import React, { useState } from 'react';
import { Play, ThumbsUp, MessageSquare, Share2, Check, Send, Bookmark } from 'lucide-react';
import { User } from '../types';
import { ASSETS, db } from '../services/db';

interface WatchViewProps {
  currentUser: User;
  allUsers: User[];
}

export const WatchView: React.FC<WatchViewProps> = ({ currentUser }) => {
  const isBn = db.getLanguage() === 'bn';
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({});
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<string, { id: string; author: string; text: string }[]>>({});
  const [commentInput, setCommentInput] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const videos = [
    {
      id: 'v_1',
      author: 'Dhaka Tech Talks',
      title: 'How we built Juktora: Architecture for high concurrency & low-bandwidth performance 🚀🇧🇩',
      views: '45K views · 2 days ago',
      thumbnail: ASSETS.techGroupCover,
      likes: 1240,
      comments: 182,
    },
    {
      id: 'v_2',
      author: 'Bangladesh Explorers',
      title: 'Cinematic 4K Drone Tour of Sreemangal & Sylhet Tea Gardens 🍵🍃',
      views: '112K views · 1 week ago',
      thumbnail: ASSETS.travelStory,
      likes: 4500,
      comments: 310,
    },
    {
      id: 'v_3',
      author: 'Campus Vlogs BD',
      title: 'Day in the life of CSE Students in Dhaka university! 📚💻',
      views: '88K views · 3 days ago',
      thumbnail: ASSETS.campusPost,
      likes: 2900,
      comments: 420,
    },
  ];

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2500);
  };

  const toggleLike = (id: string) => {
    setLikedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyShare = async (vidId: string) => {
    const url = `${window.location.origin}/?watch=${encodeURIComponent(vidId)}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore clipboard restrictions
    }
    triggerToast(isBn ? 'ভিডিও লিংক কপি হয়েছে!' : 'Video link copied to clipboard!');
  };

  const handleAddComment = (vidId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = commentInput.trim();
    if (!text) return;
    setCommentsMap((prev) => ({
      ...prev,
      [vidId]: [
        ...(prev[vidId] || []),
        { id: `vc_${Date.now()}`, author: currentUser.name, text },
      ],
    }));
    setCommentInput('');
  };

  return (
    <div className="max-w-3xl mx-auto w-full pb-16">
      {toastMsg && (
        <div className="mb-3 bg-emerald-600 text-white text-xs font-bold py-2.5 px-4 rounded-xl text-center flex items-center justify-center gap-2 shadow-md">
          <Check className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800 p-4 mb-4">
        <h1 className="text-2xl font-extrabold text-[#050505] dark:text-white">Watch & Reels</h1>
        <p className="text-xs text-[#65676b] dark:text-slate-400">
          Trending videos, creators, and reels on Juktora.
        </p>
      </div>

      <div className="space-y-4">
        {videos.map((vid) => {
          const isLiked = !!likedMap[vid.id];
          const isSaved = !!savedMap[vid.id];
          const isCommentsOpen = openCommentsId === vid.id;
          const extraComments = commentsMap[vid.id] || [];

          return (
            <div
              key={vid.id}
              className="bg-white dark:bg-slate-900 rounded-xl shadow-xs border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-[#050505] dark:text-white">{vid.author}</h3>
                  <p className="text-xs text-[#65676b] dark:text-slate-400">{vid.views}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSavedMap((prev) => ({ ...prev, [vid.id]: !prev[vid.id] }))}
                  className={`p-2 rounded-full transition-colors cursor-pointer ${
                    isSaved
                      ? 'bg-[#1877F2]/15 text-[#1877F2]'
                      : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title={isSaved ? 'Saved' : 'Save video'}
                >
                  <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                </button>
              </div>

              <div className="relative aspect-video bg-black flex items-center justify-center group cursor-pointer">
                <img
                  src={vid.thumbnail}
                  alt={vid.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-85 group-hover:opacity-95 transition-opacity"
                />
                <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors" />
                <div className="w-16 h-16 rounded-full bg-white/90 text-[#1877F2] flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                  <Play className="w-8 h-8 fill-[#1877F2] ml-1 stroke-none" />
                </div>
                <div className="absolute bottom-3 right-3 bg-black/75 text-white text-[11px] font-mono px-2 py-0.5 rounded">
                  04:25
                </div>
              </div>

              <div className="p-4">
                <h2 className="font-bold text-base text-[#050505] dark:text-white mb-2">{vid.title}</h2>

                <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-2 text-xs font-semibold text-[#65676b] dark:text-slate-400">
                  <button
                    onClick={() => toggleLike(vid.id)}
                    className={`flex-1 py-2 flex items-center justify-center gap-1.5 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer ${
                      isLiked ? 'text-[#1877F2]' : ''
                    }`}
                  >
                    <ThumbsUp className="w-4 h-4" />
                    <span>{vid.likes + (isLiked ? 1 : 0)} Likes</span>
                  </button>
                  <button
                    onClick={() => setOpenCommentsId(isCommentsOpen ? null : vid.id)}
                    className={`flex-1 py-2 flex items-center justify-center gap-1.5 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer ${
                      isCommentsOpen ? 'text-[#1877F2]' : ''
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>{vid.comments + extraComments.length} Comments</span>
                  </button>
                  <button
                    onClick={() => void handleCopyShare(vid.id)}
                    className="flex-1 py-2 flex items-center justify-center gap-1.5 hover:bg-[#f0f2f5] dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                  </button>
                </div>

                {isCommentsOpen && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    {extraComments.map((c) => (
                      <div key={c.id} className="bg-[#f0f2f5] dark:bg-slate-800 rounded-xl px-3 py-2 text-xs">
                        <span className="font-bold text-[#050505] dark:text-white mr-1.5">{c.author}</span>
                        <span className="text-slate-700 dark:text-slate-300">{c.text}</span>
                      </div>
                    ))}
                    <form onSubmit={(e) => handleAddComment(vid.id, e)} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={commentInput}
                        onChange={(e) => setCommentInput(e.target.value)}
                        placeholder={isBn ? 'মন্তব্য লিখুন...' : 'Write a comment...'}
                        className="flex-1 bg-[#f0f2f5] dark:bg-slate-800 rounded-full px-3.5 py-2 text-xs outline-hidden text-[#050505] dark:text-white"
                      />
                      <button
                        type="submit"
                        className="p-2 rounded-full bg-[#1877F2] text-white hover:bg-blue-600 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
