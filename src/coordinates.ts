export const LATITUDE_MIN = -90
export const LATITUDE_MAX = 90
export const LONGITUDE_MIN = -180
export const LONGITUDE_MAX = 180

const NUMERIC_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

export function parseNumericValue(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === '' || !NUMERIC_PATTERN.test(trimmed)) {
    return null
  }

  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

export function isWithinBounds(value: number, min: number, max: number): boolean {
  return value >= min && value <= max
}

export function parseCoordinate(raw: unknown, min: number, max: number): number | null {
  if (typeof raw !== 'string') {
    return null
  }

  const value = parseNumericValue(raw)
  if (value === null || !isWithinBounds(value, min, max)) {
    return null
  }
  return value
}

export function validateCoordinate(
  raw: string,
  min: number,
  max: number,
  label: string,
): string | null {
  const value = parseNumericValue(raw)
  if (value === null || isWithinBounds(value, min, max)) {
    return null
  }

  const minText = min < 0 ? `−${Math.abs(min)}` : String(min)
  return `${label} doit être comprise entre ${minText} et ${max}.`
}
