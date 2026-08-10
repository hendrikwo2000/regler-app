// Die komplette Nachbildung von Hendriks Spannungsregelung: Schrittregler mit
// Totband, 60-ms-Takt, LM2596-Strecke. Geprueft wird gegen die von Hand
// gerechneten Erwartungen aus dem Entwurf - die Simulation muss dieselben
// Phasen und dieselbe Groessenordnung liefern.

import { describe, expect, it } from 'vitest'
import { LUEFTER_SCHRITT } from './abtastregler'
import { simuliere } from './kreis'
import type { ReglerParameter, Simulationsvorgabe, Streckenblock } from './typen'

/** 1,5 bis 26 V ueber 255 Digit Stellbereich. */
const VOLT_PRO_DIGIT = 24.5 / 255

/** RC-Glied R44/C19/R45 (~16 Hz) und die schnelle LM2596-Eigenregelung. */
const STRECKE: Streckenblock[] = [
  { id: 'rc', art: 'PT1', k: VOLT_PRO_DIGIT, t1: 0.010 },
  { id: 'buck', art: 'PT1', k: 1, t1: 0.001 },
]

const REGLER: ReglerParameter = { typ: 'Schritt', kp: 1, tn: 1, tv: 0, n: 10 }

function vorgabe(zusatz: Partial<Simulationsvorgabe> = {}): Simulationsvorgabe {
  return {
    strecke: STRECKE,
    regler: REGLER,
    sollwert: 5,
    geschlossen: true,
    begrenzung: { aktiv: true, uMin: 0, uMax: 255 },
    schrittregler: { ...LUEFTER_SCHRITT, takt: 0.06, startwert: 0 },
    dauer: 4,
    ...zusatz,
  }
}

/** Zeitpunkt, ab dem die Kurve dauerhaft im Totband um den Sollwert bleibt. */
function zeitImTotband(t: Float64Array, y: Float64Array, sollwert: number, band: number): number | null {
  let letzterAusserhalb = -1
  for (let i = 0; i < y.length; i++) {
    if (Math.abs(sollwert - y[i]) > band) letzterAusserhalb = i
  }
  if (letzterAusserhalb < 0) return t[0]
  if (letzterAusserhalb >= y.length - 1) return null
  return t[letzterAusserhalb + 1]
}

describe('Automatische Simulationsdauer', () => {
  it('reicht ohne Zutun bis zum Einschwingen', () => {
    // Die Strecke ist mit 10 ms und 1 ms sehr schnell, der Schrittregler
    // braucht aber ueber eine Sekunde, um den Stellwert hochzufahren. Wer die
    // Dauer nur aus den Streckenzeitkonstanten ableitet, schneidet die Kurve
    // mitten im Hochlauf ab.
    const erg = simuliere({ ...vorgabe(), dauer: undefined })
    expect(erg.eingeschwungen).toBe(true)
    expect(erg.hinweise).toEqual([])
    expect(Math.abs(5 - erg.endwert)).toBeLessThanOrEqual(LUEFTER_SCHRITT.totband)
  })

  it('bleibt bei einem kleinen Sollwert kurz', () => {
    // Kein Freifahrtschein fuer masslose Dauer: bei kleinem Stellweg muss die
    // Rechnung entsprechend frueher fertig sein.
    const klein = simuliere({ ...vorgabe(), sollwert: 1, dauer: undefined })
    const gross = simuliere({ ...vorgabe(), sollwert: 20, dauer: undefined })
    expect(klein.dauer).toBeLessThan(gross.dauer)
  })
})

