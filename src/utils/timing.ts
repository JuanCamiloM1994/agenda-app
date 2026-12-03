import { AgendaItem, AgendaPacingStep, CraftedAgenda } from '../types/agenda';

export interface TimelineSlot {
  itemId: string;
  startOffsetMin: number;
  endOffsetMin: number;
  startClock: string;
  endClock: string;
  sharePercent: number;
}

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return 10 * 60;
  const hours = Math.min(23, Math.max(0, Number(match[1])));
  const mins = Math.min(59, Math.max(0, Number(match[2])));
  return hours * 60 + mins;
}

export function formatMinutesToClock(totalMins: number): string {
  const wrapped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${period}`;
}

export function computeTimelineSlots(
  items: AgendaItem[],
  startTime: string,
  totalBudgetMinutes: number
): TimelineSlot[] {
  const startBase = parseTimeToMinutes(startTime);
  const sumItems = items.reduce((sum, it) => sum + Math.max(1, it.estimatedMinutes), 0);
  const denominator = Math.max(totalBudgetMinutes, sumItems, 1);

  let cursor = 0;
  return items.map((item) => {
    const mins = Math.max(1, Math.round(item.estimatedMinutes));
    const startOffsetMin = cursor;
    const endOffsetMin = cursor + mins;
    cursor = endOffsetMin;

    return {
      itemId: item.id,
      startOffsetMin,
      endOffsetMin,
      startClock: formatMinutesToClock(startBase + startOffsetMin),
      endClock: formatMinutesToClock(startBase + endOffsetMin),
      sharePercent: (mins / denominator) * 100,
    };
  });
}

export function rescalePacingSteps(
  steps: AgendaPacingStep[],
  targetMinutes: number
): AgendaPacingStep[] {
  const safeTarget = Math.max(1, Math.round(targetMinutes));
  if (!steps || steps.length === 0) {
    return [
      {
        phase: 'Context & Alignment',
        minutes: safeTarget,
        guidance: 'Review core context, discuss key questions, and confirm owners.',
      },
    ];
  }

  const positive = steps.map((s) => ({
    ...s,
    minutes: Math.max(1, Math.round(s.minutes || 1)),
  }));

  const currentSum = positive.reduce((sum, s) => sum + s.minutes, 0);
  if (currentSum === safeTarget) return positive;

  const scaled = positive.map((s) => ({
    ...s,
    minutes: Math.max(1, Math.round((s.minutes / currentSum) * safeTarget)),
  }));

  let diff = safeTarget - scaled.reduce((sum, s) => sum + s.minutes, 0);
  let guard = 0;
  while (diff !== 0 && guard < 100) {
    const idx = guard % scaled.length;
    if (diff > 0) {
      scaled[idx].minutes += 1;
      diff -= 1;
    } else if (scaled[idx].minutes > 1) {
      scaled[idx].minutes -= 1;
      diff += 1;
    }
    guard += 1;
  }

  return scaled;
}

export function fitUnlockedItemsToBudget(
  items: AgendaItem[],
  targetBudget: number
): { items: AgendaItem[]; error?: string } {
  if (items.length === 0) return { items };

  const budget = Math.max(5, Math.round(targetBudget));
  const lockedSum = items
    .filter((i) => i.isLocked)
    .reduce((sum, i) => sum + Math.max(1, Math.round(i.estimatedMinutes)), 0);

  const unlocked = items.filter((i) => !i.isLocked);

  if (unlocked.length === 0) {
    if (lockedSum !== budget) {
      return {
        items,
        error: `All sections are pinned (${lockedSum} min). Unlock at least one section or set total time to ${lockedSum} min.`,
      };
    }
    return { items };
  }

  const remainingForUnlocked = budget - lockedSum;
  if (remainingForUnlocked < unlocked.length) {
    return {
      items,
      error: `Pinned sections take ${lockedSum} min, leaving less than 1 min per unlocked section (${unlocked.length} unlocked).`,
    };
  }

  const currentUnlockedSum = unlocked.reduce(
    (sum, i) => sum + Math.max(1, Math.round(i.estimatedMinutes)),
    0
  );

  const nextItems = items.map((item) => {
    if (item.isLocked) return item;
    const rawScaled = Math.max(
      1,
      Math.round((item.estimatedMinutes / Math.max(1, currentUnlockedSum)) * remainingForUnlocked)
    );
    return {
      ...item,
      estimatedMinutes: rawScaled,
    };
  });

  const unlockedIndices = nextItems
    .map((it, idx) => (!it.isLocked ? idx : -1))
    .filter((idx) => idx !== -1);

  let diff =
    budget - nextItems.reduce((sum, it) => sum + Math.max(1, it.estimatedMinutes), 0);
  let guard = 0;
  while (diff !== 0 && guard < 200) {
    const idx = unlockedIndices[guard % unlockedIndices.length];
    if (diff > 0) {
      nextItems[idx].estimatedMinutes += 1;
      diff -= 1;
    } else if (nextItems[idx].estimatedMinutes > 1) {
      nextItems[idx].estimatedMinutes -= 1;
      diff += 1;
    }
    guard += 1;
  }

  return {
    items: nextItems.map((it) => ({
      ...it,
      pacingSteps: rescalePacingSteps(it.pacingSteps, it.estimatedMinutes),
    })),
  };
}

export function exportAgendaToMarkdown(agenda: CraftedAgenda): string {
  const slots = computeTimelineSlots(
    agenda.items,
    agenda.startTime,
    agenda.totalMeetingMinutes
  );

  const lines: string[] = [];
  lines.push(`# ${agenda.meetingTitle}`);
  lines.push('');
  lines.push(
    `**Goal:** ${agenda.meetingGoal} | **Duration:** ${agenda.totalMeetingMinutes} min | **Start:** ${formatMinutesToClock(parseTimeToMinutes(agenda.startTime))} | **Source:** ${agenda.sourceFileName}`
  );
  lines.push('');
  lines.push(`> ${agenda.executiveSummary}`);
  lines.push('');

  if (agenda.stakeholderDirectory.length > 0) {
    lines.push('## Stakeholders');
    lines.push('');
    for (const s of agenda.stakeholderDirectory) {
      lines.push(`- **${s.name}** (${s.role}) — ${s.responsibility}`);
    }
    lines.push('');
  }

  lines.push('## Timed Agenda');
  lines.push('');

  agenda.items.forEach((item, idx) => {
    const slot = slots[idx];
    lines.push(
      `### ${String(idx + 1).padStart(2, '0')}. ${item.title} (${item.estimatedMinutes} min · ${slot?.startClock ?? ''} – ${slot?.endClock ?? ''})`
    );
    lines.push('');
    lines.push(`**Summary:** ${item.summary}`);
    lines.push('');

    if (item.stakeholders.length > 0) {
      lines.push(
        `**Stakeholders:** ${item.stakeholders
          .map((s) => `${s.name} [${s.involvement}]`)
          .join(', ')}`
      );
      lines.push('');
    }

    if (item.pacingSteps.length > 0) {
      lines.push('**How to Time This Section:**');
      let pOffset = 0;
      for (const step of item.pacingSteps) {
        lines.push(
          `- **${pOffset}–${pOffset + step.minutes} min (${step.phase}):** ${step.guidance}`
        );
        pOffset += step.minutes;
      }
      lines.push('');
    }

    if (item.keyQuestions.length > 0) {
      lines.push('**Key Questions:**');
      for (const q of item.keyQuestions) {
        lines.push(`- ${q}`);
      }
      lines.push('');
    }

    if (item.actionItems.length > 0) {
      lines.push('**Action Items:**');
      for (const a of item.actionItems) {
        lines.push(
          `- [${a.completed ? 'x' : ' '}] ${a.task} — *${a.owner}* (Due: ${a.dueBy}, Priority: ${a.priority})`
        );
      }
      lines.push('');
    }
  });

  return lines.join('\n');
}
