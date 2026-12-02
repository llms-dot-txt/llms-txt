<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/llms-dot-txt/llms-txt/main/assets/logo-dark.svg">
  <img src="https://raw.githubusercontent.com/llms-dot-txt/llms-txt/main/assets/logo.svg" alt="llms-dot-txt logo" width="96" height="96">
</picture>

# llms-dot-txt

### Generate, validate and parse llms.txt files

Build an `llms.txt` from a website, a sitemap or a docs folder, check any site's `llms.txt`,<br>
and read the format in your own code. One tiny package, no dependencies.

[![CI](https://github.com/llms-dot-txt/llms-txt/actions/workflows/ci.yml/badge.svg)](https://github.com/llms-dot-txt/llms-txt/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/llms-dot-txt.svg)](https://www.npmjs.com/package/llms-dot-txt)
[![Code: MIT](https://img.shields.io/badge/code-MIT-green.svg)](LICENSE)

**generate** · **validate** · **parse** · **check** · **llms-full.txt** · **CLI** · **no dependencies**

[What is llms.txt?](#-what-is-llmstxt) · [Command line](#-command-line) · [JavaScript](#-javascript--typescript) · [Validation rules](#-validation-rules) · [Contribute](#-contributing) · [Sponsor](#-sponsors)

⭐ **Star this repo** if it helps &nbsp;·&nbsp; 🐞 **[Found a problem?](https://github.com/llms-dot-txt/llms-txt/issues/new?template=bug.yml)** &nbsp;·&nbsp; 💖 **[Sponsor the project](#-sponsors)**

</div>

---

## What is llms-dot-txt?

llms-dot-txt is a free, open toolkit for `llms.txt` files. It **generates** them from your website's sitemap or your Markdown docs, **validates** them against the format with clear messages and line numbers, **parses** them into JSON for apps and AI agents, and **checks** whether any website publishes one. It runs as a command-line tool or as a library in Node.js, Deno, Bun, browsers and edge runtimes.

<p align="center">
  <img src="https://raw.githubusercontent.com/llms-dot-txt/llms-txt/main/assets/screenshot-cli.png" alt="Terminal: checking llmstxt.org and vercel.com, validating a file with errors, and generating llms.txt from a docs folder" width="820">
</p>

## 💡 What is llms.txt?

[llms.txt](https://llmstxt.org) is a Markdown file a website publishes at `/llms.txt` to tell AI assistants what the site is and which pages matter, like a sitemap written for AI. A companion `/llms-full.txt` can hold the full text of those pages.

```md
# Acme

> Acme is a REST API for widgets.

Optional details about the project, as paragraphs or lists.

## Docs

- [Quick start](https://acme.dev/start.md): Install and make your first request
- [API reference](https://acme.dev/api.md): Every endpoint

## Optional

- [Changelog](https://acme.dev/changelog.md)
```

Only the `# Title` is required. The `Optional` section marks links an AI can skip when it needs a shorter context.

## ⌨️ Command line

```sh
# Build llms.txt for a website (finds the sitemap through robots.txt)
npx llms-dot-txt generate example.com -o public/llms.txt

# Use each page's real title and description (fetches every page)
npx llms-dot-txt generate example.com --titles --exclude /tag/ -o public/llms.txt

# Build llms.txt and llms-full.txt from a folder of Markdown docs
npx llms-dot-txt generate ./docs --base-url https://example.com/docs --full -o public/llms.txt

# Check a file or URL (exit code 1 when there are errors, handy in CI)
npx llms-dot-txt validate public/llms.txt

# Turn any llms.txt into JSON
npx llms-dot-txt parse https://llmstxt.org/llms.txt

# Does a website have a valid llms.txt and llms-full.txt?
npx llms-dot-txt check vercel.com
```

| Option | Used with | Meaning |
|---|---|---|
| `-o, --out <file>` | generate | Write to a file instead of the terminal |
| `--title`, `--summary` | generate | Set the title and summary (default: from the homepage or `index.md`) |
| `--titles` | generate (site) | Fetch every page for its real title and description |
| `--max <n>` | generate (site) | Maximum number of pages (default 500) |
| `--exclude <text>` | generate (site) | Skip URLs containing this text (repeatable) |
| `--base-url <url>` | generate (docs) | Where the docs are published |
| `--full` | generate (docs) | Also write `llms-full.txt` next to `--out` |

## 📦 JavaScript / TypeScript

```sh
npm install llms-dot-txt
```

```js
import { parse, validate, generate, toJSON, fromSite, fromSitemap, check } from 'llms-dot-txt';

// Read and check a file
const { valid, errors, warnings } = validate(text);   // errors: [{ line, message }]
const data = toJSON(text);                              // { title, summary, details, sections: [{ name, optional, links }] }

// Write a file from your own data
const llmsTxt = generate({
  title: 'Acme',
  summary: 'Acme is a REST API for widgets.',
  sections: [{ name: 'Docs', links: [{ title: 'Quick start', url: 'https://acme.dev/start.md', notes: 'Install and make your first request' }] }],
});

// Build one from a website or a sitemap
const fromWeb = await fromSite('example.com', { fetchTitles: true, exclude: ['/tag/'] });
const fromXml = await fromSitemap('https://example.com/sitemap.xml', { maxUrls: 200 });

// Check any website
const report = await check('vercel.com');   // { llmsTxt: { found, valid, errors, warnings, data }, llmsFullTxt: { found } }
```

**From a docs folder** (Node.js only, so it lives in a separate entry):

```js
import { fromDocs } from 'llms-dot-txt/node';

const { llmsTxt, llmsFullTxt, pages } = await fromDocs('./docs', { baseUrl: 'https://example.com/docs' });
```

Titles come from front matter `title:` or the first `# heading`, notes from `description:`, and pages are grouped into sections by their top-level folder. Pages with `draft: true` are skipped.

**CommonJS works too:** `const { validate } = require('llms-dot-txt');`

### Next.js example

```js
// app/llms.txt/route.js: serve a generated llms.txt
import { generate } from 'llms-dot-txt';

export function GET() {
  const text = generate({
    title: 'Acme',
    summary: 'Acme is a REST API for widgets.',
    sections: [{ name: 'Docs', links: [{ title: 'Quick start', url: 'https://acme.dev/docs/start' }] }],
  });
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
```

## ✅ Validation rules

The validator follows the [llms.txt format](https://llmstxt.org) and is tested against the official example and real files from large sites.

| Errors (the file is broken) | Warnings (works, but off-format) |
|---|---|
| The file is empty | No `> summary` blockquote after the title |
| It doesn't start with a `# Title` | A section contains plain text or list items without links |
| More than one `# Title` | Text between a link and its `:` (e.g. `- [A](url) (beta): notes`) |
| `###` headings before the first `##` section | Relative link URLs (`/guide`) |
| A link without a URL | Duplicate sections or links |
| A link that isn't http or https | Empty sections, or `Optional` not being the last section |

Off-format lines are reported **once per section**, so a large file gets a short, useful list instead of hundreds of messages.

## ⚠️ Good to know

- **Generating from a sitemap** groups pages by their first path segment (`/docs/…` becomes "Docs"). Use `--titles` for real page titles; without it, titles come from the URLs.
- **`check()` follows redirects** and treats an HTML page served at `/llms.txt` as "not found", which is common on sites that send every path to their homepage.
- **Requests identify themselves** with the user-agent `llms-dot-txt (+https://github.com/llms-dot-txt/llms-txt)`.

## 🤝 Contributing

Bug reports, real-world `llms.txt` files that trip the validator, and new generators (Astro, Docusaurus, VitePress…) are all very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

### Contributors

<a href="https://github.com/llms-dot-txt/llms-txt/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=llms-dot-txt/llms-txt" alt="Contributors" />
</a>

## 💖 Sponsors

llms-dot-txt is free and always will be. It's part of the [AI Bots DB](https://aibotsdb.com) family, and sponsorships support all of its projects.

| | Who | You get |
|---|---|---|
| ☕ **Individuals** | Any amount, monthly or one-time | Our thanks, a sponsor badge on your GitHub profile, and your name in this README |
| 🚀 **Companies** | Teams whose products rely on llms.txt | Your logo in this README and on [aibotsdb.com](https://aibotsdb.com), with a link to your website |
| 🏛️ **Founding sponsors** | The first companies to back the project | A large logo at the top of this README and the website, and a say in the roadmap |

**[Become a sponsor →](https://aibotsdb.com/sponsors)**

## 🧩 The family

| Project | Job |
|---|---|
| **[AI Bots DB](https://github.com/ai-bots-db/ai-bots-db)** | Decide **which** AI bots may visit: who runs each one, its official IP ranges, and how to block it |
| **[user-agents.txt](https://github.com/user-agents-txt/user.agents.txt)** | Recognize **every** kind of bot in your traffic |
| **llms-dot-txt** | Tell the AI bots you allow **what to read** |

## License

[MIT](LICENSE). llms.txt is a format proposed at [llmstxt.org](https://llmstxt.org); this project is an independent implementation and is not affiliated with its authors.
