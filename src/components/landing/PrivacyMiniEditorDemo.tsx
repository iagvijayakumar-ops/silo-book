import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Eye, Shield, ShieldOff } from 'lucide-react';
import { transliterateKanglishText } from '../../editor/transliteration/kanglishToKannada';
import { navigate, saveHeroDraftForEditor } from '../../router/navigation';

type DemoPrivacyStyle = 'scramble' | 'blur' | 'mask';

interface PresetSample {
  id: string;
  label: string;
  scriptMode: 'en' | 'kn';
  text: string;
}

const DEMO_PRESETS: PresetSample[] = [
  {
    id: 'nda',
    label: 'Café NDA Memo',
    scriptMode: 'en',
    text: 'Client pricing proposal for Q3: Keep unit margin at 28% and finalize milestone payment terms before Friday review.',
  },
  {
    id: 'metro',
    label: 'Metro Journal',
    scriptMode: 'en',
    text: 'Personal reflection on the evening train: Switching teams next month feels right, though I want to draft the resignation note privately first.',
  },
  {
    id: 'kanglish',
    label: 'Kanglish → ಕನ್ನಡ',
    scriptMode: 'kn',
    text: 'namaskara bengaluru, ivattu metro nalli privacy mode check madona',
  },
];

const SCRAMBLE_UPPER = 'XQZRKMWTPLVNHJGFDCBY';
const SCRAMBLE_LOWER = 'xkqzrmwptlvnhjgfdcba';
const SCRAMBLE_DIGIT = '7394826105';

function scrambleChar(ch: string, index: number, wordIdx: number): string {
  const shift = (index * 7 + wordIdx * 13) % 20;
  if (ch >= 'A' && ch <= 'Z') {
    return SCRAMBLE_UPPER[(ch.charCodeAt(0) - 65 + shift) % SCRAMBLE_UPPER.length];
  }
  if (ch >= 'a' && ch <= 'z') {
    return SCRAMBLE_LOWER[(ch.charCodeAt(0) - 97 + shift) % SCRAMBLE_LOWER.length];
  }
  if (ch >= '0' && ch <= '9') {
    return SCRAMBLE_DIGIT[(ch.charCodeAt(0) - 48 + shift) % SCRAMBLE_DIGIT.length];
  }
  return ch;
}

interface TokenSegment {
  text: string;
  isWord: boolean;
  start: number;
  end: number;
  wordIdx: number;
}

function tokenizePreservingOffsets(text: string): TokenSegment[] {
  const segments: TokenSegment[] = [];
  const regex = /(\S+|\s+)/g;
  let match: RegExpExecArray | null;
  let wordCounter = 0;

  while ((match = regex.exec(text)) !== null) {
    const seg = match[0];
    const isWord = !/^\s+$/.test(seg);
    segments.push({
      text: seg,
      isWord,
      start: match.index,
      end: match.index + seg.length,
      wordIdx: isWord ? wordCounter++ : -1,
    });
  }

  return segments;
}

