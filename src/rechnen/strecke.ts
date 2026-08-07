// Regelstrecke als Reihenschaltung beliebig vieler Bloecke.
//
// PT1 und PT2 sind Zustandsraum-Bloecke, ihre Zustaende werden zu einem
// Gesamtzustandsvektor verkettet. Totzeit hat keinen Zustand - sie ist nicht
// im Zustandsraum abbildbar - und wirkt ueber einen Ringpuffer direkt auf das
// durchlaufende Signal.

import type { Streckenblock } from './typen'

/** Kleinste zugelassene Zeitkonstante, damit nirgends durch null geteilt wird. */
export const MIN_ZEITKONSTANTE = 1e-9

/**
 * Ringpuffer fuer einen Totzeitblock. Gespeichert wird der Eingang des Blocks
 * an den Rasterpunkten; gelesen wird an (moeglicherweise gebrochenen)
 * Schrittindizes, weil RK4 auch bei i + 0,5 auswertet.
 */
export class Totzeitspeicher {
  private readonly werte: Float64Array
  private readonly laenge: number
  /** Totzeit in Schritten */
  readonly verzoegerung: number
  private letzterIndex = -1

  constructor(totzeit: number, schrittweite: number) {
    this.verzoegerung = totzeit / schrittweite
    this.laenge = Math.max(4, Math.ceil(this.verzoegerung) + 4)
    this.werte = new Float64Array(this.laenge)
  }

  schreibe(index: number, wert: number): void {
    this.werte[index % this.laenge] = wert
    this.letzterIndex = index
  }

  /**
   * Wert bei (zeitIndex - Totzeit). Vor t = 0 ruht das System, also 0.
   *
   * Der Rasterpunkt 0 selbst gehoert schon zum Signal: bei einem Sprung ist
   * u(0) = 1, nicht 0. Wird er faelschlich als "vor dem Start" behandelt,
   * verliert der erste RK4-Schritt hinter der Totzeit ein Sechstel des
   * Sprungs - das war als Abweichung von 7e-4 messbar. Die kleine Toleranz
   * faengt ab, dass Tt/dt selten exakt ganzzahlig herauskommt.
   */
  lies(zeitIndex: number): number {
    const roh = zeitIndex - this.verzoegerung
    if (roh < -1e-9) return 0
    const gesucht = Math.max(0, roh)
    const unten = Math.floor(gesucht)
    const anteil = gesucht - unten
    const a = this.holeRaster(unten)
    const b = this.holeRaster(unten + 1)
    return a + (b - a) * anteil
  }

  private holeRaster(index: number): number {
    if (index < 0) return 0
    // Kann nur auftreten, wenn die Schrittweite nicht klein genug gegenueber
    // der Totzeit ist; die Schrittweitenwahl in kreis.ts verhindert das.
    const i = index > this.letzterIndex ? this.letzterIndex : index
    if (i < 0) return 0
    return this.werte[i % this.laenge]
  }
}

interface BlockLayout {
  block: Streckenblock
  /** Startindex im Streckenzustand, -1 bei Totzeit */
  offset: number
  speicher: Totzeitspeicher | null
}

/**
 * Vorbereitete Kette: Zustandsaufteilung und Totzeitspeicher stehen fest,
 * damit im Simulationstakt nichts mehr angelegt werden muss.
 */
export class Streckenkette {
  readonly zustandsGroesse: number
  private readonly layouts: BlockLayout[]
  private readonly hatTotzeit: boolean

  constructor(bloecke: Streckenblock[], schrittweite: number) {
    let offset = 0
    this.layouts = bloecke.map((block) => {
      if (block.art === 'Totzeit') {
        return {
          block,
          offset: -1,
          speicher: new Totzeitspeicher(Math.max(0, block.tt), schrittweite),
        }
      }
      const eigen = offset
      offset += block.art === 'PT2' ? 2 : 1
      return { block, offset: eigen, speicher: null }
    })
    this.zustandsGroesse = offset
    this.hatTotzeit = this.layouts.some((l) => l.speicher !== null)
  }

  /**
   * Laesst das Eingangssignal durch alle Bloecke laufen.
   *
   * @param x Streckenzustand (Ausschnitt des Gesamtzustands)
   * @param dx Ziel fuer die Ableitungen; null, wenn nur der Ausgang zaehlt
   * @returns Ausgang der Kette (Regelgroesse y)
   */
  durchlauf(
    zeitIndex: number,
    x: Float64Array,
    xOffset: number,
    eingang: number,
    dx: Float64Array | null,
    dxOffset: number,
  ): number {
    let signal = eingang
    for (const layout of this.layouts) {
      const b = layout.block
      if (b.art === 'PT1') {
        const t1 = Math.max(MIN_ZEITKONSTANTE, b.t1)
        const i = xOffset + layout.offset
        const zustand = x[i]
        if (dx) dx[dxOffset + layout.offset] = (-zustand + b.k * signal) / t1
        signal = zustand
      } else if (b.art === 'PT2') {
        const t = Math.max(MIN_ZEITKONSTANTE, b.t)
        const i = xOffset + layout.offset
        const x1 = x[i]
        const x2 = x[i + 1]
        if (dx) {
          dx[dxOffset + layout.offset] = x2
          dx[dxOffset + layout.offset + 1] =
            (b.k * signal - x1 - 2 * b.d * t * x2) / (t * t)
        }
        signal = x1
      } else {
        signal = layout.speicher!.lies(zeitIndex)
      }
    }
    return signal
  }

  /**
   * Schreibt den Eingang jedes Totzeitblocks fuer einen Rasterpunkt in den
   * Ringpuffer. Muss nach jedem angenommenen Schritt genau einmal laufen.
   */
  zeichneAuf(zeitIndex: number, x: Float64Array, xOffset: number, eingang: number): void {
    if (!this.hatTotzeit) return
    let signal = eingang
    for (const layout of this.layouts) {
      const b = layout.block
      if (b.art === 'PT1') {
        signal = x[xOffset + layout.offset]
      } else if (b.art === 'PT2') {
        signal = x[xOffset + layout.offset]
      } else {
        layout.speicher!.schreibe(zeitIndex, signal)
        signal = layout.speicher!.lies(zeitIndex)
      }
    }
  }

  /** Stationaere Verstaerkung der Kette (Produkt der Einzelverstaerkungen). */
  static verstaerkung(bloecke: Streckenblock[]): number {
    return bloecke.reduce((p, b) => (b.art === 'Totzeit' ? p : p * b.k), 1)
  }
}
