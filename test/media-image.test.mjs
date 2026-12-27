import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { prepareImage, maxUploadBytes, MediaError } from '../apps/api/src/media-image.ts';

const source = { create: { width: 640, height: 480, channels: 3, background: '#803344' } };
test('JPEG and PNG produce real WebP previews and bounded thumbnails, with EXIF removed', async () => {
  for (const format of ['jpeg', 'png']) {
    const input = await sharp(source)[format]().withMetadata({ orientation: 6 }).toBuffer();
    let scans = 0;
    const result = await prepareImage(input, `image/${format}`, async bytes => {
      scans++;
      assert.deepEqual(bytes, input);
    });
    assert.equal(scans, 1);
    const preview = await sharp(result.preview).metadata();
    const thumb = await sharp(result.thumbnail).metadata();
    assert.equal(preview.format, 'webp');
    assert.equal(thumb.format, 'webp');
    assert.ok(Math.max(thumb.width, thumb.height) <= 320);
    assert.equal(preview.exif, undefined);
    assert.equal(thumb.exif, undefined);
  }
});
test('size, declared type, decoder and unavailable or negative scanner verdicts fail closed', async () => {
  const png = await sharp(source).png().toBuffer();
  const unused = async () => assert.fail('should reject before scanning');
  await assert.rejects(prepareImage(Buffer.alloc(maxUploadBytes + 1), 'image/png', unused), { status: 413 });
  await assert.rejects(prepareImage(png, 'image/jpeg', unused), { status: 415 });
  await assert.rejects(prepareImage(png.subarray(0, 8), 'image/png', async () => {}), { status: 422 });
  for (const status of [422, 503]) {
    await assert.rejects(prepareImage(png, 'image/png', async () => { throw new MediaError(status, 'scan'); }), { status });
  }
});