export const PrivacyMiniEditorDemo: React.FC = () => {
  const [text, setText] = useState(DEMO_PRESETS[0].text);
  const [cursorPos, setCursorPos] = useState(34);
  const [shieldOn, setShieldOn] = useState(true);
  const [style, setStyle] = useState<DemoPrivacyStyle>('scramble');
  const [knEnabled, setKnEnabled] = useState(false);
  const [peekingAll, setPeekingAll] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const displayText = useMemo(
    () => (knEnabled ? transliterateKanglishText(text) : text),
    [knEnabled, text],
  );

  const activeWordIndex = useMemo(() => {
    const segs = tokenizePreservingOffsets(text);
    const hit = segs.find((s) => s.isWord && cursorPos >= s.start && cursorPos <= s.end);
    if (hit) return hit.wordIdx;
    // Fallback to nearest previous word
    const prev = [...segs].reverse().find((s) => s.isWord && s.start <= cursorPos);
    return prev?.wordIdx ?? 0;
  }, [text, cursorPos]);

  const renderedSegments = useMemo(() => {
    const segs = tokenizePreservingOffsets(displayText);
    return segs;
  }, [displayText]);

  const syncSelection = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    setCursorPos(el.selectionStart ?? 0);
  };

  const applyPreset = (preset: PresetSample) => {
    setText(preset.text);
    setKnEnabled(preset.scriptMode === 'kn');
    setCursorPos(0);
    setShieldOn(true);
  };

  const handleOpenDraftInEditor = () => {
    saveHeroDraftForEditor(displayText);
    navigate('/editor');
  };

  const effectiveShieldOn = shieldOn && !peekingAll;

  return (
    <div
      id="demo"
      className="border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111]"
      aria-label="Interactive Privacy Shield demo"
    >
      {/* Top Bar: Shield Controls + Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 px-3.5 py-2.5">
        <div className="flex items-center gap-1.5" role="group" aria-label="Sample scenarios">
          {DEMO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2 py-1 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:border-neutral-900 dark:hover:border-neutral-400 transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setKnEnabled((v) => !v)}
            aria-pressed={knEnabled}
            className={`border px-2.5 py-1 text-[11px] font-mono transition-colors cursor-pointer ${
              knEnabled
                ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300'
                : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
            title="Toggle real-time Kanglish-to-Kannada transliteration"
          >
            {knEnabled ? 'KN: ಕನ್ನಡ ON' : 'EN / KN'}
          </button>

          <button
            type="button"
            onClick={() => setShieldOn((v) => !v)}
            aria-pressed={shieldOn}
            className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              shieldOn
                ? 'bg-indigo-700 text-white hover:bg-indigo-800'
                : 'border border-neutral-900 dark:border-neutral-300 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white'
            }`}
          >
            {shieldOn ? <Shield className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
            <span>{shieldOn ? 'Shield ON' : 'Shield OFF'}</span>
          </button>
        </div>
      </div>

      {/* Mode Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 px-3.5 py-2 text-[11px]">
        <div className="flex items-center gap-1" role="group" aria-label="Privacy visual style">
          {(
            [
              { id: 'scramble', label: 'Scramble + Focus' },
              { id: 'blur', label: 'Soft Blur' },
              { id: 'mask', label: 'Dot Mask' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setStyle(item.id);
                if (!shieldOn) setShieldOn(true);
              }}
              className={`px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                style === item.id
                  ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onMouseDown={() => setPeekingAll(true)}
          onMouseUp={() => setPeekingAll(false)}
          onMouseLeave={() => setPeekingAll(false)}
          onTouchStart={(e) => {
            e.preventDefault();
            setPeekingAll(true);
          }}
          onTouchEnd={() => setPeekingAll(false)}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') setPeekingAll(true);
          }}
          onKeyUp={() => setPeekingAll(false)}
          className="inline-flex items-center gap-1 border border-neutral-300 dark:border-neutral-700 px-2.5 py-1 font-mono text-[11px] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 select-none cursor-pointer"
        >
          <Eye className="w-3 h-3" />
          <span>{peekingAll ? 'Peeking Plaintext' : 'Hold to Peek'}</span>
        </button>
      </div>

      {/* Live Interactive Canvas */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* Rendered Decoupled View Layer */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-neutral-500 dark:text-neutral-400">
            <span>
              {effectiveShieldOn
                ? 'On-Screen Visual Output (Active Caret Word Legible)'
                : 'Unshielded Plaintext Output'}
            </span>
            <span>{knEnabled ? 'Kannada Unicode' : 'Tabular Mono'}</span>
          </div>

          <div
            onClick={() => textareaRef.current?.focus()}
            className="min-h-[116px] border border-neutral-200 dark:border-neutral-800 bg-[#FAFAFA] dark:bg-neutral-950 p-4 font-['VeilMono',ui-monospace,SFMono-Regular,Menlo,monospace] text-[14px] leading-[1.7] tracking-normal text-neutral-900 dark:text-neutral-100 cursor-text select-none"
          >
            {renderedSegments.length === 0 ? (
              <span className="text-neutral-400">Type below to preview live obfuscation...</span>
            ) : (
              renderedSegments.map((seg, idx) => {
                if (!seg.isWord) {
                  return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
                }

                const isActiveWord = seg.wordIdx === activeWordIndex;
                const hasNonAscii = /[^\x00-\x7F]/.test(seg.text);

                if (!effectiveShieldOn || isActiveWord) {
                  return (
                    <span
                      key={idx}
                      className={
                        effectiveShieldOn && isActiveWord
                          ? 'bg-indigo-700/12 dark:bg-indigo-400/20 text-neutral-950 dark:text-white underline decoration-indigo-600/60 decoration-2 underline-offset-4'
                          : ''
                      }
                    >
                      {seg.text}
                    </span>
                  );
                }

                if (style === 'blur' || (style === 'scramble' && hasNonAscii)) {
                  return (
                    <span
                      key={idx}
                      className="text-transparent [text-shadow:0_0_7px_rgba(15,23,42,0.72)] dark:[text-shadow:0_0_7px_rgba(226,232,240,0.72)]"
                    >
                      {seg.text}
                    </span>
                  );
                }

                if (style === 'mask') {
                  return (
                    <span key={idx} className="text-neutral-500 dark:text-neutral-400 tracking-tight">
                      {'•'.repeat(Math.max(2, Array.from(seg.text).length))}
                    </span>
                  );
                }

                // Scramble mode for ASCII words
                const scrambled = Array.from(seg.text)
                  .map((c, ci) => scrambleChar(c, ci, seg.wordIdx))
                  .join('');

                return (
                  <span key={idx} className="text-neutral-600 dark:text-neutral-400">
                    {scrambled}
                  </span>
                );
              })
            )}
          </div>
        </div>

        {/* Plaintext / Kanglish Input Surface */}
        <div>
          <label
            htmlFor="hero-privacy-demo-input"
            className="mb-1.5 flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.08em] text-neutral-500 dark:text-neutral-400"
          >
            <span>
              {knEnabled
                ? 'Type Kanglish here (e.g. namaskara bengaluru)'
                : 'Interactive Draft Input (Move cursor to move Focus Window)'}
            </span>
            <span className="tabular-nums">{text.length} chars</span>
          </label>
          <textarea
            ref={textareaRef}
            id="hero-privacy-demo-input"
            rows={3}
            value={text}
            spellCheck={!shieldOn}
            onChange={(e) => {
              setText(e.target.value);
              syncSelection(e.currentTarget);
            }}
            onClick={(e) => syncSelection(e.currentTarget)}
            onKeyUp={(e) => syncSelection(e.currentTarget)}
            onSelect={(e) => syncSelection(e.currentTarget)}
            placeholder="Type sensitive notes here to test Caret Focus Reveal..."
            className="w-full resize-none border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3.5 py-2.5 text-sm leading-relaxed text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-indigo-700 focus:outline-none"
          />
        </div>
      </div>

      {/* Footer Hand-Off Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 px-3.5 py-2.5 text-xs">
        <span className="text-neutral-600 dark:text-neutral-400">
          Canonical text stays unmutated in editor state; Shield renders strictly in the view layer.
        </span>
        <button
          type="button"
          onClick={handleOpenDraftInEditor}
          className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Open Draft in Full Editor</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
