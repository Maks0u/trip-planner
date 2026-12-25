import { describe, expect, it } from 'vitest'
import {
  LATITUDE_MAX,
  LATITUDE_MIN,
  parseCoordinate,
  parseNumericValue,
  validateCoordinate,
} from './coordinates'

describe('Utilitaires de coordonnées partagés', () => {
  it('reconnaît les nombres acceptés et ignore les valeurs non finies ou non numériques', () => {
    expect(parseNumericValue(' +.5 ')).toBe(0.5)
    expect(parseNumericValue('1e2')).toBe(100)
    expect(parseNumericValue('1e999')).toBeNull()
    expect(parseNumericValue('45°N')).toBeNull()
  })

  it('applique les bornes de latitude incluses et refuse les valeurs hors bornes', () => {
    expect(parseCoordinate('-90', LATITUDE_MIN, LATITUDE_MAX)).toBe(-90)
    expect(parseCoordinate('90', LATITUDE_MIN, LATITUDE_MAX)).toBe(90)
    expect(parseCoordinate('90.1', LATITUDE_MIN, LATITUDE_MAX)).toBeNull()
    expect(parseCoordinate(90, LATITUDE_MIN, LATITUDE_MAX)).toBeNull()
  })

  it('laisse les valeurs non numériques au formulaire et signale les bornes avec le message existant', () => {
    expect(validateCoordinate('nord', LATITUDE_MIN, LATITUDE_MAX, 'La latitude')).toBeNull()
    expect(validateCoordinate('91', LATITUDE_MIN, LATITUDE_MAX, 'La latitude')).toBe(
      'La latitude doit être comprise entre −90 et 90.',
    )
  })
})
