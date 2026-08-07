// Kennwerte der Sprungantwort.
//
// Das Toleranzband bezieht sich auf den Beharrungswert y(unendlich), wie in
// den gaengigen Lehrbuechern. Ist der Beharrungswert praktisch null, wird
// ersatzweise der Sollwert als Bezug genommen, damit die Werte nicht
// unbrauchbar werden.

export interface Kennwerte {
  /** Beharrungswert y(unendlich) */
  yEnd: number
  /** groesster Ausschlag in Sprungrichtung */
  yExtrem: number
  /** Zeitpunkt des groessten Ausschlags */
  tExtrem: number
  /** Ueberschwingweite in Prozent, null wenn nicht bestimmbar */
  ueberschwingen: number | null
  /** erstes Erreichen des Toleranzbands */
  anregelzeit: number | null
  /** ab hier bleibt die Kurve im Toleranzband */
  ausregelzeit: number | null
  /** w - y(unendlich) */
  bleibendeRegelabweichung: number
  /** halbe Bandbreite in Einheiten von y */
  bandbreite: number
  /** verwendetes Toleranzband, z. B. 0,05 */
  toleranz: number
  /** Kurve steht am Ende ruhig - sonst sind die Werte nur Schaetzungen */
  eingeschwungen: boolean
}

/** Mittelwert der letzten Prozent der Kurve als Beharrungswert. */
function endwert(y: Float64Array, anteil = 0.02): number {
  const von = Math.max(0, y.length - Math.max(1, Math.round(y.length * anteil)))
  let summe = 0
  for (let i = von; i < y.length; i++) summe += y[i]
  return summe / (y.length - von)
}

/** Lineare Interpolation des Zeitpunkts, an dem |y - yEnd| die Bandgrenze kreuzt. */
function kreuzung(
  t: Float64Array,
  y: Float64Array,
  index: number,
  yEnd: number,
  bandbreite: number,
): number {
  if (index <= 0) return t[0]
  const vorher = Math.abs(y[index - 1] - yEnd)
  const jetzt = Math.abs(y[index] - yEnd)
  const spanne = vorher - jetzt
  if (Math.abs(spanne) < 1e-15) return t[index]
  const anteil = (vorher - bandbreite) / spanne
  const begrenzt = Math.min(1, Math.max(0, anteil))
  return t[index - 1] + begrenzt * (t[index] - t[index - 1])
}

/**
 * @param yEndVorgabe Beharrungswert aus der vollen Rechnung. Die uebergebene
 *   Kurve ist fuer die Anzeige zugeschnitten; ihr eigenes Ende ist als
 *   Endwert nur die zweitbeste Quelle.
 */
export function berechneKennwerte(
  t: Float64Array,
  y: Float64Array,
  sollwert: number,
  toleranz = 0.05,
  yEndVorgabe?: number,
): Kennwerte {
  const yEnd = yEndVorgabe !== undefined && Number.isFinite(yEndVorgabe) ? yEndVorgabe : endwert(y)
  const bezug = Math.abs(yEnd) > 1e-9 ? Math.abs(yEnd) : Math.abs(sollwert) || 1
  const bandbreite = toleranz * bezug

  // Ausschlag in Sprungrichtung: bei negativem Sollwert zaehlt das Minimum.
  const nachOben = (yEnd !== 0 ? yEnd : sollwert) >= 0
  let yExtrem = y[0]
  let tExtrem = t[0]
  for (let i = 0; i < y.length; i++) {
    if (nachOben ? y[i] > yExtrem : y[i] < yExtrem) {
      yExtrem = y[i]
      tExtrem = t[i]
    }
  }

  let ueberschwingen: number | null = null
  if (Math.abs(yEnd) > 1e-9) {
    const wert = ((yExtrem - yEnd) / yEnd) * 100
    ueberschwingen = Math.max(0, wert)
  }

  let anregelzeit: number | null = null
  for (let i = 0; i < y.length; i++) {
    if (Math.abs(y[i] - yEnd) <= bandbreite) {
      anregelzeit = kreuzung(t, y, i, yEnd, bandbreite)
      break
    }
  }

  let letzterAusserhalb = -1
  for (let i = 0; i < y.length; i++) {
    if (Math.abs(y[i] - yEnd) > bandbreite) letzterAusserhalb = i
  }
  let ausregelzeit: number | null
  if (letzterAusserhalb < 0) {
    ausregelzeit = t[0]
  } else if (letzterAusserhalb >= y.length - 1) {
    ausregelzeit = null
  } else {
    ausregelzeit = kreuzung(t, y, letzterAusserhalb + 1, yEnd, bandbreite)
  }

  const pruefVon = Math.floor(y.length * 0.8)
  let eingeschwungen = y.length >= 10
  for (let i = pruefVon; i < y.length; i++) {
    if (Math.abs(y[i] - yEnd) > 0.005 * bezug) {
      eingeschwungen = false
      break
    }
  }

  return {
    yEnd,
    yExtrem,
    tExtrem,
    ueberschwingen,
    anregelzeit,
    ausregelzeit,
    bleibendeRegelabweichung: sollwert - yEnd,
    bandbreite,
    toleranz,
    eingeschwungen,
  }
}
