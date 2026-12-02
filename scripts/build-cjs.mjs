// Builds the CommonJS copies in cjs/ from the ES modules in src/, so require() works on every Node version.
// The source uses a small, regular subset of ES module syntax, which this converts line by line.
// Usage: node scripts/build-cjs.mjs [--check]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['core', 'web', 'index', 'node'];
const check = process.argv.includes('--check');
const stale = [];

function convert(source, name) {
  const exported = [];
  const reexports = [];
  const out = source.split('\n').map((line) => {
    let m;
    if ((m = /^import \{([^}]+)\} from '\.\/(\w+)\.js';$/.exec(line))) return `const {${m[1]}} = require('./${m[2]}.cjs');`;
    if ((m = /^import \{([^}]+)\} from '(node:[\w/]+)';$/.exec(line))) return `const {${m[1]}} = require('${m[2]}');`;
    if ((m = /^export \* from '\.\/(\w+)\.js';$/.exec(line))) {
      reexports.push(m[1]);
      return `// re-exports ./${m[1]}`;
    }
    if ((m = /^export (async function|function|const|let) (\w+)/.exec(line))) {
      exported.push(m[2]);
      return line.replace(/^export /, '');
    }
    if (/^\s*(import|export)\b/.test(line)) throw new Error(`src/${name}.js: unsupported module syntax: ${line}`);
    return line;
  });
  const tail = [
    '',
    ...reexports.map((r) => `Object.assign(module.exports, require('./${r}.cjs'));`),
    exported.length ? `Object.assign(module.exports, { ${exported.join(', ')} });` : '',
  ];
  return `// Generated from src/${name}.js by scripts/build-cjs.mjs. Do not edit.\n'use strict';\n${out.join('\n')}${tail.join('\n')}\n`;
}

mkdirSync(join(ROOT, 'cjs'), { recursive: true });
for (const name of FILES) {
  const code = convert(readFileSync(join(ROOT, 'src', `${name}.js`), 'utf8'), name);
  const path = join(ROOT, 'cjs', `${name}.cjs`);
  if (existsSync(path) && readFileSync(path, 'utf8') === code) continue;
  stale.push(`cjs/${name}.cjs`);
  if (!check) writeFileSync(path, code);
}

if (check && stale.length) {
  console.error(`✖ CommonJS build is out of date. Run "npm run build".\n${stale.map((s) => `  - ${s}`).join('\n')}`);
  process.exit(1);
}
console.log(check ? '✔ CommonJS build is up to date' : `✔ Built CommonJS (${stale.length} file(s) changed)`);
