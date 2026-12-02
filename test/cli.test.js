import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPEC_EXAMPLE } from './fixtures.js';

const CLI = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const run = (...args) =>
  new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args], (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr }));
  });

let dir;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'llms-dot-txt-cli-'));
  await writeFile(join(dir, 'good.txt'), SPEC_EXAMPLE);
  await writeFile(join(dir, 'bad.txt'), 'no title\n\n## Docs\n- not a link\n');
  await mkdir(join(dir, 'docs'));
  await writeFile(join(dir, 'docs', 'index.md'), '# Acme\n\nHello.\n');
  await writeFile(join(dir, 'docs', 'setup.md'), '# Setup\n\nSteps.\n');
});
after(() => rm(dir, { recursive: true, force: true }));

test('--help prints usage', async () => {
  const r = await run('--help');
  assert.equal(r.code, 0);
  assert.match(r.stdout, /llms-dot-txt generate/);
});

test('validate exits 0 for a valid file and 1 with line numbers for an invalid one', async () => {
  const good = await run('validate', join(dir, 'good.txt'));
  assert.equal(good.code, 0);
  assert.match(good.stdout, /✔ Valid llms\.txt/);
  const bad = await run('validate', join(dir, 'bad.txt'));
  assert.equal(bad.code, 1);
  assert.match(bad.stdout, /✖ Invalid llms\.txt/);
  assert.match(bad.stdout, /line 1: The file must start with an H1 title/);
  assert.match(bad.stdout, /⚠ line 4: Section "Docs" has 1 list item without a link/);
});

test('parse prints JSON', async () => {
  const r = await run('parse', join(dir, 'good.txt'));
  assert.equal(r.code, 0);
  const json = JSON.parse(r.stdout);
  assert.equal(json.title, 'FastHTML');
  assert.equal(json.sections[2].optional, true);
});

test('generate from a docs folder writes llms.txt and llms-full.txt', async () => {
  const out = join(dir, 'public', 'llms.txt');
  await mkdir(join(dir, 'public'));
  const r = await run('generate', join(dir, 'docs'), '--base-url', 'https://acme.dev', '--full', '-o', out);
  assert.equal(r.code, 0, r.stderr);
  assert.match(await readFile(out, 'utf8'), /^# Acme\n/);
  assert.match(await readFile(join(dir, 'public', 'llms-full.txt'), 'utf8'), /## Setup\n\nSource: https:\/\/acme\.dev\/setup/);
});

test('errors are explained with exit code 2', async () => {
  const noBase = await run('generate', join(dir, 'docs'));
  assert.equal(noBase.code, 2);
  assert.match(noBase.stderr, /needs --base-url/);
  const unknown = await run('frobnicate', 'x');
  assert.equal(unknown.code, 2);
  assert.match(unknown.stderr, /Unknown command/);
});
