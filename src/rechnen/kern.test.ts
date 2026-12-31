import { WEITERE_VORLAGEN, bloeckeAus } from './modell'
import { PRAXIS } from './groessen'
import { auswertenStoerung } from './auswertung'
import { steuerGenerator } from './modell'
import { describe, expect, it } from 'vitest'
import type { Block, Generator, Regler } from './modell'
import { neueId } from './modell'
import { simuliere, wertBei } from './simulation'
import { auswerten, auswertenKreis, ausGerade, methodeFuer, N_TABELLE } from './auswertung'
import { auslegen, reglertyp, streckendaten } from './einstellregel'
import { neueAufgabe, stimmt, leseZahl } from './aufgabe'

const g = (amp = 1, offset = 0, td = 2): Generator => ({ amp, offset, td })
const b = (x: Omit<Block, 'id'>): Block => ({ id: neueId(), ...x })
const pi = (kp: number, tn: number): Regler => ({ kp, tn, tv: 0, tvz: 0.1, pAn: true, iAn: true, dAn: false })

describe('Simulation der offenen Strecke', () => {
  it('P-T1 erreicht nach einer Zeitkonstante 63,2 % des Endwerts', () => {
    const sim = simuliere({ generator: g(), bloecke: [b({ art: 'PT1', k: 2, t: 3 })], regler: null, dauer: 40 })
    expect(wertBei(sim, sim.aus, 2 + 3)).toBeCloseTo(2 * (1 - Math.exp(-1)), 3)
    expect(sim.aus[sim.aus.length - 1]).toBeCloseTo(2, 3)
  })

  it('Totzeit verschiebt exakt um Tt', () => {
    const sim = simuliere({ generator: g(), bloecke: [b({ art: 'Tt', tt: 1.5 })], regler: null, dauer: 10 })
    expect(wertBei(sim, sim.aus, 3.45)).toBe(0)
    expect(wertBei(sim, sim.aus, 3.6)).toBe(1)
  })

  it('Offset: Strecke startet im Beharrungszustand, Ks bleibt K', () => {
    const sim = simuliere({ generator: g(1.5, 0.25, 2), bloecke: [b({ art: 'PT1', k: 2, t: 1 })], regler: null, dauer: 20 })
    expect(sim.aus[0]).toBeCloseTo(0.5, 6)
    const aw = auswerten(sim, [b({ art: 'PT1', k: 2, t: 1 })])
    expect(aw.werte.find((w) => w.id === 'kps')!.wert).toBeCloseTo(2, 2)
  })

  it('I-Glied steigt mit Amplitude / Ti', () => {
    const sim = simuliere({ generator: g(2), bloecke: [b({ art: 'I', ti: 4 })], regler: null, dauer: 10 })
    expect(wertBei(sim, sim.aus, 6) - wertBei(sim, sim.aus, 4)).toBeCloseTo(1, 3)
  })
})

