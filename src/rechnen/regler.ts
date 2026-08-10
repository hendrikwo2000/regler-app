// Regler in Standardform mit realem D-Anteil, P/I/D-Anteile einzeln je nach
// Reglertyp zu- oder abschaltbar.
//
//   u(t) = Kp*e(t) + (Kp/Tn)*Integral(e) + Kp*Tv*de/dt
//
// Bei I- und D-Reglern faellt der P-Anteil weg (hatPAnteil), bei P/I/PI der
// D-Anteil, bei P/D/PD der I-Anteil - siehe die drei hat*Anteil-Funktionen.
// Der D-Anteil ist als DT1 realisiert: Kp*Tv*s / (1 + (Tv/N)*s).
// Grund: der ideale D-Anteil waere beim Sollwertsprung ein unendlich hoher
// Impuls und ergaebe mit einer PT1-Strecke eine algebraische Schleife
// (u haengt von de/dt ab, de/dt von dy/dt, dy/dt wieder von u). Mit dem
// Filter haengt u nur noch von Zustaenden und e ab - genau wie bei jedem
// echten Industrieregler.
//
// Zustaende: x[0] = Integrator, x[1] = gefilterte Regelabweichung.

import type { ReglerParameter, Reglertyp } from './typen'

/** Anzahl der Reglerzustaende im Gesamtzustandsvektor (immer vorne). */
export const REGLER_ZUSTAENDE = 2

/** Der Schrittregler hat keinen der drei Anteile - er laeuft ueber abtastregler.ts. */
export function istSchrittregler(r: ReglerParameter): boolean {
  return r.typ === 'Schritt'
}

export function hatPAnteil(r: ReglerParameter): boolean {
  return r.typ !== 'I' && r.typ !== 'D' && r.typ !== 'Schritt'
}

export function hatIAnteil(r: ReglerParameter): boolean {
  return (r.typ === 'I' || r.typ === 'PI' || r.typ === 'PID') && r.tn > 0
}

export function hatDAnteil(r: ReglerParameter): boolean {
  return (r.typ === 'D' || r.typ === 'PD' || r.typ === 'PID') && r.tv > 0 && r.n > 0
}

/** Ob Tn fuer diesen Reglertyp ueberhaupt eine Bedeutung hat - unabhaengig vom aktuellen Wert. */
export function zeigtTn(typ: Reglertyp): boolean {
  return typ === 'I' || typ === 'PI' || typ === 'PID'
}

/** Ob Tv/N fuer diesen Reglertyp ueberhaupt eine Bedeutung haben - unabhaengig vom aktuellen Wert. */
export function zeigtTvN(typ: Reglertyp): boolean {
  return typ === 'D' || typ === 'PD' || typ === 'PID'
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
  let u = hatPAnteil(r) ? r.kp * e : 0
  if (hatIAnteil(r)) u += (r.kp / r.tn) * xIntegrator
  if (hatDAnteil(r)) u += r.kp * r.n * (e - xFilter)
  return u
}

/**
 * Ableitungen der beiden Reglerzustaende.
 *
 * @param integratorAktiv false friert den Integrator ein (Anti-Windup durch
 *   Conditional Integration, siehe kreis.ts) - der Filter des D-Anteils ist
 *   davon nicht betroffen, nur der I-Anteil kann aufwinden.
 */
export function reglerAbleitung(
  r: ReglerParameter,
  e: number,
  xFilter: number,
  ziel: Float64Array,
  offset: number,
  integratorAktiv = true,
): void {
  ziel[offset] = hatIAnteil(r) && integratorAktiv ? e : 0
  ziel[offset + 1] = hatDAnteil(r) ? (e - xFilter) / filterzeit(r) : 0
}
