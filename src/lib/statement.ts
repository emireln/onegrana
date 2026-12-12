/**
 * Bank statement import. Statements arrive as CSV in whatever shape the bank
 * likes; Tri (the configured AI provider) reads them into rows. Without an
 * AI connection a built-in reader handles the common shapes: date, amount
 * (or debit/credit), description, optional id.
 */
import { complete } from './ai/complete'
import { findMerchant, normalize } from './merchants'
import type { Account, Category, Transaction } from './types'

export interface StatementRow {
  /** YYYY-MM-DD */
  date: string
  /** Cents, from the account holder's side: negative = money out */
  amount: number
  /** Line as the bank wrote it */
  description: string
  /** Who the money went to or came from, cleaned up */
  payee: string
  categoryId: string | null
  /** The bank's own id for the line, when it has one */
  ref: string | null
  /** Running account balance after this line, in cents, when the file has one */
  balance?: number | null
}

export interface Statement {
  rows: StatementRow[]
  institution: string | null
  /** 'ai' when Tri read it, 'local' for the built-in reader */
  reader: 'ai' | 'local'
  /** Balance at the end of the statement (holder's side, cents), when the file states it */
  endingBalance: number | null
}

// ── Reading the file ────────────────────────────────────────────────────

/** UTF-8, falling back to Windows-1252 (many Brazilian banks still export Latin-1). */
export async function readText(file: File): Promise<string> {
  const buf = await file.arrayBuffer()
  const utf8 = new TextDecoder('utf-8').decode(buf)
  const text = utf8.includes('�') ? new TextDecoder('windows-1252').decode(buf) : utf8
  return text.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
}

export function detectDelimiter(text: string): string {
  const lines = text.split('\n').filter((l) => l.trim()).slice(0, 20)
  let best = ','
  let bestScore = -1
  for (const d of [',', ';', '\t', '|']) {
    const counts = lines.map((l) => splitLine(l, d).length)
    const mode = counts.sort((a, b) => counts.filter((c) => c === b).length - counts.filter((c) => c === a).length)[0] ?? 1
    const score = mode > 1 ? counts.filter((c) => c === mode).length * mode : 0
    if (score > bestScore) {
      bestScore = score
      best = d
    }
  }
  return best
}

function splitLine(line: string, d: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === d) {
      out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  out.push(cur.trim())
  return out
}

export function parseCsv(text: string): string[][] {
  const d = detectDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === d) {
      row.push(cur.trim())
      cur = ''
    } else if (ch === '\n') {
      row.push(cur.trim())
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
      cur = ''
    } else cur += ch
  }
  row.push(cur.trim())
  if (row.some((c) => c !== '')) rows.push(row)
  return rows
}

// ── Values ──────────────────────────────────────────────────────────────

/** "1.234,56", "-1,234.56", "R$ -12,00", "(12.00)", "12,00 D" → cents, or null. */
export function parseMoney(raw: string): number | null {
  let s = raw.trim()
  if (!s) return null
  let sign = 1
  if (/^\(.*\)$/.test(s)) {
    sign = -1
    s = s.slice(1, -1)
  }
  if (/\s*[dD]$/.test(s) && !/[a-ce-zA-CE-Z]/.test(s.slice(0, -1))) {
    sign = -sign
    s = s.replace(/\s*[dD]$/, '')
  } else s = s.replace(/\s*[cC]$/, '')
  s = s.replace(/[^\d,.\-+]/g, '')
  if (s.includes('-')) sign = -sign
  s = s.replace(/[-+]/g, '')
  if (!/\d/.test(s)) return null
  const last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
  let normalized = s
  if (last >= 0) {
    const tail = s.length - last - 1
    const oneKind = (s.match(/[.,]/g) ?? []).every((c) => c === s[last])
    // "1.234" / "1,234,567": thousands only. Otherwise the last separator is the decimal point.
    normalized = tail === 3 && oneKind ? s.replace(/[.,]/g, '') : `${s.slice(0, last).replace(/[.,]/g, '')}.${s.slice(last + 1)}`
  }
  const n = Number(normalized)
  return Number.isFinite(n) ? Math.round(n * 100) * sign : null
}

