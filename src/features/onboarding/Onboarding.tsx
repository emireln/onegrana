import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconClose } from '@/components/icons'
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher'
import { Mascot, TriAvatar } from '@/components/mascot'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Select } from '@/components/ui/Select'
import { Money } from '@/components/ui/AnimatedNumber'
import { useT, type TKey } from '@/i18n'
import { cn, EASE, SPRING } from '@/lib/cn'
import { CURRENCIES } from '@/lib/currencies'
import { useAuth } from '@/store/auth'
import { useLedger } from '@/store/ledger'
import { onboardingStatus, useOnboarding } from '@/store/onboarding'
import { useSettings } from '@/store/settings'
import { AccountEditor } from '@/features/accounts/AccountEditor'
import { SUBTYPE_ICON } from '@/features/accounts/subtypes'
import { BudgetEditor, useBudgetDraft } from '@/features/budgets/BudgetEditor'

/**
 * First-run setup (language, currency, accounts, budgets) followed by a
 * spotlight tour of the sidebar. Shown once per profile; "later" brings it
 * back at the next sign-in, "don't show again" turns it off for good.
 */
export function Onboarding() {
  const user = useAuth((s) => s.user)
  const recoveryCode = useAuth((s) => s.recoveryCode)
  const ready = useLedger((s) => s.status === 'ready')
  const { phase, snoozed, start, reset } = useOnboarding()

  useEffect(() => reset(), [user?.id, reset])

  useEffect(() => {
    if (!user || !ready || recoveryCode || snoozed || phase) return
    const status = onboardingStatus(user.id)
    if (status === null) start('setup')
    else if (status === 'setup') start('tour')
  }, [user, ready, recoveryCode, snoozed, phase, start])

  if (!user) return null
  return (
    <>
      <SetupWizard open={phase === 'setup'} userId={user.id} name={user.displayName.split(' ')[0]} />
      <Tour open={phase === 'tour'} userId={user.id} />
    </>
  )
}

// ── Setup ───────────────────────────────────────────────────────────────

const STEPS = 4

function SetupWizard({ open, userId, name }: { open: boolean; userId: string; name: string }) {
  const later = useOnboarding((s) => s.later)
  return (
    <Dialog open={open} onClose={later} className="max-w-[560px] p-0">
      {open && <SetupBody userId={userId} name={name} />}
    </Dialog>
  )
}

