import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'dist');

// Only copy strictly public client-side assets into dist/.
// Server code (api/), database migrations (db/), tests, scripts, and internal docs are NEVER exposed.
const PUBLIC_FILES = [
  'index.html',
  'privacy.html',
  'manifest.webmanifest',
  'sw.js'
];
const PUBLIC_DIRS = [
  'src',
  'icons',
  'audio',
  '.well-known',
  'command'
];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const file of PUBLIC_FILES) {
  const src = path.join(ROOT, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required public file: ${file}`);
  }
  fs.copyFileSync(src, path.join(OUT, file));
}

for (const dir of PUBLIC_DIRS) {
  const src = path.join(ROOT, dir);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required public directory: ${dir}`);
  }
  fs.cpSync(src, path.join(OUT, dir), { recursive: true });
}

console.log(`Built clean public bundle into ${path.relative(ROOT, OUT)}/ (${PUBLIC_FILES.length} files, ${PUBLIC_DIRS.length} dirs)`);
