import type { FigmaFrame, FigmaMetadata, SpecraftConfig } from '../types.js';

export function parseFigmaUrl(rawUrl: string): { fileKey: string; nodeIds: string[] } {
  try {
    const u = new URL(rawUrl);
    const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
    const fileKey = parts.length >= 2 && (parts[0] === 'file' || parts[0] === 'design') ? parts[1] : '';
    const nodeIdParam = u.searchParams.get('node-id');
    const nodeIds = nodeIdParam ? [nodeIdParam.replace(/-/g, ':')] : [];
    return { fileKey, nodeIds };
  } catch {
    return { fileKey: '', nodeIds: [] };
  }
}

function extractTextsFromNode(node: Record<string, unknown>, out: string[] = []): string[] {
  if (node.type === 'TEXT' && typeof node.characters === 'string' && node.characters.trim()) {
    out.push(node.characters.trim());
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      if (child && typeof child === 'object') {
        extractTextsFromNode(child as Record<string, unknown>, out);
      }
    }
  }
  return out;
}

/**
 * Retrieves Figma file or node metadata via Figma REST API.
 * Falls back to parsed URL metadata when figmaToken is not configured.
 */
export async function fetchFigmaMetadata(
  config: SpecraftConfig,
  rawUrl: string,
): Promise<FigmaMetadata> {
  const { fileKey, nodeIds } = parseFigmaUrl(rawUrl);
  if (!fileKey) {
    throw new Error(`Could not extract Figma file key from URL: ${rawUrl}`);
  }

  if (!config.figmaToken) {
    return {
      fileKey,
      fileName: `Figma Design (${fileKey})`,
      rawUrl,
      frames: [
        {
          nodeId: nodeIds.join(',') || 'root',
          name: 'Linked Frame',
          type: 'FRAME',
          description: 'Design reference linked in requirement (set FIGMA_TOKEN for full frame extraction)',
        },
      ],
    };
  }

  const apiUrl =
    nodeIds.length > 0
      ? `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${encodeURIComponent(nodeIds.join(','))}`
      : `https://api.figma.com/v1/files/${fileKey}?depth=2`;

  const res = await fetch(apiUrl, {
    headers: { 'X-Figma-Token': config.figmaToken },
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Figma returned status ${res.status}: ${body}`);
  }

  const raw = (await res.json()) as Record<string, unknown>;
  const fileName = typeof raw.name === 'string' ? raw.name : `Figma File ${fileKey}`;
  const frames: FigmaFrame[] = [];

  const nodes = raw.nodes as Record<string, { document?: Record<string, unknown> }> | undefined;
  if (nodes) {
    for (const [nodeId, val] of Object.entries(nodes)) {
      const doc = val?.document;
      if (!doc) continue;
      frames.push({
        nodeId,
        name: typeof doc.name === 'string' ? doc.name : nodeId,
        type: typeof doc.type === 'string' ? doc.type : 'FRAME',
        textNodes: extractTextsFromNode(doc).slice(0, 30),
      });
    }
  } else if (raw.document && typeof raw.document === 'object') {
    const doc = raw.document as { children?: Array<Record<string, unknown>> };
    for (const page of doc.children ?? []) {
      const pageChildren = Array.isArray(page.children) ? page.children : [];
      for (const child of pageChildren.slice(0, 10)) {
        const c = child as Record<string, unknown>;
        frames.push({
          nodeId: typeof c.id === 'string' ? c.id : '',
          name: typeof c.name === 'string' ? c.name : 'Frame',
          type: typeof c.type === 'string' ? c.type : 'FRAME',
        });
      }
    }
  }

  return { fileKey, fileName, frames, rawUrl };
}
