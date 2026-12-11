# Pierre Finance: Design Teardown (reference for Buckstree)

Captured 2026-12-11 from `pierre.finance` (web app, logged in, dark theme, 1440×900 viewport).
Values below are **read from the live CSS** (computed styles and CSS custom properties), not guessed from pixels.
Screenshots are in this folder, numbered `01–29`.

> Use this as a *system* reference: dark zinc canvas, pill controls, huge radii, glass popovers and
> blur-in motion. Buckstree should carry its own logo, mascot, illustrations, copy and accent color, and not
> Pierre's cat, agent artwork or wording.

---

## 1. Stack fingerprint

| Layer | What Pierre uses |
|---|---|
| Framework | Next.js (App Router, `/_next/static/immutable/chunks`) |
| Styling | Tailwind CSS + `tailwindcss-animate` (`animate-in`, `zoom-in-95`, `slide-in-from-top-2`) |
| Primitives | shadcn/ui on Radix (`data-state`, `data-side`, `[role=dialog]`, `cmdk` combobox) |
| Extra kit | HeroUI tokens (`--heroui-*`), mostly unused visually |
| **In-house design system** | **FelineUI** (`.felineui`, `--p-*` tokens, `--fui-*` motion tokens, `.fui-*` components) |
| Toasts | Sonner (`[data-sonner-toast]`) |
| Fonts | **Geist** (variable 100–900) + **Geist Mono** |
| Theme switch | `html.dark` / `html.light` class (next-themes style); options Light / Dark / Auto |

---

## 2. Color

### 2.1 Core palette (dark, FelineUI `--p-*`)
| Token | Hex | Use |
|---|---|---|
| `--p-background` | `#09090b` (zinc-950) | App canvas, dialogs, inputs |
| body bg | `#000000` | Root behind everything (sidebar rail sits on pure black) |
| `--p-surface` | `#18181b` (zinc-900) | Cards, sidebar panel |
| `--p-surface-hover` | `#27272a` (zinc-800) | Hover / nested card |
| `--p-surface-pressed` | `#3f3f46` (zinc-700) | Pressed |
| `--p-surface-glass-overlay` | `#27272a66` | Glass tint |
| `--p-border-muted` | `#18181b` | Hairlines on surface |
| `--p-border` | `#27272a` | Default 1px border (rendered ≈0.67px on 1.5× DPR) |
| `--p-border-strong` | `#52525b` | Emphasis border |
| `--p-foreground` | `#fafafa` | Primary text |
| `--p-foreground-muted` | `#a1a1aa` (zinc-400) | Secondary text, placeholders, labels |
| `--p-foreground-disabled` | `#52525b` | Disabled |
| `--p-foreground-inverted` | `#09090b` | Text on white buttons |
| `--p-accent` / hover | `#fafafa` / `#f4f4f5` | **Primary buttons are white pills with black text** |
| `--p-overlay` | `#00000066` | Modal scrim |

### 2.2 Brand and semantic colors
| Token | Dark | Light | Notes |
|---|---|---|---|
| `--p-brand` / `--p-success` | **`#cfff04`** (acid lime) | `#8bb800` | Charts series-1, success |
| `--pierre` | `hsl(95 100% 64%)` ≈ `#94ff47` | same | Selected-state borders (theme picker), glow rings on pricing CTAs |
| success-hover / subtle / border | `#e4ff50` / `#243400` / `#536d07` | | |
| `--p-destructive` | `#ef4444` | `#dc2626` | hover `#f87171`, subtle `#450a0a`, border `#991b1b` |
| `--p-warning` | `#f59e0b` | `#d97706` | hover `#fbbf24`, subtle `#451a03`, border `#92400e` |
| Vision accent | `emerald-400 #34d399` | `emerald-700` | Active tab pill, hero headline, positive amounts. *Not the lime brand color: the two greens coexist.* |
| Toggle "on" | `green-500 #22c55e` | | Switch track |

