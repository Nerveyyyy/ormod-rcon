// the game reports its name in Unity rich text, like <color=#f80>EU</color>
export const stripRichText = (text: string): string => {
  return text
    .replace(/<[^<>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
