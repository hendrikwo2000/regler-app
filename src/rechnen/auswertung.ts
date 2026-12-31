// Streckenidentifikation aus der Sprungantwort, je Streckentyp mit dem
// Verfahren und der Schreibweise der Formelsammlung (LF08, Kapitel 2):
//   P            KPS = Delta x / Delta y
//   P-T1         KPS, T1 (63-%-Methode, zweite Methode mit ln)
//   P-Tn (+Tt)   Wendetangente: KPS, Tu, Tg, Regelbarkeit Tu/Tg
//   P-T2s        KPS, ue, D = 1/sqrt(1 + (pi/ln ue)^2), Te = 2 tmax, omega0
//   I-T1         KPS = 1 (angenommen), KIS = Delta x/(Delta y Delta t), TIS = 1/KIS, T1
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
  /** Formelzeichen wie in der Formelsammlung, z. B. "KPS" */
  bez: string
  /** ausgeschrieben, z. B. "Proportionalbeiwert" */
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
  /** Rechenweg Zeile fuer Zeile wie auf dem Loesungsblatt */
  rechenweg: string[]
  konstruktion: Konstruktion[]
  /** Anfangs- und Endwert, Sprungzeitpunkt und -hoehe */
  x0: number
  xEnde: number
  t0: number
  dy: number
  /** Steigung vor dem Sprung (nur I-Glied mit Offset, sonst 0) */
  vorSteigung: number
}

export { N_TABELLE_TU_T as N_TABELLE } from './tabellen'

/** Regelbarkeit nach FS 3.1. */
export function regelbarkeit(q: number): string {
  if (!Number.isFinite(q)) return '–'
  if (q < 0.1) return 'sehr gut regelbar'
  if (q < 0.2) return 'gut regelbar'
  if (q < 0.4) return 'mäßig regelbar'
  if (q < 0.8) return 'schwer regelbar'
  return 'sehr schwer regelbar'
}

const VERZOEGERUNG = ['PT1', 'PT2', 'PTn', 'PT2s', 'PTeTb']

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

/** Zahl fuer den Rechenweg: deutsches Komma, feste Stellen. */
export const z = (v: number, s = 2) => (Number.isFinite(v) ? v.toFixed(s).replace('.', ',') : '–')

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

/** Zeit nach dem Sprung, bei der die Antwort p (0..1) ihres Weges erreicht (fuer Zeitprozentkennwerte). */
export function prozentZeit(sim: Simulation, p: number): number {
  const { t, aus: x, generator: g } = sim
  const i0 = Math.max(1, t.findIndex((v) => v >= g.td - 1e-9))
  const x0 = x[i0 - 1], xE = sim.endwert
  return durchgang(t, x, i0, x0 + p * (xE - x0), Math.sign(xE - x0) || 1) - g.td
}

