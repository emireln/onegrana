import { EmptyState } from '@/components/ui/EmptyState'
import { useT } from '@/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { useDeferredValue, useMemo, useState } from 'react'
import { Page } from '@/components/layout/Page'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Controls'
import { Select } from '@/components/ui/Select'
import { IconArrowUp, IconClose, IconPlus, IconSearch, IconTrash } from '@/components/icons'
import { TxnRow } from '@/features/transactions/TxnRow'
import { useLedger, useLedgerIndex } from '@/store/ledger'
import { useUi } from '@/store/ui'
import { viewTxn, type TxnKind, type TxnView } from '@/lib/aggregates'
import { formatMoney, relativeDay } from '@/lib/format'
import { cn } from '@/lib/cn'

type Filter = 'all' | Exclude<TxnKind, 'adjustment'>

const PAGE = 120

export function TransactionsPage() {
  const t = useT()
  const idx = useLedgerIndex()!
  const remove = useLedger((s) => s.remove)
  const setNewTxn = useUi((s) => s.setNewTransaction)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [account, setAccount] = useState<string>('all')
  const [limit, setLimit] = useState(PAGE)
  const q = useDeferredValue(query.trim().toLowerCase())

  const views = useMemo(() => idx.snap.transactions.map((t) => viewTxn(idx, t)), [idx])

  const filtered = useMemo(
    () =>
      views.filter((v) => {
        if (filter !== 'all' && v.kind !== filter) return false
        if (account !== 'all' && v.account?.id !== account && v.counterAccount?.id !== account) return false
        if (!q) return true
        return [v.t.payee, v.t.rawPayee, v.t.memo, v.category?.name, v.group?.name, v.account?.name, ...v.t.tags].some((s) => s?.toLowerCase().includes(q))
      }),
    [views, filter, account, q],
  )

  const days = useMemo(() => {
    const out: { date: string; items: TxnView[]; net: number }[] = []
    for (const v of filtered.slice(0, limit)) {
      let day = out[out.length - 1]
      if (!day || day.date !== v.t.date) {
        day = { date: v.t.date, items: [], net: 0 }
        out.push(day)
      }
      day.items.push(v)
      if (v.kind !== 'transfer') day.net += v.amount
    }
    return out
  }, [filtered, limit])

  const totals = useMemo(() => {
    let inflow = 0
    let outflow = 0
    for (const v of filtered) {
      if (v.kind === 'income') inflow += v.amount
      else if (v.kind === 'expense') outflow -= v.amount
    }
    return { inflow, outflow }
  }, [filtered])

  let row = 0
  return (
    <Page
      eyebrow={t('txn.count', { shown: filtered.length, count: views.length })}
      title={t('nav.transactions')}
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => useUi.getState().setImportDialog(true)}>
            <IconArrowUp size={15} /> {t('import.action')}
          </Button>
          <Button size="sm" onClick={() => setNewTxn(true)}>
            <IconPlus size={15} /> {t('txn.new')}
          </Button>
        </>
      }
    >
      {!views.length ? (
        <EmptyState
          className="py-24"
          title={t('empty.transactions')}
          action={
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => useUi.getState().setImportDialog(true)}>
                <IconArrowUp size={15} /> {t('import.action')}
              </Button>
              <Button onClick={() => setNewTxn(true)}>
                <IconPlus size={15} /> {t('palette.newTxn')}
              </Button>
            </div>
          }
        />
      ) : (
      <>
      <div className="sticky top-[92px] z-[5] -mx-2 mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-canvas/80 px-2 py-2 backdrop-blur-xl">
        <label className="flex h-9 min-w-64 flex-1 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-sm transition-colors focus-within:border-line-strong">
          <IconSearch size={15} className="text-fg-muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('txn.searchPlaceholder')} className="h-full flex-1 bg-transparent text-fg outline-none placeholder:text-fg-disabled" />
          {query && (
            <button onClick={() => setQuery('')} className="text-fg-muted hover:text-fg" aria-label={t('txn.clearSearch')}>
              <IconClose size={14} />
            </button>
          )}
        </label>
        <Segmented
          value={filter}
          onChange={setFilter}
          size="md"
          options={[
            { value: 'all', label: t('common.all') },
            { value: 'expense', label: t('common.spending') },
            { value: 'income', label: t('common.income') },
            { value: 'transfer', label: t('common.transfers') },
          ]}
        />
        <Select
          variant="pill"
          value={account}
          onChange={setAccount}
          className="min-w-44"
          options={[{ value: 'all', label: t('txn.allAccounts') }, ...idx.snap.accounts.map((a) => ({ value: a.id, label: a.name, hint: a.institution ?? undefined }))]}
        />
        <div className="ml-auto flex items-center gap-4 pr-2 text-xs text-fg-muted">
          <span>
            {t('common.in')} <span className="money tnum text-accent-text">{formatMoney(totals.inflow, { decimals: false })}</span>
          </span>
          <span>
            {t('common.out')} <span className="money tnum text-fg">{formatMoney(totals.outflow, { decimals: false })}</span>
          </span>
        </div>
      </div>

      <div className="space-y-5">
        <AnimatePresence initial={false}>
          {days.map((day) => (
            <motion.section key={day.date} layout="position" exit={{ opacity: 0 }}>
              <header className="mb-1 flex items-baseline justify-between px-3">
                <h3 className="label-caps">{relativeDay(day.date)}</h3>
                <span className={cn('money tnum font-mono text-[11px]', day.net > 0 ? 'text-accent-text' : 'text-fg-muted')}>{formatMoney(day.net, { signed: true })}</span>
              </header>
              <div className="rounded-card border border-line-muted bg-surface/50 p-1">
                <AnimatePresence initial={false}>
                  {day.items.map((v) => (
                    <TxnRow
                      key={v.t.id}
                      v={v}
                      index={row++}
                      trailing={
                        <button
                          onClick={() => void remove(v.t.id)}
                          aria-label={t('txn.delete', { payee: v.t.payee })}
                          className="grid size-7 place-items-center rounded-full text-fg-muted opacity-0 transition-opacity group-hover:opacity-100 hover:bg-surface-pressed hover:text-expense"
                        >
                          <IconTrash size={14} />
                        </button>
                      }
                    />
                  ))}
                </AnimatePresence>
              </div>
            </motion.section>
          ))}
        </AnimatePresence>
        {filtered.length > limit && (
          <div className="flex justify-center pt-2">
            <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + PAGE)}>
              {t('txn.showMore')}
            </Button>
          </div>
        )}
        {!filtered.length && <p className="py-16 text-center text-sm text-fg-muted">{t('txn.empty')}</p>}
      </div>
      </>
      )}
    </Page>
  )
}
