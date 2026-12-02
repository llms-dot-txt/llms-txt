import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fromDocs, frontMatter, validate, parse } from '../src/node.js';

let dir;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'llms-dot-txt-'));
  await mkdir(join(dir, 'guides'));
  await mkdir(join(dir, 'api', 'v2'), { recursive: true });
  await mkdir(join(dir, 'node_modules'));
  await writeFile(join(dir, 'index.md'), '---\ntitle: Acme\ndescription: "Widgets as a service."\n---\n\n# Welcome\n\nHello.\n');
  await writeFile(join(dir, 'install.md'), '# Installation\n\nRun `npm i acme`.\n');
  await writeFile(join(dir, 'guides', '01-first-steps.md'), '# First steps\n\nDo this first.\n');
  await writeFile(join(dir, 'guides', 'deploy.mdx'), '---\ntitle: Deploying\ndescription: Ship it\n---\nBody.\n');
  await writeFile(join(dir, 'guides', 'draft.md'), '---\ntitle: Secret\ndraft: true\n---\nNot yet.\n');
  await writeFile(join(dir, 'api', 'v2', 'index.md'), '# API v2\n\nEndpoints.\n');
  await writeFile(join(dir, 'node_modules', 'skip.md'), '# Skip me\n');
  await writeFile(join(dir, 'notes.txt'), 'not markdown');
});

after(() => rm(dir, { recursive: true, force: true }));

test('frontMatter reads simple YAML', () => {
  assert.deepEqual(frontMatter('---\ntitle: "Hi"\nn: 1\n---\nBody'), { data: { title: 'Hi', n: '1' }, body: 'Body' });
  assert.deepEqual(frontMatter('# No front matter'), { data: {}, body: '# No front matter' });
});

test('fromDocs builds a valid llms.txt grouped by folder', async () => {
  const { llmsTxt, pages } = await fromDocs(dir, { baseUrl: 'https://acme.dev/docs/' });
  assert.equal(pages, 5, 'drafts, node_modules and non-Markdown files are skipped');
  const r = validate(llmsTxt);
  assert.equal(r.valid, true, r.errors.map((e) => e.message).join('\n'));
  assert.deepEqual(r.warnings, []);
  const doc = parse(llmsTxt);
  assert.equal(doc.title, 'Acme');
  assert.equal(doc.summary, 'Widgets as a service.');
  assert.deepEqual(doc.sections.map((s) => s.name), ['Docs', 'Api', 'Guides']);
  const links = Object.fromEntries(doc.sections.flatMap((s) => s.links.map((l) => [l.title, l])));
  assert.equal(links.Acme.url, 'https://acme.dev/docs');
  assert.equal(links.Installation.url, 'https://acme.dev/docs/install');
  assert.equal(links['API v2'].url, 'https://acme.dev/docs/api/v2');
  assert.equal(links.Deploying.notes, 'Ship it');
  assert.equal(links['First steps'].url, 'https://acme.dev/docs/guides/01-first-steps');
  assert.ok(!links.Secret, 'draft pages are skipped');
});

test('fromDocs builds llms-full.txt with every page and respects options', async () => {
  const { llmsTxt, llmsFullTxt } = await fromDocs(dir, { baseUrl: 'https://acme.dev', title: 'Override', summary: 'S', extension: '.md' });
  assert.match(llmsTxt, /^# Override\n\n> S\n/);
  assert.match(llmsTxt, /\(https:\/\/acme\.dev\/install\.md\)/);
  assert.match(llmsFullTxt, /^# Override\n\n> S\n/);
  assert.match(llmsFullTxt, /## Installation\n\nSource: https:\/\/acme\.dev\/install\.md\n\nRun `npm i acme`\./);
  assert.match(llmsFullTxt, /## Deploying\n\nSource: .*\n\nBody\./);
  const none = await fromDocs(dir, { baseUrl: 'https://acme.dev', full: false });
  assert.equal(none.llmsFullTxt, null);
});

test('fromDocs explains missing options and empty folders', async () => {
  await assert.rejects(fromDocs(dir, {}), /baseUrl/);
  const empty = await mkdtemp(join(tmpdir(), 'llms-dot-txt-empty-'));
  await assert.rejects(fromDocs(empty, { baseUrl: 'https://x.com' }), /No Markdown files/);
  await rm(empty, { recursive: true, force: true });
});
