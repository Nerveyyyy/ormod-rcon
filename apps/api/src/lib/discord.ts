export interface Message {
  title: string
  description?: string
  fields: { name: string; value: string }[]
  at: string
}

const MARKDOWN = /[\\*_~`|>#[\]()-]/g

// names and chat are player input
const escapeMarkdown = (text: string): string => {
  return text.replaceAll(MARKDOWN, '\\$&')
}

const cut = (text: string, max: number): string => {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

// never put the url in an error, it carries the webhook token
export const postToDiscord = async (
  url: string,
  message: Message,
  serverName: string
): Promise<void> => {
  const embed = {
    title: cut(message.title, 256),
    description: message.description
      ? cut(escapeMarkdown(message.description), 4096)
      : undefined,
    fields: message.fields.map((field) => {
      return {
        name: field.name,
        value: cut(escapeMarkdown(field.value) || '-', 1024),
        inline: true,
      }
    }),
    timestamp: message.at,
    footer: { text: cut(escapeMarkdown(serverName), 2048) },
  }
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        embeds: [embed],
        allowed_mentions: { parse: [] },
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw new Error('the discord request failed')
  }
  if (!res.ok) throw new Error(`discord answered ${res.status}`)
}
