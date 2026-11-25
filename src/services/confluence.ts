import type { ConfluencePage, SpecraftConfig } from '../types.js';
import { extractFigmaUrls, htmlToMarkdown } from '../utils/url-extractor.js';

function extractPageId(input: string): string | null {
  if (/^\d+$/.test(input.trim())) return input.trim();
  const queryMatch = input.match(/[?&]pageId=(\d+)/);
  if (queryMatch) return queryMatch[1];
  const pathMatch = input.match(/\/pages\/(\d+)/);
  if (pathMatch) return pathMatch[1];
  return null;
}

/**
 * Retrieves a Confluence page by pageId, display URL, or title.
 */
export async function fetchConfluencePage(
  config: SpecraftConfig,
  pageUrlOrId: string,
): Promise<ConfluencePage> {
  if (!config.confluenceBaseUrl) {
    throw new Error(
      'Confluence base URL is not configured (set CONFLUENCE_BASE_URL or config.confluenceBaseUrl)',
    );
  }

  const baseUrl = config.confluenceBaseUrl.replace(/\/+$/, '');
  let apiUrl: string;

  const displayMatch = pageUrlOrId.match(/\/display\/([^/?#]+)\/([^/?#]+)/);
  if (displayMatch) {
    const spaceKey = displayMatch[1];
    const title = decodeURIComponent(displayMatch[2]).replace(/\+/g, ' ');
    apiUrl = `${baseUrl}/rest/api/content?spaceKey=${encodeURIComponent(spaceKey)}&title=${encodeURIComponent(title)}&expand=body.storage,space,version`;
  } else {
    const pageId = extractPageId(pageUrlOrId);
    if (pageId) {
      apiUrl = `${baseUrl}/rest/api/content/${pageId}?expand=body.storage,space,version`;
    } else {
      apiUrl = `${baseUrl}/rest/api/content?title=${encodeURIComponent(pageUrlOrId)}&expand=body.storage,space`;
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (config.confluenceUsername && config.confluencePassword) {
    const basic = Buffer.from(`${config.confluenceUsername}:${config.confluencePassword}`).toString(
      'base64',
    );
    headers.Authorization = `Basic ${basic}`;
  } else if (
    config.confluenceToken?.startsWith('JSESSIONID=') ||
    config.confluenceToken?.includes(';')
  ) {
    headers.Cookie = config.confluenceToken;
  } else if (config.confluenceToken) {
    headers.Authorization = `Bearer ${config.confluenceToken}`;
  }

  const res = await fetch(apiUrl, { headers, signal: AbortSignal.timeout(25_000) });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Confluence returned ${res.status}: ${body}`);
  }

  let raw = (await res.json()) as Record<string, unknown>;
  if (Array.isArray(raw.results) && raw.results.length > 0) {
    raw = raw.results[0] as Record<string, unknown>;
  }

  const id = typeof raw.id === 'string' ? raw.id : '';
  const title = typeof raw.title === 'string' ? raw.title : 'Confluence Page';
  const spaceObj = raw.space as { key?: string } | undefined;
  const bodyObj = raw.body as { storage?: { value?: string } } | undefined;
  const htmlContent = bodyObj?.storage?.value ?? '';

  return {
    id,
    title,
    spaceKey: spaceObj?.key ?? '',
    url: pageUrlOrId.startsWith('http') ? pageUrlOrId : `${baseUrl}/pages/viewpage.action?pageId=${id}`,
    content: htmlToMarkdown(htmlContent),
    figmaUrls: extractFigmaUrls(htmlContent),
  };
}
