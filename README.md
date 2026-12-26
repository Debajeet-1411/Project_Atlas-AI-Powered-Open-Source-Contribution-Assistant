# Project-Atlas

A web app that helps you start contributing to an open source project. Give it a GitHub repository and it maps the code, finds possible bugs and starter tasks, then helps you plan a fix and draft a pull request.

## How it works

1. **Sync.** Clones the latest commit, or updates an existing clone.
2. **Import graph.** Reads import statements and links files to each other (JavaScript/TypeScript, Python, C/C++). No AI.
3. **Rank.** Files that many others depend on come first.
4. **Plan.** An AI call chooses which agent reads which file.
5. **Scan.** Four agents: Bug Hunter, Security Auditor, Quality Reviewer, Contribution Finder.
6. **Quote check.** Every finding must quote a line of code. If that line isn't in the file, the finding is dropped. No AI.
7. **Second review.** A separate AI call sees the surrounding code and tries to disprove each finding.
8. **Report.** Shows findings, rejected findings, and how many scans finished.

You can then pick an issue or finding, get a fix plan based on the real files, and draft a pull request.

## Run it

You need Node.js 20+ and git.

```bash
npm install
npm start
```

Open http://localhost:3000 and add a [Groq](https://console.groq.com/keys) or [Gemini](https://aistudio.google.com/apikey) key in **API Settings**. One is enough. You can also copy `.env.example` to `.env` and put keys there.

Browsing a repository, its issues and its architecture diagram needs no key.

Run the tests with `npm test`.

## How it compares with an AI chat

General AI tools are more flexible, and coding agents can explore a whole repository too. Project-Atlas is a fixed, repeatable workflow:

- It picks files by how the code depends on them, not by guesswork.
- It checks quoted code with ordinary code, not only with another AI call.
- It shows what was not scanned and what failed.
- It joins findings, open issues, a fix plan and a PR draft in one place.

## Limits

- It scans a handful of files per run (8 scans by default), and only the first part of long files.
- Imports are found with regular expressions, so unusual ones can be missed.
- Findings can still be wrong. Confirm each one before opening an issue or pull request.
- Free AI keys have low limits, so a run can take several minutes.

## Project layout

```
backend/
  server.js                 Express server
  routes/api.js             REST routes and live progress (SSE)
  config/models.js          AI providers, retries, rate limits, keys
  services/gitManager.js    Clone, update, safe file reads
  services/importGraph.js   Import graph, file ranking, diagram data
  services/orchestrator.js  The pipeline
  services/jobQueue.js      Job state and events
  services/store.js         Saved reports and notes
  agents/                   Planner, scanners, verification, report, contributor help
js/, pages/, css/           Frontend (plain JavaScript, no build step)
test/                       Tests
```

## Deploy

`render.yaml` sets up a free [Render](https://render.com) web service in public mode: visitors bring their own keys, and nobody can delete repositories. Free services sleep when idle and lose saved reports on restart.

Keys typed into the site are kept in the visitor's browser and sent to the server with each request. The server uses them for that request or analysis and does not save them.
