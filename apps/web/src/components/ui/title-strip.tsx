import { IconChevronRight } from '@tabler/icons-react'
import type { ComponentType, JSX, ReactNode } from 'react'
import { Fragment } from 'react'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

interface Props {
  title: string
  // links up the scope, then the page itself
  crumbs: ReactNode[]
  size?: 'large' | 'slim'
  chip?: ReactNode
  actions?: ReactNode
  // short facts under a large title
  meta?: ReactNode
}

export const TitleStrip = ({
  title,
  crumbs,
  size = 'slim',
  chip,
  actions,
  meta,
}: Props): JSX.Element => {
  const large = size === 'large'
  return (
    <header
      className={cn(
        'title-art grid content-end gap-x-6 px-5 nav:grid-cols-[minmax(0,1fr)_auto] nav:px-10',
        large
          ? 'min-h-[184px] pt-8 pb-6 nav:min-h-[208px]'
          : 'title-art-slim grid-cols-[minmax(0,1fr)_auto] pt-6 pb-5'
      )}
    >
      <nav
        aria-label={m.ui_breadcrumb()}
        className={cn(large ? 'nav:col-span-2' : 'col-span-2')}
      >
        <ol className="flex flex-wrap items-center gap-1.5 text-[13.5px] text-muted [&_a]:font-medium [&_a]:text-fg/90 [&_a]:underline-offset-4 [&_a:hover]:underline">
          {crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: crumbs are positional
              <Fragment key={index}>
                <li
                  aria-current={last ? 'page' : undefined}
                  className="flex min-w-0 items-center gap-1.5"
                >
                  {crumb}
                </li>
                {!last && (
                  <li aria-hidden="true" className="text-dim">
                    <IconChevronRight size={14} />
                  </li>
                )}
              </Fragment>
            )
          })}
        </ol>
      </nav>
      <div
        className={cn(
          'flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2',
          large ? 'mt-3' : 'mt-2'
        )}
      >
        <h1
          className={cn(
            'display min-w-0 text-title [overflow-wrap:anywhere] [text-shadow:var(--art-title-shadow)]',
            large
              ? 'text-[44px] nav:text-[58px]'
              : 'text-[32px] nav:text-[38px]'
          )}
        >
          {title}
        </h1>
        {chip}
      </div>
      {actions && (
        // a large strip moves them below the facts on a phone
        <div
          className={cn(
            'flex items-center gap-2 self-end',
            large
              ? 'order-last mt-4 nav:order-none nav:col-start-2 nav:row-start-2 nav:mt-0'
              : 'col-start-2 row-start-2'
          )}
        >
          {actions}
        </div>
      )}
      {meta && (
        <div className="mt-3 flex flex-wrap items-center gap-x-[18px] gap-y-1.5 text-[14.5px] text-fg/88 col-start-1">
          {meta}
        </div>
      )}
    </header>
  )
}

interface MetaItemProps {
  icon: ComponentType<{ size?: number; className?: string }>
  children: ReactNode
}

export const MetaItem = ({
  icon: Icon,
  children,
}: MetaItemProps): JSX.Element => {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon size={16} className="text-muted" aria-hidden="true" />
      {children}
    </span>
  )
}
