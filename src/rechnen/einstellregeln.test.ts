// Die Einstellregeln werden an der dreifachen PT1-Kette geprueft. Fuer
// G(s) = 1/(1+s)^3 lassen sich alle Kennzahlen von Hand ausrechnen:
//
//   Schwingungsversuch: Kkrit = 8, Tkrit = 2*pi/sqrt(3) = 3,6276 s
//   Wendetangente:      Wendepunkt bei t = 2, m = 2*e^-2
//                       Tu = 2 - (e^2 - 5)/2 = 0,80547 s
//                       Tg = e^2/2            = 3,69453 s

import { describe, expect, it } from 'vitest'
import {
  TABELLE_SCHWINGVERSUCH,
  berechneVorschlag,
  schwingungsversuch,
  wendetangente,
} from './einstellregeln'
import type { Streckenblock } from './typen'

const dreifachPt1: Streckenblock[] = [
  { id: 'a', art: 'PT1', k: 1, t1: 1 },
  { id: 'b', art: 'PT1', k: 1, t1: 1 },
  { id: 'c', art: 'PT1', k: 1, t1: 1 },
]

describe('Schwingungsversuch', () => {
  const ergebnis = schwingungsversuch(dreifachPt1)

  it('findet Kkrit = 8', () => {
    expect(ergebnis.erfolg).toBe(true)
    if (!ergebnis.erfolg) return
    expect(ergebnis.werte.kkrit).toBeGreaterThan(7.8)
    expect(ergebnis.werte.kkrit).toBeLessThan(8.2)
  })

  it('findet Tkrit = 2*pi/sqrt(3)', () => {
    expect(ergebnis.erfolg).toBe(true)
    if (!ergebnis.erfolg) return
    const erwartet = (2 * Math.PI) / Math.sqrt(3)
    expect(ergebnis.werte.tkrit).toBeGreaterThan(erwartet * 0.98)
    expect(ergebnis.werte.tkrit).toBeLessThan(erwartet * 1.02)
  })

  it('erkennt eine Dauerschwingung mit nahezu konstanter Amplitude', () => {
    expect(ergebnis.erfolg).toBe(true)
    if (!ergebnis.erfolg) return
    expect(ergebnis.werte.amplitudenabweichung).toBeLessThan(2)
  })

  it('meldet sauber, dass eine PT1-Strecke nicht instabil wird', () => {
    const erg = schwingungsversuch([{ id: 'a', art: 'PT1', k: 1, t1: 1 }])
    expect(erg.erfolg).toBe(false)
    if (erg.erfolg) return
    expect(erg.grund).toContain('nicht instabil')
  })

  it('meldet sauber, dass eine PT2-Strecke nicht instabil wird', () => {
    const erg = schwingungsversuch([{ id: 'a', art: 'PT2', k: 1, t: 1, d: 0.5 }])
    expect(erg.erfolg).toBe(false)
  })

  it('findet bei Strecke mit Totzeit ueberhaupt ein Kkrit', () => {
    const erg = schwingungsversuch([
      { id: 'a', art: 'PT1', k: 1, t1: 1 },
      { id: 'tt', art: 'Totzeit', tt: 0.5 },
    ])
    expect(erg.erfolg).toBe(true)
    if (!erg.erfolg) return
    expect(erg.werte.kkrit).toBeGreaterThan(0)
    expect(erg.werte.tkrit).toBeGreaterThan(0)
  })
})