### 2.3 Category palette (used for chips, donut segments, series)
Each category has a solid color and a dark foreground for text on it. Applied via `[data-category="…"] { --fui-cat; --fui-cat-fg }`.

| Category (pt-BR key) | Meaning | Dark | Light |
|---|---|---|---|
| alimentacao | Food | `#f97316` | `#c2410c` |
| transporte | Transport | `#f59e0b` | `#b45309` |
| moradia | Housing | `#6366f1` | `#4338ca` |
| compras | Shopping | `#ec4899` | `#be185d` |
| lazer-entretenimento | Leisure | `#3b82f6` | `#1d4ed8` |
| saude-bem-estar | Health | `#10b981` | `#047857` |
| educacao | Education | `#06b6d4` | `#0e7490` |
| servicos-digitais | Digital services | `#a855f7` | `#7e22ce` |
| seguros | Insurance | `#64748b` | `#334155` |
| doacoes | Donations | `#d946ef` | `#a21caf` |
| apostas | Gambling | `#ef4444` | `#b91c1c` |
| outros | Other | `#71717a` | `#3f3f46` |

Chart series order: `brand, leisure(blue), food(orange), digital(purple), health(green), shopping(pink), education(cyan), other(gray)`.

### 2.4 Light theme (`:root.light .felineui`)
background `#fafafa`, surface `#f4f4f5`, surface-hover `#e4e4e7`, border `#e4e4e7`, foreground `#09090b`, muted `#52525b`, accent `#18181b` (so primary buttons become black pills). Vision hero becomes `emerald-50 → teal-50` gradient. See `24-vision-light-theme.png`.

---

## 3. Typography

- **Family:** `Geist, "Geist Fallback"`; numbers and code use `Geist Mono`. `body.antialiased`.
- **Scale (`--p-text-*` / `--p-leading-*`):**

| Role | Size / line-height | Weight |
|---|---|---|
| display | 48 / 48 | 700 (pricing headline) |
| h1 | 30 / 36 | 400 (Vision hero, `tracking -0.75px`) |
| h2 | 24 / 32 | 500 (chat "Como posso te ajudar?", `tracking -0.025em`) |
| h3 | 20 / 28 | 500–600 |
| body-large | 18 / 24 | 400 (floating-label resting size) |
| body | 16 / 24 | 400 |
| small | 14 / 20 | 500 for buttons, tabs, nav |
| caption | 12 / 20 | 400; also **UPPERCASE + letter-spaced** micro-labels ("GASTO EM DEZEMBRO", "CONTAS CORRENTES") |

- Weights in use: 400 / 500 / 700 (`--p-font-normal|medium|bold`), 600 on badges.
- Big money figures: ~30px bold (`R$ 0,00`), with a muted "saldo total" suffix inline.
- Tight negative tracking on headlines, normal tracking elsewhere.

---

## 4. Shape, spacing, elevation

### Radius: everything is round
| Token | Value | Where |
|---|---|---|
| `--p-radius-control` | `9999px` | Buttons, tab pills, chips, badges, toggles, segmented control, nav pills |
| `--p-radius-card` | `24px` | FelineUI cards, settings rows (`rounded-3xl`), theme tiles, popovers |
| `--p-radius-inset` | `16px` | Nested cards, agent cards (`rounded-2xl`) |
| dialogs | `32px` | New-transaction dialog (`!rounded-[32px]`), composer card (32px) |
| inputs / selects | `12px` | `rounded-xl`, height 48px |
| Vision dashboard cards | `8px` | Older shadcn cards (`rounded-lg`); visibly sharper than the rest |
| sidebar icon buttons | `8px` | 32×32 |

### Spacing (`--p-gap-*`, 4px grid)
`4, 8, 12, 16, 20, 24, 32, 40`; padding tokens `16, 24, 32, 48`. Cards use `p-6` (24px), dialogs `p-6` with `gap-6`.

