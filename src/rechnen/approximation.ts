// Streckenapproximation nach Formelsammlung Kapitel 1. Jedes Verfahren
// liefert seine Kennwerte, den Rechenweg und eine Ersatzstrecke, deren
// Sprungantwort sich mit der Originalkurve vergleichen laesst.

import type { Block } from './modell'
import { neueId } from './modell'
import type { Kennwert } from './auswertung'
import { auswerten, prozentZeit, z } from './auswertung'
import type { Simulation } from './simulation'
import { simuliere } from './simulation'
import { pt2Kennwerte, wtvAlpha } from './ersatz'
import { N_TABELLE_TU_T, ZEITPROZENT } from './tabellen'

export type Verfahren = 'wtv' | 'nT' | 'pt3' | 'ormanns' | 'zeitprozent' | 'strejc'

export const VERFAHREN: { id: Verfahren; name: string; kurz: string }[] = [
  { id: 'wtv', name: 'Wendetangente → P-T2 (T1 ≠ T2)', kurz: 'P-T2 (WTV)' },
  { id: 'nT', name: 'n gleiche Zeitkonstanten', kurz: 'n · T' },
  { id: 'pt3', name: 'P-T3 mit β · T1 = T2 = T3', kurz: 'P-T3' },
  { id: 'ormanns', name: 'Ormanns (t30 %, t70 %)', kurz: 'Ormanns' },
  { id: 'zeitprozent', name: 'Zeitprozentkennwerte (t10, t50, t90)', kurz: 'Zeitprozent' },
  { id: 'strejc', name: 'Strejc → P-T1-Tt (t20, t80)', kurz: 'Strejc' },
]

export interface Approximation {
  verfahren: Verfahren
  name: string
  anwendbar: boolean
  /** warum (nicht) anwendbar, im Wortlaut der Formelsammlung */
  bedingung: string
  werte: Kennwert[]
  rechenweg: string[]
  /** Ersatzstrecke zum Ueberlagern, leer wenn nicht anwendbar */
  ersatz: Block[]
}

const kw = (id: string, bez: string, lang: string, wert: number, einheit: string, stellen: number, toleranz: number, abfrage = true): Kennwert =>
  ({ id, bez, lang, wert, einheit, stellen, toleranz, abfrage })
const tol = (v: number, min = 0.1) => Math.max(min, 0.1 * Math.abs(v))

// ---------- P-T3: Kennlinie Tg/Tu und Tg/T1 ueber beta, einmal ausgerechnet ----------
let pt3Gitter: { beta: number; r: number; tgT1: number }[] | null = null
function pt3Kennlinie() {
  if (pt3Gitter) return pt3Gitter
  pt3Gitter = []
  for (let i = 0; i <= 80; i++) {
    const beta = 10 ** (-1.6 + (3.2 * i) / 80) // 0,025 ... 40
    if (Math.abs(beta - 1) < 1e-3) continue
    const bl: Block[] = [{ id: 'a', art: 'PT1', k: 1, t: 1 }, { id: 'b', art: 'PTn', k: 1, t: beta, n: 2 }]
    const sim = simuliere({ generator: { amp: 1, offset: 0, td: 0 }, bloecke: bl, regler: null })
    const aw = auswerten(sim, bl)
    const w = (id: string) => aw.werte.find((k) => k.id === id)!.wert
    pt3Gitter.push({ beta, r: w('tg') / w('tu'), tgT1: w('tg') })
  }
  return pt3Gitter
}
/** beta zu Tg/Tu im Zweig beta < 1 oder beta > 1 (linear zwischen den Gitterpunkten). */
export function pt3Beta(r: number, gross: boolean): { beta: number; tgT1: number } | null {
  const g = pt3Kennlinie().filter((p) => (gross ? p.beta > 1 : p.beta < 1))
  for (let i = 1; i < g.length; i++) {
    const a = g[i - 1], b = g[i]
    if ((a.r - r) * (b.r - r) <= 0 && a.r !== b.r) {
      const f = (r - a.r) / (b.r - a.r)
      const lb = Math.log(a.beta) + f * (Math.log(b.beta) - Math.log(a.beta))
      return { beta: Math.exp(lb), tgT1: a.tgT1 + f * (b.tgT1 - a.tgT1) }
    }
  }
  return null
}

