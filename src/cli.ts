#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { compileSpec } from './compiler.js';
import { startUiServer } from './server.js';

const HELP_TEXT = `
specraft-lite — Lightweight AI Engineering Spec Compiler

Usage:
  specraft-lite <JIRA-KEY> [options]
  specraft-lite --text "<requirement>" [options]
  specraft-lite --ui [--port 4321]

Options:
  -c, --confluence <url|id>   Confluence page URL or ID
  -a, --api <path|url|json>   API contract (Postman/OpenAPI .json path, JSON, or Confluence URL)
  -f, --figma <url>           Figma design URL (repeatable)
  -t, --text <requirement>    Raw requirement text (offline/direct mode)
  -o, --out <dir>             Output directory (default: ./generated_specs)
      --ui                    Start simple local HTML UI
      --port <number>         Port for --ui server (default: 4321)
      --no-write              Compile in memory without writing .md files
      --json                  Print full JSON result to stdout
  -h, --help                  Show this help message

Environment Variables (or .env / specraft.config.json):
  JIRA_BASE_URL, JIRA_API_TOKEN, JIRA_USERNAME
  CONFLUENCE_BASE_URL, CONFLUENCE_TOKEN, CONFLUENCE_USERNAME, CONFLUENCE_PASSWORD
  FIGMA_TOKEN, GEMINI_API_KEY, GEMINI_MODEL, OUTPUT_DIR
`;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      confluence: { type: 'string', short: 'c' },
      api: { type: 'string', short: 'a' },
      figma: { type: 'string', short: 'f', multiple: true },
      text: { type: 'string', short: 't' },
      out: { type: 'string', short: 'o' },
      ui: { type: 'boolean', default: false },
      port: { type: 'string', default: '4321' },
      'no-write': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(HELP_TEXT.trim());
    return;
  }

  if (values.ui) {
    const port = Number.parseInt(values.port, 10) || 4321;
    await startUiServer(port);
    return;
  }

  const issueKey = positionals[0];
  if (!issueKey && !values.confluence && !values.text && !values.api) {
    console.log(HELP_TEXT.trim());
    process.exitCode = 1;
    return;
  }

  const result = await compileSpec({
    issueKey,
    confluenceUrl: values.confluence,
    apiContract: values.api,
    figmaUrls: values.figma,
    rawRequirement: values.text,
    writeFiles: !values['no-write'],
    config: values.out ? { outputDir: values.out } : undefined,
    onProgress: values.json
      ? undefined
      : (ev) => {
          console.log(`[${String(ev.progress).padStart(3)}%] ${ev.message}`);
        },
  });

  if (values.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log('');
  console.log(`Issue Key : ${result.issueKey}`);
  console.log(`Stories   : ${result.stories.length}`);
  if (result.outputDir) {
    console.log(`Output Dir: ${result.outputDir}`);
  }
  for (const s of result.stories) {
    console.log(`  - [${s.id}] (${s.category}) ${s.title}`);
  }
}

main().catch((err) => {
  console.error('Error:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
