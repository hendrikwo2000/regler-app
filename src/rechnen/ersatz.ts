// Analytische Kennwerte des P-T2 (T1 != T2) und der Ersatz fuer den BORIS-Block
// P-TeTb, der eine Strecke direkt ueber Te (= Tu) und Tb (= Tg) vorgibt.
// Ohne Abhaengigkeit zur Simulation, damit simulation.ts es nutzen kann.

import type { Block } from './modell'
import { N_TABELLE_TU_T } from './tabellen'

/** Tu und Tg eines P-T2 mit K = 1 aus seinen beiden Zeitkonstanten (exakt, ueber den Wendepunkt). */
export function pt2Kennwerte(t1: number, t2: number): { tu: number; tg: number } {
  const a = Math.max(t1, t2), b = Math.min(t1, t2)
  if (Math.abs(a - b) < 1e-9 * a) {
    // gleiche Zeitkonstanten: Grenzfall n = 2
    return { tu: 0.2817 * a, tg: 2.7183 * a }
  }
  const tw = ((a * b) / (a - b)) * Math.log(a / b)
  const x = 1 - (a * Math.exp(-tw / a) - b * Math.exp(-tw / b)) / (a - b)
  const steigung = (Math.exp(-tw / a) - Math.exp(-tw / b)) / (a - b)
  const tg = 1 / steigung
  return { tu: tw - x * tg, tg }
}

/**
 * Wendetangentenverfahren (FS 1.1.1): alpha = T2/T1 so, dass Tg/Tu passt.
 * Gilt fuer 9,6489 < Tg/Tu; die Formelsammlung erlaubt es bis 20,088.
 */
export function wtvAlpha(tu: number, tg: number): { alpha: number; t1: number; t2: number } | null {
  const ziel = tg / tu
  if (!(ziel > 9.6489)) return null
  let lo = 1e-6, hi = 1 - 1e-9
  // Tg/Tu faellt mit alpha von unendlich (alpha -> 0) auf 9,6489 (alpha -> 1)
  for (let i = 0; i < 200; i++) {
    const mitte = (lo + hi) / 2
    const k = pt2Kennwerte(1, mitte)
    if (k.tg / k.tu > ziel) lo = mitte
    else hi = mitte
  }
  const alpha = (lo + hi) / 2
  const k = pt2Kennwerte(1, alpha)
  const t1 = tg / k.tg
  return { alpha, t1, t2: alpha * t1 }
}

/** Ersatzschaltung fuer P-TeTb, die Te und Tb exakt trifft. */
export function teTbErsatz(b: Block): Block[] {
  const k = b.k ?? 1
  const te = Math.max(1e-3, b.te ?? 1)
  const tb = Math.max(1e-3, b.tb ?? 10)
  const id = b.id
  const r = tb / te
  if (r > 9.6489 && r <= 20.088) {
    const w = wtvAlpha(te, tb)!
    return [{ id: id + '-a', art: 'PT2', k, t1: w.t1, t2: w.t2 }]
  }
  if (r > 20.088) {
    // sehr kleines Tu: P-T1 mit Totzeit hat genau Tu = Tt und Tg = T
    return [{ id: id + '-a', art: 'PT1', k, t: tb }, { id: id + '-b', art: 'Tt', tt: te }]
  }
  // r <= 9,6489: hoechstes n, dessen Tu/Tg noch unter dem Ziel liegt, Rest als Totzeit
  const q = te / tb
  let zeile = N_TABELLE_TU_T[0]
  for (const z of N_TABELLE_TU_T) if (z.tuTg <= q + 1e-9) zeile = z
  const T = tb / zeile.tgT
  const tt = Math.max(0, te - zeile.tuT * T)
  const kette: Block[] = [{ id: id + '-a', art: 'PTn', k, t: T, n: zeile.n }]
  if (tt > 1e-6) kette.push({ id: id + '-b', art: 'Tt', tt })
  return kette
}

/** Bloecke mit P-TeTb durch ihren Ersatz austauschen. */
export function ausrollen(bloecke: Block[]): Block[] {
  return bloecke.flatMap((b) => (b.art === 'PTeTb' ? teTbErsatz(b) : [b]))
}
