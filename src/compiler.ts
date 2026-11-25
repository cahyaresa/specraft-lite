import { loadConfig } from './config.js';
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
  CompileOptions,
  CompileResult,
  ConfluencePage,
  FigmaMetadata,
  JiraIssue,
} from './types.js';
import { extractFigmaUrls } from './utils/url-extractor.js';

/**
 * Compiles Jira, Confluence, Figma, or raw requirements into atomic Markdown user stories.
 */
export async function compileSpec(options: CompileOptions): Promise<CompileResult> {
  const config = loadConfig(options.config);
  const emit = options.onProgress ?? (() => {});

  const issueKey = options.issueKey?.trim() || 'LOCAL-SPEC';
  if (!options.issueKey && !options.confluenceUrl && !options.rawRequirement) {
    throw new Error('Provide at least one of: issueKey, confluenceUrl, or rawRequirement');
  }

  let jiraIssue: JiraIssue | undefined;
  let confluencePage: ConfluencePage | undefined;
  const figmaUrlSet = new Set<string>(options.figmaUrls ?? []);

  if (options.issueKey && config.jiraBaseUrl) {
    emit({ step: 'jira', progress: 15, message: `Fetching Jira issue ${issueKey}...` });
    jiraIssue = await fetchJiraIssue(config, issueKey);
    for (const u of jiraIssue.figmaUrls) figmaUrlSet.add(u);
  }

  const confluenceTarget = options.confluenceUrl || jiraIssue?.confluenceUrls[0];
  if (confluenceTarget && config.confluenceBaseUrl) {
    emit({ step: 'confluence', progress: 35, message: 'Fetching Confluence page...' });
    confluencePage = await fetchConfluencePage(config, confluenceTarget);
    for (const u of confluencePage.figmaUrls) figmaUrlSet.add(u);
  }

  if (options.rawRequirement) {
    for (const u of extractFigmaUrls(options.rawRequirement)) figmaUrlSet.add(u);
  }

  const figma: FigmaMetadata[] = [];
  if (figmaUrlSet.size > 0) {
    emit({ step: 'figma', progress: 55, message: `Extracting ${figmaUrlSet.size} Figma reference(s)...` });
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
    });
    emit({ step: 'done', progress: 100, message: `Done! Generated ${stories.length} story spec(s).` });

    return {
      issueKey,
      jiraIssue,
      confluencePage,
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
    figma,
    stories,
    masterPlanMarkdown,
  };
}