describe('Auswertung je Streckentyp', () => {
  it('waehlt das Verfahren nach dem Aufbau', () => {
    expect(methodeFuer([b({ art: 'P', k: 1 })])).toBe('P')
    expect(methodeFuer([b({ art: 'PT1', k: 1, t: 1 }), b({ art: 'Tt', tt: 1 })])).toBe('PT1')
    expect(methodeFuer([b({ art: 'PTn', k: 1, t: 1, n: 3 })])).toBe('PTn')
    expect(methodeFuer([b({ art: 'PT2s', k: 1, t: 1, d: 0.3 })])).toBe('PT2s')
    expect(methodeFuer([b({ art: 'PT2s', k: 1, t: 1, d: 1.2 })])).toBe('PTn')
    expect(methodeFuer([b({ art: 'I', ti: 1 }), b({ art: 'PT1', k: 1, t: 1 })])).toBe('IT')
  })

  it('P-T1: T am 63-%-Punkt', () => {
    const bl = [b({ art: 'PT1', k: 1.5, t: 4 })]
    const aw = auswerten(simuliere({ generator: g(), bloecke: bl, regler: null }), bl)
    expect(aw.werte.find((w) => w.id === 't1')!.wert).toBeCloseTo(4, 1)
  })

  it('P-Tn mit n = 3: Tu/Tg wie bei Strejc, n und T werden erkannt', () => {
    const bl = [b({ art: 'PTn', k: 1, t: 2, n: 3 })]
    const aw = auswerten(simuliere({ generator: g(), bloecke: bl, regler: null }), bl)
    const q = aw.werte.find((w) => w.id === 'q')!.wert
    expect(q).toBeGreaterThan(N_TABELLE[1].tuTg * 0.95)
    expect(q).toBeLessThan(N_TABELLE[1].tuTg * 1.05)
    // Tg = 3,695 * T
    expect(aw.werte.find((w) => w.id === 'tg')!.wert).toBeCloseTo(3.695 * 2, 0)
  })

  it('P-Tn-Tt: Totzeit steckt in Tu', () => {
    const ohne = [b({ art: 'PTn', k: 1, t: 2, n: 3 })]
    const mit = [...ohne, b({ art: 'Tt', tt: 1.5 })]
    const tuOhne = auswerten(simuliere({ generator: g(), bloecke: ohne, regler: null, dauer: 40 }), ohne).werte.find((w) => w.id === 'tu')!.wert
    const tuMit = auswerten(simuliere({ generator: g(), bloecke: mit, regler: null, dauer: 40 }), mit).werte.find((w) => w.id === 'tu')!.wert
    expect(tuMit - tuOhne).toBeCloseTo(1.5, 1)
  })

  it('P-T2s: aus ü = 0,525 folgt D = 0,20 wie auf der Folie, omega0 = 1/T', () => {
    const bl = [b({ art: 'PT2s', k: 1.5, t: 0.5, d: 0.2 })]
    const aw = auswerten(simuliere({ generator: g(1.2, 0.2, 2), bloecke: bl, regler: null }), bl)
    const wert = (id: string) => aw.werte.find((w) => w.id === id)!.wert
    expect(wert('ue')).toBeCloseTo(0.527, 2)
    expect(wert('d')).toBeCloseTo(0.2, 2)
    expect(wert('w0')).toBeCloseTo(2, 1)
    expect(wert('kps')).toBeCloseTo(1.5, 2)
  })

  it('I-T1: Ki aus der Steigung, T1 aus dem Versatz der Asymptote', () => {
    const bl = [b({ art: 'I', ti: 2 }), b({ art: 'PT1', k: 1, t: 3 })]
    const aw = auswerten(simuliere({ generator: g(), bloecke: bl, regler: null, dauer: 40 }), bl)
    expect(aw.werte.find((w) => w.id === 'kis')!.wert).toBeCloseTo(0.5, 2)
    expect(aw.werte.find((w) => w.id === 't1')!.wert).toBeCloseTo(3, 1)
  })

  it('eigene Gerade durch die echte Tangente ergibt die echten Tu und Tg', () => {
    const bl = [b({ art: 'PTn', k: 1, t: 2, n: 3 })]
    const aw = auswerten(simuliere({ generator: g(), bloecke: bl, regler: null }), bl)
    const tang = aw.konstruktion.find((k) => k.art === 'gerade')!
    if (tang.art !== 'gerade') throw new Error()
    const r = ausGerade('PTn', aw, { t: tang.t1, x: tang.x1 }, { t: tang.t2, x: tang.x2 })
    expect(r.tu).toBeCloseTo(aw.werte.find((w) => w.id === 'tu')!.wert, 6)
    expect(r.tg).toBeCloseTo(aw.werte.find((w) => w.id === 'tg')!.wert, 6)
  })
})

describe('Geschlossener Kreis', () => {
  const pt1 = [b({ art: 'PT1', k: 1, t: 1 })]

  it('P-Regler laesst eine bleibende Abweichung von 1/(1 + Kp*Ks)', () => {
    const r: Regler = { ...pi(1, 1), iAn: false }
    const sim = simuliere({ generator: g(), bloecke: pt1, regler: r, dauer: 20 })
    expect(sim.aus[sim.aus.length - 1]).toBeCloseTo(0.5, 3)
    expect(auswertenKreis(sim).bleibend).toBeCloseTo(0.5, 3)
  })

  it('PI-Regler regelt die Abweichung aus', () => {
    const sim = simuliere({ generator: g(), bloecke: pt1, regler: pi(1, 1), dauer: 30 })
    expect(auswertenKreis(sim).bleibend).toBeCloseTo(0, 3)
  })

  it('drei gleiche P-T1: stabil unter Kkrit = 8, instabil darueber', () => {
    const drei = [b({ art: 'PTn', k: 1, t: 1, n: 3 })]
    const p = (kp: number): Regler => ({ ...pi(kp, 1), iAn: false })
    expect(auswertenKreis(simuliere({ generator: g(), bloecke: drei, regler: p(6), dauer: 60 })).instabil).toBe(false)
    expect(auswertenKreis(simuliere({ generator: g(), bloecke: drei, regler: p(10), dauer: 60 })).instabil).toBe(true)
  })

  it('mit Offset steht der Kreis vor dem Sprung ruhig auf dem Sollwert', () => {
    const sim = simuliere({ generator: g(1, 0.5, 2), bloecke: pt1, regler: pi(1, 1), dauer: 30 })
    expect(sim.aus[0]).toBeCloseTo(0.5, 3)
    expect(wertBei(sim, sim.aus, 1.9)).toBeCloseTo(0.5, 3)
  })
})

