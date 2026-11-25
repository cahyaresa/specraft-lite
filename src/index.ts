export { compileSpec } from './compiler.js';
export { loadConfig } from './config.js';
export { fetchJiraIssue } from './services/jira.js';
export { fetchConfluencePage } from './services/confluence.js';
export { fetchFigmaMetadata, parseFigmaUrl } from './services/figma.js';
export { decomposeStories } from './services/decomposer.js';
export {
  buildMasterExecutionPlan,
  buildStoryMarkdown,
  writeSpecFiles,
} from './services/markdown.js';
export {
  extractConfluenceUrls,
  extractFigmaUrls,
  htmlToMarkdown,
} from './utils/url-extractor.js';
export type {
  CompileOptions,
  CompileResult,
  ConfluencePage,
  FigmaFrame,
  FigmaMetadata,
  JiraIssue,
  ProgressEvent,
  SpecraftConfig,
  StoryCategory,
  StorySpec,
} from './types.js';
