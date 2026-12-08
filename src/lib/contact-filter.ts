const PLACEHOLDER = "[Hidden contact — upgrade to view]"

// Kenyan & international phone numbers (8–15 digits with optional spaces/dashes/dots/parens)
const PHONE_RE =
  /(?:\+?\d[\s.\-()]*){8,15}(?=\D|$)/g

// Spelled-out phone sequences (7+ consecutive number words, e.g. "zero seven one two ...")
const NUMBER_WORD =
  "(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)"
const SPELLED_PHONE_RE = new RegExp(
  `\\b${NUMBER_WORD}(?:[\\s,.-]+${NUMBER_WORD}){6,}\\b`,
  "gi"
)

// Emails (standard and obfuscated "at ... dot ...")
const EMAIL_RE =
  /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/gi
const OBFUSCATED_EMAIL_RE =
  /\b[a-zA-Z0-9._%+-]+\s*(?:\[at\]|\(at\)|\bat\b)\s*[a-zA-Z0-9.-]+\s*(?:\[dot\]|\(dot\)|\bdot\b)\s*[a-zA-Z]{2,}\b/gi

// URLs and well-known social/chat links
const URL_RE =
  /\b(?:https?:\/\/\S+|www\.\S+|(?:wa\.me|t\.me|telegram\.me|instagram\.com|instagr\.am|snapchat\.com|tiktok\.com|twitter\.com|x\.com|fb\.com|facebook\.com|m\.me|linktr\.ee)\/\S*)\b/gi

// Explicit @handles (e.g. @username, @john_ke)
const AT_HANDLE_RE =
  /(^|[\s(,;:])@[a-zA-Z0-9._-]{2,30}\b/g

// Platform keyword paired with a username/handle (e.g. "ig: jane_ke", "snap is john254", "whatsapp me")
const PLATFORM_HANDLE_RE =
  /\b(?:ig|insta|instagram|snap|snapchat|sc|tg|telegram|tiktok|tt|whatsapp|watsapp|whatsap|wa|twitter|fb|facebook|messenger|signal|viber)\b(?:\s*(?:handle|username|user|id|is|at|me|on|:|=|-|–|—)\s*)+@?[a-zA-Z0-9._-]{2,30}\b/gi

// Direct off-platform solicitation with platform name (e.g. "add me on snap", "text me on whatsapp")
const OFF_PLATFORM_CTA_RE =
  /\b(?:text|call|dm|pm|reach|find|add|hit|message|inbox|contact)\s+(?:me\s+)?(?:on|via|at)\s+(?:whatsapp|watsapp|whatsap|ig|insta|instagram|snap|snapchat|telegram|tg|tiktok|facebook|fb|twitter|signal)\b/gi

export function hasPaidContactAccess(user: {
  coinBalance: number
  premiumUntil?: Date | string | null
}): boolean {
  const isPremium = Boolean(
    user.premiumUntil && new Date(user.premiumUntil) > new Date()
  )
  return isPremium || user.coinBalance > 0
}

export function containsContactInfo(text: string): boolean {
  if (!text) return false
  const patterns = [
    PHONE_RE,
    SPELLED_PHONE_RE,
    EMAIL_RE,
    OBFUSCATED_EMAIL_RE,
    URL_RE,
    AT_HANDLE_RE,
    PLATFORM_HANDLE_RE,
    OFF_PLATFORM_CTA_RE,
  ]
  for (const re of patterns) {
    re.lastIndex = 0
    if (re.test(text)) return true
  }
  return false
}

export function redactContactInfo(text: string): {
  content: string
  redacted: boolean
} {
  if (!text || !containsContactInfo(text)) {
    return { content: text, redacted: false }
  }

  let out = text
  out = out.replace(URL_RE, PLACEHOLDER)
  out = out.replace(EMAIL_RE, PLACEHOLDER)
  out = out.replace(OBFUSCATED_EMAIL_RE, PLACEHOLDER)
  out = out.replace(PLATFORM_HANDLE_RE, PLACEHOLDER)
  out = out.replace(OFF_PLATFORM_CTA_RE, PLACEHOLDER)
  out = out.replace(AT_HANDLE_RE, `$1${PLACEHOLDER}`)
  out = out.replace(PHONE_RE, PLACEHOLDER)
  out = out.replace(SPELLED_PHONE_RE, PLACEHOLDER)

  return { content: out, redacted: out !== text }
}
