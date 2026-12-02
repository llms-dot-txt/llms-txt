// Generated from src/web.js by scripts/build-cjs.mjs. Do not edit.
'use strict';
// Network helpers: build llms.txt from a website or sitemap, and check a site's llms.txt.
// Uses the global fetch(), so it works in Node.js 18+, Deno, Bun, browsers (same-origin/CORS) and edge runtimes.
const { stringify, validate, toJSON } = require('./core.cjs');

const UA = 'llms-dot-txt (+https://github.com/llms-dot-txt/llms-txt)';

async function get(url, { timeout = 15000, fetchImpl = globalThis.fetch } = {}) {
  const res = await fetchImpl(url, {
    headers: { 'user-agent': UA, accept: 'text/html,application/xml,text/plain;q=0.9,*/*;q=0.8' },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout),
  });
  return { ok: res.ok, status: res.status, url: res.url || url, text: res.ok ? await res.text() : '' };
}

/** Normalize "example.com" or "https://example.com/x" to "https://example.com". */
function siteOrigin(input) {
  const s = String(input).trim();
  const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  return u.origin;
}

const decode = (s) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/\s+/g, ' ').trim();

/** Read <title> and the meta description from an HTML page. */
function pageInfo(html) {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  // Attribute values may use either quote style and contain the other one ("It's fast").
  const og = /<meta[^>]+property=["']og:title["'][^>]*content=(["'])(.*?)\1/i.exec(html)?.[2];
  const desc =
    /<meta[^>]+name=["']description["'][^>]*content=(["'])(.*?)\1/i.exec(html)?.[2] ??
    /<meta[^>]+content=(["'])(.*?)\1[^>]*name=["']description["']/i.exec(html)?.[2];
  return { title: title ? decode(title) : og ? decode(og) : null, description: desc ? decode(desc) : null };
}

/** Pull every <loc> from a sitemap or sitemap index. */
function sitemapUrls(xml) {
  const isIndex = /<sitemapindex[\s>]/i.test(xml);
  const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/loc>/gi)].map((m) => decode(m[1]));
  return { isIndex, urls: locs };
}

/** "getting-started.html" -> "Getting started" */
function titleFromUrl(url) {
  const { pathname } = new URL(url);
  const slug = decodeURIComponent(pathname.replace(/\/+$/, '').split('/').pop() || '');
  if (!slug) return 'Home';
  const words = slug.replace(/\.(html?|php|aspx?|md)$/i, '').replace(/[-_]+/g, ' ').trim();
  if (!words || /^(index|default|home)$/i.test(words)) return 'Home';
  return words[0].toUpperCase() + words.slice(1);
}

