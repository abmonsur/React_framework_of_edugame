# HTML source templates

These files are HTML source fragments assembled by `scripts/build-html.cjs`
into `dist/index.html`. Never edit generated `dist/index.html` directly.

Use `npm run build` for a complete frontend build, or `npm run dev` to build and
start the application. Use `npm run build:html` only when intentionally
regenerating HTML alone; it does not copy the remaining frontend assets.

`page.html` controls composition and ordering. Preserve existing include and
named-fragment positions when editing templates.
