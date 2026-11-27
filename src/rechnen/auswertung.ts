// Streckenidentifikation aus der Sprungantwort, je Streckentyp mit dem
// Verfahren aus dem Unterricht (LF08):
//   P            Ks aus Delta x / Delta y
//   P-T1         T am 63-%-Punkt
//   P-Tn (+Tt)   Wendetangente: Tu, Tg, dazu n und T nach Strejc
//   P-T2s        Ueberschwingweite und Schwingungsdauer: D und T
//   I-T1         Steigung und Asymptote: Ki und T1
// Ausserdem die Kennwerte des geschlossenen Kreises.

import type { Block } from './modell'
import type { Simulation } from './simulation'

export type Methode = 'P' | 'PT1' | 'PTn' | 'PT2s' | 'IT'

export type Konstruktion =
  /** gestrichelte Gerade (Tangente, Asymptote) */
  | { art: 'gerade'; t1: number; x1: number; t2: number; x2: number }
  /** gepunktete Hilfslinie */
  | { art: 'hilfslinie'; t1: number; x1: number; t2: number; x2: number }
  /** Masslinie entlang der Zeit; x = Hoehe, ohne Angabe knapp ueber der Zeitachse */
  | { art: 'mass'; a: number; b: number; text: string; x?: number }
  /** senkrechte Masslinie bei t zwischen den Werten a und b */
  | { art: 'massY'; t: number; a: number; b: number; text: string }
  | { art: 'punkt'; t: number; x: number }

export interface Kennwert {
  id: string
  /** kurzer Name, z. B. "Tu" */
  bez: string
  /** ausgeschrieben, z. B. "Verzugszeit" */
  lang: string
  wert: number
  einheit: string
  stellen: number
  zusatz?: string
  /** wird im Aufgabenmodus abgefragt */
  abfrage: boolean
  /** erlaubte Abweichung beim Pruefen (Betrag) */
  toleranz: number
}

export interface Auswertung {
  methode: Methode
  /** Name des Verfahrens, z. B. "Wendetangente" */
  verfahren: string
  werte: Kennwert[]
  urteil: string
  konstruktion: Konstruktion[]
  /** Werte fuer die eigene Gerade im Aufgabenmodus */
  x0: number
  xEnde: number
  /** Steigung vor dem Sprung (nur I-Glied mit Offset, sonst 0) */
  vorSteigung: number
}

/** Strejc: Tu/Tg und Tg/T fuer n gleiche P-T1-Glieder. */
export const STREJC = [
  { n: 1, tuTg: 0, tgT: 1 },
  { n: 2, tuTg: 0.104, tgT: 2.718 },
  { n: 3, tuTg: 0.218, tgT: 3.695 },
  { n: 4, tuTg: 0.319, tgT: 4.463 },
  { n: 5, tuTg: 0.410, tgT: 5.119 },
  { n: 6, tuTg: 0.493, tgT: 5.699 },
  { n: 7, tuTg: 0.570, tgT: 6.226 },
  { n: 8, tuTg: 0.642, tgT: 6.711 },
]

const VERZOEGERUNG = ['PT1', 'PT2', 'PTn', 'PT2s']

/** Welches Verfahren passt zu dieser Kette? */
export function methodeFuer(bloecke: Block[]): Methode {
  if (bloecke.some((b) => b.art === 'I')) return 'IT'
  if (bloecke.some((b) => b.art === 'PT2s' && (b.d ?? 1) < 1)) return 'PT2s'
  const verz = bloecke.filter((b) => VERZOEGERUNG.includes(b.art))
  if (verz.length === 0) return 'P'
  const einzeln = verz.length === 1 && (verz[0].art === 'PT1' || (verz[0].art === 'PTn' && Math.round(verz[0].n ?? 1) === 1))
  return einzeln ? 'PT1' : 'PTn'
}

const kw = (id: string, bez: string, lang: string, wert: number, einheit: string, stellen: number, toleranz: number, abfrage = true, zusatz?: string): Kennwert =>
  ({ id, bez, lang, wert, einheit, stellen, toleranz, abfrage, zusatz })

