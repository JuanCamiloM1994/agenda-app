import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mammoth from 'mammoth';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function htmlToStructuredText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<h1[^>]*>(.*?)<\/h1>/gi, '\n# $1\n')
      .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '\n## $1\n')
      .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '\n### $1\n')
      .replace(/<h4[^>]*>(.*?)<\/h4>/gi, '\n#### $1\n')
      .replace(/<li[^>]*>(.*?)<\/li>/gi, '\n- $1')
      .replace(/<tr[^>]*>(.*?)<\/tr>/gi, '\n$1')
      .replace(/<t[dh][^>]*>(.*?)<\/t[dh]>/gi, ' | $1 ')
      .replace(/<p[^>]*>(.*?)<\/p>/gi, '\n$1\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractSectionsFromText(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const sections: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Markdown headings: # Heading, ## Heading, ### Heading
    const mdMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (mdMatch) {
      const cleaned = mdMatch[1].replace(/[*_`]/g, '').trim();
      if (cleaned.length >= 2 && cleaned.length <= 90 && !seen.has(cleaned.toLowerCase())) {
        seen.add(cleaned.toLowerCase());
        sections.push(cleaned);
      }
      continue;
    }

    // Numbered section headings like "1. Topic Name" or "1) Topic Name"
    const numMatch = line.match(/^\d{1,2}[.)]\s+([A-Z][^\n]{2,70})$/);
    if (numMatch && !line.endsWith('.')) {
      const cleaned = numMatch[1].replace(/[*_`]/g, '').trim();
      if (!seen.has(cleaned.toLowerCase())) {
        seen.add(cleaned.toLowerCase());
        sections.push(cleaned);
      }
    }
  }

  return sections.slice(0, 14);
}

function buildAgendaResponseSchema() {
  return {
    type: Type.OBJECT,
    properties: {
      meetingTitle: {
        type: Type.STRING,
        description: 'Clear, executive title for the meeting.',
      },
      meetingGoal: {
        type: Type.STRING,
        description:
          'Short classification of meeting purpose, e.g., Decision & Alignment, Launch Readiness, Quarterly Planning.',
      },
      executiveSummary: {
        type: Type.STRING,
        description:
          '2-sentence summary of what the meeting aims to achieve based on the uploaded document.',
      },
      stakeholderDirectory: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            role: { type: Type.STRING },
            responsibility: { type: Type.STRING },
          },
          required: ['name', 'role', 'responsibility'],
        },
        description: 'All key stakeholders mentioned or implied by the document.',
      },
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: 'Concise topic name for this agenda block.',
            },
            category: {
              type: Type.STRING,
              description:
                'Section type such as Opening, Review, Discussion, Decision, Planning, or Wrap-up.',
            },
            estimatedMinutes: {
              type: Type.INTEGER,
              description:
                'Allocated duration in whole minutes for this section. The sum of all items MUST equal the requested total meeting minutes.',
            },
            isLocked: {
              type: Type.BOOLEAN,
              description:
                'True if this item matched a user-specified duration constraint, otherwise false.',
            },
            summary: {
              type: Type.STRING,
              description:
                '2-3 sentence synthesis of the topic, context, and key points from the document.',
            },
            pacingSteps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  phase: {
                    type: Type.STRING,
                    description: 'Short label for this micro-block, e.g., Context Framing, Trade-off Debate, Decision Lock.',
                  },
                  minutes: {
                    type: Type.INTEGER,
                    description: 'Whole minutes for this pacing phase. Sum of pacingSteps minutes MUST equal estimatedMinutes.',
                  },
                  guidance: {
                    type: Type.STRING,
                    description: 'Concrete facilitation instruction on how to run and time this part of the section.',
                  },
                },
                required: ['phase', 'minutes', 'guidance'],
              },
              description: '2 to 4 sub-steps explaining exactly how to time and facilitate this section.',
            },
            stakeholders: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  role: { type: Type.STRING },
                  involvement: {
                    type: Type.STRING,
                    description: 'Must be one of: Lead, Decider, Contributor, Informed',
                  },
                },
                required: ['name', 'role', 'involvement'],
              },
            },
            actionItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  task: { type: Type.STRING },
                  owner: { type: Type.STRING },
                  dueBy: { type: Type.STRING },
                  priority: {
                    type: Type.STRING,
                    description: 'Must be one of: High, Medium, Low',
                  },
                },
                required: ['task', 'owner', 'dueBy', 'priority'],
              },
            },
            keyQuestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '1 to 3 focused questions to resolve during this agenda item.',
            },
          },
          required: [
            'title',
            'category',
            'estimatedMinutes',
            'isLocked',
            'summary',
            'pacingSteps',
            'stakeholders',
            'actionItems',
            'keyQuestions',
          ],
        },
      },
    },
    required: [
      'meetingTitle',
      'meetingGoal',
      'executiveSummary',
      'stakeholderDirectory',
      'items',
    ],
  };
}

