import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { IconCheck, IconClose, IconEye, IconEyeOff, IconShield } from '@/components/icons'
import { Mascot } from '@/components/mascot'
import { Field } from '@/components/ui/Field'
import { Switch } from '@/components/ui/Controls'
import { authApi, normalizeUsername, usernameProblem } from '@/lib/api'
import { cn, EASE } from '@/lib/cn'
import { useAuth } from '@/store/auth'

type Step = 'username' | 'password' | 'recover' | 'signup'

const LAST_USER = 'bt.last-username'

/**
 * Sign in / create a profile. Everything happens on this computer, so it
 * works with no connection: the left column is the form, the right half is
 * Sprig's little world.
 */
export function AuthPage() {
  const [step, setStep] = useState<Step>('username')
  const [username, setUsername] = useState(() => localStorage.getItem(LAST_USER) ?? '')
  const [remember, setRemember] = useState(true)

  const go = (next: Step) => setStep(next)

  return (
    <div className="flex h-full bg-black text-fg">
      <section className="relative flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto px-8 py-10">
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
        <p className="absolute bottom-6 flex items-center gap-1.5 text-[11.5px] text-fg-muted">
          <IconShield size={13} /> Works offline. Your profile and ledger never leave this computer.
        </p>
      </section>
      <Showcase />
    </div>
  )
}

// ── Steps ───────────────────────────────────────────────────────────────

function UsernameStep({ username, setUsername, onNext, onSignup }: { username: string; setUsername: (v: string) => void; onNext: () => void; onSignup: () => void }) {
  const [error, setError] = useState<ReactNode>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const problem = usernameProblem(username)
    if (problem) return setError(problem)
    setBusy(true)
    try {
      if (await authApi.exists(username)) onNext()
      else
        setError(
          <>
            No profile called <b className="font-medium text-fg">@{normalizeUsername(username)}</b> on this computer.{' '}
            <button type="button" onClick={onSignup} className="cursor-pointer text-accent-text hover:underline">
              Create it
            </button>
          </>,
        )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Heading title="Good to see you again" subtitle="Sign in with your Buckstree username to pick up where you left off." />
      <Field
        ref={input}
        label="Username"
        value={username}
        autoComplete="username"
        spellCheck={false}
        placeholder="e.g. ana.lima"
        onChange={(e) => {
          setUsername(e.target.value)
          setError(null)
        }}
        trailing={username && <ClearButton onClick={() => (setUsername(''), input.current?.focus())} />}
      />
      <ErrorLine>{error}</ErrorLine>
      <PillButton busy={busy} disabled={!username.trim()}>
        Continue
      </PillButton>
      <Footer>
        Don't have a profile yet?{' '}
        <button type="button" onClick={onSignup} className="cursor-pointer font-medium text-accent-text hover:underline">
          Create one
        </button>
      </Footer>
    </form>
  )
}

function PasswordStep({ username, remember, setRemember, onBack, onForgot }: { username: string; remember: boolean; setRemember: (v: boolean) => void; onBack: () => void; onForgot: () => void }) {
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
      setError(messageOf(err))
      setShake((n) => n + 1)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Heading title="Your password" subtitle={<>Signing in as <span className="text-fg">@{normalizeUsername(username)}</span></>} />
      <motion.div key={shake} animate={shake ? { x: [0, -8, 7, -4, 2, 0] } : undefined} transition={{ duration: 0.4 }}>
        <PasswordField label="Password" value={password} onChange={(v) => (setPassword(v), setError(null))} autoFocus autoComplete="current-password" />
      </motion.div>
      <ErrorLine>{error}</ErrorLine>
      <div className="mt-3 flex items-center justify-between">
        <button type="button" onClick={onForgot} className="cursor-pointer text-[13px] text-fg-subtle underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg">
          Forgot my password
        </button>
        <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-fg-subtle">
          Keep me signed in
          <Switch checked={remember} onChange={setRemember} label="Keep me signed in" />
        </label>
      </div>
      <PillButton busy={busy} disabled={!password}>
        Sign in
      </PillButton>
      <Footer>
        <button type="button" onClick={onBack} className="cursor-pointer font-medium text-accent-text hover:underline">
          Back to login
        </button>
      </Footer>
    </form>
  )
}

