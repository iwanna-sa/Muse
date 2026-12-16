// Session only. There is no credential, storage or network adapter.
import { fixtures, paths, results, type Role, type Idea, type Route } from './navigation.ts';
import type { Locale } from './index.ts';
export type Editor = 'idea' | 'study' | 'template' | 'resource';
export function editor(name: string): name is Editor {
  return ['idea', 'study', 'template', 'resource'].includes(name);
}
type Draft = { id: number; kind: Editor; fields: string[] };
type Mark = { id: string; collection: string };
export type Journey = { role: Role; saved: Mark[]; drafts: Draft[] };
export type JourneyEvent =
  | { type: 'role'; role: Role }
  | ({ type: 'save' } & Mark)
  | { type: 'remove'; id: string }
  | { type: 'draft'; kind: Editor; fields: string[]; id?: number };
export const initial: Journey = { role: 'guest', saved: [], drafts: [] };
export const defaultCollection = 'Quiet interfaces';
export const collections = (state: Journey) =>
  Array.from(
    new Set([defaultCollection, 'Everyday patterns', ...state.saved.map((m) => m.collection)]),
  );
export function journey(state: Journey, event: JourneyEvent): Journey {
  if (event.type === 'role')
    return state.role === event.role ? state : { ...initial, role: event.role };
  if (state.role === 'guest') return state;
  switch (event.type) {
    case 'remove':
      return { ...state, saved: state.saved.filter((mark) => mark.id !== event.id) };
    case 'save': {
      const collection = event.collection.trim();
      if (!collection || collection.length > 60 || !fixtures.some((i) => i.id === event.id))
        return state;
      return {
        ...state,
        saved: [{ id: event.id, collection }, ...state.saved.filter((m) => m.id !== event.id)],
      };
    }
    case 'draft': {
      const fields = event.fields.map((s) => s.trim());
      if (
        !fields[0] ||
        fields.length > 5 ||
        fields.some((s) => s.length > 120) ||
        !editor(event.kind)
      )
        return state;
      if (
        event.id !== undefined &&
        !state.drafts.some((d) => d.id === event.id && d.kind === event.kind)
      )
        return state;
      const next = { kind: event.kind, id: event.id ?? state.drafts.length + 1, fields };
      return { ...state, drafts: [next, ...state.drafts.filter((d) => d.id !== next.id)] };
    }
  }
}
function param(path: string, key: string) {
  return new URLSearchParams(path.split('?')[1] ?? '').get(key);
}
export const draftPath = (d: Draft) => `${paths[d.kind]}&draft=${d.id}`;
export function findDraft(state: Journey, path: string, kind: Editor) {
  return state.drafts.find((d) => d.kind === kind && String(d.id) === param(path, 'draft'));
}
export const facets = ['all', 'mobile', 'web', 'idea', 'template', 'study', 'resource'] as const;
export type Facet = (typeof facets)[number];
export const readFacet = (path: string) => facets.find((f) => f === param(path, 'facet')) ?? 'all';
export function filterPath(query: string, facet: Facet) {
  const url = results(query);
  return facet === 'all' || url === paths.search ? url : `${url}&facet=${facet}`;
}
export function filtered(items: Idea[], facet: Facet) {
  if (facet === 'all') return items;
  return items.filter((item) =>
    facet === 'mobile' ? item.mobile : facet === 'web' ? !item.mobile : item.kind === facet,
  );
}
export const isInteractive = (route: Route) =>
  !route.review && ['S12', 'S17', 'S22', 'S23', 'S24', 'S25'].includes(route.screen?.id ?? '');
export type Sheet = 'login' | 'auth' | 'select' | 'new' | 'saved' | 'template';
export const journeyCopy = (locale: Locale) =>
  locale === 'th'
    ? {
        mock: 'ข้อมูลจำลอง',
        login: 'เข้าสู่ระบบเพื่อบันทึก',
        auth: 'เข้าสู่ระบบตัวอย่าง',
        picker: 'บันทึกลงคอลเลกชัน',
        fresh: 'สร้างคอลเลกชัน',
        name: 'ชื่อคอลเลกชัน',
        confirm: 'สร้างและบันทึก',
        library: 'เปิดคลังของฉัน',
        remove: 'นำออกจากคลัง',
        filters: 'ตัวกรอง',
        apply: 'ใช้ตัวกรอง',
        reset: 'ล้างตัวกรอง',
        draft: 'บันทึกฉบับร่าง',
        drafts: 'ฉบับร่างของฉัน',
        edit: 'แก้ไข',
        empty: 'ยังไม่มีฉบับร่าง',
        session: 'ใช้ข้อมูลตัวอย่างเท่านั้น เมื่อเปลี่ยนบทบาทหรือโหลดใหม่ ข้อมูลจะถูกล้าง',
        preview: 'ดูตัวอย่างเทมเพลต',
        source: 'Figma · ตัวอย่าง CC BY 4.0 · เครดิต Muse Studio',
        saved: 'บันทึกแล้วใน',
        missing: 'ไม่พบฉบับร่างนี้',
        required: 'กรุณาระบุชื่อ',
        back: 'ย้อนกลับ',
      }
    : {
        mock: 'Mock data',
        login: 'Log in to save',
        auth: 'Log in with sample account',
        picker: 'Save to collection',
        fresh: 'New collection',
        name: 'Collection name',
        confirm: 'Create and save',
        library: 'View library',
        remove: 'Remove from library',
        filters: 'Filters',
        apply: 'Apply filters',
        reset: 'Clear filters',
        draft: 'Save draft',
        drafts: 'My drafts',
        edit: 'Edit',
        empty: 'No drafts yet',
        session: 'Use sample data only. Reloading or changing roles clears this session.',
        preview: 'Preview template',
        source: 'Figma · Sample CC BY 4.0 · Credit Muse Studio',
        saved: 'Saved to',
        missing: 'Draft unavailable',
        required: 'A title is required',
        back: 'Back',
      };