describe('Einstellregeln und Aufgabe', () => {
  it('CHR ohne Überschwingen, Führung, PI wie in der Formelsammlung: 0,34 · Tg/(KPS · Tu), TN = 1,2 · Tg', () => {
    const bl = [b({ art: 'PTn', k: 2, t: 1, n: 3 })]
    const d = streckendaten(bl, g())
    const e = auslegen('chr', 'PI', { ueber: 'ohne', verhalten: 'fuehrung' }, d)
    if ('fehler' in e) throw new Error(e.fehler)
    expect(e.kp).toBeCloseTo((0.34 * d.tg) / (d.kps * d.tu), 6)
    expect(e.tn).toBeCloseTo(1.2 * d.tg, 6)
  })

  it('Reglertyp folgt den eingeschalteten Anteilen', () => {
    expect(reglertyp(pi(1, 1))).toBe('PI')
    expect(reglertyp({ ...pi(1, 1), dAn: true })).toBe('PID')
    expect(reglertyp({ ...pi(1, 1), pAn: false })).toBe(null)
    expect(reglertyp({ ...pi(1, 1), iAn: false, dAn: true })).toBe('PD')
  })

  it('Aufgaben sind fuer alle Typen auswertbar und pruefbar', () => {
    let s = 1
    const zufall = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    for (const v of ['P', 'PT1', 'PTn', 'PTnTt', 'PT2s', 'IT1']) {
      for (let i = 0; i < 5; i++) {
        const a = neueAufgabe(v, zufall)
        const aw = auswerten(simuliere({ generator: a.generator, bloecke: a.bloecke, regler: null }), a.bloecke)
        for (const k of aw.werte.filter((w) => w.abfrage)) {
          expect(Number.isFinite(k.wert), `${v} ${k.id}`).toBe(true)
          expect(stimmt(k, String(k.wert).replace('.', ','))).toBe(true)
        }
      }
    }
  })

  it('liest Komma und Punkt', () => {
    expect(leseZahl('2,5')).toBe(2.5)
    expect(leseZahl(' 2.5 ')).toBe(2.5)
    expect(leseZahl('')).toBeNaN()
  })
})

describe('Sonderfaelle der Auswertung', () => {
  it('I-T1 mit Offset: Steigung vor dem Sprung zaehlt nicht in Ki', () => {
    const bl = [b({ art: 'I', ti: 2 }), b({ art: 'PT1', k: 1, t: 1 })]
    const aw = auswerten(simuliere({ generator: g(1.5, 0.5, 2), bloecke: bl, regler: null, dauer: 30 }), bl)
    // td = 2 s: der Anlauf vor dem Sprung ist noch nicht ganz vorbei, deshalb nur grob
    expect(Math.abs(aw.werte.find((w) => w.id === 'kis')!.wert - 0.5)).toBeLessThan(0.05)
    const lang = auswerten(simuliere({ generator: g(1.5, 0.5, 10), bloecke: bl, regler: null, dauer: 40 }), bl)
    expect(lang.werte.find((w) => w.id === 'kis')!.wert).toBeCloseTo(0.5, 2)
    expect(lang.werte.find((w) => w.id === 't1')!.wert).toBeCloseTo(1, 1)
  })

  it('P-T2s ohne Ueberschwingen faellt auf die Wendetangente zurueck', () => {
    const bl = [b({ art: 'PTn', k: 1, t: 3, n: 3 }), b({ art: 'PT2s', k: 1, t: 0.3, d: 0.6 })]
    expect(auswerten(simuliere({ generator: g(), bloecke: bl, regler: null }), bl).methode).toBe('PTn')
  })
})

describe('Steuerung ohne Rueckfuehrung', () => {
  it('erreicht bei einer P-Strecke den Sollwert mit y = w / KS', () => {
    const bloecke = [{ id: 'a', art: 'PT1' as const, k: 4, t: 1 }]
    const generator = steuerGenerator(bloecke, { amp: 2, offset: 0, td: 0 })
    expect(generator.amp).toBeCloseTo(0.5)
    expect(simuliere({ generator, bloecke, regler: null, dauer: 10 }).endwert).toBeCloseTo(2, 3)
  })
  it('laesst I-Glieder aus KS heraus', () => {
    const bloecke = [{ id: 'a', art: 'PT1' as const, k: 2, t: 1 }, { id: 'b', art: 'I' as const, ti: 5 }]
    expect(steuerGenerator(bloecke, { amp: 1, offset: 0, td: 0 }).amp).toBeCloseTo(0.5)
  })
})