export function auswerten(sim: Simulation, bloecke: Block[]): Auswertung {
  const { t, aus: x, generator: g } = sim
  const td = g.td
  const i0 = Math.max(1, t.findIndex((v) => v >= td - 1e-9))
  const x0 = x[i0 - 1]
  // Endwert aus der Weiterrechnung (bei I-Strecken gibt es keinen, dort der letzte Punkt)
  const xE = bloecke.some((b) => b.art === 'I') ? x[x.length - 1] : sim.endwert
  const dx = xE - x0
  const r = Math.sign(dx) || 1
  const amp = g.amp || 1
  const kps = dx / amp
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
  const basis = { x0, xEnde: xE, t0: td, dy: amp, vorSteigung: 0 }

  const kpsWert = kw('kps', 'KPS', 'Proportionalbeiwert', kps, '', 2, Math.max(0.05, 0.1 * Math.abs(kps)), true, 'Δx / Δy')
  const ttWert = kw('tt', 'Tt', 'Totzeit', tt, 's', 2, Math.max(0.2, 0.1 * tt))
  const kpsWeg = `KPS = Δx / Δy = (${z(xE)} V − ${z(x0)} V) / ${z(amp)} V = ${z(kps)}`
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
    const kis = (m - m0) / amp
    const t2 = tEnde, f2 = b + m * t2
    return {
      ...basis, methode, verfahren: 'Asymptote', vorSteigung: m0,
      werte: [
        kw('kps', 'KPS', 'Proportionalbeiwert', 1, '', 0, 0, false, 'angenommen'),
        kw('kis', 'KIS', 'Integrierbeiwert', kis, '1/s', 3, Math.max(0.02, 0.1 * Math.abs(kis)), true, 'Δx / (Δy · Δt)'),
        kw('tis', 'TIS', 'Integrierzeit', 1 / kis, 's', 2, Math.max(0.1, 0.1 * Math.abs(1 / kis)), true, '1 / KIS'),
        kw('t1', 'T1', hatTt ? 'Verzugszeit (inkl. Totzeit)' : 'Zeitkonstante', t1, 's', 2, Math.max(0.2, 0.1 * t1)),
      ],
      urteil: 'Integrierende Strecke (ohne Ausgleich): Die Antwort wächst ohne Endwert weiter. KPS wird zu 1 angenommen.' +
        (g.offset !== 0 ? ' Mit Offset steigt sie schon vor dem Sprung, dann wird die Auswertung ungenauer. Für saubere Werte Offset 0 wählen.' : ''),
      rechenweg: [
        'KPS = 1 (angenommen)',
        `Asymptote: m = Δx / Δt = ${z(m, 3)} V/s, Punkt P{${z(t2, 1)} s; ${z(f2)} V}`,
        `KIS = Δx / (Δy · Δt) = ${z(m - m0, 3)} V/s / ${z(amp)} V = ${z(kis, 3)} 1/s`,
        `TIS = 1 / KIS = ${z(1 / kis)} s`,
        `n = f(t2) − m · t2 = ${z(f2)} − ${z(m, 3)} · ${z(t2, 1)} = ${z(b)} V`,
        `t1 = (x0 − n) / m = ${z(tA)} s  →  T1 = t1 − t0 = ${z(tA)} s − ${z(td)} s = ${z(t1)} s`,
      ],
      konstruktion: [
        { art: 'hilfslinie', t1: 0, x1: x0 - m0 * td, t2: tEnde, x2: x0 + m0 * (tEnde - td) },
        { art: 'gerade', t1: tA, x1: b + m * tA, t2: tEnde, x2: b + m * tEnde },
        { art: 'mass', a: td, b: tA, text: 'T1' },
      ],
    }
  }

  if (methode === 'P') {
    return {
      ...basis, methode, verfahren: 'Endwert',
      werte: hatTt ? [kpsWert, ttWert] : [kpsWert],
      urteil: hatTt ? `Die Antwort folgt nach ${z(tt, 1)} s Totzeit sofort und voll.` : 'Die Antwort springt sofort mit. Es gibt keine Verzögerung abzulesen.',
      rechenweg: [kpsWeg, ...(hatTt ? [`Tt = ${z(tt)} s (Beginn der Antwort minus Sprungzeitpunkt)`] : [])],
      konstruktion: [...ende(), ...(hatTt ? [{ art: 'mass', a: td, b: tStart, text: 'Tt' } as Konstruktion] : [])],
    }
  }

  if (methode === 'PT1') {
    const x63 = x0 + 0.63212 * dx
    const t63 = durchgang(t, x, i0, x63, r)
    const T1 = t63 - tStart
    // zweite Methode an einem gut ablesbaren Punkt: halbe Zeitkonstante
    const ta = 0.5 * T1, xa = x0 + dx * (1 - Math.exp(-0.5))
    return {
      ...basis, methode, verfahren: '63-%-Methode',
      werte: [kpsWert, kw('t1', 'T1', 'Zeitkonstante', T1, 's', 2, Math.max(0.2, 0.1 * T1), true, 'bei 63,2 % von Δx'), ...(hatTt ? [ttWert] : [])],
      urteil: 'Nach einer Zeitkonstante hat die Antwort 63,2 % ihres Weges geschafft, nach 5 · T1 ist sie praktisch am Ziel.',
      rechenweg: [
        kpsWeg,
        `x(T1) = 0,63212 · (${z(xE)} V − ${z(x0)} V) + ${z(x0)} V = ${z(x63)} V`,
        `abgelesen bei t = ${z(t63)} s  →  T1 = ${z(t63)} s − ${z(tStart)} s = ${z(T1)} s`,
        `2. Methode: T1 = t1 / ln{(x∞ − x0)/(x∞ − x(t1))} = ${z(ta)} s / ln{${z(dx)}/${z(xE - xa)}} = ${z(T1)} s`,
      ],
      konstruktion: [
        ...ende(),
        { art: 'gerade', t1: tStart, x1: x0, t2: tStart + T1, x2: xE },
        { art: 'hilfslinie', t1: 0, x1: x63, t2: t63, x2: x63 },
        { art: 'hilfslinie', t1: t63, x1: x63, t2: t63, x2: x0 },
        { art: 'punkt', t: t63, x: x63 },
        { art: 'mass', a: tStart, b: t63, text: 'T1' },
        ...(hatTt ? [{ art: 'mass', a: td, b: tStart, text: 'Tt' } as Konstruktion] : []),
      ],
    }
  }

  if (methode === 'PT2s') {
    // Erstes Maximum in Sprungrichtung
    let iMax = x.length - 1
    for (let i = i0 + 1; i < x.length - 1; i++) {
      if (r * x[i] > r * x[i - 1] && r * x[i] >= r * x[i + 1]) { iMax = i; break }
    }
    const xMax = x[iMax]
    const ue = (xMax - xE) / dx
    const tmax = t[iMax] - td
    const te = 2 * tmax
    const ln = Math.log(Math.max(ue, 1e-6))
    const D = 1 / Math.sqrt(1 + (Math.PI / ln) ** 2)
    const we = (2 * Math.PI) / te
    const w0 = we / Math.sqrt(1 - D * D)
    const urteil = D < 0.3 ? `Schwach gedämpft (D = ${z(D)}): Die Strecke schwingt deutlich nach.` : `Gedämpft (D = ${z(D)}): Sie schwingt über und beruhigt sich schnell.`
    return {
      ...basis, methode, verfahren: 'Überschwingweite',
      werte: [
        kpsWert,
        kw('ue', 'ü', 'Überschwingweite', ue, '', 3, Math.max(0.03, 0.1 * ue), true, '(xmax − x∞) / (x∞ − x0)'),
        kw('tmax', 'tmax', 'Zeit bis zum 1. Maximum', tmax, 's', 2, Math.max(0.1, 0.1 * tmax), false, 'ab dem Sprung'),
        kw('d', 'D', 'Dämpfungsfaktor', D, '', 2, Math.max(0.03, 0.1 * D), true, '1 / √(1 + (π / ln ü)²)'),
        kw('w0', 'ω₀', 'Kennkreisfrequenz', w0, '1/s', 2, Math.max(0.05, 0.1 * w0), true, 'ωe / √(1 − D²), Te = 2 · tmax'),
      ],
      urteil,
      rechenweg: [
        kpsWeg,
        `ü = (xmax − x∞) / (x∞ − x0) = (${z(xMax)} − ${z(xE)}) / (${z(xE)} − ${z(x0)}) = ${z(ue, 3)}`,
        `D = 1 / √(1 + (π / ln ü)²) = 1 / √(1 + (π / ${z(ln, 3)})²) = ${z(D)}`,
        `tmax = ${z(t[iMax])} s − ${z(td)} s = ${z(tmax)} s  →  Te = 2 · tmax = ${z(te)} s`,
        `ωe = 2π / Te = ${z(we, 3)} 1/s  →  ω₀ = ωe / √(1 − D²) = ${z(w0, 3)} 1/s`,
      ],
      konstruktion: [
        ...ende(),
        { art: 'massY', t: t[iMax], a: xE, b: xMax, text: 'Δxm' },
        { art: 'hilfslinie', t1: t[iMax], x1: xMax, t2: t[iMax], x2: x0 },
        { art: 'mass', a: td, b: t[iMax], text: 'tmax' },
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
  return {
    ...basis, methode, verfahren: 'Wendetangente',
    werte: [
      kpsWert,
      kw('tu', 'Tu', 'Verzugszeit', tu, 's', 2, Math.max(0.2, 0.1 * tu), true, hatTt ? `Tu* = Tt + Tu, enthält Tt = ${z(tt, 1)} s` : undefined),
      kw('tg', 'Tg', 'Ausgleichszeit', tg, 's', 2, Math.max(0.2, 0.1 * tg)),
      kw('q', 'Tu/Tg', 'Regelbarkeit', q, '', 2, 0.03, false, regelbarkeit(q)),
    ],
    urteil: `${regelbarkeit(q).replace(/^./, (c) => c.toUpperCase())} (Tu/Tg = ${z(q)}).`,
    rechenweg: [
      kpsWeg,
      `Wendetangente durch den Wendepunkt (${z(tW)} s; ${z(xW)} V)`,
      `Schnitt mit x0: ${z(tA)} s  →  Tu = ${z(tA)} s − ${z(td)} s = ${z(tu)} s`,
      `Schnitt mit x∞: ${z(tB)} s  →  Tg = ${z(tB)} s − ${z(tA)} s = ${z(tg)} s`,
      `Tu / Tg = ${z(q)}  →  ${regelbarkeit(q)}`,
    ],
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
export function ausGerade(methode: Methode, aw: Auswertung, p1: { t: number; x: number }, p2: { t: number; x: number }): Record<string, number> {
  if (p2.t === p1.t) return {}
  const m = (p2.x - p1.x) / (p2.t - p1.t)
  if (m === 0) return {}
  const tBei = (x: number) => p1.t + (x - p1.x) / m
  const td = aw.t0
  if (methode === 'IT') {
    const m0 = aw.vorSteigung
    if (m === m0) return {}
    // Schnitt mit der Geraden vor dem Sprung: x0 + m0 (t - td)
    const tA = (aw.x0 - m0 * td - p1.x + m * p1.t) / (m - m0)
    const kis = (m - m0) / (aw.dy || 1)
    return { kis, tis: 1 / kis, t1: tA - td }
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
  // Beharrungswert aus der Weiterrechnung, die Anzeige endet oft kurz davor
  const xE = sim.abgebrochen ? x[x.length - 1] : sim.endwert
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
    ? 'Der Kreis ist instabil: Die Schwingung klingt nicht ab. KPR kleiner oder TN größer wählen.'
    : ueber < 1
      ? `Läuft ohne nennenswertes Überschwingen auf den Sollwert und liegt nach ${z(aus, 1)} s im Toleranzband (±5 %).`
      : `Schwingt ${ueber.toFixed(0)} % über und liegt nach ${z(aus, 1)} s im Toleranzband (±5 %).`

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

export interface Stoerauswertung {
  /** groesste Abweichung durch z, mit Vorzeichen */
  abweichung: number
  /** Zeit ab dem Stoersprung bis ins Band; null = bis zum Bildende nicht ausgeregelt */
  ausregelzeit: number | null
  /** Abweichung, die auf Dauer bleibt */
  bleibend: number
}

/**
 * Wirkung der Stoerung allein: Lauf mit z minus Lauf ohne z (die Strecke ist linear).
 * Band wie beim Fuehrungssprung: ±5 % der Sollwertaenderung.
 */
export function auswertenStoerung(mit: Simulation, ohne: Simulation, zeit: number): Stoerauswertung {
  const band = 0.05 * Math.abs(mit.generator.amp || 1)
  let abweichung = 0, letzte = zeit, draussen = false
  const n = Math.min(mit.aus.length, ohne.aus.length)
  for (let i = 0; i < n; i++) {
    if (mit.t[i] < zeit) continue
    const d = mit.aus[i] - ohne.aus[i]
    if (Math.abs(d) > Math.abs(abweichung)) abweichung = d
    draussen = Math.abs(d) > band
    if (draussen) letzte = mit.t[i]
  }
  return { abweichung, ausregelzeit: draussen || mit.abgebrochen ? null : letzte - zeit, bleibend: mit.endwert - ohne.endwert }
}
