import { hasRole, hasSecondFactor } from '@ormod/auth/permissions'
import {
  IconPassword,
  IconShieldCheck,
  IconShieldDown,
  IconTrash,
  IconUserCog,
} from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { MenuItem } from '@/components/ui/menu'
import { Menu } from '@/components/ui/menu'
import { SectionHeading } from '@/components/ui/section-heading'
import { DROP, KEBAB, TABLE, TD, TH, TR } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { useCan, useIsOwner } from '@/features/auth/permissions'
import { sessionQueryOptions } from '@/features/auth/queries'
import { communityQueryOptions } from '@/features/community/queries'
import { allServersQueryOptions } from '@/features/servers/queries'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { MemberAction, Target } from './member-dialogs'
import { MemberDialogs } from './member-dialogs'
import {
  membersQueryOptions,
  secondFactorsQueryOptions,
  serverRolesQueryOptions,
} from './queries'
import { accessSummary, COMMUNITY_ROLE_LABELS } from './server-access'

interface ActionRules {
  callerOwner: boolean
  self: boolean
  role: string
}

// Mirrors the api: no one acts on themselves or the owner, only the owner
// touches admins and makes them, and admins hold every server already.
export const memberActions = ({
  callerOwner,
  self,
  role,
}: ActionRules): MemberAction[] => {
  if (self || hasRole(role, 'owner')) return []
  const admin = hasRole(role, 'admin')
  if (admin && !callerOwner) return []
  const actions: MemberAction[] = []
  if (!admin) actions.push('access')
  if (callerOwner) actions.push(admin ? 'make-member' : 'make-admin')
  actions.push('password', 'remove')
  return actions
}

const ACTION_ITEMS: Record<
  MemberAction,
  { label: () => string; icon: MenuItem['icon']; danger?: boolean }
> = {
  access: { label: m.members_action_access, icon: IconUserCog },
  'make-admin': { label: m.members_action_make_admin, icon: IconShieldCheck },
  'make-member': { label: m.members_action_make_member, icon: IconShieldDown },
  password: { label: m.members_action_password, icon: IconPassword },
  remove: { label: m.members_action_remove, icon: IconTrash, danger: true },
}

// members only: owners and admins act as manager everywhere, nothing to load
const AccessCell = ({
  memberId,
  role,
}: {
  memberId: string
  role: string
}): JSX.Element => {
  const isMember = hasRole(role, 'member')
  const { data: grants, isError } = useQuery({
    ...serverRolesQueryOptions(memberId),
    enabled: isMember,
  })
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  if (isMember && isError) return <span className="text-dim">-</span>
  if (isMember && !grants) return <span className="text-dim">...</span>
  const summary = accessSummary(role, grants ?? [], servers)
  const none = isMember && grants?.length === 0
  return (
    <span
      title={summary.title}
      className={cn(
        none ? 'text-dim' : 'text-muted',
        summary.title && 'cursor-default'
      )}
    >
      {summary.text}
    </span>
  )
}

const FactorCell = ({ memberId }: { memberId: string }): JSX.Element => {
  const { data, isError } = useQuery(secondFactorsQueryOptions)
  const factors = data?.get(memberId)
  if (!factors) {
    return <span className="text-dim">{data || isError ? '-' : '...'}</span>
  }
  const { twoFactor, passkey } = factors
  if (twoFactor && passkey) return <>{m.members_factor_both()}</>
  if (twoFactor) return <>{m.members_factor_twofactor()}</>
  if (passkey) return <>{m.members_factor_passkey()}</>
  return <span className="text-dim">{m.members_factor_none()}</span>
}

const ROLE_ORDER = ['owner', 'admin', 'member']

const rank = (role: string): number => {
  const index = ROLE_ORDER.findIndex((name) => {
    return hasRole(role, name)
  })
  return index === -1 ? ROLE_ORDER.length : index
}

