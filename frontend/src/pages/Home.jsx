import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  FileText,
  Image as ImageIcon,
  Loader2,
  Moon,
  PanelLeftOpen,
  Paperclip,
  Play,
  Sun,
  X,
} from 'lucide-react';
import {
  deleteHistoryItem,
  fetchApiHealth,
  fetchHistory,
  fetchNotebookById,
  pollQuestionJob,
  submitQuestion,
} from '../api/client.js';
import { HistorySidebar } from '../components/sidebar/HistorySidebar.jsx';
import { useThemeStore } from '../store/themeStore.js';

const STARTER_PROMPTS = [
  {
    id: 'demo-adbc',
    title: 'Circle & Perpendicular Chord',
    badge: 'Geometry Demo',
    question:
      'Let the line x + y = 1 meet the circle x² + y² = 4 at points A and B. If the line perpendicular to AB and passing through the midpoint of chord AB intersects the circle at C and D, then find the area of quadrilateral ADBC.',
  },
  {
    id: 'parabola-tangent',
    title: 'Tangent to a Parabola',
    badge: 'Conic Sections',
    question:
      'Find the equation of the tangent to the parabola y² = 8x at the point (2, 4), and verify where this tangent intersects the x-axis.',
  },
  {
    id: 'triangle-area',
    title: 'Area Bounded by Lines',
    badge: 'Coordinate Geometry',
    question:
      'Find the area of the triangle formed by the lines y = x, y = 2x, and x + y = 6.',
  },
];

const STAGE_LABELS = {
  queued: 'Preparing your notebook workspace...',
  understanding: 'Unpacking the question & key clues...',
  planning: 'Crafting Page 1 & teacher thought process...',
  partial_ready: 'Page 1 is ready! Opening your lesson...',
  synthesizing_audio: 'Recording synchronized tutor narration...',
  completed: 'Notebook ready!',
};

const WAITING_TIPS = [
  'Tip: You can pause anytime and scroll back to inspect earlier steps.',
  'Tip: Click any equation in the notebook to replay its spoken explanation.',
  'Tip: Switch between Animated Mode and Completed Notes whenever you like.',
  'Tip: Use the speed selector (0.5x–2x) to match your preferred learning pace.',
];

