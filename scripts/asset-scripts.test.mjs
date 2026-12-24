import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT_DIR = join(__dirname, '..');
const PUBLIC_DIR = join(ROOT_DIR, 'public');

test('generate-favicon.mjs produces all 10 favicon files with byte-identical 32x32 PNG and ICO', async () => {
  execFileSync(process.execPath, [join(__dirname, 'generate-favicon.mjs')], {
    cwd: ROOT_DIR,
    stdio: 'pipe',
  });

  const expectedFavicons = [
    { file: 'favicon-16x16.png', size: 16 },
    { file: 'favicon-32x32.png', size: 32 },
    { file: 'favicon-48x48.png', size: 48 },
    { file: 'favicon-64x64.png', size: 64 },
    { file: 'favicon-128x128.png', size: 128 },
    { file: 'favicon-192x192.png', size: 192 },
    { file: 'favicon-256x256.png', size: 256 },
    { file: 'favicon-512x512.png', size: 512 },
    { file: 'favicon.ico', size: 32 },
    { file: 'apple-touch-icon.png', size: 180 },
  ];

  assert.equal(expectedFavicons.length, 10);

  for (const { file, size } of expectedFavicons) {
    const filePath = join(PUBLIC_DIR, file);
    assert.ok(existsSync(filePath), `Expected ${file} to exist`);
    const metadata = await sharp(filePath).metadata();
    assert.equal(metadata.format, 'png', `Expected ${file} to be PNG`);
    assert.equal(metadata.width, size, `Expected ${file} width to be ${size}`);
    assert.equal(metadata.height, size, `Expected ${file} height to be ${size}`);
  }

  const favicon32 = readFileSync(join(PUBLIC_DIR, 'favicon-32x32.png'));
  const faviconIco = readFileSync(join(PUBLIC_DIR, 'favicon.ico'));
  assert.ok(faviconIco.equals(favicon32), 'Expected favicon.ico to match favicon-32x32.png');
});

test('optimize-profile-photo.mjs produces all 9 profile photo outputs and valid manifest', async () => {
  execFileSync(process.execPath, [join(__dirname, 'optimize-profile-photo.mjs')], {
    cwd: ROOT_DIR,
    stdio: 'pipe',
  });

  const expectedSizes = {
    thumbnail: 150,
    small: 300,
    medium: 500,
    large: 800,
  };

  for (const [name, size] of Object.entries(expectedSizes)) {
    const jpegPath = join(PUBLIC_DIR, `profile-photo-${name}.jpg`);
    const webpPath = join(PUBLIC_DIR, `profile-photo-${name}.webp`);

    assert.ok(existsSync(jpegPath), `Expected profile-photo-${name}.jpg to exist`);
    assert.ok(existsSync(webpPath), `Expected profile-photo-${name}.webp to exist`);

    const [jpegMeta, webpMeta] = await Promise.all([
      sharp(jpegPath).metadata(),
      sharp(webpPath).metadata(),
    ]);

    assert.equal(jpegMeta.format, 'jpeg');
    assert.equal(jpegMeta.width, size);
    assert.equal(jpegMeta.height, size);

    assert.equal(webpMeta.format, 'webp');
    assert.equal(webpMeta.width, size);
    assert.equal(webpMeta.height, size);
  }

  const manifestPath = join(PUBLIC_DIR, 'profile-photo-manifest.json');
  assert.ok(existsSync(manifestPath), 'Expected profile-photo-manifest.json to exist');

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.original, '/profile-photo-original.jpg');
  assert.deepEqual(manifest.versions, {
    thumbnail: {
      jpeg: '/profile-photo-thumbnail.jpg',
      webp: '/profile-photo-thumbnail.webp',
      size: '150x150',
    },
    small: {
      jpeg: '/profile-photo-small.jpg',
      webp: '/profile-photo-small.webp',
      size: '300x300',
    },
    medium: {
      jpeg: '/profile-photo-medium.jpg',
      webp: '/profile-photo-medium.webp',
      size: '500x500',
    },
    large: {
      jpeg: '/profile-photo-large.jpg',
      webp: '/profile-photo-large.webp',
      size: '800x800',
    },
  });
  assert.ok(!Number.isNaN(Date.parse(manifest.generatedAt)), 'Expected valid ISO generatedAt');
});
