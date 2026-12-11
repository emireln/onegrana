# Buckstree

Local-first personal finance for the desktop. A double-entry ledger in SQLite, animated dashboards, and an assistant that runs on **your own AI key**: OpenAI, Claude, Gemini, DeepSeek, OpenRouter, Kimi, Grok, Mistral, Groq, Qwen, Perplexity, or a local Ollama.

The full roadmap is in [FEATURES.md](FEATURES.md).

## Stack

| Layer | Choice |
|---|---|
| Shell | Tauri 2 (Rust) |
| Storage | SQLite via `rusqlite` with balanced-posting validation |
| Secrets | OS keychain via `keyring`. The webview can write a key but never read it back. |
| AI | One streaming client in Rust covering three wire formats: OpenAI-compatible, Anthropic Messages, Gemini |
| UI | React 19, TypeScript, Vite, Tailwind CSS v4 |
| Motion & charts | `motion` + d3 (`d3-shape`, `d3-scale`, `d3-sankey`) drawn as hand-built SVG |
| Icons | A custom faceted icon set (`src/components/icons`), plus the providers' real logos |

## Run it

```bash
npm install
npm run app        # desktop app (tauri dev)
npm run dev        # browser preview on :1420 with demo data and an offline assistant
npm run app:build  # installer for this OS
```

On first launch the ledger is seeded with about seven months of demo activity. Reset it any time from **Settings → Data**.

## Layout

```
src/
  components/
    charts/      AreaChart · FlowBars · Donut · Heatmap · Sankey · Sparkline · Meter
    icons/       Buckstree icon set (20px grid, square caps, 45° facets)
    layout/      AppShell · Sidebar rail · CommandPalette (Ctrl K)
    ui/          Button · Card · Dialog · Field · Segmented · Switch · Tooltip · Popover · rolling numbers
  features/      chat · settings · transactions
  lib/           aggregates (read models) · api (IPC bridge + browser fallback) · providers · seed
  pages/         Overview · Assistant · Transactions · Accounts · Budgets · Reports · Settings
  store/         zustand stores (ledger, settings, chat, ui)
src-tauri/src/
  db.rs          migrations
  ledger.rs      double-entry storage
  secrets.rs     keychain
  ai/            sse parser · wire formats · streaming + cancellation
  commands.rs    IPC surface
design-references/  design study screenshots, spec and tokens
```

## Keyboard

`Ctrl K` palette · `Alt 1–6` pages · `Alt ,` settings · `N` new transaction · `Enter` send, `Shift Enter` newline in chat.

## Notes

- Money is stored as integer minor units. Every transaction's postings sum to zero.
- The assistant gets a compact digest of the ledger as its system prompt. Nothing is sent anywhere until you ask a question with a provider you configured.
- Provider logos come from [`@lobehub/icons-static-svg`](https://github.com/lobehub/lobe-icons) (MIT) and are trademarks of their owners.

## Profiles (offline)

Buckstree has local profiles instead of online accounts, so signing in works with no connection.

- **Desktop:** profiles live in `users.db` in the app data folder, with passwords and recovery codes hashed with Argon2id. Each profile gets its own ledger at `profiles/<id>/ledger.db`. API keys are stored in the OS keychain per profile (`ai:<profile>:<provider>`). "Keep me signed in" remembers the profile id in the keychain.
- **Browser preview:** profiles live in `localStorage`, hashed with PBKDF2-SHA256 through WebCrypto, with one demo ledger per profile.
- **Lost password:** there's no server to email a reset link, so a one-time recovery code is shown at sign-up and can reset the password later.
