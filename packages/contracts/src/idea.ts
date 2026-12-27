export type IdeaFields = { title: string; description: string; credit: string; original: boolean };
export type IdeaDraft = IdeaFields & { id: string; version: number; hasImage: boolean };
export const blankIdea: IdeaFields = { title: '', description: '', credit: '', original: false };
export function validIdeaInput(op: string, input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const d = input as Record<string, unknown>;
  if (op === 'read') return Object.keys(d).length === 0;
  const existing =
    typeof d.id === 'string' &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(d.id) &&
    Number.isInteger(d.version) &&
    Number(d.version) > 0 &&
    Number(d.version) < 2147483647;
  if (op === 'submit' || op === 'remove-image') return existing && Object.keys(d).length === 2;
  if (
    op !== 'save' ||
    !(existing || (d.id === null && d.version === 0)) ||
    Object.keys(d).length !== 6
  )
    return false;
  return (
    typeof d.original === 'boolean' &&
    typeof d.title === 'string' &&
    !!d.title.trim() &&
    (
      [
        ['title', 160],
        ['description', 700],
        ['credit', 160],
      ] as const
    ).every(([k, n]) => {
      const v = d[k];
      return typeof v === 'string' && [...v].length <= n && !v.includes('\0');
    })
  );
}
