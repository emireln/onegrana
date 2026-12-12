import { AnimatePresence, motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { MoneyInput, centsToInput } from '@/components/ui/MoneyInput'
import { Select } from '@/components/ui/Select'
import { Switch } from '@/components/ui/Controls'
import { useT } from '@/i18n'
import { parseAmount, uid } from '@/lib/format'
import type { Account, AccountSubtype } from '@/lib/types'
import { useLedger } from '@/store/ledger'
import { useSettings } from '@/store/settings'
import { SUBTYPES, SUBTYPE_ICON, kindOf } from './subtypes'

interface AccountEditorProps {
  account?: Account
  /** Called after a successful save or delete */
  onDone?: (saved: Account | null) => void
  onCancel?: () => void
  /** Wizard mode: keeps the form open and clears it after each add */
  repeat?: boolean
}

export function AccountEditor({ account, onDone, onCancel, repeat }: AccountEditorProps) {
  const t = useT()
  const locale = useSettings((s) => s.locale)
  const currency = useSettings((s) => s.currency)
  const snapshot = useLedger((s) => s.snapshot)
  const accounts = snapshot?.accounts ?? []
  const upsertAccount = useLedger((s) => s.upsertAccount)
  const removeAccount = useLedger((s) => s.removeAccount)

  const owedSign = (sub: AccountSubtype) => (kindOf(sub) === 'liability' ? -1 : 1)
  const [name, setName] = useState(account?.name ?? '')
  const [subtype, setSubtype] = useState<AccountSubtype>(account?.subtype ?? 'checking')
  const [institution, setInstitution] = useState(account?.institution ?? '')
  const [balance, setBalance] = useState(account ? centsToInput(account.openingBalance * owedSign(account.subtype), locale) : '')
  const [archived, setArchived] = useState(account?.archived ?? false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!name.trim()) return setError(t('account.errName'))
    const amount = Math.round((parseAmount(balance) || 0) * 100)
    const next: Account = {
      id: account?.id ?? uid('acc-'),
      name: name.trim(),
      kind: kindOf(subtype),
      subtype,
      currency: account?.currency ?? currency,
      institution: institution.trim() || null,
      color: account?.color ?? null,
      openingBalance: amount * owedSign(subtype),
      archived,
      sort: account?.sort ?? accounts.reduce((m, a) => Math.max(m, a.sort + 1), 0),
    }
    setBusy(true)
    try {
      await upsertAccount(next)
      if (repeat) {
        setName('')
        setInstitution('')
        setBalance('')
      }
      setError(null)
      onDone?.(next)
    } catch (err) {
      setError(t.msg(String(err)))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!account) return
    try {
      await removeAccount(account.id)
      onDone?.(null)
    } catch (err) {
      setError(t.msg(err instanceof Error ? err.message : String(err)))
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('account.name')} value={name} autoFocus={!repeat} onChange={(e) => (setName(e.target.value), setError(null))} />
        <Select
          label={t('account.type')}
          value={subtype}
          onChange={setSubtype}
          options={SUBTYPES.map((s) => {
            const Glyph = SUBTYPE_ICON[s]
            return { value: s, label: t(`subtype.${s}`), icon: <Glyph size={15} className="text-fg-muted" /> }
          })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('account.institution')} value={institution} onChange={(e) => setInstitution(e.target.value)} />
        <MoneyInput allowNegative label={kindOf(subtype) === 'liability' ? t('account.owed') : t('account.balance')} value={balance} onChange={setBalance} onEnter={() => void submit()} />
      </div>
      {account && (
        <div className="flex items-center justify-between rounded-input border border-line bg-surface/50 px-3.5 py-3">
          <span className="text-[13.5px] text-fg">{t('account.archived')}</span>
          <Switch checked={archived} onChange={setArchived} label={t('account.archived')} />
        </div>
      )}
      <AnimatePresence>
        {error && (
          <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-sm text-expense">
            {error}
          </motion.p>
        )}
      </AnimatePresence>
      <div className="mt-2 flex items-center gap-2">
        {account && (
          <Button variant="ghost" className="text-expense hover:text-expense" onClick={() => void remove()}>
            {t('common.delete')}
          </Button>
        )}
        <span className="flex-1" />
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
        <Button type="submit" variant={repeat ? 'secondary' : 'primary'} disabled={busy}>
          {repeat ? t('account.add') : t('common.save')}
        </Button>
      </div>
    </form>
  )
}