/** Dates as banks write them → YYYY-MM-DD. `dayFirst` settles 03/04 ambiguity. */
export function parseDate(raw: string, dayFirst = true): string | null {
  const s = raw.trim()
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (m) return iso(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (m) {
    let [a, b] = [+m[1], +m[2]]
    let y = +m[3]
    if (y < 100) y += 2000
    if (a > 12) return iso(y, b, a)
    if (b > 12) return iso(y, a, b)
    if (!dayFirst) [a, b] = [b, a]
    return iso(y, b, a)
  }
  return null
}

/**
 * Day-first or month-first for a whole column. Any part above 12 settles it;
 * otherwise the reading with the shorter span wins, since a statement covers
 * days or weeks (10/12, 09/12, 08/12 is three days, not three months).
 */
export function dateOrder(values: string[], fallback: boolean): boolean {
  const pairs = values.map((v) => v.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)).filter((m): m is RegExpMatchArray => !!m)
  if (pairs.some((m) => +m[1] > 12)) return true
  if (pairs.some((m) => +m[2] > 12)) return false
  const span = (dayFirst: boolean) => {
    const times = pairs.map((m) => Date.parse(parseDate(m[0], dayFirst) ?? '')).filter(Number.isFinite)
    return times.length ? Math.max(...times) - Math.min(...times) : 0
  }
  const [d, m] = [span(true), span(false)]
  return d === m ? fallback : d < m
}

function iso(y: number, mo: number, d: number) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// ── Payees and categories ───────────────────────────────────────────────

const TRANSFER_PREFIX =
  /^(transfer[eê]ncia (enviada|recebida)( pelo pix)?|pix (enviado|recebido)|pagamento (de boleto )?efetuado|compra (no )?(d[eé]bito|cr[eé]dito)|compra|pagamento|debito automatico|d[eé]bito autom[aá]tico|transfer(ence)? (to|from)|payment (to|from)|purchase( at)?|pos)\s*[-:]?\s*/i

/** "Transferência enviada pelo Pix - LUXTEL INTERNET - 09.022…" → "Luxtel Internet". */
export function cleanPayee(description: string): string {
  const merchant = findMerchant(description)
  if (merchant) return merchant.name
  const parts = description.split(/\s+-\s+/).map((p) => p.trim()).filter(Boolean)
  let pick = parts[0] ?? description
  if (parts.length > 1 && TRANSFER_PREFIX.test(parts[0] + ' ')) pick = parts[1]
  else {
    const stripped = pick.replace(TRANSFER_PREFIX, '')
    // "Pagamento de fatura" is the whole story, not a prefix plus a name
    if (stripped && !/^(de|da|do|das|dos|para|to|of|for|em|no|na)\b/i.test(stripped)) pick = stripped
  }
  pick = pick
    .replace(/\b\d{2,3}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, '')
    .replace(/[•*]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (pick.length > 48) pick = pick.slice(0, 46).trimEnd() + '…'
  return pick === pick.toUpperCase() ? titleCase(pick) : pick
}

const SMALL = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'of', 'the', 'and', 'em'])
function titleCase(s: string) {
  return s
    .toLowerCase()
    .split(' ')
    .map((w, i) => (i > 0 && SMALL.has(w) ? w : w.replace(/^\p{L}/u, (c) => c.toUpperCase())))
    .join(' ')
    .replace(/\b(Ltda|S\.?a|Me|Eireli|Ip|Inc|Llc)\b\.?/gi, (w) => w.toUpperCase().replace('S.A', 'S.A.'))
}

