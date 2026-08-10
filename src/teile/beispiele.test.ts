// Die Beispiele sind Startpunkte fuer jemanden, der die App zum ersten Mal
// oeffnet. Sie muessen also stabil starten, im Zeitfenster einschwingen und
// das zeigen, wofuer sie ausgesucht wurden.

import { describe, expect, it } from 'vitest'
import { BEISPIELE } from './beispiele'
import { berechneKennwerte } from '../rechnen/kennwerte'
import { simuliere } from '../rechnen/kreis'
import { beurteile } from '../rechnen/beurteilung'
import type { Beispiel } from './beispiele'

function rechne(beispiel: Beispiel) {
  const erg = simuliere({
    strecke: beispiel.strecke,
    regler: beispiel.regler,
    sollwert: beispiel.sollwert,
    geschlossen: true,
  })
  const kennwerte = berechneKennwerte(
    erg.t,
    erg.y,
    beispiel.sollwert,
    0.05,
    erg.endwert,
    erg.itae,
    erg.uMax,
    erg.saettigungsAnteil,
  )
  return { erg, kennwerte }
}

function hole(schluessel: string): Beispiel {
  const b = BEISPIELE.find((x) => x.schluessel === schluessel)
  if (!b) throw new Error(`Beispiel "${schluessel}" fehlt`)
  return b
}

describe('Beispiele', () => {
  it('bietet genau die drei abgestimmten Szenarien an', () => {
    expect(BEISPIELE.map((b) => b.schluessel)).toEqual(['heizung', 'motor', 'lehrbuch'])
  })

  it('vergibt eindeutige Block-Kennungen je Beispiel', () => {
    for (const b of BEISPIELE) {
      const ids = b.strecke.map((block) => block.id)
      expect(new Set(ids).size, `${b.schluessel} hat doppelte Kennungen`).toBe(ids.length)
    }
  })

  it.each(BEISPIELE.map((b) => [b.schluessel, b] as const))(
    'startet bei "%s" stabil und eingeschwungen',
    (_schluessel, beispiel) => {
      const { erg } = rechne(beispiel)
      expect(erg.instabil).toBe(false)
      expect(erg.eingeschwungen).toBe(true)
      expect(erg.hinweise).toEqual([])
    },
  )

  it.each(BEISPIELE.map((b) => [b.schluessel, b] as const))(
    'liefert bei "%s" einen Klartext-Satz ohne Luecken',
    (_schluessel, beispiel) => {
      const { erg, kennwerte } = rechne(beispiel)
      const satz = beurteile(kennwerte, erg)
      expect(satz.length).toBeGreaterThan(20)
      expect(satz).not.toContain('–')
      expect(satz).not.toContain('NaN')
    },
  )

  it('zeigt bei der Heizung eine traege Strecke mit merklichem Ueberschwingen', () => {
    const { kennwerte } = rechne(hole('heizung'))
    expect(kennwerte.ueberschwingen).toBeGreaterThan(8)
    expect(kennwerte.ueberschwingen).toBeLessThan(25)
    expect(kennwerte.ausregelzeit).toBeGreaterThan(100)
    // PI-Regler: die bleibende Regelabweichung muss verschwinden.
    expect(Math.abs(kennwerte.bleibendeRegelabweichung)).toBeLessThan(0.01)
  })

  it('zeigt beim Motor eine schnelle, ruhige Regelung', () => {
    const { kennwerte } = rechne(hole('motor'))
    expect(kennwerte.ausregelzeit).toBeLessThan(1)
    expect(kennwerte.ueberschwingen).toBeLessThan(8)
  })

  it('stellt die Lehrbuch-Strecke auf das halbe Kkrit von 8 ein', () => {
    const beispiel = hole('lehrbuch')
    expect(beispiel.regler.typ).toBe('P')
    expect(beispiel.regler.kp).toBe(4)
    const { kennwerte } = rechne(beispiel)
    // P-Regler an Ks = 1: y(unendlich) = Kp/(1+Kp) = 0,8
    expect(kennwerte.yEnd).toBeCloseTo(0.8, 2)
    expect(kennwerte.bleibendeRegelabweichung).toBeCloseTo(0.2, 2)
  })

  it('braucht fuer jedes Beispiel nur einen Sekundenbruchteil', () => {
    for (const b of BEISPIELE) {
      const t0 = performance.now()
      rechne(b)
      expect(performance.now() - t0, `${b.schluessel} rechnet zu lange`).toBeLessThan(300)
    }
  })
})