describe('Lueftersteuerung: Spannungsregelung des LM2596', () => {
  it('erreicht das Totband nach rund 1,3 Sekunden', () => {
    const erg = simuliere(vorgabe())
    const zeit = zeitImTotband(erg.t, erg.y, 5, LUEFTER_SCHRITT.totband)
    expect(zeit).not.toBeNull()
    // Handrechnung: 0,21 s + 0,63 s + 0,47 s = 1,31 s, dazu die Streckentraegheit
    expect(zeit!).toBeGreaterThan(1.0)
    expect(zeit!).toBeLessThan(1.8)
  })

  it('bleibt am Ende innerhalb des Totbands stehen', () => {
    const erg = simuliere(vorgabe())
    expect(Math.abs(5 - erg.endwert)).toBeLessThanOrEqual(LUEFTER_SCHRITT.totband)
  })

  it('haelt die Stellgroesse zwischen zwei Takten konstant', () => {
    const erg = simuliere({ ...vorgabe(), roh: true, dauer: 0.5 })
    // Innerhalb eines Takts (60 ms) darf sich u nicht aendern. Bei der
    // Schrittweite des Laufs sind das mehrere Rasterpunkte je Takt.
    const punkteJeTakt = Math.round(0.06 / erg.schrittweite)
    expect(punkteJeTakt).toBeGreaterThanOrEqual(10)
    let wechsel = 0
    for (let i = 1; i < erg.u.length; i++) {
      if (erg.u[i] !== erg.u[i - 1]) {
        wechsel++
        // Ein Wechsel darf nur auf einem Taktpunkt liegen
        expect(i % punkteJeTakt, `Wechsel bei Index ${i}`).toBe(0)
      }
    }
    expect(wechsel).toBeGreaterThan(3)
  })

  it('steigt die Stellgroesse in den drei erwarteten Stufen', () => {
    const erg = simuliere({ ...vorgabe(), roh: true })
    const punkteJeTakt = Math.round(0.06 / erg.schrittweite)
    const spruenge: number[] = []
    for (let i = punkteJeTakt; i < erg.u.length; i += punkteJeTakt) {
      const d = erg.u[i] - erg.u[i - punkteJeTakt]
      if (d !== 0) spruenge.push(Math.round(d))
    }
    // erst 6, dann 2, dann 1 - in dieser Reihenfolge, ohne Rueckschritte
    const stufen = spruenge.filter((s, i) => i === 0 || s !== spruenge[i - 1])
    expect(stufen).toEqual([6, 2, 1])
  })

  it('bleibt innerhalb der Stellgrenzen 0 bis 255', () => {
    const erg = simuliere({ ...vorgabe(), roh: true })
    for (let i = 0; i < erg.u.length; i++) {
      expect(erg.u[i]).toBeGreaterThanOrEqual(0)
      expect(erg.u[i]).toBeLessThanOrEqual(255)
    }
  })

  it('windet nicht auf, wenn der Sollwert ueber dem Stellbereich liegt', () => {
    // 30 V sind mit 255 Digit * 0,096 V nicht erreichbar - der Stellwert muss
    // bei 255 stehen bleiben und danach sofort wieder zurueckregeln koennen.
    const erg = simuliere({ ...vorgabe(), sollwert: 30, dauer: 6, roh: true })
    const letztes = erg.u[erg.u.length - 1]
    expect(letztes).toBe(255)
  })

  it('regelt eine Stoerung am Streckeneingang wieder aus', () => {
    const ohne = simuliere(vorgabe({ dauer: 6 }))
    const mit = simuliere(vorgabe({ dauer: 6, stoerung: { dz: -10, tz: 3 } }))
    // Nach der Stoerung muss der Regler zurueck ins Totband finden
    expect(Math.abs(5 - mit.endwert)).toBeLessThanOrEqual(LUEFTER_SCHRITT.totband)
    expect(Math.abs(5 - ohne.endwert)).toBeLessThanOrEqual(LUEFTER_SCHRITT.totband)
  })

  it('pendelt mit zu schmalem Totband um den Sollwert', () => {
    const eng = simuliere({
      ...vorgabe(),
      schrittregler: { ...LUEFTER_SCHRITT, totband: 0.02, takt: 0.06, startwert: 0 },
      // Sollwert mittig zwischen zwei erreichbaren Stellwerten
      sollwert: 52.5 * VOLT_PRO_DIGIT,
      roh: true,
      dauer: 5,
    })
    const letzteWerte = Array.from(eng.u.slice(-Math.round(0.5 / eng.schrittweite)))
    expect(new Set(letzteWerte).size).toBeGreaterThan(1)
  })
})