### Elevation: almost flat
- Cards: 1px `#27272a` border (often at 50% alpha) and **no visible shadow** (`shadow-sm` = 0 1px 2px rgba(0,0,0,.05)).
- Depth comes from **surface steps** (`#000 → #09090b → #18181b → #27272a`) and **blur**, not shadows.
- Glow is used as an accent: active tab `0 0 12px rgba(16,185,129,.2)`; pricing CTA `0 0 20px rgba(214,232,96,.3)` + `ring-2 ring-pierre/50`.
- Layer model: `--fui-layer` and `--fui-layer-raised` step up one surface each time a card is nested inside a card.

### Glass
| Element | Recipe |
|---|---|
| Popover (accounts) | `bg rgba(0,0,0,.4)`, `backdrop-filter: blur(24px)`, `border 1px rgba(255,255,255,.1)`, radius 24, w-72 p-4 |
| Modal overlay | `bg rgba(0,0,0,.3)`, `backdrop-blur-md (12px)` |
| Chat composer | `rounded-[32px]`, `bg zinc-900/10`, `backdrop-blur-2xl (40px)`, 1px border |
| Tab pills | `bg rgba(9,9,11,.4)` + `backdrop-blur(4px)` |
| Composer icon buttons | 32px circle, 1px **conic-gradient rim** (`from 220deg, white 5%→28%→5%→12%`) over an inner `radial-gradient(130% 120% at 22% 12%, white/11%, transparent 42%), linear-gradient(165deg, #09090b 45%, white/2%)`, shadow `0 10px 26px rgba(0,0,0,.48)`. A "glossy pebble" look. |

---

## 5. Layout and navigation

- **Collapsed icon rail** (default): 56px (`--sidebar-width-icon: 3.5rem`), pure black, logo at top, 5 icon buttons (32×32, radius 8, `text-muted → text-foreground` on hover/active, no background change), avatar at bottom. Tooltips appear on hover to the right (`02-sidebar-tooltip.png`).
- **Expanded sidebar:** 256px (`16rem`), `#18181b`, items 32px tall, 14px/500, icon + label, a recent-chats list below a divider, user name + settings gear at the bottom. Width animates `0.2s linear` (`28-sidebar-expanded.png`).
- **Top-right:** a round account/bank switcher pill (avatar + chevron) that opens the glass accounts popover.
- **Content:** centered column. Chat `max-w-3xl` (768px); Vision ≈1370px wide with a 2-column card grid; settings ≈480px single column.
- **Section nav inside Vision:** a horizontal row of **pill tabs** with icons, centered, scrollable on mobile (`Visão geral · Transações · Parcelamentos · Assinaturas · Categorias · Cartões`). Each tab is its own route (`/dashboard/transactions`, `/dashboard/recurring`, …).
- **Mobile (<768):** the rail becomes a hamburger with a "Chat >" breadcrumb, tabs scroll horizontally, stat tiles stack, and a "Use the app" banner sits at the top (`25/26-mobile-*.jpg`).

---

## 6. Components

### Buttons
| Variant | Spec |
|---|---|
| Primary | White `#fafafa` bg, `#18181b` text, 14/500, h-48 in forms (h-40 elsewhere), radius 12 in forms / full in CTAs |
| Secondary / outline | `#09090b` bg, 1px `#27272a` border, white text |
| Ghost | transparent → `bg-muted/50` on hover |
| Pricing CTA | h-56 full pill, `ring-2 ring-pierre/50` + lime glow; hover strengthens the ring to /70 |
| Icon (composer) | 32px glossy pebble (see Glass) |
| Send | 32px circle, white when enabled; gray `#52525b` disabled |
| Press feedback | `.fui-pressable` scales to **.97** (sm .95, lg .99) over 150ms `cubic-bezier(.22,1,.36,1)`; agent cards `active:scale-[0.98]` |

