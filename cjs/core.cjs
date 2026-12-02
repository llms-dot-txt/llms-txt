// Generated from src/core.js by scripts/build-cjs.mjs. Do not edit.
'use strict';
// Core of llms-dot-txt: parse, validate and write llms.txt files (https://llmstxt.org).
// Pure functions with no I/O, so they run in Node.js, Deno, Bun, browsers and edge runtimes.

const H1 = /^#\s+(.+?)\s*#*\s*$/;
const H2 = /^##\s+(.+?)\s*#*\s*$/;
const HEADING = /^(#{1,6})\s+/;
const QUOTE = /^>\s?(.*)$/;
const LIST_ITEM = /^\s*[-*+]\s+(.*)$/;
// [title](url "optional title") followed by optional ": notes". Titles may contain escaped brackets: \[ and \].
// Text between the link and the colon ("(beta): notes") is common in real files; it is kept as notes and flagged as loose.
const LINK_ITEM = /^\[((?:\\.|[^\]\\])+)\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)\s*(.*)$/;
const unescapeTitle = (s) => s.replace(/\\([[\]\\])/g, '$1');

/** The name of the special section whose links can be skipped when a shorter context is needed. */
const OPTIONAL_SECTION = 'Optional';

/**
 * Parse an llms.txt file into structured data. Tolerant: it never throws, and records
 * line numbers so validate() can point at problems.
 * @param {string} text
 */
function parse(text) {
  const lines = String(text ?? '').replace(/^﻿/, '').split(/\r?\n/);
  const doc = { title: null, summary: null, details: '', sections: [], lines: { title: null, summary: null } };
  const details = [];
  let section = null;
  let phase = 'start'; // start -> after-title -> details -> sections
  let quote = null;

  lines.forEach((raw, i) => {
    const n = i + 1;
    const line = raw.trimEnd();

    if (phase === 'start') {
      if (!line.trim()) return;
      const h1 = H1.exec(line);
      if (h1 && !line.startsWith('##')) {
        doc.title = h1[1].trim();
        doc.lines.title = n;
        phase = 'after-title';
        return;
      }
      phase = 'details'; // no title: keep parsing so validate() can report it
    }

    if (phase === 'after-title') {
      if (!line.trim()) {
        if (quote) phase = 'details';
        return;
      }
      const q = QUOTE.exec(line);
      if (q && doc.summary === null) {
        quote = [q[1]];
        doc.summary = q[1].trim();
        doc.lines.summary = n;
        return;
      }
      if (q && quote) {
        quote.push(q[1]);
        doc.summary = quote.join(' ').replace(/\s+/g, ' ').trim();
        return;
      }
      phase = 'details';
    }

    const h2 = H2.exec(line);
    if (h2 && !line.startsWith('###')) {
      section = { name: h2[1].trim(), line: n, links: [], other: [] };
      doc.sections.push(section);
      phase = 'sections';
      return;
    }

    if (phase === 'details') {
      details.push(raw);
      return;
    }

    // Inside an H2 section
    if (!line.trim()) return;
    const item = LIST_ITEM.exec(line);
    const link = item && LINK_ITEM.exec(item[1].trim());
    if (link) {
      const rest = link[3].trim();
      const strict = rest === '' || rest.startsWith(':');
      section.links.push({
        title: unescapeTitle(link[1].trim()),
        url: link[2].trim(),
        notes: (strict ? rest.slice(1) : rest).trim() || null,
        line: n,
        ...(strict ? {} : { loose: true }),
      });
    } else {
      section.other.push({ text: line, line: n });
    }
  });

  doc.details = details.join('\n').trim();
  return doc;
}

/**
 * Check an llms.txt file against the format.
 * Errors break the format; warnings are style issues worth fixing.
 * @param {string} text
 */
