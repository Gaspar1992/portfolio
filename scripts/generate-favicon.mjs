import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const svgBuffer = readFileSync(join(__dirname, '../public/icon.svg'));

async function generateFavicons() {
  const sizes = [16, 32, 48, 64, 128, 192, 256, 512];
  const otherSizes = sizes.filter((size) => size !== 32);

  console.log('Generating favicons...');

  // Render all unique favicon sizes in parallel; reuse the 32x32 PNG buffer for favicon.ico
  await Promise.all([
    ...otherSizes.map((size) =>
      sharp(svgBuffer)
        .resize(size, size)
        .png()
        .toFile(join(__dirname, `../public/favicon-${size}x${size}.png`))
    ),
    sharp(svgBuffer)
      .resize(32, 32)
      .png()
      .toBuffer()
      .then((buffer) =>
        Promise.all([
          writeFile(join(__dirname, '../public/favicon-32x32.png'), buffer),
          writeFile(join(__dirname, '../public/favicon.ico'), buffer),
        ])
      ),
    sharp(svgBuffer)
      .resize(180, 180)
      .png()
      .toFile(join(__dirname, '../public/apple-touch-icon.png')),
  ]);

  for (const size of sizes) {
    console.log(`✓ favicon-${size}x${size}.png`);
  }
  console.log('✓ favicon.ico (32x32)');
  console.log('✓ apple-touch-icon.png (180x180)');

  console.log('\nAll favicons generated successfully!');
}

generateFavicons().catch(console.error);
