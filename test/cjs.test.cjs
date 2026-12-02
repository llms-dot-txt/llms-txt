// The CommonJS build must behave exactly like the ES modules.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const cjs = require('llms-dot-txt');
const cjsNode = require('llms-dot-txt/node');

const SAMPLE = '# Acme\n\n> Widgets.\n\n## Docs\n\n- [Start](https://acme.dev/start): First steps\n- bad item\n';

test('require() exposes the full API', () => {
  for (const name of ['parse', 'validate', 'stringify', 'generate', 'toJSON', 'fromSitemap', 'fromSite', 'check', 'siteOrigin']) {
    assert.equal(typeof cjs[name], 'function', name);
  }
  assert.equal(cjs.OPTIONAL_SECTION, 'Optional');
  assert.equal(typeof cjsNode.fromDocs, 'function');
  assert.equal(typeof cjsNode.validate, 'function', 'llms-dot-txt/node re-exports the main API');
});

test('CommonJS and ES module builds give identical results', async () => {
  const esm = await import('llms-dot-txt');
  assert.deepEqual(cjs.parse(SAMPLE), esm.parse(SAMPLE));
  assert.deepEqual(cjs.validate(SAMPLE), esm.validate(SAMPLE));
  assert.deepEqual(cjs.toJSON(SAMPLE), esm.toJSON(SAMPLE));
  const data = { title: 'T', summary: 'S', sections: [{ name: 'Docs', links: [{ title: 'A', url: 'https://a.com' }] }] };
  assert.equal(cjs.stringify(data), esm.stringify(data));
});
