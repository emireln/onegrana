import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { IconArrowUp, IconCheck, IconPlus } from '@/components/icons'
import { TriAvatar } from '@/components/mascot'
import { Button } from '@/components/ui/Button'
import { Badge, CategoryMark } from '@/components/ui/Controls'
import { Dialog } from '@/components/ui/Dialog'
import { Select, type SelectOption } from '@/components/ui/Select'
import { MerchantLogo } from '@/features/transactions/TxnRow'
import { findMerchant } from '@/lib/merchants'
import { SUBTYPE_ICON } from '@/features/accounts/subtypes'
import { useT } from '@/i18n'
import { AiUnavailable } from '@/lib/ai/complete'
import { catColor } from '@/lib/aggregates'
import { cn, EASE } from '@/lib/cn'
import { formatDate, formatMoney, uid } from '@/lib/format'
import { endingBalance, importId, institutionFromName, openingBalanceFor, parseCsv, parseMoney, readLocally, readText, readWithAi, rowOccurrences, statementEnd, toTransaction, type Statement, type StatementRow } from '@/lib/statement'
import { MoneyInput, centsToInput } from '@/components/ui/MoneyInput'
import type { Account, Category } from '@/lib/types'
import { useLedger, useLedgerIndex } from '@/store/ledger'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'

type Phase = { step: 'pick' } | { step: 'reading'; done: number; total: number } | { step: 'review'; statement: Statement; fileName: string }

const NEW = 'new'
const ACCEPT = '.csv,.tsv,.txt,text/csv'

