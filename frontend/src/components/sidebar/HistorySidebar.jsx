import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  History,
  MessageSquare,
  Monitor,
  Moon,
  Paperclip,
  PanelLeftClose,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useThemeStore } from '../../store/themeStore.js';
import { GoogleSignInButton } from '../auth/GoogleSignInButton.jsx';

function isToday(isoString) {
  if (!isoString) return false;
  const d = new Date(isoString);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function HistorySidebar({
  isOpen,
  onCloseMobile,
  onCollapseDesktop,
  history = [],
  loadingHistory = false,
  activeNotebookId = null,
  onNewQuestion,
  onSelectHistoryItem,
  onDeleteHistoryItem,
  onOpenFeedback,
  onAuthChange,
}) {
  const [query, setQuery] = useState('');
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);

  const { todayItems, earlierItems } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? history.filter((item) => item.question_text?.toLowerCase().includes(q))
      : history;

    return {
      todayItems: filtered.filter((item) => isToday(item.created_at)),
      earlierItems: filtered.filter((item) => !isToday(item.created_at)),
    };
  }, [history, query]);

  const renderGroup = (label, items) => {
    if (!items.length) return null;
    return (
      <div className="mb-4">
        <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400 dark:text-[#8E7D6F]">
          {label}
        </div>
        <ul className="space-y-1">
          {items.map((item) => {
            const active = item.notebook_id === activeNotebookId;
            return (
              <li key={item.notebook_id} className="group relative">
                <button
                  type="button"
                  onClick={() => {
                    onSelectHistoryItem?.(item);
                    onCloseMobile?.();
                  }}
                  className={`flex w-full flex-col gap-1 rounded-xl px-2.5 py-2 pr-8 text-left transition-colors ${
                    active
                      ? 'bg-amber-100/80 text-amber-950 dark:bg-[#33271D] dark:text-amber-100'
                      : 'text-stone-700 hover:bg-stone-200/70 dark:text-[#D8CBBF] dark:hover:bg-[#282019]'
                  }`}
                >
                  <span className="line-clamp-2 text-[13px] font-medium leading-snug">
                    {item.question_text}
                  </span>
                  <span className="flex items-center gap-1.5 text-[10px] text-stone-500 dark:text-[#A39282]">
                    <span className="rounded bg-stone-200/80 px-1.5 py-0.5 font-semibold uppercase dark:bg-[#352A21] dark:text-amber-200">
                      {item.language === 'hinglish' ? 'HI' : 'EN'}
                    </span>
                    <span>{item.pages_count} pages</span>
                    {item.attachment_names?.length > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <Paperclip className="h-2.5 w-2.5" />
                        {item.attachment_names.length}
                      </span>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteHistoryItem?.(item.notebook_id);
                  }}
                  aria-label="Delete from history"
                  title="Delete from history"
                  className="absolute right-1.5 top-2 rounded-lg p-1 text-stone-400 opacity-0 transition-opacity hover:bg-stone-300/70 hover:text-red-600 group-hover:opacity-100 dark:text-[#8E7D6F] dark:hover:bg-[#3A2E24] dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex h-full w-72 flex-col border-r border-stone-200/90 bg-[#F4EFE6] text-stone-900 font-ui dark:border-[#33271E] dark:bg-[#1B1510] dark:text-[#F3EAE0]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-800 text-white shadow-xs dark:bg-amber-600">
            <BookOpen className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">EduNotes</span>
        </div>

        <button
          type="button"
          onClick={onCollapseDesktop}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
          className="hidden rounded-lg p-1.5 text-stone-500 hover:bg-stone-200/80 dark:text-[#B5A495] dark:hover:bg-[#2A211A] lg:inline-flex"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200/80 dark:text-[#B5A495] dark:hover:bg-[#2A211A] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* New Question CTA */}
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={() => {
            onNewQuestion?.();
            onCloseMobile?.();
          }}
          className="flex w-full items-center gap-2 rounded-xl border border-stone-300/80 bg-white px-3 py-2 text-xs font-semibold text-stone-800 shadow-2xs transition-colors hover:bg-stone-50 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#F3EAE0] dark:hover:bg-[#31261E]"
        >
          <Plus className="h-4 w-4 text-amber-800 dark:text-amber-400" />
          <span>New Question</span>
        </button>
      </div>

      {/* Search History */}
      {history.length > 3 && (
        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-stone-400 dark:text-[#8E7D6F]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search questions..."
              className="w-full rounded-lg border border-stone-300/70 bg-white/80 py-1.5 pl-8 pr-2.5 text-xs text-stone-800 placeholder:text-stone-400 focus:border-amber-500 focus:outline-none dark:border-[#3A2E24] dark:bg-[#211A14] dark:text-[#F3EAE0] dark:placeholder:text-[#8E7D6F]"
            />
          </div>
        </div>
      )}

      {/* History List */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {loadingHistory ? (
          <div className="px-3 py-6 text-center text-xs text-stone-400 dark:text-[#8E7D6F]">
            Loading history...
          </div>
        ) : history.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-xs text-stone-400 dark:text-[#8E7D6F]">
            <History className="h-5 w-5 opacity-60" />
            <p>Your solved mathematics notebooks will appear here.</p>
          </div>
        ) : (
          <>
            {renderGroup('Today', todayItems)}
            {renderGroup('Earlier', earlierItems)}
          </>
        )}
      </div>

      {/* Footer: Feedback + Theme Mode + Google Sign-In */}
      <div className="space-y-2.5 border-t border-stone-200/80 p-3 dark:border-[#33271E]">
        {onOpenFeedback && (
          <button
            type="button"
            onClick={() => {
              onOpenFeedback();
              onCloseMobile?.();
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200/90 bg-white/80 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
          >
            <MessageSquare className="h-3.5 w-3.5 text-amber-800 dark:text-amber-400" />
            <span>Send Feedback</span>
          </button>
        )}

        <div className="flex items-center justify-between rounded-xl bg-stone-200/60 p-1 text-[11px] font-medium dark:bg-[#261E18]">
          {[
            { id: 'light', label: 'Light', Icon: Sun },
            { id: 'dark', label: 'Dark', Icon: Moon },
            { id: 'system', label: 'Auto', Icon: Monitor },
          ].map(({ id, label, Icon }) => {
            const selected = preference === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setPreference(id)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1 transition-colors ${
                  selected
                    ? 'bg-white text-stone-900 shadow-2xs dark:bg-[#3B2E23] dark:text-[#F3EAE0]'
                    : 'text-stone-600 hover:text-stone-900 dark:text-[#A39282] dark:hover:text-[#F3EAE0]'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <GoogleSignInButton onAuthChange={onAuthChange} />
      </div>
    </div>
  );

  return (
    <>
      {isOpen && (
        <aside className="hidden h-screen shrink-0 lg:block">
          {sidebarContent}
        </aside>
      )}

      {isOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full shadow-2xl">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
