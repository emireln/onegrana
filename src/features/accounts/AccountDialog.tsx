import { Dialog } from '@/components/ui/Dialog'
import { useT } from '@/i18n'
import { useUi } from '@/store/ui'
import { AccountEditor } from './AccountEditor'

export function AccountDialog() {
  const t = useT()
  const target = useUi((s) => s.accountDialog)
  const close = () => useUi.getState().setAccountDialog(null)
  const account = target && target !== 'new' ? target : undefined
  return (
    <Dialog open={!!target} onClose={close} className="max-w-lg p-7">
      <div className="label-caps mb-5">{account ? t('account.edit') : t('account.new')}</div>
      {target && <AccountEditor key={account?.id ?? 'new'} account={account} onDone={close} onCancel={close} />}
    </Dialog>
  )
}