export function Home({ onOpenIntro, onOpenFeedback, onNotebookReady, onStartOfflineDemo }) {
  const [question, setQuestion] = useState('');
  const [language, setLanguage] = useState('en');
  const [solutionMode, setSolutionMode] = useState('detailed');
  const [modelChoice, setModelChoice] = useState('default');
  const [attachments, setAttachments] = useState([]); // Array<{ id, file, previewUrl, kind }>
  const [isDragging, setIsDragging] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [backendStatus, setBackendStatus] = useState({
    checked: false,
    online: false,
  });
  const [generating, setGenerating] = useState(false);
  const [jobState, setJobState] = useState(null);
  const [tipIndex, setTipIndex] = useState(0);
  const [error, setError] = useState(null);

  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  const preference = useThemeStore((s) => s.preference);
  const systemIsDark = useThemeStore((s) => s.systemIsDark);
  const toggleLightDark = useThemeStore((s) => s.toggleLightDark);
  const isDarkRendered = preference === 'dark' || (preference === 'system' && systemIsDark);

  const refreshHistory = useCallback(() => {
    setLoadingHistory(true);
    fetchHistory()
      .then((items) => setHistory(Array.isArray(items) ? items : []))
      .catch(() => {})
      .finally(() => setLoadingHistory(false));
  }, []);

  useEffect(() => {
    let active = true;
    fetchApiHealth()
      .then(() => {
        if (!active) return;
        setBackendStatus({
          checked: true,
          online: true,
        });
        refreshHistory();
      })
      .catch(() => {
        if (active) {
          setBackendStatus((prev) => ({ ...prev, checked: true, online: false }));
        }
      });
    return () => {
      active = false;
    };
  }, [refreshHistory]);

  useEffect(() => {
    if (!generating) return undefined;
    const id = setInterval(() => {
      setTipIndex((i) => (i + 1) % WAITING_TIPS.length);
    }, 4000);
    return () => clearInterval(id);
  }, [generating]);
  useEffect(() => {
    return () => {
      for (const att of attachments) {
        if (att.previewUrl) URL.revokeObjectURL(att.previewUrl);
      }
    };
  }, [attachments]);

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    setAttachments((prev) => [
      ...prev,
      ...incoming.map((file) => {
        const isImg = file.type.startsWith('image/');
        return {
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          kind: isImg ? 'image' : file.name.toLowerCase().endsWith('.pdf') ? 'pdf' : 'doc',
          previewUrl: isImg ? URL.createObjectURL(file) : null,
        };
      }),
    ]);
  };

  const removeAttachment = (id) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  };

  const handlePaste = (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const pastedFiles = items
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (pastedFiles.length > 0) {
      e.preventDefault();
      addFiles(pastedFiles);
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (generating) return;
    if (!question.trim() && attachments.length === 0) return;

    setError(null);

    if (!backendStatus.online) {
      onStartOfflineDemo?.({ question, language });
      return;
    }

    setGenerating(true);
    setJobState({ status: 'queued', progress_pct: 5 });

    try {
      const initial = await submitQuestion({
        question: question.trim(),
        language,
        solutionMode,
        modelChoice,
        files: attachments.map((a) => a.file),
        generateAudio: true,
      });
      setJobState(initial);

      const finalJob =
        initial.status === 'completed'
          ? initial
          : await pollQuestionJob(initial.job_id, {
              onProgress: (j) => setJobState(j),
              onPartialReady: (j) => {
                refreshHistory();
                onNotebookReady?.(j.notebook, j.job_id);
              },
            });

      if (finalJob?.status === 'completed' && finalJob?.notebook) {
        refreshHistory();
        onNotebookReady?.(finalJob.notebook, null);
      } else if (!finalJob?.notebook) {
        throw new Error('No notebook returned by backend.');
      }
    } catch (err) {
      setError(err.message || 'Failed to generate teaching notebook.');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenHistoryItem = async (item) => {
    setError(null);
    try {
      const nb = await fetchNotebookById(item.notebook_id);
      onNotebookReady?.(nb);
    } catch (err) {
      setError(err.message || 'Unable to load saved notebook.');
    }
  };

  const handleDeleteHistoryItem = async (notebookId) => {
    try {
      await deleteHistoryItem(notebookId);
      setHistory((prev) => prev.filter((item) => item.notebook_id !== notebookId));
    } catch {
      // Ignore transient delete error
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const canSend = (question.trim().length > 0 || attachments.length > 0) && !generating;

  return (
    <div
      className="flex min-h-screen bg-[#FAF8F4] text-stone-900 font-ui dark:bg-[#16120E] dark:text-[#F3EAE0]"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        addFiles(e.dataTransfer?.files);
      }}
    >
      <HistorySidebar
        isOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        onCollapseDesktop={() => setSidebarOpen(false)}
        history={history}
        loadingHistory={loadingHistory}
        onNewQuestion={() => {
          setQuestion('');
          setAttachments([]);
          setError(null);
          textareaRef.current?.focus();
        }}
        onSelectHistoryItem={handleOpenHistoryItem}
        onDeleteHistoryItem={handleDeleteHistoryItem}
        onOpenFeedback={onOpenFeedback}
        onAuthChange={refreshHistory}
      />

      {/* Main Minimalistic Canvas */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex h-14 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open history sidebar"
                title="Open history sidebar"
                className="rounded-lg p-2 text-stone-600 hover:bg-stone-200/60 dark:text-[#B5A495] dark:hover:bg-[#261E18]"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open history sidebar"
              className="rounded-lg p-2 text-stone-600 hover:bg-stone-200/60 dark:text-[#B5A495] dark:hover:bg-[#261E18] lg:hidden"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenIntro}
              title="Back to product overview"
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#211A14] dark:text-[#D8CBBF] dark:hover:bg-[#2D231B]"
            >
              <BookOpen className="h-3.5 w-3.5 text-amber-800 dark:text-amber-400" />
              <span>About EduNotes</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onStartOfflineDemo?.({ question, language })}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#211A14] dark:text-[#E8DDD1] dark:hover:bg-[#2D231B]"
            >
              <Play className="h-3 w-3 text-amber-800 dark:text-amber-400" />
              <span>Instant Demo</span>
            </button>

            <button
              type="button"
              onClick={toggleLightDark}
              aria-label={isDarkRendered ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDarkRendered ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg p-2 text-stone-600 hover:bg-stone-200/60 dark:text-[#D8CBBF] dark:hover:bg-[#261E18]"
            >
              {isDarkRendered ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Centered ChatGPT / Gemini Prompt Canvas */}
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 pb-10">
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl dark:text-[#FAF3EA]">
              What math problem shall we solve today?
            </h1>
            <p className="mx-auto mt-2.5 max-w-lg text-sm text-stone-500 dark:text-[#B5A495]">
              Type a question, paste a screenshot, or attach a PDF or document. Your tutor writes it step-by-step on a notebook.
            </p>
          </div>

          {/* Starter Prompt Chips */}
          <div className="mb-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {STARTER_PROMPTS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={generating}
                onClick={() => {
                  setQuestion(item.question);
                  textareaRef.current?.focus();
                }}
                className="flex flex-col items-start rounded-2xl border border-stone-200 bg-white/80 p-3.5 text-left transition-colors hover:border-amber-700/60 hover:bg-stone-50 dark:border-[#352A21] dark:bg-[#211A14] dark:hover:border-amber-600/60 dark:hover:bg-[#2A211A]"
              >
                <span className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                  {item.badge}
                </span>
                <span className="text-xs font-semibold text-stone-900 dark:text-[#F3EAE0]">
                  {item.title}
                </span>
                <span className="mt-1 line-clamp-2 text-[11px] text-stone-500 dark:text-[#A39282]">
                  {item.question}
                </span>
              </button>
            ))}
          </div>

          {/* Multimodal Composer Card */}
          <form
            onSubmit={handleSubmit}
            className={`relative rounded-3xl border bg-white p-3 shadow-sm transition-all focus-within:border-amber-700 focus-within:shadow-md dark:bg-[#211A14] dark:focus-within:border-amber-600 ${
              isDragging
                ? 'border-amber-700 ring-2 ring-amber-700/25 dark:border-amber-500 dark:ring-amber-500/30'
                : 'border-stone-200 dark:border-[#3A2E24]'
            }`}
          >
            {/* Attachment Previews */}
            {attachments.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-2 px-1">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs dark:border-[#3A2E24] dark:bg-[#2A211A]"
                  >
                    {att.kind === 'image' && att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.file.name}
                        className="h-7 w-7 rounded object-cover"
                      />
                    ) : att.kind === 'pdf' ? (
                      <FileText className="h-4 w-4 text-red-500 dark:text-red-400" />
                    ) : (
                      <ImageIcon className="h-4 w-4 text-amber-800 dark:text-amber-400" />
                    )}
                    <span className="max-w-[140px] truncate font-medium text-stone-700 dark:text-[#E8DDD1]">
                      {att.file.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeAttachment(att.id)}
                      aria-label={`Remove ${att.file.name}`}
                      className="rounded p-0.5 text-stone-400 hover:bg-stone-200 hover:text-stone-800 dark:hover:bg-[#3A2E24] dark:hover:text-[#F3EAE0]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              ref={textareaRef}
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              disabled={generating}
              placeholder="Ask any math question, paste an image, or attach a PDF / doc..."
              className="w-full resize-none bg-transparent px-2 py-1 text-sm leading-relaxed text-stone-900 placeholder:text-stone-400 focus:outline-none disabled:opacity-60 dark:text-[#F3EAE0] dark:placeholder:text-[#8E7D6F]"
            />

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.doc,.docx,.txt,.md"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />

            {/* Bottom Composer Bar */}
            <div className="mt-2 flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach image, PDF, or document"
                  aria-label="Attach image, PDF, or document"
                  className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#2A211A] dark:text-[#E8DDD1] dark:hover:bg-[#342920]"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  <span>Attach</span>
                </button>

                <div className="inline-flex rounded-full border border-stone-200 bg-stone-50 p-0.5 text-xs dark:border-[#3A2E24] dark:bg-[#2A211A]">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setLanguage('en')}
                    className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                      language === 'en'
                        ? 'bg-amber-800 text-white dark:bg-amber-600'
                        : 'text-stone-600 dark:text-[#B5A495]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setLanguage('hinglish')}
                    className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                      language === 'hinglish'
                        ? 'bg-amber-800 text-white dark:bg-amber-600'
                        : 'text-stone-600 dark:text-[#B5A495]'
                    }`}
                  >
                    Hinglish
                  </button>
                </div>

                <div className="inline-flex rounded-full border border-stone-200 bg-stone-50 p-0.5 text-xs dark:border-[#3A2E24] dark:bg-[#2A211A]">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setSolutionMode('detailed')}
                    title="Intuitive step-by-step teacher explanation"
                    className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                      solutionMode === 'detailed'
                        ? 'bg-amber-800 text-white dark:bg-amber-600'
                        : 'text-stone-600 dark:text-[#B5A495]'
                    }`}
                  >
                    Detailed
                  </button>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => setSolutionMode('quick')}
                    title="Point-to-point direct solution without examples"
                    className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                      solutionMode === 'quick'
                        ? 'bg-amber-800 text-white dark:bg-amber-600'
                        : 'text-stone-600 dark:text-[#B5A495]'
                    }`}
                  >
                    Quick
                  </button>
                </div>

                <select
                  aria-label="Select reasoning model"
                  disabled={generating}
                  value={modelChoice}
                  onChange={(e) => setModelChoice(e.target.value)}
                  className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 focus:border-amber-700 focus:outline-none dark:border-[#3A2E24] dark:bg-[#2A211A] dark:text-[#E8DDD1]"
                >
                  <option value="default">Gemini Helium</option>
                  <option value="glm5.3-flash">GLM 5.3 Flash</option>
                  <option value="deepseekv4.1-flash-1017">DeepSeek V4.1 Flash</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={!canSend}
                aria-label="Generate teaching notebook"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-amber-800 text-white shadow-xs transition-all hover:bg-amber-900 disabled:cursor-not-allowed disabled:bg-stone-300 dark:bg-amber-600 dark:hover:bg-amber-700 dark:disabled:bg-[#3A2E24]"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUp className="h-4 w-4" />
                )}
              </button>
            </div>
          </form>

          {/* Pleasant Waiting Screen */}
          {generating && jobState && (
            <div className="mt-5 rounded-3xl border border-amber-300/90 bg-[#FAF6EE] p-5 shadow-sm dark:border-amber-800/50 dark:bg-[#211A14]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-800 dark:text-amber-400" />
                  <span className="text-sm font-semibold text-stone-900 dark:text-[#FAF3EA]">
                    {STAGE_LABELS[jobState.status] || 'Preparing Page 1...'}
                  </span>
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
                  {jobState.progress_pct || 0}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-amber-200/70 dark:bg-[#3D2E20]">
                <div
                  className="h-full rounded-full bg-amber-800 transition-all duration-500 dark:bg-amber-500"
                  style={{ width: `${Math.max(8, jobState.progress_pct || 8)}%` }}
                />
              </div>
              <p className="mt-3 text-xs text-stone-600 dark:text-[#B5A495]">
                {WAITING_TIPS[tipIndex]}
              </p>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-2xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs text-red-900 dark:border-red-800/70 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