/** First path segment, used to group pages into sections. */
function sectionOf(url) {
  const seg = new URL(url).pathname.split('/').filter(Boolean);
  if (seg.length < 2) return 'Pages';
  const name = decodeURIComponent(seg[0]).replace(/[-_]+/g, ' ');
  return name[0].toUpperCase() + name.slice(1);
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

/**
 * Build an llms.txt file from a sitemap.
 * @param {string} sitemap URL of a sitemap (or sitemap index), or the sitemap XML itself
 * @param {{ title?: string, summary?: string, details?: string, fetchTitles?: boolean, maxUrls?: number,
 *   exclude?: (string | RegExp)[], concurrency?: number, timeout?: number, fetch?: typeof fetch }} [options]
 */
async function fromSitemap(sitemap, options = {}) {
  const { maxUrls = 500, fetchTitles = false, exclude = [], concurrency = 5, timeout = 15000 } = options;
  const http = { timeout, fetchImpl: options.fetch ?? globalThis.fetch };

  // Collect page URLs, following sitemap indexes (one level deep is what real sites use; we allow two).
  const pages = [];
  const seenSitemaps = new Set();
  const queue = [];
  if (/^\s*</.test(sitemap)) queue.push({ xml: sitemap, depth: 0 });
  else queue.push({ url: sitemap, depth: 0 });
  while (queue.length && pages.length < maxUrls) {
    const item = queue.shift();
    let xml = item.xml;
    if (item.url) {
      if (seenSitemaps.has(item.url)) continue;
      seenSitemaps.add(item.url);
      const res = await get(item.url, http);
      if (!res.ok) throw new Error(`Could not fetch sitemap ${item.url} (HTTP ${res.status})`);
      xml = res.text;
    }
    const { isIndex, urls } = sitemapUrls(xml);
    if (isIndex) {
      if (item.depth < 2) for (const u of urls) queue.push({ url: u, depth: item.depth + 1 });
    } else {
      for (const u of urls) if (pages.length < maxUrls) pages.push(u);
    }
  }

  const matchers = exclude.map((e) => (e instanceof RegExp ? e : new RegExp(String(e).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))));
  const unique = [...new Set(pages)].filter((u) => /^https?:\/\//i.test(u) && !matchers.some((m) => m.test(u)));
  if (!unique.length) throw new Error('The sitemap has no page URLs.');

  const origin = new URL(unique[0]).origin;
  let title = options.title;
  let summary = options.summary;
  if (!title || summary === undefined) {
    try {
      const home = await get(`${origin}/`, http);
      const info = home.ok ? pageInfo(home.text) : {};
      title ??= info.title;
      if (summary === undefined) summary = info.description;
    } catch {
      /* the homepage is optional */
    }
  }

  const infos = fetchTitles
    ? await mapLimit(unique, concurrency, async (u) => {
        try {
          const r = await get(u, http);
          return r.ok ? pageInfo(r.text) : {};
        } catch {
          return {};
        }
      })
    : unique.map(() => ({}));

  const groups = new Map();
  unique.forEach((url, i) => {
    const name = sectionOf(url);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push({ title: infos[i].title || titleFromUrl(url), url, notes: infos[i].description || null });
  });
  const sections = [...groups.entries()]
    .sort(([a], [b]) => (a === 'Pages' ? -1 : b === 'Pages' ? 1 : a.localeCompare(b)))
    .map(([name, links]) => ({ name, links }));

  return stringify({ title: title || new URL(origin).hostname, summary: summary || null, details: options.details, sections });
}

/**
 * Build an llms.txt file for a website. Finds the sitemap through robots.txt or /sitemap.xml.
 * @param {string} site e.g. "example.com" or "https://example.com"
 * @param {Parameters<typeof fromSitemap>[1]} [options]
 */
async function fromSite(site, options = {}) {
  const origin = siteOrigin(site);
  const http = { timeout: options.timeout ?? 15000, fetchImpl: options.fetch ?? globalThis.fetch };
  let sitemap = `${origin}/sitemap.xml`;
  try {
    const robots = await get(`${origin}/robots.txt`, http);
    const found = robots.ok && /^\s*sitemap:\s*(\S+)/im.exec(robots.text)?.[1];
    if (found) sitemap = found;
  } catch {
    /* fall back to /sitemap.xml */
  }
  return fromSitemap(sitemap, options);
}

/**
 * Check whether a website publishes a valid llms.txt (and llms-full.txt).
 * @param {string} site e.g. "example.com"
 * @param {{ timeout?: number, fetch?: typeof fetch }} [options]
 */
async function check(site, options = {}) {
  const origin = siteOrigin(site);
  const http = { timeout: options.timeout ?? 15000, fetchImpl: options.fetch ?? globalThis.fetch };
  const [llms, full] = await Promise.all(
    ['/llms.txt', '/llms-full.txt'].map((p) => get(origin + p, http).catch((e) => ({ ok: false, status: 0, url: origin + p, text: '', error: e.message }))),
  );
  // Some servers answer every path with an HTML page; that is not an llms.txt file.
  const isHtml = (t) => /^\s*<(!doctype|html)/i.test(t);
  const found = llms.ok && !isHtml(llms.text);
  const result = found ? validate(llms.text) : null;
  return {
    site: origin,
    llmsTxt: {
      url: `${origin}/llms.txt`,
      found,
      status: llms.status,
      valid: result?.valid ?? false,
      errors: result?.errors ?? [],
      warnings: result?.warnings ?? [],
      data: found ? toJSON(llms.text) : null,
    },
    llmsFullTxt: { url: `${origin}/llms-full.txt`, found: full.ok && !isHtml(full.text), status: full.status },
  };
}

Object.assign(module.exports, { siteOrigin, pageInfo, sitemapUrls, fromSitemap, fromSite, check });
