import { spawn } from 'node:child_process';
import sharp from 'sharp';

export const maxUploadBytes = 5 * 1024 * 1024;
const maxPixels = 16_000_000;
export class MediaError extends Error {
  readonly status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

// Only a positive clean verdict releases bytes from the bounded in-memory quarantine.
export function scanImage(bytes: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('clamscan', ['--stdout', '--no-summary', '--alert-exceeds-max=yes', '-'], {
      stdio: ['pipe', 'pipe', 'ignore'], timeout: 30000, killSignal: 'SIGKILL',
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, LC_ALL: 'C' },
    });
    let output = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => { output = (output + chunk).slice(-4096); });
    const unavailable = () => reject(new MediaError(503, 'scanner_unavailable'));
    child.once('error', unavailable);
    child.stdin.on('error', () => { /* The scanner exit determines the final verdict. */ });
    child.once('close', code => {
      if (code === 1) reject(new MediaError(422, 'image_rejected'));
      else if (code === 0 && /^stdin: OK$/m.test(output)) resolve();
      else unavailable();
    });
    child.stdin.end(bytes);
  });
}

export async function prepareImage(bytes: Buffer, mime: string, scan = scanImage) {
  if (!bytes.length || bytes.length > maxUploadBytes) throw new MediaError(413, 'invalid_size');
  const png = bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  const jpeg = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (!(mime === 'image/jpeg' && jpeg || mime === 'image/png' && png))
    throw new MediaError(415, 'invalid_type');
  await scan(bytes);
  try {
    const image = sharp(bytes, { limitInputPixels: maxPixels, failOn: 'warning' });
    const meta = await image.metadata();
    if (meta.format !== (png ? 'png' : 'jpeg') || (meta.pages ?? 1) > 1) throw Error();
    const preview = await image.autoOrient().resize({ width: 2048, height: 2048,
      fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
    const thumbnail = await sharp(preview).resize({ width: 320, height: 320,
      fit: 'inside', withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
    return { preview, thumbnail };
  } catch {
    throw new MediaError(422, 'invalid_image');
  }
}