const KEYWORDS: [RegExp, string][] = [
  [/sal[aá]rio|payroll|salary|folha de pagamento/, 'cat-salary'],
  [/rendimento|juros sobre|interest|dividend/, 'cat-interest'],
  [/tarifa|anuidade|\biof\b|fee\b|encargo/, 'cat-fees'],
  [/aluguel|\brent\b|condom[ií]nio/, 'cat-rent'],
  [/internet|fibra|telecom|banda larga|broadband/, 'cat-internet'],
  [/energia|eletric|\bluz\b|saneamento|[aá]gua|\bg[aá]s\b|utility|electric/, 'cat-utilities'],
  [/supermercado|mercado(?! ?(livre|pago))|atacad|hortifruti|grocery|padaria|a[cç]ougue/, 'cat-groceries'],
  [/restaurante|lanchonete|pizzaria|burger|bar e|churrascaria|restaurant|delivery/, 'cat-restaurants'],
  [/caf[eé]|coffee|cafeteria/, 'cat-coffee'],
  [/posto|combust[ií]vel|gasolina|shell|ipiranga|petrobras|\bfuel\b|gas station/, 'cat-fuel'],
  [/uber|\b99\b|t[aá]xi|cabify|lyft/, 'cat-rides'],
  [/farm[aá]cia|drogaria|pharmacy|droga/, 'cat-pharmacy'],
  [/academia|\bgym\b|smart ?fit|fitness/, 'cat-gym'],
  [/curso|escola|faculdade|universidade|course|school/, 'cat-courses'],
  [/livraria|livro|book/, 'cat-books'],
  [/seguro|insurance/, 'cat-insurance'],
]

export function guessCategory(payee: string, description: string, amount: number, categories: Category[]): string | null {
  const known = new Set(categories.map((c) => c.id))
  const ok = (id: string | null) => (id && known.has(id) ? id : null)
  const merchant = findMerchant(payee) ?? findMerchant(description)
  const text = normalize(`${payee} ${description}`)
  for (const [re, id] of KEYWORDS) {
    if (!re.test(text)) continue
    const cat = categories.find((c) => c.id === id)
    if (cat && (cat.kind === 'income') === amount > 0) return ok(id)
  }
  if (amount > 0) return ok('cat-income')
  return ok(merchant?.categoryId ?? null) ?? ok('cat-other')
}

// ── Built-in reader ─────────────────────────────────────────────────────

const H = {
  date: /^(data|date|fecha|dt|data (da )?(transa[cç][aã]o|lan[cç]amento|movimenta[cç][aã]o)|transaction date|posted( date)?|booking date)$/,
  amount: /^(valor|amount|value|montante|quantia|valor \(r\$\)|valor r\$|importe|total)$/,
  debit: /^(d[eé]bito|debit|sa[ií]da|withdrawal|money out|valor d[eé]bito)$/,
  credit: /^(cr[eé]dito|credit|entrada|deposit|money in|valor cr[eé]dito)$/,
  description: /^(descri[cç][aã]o|description|hist[oó]rico|memo|lan[cç]amento|detalhes|details|estabelecimento|title|t[ií]tulo|narrative|payee|nome)$/,
  ref: /^(identificador|id|ref|reference|refer[eê]ncia|documento|n[uú]mero|transaction id|fitid)$/,
  balance: /^(saldo|balance|running balance|available balance|saldo (final|atual|apos|ap[oó]s lan[cç]amento|do dia|disponivel|dispon[ií]vel))$/,
}

