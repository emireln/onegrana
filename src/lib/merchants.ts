/**
 * Known platforms, shops and services, with their bundled logos. A payee is
 * matched against each brand's name, slug and aliases as whole words; very
 * short or everyday-word names (TIM, Claro, Vivo, Oi…) only count at the
 * start of the payee, so "ao vivo" or a friend called Tim never match.
 */
import catalog from './merchant-catalog.json'

const files = import.meta.glob<string>('../assets/merchants/*.webp', { eager: true, query: '?url', import: 'default' })
const LOGOS = new Map(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url]))

export interface Merchant {
  slug: string
  name: string
  logo: string
  /** Starter category id the brand usually belongs to */
  categoryId: string | null
}

const AMBIGUOUS = new Set(['claro', 'vivo', 'oi', 'tim', 'rico', 'pier', 'ring', 'lime', 'bird', 'max', 'target', 'chase', 'natura', 'esfera', 'smiles', 'hopi', 'movida', 'inter', 'caixa', 'delta', 'american', 'azul', 'dux', 'raia', 'cna', 'aaa', 'shell', 'zara', 'hering', 'mint', 'loggi', 'riachuelo', 'manifest', 'livelo', 'tag'])

export function normalize(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\+/g, ' plus ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

interface Pattern {
  term: string
  /** Must open the payee instead of appearing anywhere */
  leading: boolean
  merchant: Merchant
}

let patterns: Pattern[] | null = null

function compile(): Pattern[] {
  const out: Pattern[] = []
  for (const [slug, name, aliases, cat] of catalog as [string, string, string[], string | null][]) {
    const logo = LOGOS.get(slug)
    if (!logo) continue
    const merchant: Merchant = { slug, name, logo, categoryId: cat ? `cat-${cat}` : null }
    const terms = new Set([normalize(slug.replace(/-and-/g, ' and ').replace(/-/g, ' ')), normalize(name), ...aliases.map(normalize)])
    for (const term of terms) {
      if (!term) continue
      out.push({ term, leading: term.length <= 3 || AMBIGUOUS.has(term), merchant })
      // Statements often run names together: "MERCADOLIVRE*LOJA", "UBEREATS"
      const squashed = term.replace(/ /g, '')
      if (squashed !== term && squashed.length >= 7) out.push({ term: squashed, leading: false, merchant })
    }
  }
  // Longest first, so "Amazon Prime" wins over "Amazon" and "Uber Eats" over "Uber"
  return out.sort((a, b) => b.term.length - a.term.length)
}

/** After a short or everyday-word name only a company suffix may follow: "TIM S A" yes, "Tim Silva" no. */
const COMPANY_TAIL = /^(s a|sa|ltda|me|eireli|inc|llc|co|corp|brasil|br|com|com br|celular|movel|fibra|internet|telecom|tecnologia|taxi|pop|recarga|pre pago|pos pago|app|online|store|loja|[0-9]+)?$/

function leadingMatch(text: string, term: string) {
  if (!text.startsWith(` ${term} `)) return false
  return COMPANY_TAIL.test(text.slice(term.length + 2).trim())
}

const cache = new Map<string, Merchant | null>()

export function findMerchant(payee: string | null | undefined): Merchant | null {
  if (!payee) return null
  const hit = cache.get(payee)
  if (hit !== undefined) return hit
  patterns ??= compile()
  const text = ` ${normalize(payee)} `
  let found: Merchant | null = null
  for (const p of patterns) {
    if (p.leading ? leadingMatch(text, p.term) : text.includes(` ${p.term} `)) {
      found = p.merchant
      break
    }
  }
  if (cache.size > 5000) cache.clear()
  cache.set(payee, found)
  return found
}

