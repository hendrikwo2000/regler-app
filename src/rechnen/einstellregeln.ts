// Einstellregeln: Kennzahlen der Strecke ermitteln und daraus Reglerwerte
// vorschlagen.
//
// Die Faktoren aller Tabellen stehen unten an EINER Stelle, damit sie gegen
// das Tabellenbuch geprueft und notfalls in einer Zeile korrigiert werden
// koennen.

import { simuliere, streckenverstaerkung, waehleSchrittweite } from './kreis'
import type { Reglertyp, ReglerParameter, Streckenblock } from './typen'

/**
 * Reglertypen, fuer die Ziegler-Nichols/CHR ueberhaupt Faktoren angeben.
 * I-, D- und PD-Regler kommen in diesen Tabellenwerken nicht vor - dafuer
 * Werte zu erfinden waere keine Einstellregel mehr, sondern eine Behauptung.
 */
export type EinstellbarerReglertyp = 'P' | 'PI' | 'PID'

export function istEinstellbar(typ: Reglertyp): typ is EinstellbarerReglertyp {
  return typ === 'P' || typ === 'PI' || typ === 'PID'
}

export type Methode =
  | 'zn-schwing'
  | 'zn-sprung'
  | 'chr-fuehrung-0'
  | 'chr-fuehrung-20'
  | 'chr-stoerung-0'
  | 'chr-stoerung-20'

export const METHODEN: { schluessel: Methode; name: string; verfahren: 'schwingversuch' | 'wendetangente' }[] = [
  { schluessel: 'zn-schwing', name: 'Ziegler-Nichols, Schwingungsversuch', verfahren: 'schwingversuch' },
  { schluessel: 'zn-sprung', name: 'Ziegler-Nichols, Sprungantwort', verfahren: 'wendetangente' },
  { schluessel: 'chr-fuehrung-0', name: 'Chien-Hrones-Reswick, Fuehrung 0 % Ueberschwingen', verfahren: 'wendetangente' },
  { schluessel: 'chr-fuehrung-20', name: 'Chien-Hrones-Reswick, Fuehrung 20 % Ueberschwingen', verfahren: 'wendetangente' },
  { schluessel: 'chr-stoerung-0', name: 'Chien-Hrones-Reswick, Stoerung 0 % Ueberschwingen', verfahren: 'wendetangente' },
  { schluessel: 'chr-stoerung-20', name: 'Chien-Hrones-Reswick, Stoerung 20 % Ueberschwingen', verfahren: 'wendetangente' },
]

// ---------------------------------------------------------------------------
// Tabellen
// ---------------------------------------------------------------------------

/** Faktoren des Schwingungsversuchs, bezogen auf Kkrit und Tkrit. */
export const TABELLE_SCHWINGVERSUCH: Record<EinstellbarerReglertyp, { kp: number; tn?: number; tv?: number }> = {
  P: { kp: 0.5 },
  PI: { kp: 0.45, tn: 0.85 },
  PID: { kp: 0.6, tn: 0.5, tv: 0.125 },
}

interface Zeitfaktor {
  faktor: number
  bezug: 'tu' | 'tg'
}

interface SprungFaktoren {
  /** Vielfaches von Tg / (Ks * Tu) */
  kp: number
  tn?: Zeitfaktor
  tv?: Zeitfaktor
}

/** Faktoren aller Verfahren, die mit Tu, Tg und Ks arbeiten. */
export const TABELLE_SPRUNGANTWORT: Record<
  Exclude<Methode, 'zn-schwing'>,
  Record<EinstellbarerReglertyp, SprungFaktoren>
> = {
  'zn-sprung': {
    P: { kp: 1.0 },
    PI: { kp: 0.9, tn: { faktor: 3.33, bezug: 'tu' } },
    PID: { kp: 1.2, tn: { faktor: 2, bezug: 'tu' }, tv: { faktor: 0.5, bezug: 'tu' } },
  },
  'chr-fuehrung-0': {
    P: { kp: 0.3 },
    PI: { kp: 0.35, tn: { faktor: 1.2, bezug: 'tg' } },
    PID: { kp: 0.6, tn: { faktor: 1.0, bezug: 'tg' }, tv: { faktor: 0.5, bezug: 'tu' } },
  },
  'chr-fuehrung-20': {
    P: { kp: 0.7 },
    PI: { kp: 0.6, tn: { faktor: 1.0, bezug: 'tg' } },
    PID: { kp: 0.95, tn: { faktor: 1.35, bezug: 'tg' }, tv: { faktor: 0.47, bezug: 'tu' } },
  },
  'chr-stoerung-0': {
    P: { kp: 0.3 },
    PI: { kp: 0.6, tn: { faktor: 4, bezug: 'tu' } },
    PID: { kp: 0.95, tn: { faktor: 2.4, bezug: 'tu' }, tv: { faktor: 0.42, bezug: 'tu' } },
  },
  'chr-stoerung-20': {
    P: { kp: 0.7 },
    PI: { kp: 0.7, tn: { faktor: 2.3, bezug: 'tu' } },
    PID: { kp: 1.2, tn: { faktor: 2, bezug: 'tu' }, tv: { faktor: 0.42, bezug: 'tu' } },
  },
}

