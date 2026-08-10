// Geschlossener Regelkreis: Schrittweite und Dauer waehlen, integrieren,
// Ergebnis fuer die Anzeige zuschneiden.

import { erzeugeRk4Puffer, rk4Schritt } from './solver'
import {
  REGLER_ZUSTAENDE,
  filterzeit,
  hatDAnteil,
  hatIAnteil,
  istSchrittregler,
  reglerAbleitung,
  stellgroesse,
} from './regler'
import { naechsteStellgroesse } from './abtastregler'
import { Streckenkette } from './strecke'
import type {
  Begrenzung,
  ReglerParameter,
  Schrittreglervorgabe,
  Simulationsergebnis,
  Simulationsvorgabe,
  Stoergroesse,
  Streckenblock,
} from './typen'

/**
 * Ob die Stellgroesse gerade so weit ausschlagen will, dass sie die
 * Begrenzung in Richtung noch tieferer Saettigung verlassen wuerde - die
 * Bedingung der Conditional Integration (Anti-Windup): nur dann friert der
 * I-Anteil ein, sonst wuerde er normal weiterlaufen (auch im Grenzbereich).
 */
function friertIntegratorEin(uUnclamped: number, e: number, begrenzung: Begrenzung | undefined): boolean {
  if (!begrenzung?.aktiv) return false
  return (uUnclamped > begrenzung.uMax && e > 0) || (uUnclamped < begrenzung.uMin && e < 0)
}

/** Stellgroesse auf u_min/u_max begrenzen - ohne aktive Begrenzung unveraendert. */
function begrenzeStellgroesse(u: number, begrenzung: Begrenzung | undefined): number {
  if (!begrenzung?.aktiv) return u
  return Math.min(begrenzung.uMax, Math.max(begrenzung.uMin, u))
}

/** Stoergroesse z(t): 0 vor tz, danach dz - 0, wenn keine Stoerung vorgegeben ist. */
function stoerwert(zeitIndex: number, schrittweite: number, stoerung: Stoergroesse | undefined): number {
  if (!stoerung || stoerung.dz === 0) return 0
  return zeitIndex * schrittweite >= stoerung.tz ? stoerung.dz : 0
}

/** Obergrenze der Rechenschritte je Lauf. Darueber wird die Schrittweite angehoben. */
export const MAX_SCHRITTE = 300_000
/** Punkte, auf die das Ergebnis fuer die Anzeige ausgeduennt wird. */
export const ZIELPUNKTE = 2000
/** Ab diesem Betrag gilt der Kreis als weggelaufen. */
export const INSTABIL_SCHWELLE = 1e6
/** So oft darf die Simulationsdauer verdoppelt werden, bis die Kurve steht. */
const MAX_VERLAENGERUNGEN = 6

/**
 * Alle im System vorkommenden Zeitkonstanten groesser null.
 * Grundlage der Schrittweitenwahl.
 */
export function zeitkonstanten(
  strecke: Streckenblock[],
  regler: ReglerParameter,
  geschlossen: boolean,
): number[] {
  const werte: number[] = []
  for (const b of strecke) {
    if (b.art === 'PT1') werte.push(b.t1)
    else if (b.art === 'PT2') werte.push(b.t)
    else werte.push(b.tt)
  }
  if (geschlossen) {
    if (hatIAnteil(regler)) werte.push(regler.tn)
    if (hatDAnteil(regler)) {
      werte.push(regler.tv)
      werte.push(filterzeit(regler))
    }
  }
  return werte.filter((w) => w > 0 && Number.isFinite(w))
}

/**
 * Schrittweite: die schnellste Bewegung des Systems wird in 50 Schritte
 * zerlegt.
 *
 * Schnellste Bewegung ist entweder die kleinste Zeitkonstante selbst oder -
 * im geschlossenen Kreis - die traegste Zeitkonstante geteilt durch die
 * Kreisverstaerkung: eine PT1-Strecke mit P-Regler hat die
 * Ersatzzeitkonstante T1/(1+Kp*Ks). Ohne diesen zweiten Teil waere die
 * Schrittweite bei grossem Kp groesser als das, was sie aufloesen soll;
 * ohne den ersten waere sie unnoetig fein, sobald ohnehin schon eine kleine
 * Zeitkonstante im System steckt (etwa der Filter des D-Anteils).
 */
