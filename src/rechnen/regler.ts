// PID-Regler in Standardform mit realem D-Anteil.
//
//   u(t) = Kp*e(t) + (Kp/Tn)*Integral(e) + Kp*Tv*de/dt
//
// Der D-Anteil ist als DT1 realisiert: Kp*Tv*s / (1 + (Tv/N)*s).
// Grund: der ideale D-Anteil waere beim Sollwertsprung ein unendlich hoher
// Impuls und ergaebe mit einer PT1-Strecke eine algebraische Schleife
// (u haengt von de/dt ab, de/dt von dy/dt, dy/dt wieder von u). Mit dem
// Filter haengt u nur noch von Zustaenden und e ab - genau wie bei jedem
// echten Industrieregler.
//
// Zustaende: x[0] = Integrator, x[1] = gefilterte Regelabweichung.

import type { ReglerParameter } from './typen'

/** Anzahl der Reglerzustaende im Gesamtzustandsvektor (immer vorne). */
export const REGLER_ZUSTAENDE = 2

export function hatIAnteil(r: ReglerParameter): boolean {
  return (r.typ === 'PI' || r.typ === 'PID') && r.tn > 0
}

export function hatDAnteil(r: ReglerParameter): boolean {
  return r.typ === 'PID' && r.tv > 0 && r.n > 0
}

/** Filterzeitkonstante des realen D-Anteils. */
export function filterzeit(r: ReglerParameter): number {
  return hatDAnteil(r) ? r.tv / r.n : 0
}

/** Stellgroesse aus Regelabweichung und Reglerzustaenden. */
export function stellgroesse(
  r: ReglerParameter,
  e: number,
  xIntegrator: number,
  xFilter: number,
): number {
  let u = r.kp * e
  if (hatIAnteil(r)) u += (r.kp / r.tn) * xIntegrator
  if (hatDAnteil(r)) u += r.kp * r.n * (e - xFilter)
  return u
}

/** Ableitungen der beiden Reglerzustaende. */
export function reglerAbleitung(
  r: ReglerParameter,
  e: number,
  xFilter: number,
  ziel: Float64Array,
  offset: number,
): void {
  ziel[offset] = hatIAnteil(r) ? e : 0
  ziel[offset + 1] = hatDAnteil(r) ? (e - xFilter) / filterzeit(r) : 0
}
