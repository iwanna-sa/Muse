export function parsePort(raw = '3001'): number {
  if (!/^[1-9]\d{0,4}$/.test(raw) || Number(raw) > 65535) {
    throw new RangeError('PORT must be a decimal integer from 1 to 65535');
  }
  return Number(raw);
}