export function waehleSchrittweite(
  strecke: Streckenblock[],
  regler: ReglerParameter,
  geschlossen: boolean,
  schrittregler?: Schrittreglervorgabe,
): number {
  const werte = zeitkonstanten(strecke, regler, geschlossen)
  let h: number
  if (werte.length === 0) {
    h = 0.001
  } else {
    const kleinste = Math.min(...werte)
    const groesste = Math.max(...werte)
    const ks = Math.abs(streckenverstaerkung(strecke))
    // Der Schrittregler hat keine Verstaerkung im Sinne von Kp - seine
    // Stellgeschwindigkeit steckt in den Schrittweiten. Kp wuerde die
    // Schrittweite hier ohne Grund verkleinern.
    const faktor = geschlossen && !istSchrittregler(regler) ? 1 + Math.abs(regler.kp) * ks : 1
    h = Math.min(kleinste, groesste / faktor) / 50
  }

  // Der Regeltakt muss ein ganzzahliges Vielfaches der Rechenschrittweite
  // sein, sonst faellt ein Taktpunkt zwischen zwei Stuetzstellen und das
  // Halteglied schaltet zum falschen Zeitpunkt. Mindestens zehn Rechen-
  // schritte je Takt, damit die Strecke dazwischen sauber aufgeloest ist.
  if (geschlossen && istSchrittregler(regler) && schrittregler && schrittregler.takt > 0) {
    const jeTakt = Math.max(10, Math.ceil(schrittregler.takt / h))
    h = schrittregler.takt / jeTakt
  }
  return h
}

/**
 * Charakteristische Ausgleichszeit eines Blocks - Grundlage fuer die
 * Simulationsdauer.
 */
function charakteristischeZeit(b: Streckenblock): number {
  if (b.art === 'PT1') return b.t1
  if (b.art === 'Totzeit') return b.tt
  const d = Math.max(0.01, b.d)
  return d >= 1 ? b.t * (d + Math.sqrt(d * d - 1)) : b.t / d
}

/**
 * Grosszuegige Obergrenze der Simulationsdauer.
 *
 * Mit Stoergroessensprung muss die Dauer mindestens bis tz reichen, dazu noch
 * einmal so viel Zeit wie fuer den Fuehrungssprung selbst - sonst kann die
 * "eingeschwungen"-Erkennung die Rechnung schon fuer fertig halten, bevor die
 * Stoerung ueberhaupt eintritt, und der Sprung faellt aus der Kurve heraus.
 */
export function waehleDauer(
  strecke: Streckenblock[],
  regler: ReglerParameter,
  geschlossen: boolean,
  stoerung?: Stoergroesse,
  schrittregler?: Schrittreglervorgabe,
  sollwert = 1,
): number {
  const summe = strecke.reduce((s, b) => s + charakteristischeZeit(b), 0)
  let dauer = 10 * summe
  if (geschlossen && hatIAnteil(regler)) dauer += 5 * regler.tn

  // Der Schrittregler kann viel traeger sein als die Strecke: seine Dauer
  // steckt nicht in Zeitkonstanten, sondern im Stellweg geteilt durch die
  // Stellgeschwindigkeit. Bei der Lueftersteuerung sind das ueber eine
  // Sekunde, waehrend die Strecke in 10 ms steht - ohne diesen Teil wuerde
  // die Kurve mitten im Hochlauf abgeschnitten.
  if (geschlossen && istSchrittregler(regler) && schrittregler && schrittregler.takt > 0) {
    const ks = Math.abs(streckenverstaerkung(strecke))
    const stellweg = ks > 1e-12 ? Math.abs(sollwert - schrittregler.startwert * ks) / ks : 0
    const langsamste = Math.max(1e-9, schrittregler.schritt1)
    // Mit der langsamsten Stufe gerechnet - eine Obergrenze, die immer reicht.
    dauer = Math.max(dauer, (stellweg / langsamste) * schrittregler.takt + 10 * summe)
  }

  dauer = Math.max(dauer, 0.05)
  if (geschlossen && stoerung && stoerung.dz !== 0 && stoerung.tz > 0) {
    dauer = Math.max(dauer, stoerung.tz + dauer)
  }
  return dauer
}

