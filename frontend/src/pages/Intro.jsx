import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  FileDown,
  FileText,
  Hand,
  Layers,
  Moon,
  PenTool,
  Play,
  Sparkles,
  Sun,
  Volume2,
} from 'lucide-react';
import { useThemeStore } from '../store/themeStore.js';

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: FileText,
    title: 'Ask in any format',
    description:
      'Type a question, paste an image or screenshot, or attach a PDF or document. Choose English or Hinglish narration to match how you learn best.',
  },
  {
    step: '02',
    icon: Layers,
    title: 'One logical idea per page',
    description:
      'Instead of dumping a wall of symbols, EduNotes breaks the reasoning into clean stages—problem setup, geometric intuition, algebra, calculation, and verification.',
  },
  {
    step: '03',
    icon: PenTool,
    title: 'Progressive writing & diagrams',
    description:
      'Headings, equations, underlines, callouts, and geometric constructions appear stroke by stroke, paired with an animated pen and pointer guiding your eyes.',
  },
  {
    step: '04',
    icon: Volume2,
    title: 'Voice-synced control',
    description:
      'Follow natural teacher-paced narration, adjust speed, pause anytime to scroll back, click any equation to replay its explanation, or download multi-page PDF notes.',
  },
];

const CAPABILITIES = [
  {
    icon: Compass,
    title: 'Deterministic Geometric Diagrams',
    description:
      'Circles, chords, perpendicular bisectors, tangents, parabolas, and coordinate axes are constructed mathematically in crisp SVG—never blurry or hallucinated images.',
  },
  {
    icon: Hand,
    title: 'Visual Attention Guidance',
    description:
      'A responsive hand pointer, tracing pen, spotlight dimming, and curved connecting arrows focus your attention on the exact symbol being explained.',
  },
  {
    icon: BookOpen,
    title: 'Notebook Paper Aesthetic',
    description:
      'Ruled cream paper in light mode and warm espresso walnut in dark mode, with handwriting-style explanations alongside crisp KaTeX mathematical typography.',
  },
  {
    icon: FileDown,
    title: 'Completed Notes & PDF Export',
    description:
      'Switch between animated guided teaching and completed static notes anytime, bookmark key derivations, and export clean multi-page PDF study notes in one click.',
  },
];

