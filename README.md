<p align="center">
  <img src="docs/banner.png" alt="onegrana" width="100%" />
</p>

<p align="center">
  <strong>Local-first personal finance for your desktop.</strong><br />
  A double-entry SQLite ledger, calm charts, and an assistant that runs on your own AI key — or completely offline.
</p>

<p align="center">
  <a href="https://github.com/emireln/onegrana/releases/latest">Download</a> &nbsp;·&nbsp;
  <a href="#whats-inside">What's inside</a> &nbsp;·&nbsp;
  <a href="#run-it-yourself">Run it yourself</a> &nbsp;·&nbsp;
  <a href="FEATURES.md">Roadmap</a>
</p>

<br />

<p align="center">
  <img src="docs/screenshots/overview.png" alt="onegrana overview dashboard" width="100%" />
</p>

---

Personal finance apps shouldn't need your bank password, a monthly subscription, or a cloud account just to tell you where your money went.

**onegrana** lives on your computer. Every profile gets its own SQLite database, every password is hashed locally with Argon2id, and nothing ever leaves your machine unless you decide to ask **Tri** a question through an AI provider you chose yourself.

## A quick look

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/transactions.png" alt="Transactions ledger with merchant logos" />
      <p align="center"><sub><strong>Transactions</strong> — searchable double-entry ledger with merchant recognition and CSV statement import.</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/budgets.png" alt="Budgets and recurring charges" />
      <p align="center"><sub><strong>Budgets & recurring</strong> — pace-aware monthly limits alongside automatically detected subscriptions.</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <img src="docs/screenshots/assistant.png" alt="Tri financial assistant" />
      <p align="center"><sub><strong>Tri</strong> — ask plain questions about your spending, pace, or budgets using OpenAI, Claude, Gemini, DeepSeek, OpenRouter, Kimi, Grok, Mistral, Groq, Qwen, Perplexity, or a local Ollama model.</sub></p>
    </td>
  </tr>
</table>

## What's inside

- **Real double-entry accounting** — amounts are stored as integer minor units and every transaction's postings balance to zero, so balances never drift.
- **Drop in any bank CSV** — Tri can parse messy bank or card exports into clean transactions and categories, with a built-in local parser ready when you're offline.
- **Budgets that track pace** — see how much is safe to spend per day, how each category tracks against the calendar, and which recurring charges are coming up next.
- **Bring your own AI key** — keys sit in your OS keychain per profile (write-only from the UI, never stored in plain files). Prefer zero cloud calls? Point it at Ollama.
- **Built for daily use** — offline local profiles with one-time recovery codes, privacy mode to blur figures, dark and light themes, and full **English** and **Português (BR)** support.

## Keyboard

`Ctrl K` command palette &nbsp;·&nbsp; `Alt 1–6` switch pages &nbsp;·&nbsp; `Alt ,` settings &nbsp;·&nbsp; `N` new transaction

## Run it yourself

Grab the latest installer from [Releases](https://github.com/emireln/onegrana/releases/latest), or build locally with Node 20+ and Rust 1.80+:

```bash
npm install
npm run app        # desktop app (Tauri dev)
npm run dev        # browser preview on localhost:1420
npm run app:build  # production installer for your OS
```

## Under the hood

Tauri 2 & Rust (`rusqlite`, `argon2`, `keyring`, `reqwest`) · React 19, TypeScript, Vite, Tailwind v4 · D3 SVG charts, Motion, and Three.js for Tri.

<sub>Provider logos come from <a href="https://github.com/lobehub/lobe-icons">@lobehub/icons-static-svg</a> (MIT) and remain trademarks of their respective owners.</sub>