interface RohErgebnis {
  t: Float64Array
  y: Float64Array
  u: Float64Array
  e: Float64Array
  instabil: boolean
  /** ITAE der vollen Rechnung, siehe Kommentar an Simulationsergebnis.itae. */
  itae: number
  /** Groesster Betrag der Stellgroesse der vollen Rechnung. */
  uMax: number
  /** Saettigungsanteil der vollen Rechnung, siehe Simulationsergebnis.saettigungsAnteil. */
  saettigungsAnteil: number
}

function integriere(
  kette: Streckenkette,
  regler: ReglerParameter,
  sollwert: number,
  geschlossen: boolean,
  schrittweite: number,
  schritte: number,
  begrenzung: Begrenzung | undefined,
  stoerung: Stoergroesse | undefined,
  schrittregler: Schrittreglervorgabe | undefined,
): RohErgebnis {
  const groesse = REGLER_ZUSTAENDE + kette.zustandsGroesse
  const x = new Float64Array(groesse)
  const puffer = erzeugeRk4Puffer(groesse)

  // Abtastender Betrieb: die Stellgroesse wird nur an den Taktpunkten neu
  // bestimmt und dazwischen gehalten (Halteglied). Die Strecke sieht damit
  // waehrend eines ganzen RK4-Schritts denselben Wert - auch an den
  // Zwischenstufen, sonst waere es kein Halteglied.
  const abtastend = geschlossen && istSchrittregler(regler) && !!schrittregler
  const schritteJeTakt = abtastend
    ? Math.max(1, Math.round(schrittregler!.takt / schrittweite))
    : 0
  let uGehalten = abtastend ? begrenzeStellgroesse(schrittregler!.startwert, begrenzung) : 0

  const t = new Float64Array(schritte + 1)
  const y = new Float64Array(schritte + 1)
  const u = new Float64Array(schritte + 1)
  const e = new Float64Array(schritte + 1)

  // Der Ausgang der Kette haengt nur von Zustaenden und Totzeitspeicher ab,
  // nie vom aktuellen Eingang (jeder Block ist verzoegernd oder eine reine
  // Laufzeit). Deshalb darf er mit Eingang 0 vorab bestimmt werden - das
  // loest die Reihenfolge "erst y, daraus e und u, damit die Ableitungen".
  const ausgang = (zeitIndex: number, zustand: Float64Array): number =>
    kette.durchlauf(zeitIndex, zustand, REGLER_ZUSTAENDE, 0, null, 0)

  // Begrenzung und Anti-Windup gelten an jeder RK4-Zwischenstufe, nicht nur
  // an den aufgezeichneten Rasterpunkten - sonst saehe die Strecke zwischen
  // zwei Schritten kurz eine Stellgroesse ausserhalb ihrer Grenzen. Die
  // Stoergroesse greift erst hinter dem Regler, am Streckeneingang - der
  // Regler selbst "sieht" sie nicht direkt, nur ueber die Rueckwirkung auf y.
  const ableitung = (zeitIndex: number, zustand: Float64Array, ziel: Float64Array): void => {
    const yAkt = ausgang(zeitIndex, zustand)
    const eAkt = sollwert - yAkt
    // Beim Schrittregler steht die Stellgroesse fest: sie stammt aus dem
    // letzten Taktpunkt und ist bis zum naechsten unveraenderlich.
    const uUnclamped = abtastend
      ? uGehalten
      : geschlossen
        ? stellgroesse(regler, eAkt, zustand[0], zustand[1])
        : sollwert
    const integratorAktiv = !geschlossen || !friertIntegratorEin(uUnclamped, eAkt, begrenzung)
    reglerAbleitung(regler, eAkt, zustand[1], ziel, 0, integratorAktiv)
    const uAngewandt = geschlossen ? begrenzeStellgroesse(uUnclamped, begrenzung) : uUnclamped
    const streckeneingang = geschlossen ? uAngewandt + stoerwert(zeitIndex, schrittweite, stoerung) : uAngewandt
    kette.durchlauf(zeitIndex, zustand, REGLER_ZUSTAENDE, streckeneingang, ziel, REGLER_ZUSTAENDE)
  }

  let instabil = false
  let letzter = schritte
  let itae = 0
  let uMax = 0
  let vorigerItaeBeitrag = 0
  let saettigteSchritte = 0

  for (let i = 0; i <= schritte; i++) {
    const yAkt = ausgang(i, x)
    const eAkt = sollwert - yAkt

    // Taktpunkt des abtastenden Reglers: hier - und nur hier - wird der
    // Stellwert fortgeschrieben. Die Begrenzung greift sofort mit, damit der
    // Stellwert selbst nicht ueber die Grenzen hinauswaechst; weil er der
    // einzige Speicher des Reglers ist, kann so nichts aufwinden.
    if (abtastend && i % schritteJeTakt === 0) {
      uGehalten = begrenzeStellgroesse(
        naechsteStellgroesse(uGehalten, eAkt, schrittregler!),
        begrenzung,
      )
    }

    const uUnclamped = abtastend
      ? uGehalten
      : geschlossen
        ? stellgroesse(regler, eAkt, x[0], x[1])
        : sollwert
    const uAkt = geschlossen ? begrenzeStellgroesse(uUnclamped, begrenzung) : uUnclamped
    const streckeneingang = geschlossen ? uAkt + stoerwert(i, schrittweite, stoerung) : uAkt
    kette.zeichneAuf(i, x, REGLER_ZUSTAENDE, streckeneingang)

    t[i] = i * schrittweite
    y[i] = yAkt
    u[i] = uAkt
    e[i] = eAkt

    if (uAkt !== uUnclamped) saettigteSchritte++

    const itaeBeitrag = t[i] * Math.abs(eAkt)
    if (i > 0) itae += 0.5 * (itaeBeitrag + vorigerItaeBeitrag) * schrittweite
    vorigerItaeBeitrag = itaeBeitrag
    uMax = Math.max(uMax, Math.abs(uAkt))

    if (!Number.isFinite(yAkt) || Math.abs(yAkt) > INSTABIL_SCHWELLE) {
      instabil = true
      letzter = i
      break
    }
    if (i < schritte) rk4Schritt(ableitung, i, x, schrittweite, puffer)
  }

  return {
    t: t.subarray(0, letzter + 1),
    y: y.subarray(0, letzter + 1),
    u: u.subarray(0, letzter + 1),
    e: e.subarray(0, letzter + 1),
    instabil,
    itae,
    uMax,
    saettigungsAnteil: saettigteSchritte / (letzter + 1),
  }
}