/** Zeit, zu der die Kurve den Wert ziel zum ersten Mal ab Index start erreicht (interpoliert). */
function durchgang(t: number[], x: number[], start: number, ziel: number, richtung: number): number {
  for (let i = Math.max(1, start); i < x.length; i++) {
    if (richtung * (x[i] - ziel) >= 0) {
      const a = x[i - 1], b = x[i]
      const f = b === a ? 0 : (ziel - a) / (b - a)
      return t[i - 1] + Math.min(1, Math.max(0, f)) * (t[i] - t[i - 1])
    }
  }
  return NaN
}

export function auswerten(sim: Simulation, bloecke: Block[]): Auswertung {
  const { t, aus: x, generator: g } = sim
  const td = g.td
  const i0 = Math.max(1, t.findIndex((v) => v >= td - 1e-9))
  const x0 = x[i0 - 1]
  const xE = x[x.length - 1]
  const dx = xE - x0
  const r = Math.sign(dx) || 1
  const amp = g.amp || 1
  const ks = dx / amp
  let methode = methodeFuer(bloecke)
  if (methode === 'PT2s') {
    // Schwingglied hinter traegen Gliedern schwingt womoeglich gar nicht ueber: dann Wendetangente
    let spitze = -Infinity
    for (let i = i0; i < x.length; i++) spitze = Math.max(spitze, r * x[i])
    if (spitze - r * xE < 0.01 * Math.abs(dx)) methode = 'PTn'
  }
  const hatTt = bloecke.some((b) => b.art === 'Tt')
  const tEnde = t[t.length - 1]

  // Totzeit aus dem Aufbau: gemessen waere sie bei flach anlaufenden Strecken zu lang
  const tt = bloecke.filter((b) => b.art === 'Tt').reduce((s, b) => s + (b.tt ?? 0), 0)
  const tStart = methode === 'IT' ? td : td + tt

  const ksWert = kw('ks', 'Ks', 'Übertragungsbeiwert', ks, '', 2, Math.max(0.05, 0.1 * Math.abs(ks)), true, 'Δx / Δy')
  const ttWert = kw('tt', 'Tt', 'Totzeit', tt, 's', 2, Math.max(0.2, 0.1 * tt))
  const ende = (text = 'Δx'): Konstruktion[] => [
    { art: 'hilfslinie', t1: 0, x1: xE, t2: tEnde, x2: xE },
    { art: 'massY', t: tEnde - 0.04 * tEnde, a: x0, b: xE, text },
  ]

  if (methode === 'IT') {
    // Asymptote aus dem letzten Viertel per Ausgleichsgerade
    const ab = Math.floor(x.length * 0.75)
    let st = 0, sx = 0, stt = 0, stx = 0, n = 0
    for (let i = ab; i < x.length; i++) { st += t[i]; sx += x[i]; stt += t[i] * t[i]; stx += t[i] * x[i]; n++ }
    const m = (n * stx - st * sx) / (n * stt - st * st)
    const b = (sx - m * st) / n
    // Mit Offset laeuft ein I-Glied schon vor dem Sprung: diese Steigung zaehlt nicht mit
    // (Steigung aus dem letzten Viertel vor dem Sprung, dort ist der Anlauf vorbei)
    const iv = Math.floor((i0 - 1) * 0.75)
    const m0 = i0 > 4 ? (x[i0 - 1] - x[iv]) / (t[i0 - 1] - t[iv]) : 0
    const tA = (x0 - m0 * td - b) / (m - m0)
    const t1 = tA - td
    const ki = (m - m0) / amp
    return {
      methode, verfahren: 'Asymptote', x0, xEnde: xE, vorSteigung: m0,
      werte: [
        kw('ki', 'Ki', 'Integrierbeiwert', ki, '1/s', 3, Math.max(0.02, 0.1 * Math.abs(ki)), true, 'Steigung / Δy'),
        kw('t1', 'T1', hatTt ? 'Verzugszeit (inkl. Totzeit)' : 'Zeitkonstante', t1, 's', 2, Math.max(0.2, 0.1 * t1)),
        kw('m', 'm', 'Steigung', m, 'V/s', 3, 0, false),
      ],
      urteil: 'Integrierende Strecke: Die Antwort wächst ohne Endwert weiter. Die Asymptote liefert Ki aus ihrer Steigung und T1 aus ihrem Versatz.' +
        (g.offset !== 0 ? ' Mit Offset steigt sie schon vor dem Sprung, dann wird die Auswertung ungenauer. Für saubere Werte Offset 0 wählen.' : ''),
      konstruktion: [
        { art: 'hilfslinie', t1: 0, x1: x0 - m0 * td, t2: tEnde, x2: x0 + m0 * (tEnde - td) },
        { art: 'gerade', t1: tA, x1: b + m * tA, t2: tEnde, x2: b + m * tEnde },
        { art: 'mass', a: td, b: tA, text: 'T1' },
      ],
    }
  }

  if (methode === 'P') {
    return {
      methode, verfahren: 'Endwert', x0, xEnde: xE, vorSteigung: 0,
      werte: hatTt ? [ksWert, ttWert] : [ksWert],
      urteil: hatTt ? `Die Antwort folgt nach ${tt.toFixed(1).replace('.', ',')} s Totzeit sofort und voll.` : 'Die Antwort springt sofort mit. Es gibt keine Verzögerung abzulesen.',
      konstruktion: [...ende(), ...(hatTt ? [{ art: 'mass', a: td, b: tStart, text: 'Tt' } as Konstruktion] : [])],
    }
  }

  if (methode === 'PT1') {
    const x63 = x0 + 0.632 * dx
    const t63 = durchgang(t, x, i0, x63, r)
    const T = t63 - tStart
    return {
      methode, verfahren: '63-%-Punkt', x0, xEnde: xE, vorSteigung: 0,
      werte: [ksWert, kw('T', 'T', 'Zeitkonstante', T, 's', 2, Math.max(0.2, 0.1 * T), true, 'bei 63 % von Δx'), ...(hatTt ? [ttWert] : [])],
      urteil: `Nach einer Zeitkonstante hat die Antwort 63 % ihres Weges geschafft, nach 5 T ist sie praktisch am Ziel.`,
      konstruktion: [
        ...ende(),
        { art: 'gerade', t1: tStart, x1: x0, t2: tStart + T, x2: xE },
        { art: 'hilfslinie', t1: 0, x1: x63, t2: t63, x2: x63 },
        { art: 'hilfslinie', t1: t63, x1: x63, t2: t63, x2: x0 },
        { art: 'punkt', t: t63, x: x63 },
        { art: 'mass', a: tStart, b: t63, text: 'T' },
        ...(hatTt ? [{ art: 'mass', a: td, b: tStart, text: 'Tt' } as Konstruktion] : []),
      ],
    }
  }

  if (methode === 'PT2s') {
    // Erstes Maximum in Sprungrichtung und das naechste danach
    const maxima: number[] = []
    const minima: number[] = []
    for (let i = i0 + 1; i < x.length - 1; i++) {
      const a = r * x[i - 1], b = r * x[i], c = r * x[i + 1]
      if (b > a && b >= c) maxima.push(i)
      if (b < a && b <= c) minima.push(i)
    }
    const iMax = maxima[0] ?? x.length - 1
    const xMax = x[iMax]
    const ue = (xMax - xE) / dx
    const iMin = minima.find((i) => i > iMax)
    const iMax2 = maxima.find((i) => i > iMax)
    const te = iMax2 !== undefined ? t[iMax2] - t[iMax] : iMin !== undefined ? 2 * (t[iMin] - t[iMax]) : NaN
    const ln = Math.log(Math.max(ue, 1e-6))
    const D = -ln / Math.sqrt(Math.PI ** 2 + ln ** 2)
    const T = (te * Math.sqrt(1 - D * D)) / (2 * Math.PI)
    // Masslinie fuer Te knapp ueber dem zweiten Maximum, damit sie im Bild bleibt
    const hoehe = iMax2 !== undefined ? x[iMax2] + 0.12 * (xMax - x0) : xMax
    const urteil = D < 0.3 ? `Schwach gedämpft (D = ${D.toFixed(2).replace('.', ',')}): Die Strecke schwingt deutlich nach.` : `Gedämpft (D = ${D.toFixed(2).replace('.', ',')}): Sie schwingt einmal über und beruhigt sich schnell.`
    return {
      methode, verfahren: 'Überschwingweite', x0, xEnde: xE, vorSteigung: 0,
      werte: [
        ksWert,
        kw('ue', 'ü', 'Überschwingweite', ue, '', 3, Math.max(0.03, 0.1 * ue), true, 'Δxm / Δx'),
        kw('te', 'Te', 'Schwingungsdauer', te, 's', 2, Math.max(0.2, 0.1 * te)),
        kw('d', 'D', 'Dämpfung', D, '', 2, Math.max(0.03, 0.1 * D), true, '−ln ü / √(π² + ln² ü)'),
        kw('T', 'T', 'Zeitkonstante', T, 's', 2, Math.max(0.1, 0.1 * T), true, 'Te · √(1 − D²) / 2π'),
      ],
      urteil,
      konstruktion: [
        ...ende(),
        { art: 'massY', t: t[iMax], a: xE, b: xMax, text: 'Δxm' },
        ...(iMax2 !== undefined
          ? [{ art: 'hilfslinie', t1: t[iMax2], x1: x[iMax2], t2: t[iMax2], x2: hoehe } as Konstruktion,
             { art: 'hilfslinie', t1: t[iMax], x1: xMax, t2: t[iMax], x2: hoehe } as Konstruktion,
             { art: 'mass', a: t[iMax], b: t[iMax2], text: 'Te', x: hoehe } as Konstruktion]
          : []),
        { art: 'punkt', t: t[iMax], x: xMax },
      ],
    }
  }

  // P-Tn: Wendetangente im Punkt groesster Steigung
  let m = 0, iw = i0
  for (let i = i0; i < x.length; i++) {
    const s = (x[i] - x[i - 1]) / (t[i] - t[i - 1])
    if (Math.abs(s) > Math.abs(m)) { m = s; iw = i }
  }
  const tW = (t[iw] + t[iw - 1]) / 2, xW = (x[iw] + x[iw - 1]) / 2
  const tA = tW - (xW - x0) / m
  const tB = tW + (xE - xW) / m
  const tu = Math.max(0, tA - td)
  const tg = tB - tA
  const q = tu / tg
  const urteil = q < 0.1 ? 'Gut regelbar, Tu/Tg liegt unter 0,1.' : q < 0.3 ? 'Noch regelbar, Tu/Tg liegt zwischen 0,1 und 0,3.' : 'Schwer regelbar, Tu/Tg liegt über 0,3.'
  // Strejc nur ohne Totzeit sinnvoll, sonst steckt Tt in Tu
  let strejc = ''
  if (!hatTt) {
    let best = STREJC[1]
    for (const s of STREJC.slice(1)) if (Math.abs(s.tuTg - q) < Math.abs(best.tuTg - q)) best = s
    strejc = ` Nach Strejc passt das zu n ≈ ${best.n} gleichen Gliedern mit T ≈ ${(tg / best.tgT).toFixed(2).replace('.', ',')} s.`
  }
  return {
    methode, verfahren: 'Wendetangente', x0, xEnde: xE, vorSteigung: 0,
    werte: [
      ksWert,
      kw('tu', 'Tu', 'Verzugszeit', tu, 's', 2, Math.max(0.2, 0.1 * tu), true, hatTt ? `enthält Tt = ${tt.toFixed(1).replace('.', ',')} s` : undefined),
      kw('tg', 'Tg', 'Ausgleichszeit', tg, 's', 2, Math.max(0.2, 0.1 * tg)),
      kw('q', 'Tu/Tg', 'Schwierigkeitsgrad', q, '', 2, 0, false, 'unter 0,1 gut regelbar'),
    ],
    urteil: urteil + strejc,
    konstruktion: [
      ...ende(),
      { art: 'gerade', t1: tA, x1: x0, t2: tB, x2: xE },
      { art: 'hilfslinie', t1: tB, x1: xE, t2: tB, x2: x0 },
      { art: 'punkt', t: tW, x: xW },
      { art: 'mass', a: td, b: tA, text: 'Tu' },
      { art: 'mass', a: tA, b: tB, text: 'Tg' },
    ],
  }
}

