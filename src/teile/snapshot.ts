// Kurvenvergleich: eingefrorene Kurven zum Ueberlagern im Diagramm.
//
// Rein clientseitig, kein Storage - ein Snapshot ist einfach die aktuell
// angezeigte Kurve (t, y) plus die Reglerparameter und Kennwerte, die dazu
// gefuehrt haben, zum Zeitpunkt der Aufnahme eingefroren.

import type { Kennwerte } from '../rechnen/kennwerte'
import type { ReglerParameter } from '../rechnen/typen'
import { knapp } from './formate'

export const MAX_SNAPSHOTS = 4

export interface Snapshot {
  id: string
  t: Float64Array
  y: Float64Array
  regler: ReglerParameter
  kennwerte: Kennwerte
}

/** Kurzbezeichnung wie "Snapshot 2: PID, Kp=0,30". */
export function snapshotBezeichnung(index: number, regler: ReglerParameter): string {
  return `Snapshot ${index + 1}: ${regler.typ}, Kp=${knapp(regler.kp)}`
}