function SetupBody({ userId, name }: { userId: string; name: string }) {
  const t = useT()
  const [step, setStep] = useState(0)
  const { finish, start } = useOnboarding()
  const setLocale = useAuth((s) => s.setLocale)
  const locale = useSettings((s) => s.locale)
  const currency = useSettings((s) => s.currency)
  const setSettings = useSettings((s) => s.set)
  const snapshot = useLedger((s) => s.snapshot)
  const accounts = useMemo(() => snapshot?.accounts.filter((a) => !a.archived) ?? [], [snapshot])
  const budgets = useBudgetDraft()
  const [busy, setBusy] = useState(false)

  const never = () => finish(userId, 'dismissed')
  const toTour = () => {
    localStorage.setItem(`bt.onboarding:${userId}`, 'setup')
    start('tour')
  }

  return (
    <div className="flex max-h-[86vh] flex-col">
      <div className="flex gap-1.5 px-7 pt-7 pr-16">
        {Array.from({ length: STEPS }, (_, i) => (
          <motion.span key={i} className="h-1 flex-1 rounded-full" animate={{ backgroundColor: i <= step ? 'var(--bt-accent)' : 'var(--bt-border)' }} />
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 16, filter: 'blur(4px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, x: -12, filter: 'blur(4px)', transition: { duration: 0.15 } }}
          transition={{ duration: 0.35, ease: EASE }}
          className="min-h-0 flex-1 overflow-y-auto px-7 pt-6 pb-2"
        >
          {step === 0 && (
            <div className="flex flex-col items-center text-center">
              <Mascot size={132} mood="happy" />
              <h2 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-fg">{t('onboard.welcome', { name })}</h2>
              <div className="mt-6 w-full rounded-input border border-line bg-surface/50 px-4 text-left">
                <Row label={t('lang.label')}>
                  <LanguageSwitcher value={locale} onChange={(l) => void setLocale(l)} />
                </Row>
                <Row label={t('settings.currency')}>
                  <Select
                    variant="pill"
                    value={currency}
                    onChange={(c) => setSettings({ currency: c })}
                    className="min-w-36"
                    options={CURRENCIES.map((code) => ({ value: code, label: code, hint: t(`currency.${code}`) }))}
                  />
                </Row>
              </div>
            </div>
          )}

          {step === 1 && (
            <>
              <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-fg">{t('onboard.accounts')}</h2>
              <AnimatePresence initial={false}>
                {accounts.length > 0 && (
                  <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-4 space-y-1.5">
                    {accounts.map((a) => {
                      const Glyph = SUBTYPE_ICON[a.subtype]
                      return (
                        <motion.li key={a.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-[14px] border border-line-muted bg-surface/60 px-3 py-2.5">
                          <span className="grid size-8 place-items-center rounded-[10px] border border-line bg-canvas text-fg-subtle">
                            <Glyph size={15} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13.5px] font-medium text-fg">{a.name}</span>
                            <span className="block truncate text-xs text-fg-muted">{[t(`subtype.${a.subtype}`), a.institution].filter(Boolean).join(' · ')}</span>
                          </span>
                          <Money cents={a.openingBalance} className="text-[13.5px] text-fg" />
                        </motion.li>
                      )
                    })}
                  </motion.ul>
                )}
              </AnimatePresence>
              <div className="mt-5">
                <AccountEditor repeat />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-fg">{t('onboard.budgets')}</h2>
              <BudgetEditor draft={budgets} className="mt-3" />
            </>
          )}

          {step === 3 && (
            <div className="flex flex-col items-center pb-2 text-center">
              <Mascot size={132} mood="happy" />
              <h2 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-fg">{t('onboard.ready')}</h2>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <footer className="flex items-center gap-2 border-t border-line-muted px-7 py-4">
        {step < 3 ? (
          <button type="button" onClick={never} className="cursor-pointer text-[13px] text-fg-muted transition-colors hover:text-fg">
            {t('onboard.never')}
          </button>
        ) : null}
        <span className="flex-1" />
        {step > 0 && step < 3 && (
          <Button variant="ghost" onClick={() => setStep(step - 1)}>
            {t('common.back')}
          </Button>
        )}
        {step === 0 && <Button onClick={() => setStep(1)}>{t('onboard.start')}</Button>}
        {step === 1 && (
          <Button variant={accounts.length ? 'primary' : 'outline'} onClick={() => setStep(2)}>
            {accounts.length ? t('common.next') : t('common.skip')}
          </Button>
        )}
        {step === 2 && (
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await budgets.save()
                setStep(3)
              } finally {
                setBusy(false)
              }
            }}
          >
            {t('common.next')}
          </Button>
        )}
        {step === 3 && (
          <>
            <Button variant="ghost" onClick={() => finish(userId, 'done')}>
              {t('onboard.finish')}
            </Button>
            <Button onClick={toTour}>{t('onboard.tour')}</Button>
          </>
        )}
      </footer>
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line-muted py-3 last:border-0">
      <span className="text-[13.5px] text-fg">{label}</span>
      {children}
    </div>
  )
}

// ── Tour ────────────────────────────────────────────────────────────────

const TOUR: { target: string; title: TKey; body: TKey }[] = [
  { target: 'search', title: 'tour.searchTitle', body: 'tour.searchBody' },
  { target: 'nav-overview', title: 'tour.overviewTitle', body: 'tour.overviewBody' },
  { target: 'nav-assistant', title: 'tour.assistantTitle', body: 'tour.assistantBody' },
  { target: 'nav-transactions', title: 'tour.transactionsTitle', body: 'tour.transactionsBody' },
  { target: 'nav-accounts', title: 'tour.accountsTitle', body: 'tour.accountsBody' },
  { target: 'nav-budgets', title: 'tour.budgetsTitle', body: 'tour.budgetsBody' },
  { target: 'nav-reports', title: 'tour.reportsTitle', body: 'tour.reportsBody' },
  { target: 'privacy', title: 'tour.privacyTitle', body: 'tour.privacyBody' },
  { target: 'nav-settings', title: 'tour.settingsTitle', body: 'tour.settingsBody' },
  { target: 'widget', title: 'tour.widgetTitle', body: 'tour.widgetBody' },
]

const CARD_W = 330
const GAP = 18

function Tour({ open, userId }: { open: boolean; userId: string }) {
  const t = useT()
  const { finish, later } = useOnboarding()
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [cardH, setCardH] = useState(190)
  const card = useRef<HTMLDivElement>(null)
  const step = TOUR[i]
  const last = i === TOUR.length - 1

  useEffect(() => {
    if (open) setI(0)
  }, [open])

  const measure = useCallback(() => {
    const el = document.querySelector(`[data-tour="${step.target}"]`)
    setRect(el ? el.getBoundingClientRect() : null)
  }, [step.target])

  useLayoutEffect(() => {
    if (!open) return
    measure()
    // The rail animates its width; measure again once it settles.
    const late = setTimeout(measure, 380)
    window.addEventListener('resize', measure)
    return () => {
      clearTimeout(late)
      window.removeEventListener('resize', measure)
    }
  }, [open, measure])

  useLayoutEffect(() => {
    if (card.current) setCardH(card.current.offsetHeight)
  }, [i, open, t])

  const done = useCallback(() => finish(userId, 'done'), [finish, userId])
  const go = useCallback((d: number) => setI((n) => Math.min(TOUR.length - 1, Math.max(0, n + d))), [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') later()
      else if (e.key === 'ArrowRight' || e.key === 'Enter') (last ? done() : go(1))
      else if (e.key === 'ArrowLeft') go(-1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, later, last, done, go])

  const pad = 6
  const hole = rect && { top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }
  const fitsRight = rect ? rect.right + GAP + CARD_W + 16 <= window.innerWidth : true
  const top = rect
    ? fitsRight
      ? Math.min(Math.max(16, rect.top + rect.height / 2 - cardH / 2), window.innerHeight - cardH - 16)
      : Math.max(16, rect.bottom - cardH)
    : window.innerHeight / 2 - cardH / 2
  const left = rect
    ? fitsRight
      ? rect.right + GAP
      : Math.max(16, rect.left - GAP - CARD_W)
    : window.innerWidth / 2 - CARD_W / 2

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          {/* Catches clicks so the page underneath stays put during the tour */}
          <div className="absolute inset-0" />
          {hole ? (
            <motion.div
              className="pointer-events-none absolute rounded-[16px]"
              style={{ boxShadow: '0 0 0 2px var(--bt-accent), 0 0 24px 2px color-mix(in oklab, var(--bt-accent) 35%, transparent), 0 0 0 9999px rgba(4, 5, 3, 0.7)' }}
              initial={false}
              animate={hole}
              transition={SPRING}
            />
          ) : (
            <div className="absolute inset-0 bg-[rgba(4,5,3,0.7)]" />
          )}
          <motion.div
            ref={card}
            role="dialog"
            aria-modal="true"
            aria-label={t(step.title)}
            className="absolute rounded-[22px] border border-line bg-canvas p-5 shadow-[var(--shadow-pop)]"
            style={{ width: CARD_W }}
            initial={false}
            animate={{ top, left }}
            transition={SPRING}
          >
            <div className="flex items-center gap-2.5">
              <TriAvatar size={28} mood="happy" />
              <span className="font-mono text-[11px] text-fg-muted">{t('tour.step', { n: i + 1, total: TOUR.length })}</span>
              <span className="flex-1" />
              <button onClick={later} aria-label={t('common.close')} className="grid size-7 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg">
                <IconClose size={14} />
              </button>
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }} transition={{ duration: 0.22 }}>
                <h3 className="mt-3 text-[17px] font-semibold tracking-[-0.015em] text-fg">{t(step.title)}</h3>
                <p className="mt-1 text-[13.5px] leading-relaxed text-fg-subtle">{t(step.body)}</p>
              </motion.div>
            </AnimatePresence>
            <div className="mt-4 flex items-center gap-1.5">
              <button type="button" onClick={() => finish(userId, 'dismissed')} className="cursor-pointer text-[12.5px] text-fg-muted transition-colors hover:text-fg">
                {t('onboard.never')}
              </button>
              <span className="flex-1" />
              {i > 0 && (
                <Button variant="ghost" size="sm" onClick={() => go(-1)}>
                  {t('common.back')}
                </Button>
              )}
              <Button size="sm" onClick={() => (last ? done() : go(1))}>
                {last ? t('common.done') : t('common.next')}
              </Button>
            </div>
            <div className="mt-3 flex justify-center gap-1">
              {TOUR.map((_, n) => (
                <span key={n} className={cn('h-1 rounded-full transition-all duration-300', n === i ? 'w-4 bg-accent' : 'w-1 bg-line-strong')} />
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
