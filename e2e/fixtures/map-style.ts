export const TEST_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
export const TEST_GLYPH_URL_PREFIX = 'http://127.0.0.1:4173/__fixtures__/glyphs/'

export const TEST_MAP_STYLE = {
  version: 8,
  name: 'E2E deterministic empty map',
  glyphs: `${TEST_GLYPH_URL_PREFIX}{fontstack}/{range}.pbf`,
  sources: {},
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#f8fafc' },
    },
  ],
}

function encodeVarint(value: number): number[] {
  const bytes: number[] = []
  let remaining = value
  while (remaining >= 0x80) {
    bytes.push((remaining % 0x80) | 0x80)
    remaining = Math.floor(remaining / 0x80)
  }
  bytes.push(remaining)
  return bytes
}

function encodeLengthDelimited(fieldNumber: number, payload: number[]): number[] {
  return [...encodeVarint((fieldNumber << 3) | 2), ...encodeVarint(payload.length), ...payload]
}

function encodeString(fieldNumber: number, value: string): number[] {
  return encodeLengthDelimited(fieldNumber, Array.from(Buffer.from(value, 'utf8')))
}

export function buildEmptyGlyphPbf(fontstack: string, range: string): Buffer {
  const fontstackMessage = [...encodeString(1, fontstack), ...encodeString(2, range)]
  return Buffer.from(encodeLengthDelimited(1, fontstackMessage))
}
