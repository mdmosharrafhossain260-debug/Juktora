import React from 'react';
import {
  X,
  Edit3,
  BookOpen,
  Film,
  Radio,
  StickyNote,
  Calendar,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { db } from '../services/db';

export type CreateOptionType =
  | 'post'
  | 'story'
  | 'video'
  | 'live'
  | 'note'
  | 'event';

interface CreateOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectOption: (option: CreateOptionType) => void;
}

export const CreateOptionsModal: React.FC<CreateOptionsModalProps> = ({
  isOpen,
  onClose,
  onSelectOption,
}) => {
  if (!isOpen) return null;

  const isBn = db.getLanguage() === 'bn';

  const OPTIONS: {
    id: CreateOptionType;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    sub: string;
    bg: string;
    color: string;
  }[] = [
    {
      id: 'post',
      icon: Edit3,
      title: isBn ? 'পোস্ট' : 'Post',
      sub: isBn
        ? 'সরাসরি আপনার ফিড ও প্রোফাইলে লেখা পোস্ট করুন'
        : 'Write a post directly on your feed & timeline',
      bg: 'bg-[#1877F2]/15',
      color: 'text-[#4599FF]',
    },
    {
      id: 'story',
      icon: BookOpen,
      title: isBn ? 'স্টোরি' : 'Story',
      sub: isBn
        ? 'টেক্সট লিখুন অথবা সরাসরি ডিভাইস গ্যালারি থেকে স্টোরি দিন'
        : 'Create a text story or share directly from your device gallery',
      bg: 'bg-purple-600/15',
      color: 'text-purple-400',
    },
    {
      id: 'video',
      icon: Film,
      title: isBn ? 'ভিডিও' : 'Video',
      sub: isBn
        ? 'গ্যালারি থেকে ভিডিও নিন — ডিউরেশন ও সাইজ অনুযায়ী অটো Small বা Watch ভিডিও হবে'
        : 'Pick from video gallery — auto-matched to Small Video or Watch by duration & size',
      bg: 'bg-emerald-600/15',
      color: 'text-emerald-400',
    },
    {
      id: 'live',
      icon: Radio,
      title: isBn ? 'লাইভ' : 'Live',
      sub: isBn
        ? 'ক্যামেরা ও মাইক্রোফোন দিয়ে সরাসরি লাইভ ভিডিও সম্প্রচার করুন'
        : 'Go live right now with your camera and microphone',
      bg: 'bg-rose-600/20',
      color: 'text-rose-500',
    },
    {
      id: 'note',
      icon: StickyNote,
      title: isBn ? 'নোট' : 'Note',
      sub: isBn
        ? 'বন্ধুদের সাথে আপনার মনের ছোট একটি নোট শেয়ার করুন'
        : 'Share a quick note or thought with your friends',
      bg: 'bg-amber-600/15',
      color: 'text-amber-400',
    },
    {
      id: 'event',
      icon: Calendar,
      title: isBn ? 'ইভেন্ট' : 'Event',
      sub: isBn
        ? 'নতুন ইভেন্ট তৈরি করুন এবং বন্ধুদের আমন্ত্রণ জানান'
        : 'Create an event and invite people to join',
      bg: 'bg-indigo-600/15',
      color: 'text-indigo-400',
    },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs select-none animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#242526] rounded-2xl w-full max-w-md shadow-[0_12px_28px_0_rgba(0,0,0,0.6)] border border-[#3E4042] overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[#3E4042] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#3A3B3C] flex items-center justify-center text-[#E4E6EB]">
              <Plus className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-[18px] text-[#E4E6EB]">
              {isBn ? 'তৈরি করুন (Create)' : 'Create'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 bg-[#3A3B3C] hover:bg-[#4E4F50] rounded-full text-[#B0B3B8] hover:text-[#E4E6EB] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Ordered Create Options: Post -> Story -> Video -> Live -> Note -> Event */}
        <div className="p-2.5 space-y-1 overflow-y-auto flex-1">
          {OPTIONS.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onClose();
                  onSelectOption(opt.id);
                }}
                className="w-full p-2.5 rounded-xl hover:bg-[#3A3B3C] active:scale-[0.99] transition-all flex items-center justify-between text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-full ${opt.bg} ${opt.color} flex items-center justify-center shrink-0`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="block font-bold text-[15px] text-[#E4E6EB] leading-snug">
                      {opt.title}
                    </span>
                    <p className="text-xs text-[#B0B3B8] line-clamp-1 mt-0.5">{opt.sub}</p>
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-[#B0B3B8] group-hover:text-[#E4E6EB] shrink-0 ml-2" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
