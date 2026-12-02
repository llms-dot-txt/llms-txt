import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, validate, stringify, generate, toJSON, OPTIONAL_SECTION } from '../src/index.js';
import { SPEC_EXAMPLE } from './fixtures.js';

const messages = (issues) => issues.map((i) => `${i.line}: ${i.message}`).join('\n');

test('parses the llmstxt.org example', () => {
  const doc = parse(SPEC_EXAMPLE);
  assert.equal(doc.title, 'FastHTML');
  assert.match(doc.summary, /^FastHTML is a python library/);
  assert.match(doc.details, /^Important notes:/);
  assert.match(doc.details, /not with React, Vue, or Svelte\.$/);
  assert.deepEqual(doc.sections.map((s) => s.name), ['Docs', 'Examples', 'Optional']);
  assert.deepEqual(doc.sections[0].links[0], {
    title: 'FastHTML quick start',
    url: 'https://fastht.ml/docs/tutorials/quickstart_for_web_devs.html.md',
    notes: 'A brief overview of many FastHTML features',
    line: 12,
  });
  assert.equal(doc.lines.title, 1);
  assert.equal(doc.lines.summary, 3);
});

test('the llmstxt.org example is valid with no warnings', () => {
  const r = validate(SPEC_EXAMPLE);
  assert.equal(r.valid, true, messages(r.errors));
  assert.deepEqual(r.warnings, [], messages(r.warnings));
});

test('a title alone is a valid file', () => {
  const r = validate('# My Project\n');
  assert.equal(r.valid, true);
  assert.ok(r.warnings.some((w) => /summary/.test(w.message)));
});

test('reports errors with line numbers', () => {
  const cases = [
    ['', /empty/],
    ['Hello\n\n## Docs\n- [A](https://a.com)\n', /must start with an H1/],
    ['# A\n\n# B\n', /Only one H1/],
    ['# A\n\n> s\n\n### Deep\n\n## Docs\n- [A](https://a.com)\n', /not allowed before the first "##"/],
    ['# A\n\n## Docs\n\n- [A](ftp://a.com/x)\n', /http or https/],
    ['# A\n\n## Docs\n\n- [A]()\n', /no URL/],
  ];
  for (const [text, expected] of cases) {
    const r = validate(text);
    assert.equal(r.valid, false, `should be invalid: ${JSON.stringify(text)}`);
    assert.ok(r.errors.some((e) => expected.test(e.message)), `${expected} not in:\n${messages(r.errors)}`);
    for (const e of r.errors) assert.ok(Number.isInteger(e.line) && e.line >= 1);
  }
  assert.equal(validate('# A\n\n# B\n').errors[0].line, 3);
});

test('reports warnings without failing', () => {
  const text = `# A

> Summary

## Optional

- [Extra](https://a.com/extra)

## Docs

Some text in a section.

- [Guide](/guide)
- [Guide again](/guide/)
- English (en) - 993 pages
- German (de) - 371 pages
- [Beta thing](https://a.com/beta) (beta): Try it

## Docs

## Empty
`;
  const r = validate(text);
  assert.equal(r.valid, true, messages(r.errors));
  const w = messages(r.warnings);
  for (const expected of [
    /should be the last/,
    /1 line of plain text/,
    /2 list items without a link/,
    /1 link with text between the link and ":"/,
    /Prefer absolute URLs/,
    /Duplicate link/,
    /Duplicate section/,
    /"Empty" is empty/,
  ]) {
    assert.match(w, expected);
  }
  assert.equal(r.warnings.filter((x) => /without a link/.test(x.message)).length, 1, 'grouped once per section');
});

test('real-world loose links are kept with their extra text as notes', () => {
  const doc = parse('# V\n\n## Docs\n\n- [eve](https://vercel.com/docs/eve.md) (beta): Build agents.\n- [A](https://a.com): Plain\n');
  assert.deepEqual(doc.sections[0].links.map(({ title, url, notes, loose }) => ({ title, url, notes, loose })), [
    { title: 'eve', url: 'https://vercel.com/docs/eve.md', notes: '(beta): Build agents.', loose: true },
    { title: 'A', url: 'https://a.com', notes: 'Plain', loose: undefined },
  ]);
});

test('stringify writes a valid file and round-trips through parse', () => {
  const data = {
    title: 'Acme API',
    summary: 'The Acme REST API for widgets.',
    details: 'All endpoints need an API key.',
    sections: [
      { name: 'Docs', links: [{ title: 'Quick start', url: 'https://acme.dev/start', notes: 'Five minutes' }, { title: 'Auth [keys]', url: 'https://acme.dev/auth' }] },
      { name: 'Empty', links: [] },
      { name: OPTIONAL_SECTION, links: [{ title: 'Changelog', url: 'https://acme.dev/changelog' }] },
    ],
  };
  const text = stringify(data);
  assert.equal(generate(data), text);
  assert.equal(validate(text).valid, true, messages(validate(text).errors));
  assert.deepEqual(validate(text).warnings, []);
  assert.doesNotMatch(text, /## Empty/, 'empty sections are skipped');
  const json = toJSON(text);
  assert.equal(json.title, 'Acme API');
  assert.equal(json.summary, 'The Acme REST API for widgets.');
  assert.equal(json.details, 'All endpoints need an API key.');
  assert.deepEqual(json.sections.map((s) => [s.name, s.optional, s.links.length]), [['Docs', false, 2], ['Optional', true, 1]]);
  assert.equal(json.sections[0].links[1].title, 'Auth [keys]', 'brackets in titles survive');
  assert.match(text, /- \[Auth \\\[keys\\\]\]\(https:\/\/acme\.dev\/auth\)/, 'brackets are escaped in the file');
  assert.equal(json.sections[0].links[0].notes, 'Five minutes');
});

test('stringify needs a title', () => {
  assert.throws(() => stringify({}), /title is required/);
  assert.throws(() => stringify({ title: '   ' }), /title is required/);
});

test('parse tolerates Windows line endings, a BOM and multi-line summaries', () => {
  const doc = parse('﻿# T\r\n\r\n> line one\r\n> line two\r\n\r\n## S\r\n- [L](https://x.com)\r\n');
  assert.equal(doc.title, 'T');
  assert.equal(doc.summary, 'line one line two');
  assert.equal(doc.sections[0].links[0].url, 'https://x.com');
});

test('headings inside code blocks in the details are ignored', () => {
  const r = validate('# T\n\n> s\n\n```md\n### not a heading\n```\n\n## Docs\n- [A](https://a.com)\n');
  assert.equal(r.valid, true, messages(r.errors));
});
