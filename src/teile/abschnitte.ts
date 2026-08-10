// Welche Abschnitte der Oberflaeche aufgeklappt sind.
//
// Die Oberflaeche zeigte frueher alles gleichzeitig - 61 Bedienelemente auf
// einmal. Jetzt bleibt jeder Bereich als Zeile mit Ueberschrift sichtbar, die
// selteneren sind zugeklappt. Was offen war, soll ein Neuladen ueberstehen.
//
// Lesen und Schreiben sind reine Funktionen ueber Text, damit sie ohne
// Browser pruefbar sind; der Zugriff auf den localStorage liegt gekapselt im
// Hook darunter.

import { useCallback, useState } from 'react'

export type AbschnittsSchluessel =
  | 'stoerung'
  | 'begrenzung'
  | 'digital'
  | 'einstellregeln'
  | 'vergleich'
  | 'export'
  | 'weitereKennwerte'
  | 'feineinstellung'

export type Klappzustand = Record<AbschnittsSchluessel, boolean>

/** Beim ersten Besuch sind Regelstrecke und Regler offen, alles Weitere zu. */
export const VOREINSTELLUNG: Klappzustand = {
  stoerung: false,
  begrenzung: false,
  digital: false,
  einstellregeln: false,
  vergleich: false,
  export: false,
  weitereKennwerte: false,
  feineinstellung: false,
}

const SPEICHERSCHLUESSEL = 'regler-abschnitte'

/**
 * Gespeicherten Zustand einlesen. Alles, was nicht genau passt - kaputtes
 * JSON, fremde Schluessel, falsche Typen - faellt auf die Voreinstellung
 * zurueck, statt die Oberflaeche in einen unbedienbaren Zustand zu bringen.
 */
export function liesZustand(roh: string | null): Klappzustand {
  const zustand = { ...VOREINSTELLUNG }
  if (!roh) return zustand
  let gelesen: unknown
  try {
    gelesen = JSON.parse(roh)
  } catch {
    return zustand
  }
  if (typeof gelesen !== 'object' || gelesen === null || Array.isArray(gelesen)) return zustand
  for (const schluessel of Object.keys(VOREINSTELLUNG) as AbschnittsSchluessel[]) {
    const wert = (gelesen as Record<string, unknown>)[schluessel]
    if (typeof wert === 'boolean') zustand[schluessel] = wert
  }
  return zustand
}

export function schreibZustand(zustand: Klappzustand): string {
  return JSON.stringify(zustand)
}

function lade(): Klappzustand {
  try {
    return liesZustand(localStorage.getItem(SPEICHERSCHLUESSEL))
  } catch {
    // Privater Modus oder abgeschaltete Speicherung - dann eben ohne Gedaechtnis.
    return { ...VOREINSTELLUNG }
  }
}

/** Merkt sich den Zustand und gibt ihn weiter. Nicht speichern zu koennen ist
 *  kein Grund, die Bedienung zu verweigern. */
function speichere(zustand: Klappzustand): Klappzustand {
  try {
    localStorage.setItem(SPEICHERSCHLUESSEL, schreibZustand(zustand))
  } catch {
    // absichtlich still
  }
  return zustand
}

/**
 * Klappzustand samt Speicherung. `oeffne` klappt gezielt auf, ohne etwas
 * zuzuklappen - dafuer, dass die Feineinstellung von selbst aufgeht, sobald
 * ein Regler mit D-Anteil gewaehlt wird.
 */
export function useAbschnitte() {
  const [zustand, setZustand] = useState<Klappzustand>(lade)

  const schalte = useCallback(
    (schluessel: AbschnittsSchluessel) =>
      setZustand((alt) => speichere({ ...alt, [schluessel]: !alt[schluessel] })),
    [],
  )

  const oeffne = useCallback(
    (schluessel: AbschnittsSchluessel) =>
      setZustand((alt) => (alt[schluessel] ? alt : speichere({ ...alt, [schluessel]: true }))),
    [],
  )

  return { zustand, schalte, oeffne }
}
