import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const read = (file) => fs.readFileSync(file, 'utf8');
const design = read('src/design.js');
const photo = fs.readFileSync('assets/pack.jpg').toString('base64');
const app = read('src/app.js').replace('/*PHOTO*/', 'data:image/jpeg;base64,' + photo);
const page = read('src/page.html').replace('/*CODE*/', () => design + '\n' + app);
fs.writeFileSync('index.html', page);

if (process.argv.includes('--worker')) {
  const organizer = process.env.EA_ORGANIZER_KEY;
  if (!/^[a-f0-9]{48,64}$/.test(organizer || '')) {
    throw new Error('Для сборки Worker задайте EA_ORGANIZER_KEY (48–64 символа 0–9 и a–f).');
  }
  const hash = (value) => createHash('sha256').update(value).digest('hex');
  const keys = {
    admin: hash(organizer),
    seats: Array.from({ length: 20 }, (_, i) => hash(hash(organizer + '|' + (i + 1)))),
  };
  const worker = [
    'const PAGE=' + JSON.stringify(page) + ';',
    'const KEYS=' + JSON.stringify(keys) + ';',
    design,
    read('src/server.js'),
  ].join('\n');
  fs.mkdirSync('dist/server', { recursive: true });
  fs.writeFileSync('dist/server/index.js', worker);
}
