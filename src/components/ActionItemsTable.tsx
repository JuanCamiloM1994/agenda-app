import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ActionPriority, AgendaItem } from '../types/agenda';

interface ActionItemsTableProps {
  items: AgendaItem[];
  onToggleAction: (itemId: string, actionId: string) => void;
}

export function ActionItemsTable({
  items,
  onToggleAction,
}: ActionItemsTableProps) {
  const [query, setQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'All' | ActionPriority>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Open' | 'Done'>('All');

  const allActions = useMemo(() => {
    return items.flatMap((item, idx) =>
      item.actionItems.map((action) => ({
        ...action,
        itemId: item.id,
        topicTitle: item.title,
        sectionNumber: String(idx + 1).padStart(2, '0'),
      }))
    );
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allActions.filter((a) => {
      if (priorityFilter !== 'All' && a.priority !== priorityFilter) return false;
      if (statusFilter === 'Open' && a.completed) return false;
      if (statusFilter === 'Done' && !a.completed) return false;
      if (
        q &&
        !a.task.toLowerCase().includes(q) &&
        !a.owner.toLowerCase().includes(q) &&
        !a.topicTitle.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allActions, query, priorityFilter, statusFilter]);

  const completedCount = allActions.filter((a) => a.completed).length;

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Table Toolbar */}
      <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Consolidated Action Items
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {allActions.length} total tasks · {completedCount} completed ·{' '}
            {allActions.length - completedCount} open
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search task, owner, or topic..."
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white w-56"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['All', 'Open', 'Done'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <select
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as 'All' | ActionPriority)
            }
            aria-label="Filter by priority"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="All">All Priorities</option>
            <option value="High">High Priority</option>
            <option value="Medium">Medium Priority</option>
            <option value="Low">Low Priority</option>
          </select>
        </div>
      </div>

      {/* High-density Table */}
      {filtered.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <th className="py-2.5 px-4 w-10">Done</th>
                <th className="py-2.5 px-4">Action Item</th>
                <th className="py-2.5 px-4">Agenda Section</th>
                <th className="py-2.5 px-4">Owner</th>
                <th className="py-2.5 px-4">Due By</th>
                <th className="py-2.5 px-4 text-right">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-slate-50/70 transition-colors h-11"
                >
                  <td className="px-4 py-2">
                    <input
                      type="checkbox"
                      checked={row.completed}
                      onChange={() => onToggleAction(row.itemId, row.id)}
                      aria-label={`Mark ${row.task} completed`}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                    />
                  </td>
                  <td
                    className={`px-4 py-2 font-medium max-w-md ${
                      row.completed ? 'line-through text-slate-400' : 'text-slate-900'
                    }`}
                  >
                    {row.task}
                  </td>
                  <td className="px-4 py-2 text-slate-600 whitespace-nowrap">
                    <span className="font-mono text-slate-400 mr-1.5">
                      {row.sectionNumber}
                    </span>
                    {row.topicTitle}
                  </td>
                  <td className="px-4 py-2 font-medium text-slate-800 whitespace-nowrap">
                    {row.owner}
                  </td>
                  <td className="px-4 py-2 text-slate-600 whitespace-nowrap tabular-nums">
                    {row.dueBy}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">
                    <span
                      className={
                        row.priority === 'High'
                          ? 'text-red-600 font-semibold'
                          : row.priority === 'Medium'
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-500'
                      }
                    >
                      {row.priority}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-10 text-center text-sm text-slate-500">
          No action items match your current filter.
        </div>
      )}
    </section>
  );
}
