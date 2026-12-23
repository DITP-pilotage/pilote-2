export const REDACTED = '***'

const SENSITIVE_NAMES = ['authorization', 'cookie', 'proxy-authorization']
const SENSITIVE_FRAGMENTS = ['key', 'token', 'secret']

const isSensitive = (name: string): boolean => {
  const lowerName = name.toLowerCase()
  if (SENSITIVE_NAMES.includes(lowerName)) return true
  return SENSITIVE_FRAGMENTS.some((fragment) => lowerName.includes(fragment))
}

// Un émetteur serveur envoie sa clé d'API : elle n'a rien à faire dans une base de dev.
export const redactHeaders = (headers: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [name, isSensitive(name) ? REDACTED : value]),
  )