function RecoverStep({ username, remember, onBack }: { username: string; remember: boolean; onBack: () => void }) {
  const reset = useAuth((s) => s.reset)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 8) return setError('Use at least 8 characters.')
    setBusy(true)
    try {
      await reset(username, code, password, remember)
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Heading
        title="Reset your password"
        subtitle="There's no server to email you, so use the recovery code Buckstree showed when you created this profile."
      />
      <div className="flex flex-col gap-3">
        <Field
          label="Recovery code"
          value={code}
          autoFocus
          spellCheck={false}
          placeholder="XXXX-XXXX-XXXX"
          className="[&_input]:font-mono [&_input]:tracking-wider [&_input]:uppercase"
          onChange={(e) => (setCode(e.target.value), setError(null))}
        />
        <PasswordField label="New password" value={password} onChange={(v) => (setPassword(v), setError(null))} autoComplete="new-password" />
      </div>
      <ErrorLine>{error}</ErrorLine>
      <PillButton busy={busy} disabled={!code.trim() || !password}>
        Reset and sign in
      </PillButton>
      <Footer>
        <button type="button" onClick={onBack} className="cursor-pointer font-medium text-accent-text hover:underline">
          Back to password
        </button>
      </Footer>
    </form>
  )
}

function SignupStep({ initialUsername, remember, setRemember, onBack }: { initialUsername: string; remember: boolean; setRemember: (v: boolean) => void; onBack: () => void }) {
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
    if (!ready) return setError(password.length < 8 ? 'Use at least 8 characters for the password.' : 'Check the highlighted fields.')
    setBusy(true)
    try {
      await register({ username, displayName: name, password, remember, sample })
      localStorage.setItem(LAST_USER, normalizeUsername(username))
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  const usernameHint = usernameError ? (
    <span className="text-danger">{usernameError}</span>
  ) : taken ? (
    <span className="text-danger">That username is taken on this computer.</span>
  ) : username ? (
    <span className="flex items-center gap-1 text-accent-text">
      <IconCheck size={12} /> @{normalizeUsername(username)} is free
    </span>
  ) : null

  return (
    <form onSubmit={submit} noValidate>
      <Heading title="Create your profile" subtitle="A private, local profile. No email, no cloud: just a username and a password." />
      <div className="flex flex-col gap-3">
        <Field label="Your name" value={name} autoFocus autoComplete="name" onChange={(e) => setName(e.target.value)} placeholder="How Sprig should greet you" />
        <Field label="Username" value={username} autoComplete="username" spellCheck={false} onChange={(e) => (setUsername(e.target.value), setError(null))} hint={usernameHint} />
        <PasswordField label="Password" value={password} onChange={(v) => (setPassword(v), setError(null))} autoComplete="new-password" hint={<StrengthMeter password={password} />} />
        <PasswordField label="Confirm password" value={confirm} onChange={(v) => (setConfirm(v), setError(null))} autoComplete="new-password" hint={mismatch ? <span className="text-danger">Passwords don't match.</span> : null} />
      </div>
      <div className="mt-4 flex flex-col gap-3 rounded-input border border-line bg-surface/50 p-3.5">
        <ToggleRow checked={sample} onChange={setSample} label="Start with a sample year" hint="Explore with demo data. Turn off for a clean ledger." />
        <ToggleRow checked={remember} onChange={setRemember} label="Keep me signed in" />
      </div>
      <ErrorLine>{error}</ErrorLine>
      <PillButton busy={busy} disabled={!ready}>
        Create profile
      </PillButton>
      <Footer>
        Already have a profile?{' '}
        <button type="button" onClick={onBack} className="cursor-pointer font-medium text-accent-text hover:underline">
          Sign in
        </button>
      </Footer>
    </form>
  )
}

// ── Pieces ──────────────────────────────────────────────────────────────

function Heading({ title, subtitle }: { title: string; subtitle: ReactNode }) {
  return (
    <header className="mb-7">
      <LogoMark size={40} animate className="mb-6" />
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-fg">{title}</h1>
      <p className="mt-2 text-[14.5px] leading-relaxed text-fg-muted">{subtitle}</p>
    </header>
  )
}

function PasswordField({ label, value, onChange, hint, autoFocus, autoComplete }: { label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; autoFocus?: boolean; autoComplete?: string }) {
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
          aria-label={show ? 'Hide password' : 'Show password'}
          className="grid size-9 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-pressed hover:text-fg"
        >
          {show ? <IconEyeOff size={17} /> : <IconEye size={17} />}
        </button>
      }
    />
  )
}