### Tab pill (Vision nav)
- Inactive: h-40, `px-16 py-10`, `rgba(9,9,11,.4)` + blur 4px, 1px `#27272a`, text `#d4d4d8`, 14/500, icon 16px.
- **Active:** `bg rgba(16,185,129,.2)`, border `rgba(16,185,129,.5)`, text `#34d399`, glow `0 0 12px rgba(16,185,129,.2)`.
- Transition 150ms `cubic-bezier(.4,0,.2,1)`. The FelineUI `.fui-tabs-pill` variant slides a shared pill via transform/width over 250ms smooth-out.

### Inputs (floating label)
- h-48, radius 12, `#09090b` bg, 1px `#27272a`, padding `8 12 8 16`, 14px.
- **Label rests inside** at 18px muted, and on focus/filled **floats onto the border** at `-top-3`, 14px, with a `bg-background px-1` notch. 200ms transition.
- Focus ring: `0 0 0 2px #09090b, 0 0 0 4px #d4d4d8` (offset ring, light gray).
- Textarea min-h 80, same styling.
- Select: same shell with a chevron; Type select shows a **badge inside the value** (Débito + red "Saída", Crédito + green "Entrada").
- Category combobox: search field "Buscar ou digitar nova categoria…" (you can create a category by typing a new name), grouped list with a colored icon per parent group and plain sub-items.

### Badge
Pill, `px-10 py-2`, 12/600, solid semantic bg (`#ef4444` destructive), white text. FelineUI badge tokens: min-h 22, px 8, py 2. Live badges pop in (scale .6 + blur 2px, bounce ease).

### Cards
- **Vision cards:** radius 8, `#09090b`, border `zinc-800/50`, p-24. Header = uppercase micro-label + right-aligned icon; body = big number; list rows with bank logo (32–40px rounded square) + name / sub-label + right-aligned amount.
- **Hero insight card:** min-h 280, an oversized faint brand watermark in the background, emerald headline (30px/400), friendly AI-written paragraph (the copy **changes on each load**), 3 stat tiles (`#18181b`-ish, radius 8, uppercase label + value), footer with avatar "Pierre" + timestamp.
- **Settings row:** full-width h-56, `p-16`, radius 24, `bg-muted/60` (`rgba(39,39,42,.6)`), icon + label + chevron; hover lightens. Grouped under small muted section titles ("Geral", "Segurança", "Suporte").
- **Stat summary tiles (Transactions):** icon at left, label muted 12px, value colored (expense red `#ef4444` with a trending-down icon, income/balance green).
- **Agent card:** radius 16, `p-12`, `border-border/40`, the image inside at radius 8; hover → `shadow-md`, border to /80, **image scale 1.05 over 500ms**. Snap-scroll carousel with a round arrow button.

### Empty states (used everywhere)
Centered stack: 40px rounded-square icon tile (`#18181b`/`#27272a`) → 14–16px/600 title → 12–14px muted description. FelineUI reveals children with `fui-enter-slide` (12px up + 3px blur, 400ms, staggered 40ms).

### Dialog
- 500px wide (pricing 850px), radius 32, `#09090b`, 1px border, p-24, gap-24, max-h 90vh scroll.
- Title 20–24px/600, muted subtitle, 2-column field grid, footer = Cancel (outline) + primary (white), equal widths.
- Opening animation **`fui-dialog-pop`**: opacity 0→1, scale .96→1, **250ms `cubic-bezier(.22,1,.36,1)`**; close 150ms. Overlay fades 250ms.
- A contextual **Sonner toast** can show *on top of the dialog* (example: "Carteira Pierre: only record cash transactions…").

### Popover / dropdown
Glass (see §4), radius 24, `animate-in fade-in-0 zoom-in-95 slide-in-from-top-2`, 150ms. Opening it blurs the page behind (`19-accounts-popover-glass.png`).

### Switch
44×24 track, `green-500` on / `zinc-800` off, 20px white thumb with `shadow-lg`, translate-x 20px, 150ms.

