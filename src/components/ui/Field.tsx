import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string
  hint?: ReactNode
  trailing?: ReactNode
}

/** 52px input whose label floats into the top edge once focused or filled. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, hint, trailing, className, onFocus, onBlur, ...rest }, ref) {
  const id = useId()
  const [focused, setFocused] = useState(false)
  const filled = rest.value !== undefined ? String(rest.value).length > 0 : false
  const floated = focused || filled || rest.type === 'date'
  return (
    <div className={className}>
      <div
        className={cn(
          'relative flex h-[52px] items-center rounded-input border bg-surface transition-colors duration-150',
          focused ? 'border-line-strong bg-surface-hover' : 'border-line hover:border-line-strong',
        )}
      >
        <label
          htmlFor={id}
          className={cn(
            'pointer-events-none absolute left-3.5 origin-left text-fg-muted transition-all duration-200 ease-[var(--ease-smooth)]',
            floated ? 'top-2 text-[11px]' : 'top-1/2 -translate-y-1/2 text-sm',
          )}
        >
          {label}
        </label>
        <input
          ref={ref}
          id={id}
          className={cn('h-full w-full min-w-0 bg-transparent px-3.5 pt-4 text-sm text-fg outline-none', focused ? 'placeholder:text-fg-disabled' : 'placeholder:text-transparent')}
          onFocus={(e) => {
            setFocused(true)
            onFocus?.(e)
          }}
          onBlur={(e) => {
            setFocused(false)
            onBlur?.(e)
          }}
          {...rest}
        />
        {trailing && <div className="pr-2">{trailing}</div>}
      </div>
      {hint && <p className="mt-1.5 px-1 text-xs text-fg-muted">{hint}</p>}
    </div>
  )
})
