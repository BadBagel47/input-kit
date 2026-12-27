#!/usr/bin/env node
// Copies input-kit into a game: node scripts/vendor.mjs <game>/vendor/input-kit
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
if (!process.argv[2]) { console.error('usage: node scripts/vendor.mjs <target folder>'); process.exit(1); }
const out = resolve(process.argv[2]);
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
// The target is replaced, so it must be new, empty or an earlier copy.
if (existsSync(out)) {
  const files = readdirSync(out);
  const earlier = files.includes('VERSION') && files.includes('gamepads.js');
  if (files.length && !earlier) { console.error(`${out} is not empty and not a copy of input-kit; left alone.`); process.exit(1); }
  rmSync(out, { recursive: true });
}
mkdirSync(out, { recursive: true });
cpSync(join(root, 'src'), out, { recursive: true });
writeFileSync(join(out, 'VERSION'), `${version}\n`);
writeFileSync(join(out, 'README.md'), `# input-kit ${version}\n\nA copy of https://github.com/BadBagel47/input-kit. Do not edit it here: change input-kit and copy the new version.\n`);
console.log(`input-kit ${version} copied to ${out}`);