export function ImportDialog() {
  const open = useUi((s) => s.importDialog)
  const file = useUi((s) => s.importFile)
  const close = () => useUi.getState().setImportDialog(false)

  // Dropping a CSV anywhere in the app opens the import with it
  useEffect(() => {
    const isFile = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const over = (e: DragEvent) => isFile(e) && e.preventDefault()
    const drop = (e: DragEvent) => {
      const f = e.dataTransfer?.files[0]
      if (!f || !/\.(csv|tsv|txt)$/i.test(f.name)) return
      e.preventDefault()
      useUi.getState().setImportDialog(true, f)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [])

  return (
    <Dialog open={open} onClose={close} className="max-w-4xl p-0">
      {open && <ImportBody initialFile={file} onClose={close} />}
    </Dialog>
  )
}

function ImportBody({ initialFile, onClose }: { initialFile: File | null; onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const snapshot = useLedgerIndex()?.snap ?? null
  const upsertMany = useLedger((s) => s.upsertMany)
  const upsertAccount = useLedger((s) => s.upsertAccount)
  const locale = useSettings((s) => s.locale)
  const currency = useSettings((s) => s.currency)
  const [phase, setPhase] = useState<Phase>({ step: 'pick' })
  const [error, setError] = useState<string | null>(null)
  const [account, setAccount] = useState<string>(NEW)
  const [rows, setRows] = useState<(StatementRow & { on: boolean; dup: boolean; occ: number })[]>([])
  const [busy, setBusy] = useState(false)
  /** Balance on the statement's last day, as typed (amount owed for cards and loans) */
  const [balance, setBalance] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const signal = useRef({ cancelled: false })

  useEffect(() => () => {
    signal.current.cancelled = true
  }, [])

  const accounts = useMemo(() => (snapshot?.accounts ?? []).filter((a) => !a.archived), [snapshot])
  const categories = useMemo(() => snapshot?.categories ?? [], [snapshot])
  const existing = useMemo(() => new Set((snapshot?.transactions ?? []).map((tx) => tx.id)), [snapshot])

  const read = async (file: File) => {
    setError(null)
    signal.current.cancelled = true
    const runSignal = { cancelled: false }
    signal.current = runSignal
    setPhase({ step: 'reading', done: 0, total: 1 })
    try {
      const text = await readText(file)
      if (runSignal.cancelled) return
      const target = accounts.find((a) => a.id === account) ?? null
      let statement: Statement
      try {
        statement = await readWithAi(text, categories, target, (done, total) => !runSignal.cancelled && setPhase({ step: 'reading', done, total }), runSignal)
      } catch (e) {
        if (runSignal.cancelled) return
        if (!(e instanceof AiUnavailable)) console.warn('AI statement reader failed, using the built-in one', e)
        const rows = readLocally(parseCsv(text), categories, locale === 'pt-BR' || !/^en/.test(navigator.language))
        statement = { rows, institution: null, reader: 'local', endingBalance: endingBalance(rows) }
      }
      if (runSignal.cancelled) return setPhase({ step: 'pick' })
      statement.institution ??= institutionFromName(file.name)
      if (!statement.rows.length) {
        setPhase({ step: 'pick' })
        return setError(t('import.err.empty'))
      }
      const match = accounts.find((a) => statement.institution && [a.institution, a.name].some((n) => n?.toLowerCase().includes(statement.institution!.toLowerCase())))
      const chosen = match?.id ?? (accounts.length && !statement.institution ? accounts[0].id : NEW)
      setAccount(chosen)
      setRows(markDuplicates(statement.rows, chosen))
      setBalance(statement.endingBalance === null ? '' : centsToInput(owes(chosen) ? -statement.endingBalance : statement.endingBalance, locale))
      setPhase({ step: 'review', statement, fileName: file.name })
    } catch (e) {
      if (runSignal.cancelled) return
      setPhase({ step: 'pick' })
      setError(t.msg(e instanceof Error ? e.message : String(e)))
    }
  }

  const owes = (accountId: string) => accounts.find((a) => a.id === accountId)?.kind === 'liability'

  const markDuplicates = (list: StatementRow[], accountId: string) => {
    const occs = rowOccurrences(list)
    return list.map((r, i) => {
      const occ = occs[i]
      const dup = accountId !== NEW && existing.has(importId(accountId, r, occ))
      return { ...r, on: !dup, dup, occ }
    })
  }

  useEffect(() => {
    if (initialFile) void read(initialFile)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile])

  const institution = phase.step === 'review' ? phase.statement.institution : null
  const accountOptions: SelectOption[] = [
    ...accounts.map((a) => {
      const Glyph = SUBTYPE_ICON[a.subtype]
      return { value: a.id, label: a.name, hint: a.institution ?? undefined, icon: <Glyph size={15} className="text-fg-muted" /> }
    }),
    { value: NEW, label: t('import.newAccount', { name: institution ?? t('import.imported') }), icon: <IconPlus size={14} className="text-accent-text" /> },
  ]

  const selected = rows.filter((r) => r.on)
  const totalIn = selected.reduce((s, r) => s + Math.max(0, r.amount), 0)
  const totalOut = selected.reduce((s, r) => s + Math.min(0, r.amount), 0)

  const commit = async () => {
    if (phase.step !== 'review' || !selected.length) return
    setBusy(true)
    try {
      let accountId = account === NEW ? uid('acc-') : account
      const fallback = (income: boolean) => (income ? 'cat-income' : 'cat-other')
      const incoming = selected.map((r) => toTransaction(r, accountId, fallback, r.occ))
      // The balance the bank shows on the last day sets where the account starts
      const typed = balance.trim() ? parseMoney(balance) : null
      const opening = typed === null ? null : openingBalanceFor(accountId, owes(account) ? -typed : typed, statementEnd(rows), snapshot?.transactions ?? [], incoming)
      if (account === NEW) {
        const created: Account = {
          id: accountId,
          name: institution ?? t('import.imported'),
          kind: 'asset',
          subtype: 'checking',
          currency,
          institution,
          color: null,
          openingBalance: opening ?? 0,
          archived: false,
          sort: accounts.reduce((m, a) => Math.max(m, a.sort + 1), 0),
        }
        await upsertAccount(created)
      } else if (opening !== null) {
        const existingAccount = accounts.find((a) => a.id === accountId)
        if (existingAccount && existingAccount.openingBalance !== opening) await upsertAccount({ ...existingAccount, openingBalance: opening })
      }
      await upsertMany(incoming)
      onClose()
      navigate('/transactions')
    } catch (e) {
      setError(t.msg(e instanceof Error ? e.message : String(e)))
      setBusy(false)
    }
  }

  return (
    <div className="flex max-h-[86vh] flex-col">
      <header className="px-7 pt-7 pb-4">
        <div className="label-caps">{t('import.title')}</div>
        {phase.step === 'review' && <div className="mt-1 truncate pr-10 text-[13px] text-fg-muted">{phase.fileName}</div>}
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {phase.step === 'pick' && (
          <motion.div key="pick" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="px-7 pb-7">
            <DropZone onFile={(f) => void read(f)} onChoose={() => input.current?.click()} />
            <input
              ref={input}
              type="file"
              accept={ACCEPT}
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void read(f)
                e.target.value = ''
              }}
            />
            {error && <p className="mt-3 text-center text-sm text-expense">{error}</p>}
          </motion.div>
        )}

        {phase.step === 'reading' && (
          <motion.div key="reading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center px-7 pt-6 pb-9">
            <TriAvatar size={72} mood="thinking" />
            <div className="mt-3 text-[15px] font-medium text-fg">{t('import.reading')}</div>
            <div className="mt-4 h-1 w-56 overflow-hidden rounded-full bg-line">
              <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${Math.max(8, (phase.done / Math.max(1, phase.total)) * 100)}%` }} transition={{ ease: EASE, duration: 0.5 }} />
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="mt-5"
              onClick={() => {
                signal.current.cancelled = true
                setPhase({ step: 'pick' })
              }}
            >
              {t('common.cancel')}
            </Button>
          </motion.div>
        )}

        {phase.step === 'review' && (
          <motion.div key="review" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex min-h-0 flex-1 flex-col">
            <div className="flex flex-wrap items-end gap-3 px-7 pb-4">
              <Select
                label={t('import.account')}
                value={account}
                onChange={(v) => {
                  // Cards and loans take the amount owed: flip the typed balance when switching kinds
                  if (owes(v) !== owes(account) && balance.trim()) {
                    const cents = parseMoney(balance)
                    if (cents !== null) setBalance(centsToInput(-cents, locale))
                  }
                  setAccount(v)
                  setRows((rs) => markDuplicates(rs, v))
                }}
                options={accountOptions}
                className="w-72"
              />
              <MoneyInput
                allowNegative={!owes(account)}
                label={t(owes(account) ? 'import.owedOn' : 'import.balanceOn', { date: formatDate(new Date(`${statementEnd(rows)}T00:00:00`), { day: 'numeric', month: 'short' }) })}
                value={balance}
                onChange={setBalance}
                className="w-56"
              />
              <span className="flex-1" />
              <Badge tone={phase.statement.reader === 'ai' ? 'accent' : 'neutral'}>{phase.statement.reader === 'ai' ? t('import.byTri') : t('import.byLocal')}</Badge>
              <Stat label={t('import.count', { count: selected.length })} />
              <Stat label={formatMoney(totalIn, { signed: true })} className="text-accent-text" />
              <Stat label={formatMoney(totalOut, { signed: true })} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto border-y border-line-muted px-4">
              <ul className="py-2">
                {rows.map((r, i) => (
                  <ImportRow
                    key={`${i}-${r.date}-${r.amount}`}
                    row={r}
                    categories={categories}
                    onToggle={() => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))}
                    onCategory={(categoryId) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, categoryId } : x)))}
                  />
                ))}
              </ul>
            </div>
            <footer className="flex items-center gap-2 px-7 py-4">
              {error && <span className="truncate text-sm text-expense">{error}</span>}
              <span className="flex-1" />
              <Button variant="ghost" onClick={() => setPhase({ step: 'pick' })}>
                {t('common.back')}
              </Button>
              <Button disabled={busy || !selected.length} onClick={() => void commit()}>
                {t('import.commit', { count: selected.length })}
              </Button>
            </footer>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function DropZone({ onFile, onChoose }: { onFile: (f: File) => void; onChoose: () => void }) {
  const t = useT()
  const [over, setOver] = useState(false)
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setOver(false)
        const f = e.dataTransfer.files[0]
        if (f) onFile(f)
      }}
      className={cn('flex flex-col items-center rounded-[22px] border border-dashed px-6 py-12 transition-colors', over ? 'border-accent bg-accent-subtle' : 'border-line-strong bg-surface/40')}
    >
      <motion.span animate={{ y: over ? -4 : 0 }} className="grid size-12 place-items-center rounded-full border border-line bg-canvas text-fg-subtle">
        <IconArrowUp size={20} />
      </motion.span>
      <div className="mt-4 text-[16px] font-medium text-fg">{t('import.drop')}</div>
      <Button variant="outline" size="sm" className="mt-4" onClick={onChoose}>
        {t('import.choose')}
      </Button>
    </div>
  )
}

function Stat({ label, className }: { label: string; className?: string }) {
  return <span className={cn('money tnum rounded-full border border-line-muted px-2.5 py-1 text-[12.5px] text-fg-subtle', className)}>{label}</span>
}

function ImportRow({
  row,
  categories,
  onToggle,
  onCategory,
}: {
  row: StatementRow & { on: boolean; dup: boolean }
  categories: Category[]
  onToggle: () => void
  onCategory: (id: string) => void
}) {
  const t = useT()
  const income = row.amount > 0
  const options = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]))
    return categories
      .filter((c) => c.kind === (income ? 'income' : 'expense'))
      .map((c) => {
        const parent = c.parentId ? byId.get(c.parentId) : undefined
        return { value: c.id, label: c.name, group: parent?.name ?? c.name, icon: <CategoryMark color={catColor(parent ?? c)} /> }
      })
  }, [categories, income])
  const category = row.categoryId ?? (income ? 'cat-income' : 'cat-other')
  const merchant = findMerchant(row.payee) ?? findMerchant(row.description)
  const cat = categories.find((c) => c.id === category)
  const color = catColor((cat?.parentId ? categories.find((c) => c.id === cat.parentId) : cat) ?? null)

  return (
    <li className={cn('flex items-center gap-3 rounded-[14px] px-2 py-2 transition-opacity', !row.on && 'opacity-45')}>
      <button
        type="button"
        role="checkbox"
        aria-checked={row.on}
        aria-label={row.payee}
        onClick={onToggle}
        className={cn('grid size-5 shrink-0 cursor-pointer place-items-center rounded-[6px] border transition-colors', row.on ? 'border-accent bg-accent text-accent-fg' : 'border-line-strong')}
      >
        {row.on && <IconCheck size={12} strokeWidth={2.4} />}
      </button>
      <span className="w-[4.5rem] shrink-0 font-mono text-[11.5px] whitespace-nowrap text-fg-muted">{formatDate(new Date(`${row.date}T00:00:00`), { day: '2-digit', month: 'short' })}</span>
      {merchant ? (
        <MerchantLogo merchant={merchant} size={30} />
      ) : (
        <span className="grid size-[30px] shrink-0 place-items-center rounded-[10px] border border-line-muted" style={{ background: `color-mix(in oklab, ${color} 13%, var(--bt-surface))` }}>
          <CategoryMark color={color} size={8} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[13.5px] font-medium text-fg">{row.payee}</span>
          {row.dup && <Badge>{t('import.duplicate')}</Badge>}
        </span>
        <span className="block truncate text-[11.5px] text-fg-muted">{row.description}</span>
      </span>
      <Select variant="pill" value={category} onChange={onCategory} options={options} className="w-44 shrink-0" />
      <span className={cn('money tnum w-28 shrink-0 text-right text-[13.5px] font-medium', income ? 'text-accent-text' : 'text-fg')}>{formatMoney(row.amount, { signed: true })}</span>
    </li>
  )
}
