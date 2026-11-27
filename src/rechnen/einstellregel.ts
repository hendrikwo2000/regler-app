// Einstellregeln aus Ks, Tu und Tg (Wendetangente). Faktoren an EINER Stelle,
// damit sie gegen die Formelsammlung geprueft werden koennen.

import type { Regler } from './modell'

export type Regelwerk = 'chr-0' | 'chr-20' | 'zn'

export const REGELWERKE: { id: Regelwerk; name: string }[] = [
  { id: 'chr-0', name: 'Chien/Hrones/Reswick, aperiodisch' },
  { id: 'chr-20', name: 'Chien/Hrones/Reswick, 20 % Überschwingen' },
  { id: 'zn', name: 'Ziegler/Nichols, Sprungantwort' },
]

type Reglertyp = 'P' | 'PI' | 'PID'
interface Faktoren { kp: number; tn?: [number, 'tu' | 'tg']; tv?: [number, 'tu' | 'tg'] }

/** Fuehrungsverhalten; Kp als Vielfaches von Tg / (Ks * Tu). */
export const TABELLE: Record<Regelwerk, Record<Reglertyp, Faktoren>> = {
  'chr-0': {
    P: { kp: 0.3 },
    PI: { kp: 0.35, tn: [1.2, 'tg'] },
    PID: { kp: 0.6, tn: [1.0, 'tg'], tv: [0.5, 'tu'] },
  },
  'chr-20': {
    P: { kp: 0.7 },
    PI: { kp: 0.6, tn: [1.0, 'tg'] },
    PID: { kp: 0.95, tn: [1.35, 'tg'], tv: [0.47, 'tu'] },
  },
  zn: {
    P: { kp: 1.0 },
    PI: { kp: 0.9, tn: [3.33, 'tu'] },
    PID: { kp: 1.2, tn: [2, 'tu'], tv: [0.5, 'tu'] },
  },
}

/** Welche Regel gilt fuer die eingeschalteten Anteile? null, wenn es keine gibt (z. B. reiner I-Regler). */
export function reglertyp(r: Regler): Reglertyp | null {
  if (!r.pAn) return null
  if (r.iAn && r.dAn) return 'PID'
  if (r.iAn) return 'PI'
  if (r.dAn) return null
  return 'P'
}

export interface Einstellung { kp: number; tn?: number; tv?: number }

export function einstellen(werk: Regelwerk, typ: Reglertyp, ks: number, tu: number, tg: number): Einstellung | null {
  if (!(ks > 0) || !(tu > 0) || !(tg > 0)) return null
  const f = TABELLE[werk][typ]
  const bezug = (z: [number, 'tu' | 'tg']) => z[0] * (z[1] === 'tu' ? tu : tg)
  return {
    kp: (f.kp * tg) / (ks * tu),
    tn: f.tn ? bezug(f.tn) : undefined,
    tv: f.tv ? bezug(f.tv) : undefined,
  }
}
