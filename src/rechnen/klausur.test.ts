import { describe, expect, it } from 'vitest'
import type { Block, Generator } from './modell'
import { neueId, VORLAGEN, bloeckeAus } from './modell'
import { simuliere } from './simulation'
import { auswerten } from './auswertung'
import { pt2Kennwerte, wtvAlpha } from './ersatz'
import { approximiere } from './approximation'
import { auslegen, schwingversuch, streckendaten } from './einstellregel'
import { FELDER_JE_TYP, neueApproxAufgabe, neueAufgabe, neueAuslegeAufgabe, stimmt, typPunkte } from './aufgabe'

const g = (amp = 1, offset = 0, td = 0): Generator => ({ amp, offset, td })
const b = (x: Omit<Block, 'id'>): Block => ({ id: neueId(), ...x })
const wert = (bl: Block[], id: string, gen = g()) => auswerten(simuliere({ generator: gen, bloecke: bl, regler: null }), bl).werte.find((k) => k.id === id)!.wert

describe('P-TeTb wie in BORIS', () => {
  it('P-T2 analytisch: T1 = 1, T2 = 0,5 hat Tg = 2 (f(alpha) = alpha^(alpha/(alpha-1)))', () => {
    expect(pt2Kennwerte(1, 0.5).tg).toBeCloseTo(2, 6)
    const w = wtvAlpha(1, 12)!
    const k = pt2Kennwerte(w.t1, w.t2)
    expect(k.tu).toBeCloseTo(1, 6)
    expect(k.tg).toBeCloseTo(12, 6)
  })

  for (const tb of [4, 10, 15, 40]) {
    it(`trifft Te = 1 s und Tb = ${tb} s`, () => {
      const bl = [b({ art: 'PTeTb', k: 2, te: 1, tb })]
      expect(wert(bl, 'tu')).toBeCloseTo(1, 1)
      expect(wert(bl, 'tg') / tb).toBeCloseTo(1, 1)
      expect(wert(bl, 'kps')).toBeCloseTo(2, 2)
    })
  }

  it('Hendriks 2_P-Tn-Tt.bsy: Totzeit 1 s + P-TeTb (KP 2, Te 1 s, Tb 10 s) ergibt Tu = 2 s, Tg = 10 s', () => {
    const bl = bloeckeAus(VORLAGEN.PTnTt)
    expect(wert(bl, 'tu')).toBeCloseTo(2, 1)
    expect(wert(bl, 'tg')).toBeCloseTo(10, 0)
    expect(wert(bl, 'kps')).toBeCloseTo(2, 2)
  })
})

describe('Approximation (FS Kapitel 1)', () => {
  const ap = (bl: Block[], v: string) => approximiere(simuliere({ generator: g(), bloecke: bl, regler: null }), bl).find((a) => a.verfahren === v)!
  const w = (a: ReturnType<typeof ap>, id: string) => a.werte.find((k) => k.id === id)!.wert

  it('Wendetangente → P-T2 findet T1 und T2 eines echten P-T2 wieder', () => {
    const a = ap([b({ art: 'PT2', k: 1, t1: 4, t2: 1 })], 'wtv')
    expect(a.anwendbar).toBe(true)
    expect(w(a, 't1')).toBeCloseTo(4, 0)
    expect(w(a, 't2')).toBeCloseTo(1, 0)
  })

  it('n gleiche Zeitkonstanten erkennt n = 4, T = 1,5 s', () => {
    const a = ap([b({ art: 'PTn', k: 1, t: 1.5, n: 4 })], 'nT')
    expect(w(a, 'n')).toBe(4)
    expect(w(a, 'T')).toBeCloseTo(1.5, 1)
  })

  it('P-T3 findet beta = 2 bei (1 + s)(1 + 2s)²', () => {
    const a = ap([b({ art: 'PT1', k: 1, t: 1 }), b({ art: 'PTn', k: 1, t: 2, n: 2 })], 'pt3')
    expect(w(a, 'beta')).toBeCloseTo(2, 0)
    expect(w(a, 't1')).toBeCloseTo(1, 0)
  })

  it('Ormanns liefert T1 + T2 nahe an der Summe des echten P-T2', () => {
    const a = ap([b({ art: 'PT2', k: 1, t1: 3, t2: 1 })], 'ormanns')
    expect(a.anwendbar).toBe(true)
    expect(w(a, 't1') + w(a, 't2')).toBeCloseTo(4, 0)
  })

  it('Zeitprozentkennwerte erkennen n = 3, T = 2 s', () => {
    const a = ap([b({ art: 'PTn', k: 1, t: 2, n: 3 })], 'zeitprozent')
    expect(w(a, 'n')).toBe(3)
    expect(w(a, 'T')).toBeCloseTo(2, 1)
  })

  it('Strejc trifft ein echtes P-T1-Tt exakt', () => {
    const a = ap([b({ art: 'PT1', k: 1, t: 3 }), b({ art: 'Tt', tt: 1.5 })], 'strejc')
    expect(w(a, 't1')).toBeCloseTo(3, 1)
    expect(w(a, 'tt')).toBeCloseTo(1.5, 1)
  })
})

