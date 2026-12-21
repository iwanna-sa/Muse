// Millisecond UTC timestamps match published_at(3). The UUID breaks ties within a millisecond.
export type ContentCursor = { publishedAt: string; id: string };
export type ContentCard = ContentCursor & {
  creatorId: string;
  kind: 'idea' | 'case_study' | 'template';
  title: string;
  version: number;
};

function uuid(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
}
function instant(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}
export function parseContentCursor(value: unknown): ContentCursor | undefined {
  if (typeof value !== 'string' || value.length !== 61) return;
  const [publishedAt, id] = value.split('~');
  if (instant(publishedAt) && uuid(id)) return { publishedAt, id };
}
export function contentCursor(card: ContentCursor): string {
  return `${card.publishedAt}~${card.id}`;
}
export function parseContentCard(input: unknown): ContentCard | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return;
  const { id, creatorId, publishedAt, kind, title, version } = input as Record<string, unknown>;
  if (!uuid(id) || !uuid(creatorId) || !instant(publishedAt) ||
      (kind !== 'idea' && kind !== 'case_study' && kind !== 'template') ||
      typeof title !== 'string' || !title.trim() || [...title].length > 160 ||
      typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > 2147483647) return;
  return { id, creatorId, publishedAt, kind, title, version };
}
