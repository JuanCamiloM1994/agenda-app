import { useMemo } from 'react';
import { AgendaItem, StakeholderDirectoryEntry } from '../types/agenda';

interface StakeholdersMatrixProps {
  directory: StakeholderDirectoryEntry[];
  items: AgendaItem[];
}

export function StakeholdersMatrix({
  directory,
  items,
}: StakeholdersMatrixProps) {
  const enrichedStakeholders = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        role: string;
        responsibility: string;
        topics: Array<{ title: string; sectionIndex: number; involvement: string }>;
        actionCount: number;
      }
    >();

    for (const entry of directory) {
      const key = entry.name.toLowerCase();
      map.set(key, {
        name: entry.name,
        role: entry.role,
        responsibility: entry.responsibility,
        topics: [],
        actionCount: 0,
      });
    }

    items.forEach((item, idx) => {
      for (const s of item.stakeholders) {
        const key = s.name.toLowerCase();
        const existing = map.get(key) ?? {
          name: s.name,
          role: s.role,
          responsibility: 'Topic participant',
          topics: [],
          actionCount: 0,
        };
        existing.topics.push({
          title: item.title,
          sectionIndex: idx + 1,
          involvement: s.involvement,
        });
        map.set(key, existing);
      }

      for (const act of item.actionItems) {
        const ownerLower = act.owner.toLowerCase();
        for (const [key, val] of map.entries()) {
          if (ownerLower.includes(key) || key.includes(ownerLower)) {
            val.actionCount += 1;
          }
        }
      }
    });

    return Array.from(map.values());
  }, [directory, items]);

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Stakeholders & Ownership Matrix
        </h2>
        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
          {enrichedStakeholders.length} identified stakeholders mapped across{' '}
          {items.length} agenda sections
        </p>
      </div>

      {enrichedStakeholders.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <th className="py-2.5 px-4">Stakeholder</th>
                <th className="py-2.5 px-4">Role & Scope</th>
                <th className="py-2.5 px-4">Agenda Participation</th>
                <th className="py-2.5 px-4 text-right">Assigned Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {enrichedStakeholders.map((person) => (
                <tr key={person.name} className="hover:bg-slate-50/70 align-top">
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="font-semibold text-slate-900">{person.name}</div>
                    <div className="text-slate-500 mt-0.5">{person.role}</div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 max-w-xs leading-relaxed">
                    {person.responsibility}
                  </td>
                  <td className="py-3.5 px-4">
                    {person.topics.length > 0 ? (
                      <ul className="space-y-1">
                        {person.topics.map((t, tIdx) => (
                          <li key={`${person.name}-t-${tIdx}`} className="text-slate-700">
                            <span className="font-mono text-slate-400 mr-1.5">
                              {String(t.sectionIndex).padStart(2, '0')}
                            </span>
                            <span className="font-medium text-slate-800">{t.title}</span>
                            <span className="text-slate-400 mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-slate-600">
                              {t.involvement}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-slate-400">Observer / Pre-read</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {person.actionCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-10 text-center text-sm text-slate-500">
          No stakeholders extracted for this meeting.
        </div>
      )}
    </section>
  );
}
