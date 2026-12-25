export type BrowserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function getDefaultBrowserStorage(): BrowserStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage
    }
  } catch {
    return null
  }
  return null
}
