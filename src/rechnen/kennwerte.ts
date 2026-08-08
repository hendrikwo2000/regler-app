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
  /**
   * Zeit vom ersten Erreichen 10 % bis zum ersten Erreichen 90 % des Hubs
   * (Beharrungswert - Startwert). Getrennt von der Anregelzeit zu verstehen:
   * die Anregelzeit misst den Eintritt ins Toleranzband, die Anstiegszeit
   * die reine Anstiegsflanke am Anfang.
   */
  anstiegszeit: number | null
  /** w - y(unendlich) */
  bleibendeRegelabweichung: number
  /** halbe Bandbreite in Einheiten von y */
  bandbreite: number
  /** verwendetes Toleranzband, z. B. 0,05 */
  toleranz: number
  /** Kurve steht am Ende ruhig - sonst sind die Werte nur Schaetzungen */
  eingeschwungen: boolean
  /** ITAE aus der vollen Rechnung, null wenn nicht mitgegeben. */
  itae: number | null
  /** Groesster Betrag der Stellgroesse aus der vollen Rechnung, null wenn nicht mitgegeben. */
  uMax: number | null
  /** Anteil der Simulationsdauer (0..1) in Saettigung. 0, wenn die Begrenzung aus ist. */
  saettigungsAnteil: number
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

/** Lineare Interpolation des Zeitpunkts, an dem y die Schwelle kreuzt. */
function schwellenZeit(t: Float64Array, y: Float64Array, index: number, schwelle: number): number {
  if (index <= 0) return t[0]
  const vorher = y[index - 1]
  const jetzt = y[index]
  const spanne = jetzt - vorher
  if (Math.abs(spanne) < 1e-15) return t[index]
  const anteil = (schwelle - vorher) / spanne
  const begrenzt = Math.min(1, Math.max(0, anteil))
  return t[index - 1] + begrenzt * (t[index] - t[index - 1])
}

/**
 * Zeit vom ersten Erreichen 10 % bis zum ersten Erreichen 90 % des Hubs
 * (yEnd - yStart). null, wenn der Hub praktisch null ist oder eine der
 * beiden Schwellen nie erreicht wird.
 */
function anstiegszeitBerechnen(t: Float64Array, y: Float64Array, yEnd: number): number | null {
  const yStart = y[0]
  const hub = yEnd - yStart
  if (Math.abs(hub) < 1e-9) return null
  const steigt = hub > 0
  const schwelle10 = yStart + 0.1 * hub
  const schwelle90 = yStart + 0.9 * hub

  let t10: number | null = null
  let t90: number | null = null
  for (let i = 0; i < y.length; i++) {
    if (t10 === null && (steigt ? y[i] >= schwelle10 : y[i] <= schwelle10)) {
      t10 = schwellenZeit(t, y, i, schwelle10)
    }
    if (t10 !== null && t90 === null && (steigt ? y[i] >= schwelle90 : y[i] <= schwelle90)) {
      t90 = schwellenZeit(t, y, i, schwelle90)
      break
    }
  }
  if (t10 === null || t90 === null) return null
  return Math.max(0, t90 - t10)
}

/**
 * @param yEndVorgabe Beharrungswert aus der vollen Rechnung. Die uebergebene
 *   Kurve ist fuer die Anzeige zugeschnitten; ihr eigenes Ende ist als
 *   Endwert nur die zweitbeste Quelle.
 * @param itaeVorgabe ITAE aus der vollen Rechnung (siehe kreis.ts) - auf der
 *   fuer die Anzeige ausgeduennten Kurve waere das Integral verfaelscht.
 * @param uMaxVorgabe |u|_max aus der vollen Rechnung, aus demselben Grund.
 * @param saettigungsAnteilVorgabe Saettigungsanteil aus der vollen Rechnung.
 */
export function berechneKennwerte(
  t: Float64Array,
  y: Float64Array,
  sollwert: number,
  toleranz = 0.05,
  yEndVorgabe?: number,
  itaeVorgabe?: number,
  uMaxVorgabe?: number,
  saettigungsAnteilVorgabe = 0,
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

  const anstiegszeit = anstiegszeitBerechnen(t, y, yEnd)

  return {
    yEnd,
    yExtrem,
    tExtrem,
    ueberschwingen,
    anregelzeit,
    ausregelzeit,
    anstiegszeit,
    bleibendeRegelabweichung: sollwert - yEnd,
    bandbreite,
    toleranz,
    eingeschwungen,
    itae: itaeVorgabe !== undefined && Number.isFinite(itaeVorgabe) ? itaeVorgabe : null,
    uMax: uMaxVorgabe !== undefined && Number.isFinite(uMaxVorgabe) ? uMaxVorgabe : null,
    saettigungsAnteil: saettigungsAnteilVorgabe,
  }
}
