import { fixtures, type Idea } from './artwork.ts';
export { fixtures, type Idea };
export const paths = {
  home: '/',
  following: '/following',
  trending: '/trending',
  explore: '/explore',
  mobile: '/screens?platform=mobile',
  web: '/screens?platform=web',
  screens: '/screens',
  search: '/search',
  templates: '/templates',
  resources: '/resources',
  create: '/create',
  library: '/library',
  profile: '/me',
  notifications: '/notifications',
  settings: '/settings',
  moderation: '/admin/moderation',
  gallery: '/design-system',
  idea: '/create/post?type=idea',
  study: '/create/post?type=case-study',
  resource: '/create/asset?type=resource',
  template: '/create/asset?type=template',
  project: '/projects/new',
} as const;
export const tabs = ['home', 'explore', 'create', 'library', 'profile'] as const;
export const rail = [
  'home',
  'explore',
  'templates',
  'resources',
  'create',
  'library',
  'profile',
  'notifications',
  'settings',
] as const;
export const account = ['notifications', 'settings', 'profile'] as const;
export const feed = ['home', 'following', 'trending'] as const;
export const categories = ['home', 'mobile', 'web', 'templates'] as const;
export const createKinds = ['idea', 'template', 'study', 'resource', 'project'] as const;
export const roles = ['guest', 'member', 'admin'] as const;
export type Role = (typeof roles)[number];
export type Destination = keyof typeof paths;
export type Route = {
  name: Destination | 'detail' | 'results' | 'missing';
  item?: Idea;
  query: string;
};
const section = {
  idea: 'ideas',
  template: 'templates',
  study: 'case-studies',
  resource: 'resources',
};
export const detail = (item: Idea) => `/${section[item.kind]}/${item.id}`;
function cleanQuery(raw: string) {
  return Array.from(raw.trim().replace(/[\uD800-\uDFFF]/gu, '�'))
    .slice(0, 100)
    .join('');
}
export function results(value: string) {
  const q = cleanQuery(value);
  return q ? `/search/results?q=${encodeURIComponent(q)}` : paths.search;
}
export function columns(width: number) {
  return width < 360
    ? 1
    : width < 840
      ? 2
      : width < 1000
        ? 3
        : width < 1200
          ? 4
          : width < 1600
            ? 5
            : 6;
}
export function resolveRoute(raw: string): Route {
  const [pathname = '', params = ''] = raw.split('?');
  const query = new URLSearchParams(params);
  if (pathname === '/search/results') {
    const q = cleanQuery(query.get('q') ?? '');
    return { name: q ? 'results' : 'search', query: q };
  }
  const item = fixtures.find((x) => detail(x) === pathname);
  if (item) return { name: 'detail', item, query: '' };
  const target =
    pathname === '/screens' && query.has('platform')
      ? `${pathname}?platform=${query.get('platform')}`
      : pathname === '/create/post' || pathname === '/create/asset'
        ? `${pathname}?type=${query.get('type')}`
        : pathname;
  const name = (Object.keys(paths) as Destination[]).find((key) => paths[key] === target);
  return { name: name ?? 'missing', query: '' };
}
export function access(route: Route, role: Role, platform: 'web' | 'native') {
  if (route.name === 'moderation')
    return role === 'admin' && platform === 'web' ? 'allow' : 'denied';
  if (
    role === 'guest' &&
    [
      'library',
      'following',
      'create',
      'profile',
      'notifications',
      'settings',
      ...createKinds,
    ].includes(route.name)
  )
    return 'member';
  return 'allow';
}
export function visibleItems(route: Route, saved: string[]) {
  switch (route.name) {
    case 'trending':
      return [...fixtures].reverse();
    case 'following':
      return fixtures.filter((i) => i.kind === 'idea');
    case 'library':
      return fixtures.filter((i) => saved.includes(i.id));
    case 'templates':
      return fixtures.filter((i) => i.kind === 'template');
    case 'resources':
      return fixtures.filter((i) => i.kind === 'resource');
    case 'mobile':
      return fixtures.filter((i) => i.mobile);
    case 'web':
      return fixtures.filter((i) => !i.mobile);
    case 'results':
      return fixtures.filter((i) => i.keywords.includes(route.query.toLowerCase()));
    default:
      return fixtures;
  }
}
export function partition(items: Idea[], count: number) {
  const groups = Array.from({ length: count }, () => [] as Idea[]);
  items.forEach((item, i) => {
    groups[i % count]?.push(item);
  });
  return groups;
}
export function fallback(route: Route) {
  if (route.name === 'results') return paths.search;
  if (route.item?.kind === 'template') return paths.templates;
  if (route.item?.kind === 'resource') return paths.resources;
  if (['screens', 'search', 'mobile', 'web', 'templates', 'resources'].includes(route.name))
    return paths.explore;
  if (['settings'].includes(route.name)) return paths.profile;
  if (route.name === 'project') return paths.library;
  if (createKinds.some((x) => x === route.name)) return paths.create;
  return paths.home;
}