function laufe(
  strecke: Streckenblock[],
  regler: ReglerParameter,
  sollwert: number,
  geschlossen: boolean,
  schrittweite: number,
  dauer: number,
  begrenzung: Begrenzung | undefined,
  stoerung: Stoergroesse | undefined,
  schrittregler: Schrittreglervorgabe | undefined,
): RohErgebnis {
  const schritte = Math.min(MAX_SCHRITTE, Math.max(10, Math.round(dauer / schrittweite)))
  const kette = new Streckenkette(strecke, schrittweite)
  return integriere(
    kette,
    regler,
    sollwert,
    geschlossen,
    schrittweite,
    schritte,
    begrenzung,
    stoerung,
    schrittregler,
  )
}

/**
 * Endwert als Mittel der letzten 2 % der Kurve. Ueber ein groesseres Fenster
 * zu mitteln waere ruhiger, wuerde aber systematisch zu niedrig liegen,
 * solange die Kurve noch kriecht - und genau das faellt beim PI-Regler als
 * scheinbare bleibende Regelabweichung auf.
 */
function endwertSchaetzung(y: Float64Array): number {
  const von = Math.max(0, y.length - Math.max(1, Math.round(y.length * 0.02)))
  let summe = 0
  for (let i = von; i < y.length; i++) summe += y[i]
  return summe / (y.length - von)
}

