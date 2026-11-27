// Aufgaben fuer die Klausurvorbereitung (LF08):
//   erkennen       Streckentyp verdeckt, Typ waehlen und Parameter ablesen
//   approximieren  Strecke mit Ausgleich, ein Verfahren aus Kapitel 1 anwenden
//   auslegen       Streckenwerte gegeben, Regelglied nach Kapitel 3 auslegen
// Werte sind zufaellig, aber gut ablesbar; Offset und Sprunghoehe wechseln wie
// in den BORIS-Uebungen, damit KPS = Delta x / Delta y nicht 1:1 ist.

import type { Block, Generator } from './modell'
import { VORLAGEN, bloeckeAus, neueId } from './modell'
import type { Kennwert } from './auswertung'
import type { Verfahren } from './approximation'
import { VERFAHREN } from './approximation'
import type { Regel, Reglertyp } from './einstellregel'
import { REGELN } from './einstellregel'
import { pt2Kennwerte } from './ersatz'

export type Aufgabenart = 'erkennen' | 'approximieren' | 'auslegen'

export interface Aufgabe {
  art: Aufgabenart
  /** Streckentyp (Schluessel aus VORLAGEN) */
  vorlage: string
  bloecke: Block[]
  generator: Generator
  /** nur approximieren */
  verfahren?: Verfahren
  /** nur auslegen */
  regel?: { regel: Regel; typ: Reglertyp; varianten: Record<string, string> }
}

type Zufall = () => number
const wahl = <T,>(liste: T[], zufall: Zufall): T => liste[Math.floor(zufall() * liste.length) % liste.length]
const stufe = (a: number, b: number, s: number, zufall: Zufall) => Math.round((a + zufall() * (b - a)) / s) * s
const b = (x: Omit<Block, 'id'>): Block => ({ id: neueId(), ...x })

function zufallsGenerator(mitI: boolean, zufall: Zufall): Generator {
  return {
    amp: wahl([0.5, 1, 1.2, 1.5, 2], zufall),
    // I-Glieder laufen mit Offset schon vor dem Sprung weg, dort bleibt er 0
    offset: mitI ? 0 : wahl([0, 0, 0.2, 0.25, 0.5, 1], zufall),
    td: wahl([1, 2, 5], zufall),
  }
}

/** Erkennen: Strecke des Typs mit zufaelligen Werten. */
export function neueAufgabe(vorlage: string, zufall: Zufall = Math.random): Aufgabe {
  const faktor = stufe(0.6, 1.6, 0.1, zufall)
  const bloecke = bloeckeAus(VORLAGEN[vorlage]).map((x) => {
    const n = { ...x }
    if (n.k !== undefined) n.k = stufe(0.5, 3, 0.25, zufall)
    if (n.t !== undefined) n.t = Math.max(0.2, Math.round(n.t * faktor * 10) / 10)
    if (n.tt !== undefined) n.tt = Math.max(0.5, Math.round(n.tt * faktor * 2) / 2)
    if (n.ti !== undefined) n.ti = Math.max(0.5, Math.round(n.ti * faktor * 2) / 2)
    if (n.d !== undefined) n.d = stufe(0.1, 0.5, 0.05, zufall)
    if (n.n !== undefined) n.n = wahl([2, 3, 4], zufall)
    if (n.te !== undefined) n.te = Math.max(0.5, Math.round(n.te * faktor * 2) / 2)
    if (n.tb !== undefined) n.tb = Math.round((n.te ?? 1) * stufe(3, 15, 0.5, zufall) * 2) / 2
    return n
  })
  // In einer Kette nur ein KP ungleich 1, damit KPS eindeutig bleibt
  let ersterK = true
  for (const x of bloecke) if (x.k !== undefined) { if (!ersterK) x.k = 1; ersterK = false }
  const generator = zufallsGenerator(bloecke.some((x) => x.art === 'I'), zufall)
  return { art: 'erkennen', vorlage, bloecke, generator }
}

/** Approximieren: Strecke, auf die das Verfahren passt. */
export function neueApproxAufgabe(verfahren: Verfahren, zufall: Zufall = Math.random): Aufgabe {
  const k = stufe(0.5, 3, 0.25, zufall)
  const T = stufe(1, 4, 0.5, zufall)
  let bloecke: Block[]
  if (verfahren === 'wtv') {
    // alpha so, dass 9,6489 < Tg/Tu < 20,088
    let alpha = 0.3
    for (let i = 0; i < 20; i++) {
      alpha = stufe(0.1, 0.7, 0.05, zufall)
      const kw = pt2Kennwerte(1, alpha)
      const r = kw.tg / kw.tu
      if (r > 10 && r < 19) break
    }
    bloecke = [b({ art: 'PT2', k, t1: T * 2, t2: Math.round(alpha * T * 2 * 100) / 100 })]
  } else if (verfahren === 'pt3') {
    const beta = wahl([0.3, 0.4, 2, 3], zufall)
    bloecke = [b({ art: 'PT1', k, t: T }), b({ art: 'PTn', k: 1, t: Math.round(beta * T * 100) / 100, n: 2 })]
  } else if (verfahren === 'ormanns') {
    bloecke = [b({ art: 'PT2', k, t1: T * 2, t2: Math.round(stufe(0.2, 0.8, 0.1, zufall) * T * 200) / 100 })]
  } else {
    bloecke = [b({ art: 'PTn', k, t: T, n: wahl(verfahren === 'nT' ? [2, 3, 4, 5] : [3, 4, 5], zufall) })]
  }
  return { art: 'approximieren', vorlage: 'PTn', bloecke, generator: zufallsGenerator(false, zufall), verfahren }
}

