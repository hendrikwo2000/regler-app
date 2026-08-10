// Eingaben in Zahlenfeldern deuten und zurueckschreiben.
//
// Getrennt von den Komponenten, weil genau hier der Fehler sass, der beim
// Bedienen am meisten gestoert hat: Number('') ist 0, und ein Feld, das beim
// Loeschen des letzten Zeichens auf den Mindestwert springt, laesst sich nicht
// neu betippen.

/**
 * Eingabetext als Zahl - oder null, wenn daraus (noch) keine Zahl wird.
 *
 * null heisst ausdruecklich "nicht uebernehmen", nicht "null". Angefangene
 * Eingaben wie "-" oder "0," gehoeren dazu: sie sind ein Zwischenschritt auf
 * dem Weg zu "-2" oder "0,5" und duerfen den Wert noch nicht veraendern.
 */
export function alsZahl(roh: string): number | null {
  const bereinigt = roh.trim().replace(',', '.')
  // Number('') ist 0 und Number('0.') ist 0 - beides sind aber angefangene
  // Eingaben, keine Werte. Erst danach entscheidet Number selbst.
  if (bereinigt === '' || bereinigt === '-' || bereinigt.endsWith('.')) return null
  const wert = Number(bereinigt)
  return Number.isFinite(wert) ? wert : null
}

/** Zahl fuer die Anzeige im Feld: deutsches Komma, keine Tausenderpunkte. */
export function formatiereZahl(wert: number): string {
  return wert.toLocaleString('de-DE', { maximumFractionDigits: 4, useGrouping: false })
}
