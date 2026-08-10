// Datentypen des Rechenkerns. Bewusst frei von React, damit der fachliche
// Teil ohne Oberflaeche getestet werden kann.

/**
 * 'Schritt' ist der abtastende Schrittregler mit Totband - kein P-, I- oder
 * D-Anteil, sondern eine feste Stellgeschwindigkeit je Takt. Siehe
 * abtastregler.ts; nachgebildet ist damit updateVoltReg() aus Hendriks
 * ESP32-Lueftersteuerung.
 */
export type Reglertyp = 'P' | 'I' | 'D' | 'PI' | 'PD' | 'PID' | 'Schritt'

export interface ReglerParameter {
  typ: Reglertyp
  /** Verstaerkung des Reglers */
  kp: number
  /** Nachstellzeit in Sekunden (nur bei I, PI und PID wirksam) */
  tn: number
  /** Vorhaltzeit in Sekunden (nur bei D, PD und PID wirksam) */
  tv: number
  /**
   * Filterfaktor des realen D-Anteils: Tf = Tv / n.
   * Der ideale D-Anteil (n gegen unendlich) ist beim Sollwertsprung ein
   * unendlicher Impuls und mit einer PT1-Strecke nicht direkt rechenbar.
   */
  n: number
}

export type Blockart = 'PT1' | 'PT2' | 'Totzeit'

export interface PT1Block {
  id: string
  art: 'PT1'
  /** Verstaerkung */
  k: number
  /** Zeitkonstante in Sekunden */
  t1: number
}

export interface PT2Block {
  id: string
  art: 'PT2'
  /** Verstaerkung */
  k: number
  /** Zeitkonstante in Sekunden */
  t: number
  /** Daempfungsgrad: d >= 1 aperiodisch, d < 1 schwingend */
  d: number
}

export interface TotzeitBlock {
  id: string
  art: 'Totzeit'
  /** Totzeit in Sekunden */
  tt: number
}

export type Streckenblock = PT1Block | PT2Block | TotzeitBlock

export interface Begrenzung {
  /** Stellgroessenbegrenzung aktiv - aus (Standard) heisst exakt das bisherige Verhalten. */
  aktiv: boolean
  uMin: number
  uMax: number
}

export interface Stoergroesse {
  /** Hoehe des Stoergroessensprungs. 0 = deaktiviert (Standard). */
  dz: number
  /** Zeitpunkt in Sekunden, ab dem z(t) = dz gilt. */
  tz: number
}

/**
 * Vorgabe des abtastenden Schrittreglers. Wirkt nur bei Reglertyp 'Schritt'.
 *
 * Die Abtastung ist bewusst an diesen Reglertyp gebunden und nicht frei mit
 * P/I/D kombinierbar: ein abtastender PI-Regler braucht einen DISKRETEN
 * Integrator (I += e*Ts je Takt). Der vorhandene I-Anteil ist dagegen ein
 * kontinuierlicher RK4-Zustand. Beides zu mischen - Stellwert gehalten, aber
 * Integrator laeuft weiter - waere ein Modell, das keiner realen Regelung
 * entspricht.
 */
export interface Schrittreglervorgabe {
  /** Regeltakt in Sekunden (im ESP32-Code: VOLT_CTRL_INTERVAL_MS = 60 ms) */
  takt: number
  /** Fehlerbetrag, innerhalb dessen der Regler nichts tut */
  totband: number
  /** oberhalb dieses Fehlerbetrags gilt schritt2 */
  schwelle1: number
  /** oberhalb dieses Fehlerbetrags gilt schritt3 */
  schwelle2: number
  schritt1: number
  schritt2: number
  schritt3: number
  /** Stellwert bei t = 0 */
  startwert: number
}

export interface Simulationsvorgabe {
  strecke: Streckenblock[]
  regler: ReglerParameter
  /** Hoehe des Fuehrungsgroessensprungs w */
  sollwert: number
  /** false = Strecke allein (offene Sprungantwort ohne Regler) */
  geschlossen: boolean
  /** Simulationsdauer in Sekunden; ohne Angabe automatisch bestimmt */
  dauer?: number
  /** Schrittweite in Sekunden; ohne Angabe automatisch bestimmt */
  schrittweite?: number
  /** true = volle Aufloesung, kein Zuschneiden und kein Ausduennen */
  roh?: boolean
  /** Stellgroessenbegrenzung mit Anti-Windup (Conditional Integration). Ohne Angabe: aus. */
  begrenzung?: Begrenzung
  /** Stoergroessensprung am Streckeneingang. Ohne Angabe oder dz = 0: aus. */
  stoerung?: Stoergroesse
  /** Parameter des abtastenden Schrittreglers. Nur bei Reglertyp 'Schritt' wirksam. */
  schrittregler?: Schrittreglervorgabe
}

export interface Simulationsergebnis {
  /** Zeitachse in Sekunden */
  t: Float64Array
  /** Regelgroesse */
  y: Float64Array
  /** Stellgroesse */
  u: Float64Array
  /** Regelabweichung w - y */
  e: Float64Array
  /** Fuehrungsgroesse (konstant nach dem Sprung bei t = 0) */
  sollwert: number
  schrittweite: number
  /** tatsaechlich gerechnete Dauer in Sekunden */
  dauer: number
  /**
   * Beharrungswert aus der VOLLEN Rechnung. Die zurueckgegebene Kurve ist
   * fuer die Anzeige zugeschnitten - ihr Ende taugt deshalb nicht als
   * Endwert, ein PI-Regler saehe sonst eine bleibende Regelabweichung, die
   * es gar nicht gibt.
   */
  endwert: number
  /** Die volle Rechnung war am Ende zur Ruhe gekommen. */
  eingeschwungen: boolean
  /** Simulation wurde wegen Weglaufens abgebrochen */
  instabil: boolean
  /**
   * ITAE (Integral von t*|e(t)|) aus der VOLLEN Rechnung, mit der
   * Trapezregel auf dem festen Zeitraster der Simulation aufsummiert - nicht
   * aus der fuer die Anzeige ausgeduennten Kurve, die wuerde das Integral
   * verfaelschen.
   */
  itae: number
  /** Groesster Betrag der Stellgroesse ueber die volle Rechnung. */
  uMax: number
  /**
   * Anteil der Simulationsdauer (0..1), in dem die Stellgroesse begrenzt war
   * (u_unclamped != u_applied). 0, wenn die Begrenzung aus ist oder nie
   * gegriffen hat.
   */
  saettigungsAnteil: number
  /** Meldungen, die in der Oberflaeche sichtbar werden sollen */
  hinweise: string[]
}
