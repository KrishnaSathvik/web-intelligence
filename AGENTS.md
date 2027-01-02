# Guide for coding agents

An app that gets, understands and watches information from the web. It reads pages, files and whole sites, searches, answers questions with sources, looks up brands, and tells people when something changes. It runs on one computer with one command and keeps everything in one folder.

Two kinds of people use it: people who don't code, on the screens, and developers and AI assistants, through a web API and MCP. It has no name yet, so it says "Untitled".

Status last checked: **January 2, 2027**, against commit `62c64c9`. The check was done by reading the code and GitHub's test results, not by running the app. **When work lands, update section 1 and section 4 in the same commit.**

1. [Status](#1-status)
2. [How to work on it](#2-how-to-work-on-it)
3. [Rules](#3-rules)
4. [Next steps](#4-next-steps)

---

## 1. Status

`[x]` is done, `[ ]` is not. Against the original list of 636 features, about 407 work, 105 partly work and 124 aren't built. That was counted from the code on December 30, 2026, just before the last fixes.

### Done

- [x] **The look:** every screen, in light, dark and phone size
- [x] **Reading a page:** text, details, tables, pictures and links
- [x] **Browser steps:** press buttons, fill boxes and scroll before reading
- [x] **Picking details:** choose your own, and use them on up to 1,000 links
- [x] **Whole sites:** map first, then read, pause, carry on, and get one table
- [x] **Files:** PDF, Word, PowerPoint, Excel, CSV, and scans in English
- [x] **Brands and design:** logo, colors, fonts, tone, sizes, and a guide to download
- [x] **Products:** price history, stock, and the same item at other shops
- [x] **Watching:** price drops, back in stock, a word, new items, before and after
- [x] **Saved copies:** opening one again is free
- [x] **Web API and MCP:** 19 actions, keys with limits, and setup steps for Claude and Cursor
- [x] **Safety:** private addresses refused, `robots.txt` followed, saved keys encrypted

### Partly done

- [ ] **Web search:** without a key, only Wikipedia, research papers and tech news
- [ ] **Answers:** written ones need an AI key. There are no long reports.
- [ ] **Collections:** no export, no search by meaning, no watching or comparing a whole one
- [ ] **Automations:** can't retry, be stopped midway, or start from an outside event
- [ ] **The data behind a page:** can't be compared or summed up
- [ ] **Waiting line:** no way to put one job first or see the time left
- [ ] **Your own services:** AI and search can be swapped. Storage and the database can't.
- [ ] **Usage numbers:** this month's credits only

### Weak or broken

**Setup problems, found while writing this file**

- [ ] `npm run dev`: the screens on port 5173 can show things but probably can't save or read anything. Vite passes requests on as port 4310 while the browser says 5173, so `fromHere` in `server/auth.ts` refuses them as coming from another website. Setting `changeOrigin: false` in `vite.config.ts` should fix it. Found by reading, not by running.
- [ ] `npm run mcp` stops with "Cannot find package 'node'". The script has a stray `--import node`. `node server/mcp-stdio.mjs` works, and the app's own setup steps use that.
- [ ] The README and `package.json` say Node 22.13, but the packages ask for more: `undici` wants 22.19, and `jsdom`, used by the tests, wants 22.22.2.

**Fix first**

- [ ] **The start doesn't say why.** The headline says "Paste a link", not what people get from it.
- [ ] **Too many choices at once.** New people see six options and a credit count before trying anything.
- [ ] **The front page is hidden.** `/try` explains the app, but it's skipped on your own computer and off by default on a server.
- [ ] **Backups aren't complete.** They hold the database only. Pictures, saved copies, original files and `master.key` are left out, and backups sit in the folder they protect.
- [ ] **Lists stop at the first page.** Nothing follows "next page".

**Smaller**

- [ ] Visitors reach a sign-in page with no way to sign up. Only invited people get in.
- [ ] Saved button presses can't be used in automations or for many links.
- [ ] Three things exist in the code and do nothing: a collection that refreshes itself (`collections.refresh`), keeping nothing (`keepNothing`), and watching how a page looks (the `look` rule).
- [ ] An automation cut off by a restart is marked failed and not picked up again. Whole sites and many links do carry on.
- [ ] The same text at two addresses is kept twice.
- [ ] With SearXNG, "Last week" looks at the last month.
- [ ] On a phone, the "..." button on the page of something you watch drops to its own line.
- [ ] Older news pages can keep bits of menu text, and complex PDF tables can come out wrong.

### Never tried

- [ ] A Mac. Everything so far ran on Linux.
- [ ] A real phone. Phone screens were only checked at phone size in a browser.
- [ ] Real AI and search keys. Tests use stand-ins.
- [ ] Real alerts by Slack, Discord, Telegram or email
- [ ] Docker, or any server
- [ ] The setup steps for the Claude desktop app
- [ ] More than a few real websites. GitHub read two practice sites, Wikipedia, python.org and one PDF. The last small reading fix (`6b4c045`) came after that.

### Not built

Payments, teams and separate projects, open sign-up, sending data to other apps (Drive, Sheets, Notion, Airtable, databases, cloud storage), packages for Python and JavaScript, a command-line tool, and a hosted service for many customers.

---

## 2. How to work on it

### Set up on a Mac

These steps come from the code and haven't been tried on a Mac yet. Fix them here if one is wrong.

You need [Node](https://nodejs.org) 24.15 or newer, or 22.22.2 or newer within version 22.

```sh
git clone https://github.com/KrishnaSathvik/web-intelligence.git
cd web-intelligence
npm install
npm start
```

Open http://localhost:4310. The first screen has free samples that need no internet.

- **Browser:** some pages need a real one. With Google Chrome in Applications there's nothing to do. Otherwise run `npm run setup:browser` once, about 150 MB.
- **Port in use:** `PORT=4311 npm start`
- **AI and search keys:** add them in the app, under Settings, then AI and search. Alerts are under Watching, then Where we tell you. Never put keys in a file here.
- **`.env` is for Docker only.** `npm start` doesn't read it. Put settings in front of the command, like the port above. All of them are in `server/config.ts`.

### Where data is kept

Everything is in `data/`, which git ignores: `app.db` (SQLite), `copies`, `pictures`, `files`, `assets`, `backups`, and `master.key`, which unlocks the saved keys. To keep everything, stop the app and copy the whole folder. Deleting the folder starts over.

### While you work

| To do this | Run this |
| --- | --- |
| See a change to a screen | `npm run build`, then reload port 4310 |
| See a change to the server | Stop it, then `npm start` |
| Screens that update by themselves | `npm run dev`, then port 5173. Fix the problem in section 1 first. |
| Fill an app with a month of made-up use | `npm run build && npx tsx test/demo.ts`. It uses `.scratch/demo`, not your data. Delete that folder before running it again. |
| Check types | `npm run typecheck` |
| Run the tests | `npm test` |
| One test file | `npx vitest run test/reading.test.ts` |
| Tidy the code | `npx prettier --write` and the files you changed |

**Tests:** 122, all passing on GitHub on December 30, 2026 for `62c64c9`. Six need a real browser and are skipped unless `BROWSER_PATH` is set, so a plain `npm test` should pass 116. For all of them on a Mac:

```sh
BROWSER_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm test
```

Tests use sample sites and stand-in services, so they need no keys and don't touch real websites.

### Where things live

One Node process serves everything. The screens, the web API, MCP and automations share one engine, so fix things there and not in one screen.

| Part | Where |
| --- | --- |
| Start, security headers, timers | `server/index.ts` |
| All settings and limits | `server/config.ts` |
| Tables and every database call | `server/db.ts` |
| Routes for the screens | `server/app.ts` |
| What the web API and MCP can do, as one list | `server/actions.ts`, served by `server/v1.ts` |
| Reading and keeping pages | `server/pages.ts` |
| Whole sites and many links | `server/jobs.ts` |
| Watching, automations, alerts | `server/watch.ts`, `server/workflows.ts`, `server/notify.ts` |
| Questions | `server/answers.ts` |
| Backups, tidying, health | `server/care.ts` |
| Sign-in, people, keys | `server/auth.ts`, `server/secrets.ts` |
| Credits and limits | `server/credits.ts` |
| Getting a page, and the address check | `server/engine/net.ts`, `browser.ts` |
| Working out what's on a page | `server/engine/read.ts`, `details.ts`, `records.ts`, `pick.ts` |
| Files, brands, design | `server/engine/files.ts`, `brand.ts`, `design.ts` |
| AI and search services | `server/engine/ai.ts`, `search.ts` |
| Reasons a page can't be read, in plain words | `server/engine/stop.ts` |
| List of screens | `web/src/main.tsx` |
| Menu and page frame | `web/src/shell.tsx` |
| Shared buttons, boxes and lists | `web/src/ui.tsx` |
| The ring, the fan and the other big pictures | `web/src/visuals.tsx` |
| All styles and colors | `web/src/app.css` |
| Each screen | `web/src/screens/` |
| Made-up websites | `server/samples/`, written by `scripts/build-samples.mjs` |
| Pictures of every screen | `docs/screens/` |

`docs/PLAN.md` says why each package was chosen. It's still right, apart from the Node version.

### Good to know

- **Every request to a website goes through `net.ts` or the browser's own gate.** Don't call `fetch` on an address someone typed. That check keeps private networks safe.
- **The database has no upgrade steps.** Tables are made with `CREATE TABLE IF NOT EXISTS`, so a new column won't reach a folder that already exists. Add an `ALTER TABLE` for it.
- **A new action goes in `server/actions.ts` once.** The web API, MCP and the developer guide all pick it up.
- **A new screen needs two lines:** one in `web/src/main.tsx` and one in `test/routes.ts`, so the tests and pictures include it.
- **Watch class names in `app.css`.** It's one long file. `go` and `main` once meant two things each and broke buttons on phones.
- **Leftovers:** `demo/`, `tools/`, `shots/` and `.github/workflows/demo.yml` are the first design demo. The app uses none of them, so they can go if the owner agrees.

### What a push does on GitHub

The default branch is `claude/web-intelligence-app-447wzx`. Pushing to any branch that starts with `claude/` runs `.github/workflows/check.yml`: types, build, tests, and pictures of every screen. A push that only changes `.md` files or `docs/` runs nothing.

Some words in the **newest commit's message** start extra jobs:

| Words | What happens |
| --- | --- |
| `retake the pictures` | Replaces `docs/screens` and **commits to your branch**. Run `git pull` before you push again. |
| `press every button` | Presses everything on every screen, on computer and phone |
| `read real websites` | Reads a few real public pages |

Leave these words out unless you want the job. Nothing puts the app online.

---

## 3. Rules

**Words**

- Plain words on every screen. If someone who doesn't code would have to ask what a word means, change it.
- No jargon people don't need. `test/screens.test.tsx` fails on words like "scrape", "endpoint" and "JSON", except on the developer screens.
- Say what went wrong and what to do next. Never point people to a file.
- Don't promise what the app doesn't do.

**Flow**

- Think like someone who has just arrived. Each screen should say what it is, what they get, and what to do next.
- Check each flow with no data too, not only with the month of made-up use.
- Merge or remove screens and choices nobody needs.

**Look**

The look in the app now is the approved one. Keep it.

- Deep teal into coral, with white panels on a soft fade and black pill buttons
- Big, light headlines in two tones: the point in dark, the rest in grey
- The ring of pages on the front page, and the menu at the top (at the bottom on phones)
- Coral means one thing: it came from here, or it changed
- Colors come from the names at the top of `app.css`, never typed into a screen
- Every change has to work in light, dark and on a phone

Earlier looks were turned down, including the plainer one in commits before `e437f93`. Don't bring them back. `docs/screens` shows the approved look. `shots/` shows the demo it came from, which differs in places.

**The app's own promises**

- It never gets around sign-ins, paid pages or checks for people.
- Nothing is invented. A missing value is shown as missing, and samples say they're samples.
- Text from a page is never followed as an instruction, also when it goes to an AI model.

**This repo is public.** No keys, personal details, real people's data or private links. Pictures show only the made-up websites.

---

## 4. Next steps

None of these are started. Ask the owner before you pick one up.

**Quick setup fixes:** the three setup problems in section 1.

**No input needed, in this order**

1. [ ] A clearer start: say what people get, offer three goals (get data, watch for changes, ask a question), and show the front page
2. [ ] Full backups, with a restore button
3. [ ] Reading every page of a list
4. [ ] Saved button presses in automations and many links
5. [ ] More to watch: details you picked, price goes above, a word goes away
6. [ ] Watch a whole collection, or new pages on a site
7. [ ] Export a collection
8. [ ] Alerts when a page's look changes, with before and after pictures
9. [ ] Packages for Python and JavaScript, and a command-line tool. Publishing them **needs the owner's** accounts.
10. [ ] Automations that retry, stop, and carry on after a restart
11. [ ] Search by meaning inside collections
12. [ ] Ask only certain sites, with your own dates and language
13. [ ] A daily limit, and a limit on each big job
14. [ ] Pick your own details from files
15. [ ] A fuller usage screen
16. [ ] A weekly round-up of what changed
17. [ ] Two-step sign-in, and deleting your own account

**Needs the owner**

- [ ] **AI key:** to try written answers and summaries, and to build longer reports
- [ ] **Search key:** to search the whole web, and to build news, picture and product search
- [ ] **Alert accounts:** Slack, Discord, Telegram or email
- [ ] **A server and web address:** to open it anywhere, invite people, keep watching while the computer is off, and connect ChatGPT
- [ ] **A name:** one line in `product.json` changes it everywhere
- [ ] **A decision:** an app each person runs, or one online service for everyone? Payments, teams and sign-up wait on this.
