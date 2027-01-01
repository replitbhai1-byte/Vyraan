import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const source = new URL('../branding/Crowned Golden V Emblem.png', import.meta.url);
const output = new URL('../public/brand/', import.meta.url);
await mkdir(output, { recursive: true });

// Keep the whole emblem and its dark background, with a square crop for small icons.
const square = () => sharp(fileURLToPath(source))
  .extract({ left: 150, top: 0, width: 1236, height: 1024 })
  .resize(512, 512, { fit: 'contain', background: '#050505' });

await square().webp({ quality: 90 }).toFile(fileURLToPath(new URL('emblem.webp', output)));
for (const size of [32, 180, 192, 512]) {
  await square().resize(size, size).png().toFile(fileURLToPath(new URL(`emblem-${size}.png`, output)));
}
await sharp(fileURLToPath(source))
  .resize(1200, 630, { fit: 'contain', background: '#050505' })
  .jpeg({ quality: 90, mozjpeg: true })
  .toFile(fileURLToPath(new URL('social.jpg', output)));