export function readLocally(rows: string[][], categories: Category[], dayFirst: boolean): StatementRow[] {
  // Header: the first row whose cells name a date and an amount (or debit/credit)
  const headerIdx = rows.findIndex((r) => {
    const cells = r.map((c) => normalize(c))
    return cells.some((c) => H.date.test(c)) && cells.some((c) => H.amount.test(c) || H.debit.test(c) || H.credit.test(c))
  })
  const header = headerIdx >= 0 ? rows[headerIdx].map((c) => normalize(c)) : []
  const body = rows.slice(headerIdx + 1)
  const col = (re: RegExp) => header.findIndex((c) => re.test(c))

  let dateCol = col(H.date)
  let amountCol = col(H.amount)
  const debitCol = col(H.debit)
  const creditCol = col(H.credit)
  let descCol = col(H.description)
  const refCol = col(H.ref)
  const balanceCol = col(H.balance)

  // No header: infer from the values in the first rows
  const sample = body.slice(0, 30)
  const width = Math.max(...sample.map((r) => r.length), 0)
  const share = (i: number, test: (v: string) => boolean) => sample.filter((r) => r[i] && test(r[i])).length / Math.max(1, sample.length)
  if (dateCol < 0) dateCol = [...Array(width).keys()].find((i) => share(i, (v) => parseDate(v) !== null) > 0.7) ?? -1
  if (amountCol < 0 && debitCol < 0 && creditCol < 0)
    amountCol = [...Array(width).keys()].find((i) => i !== dateCol && share(i, (v) => /\d/.test(v) && /^[\s()R$€£+\-\d.,DCdc]+$/.test(v) && parseMoney(v) !== null) > 0.7) ?? -1
  if (descCol < 0) {
    let longest = -1
    let len = 0
    for (let i = 0; i < width; i++) {
      if (i === dateCol || i === amountCol || i === debitCol || i === creditCol || i === refCol || i === balanceCol) continue
      const avg = sample.reduce((s, r) => s + (r[i]?.length ?? 0), 0) / Math.max(1, sample.length)
      if (avg > len) [longest, len] = [i, avg]
    }
    descCol = longest
  }
  if (dateCol < 0 || (amountCol < 0 && debitCol < 0 && creditCol < 0)) return []

  dayFirst = dateOrder(body.map((r) => r[dateCol] ?? ''), dayFirst)

  const out: StatementRow[] = []
  for (const r of body) {
    const date = parseDate(r[dateCol] ?? '', dayFirst)
    if (!date) continue
    let amount: number | null
    if (amountCol >= 0) amount = parseMoney(r[amountCol] ?? '')
    else amount = (parseMoney(r[creditCol] ?? '') ?? 0) - Math.abs(parseMoney(r[debitCol] ?? '') ?? 0)
    if (!amount) continue
    const description = (descCol >= 0 ? r[descCol] : '') || '—'
    const payee = cleanPayee(description)
    out.push({
      date,
      amount,
      description,
      payee,
      categoryId: guessCategory(payee, description, amount, categories),
      ref: refCol >= 0 ? r[refCol] || null : null,
      balance: balanceCol >= 0 ? parseMoney(r[balanceCol] ?? '') : null,
    })
  }
  return out
}

// ── Tri's reader ────────────────────────────────────────────────────────

const CHUNK = 60

function categoryList(categories: Category[]) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  return categories
    .filter((c) => c.kind !== 'adjustment')
    .map((c) => `${c.id}: ${c.parentId ? `${byId.get(c.parentId)?.name} › ` : ''}${c.name} (${c.kind})`)
    .join('\n')
}

function systemPrompt(categories: Category[], account: Account | null) {
  return [
    `You read bank and credit card statement exports (CSV, any bank, any language, any column layout) and turn them into clean transactions for a personal finance app.`,
    `Reply with JSON only, no prose and no code fences, in exactly this shape:`,
    `{"institution": string|null, "endingBalance": number|null, "rows": [{"date": "YYYY-MM-DD", "amount": number, "description": string, "payee": string, "categoryId": string|null, "ref": string|null, "balance": number|null}]}`,
    ``,
    `Rules:`,
    `- One row per real transaction. Skip headers, balances (saldo), totals, subtotals and empty lines. Never invent or merge rows.`,
    `- amount is in the account's currency units (e.g. 81.87), signed from the account holder's side: money out is negative, money in is positive. Credit card exports often list purchases as positive and payments as negative: flip them so purchases are negative.`,
    `- Work out the date format from the whole file (Brazilian files are DD/MM/YYYY).`,
    `- description: the original line text, unchanged.`,
    `- payee: the merchant, company or person, short and readable in normal capitalisation ("Luxtel Internet", "iFood", "Maria Souza"). Drop transfer boilerplate, tax ids (CPF/CNPJ), bank names, agency and account numbers.`,
    `- categoryId: the best id from the list below for this transaction, or null if unsure. Income needs an income category, spending an expense one.`,
    `- ref: the bank's transaction id column if there is one, else null.`,
    `- balance: the running account balance after this row if the file has a balance column (saldo), else null. Same sign rule as amount: for credit cards, money owed is negative.`,
    `- endingBalance: the closing balance the file states (e.g. "Saldo final", "Closing balance"), signed the same way, else null.`,
    `- institution: the bank or card issuer if the file makes it clear (e.g. "Nubank"), else null.`,
    account ? `- The file belongs to the account "${account.name}" (${account.subtype}${account.institution ? `, ${account.institution}` : ''}).` : '',
    ``,
    `Categories:`,
    categoryList(categories),
  ]
    .filter((l) => l !== '')
    .join('\n')
}

