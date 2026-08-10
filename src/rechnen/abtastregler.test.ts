// Der Schrittregler bildet updateVoltReg() aus Hendriks ESP32-Lueftersteuerung
// nach: kein P-Anteil, sondern eine feste Stellgeschwindigkeit in drei Stufen,
// dazu ein Totband. Geprueft wird gegen die von Hand gerechneten Erwartungen
// aus dem Entwurf.

import { describe, expect, it } from 'vitest'
import { LUEFTER_SCHRITT, naechsteStellgroesse } from './abtastregler'
import type { Schrittparameter } from './abtastregler'

const p: Schrittparameter = LUEFTER_SCHRITT

describe('Schrittweite nach Fehlergroesse', () => {
  it('bewegt sich im Totband ueberhaupt nicht', () => {
    expect(naechsteStellgroesse(100, 0.25, p)).toBe(100)
    expect(naechsteStellgroesse(100, -0.25, p)).toBe(100)
    expect(naechsteStellgroesse(100, 0, p)).toBe(100)
  })

  it('geht knapp ausserhalb des Totbands den kleinsten Schritt', () => {
    expect(naechsteStellgroesse(100, 0.26, p)).toBe(101)
    expect(naechsteStellgroesse(100, -0.26, p)).toBe(99)
  })

  it('geht ab der ersten Schwelle zwei Schritte', () => {
    expect(naechsteStellgroesse(100, 1.5, p)).toBe(102)
    expect(naechsteStellgroesse(100, -1.5, p)).toBe(98)
  })

  it('geht ab der zweiten Schwelle sechs Schritte', () => {
    expect(naechsteStellgroesse(100, 5, p)).toBe(106)
    expect(naechsteStellgroesse(100, -5, p)).toBe(94)
  })

  it('behandelt die Schwellen selbst noch als die langsamere Stufe', () => {
    // Im Original: if (fabs(err) > 3.0) step = 6; else if (fabs(err) > 1.0) step = 2
    expect(naechsteStellgroesse(100, 1.0, p)).toBe(101)
    expect(naechsteStellgroesse(100, 3.0, p)).toBe(102)
  })

  it('uebernimmt die Werte aus dem ESP32-Code', () => {
    expect(LUEFTER_SCHRITT.totband).toBe(0.25)
    expect(LUEFTER_SCHRITT.schwelle1).toBe(1.0)
    expect(LUEFTER_SCHRITT.schwelle2).toBe(3.0)
    expect(LUEFTER_SCHRITT.schritt1).toBe(1)
    expect(LUEFTER_SCHRITT.schritt2).toBe(2)
    expect(LUEFTER_SCHRITT.schritt3).toBe(6)
  })
})

/**
 * Regelt eine reine Verstaerkung (kein Zeitverhalten) und zaehlt die Takte -
 * so laesst sich die Handrechnung aus dem Entwurf direkt nachpruefen, ohne
 * dass die Streckendynamik das Ergebnis verwaschen wuerde.
 */
function takteBisRuhe(sollwert: number, voltProDigit: number, grenze = 500) {
  let u = 0
  const phasen: { schritt: number; takte: number }[] = []
  let letzterSchritt = -1
  for (let takt = 0; takt < grenze; takt++) {
    const y = u * voltProDigit
    const e = sollwert - y
    const neu = naechsteStellgroesse(u, e, p)
    if (neu === u) return { takte: takt, u, phasen }
    const schritt = Math.abs(neu - u)
    if (schritt !== letzterSchritt) {
      phasen.push({ schritt, takte: 0 })
      letzterSchritt = schritt
    }
    phasen[phasen.length - 1].takte++
    u = neu
  }
  return { takte: grenze, u, phasen }
}

describe('Lueftersteuerung: Sprung auf 5 V', () => {
  const voltProDigit = 24.5 / 255 // 1,5 bis 26 V ueber 255 Digit = 0,0961

  it('durchlaeuft die drei Geschwindigkeitsstufen in der erwarteten Reihenfolge', () => {
    const { phasen } = takteBisRuhe(5, voltProDigit)
    expect(phasen.map((f) => f.schritt)).toEqual([6, 2, 1])
  })

  it('kommt nach rund 1,3 Sekunden ins Totband', () => {
    const { takte } = takteBisRuhe(5, voltProDigit)
    const sekunden = takte * 0.06 // Regeltakt 60 ms
    expect(sekunden).toBeGreaterThan(1.0)
    expect(sekunden).toBeLessThan(1.6)
  })

  it('bleibt am Ende innerhalb des Totbands stehen', () => {
    const { u } = takteBisRuhe(5, voltProDigit)
    expect(Math.abs(5 - u * voltProDigit)).toBeLessThanOrEqual(p.totband)
  })

  it('steht ruhig, weil ein Schritt kleiner ist als das Totband', () => {
    // 0,096 V je Schritt gegen 0,25 V Totband: der Regler kann nicht
    // darueber hinausschiessen - der Grund, warum die Hardware nicht pendelt.
    expect(voltProDigit).toBeLessThan(p.totband)
    const { u } = takteBisRuhe(5, voltProDigit)
    const e = 5 - u * voltProDigit
    expect(naechsteStellgroesse(u, e, p)).toBe(u)
  })
})

describe('Grenzzyklus bei zu kleinem Totband', () => {
  const voltProDigit = 24.5 / 255 // 0,0961 V je Stellschritt

  /** Laesst den Regler laufen und meldet die Stellwerte am Ende. */
  function endzustand(sollwert: number, totband: number, takte = 300): Set<number> {
    const eng: Schrittparameter = { ...p, totband }
    let u = 0
    const letzte = new Set<number>()
    for (let takt = 0; takt < takte; takt++) {
      u = naechsteStellgroesse(u, sollwert - u * voltProDigit, eng)
      if (takt >= takte - 10) letzte.add(u)
    }
    return letzte
  }

  // Das Band ist 2*totband breit. Passt zwischen zwei Stellwerte immer noch
  // ein Bandtreffer (2*totband >= Schrittweite in y), kommt der Regler
  // garantiert zur Ruhe - unabhaengig vom Sollwert.
  it('kommt zur Ruhe, solange das Band mindestens eine Schrittweite breit ist', () => {
    expect(2 * 0.05).toBeGreaterThan(voltProDigit)
    expect(endzustand(5, 0.05).size).toBe(1)
  })

  it('pendelt, wenn das Band schmaler als eine Schrittweite ist', () => {
    const totband = 0.02
    expect(2 * totband).toBeLessThan(voltProDigit)
    // Sollwert mittig zwischen zwei erreichbaren Stellwerten: der unguenstigste Fall
    const sollwert = 52.5 * voltProDigit
    expect(endzustand(sollwert, totband).size).toBeGreaterThan(1)
  })

  it('haelt Hendriks Auslegung mit grossem Abstand ein', () => {
    // 0,25 V Totband gegen 0,048 V noetige Mindestbreite - Faktor 5 Reserve.
    expect(p.totband).toBeGreaterThan(voltProDigit / 2)
    expect(endzustand(5, p.totband).size).toBe(1)
  })
})
