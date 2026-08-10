// Startpunkte statt leerer Werkstatt.
//
// Wer die App zum ersten Mal oeffnet, weiss nicht, welche Zahlen ein
// sinnvolles System ergeben. Ein Klick auf ein Beispiel setzt Strecke, Regler
// und Sollwert auf etwas, das erkennbar etwas darstellt - danach veraendert
// man etwas Bestehendes, statt bei null anzufangen.
//
// Die Werte sind gegen den Rechenkern geprueft (siehe beispiele.test.ts):
// alle drei starten stabil und eingeschwungen.

import type { ReglerParameter, Streckenblock } from '../rechnen/typen'

export interface Beispiel {
  schluessel: string
  name: string
  /** Ein Satz darueber, was man an diesem Beispiel sieht - als Titel am Knopf. */
  beschreibung: string
  strecke: Streckenblock[]
  regler: ReglerParameter
  sollwert: number
}

export const BEISPIELE: Beispiel[] = [
  {
    schluessel: 'heizung',
    name: 'Heizung',
    beschreibung:
      'Traege Strecke mit Verzugszeit. Auf P umschalten zeigt die bleibende Regelabweichung, ' +
      'die der I-Anteil hier wegraeumt.',
    strecke: [
      { id: 'heizung-1', art: 'PT1', k: 2, t1: 120 },
      { id: 'heizung-2', art: 'Totzeit', tt: 20 },
    ],
    regler: { typ: 'PI', kp: 1, tn: 60, tv: 5, n: 10 },
    sollwert: 1,
  },
  {
    schluessel: 'motor',
    name: 'Motordrehzahl',
    beschreibung:
      'Schnelle Strecke mit unterlagertem Stromregelkreis. Hier bleiben auch grosse ' +
      'Verstaerkungen stabil.',
    strecke: [
      { id: 'motor-1', art: 'PT1', k: 1.5, t1: 0.3 },
      { id: 'motor-2', art: 'PT1', k: 1, t1: 0.05 },
    ],
    regler: { typ: 'PI', kp: 2, tn: 0.3, tv: 0.05, n: 10 },
    sollwert: 1,
  },
  {
    schluessel: 'lehrbuch',
    name: 'Lehrbuch-Strecke',
    beschreibung:
      'Drei PT1-Glieder in Reihe mit P-Regler bei Kp = 4 - dem halben Kkrit von 8. ' +
      'Die Strecke, an der Ziegler-Nichols durchgerechnet wird.',
    strecke: [
      { id: 'lehrbuch-1', art: 'PT1', k: 1, t1: 1 },
      { id: 'lehrbuch-2', art: 'PT1', k: 1, t1: 1 },
      { id: 'lehrbuch-3', art: 'PT1', k: 1, t1: 1 },
    ],
    regler: { typ: 'P', kp: 4, tn: 3, tv: 0.5, n: 10 },
    sollwert: 1,
  },
]

/**
 * Frische Kopie der Bloecke eines Beispiels. Die Vorlage selbst darf nie in
 * den Zustand wandern - sonst zeigt ein zweiter Klick auf dasselbe Beispiel
 * die inzwischen verstellten Werte statt der Vorlage.
 */
export function bloeckeVon(beispiel: Beispiel): Streckenblock[] {
  return beispiel.strecke.map((block) => ({ ...block }))
}