describe('Wendetangente', () => {
  const ergebnis = wendetangente(dreifachPt1)

  it('liest Tu und Tg der dreifachen PT1-Kette richtig ab', () => {
    expect(ergebnis.erfolg).toBe(true)
    if (!ergebnis.erfolg) return
    const tuSoll = 2 - (Math.exp(2) - 5) / 2
    const tgSoll = Math.exp(2) / 2
    expect(ergebnis.werte.tu).toBeCloseTo(tuSoll, 2)
    expect(ergebnis.werte.tg).toBeCloseTo(tgSoll, 2)
    expect(ergebnis.werte.tWende).toBeCloseTo(2, 2)
    expect(ergebnis.werte.ks).toBeCloseTo(1, 6)
  })

  it('meldet sauber, dass eine reine PT1-Strecke keine Verzugszeit hat', () => {
    const erg = wendetangente([{ id: 'a', art: 'PT1', k: 1, t1: 1 }])
    expect(erg.erfolg).toBe(false)
    if (erg.erfolg) return
    expect(erg.grund).toContain('Verzugszeit')
  })

  it('beruecksichtigt die Streckenverstaerkung in Ks', () => {
    const erg = wendetangente([
      { id: 'a', art: 'PT1', k: 2, t1: 1 },
      { id: 'b', art: 'PT1', k: 1.5, t1: 1 },
      { id: 'c', art: 'PT1', k: 1, t1: 1 },
    ])
    expect(erg.erfolg).toBe(true)
    if (!erg.erfolg) return
    expect(erg.werte.ks).toBeCloseTo(3, 6)
    // Zeitverhalten bleibt das der dreifachen Kette.
    expect(erg.werte.tu).toBeCloseTo(2 - (Math.exp(2) - 5) / 2, 2)
  })
})

describe('Vorschlag', () => {
  it('setzt die Ziegler-Nichols-Faktoren des Schwingungsversuchs um', () => {
    const erg = berechneVorschlag(dreifachPt1, 'PID', 'zn-schwing')
    expect(erg.erfolg).toBe(true)
    if (!erg.erfolg) return
    const { kkrit, tkrit } = erg.vorschlag.schwingversuch!
    expect(erg.vorschlag.regler.kp).toBeCloseTo(TABELLE_SCHWINGVERSUCH.PID.kp * kkrit, 6)
    expect(erg.vorschlag.regler.tn).toBeCloseTo(TABELLE_SCHWINGVERSUCH.PID.tn! * tkrit, 6)
    expect(erg.vorschlag.regler.tv).toBeCloseTo(TABELLE_SCHWINGVERSUCH.PID.tv! * tkrit, 6)
  })

  it('rechnet Ziegler-Nichols aus der Sprungantwort', () => {
    const erg = berechneVorschlag(dreifachPt1, 'PI', 'zn-sprung')
    expect(erg.erfolg).toBe(true)
    if (!erg.erfolg) return
    const { tu, tg, ks } = erg.vorschlag.wendetangente!
    expect(erg.vorschlag.regler.kp).toBeCloseTo((0.9 * tg) / (ks * tu), 6)
    expect(erg.vorschlag.regler.tn).toBeCloseTo(3.33 * tu, 6)
  })

  it('liefert fuer CHR Fuehrung 0 % kleinere Verstaerkungen als Ziegler-Nichols', () => {
    const zn = berechneVorschlag(dreifachPt1, 'PID', 'zn-sprung')
    const chr = berechneVorschlag(dreifachPt1, 'PID', 'chr-fuehrung-0')
    expect(zn.erfolg && chr.erfolg).toBe(true)
    if (!zn.erfolg || !chr.erfolg) return
    expect(chr.vorschlag.regler.kp).toBeLessThan(zn.vorschlag.regler.kp)
  })

  it('gibt beim P-Regler keine Nachstell- und Vorhaltzeit aus', () => {
    const erg = berechneVorschlag(dreifachPt1, 'P', 'chr-stoerung-20')
    expect(erg.erfolg).toBe(true)
    if (!erg.erfolg) return
    expect(erg.vorschlag.regler.tn).toBe(0)
    expect(erg.vorschlag.regler.tv).toBe(0)
  })

  it('lehnt I-, D- und PD-Regler sauber ab statt Tabellenwerte zu erfinden', () => {
    for (const typ of ['I', 'D', 'PD'] as const) {
      const erg = berechneVorschlag(dreifachPt1, typ, 'zn-schwing')
      expect(erg.erfolg).toBe(false)
      if (erg.erfolg) return
      expect(erg.grund).toContain('P-, PI- und PID-Regler')
    }
  })
})
