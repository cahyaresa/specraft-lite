import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { loadConfig } from './config.js';
import { parseApiContract } from './services/collection-parser.js';
import { fetchConfluencePage } from './services/confluence.js';
import { decomposeStories } from './services/decomposer.js';
import { fetchFigmaMetadata } from './services/figma.js';
import { fetchJiraIssue } from './services/jira.js';
import {
  buildMasterExecutionPlan,
  buildStoryMarkdown,
  writeSpecFiles,
} from './services/markdown.js';
import type {
  ApiContractSummary,
  CompileOptions,
  CompileResult,
  ConfluencePage,
  FigmaMetadata,
  JiraIssue,
} from './types.js';
import { extractFigmaUrls } from './utils/url-extractor.js';

/**
 * Compiles Jira, Confluence, Figma, API contract, or raw requirements into atomic Markdown user stories.
 */
export async function compileSpec(options: CompileOptions): Promise<CompileResult> {
  const config = loadConfig(options.config);
  const emit = options.onProgress ?? (() => {});

  const issueKey = options.issueKey?.trim() || 'LOCAL-SPEC';
  if (!options.issueKey && !options.confluenceUrl && !options.rawRequirement && !options.apiContract) {
    throw new Error('Provide at least one of: issueKey, confluenceUrl, apiContract, or rawRequirement');
  }

  let jiraIssue: JiraIssue | undefined;
  let confluencePage: ConfluencePage | undefined;
  let apiContract: ApiContractSummary | undefined;
  const figmaUrlSet = new Set<string>(options.figmaUrls ?? []);

  if (options.issueKey && config.jiraBaseUrl) {
    emit({ step: 'jira', progress: 15, message: `Fetching Jira issue ${issueKey}...` });
    jiraIssue = await fetchJiraIssue(config, issueKey);
    for (const u of jiraIssue.figmaUrls) figmaUrlSet.add(u);
  }

  const confluenceTarget = options.confluenceUrl || jiraIssue?.confluenceUrls[0];
  if (confluenceTarget && config.confluenceBaseUrl) {
    emit({ step: 'confluence', progress: 30, message: 'Fetching Confluence page...' });
    confluencePage = await fetchConfluencePage(config, confluenceTarget);
    for (const u of confluencePage.figmaUrls) figmaUrlSet.add(u);
  }

  if (options.apiContract?.trim()) {
    emit({ step: 'apiContract', progress: 45, message: 'Parsing API contract / collection...' });
    const rawApi = options.apiContract.trim();
    if (/^https?:\/\//i.test(rawApi) && config.confluenceBaseUrl) {
      const apiPage = await fetchConfluencePage(config, rawApi);
      apiContract = {
        title: apiPage.title,
        endpoints: [],
        markdown: apiPage.content,
      };
    } else if (!rawApi.startsWith('{') && !rawApi.startsWith('[') && existsSync(rawApi)) {
      const fileContent = await readFile(rawApi, 'utf8');
      apiContract = parseApiContract(fileContent, basename(rawApi));
    } else {
      apiContract = parseApiContract(rawApi);
    }
  }

  if (options.rawRequirement) {
    for (const u of extractFigmaUrls(options.rawRequirement)) figmaUrlSet.add(u);
  }

  const figma: FigmaMetadata[] = [];
  if (figmaUrlSet.size > 0) {
    emit({ step: 'figma', progress: 60, message: `Extracting ${figmaUrlSet.size} Figma reference(s)...` });
    for (const url of figmaUrlSet) {
      try {
        figma.push(await fetchFigmaMetadata(config, url));
      } catch {
        // Non-fatal: continue even if a Figma link is inaccessible
      }
    }
  }

  emit({
    step: 'decompose',
    progress: 75,
    message: config.geminiApiKey
      ? 'Decomposing requirements with Gemini...'
      : 'Decomposing requirements with built-in heuristic...',
  });

  const stories = await decomposeStories({
    config,
    issueKey,
    jira: jiraIssue,
    confluence: confluencePage,
    figmaList: figma,
    rawRequirement: options.rawRequirement,
    apiContract,
  });

  const shouldWrite = options.writeFiles ?? true;
  if (shouldWrite) {
    emit({ step: 'write', progress: 90, message: 'Writing Markdown specification files...' });
    const written = await writeSpecFiles({
      outputDir: config.outputDir || './generated_specs',
      issueKey,
      stories,
      jira: jiraIssue,
      confluence: confluencePage,
      figmaList: figma,
      apiContract,
    });
    emit({ step: 'done', progress: 100, message: `Done! Generated ${stories.length} story spec(s).` });

    return {
      issueKey,
      jiraIssue,
      confluencePage,
      apiContract,
      figma,
      stories,
      masterPlanMarkdown: written.masterPlanMarkdown,
      outputDir: written.jobDir,
      masterPlanPath: written.masterPlanPath,
    };
  }

  for (const story of stories) {
    story.markdownContent = buildStoryMarkdown({
      issueKey,
      story,
      jira: jiraIssue,
      confluence: confluencePage,
      figmaList: figma,
      apiContract,
    });
  }
  const masterPlanMarkdown = buildMasterExecutionPlan({
    issueKey,
    stories,
    jira: jiraIssue,
    confluence: confluencePage,
  });

  emit({ step: 'done', progress: 100, message: `Done! Compiled ${stories.length} story spec(s).` });

  return {
    issueKey,
    jiraIssue,
    confluencePage,
    apiContract,
    figma,
    stories,
    masterPlanMarkdown,
  };
}
