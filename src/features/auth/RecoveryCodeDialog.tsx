import { useState } from 'react'
import { IconCheck, IconCopy, IconKey } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { useAuth } from '@/store/auth'

/** Shown once after sign-up: the only way back in if the password is lost. */
export function RecoveryCodeDialog() {
  const code = useAuth((s) => s.recoveryCode)
  const user = useAuth((s) => s.user)
  const dismiss = useAuth((s) => s.dismissRecovery)
  const [copied, setCopied] = useState(false)
  const [saved, setSaved] = useState(false)

  const copy = async () => {
    if (!code) return
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <Dialog open={!!code} onClose={() => saved && dismiss()} className="w-[440px] p-7">
      <div className="mb-5 grid size-11 place-items-center rounded-full bg-accent-subtle text-accent-text">
        <IconKey size={20} />
      </div>
      <h2 className="text-xl font-semibold tracking-tight text-fg">Save your recovery code</h2>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted">
        Welcome, {user?.displayName}. Buckstree has no server, so this code is the only way to reset your password. Write it down or keep it in a password manager. It won't be shown again.
      </p>
      <button
        type="button"
        onClick={copy}
        className="group mt-5 flex w-full cursor-pointer items-center justify-between rounded-input border border-line bg-surface px-4 py-3.5 transition-colors hover:border-line-strong"
      >
        <span className="font-mono text-lg tracking-[0.18em] text-fg">{code}</span>
        <span className="flex items-center gap-1.5 text-xs text-fg-muted group-hover:text-fg">
          {copied ? <IconCheck size={14} className="text-accent-text" /> : <IconCopy size={14} />}
          {copied ? 'Copied' : 'Copy'}
        </span>
      </button>
      <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-fg-subtle select-none">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="size-4 cursor-pointer accent-[var(--bt-accent)]" />
        I've saved it somewhere safe
      </label>
      <Button variant="primary" size="lg" className="mt-6 w-full" disabled={!saved} onClick={dismiss}>
        Continue to Buckstree
      </Button>
    </Dialog>
  )
}
