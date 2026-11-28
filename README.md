# Vertex Providers Site

Static package registry, QR handoff, and provider catalog web interface for Vertex Providers.

## Folder Structure

```text
site/
├── index.html          Entry document (works directly over static hosting / GitHub Pages)
├── package.json        Package manifest and scripts
├── package-lock.json   Lockfile for reproducible package metadata
├── css/                Modular stylesheets (tokens, base, components, sheet, responsive)
├── js/
│   ├── main.js         Application bootstrap and event wiring
│   ├── core/           Pure utilities (config, registry, clipboard, QR encoder, springs)
│   └── ui/             View controllers (sources, registry viewer, directory, sheet)
├── scripts/            Local dev server (`serve.js`) and validator/bundler (`build.js`)
└── tests/              Unit and multi-viewport Playwright layout verification tests
```

## Scripts

- `npm run dev` — Start local static server at `http://127.0.0.1:4173/site/`
- `npm run build` — Validate HTML references, CSS syntax, JS modules, and output `build/` bundle check
- `npm test` — Run build validation plus unit and multi-viewport browser layout tests
