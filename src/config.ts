import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SpecraftConfig } from './types.js';

function parseDotEnv(content: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

/**
 * Loads configuration from (in order of precedence):
 * 1. Explicit overrides
 * 2. Environment variables / .env file in cwd
 * 3. specraft.config.json in cwd
 */
export function loadConfig(overrides: SpecraftConfig = {}, cwd = process.cwd()): SpecraftConfig {
  let fileConfig: SpecraftConfig = {};
  const configJsonPath = resolve(cwd, 'specraft.config.json');
  if (existsSync(configJsonPath)) {
    try {
      fileConfig = JSON.parse(readFileSync(configJsonPath, 'utf8')) as SpecraftConfig;
    } catch {
      // Ignore malformed optional config file
    }
  }

  let dotEnv: Record<string, string> = {};
  const envPath = resolve(cwd, '.env');
  if (existsSync(envPath)) {
    try {
      dotEnv = parseDotEnv(readFileSync(envPath, 'utf8'));
    } catch {
      // Ignore unreadable .env
    }
  }

  const getEnv = (key: string): string | undefined => process.env[key] || dotEnv[key] || undefined;

  return {
    jiraBaseUrl: overrides.jiraBaseUrl ?? getEnv('JIRA_BASE_URL') ?? fileConfig.jiraBaseUrl,
    jiraUsername: overrides.jiraUsername ?? getEnv('JIRA_USERNAME') ?? fileConfig.jiraUsername,
    jiraApiToken: overrides.jiraApiToken ?? getEnv('JIRA_API_TOKEN') ?? fileConfig.jiraApiToken,
    confluenceBaseUrl:
      overrides.confluenceBaseUrl ?? getEnv('CONFLUENCE_BASE_URL') ?? fileConfig.confluenceBaseUrl,
    confluenceUsername:
      overrides.confluenceUsername ?? getEnv('CONFLUENCE_USERNAME') ?? fileConfig.confluenceUsername,
    confluencePassword:
      overrides.confluencePassword ?? getEnv('CONFLUENCE_PASSWORD') ?? fileConfig.confluencePassword,
    confluenceToken:
      overrides.confluenceToken ?? getEnv('CONFLUENCE_TOKEN') ?? fileConfig.confluenceToken,
    figmaToken: overrides.figmaToken ?? getEnv('FIGMA_TOKEN') ?? fileConfig.figmaToken,
    geminiApiKey: overrides.geminiApiKey ?? getEnv('GEMINI_API_KEY') ?? fileConfig.geminiApiKey,
    geminiModel:
      overrides.geminiModel ?? getEnv('GEMINI_MODEL') ?? fileConfig.geminiModel ?? 'gemini-2.5-flash',
    outputDir: overrides.outputDir ?? getEnv('OUTPUT_DIR') ?? fileConfig.outputDir ?? './generated_specs',
  };
}
