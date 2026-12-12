import { useEffect, useState, type MouseEvent } from 'react'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { IconClose, IconWindowMaximize, IconWindowMinimize, IconWindowRestore } from '@/components/icons'
import { useT } from '@/i18n'
import { isTauri } from '@/lib/api'
import { cn } from '@/lib/cn'

type TauriWindow = ReturnType<Awaited<typeof import('@tauri-apps/api/window')>['getCurrentWindow']>

/**
 * Custom frameless desktop title bar. Only rendered inside Tauri so the
 * browser preview stays untouched.
 */
export function TitleBar() {
  const t = useT()
  const [win, setWin] = useState<TauriWindow | null>(null)
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    if (!isTauri) return
    let active = true
    let unlisten: (() => void) | undefined
    void import('@tauri-apps/api/window').then(async ({ getCurrentWindow }) => {
      if (!active) return
      const current = getCurrentWindow()
      setWin(current)
      setMaximized(await current.isMaximized())
      unlisten = await current.onResized(async () => {
        if (active) setMaximized(await current.isMaximized())
      })
    })
    return () => {
      active = false
      unlisten?.()
    }
  }, [])

  if (!isTauri) return null

  const onBarMouseDown = (e: MouseEvent<HTMLElement>) => {
    if (e.buttons !== 1 || (e.target as HTMLElement).closest('button')) return
    if (e.detail === 2) void win?.toggleMaximize()
    else void win?.startDragging()
  }

  return (
    <header
      data-tauri-drag-region
      onMouseDown={onBarMouseDown}
      className="flex h-9 shrink-0 items-center justify-between bg-root pl-3.5 select-none"
    >
      <div className="pointer-events-none flex items-center gap-2 text-fg-muted">
        <LogoMark size={13} className="text-fg-muted" />
        <Wordmark className="text-[12px] text-fg-muted" />
      </div>

      <div className="flex h-full items-stretch">
        <WinButton label={t('window.minimize')} onClick={() => void win?.minimize()}>
          <IconWindowMinimize size={13} strokeWidth={1.7} />
        </WinButton>
        <WinButton label={maximized ? t('window.restore') : t('window.maximize')} onClick={() => void win?.toggleMaximize()}>
          {maximized ? <IconWindowRestore size={12} strokeWidth={1.7} /> : <IconWindowMaximize size={12} strokeWidth={1.7} />}
        </WinButton>
        <WinButton label={t('window.close')} danger onClick={() => void win?.close()}>
          <IconClose size={13} strokeWidth={1.7} />
        </WinButton>
      </div>
    </header>
  )
}

function WinButton({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'grid h-full w-11 cursor-pointer place-items-center text-fg-muted transition-colors duration-150 focus-visible:outline-none',
        danger ? 'hover:bg-danger hover:text-white' : 'hover:bg-surface-hover hover:text-fg',
      )}
    >
      {children}
    </button>
  )
}