function extractJson(text: string): { institution?: string | null; endingBalance?: unknown; rows?: unknown[] } {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error('import.err.unreadable')
  return JSON.parse(text.slice(start, end + 1))
}

function coerceRow(raw: unknown, categories: Set<string>): StatementRow | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const date = typeof r.date === 'string' ? parseDate(r.date) : null
  const amount = typeof r.amount === 'number' && Number.isFinite(r.amount) ? Math.round(r.amount * 100) : typeof r.amount === 'string' ? parseMoney(r.amount) : null
  if (!date || !amount) return null
  const description = String(r.description ?? '').trim() || String(r.payee ?? '—')
  const payee = String(r.payee ?? '').trim() || cleanPayee(description)
  const categoryId = typeof r.categoryId === 'string' && categories.has(r.categoryId) ? r.categoryId : null
  const balance = typeof r.balance === 'number' && Number.isFinite(r.balance) ? Math.round(r.balance * 100) : typeof r.balance === 'string' ? parseMoney(r.balance) : null
  return { date, amount, description, payee, categoryId, ref: typeof r.ref === 'string' && r.ref ? r.ref : null, balance }
}

export async function readWithAi(text: string, categories: Category[], account: Account | null, onProgress: (done: number, total: number) => void, signal: { cancelled: boolean }): Promise<Statement> {
  const lines = text.split('\n').filter((l) => l.trim())
  // Keep the header (and any preamble) with every chunk so each one stands alone
  const headerLines = lines.slice(0, Math.min(3, lines.length))
  const rest = lines.slice(headerLines.length)
  const chunks: string[] = []
  for (let i = 0; i < Math.max(1, rest.length); i += CHUNK) chunks.push([...headerLines, ...rest.slice(i, i + CHUNK)].join('\n'))

  const known = new Set(categories.map((c) => c.id))
  const system = systemPrompt(categories, account)
  const rows: StatementRow[] = []
  const seenRefs = new Set<string>()
  const headerOverlapKeys = new Set<string>()
  let institution: string | null = null
  let stated: number | null = null
  onProgress(0, chunks.length)
  for (let i = 0; i < chunks.length; i++) {
    if (signal.cancelled) break
    const note = i > 0 ? `This is part ${i + 1} of ${chunks.length}; the first lines repeat the file's header, which may also hold rows already sent in part 1 — skip rows that belong to the header block.` : ''
    const reply = await complete(system, `${note}\n\nStatement file:\n\n${chunks[i]}`.trim(), { signal })
    if (signal.cancelled) break
    const json = extractJson(reply)
    institution ??= typeof json.institution === 'string' && json.institution ? json.institution : null
    if (stated === null && typeof json.endingBalance === 'number' && Number.isFinite(json.endingBalance)) stated = Math.round(json.endingBalance * 100)
    let addedInChunk = 0
    for (const raw of json.rows ?? []) {
      const row = coerceRow(raw, known)
      if (!row) continue
      if (row.ref && seenRefs.has(row.ref)) continue
      const key = `${row.date}|${row.amount}|${normalize(row.description)}`
      if (i > 0 && addedInChunk < headerLines.length && headerOverlapKeys.has(key)) continue
      if (row.ref) seenRefs.add(row.ref)
      if (i === 0 && addedInChunk < headerLines.length) headerOverlapKeys.add(key)
      rows.push({ ...row, categoryId: row.categoryId ?? guessCategory(row.payee, row.description, row.amount, categories) })
      addedInChunk++
    }
    onProgress(i + 1, chunks.length)
  }
  return { rows, institution, reader: 'ai', endingBalance: stated ?? endingBalance(rows) }
}

