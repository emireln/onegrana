import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { IconCheck, IconClose, IconEye, IconEyeOff } from '@/components/icons'
import { RibbonGlow } from '@/components/brand/RibbonGlow'
import { Field } from '@/components/ui/Field'
import { Switch } from '@/components/ui/Controls'
import { authApi, normalizeUsername, usernameProblem } from '@/lib/api'
import { cn, EASE } from '@/lib/cn'
import { useAuth } from '@/store/auth'
import { useSettings } from '@/store/settings'
import { useT, type Translator } from '@/i18n'
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher'

type Step = 'username' | 'password' | 'recover' | 'signup'

const LAST_USER = 'bt.last-username'

/**
 * Sign in / create a profile. Everything happens on this computer, so it
 * works with no connection: the left column is the form, the right half is
 * a field of light ribbons.
 */
export function AuthPage() {
  const [step, setStep] = useState<Step>('username')
  const [username, setUsername] = useState(() => localStorage.getItem(LAST_USER) ?? '')
  const [remember, setRemember] = useState(true)

  const go = (next: Step) => setStep(next)

  return (
    <div className="flex h-full bg-root text-fg">
      <section className="relative flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto px-8 py-10">
        <AnimatePresence>
          {step !== 'signup' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute top-6 right-6">
              <LanguageSwitcher />
            </motion.div>
          )}
        </AnimatePresence>
        <div className="w-full max-w-[400px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -8, filter: 'blur(6px)', transition: { duration: 0.15 } }}
              transition={{ duration: 0.38, ease: EASE }}
            >
              {step === 'username' && <UsernameStep username={username} setUsername={setUsername} onNext={() => go('password')} onSignup={() => go('signup')} />}
              {step === 'password' && <PasswordStep username={username} remember={remember} setRemember={setRemember} onBack={() => go('username')} onForgot={() => go('recover')} />}
              {step === 'recover' && <RecoverStep username={username} remember={remember} onBack={() => go('password')} />}
              {step === 'signup' && <SignupStep initialUsername={username} remember={remember} setRemember={setRemember} onBack={() => go('username')} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>
      <Showcase />
    </div>
  )
}

// ── Steps ───────────────────────────────────────────────────────────────

function UsernameStep({ username, setUsername, onNext, onSignup }: { username: string; setUsername: (v: string) => void; onNext: () => void; onSignup: () => void }) {
  const t = useT()
  const [error, setError] = useState<ReactNode>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const problem = usernameProblem(username)
    if (problem) return setError(t.msg(problem))
    setBusy(true)
    try {
      if (await authApi.exists(username)) onNext()
      else
        setError(
          <>
            {t.rich('auth.notFound', { user: <b className="font-medium text-fg">@{normalizeUsername(username)}</b> })}{' '}
            <button type="button" onClick={onSignup} className="cursor-pointer text-accent-text hover:underline">
              {t('auth.createIt')}
            </button>
          </>,
        )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Heading title={t('auth.welcome')} />
      <Field
        ref={input}
        label={t('auth.username')}
        value={username}
        autoComplete="username"
        spellCheck={false}
        placeholder={t('auth.usernamePlaceholder')}
        onChange={(e) => {
          setUsername(e.target.value)
          setError(null)
        }}
        trailing={username && <ClearButton onClick={() => (setUsername(''), input.current?.focus())} />}
      />
      <ErrorLine>{error}</ErrorLine>
      <PillButton busy={busy} disabled={!username.trim()}>
        {t('auth.continue')}
      </PillButton>
      <Footer>
        {t('auth.noProfile')}{' '}
        <button type="button" onClick={onSignup} className="cursor-pointer font-medium text-accent-text hover:underline">
          {t('auth.createOne')}
        </button>
      </Footer>
    </form>
  )
}

function PasswordStep({ username, remember, setRemember, onBack, onForgot }: { username: string; remember: boolean; setRemember: (v: boolean) => void; onBack: () => void; onForgot: () => void }) {
  const t = useT()
  const login = useAuth((s) => s.login)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [shake, setShake] = useState(0)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await login(username, password, remember)
      localStorage.setItem(LAST_USER, normalizeUsername(username))
    } catch (err) {
      setError(t.msg(messageOf(err)))
      setShake((n) => n + 1)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Heading title={t('auth.yourPassword')} subtitle={`@${normalizeUsername(username)}`} />
      <motion.div key={shake} animate={shake ? { x: [0, -8, 7, -4, 2, 0] } : undefined} transition={{ duration: 0.4 }}>
        <PasswordField label={t('auth.password')} value={password} onChange={(v) => (setPassword(v), setError(null))} autoFocus autoComplete="current-password" />
      </motion.div>
      <ErrorLine>{error}</ErrorLine>
      <div className="mt-3 flex items-center justify-between">
        <button type="button" onClick={onForgot} className="cursor-pointer text-[13px] text-fg-subtle underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg">
          {t('auth.forgot')}
        </button>
        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-fg-subtle">
          {t('auth.keepSignedIn')}
          <Switch checked={remember} onChange={setRemember} label={t('auth.keepSignedIn')} />
        </label>
      </div>
      <PillButton busy={busy} disabled={!password}>
        {t('auth.signIn')}
      </PillButton>
      <Footer>
        <button type="button" onClick={onBack} className="cursor-pointer font-medium text-accent-text hover:underline">
          {t('auth.backToLogin')}
        </button>
      </Footer>
    </form>
  )
}

