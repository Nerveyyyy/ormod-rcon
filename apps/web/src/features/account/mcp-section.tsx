import { IconCopy } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { toast } from 'sonner'
import { SettingsSection } from '@/components/ui/setting-row'
import { communityQueryOptions } from '@/features/community/queries'
import { m } from '@/paraglide/messages.js'

export const McpSection = (): JSX.Element | null => {
  const { data: community } = useQuery(communityQueryOptions)
  if (!community) return null
  const { mcpUrl } = community

  return (
    <SettingsSection
      title={m.account_mcp_title()}
      description={m.account_mcp_description()}
    >
      {mcpUrl ? (
        <div className="space-y-3 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-muted">{m.account_mcp_url()}</span>
            <button
              type="button"
              aria-label={m.account_mcp_copy()}
              className="inline-flex items-center gap-1.5 rounded-sm text-left font-mono text-[13.5px] break-all text-fg transition-colors duration-150 hover:text-title [&_svg]:shrink-0 [&_svg]:text-dim"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(mcpUrl)
                  toast(m.account_mcp_copied())
                } catch {
                  toast.error(m.error_generic())
                }
              }}
            >
              {mcpUrl}
              <IconCopy size={15} aria-hidden="true" />
            </button>
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-fg">
            <li>{m.account_mcp_step_add()}</li>
            <li>{m.account_mcp_step_allow()}</li>
          </ol>
          <p className="text-muted">{m.account_mcp_note()}</p>
        </div>
      ) : (
        <p className="py-3 text-sm text-muted">{m.account_mcp_off()}</p>
      )}
    </SettingsSection>
  )
}