describe('Stoergroesse z', () => {
  const bloecke = [{ id: 'a', art: 'PT1' as const, k: 2, t: 1 }]
  const generator = { amp: 1, offset: 0, td: 0 }
  const stoerung = { hoehe: 0.5, zeit: 15 }
  const regler = { kp: 2, tn: 1, tv: 0, tvz: 0.1, pAn: true, iAn: true, dAn: false }
  const lauf = (r: typeof regler | null, mitZ: boolean) => simuliere({ generator, bloecke, regler: r, dauer: 30, stoerung: mitZ ? stoerung : undefined })

  it('bleibt in der Steuerung als KS * z stehen', () => {
    const s = auswertenStoerung(lauf(null, true), lauf(null, false), 15)
    expect(s.bleibend).toBeCloseTo(1, 3)
  })
  it('wird vom PI-Regler ausgeregelt', () => {
    const s = auswertenStoerung(lauf(regler, true), lauf(regler, false), 15)
    expect(s.bleibend).toBeCloseTo(0, 3)
    expect(s.abweichung).toBeGreaterThan(0)
    expect(s.ausregelzeit).not.toBeNull()
  })
  it('hinterlaesst beim P-Regler z * KS / (1 + KPR * KS)', () => {
    const p = { ...regler, iAn: false }
    expect(auswertenStoerung(lauf(p, true), lauf(p, false), 15).bleibend).toBeCloseTo(0.2, 3)
  })
  it('aendert vor dem Stoersprung nichts', () => {
    const mit = lauf(regler, true), ohne = lauf(regler, false)
    const i = mit.t.findIndex((t) => t >= 14.9)
    expect(mit.aus[i]).toBe(ohne.aus[i])
  })
})

describe('Praxisbeispiele', () => {
  for (const [id, p] of Object.entries(PRAXIS)) {
    it(`${id}: Kreis ist stabil, erreicht den Sollwert und uebersteuert das Stellglied nicht`, () => {
      const bloecke = p.bloecke.map((b, i) => ({ ...b, id: 'p' + i }))
      const sim = simuliere({ generator: { amp: p.sollwert, offset: 0, td: 0 }, bloecke, regler: p.regler, dauer: p.dauer })
      const k = auswertenKreis(sim)
      expect(k.instabil).toBe(false)
      expect(sim.endwert).toBeCloseTo(p.sollwert, 1)
      expect(k.ueberschwingen).toBeLessThan(25)
      expect(k.ausregelzeit).toBeLessThan(0.8 * p.dauer)
      expect(Math.max(...sim.stell!)).toBeLessThanOrEqual(200)
    })
  }
})

describe('Weitere Vorlagen', () => {
  it('reine I-Strecke: keine Einstellregel mit riesigem KPR, sondern ein Hinweis', () => {
    const v = WEITERE_VORLAGEN.I
    const d = streckendaten(bloeckeAus(v), v.generator)
    expect(d.tu).toBe(0)
    expect(auslegen('chr', 'PI', { ueber: 'ohne', verhalten: 'fuehrung' }, d)).toHaveProperty('fehler')
  })
  const messen = (id: string) => {
    const v = WEITERE_VORLAGEN[id]
    const bloecke = bloeckeAus(v)
    const aw = auswerten(simuliere({ generator: v.generator, bloecke, regler: null }), bloecke)
    return { methode: aw.methode, w: (k: string) => aw.werte.find((x) => x.id === k)!.wert }
  }
  it('I: KIS = 1 / TI, keine Verzugszeit', () => {
    const m = messen('I')
    expect(m.methode).toBe('IT')
    expect(m.w('kis')).toBeCloseTo(0.2, 2)
    expect(m.w('t1')).toBeCloseTo(0, 1)
  })
  it('I-Tt: die Totzeit erscheint als Verzugszeit', () => {
    const m = messen('ITt')
    expect(m.w('kis')).toBeCloseTo(0.2, 2)
    expect(m.w('t1')).toBeCloseTo(2, 1)
  })
  it('P-T1-Tt: KPS, T1 und Tt getrennt', () => {
    const m = messen('PT1Tt')
    expect(m.methode).toBe('PT1')
    expect(m.w('kps')).toBeCloseTo(2, 2)
    expect(m.w('t1')).toBeCloseTo(5, 1)
    expect(m.w('tt')).toBeCloseTo(2, 2)
  })
  it('P-T2 aperiodisch: Wendetangente', () => {
    const m = messen('PT2')
    expect(m.methode).toBe('PTn')
    expect(m.w('kps')).toBeCloseTo(2, 2)
    expect(m.w('tu')).toBeGreaterThan(0.5)
    expect(m.w('tg')).toBeGreaterThan(m.w('tu'))
  })
})
