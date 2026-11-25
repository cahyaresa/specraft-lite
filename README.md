# specraft-lite

Lightweight AI Engineering Spec Compiler — turns Jira issues, Confluence PRDs, Figma links, or raw requirements into atomic Markdown user stories ready for AI coding agents.

Zero runtime dependencies. Usable as a **Node.js/TypeScript library**, a **CLI**, or a **minimal single-file HTML UI**.

---

## Installation

```bash
npm install specraft-lite
# or run directly via npx
npx specraft-lite --help
```

---

## 1. CLI Usage

```bash
# Compile a Jira issue (uses .env or specraft.config.json)
npx specraft-lite PROJ-123

# Offline / direct requirement mode (no Jira required)
npx specraft-lite PROJ-123 --text "Create /api/login endpoint and login form UI"

# Specify output directory
npx specraft-lite PROJ-123 --out ./specs

# Start minimal HTML UI on http://127.0.0.1:4321
npx specraft-lite --ui
```

---

## 2. Library Usage (ESM / TypeScript)

```ts
import { compileSpec } from 'specraft-lite';

const result = await compileSpec({
  issueKey: 'PROJ-123',
  rawRequirement: 'Build user profile page and GET /api/profile endpoint.',
  writeFiles: true,
  config: {
    outputDir: './generated_specs',
    geminiApiKey: process.env.GEMINI_API_KEY, // optional; falls back to heuristic
  },
});

console.log(result.stories);
```

---

## 3. Configuration

Create a `.env` file (see `.env.example`) or `specraft.config.json` in your working directory:

- `JIRA_BASE_URL`, `JIRA_API_TOKEN`, `JIRA_USERNAME`
- `CONFLUENCE_BASE_URL`, `CONFLUENCE_TOKEN`, `CONFLUENCE_USERNAME`, `CONFLUENCE_PASSWORD`
- `FIGMA_TOKEN`
- `GEMINI_API_KEY`, `GEMINI_MODEL` (optional; heuristic decomposition is used when omitted)
- `OUTPUT_DIR` (default: `./generated_specs`)
