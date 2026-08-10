// Was ein Zahlenfeld waehrend des Tippens akzeptiert.
//
// Frueher wurde jeder endliche Wert sofort uebernommen - und weil Number('')
// null ergibt, sprang ein geleertes Feld auf den Mindestwert, sobald man das
// letzte Zeichen loeschte. Weitertippen war damit unmoeglich.

import { describe, expect, it } from 'vitest'
import { alsZahl, formatiereZahl } from './eingabe'

describe('Eingabe deuten', () => {
  it('liest deutsche und englische Schreibweise', () => {
    expect(alsZahl('2,5')).toBe(2.5)
    expect(alsZahl('2.5')).toBe(2.5)
    expect(alsZahl('12')).toBe(12)
    expect(alsZahl('-3,25')).toBe(-3.25)
  })

  it('gibt bei leerem Feld nichts zurueck, statt null zu melden', () => {
    expect(alsZahl('')).toBeNull()
    expect(alsZahl('   ')).toBeNull()
  })

  it('haelt angefangene Eingaben zurueck, statt sie zu verstuemmeln', () => {
    // Wer "-2" tippen will, tippt zuerst "-". Wer "0,5" will, tippt "0,".
    expect(alsZahl('-')).toBeNull()
    expect(alsZahl('0,')).toBeNull()
    expect(alsZahl(',')).toBeNull()
  })

  it('lehnt Text ab', () => {
    expect(alsZahl('abc')).toBeNull()
    expect(alsZahl('1a')).toBeNull()
  })

  it('nimmt die Exponentialschreibweise an', () => {
    expect(alsZahl('1e3')).toBe(1000)
  })

  it('formatiert deutsch, ohne Tausenderpunkte und ohne Nullen am Ende', () => {
    expect(formatiereZahl(1)).toBe('1')
    expect(formatiereZahl(0.001)).toBe('0,001')
    expect(formatiereZahl(1234.5)).toBe('1234,5')
    expect(formatiereZahl(3.14159)).toBe('3,1416')
  })

  it('liest die eigene Ausgabe wieder ein', () => {
    for (const x of [0.001, 1, 2.5, 60, 233.7, -3.25]) {
      expect(alsZahl(formatiereZahl(x))).toBeCloseTo(x, 4)
    }
  })
})
