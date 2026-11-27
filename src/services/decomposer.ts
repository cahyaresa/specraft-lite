import type {
  ApiContractSummary,
  ConfluencePage,
  FigmaMetadata,
  JiraIssue,
  SpecraftConfig,
  StoryCategory,
  StorySpec,
} from '../types.js';

interface RawStoryJSON {
  title?: string;
  summary?: string;
  category?: string;
  acceptance_criteria?: string[];
  technical_notes?: string[];
  api_specs?: string[];
  figma_references?: string[];
  suggested_files?: string[];
  ai_prompt?: string;
}

const VALID_CATEGORIES = new Set<StoryCategory>(['frontend', 'backend', 'fullstack', 'bugfix']);

function normalizeCategory(value?: string): StoryCategory {
  const lower = (value ?? '').toLowerCase().trim() as StoryCategory;
  return VALID_CATEGORIES.has(lower) ? lower : 'fullstack';
}

function buildHeuristicStories(
  issueKey: string,
  jira?: JiraIssue,
  confluence?: ConfluencePage,
  figmaList: FigmaMetadata[] = [],
  rawRequirement?: string,
  apiContract?: ApiContractSummary,
): StorySpec[] {
  const title = jira?.summary ?? confluence?.title ?? `Requirement ${issueKey}`;
  const combined = [jira?.description, confluence?.content, rawRequirement]
    .filter(Boolean)
    .join('\n\n')
    .trim();

  const isBug = (jira?.issueType ?? '').toLowerCase().includes('bug');
  const figmaRefs = figmaList.map((f) => `${f.fileName}: ${f.rawUrl}`);
  const apiSpecs = apiContract?.endpoints ?? [];

  const lines = combined
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 8 && !l.startsWith('#'));

  const bullets = lines
    .filter((l) => /^[-*•\d.]/.test(l))
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .slice(0, 8);

  if (isBug) {
    return [
      {
        id: `${issueKey}-S1`,
        storyNumber: 1,
        title: `Fix: ${title}`,
        summary: combined.slice(0, 500) || `Resolve reported issue in ${issueKey}`,
        category: 'bugfix',
        acceptanceCriteria:
          bullets.length > 0
            ? bullets.map((b) => `Given the affected flow, when reproduced, then ${b}`)
            : [`Given ${issueKey}, when the fix is applied, then the reported bug no longer occurs.`],
        technicalNotes: [
          'Add regression unit/integration test covering the failure mode.',
          'Verify backward compatibility with existing callers.',
        ],
        apiSpecs: apiSpecs.length > 0 ? apiSpecs : undefined,
        figmaReferences: figmaRefs,
        aiPrompt: `Fix bug ${issueKey} (${title}). Context:\n${combined.slice(0, 1200)}`,
      },
    ];
  }

  const stories: StorySpec[] = [];
  const hasFrontend =
    figmaList.length > 0 || /\b(ui|page|form|button|modal|table|screen|component|css|html)\b/i.test(combined);
  const hasBackend =
    apiSpecs.length > 0 ||
    /\b(api|endpoint|database|schema|migration|service|auth|query|rest|graphql)\b/i.test(combined);

  if (hasBackend || !hasFrontend) {
    stories.push({
      id: `${issueKey}-S1`,
      storyNumber: stories.length + 1,
      title: `${title} — Backend API & Data Model`,
      summary: `Implement backend logic, validation, and data contracts for ${title}.`,
      category: 'backend',
      acceptanceCriteria:
        bullets.length > 0
          ? bullets.slice(0, 4).map((b) => `Given valid input, when API is called, then ${b}`)
          : [`Given a valid request for ${title}, when processed, then expected data is persisted and returned.`],
      technicalNotes: [
        'Validate request payloads and return structured error responses.',
        'Include unit tests for happy path and edge cases.',
      ],
      apiSpecs: apiSpecs.length > 0 ? apiSpecs : undefined,
      aiPrompt: `Implement backend API and data layer for ${issueKey} (${title}).`,
    });
  }

  if (hasFrontend) {
    stories.push({
      id: `${issueKey}-S${stories.length + 1}`,
      storyNumber: stories.length + 1,
      title: `${title} — UI Components & Integration`,
      summary: `Build user interface and connect to backend endpoints for ${title}.`,
      category: 'frontend',
      acceptanceCriteria:
        bullets.length > 0
          ? bullets.slice(0, 4).map((b) => `Given the user is on the screen, when interacting, then ${b}`)
          : [`Given the UI is rendered for ${title}, when user submits valid data, then success state is shown.`],
      technicalNotes: [
        'Handle loading, empty, and error states gracefully.',
        'Ensure UI matches linked Figma references if provided.',
      ],
      apiSpecs: apiSpecs.length > 0 ? apiSpecs : undefined,
      figmaReferences: figmaRefs,
      aiPrompt: `Implement frontend UI for ${issueKey} (${title}).`,
    });
  }

  return stories;
}