function normalizePacingSteps(
  steps: Array<{ phase: string; minutes: number; guidance: string }>,
  targetMinutes: number
) {
  const safeTarget = Math.max(1, Math.round(targetMinutes));
  if (!Array.isArray(steps) || steps.length === 0) {
    return [
      {
        phase: 'Context & Discussion',
        minutes: safeTarget,
        guidance: 'Frame the topic, align on key trade-offs, and confirm next steps.',
      },
    ];
  }

  const positive = steps.map((s) => ({
    phase: String(s.phase || 'Discussion').trim(),
    minutes: Math.max(1, Math.round(Number(s.minutes) || 1)),
    guidance: String(s.guidance || '').trim(),
  }));

  const currentSum = positive.reduce((acc, s) => acc + s.minutes, 0);
  if (currentSum === safeTarget) return positive;

  const scaled = positive.map((s) => ({
    ...s,
    minutes: Math.max(1, Math.round((s.minutes / currentSum) * safeTarget)),
  }));

  let diff = safeTarget - scaled.reduce((acc, s) => acc + s.minutes, 0);
  let idx = 0;
  while (diff !== 0 && idx < 50) {
    const targetIdx = idx % scaled.length;
    if (diff > 0) {
      scaled[targetIdx].minutes += 1;
      diff -= 1;
    } else if (scaled[targetIdx].minutes > 1) {
      scaled[targetIdx].minutes -= 1;
      diff += 1;
    }
    idx += 1;
  }

  return scaled;
}

