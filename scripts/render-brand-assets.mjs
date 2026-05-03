/**
 * Rasterizes SVG assets in /public for OG / legacy favicon fallbacks.
 * Run: node scripts/render-brand-assets.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const ogSvg = readFileSync(join(root, 'public/og-image.svg'));
await sharp(ogSvg).png({ compressionLevel: 9 }).resize(1200, 630, { fit: 'fill' }).toFile(join(root, 'public/og-image.png'));

const favSvg = readFileSync(join(root, 'public/favicon.svg'));
await sharp(favSvg).png().resize(32, 32).toFile(join(root, 'public/favicon-32x32.png'));
await sharp(favSvg).png().resize(180, 180).toFile(join(root, 'public/apple-touch-icon.png'));

console.log('Wrote public/og-image.png, favicon-32x32.png, apple-touch-icon.png');
