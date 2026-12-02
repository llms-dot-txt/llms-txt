#!/usr/bin/env node
import { readFile, writeFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { check, fromDocs, fromSitemap, fromSite, toJSON, validate } from './node.js';

const HELP = `llms-dot-txt: generate, validate and parse llms.txt files

Usage:
  llms-dot-txt generate <site | sitemap.xml URL | docs folder> [options]
  llms-dot-txt validate <file | URL>
  llms-dot-txt parse <file | URL>          Print the file as JSON
  llms-dot-txt check <site>                Does a site have a valid llms.txt?

Generate options:
  -o, --out <file>      Write to a file instead of the terminal
  --title <text>        Site or project name (default: from the homepage or index.md)
  --summary <text>      One-line summary (default: from the meta description)
  --titles              Fetch every page for its real title and description (slower)
  --max <n>             Maximum number of pages (default 500)
  --exclude <text>      Skip URLs containing this text (repeatable)
  --base-url <url>      Docs folders only: the URL where the docs are published
  --full                Docs folders only: also write llms-full.txt next to --out

Examples:
  npx llms-dot-txt generate example.com --titles -o public/llms.txt
  npx llms-dot-txt generate ./docs --base-url https://example.com/docs --full -o public/llms.txt
  npx llms-dot-txt validate public/llms.txt
  npx llms-dot-txt check example.com
`;

function parseArgs(argv) {
  const opts = { _: [], exclude: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '-o' || a === '--out') opts.out = next();
    else if (a === '--title') opts.title = next();
    else if (a === '--summary') opts.summary = next();
    else if (a === '--titles') opts.fetchTitles = true;
    else if (a === '--max') opts.maxUrls = Number(next());
    else if (a === '--exclude') opts.exclude.push(next());
    else if (a === '--base-url') opts.baseUrl = next();
    else if (a === '--full') opts.full = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else opts._.push(a);
  }
  return opts;
}

const isUrl = (s) => /^https?:\/\//i.test(s);
const exists = async (p) => stat(p).then(() => true, () => false);

async function readSource(input) {
  if (isUrl(input)) {
    const res = await fetch(input, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`Could not fetch ${input} (HTTP ${res.status})`);
    return res.text();
  }
  if (await exists(input)) return readFile(input, 'utf8');
  if (/^[\w.-]+\.[a-z]{2,}$/i.test(input)) return readSource(`https://${input}/llms.txt`);
  throw new Error(`File not found: ${input}`);
}

async function output(text, out) {
  if (out) {
    await writeFile(out, text);
    console.error(`✔ Wrote ${out}`);
  } else process.stdout.write(text);
}

function printIssues({ errors, warnings }) {
  for (const e of errors) console.log(`  ✖ line ${e.line}: ${e.message}`);
  for (const w of warnings) console.log(`  ⚠ line ${w.line}: ${w.message}`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const opts = parseArgs(rest);
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h' || opts.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const target = opts._[0];
  if (!target) throw new Error(`"${cmd}" needs a target. Run "llms-dot-txt --help".`);

  if (cmd === 'generate') {
    const s = await stat(target).catch(() => null);
    if (s?.isDirectory()) {
      if (!opts.baseUrl) throw new Error('Generating from a docs folder needs --base-url, e.g. --base-url https://example.com/docs');
      const r = await fromDocs(target, { baseUrl: opts.baseUrl, title: opts.title, summary: opts.summary, full: Boolean(opts.full) });
      await output(r.llmsTxt, opts.out);
      if (opts.full && r.llmsFullTxt) {
        const fullPath = opts.out ? join(dirname(opts.out), 'llms-full.txt') : null;
        if (fullPath) await output(r.llmsFullTxt, fullPath);
        else process.stdout.write(`\n${r.llmsFullTxt}`);
      }
      console.error(`  ${r.pages} pages`);
      return 0;
    }
    const options = { title: opts.title, summary: opts.summary, fetchTitles: opts.fetchTitles, maxUrls: opts.maxUrls, exclude: opts.exclude };
    const text = /sitemap[^/]*\.xml(\?|$)/i.test(target) && isUrl(target) ? await fromSitemap(target, options) : await fromSite(target, options);
    await output(text, opts.out);
    return 0;
  }

  if (cmd === 'validate') {
    const result = validate(await readSource(target));
    if (result.valid) console.log(`✔ Valid llms.txt${result.warnings.length ? ` (${result.warnings.length} warning${result.warnings.length > 1 ? 's' : ''})` : ''}`);
    else console.log(`✖ Invalid llms.txt: ${result.errors.length} error${result.errors.length > 1 ? 's' : ''}`);
    printIssues(result);
    return result.valid ? 0 : 1;
  }

  if (cmd === 'parse') {
    process.stdout.write(JSON.stringify(toJSON(await readSource(target)), null, 2) + '\n');
    return 0;
  }

  if (cmd === 'check') {
    const r = await check(target);
    const l = r.llmsTxt;
    console.log(`${r.site}`);
    if (!l.found) console.log(`  ✖ llms.txt not found (${l.url}${l.status ? `, HTTP ${l.status}` : ''})`);
    else {
      const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
      const links = l.data.sections.reduce((n, s) => n + s.links.length, 0);
      console.log(`  ${l.valid ? '✔' : '✖'} llms.txt ${l.valid ? 'is valid' : 'has errors'}: ${l.data.title ?? '(no title)'}, ${count(l.data.sections.length, 'section')}, ${count(links, 'link')}`);
      printIssues(l);
    }
    console.log(`  ${r.llmsFullTxt.found ? '✔' : '–'} llms-full.txt ${r.llmsFullTxt.found ? 'found' : 'not found'}`);
    return l.found && l.valid ? 0 : 1;
  }

  throw new Error(`Unknown command "${cmd}". Run "llms-dot-txt --help".`);
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(`✖ ${e.message}`);
    process.exit(2);
  },
);