/** Auslegen: Strecke mit Ausgleich (oder I-T1 fuer Kessler), Regel, Reglertyp und Variante. */
export function neueAuslegeAufgabe(zufall: Zufall = Math.random, regel?: Regel): Aufgabe {
  const r = regel ?? wahl(['chr', 'chr', 'oppelt', 'samal', 'kuhn', 'preuss', 'kompensation', 'kessler'] as Regel[], zufall)
  const info = REGELN.find((x) => x.id === r)!
  const typ = wahl(info.typen, zufall)
  const varianten: Record<string, string> = {}
  for (const v of info.varianten) varianten[v.id] = wahl(v.optionen, zufall).id
  if (r === 'kuhn' && varianten.art === 'schnell' && (typ === 'P' || typ === 'PD')) varianten.art = 'normal'
  const k = stufe(0.5, 3, 0.25, zufall)
  const T = stufe(1, 4, 0.5, zufall)
  let bloecke: Block[]
  let vorlage = 'PTn'
  if (r === 'kessler') {
    bloecke = [b({ art: 'PT1', k: 1, t: T }), b({ art: 'I', ti: stufe(1, 5, 0.5, zufall) })]
    vorlage = 'IT1'
  } else if (r === 'kompensation') {
    bloecke = typ === 'PI'
      ? [b({ art: 'PT2', k, t1: T * 2, t2: T / 2 })]
      : [b({ art: 'PT1', k, t: T * 3 }), b({ art: 'PT1', k: 1, t: T }), b({ art: 'PT1', k: 1, t: T / 3 })]
  } else {
    bloecke = [b({ art: 'PTn', k, t: T, n: wahl([3, 4, 5], zufall) })]
  }
  return { art: 'auslegen', vorlage, bloecke, generator: { amp: 1, offset: 0, td: 1 }, regel: { regel: r, typ, varianten } }
}

export const AUFGABENARTEN: { id: Aufgabenart; name: string }[] = [
  { id: 'erkennen', name: 'Erkennen' },
  { id: 'approximieren', name: 'Approximieren' },
  { id: 'auslegen', name: 'Auslegen' },
]
export { VERFAHREN }

/** Antwortfelder je Streckentyp in Schulschreibweise (welche Kennwerte-IDs abgefragt werden). */
export const FELDER_JE_TYP: Record<string, string[]> = {
  P: ['kps'],
  PT1: ['kps', 't1'],
  PTn: ['kps', 'tu', 'tg'],
  PTnTt: ['kps', 'tu', 'tg'],
  PT2s: ['kps', 'ue', 'd', 'w0'],
  IT1: ['kis', 't1'],
}

/** Beschriftung der Antwortfelder, falls der gewaehlte Typ nicht der echte ist. */
export const FELDNAMEN: Record<string, { bez: string; einheit: string; lang: string }> = {
  kps: { bez: 'KPS', einheit: '', lang: 'Proportionalbeiwert' },
  t1: { bez: 'T1', einheit: 's', lang: 'Zeitkonstante' },
  tu: { bez: 'Tu', einheit: 's', lang: 'Verzugszeit' },
  tg: { bez: 'Tg', einheit: 's', lang: 'Ausgleichszeit' },
  ue: { bez: 'ü', einheit: '', lang: 'Überschwingweite' },
  d: { bez: 'D', einheit: '', lang: 'Dämpfungsfaktor' },
  w0: { bez: 'ω₀', einheit: '1/s', lang: 'Kennkreisfrequenz' },
  kis: { bez: 'KIS', einheit: '1/s', lang: 'Integrierbeiwert' },
}

/** Eingabe mit Komma oder Punkt in eine Zahl umwandeln. */
export function leseZahl(text: string): number {
  const s = text.trim().replace(',', '.')
  return s === '' ? NaN : Number(s)
}

export function stimmt(k: Pick<Kennwert, 'wert' | 'toleranz'>, eingabe: string): boolean {
  const v = leseZahl(eingabe)
  return Number.isFinite(v) && Math.abs(v - k.wert) <= k.toleranz
}

/** Zwei Strecken gelten fuer das Erkennen als gleich, wenn das Verfahren gleich ist (P-Tn und P-Tn-Tt halb). */
export function typPunkte(geraten: string, echt: string): number {
  if (geraten === echt) return 1
  const familie = ['PTn', 'PTnTt']
  if (familie.includes(geraten) && familie.includes(echt)) return 0.5
  return 0
}
