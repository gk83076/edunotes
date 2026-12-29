import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Cookie,
  FileCheck2,
  Moon,
  Scale,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useThemeStore } from '../store/themeStore.js';

const LEGAL_SECTIONS = [
  {
    id: 'privacy',
    label: 'Privacy Policy',
    icon: ShieldCheck,
    updated: 'Last updated: December 2026',
    intro:
      'EduNotes respects your privacy and keeps data collection limited to what is strictly required to generate interactive mathematics notebooks and save your optional learning history.',
    blocks: [
      {
        heading: '1. Information You Provide',
        body: 'When you enter a mathematical question or attach images, PDFs, or documents, that content is processed solely to structure the step-by-step explanation, geometric diagrams, and synchronized voice narration for your session.',
      },
      {
        heading: '2. Optional Sign-In & Saved History',
        body: 'If you sign in with Google, EduNotes stores your basic profile identifier, display name, email address, and avatar URL to associate your saved notebooks with your account. Guest sessions store history under a local browser session identifier.',
      },
      {
        heading: '3. Local Storage & Cached Assets',
        body: 'Generated narration audio clips and notebook structures may be cached on the server to speed up playback and prevent duplicate processing. Your browser locally stores your light/dark appearance preference and session state.',
      },
      {
        heading: '4. No Sale of Personal Data',
        body: 'We do not sell, rent, or trade your questions, uploaded study materials, or account information to third-party advertisers or data brokers.',
      },
      {
        heading: '5. Managing & Deleting Your History',
        body: 'You can delete individual solved notebooks from your workspace history sidebar at any time or sign out to clear active browser authentication credentials.',
      },
    ],
  },
  {
    id: 'terms',
    label: 'Terms of Service',
    icon: Scale,
    updated: 'Last updated: December 2026',
    intro:
      'By accessing or using EduNotes, you agree to these Terms of Service. Please read them carefully before submitting problems or exporting study notes.',
    blocks: [
      {
        heading: '1. Educational Purpose & Accuracy Disclaimer',
        body: 'EduNotes is an automated educational learning aid designed to demonstrate mathematical reasoning step by step. While we strive for high mathematical precision and verification, outputs may occasionally contain errors. Always verify critical calculations, proofs, and exam work independently.',
      },
      {
        heading: '2. User Content & Permissions',
        body: 'You retain ownership of the questions and documents you submit. You represent that you have the necessary rights to upload any images, PDFs, or text files and that they do not contain confidential, sensitive personal, or unlawful material.',
      },
      {
        heading: '3. Personal Study License',
        body: 'Generated notebooks and exported PDF study notes are provided for personal study, classroom preparation, and non-commercial educational review unless separately licensed.',
      },
      {
        heading: '4. Service Availability & Limits',
        body: 'We may impose reasonable rate limits, file-size limits, or temporary maintenance windows to preserve responsiveness and stability for all learners.',
      },
      {
        heading: '5. Limitation of Liability',
        body: 'EduNotes is provided on an "as is" and "as available" basis without warranties of any kind, express or implied, regarding uninterrupted availability or fitness for a particular academic or professional purpose.',
      },
    ],
  },
  {
    id: 'cookies',
    label: 'Cookie Policy',
    icon: Cookie,
    updated: 'Last updated: December 2026',
    intro:
      'EduNotes uses minimal essential browser storage rather than invasive cross-site advertising trackers.',
    blocks: [
      {
        heading: '1. Essential Storage Only',
        body: 'We store lightweight local preferences—such as your selected theme (Light, Dark, or Auto) and optional sign-in session state—so your notebook remains comfortable and accessible across reloads.',
      },
      {
        heading: '2. Authentication Cookies & Tokens',
        body: 'If you choose to sign in with Google, Google Sign-In scripts may set strictly necessary security or session state required to verify your identity.',
      },
      {
        heading: '3. Controlling Browser Storage',
        body: 'You may clear browser cookies and local storage at any time through your browser settings; doing so will reset theme preferences and sign out active sessions.',
      },
    ],
  },
  {
    id: 'acceptable-use',
    label: 'Academic Integrity',
    icon: FileCheck2,
    updated: 'Last updated: December 2026',
    intro:
      'EduNotes is built to help students understand how and why a solution works—not to bypass genuine learning.',
    blocks: [
      {
        heading: '1. Learning Companion Standard',
        body: 'Use EduNotes to build intuition, inspect geometric relationships, and verify your own derivations. Follow your school, university, or examination board rules regarding study aids.',
      },
      {
        heading: '2. Prohibited Conduct',
        body: 'Do not use automated scraping, bulk abuse, or attempts to bypass rate limits, authentication boundaries, or upload malicious files and non-educational harmful content.',
      },
    ],
  },
];