/**
 * Balance after the statement's last transaction, from the running balance
 * column. Files list oldest-first or newest-first; the order of the rows on
 * the last day tells which one closed the day.
 */
export function endingBalance(rows: StatementRow[]): number | null {
  const withBalance = rows.filter((r) => typeof r.balance === 'number')
  if (!withBalance.length) return null
  const ascending = rows[0].date <= rows[rows.length - 1].date
  const last = withBalance.reduce((max, r) => (r.date > max ? r.date : max), withBalance[0].date)
  const sameDay = withBalance.filter((r) => r.date === last)
  return (ascending ? sameDay[sameDay.length - 1] : sameDay[0]).balance ?? null
}

/** Last date in the statement. */
export function statementEnd(rows: StatementRow[]): string {
  return rows.reduce((max, r) => (r.date > max ? r.date : max), rows[0]?.date ?? '')
}

/**
 * Starting balance that makes the account read `target` at the end of
 * `endDate`, counting every posting already in the ledger plus the ones
 * being imported (which replace any copies with the same id).
 */
export function openingBalanceFor(accountId: string, target: number, endDate: string, existing: Transaction[], incoming: Transaction[]): number {
  const replaced = new Set(incoming.map((t) => t.id))
  let sum = 0
  for (const t of [...existing.filter((x) => !replaced.has(x.id)), ...incoming]) {
    if (t.date > endDate) continue
    for (const p of t.postings) if (p.accountId === accountId) sum += p.amount
  }
  return target - sum
}

/** Institution from the file name, e.g. "NU_7574…csv" → Nubank. */
export function institutionFromName(name: string): string | null {
  const n = normalize(name)
  if (/^nu\b|nubank/.test(n)) return 'Nubank'
  return findMerchant(n)?.name ?? null
}

// ── Into the ledger ─────────────────────────────────────────────────────

function hash(s: string) {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193)
    h2 = Math.imul(h2 ^ c, 0x5bd1e995)
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)
}

function rowBaseKey(row: StatementRow) {
  return `${row.ref ?? ''}|${row.date}|${row.amount}|${normalize(row.description)}`
}

/** 0-based occurrence index per identical row so same-day duplicate purchases keep distinct ids. */
export function rowOccurrences(rows: StatementRow[]): number[] {
  const counts = new Map<string, number>()
  return rows.map((row) => {
    const key = rowBaseKey(row)
    const n = counts.get(key) ?? 0
    counts.set(key, n + 1)
    return n
  })
}

/** Same line of the same account always gets the same id, so re-importing never duplicates. */
export function importId(accountId: string, row: StatementRow, occurrence = 0) {
  const suffix = occurrence > 0 ? `|#${occurrence}` : ''
  return `txn-imp-${hash(`${accountId}|${rowBaseKey(row)}${suffix}`)}`
}

export function toTransaction(row: StatementRow, accountId: string, fallbackCategory: (income: boolean) => string, occurrence = 0): Transaction {
  const id = importId(accountId, row, occurrence)
  const cents = Math.abs(row.amount)
  const income = row.amount > 0
  const categoryId = row.categoryId ?? fallbackCategory(income)
  return {
    id,
    date: row.date,
    payee: row.payee,
    rawPayee: row.description,
    memo: null,
    status: 'cleared',
    tags: ['import'],
    postings: income
      ? [
          { id: `${id}-a`, accountId: null, categoryId, amount: -cents },
          { id: `${id}-b`, accountId, categoryId: null, amount: cents },
        ]
      : [
          { id: `${id}-a`, accountId, categoryId: null, amount: -cents },
          { id: `${id}-b`, accountId: null, categoryId, amount: cents },
        ],
  }
}