### Segmented control (Monthly / Yearly)
Track `zinc-800`, pill radius, p-4, h-36; the active segment is `#09090b` with `shadow-sm` and white text, inactive is muted.

### Theme tiles
3 equal tiles (Light / Dark / Auto), radius 24, 2px border `#27272a`; **selected = 2px `--pierre` lime border**. Icon centered, label below.

### Chat
- Empty state: mascot line-art icon → "Como posso te ajudar?" (24/500) → **suggestion list**: rows separated by hairlines (`border-y divide-y border/80`), min-h 56, `↳` arrow icon left, `↗` icon right, hover `bg-muted/50`, active `/75`, 150ms `cubic-bezier(.23,1,.32,1)`.
- Composer pinned to the bottom (absolute, max-w-3xl): glass card radius 32, textarea `pt-16 px-20`, a row of `+` (attach files/images menu) and a mic pebble button, send circle on the right.
- Streaming pieces: `.fui-streaming-chunk` (each new chunk fades in from 2px blur), `.fui-reasoning-window` (slides in 4px), `.fui-shimmer-text` (2s linear "thinking" shimmer), `.fui-status-morph` (spinner ring 1.2s → a check that pops and draws its stroke), and tool-call rows with a flipping chevron. See **Chat reply anatomy** below for the captured sequence.

### Chat reply anatomy (captured live, screenshots `30–36`)

**Message layout**
- **User bubble:** right-aligned, `#18181b` (`bg-surface`), 1px `#27272a`, padding `12 16`, 16/24 text. Asymmetric radius **`24 24 12 24`** (`rounded-t-3xl rounded-bl-3xl rounded-br-xl`): the tail corner is bottom-right. A pencil (edit) icon appears to its left on hover.
- **Assistant message:** **no bubble**, plain 16/24 text on the canvas, full column width (≈736px), paragraphs with `gap-2`. Emoji used as inline section markers (🏦).
- **Footer:** the mascot glyph at the left; copy / 👍 / 👎 icon buttons (16px, muted) at the right.
- A round **scroll-to-bottom** button (40px, outline, pill) floats above the composer when you scroll up.
- While streaming, the **send button turns into a white stop button** (■).

**Streaming sequence (timings from a MutationObserver, t = click)**
| t | Stage | Visual |
|---|---|---|
| 0 → 5.7s | Prompt posted | User bubble appears; the URL changes to `/chat/<uuid>` |
| 5.7s | **Waiting** | Mascot glyph + **`fui-matrix-loader`** (4-column grid of 4px dots, 2px gap, each dot pulsing `opacity .28→1, scale .85→1` over 1.2s with staggered delays) + a playful status line **"Afiando as unhas"** ("sharpening the claws") rendered with **`fui-shimmer-text`** (2s linear gradient sweep) |
| 10s | **Thinking** | Header becomes "Pensando" with a small spinner ring; an elapsed timer sits on the right |
| 10.8s | First prose chunk | Text starts streaming **below** the work header |
| 11–15s | **Tool steps** | Each tool call becomes a timeline row: present tense while running ("Consultando suas contas, seus saldos"), past tense when done ("Consultou…"), with its duration. Running rows get a **lime dot that pings** (`animate-[ping_2s]`) plus a shimmer bar (`animate-step-shimmer` 1.4s); finished rows show a **check in a 20px circle** that pops in (`fui-timeline-done-pop`: scale .25 → 1.09 → 1, 350ms bounce). Older rows collapse into "Ver as 2 etapas anteriores" (show the 2 earlier steps). |
| 15.6s | **Done** | The header collapses to **"Trabalhou por 4s · 7 etapas"** (worked for 4s · 7 steps) with a check and a chevron (`fui-tool-chevron` flips with `scaleY(-1)` over 250ms). Click to expand the full step list (`36-…png`). |
| 15.9s | CTA cards | Action buttons render inside the message |

