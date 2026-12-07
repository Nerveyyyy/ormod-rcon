import { m } from '@/paraglide/messages.js'

export const pageTitle = (page: string): string => {
  return m.title_page({ page, brand: m.common_brand() })
}
