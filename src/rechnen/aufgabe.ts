// Aufgabenmodus: eine Strecke des gewaehlten Typs mit zufaelligen, aber gut
// ablesbaren Werten, dazu ein Generator mit Offset und anderer Sprunghoehe -
// so wie in den BORIS-Uebungen, wo Ks = Delta x / Delta y nicht 1:1 ist.

import type { Block, Generator } from './modell'
import { VORLAGEN, bloeckeAus } from './modell'
import type { Kennwert } from './auswertung'

export interface Aufgabe {
  vorlage: string
  bloecke: Block[]
  generator: Generator
}

const wahl = <T,>(liste: T[], zufall: () => number): T => liste[Math.floor(zufall() * liste.length) % liste.length]
const stufe = (a: number, b: number, s: number, zufall: () => number) => Math.round((a + zufall() * (b - a)) / s) * s

export function neueAufgabe(vorlage: string, zufall: () => number = Math.random): Aufgabe {
  const faktor = stufe(0.6, 1.6, 0.1, zufall)
  const bloecke = bloeckeAus(VORLAGEN[vorlage]).map((b) => {
    const n = { ...b }
    if (n.k !== undefined) n.k = stufe(0.5, 3, 0.25, zufall)
    if (n.t !== undefined) n.t = Math.max(0.2, Math.round(n.t * faktor * 10) / 10)
    if (n.tt !== undefined) n.tt = Math.max(0.5, Math.round(n.tt * faktor * 2) / 2)
    if (n.ti !== undefined) n.ti = Math.max(0.5, Math.round(n.ti * faktor * 2) / 2)
    if (n.d !== undefined) n.d = stufe(0.1, 0.5, 0.05, zufall)
    if (n.n !== undefined) n.n = wahl([2, 3, 4], zufall)
    return n
  })
  const generator: Generator = {
    amp: wahl([0.5, 1, 1.2, 1.5, 2], zufall),
    // I-Glieder laufen mit Offset schon vor dem Sprung weg, dort bleibt er 0
    offset: bloecke.some((b) => b.art === 'I') ? 0 : wahl([0, 0, 0.2, 0.25, 0.5, 1], zufall),
    td: wahl([1, 2, 5], zufall),
  }
  return { vorlage, bloecke, generator }
}

/** Eingabe mit Komma oder Punkt in eine Zahl umwandeln. */
export function leseZahl(text: string): number {
  const s = text.trim().replace(',', '.')
  return s === '' ? NaN : Number(s)
}

export function stimmt(k: Kennwert, eingabe: string): boolean {
  const v = leseZahl(eingabe)
  return Number.isFinite(v) && Math.abs(v - k.wert) <= k.toleranz
}