function normalizeCraftedAgenda(
  raw: Record<string, unknown>,
  totalMeetingMinutes: number,
  startTime: string,
  sourceFileName: string
) {
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items = rawItems.map((itemRaw: unknown, index: number) => {
    const item = (itemRaw ?? {}) as Record<string, unknown>;
    const estimatedMinutes = Math.max(1, Math.round(Number(item.estimatedMinutes) || 5));
    const rawStakeholders = Array.isArray(item.stakeholders) ? item.stakeholders : [];
    const rawActions = Array.isArray(item.actionItems) ? item.actionItems : [];
    const rawPacing = Array.isArray(item.pacingSteps) ? item.pacingSteps : [];
    const rawQuestions = Array.isArray(item.keyQuestions) ? item.keyQuestions : [];

    const validInvolvement = new Set(['Lead', 'Decider', 'Contributor', 'Informed']);
    const validPriority = new Set(['High', 'Medium', 'Low']);

    return {
      id: `item-${index + 1}-${Date.now()}`,
      title: String(item.title || `Agenda Topic ${index + 1}`).trim(),
      category: String(item.category || 'Discussion').trim(),
      estimatedMinutes,
      isLocked: Boolean(item.isLocked),
      summary: String(item.summary || '').trim(),
      pacingSteps: normalizePacingSteps(
        rawPacing as Array<{ phase: string; minutes: number; guidance: string }>,
        estimatedMinutes
      ),
      stakeholders: rawStakeholders.map((sRaw: unknown) => {
        const s = (sRaw ?? {}) as Record<string, unknown>;
        const inv = String(s.involvement || 'Contributor');
        return {
          name: String(s.name || 'Team Member').trim(),
          role: String(s.role || 'Stakeholder').trim(),
          involvement: validInvolvement.has(inv) ? inv : 'Contributor',
        };
      }),
      actionItems: rawActions.map((aRaw: unknown, aIdx: number) => {
        const a = (aRaw ?? {}) as Record<string, unknown>;
        const prio = String(a.priority || 'Medium');
        return {
          id: `act-${index + 1}-${aIdx + 1}-${Date.now()}`,
          task: String(a.task || '').trim(),
          owner: String(a.owner || 'Unassigned').trim(),
          dueBy: String(a.dueBy || 'Next milestone').trim(),
          priority: validPriority.has(prio) ? prio : 'Medium',
          completed: false,
        };
      }),
      keyQuestions: rawQuestions.map((q) => String(q).trim()).filter(Boolean),
    };
  });

  // Ensure sum matches totalMeetingMinutes if unlocked items exist
  const targetTotal = Math.max(5, Math.round(totalMeetingMinutes));
  const currentTotal = items.reduce((sum, i) => sum + i.estimatedMinutes, 0);
  if (items.length > 0 && currentTotal !== targetTotal) {
    const unlockedIndices = items
      .map((item, idx) => (!item.isLocked ? idx : -1))
      .filter((idx) => idx !== -1);
    const adjustableIndices =
      unlockedIndices.length > 0 ? unlockedIndices : items.map((_, idx) => idx);

    let diff = targetTotal - currentTotal;
    let guard = 0;
    while (diff !== 0 && guard < 200) {
      const idx = adjustableIndices[guard % adjustableIndices.length];
      if (diff > 0) {
        items[idx].estimatedMinutes += 1;
        diff -= 1;
      } else if (items[idx].estimatedMinutes > 1) {
        items[idx].estimatedMinutes -= 1;
        diff += 1;
      }
      guard += 1;
    }

    for (const item of items) {
      item.pacingSteps = normalizePacingSteps(item.pacingSteps, item.estimatedMinutes);
    }
  }

  const rawDirectory = Array.isArray(raw.stakeholderDirectory) ? raw.stakeholderDirectory : [];

  return {
    meetingTitle: String(raw.meetingTitle || 'Meeting Agenda').trim(),
    meetingGoal: String(raw.meetingGoal || 'Alignment & Decisions').trim(),
    executiveSummary: String(raw.executiveSummary || '').trim(),
    totalMeetingMinutes: targetTotal,
    startTime: startTime || '10:00',
    sourceFileName,
    stakeholderDirectory: rawDirectory.map((dRaw: unknown) => {
      const d = (dRaw ?? {}) as Record<string, unknown>;
      return {
        name: String(d.name || '').trim(),
        role: String(d.role || '').trim(),
        responsibility: String(d.responsibility || '').trim(),
      };
    }),
    items,
  };
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (rawMessage.includes('GEMINI_API_KEY')) {
    return { status: 400, message: rawMessage };
  }
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message:
        'Gemini API key is invalid or unauthorized. Please verify your key in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API quota exceeded. Please retry shortly or check your quota in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: rawMessage || 'Failed to generate meeting agenda.',
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.post('/api/parse-document', async (req, res) => {
    try {
      const { fileName, contentBase64, textContent } = req.body as {
        fileName?: string;
        contentBase64?: string;
        textContent?: string;
      };

      if (!fileName) {
        res.status(400).json({ error: 'Missing fileName.' });
        return;
      }

      const lower = fileName.toLowerCase();
      let extractedText = '';
      let fileType: 'docx' | 'markdown' | 'text' = 'text';

      if (lower.endsWith('.docx')) {
        fileType = 'docx';
        if (!contentBase64) {
          res.status(400).json({ error: 'Missing file contents for .docx file.' });
          return;
        }
        const buffer = Buffer.from(contentBase64, 'base64');
        const htmlResult = await mammoth.convertToHtml({ buffer });
        const structured = htmlToStructuredText(htmlResult.value || '');
        if (structured.trim().length > 0) {
          extractedText = structured;
        } else {
          const rawResult = await mammoth.extractRawText({ buffer });
          extractedText = (rawResult.value || '').trim();
        }
      } else if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
        fileType = 'markdown';
        extractedText = (
          textContent ??
          (contentBase64 ? Buffer.from(contentBase64, 'base64').toString('utf8') : '')
        ).trim();
      } else if (lower.endsWith('.txt')) {
        fileType = 'text';
        extractedText = (
          textContent ??
          (contentBase64 ? Buffer.from(contentBase64, 'base64').toString('utf8') : '')
        ).trim();
      } else {
        res.status(400).json({
          error: 'Unsupported file format. Please upload a .docx, .md, .markdown, or .txt file.',
        });
        return;
      }

      if (!extractedText) {
        res.status(400).json({
          error: 'The uploaded document appears to be empty or contains no readable text.',
        });
        return;
      }

      const wordCount = extractedText.split(/\s+/).filter(Boolean).length;
      const detectedSections = extractSectionsFromText(extractedText);

      res.json({
        fileName,
        fileType,
        wordCount,
        charCount: extractedText.length,
        extractedText,
        detectedSections,
      });
    } catch (error) {
      console.error('Document parse error:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? `Could not read document: ${error.message}`
            : 'Could not read document.',
      });
    }
  });

  app.post('/api/craft-agenda', async (req, res) => {
    try {
      const {
        documentText,
        fileName = 'Uploaded Document',
        totalMeetingMinutes = 60,
        startTime = '10:00',
        itemConstraints = [],
        meetingFocus = '',
        includeWrapUp = true,
      } = req.body as {
        documentText?: string;
        fileName?: string;
        totalMeetingMinutes?: number;
        startTime?: string;
        itemConstraints?: Array<{ topic: string; minutes: number }>;
        meetingFocus?: string;
        includeWrapUp?: boolean;
      };

      if (!documentText || documentText.trim().length < 20) {
        res.status(400).json({
          error: 'Please provide document content with enough detail to build an agenda.',
        });
        return;
      }

      const totalMins = Math.max(5, Math.min(480, Math.round(Number(totalMeetingMinutes) || 60)));
      const cleanConstraints = Array.isArray(itemConstraints)
        ? itemConstraints.filter((c) => c.topic?.trim() && Number(c.minutes) > 0)
        : [];

      const constraintsBlock =
        cleanConstraints.length > 0
          ? `\nSPECIFIC ITEM DURATION CONSTRAINTS (MUST BE HONORED EXACTLY, set isLocked=true for these items):\n${cleanConstraints
              .map((c) => `- "${c.topic.trim()}": exactly ${Math.round(c.minutes)} minutes`)
              .join('\n')}`
          : '\nNo fixed per-item durations were pinned; distribute the total meeting minutes intelligently by topic weight and decision complexity.';

      const focusBlock = meetingFocus.trim()
        ? `\nUSER MEETING FOCUS / INSTRUCTIONS:\n${meetingFocus.trim()}`
        : '';

      const wrapUpInstruction = includeWrapUp
        ? 'Include a concise closing wrap-up / next-steps confirmation block at the end.'
        : 'Focus strictly on the core document topics without adding a separate wrap-up block unless present in the source.';

      const trimmedDoc = documentText.slice(0, 60000);

      const prompt = `Analyze the following uploaded document and craft an executive, time-boxed meeting agenda.

MEETING PARAMETERS:
- Source file: ${fileName}
- Total meeting duration: ${totalMins} minutes (the sum of estimatedMinutes across all agenda items MUST equal exactly ${totalMins})
- Start time: ${startTime}
- ${wrapUpInstruction}${constraintsBlock}${focusBlock}

REQUIREMENTS FOR EVERY AGENDA ITEM:
1. Summary: A sharp 2-3 sentence summary grounded directly in the document's facts, metrics, risks, and proposals.
2. Stakeholders: Identify real people, teams, or roles named in the document (or clearly inferred functional owners if unnamed) with their involvement level (Lead, Decider, Contributor, or Informed).
3. Action Items: Extract concrete next steps, pre-reads, decisions needed, or follow-up tasks from the document with realistic owner, due timeframe, and priority (High, Medium, Low).
4. How to Time Each Section (pacingSteps): Break each item's allocated minutes into 2-4 tactical micro-phases (e.g., Framing, Discussion/Debate, Decision & Owner Sign-off) whose minutes sum to that item's estimatedMinutes, with actionable facilitation guidance on how to run the clock and stay on schedule.
5. Key Questions: 1-3 concrete questions the group must answer before moving to the next item.

SOURCE DOCUMENT:
"""
${trimmedDoc}
"""`;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction:
            'You are an expert chief of staff and executive meeting facilitator. You turn dense project documents, specs, and notes into crisp, actionable, mathematically time-boxed meeting agendas. Never invent unrelated topics; stay faithfully grounded in the source text while surfacing implicit stakeholders and action items clearly.',
          responseMimeType: 'application/json',
          responseSchema: buildAgendaResponseSchema(),
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Empty response received from Gemini.');
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const normalized = normalizeCraftedAgenda(parsed, totalMins, startTime, fileName);

      res.json(normalized);
    } catch (error) {
      console.error('Craft agenda error:', error);
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/rebalance-agenda', async (req, res) => {
    try {
      const { agenda, totalMeetingMinutes } = req.body as {
        agenda?: {
          meetingTitle: string;
          meetingGoal: string;
          executiveSummary: string;
          startTime: string;
          sourceFileName: string;
          stakeholderDirectory: Array<{ name: string; role: string; responsibility: string }>;
          items: Array<{
            id: string;
            title: string;
            category: string;
            estimatedMinutes: number;
            isLocked: boolean;
            summary: string;
            stakeholders: Array<{ name: string; role: string; involvement: string }>;
            actionItems: Array<{
              id: string;
              task: string;
              owner: string;
              dueBy: string;
              priority: string;
              completed: boolean;
            }>;
            keyQuestions: string[];
          }>;
        };
        totalMeetingMinutes?: number;
      };

      if (!agenda || !Array.isArray(agenda.items) || agenda.items.length === 0) {
        res.status(400).json({ error: 'Invalid agenda payload.' });
        return;
      }

      const totalMins = Math.max(
        5,
        Math.min(480, Math.round(Number(totalMeetingMinutes) || 60))
      );

      const lockedSum = agenda.items
        .filter((i) => i.isLocked)
        .reduce((acc, i) => acc + Math.max(1, Math.round(i.estimatedMinutes)), 0);

      if (lockedSum > totalMins) {
        res.status(400).json({
          error: `Pinned items total ${lockedSum} min, which exceeds the ${totalMins} min meeting budget. Unlock an item or increase total meeting time.`,
        });
        return;
      }

      const itemsOverview = agenda.items
        .map(
          (item, idx) =>
            `${idx + 1}. "${item.title}" [${item.isLocked ? `LOCKED at ${item.estimatedMinutes} min` : `FLEXIBLE, currently ${item.estimatedMinutes} min`}] — Summary: ${item.summary}`
        )
        .join('\n');

      const prompt = `Re-time the pacing and durations for this meeting agenda so the total duration equals exactly ${totalMins} minutes.

RULES:
- Keep every LOCKED item at its exact locked minutes and set isLocked=true.
- Adjust FLEXIBLE items so the sum of ALL items equals exactly ${totalMins} minutes.
- Preserve the existing titles, summaries, stakeholders, action items, and key questions, while updating each item's estimatedMinutes and rewriting pacingSteps so each item's micro-phases sum to its new estimatedMinutes and give practical facilitation advice for that exact time window.

MEETING: ${agenda.meetingTitle}
TOTAL MEETING TIME: ${totalMins} minutes

CURRENT ITEMS:
${itemsOverview}`;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction:
            'You are an expert meeting facilitator re-balancing section durations and tactical pacing plans.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              rebalancedItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    index: { type: Type.INTEGER },
                    estimatedMinutes: { type: Type.INTEGER },
                    pacingSteps: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          phase: { type: Type.STRING },
                          minutes: { type: Type.INTEGER },
                          guidance: { type: Type.STRING },
                        },
                        required: ['phase', 'minutes', 'guidance'],
                      },
                    },
                  },
                  required: ['index', 'estimatedMinutes', 'pacingSteps'],
                },
              },
            },
            required: ['rebalancedItems'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as {
        rebalancedItems?: Array<{
          index: number;
          estimatedMinutes: number;
          pacingSteps: Array<{ phase: string; minutes: number; guidance: string }>;
        }>;
      };

      const updatedItems = agenda.items.map((item, idx) => {
        if (item.isLocked) {
          return {
            ...item,
            pacingSteps: normalizePacingSteps(
              parsed.rebalancedItems?.find((r) => r.index === idx + 1)?.pacingSteps || [],
              item.estimatedMinutes
            ),
          };
        }
        const match = parsed.rebalancedItems?.find((r) => r.index === idx + 1);
        const mins = Math.max(1, Math.round(match?.estimatedMinutes || item.estimatedMinutes));
        return {
          ...item,
          estimatedMinutes: mins,
          pacingSteps: normalizePacingSteps(match?.pacingSteps || [], mins),
        };
      });

      // Exact budget correction on unlocked items
      const unlockedIdx = updatedItems
        .map((it, i) => (!it.isLocked ? i : -1))
        .filter((i) => i !== -1);
      const adjustable = unlockedIdx.length > 0 ? unlockedIdx : updatedItems.map((_, i) => i);
      let diff = totalMins - updatedItems.reduce((s, i) => s + i.estimatedMinutes, 0);
      let guard = 0;
      while (diff !== 0 && guard < 200) {
        const i = adjustable[guard % adjustable.length];
        if (diff > 0) {
          updatedItems[i].estimatedMinutes += 1;
          diff -= 1;
        } else if (updatedItems[i].estimatedMinutes > 1) {
          updatedItems[i].estimatedMinutes -= 1;
          diff += 1;
        }
        guard += 1;
      }

      for (const item of updatedItems) {
        item.pacingSteps = normalizePacingSteps(item.pacingSteps, item.estimatedMinutes);
      }

      res.json({
        ...agenda,
        totalMeetingMinutes: totalMins,
        items: updatedItems,
      });
    } catch (error) {
      console.error('Rebalance error:', error);
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Briefline server running at http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