// ---------------------------------------------------------------------------
// Variante A: Schwingungsversuch am geschlossenen Kreis
// ---------------------------------------------------------------------------

export interface Schwingversuch {
  kkrit: number
  tkrit: number
  /** Abweichung der Amplituden aufeinanderfolgender Perioden in Prozent */
  amplitudenabweichung: number
}

function nurP(kp: number): ReglerParameter {
  return { typ: 'P', kp, tn: 0, tv: 0, n: 10 }
}

/** Grobe Zeitskala der Strecke - Grundlage fuer die Versuchsdauer. */
function streckenzeit(strecke: Streckenblock[]): number {
  let summe = 0
  for (const b of strecke) {
    if (b.art === 'PT1') summe += b.t1
    else if (b.art === 'Totzeit') summe += b.tt
    else {
      const d = Math.max(0.01, b.d)
      summe += d >= 1 ? b.t * (d + Math.sqrt(d * d - 1)) : b.t / d
    }
  }
  return Math.max(summe, 1e-6)
}

interface Schwingprobe {
  /** Verhaeltnis der spaeten zur fruehen Amplitude: > 1 heisst aufklingend */
  wachstum: number
  extrema: { t: number; y: number }[]
  /**
   * Der Lauf hat die Schrittgrenze erreicht und deckt nicht die volle Dauer
   * ab. Dann sagt der Amplitudenvergleich nichts aus - er wuerde die
   * Anstiegsflanke mit sich selbst vergleichen und "aufklingend" melden.
   */
  abgeschnitten: boolean
}

/**
 * Ein Versuch mit festem Kp. Verglichen wird der Ausschlag im zweiten
 * Kurvenviertel mit dem im letzten - das ist robuster als der Vergleich
 * einzelner Amplituden, weil es ohne Erkennung einzelner Perioden auskommt.
 */
function probiere(strecke: Streckenblock[], kp: number, dauer: number, schrittweite: number): Schwingprobe {
  const erg = simuliere({
    strecke,
    regler: nurP(kp),
    sollwert: 1,
    geschlossen: true,
    dauer,
    schrittweite,
    roh: true,
  })
  if (erg.instabil) return { wachstum: Infinity, extrema: [], abgeschnitten: false }
  if (erg.t[erg.t.length - 1] < 0.9 * dauer) {
    return { wachstum: 0, extrema: [], abgeschnitten: true }
  }

  const y = erg.y
  const n = y.length
  const abVon = Math.floor(n * 0.3)
  let mittel = 0
  for (let i = abVon; i < n; i++) mittel += y[i]
  mittel /= n - abVon

  const spanne = (von: number, bis: number): number => {
    let max = 0
    for (let i = von; i < bis; i++) max = Math.max(max, Math.abs(y[i] - mittel))
    return max
  }
  const frueh = spanne(Math.floor(n * 0.3), Math.floor(n * 0.5))
  const spaet = spanne(Math.floor(n * 0.75), n)
  const wachstum = frueh < 1e-12 ? 0 : spaet / frueh

  const extrema: { t: number; y: number }[] = []
  for (let i = Math.floor(n * 0.4) + 1; i < n - 1; i++) {
    const istMax = y[i] > y[i - 1] && y[i] >= y[i + 1]
    const istMin = y[i] < y[i - 1] && y[i] <= y[i + 1]
    if (istMax || istMin) extrema.push({ t: erg.t[i], y: y[i] })
  }
  return { wachstum, extrema, abgeschnitten: false }
}

/**
 * Sucht Kkrit durch Einschachteln: erst Kp verdoppeln, bis der Kreis
 * aufklingt, dann halbieren, bis die Schwingung stehenbleibt.
 */