function validate(text) {
  const source = String(text ?? '');
  const lines = source.replace(/^﻿/, '').split(/\r?\n/);
  const doc = parse(source);
  const errors = [];
  const warnings = [];
  const err = (line, message) => errors.push({ line, message });
  const warn = (line, message) => warnings.push({ line, message });

  if (!source.trim()) {
    err(1, 'The file is empty. It needs at least an H1 title, for example "# My Project".');
    return { valid: false, errors, warnings, doc };
  }

  // Title
  const firstContent = lines.findIndex((l) => l.trim());
  if (doc.title === null) {
    err(firstContent + 1, 'The file must start with an H1 title, for example "# My Project".');
  }
  lines.forEach((l, i) => {
    if (H1.test(l) && !l.startsWith('##') && i + 1 !== doc.lines.title) {
      err(i + 1, 'Only one H1 title is allowed. Use "##" for section headings.');
    }
  });

  // Summary
  if (doc.title !== null && doc.summary === null) {
    warn((doc.lines.title ?? 0) + 1, 'Add a short summary as a blockquote right after the title, for example "> What this project is."');
  }

  // Headings that are neither the title nor an H2 section
  let inFence = false;
  lines.forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) inFence = !inFence;
    if (inFence) return;
    const h = HEADING.exec(l);
    if (h && h[1].length >= 3) {
      const beforeSections = !doc.sections.length || i + 1 < doc.sections[0].line;
      if (beforeSections) err(i + 1, `Headings are not allowed before the first "##" section (found "${'#'.repeat(h[1].length)}").`);
      else warn(i + 1, `Use "##" for sections. "${'#'.repeat(h[1].length)}" headings are not part of the llms.txt format.`);
    }
  });

  // A blockquote after other content is not the summary
  if (doc.title !== null) {
    lines.forEach((l, i) => {
      if (QUOTE.test(l) && i + 1 !== doc.lines.summary && doc.lines.summary !== null && i + 1 > doc.lines.summary + 1 && !QUOTE.test(lines[i - 1] ?? '')) {
        warn(i + 1, 'Only one blockquote (the summary, right after the title) is expected.');
      }
    });
  }

  // Sections
  const names = new Map();
  const urls = new Map();
  doc.sections.forEach((s, idx) => {
    const key = s.name.toLowerCase();
    if (names.has(key)) warn(s.line, `Duplicate section "${s.name}" (also on line ${names.get(key)}).`);
    else names.set(key, s.line);

    if (!s.links.length && !s.other.length) warn(s.line, `Section "${s.name}" is empty. Add list items like "- [Title](https://example.com/page): notes".`);
    if (key === OPTIONAL_SECTION.toLowerCase() && idx !== doc.sections.length - 1) {
      warn(s.line, `The "${OPTIONAL_SECTION}" section should be the last one.`);
    }

    // Off-format content is common in real files. Report it once per section instead of once per line.
    const plainItems = s.other.filter((o) => LIST_ITEM.test(o.text));
    const text = s.other.filter((o) => !LIST_ITEM.test(o.text));
    const loose = s.links.filter((l) => l.loose);
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    if (plainItems.length) {
      warn(plainItems[0].line, `Section "${s.name}" has ${plural(plainItems.length, 'list item')} without a link. Sections are meant to be lists like "- [Title](https://example.com/page): notes".`);
    }
    if (text.length) {
      warn(text[0].line, `Section "${s.name}" has ${plural(text.length, 'line')} of plain text. Put general text above the first "##" section.`);
    }
    if (loose.length) {
      warn(loose[0].line, `Section "${s.name}" has ${plural(loose.length, 'link')} with text between the link and ":". The format is "- [Title](url): notes".`);
    }

    for (const link of s.links) {
      if (!link.url) {
        err(link.line, `The link "${link.title}" has no URL.`);
        continue;
      }
      if (!/^https?:\/\//i.test(link.url)) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(link.url)) err(link.line, `Links must use http or https (found "${link.url}").`);
        else warn(link.line, `Prefer absolute URLs (found "${link.url}"), so the file works when read on its own.`);
      }
      const u = link.url.replace(/\/$/, '').toLowerCase();
      if (urls.has(u)) warn(link.line, `Duplicate link to ${link.url} (also on line ${urls.get(u)}).`);
      else urls.set(u, link.line);
    }
  });

  errors.sort((a, b) => a.line - b.line);
  warnings.sort((a, b) => a.line - b.line);
  return { valid: errors.length === 0, errors, warnings, doc };
}

const escapeText = (s) => String(s).replace(/\s+/g, ' ').trim();
const escapeLinkTitle = (s) => escapeText(s).replace(/[[\]\\]/g, (c) => `\\${c}`);

/**
 * Write an llms.txt file from structured data.
 * @param {{ title: string, summary?: string | null, details?: string | null,
 *   sections?: { name: string, links: { title: string, url: string, notes?: string | null }[] }[] }} data
 */
function stringify(data) {
  if (!data || !escapeText(data.title ?? '')) throw new TypeError('llms-dot-txt: a title is required');
  const out = [`# ${escapeText(data.title)}`, ''];
  if (data.summary && escapeText(data.summary)) out.push(`> ${escapeText(data.summary)}`, '');
  if (data.details && String(data.details).trim()) out.push(String(data.details).trim(), '');
  for (const s of data.sections ?? []) {
    if (!s || !escapeText(s.name ?? '') || !s.links?.length) continue;
    out.push(`## ${escapeText(s.name)}`, '');
    for (const l of s.links) {
      const notes = l.notes && escapeText(l.notes) ? `: ${escapeText(l.notes)}` : '';
      out.push(`- [${escapeLinkTitle(l.title || l.url)}](${String(l.url).trim()})${notes}`);
    }
    out.push('');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

/** Same as stringify(); reads better when building a file from your own data. */
const generate = stringify;

/**
 * Plain JSON view of a parsed file, without line numbers. Handy for APIs and agents.
 * @param {string} text
 */
function toJSON(text) {
  const doc = parse(text);
  return {
    title: doc.title,
    summary: doc.summary,
    details: doc.details || null,
    sections: doc.sections.map((s) => ({
      name: s.name,
      optional: s.name.toLowerCase() === OPTIONAL_SECTION.toLowerCase(),
      links: s.links.map(({ title, url, notes }) => ({ title, url, notes })),
      text: s.other.map((o) => o.text.trim()),
    })),
  };
}

Object.assign(module.exports, { OPTIONAL_SECTION, parse, validate, stringify, generate, toJSON });
