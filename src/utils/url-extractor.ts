const FIGMA_URL_REGEX = /https?:\/\/(?:www\.)?figma\.com\/(?:file|design)\/[A-Za-z0-9]+[^\s)"'<>]*/g;
const CONFLUENCE_URL_REGEX =
  /https?:\/\/[^\s)"'<>]+(?:\/display\/[^\s)"'<>]+|\/pages\/viewpage\.action\?pageId=\d+|\/pages\/\d+[^\s)"'<>]*)/g;

/**
 * Extracts unique Figma design/file URLs from raw text or HTML.
 */
export function extractFigmaUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(FIGMA_URL_REGEX) ?? [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;]+$/, ''))));
}

/**
 * Extracts unique Confluence URLs from raw text or HTML.
 */
export function extractConfluenceUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(CONFLUENCE_URL_REGEX) ?? [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;]+$/, ''))));
}

/**
 * Lightweight converter from Confluence storage XHTML to readable Markdown.
 */
export function htmlToMarkdown(html: string): string {
  if (!html) return '';
  let md = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, '\n#### $1\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi, '| $1 ')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<[^>]+>/g, '');

  md = md
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n');

  return md.trim();
}
