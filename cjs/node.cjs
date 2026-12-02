// Generated from src/node.js by scripts/build-cjs.mjs. Do not edit.
'use strict';
// Node.js-only helpers: build llms.txt and llms-full.txt from a folder of Markdown docs.
// Import from "llms-dot-txt/node".
const { readdir, readFile } = require('node:fs/promises');
const { join, relative, sep } = require('node:path');
const { stringify } = require('./core.cjs');

// re-exports ./index

const DOC_EXT = /\.(md|mdx|markdown)$/i;

/** Read simple YAML front matter (key: value lines) and the Markdown body. */
function frontMatter(source) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source);
  if (!m) return { data: {}, body: source };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (kv) data[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return { data, body: source.slice(m[0].length) };
}

async function walk(dir, ignore) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || ignore.includes(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full, ignore)));
    else if (DOC_EXT.test(entry.name)) out.push(full);
  }
  return out;
}

const humanize = (s) => {
  const w = s.replace(/^\d+[-_.]\s*/, '').replace(/[-_]+/g, ' ').trim();
  return w ? w[0].toUpperCase() + w.slice(1) : s;
};

/**
 * Build llms.txt (and llms-full.txt) from a folder of Markdown files.
 * Titles come from front matter `title:` or the first "# " heading; notes from `description:`.
 * Pages are grouped into sections by their top-level folder.
 * @param {string} dir
 * @param {{ baseUrl: string, title?: string, summary?: string, details?: string, extension?: string,
 *   ignore?: string[], full?: boolean }} options
 * @returns {Promise<{ llmsTxt: string, llmsFullTxt: string | null, pages: number }>}
 */
async function fromDocs(dir, options) {
  if (!options?.baseUrl) throw new TypeError('llms-dot-txt: fromDocs needs options.baseUrl, e.g. "https://example.com/docs"');
  const base = options.baseUrl.replace(/\/+$/, '');
  const ext = options.extension ?? '';
  const files = (await walk(dir, options.ignore ?? [])).sort();
  if (!files.length) throw new Error(`No Markdown files found in ${dir}`);

  const pages = [];
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    const { data, body } = frontMatter(source);
    if (data.draft === 'true') continue;
    const rel = relative(dir, file).split(sep).join('/');
    const parts = rel.replace(DOC_EXT, '').split('/');
    const isIndex = /^(index|readme)$/i.test(parts.at(-1));
    const path = (isIndex ? parts.slice(0, -1) : parts).join('/');
    const h1 = /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
    pages.push({
      title: data.title || h1 || (path ? humanize(parts.at(isIndex ? -2 : -1)) : 'Home'),
      notes: data.description || null,
      url: `${base}${path ? `/${path}` : ''}${path ? ext : ''}`,
      section: parts.length > 1 ? humanize(parts[0]) : 'Docs',
      body: body.trim(),
      isRootIndex: !path,
    });
  }

  const root = pages.find((p) => p.isRootIndex);
  const groups = new Map();
  for (const p of pages) {
    if (!groups.has(p.section)) groups.set(p.section, []);
    groups.get(p.section).push(p);
  }
  const sections = [...groups.entries()]
    .sort(([a], [b]) => (a === 'Docs' ? -1 : b === 'Docs' ? 1 : a.localeCompare(b)))
    .map(([name, list]) => ({ name, links: list.map(({ title, url, notes }) => ({ title, url, notes })) }));

  const title = options.title || root?.title || 'Documentation';
  const summary = options.summary ?? root?.notes ?? null;
  const llmsTxt = stringify({ title, summary, details: options.details, sections });

  let llmsFullTxt = null;
  if (options.full !== false) {
    const parts = [`# ${title}`, ''];
    if (summary) parts.push(`> ${summary}`, '');
    for (const p of pages) {
      const body = p.body.replace(/^#\s+.+\r?\n?/, '').trim();
      parts.push(`## ${p.title}`, '', `Source: ${p.url}`, '', body, '');
    }
    llmsFullTxt = parts.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
  }
  return { llmsTxt, llmsFullTxt, pages: pages.length };
}

Object.assign(module.exports, require('./index.cjs'));
Object.assign(module.exports, { frontMatter, fromDocs });
