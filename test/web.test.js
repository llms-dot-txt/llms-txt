import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { fromSite, fromSitemap, check, siteOrigin, pageInfo, sitemapUrls, validate } from '../src/index.js';
import { SPEC_EXAMPLE } from './fixtures.js';

let server;
let base;
const routes = new Map();

before(async () => {
  server = createServer((req, res) => {
    const body = routes.get(req.url);
    if (body === undefined) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
      return;
    }
    const type = req.url.endsWith('.xml') ? 'application/xml' : req.url.endsWith('.txt') ? 'text/plain' : 'text/html';
    res.writeHead(200, { 'content-type': type }).end(typeof body === 'function' ? body() : body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;

  const page = (title, desc) => `<!doctype html><html><head><title>${title}</title><meta name="description" content="${desc}"></head><body></body></html>`;
  routes.set('/', page('Acme Docs', "Acme's documentation &amp; guides"));
  routes.set('/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap_index.xml\n`);
  routes.set('/sitemap_index.xml', `<?xml version="1.0"?><sitemapindex><sitemap><loc>${base}/sitemap-pages.xml</loc></sitemap></sitemapindex>`);
  routes.set(
    '/sitemap-pages.xml',
    `<?xml version="1.0"?><urlset>
      <url><loc>${base}/</loc></url>
      <url><loc>${base}/about</loc></url>
      <url><loc>${base}/docs/getting-started</loc></url>
      <url><loc>${base}/docs/api-reference</loc></url>
      <url><loc>${base}/blog/hello-world</loc></url>
      <url><loc>${base}/blog/hello-world</loc></url>
      <url><loc>${base}/private/secret</loc></url>
    </urlset>`,
  );
  routes.set('/about', page('About Acme', 'Who we are'));
  routes.set('/docs/getting-started', page('Getting Started | Acme', 'Install and run Acme'));
  routes.set('/docs/api-reference', page('API Reference | Acme', 'Every endpoint'));
  routes.set('/blog/hello-world', page('Hello World', 'Our first post'));
});

after(() => server.close());

test('siteOrigin normalizes input', () => {
  assert.equal(siteOrigin('example.com'), 'https://example.com');
  assert.equal(siteOrigin('https://example.com/a/b?c'), 'https://example.com');
  assert.equal(siteOrigin('http://127.0.0.1:8080/x'), 'http://127.0.0.1:8080');
});

test('pageInfo and sitemapUrls read HTML and XML', () => {
  assert.deepEqual(pageInfo(`<title> It&#39;s &amp; ok </title><meta content="It's fast" name="description">`), { title: "It's & ok", description: "It's fast" });
  assert.deepEqual(sitemapUrls('<urlset><url><loc><![CDATA[https://a.com/x?a=1&amp;b=2]]></loc></url></urlset>'), { isIndex: false, urls: ['https://a.com/x?a=1&b=2'] });
  assert.equal(sitemapUrls('<sitemapindex><sitemap><loc>https://a.com/s.xml</loc></sitemap></sitemapindex>').isIndex, true);
});

test('fromSite finds the sitemap through robots.txt and builds a valid file', async () => {
  const text = await fromSite(base, { exclude: ['/private/'] });
  const r = validate(text);
  assert.equal(r.valid, true, r.errors.map((e) => e.message).join('\n'));
  assert.match(text, /^# Acme Docs\n\n> Acme's documentation & guides\n/);
  assert.match(text, /## Pages\n\n- \[Home\]\(http:\/\/127\.0\.0\.1:\d+\/\)\n- \[About\]/);
  assert.match(text, /## Docs\n\n- \[Getting started\]\(.*\/docs\/getting-started\)\n- \[Api reference\]/);
  assert.match(text, /## Blog\n\n- \[Hello world\]/);
  assert.doesNotMatch(text, /secret/, 'excluded URLs are skipped');
  assert.equal((text.match(/hello-world/g) ?? []).length, 1, 'duplicate URLs are removed');
});

test('fromSitemap with fetchTitles uses real page titles and descriptions', async () => {
  const text = await fromSitemap(`${base}/sitemap-pages.xml`, { fetchTitles: true, title: 'Custom', summary: 'Custom summary', maxUrls: 4 });
  assert.match(text, /^# Custom\n\n> Custom summary\n/);
  assert.match(text, /- \[Getting Started \| Acme\]\(.*\): Install and run Acme/);
  assert.doesNotMatch(text, /blog/, 'maxUrls limits the pages');
});

test('fromSitemap accepts sitemap XML directly', async () => {
  const text = await fromSitemap(`<urlset><url><loc>${base}/docs/getting-started</loc></url></urlset>`, { title: 'X' });
  assert.match(text, /## Docs\n\n- \[Getting started\]/);
});

test('check reports a valid llms.txt and a missing llms-full.txt', async () => {
  routes.set('/llms.txt', SPEC_EXAMPLE);
  routes.delete('/llms-full.txt');
  const r = await check(base);
  assert.equal(r.site, base);
  assert.equal(r.llmsTxt.found, true);
  assert.equal(r.llmsTxt.valid, true);
  assert.equal(r.llmsTxt.data.title, 'FastHTML');
  assert.equal(r.llmsTxt.data.sections.length, 3);
  assert.equal(r.llmsFullTxt.found, false);
});

test('check reports errors, missing files and HTML pages served as llms.txt', async () => {
  routes.set('/llms.txt', 'not a title\n## Docs\n- broken\n');
  routes.set('/llms-full.txt', '# Full\n');
  let r = await check(base);
  assert.equal(r.llmsTxt.found, true);
  assert.equal(r.llmsTxt.valid, false);
  assert.ok(r.llmsTxt.errors.some((e) => /must start with an H1/.test(e.message)));
  assert.ok(r.llmsTxt.warnings.some((w) => /without a link/.test(w.message)));
  assert.equal(r.llmsFullTxt.found, true);

  routes.set('/llms.txt', '<!DOCTYPE html><html><body>Home</body></html>');
  r = await check(base);
  assert.equal(r.llmsTxt.found, false, 'an HTML page is not an llms.txt file');

  routes.delete('/llms.txt');
  r = await check(base);
  assert.equal(r.llmsTxt.found, false);
  assert.equal(r.llmsTxt.status, 404);
});

test('fromSitemap fails clearly on a missing sitemap', async () => {
  await assert.rejects(fromSitemap(`${base}/nope.xml`), /Could not fetch sitemap .* \(HTTP 404\)/);
});