/**
 * Wie ruhig das letzte Kurvenfuenftel liegen muss, damit die Rechnung als
 * fertig gilt. Deutlich schaerfer als jedes Toleranzband, weil aus diesem
 * Ende der Beharrungswert und damit die bleibende Regelabweichung kommt.
 */
const RUHE_BAND = 0.001
/** Ab dieser Ruhe wird fuer die Anzeige abgeschnitten - gut sichtbar flach. */
const ZUSCHNITT_BAND = 0.005

function istEingeschwungen(y: Float64Array): boolean {
  if (y.length < 10) return false
  const yEnd = endwertSchaetzung(y)
  const bezug = Math.abs(yEnd) > 1e-9 ? Math.abs(yEnd) : 1
  const von = Math.floor(y.length * 0.8)
  for (let i = von; i < y.length; i++) {
    if (Math.abs(y[i] - yEnd) > RUHE_BAND * bezug) return false
  }
  return true
}

/**
 * Klingt die Kurve auf? Verglichen wird der Ausschlag im letzten Viertel mit
 * dem im zweiten - eine abklingende Schwingung wird nie groesser, eine
 * instabile immer. Faengt die Faelle ab, in denen der Kreis zwar eindeutig
 * instabil ist, die Schwelle von 1e6 aber im Zeitfenster noch nicht erreicht
 * wird; ohne das stuenden in der Kennwerttafel erfundene Zahlen.
 *
 * Die 5 % Abstand zur 1 sind Absicht: eine Dauerschwingung genau an der
 * Stabilitaetsgrenze soll NICHT als instabil gelten, sonst waere der
 * Schwingungsversuch nicht mehr durchfuehrbar.
 */
function klingtAuf(y: Float64Array): boolean {
  const n = y.length
  if (n < 40) return false
  const von = Math.floor(n * 0.3)
  let mittel = 0
  for (let i = von; i < n; i++) mittel += y[i]
  mittel /= n - von
  const spanne = (a: number, b: number): number => {
    let max = 0
    for (let i = a; i < b; i++) max = Math.max(max, Math.abs(y[i] - mittel))
    return max
  }
  const frueh = spanne(Math.floor(n * 0.3), Math.floor(n * 0.5))
  const spaet = spanne(Math.floor(n * 0.75), n)
  return frueh > 1e-12 && spaet / frueh > 1.05
}

/**
 * Schneidet die Kurve hinter dem Einschwingen ab, damit eine schnelle
 * Regelung nicht als senkrechter Strich am linken Rand erscheint.
 */
function zuschnittIndex(y: Float64Array, yEnd: number): number {
  const bezug = Math.abs(yEnd) > 1e-9 ? Math.abs(yEnd) : 1
  const band = ZUSCHNITT_BAND * bezug
  let letzterAusserhalb = 0
  for (let i = 0; i < y.length; i++) {
    if (Math.abs(y[i] - yEnd) > band) letzterAusserhalb = i
  }
  const mitLuft = Math.ceil(letzterAusserhalb * 1.3)
  const mindestens = Math.ceil(y.length * 0.02)
  return Math.min(y.length - 1, Math.max(mitLuft, mindestens, 10))
}

/**
 * Ausduennen auf ZIELPUNKTE. Je Abschnitt wird der Punkt mit dem groessten
 * Abstand zum Endwert behalten, damit Ueberschwinger nicht wegfallen.
 */
