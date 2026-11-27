export type StoryCategory = 'frontend' | 'backend' | 'fullstack' | 'bugfix';

export interface SpecraftConfig {
  jiraBaseUrl?: string;
  jiraUsername?: string;
  jiraApiToken?: string;
  confluenceBaseUrl?: string;
  confluenceUsername?: string;
  confluencePassword?: string;
  confluenceToken?: string;
  figmaToken?: string;
  geminiApiKey?: string;
  geminiModel?: string;
  outputDir?: string;
}

export interface JiraIssue {
  key: string;
  summary: string;
  description: string;
  issueType: string;
  status: string;
  priority: string;
  assignee?: string;
  comments: string[];
  figmaUrls: string[];
  confluenceUrls: string[];
}

export interface ConfluencePage {
  id: string;
  title: string;
  spaceKey: string;
  url: string;
  content: string;
  figmaUrls: string[];
}

export interface FigmaFrame {
  nodeId: string;
  name: string;
  type: string;
  imageUrl?: string;
  textNodes?: string[];
  description?: string;
}

export interface FigmaMetadata {
  fileKey: string;
  fileName: string;
  frames: FigmaFrame[];
  rawUrl: string;
}

export interface StorySpec {
  id: string;
  storyNumber: number;
  title: string;
  summary: string;
  category: StoryCategory;
  acceptanceCriteria: string[];
  technicalNotes: string[];
  apiSpecs?: string[];
  figmaReferences?: string[];
  suggestedFiles?: string[];
  aiPrompt: string;
  markdownContent?: string;
  filePath?: string;
}

export interface ApiContractSummary {
  title: string;
  endpoints: string[];
  markdown: string;
}

export interface ProgressEvent {
  step: string;
  progress: number;
  message: string;
}

export interface CompileOptions {
  /** Jira issue key (e.g. "PROJ-123"). Optional if rawRequirement is provided. */
  issueKey?: string;
  /** Optional Confluence URL or page ID to include. */
  confluenceUrl?: string;
  /** Optional raw requirement text (for offline/direct mode without Jira). */
  rawRequirement?: string;
  /** Optional Figma URLs to extract design metadata from. */
  figmaUrls?: string[];
  /** Optional API contract (Postman/OpenAPI JSON string, local .json path, or Confluence URL). */
  apiContract?: string;
  /** Configuration overrides (merged with env and specraft.config.json). */
  config?: SpecraftConfig;
  /** Write generated markdown files to disk (default: true). */
  writeFiles?: boolean;
  /** Optional progress callback for CLI or SSE streaming. */
  onProgress?: (event: ProgressEvent) => void;
}

export interface CompileResult {
  issueKey: string;
  jiraIssue?: JiraIssue;
  confluencePage?: ConfluencePage;
  apiContract?: ApiContractSummary;
  figma: FigmaMetadata[];
  stories: StorySpec[];
  masterPlanMarkdown: string;
  outputDir?: string;
  masterPlanPath?: string;
}
