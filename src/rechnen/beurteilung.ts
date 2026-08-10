// Ein bis zwei Saetze, die die Sprungantwort in Worten beurteilen.
//
// Die Kennwerttafel sagt, WAS herauskommt - dieser Satz sagt, ob das gut ist.
// Bewusst ohne Stellbefehl ("Kp verkleinern"): solche Faustregeln stimmen
// nicht in jeder Lage, und ein falscher Rat faellt auf die App zurueck.
//
// Reine Funktion ohne React und ohne Seiteneffekte, damit jeder Fall einzeln
// pruefbar bleibt.

import type { Kennwerte } from './kennwerte'
import type { Begrenzung, Simulationsergebnis } from './typen'

/** Ab dieser bleibenden Regelabweichung (Anteil des Sollwerts) wird sie erwaehnt. */
const ABWEICHUNG_SCHWELLE = 0.02
/** Ab diesem Saettigungsanteil gilt die Stellgroesse als dauerhaft am Anschlag. */
const SAETTIGUNG_SCHWELLE = 0.9
/** Ueberschwingen ab hier gilt als kraeftig, darunter bis UE_MERKLICH als merklich. */
const UE_KRAEFTIG = 25
const UE_MERKLICH = 8

function zahl(x: number, stellen: number): string {
  return x.toLocaleString('de-DE', {
    minimumFractionDigits: stellen,
    maximumFractionDigits: stellen,
  })
}

/** Zeitangabe: unter einer Sekunde zwei Nachkommastellen, darueber eine. */
function sekunden(x: number): string {
  return `${zahl(x, Math.abs(x) < 1 ? 2 : 1)} s`
}

function prozent(x: number): string {
  return `${zahl(x, 1)} %`
}

function wert(x: number): string {
  return zahl(x, Math.abs(x) < 10 ? 2 : 1)
}

/** Ohne Ausregelzeit steht statt der Zeitangabe immer derselbe Ersatzsatzteil. */
const NICHT_ZUR_RUHE = 'kommt im Zeitfenster nicht zur Ruhe'

/** "braucht 14,3 s, bis es steht" - als Fortsetzung von "... und". */
function brauchtBisEsSteht(ausregelzeit: number | null): string {
  return ausregelzeit === null ? NICHT_ZUR_RUHE : `braucht ${sekunden(ausregelzeit)}, bis es steht`
}

/** "steht nach 233,7 s" - als eigenstaendiger Satzteil. */
function stehtNach(ausregelzeit: number | null): string {
  return ausregelzeit === null ? NICHT_ZUR_RUHE : `steht nach ${sekunden(ausregelzeit)}`
}

/**
 * Klartext-Beurteilung der aktuellen Kurve.
 *
 * Zuerst kommen die Faelle, bei denen jede weitere Zahl in die Irre fuehren
 * wuerde (kein Sprung, keine Stellgroesse, instabil, noch nicht eingeschwungen,
 * dauerhaft am Anschlag) - dort steht genau ein Satz. Sonst setzt sich die
 * Aussage aus bleibender Regelabweichung und Einschwingverhalten zusammen.
 */
export function beurteile(
  kennwerte: Kennwerte,
  ergebnis: Simulationsergebnis,
  begrenzung?: Begrenzung,
  /** Nur beim abtastenden Schrittregler gesetzt - dann ist das Totband die Ursache. */
  schrittregler?: { totband: number },
): string {
  const w = ergebnis.sollwert

  if (w === 0) {
    return 'Kein Sollwertsprung eingestellt - es gibt nichts zu regeln.'
  }

  // Faengt Kp = 0 ebenso ab wie einen I-Regler ohne Tn oder einen D-Regler
  // ohne Tv. Ohne das meldet die Kennwerttafel hier "Anregelzeit 0,000 s",
  // weil die Kurve das Toleranzband um y(unendlich) = 0 nie verlaesst.
  if (kennwerte.uMax === 0) {
    return 'Der Regler gibt keine Stellgroesse aus - die Regelgroesse bleibt bei null.'
  }

  if (ergebnis.instabil) {
    return 'Der Kreis ist instabil - die Regelgroesse laeuft weg statt sich einzupendeln.'
  }

  if (!ergebnis.eingeschwungen) {
    return (
      'Die Kurve steht am Ende noch nicht still. Die Kennwerte sind deshalb nur geschaetzt - ' +
      'erhoehe die Dauer rechts oberhalb des Diagramms.'
    )
  }

  if (kennwerte.saettigungsAnteil > SAETTIGUNG_SCHWELLE && begrenzung?.aktiv) {
    const name = w >= 0 ? 'u_max' : 'u_min'
    const anschlag = w >= 0 ? begrenzung.uMax : begrenzung.uMin
    return (
      `Die Stellgroesse haengt am Anschlag ${name} = ${wert(anschlag)}. ` +
      'Der Kreis kann den Sollwert damit nicht erreichen.'
    )
  }

  const saetze: string[] = []

  const abweichung = kennwerte.bleibendeRegelabweichung
  if (Math.abs(abweichung) > ABWEICHUNG_SCHWELLE * Math.abs(w)) {
    // Gleiches Vorzeichen wie der Sollwert heisst: die Regelgroesse bleibt
    // hinter ihm zurueck. Das gilt fuer negative Sprunghoehen genauso.
    const bleibtZurueck = abweichung * w > 0
    // Passt die Abweichung ins Totband, ist sie dessen Folge - dann waere
    // "ohne I-Anteil" die falsche Begruendung: der Schrittregler integriert
    // ja, er hoert nur innerhalb des Bandes damit auf.
    const ausTotband =
      schrittregler !== undefined && Math.abs(abweichung) <= schrittregler.totband
    saetze.push(
      `Bleibt ${wert(Math.abs(abweichung))} ${bleibtZurueck ? 'unter' : 'ueber'} dem Sollwert stehen - ` +
        (ausTotband
          ? `das ist das Totband von ±${wert(schrittregler!.totband)}, innerhalb dessen der Regler nichts tut.`
          : 'ohne I-Anteil verschwindet das nicht.'),
    )
  }

  const ue = kennwerte.ueberschwingen
  if (ue !== null && ue > UE_KRAEFTIG) {
    saetze.push(
      `Schwingt kraeftig ueber (${prozent(ue)}) und ${brauchtBisEsSteht(kennwerte.ausregelzeit)} - ` +
        'fuer die meisten Anwendungen zu unruhig.',
    )
  } else if (ue !== null && ue > UE_MERKLICH) {
    saetze.push(`Schwingt merklich ueber (${prozent(ue)}), ${stehtNach(kennwerte.ausregelzeit)}.`)
  } else if (saetze.length === 0) {
    saetze.push(`Regelt ruhig ein und ${stehtNach(kennwerte.ausregelzeit)}, praktisch ohne Ueberschwingen.`)
  }

  return saetze.join(' ')
}
