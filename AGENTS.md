# AGENTS.md — Buckstree

Offline-first personal-finance desktop app. Tauri 2 + Rust core, React 19 + TypeScript + Vite + Tailwind v4 UI.

## Commands
- `npm run dev` — browser preview (localStorage fallback, no Rust)
- `npm run app` — desktop app (`tauri dev`)
- `npx tsc` — typecheck · `npm run build` — production web build
- `cd src-tauri && cargo check` · `cargo test --lib`

## Every commit
1. **Bump the version**: `npm run bump` (patch, for fixes) or `npm run bump -- minor` (features). It updates `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `Cargo.lock`; Settings reads it via `__APP_VERSION__`.
2. `npx tsc`, `npm run build`, and `cargo check` when Rust changed.
3. Commit and push to `github.com/emireln/buckstree` (main).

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

## Security
- Offline auth: Argon2id in `users.db` (desktop), PBKDF2 in the browser preview. Recovery code shown once.
- AI keys live in the OS keychain per profile; the webview can set/delete but never read them.
- Never commit secrets; never send user data to third parties except the AI provider the user configured.

## Verifying UI changes
Use the browser preview; delete any test profile from localStorage afterwards and reset the viewport.
