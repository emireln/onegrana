# AGENTS.md — onegrana

Offline-first personal-finance desktop app. Tauri 2 + Rust core, React 19 + TypeScript + Vite + Tailwind v4 UI.

## Commands
- `npm run dev` — browser preview (localStorage fallback, no Rust)
- `npm run app` — desktop app (`tauri dev`)
- `npx tsc` — typecheck · `npm run build` — production web build
- `cd src-tauri && cargo check` · `cargo test --lib`

## Every commit
1. **Bump the version**: `npm run bump` (patch, for fixes) or `npm run bump -- minor` (features). It updates `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `Cargo.lock`; Settings reads it via `__APP_VERSION__`.
2. `npx tsc`, `npm run build`, and `cargo check` when Rust changed.
3. Commit and push to `github.com/emireln/onegrana` (main).

## Languages (en + pt-BR)
- **Every** user-facing string goes in `src/i18n/en.ts` **and** `src/i18n/pt-BR.ts` (same keys; pt-BR is typed against en).
- pt-BR must be natural, everyday Brazilian Portuguese — not literal translation. Prefer gender-neutral phrasing ("Boas-vindas", not "Bem-vindo").
- Use `useT()` in components, `getT()` outside React. `t(key, vars)`; plurals via `_one`/`_other` + `count`; `t.rich` for JSX inside strings.
- Rust and the browser fallback return **i18n error codes** (`auth.err.*`, `ledger.err.*`, `code|arg`); show them with `t.msg()`.
- Money, dates and percents go through `src/lib/format.ts` (locale-aware). Never hardcode `'en-US'`.
- Language switcher uses the hand-drawn USA/Brazil SVG flags (`components/i18n/LanguageSwitcher.tsx`), never text or emoji. Each profile stores its locale.

## Design rules
- No AI-slop: no lucide or stock icon sets. Use the custom faceted icons in `src/components/icons`; real provider logos are the only exception.
- No helper text: no subtitles, footnotes, setting descriptions or taglines. Titles and actions only (the onboarding tour is the deliberate exception).
- Use the design tokens (`--bt-*`, Tailwind `bg-canvas`, `text-fg`, `text-accent-text`, …); dropdowns/popovers via `components/ui/floating.tsx` so they stay on screen.

## Data
- No mock or sample data. New profiles start with the category tree only (`src/lib/starter.ts`); accounts and budgets come from the user (setup wizard, Accounts, Budgets). Old sample ledgers are wiped on load.
- Money is integer cents; double-entry postings that sum to zero.
- Onboarding state per profile: localStorage `bt.onboarding:<userId>` = `setup` | `done` | `dismissed`.

## Brand
- The name is **onegrana**, always lowercase. The logo is a bold ring, the O of "one": `LogoMark` in `components/brand/Logo.tsx` draws it in `currentColor`.
- Brand assets are black and white only, never the lime accent. App icons come from `src-tauri/icons/app-icon.png` via `npx tauri icon src-tauri/icons/app-icon.png -o src-tauri/icons` (delete the generated `android/` and `ios/` folders); tray and favicons are separate white/black rings.
- Kept from the old Buckstree name on purpose, so existing data survives: the bundle identifier and keychain service `app.buckstree.desktop`, the `bt.*` storage keys and `--bt-*` tokens.

## Tri (mascot and assistant)
- Tri is the lime three.js mascot in `src/components/mascot/lime.ts` (shared geometry, `dispose()` frees each WebGL context). `<Mascot>` is the live one for hero spots; `<TriAvatar>` is a cached still portrait for small sizes, so lists never open a WebGL context per row.
- The bottom-right widget (`features/assistant/MascotWidget.tsx`) opens a mini chat on the active Assistant thread and attaches the visible screen text to the question. Settings → "Tri on every screen" turns it off; pages get extra bottom room while it's on.

## Merchants and statement import
- Brand logos live in `src/assets/merchants/*.webp` with `src/lib/merchant-catalog.json` (slug, name, aliases, category). `findMerchant(payee)` matches whole words; short or everyday-word names only match at the start of the payee. New logo: add the webp and a catalog row.
- `src/lib/statement.ts` imports any bank CSV: the configured AI provider reads it into rows (JSON, chunked); without AI the built-in reader handles date/amount or debit/credit layouts. Imported ids are a hash of account + line, so re-imports are flagged as duplicates. The balance field (prefilled from a balance column) sets the account's opening balance so it matches the bank on the last day. Never commit real statements.

## Security
- Offline auth: Argon2id in `users.db` (desktop), PBKDF2 in the browser preview. Recovery code shown once.
- AI keys live in the OS keychain per profile; the webview can set/delete but never read them.
- Provider model lists live in `src/lib/providers.ts`, newest first (the first is the default). When a model is retired, add it to `RETIRED_MODELS` and bump the settings `version` so saved picks move on. Local runtimes (`local: true`, Ollama) have no list: `store/localModels.ts` reads what is installed.
- Never commit secrets; never send user data to third parties except the AI provider the user configured.

## Verifying UI changes
Use the browser preview; delete any test profile from localStorage afterwards and reset the viewport.
