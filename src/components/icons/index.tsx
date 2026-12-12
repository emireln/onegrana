/**
 * onegrana icon set — hand-drawn on a 20px grid.
 * Faceted style: square caps, mitred joins, 45° geometry. Extend this file
 * instead of pulling in a stock icon library.
 */
import { useId, type ReactNode, type SVGProps } from 'react'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number; strokeWidth?: number }
export type Icon = (props: IconProps) => ReactNode

function make(name: string, body: ReactNode, opts: { fill?: boolean } = {}): Icon {
  const C = ({ size = 18, strokeWidth = 1.6, ...rest }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill={opts.fill ? 'currentColor' : 'none'}
      stroke={opts.fill ? 'none' : 'currentColor'}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {body}
    </svg>
  )
  C.displayName = `Icon${name}`
  return C
}

// ── Navigation ──────────────────────────────────────────────────────────
/**
 * The assistant: a bold ring, the O of the logo. When its row is hovered
 * a lime gradient fades in and sweeps around it (`.orb-*` in globals.css).
 */
export function IconOrb({ size = 18, strokeWidth = 2.2, className, ...rest }: IconProps) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false" className={className} {...rest}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" style={{ stopColor: 'var(--bt-accent)' }} />
          <stop offset="45%" style={{ stopColor: 'var(--bt-accent-text)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--bt-accent)', stopOpacity: 0.08 }} />
        </linearGradient>
      </defs>
      <circle className="orb-base" cx="10" cy="10" r="7" stroke="currentColor" strokeWidth={strokeWidth} />
      <circle className="orb-sweep" cx="10" cy="10" r="7" stroke={`url(#${id})`} strokeWidth={strokeWidth} />
    </svg>
  )
}
export const IconOverview = make('Overview', (
  <>
    <path d="M3 3h6v8H3zM11 3h6v4h-6zM11 9h6v8h-6zM3 13h6v4H3z" />
  </>
))
export const IconFlow = make('Flow', (
  <>
    <path d="M3 6.5h13M12.5 3 16 6.5 12.5 10" />
    <path d="M17 13.5H4M7.5 10 4 13.5 7.5 17" />
  </>
))
export const IconBank = make('Bank', (
  <>
    <path d="M2.5 7.5 10 3l7.5 4.5Z" />
    <path d="M4.5 9.5v5M8.2 9.5v5M11.8 9.5v5M15.5 9.5v5M2.5 17h15" />
  </>
))
export const IconAllocate = make('Allocate', (
  <>
    <path d="M3 4.5h14M3 10h9.5M3 15.5h5" />
    <path d="M15.5 8.5 17 10l-1.5 1.5L14 10Z" />
  </>
))
export const IconSankey = make('Sankey', (
  <>
    <path d="M3 4.5c6 0 7.5 5.5 14 5.5M3 15.5c6 0 7.5-5.5 14-5.5M3 10h14" />
  </>
))
export const IconHex = make('Settings', (
  <>
    <path d="M10 2.2 16.8 6v8L10 17.8 3.2 14V6Z" />
    <circle cx="10" cy="10" r="2.6" />
  </>
))
export const IconPanel = make('Panel', <path d="M3 4h14v12H3zM8 4v12" />)

// ── Actions ─────────────────────────────────────────────────────────────
export const IconSearch = make('Search', (
  <>
    <circle cx="8.75" cy="8.75" r="5.25" />
    <path d="m13 13 4 4" />
  </>
))
export const IconPlus = make('Plus', <path d="M10 4v12M4 10h12" />)
export const IconClose = make('Close', <path d="m5 5 10 10M15 5 5 15" />)
export const IconCheck = make('Check', <path d="m4 10.5 4 4 8-9" />)
export const IconArrowUp = make('ArrowUp', <path d="M10 16.5V4M4.5 9.5 10 4l5.5 5.5" />)
export const IconArrowDown = make('ArrowDown', <path d="M10 3.5V16M4.5 10.5 10 16l5.5-5.5" />)
export const IconArrowUpRight = make('ArrowUpRight', <path d="M5.5 14.5l8.5-8.5M7 6h7v7" />)
export const IconCornerDownRight = make('CornerDownRight', <path d="M5 3.5v7h11M12.5 7 16 10.5 12.5 14" />)
export const IconChevronDown = make('ChevronDown', <path d="m5 7.5 5 5 5-5" />)
export const IconChevronUp = make('ChevronUp', <path d="m5 12.5 5-5 5 5" />)
export const IconChevronRight = make('ChevronRight', <path d="m7.5 5 5 5-5 5" />)
export const IconChevronLeft = make('ChevronLeft', <path d="m12.5 5-5 5 5 5" />)
export const IconStop = make('Stop', <rect x="6" y="6" width="8" height="8" rx="1" />, { fill: true })
export const IconCopy = make('Copy', <path d="M7 7h10v10H7zM13 7V3H3v10h4" />)
export const IconRetry = make('Retry', <path d="M16 10a6 6 0 1 1-1.8-4.3M16.5 3v4h-4" />)
export const IconTrash = make('Trash', <path d="M3.5 5.5h13M8 5.5V3h4v2.5M5 5.5l1 11.5h8l1-11.5" />)
export const IconExternal = make('External', <path d="M11.5 3H17v5.5M17 3l-7.5 7.5M14 12v5H3V6h5" />)
export const IconAttach = make('Attach', <path d="M15.5 9 9.8 14.7a3.2 3.2 0 0 1-4.5-4.5l6-6a2.1 2.1 0 0 1 3 3L8.6 13" />)
export const IconMic = make('Mic', (
  <>
    <rect x="7.5" y="2.5" width="5" height="9" rx="2.5" />
    <path d="M4.5 10a5.5 5.5 0 0 0 11 0M10 15.5V18" />
  </>
))
export const IconFilter = make('Filter', <path d="M3 5h14M5.5 10h9M8 15h4" />)
export const IconSplit = make('Split', <path d="M3 10h4.5L13 4.5h4M7.5 10 13 15.5h4" />)