export function schwingungsversuch(
  strecke: Streckenblock[],
): { erfolg: true; werte: Schwingversuch } | { erfolg: false; grund: string } {
  const zeit = streckenzeit(strecke)
  const dauer = 30 * zeit

  const schrittweiteFuer = (kp: number): number => waehleSchrittweite(strecke, nurP(kp), true)

  let unten = 0
  let oben = 0
  let gefunden = false
  let kp = 1
  for (let i = 0; i < 30; i++) {
    const probe = probiere(strecke, kp, dauer, schrittweiteFuer(kp))
    if (probe.abgeschnitten) break
    if (probe.wachstum > 1) {
      oben = kp
      gefunden = true
      break
    }
    unten = kp
    kp *= 2
  }

  if (!gefunden) {
    return {
      erfolg: false,
      grund:
        'Diese Strecke wird mit einem P-Regler nicht instabil (PT1 und PT2 zum Beispiel nie). ' +
        'Der Schwingungsversuch ist hier nicht anwendbar - nimm die Sprungantwort-Methode.',
    }
  }

  for (let i = 0; i < 40 && (oben - unten) / oben > 1e-4; i++) {
    const mitte = 0.5 * (unten + oben)
    const probe = probiere(strecke, mitte, dauer, schrittweiteFuer(mitte))
    if (probe.wachstum > 1) oben = mitte
    else unten = mitte
  }

  const kkrit = 0.5 * (unten + oben)
  const probe = probiere(strecke, kkrit, dauer, schrittweiteFuer(kkrit))
  if (probe.extrema.length < 4) {
    return {
      erfolg: false,
      grund: 'Es liess sich keine saubere Dauerschwingung erkennen - die Periodendauer ist nicht bestimmbar.',
    }
  }

  // Zwei aufeinanderfolgende Extrema liegen eine halbe Periode auseinander.
  let summe = 0
  for (let i = 1; i < probe.extrema.length; i++) summe += probe.extrema[i].t - probe.extrema[i - 1].t
  const tkrit = (2 * summe) / (probe.extrema.length - 1)

  // Gleichmaessigkeit der Amplituden als Guete der Dauerschwingung.
  const amplituden: number[] = []
  for (let i = 1; i < probe.extrema.length; i++) {
    amplituden.push(Math.abs(probe.extrema[i].y - probe.extrema[i - 1].y))
  }
  const letzte = amplituden.slice(-6)
  const mittelAmp = letzte.reduce((s, a) => s + a, 0) / letzte.length
  const abweichung =
    mittelAmp > 0 ? (Math.max(...letzte.map((a) => Math.abs(a - mittelAmp))) / mittelAmp) * 100 : 0

  return {
    erfolg: true,
    werte: { kkrit, tkrit, amplitudenabweichung: abweichung },
  }
}

// ---------------------------------------------------------------------------
// Variante B: Wendetangente an der offenen Sprungantwort
// ---------------------------------------------------------------------------

export interface Wendetangente {
  /** stationaere Streckenverstaerkung */
  ks: number
  /** Verzugszeit */
  tu: number
  /** Ausgleichszeit */
  tg: number
  /** Zeitpunkt des Wendepunkts */
  tWende: number
  /** Regelgroesse im Wendepunkt */
  yWende: number
  /** Steigung der Wendetangente */
  steigung: number
  /** Endwert der offenen Sprungantwort */
  yEnd: number
}

export function wendetangente(
  strecke: Streckenblock[],
): { erfolg: true; werte: Wendetangente } | { erfolg: false; grund: string } {
  const erg = simuliere({
    strecke,
    regler: nurP(1),
    sollwert: 1,
    geschlossen: false,
    roh: true,
  })
  const { t, y } = erg
  const n = y.length
  if (n < 20) return { erfolg: false, grund: 'Die Sprungantwort ist zu kurz fuer eine Auswertung.' }

  const h = erg.schrittweite
  const yEnd = y[n - 1]
  if (Math.abs(yEnd) < 1e-9) {
    return { erfolg: false, grund: 'Die Strecke hat keine stationaere Verstaerkung - kein Ausgleich, kein Tu/Tg.' }
  }

  // Steigung ueber zentrale Differenzen, Wendepunkt = groesste Steigung.
  let besterIndex = 1
  let besteSteigung = -Infinity
  const steigung = (i: number): number => (y[i + 1] - y[i - 1]) / (2 * h)
  for (let i = 1; i < n - 1; i++) {
    const s = steigung(i)
    if (s > besteSteigung) {
      besteSteigung = s
      besterIndex = i
    }
  }
  if (besteSteigung <= 0) {
    return { erfolg: false, grund: 'Die Sprungantwort steigt nicht - Wendetangente nicht bestimmbar.' }
  }

  // Parabel durch die drei Steigungswerte um das Maximum: der Wendepunkt
  // liegt fast nie genau auf einem Rasterpunkt.
  let versatz = 0
  if (besterIndex > 1 && besterIndex < n - 2) {
    const links = steigung(besterIndex - 1)
    const mitte = besteSteigung
    const rechts = steigung(besterIndex + 1)
    const nenner = links - 2 * mitte + rechts
    if (Math.abs(nenner) > 1e-15) versatz = (0.5 * (links - rechts)) / nenner
    versatz = Math.min(1, Math.max(-1, versatz))
    besteSteigung = mitte - 0.25 * (links - rechts) * versatz
  }

  const tWende = t[besterIndex] + versatz * h
  const yLinks = y[Math.max(0, besterIndex - 1)]
  const yMitte = y[besterIndex]
  const yRechts = y[Math.min(n - 1, besterIndex + 1)]
  const yWende = yMitte + 0.5 * versatz * (yRechts - yLinks) + 0.5 * versatz * versatz * (yRechts - 2 * yMitte + yLinks)

  const tu = tWende - yWende / besteSteigung
  const tg = yEnd / besteSteigung

  if (tu <= 1e-4 * tg) {
    return {
      erfolg: false,
      grund:
        'Diese Strecke hat praktisch keine Verzugszeit Tu (eine reine PT1-Strecke zum Beispiel). ' +
        'Das Wendetangenten-Verfahren braucht Tu > 0 - haeng einen weiteren Block an.',
    }
  }

  return {
    erfolg: true,
    werte: { ks: streckenverstaerkung(strecke), tu, tg, tWende, yWende, steigung: besteSteigung, yEnd },
  }
}

