import { IconPlus } from '@/components/icons'
import { EmptyState } from '@/components/ui/EmptyState'
import { useT } from '@/i18n'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'
import { CategoryMark, Segmented } from '@/components/ui/Controls'
import { catColor } from '@/lib/aggregates'
import { Button } from '@/components/ui/Button'
import { useLedger, useLedgerIndex } from '@/store/ledger'
import { useUi } from '@/store/ui'
import { useSettings } from '@/store/settings'
import { currencySymbol, isoDay, parseAmount, uid } from '@/lib/format'
import type { Transaction } from '@/lib/types'

type Kind = 'expense' | 'income' | 'transfer'

export function NewTransactionDialog() {
  const t = useT()
  const open = useUi((s) => s.newTransaction)
  const setOpen = useUi((s) => s.setNewTransaction)
  const snapshot = useLedgerIndex()?.snap ?? null
  const upsert = useLedger((s) => s.upsert)
  const currency = useSettings((s) => s.currency)

  const [kind, setKind] = useState<Kind>('expense')
  const [amount, setAmount] = useState('')
  const [payee, setPayee] = useState('')
  const [date, setDate] = useState(isoDay(new Date()))
  const [account, setAccount] = useState('')
  const [target, setTarget] = useState('')
  const [memo, setMemo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)
  const amountRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setAmount('')
    setPayee('')
    setMemo('')
    setError(null)
    setDate(isoDay(new Date()))
    setTimeout(() => amountRef.current?.focus(), 120)
  }, [open])

  const accounts = snapshot?.accounts ?? []
  const leafCategories = useMemo(() => {
    const cats = snapshot?.categories ?? []
    const parents = new Set(cats.map((c) => c.parentId).filter(Boolean))
    return cats.filter((c) => c.kind === kind && !parents.has(c.id))
  }, [snapshot, kind])

  const accountOptions = useMemo(
    () => accounts.filter((a) => !a.archived).map((a) => ({ value: a.id, label: a.name, hint: a.institution ?? undefined, group: a.kind === 'asset' ? t('common.assets') : t('common.liabilities') })),
    [accounts, t],
  )
  const categoryOptions = useMemo(() => {
    const cats = snapshot?.categories ?? []
    const byId = new Map(cats.map((c) => [c.id, c]))
    return leafCategories.map((c) => {
      const parent = c.parentId ? byId.get(c.parentId) : null
      return { value: c.id, label: c.name, group: parent?.name, icon: <CategoryMark color={catColor(parent ?? c)} /> }
    })
  }, [leafCategories, snapshot])

  useEffect(() => {
    // Spending defaults to a card, income to a checking account; otherwise the first open account.
    const open = accounts.filter((a) => !a.archived)
    const preferred = open.find((a) => a.subtype === (kind === 'expense' ? 'credit' : 'checking')) ?? open[0]
    if (preferred) setAccount(preferred.id)
    if (kind !== 'transfer') setTarget(leafCategories[0]?.id ?? '')
  }, [kind, leafCategories, accounts])

  useEffect(() => {
    const open = accounts.filter((a) => !a.archived)
    if (kind === 'transfer') setTarget((t) => (t && t !== account && open.some((a) => a.id === t) ? t : open.find((a) => a.id !== account)?.id ?? ''))
  }, [kind, account, accounts])

  const submit = async () => {
    if (busy) return
    const cents = Math.round(parseAmount(amount) * 100)
    if (!cents || cents <= 0) return fail(t('newTxn.errAmount'))
    if (!payee.trim() && kind !== 'transfer') return fail(t('newTxn.errPayee'))
    if (!account || !target || target === account) return fail(kind === 'transfer' ? t('newTxn.errAccounts') : t('newTxn.errCategory'))
    const id = uid('txn-')
    const isAcc = (x: string) => x.startsWith('acc-') || accounts.some((a) => a.id === x)
    const [from, to] = kind === 'income' ? [target, account] : [account, target]
    const txn: Transaction = {
      id,
      date,
      payee: payee.trim() || t('common.transfer'),
      rawPayee: null,
      memo: memo.trim() || null,
      status: 'cleared',
      tags: [],
      postings: [
        { id: `${id}-a`, accountId: isAcc(from) ? from : null, categoryId: isAcc(from) ? null : from, amount: -cents },
        { id: `${id}-b`, accountId: isAcc(to) ? to : null, categoryId: isAcc(to) ? null : to, amount: cents },
      ],
    }
    setBusy(true)
    try {
      await upsert(txn)
      setOpen(false)
    } catch (e) {
      fail(t.msg(String(e)))
    } finally {
      setBusy(false)
    }
  }

  const fail = (msg: string) => {
    setError(msg)
    setShake((n) => n + 1)
  }

  return (
    <Dialog open={open} onClose={() => setOpen(false)} className="max-w-md p-7">
      {!accounts.some((a) => !a.archived) ? (
        <EmptyState
          title={t('newTxn.needAccount')}
          action={
            <Button
              onClick={() => {
                setOpen(false)
                useUi.getState().setAccountDialog('new')
              }}
            >
              <IconPlus size={15} /> {t('account.add')}
            </Button>
          }
        />
      ) : (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="label-caps">{t('newTxn.title')}</div>
        <Segmented
          className="mt-4"
          size="md"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'expense', label: t('common.expense') },
            { value: 'income', label: t('common.income') },
            { value: 'transfer', label: t('common.transfer') },
          ]}
        />

        <motion.div key={shake} animate={shake ? { x: [0, -8, 7, -5, 3, 0] } : {}} transition={{ duration: 0.4 }} className="mt-6 flex items-baseline gap-2 border-b border-line pb-3">
          <span className="text-2xl text-fg-muted">{currencySymbol(currency)}</span>
          <input
            ref={amountRef}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
            placeholder={t.locale === 'pt-BR' ? '0,00' : '0.00'}
            className="tnum w-full bg-transparent text-[40px] leading-none font-semibold tracking-tight text-fg outline-none placeholder:text-fg-disabled"
          />
        </motion.div>

        <div className="mt-5 grid gap-3">
          <Field label={kind === 'income' ? t('newTxn.payer') : kind === 'transfer' ? t('newTxn.description') : t('newTxn.payee')} value={payee} onChange={(e) => setPayee(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Select label={kind === 'income' ? t('newTxn.intoAccount') : t('newTxn.fromAccount')} value={account} onChange={setAccount} options={accountOptions} />
            <Select
              label={kind === 'transfer' ? t('newTxn.toAccount') : t('newTxn.category')}
              value={target}
              onChange={setTarget}
              options={kind === 'transfer' ? accountOptions.filter((a) => a.value !== account) : categoryOptions}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <DatePicker label={t('common.date')} value={date} onChange={setDate} />
            <Field label={t('newTxn.memo')} value={memo} onChange={(e) => setMemo(e.target.value)} />
          </div>
        </div>

        <AnimatePresence>
          {error && (
            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-3 text-sm text-expense">
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <div className="mt-7 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {t('newTxn.submit')}
          </Button>
        </div>
      </form>
      )}
    </Dialog>
  )
}
