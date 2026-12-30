# Build plan

One app that gets, understands and watches information on the web. It runs on one computer with one command, keeps everything in one folder, and can be hosted later as a single container.

## Shape

- **One Node process** serves the app, the REST API and the MCP endpoint, and runs the queue and the scheduler. There is nothing else to start.
- **One data folder** (`./data`): a SQLite file, saved page copies, pictures and uploaded files. Copy the folder and you have a backup.
- **One engine** used by every surface. The screens, REST, MCP and workflows call the same functions, so they behave the same and are counted the same.

## Choices, and why

| Need | Choice | Why this one |
|---|---|---|
| Runtime | Node 22.13 or later, TypeScript | `node:sqlite` needs no flag from 22.13, so there is no native module to compile. |
| Storage and search | `node:sqlite` with FTS5 | One file, full-text search included. Node lists it as a release candidate from 24.15. All access sits in `server/db.ts`, so moving to Postgres touches one place. |
| Server | Hono | Small, and runs on Node, Bun and most hosts unchanged. |
| Plain fetch | undici with its own address check at connect time | Checking the address when the socket opens, not before, is what stops a name that changes between check and use. Every redirect is checked again. |
| Browser | `playwright-core` | Maintained by Microsoft, has isolated contexts, request blocking and response capture. The browser itself is an optional download; without it the app says which pages need it. |
| Reading HTML | linkedom | Never runs page scripts, and is much lighter than a full DOM. |
| Main text and Markdown | Defuddle, checked against Mozilla Readability | Defuddle keeps tables, code and footnotes and returns Markdown and schema.org data. Its authors call it a work in progress, so when it keeps too little of a page we use Readability's answer instead. Third-party lookups are switched off. |
| Site crawling | Our own queue on SQLite, `robots-parser`, `fast-xml-parser` | Crawlee is excellent but brings its own storage and process model. We need pause, resume and restart after a crash to share one table with every other job. |
| PDF | unpdf (PDF.js) | Text with positions, which is what page numbers and tables are built from. |
| Word | mammoth | Turns headings, lists and tables into clean HTML. |
| PowerPoint, Excel | `fflate` + `fast-xml-parser`, `read-excel-file` | The files are zipped XML. Sizes are checked before unpacking, so a tiny file can't unpack into gigabytes. |
| Scans and pictures | tesseract.js with the English data from npm | Runs locally; nothing is sent out. |
| Design systems | css-tree | Reads the site's own stylesheets: real tokens, not guesses from pixels. |
| AI | Anthropic's SDK, or any OpenAI-compatible address (which covers local models) | Optional. Nothing needs it unless the screen says so. |
| Screens | React and Vite, plain CSS variables | The approved look is a small set of rules; a component library would only be overridden. |

Left out on purpose: `xlsx` on npm (its npm copy is no longer the maintained one) and ExcelJS (no release since 2024).

## Order of work

1. Engine: fetch, read, details, links, tables, files, design, brand.
2. Jobs: queue, whole sites, bulk, watching, workflows, credits and limits.
3. REST, keys, webhooks, MCP.
4. Every screen, light and dark, desktop and phone.
5. Tests, then a full walk through the app with no data and with data.

## Rules the product keeps

- Private and internal addresses are refused, after every redirect too.
- `robots.txt` is followed. Sign-ins, paywalls and bot checks are a stop, and the screen says so.
- Page content is data. It is shown without scripts in a sandbox, and is marked as untrusted when it goes to a model.
- Sizes, times and redirects are capped. Failed pages and saved copies cost nothing.
- Keys people save are encrypted. API keys are stored as hashes and shown once.
- Nothing is invented. A missing value is shown as missing; samples say they are samples.