// ---------------------------------------------------------------------------
// Vorschlag
// ---------------------------------------------------------------------------

export interface Vorschlag {
  regler: ReglerParameter
  /** Erlaeuterung fuer die Oberflaeche, inklusive der abgelesenen Kennzahlen */
  herkunft: string
  schwingversuch?: Schwingversuch
  wendetangente?: Wendetangente
}

function formatZahl(x: number): string {
  return x.toLocaleString('de-DE', { maximumSignificantDigits: 4 })
}

export function berechneVorschlag(
  strecke: Streckenblock[],
  typ: Reglertyp,
  methode: Methode,
  n = 10,
): { erfolg: true; vorschlag: Vorschlag } | { erfolg: false; grund: string } {
  if (!istEinstellbar(typ)) {
    return {
      erfolg: false,
      grund:
        'Automatische Einstellregeln sind nur fuer P-, PI- und PID-Regler hinterlegt - Ziegler-Nichols ' +
        'und Chien-Hrones-Reswick kennen keine eigenen Faktoren fuer I-, D- oder PD-Regler, und fuer ' +
        'den Schrittregler schon gar nicht: der hat keine Verstaerkung, sondern Schrittweiten. Werte ' +
        'fuer diesen Reglertyp bitte von Hand einstellen.',
    }
  }

  if (methode === 'zn-schwing') {
    const versuch = schwingungsversuch(strecke)
    if (!versuch.erfolg) return versuch
    const { kkrit, tkrit } = versuch.werte
    const f = TABELLE_SCHWINGVERSUCH[typ]
    const regler: ReglerParameter = {
      typ,
      kp: f.kp * kkrit,
      tn: f.tn ? f.tn * tkrit : 0,
      tv: f.tv ? f.tv * tkrit : 0,
      n,
    }
    return {
      erfolg: true,
      vorschlag: {
        regler,
        schwingversuch: versuch.werte,
        herkunft:
          `Schwingungsversuch: Kkrit = ${formatZahl(kkrit)}, Tkrit = ${formatZahl(tkrit)} s ` +
          `(Amplituden schwanken um ${formatZahl(versuch.werte.amplitudenabweichung)} %).`,
      },
    }
  }

  const tangente = wendetangente(strecke)
  if (!tangente.erfolg) return tangente
  const { ks, tu, tg } = tangente.werte
  const f = TABELLE_SPRUNGANTWORT[methode][typ]
  const grund = tg / (ks * tu)
  const zeit = (z: Zeitfaktor | undefined): number => (z ? z.faktor * (z.bezug === 'tu' ? tu : tg) : 0)

  const regler: ReglerParameter = {
    typ,
    kp: f.kp * grund,
    tn: zeit(f.tn),
    tv: zeit(f.tv),
    n,
  }
  return {
    erfolg: true,
    vorschlag: {
      regler,
      wendetangente: tangente.werte,
      herkunft:
        `Wendetangente: Tu = ${formatZahl(tu)} s, Tg = ${formatZahl(tg)} s, Ks = ${formatZahl(ks)} ` +
        `(Tg / (Ks * Tu) = ${formatZahl(grund)}).`,
    },
  }
}
