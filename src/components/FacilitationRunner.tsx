import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { AgendaItem } from '../types/agenda';
import { TimelineSlot } from '../utils/timing';

interface FacilitationRunnerProps {
  items: AgendaItem[];
  slots: TimelineSlot[];
  onToggleAction: (itemId: string, actionId: string) => void;
}

function formatSecondsMMSS(totalSec: number): string {
  const abs = Math.abs(Math.round(totalSec));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const sign = totalSec < 0 ? '-' : '';
  return `${sign}${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FacilitationRunner({
  items,
  slots,
  onToggleAction,
}: FacilitationRunnerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const safeIndex = Math.min(activeIndex, Math.max(0, items.length - 1));
  const currentItem = items[safeIndex];
  const currentSlot = slots[safeIndex];

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  function selectSection(idx: number) {
    setActiveIndex(idx);
    setElapsedSeconds(0);
    setIsRunning(false);
  }

  if (!currentItem) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
        Add at least one agenda section to run live facilitation timing.
      </div>
    );
  }

  const allocatedSeconds = currentItem.estimatedMinutes * 60;
  const remainingSeconds = allocatedSeconds - elapsedSeconds;
  const isOvertime = remainingSeconds < 0;
  const elapsedMinutesFloat = elapsedSeconds / 60;

  let cursor = 0;
  const pacingWindows = currentItem.pacingSteps.map((step) => {
    const start = cursor;
    const end = cursor + step.minutes;
    cursor = end;
    const isActivePhase =
      elapsedMinutesFloat >= start && elapsedMinutesFloat < end;
    const isCompletedPhase = elapsedMinutesFloat >= end;
    return { ...step, start, end, isActivePhase, isCompletedPhase };
  });

  return (
    <div className="space-y-6">
      {/* Top Countdown & Control Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
          <div>
            <div className="text-xs font-mono tabular-nums text-slate-500 mb-1">
              Section {String(safeIndex + 1).padStart(2, '0')} of{' '}
              {String(items.length).padStart(2, '0')}
              {currentSlot ? ` · ${currentSlot.startClock} – ${currentSlot.endClock}` : ''}
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {currentItem.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="text-right">
              <div
                className={`font-mono text-3xl sm:text-4xl font-semibold tabular-nums ${
                  isOvertime ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {formatSecondsMMSS(remainingSeconds)}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {isOvertime
                  ? 'Over allocated section time'
                  : `of ${currentItem.estimatedMinutes} min allocated`}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsRunning((r) => !r)}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isRunning ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Start Timer</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsRunning(false);
                  setElapsedSeconds(0);
                }}
                aria-label="Reset section timer"
                className="p-2 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => selectSection(safeIndex - 1)}
                aria-label="Previous section"
                className="p-2 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-30 rounded-lg transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={safeIndex >= items.length - 1}
                onClick={() => selectSection(safeIndex + 1)}
                aria-label="Next section"
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-30 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Active Pacing Tracker */}
        <div className="pt-6">
          <h3 className="text-xs font-semibold text-slate-500 mb-3">
            Live Section Pacing Cue
          </h3>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {pacingWindows.map((step, idx) => (
              <div
                key={`${currentItem.id}-live-pace-${idx}`}
                className={`px-4 py-3 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-baseline text-xs transition-colors ${
                  step.isActivePhase
                    ? 'bg-blue-50/70'
                    : step.isCompletedPhase
                      ? 'bg-slate-50/60 text-slate-400'
                      : 'bg-white'
                }`}
              >
                <div className="md:col-span-2 font-mono tabular-nums font-medium">
                  {step.start}–{step.end} min
                </div>
                <div className="md:col-span-3 font-semibold text-slate-900">
                  {step.phase}
                  {step.isActivePhase ? ' (Active)' : ''}
                </div>
                <div className="md:col-span-7 leading-relaxed">{step.guidance}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Summary, Questions, and Live Action Check-off */}
        <div className="pt-6 mt-6 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-1.5">
                Section Summary
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {currentItem.summary}
              </p>
            </div>

            {currentItem.keyQuestions.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-1.5">
                  Questions to Resolve
                </h3>
                <ul className="list-disc list-inside space-y-1 text-xs text-slate-700 leading-relaxed">
                  {currentItem.keyQuestions.map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-2">
              Action Items Check-off
            </h3>
            {currentItem.actionItems.length > 0 ? (
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {currentItem.actionItems.map((act) => (
                  <li key={act.id} className="px-3.5 py-2.5 text-xs">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={act.completed}
                        onChange={() => onToggleAction(currentItem.id, act.id)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <div>
                        <div
                          className={
                            act.completed
                              ? 'line-through text-slate-400'
                              : 'text-slate-900 font-medium'
                          }
                        >
                          {act.task}
                        </div>
                        <div className="text-slate-500 mt-0.5 tabular-nums">
                          {act.owner} · Due {act.dueBy}
                        </div>
                      </div>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">
                No action items attached to this section.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