Step row: min-h 32, `px-1`, 14/20; label muted when finished, white while running; duration right-aligned, 12px muted. The FelineUI timeline draws a **1px `--p-border-strong` connector line** between 20px icons (`left: 9.5px`), and the current item's icon turns `--p-brand`.

**Action CTA inside a reply ("Entrar com Open Finance")**
- 350px max, h-47, radius 20, dark pill with a 1px gap border.
- **"Star border" effect:** two radial-gradient light blobs (`radial-gradient(circle, #fafafa, transparent 10%)`, 300% wide) **travel along the top and bottom edges** (`star-movement-top/bottom`, 4s linear infinite alternate, 70% opacity in dark). A subtle, premium "live" button. Good for Buckstree's "Connect bank" / "Import" CTAs.

**Copy and personality**
- Status lines are cat puns ("Afiando as unhas"), and replies are casual and honest ("Uma correção honesta…").
- Tool names are humanized and grouped ("Consultou suas contas, seus saldos").
- Known glitch: the "Pensando" timer showed **3m 22s** even though the run took 4s (it reads a stale start time). Make sure Buckstree's timer uses the run's own start time.

### Pricing modal
Logo tile → 48px/700 headline → muted subline → Monthly/Yearly segmented → 2 plan cards (left `#18181b` filled, right outlined), "Popular" lime chip, 30px/700 price + muted "/por mês", full-pill CTA with lime glow, and a check-mark feature list in lime.

### Charts (FelineUI tokens; render once data exists)
Line width 1.5px, area fill opacity .22, endpoint dot r 2.5, donut thickness 12 with a 2° gap, inspect-mode mutes the other series to .3. Animations: line **stroke-draw** 400ms, area fade, bars **grow scaleY** 400ms, donut **pop + rotate(-90°)** 350ms, progress/segmented bars **clip-path wipe left→right** 400ms, tooltip glides 160ms and pops at .98 scale, heatmap cells scale .92→1.

---

## 7. Motion system (FelineUI `--fui-*`), the core of the "feel"

### Durations
| Token | Value | Typical use |
|---|---|---|
| micro | 80ms | hover-intent delay |
| quick | 150ms | color/bg changes, press, dialog close |
| fast | 250ms | dialog open, tab pill slide, collapsible, icon swap |
| medium | 350ms | toasts, number exit, sheet close |
| slow | 400ms | sheets, chart draw, skeleton→content |
| very-slow | 500ms | badge/success pop, reasoning window |
| stagger step | 40ms (cap 240ms) | list and empty-state children |
| shimmer | 2s | "thinking" text |
| matrix | 1.2s | loader dots / spinner |

### Easings
- **`smooth-out` `cubic-bezier(.22, 1, .36, 1)`**: the default for nearly everything.
- **`bounce` `cubic-bezier(.34, 1.36, .64, 1)`**: pops (badges, success check, numbers).
- Magnetic slider snap `cubic-bezier(.34, 1.45, .64, 1)` at 380ms.
- Tailwind default `cubic-bezier(.4,0,.2,1)` 150ms on shadcn parts.

### Signature: blur in motion
Almost every enter/exit combines **opacity + small translate + 2–8px blur**:
- `felineui-widget-in`: translateY(12px) + blur(8px) → none.
- `felineui-item-in`: translateY(8px), staggered 40ms.
- `fui-text-in/out`: opacity + blur(2px), 180ms; used for **text morphs** when a label changes.
- **Animated numbers** (`fui-animated-number`): the old digit slides out 8px up with a 1.2px blur over 155ms; the new digit either **pops** (scale .7 → 1.03 → 1, 600ms bounce) or eases in subtly (2.2px, 455ms). Use this for balances.
- `page-fade-in`: opacity 0 + scale .98 → 1 between routes.
- Error **shake**: ±6px → ±4px over 280ms on invalid forms.
- Success check: pop scale .5 + blur 10px, bounce.
- Skeleton: `fui-pulse` opacity 1 → .55, 1.6s; skeleton → content cross-fades with blur and the container animates its height.
- **Reduced motion:** every animation has a `[data-reduced="true"]` off-switch. Copy this pattern.

