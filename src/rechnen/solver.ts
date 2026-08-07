// Runge-Kutta 4. Ordnung mit fester Schrittweite.
//
// Die Ableitungsfunktion schreibt in ein vorgegebenes Ziel-Array, damit pro
// Schritt nichts neu angelegt werden muss - bei bis zu 200 000 Schritten
// macht das den Unterschied zwischen fluessigem und zaehem Schieben.

/**
 * @param zeitIndex Zeit als Vielfaches der Schrittweite (auch gebrochen,
 *   weil RK4 Zwischenstufen bei i + 0,5 auswertet). Der Ringpuffer der
 *   Totzeit rechnet ohnehin in Schritten, deshalb ist der Index die
 *   natuerlichere Groesse als die Sekundenzeit.
 */
export type Ableitung = (
  zeitIndex: number,
  x: Float64Array,
  ziel: Float64Array,
) => void

export interface Rk4Puffer {
  k1: Float64Array
  k2: Float64Array
  k3: Float64Array
  k4: Float64Array
  hilf: Float64Array
}

export function erzeugeRk4Puffer(groesse: number): Rk4Puffer {
  return {
    k1: new Float64Array(groesse),
    k2: new Float64Array(groesse),
    k3: new Float64Array(groesse),
    k4: new Float64Array(groesse),
    hilf: new Float64Array(groesse),
  }
}

/**
 * Ein RK4-Schritt. x wird an Ort und Stelle auf den neuen Zustand gesetzt.
 */
export function rk4Schritt(
  ableitung: Ableitung,
  zeitIndex: number,
  x: Float64Array,
  schrittweite: number,
  puffer: Rk4Puffer,
): void {
  const { k1, k2, k3, k4, hilf } = puffer
  const n = x.length
  const h = schrittweite

  ableitung(zeitIndex, x, k1)

  for (let i = 0; i < n; i++) hilf[i] = x[i] + (h / 2) * k1[i]
  ableitung(zeitIndex + 0.5, hilf, k2)

  for (let i = 0; i < n; i++) hilf[i] = x[i] + (h / 2) * k2[i]
  ableitung(zeitIndex + 0.5, hilf, k3)

  for (let i = 0; i < n; i++) hilf[i] = x[i] + h * k3[i]
  ableitung(zeitIndex + 1, hilf, k4)

  for (let i = 0; i < n; i++) {
    x[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
  }
}
