// Abtastender Schrittregler mit Totband.
//
// Nachbildung von updateVoltReg() aus Hendriks ESP32-Lueftersteuerung
// (Komplett_Luefter_Test.ino). Regelungstechnisch ist das kein PID:
//
//   - Kein P-Anteil. Die Stellgroesse ist nicht proportional zum Fehler,
//     sie LAEUFT mit fester Geschwindigkeit in die richtige Richtung.
//     Der Stellwert selbst ist der Integrator.
//   - Drei Geschwindigkeitsstufen, umgeschaltet nach dem Fehlerbetrag.
//   - Ein Totband, innerhalb dessen gar nichts passiert - eine gewollte
//     bleibende Regelabweichung.
//
// Aufwinden ist bauartbedingt ausgeschlossen: der Stellwert ist der einzige
// Speicher, und er wird von der Stellgroessenbegrenzung geklemmt. Genau diese
// Eigenschaft hat auch das Original (writePwmvDuty klemmt auf 0..255).

export interface Schrittparameter {
  /** Fehlerbetrag, innerhalb dessen der Regler nichts tut */
  totband: number
  /** oberhalb dieses Fehlerbetrags gilt schritt2 */
  schwelle1: number
  /** oberhalb dieses Fehlerbetrags gilt schritt3 */
  schwelle2: number
  /** Stellschritt je Takt nahe am Sollwert */
  schritt1: number
  /** Stellschritt je Takt oberhalb von schwelle1 */
  schritt2: number
  /** Stellschritt je Takt oberhalb von schwelle2 */
  schritt3: number
}

/** Die Werte aus dem ESP32-Code: VOLT_DEADBAND und die Stufen in updateVoltReg(). */
export const LUEFTER_SCHRITT: Schrittparameter = {
  totband: 0.25,
  schwelle1: 1.0,
  schwelle2: 3.0,
  schritt1: 1,
  schritt2: 2,
  schritt3: 6,
}

/**
 * Stellwert des naechsten Takts.
 *
 * Die Schwellen selbst gehoeren noch zur langsameren Stufe - im Original
 * steht `if (fabs(err) > 3.0)`, nicht `>=`. Ebenso das Totband: `<=` bedeutet
 * "genau auf der Grenze passiert nichts".
 *
 * @param u aktueller Stellwert
 * @param e Regelabweichung w - y
 */
export function naechsteStellgroesse(u: number, e: number, p: Schrittparameter): number {
  const betrag = Math.abs(e)
  if (betrag <= p.totband) return u

  let schritt = p.schritt1
  if (betrag > p.schwelle2) schritt = p.schritt3
  else if (betrag > p.schwelle1) schritt = p.schritt2

  return e > 0 ? u + schritt : u - schritt
}