---

## 8. Information architecture and features seen

| Area | Route | Contents |
|---|---|---|
| Chat (home) | `/chat` | AI assistant, 3 suggested prompts, attach files/images, voice input, chat history in the expanded sidebar |
| Agents | `/agents` | Looping video hero ("Seus agentes trabalham por você"), plan quota "0 de 1 agentes", counters (Ativos / Pausados / Disparos), **suggested agent templates** (13 personas with illustrated portraits: investments, flight deals, spending-limit alert, duplicate-charge finder, category fixer, daily good-morning…), **My Agents** grid with schedule (Semanal / Mensal), an Active toggle, and a per-agent **run-history modal** (last 10 runs) |
| Vision → Overview | `/dashboard` | AI hero insight + 3 KPIs, current-accounts card (total + per-account rows), credit cards card, spending pace chart, **spending heatmap**, spending by category, recent transactions, detected subscriptions |
| Vision → Transactions | `/dashboard/transactions` | Filters (period, account, type, sort, "show hidden" toggle), 4 summary tiles (Total count, Expenses, Income, Balance), search, **New Transaction** dialog, pagination with page size |
| Vision → Installments | `/dashboard/recurring` | Installment purchases (parcelamentos) |
| Vision → Subscriptions | `/dashboard/subscriptions` | Auto-detected after ≥2 payments; account filter; manual **Add** |
| Vision → Categories | `/dashboard/categories` | Month switcher (‹ Dezembro de 2026 ›), monthly total, category list |
| Vision → Cards | `/dashboard/credit-cards` | Current bill (Fatura atual) hero, your cards list |
| Card / Investments | `/credit-cards`, `/investments` | App-only promos (QR code + phone mockup) |
| Account | `/my-account` | Plan and connections tiles, Rate us, Profile, Preferences (sounds, haptics, theme), Subscription (bank-connection quota bar), Apps, Published pages, **API Keys**, Change password, Report a problem, Support, Sign out |
| Upgrade | modal | Free / Pro (R$39) / Premium (R$199: API + MCP, 10 agents) |

Data model hints: a built-in cash wallet account ("Carteira Pierre"), transactions with type Debit (Saída) / Credit (Entrada), category + sub-category, currency per transaction (BRL default), and bank connections via Open Finance.

---

## 9. What to borrow for Buckstree (and what to improve)

**Borrow**
1. A token architecture split like FelineUI: color `--p-*`, motion `--fui-*`, and per-category `--cat`/`--cat-fg` pairs.
2. A zinc-950/900/800 surface ladder on near-black, with one loud accent.
3. Pill controls, 24–32px card/dialog radii, floating-label 48px inputs.
4. Blur-in motion on a single `cubic-bezier(.22,1,.36,1)`, animated numbers for money, press-scale .97.
5. Glass only where it earns its keep: popovers, the overlay and the composer.
6. Friendly AI headline on the dashboard, and empty states with icon tile + title + hint everywhere.

**Improve (gaps seen in Pierre)**
- Two competing greens (emerald for Vision, lime for brand, green-500 for switches): pick **one** accent ramp.
- Vision cards use radius 8 while the rest of the app uses 24–32. Unify the radius.
- No keyboard shortcuts or command palette are visible. Buckstree's keyboard-first entry (FEATURES §2) is a real differentiator.
- Investments and Cards are app-only on the web. Buckstree is desktop, so give them full screens (holdings, amortization, net-worth timeline).
- No budgeting, reconciliation, rules, import or reports UI exists. Those are all Buckstree territory and need their own component patterns (envelope rows, Sankey, rule builder, import mapper).

See `tokens.css` in this folder for a drop-in starting token sheet.
