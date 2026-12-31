// Praxisbeispiele fuer den Regelkreis: welche Groesse wird geregelt?
// "Allgemein" rechnet in Volt wie im Unterricht und steht nicht in dieser Liste.
// Die Werte sind frei gewaehlte, plausible Beispiele - keine Anlagendaten.

import type { Block, Feldinfo, Regler } from './modell'
import { START_REGLER } from './modell'

export type GroessenId = 'allg' | 'temp' | 'stand' | 'dreh' | 'druck'

export interface Einheiten {
  /** Regel- und Fuehrungsgroesse */
  x: string
  /** Stell- und Stoergroesse */
  y: string
}

export const VOLT: Einheiten = { x: 'V', y: 'V' }

export interface Praxis {
  name: string
  einheit: Einheiten
  /** Namen der Bloecke im Wirkungsplan */
  anlage: string
  steller: string
  stellglied: string
  messglied: string
  stoerung: string
  bloecke: Omit<Block, 'id'>[]
  regler: Regler
  sollwert: number
  /** Bereich fuer Sollwert und Offset */
  soll: Pick<Feldinfo, 'min' | 'max' | 'schritt'>
  /** Simulationsdauer in s */
  dauer: number
}

const pi = (kp: number, tn: number): Regler => ({ ...START_REGLER, kp, tn })

export const PRAXIS: Record<Exclude<GroessenId, 'allg'>, Praxis> = {
  temp: {
    name: 'Temperatur (Heizung)', einheit: { x: '°C', y: '%' },
    anlage: 'Raum', steller: 'Antrieb', stellglied: 'Heizventil', messglied: 'Fühler', stoerung: 'Fenster auf',
    bloecke: [{ art: 'Tt', tt: 5 }, { art: 'PT2', k: 0.8, t1: 60, t2: 20 }],
    regler: pi(3, 80), sollwert: 50, soll: { min: 0, max: 100, schritt: 1 }, dauer: 600,
  },
  stand: {
    name: 'Füllstand (Tank)', einheit: { x: 'cm', y: '%' },
    anlage: 'Tank', steller: 'Antrieb', stellglied: 'Zulaufventil', messglied: 'Drucksensor', stoerung: 'Abfluss',
    bloecke: [{ art: 'PT1', k: 1, t: 3 }, { art: 'I', ti: 20 }],
    regler: pi(1, 80), sollwert: 40, soll: { min: 0, max: 100, schritt: 1 }, dauer: 500,
  },
  dreh: {
    name: 'Drehzahl (Motor)', einheit: { x: '1/min', y: '%' },
    anlage: 'Motor', steller: 'PWM', stellglied: 'Leistungsteil', messglied: 'Tacho', stoerung: 'Last',
    bloecke: [{ art: 'PT2', k: 30, t1: 0.8, t2: 0.2 }],
    regler: pi(0.08, 0.9), sollwert: 1500, soll: { min: 0, max: 3000, schritt: 10 }, dauer: 10,
  },
  druck: {
    name: 'Druck (Kessel)', einheit: { x: 'bar', y: '%' },
    anlage: 'Kessel', steller: 'Stellantrieb', stellglied: 'Regelventil', messglied: 'Manometer', stoerung: 'Entnahme',
    bloecke: [{ art: 'Tt', tt: 2 }, { art: 'PT1', k: 0.1, t: 8 }],
    regler: pi(12, 9), sollwert: 5, soll: { min: 0, max: 10, schritt: 0.1 }, dauer: 100,
  },
}
