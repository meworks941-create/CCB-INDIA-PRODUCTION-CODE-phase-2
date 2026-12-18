export const messageTextLimit = 4000

export function validText(value: unknown): value is string {
  return typeof value === 'string' && value.length <= messageTextLimit
    && /[^\s\p{Cf}\p{Cc}]/u.test(value)
    && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value)
}

export type TextPart = { text: string; href?: string }

export function messageParts(text: string): TextPart[] {
  const parts: TextPart[] = []
  let position = 0
  for (const match of text.matchAll(/(?:^|[\s(])(https?:\/\/[^\s<>"'`]+)/giu)) {
    const token = match[1]
    const start = match.index + match[0].length - token.length
    const label = token.replace(/[),.!?;:]+$/, '')
    try {
      const url = new URL(label)
      if (url.username || url.password || /[\\\p{Cf}\p{Cc}]/u.test(label)) continue
      if (!/^https?:\/\/[^/\\]/i.test(label) || !['https:', 'http:'].includes(url.protocol)) continue
      if (start > position) parts.push({ text: text.slice(position, start) })
      parts.push({ text: label, href: url.href })
      position = start + label.length
    } catch { /* Invalid links remain ordinary text. */ }
  }
  if (position < text.length) parts.push({ text: text.slice(position) })
  return parts
}
