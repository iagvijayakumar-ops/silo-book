import React, { useState } from 'react';
import { transliterateKanglishText } from '../../editor/transliteration/kanglishToKannada';

const KANGLISH_QUICK_EXAMPLES = [
  'namaskara bengaluru',
  'kannada',
  'dhanyavada',
  'privasi',
];

export const CapabilitiesGrid: React.FC = () => {
  const [kanglishSample, setKanglishSample] = useState('namaskara bengaluru');
  const kannadaPreview = transliterateKanglishText(kanglishSample);

  return (
    <section
      id="features"
      className="border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0D0D0D]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        {/* Section Header */}
        <div className="max-w-2xl mb-10 sm:mb-12">
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-indigo-700 dark:text-indigo-400">
            Core Architecture
          </p>
          <h2 className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Four deterministic browser engines—zero server roundtrips.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
            Visual shielding, local storage, English autocorrect, and Kanglish transliteration all
            execute inside your browser so private drafts stay responsive offline.
          </p>
        </div>

        {/* 1px Hairline Bordered Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 border-t border-l border-neutral-300 dark:border-neutral-800">
          {/* 01: Real-Time Shoulder-Surfing Cloak */}
          <article className="border-r border-b border-neutral-300 dark:border-neutral-800 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-baseline justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
                  01
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-neutral-500 dark:text-neutral-400">
                  Decoupled Render Layer
                </span>
              </div>
              <h3 className="mt-5 text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
                Real-Time Shoulder-Surfing Cloak
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                Session-shuffled WebFonts rotate across four glyph tables per paragraph while
                ProseMirror keeps canonical plaintext untouched. Only your active word—or a sentence
                revealed while holding <kbd className="font-mono text-xs underline">Alt</kbd>—stays
                sharp.
              </p>
            </div>

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4 text-xs font-mono text-neutral-600 dark:text-neutral-400 flex flex-wrap gap-x-5 gap-y-1">
              <span>Modes: Scramble · Soft Blur · Dot Mask · Blind</span>
              <span>Clipboard Guard included</span>
            </div>
          </article>

          {/* 02: 100% Offline-First PWA */}
          <article className="border-r border-b border-neutral-300 dark:border-neutral-800 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-baseline justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
                  02
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-neutral-500 dark:text-neutral-400">
                  IndexedDB + Workbox
                </span>
              </div>
              <h3 className="mt-5 text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
                100% Offline-First PWA
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                Workbox precaches the full editor shell, shuffled font engine, and encryption
                worker after one visit. Documents commit atomically to Dexie IndexedDB with a
                two-slot crash-recovery fallback and offline PDF, TXT, or{' '}
                <code className="font-mono text-xs">.privdoc</code> export.
              </p>
            </div>

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4 text-xs font-mono text-neutral-600 dark:text-neutral-400 flex flex-wrap gap-x-5 gap-y-1">
              <span>Airplane-mode cold launch</span>
              <span>Safari persistence guard</span>
            </div>
          </article>

          {/* 03: On-Device Smart Autocorrect */}
          <article className="border-r border-b border-neutral-300 dark:border-neutral-800 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-baseline justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
                  03
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-neutral-500 dark:text-neutral-400">
                  Fast-Path + SymSpell + nspell
                </span>
              </div>
              <h3 className="mt-5 text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
                On-Device Smart Autocorrect
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                Browser spellcheck is disabled (<code className="font-mono text-xs">spellcheck=&quot;false&quot;</code>)
                in Privacy Mode so red squiggles never reveal obscured text. Our local pipeline
                pairs a synchronous Fast-Path map with an 82,000-word SymSpell dictionary and{' '}
                <code className="font-mono text-xs">nspell</code> fallback—with single-Backspace
                revert.
              </p>
            </div>

            <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4 text-xs font-mono text-neutral-600 dark:text-neutral-400 flex flex-wrap gap-x-5 gap-y-1">
              <span>&lt; 0.5 ms lookup</span>
              <span>Auto-learns after 2 reverts</span>
            </div>
          </article>

          {/* 04: Offline Kanglish-to-Kannada Transliteration */}
          <article className="border-r border-b border-neutral-300 dark:border-neutral-800 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-baseline justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
                  04
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-neutral-500 dark:text-neutral-400">
                  Phonetic Script Engine
                </span>
              </div>
              <h3 className="mt-5 text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
                Offline Kanglish-to-Kannada Transliteration
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                Toggle <code className="font-mono text-xs">KN</code> in the toolbar to convert
                phonetic Latin words into Kannada Unicode locally on word boundaries—paired with
                automatic non-Latin blur masking whenever Shield is active.
              </p>
            </div>

            {/* Live Deterministic Preview Widget */}
            <div className="border border-neutral-200 dark:border-neutral-800 bg-[#FAFAFA] dark:bg-neutral-950 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {KANGLISH_QUICK_EXAMPLES.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setKanglishSample(sample)}
                    className={`border px-2 py-0.5 text-[11px] font-mono cursor-pointer transition-colors ${
                      kanglishSample === sample
                        ? 'border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                        : 'border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    {sample}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                <input
                  type="text"
                  value={kanglishSample}
                  onChange={(e) => setKanglishSample(e.target.value)}
                  aria-label="Test Kanglish input"
                  placeholder="Type Kanglish..."
                  className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 py-1.5 text-xs font-mono text-neutral-900 dark:text-neutral-100 focus:border-indigo-700 focus:outline-none"
                />
                <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-2.5 py-1.5 text-sm font-medium text-neutral-950 dark:text-white truncate">
                  {kannadaPreview || '—'}
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};
