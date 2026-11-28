import React, { useState } from 'react';
import { X, StickyNote, Sparkles, Send, Check } from 'lucide-react';
import { User } from '../types';
import { db } from '../services/db';

interface CreateNoteModalProps {
  currentUser: User;
  isOpen: boolean;
  onClose: () => void;
}

const NOTE_BACKGROUNDS = [
  'from-blue-600 to-indigo-700',
  'from-purple-600 to-pink-600',
  'from-rose-600 to-amber-600',
  'from-emerald-600 to-teal-700',
  'from-slate-800 to-slate-950',
];

export const CreateNoteModal: React.FC<CreateNoteModalProps> = ({
  currentUser,
  isOpen,
  onClose,
}) => {
  const [noteText, setNoteText] = useState('');
  const [selectedBg, setSelectedBg] = useState(NOTE_BACKGROUNDS[0]);
  const [isPosted, setIsPosted] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;

    // Create note post on feed
    db.createPost({
      content: `💭 Shared a Note:\n"${noteText.trim()}"`,
      backgroundGradient: `bg-gradient-to-r ${selectedBg}`,
      feeling: 'thoughtful 💭',
      privacy: 'public',
    });

    setIsPosted(true);
    setTimeout(() => {
      setIsPosted(false);
      setNoteText('');
      onClose();
    }, 700);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#242526] rounded-3xl w-full max-w-md shadow-2xl border border-slate-700 overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <StickyNote className="w-5 h-5 text-amber-400" />
            <h3 className="font-black text-base text-white">Share a Note</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-700 rounded-full text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Note Preview Bubble */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <img
              src={currentUser.avatar}
              alt=""
              className="w-12 h-12 rounded-full object-cover ring-2 ring-white/20"
            />
            <div className="flex-1">
              <p className="text-sm font-bold text-white">{currentUser.name}</p>
              <p className="text-xs text-slate-300">Share a thought visible for 24 hours</p>
            </div>
          </div>

          {/* Interactive Note Bubble */}
          <div
            className={`p-6 rounded-2xl bg-gradient-to-r ${selectedBg} text-white shadow-xl min-h-[140px] flex flex-col justify-center items-center text-center transition-all`}
          >
            <textarea
              rows={3}
              maxLength={120}
              autoFocus
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="What's on your mind? Share a quick note..."
              className="w-full bg-transparent border-none text-center font-bold text-base sm:text-lg placeholder-white/70 outline-hidden resize-none"
            />
            <span className="text-[11px] text-white/70 mt-2 font-mono">
              {noteText.length}/120 characters
            </span>
          </div>

          {/* Color Gradients */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-2">
              Note Background Style
            </label>
            <div className="flex items-center gap-2">
              {NOTE_BACKGROUNDS.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => setSelectedBg(bg)}
                  className={`w-8 h-8 rounded-full bg-gradient-to-r ${bg} transition-all cursor-pointer ${
                    selectedBg === bg ? 'ring-3 ring-[#1877F2] scale-110' : 'hover:opacity-90'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="pt-2 flex justify-end gap-2 border-t border-slate-700">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!noteText.trim()}
              className="px-6 py-2 bg-[#1877F2] hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
            >
              {isPosted ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Shared!</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Share Note</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