function duenneAus(roh: RohErgebnis, bis: number, yEnd: number): RohErgebnis {
  const n = bis + 1
  if (n <= ZIELPUNKTE) {
    return {
      t: roh.t.subarray(0, n),
      y: roh.y.subarray(0, n),
      u: roh.u.subarray(0, n),
      e: roh.e.subarray(0, n),
      instabil: roh.instabil,
      itae: roh.itae,
      uMax: roh.uMax,
      saettigungsAnteil: roh.saettigungsAnteil,
    }
  }
  const breite = Math.ceil(n / ZIELPUNKTE)
  const indizes: number[] = [0]
  for (let start = 1; start < n; start += breite) {
    const ende = Math.min(n, start + breite)
    let besterIndex = start
    let besterAbstand = -1
    for (let i = start; i < ende; i++) {
      const abstand = Math.abs(roh.y[i] - yEnd)
      if (abstand > besterAbstand) {
        besterAbstand = abstand
        besterIndex = i
      }
    }
    indizes.push(besterIndex)
  }
  if (indizes[indizes.length - 1] !== n - 1) indizes.push(n - 1)

  const m = indizes.length
  const t = new Float64Array(m)
  const y = new Float64Array(m)
  const u = new Float64Array(m)
  const e = new Float64Array(m)
  for (let k = 0; k < m; k++) {
    const i = indizes[k]
    t[k] = roh.t[i]
    y[k] = roh.y[i]
    u[k] = roh.u[i]
    e[k] = roh.e[i]
  }
  return {
    t,
    y,
    u,
    e,
    instabil: roh.instabil,
    itae: roh.itae,
    uMax: roh.uMax,
    saettigungsAnteil: roh.saettigungsAnteil,
  }
}

