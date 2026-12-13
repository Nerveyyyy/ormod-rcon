import { toast } from 'sonner'
import { m } from '@/paraglide/messages.js'

export const inviteUrl = (id: string): string => {
  return `${window.location.origin}/invite/${id}`
}

export const copyInviteUrl = async (id: string): Promise<void> => {
  try {
    await navigator.clipboard.writeText(inviteUrl(id))
    toast.success(m.members_copied())
  } catch {
    toast.error(m.error_generic())
  }
}
