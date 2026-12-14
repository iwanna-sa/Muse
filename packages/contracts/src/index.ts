export const product = 'Muse';

export function health() {
  return { service: product, status: 'ok' } as const;
}
