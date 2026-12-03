import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Clock,
  FileText,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CraftedAgenda,
  ItemDurationConstraint,
  ParsedDocument,
} from '../types/agenda';
import { SAMPLE_MARKDOWN_BRIEF } from '../data/sampleDocument';

interface DocumentIntakeProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onAgendaCrafted: (agenda: CraftedAgenda) => void;
}

const DURATION_PRESETS = [30, 45, 60, 90];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file from disk.'));
    reader.readAsDataURL(file);
  });
}

export function DocumentIntake({
  fileInputRef,
  onAgendaCrafted,
}: DocumentIntakeProps) {
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isCrafting, setIsCrafting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [parsedDoc, setParsedDoc] = useState<ParsedDocument | null>(null);
  const [pastedTitle, setPastedTitle] = useState('Project Notes.md');
  const [pastedText, setPastedText] = useState('');

  const [totalMinutes, setTotalMinutes] = useState<number>(60);
  const [startTime, setStartTime] = useState<string>('10:00');
  const [meetingFocus, setMeetingFocus] = useState<string>('');
  const [includeWrapUp, setIncludeWrapUp] = useState<boolean>(true);

  const [constraints, setConstraints] = useState<ItemDurationConstraint[]>([]);
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicMinutes, setNewTopicMinutes] = useState<number>(15);

  const topicInputRef = useRef<HTMLInputElement | null>(null);

  async function processUploadedFile(file: File) {
    setErrorMsg(null);
    setIsParsing(true);
    try {
      const lower = file.name.toLowerCase();
      let payload: { fileName: string; contentBase64?: string; textContent?: string };

      if (lower.endsWith('.docx')) {
        const contentBase64 = await readFileAsBase64(file);
        payload = { fileName: file.name, contentBase64 };
      } else if (
        lower.endsWith('.md') ||
        lower.endsWith('.markdown') ||
        lower.endsWith('.txt')
      ) {
        const textContent = await file.text();
        payload = { fileName: file.name, textContent };
      } else {
        throw new Error(
          'Unsupported file format. Upload a Word (.docx), Markdown (.md), or Text (.txt) document.'
        );
      }

      const res = await fetch('/api/parse-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not parse uploaded document.');
      }

      setParsedDoc(data as ParsedDocument);
      setInputMode('upload');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse document.');
    } finally {
      setIsParsing(false);
    }
  }

  async function handleLoadSample() {
    setErrorMsg(null);
    setIsParsing(true);
    try {
      const res = await fetch('/api/parse-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: 'Q4_Checkout_Cutover_Brief.md',
          textContent: SAMPLE_MARKDOWN_BRIEF,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load sample document.');
      }
      setParsedDoc(data as ParsedDocument);
      setInputMode('upload');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load sample.');
    } finally {
      setIsParsing(false);
    }
  }

  function handleAddConstraint(topicToAdd?: string, minsOverride?: number) {
    const cleanTopic = (topicToAdd ?? newTopicName).trim();
    const mins = Math.max(1, Math.round(minsOverride ?? newTopicMinutes));
    if (!cleanTopic) return;

    setConstraints((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.topic.toLowerCase() === cleanTopic.toLowerCase()
      );
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = { topic: cleanTopic, minutes: mins };
        return updated;
      }
      return [...prev, { topic: cleanTopic, minutes: mins }];
    });

    if (!topicToAdd) {
      setNewTopicName('');
      setNewTopicMinutes(15);
      topicInputRef.current?.focus();
    }
  }

  function handleUpdateConstraintMinutes(idx: number, value: number) {
    const mins = Math.max(1, Math.min(240, Math.round(value || 1)));
    setConstraints((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, minutes: mins } : c))
    );
  }

  function handleRemoveConstraint(idx: number) {
    setConstraints((prev) => prev.filter((_, i) => i !== idx));
  }

  const activeText =
    inputMode === 'paste' ? pastedText.trim() : parsedDoc?.extractedText.trim() || '';
  const activeFileName =
    inputMode === 'paste'
      ? pastedTitle.trim() || 'Pasted Notes.md'
      : parsedDoc?.fileName || 'Document';

  const pinnedSum = constraints.reduce((sum, c) => sum + c.minutes, 0);
  const remainingMinutes = totalMinutes - pinnedSum;
  const isOverPinned = remainingMinutes < 0;

  async function handleCraftAgenda() {
    setErrorMsg(null);

    if (!activeText || activeText.length < 20) {
      setErrorMsg(
        'Please upload a .docx or .md document (or paste at least a short brief) before crafting an agenda.'
      );
      return;
    }

    if (isOverPinned) {
      setErrorMsg(
        `Your pinned item durations (${pinnedSum} min) exceed the total meeting time (${totalMinutes} min). Increase total meeting time or adjust pinned durations.`
      );
      return;
    }

    setIsCrafting(true);
    try {
      const res = await fetch('/api/craft-agenda', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentText: activeText,
          fileName: activeFileName,
          totalMeetingMinutes: totalMinutes,
          startTime,
          itemConstraints: constraints,
          meetingFocus,
          includeWrapUp,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to craft meeting agenda.');
      }

      onAgendaCrafted(data as CraftedAgenda);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to craft agenda from document.'
      );
    } finally {
      setIsCrafting(false);
    }
  }

  return (
    <div id="top" className="max-w-[1440px] mx-auto px-6 py-10">
      {/* Editorial Hero Header */}
      <div className="max-w-3xl mb-10">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
          Turn any document into a timed, accountable meeting agenda
        </h1>
        <p className="mt-3 text-base text-slate-600 leading-relaxed max-w-2xl">
          Upload a Word (<span className="font-mono text-sm text-slate-800">.docx</span>) or Markdown (<span className="font-mono text-sm text-slate-800">.md</span>) brief, set your total meeting time and any item-specific estimates, and generate structured topic summaries, stakeholders, action items, and section-by-section pacing plans.
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-8 flex items-start gap-3 p-4 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Two-Column Intake Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Document Upload & Extracted Preview */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                01. Source Document
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Supports .docx, .md, .markdown, and .txt files
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setInputMode('upload')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  inputMode === 'upload'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upload File
              </button>
              <button
                type="button"
                onClick={() => setInputMode('paste')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  inputMode === 'paste'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Paste Markdown
              </button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.md,.markdown,.txt"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void processUploadedFile(file);
                e.target.value = '';
              }
            }}
          />

          {inputMode === 'upload' ? (
            <div className="mt-6 space-y-6">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void processUploadedFile(file);
                }}
                className={`border border-dashed rounded-xl p-8 text-center transition-colors ${
                  isDragging
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
                }`}
              >
                <div className="mx-auto w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center mb-3">
                  {isParsing ? (
                    <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                  ) : (
                    <Upload className="w-5 h-5 text-slate-700" />
                  )}
                </div>

                <p className="text-sm font-medium text-slate-900">
                  {isParsing
                    ? 'Extracting document structure...'
                    : 'Drop your .docx or .md document here'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Headings, bullet lists, tables, and stakeholder notes are preserved automatically.
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={isParsing}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    Choose Document
                  </button>
                  <button
                    type="button"
                    disabled={isParsing}
                    onClick={() => void handleLoadSample()}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    Load Sample Brief
                  </button>
                </div>
              </div>

              {parsedDoc ? (
                <div className="pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="truncate max-w-xs">{parsedDoc.fileName}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span>{parsedDoc.fileType.toUpperCase()}</span>
                      <span aria-hidden="true">·</span>
                      <span>{parsedDoc.wordCount.toLocaleString()} words</span>
                      <span aria-hidden="true">·</span>
                      <span>{parsedDoc.detectedSections.length} detected sections</span>
                    </div>
                  </div>

                  {parsedDoc.detectedSections.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs font-medium text-slate-700 mb-2">
                        Detected sections (click any to pin an estimated duration):
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {parsedDoc.detectedSections.map((section) => {
                          const isPinned = constraints.some(
                            (c) => c.topic.toLowerCase() === section.toLowerCase()
                          );
                          return (
                            <button
                              key={section}
                              type="button"
                              onClick={() => handleAddConstraint(section, 10)}
                              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors text-left cursor-pointer ${
                                isPinned
                                  ? 'bg-blue-50 border-blue-300 text-blue-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {isPinned ? 'Pinned: ' : '+ '}
                              {section}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="mt-4">
                    <p className="text-xs font-medium text-slate-700 mb-2">
                      Extracted text preview
                    </p>
                    <pre className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 font-mono whitespace-pre-wrap max-h-64 overflow-y-auto leading-relaxed">
                      {parsedDoc.extractedText}
                    </pre>
                  </div>
                </div>
              ) : (
                <div className="py-4 text-xs text-slate-500 flex items-center justify-between border-t border-slate-100">
                  <span>No document uploaded yet.</span>
                  <span>Parsed entirely on demand · Never stored permanently</span>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="pasted-title"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Document title
                </label>
                <input
                  id="pasted-title"
                  type="text"
                  value={pastedTitle}
                  onChange={(e) => setPastedTitle(e.target.value)}
                  placeholder="e.g., Q4 Architecture RFC.md"
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="pasted-content"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Markdown or meeting source notes
                </label>
                <textarea
                  id="pasted-content"
                  rows={12}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste your Markdown brief, project doc, or meeting notes here..."
                  className="w-full p-3.5 text-sm text-slate-900 font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white leading-relaxed"
                />
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Timing Budget & Specific Item Estimates */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="pb-5 border-b border-slate-200">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              02. Meeting Time & Item Estimates
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Set your total budget and optionally pin durations for specific topics
            </p>
          </div>

          {/* Total Meeting Time + Start Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="total-minutes"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Total meeting time (minutes)
              </label>
              <div className="relative">
                <input
                  id="total-minutes"
                  type="number"
                  min={5}
                  max={480}
                  value={totalMinutes}
                  onChange={(e) =>
                    setTotalMinutes(
                      Math.max(5, Math.min(480, Number(e.target.value) || 30))
                    )
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">
                  min
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="start-time"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Start time
              </label>
              <input
                id="start-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Quick Duration Presets */}
          <div className="flex items-center gap-1.5">
            {DURATION_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTotalMinutes(preset)}
                className={`flex-1 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md border transition-colors cursor-pointer ${
                  totalMinutes === preset
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {preset}m
              </button>
            ))}
          </div>

          {/* Specific Item Duration Estimates */}
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-800">
                Specific item duration estimates
              </span>
              <span
                className={`text-xs font-mono tabular-nums ${
                  isOverPinned ? 'text-red-600 font-semibold' : 'text-slate-500'
                }`}
              >
                {pinnedSum} / {totalMinutes} min pinned
              </span>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Pin exact minutes for priority items. Remaining unpinned time is automatically allocated across the rest of the agenda.
            </p>

            {/* Add custom topic constraint */}
            <div className="flex items-center gap-2">
              <input
                ref={topicInputRef}
                type="text"
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddConstraint();
                  }
                }}
                placeholder="Topic name (e.g. Budget Review)"
                className="flex-1 min-w-0 px-3 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <input
                type="number"
                min={1}
                max={240}
                value={newTopicMinutes}
                onChange={(e) =>
                  setNewTopicMinutes(Math.max(1, Number(e.target.value) || 5))
                }
                aria-label="Estimated minutes for item"
                className="w-16 px-2.5 py-2 text-xs font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => handleAddConstraint()}
                disabled={!newTopicName.trim()}
                aria-label="Add item duration constraint"
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>

            {constraints.length > 0 && (
              <ul className="mt-3 divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {constraints.map((c, idx) => (
                  <li
                    key={`${c.topic}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-800 truncate">
                      {c.topic}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min={1}
                        max={240}
                        value={c.minutes}
                        onChange={(e) =>
                          handleUpdateConstraintMinutes(idx, Number(e.target.value))
                        }
                        aria-label={`Minutes for ${c.topic}`}
                        className="w-14 px-2 py-1 text-right font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded"
                      />
                      <span className="text-slate-500">min</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveConstraint(idx)}
                        aria-label={`Remove ${c.topic}`}
                        className="p-1 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Pre-flight budget progress bar */}
            <div className="mt-3">
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    isOverPinned ? 'bg-red-600' : 'bg-blue-600'
                  }`}
                  style={{
                    width: `${Math.min(100, (pinnedSum / Math.max(1, totalMinutes)) * 100)}%`,
                  }}
                />
              </div>
              <p
                className={`mt-1.5 text-xs tabular-nums ${
                  isOverPinned ? 'text-red-600 font-medium' : 'text-slate-500'
                }`}
              >
                {isOverPinned
                  ? `Over budget by ${Math.abs(remainingMinutes)} min — adjust pinned items or increase total time.`
                  : `${remainingMinutes} min remaining for auto-timed agenda sections`}
              </p>
            </div>
          </div>

          {/* Optional Focus & Wrap-Up Toggle */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div>
              <label
                htmlFor="meeting-focus"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Meeting objective or facilitation note (optional)
              </label>
              <input
                id="meeting-focus"
                type="text"
                value={meetingFocus}
                onChange={(e) => setMeetingFocus(e.target.value)}
                placeholder="e.g., Resolve PCI audit trade-off and lock launch owners"
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeWrapUp}
                onChange={(e) => setIncludeWrapUp(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>Reserve closing block for wrap-up & action item sign-off</span>
            </label>
          </div>

          {/* Primary Craft CTA */}
          <button
            type="button"
            disabled={isCrafting || isParsing}
            onClick={() => void handleCraftAgenda()}
            className="w-full py-3 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            {isCrafting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Crafting timed agenda...</span>
              </>
            ) : (
              <>
                <Clock className="w-4 h-4" />
                <span>Craft Meeting Agenda</span>
              </>
            )}
          </button>
        </section>
      </div>
    </div>
  );
}
