import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'
import { CategoryMark, Segmented } from '@/components/ui/Controls'
import { catColor } from '@/lib/aggregates'
import { Button } from '@/components/ui/Button'
import { useLedger } from '@/store/ledger'
import { useUi } from '@/store/ui'
import { useSettings } from '@/store/settings'
import { isoDay, uid } from '@/lib/format'
import type { Transaction } from '@/lib/types'

type Kind = 'expense' | 'income' | 'transfer'

export function NewTransactionDialog() {
  const open = useUi((s) => s.newTransaction)
  const setOpen = useUi((s) => s.setNewTransaction)
  const snapshot = useLedger((s) => s.snapshot)
  const upsert = useLedger((s) => s.upsert)
  const currency = useSettings((s) => s.currency)

  const [kind, setKind] = useState<Kind>('expense')
  const [amount, setAmount] = useState('')
  const [payee, setPayee] = useState('')
  const [date, setDate] = useState(isoDay(new Date()))
  const [account, setAccount] = useState('acc-card')
  const [target, setTarget] = useState('')
  const [memo, setMemo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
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
    () => accounts.map((a) => ({ value: a.id, label: a.name, hint: a.institution ?? undefined, group: a.kind === 'asset' ? 'Assets' : 'Liabilities' })),
    [accounts],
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
    const preferred = kind === 'expense' ? 'acc-card' : 'acc-checking'
    if (accounts.some((a) => a.id === preferred)) setAccount(preferred)
    if (kind !== 'transfer') setTarget(leafCategories[0]?.id ?? '')
  }, [kind, leafCategories, accounts])

  useEffect(() => {
    if (kind === 'transfer') setTarget((t) => (t && t !== account && accounts.some((a) => a.id === t) ? t : accounts.find((a) => a.id !== account)?.id ?? ''))
  }, [kind, account, accounts])

  const submit = async () => {
    const cents = Math.round(parseFloat(amount.replace(/,/g, '')) * 100)
    if (!cents || cents <= 0) return fail('Enter an amount above zero')
    if (!payee.trim() && kind !== 'transfer') return fail('Who was it with?')
    if (!target || target === account) return fail(kind === 'transfer' ? 'Pick two different accounts' : 'Pick a category')
    const id = uid('txn-')
    const isAcc = (x: string) => x.startsWith('acc-') || accounts.some((a) => a.id === x)
    const [from, to] = kind === 'income' ? [target, account] : [account, target]
    const t: Transaction = {
      id,
      date,
      payee: payee.trim() || 'Transfer',
      rawPayee: null,
      memo: memo.trim() || null,
      status: 'cleared',
      tags: [],
      postings: [
        { id: `${id}-a`, accountId: isAcc(from) ? from : null, categoryId: isAcc(from) ? null : from, amount: -cents },
        { id: `${id}-b`, accountId: isAcc(to) ? to : null, categoryId: isAcc(to) ? null : to, amount: cents },
      ],
    }
    try {
      await upsert(t)
      setOpen(false)
    } catch (e) {
      fail(String(e))
    }
  }

  const fail = (msg: string) => {
    setError(msg)
    setShake((n) => n + 1)
  }

  return (
    <Dialog open={open} onClose={() => setOpen(false)} className="max-w-md p-7">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="label-caps">New transaction</div>
        <Segmented
          className="mt-4"
          size="md"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'expense', label: 'Expense' },
            { value: 'income', label: 'Income' },
            { value: 'transfer', label: 'Transfer' },
          ]}
        />

        <motion.div key={shake} animate={shake ? { x: [0, -8, 7, -5, 3, 0] } : {}} transition={{ duration: 0.4 }} className="mt-6 flex items-baseline gap-2 border-b border-line pb-3">
          <span className="text-2xl text-fg-muted">{new Intl.NumberFormat('en-US', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value}</span>
          <input
            ref={amountRef}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
            placeholder="0.00"
            className="tnum w-full bg-transparent text-[40px] leading-none font-semibold tracking-tight text-fg outline-none placeholder:text-fg-disabled"
          />
        </motion.div>

        <div className="mt-5 grid gap-3">
          <Field label={kind === 'income' ? 'From (payer)' : kind === 'transfer' ? 'Description (optional)' : 'Payee'} value={payee} onChange={(e) => setPayee(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Select label={kind === 'income' ? 'Into account' : 'From account'} value={account} onChange={setAccount} options={accountOptions} />
            <Select
              label={kind === 'transfer' ? 'To account' : 'Category'}
              value={target}
              onChange={setTarget}
              options={kind === 'transfer' ? accountOptions.filter((a) => a.value !== account) : categoryOptions}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <DatePicker label="Date" value={date} onChange={setDate} />
            <Field label="Memo" value={memo} onChange={(e) => setMemo(e.target.value)} />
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
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Save transaction
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
