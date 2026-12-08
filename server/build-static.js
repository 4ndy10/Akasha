import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const filter = (src) => path.basename(src) !== '.gitkeep';

fs.cpSync(path.join(root, 'public'), dist, { recursive: true, filter });
fs.cpSync(path.join(root, 'src'), path.join(dist, 'src'), { recursive: true, filter });
if (fs.existsSync(path.join(root, 'data'))) {
  fs.cpSync(path.join(root, 'data'), path.join(dist, 'data'), { recursive: true, filter });
}

console.log('Static output generated in dist/ (server/ and api/ excluded).');