function StrengthMeter({ password }: { password: string }) {
  if (!password) return <span>At least 8 characters.</span>
  const score = Math.min(4, [password.length >= 8, password.length >= 12, /[A-Z]/.test(password) && /[a-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length)
  const labels = ['Too short', 'Weak', 'Okay', 'Good', 'Strong']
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
  return (
    <button type="button" onClick={onClick} aria-label="Clear" className="grid size-7 cursor-pointer place-items-center rounded-full bg-surface-pressed text-fg-muted transition-colors hover:text-fg">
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
        'mt-6 flex h-[52px] w-full cursor-pointer items-center justify-center rounded-full bg-white text-[15px] font-medium text-black transition-[opacity,background-color] duration-200 hover:bg-white/90',
        (disabled || busy) && 'cursor-not-allowed opacity-40 hover:bg-white',
      )}
    >
      {busy ? <span className="size-4 animate-spin rounded-full border-2 border-black/20 border-t-black" /> : children}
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

// ── Right half: Sprig's world ───────────────────────────────────────────

function Showcase() {
  return (
    <aside className="relative hidden flex-1 overflow-hidden lg:block">
      <div className="absolute inset-2 overflow-hidden rounded-[28px] bg-[radial-gradient(120%_90%_at_50%_100%,#355e00_0%,#152600_42%,#070d00_75%)]">
        {/* dotted field */}
        <div className="absolute inset-0 opacity-[0.22] [background-image:radial-gradient(#a1fc0c_1px,transparent_1.2px)] [background-size:22px_22px] [mask-image:radial-gradient(70%_60%_at_50%_55%,#000,transparent)]" />
        {/* glow behind Sprig */}
        <div className="absolute top-1/2 left-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(161,252,12,.28),transparent)] blur-2xl" />
        {/* orbit rings */}
        {[340, 480, 620].map((d, i) => (
          <motion.div
            key={d}
            className="absolute top-1/2 left-1/2 rounded-full border border-[#a1fc0c]/[0.08]"
            style={{ width: d, height: d, marginLeft: -d / 2, marginTop: -d / 2 }}
            animate={{ rotate: i % 2 ? -360 : 360 }}
            transition={{ duration: 60 + i * 30, repeat: Infinity, ease: 'linear' }}
          >
            <span className="absolute -top-1 left-1/2 size-2 rounded-full bg-[#a1fc0c]/60 shadow-[0_0_12px_#a1fc0c]" />
          </motion.div>
        ))}

        <div className="absolute inset-0 grid place-items-center">
          <Mascot size={300} mood="idle" />
        </div>

        <Chip className="top-[22%] left-[12%]" delay={0.3} label="Groceries" value="On pace" tone="accent" />
        <Chip className="right-[10%] bottom-[30%]" delay={0.5} label="Net worth" value="+4.2% this month" tone="accent" />
        <Chip className="top-[16%] right-[16%]" delay={0.7} label="Netflix" value="Renews Friday" />

        <div className="absolute inset-x-0 bottom-10 flex flex-col items-center gap-2 text-center">
          <Wordmark className="text-[22px] text-white" />
          <p className="max-w-xs text-[13.5px] text-white/60">Your money, mapped. Sprig keeps watch, even with no connection.</p>
        </div>
      </div>
    </aside>
  )
}

function Chip({ className, label, value, tone, delay }: { className: string; label: string; value: string; tone?: 'accent'; delay: number }) {
  return (
    <motion.div
      className={cn('absolute', className)}
      initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ delay, duration: 0.6, ease: EASE }}
    >
      <motion.div
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 5 + delay * 4, repeat: Infinity, ease: 'easeInOut' }}
        className="rounded-2xl border border-white/10 bg-black/40 px-3.5 py-2.5 backdrop-blur-xl"
      >
        <div className="font-mono text-[10px] tracking-wider text-white/50 uppercase">{label}</div>
        <div className={cn('mt-0.5 text-[13px] font-medium', tone === 'accent' ? 'text-[#a1fc0c]' : 'text-white')}>{value}</div>
      </motion.div>
    </motion.div>
  )
}
