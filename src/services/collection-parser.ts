import type { ApiContractSummary } from '../types.js';

interface ParsedEndpoint {
  method: string;
  path: string;
  summary?: string;
  requestBody?: string;
}

function formatEndpointsMarkdown(title: string, endpoints: ParsedEndpoint[]): string {
  const lines: string[] = [`# API Contract: ${title}`, ''];
  for (const ep of endpoints) {
    lines.push(`### \`${ep.method.toUpperCase()} ${ep.path}\``);
    if (ep.summary) lines.push(ep.summary);
    if (ep.requestBody) {
      lines.push('', '**Request Body:**', '```json', ep.requestBody.slice(0, 1500), '```');
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

function collectPostmanItems(items: unknown[], out: ParsedEndpoint[]): void {
  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as Record<string, unknown>;
    if (Array.isArray(item.item)) {
      collectPostmanItems(item.item, out);
      continue;
    }
    const req = item.request as Record<string, unknown> | undefined;
    if (!req) continue;

    const method = typeof req.method === 'string' ? req.method.toUpperCase() : 'GET';
    let path = '/';
    if (typeof req.url === 'string') {
      path = req.url;
    } else if (req.url && typeof req.url === 'object') {
      const u = req.url as { raw?: string; path?: string[] };
      if (Array.isArray(u.path) && u.path.length > 0) {
        path = '/' + u.path.join('/');
      } else if (typeof u.raw === 'string') {
        path = u.raw;
      }
    }

    let requestBody: string | undefined;
    const body = req.body as { raw?: string } | undefined;
    if (typeof body?.raw === 'string' && body.raw.trim()) {
      requestBody = body.raw.trim();
    }

    out.push({
      method,
      path,
      summary: typeof item.name === 'string' ? item.name : undefined,
      requestBody,
    });
  }
}

function parseOpenApi(root: Record<string, unknown>): ParsedEndpoint[] {
  const endpoints: ParsedEndpoint[] = [];
  const paths = root.paths as Record<string, Record<string, unknown>> | undefined;
  if (!paths || typeof paths !== 'object') return endpoints;

  const httpMethods = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);
  for (const [path, pathObj] of Object.entries(paths)) {
    if (!pathObj || typeof pathObj !== 'object') continue;
    for (const [method, opRaw] of Object.entries(pathObj)) {
      if (!httpMethods.has(method.toLowerCase())) continue;
      const op = (opRaw ?? {}) as Record<string, unknown>;
      endpoints.push({
        method: method.toUpperCase(),
        path,
        summary: typeof op.summary === 'string' ? op.summary : typeof op.description === 'string' ? op.description : undefined,
      });
    }
  }
  return endpoints;
}

/**
 * Parses Postman Collection JSON, OpenAPI/Swagger JSON, generic endpoint JSON,
 * or falls back to raw API contract text/markdown.
 */
export function parseApiContract(input: string, sourceLabel = 'API Contract'): ApiContractSummary {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('API contract input is empty');
  }

  try {
    const root = JSON.parse(trimmed) as unknown;
    const endpoints: ParsedEndpoint[] = [];
    let title = sourceLabel;

    if (Array.isArray(root)) {
      for (const entry of root) {
        if (!entry || typeof entry !== 'object') continue;
        const e = entry as Record<string, unknown>;
        const method = String(e.method ?? 'GET').toUpperCase();
        const path = String(e.path ?? e.url ?? e.endpoint ?? '/');
        endpoints.push({
          method,
          path,
          summary: typeof e.summary === 'string' ? e.summary : typeof e.name === 'string' ? e.name : undefined,
          requestBody: e.requestBody ? JSON.stringify(e.requestBody, null, 2) : undefined,
        });
      }
    } else if (root && typeof root === 'object') {
      const obj = root as Record<string, unknown>;
      const info = obj.info as { name?: string; title?: string } | undefined;
      title = info?.name ?? info?.title ?? sourceLabel;

      if (obj.paths && typeof obj.paths === 'object') {
        endpoints.push(...parseOpenApi(obj));
      } else if (Array.isArray(obj.item)) {
        collectPostmanItems(obj.item, endpoints);
      } else if (Array.isArray(obj.endpoints)) {
        for (const entry of obj.endpoints) {
          if (!entry || typeof entry !== 'object') continue;
          const e = entry as Record<string, unknown>;
          endpoints.push({
            method: String(e.method ?? 'GET').toUpperCase(),
            path: String(e.path ?? e.url ?? '/'),
            summary: typeof e.summary === 'string' ? e.summary : undefined,
          });
        }
      }
    }

    if (endpoints.length === 0) {
      return {
        title,
        endpoints: [],
        markdown: `\`\`\`json\n${trimmed.slice(0, 6000)}\n\`\`\``,
      };
    }

    const signatures = Array.from(
      new Set(endpoints.map((e) => `${e.method.toUpperCase()} ${e.path}`)),
    );

    return {
      title,
      endpoints: signatures,
      markdown: formatEndpointsMarkdown(title, endpoints),
    };
  } catch {
    return {
      title: sourceLabel,
      endpoints: [],
      markdown: trimmed,
    };
  }
}
