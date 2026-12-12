import { motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { CategoryMark } from '@/components/ui/Controls'
import { Dialog } from '@/components/ui/Dialog'
import { centsToInput } from '@/components/ui/MoneyInput'
import { useT } from '@/i18n'
import { catColor } from '@/lib/aggregates'
import { currencySymbol, parseAmount } from '@/lib/format'
import { useLedger, useLedgerIndex } from '@/store/ledger'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'

/** Draft of every top-level expense category's monthly limit, saved in one go. */
export function useBudgetDraft() {
  const idx = useLedgerIndex()
  const locale = useSettings((s) => s.locale)
  const setBudget = useLedger((s) => s.setBudget)
  const rows = useMemo(() => (idx?.snap.categories ?? []).filter((c) => c.kind === 'expense' && !c.parentId), [idx])
  const current = useMemo(() => new Map((idx?.snap.budgets ?? []).map((b) => [b.categoryId, b.monthlyLimit])), [idx])
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((c) => [c.id, centsToInput(current.get(c.id) ?? 0, locale)])))
  const prevLocale = useRef(locale)
  useEffect(() => {
    if (prevLocale.current === locale) return
    const fromLocale = prevLocale.current
    prevLocale.current = locale
    setValues((prev) =>
      Object.fromEntries(
        rows.map((c) => {
          const raw = prev[c.id] ?? ''
          if (!raw.trim()) return [c.id, '']
          const normalized = fromLocale === 'pt-BR' ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '')
          const n = Number(normalized)
          return [c.id, Number.isFinite(n) ? centsToInput(Math.round(n * 100), locale) : raw]
        }),
      ),
    )
  }, [locale, rows])

  const save = async () => {
    for (const c of rows) {
      const cents = Math.round((parseAmount(values[c.id] ?? '') || 0) * 100)
      if (cents !== (current.get(c.id) ?? 0)) await setBudget(c.id, cents)
    }
  }
  return { rows, values, setValue: (id: string, v: string) => setValues((s) => ({ ...s, [id]: v })), save }
}

export function BudgetEditor({ draft, className }: { draft: ReturnType<typeof useBudgetDraft>; className?: string }) {
  const currency = useSettings((s) => s.currency)
  const locale = useSettings((s) => s.locale)
  const symbol = currencySymbol(currency)
  return (
    <ul className={className}>
      {draft.rows.map((c, i) => (
        <motion.li
          key={c.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.04 * i }}
          className="flex items-center gap-3 border-b border-line-muted py-2 last:border-0"
        >
          <CategoryMark color={catColor(c)} size={9} />
          <span className="flex-1 truncate text-[13.5px] text-fg">{c.name}</span>
          <label className="flex h-9 w-36 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 transition-colors focus-within:border-line-strong">
            <span className="text-xs text-fg-muted">{symbol}</span>
            <input
              value={draft.values[c.id] ?? ''}
              inputMode="decimal"
              placeholder={locale === 'pt-BR' ? '0,00' : '0.00'}
              aria-label={c.name}
              onChange={(e) => draft.setValue(c.id, e.target.value.replace(/[^\d.,]/g, ''))}
              className="tnum w-full min-w-0 bg-transparent text-right text-[13.5px] text-fg outline-none placeholder:text-fg-disabled"
            />
          </label>
        </motion.li>
      ))}
    </ul>
  )
}

export function BudgetDialog() {
  const open = useUi((s) => s.budgetDialog)
  const close = () => useUi.getState().setBudgetDialog(false)
  return (
    <Dialog open={open} onClose={close} className="max-w-md p-7">
      {open && <BudgetDialogBody onClose={close} />}
    </Dialog>
  )
}

function BudgetDialogBody({ onClose }: { onClose: () => void }) {
  const t = useT()
  const draft = useBudgetDraft()
  const [busy, setBusy] = useState(false)
  return (
    <>
      <div className="label-caps mb-4">{t('onboard.budgets')}</div>
      <BudgetEditor draft={draft} className="max-h-[52vh] overflow-y-auto pr-1" />
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await draft.save()
              onClose()
            } finally {
              setBusy(false)
            }
          }}
        >
          {t('common.save')}
        </Button>
      </div>
    </>
  )
}
