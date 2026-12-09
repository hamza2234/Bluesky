import {type ModerationUI} from '@bsky/sdk/moderation'

// \u2705 = ✅
// \u2713 = ✓
// \u2714 = ✔
// \u2611 = ☑
const CHECK_MARKS_RE = /[\u2705\u2713\u2714\u2611]/gu
const CONTROL_CHARS_RE =
  /[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g
const MULTIPLE_SPACES_RE = /[\s][\s\u200B]+/g
// لا نعرض نطاق bsky.social في أي مكان داخل التطبيق.
const BSKY_DOMAIN_RE = /\.bsky\.social\b/gi

export function sanitizeDisplayName(
  str: string,
  moderation?: ModerationUI,
): string {
  if (moderation?.blur) {
    return ''
  }
  if (typeof str === 'string') {
    return str
      .replace(BSKY_DOMAIN_RE, '')
      .replace(CHECK_MARKS_RE, '')
      .replace(CONTROL_CHARS_RE, '')
      .replace(MULTIPLE_SPACES_RE, ' ')
      .trim()
  }
  return ''
}

export function combinedDisplayName({
  handle,
  displayName,
}: {
  handle?: string
  displayName?: string
}): string {
  if (!handle) {
    return ''
  }
  const shortHandle = handle.replace(BSKY_DOMAIN_RE, '')
  return displayName
    ? `${sanitizeDisplayName(displayName)} (@${shortHandle})`
    : `@${shortHandle}`
}