export const MembersTable = (): JSX.Element => {
  const members = useQuery(membersQueryOptions)
  const { data: session } = useQuery(sessionQueryOptions)
  const callerOwner = useIsOwner()
  const canManage = useCan({ member: ['update'] })
  const { data: factors } = useQuery(secondFactorsQueryOptions)
  const required =
    useQuery(communityQueryOptions).data?.requireSecondFactor ?? false
  const [open, setOpen] = useState<{
    action: MemberAction
    target: Target
  } | null>(null)

  const rows = [...(members.data ?? [])].sort((a, b) => {
    return rank(a.role) - rank(b.role) || a.user.name.localeCompare(b.user.name)
  })

  let body: JSX.Element
  if (members.isPending) {
    body = <p className="py-3 text-sm text-muted">{m.common_loading()}</p>
  } else if (members.isError) {
    body = (
      <div className="flex items-center gap-3 py-3 text-sm text-muted">
        <span role="alert">{errorMessage(members.error)}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void members.refetch()
          }}
        >
          {m.common_retry()}
        </Button>
      </div>
    )
  } else {
    body = (
      <table
        aria-label={m.members_title()}
        className={cn(TABLE, 'table-fixed')}
      >
        <thead>
          <tr>
            <th scope="col" className={cn(TH, 'w-[20%] max-nav:w-auto')}>
              {m.common_name()}
            </th>
            <th scope="col" className={cn(TH, DROP, 'w-[22%]')}>
              {m.common_email()}
            </th>
            <th scope="col" className={cn(TH, 'w-[15%] max-nav:w-[84px]')}>
              {m.members_column_role()}
            </th>
            <th scope="col" className={cn(TH, DROP, 'w-[11%]')}>
              {m.members_column_factor()}
            </th>
            <th scope="col" className={TH}>
              {m.members_column_access()}
            </th>
            <th scope="col" className={cn(TH, DROP, 'w-[10%]')}>
              {m.members_column_joined()}
            </th>
            <th scope="col" className={cn(TH, KEBAB)}>
              <span className="sr-only">{m.ui_actions()}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((member) => {
            const self = member.userId === session?.user.id
            const actions = canManage
              ? memberActions({ callerOwner, self, role: member.role })
              : []
            const held = factors?.get(member.id)
            const viewOnly = required && held && !hasSecondFactor(held)
            const target: Target = {
              memberId: member.id,
              name: member.user.name,
              role: member.role,
            }
            return (
              <tr key={member.id} className={TR}>
                <td className={TD}>
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate font-medium">
                      {member.user.name}
                    </span>
                    {self && (
                      <span className="shrink-0 text-[13px] text-dim">
                        {m.members_you()}
                      </span>
                    )}
                  </span>
                </td>
                <td className={cn(TD, DROP, 'text-muted')}>
                  <span title={member.user.email}>{member.user.email}</span>
                </td>
                <td
                  className={cn(
                    TD,
                    hasRole(member.role, 'member') ? 'text-muted' : 'text-fg'
                  )}
                >
                  <span className="flex flex-wrap items-center gap-x-2">
                    {(
                      COMMUNITY_ROLE_LABELS[member.role] ??
                      m.members_role_member
                    )()}
                    {viewOnly && (
                      <span className="text-[13px] font-medium text-watch">
                        {m.members_view_only()}
                      </span>
                    )}
                  </span>
                </td>
                <td className={cn(TD, DROP, 'text-muted')}>
                  <FactorCell memberId={member.id} />
                </td>
                {/* a phone has room for the summary only on two lines */}
                <td className={cn(TD, 'max-nav:whitespace-normal')}>
                  <AccessCell memberId={member.id} role={member.role} />
                </td>
                <td className={cn(TD, DROP, 'text-muted')}>
                  <When iso={new Date(member.createdAt).toISOString()} short />
                </td>
                <td className={cn(TD, KEBAB)}>
                  {actions.length > 0 && (
                    <Menu
                      label={m.members_row_actions({ name: member.user.name })}
                      title={member.user.name}
                      items={actions.map((action) => {
                        const item = ACTION_ITEMS[action]
                        return {
                          label: item.label(),
                          icon: item.icon,
                          danger: item.danger,
                          onSelect: () => {
                            setOpen({ action, target })
                          },
                        }
                      })}
                    />
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  }

  return (
    <section aria-labelledby="members-list" className="space-y-1">
      <SectionHeading
        id="members-list"
        title={m.members_title()}
        count={members.data?.length}
      />
      {body}
      <MemberDialogs
        action={open?.action ?? null}
        target={open?.target ?? null}
        onClose={() => {
          setOpen(null)
        }}
      />
    </section>
  )
}
