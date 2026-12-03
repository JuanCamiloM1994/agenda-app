import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import { ActionPriority, AgendaActionItem, AgendaItem } from '../types/agenda';
import { TimelineSlot } from '../utils/timing';

interface AgendaSectionCardProps {
  index: number;
  totalCount: number;
  item: AgendaItem;
  slot?: TimelineSlot;
  onUpdateDuration: (itemId: string, minutes: number) => void;
  onToggleLock: (itemId: string) => void;
  onUpdateTitleAndSummary: (itemId: string, title: string, summary: string) => void;
  onMove: (itemId: string, direction: 'up' | 'down') => void;
  onRemove: (itemId: string) => void;
  onToggleAction: (itemId: string, actionId: string) => void;
  onAddAction: (itemId: string, action: Omit<AgendaActionItem, 'id' | 'completed'>) => void;
  onRemoveAction: (itemId: string, actionId: string) => void;
}

export function AgendaSectionCard({
  index,
  totalCount,
  item,
  slot,
  onUpdateDuration,
  onToggleLock,
  onUpdateTitleAndSummary,
  onMove,
  onRemove,
  onToggleAction,
  onAddAction,
  onRemoveAction,
}: AgendaSectionCardProps) {
  const [isEditingText, setIsEditingText] = useState(false);
  const [draftTitle, setDraftTitle] = useState(item.title);
  const [draftSummary, setDraftSummary] = useState(item.summary);

  const [showAddAction, setShowAddAction] = useState(false);
  const [newTask, setNewTask] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [newDue, setNewDue] = useState('This week');
  const [newPriority, setNewPriority] = useState<ActionPriority>('Medium');

  const sectionNumber = String(index + 1).padStart(2, '0');

  function handleSaveText() {
    onUpdateTitleAndSummary(
      item.id,
      draftTitle.trim() || item.title,
      draftSummary.trim() || item.summary
    );
    setIsEditingText(false);
  }

  function handleCreateAction() {
    if (!newTask.trim()) return;
    onAddAction(item.id, {
      task: newTask.trim(),
      owner: newOwner.trim() || 'Unassigned',
      dueBy: newDue.trim() || 'TBD',
      priority: newPriority,
    });
    setNewTask('');
    setNewOwner('');
    setNewDue('This week');
    setNewPriority('Medium');
    setShowAddAction(false);
  }

  // Compute cumulative minute offsets for pacing breakdown
  let pacingCursor = 0;
  const pacingWithWindows = item.pacingSteps.map((step) => {
    const start = pacingCursor;
    const end = pacingCursor + step.minutes;
    pacingCursor = end;
    return { ...step, start, end };
  });

  return (
    <article
      id={`section-${item.id}`}
      className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 print-break-avoid"
    >
      {/* Section Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums mb-1.5">
            <span className="font-mono font-semibold text-slate-800">
              Section {sectionNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span>{item.category}</span>
            {slot && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-700">
                  {slot.startClock} – {slot.endClock}
                </span>
              </>
            )}
          </div>

          {isEditingText ? (
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="w-full px-3 py-1.5 font-display text-lg font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          ) : (
            <h3 className="font-display text-lg sm:text-xl font-semibold text-slate-900 leading-snug">
              {sectionNumber}. {item.title}
            </h3>
          )}
        </div>

        {/* Timing & Section Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <div className="flex items-center border border-slate-200 rounded-lg bg-slate-50 px-2 py-1">
            <input
              type="number"
              min={1}
              max={240}
              value={item.estimatedMinutes}
              onChange={(e) =>
                onUpdateDuration(item.id, Math.max(1, Number(e.target.value) || 1))
              }
              aria-label={`Duration in minutes for ${item.title}`}
              className="w-12 text-right text-sm font-mono tabular-nums font-semibold text-slate-900 bg-transparent focus:outline-none"
            />
            <span className="ml-1 text-xs text-slate-500">min</span>
          </div>

          <button
            type="button"
            onClick={() => onToggleLock(item.id)}
            title={
              item.isLocked
                ? 'Duration is pinned (click to allow auto-scaling)'
                : 'Duration is flexible (click to pin exact minutes)'
            }
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              item.isLocked
                ? 'bg-blue-50 border-blue-200 text-blue-700'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            {item.isLocked ? (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>Pinned</span>
              </>
            ) : (
              <>
                <Unlock className="w-3.5 h-3.5" />
                <span>Flexible</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (isEditingText) {
                handleSaveText();
              } else {
                setDraftTitle(item.title);
                setDraftSummary(item.summary);
                setIsEditingText(true);
              }
            }}
            title={isEditingText ? 'Save edits' : 'Edit title and summary'}
            className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            {isEditingText ? (
              <Check className="w-3.5 h-3.5 text-green-600" />
            ) : (
              <Pencil className="w-3.5 h-3.5" />
            )}
          </button>

          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onMove(item.id, 'up')}
              aria-label="Move section up"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-30 transition-colors cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={index === totalCount - 1}
              onClick={() => onMove(item.id, 'down')}
              aria-label="Move section down"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-30 border-l border-slate-200 transition-colors cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label={`Delete section ${item.title}`}
            className="p-1.5 text-slate-400 hover:text-red-600 border border-slate-200 rounded-lg hover:border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="py-5 border-b border-slate-100">
        <h4 className="text-xs font-semibold text-slate-500 mb-2">Topic Summary</h4>
        {isEditingText ? (
          <div className="space-y-2">
            <textarea
              rows={3}
              value={draftSummary}
              onChange={(e) => setDraftSummary(e.target.value)}
              className="w-full p-3 text-sm text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditingText(false)}
                className="px-3 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveText}
                className="px-3 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-700 leading-relaxed">{item.summary}</p>
        )}
      </div>

      {/* How to Time This Section (Pacing Breakdown) */}
      <div className="py-5 border-b border-slate-100">
        <div className="flex items-center justify-between gap-4 mb-3">
          <h4 className="text-xs font-semibold text-slate-500">
            How to Time This Section
          </h4>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {item.estimatedMinutes} min total across {pacingWithWindows.length} phases
          </span>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-slate-50/50">
          {pacingWithWindows.map((step, sIdx) => (
            <div
              key={`${item.id}-pace-${sIdx}`}
              className="px-4 py-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-4 items-baseline text-xs"
            >
              <div className="md:col-span-2 font-mono tabular-nums font-medium text-slate-700 whitespace-nowrap">
                {step.start}–{step.end} min ({step.minutes}m)
              </div>
              <div className="md:col-span-3 font-semibold text-slate-900">
                {step.phase}
              </div>
              <div className="md:col-span-7 text-slate-600 leading-relaxed">
                {step.guidance}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Stakeholders & Key Questions Two-Column Split */}
      <div className="py-5 border-b border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h4 className="text-xs font-semibold text-slate-500 mb-2.5">
            Stakeholders
          </h4>
          {item.stakeholders.length > 0 ? (
            <ul className="space-y-2">
              {item.stakeholders.map((s, sIdx) => (
                <li
                  key={`${item.id}-stakeholder-${sIdx}`}
                  className="text-xs text-slate-700 flex items-baseline justify-between gap-3"
                >
                  <span className="truncate">
                    <span className="font-semibold text-slate-900">{s.name}</span>
                    <span className="text-slate-400 mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-600">{s.role}</span>
                  </span>
                  <span className="font-mono text-slate-500 shrink-0">
                    {s.involvement}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400">
              No specific stakeholders listed for this section.
            </p>
          )}
        </div>

        <div>
          <h4 className="text-xs font-semibold text-slate-500 mb-2.5">
            Key Questions to Resolve
          </h4>
          {item.keyQuestions.length > 0 ? (
            <ul className="space-y-1.5 list-disc list-inside text-xs text-slate-700 leading-relaxed">
              {item.keyQuestions.map((q, qIdx) => (
                <li key={`${item.id}-q-${qIdx}`}>{q}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400">No open questions recorded.</p>
          )}
        </div>
      </div>

      {/* Action Items */}
      <div className="pt-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h4 className="text-xs font-semibold text-slate-500">
            Action Items ({item.actionItems.length})
          </h4>
          <button
            type="button"
            onClick={() => setShowAddAction((prev) => !prev)}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer no-print"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Action Item</span>
          </button>
        </div>

        {item.actionItems.length > 0 ? (
          <ul className="divide-y divide-slate-100">
            {item.actionItems.map((action) => (
              <li
                key={action.id}
                className="py-2.5 flex items-start justify-between gap-4 text-xs"
              >
                <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={action.completed}
                    onChange={() => onToggleAction(item.id, action.id)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 shrink-0"
                  />
                  <span
                    className={`leading-relaxed ${
                      action.completed
                        ? 'line-through text-slate-400'
                        : 'text-slate-800'
                    }`}
                  >
                    {action.task}
                  </span>
                </label>

                <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0 tabular-nums">
                  <span className="font-medium text-slate-700">{action.owner}</span>
                  <span aria-hidden="true">·</span>
                  <span>{action.dueBy}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      action.priority === 'High'
                        ? 'text-red-600 font-semibold'
                        : action.priority === 'Medium'
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-500'
                    }
                  >
                    {action.priority}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveAction(item.id, action.id)}
                    aria-label="Remove action item"
                    className="ml-1 text-slate-400 hover:text-red-600 transition-colors cursor-pointer no-print"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-400">
            No action items assigned to this section yet.
          </p>
        )}

        {showAddAction && (
          <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2 no-print">
            <input
              type="text"
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              placeholder="Action item description..."
              className="sm:col-span-5 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              value={newOwner}
              onChange={(e) => setNewOwner(e.target.value)}
              placeholder="Owner"
              className="sm:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              placeholder="Due date"
              className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as ActionPriority)}
              className="sm:col-span-2 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
            <div className="sm:col-span-12 flex justify-end gap-2 mt-1">
              <button
                type="button"
                onClick={() => setShowAddAction(false)}
                className="px-3 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateAction}
                disabled={!newTask.trim()}
                className="px-3 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-md cursor-pointer"
              >
                Save Action
              </button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
