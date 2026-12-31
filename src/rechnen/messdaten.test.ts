import { describe, expect, it } from 'vitest'
import { auswerten } from './auswertung'
import { bloeckeFuer, leseReihe, messSimulation, sprungAus, vorschlag } from './messdaten'
import type { Reihe } from './messdaten'
import { simuliere } from './simulation'
import type { Block } from './modell'

const reihe = (text: string) => leseReihe(text) as Reihe

describe('Messdaten einlesen', () => {
  const zeilen = (f: (i: number) => string) => Array.from({ length: 12 }, (_, i) => f(i)).join('\r\n')
  it('liest .SIM in E-Schreibweise', () => {
    const r = reihe(zeilen((i) => ` ${(i / 100).toExponential(14)}    2.50000000000000E+0000`))
    expect(r.t[11]).toBeCloseTo(0.11)
    expect(r.v[0]).toBe(2.5)
  })
  it('liest deutsche CSV mit Ueberschrift und CSV mit Komma', () => {
    expect(reihe('Zeit;Wert\n' + zeilen((i) => `${i},5;1,25`)).v[3]).toBe(1.25)
    expect(reihe(zeilen((i) => `${i}.5,1.25`)).t[3]).toBe(3.5)
  })
  it('meldet Unbrauchbares', () => {
    expect(leseReihe('hallo\nwelt')).toHaveProperty('fehler')
  })
})

describe('Messung auswerten', () => {
  const messen = (block: Block, td = 1) => {
    const s = simuliere({ generator: { amp: 2, offset: 0.5, td }, bloecke: [block], regler: null, dauer: 40 })
    const x = { t: s.t, v: s.aus }, y = { t: s.t, v: s.ein }
    const sim = messSimulation(x, y, sprungAus(y), false)
    const art = vorschlag(sim)
    const aw = auswerten(sim, bloeckeFuer(art, sim))
    return { sim, art, w: (k: string) => aw.werte.find((z) => z.id === k)!.wert }
  }
  it('erkennt den Sprung aus der y-Datei', () => {
    const { sim } = messen({ id: 'a', art: 'PT1', k: 3, t: 4 })
    expect(sim.generator.amp).toBeCloseTo(2)
    expect(sim.generator.offset).toBeCloseTo(0.5)
    expect(sim.generator.td).toBeCloseTo(1, 1)
  })
  it('P-T1: KPS und T1', () => {
    const m = messen({ id: 'a', art: 'PT1', k: 3, t: 4 })
    expect(m.art).toBe('PT1')
    expect(m.w('kps')).toBeCloseTo(3, 1)
    expect(m.w('t1')).toBeCloseTo(4, 1)
  })
  it('schwingend und integrierend werden erkannt', () => {
    expect(messen({ id: 'a', art: 'PT2s', k: 1, t: 1, d: 0.3 }).art).toBe('PT2s')
    const i = messen({ id: 'a', art: 'I', ti: 5 })
    expect(i.art).toBe('IT')
    expect(i.w('kis')).toBeCloseTo(0.2, 2)
  })
  it('traege Strecke: Wendetangente', () => {
    expect(messen({ id: 'a', art: 'PTn', k: 2, t: 2, n: 3 }).art).toBe('PTn')
  })
})
