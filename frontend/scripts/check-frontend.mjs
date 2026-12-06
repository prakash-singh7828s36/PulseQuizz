import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';

function findTsFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findTsFiles(fullPath));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(fullPath);
    }
  }
  return results;
}

const tsFiles = findTsFiles(process.cwd());
if (tsFiles.length > 0) {
  console.error('Found remaining TypeScript files:', tsFiles);
  process.exit(1);
}

await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  write: false,
  format: 'esm',
  jsx: 'automatic',
  loader: {
    '.css': 'empty',
    '.jpg': 'empty',
    '.png': 'empty',
    '.svg': 'empty',
  },
});

console.log('JavaScript/JSX lint and import graph check passed.');