export function Legal({
  activeSection = 'privacy',
  onSelectSection,
  onBackIntro,
  onGetStarted,
}) {
  const preference = useThemeStore((s) => s.preference);
  const systemIsDark = useThemeStore((s) => s.systemIsDark);
  const toggleLightDark = useThemeStore((s) => s.toggleLightDark);
  const isDarkRendered = preference === 'dark' || (preference === 'system' && systemIsDark);

  const current =
    LEGAL_SECTIONS.find((sec) => sec.id === activeSection) || LEGAL_SECTIONS[0];
  const CurrentIcon = current.icon;

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-stone-900 font-ui dark:bg-[#16120E] dark:text-[#F3EAE0]">
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#FAF8F4]/90 backdrop-blur-md dark:border-[#33271E] dark:bg-[#1B1510]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackIntro}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-200/70 sm:text-sm dark:text-[#E8DDD1] dark:hover:bg-[#2A211A]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Overview</span>
            </button>
            <span className="text-stone-300 dark:text-[#3A2E24]">|</span>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-800 text-white dark:bg-amber-600">
                <BookOpen className="h-3.5 w-3.5" />
              </div>
              <span className="text-sm font-semibold text-stone-900 dark:text-[#FAF3EA]">
                EduNotes Legal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLightDark}
              aria-label={isDarkRendered ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-xl border border-stone-200 bg-white p-2 text-stone-700 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
            >
              {isDarkRendered ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-800 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-amber-900 dark:bg-amber-600 dark:hover:bg-amber-700"
            >
              <span>Get started for free</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
        {/* Policy Tabs */}
        <div className="mb-8 flex flex-wrap gap-2">
          {LEGAL_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = sec.id === current.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onSelectSection?.(sec.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-amber-800 bg-amber-800 text-white dark:border-amber-600 dark:bg-amber-600'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#211A14] dark:text-[#CBBBA9] dark:hover:bg-[#2A211A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>

        {/* Policy Document Card */}
        <article className="rounded-3xl border border-stone-200/90 bg-white/90 p-6 shadow-xs sm:p-10 dark:border-[#352A21] dark:bg-[#211A14]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-5 dark:border-[#352A21]">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-900 dark:bg-[#312419] dark:text-amber-300">
                <CurrentIcon className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold text-stone-900 dark:text-[#FAF3EA]">
                  {current.label}
                </h1>
                <p className="text-xs text-stone-500 dark:text-[#B5A495]">{current.updated}</p>
              </div>
            </div>
          </div>

          <p className="mt-6 text-sm leading-relaxed text-stone-700 dark:text-[#E8DDD1]">
            {current.intro}
          </p>

          <div className="mt-7 space-y-6">
            {current.blocks.map((block) => (
              <section key={block.heading}>
                <h2 className="text-sm font-semibold text-stone-900 dark:text-[#FAF3EA]">
                  {block.heading}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600 dark:text-[#B5A495]">
                  {block.body}
                </p>
              </section>
            ))}
          </div>
        </article>
      </main>
    </div>
  );
}
