import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Scale,
} from 'lucide-react';
import {
  AgendaActionItem,
  AgendaItem,
  CraftedAgenda,
} from '../types/agenda';
import {
  computeTimelineSlots,
  exportAgendaToMarkdown,
  fitUnlockedItemsToBudget,
  formatMinutesToClock,
  parseTimeToMinutes,
  rescalePacingSteps,
} from '../utils/timing';
import { WorkspaceView } from './TopBar';
import { AgendaSectionCard } from './AgendaSectionCard';
import { ActionItemsTable } from './ActionItemsTable';
import { StakeholdersMatrix } from './StakeholdersMatrix';
import { FacilitationRunner } from './FacilitationRunner';

interface AgendaWorkspaceProps {
  agenda: CraftedAgenda;
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  onUpdateAgenda: (next: CraftedAgenda) => void;
}

const TIMELINE_SEGMENT_PALETTE = [
  'bg-blue-600',
  'bg-slate-800',
  'bg-blue-500',
  'bg-slate-600',
  'bg-blue-400',
  'bg-slate-500',
];

export function AgendaWorkspace({
  agenda,
  activeView,
  onChangeView,
  onUpdateAgenda,
}: AgendaWorkspaceProps) {
  const [isRebalancing, setIsRebalancing] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [copiedSuccess, setCopiedSuccess] = useState(false);
  const [showAddSection, setShowAddSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newSectionMinutes, setNewSectionMinutes] = useState(10);
  const [newSectionSummary, setNewSectionSummary] = useState('');

  const allocatedMinutes = useMemo(
    () =>
      agenda.items.reduce(
        (sum, it) => sum + Math.max(1, Math.round(it.estimatedMinutes)),
        0
      ),
    [agenda.items]
  );

  const variance = allocatedMinutes - agenda.totalMeetingMinutes;
  const slots = useMemo(
    () =>
      computeTimelineSlots(
        agenda.items,
        agenda.startTime,
        agenda.totalMeetingMinutes
      ),
    [agenda.items, agenda.startTime, agenda.totalMeetingMinutes]
  );

  const meetingEndClock = useMemo(() => {
    const startMins = parseTimeToMinutes(agenda.startTime);
    return formatMinutesToClock(startMins + allocatedMinutes);
  }, [agenda.startTime, allocatedMinutes]);

  const meetingStartClock = useMemo(
    () => formatMinutesToClock(parseTimeToMinutes(agenda.startTime)),
    [agenda.startTime]
  );

  const totalActionCount = useMemo(
    () => agenda.items.reduce((sum, it) => sum + it.actionItems.length, 0),
    [agenda.items]
  );

  function handleUpdateTotalBudget(mins: number) {
    setWorkspaceError(null);
    const clamped = Math.max(5, Math.min(480, Math.round(mins || 30)));
    onUpdateAgenda({
      ...agenda,
      totalMeetingMinutes: clamped,
    });
  }

  function handleFitUnlocked() {
    setWorkspaceError(null);
    const fitted = fitUnlockedItemsToBudget(
      agenda.items,
      agenda.totalMeetingMinutes
    );
    if (fitted.error) {
      setWorkspaceError(fitted.error);
      return;
    }
    onUpdateAgenda({
      ...agenda,
      items: fitted.items,
    });
  }

  async function handleAiRebalance() {
    setWorkspaceError(null);
    setIsRebalancing(true);
    try {
      const res = await fetch('/api/rebalance-agenda', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agenda,
          totalMeetingMinutes: agenda.totalMeetingMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not rebalance agenda.');
      }
      onUpdateAgenda(data as CraftedAgenda);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Failed to rebalance agenda.'
      );
    } finally {
      setIsRebalancing(false);
    }
  }

  function handleUpdateDuration(itemId: string, minutes: number) {
    setWorkspaceError(null);
    const clamped = Math.max(1, Math.min(240, Math.round(minutes || 1)));
    onUpdateAgenda({
      ...agenda,
      items: agenda.items.map((it) =>
        it.id === itemId
          ? {
              ...it,
              estimatedMinutes: clamped,
              pacingSteps: rescalePacingSteps(it.pacingSteps, clamped),
            }
          : it
      ),
    });
  }

  function handleToggleLock(itemId: string) {
    onUpdateAgenda({
      ...agenda,
      items: agenda.items.map((it) =>
        it.id === itemId ? { ...it, isLocked: !it.isLocked } : it
      ),
    });
  }

  function handleUpdateTitleAndSummary(
    itemId: string,
    title: string,
    summary: string
  ) {
    onUpdateAgenda({
      ...agenda,
      items: agenda.items.map((it) =>
        it.id === itemId ? { ...it, title, summary } : it
      ),
    });
  }

  function handleMoveSection(itemId: string, direction: 'up' | 'down') {
    const idx = agenda.items.findIndex((it) => it.id === itemId);
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= agenda.items.length) return;
    const next = [...agenda.items];
    const [removed] = next.splice(idx, 1);
    next.splice(targetIdx, 0, removed);
    onUpdateAgenda({ ...agenda, items: next });
  }

  function handleRemoveSection(itemId: string) {
    onUpdateAgenda({
      ...agenda,
      items: agenda.items.filter((it) => it.id !== itemId),
    });
  }

  function handleToggleAction(itemId: string, actionId: string) {
    onUpdateAgenda({
      ...agenda,
      items: agenda.items.map((it) =>
        it.id === itemId
          ? {
              ...it,
              actionItems: it.actionItems.map((act) =>
                act.id === actionId
                  ? { ...act, completed: !act.completed }
                  : act
              ),
            }
          : it
      ),
    });
  }

  function handleAddAction(
    itemId: string,
    action: Omit<AgendaActionItem, 'id' | 'completed'>
  ) {
    const newAction: AgendaActionItem = {
      ...action,
      id: `act-${Date.now()}`,
      completed: false,
    };
    onUpdateAgenda({
      ...agenda,
      items: agenda.items.map((it) =>
        it.id === itemId
          ? { ...it, actionItems: [...it.actionItems, newAction] }
          : it
      ),
    });
  }

  function handleRemoveAction(itemId: string, actionId: string) {
    onUpdateAgenda({
      ...agenda,
      items: agenda.items.map((it) =>
        it.id === itemId
          ? {
              ...it,
              actionItems: it.actionItems.filter((act) => act.id !== actionId),
            }
          : it
      ),
    });
  }

  function handleAddCustomSection() {
    if (!newSectionTitle.trim()) return;
    const mins = Math.max(1, Math.round(newSectionMinutes || 10));
    const newItem: AgendaItem = {
      id: `item-custom-${Date.now()}`,
      title: newSectionTitle.trim(),
      category: 'Discussion',
      estimatedMinutes: mins,
      isLocked: false,
      summary:
        newSectionSummary.trim() ||
        'Open discussion block added during agenda refinement.',
      pacingSteps: rescalePacingSteps(
        [
          {
            phase: 'Framing',
            minutes: Math.max(1, Math.round(mins * 0.25)),
            guidance: 'State the goal and constraints for this topic.',
          },
          {
            phase: 'Discussion & Alignment',
            minutes: Math.max(1, Math.round(mins * 0.5)),
            guidance: 'Facilitate open input from key stakeholders.',
          },
          {
            phase: 'Next Steps',
            minutes: Math.max(1, Math.round(mins * 0.25)),
            guidance: 'Confirm owners and deadlines before closing.',
          },
        ],
        mins
      ),
      stakeholders: [],
      actionItems: [],
      keyQuestions: [],
    };
    onUpdateAgenda({
      ...agenda,
      items: [...agenda.items, newItem],
    });
    setNewSectionTitle('');
    setNewSectionMinutes(10);
    setNewSectionSummary('');
    setShowAddSection(false);
  }

  async function handleCopyMarkdown() {
    const md = exportAgendaToMarkdown(agenda);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedSuccess(true);
      window.setTimeout(() => setCopiedSuccess(false), 2000);
    } catch {
      setWorkspaceError('Clipboard write was blocked by browser permissions.');
    }
  }

  function handleDownloadMarkdown() {
    const md = exportAgendaToMarkdown(agenda);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = agenda.meetingTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.href = url;
    a.download = `${safeName || 'meeting-agenda'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function jumpToSection(itemId: string) {
    if (activeView !== 'agenda') {
      onChangeView('agenda');
      window.setTimeout(() => {
        document
          .getElementById(`section-${itemId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      document
        .getElementById(`section-${itemId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Left Timing & Budget Sidebar (280px on Desktop) */}
        <aside className="w-full lg:w-[290px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 space-y-6 lg:sticky lg:top-24 no-print">
          {/* Source & Meeting Budget Inputs */}
          <div>
            <div className="text-xs text-slate-500 truncate">
              Source: <span className="font-medium text-slate-800">{agenda.sourceFileName}</span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sidebar-total-mins"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Total budget
                </label>
                <div className="relative">
                  <input
                    id="sidebar-total-mins"
                    type="number"
                    min={5}
                    max={480}
                    value={agenda.totalMeetingMinutes}
                    onChange={(e) =>
                      handleUpdateTotalBudget(Number(e.target.value))
                    }
                    className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    m
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="sidebar-start-time"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Start time
                </label>
                <input
                  id="sidebar-start-time"
                  type="time"
                  value={agenda.startTime}
                  onChange={(e) =>
                    onUpdateAgenda({ ...agenda, startTime: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                />
              </div>
            </div>

            <div className="mt-2.5 flex items-center gap-1">
              {[30, 45, 60, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleUpdateTotalBudget(m)}
                  className={`flex-1 py-1 text-xs font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                    agenda.totalMeetingMinutes === m
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          {/* Budget Reconciliation Box */}
          <div className="pt-5 border-t border-slate-100 space-y-3">
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-slate-500">Allocated time</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {allocatedMinutes} / {agenda.totalMeetingMinutes} min
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              {variance === 0 ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                  <span className="font-medium text-green-700">
                    Balanced · Ends {meetingEndClock}
                  </span>
                </>
              ) : variance > 0 ? (
                <>
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span className="font-medium text-red-700 tabular-nums">
                    Over budget by {variance} min
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="font-medium text-amber-700 tabular-nums">
                    {Math.abs(variance)} min unallocated
                  </span>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 pt-1">
              <button
                type="button"
                onClick={handleFitUnlocked}
                disabled={variance === 0 || isRebalancing}
                className="w-full py-2 px-3 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-45 rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Fit Unlocked to Budget</span>
              </button>

              <button
                type="button"
                onClick={() => void handleAiRebalance()}
                disabled={isRebalancing}
                className="w-full py-2 px-3 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-50 rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {isRebalancing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Re-timing sections...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>AI Rebalance & Re-pace</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Section Quick Index */}
          <div className="pt-5 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-500 mb-2.5">
              Sections ({agenda.items.length})
            </div>
            <ul className="space-y-1">
              {agenda.items.map((item, idx) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => jumpToSection(item.id)}
                    className="w-full px-2 py-1.5 rounded-md text-left text-xs hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate text-slate-700">
                      <span className="font-mono text-slate-400 mr-1.5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {item.title}
                    </span>
                    <span className="flex items-center gap-1 font-mono tabular-nums text-slate-500 shrink-0">
                      {item.isLocked && (
                        <Lock className="w-3 h-3 text-blue-600" />
                      )}
                      {item.estimatedMinutes}m
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Export Actions */}
          <div className="pt-5 border-t border-slate-100 space-y-2">
            <div className="text-xs font-semibold text-slate-500 mb-2">
              Export Agenda
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopyMarkdown()}
                className="py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {copiedSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-green-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy MD</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save .md</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="w-full py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 space-y-6">
          {workspaceError && (
            <div
              role="alert"
              className="flex items-start gap-3 p-4 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm no-print"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{workspaceError}</span>
            </div>
          )}

          {/* Meeting Overview Header */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums mb-2">
              <span className="font-medium text-slate-700">{agenda.meetingGoal}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {meetingStartClock} – {meetingEndClock} ({allocatedMinutes} min)
              </span>
              <span aria-hidden="true">·</span>
              <span>{agenda.stakeholderDirectory.length} stakeholders</span>
              <span aria-hidden="true">·</span>
              <span>{totalActionCount} action items</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              {agenda.meetingTitle}
            </h1>
            <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-3xl">
              {agenda.executiveSummary}
            </p>

            {/* Proportional Time Distribution Strip */}
            {agenda.items.length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2 tabular-nums">
                  <span>Proportional Time Allocation</span>
                  <span className="font-mono">
                    {meetingStartClock} → {meetingEndClock}
                  </span>
                </div>
                <div className="h-3 w-full rounded-md overflow-hidden flex gap-0.5 bg-slate-100">
                  {agenda.items.map((item, idx) => {
                    const slot = slots[idx];
                    const widthPct = slot ? slot.sharePercent : 0;
                    const colorClass =
                      TIMELINE_SEGMENT_PALETTE[idx % TIMELINE_SEGMENT_PALETTE.length];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => jumpToSection(item.id)}
                        title={`${String(idx + 1).padStart(2, '0')}. ${item.title} (${item.estimatedMinutes} min · ${slot?.startClock}–${slot?.endClock})`}
                        style={{ width: `${Math.max(2, widthPct)}%` }}
                        className={`${colorClass} h-full hover:opacity-85 transition-opacity cursor-pointer`}
                      />
                    );
                  })}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600 tabular-nums">
                  {agenda.items.map((item, idx) => {
                    const slot = slots[idx];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => jumpToSection(item.id)}
                        className="hover:text-slate-900 transition-colors text-left cursor-pointer"
                      >
                        <span className="font-mono text-slate-400 mr-1">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span className="font-medium text-slate-800">
                          {item.title}
                        </span>
                        <span className="text-slate-400 mx-1" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-slate-600">
                          {item.estimatedMinutes}m ({slot?.startClock})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Active View Canvas */}
          {activeView === 'agenda' && (
            <div className="space-y-5">
              {agenda.items.map((item, idx) => (
                <AgendaSectionCard
                  key={item.id}
                  index={idx}
                  totalCount={agenda.items.length}
                  item={item}
                  slot={slots[idx]}
                  onUpdateDuration={handleUpdateDuration}
                  onToggleLock={handleToggleLock}
                  onUpdateTitleAndSummary={handleUpdateTitleAndSummary}
                  onMove={handleMoveSection}
                  onRemove={handleRemoveSection}
                  onToggleAction={handleToggleAction}
                  onAddAction={handleAddAction}
                  onRemoveAction={handleRemoveAction}
                />
              ))}

              {/* Add Custom Agenda Section */}
              <div className="no-print">
                {showAddSection ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Add Custom Agenda Section
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <input
                        type="text"
                        value={newSectionTitle}
                        onChange={(e) => setNewSectionTitle(e.target.value)}
                        placeholder="Section title (e.g., Open Q&A and Risk Check)"
                        className="sm:col-span-9 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                      />
                      <div className="sm:col-span-3 relative">
                        <input
                          type="number"
                          min={1}
                          max={240}
                          value={newSectionMinutes}
                          onChange={(e) =>
                            setNewSectionMinutes(
                              Math.max(1, Number(e.target.value) || 5)
                            )
                          }
                          className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                          min
                        </span>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={newSectionSummary}
                      onChange={(e) => setNewSectionSummary(e.target.value)}
                      placeholder="Brief topic summary or facilitation note..."
                      className="w-full p-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddSection(false)}
                        className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleAddCustomSection}
                        disabled={!newSectionTitle.trim()}
                        className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-lg cursor-pointer"
                      >
                        Append Section
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddSection(true)}
                    className="w-full py-3.5 px-4 border border-dashed border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-700 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Agenda Section</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {activeView === 'actions' && (
            <ActionItemsTable
              items={agenda.items}
              onToggleAction={handleToggleAction}
            />
          )}

          {activeView === 'stakeholders' && (
            <StakeholdersMatrix
              directory={agenda.stakeholderDirectory}
              items={agenda.items}
            />
          )}

          {activeView === 'facilitation' && (
            <FacilitationRunner
              items={agenda.items}
              slots={slots}
              onToggleAction={handleToggleAction}
            />
          )}
        </main>
      </div>
    </div>
  );
}