describe('Regelgliedauslegung (FS Kapitel 3)', () => {
  const pt3 = [b({ art: 'PTn', k: 2, t: 1, n: 3 })]
  const d = streckendaten(pt3, g())
  const ok = (e: ReturnType<typeof auslegen>) => { if ('fehler' in e) throw new Error(e.fehler); return e }

  it('Oppelt mit Ausgleich PID: 1,2 · Tg/(KPS · Tu), TN = 2 · Tu, TV = 0,42 · Tu', () => {
    const e = ok(auslegen('oppelt', 'PID', {}, d))
    expect(e.kp).toBeCloseTo((1.2 * d.tg) / (d.kps * d.tu), 6)
    expect(e.tn).toBeCloseTo(2 * d.tu, 6)
    expect(e.tv).toBeCloseTo(0.42 * d.tu, 6)
  })

  it('CHR mit Überschwingen, Störung, PID: TN = 2,3 · Tu (Seite 18)', () => {
    expect(ok(auslegen('chr', 'PID', { ueber: 'mit', verhalten: 'stoerung' }, d)).tn).toBeCloseTo(2.3 * d.tu, 6)
  })

  it('CHR ohne Ausgleich, Führung: TN = unendlich, also ohne I-Anteil', () => {
    const it1 = [b({ art: 'PT1', k: 1, t: 2 }), b({ art: 'I', ti: 4 })]
    const di = streckendaten(it1, g())
    expect(di.ausgleich).toBe(false)
    const e = ok(auslegen('chr', 'PI', { ueber: 'ohne', verhalten: 'fuehrung' }, di))
    expect(e.tn).toBe(Infinity)
    expect(e.kp).toBeCloseTo(0.35 / (di.kis * di.tu), 6)
  })

  it('Kuhn normal PI: KPR = 0,5/KPS, TN = 0,5 · TΣ mit TΣ = 3 · T', () => {
    const e = ok(auslegen('kuhn', 'PI', { art: 'normal' }, d))
    expect(d.tsum).toBeCloseTo(3, 6)
    expect(e.kp).toBeCloseTo(0.25, 6)
    expect(e.tn).toBeCloseTo(1.5, 6)
  })

  it('Preuß PID bei n = 3, T = 1 s, KPS = 2', () => {
    const e = ok(auslegen('preuss', 'PID', {}, d))
    expect(e.kp).toBeCloseTo((1 / (16 * d.kps)) * (37 / 1), 6)
    expect(e.tn).toBeCloseTo(37 / 15, 6)
    expect(e.tv).toBeCloseTo(24 / 37, 6)
  })

  it('Kompensation PI am P-T2: TN = T1, KPR = TN/(4 · KPS · D² · T2)', () => {
    const dd = streckendaten([b({ art: 'PT2', k: 2, t1: 4, t2: 1 })], g())
    const e = ok(auslegen('kompensation', 'PI', {}, dd, { dVorgabe: 1 / Math.SQRT2 }))
    expect(e.tn).toBeCloseTo(4, 6)
    expect(e.kp).toBeCloseTo(4 / (4 * dd.kps * 0.5 * 1), 3)
  })

  it('Kessler: KPR = TIS/(2 · T1), TN = 4 · T1', () => {
    const di = streckendaten([b({ art: 'PT1', k: 1, t: 2 }), b({ art: 'I', ti: 4 })], g())
    const e = ok(auslegen('kessler', 'PI', {}, di))
    expect(e.kp).toBeCloseTo(di.tis / (2 * di.t1), 6)
    expect(e.tn).toBeCloseTo(4 * di.t1, 6)
  })

  it('Schwingversuch an drei gleichen P-T1: KPRkrit = 8, Tkrit = 2π/√3', () => {
    const s = schwingversuch([b({ art: 'PTn', k: 1, t: 1, n: 3 })])!
    expect(s.kkrit).toBeCloseTo(8, 0)
    expect(s.tkrit).toBeCloseTo((2 * Math.PI) / Math.sqrt(3), 1)
  })
})

describe('Aufgaben', () => {
  let s = 7
  const zufall = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }

  it('Erkennen: alle abgefragten Felder sind auswertbar und mit dem eigenen Wert richtig', () => {
    for (const v of Object.keys(FELDER_JE_TYP)) for (let i = 0; i < 4; i++) {
      const a = neueAufgabe(v, zufall)
      const aw = auswerten(simuliere({ generator: a.generator, bloecke: a.bloecke, regler: null }), a.bloecke)
      for (const id of FELDER_JE_TYP[v]) {
        const k = aw.werte.find((x) => x.id === id)
        expect(k, `${v} ${id}`).toBeDefined()
        expect(stimmt(k!, String(k!.wert).replace('.', ','))).toBe(true)
      }
    }
  })

  it('Approximieren: das gestellte Verfahren ist anwendbar', () => {
    for (const v of ['wtv', 'nT', 'pt3', 'ormanns', 'zeitprozent', 'strejc'] as const) for (let i = 0; i < 3; i++) {
      const a = neueApproxAufgabe(v, zufall)
      const ap = approximiere(simuliere({ generator: a.generator, bloecke: a.bloecke, regler: null }), a.bloecke).find((x) => x.verfahren === v)!
      expect(ap.anwendbar, `${v}`).toBe(true)
    }
  })

  it('Auslegen: jede gestellte Aufgabe hat eine Lösung', () => {
    for (let i = 0; i < 30; i++) {
      const a = neueAuslegeAufgabe(zufall)
      const e = auslegen(a.regel!.regel, a.regel!.typ, a.regel!.varianten, streckendaten(a.bloecke, a.generator))
      expect('fehler' in e ? e.fehler : '', `${a.regel!.regel} ${a.regel!.typ}`).toBe('')
    }
  })

  it('P-Tn und P-Tn-Tt verwechselt gibt halbe Punkte', () => {
    expect(typPunkte('PTn', 'PTnTt')).toBe(0.5)
    expect(typPunkte('PT1', 'PTn')).toBe(0)
  })
})