async function callGeminiDecomposition(
  config: SpecraftConfig,
  issueKey: string,
  jira?: JiraIssue,
  confluence?: ConfluencePage,
  figmaList: FigmaMetadata[] = [],
  rawRequirement?: string,
  apiContract?: ApiContractSummary,
): Promise<StorySpec[]> {
  const model = config.geminiModel || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.geminiApiKey!)}`;

  const systemPrompt = `You are an expert Principal Software Engineer and Technical Product Owner.
Analyze the provided requirements (Jira issue, Confluence PRD, Figma metadata, or raw requirement text) and decompose them into granular, atomic User Stories.
Reply ONLY with a valid JSON array of objects, where each object has:
- title (string)
- summary (string)
- category ("frontend" | "backend" | "fullstack" | "bugfix")
- acceptance_criteria (string[], Given-When-Then format)
- technical_notes (string[])
- api_specs (string[])
- figma_references (string[])
- suggested_files (string[])
- ai_prompt (string)`;

  const sections: string[] = [`Issue Key: ${issueKey}`];
  if (jira) {
    sections.push(
      `## Jira Issue\nSummary: ${jira.summary}\nType: ${jira.issueType}\nPriority: ${jira.priority}\nDescription:\n${jira.description}`,
    );
    if (jira.comments.length > 0) {
      sections.push(`Comments:\n${jira.comments.join('\n---\n')}`);
    }
  }
  if (confluence) {
    sections.push(`## Confluence PRD: ${confluence.title}\n${confluence.content.slice(0, 12000)}`);
  }
  if (rawRequirement) {
    sections.push(`## Raw Requirement\n${rawRequirement}`);
  }
  if (apiContract) {
    sections.push(`## API Contract / Collection: ${apiContract.title}\n${apiContract.markdown.slice(0, 12000)}`);
  }
  if (figmaList.length > 0) {
    const figmaSummary = figmaList
      .map(
        (f) =>
          `- ${f.fileName} (${f.rawUrl})\n  Frames: ${f.frames.map((fr) => `${fr.name} [${fr.nodeId}]`).join(', ')}`,
      )
      .join('\n');
    sections.push(`## Figma Metadata\n${figmaSummary}`);
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(90_000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: sections.join('\n\n') }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned) as RawStoryJSON[];

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Gemini returned empty story array');
  }

  return parsed.map((item, idx) => {
    const num = idx + 1;
    const id = `${issueKey}-S${num}`;
    return {
      id,
      storyNumber: num,
      title: item.title?.trim() || `Story ${num}`,
      summary: item.summary?.trim() || '',
      category: normalizeCategory(item.category),
      acceptanceCriteria: Array.isArray(item.acceptance_criteria) ? item.acceptance_criteria : [],
      technicalNotes: Array.isArray(item.technical_notes) ? item.technical_notes : [],
      apiSpecs: Array.isArray(item.api_specs) ? item.api_specs : undefined,
      figmaReferences: Array.isArray(item.figma_references) ? item.figma_references : undefined,
      suggestedFiles: Array.isArray(item.suggested_files) ? item.suggested_files : undefined,
      aiPrompt:
        item.ai_prompt?.trim() ||
        `Implement ${id}: ${item.title ?? 'Story'}. Follow all acceptance criteria.`,
    };
  });
}

/**
 * Decomposes requirement sources into atomic User Stories.
 * Uses Gemini API when geminiApiKey is provided, otherwise falls back to heuristic decomposition.
 */
export async function decomposeStories(params: {
  config: SpecraftConfig;
  issueKey: string;
  jira?: JiraIssue;
  confluence?: ConfluencePage;
  figmaList?: FigmaMetadata[];
  rawRequirement?: string;
  apiContract?: ApiContractSummary;
}): Promise<StorySpec[]> {
  const { config, issueKey, jira, confluence, figmaList = [], rawRequirement, apiContract } = params;

  if (config.geminiApiKey) {
    try {
      return await callGeminiDecomposition(
        config,
        issueKey,
        jira,
        confluence,
        figmaList,
        rawRequirement,
        apiContract,
      );
    } catch {
      // Fallback gracefully to heuristic decomposition
    }
  }

  return buildHeuristicStories(issueKey, jira, confluence, figmaList, rawRequirement, apiContract);
}