/** Was eine selbst angelegte Gerade ergibt (Aufgabenmodus). */
export function ausGerade(methode: Methode, aw: Auswertung, td: number, amp: number, p1: { t: number; x: number }, p2: { t: number; x: number }): Record<string, number> {
  if (p2.t === p1.t) return {}
  const m = (p2.x - p1.x) / (p2.t - p1.t)
  if (m === 0) return {}
  const tBei = (x: number) => p1.t + (x - p1.x) / m
  if (methode === 'IT') {
    const m0 = aw.vorSteigung
    if (m === m0) return {}
    // Schnitt mit der Geraden vor dem Sprung: x0 + m0 (t - td)
    const tA = (aw.x0 - m0 * td - p1.x + m * p1.t) / (m - m0)
    return { ki: (m - m0) / (amp || 1), t1: tA - td }
  }
  const tA = tBei(aw.x0), tB = tBei(aw.xEnde)
  return { tu: Math.max(0, tA - td), tg: tB - tA }
}

export interface Kreisauswertung {
  ueberschwingen: number
  ausregelzeit: number
  bleibend: number
  instabil: boolean
  urteil: string
  konstruktion: Konstruktion[]
}

export function auswertenKreis(sim: Simulation): Kreisauswertung {
  const { t, aus: x, ein: w, generator: g } = sim
  const amp = g.amp || 1
  const r = Math.sign(amp) || 1
  const xE = x[x.length - 1]
  const wE = w[w.length - 1]
  const i0 = Math.max(0, t.findIndex((v) => v >= g.td))

  // weggelaufen oder aufklingend
  const viertel = Math.floor(x.length / 4)
  const spanne = (a: number, b: number) => {
    let lo = Infinity, hi = -Infinity
    for (let i = a; i < b; i++) { lo = Math.min(lo, x[i]); hi = Math.max(hi, x[i]) }
    return hi - lo
  }
  const klingtAuf = spanne(3 * viertel, x.length) > 1.05 * spanne(i0 + Math.floor((x.length - i0) / 4), 2 * viertel) && spanne(3 * viertel, x.length) > 0.05 * Math.abs(amp)
  const instabil = sim.abgebrochen || klingtAuf

  let xMax = x[i0], iMax = i0
  for (let i = i0; i < x.length; i++) if (r * x[i] > r * xMax) { xMax = x[i]; iMax = i }
  const ueber = Math.max(0, (r * (xMax - xE)) / Math.abs(amp)) * 100
  const band = 0.05 * Math.abs(amp)
  let letzte = g.td
  for (let i = i0; i < x.length; i++) if (Math.abs(x[i] - xE) > band) letzte = t[i]
  const aus = letzte - g.td
  const bleibend = wE - xE
  const tEnde = t[t.length - 1]

  const urteil = instabil
    ? 'Der Kreis ist instabil: Die Schwingung klingt nicht ab. Kp kleiner oder Tn größer wählen.'
    : ueber < 1
      ? `Läuft ohne nennenswertes Überschwingen auf den Sollwert und liegt nach ${aus.toFixed(1).replace('.', ',')} s im Toleranzband (±5 %).`
      : `Schwingt ${ueber.toFixed(0)} % über und liegt nach ${aus.toFixed(1).replace('.', ',')} s im Toleranzband (±5 %).`

  return {
    ueberschwingen: ueber, ausregelzeit: aus, bleibend, instabil, urteil,
    konstruktion: instabil ? [] : [
      { art: 'hilfslinie', t1: g.td, x1: xE + band, t2: tEnde, x2: xE + band },
      { art: 'hilfslinie', t1: g.td, x1: xE - band, t2: tEnde, x2: xE - band },
      ...(ueber >= 1 ? [{ art: 'massY', t: t[iMax], a: xE, b: xMax, text: 'Δxm' } as Konstruktion] : []),
      { art: 'mass', a: g.td, b: letzte, text: 'Ausregelzeit' },
    ],
  }
}
