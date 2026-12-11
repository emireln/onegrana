import { useT } from '@/i18n'
import { Command } from 'cmdk'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Dialog } from '@/components/ui/Dialog'
import { Kbd } from '@/components/ui/Controls'
import { IconEye, IconMoon, IconPlus, IconSearch, IconSun, IconArrowUp } from '@/components/icons'
import { TriAvatar, MASCOT_NAME } from '@/components/mascot'
import { useSettings } from '@/store/settings'
import { useChat } from '@/store/chat'
import { useUi } from '@/store/ui'
import { NAV, SETTINGS_NAV } from './nav'

const itemCls =
  'flex h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-[13.5px] text-fg-subtle transition-colors data-[selected=true]:bg-surface-hover data-[selected=true]:text-fg'

export function CommandPalette() {
  const t = useT()
  const open = useUi((s) => s.palette)
  const setOpen = useUi((s) => s.setPalette)
  const setNewTxn = useUi((s) => s.setNewTransaction)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const theme = useSettings((s) => s.theme)
  const set = useSettings((s) => s.set)
  const privacy = useSettings((s) => s.privacy)

  const run = (fn: () => void) => {
    setOpen(false)
    setQuery('')
    fn()
  }

  return (
    <Dialog open={open} onClose={() => setOpen(false)} bare align="top" className="max-w-xl overflow-hidden rounded-[22px]">
      <Command label={t('palette.label')} loop>
        <div className="flex items-center gap-3 border-b border-line px-5">
          <IconSearch size={18} className="text-fg-muted" />
          <Command.Input autoFocus value={query} onValueChange={setQuery} placeholder={t('palette.placeholder')} className="h-14 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-disabled" />
          <Kbd>Esc</Kbd>
        </div>
        <Command.List className="max-h-[360px] overflow-y-auto p-2">
          <Command.Empty className="px-3 py-6 text-center text-sm text-fg-muted">{t('palette.empty')}</Command.Empty>


          <Command.Group heading={t('palette.goTo')} className="[&_[cmdk-group-heading]]:label-caps [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
            {[...NAV, SETTINGS_NAV].map((item) => (
              <Command.Item key={item.to} value={`go ${t(item.label)} ${item.to}`} className={itemCls} onSelect={() => run(() => navigate(item.to))}>
                <item.icon size={17} className="text-fg-muted" />
                <span className="flex-1">{t(item.label)}</span>
                <Kbd>Alt {item.shortcut}</Kbd>
              </Command.Item>
            ))}
          </Command.Group>

          <Command.Group heading={t('palette.actions')} className="[&_[cmdk-group-heading]]:label-caps [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
            <Command.Item value={`new transaction add expense income ${t('palette.newTxn')}`} className={itemCls} onSelect={() => run(() => setNewTxn(true))}>
              <IconPlus size={17} className="text-fg-muted" />
              <span className="flex-1">{t('palette.newTxn')}</span>
              <Kbd>N</Kbd>
            </Command.Item>
            <Command.Item value={`import statement csv bank extrato importar ${t('import.action')}`} className={itemCls} onSelect={() => run(() => useUi.getState().setImportDialog(true))}>
              <IconArrowUp size={17} className="text-fg-muted" />
              <span className="flex-1">{t('import.action')}</span>
            </Command.Item>
            <Command.Item value={`toggle theme light dark appearance tema ${t('palette.themeDark')} ${t('palette.themeLight')}`} className={itemCls} onSelect={() => run(() => set({ theme: theme === 'light' ? 'dark' : 'light' }))}>
              {theme === 'light' ? <IconMoon size={17} className="text-fg-muted" /> : <IconSun size={17} className="text-fg-muted" />}
              <span>{theme === 'light' ? t('palette.themeDark') : t('palette.themeLight')}</span>
            </Command.Item>
            <Command.Item value={`privacy hide amounts blur ${t('common.hideAmounts')} ${t('common.showAmounts')}`} className={itemCls} onSelect={() => run(() => set({ privacy: !privacy }))}>
              <IconEye size={17} className="text-fg-muted" />
              <span>{privacy ? t('common.showAmounts') : t('common.hideAmounts')}</span>
            </Command.Item>
          </Command.Group>

          {/* Always last: only wins Enter when nothing else matches */}
          {query.trim().length > 2 && (
            <Command.Group heading={t('palette.assistant')} className="[&_[cmdk-group-heading]]:label-caps [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
              <Command.Item
                value="zz-ask-assistant"
                forceMount
                className={itemCls}
                onSelect={() =>
                  run(() => {
                    useChat.getState().open(null)
                    navigate('/assistant')
                    void useChat.getState().send(query)
                  })
                }
              >
                <TriAvatar size={20} />
                <span className="truncate">{t('palette.ask', { name: MASCOT_NAME, query })}</span>
              </Command.Item>
            </Command.Group>
          )}
        </Command.List>
      </Command>
    </Dialog>
  )
}