function RecoverStep({ username, remember, onBack }: { username: string; remember: boolean; onBack: () => void }) {
  const t = useT()
  const reset = useAuth((s) => s.reset)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 8) return setError(t('auth.err.passwordShort'))
    setBusy(true)
    try {
      await reset(username, code, password, remember)
    } catch (err) {
      setError(t.msg(messageOf(err)))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Heading title={t('auth.resetTitle')} />
      <div className="flex flex-col gap-3">
        <Field
          label={t('auth.recoveryCode')}
          value={code}
          autoFocus
          spellCheck={false}
          placeholder="XXXX-XXXX-XXXX"
          className="[&_input]:font-mono [&_input]:tracking-wider [&_input]:uppercase"
          onChange={(e) => (setCode(e.target.value), setError(null))}
        />
        <PasswordField label={t('auth.newPassword')} value={password} onChange={(v) => (setPassword(v), setError(null))} autoComplete="new-password" />
      </div>
      <ErrorLine>{error}</ErrorLine>
      <PillButton busy={busy} disabled={!code.trim() || !password}>
        {t('auth.resetSubmit')}
      </PillButton>
      <Footer>
        <button type="button" onClick={onBack} className="cursor-pointer font-medium text-accent-text hover:underline">
          {t('auth.backToPassword')}
        </button>
      </Footer>
    </form>
  )
}

function SignupStep({ initialUsername, remember, setRemember, onBack }: { initialUsername: string; remember: boolean; setRemember: (v: boolean) => void; onBack: () => void }) {
  const t = useT()
  const locale = useSettings((s) => s.locale)
  const setLocale = (l: typeof locale) => useSettings.getState().set({ locale: l })
  const register = useAuth((s) => s.register)
  const [name, setName] = useState('')
  const [username, setUsername] = useState(initialUsername)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [sample, setSample] = useState(true)
  const [taken, setTaken] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const usernameError = username ? usernameProblem(username) : null
  useEffect(() => {
    if (!username || usernameError) return setTaken(false)
    let alive = true
    const t = setTimeout(() => void authApi.exists(username).then((x) => alive && setTaken(x)), 250)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [username, usernameError])

  const mismatch = confirm.length > 0 && confirm !== password
  const ready = !!username && !usernameError && !taken && password.length >= 8 && confirm === password

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return setError(password.length < 8 ? t('auth.passwordShortFull') : t('auth.checkFields'))
    setBusy(true)
    try {
      await register({ username, displayName: name, password, locale, remember, sample })
      localStorage.setItem(LAST_USER, normalizeUsername(username))
    } catch (err) {
      setError(t.msg(messageOf(err)))
      setBusy(false)
    }
  }

  const usernameHint = usernameError ? (
    <span className="text-danger">{t.msg(usernameError)}</span>
  ) : taken ? (
    <span className="text-danger">{t('auth.err.taken')}</span>
  ) : username ? (
    <span className="flex items-center gap-1 text-accent-text">
      <IconCheck size={12} /> {t('auth.isFree', { user: `@${normalizeUsername(username)}` })}
    </span>
  ) : null

  return (
    <form onSubmit={submit} noValidate>
      <Heading title={t('auth.createTitle')} />
      <div className="flex flex-col gap-3">
        <Field label={t('auth.yourName')} value={name} autoFocus autoComplete="name" onChange={(e) => setName(e.target.value)} />
        <Field label={t('auth.username')} value={username} autoComplete="username" spellCheck={false} onChange={(e) => (setUsername(e.target.value), setError(null))} hint={usernameHint} />
        <PasswordField label={t('auth.password')} value={password} onChange={(v) => (setPassword(v), setError(null))} autoComplete="new-password" hint={<StrengthMeter password={password} t={t} />} />
        <PasswordField label={t('auth.confirmPassword')} value={confirm} onChange={(v) => (setConfirm(v), setError(null))} autoComplete="new-password" hint={mismatch ? <span className="text-danger">{t('auth.mismatch')}</span> : null} />
      </div>
      <div className="mt-4 flex flex-col gap-3 rounded-input border border-line bg-surface/50 p-3.5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[13.5px] text-fg">{t('lang.label')}</span>
          <LanguageSwitcher value={locale} onChange={setLocale} />
        </div>
        <ToggleRow checked={sample} onChange={setSample} label={t('auth.sampleData')} />
        <ToggleRow checked={remember} onChange={setRemember} label={t('auth.keepSignedIn')} />
      </div>
      <ErrorLine>{error}</ErrorLine>
      <PillButton busy={busy} disabled={!ready}>
        {t('auth.createSubmit')}
      </PillButton>
      <Footer>
        {t('auth.haveProfile')}{' '}
        <button type="button" onClick={onBack} className="cursor-pointer font-medium text-accent-text hover:underline">
          {t('auth.signIn')}
        </button>
      </Footer>
    </form>
  )
}

