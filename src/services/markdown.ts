import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type {
  ApiContractSummary,
  ConfluencePage,
  FigmaMetadata,
  JiraIssue,
  StorySpec,
} from '../types.js';

function sanitizeFilename(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'story';
}

export function buildStoryMarkdown(params: {
  issueKey: string;
  story: StorySpec;
  jira?: JiraIssue;
  confluence?: ConfluencePage;
  figmaList?: FigmaMetadata[];
  apiContract?: ApiContractSummary;
}): string {
  const { issueKey, story, jira, confluence, figmaList = [], apiContract } = params;
  const lines: string[] = [];

  lines.push(`# [${story.id}] ${story.title}`, '');
  lines.push(`> **Category:** \`${story.category}\` | **Parent Issue:** \`${issueKey}\``, '');

  lines.push('## 1. Context & Objective');
  lines.push(story.summary || `Implementation specification for ${story.title}.`, '');

  if (jira) {
    lines.push(`**Jira Issue:** ${jira.key} - ${jira.summary}`, '');
  }
  if (confluence) {
    lines.push(`**Confluence PRD:** [${confluence.title}](${confluence.url})`, '');
  }

  lines.push('## 2. Acceptance Criteria (Given - When - Then)');
  if (story.acceptanceCriteria.length > 0) {
    for (const ac of story.acceptanceCriteria) {
      lines.push(`- [ ] ${ac}`);
    }
  } else {
    lines.push('- [ ] Feature functions as described without regressions.');
  }
  lines.push('');

  if ((story.figmaReferences?.length ?? 0) > 0 || figmaList.length > 0) {
    lines.push('## 3. Figma Design Specifications');
    for (const ref of story.figmaReferences ?? []) {
      lines.push(`- **Design Reference:** ${ref}`);
    }
    for (const fig of figmaList) {
      lines.push('', `### File: ${fig.fileName}`, `Link: ${fig.rawUrl}`);
      for (const frame of fig.frames) {
        lines.push(`#### Frame: ${frame.name} (\`${frame.nodeId}\`)`);
        if (frame.textNodes && frame.textNodes.length > 0) {
          lines.push('- **UI Copy Text:**');
          for (const txt of frame.textNodes) {
            lines.push(`  - \`${txt}\``);
          }
        }
      }
    }
    lines.push('');
  }

  if ((story.apiSpecs && story.apiSpecs.length > 0) || apiContract) {
    lines.push('## 4. API & Data Contract');
    if (story.apiSpecs && story.apiSpecs.length > 0) {
      for (const api of story.apiSpecs) {
        lines.push(`- \`${api}\``);
      }
      lines.push('');
    }
    if (apiContract?.markdown) {
      lines.push(apiContract.markdown, '');
    }
  }

  lines.push('## 5. Technical Implementation Details');
  if (story.technicalNotes.length > 0) {
    for (const note of story.technicalNotes) {
      lines.push(`- ${note}`);
    }
  } else {
    lines.push('- Follow repository conventions and add unit tests.');
  }
  if (story.suggestedFiles && story.suggestedFiles.length > 0) {
    lines.push('', '**Suggested Files:**');
    for (const f of story.suggestedFiles) {
      lines.push(`- \`${f}\``);
    }
  }
  lines.push('');

  lines.push('## 6. AI Agent Execution Prompt');
  lines.push('```markdown', story.aiPrompt, '```', '');

  return lines.join('\n');
}

export function buildMasterExecutionPlan(params: {
  issueKey: string;
  stories: StorySpec[];
  jira?: JiraIssue;
  confluence?: ConfluencePage;
}): string {
  const { issueKey, stories, jira, confluence } = params;
  const lines: string[] = [];

  lines.push(`# Master Execution Plan — ${issueKey}`, '');
  if (jira) {
    lines.push(`- **Jira Summary:** ${jira.summary}`);
    lines.push(`- **Issue Type:** ${jira.issueType} | **Status:** ${jira.status} | **Priority:** ${jira.priority}`);
  }
  if (confluence) {
    lines.push(`- **Confluence PRD:** [${confluence.title}](${confluence.url})`);
  }
  lines.push(`- **Total Atomic Stories:** ${stories.length}`, '');

  lines.push('| # | Story ID | Category | Title | Spec File |');
  lines.push('|---|----------|----------|-------|-----------|');
  for (const s of stories) {
    const filename = `${String(s.storyNumber).padStart(2, '0')}-${sanitizeFilename(s.title)}.md`;
    lines.push(`| ${s.storyNumber} | \`${s.id}\` | \`${s.category}\` | ${s.title} | [${filename}](./${filename}) |`);
  }
  lines.push('');

  return lines.join('\n');
}

export async function writeSpecFiles(params: {
  outputDir: string;
  issueKey: string;
  stories: StorySpec[];
  jira?: JiraIssue;
  confluence?: ConfluencePage;
  figmaList?: FigmaMetadata[];
  apiContract?: ApiContractSummary;
}): Promise<{ jobDir: string; masterPlanPath: string; masterPlanMarkdown: string }> {
  const { outputDir, issueKey, stories, jira, confluence, figmaList = [], apiContract } = params;
  const jobDir = resolve(outputDir, issueKey);
  await mkdir(jobDir, { recursive: true });

  for (const story of stories) {
    const md = buildStoryMarkdown({ issueKey, story, jira, confluence, figmaList, apiContract });
    story.markdownContent = md;

    const filename = `${String(story.storyNumber).padStart(2, '0')}-${sanitizeFilename(story.title)}.md`;
    const filePath = join(jobDir, filename);
    story.filePath = filePath;
    await writeFile(filePath, md, 'utf8');
  }

  const masterPlanMarkdown = buildMasterExecutionPlan({ issueKey, stories, jira, confluence });
  const masterPlanPath = join(jobDir, '00-MASTER-EXECUTION-PLAN.md');
  await writeFile(masterPlanPath, masterPlanMarkdown, 'utf8');

  return { jobDir, masterPlanPath, masterPlanMarkdown };
}
