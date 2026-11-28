import React, { useMemo, useState } from 'react';
import { Search, X, RotateCcw, Check } from 'lucide-react';
import { ALL_EMOJI_CATEGORIES, extractFirstEmojiOrGrapheme } from '../utils/allEmojis';

interface QuickReactionEmojiPickerProps {
  currentEmoji: string;
  isBn?: boolean;
  compact?: boolean;
  onSelectEmoji: (emoji: string) => void;
}

export const QuickReactionEmojiPicker: React.FC<QuickReactionEmojiPickerProps> = ({
  currentEmoji,
  isBn = false,
  compact = false,
  onSelectEmoji,
}) => {
  const [activeCategoryId, setActiveCategoryId] = useState<string>('popular');
  const [searchQuery, setSearchQuery] = useState('');
  const [customEmojiInput, setCustomEmojiInput] = useState('');

  const filteredEmojis = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      const cat =
        ALL_EMOJI_CATEGORIES.find((c) => c.id === activeCategoryId) || ALL_EMOJI_CATEGORIES[0];
      return cat.emojis;
    }

    const seen = new Set<string>();
    const matches: { char: string; keywords: string }[] = [];
    for (const cat of ALL_EMOJI_CATEGORIES) {
      for (const item of cat.emojis) {
        if (seen.has(item.char)) continue;
        if (item.char.includes(q) || item.keywords.toLowerCase().includes(q)) {
          seen.add(item.char);
          matches.push(item);
        }
      }
    }
    return matches;
  }, [activeCategoryId, searchQuery]);

  const handleApplyCustomEmoji = (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = extractFirstEmojiOrGrapheme(customEmojiInput);
    if (!extracted) return;
    onSelectEmoji(extracted);
    setCustomEmojiInput('');
  };

  return (
    <div className="space-y-2.5">
      {/* Search Any Emoji + Direct Keyboard Emoji Paste/Type */}
      <div className="flex flex-col gap-1.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isBn ? 'যেকোনো ইমোজি খুঁজুন (যেমন: love, fire, laugh)...' : 'Search all emojis (e.g. love, fire, laugh)...'
            }
            className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-slate-800/95 border border-slate-700 focus:border-[#1877F2] text-xs text-white placeholder:text-slate-400 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <form onSubmit={handleApplyCustomEmoji} className="flex items-center gap-1.5">
          <input
            type="text"
            value={customEmojiInput}
            onChange={(e) => setCustomEmojiInput(e.target.value)}
            placeholder={
              isBn
                ? 'কীবোর্ড থেকে যেকোনো ইমোজি টাইপ করুন...'
                : 'Or type any emoji from your keyboard...'
            }
            className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-slate-800/95 border border-slate-700 focus:border-[#1877F2] text-xs text-white placeholder:text-slate-400 outline-none"
          />
          <button
            type="submit"
            disabled={!extractFirstEmojiOrGrapheme(customEmojiInput)}
            className="px-2.5 py-1.5 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isBn ? 'সেট' : 'Set'}</span>
          </button>
        </form>
      </div>

      {/* Category Tabs */}
      {!searchQuery.trim() && (
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {ALL_EMOJI_CATEGORIES.map((cat) => {
            const active = activeCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategoryId(cat.id)}
                title={isBn ? cat.labelBn : cat.labelEn}
                className={`px-2 py-1 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1877F2] text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <span className="text-sm leading-none">{cat.icon}</span>
                {!compact && (
                  <span className="text-[11px]">{isBn ? cat.labelBn : cat.labelEn}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Scrollable Emoji Grid */}
      <div
        className={`grid ${
          compact ? 'grid-cols-7 max-h-44' : 'grid-cols-7 sm:grid-cols-8 max-h-56'
        } gap-1 overflow-y-auto pr-0.5`}
      >
        {filteredEmojis.length > 0 ? (
          filteredEmojis.map((item) => {
            const selected = currentEmoji === item.char;
            return (
              <button
                key={`${activeCategoryId}-${item.char}`}
                type="button"
                onClick={() => onSelectEmoji(item.char)}
                className={`h-9 rounded-xl text-lg flex items-center justify-center cursor-pointer transition-transform active:scale-90 ${
                  selected
                    ? 'bg-[#1877F2]/30 ring-2 ring-[#1877F2] scale-105'
                    : 'bg-slate-800/80 hover:bg-slate-700'
                }`}
              >
                {item.char}
              </button>
            );
          })
        ) : (
          <div className="col-span-full py-5 text-center text-xs text-slate-400">
            {isBn
              ? 'পাওয়া যায়নি — উপরের বক্সে কীবোর্ড থেকে সরাসরি যেকোনো ইমোজি দিন'
              : 'No match — paste or type any emoji directly in the box above'}
          </div>
        )}
      </div>

      {/* Reset to Default Like (👍) */}
      {currentEmoji !== '👍' && (
        <button
          type="button"
          onClick={() => onSelectEmoji('👍')}
          className="w-full py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-[#4599FF] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isBn ? 'ডিফল্ট লাইক (👍) ফিরিয়ে আনুন' : 'Reset to Default Like (👍)'}</span>
        </button>
      )}
    </div>
  );
};