// ── Pieces ──────────────────────────────────────────────────────────────

function Heading({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <header className="mb-7">
      <LogoMark size={40} animate className="mb-6" />
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-fg">{title}</h1>
      {subtitle && <p className="mt-2 text-[14.5px] text-fg-muted">{subtitle}</p>}
    </header>
  )
}

function PasswordField({ label, value, onChange, hint, autoFocus, autoComplete }: { label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; autoFocus?: boolean; autoComplete?: string }) {
  const t = useT()
  const [show, setShow] = useState(false)
  return (
    <Field
      label={label}
      type={show ? 'text' : 'password'}
      value={value}
      autoFocus={autoFocus}
      autoComplete={autoComplete}
      spellCheck={false}
      onChange={(e) => onChange(e.target.value)}
      hint={hint}
      trailing={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')}
          className="grid size-9 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-pressed hover:text-fg"
        >
          {show ? <IconEyeOff size={17} /> : <IconEye size={17} />}
        </button>
      }
    />
  )
}

function StrengthMeter({ password, t }: { password: string; t: Translator }) {
  if (!password) return null
  const score = Math.min(4, [password.length >= 8, password.length >= 12, /[A-Z]/.test(password) && /[a-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length)
  const labels = [t('auth.strength0'), t('auth.strength1'), t('auth.strength2'), t('auth.strength3'), t('auth.strength4')]
  const level = password.length < 8 ? 0 : score
  return (
    <span className="flex items-center gap-2">
      <span className="flex gap-1">
        {[1, 2, 3, 4].map((i) => (
          <motion.span key={i} className="h-1 w-7 rounded-full" animate={{ backgroundColor: i <= level ? (level >= 3 ? 'var(--bt-accent)' : level === 2 ? '#f5c451' : 'var(--bt-danger)') : 'var(--bt-border)' }} />
        ))}
      </span>
      {labels[level]}
    </span>
  )
}

function ToggleRow({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="min-w-0">
        <span className="block text-[13.5px] text-fg">{label}</span>
        {hint && <span className="block text-xs text-fg-muted">{hint}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  )
}

function ClearButton({ onClick }: { onClick: () => void }) {
  const t = useT()
  return (
    <button type="button" onClick={onClick} aria-label={t('common.clear')} className="grid size-7 cursor-pointer place-items-center rounded-full bg-surface-pressed text-fg-muted transition-colors hover:text-fg">
      <IconClose size={12} strokeWidth={2} />
    </button>
  )
}

function PillButton({ children, busy, disabled }: { children: ReactNode; busy?: boolean; disabled?: boolean }) {
  return (
    <motion.button
      type="submit"
      disabled={disabled || busy}
      whileTap={{ scale: 0.98 }}
      className={cn(
        'mt-6 flex h-[52px] w-full cursor-pointer items-center justify-center rounded-full bg-fg text-[15px] font-medium text-root transition-[opacity,background-color] duration-200 hover:bg-fg/90',
        (disabled || busy) && 'cursor-not-allowed opacity-40 hover:bg-fg',
      )}
    >
      {busy ? <span className="size-4 animate-spin rounded-full border-2 border-root/20 border-t-root" /> : children}
    </motion.button>
  )
}

function ErrorLine({ children }: { children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {children && (
        <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden px-1 text-[13px] text-danger">
          <span className="block pt-2">{children}</span>
        </motion.p>
      )}
    </AnimatePresence>
  )
}

function Footer({ children }: { children: ReactNode }) {
  return <p className="mt-6 text-center text-[13.5px] text-fg-muted">{children}</p>
}

function messageOf(err: unknown) {
  return err instanceof Error ? err.message : String(err)
}

// ── Right half: ribbons of light ────────────────────────────────────────

function Showcase() {
  return (
    <aside className="relative hidden flex-1 p-2 lg:block">
      <div className="relative h-full overflow-hidden rounded-[28px]" style={{ '--bt-accent-text': '#a1fc0c' } as React.CSSProperties}>
        <RibbonGlow className="absolute inset-0" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 bg-gradient-to-t from-black/50 to-transparent p-10 pt-20">
          <Wordmark className="text-[26px] text-white" />
        </div>
      </div>
    </aside>
  )
}
