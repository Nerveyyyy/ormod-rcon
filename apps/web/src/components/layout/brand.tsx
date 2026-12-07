import type { JSX } from 'react'
import { m } from '@/paraglide/messages.js'

export const Brand = ({
  className,
  separatorClassName,
}: {
  className?: string
  separatorClassName?: string
}): JSX.Element => {
  // split so the colon can be accented without a second message key
  const [name, ...rest] = m.common_brand().split(':')
  return (
    <span className={className}>
      {name}
      <span className={separatorClassName}>:</span>
      {rest.join(':')}
    </span>
  )
}
