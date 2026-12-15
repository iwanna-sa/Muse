// Original, local illustrations of sample interfaces. Colors belong to the artwork,
// so the same asset is shown in either theme. Nothing here comes from a URL.
function art(
  id: string,
  topic: string,
  kind: 'idea' | 'template' | 'resource' | 'study',
  mobile: boolean,
  height: number,
  bg: string,
  ink: string,
  accent: string,
  title: string,
  subtitle: string,
  style: 'chart' | 'daily' | 'calendar' | 'palette',
) {
  const lines = title.split('|');
  const y = lines.length === 1 ? 124 : 155;
  const rect = (x: number, top: number, w: number, h: number, fill: string, r = 8) =>
    `<rect x="${x}" y="${top}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
  const label = (text: string, x: number, top: number, size: number, weight = 400, fill = ink) =>
    `<text x="${x}" y="${top}" font-family="Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${text}</text>`;
  const chart =
    style === 'chart'
      ? [40, 70, 28, 58, 90, 46, 78, 32]
          .map((h, i) => rect(20 + i * 25, height - 20 - h, 17, h, ink, 4))
          .join('')
      : '';
  const mini =
    style === 'calendar'
      ? rect(20, y, 210, 72, '#FFFFFF', 12) +
        label('09:00   Design review', 32, y + 27, 13, 400, '#292929') +
        label('11:00   Focus time', 32, y + 53, 13, 400, '#292929')
      : style === 'daily'
        ? rect(20, y, 210, 98, '#FFFFFF', 12) +
          label(
            id === 'juniper' ? 'Today, just for you' : 'New collection',
            32,
            y + 28,
            14,
            500,
            '#292929',
          ) +
          rect(32, y + 40, 79, 44, ink) +
          rect(120, y + 40, 79, 44, accent)
        : style === 'palette'
          ? rect(20, y, 96, 62, ink) + rect(124, y, 96, 62, accent)
          : chart;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 ${height}">${rect(0, 0, 250, height, bg, 12)}${label(id, 20, 36, 15, 500)}${lines.map((line, i) => label(line, 20, 76 + 30 * i, 21, 600)).join('')}${label(subtitle, 20, y - 17, 12.5)}${mini}</svg>`;
  return {
    id,
    topic,
    kind,
    mobile,
    bg,
    ink,
    accent,
    lines,
    style,
    paper: '#FFFFFF',
    print: '#292929',
    title: `${id[0]?.toUpperCase() + id.slice(1)} / ${topic}`,
    subtitle,
    height,
    svg,
    keywords: [
      id,
      topic,
      subtitle,
      title,
      style === 'chart' && kind === 'template' ? 'dark dashboard' : '',
    ]
      .join(' ')
      .toLowerCase(),
  };
}
export const fixtures = [
  art(
    'juniper',
    'Wellness',
    'idea',
    true,
    333,
    '#E5EEDA',
    '#284F39',
    '#CAD7B8',
    'Breathe a little.',
    'Your daily space',
    'daily',
  ),
  art(
    'sora',
    'Banking',
    'template',
    true,
    271,
    '#1C2220',
    '#D1F18A',
    '#425139',
    'A calmer way|to manage money.',
    '$24,680.00',
    'chart',
  ),
  art(
    'forma',
    'Portfolio',
    'idea',
    false,
    239,
    '#EED2C5',
    '#412C26',
    '#C1A095',
    'Less, but|better.',
    'Selected work — 2026',
    'palette',
  ),
  art(
    'tempo',
    'Calendar',
    'resource',
    false,
    312,
    '#E8E2F4',
    '#41345D',
    '#B7A8DC',
    'Make room|for good work.',
    'December 2026',
    'calendar',
  ),
  art(
    'nori',
    'Commerce',
    'study',
    true,
    275,
    '#EFECE4',
    '#293129',
    '#D3C4AE',
    'Everyday|objects.',
    'A considered collection',
    'daily',
  ),
  art(
    'orbit',
    'Analytics',
    'template',
    false,
    279,
    '#DDE8F0',
    '#203C55',
    '#A6C6DC',
    'Your week,|in perspective.',
    'Workspace / Analytics',
    'chart',
  ),
  art(
    'sunday',
    'Reading',
    'template',
    true,
    281,
    '#F2DFAC',
    '#4A3821',
    '#B58D9D',
    'A slower|kind of Sunday.',
    'Stories worth saving',
    'palette',
  ),
  art(
    'kado',
    'Studio',
    'idea',
    false,
    248,
    '#BD422A',
    '#FFFFFF',
    '#ECAB94',
    'Small ideas.|Big feelings.',
    'Independent design studio',
    'calendar',
  ),
  art(
    'mika',
    'Music',
    'resource',
    true,
    313,
    '#DBDAF3',
    '#352D62',
    '#D6C4AF',
    'Find your|new rhythm.',
    'Daily mix / 24 tracks',
    'daily',
  ),
  art(
    'field',
    'Travel',
    'study',
    true,
    271,
    '#DDE9E5',
    '#214E45',
    '#D6C4AF',
    'Somewhere|new awaits.',
    'Kyoto / 4 days',
    'chart',
  ),
  art(
    'tide',
    'Journal',
    'resource',
    false,
    248,
    '#E0F0E2',
    '#243D2E',
    '#8AA191',
    'A quieter|place to write.',
    'Notebook / Spring',
    'palette',
  ),
  art(
    'terra',
    'Design',
    'idea',
    false,
    271,
    '#FAE3D8',
    '#632819',
    '#CB8874',
    'Work in|progress.',
    'Notes from the studio',
    'calendar',
  ),
];
export type Idea = (typeof fixtures)[number];