// ── Status & data ───────────────────────────────────────────────────────
export const IconEye = make('Eye', (
  <>
    <path d="M2 10 6 5h8l4 5-4 5H6Z" />
    <path d="M10 8l2 2-2 2-2-2Z" />
  </>
))
export const IconEyeOff = make('EyeOff', (
  <>
    <path d="M2 10 6 5h8l4 5-4 5H6Z" />
    <path d="m3 3 14 14" />
  </>
))
export const IconSun = make('Sun', (
  <>
    <path d="M10 6.5 13.5 10 10 13.5 6.5 10Z" />
    <path d="M10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M4.3 15.7l1.1-1.1M14.6 5.4l1.1-1.1" />
  </>
))
export const IconMoon = make('Moon', <path d="M16 12.6A6.6 6.6 0 0 1 7.4 4a6.6 6.6 0 1 0 8.6 8.6Z" />)
export const IconMonitor = make('Monitor', <path d="M2.5 4h15v9.5h-15zM7 17h6M10 13.5V17" />)
export const IconTrendUp = make('TrendUp', <path d="M3 14.5l5-5 3 3 6-6M12.5 6.5H17V11" />)
export const IconTrendDown = make('TrendDown', <path d="M3 5.5l5 5 3-3 6 6M12.5 13.5H17V9" />)
export const IconClock = make('Clock', (
  <>
    <circle cx="10" cy="10" r="7" />
    <path d="M10 6v4l2.8 1.8" />
  </>
))
export const IconKey = make('Key', (
  <>
    <path d="M6.5 10.5 9 13l-2.5 2.5L4 13Z" />
    <path d="m9 13 8-8M14.5 7.5l2 2M12 10l1.5 1.5" />
  </>
))
export const IconShield = make('Shield', <path d="M10 2.5 16.5 5v5c0 4-3 6.6-6.5 7.5C6.5 16.6 3.5 14 3.5 10V5Z" />)
export const IconDatabase = make('Database', (
  <>
    <path d="M3.5 5c0-1.4 2.9-2.5 6.5-2.5s6.5 1.1 6.5 2.5-2.9 2.5-6.5 2.5S3.5 6.4 3.5 5Z" />
    <path d="M3.5 5v10c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5V5M3.5 10c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5" />
  </>
))
export const IconPalette = make('Palette', (
  <>
    <path d="M10 3 17 10 10 17 3 10Z" />
    <path d="M10 3v14L3 10Z" fill="currentColor" stroke="none" />
  </>
))
export const IconInfo = make('Info', (
  <>
    <circle cx="10" cy="10" r="7" />
    <path d="M10 9v5M10 6.3v.1" />
  </>
))
export const IconRepeat = make('Repeat', <path d="M4 9V6h11M12 3l3 3-3 3M16 11v3H5M8 17l-3-3 3-3" />)
export const IconCalendar = make('Calendar', <path d="M3 5h14v12H3zM3 9h14M7 3v4M13 3v4" />)
export const IconBolt = make('Bolt', <path d="M11 2.5 4.5 11h5L9 17.5l6.5-8.5h-5Z" />)

// ── Account types ───────────────────────────────────────────────────────
export const IconCard = make('Card', <path d="M2.5 5h15v10h-15zM2.5 8.5h15M5.5 12h3" />)
export const IconCash = make('Cash', (
  <>
    <path d="M2.5 5.5h15v9h-15z" />
    <path d="M10 7.5 12.5 10 10 12.5 7.5 10Z" />
  </>
))
export const IconVault = make('Vault', (
  <>
    <path d="M3 3.5h14v12H3zM5 15.5V17M15 15.5V17" />
    <circle cx="10" cy="9.5" r="3" />
    <path d="M10 6.5v1M10 11.5v1M7 9.5h1M12 9.5h1" />
  </>
))
export const IconChart = make('Chart', <path d="M3 17V11M7.5 17V7M12 17v-6.5M16.5 17V3.5" />)
export const IconLoan = make('Loan', (
  <>
    <path d="M3 13.5 4.6 8h10.8l1.6 5.5V16H3Z" />
    <path d="M6 16v1.5M14 16v1.5M5.6 13h1.2M13.2 13h1.2" />
  </>
))
export const IconHome = make('Home', <path d="M3 9 10 3l7 6v8H3ZM8 17v-4.5h4V17" />)

export const IconLogout = make('Logout', (
  <>
    <path d="M8 3H4.5L3 4.5v11L4.5 17H8" />
    <path d="M8 10h9M14 7l3 3-3 3" />
  </>
))

export const IconUser = make('User', (
  <>
    <path d="M10 3 13 6 10 9 7 6Z" />
    <path d="M3.5 17 6 12.5h8l2.5 4.5" />
  </>
))

export const IconWindowMinimize = make('WindowMinimize', <path d="M4.5 10.5h11" />)
export const IconWindowMaximize = make('WindowMaximize', <path d="M4.5 4.5h11v11h-11z" />)
export const IconWindowRestore = make('WindowRestore', (
  <>
    <path d="M7.5 4.5h8v8" />
    <path d="M4.5 7.5h8v8h-8z" />
  </>
))
