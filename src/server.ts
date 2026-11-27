import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileSpec } from './compiler.js';
import { loadConfig } from './config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_HTML_PATH = resolve(__dirname, '../public/index.html');

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return (raw ? JSON.parse(raw) : {}) as T;
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

export async function startUiServer(port = 4321): Promise<void> {
  const html = await readFile(PUBLIC_HTML_PATH, 'utf8');

  const server = createServer(async (req, res) => {
    const url = req.url?.split('?')[0] ?? '/';

    if (req.method === 'GET' && url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (req.method === 'GET' && url === '/api/status') {
      const cfg = loadConfig();
      sendJson(res, 200, {
        jiraConfigured: Boolean(cfg.jiraBaseUrl),
        confluenceConfigured: Boolean(cfg.confluenceBaseUrl),
        figmaConfigured: Boolean(cfg.figmaToken),
        geminiConfigured: Boolean(cfg.geminiApiKey),
        outputDir: cfg.outputDir,
      });
      return;
    }

    if (req.method === 'POST' && url === '/api/compile') {
      try {
        const body = await readJsonBody<{
          issueKey?: string;
          confluenceUrl?: string;
          apiContract?: string;
          figmaUrl?: string;
          rawRequirement?: string;
          writeFiles?: boolean;
        }>(req);

        const result = await compileSpec({
          issueKey: body.issueKey?.trim() || undefined,
          confluenceUrl: body.confluenceUrl?.trim() || undefined,
          apiContract: body.apiContract?.trim() || undefined,
          figmaUrls: body.figmaUrl?.trim() ? [body.figmaUrl.trim()] : undefined,
          rawRequirement: body.rawRequirement?.trim() || undefined,
          writeFiles: body.writeFiles ?? true,
        });

        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, {
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  });

  await new Promise<void>((resolveListen) => {
    server.listen(port, '127.0.0.1', () => {
      console.log(`SpeCraft Lite UI running at http://127.0.0.1:${port}`);
      resolveListen();
    });
  });
}