export function simuliere(vorgabe: Simulationsvorgabe): Simulationsergebnis {
  const hinweise: string[] = []
  const { strecke, regler, sollwert, geschlossen, begrenzung, stoerung, schrittregler } = vorgabe

  if (strecke.length === 0) {
    return {
      t: new Float64Array([0]),
      y: new Float64Array([0]),
      u: new Float64Array([0]),
      e: new Float64Array([sollwert]),
      sollwert,
      schrittweite: 0.001,
      dauer: 0,
      endwert: 0,
      eingeschwungen: true,
      instabil: false,
      itae: 0,
      uMax: 0,
      saettigungsAnteil: 0,
      hinweise: ['Die Regelstrecke hat keinen Block - ohne Strecke gibt es nichts zu regeln.'],
    }
  }

  let schrittweite = vorgabe.schrittweite ?? waehleSchrittweite(strecke, regler, geschlossen, schrittregler)
  const dauerGrenze = waehleDauer(strecke, regler, geschlossen, stoerung, schrittregler, sollwert)

  // Erst kurz rechnen, dann verlaengern, solange die Kurve noch laeuft. So
  // bleibt eine schnelle Regelung billig und eine traege bekommt trotzdem
  // genug Zeit, ihren Endwert zu erreichen.
  let dauer =
    vorgabe.dauer ??
    Math.min(dauerGrenze, Math.max(200 * schrittweite, dauerGrenze / (1 + Math.abs(regler.kp * streckenverstaerkung(strecke)))))

  // Der erste Versuch muss die Stoerung UND ihr Abklingen schon mit abdecken -
  // sonst sieht die "eingeschwungen"-Pruefung nur die ruhige Kurve vor tz und
  // bricht die Verlaengerung ab, bevor die Stoerantwort ueberhaupt gerechnet
  // wurde. dauerGrenze deckt das schon ab (siehe waehleDauer), deshalb reicht
  // es, direkt dorthin zu springen statt "kurz starten und verlaengern".
  if (vorgabe.dauer === undefined && geschlossen && stoerung && stoerung.dz !== 0 && stoerung.tz > 0) {
    dauer = Math.max(dauer, dauerGrenze)
  }

  let roh = laufe(strecke, regler, sollwert, geschlossen, schrittweite, dauer, begrenzung, stoerung, schrittregler)

  if (vorgabe.dauer === undefined) {
    for (let versuch = 0; versuch < MAX_VERLAENGERUNGEN; versuch++) {
      if (roh.instabil || istEingeschwungen(roh.y)) break
      if (dauer >= 4 * dauerGrenze) break
      // Greift schon die Schrittgrenze, bringt mehr Wunschdauer nichts - der
      // naechste Lauf wuerde an derselben Stelle abgeschnitten.
      if (roh.t[roh.t.length - 1] < 0.95 * dauer) break
      dauer *= 2
      roh = laufe(strecke, regler, sollwert, geschlossen, schrittweite, dauer, begrenzung, stoerung, schrittregler)
    }
  }

  // Gegenprobe bei scheinbarer Instabilitaet: ein zu grosser Schritt kann
  // dieselbe weglaufende Kurve erzeugen wie ein wirklich instabiler Kreis.
  if (roh.instabil) {
    const feiner = laufe(strecke, regler, sollwert, geschlossen, schrittweite / 5, dauer, begrenzung, stoerung, schrittregler)
    if (!feiner.instabil) {
      schrittweite = schrittweite / 5
      roh = feiner
      hinweise.push('Die Schrittweite wurde verfeinert, weil die grobe Rechnung weggelaufen ist.')
    }
  }

  const tatsaechlicheDauer = roh.t[roh.t.length - 1]
  const endwert = endwertSchaetzung(roh.y)
  const eingeschwungen = !roh.instabil && istEingeschwungen(roh.y)
  const aufklingend = !roh.instabil && !eingeschwungen && klingtAuf(roh.y)
  const instabil = roh.instabil || aufklingend

  if (roh.instabil) {
    hinweise.push('Der Regelkreis ist instabil - die Regelgroesse laeuft weg.')
  } else if (aufklingend) {
    hinweise.push('Der Regelkreis ist instabil - die Schwingung klingt auf statt ab.')
  } else if (!eingeschwungen) {
    hinweise.push(
      'Die Kurve ist am Ende noch nicht eingeschwungen. Die Kennwerte sind deshalb unsicher - ' +
        'Simulationsdauer von Hand erhoehen.',
    )
  }

  if (Math.round(dauer / schrittweite) > MAX_SCHRITTE) {
    hinweise.push(
      'Die Zeitkonstanten liegen sehr weit auseinander. Die Simulation wurde nach ' +
        `${MAX_SCHRITTE.toLocaleString('de-DE')} Schritten beendet, die Kurve ist deshalb kuerzer als gewuenscht.`,
    )
  }

  if (geschlossen && stoerung && stoerung.dz !== 0 && (stoerung.tz < 0 || stoerung.tz > tatsaechlicheDauer)) {
    hinweise.push(
      `Der Zeitpunkt tz = ${stoerung.tz.toLocaleString('de-DE')} s des Stoergroessensprungs liegt ausserhalb ` +
        `der Simulationsdauer (0 bis ${tatsaechlicheDauer.toLocaleString('de-DE', { maximumFractionDigits: 2 })} s) ` +
        'und wird deshalb nicht wirksam.',
    )
  }

  if (vorgabe.roh) {
    return {
      t: roh.t,
      y: roh.y,
      u: roh.u,
      e: roh.e,
      sollwert,
      schrittweite,
      dauer: tatsaechlicheDauer,
      endwert,
      eingeschwungen,
      instabil,
      itae: roh.itae,
      uMax: roh.uMax,
      saettigungsAnteil: roh.saettigungsAnteil,
      hinweise,
    }
  }

  // Ausgeduennt wird immer - auch bei einer instabilen Kurve. Ungeduennt sind
  // das bis zu MAX_SCHRITTE Punkte in einem einzigen SVG-Pfad, und das legte
  // die Oberflaeche fuer Sekunden lahm, sobald man am Schieber drehte.
  // Zugeschnitten wird dagegen nur, was auch eingeschwungen ist: eine
  // weglaufende Kurve soll ganz zu sehen sein, nur eben mit weniger Punkten.
  const bis = instabil || vorgabe.dauer !== undefined ? roh.y.length - 1 : zuschnittIndex(roh.y, endwert)
  const fertig = duenneAus(roh, bis, endwert)

  return {
    t: fertig.t,
    y: fertig.y,
    u: fertig.u,
    e: fertig.e,
    sollwert,
    schrittweite,
    dauer: fertig.t[fertig.t.length - 1],
    endwert,
    eingeschwungen,
    instabil,
    itae: roh.itae,
    uMax: roh.uMax,
    saettigungsAnteil: roh.saettigungsAnteil,
    hinweise,
  }
}

/** Stationaere Streckenverstaerkung Ks (Produkt der Einzelverstaerkungen). */
export function streckenverstaerkung(strecke: Streckenblock[]): number {
  return Streckenkette.verstaerkung(strecke)
}
