# Untitled

Get what you need from the web: read a page, a file or a whole site, search, ask questions with sources, look up a brand, and get told when something changes. It runs on your own computer, and everything you read stays there.

It isn't named yet. The name is in `product.json`, and changing it there changes it everywhere.

## Start

You need [Node](https://nodejs.org) 22.13 or newer.

```sh
npm install
npm start
```

Open http://localhost:4310. The first screen has samples you can open for free.

Some pages only fill in inside a browser. Add the free one once, then start the app again:

```sh
npm run setup:browser
```

You need it for pictures of pages, pressing buttons, and looking at the data behind a page. Everything else works without it.

## What works without any account

- Read any public page or file: PDF, Word, PowerPoint, Excel, CSV and pictures with text in them
- Pick your own details from a page, and use the same details on up to 1,000 links
- See a site's pages first, then read all of it or part of it. Pause, carry on, stop, or try failed pages again
- Search Wikipedia, research papers and tech news
- A company's logo, colors, fonts and tone, and its design system as files for your own tools
- Price history, the same item at different shops, and what's different between two files
- Watch pages on a schedule, and automations that run by themselves
- Collections you can search
- A web API, and a connection for Claude, Cursor and other AI assistants

## What needs a key of your own

Add these under **Connect apps**, then **Your services**. Keys are encrypted on your computer.

| What | Where the key comes from |
| --- | --- |
| Written answers, summaries, details that rules can't find | Claude, OpenAI, a model on your computer (Ollama, LM Studio), or any service that works like OpenAI's |
| Searching the whole web | Brave Search, Tavily, or your own SearXNG |
| Alerts outside the app | Slack, Discord, Telegram, your own mail server, or any address of yours |

## Connect Claude or Cursor

Open **Connect apps**, press **Make a key**, and paste the line it shows you. For Claude Code it looks like this:

```sh
claude mcp add --transport http reader http://localhost:4310/mcp --header "Authorization: Bearer YOUR_KEY"
```

The same key works for the web API at `/v1`. The guide in the app has examples you can run, and `/v1/openapi.json` describes all of it.

## Put it on a server

```sh
cp .env.example .env   # set PUBLIC_URL and SETUP_CODE
docker compose up -d
```

It listens on port 4310 on that machine only, so put a web server with https in front of it. The first person to open it needs the setup code, and becomes the owner.

## How it treats websites

It follows the rules a site sets for tools (`robots.txt`), asks one site only a couple of things at a time, and stops when a site says no. It never gets around sign-ins, paid pages or checks for people. It refuses private and internal addresses, also when a page sends it there.

## For developers

```sh
npm test            # everything, on sample sites that ship with the app
npm run typecheck
npm run dev         # screens on port 5173, server on 4310
```

- `server/engine` reads pages and files, `server` holds everything else, `web` has the screens
- `server/samples` has made-up websites that answer like real ones but never leave your computer
- `test/demo.ts` fills an empty app with a month of use
- `docs/PLAN.md` says what was chosen and why
