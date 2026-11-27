import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  compileSpec,
  extractConfluenceUrls,
  extractFigmaUrls,
  htmlToMarkdown,
  parseFigmaUrl,
} from './index.js';

test('extractFigmaUrls and parseFigmaUrl parse design links', () => {
  const text = 'See design https://www.figma.com/design/abc123XYZ/App?node-id=10-42.';
  const urls = extractFigmaUrls(text);
  assert.deepEqual(urls, ['https://www.figma.com/design/abc123XYZ/App?node-id=10-42']);
  const parsed = parseFigmaUrl(urls[0]);
  assert.equal(parsed.fileKey, 'abc123XYZ');
  assert.deepEqual(parsed.nodeIds, ['10:42']);
});

test('extractConfluenceUrls and htmlToMarkdown extract links and text', () => {
  const urls = extractConfluenceUrls('PRD: https://wiki.example.com/pages/viewpage.action?pageId=9988');
  assert.deepEqual(urls, ['https://wiki.example.com/pages/viewpage.action?pageId=9988']);
  const md = htmlToMarkdown('<h2>Title</h2><p>Hello <strong>world</strong></p><ul><li>Item 1</li></ul>');
  assert.match(md, /## Title/);
  assert.match(md, /\*\*world\*\*/);
  assert.match(md, /- Item 1/);
});

test('compileSpec works in offline rawRequirement mode and writes markdown files', async () => {
  const tempDir = await mkdtemp(join(tmpdir(), 'specraft-lite-'));
  try {
    const result = await compileSpec({
      issueKey: 'TEST-101',
      rawRequirement: [
        'Build a login page UI with email/password form and API endpoint /api/login.',
        '- Validate email format',
        '- Return JWT token on success',
        'Design: https://www.figma.com/design/xyz987/Login?node-id=1-2',
      ].join('\n'),
      config: { outputDir: tempDir },
    });

    assert.equal(result.issueKey, 'TEST-101');
    assert.ok(result.stories.length >= 1);
    assert.equal(result.figma.length, 1);
    assert.ok(result.masterPlanPath);

    const masterPlan = await readFile(result.masterPlanPath!, 'utf8');
    assert.match(masterPlan, /Master Execution Plan — TEST-101/);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('compileSpec parses Postman Collection JSON into apiContract and stories', async () => {
  const postmanJson = JSON.stringify({
    info: { name: 'Orders API' },
    item: [
      {
        name: 'Create Order',
        request: {
          method: 'POST',
          url: { path: ['api', 'v1', 'orders'] },
          body: { raw: '{"itemId": 1}' },
        },
      },
    ],
  });

  const result = await compileSpec({
    issueKey: 'ORD-10',
    apiContract: postmanJson,
    writeFiles: false,
  });

  assert.equal(result.apiContract?.title, 'Orders API');
  assert.deepEqual(result.apiContract?.endpoints, ['POST /api/v1/orders']);
  assert.ok(result.stories.some((s) => s.markdownContent?.includes('POST /api/v1/orders')));
});
