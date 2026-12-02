# Contributing to llms-dot-txt

Thanks for helping!

## Good first contributions

- **A real `llms.txt` that gets a wrong result.** Open an issue with the URL and what you expected. These make the validator better for everyone.
- **A generator for your framework** (Astro, Docusaurus, VitePress, Hugo…), built on `generate()` or `fromDocs()`.
- **Docs and examples.**

## Development

No dependencies to install; Node.js 18+ is enough.

```sh
npm test           # all tests: core, web (with a local test server), docs folders, CLI and CommonJS
npm run build      # regenerates the CommonJS copies in cjs/ from src/
npm run ci         # what CI runs: build check + tests
```

- Source lives in `src/` as ES modules. **Don't edit `cjs/`**; run `npm run build` after changing `src/`.
- `src/core.js` must stay free of I/O so it runs everywhere. Network code goes in `src/web.js` (global `fetch` only), and file-system code in `src/node.js`.
- Every change needs a test. For validator changes, add the real-world line that motivated it.

## Validator philosophy

- **Errors** are for files that are broken according to the [format](https://llmstxt.org).
- **Warnings** are for files that work but drift from the format.
- Group repeated warnings per section, so big files stay readable.
- Messages say what's wrong **and** how to fix it, in plain words.
