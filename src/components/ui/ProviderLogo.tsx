import type { Provider } from '@/lib/providers'
import { cn } from '@/lib/cn'

/**
 * The provider's real mark on a tile. Monochrome marks inherit the text
 * colour; colour marks keep their brand gradient.
 */
export function ProviderLogo({ provider, size = 32, className, bare }: { provider: Provider; size?: number; className?: string; bare?: boolean }) {
  const mark = (
    <span
      aria-hidden
      className="inline-grid place-items-center text-fg [&>svg]:h-full [&>svg]:w-full"
      style={{ width: size * (bare ? 1 : 0.56), height: size * (bare ? 1 : 0.56) }}
      dangerouslySetInnerHTML={{ __html: provider.logo }}
    />
  )
  if (bare) return <span className={className} title={provider.name}>{mark}</span>
  return (
    <span
      title={provider.name}
      className={cn('relative inline-grid shrink-0 place-items-center overflow-hidden rounded-[30%] border border-line', className)}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(120% 120% at 25% 15%, color-mix(in oklab, ${provider.tint} 16%, transparent), transparent 70%), var(--bt-surface)`,
      }}
    >
      {mark}
    </span>
  )
}