/** Alle sechs Verfahren fuer eine Strecke mit Ausgleich (Wendetangente muss gelungen sein). */
export function approximiere(sim: Simulation, bloecke: Block[]): Approximation[] {
  const aw = auswerten(sim, bloecke)
  const w = (id: string) => aw.werte.find((k) => k.id === id)?.wert ?? NaN
  const kps = w('kps'), tu = w('tu'), tg = w('tg')
  const r = tg / tu
  const b = (x: Omit<Block, 'id'>): Block => ({ id: neueId(), ...x })
  const erg: Approximation[] = []
  const kpsWeg = `KPS = ${z(kps)}, Tu = ${z(tu)} s, Tg = ${z(tg)} s, Tg/Tu = ${z(r, 3)}`

  // 1.1.1 Wendetangente -> P-T2 mit T1 != T2
  {
    const anwendbar = r > 9.6489 && r < 20.088
    const a = anwendbar ? wtvAlpha(tu, tg) : null
    erg.push({
      verfahren: 'wtv', name: VERFAHREN[0].name, anwendbar,
      bedingung: '9,6489 < Tg/Tu < 20,088',
      werte: a ? [
        kw('r', 'Tg/Tu', 'Verhältnis', r, '', 3, tol(r)),
        kw('alpha', 'α', 'T2 / T1', a.alpha, '', 3, Math.max(0.03, 0.1 * a.alpha)),
        kw('t1', 'T1', 'größere Zeitkonstante', a.t1, 's', 2, tol(a.t1)),
        kw('t2', 'T2', 'kleinere Zeitkonstante', a.t2, 's', 2, tol(a.t2)),
      ] : [kw('r', 'Tg/Tu', 'Verhältnis', r, '', 3, tol(r))],
      rechenweg: a ? [
        kpsWeg,
        `α aus Tu/Tg = ${z(1 / r, 4)} (Diagramm oder Iteration): α = ${z(a.alpha, 3)}`,
        `f(α) = α^(α/(α−1)) = ${z(tg / a.t1, 3)}  →  T1 = Tg / f(α) = ${z(a.t1)} s`,
        `T2 = α · T1 = ${z(a.t2)} s`,
      ] : [kpsWeg, r >= 20.088 ? 'Tg/Tu ≥ 20,088: Verfahren nicht einsetzbar' : 'Tg/Tu ≤ 9,6489: T1 ≠ T2 nicht möglich, n · T oder P-T3 verwenden'],
      ersatz: a ? [b({ art: 'PT2', k: kps, t1: a.t1, t2: a.t2 })] : [],
    })
  }

  // 1.1.2 n gleiche Zeitkonstanten
  {
    const anwendbar = r < 9.6489 * 1.02
    let zeile = N_TABELLE_TU_T[0]
    for (const zl of N_TABELLE_TU_T) if (Math.abs(zl.tuTg - tu / tg) < Math.abs(zeile.tuTg - tu / tg)) zeile = zl
    const T = tg / zeile.tgT
    erg.push({
      verfahren: 'nT', name: VERFAHREN[1].name, anwendbar,
      bedingung: 'Tg/Tu < 9,6489',
      werte: [
        kw('q', 'Tu/Tg', 'Verhältnis', tu / tg, '', 3, Math.max(0.01, 0.1 * tu / tg)),
        kw('n', 'n', 'Ordnung', zeile.n, '', 0, 0.5),
        kw('T', 'T', 'Zeitkonstante', T, 's', 2, tol(T)),
      ],
      rechenweg: [
        kpsWeg,
        `Tu/Tg = ${z(tu / tg, 4)}  →  Tabelle: n = ${zeile.n} (Tu/Tg = ${z(zeile.tuTg, 4)})`,
        `Tg/T = ${z(zeile.tgT, 4)}  →  T = Tg / ${z(zeile.tgT, 4)} = ${z(T)} s`,
      ],
      ersatz: anwendbar ? [b({ art: 'PTn', k: kps, t: T, n: zeile.n })] : [],
    })
  }

  // 1.1.3 P-T3 mit beta
  {
    const anwendbar = r > 4.5868 && r < 9.6489 * 1.5
    const gross = anwendbar ? pt3Beta(r, true) : null
    const klein = anwendbar ? pt3Beta(r, false) : null
    const wahl = gross ?? klein
    const t1 = wahl ? tg / wahl.tgT1 : NaN
    erg.push({
      verfahren: 'pt3', name: VERFAHREN[2].name, anwendbar: !!wahl,
      bedingung: 'Tg/Tu > 4,5868, zwei Zeitkonstanten gleich',
      werte: wahl ? [
        kw('beta', 'β', gross ? 'Fall A.1 (β > 1)' : 'Fall A.2 (β < 1)', wahl.beta, '', 2, Math.max(0.05, 0.1 * wahl.beta)),
        kw('t1', 'T1', 'Zeitkonstante', t1, 's', 2, tol(t1)),
        kw('t23', 'T2 = T3', 'β · T1', wahl.beta * t1, 's', 2, tol(wahl.beta * t1)),
      ] : [],
      rechenweg: wahl ? [
        kpsWeg,
        `β = f(Tg/Tu) abgelesen: ${gross ? `A.1 β = ${z(gross.beta)}` : ''}${gross && klein ? ', ' : ''}${klein ? `A.2 β = ${z(klein.beta)}` : ''}`,
        `T1 = Tg / f(β) = ${z(t1)} s  (Näherung Tg / (1 + 2,6 · β) = ${z(tg / (1 + 2.6 * wahl.beta))} s)`,
        `T2 = T3 = β · T1 = ${z(wahl.beta * t1)} s`,
      ] : [kpsWeg, 'Tg/Tu ≤ 4,5868: P-T3-Approximation nicht möglich'],
      ersatz: wahl ? [b({ art: 'PT1', k: kps, t: t1 }), b({ art: 'PTn', k: 1, t: wahl.beta * t1, n: 2 })] : [],
    })
  }

  // 1.2 Ormanns
  {
    const t30 = prozentZeit(sim, 0.3), t70 = prozentZeit(sim, 0.7)
    const q = t30 / t70
    const anwendbar = q < 0.45
    const T1 = 0.5 * (t70 / 1.2 + ((t30 + t70) / 0.6) * Math.sqrt(Math.max(0, 0.45 - q)))
    const T2 = t70 / 1.2 - T1
    erg.push({
      verfahren: 'ormanns', name: VERFAHREN[3].name, anwendbar,
      bedingung: 't30 % / t70 % < 0,45',
      werte: [
        kw('t30', 't30 %', 'Zeit bis 30 %', t30, 's', 2, tol(t30)),
        kw('t70', 't70 %', 'Zeit bis 70 %', t70, 's', 2, tol(t70)),
        ...(anwendbar ? [kw('t1', 'T1', 'Zeitkonstante', T1, 's', 2, tol(T1)), kw('t2', 'T2', 'Zeitkonstante', T2, 's', 2, tol(T2))] : []),
      ],
      rechenweg: [
        `KPS = ${z(kps)}; t30 % = ${z(t30)} s, t70 % = ${z(t70)} s (ab dem Sprung)`,
        `t30/t70 = ${z(q, 3)} ${anwendbar ? '< 0,45: anwendbar' : '≥ 0,45: nicht anwendbar'}`,
        ...(anwendbar ? [
          `T1 = ½ · (t70/1,2 + (t30 + t70)/0,6 · √(0,45 − t30/t70)) = ${z(T1)} s`,
          `T2 = t70/1,2 − T1 = ${z(T2)} s`,
        ] : []),
      ],
      ersatz: anwendbar && T2 > 0 ? [b({ art: 'PT2', k: kps, t1: T1, t2: T2 })] : [],
    })
  }

  // 1.3 Zeitprozentkennwerte
  {
    const t10 = prozentZeit(sim, 0.1), t50 = prozentZeit(sim, 0.5), t90 = prozentZeit(sim, 0.9)
    const mu = t10 / t90
    let zeile = ZEITPROZENT[0]
    for (const zl of ZEITPROZENT) if (Math.abs(zl.mu - mu) < Math.abs(zeile.mu - mu)) zeile = zl
    const T = (zeile.a10 * t10 + zeile.a50 * t50 + zeile.a90 * t90) / 3
    erg.push({
      verfahren: 'zeitprozent', name: VERFAHREN[4].name, anwendbar: true,
      bedingung: 'nicht schwingungsfähig',
      werte: [
        kw('t10', 't10 %', 'Zeit bis 10 %', t10, 's', 2, tol(t10)),
        kw('t50', 't50 %', 'Zeit bis 50 %', t50, 's', 2, tol(t50)),
        kw('t90', 't90 %', 'Zeit bis 90 %', t90, 's', 2, tol(t90)),
        kw('mu', 'μ', 't10 / t90', mu, '', 3, Math.max(0.015, 0.1 * mu)),
        kw('n', 'n', 'Ordnung', zeile.n, '', 0, 0.5),
        kw('T', 'T', 'Zeitkonstante', T, 's', 2, tol(T)),
      ],
      rechenweg: [
        `KPS = ${z(kps)}; t10 % = ${z(t10)} s, t50 % = ${z(t50)} s, t90 % = ${z(t90)} s`,
        `μ = t10/t90 = ${z(mu, 3)}  →  Tabelle: n = ${zeile.n} (α10 = ${zeile.a10}, α50 = ${zeile.a50}, α90 = ${zeile.a90})`,
        `T = ⅓ · (α10 · t10 + α50 · t50 + α90 · t90) = ${z(T)} s`,
      ],
      ersatz: [b({ art: 'PTn', k: kps, t: T, n: zeile.n })],
    })
  }

  // 1.4 Strejc -> P-T1-Tt
  {
    const t20 = prozentZeit(sim, 0.2), t80 = prozentZeit(sim, 0.8)
    const T1 = (t80 - t20) / Math.log(0.8 / 0.2)
    const Tt = T1 * Math.log(1 - 0.2) + t20
    erg.push({
      verfahren: 'strejc', name: VERFAHREN[5].name, anwendbar: Tt > -0.05 * T1,
      bedingung: 'P-Tn ohne Überschwingen',
      werte: [
        kw('t20', 't1 (20 %)', 'Zeit bis 20 %', t20, 's', 2, tol(t20)),
        kw('t80', 't2 (80 %)', 'Zeit bis 80 %', t80, 's', 2, tol(t80)),
        kw('t1', 'T1', 'Zeitkonstante', T1, 's', 2, tol(T1)),
        kw('tt', 'Tt', 'Totzeit', Tt, 's', 2, tol(Tt)),
        kw('tsum', 'TΣ', 'Summenzeitkonstante', T1 + Tt, 's', 2, tol(T1 + Tt)),
      ],
      rechenweg: [
        `h1 = 0,2 · KPS, h2 = 0,8 · KPS; abgelesen t1 = ${z(t20)} s, t2 = ${z(t80)} s (ab dem Sprung)`,
        `T1 = (t2 − t1) / ln{(KPS − h1)/(KPS − h2)} = ${z(t80 - t20)} s / ln 4 = ${z(T1)} s`,
        `Tt = T1 · ln(1 − h1/KPS) + t1 = ${z(T1)} · ln 0,8 + ${z(t20)} = ${z(Tt)} s`,
        `TΣ = T1 + Tt = ${z(T1 + Tt)} s`,
      ],
      ersatz: [b({ art: 'PT1', k: kps, t: T1 }), ...(Tt > 1e-3 ? [b({ art: 'Tt', tt: Tt })] : [])],
    })
  }
  return erg
}

export { pt2Kennwerte }