export function Intro({ onGetStarted, onStartDemo, onOpenLegal, onOpenFeedback }) {
  const preference = useThemeStore((s) => s.preference);
  const systemIsDark = useThemeStore((s) => s.systemIsDark);
  const toggleLightDark = useThemeStore((s) => s.toggleLightDark);
  const isDarkRendered = preference === 'dark' || (preference === 'system' && systemIsDark);

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-stone-900 font-ui dark:bg-[#16120E] dark:text-[#F3EAE0]">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#FAF8F4]/90 backdrop-blur-md dark:border-[#33271E] dark:bg-[#1B1510]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-800 text-white shadow-xs dark:bg-amber-600">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-stone-900 dark:text-[#FAF3EA]">
                EduNotes
              </span>
              <span className="hidden text-xs text-stone-500 sm:block dark:text-[#B5A495]">
                Interactive Mathematics Notebook
              </span>
            </div>
          </div>

          <nav className="hidden items-center gap-6 text-sm font-medium text-stone-600 md:flex dark:text-[#CBBBA9]">
            <a href="#how-it-works" className="hover:text-amber-900 dark:hover:text-amber-300">
              How it works
            </a>
            <a href="#features" className="hover:text-amber-900 dark:hover:text-amber-300">
              Features
            </a>
            <a href="#why-edunotes" className="hover:text-amber-900 dark:hover:text-amber-300">
              Why EduNotes
            </a>
            {onOpenFeedback && (
              <button
                type="button"
                onClick={onOpenFeedback}
                className="hover:text-amber-900 dark:hover:text-amber-300"
              >
                Feedback
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLightDark}
              aria-label={isDarkRendered ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDarkRendered ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-xl border border-stone-200 bg-white p-2 text-stone-700 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
            >
              {isDarkRendered ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-800 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-amber-900 sm:text-sm dark:bg-amber-600 dark:hover:bg-amber-700"
            >
              <span>Get started for free</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-800/20 bg-amber-100/70 px-3 py-1 text-xs font-semibold text-amber-900 dark:border-amber-700/40 dark:bg-[#2A2016] dark:text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Teaching Over Static Answers</span>
            </span>

            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl sm:leading-[1.12] dark:text-[#FAF3EA]">
              Like a real mathematics teacher sitting beside you, writing page by page.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-600 dark:text-[#CBBBA9]">
              EduNotes turns any math question—typed, photographed, or uploaded as a PDF—into a
              living, interactive teaching notebook. Watch explanations unfold sentence by
              sentence, diagrams draw themselves accurately, equations appear on ruled paper, and a
              synchronized voice guide every step.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 rounded-full bg-amber-800 px-6 py-3 text-sm font-semibold text-white shadow-md transition-all hover:scale-[1.01] hover:bg-amber-900 dark:bg-amber-600 dark:hover:bg-amber-700"
              >
                <span>Get started for free</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onStartDemo}
                className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-5 py-3 text-sm font-medium text-stone-800 shadow-2xs transition-colors hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#211A14] dark:text-[#F3EAE0] dark:hover:bg-[#2C231B]"
              >
                <Play className="h-4 w-4 text-amber-800 dark:text-amber-400" />
                <span>Watch Live Demo</span>
              </button>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-stone-500 dark:text-[#B5A495]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                English &amp; Hinglish narration
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                Images, PDFs &amp; docs supported
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                1-click PDF study notes export
              </span>
            </div>
          </div>

          {/* Interactive Notebook Preview Card */}
          <div className="notebook-paper relative overflow-hidden rounded-2xl p-6 pl-16 sm:p-7 sm:pl-20">
            <div className="mb-3 flex items-center justify-between text-xs font-medium text-stone-500 dark:text-[#B5A495]">
              <span>Page 2 • Geometric Insight</span>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
                Synchronized Lesson
              </span>
            </div>

            <h2 className="font-heading-hand text-2xl font-bold text-stone-900 dark:text-[#F3EAE0]">
              Why the perpendicular bisector hits the center
            </h2>
            <svg viewBox="0 0 240 8" className="mb-3 mt-1 h-2 w-44" aria-hidden="true">
              <path
                d="M 2 5 Q 110 1, 236 5"
                fill="none"
                className="stroke-[#7C4A21] dark:stroke-amber-400"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>

            <p className="font-handwriting text-lg leading-relaxed text-stone-800 dark:text-[#E8DDD1]">
              Every point on chord AB sits symmetrically around midpoint M. So the line
              perpendicular to AB through M must pass straight through center O(0, 0).
            </p>

            {/* Mini Deterministic Geometry Preview */}
            <div className="my-4 rounded-xl border border-stone-300/80 bg-[#FDFBF6] p-3 dark:border-[#4A3B2F] dark:bg-[#EDE3D2]">
              <svg viewBox="0 0 320 175" className="mx-auto block h-auto w-full max-w-[300px]">
                <line x1="25" y1="90" x2="295" y2="90" stroke="#9C8F7F" strokeWidth="1" strokeDasharray="4 4" />
                <line x1="160" y1="12" x2="160" y2="165" stroke="#9C8F7F" strokeWidth="1" strokeDasharray="4 4" />
                <circle cx="160" cy="90" r="62" fill="none" stroke="#1F2430" strokeWidth="2.2" />
                <line x1="112" y1="46" x2="208" y2="134" stroke="#7C4A21" strokeWidth="2.2" />
                <line x1="110" y1="138" x2="210" y2="42" stroke="#15803D" strokeWidth="2" strokeDasharray="5 3" />
                <circle cx="160" cy="90" r="3.5" fill="#B91C1C" />
                <circle cx="160" cy="90" r="10" fill="none" stroke="#7C4A21" strokeWidth="1.2" opacity="0.45" />
                <circle cx="116" cy="50" r="3.5" fill="#1F2430" />
                <circle cx="204" cy="130" r="3.5" fill="#1F2430" />
                <text x="166" y="84" fontSize="11" fontWeight="600" fill="#B91C1C">O(0,0)</text>
                <text x="100" y="45" fontSize="11" fontWeight="600" fill="#1F2430">A</text>
                <text x="210" y="138" fontSize="11" fontWeight="600" fill="#1F2430">B</text>
                <text x="214" y="46" fontSize="11" fontWeight="600" fill="#15803D">CD ⊥ AB</text>
              </svg>
            </div>

            <div className="rounded-lg border-l-4 border-[#8B5A2B] bg-amber-50/80 px-3.5 py-2.5 text-sm text-amber-950 dark:border-amber-500 dark:bg-amber-950/45 dark:text-amber-100">
              <div className="text-xs font-semibold text-[#7C4A21] dark:text-amber-300">
                Key Property
              </div>
              <div className="mt-0.5 font-handwriting text-base">
                Chord CD becomes a full diameter of length 2r = 4!
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="border-y border-stone-200/80 bg-[#F4EFE6]/70 py-16 dark:border-[#33271E] dark:bg-[#1B1510]/70"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-400">
              How EduNotes Teaches
            </span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl dark:text-[#FAF3EA]">
              Built to explain the why behind every step, not just print an answer
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map(({ step, icon: Icon, title, description }) => (
              <div
                key={step}
                className="flex flex-col rounded-2xl border border-stone-200/90 bg-white/90 p-5 shadow-2xs dark:border-[#352A21] dark:bg-[#211A14]"
              >
                <div className="mb-4 flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-900 dark:bg-[#312419] dark:text-amber-300">
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <span className="text-xs font-semibold text-stone-400 dark:text-[#8E7D6F]">
                    {step}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-[#F3EAE0]">{title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-stone-600 dark:text-[#B5A495]">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-400">
            Inside Every Notebook
          </span>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl dark:text-[#FAF3EA]">
            Interactive tools designed for real mathematical clarity
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
          {CAPABILITIES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="flex gap-4 rounded-2xl border border-stone-200/90 bg-white/85 p-5 shadow-2xs dark:border-[#352A21] dark:bg-[#211A14]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-900 dark:bg-[#312419] dark:text-amber-300">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-[#F3EAE0]">
                  {title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-[#B5A495]">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Why EduNotes Comparison + Final CTA */}
      <section id="why-edunotes" className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="rounded-3xl border border-amber-900/15 bg-[#F4EFE6] p-7 sm:p-10 dark:border-[#3A2E24] dark:bg-[#211A14]">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl dark:text-[#FAF3EA]">
                Not static chat text. Not a pre-rendered video.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-stone-600 dark:text-[#CBBBA9]">
                Traditional chatbots dump a screenful of equations all at once, while passive
                videos force you to scrub blindly when you miss one line. EduNotes combines
                deterministic notebook pages with spoken teaching—so you stay in complete control
                of the pace, review earlier pages, replay any formula, and keep clean notes for
                revision.
              </p>
            </div>

            <div className="flex flex-col items-start gap-3 lg:items-end">
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 rounded-full bg-amber-800 px-6 py-3.5 text-sm font-semibold text-white shadow-md transition-all hover:scale-[1.01] hover:bg-amber-900 dark:bg-amber-600 dark:hover:bg-amber-700"
              >
                <span>Get started for free</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <span className="text-xs text-stone-500 dark:text-[#B5A495]">
                No setup needed — solve your first math question right away.
              </span>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-stone-200/80 bg-[#F4EFE6]/60 py-10 text-xs text-stone-600 dark:border-[#33271E] dark:bg-[#1B1510]/60 dark:text-[#B5A495]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="font-semibold text-stone-900 dark:text-[#FAF3EA]">
                EduNotes • Interactive Mathematics Teaching Notebook
              </div>
              <p className="max-w-lg text-[11px] leading-relaxed text-stone-500 dark:text-[#8E7D6F]">
                Educational learning aid for step-by-step mathematics explanations. Verify critical
                computations and proofs independently.
              </p>
            </div>

            <nav
              aria-label="Legal and policy links"
              className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium"
            >
              <a
                href="#privacy-policy"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenLegal?.('privacy');
                }}
                className="text-stone-700 underline-offset-4 hover:text-amber-900 hover:underline dark:text-[#D8CBBF] dark:hover:text-amber-300"
              >
                Privacy Policy
              </a>
              <a
                href="#terms-of-service"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenLegal?.('terms');
                }}
                className="text-stone-700 underline-offset-4 hover:text-amber-900 hover:underline dark:text-[#D8CBBF] dark:hover:text-amber-300"
              >
                Terms of Service
              </a>
              <a
                href="#cookie-policy"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenLegal?.('cookies');
                }}
                className="text-stone-700 underline-offset-4 hover:text-amber-900 hover:underline dark:text-[#D8CBBF] dark:hover:text-amber-300"
              >
                Cookie Policy
              </a>
              <a
                href="#academic-integrity"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenLegal?.('acceptable-use');
                }}
                className="text-stone-700 underline-offset-4 hover:text-amber-900 hover:underline dark:text-[#D8CBBF] dark:hover:text-amber-300"
              >
                Academic Integrity
              </a>
              {onOpenFeedback && (
                <button
                  type="button"
                  onClick={onOpenFeedback}
                  className="text-stone-700 underline-offset-4 hover:text-amber-900 hover:underline dark:text-[#D8CBBF] dark:hover:text-amber-300"
                >
                  Feedback
                </button>
              )}
            </nav>
          </div>

          <div className="border-t border-stone-200/70 pt-4 text-[11px] text-stone-500 dark:border-[#33271E] dark:text-[#8E7D6F]">
            © {new Date().getFullYear()} EduNotes. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
