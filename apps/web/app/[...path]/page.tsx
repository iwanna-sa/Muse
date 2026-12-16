import Navigation from '../../ui/Navigation';
import '../navigation.css';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { path = [] } = await params;
  const values = await searchParams;
  const search = new URLSearchParams();
  for (const key of ['platform', 'q', 'type', 'draft', 'facet']) {
    const value = values[key];
    if (typeof value === 'string') search.set(key, value);
  }
  return (
    <Navigation
      initial={`/${path.map(encodeURIComponent).join('/')}${search.size ? `?${search}` : ''}`}
    />
  );
}
