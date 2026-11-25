import type { JiraIssue, SpecraftConfig } from '../types.js';
import { extractConfluenceUrls, extractFigmaUrls } from '../utils/url-extractor.js';

/**
 * Fetches an issue from Jira Server / Data Center REST API (/rest/api/2/issue/{key}).
 */
export async function fetchJiraIssue(config: SpecraftConfig, issueKey: string): Promise<JiraIssue> {
  if (!config.jiraBaseUrl) {
    throw new Error('Jira base URL is not configured (set JIRA_BASE_URL or config.jiraBaseUrl)');
  }

  const baseUrl = config.jiraBaseUrl.replace(/\/+$/, '');
  const apiUrl = `${baseUrl}/rest/api/2/issue/${encodeURIComponent(issueKey)}?expand=renderedFields`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (config.jiraUsername && config.jiraApiToken) {
    const basic = Buffer.from(`${config.jiraUsername}:${config.jiraApiToken}`).toString('base64');
    headers.Authorization = `Basic ${basic}`;
  } else if (config.jiraApiToken) {
    headers.Authorization = `Bearer ${config.jiraApiToken}`;
  }

  const res = await fetch(apiUrl, { headers, signal: AbortSignal.timeout(20_000) });
  if (res.status === 404) {
    throw new Error(`Issue ${issueKey} not found in Jira`);
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Jira returned status ${res.status}: ${body}`);
  }

  const raw = (await res.json()) as { fields?: Record<string, unknown> };
  const fields = raw.fields;
  if (!fields) {
    throw new Error('Invalid Jira response: missing fields');
  }

  const summary = typeof fields.summary === 'string' ? fields.summary : issueKey;
  const description =
    typeof fields.description === 'string'
      ? fields.description
      : fields.description
        ? JSON.stringify(fields.description)
        : '';

  const statusObj = fields.status as { name?: string } | undefined;
  const typeObj = fields.issuetype as { name?: string } | undefined;
  const priorityObj = fields.priority as { name?: string } | undefined;
  const assigneeObj = fields.assignee as { displayName?: string; name?: string } | undefined;

  const comments: string[] = [];
  const commentContainer = fields.comment as { comments?: Array<{ body?: string }> } | undefined;
  if (Array.isArray(commentContainer?.comments)) {
    for (const c of commentContainer.comments) {
      if (typeof c.body === 'string' && c.body.trim()) {
        comments.push(c.body);
      }
    }
  }

  const combinedText = [summary, description, ...comments].join('\n');

  return {
    key: issueKey,
    summary,
    description,
    issueType: typeObj?.name ?? 'Story',
    status: statusObj?.name ?? 'Unknown',
    priority: priorityObj?.name ?? 'Medium',
    assignee: assigneeObj?.displayName ?? assigneeObj?.name,
    comments,
    figmaUrls: extractFigmaUrls(combinedText),
    confluenceUrls: extractConfluenceUrls(combinedText),
  };
}
