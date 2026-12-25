import { describe, expect, it } from 'vitest'
import { isJsonObject } from './json'

describe('isJsonObject', () => {
  it('accepte les objets JSON et refuse les tableaux et les primitives', () => {
    expect(isJsonObject({ type: 'doc' })).toBe(true)
    expect(isJsonObject({})).toBe(true)

    for (const value of [null, [], 'texte', 42, true]) {
      expect(isJsonObject(value)).toBe(false)
    }
  })
})
