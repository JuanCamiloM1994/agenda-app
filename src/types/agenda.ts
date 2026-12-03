export type StakeholderInvolvement = 'Lead' | 'Decider' | 'Contributor' | 'Informed';

export type ActionPriority = 'High' | 'Medium' | 'Low';

export interface AgendaPacingStep {
  phase: string;
  minutes: number;
  guidance: string;
}

export interface TopicStakeholder {
  name: string;
  role: string;
  involvement: StakeholderInvolvement;
}

export interface AgendaActionItem {
  id: string;
  task: string;
  owner: string;
  dueBy: string;
  priority: ActionPriority;
  completed: boolean;
}

export interface AgendaItem {
  id: string;
  title: string;
  category: string;
  estimatedMinutes: number;
  isLocked: boolean;
  summary: string;
  pacingSteps: AgendaPacingStep[];
  stakeholders: TopicStakeholder[];
  actionItems: AgendaActionItem[];
  keyQuestions: string[];
}

export interface StakeholderDirectoryEntry {
  name: string;
  role: string;
  responsibility: string;
}

export interface CraftedAgenda {
  meetingTitle: string;
  meetingGoal: string;
  executiveSummary: string;
  totalMeetingMinutes: number;
  startTime: string;
  sourceFileName: string;
  stakeholderDirectory: StakeholderDirectoryEntry[];
  items: AgendaItem[];
}

export interface ParsedDocument {
  fileName: string;
  fileType: 'docx' | 'markdown' | 'text';
  wordCount: number;
  charCount: number;
  extractedText: string;
  detectedSections: string[];
}

export interface ItemDurationConstraint {
  topic: string;
  minutes: number;
}
