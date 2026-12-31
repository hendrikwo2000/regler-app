// Sprungantwort der Strecke (offen) oder des Regelkreises (geschlossen).
//
// Gerechnet wird Block fuer Block mit fester Schrittweite. P-T1-Glieder
// laufen exakt (Sprunginvarianz: e^(-dt/T)), P-T2s per RK4, die Totzeit als
// Ringpuffer. Im geschlossenen Kreis sieht der Regler die Regelgroesse des
// vorigen Schritts - bei dt <= T/200 ist dieser Versatz nicht zu sehen.

import type { Block, Generator, Regler } from './modell'
import { automatischeDauer } from './modell'
import { ausrollen } from './ersatz'

export interface Simulationsvorgabe {
  generator: Generator
  bloecke: Block[]
  /** null = offene Strecke, sonst geschlossener Kreis mit diesem Regler */
  regler: Regler | null
  /** Dauer in Sekunden, ohne Angabe automatisch */
  dauer?: number
  /** Stoergroesse z: Sprung am Eingang der Strecke, hinter Regler bzw. Stellglied */
  stoerung?: Stoerung
}

export interface Stoerung {
  hoehe: number
  zeit: number
}

export interface Simulation {
  t: number[]
  /** Generator: Stellgroesse y (offen) oder Sollwert w (geschlossen) */
  ein: number[]
  /** Stellgroesse y des Reglers (nur geschlossen) */
  stell: number[] | null
  /** Regelgroesse x */
  aus: number[]
  dauer: number
  dt: number
  generator: Generator
  geschlossen: boolean
  /** Rechnung ist weggelaufen und wurde abgebrochen */
  abgebrochen: boolean
  /**
   * Beharrungswert der Regelgroesse aus einer laengeren, unsichtbaren Weiterrechnung.
   * Die Anzeige endet oft kurz vor dem Ziel; KPS aus ihrem letzten Punkt waere zu klein.
   */
  endwert: number
}

interface Zustand {
  y: number
  v: number
  stufen: Float64Array
  puffer: Float64Array
  zeiger: number
}

const ANZEIGEPUNKTE = 2000
const MAX_SCHRITTE = 400_000

function kleinsteZeit(bloecke: Block[], regler: Regler | null): number {
  let m = Infinity
  for (const b of bloecke) {
    if (b.art === 'PT1' || b.art === 'PTn') m = Math.min(m, b.t ?? 1)
    if (b.art === 'PT2') m = Math.min(m, b.t1 ?? 1, b.t2 ?? 1)
    if (b.art === 'PT2s') m = Math.min(m, (b.t ?? 1) * Math.max(0.2, b.d ?? 1))
  }
  if (regler?.dAn) m = Math.min(m, Math.max(regler.tvz, 0.01))
  return Number.isFinite(m) ? m : 1
}

export function waehleSchrittweite(dauer: number, bloecke: Block[], regler: Regler | null): number {
  const dt = Math.min(kleinsteZeit(bloecke, regler) / 200, dauer / 2000)
  return Math.max(dt, dauer / MAX_SCHRITTE)
}

function neuerZustand(b: Block, dt: number): Zustand {
  const z: Zustand = { y: 0, v: 0, stufen: new Float64Array(0), puffer: new Float64Array(0), zeiger: 0 }
  if (b.art === 'PT2') z.stufen = new Float64Array(2)
  if (b.art === 'PTn') z.stufen = new Float64Array(Math.max(1, Math.round(b.n ?? 1)))
  if (b.art === 'Tt') z.puffer = new Float64Array(Math.max(1, Math.round((b.tt ?? 0) / dt)))
  return z
}

/** Setzt den Block in den Beharrungszustand fuer den Eingang u0 und gibt seinen Ausgang zurueck. */
function beharrung(b: Block, z: Zustand, u0: number): number {
  const k = b.k ?? 1
  switch (b.art) {
    case 'P': return k * u0
    case 'PT1': z.y = k * u0; return z.y
    case 'PT2': z.stufen.fill(k * u0); return k * u0
    case 'PTn': z.stufen.fill(k * u0); return k * u0
    case 'PT2s': z.y = k * u0; z.v = 0; return z.y
    case 'I': return z.y
    case 'Tt': z.puffer.fill(u0); return u0
    default: return u0 // P-TeTb ist hier schon ausgerollt
  }
}

/** Ein Zeitschritt eines Blocks, Eingang waehrend des Schritts konstant. */
function schritt(b: Block, z: Zustand, ein: number, dt: number): number {
  const k = b.k ?? 1
  switch (b.art) {
    case 'P':
      return k * ein
    case 'PT1': {
      const a = Math.exp(-dt / (b.t ?? 1))
      z.y = a * z.y + (1 - a) * k * ein
      return z.y
    }
    case 'PT2': {
      const a1 = Math.exp(-dt / (b.t1 ?? 1)), a2 = Math.exp(-dt / (b.t2 ?? 1))
      z.stufen[0] = a1 * z.stufen[0] + (1 - a1) * k * ein
      z.stufen[1] = a2 * z.stufen[1] + (1 - a2) * z.stufen[0]
      return z.stufen[1]
    }
    case 'PTn': {
      const a = Math.exp(-dt / (b.t ?? 1))
      let s = k * ein
      for (let i = 0; i < z.stufen.length; i++) {
        z.stufen[i] = a * z.stufen[i] + (1 - a) * s
        s = z.stufen[i]
      }
      return s
    }
    case 'PT2s': {
      const t = b.t ?? 1, d = b.d ?? 1
      const f = (y: number, v: number) => (k * ein - 2 * d * t * v - y) / (t * t)
      const y0 = z.y, v0 = z.v
      const k1y = v0, k1v = f(y0, v0)
      const k2y = v0 + (dt / 2) * k1v, k2v = f(y0 + (dt / 2) * k1y, v0 + (dt / 2) * k1v)
      const k3y = v0 + (dt / 2) * k2v, k3v = f(y0 + (dt / 2) * k2y, v0 + (dt / 2) * k2v)
      const k4y = v0 + dt * k3v, k4v = f(y0 + dt * k3y, v0 + dt * k3v)
      z.y = y0 + (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y)
      z.v = v0 + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v)
      return z.y
    }
    case 'I':
      z.y += (dt * ein) / (b.ti ?? 1)
      return z.y
    case 'Tt': {
      const aus = z.puffer[z.zeiger]
      z.puffer[z.zeiger] = ein
      z.zeiger = (z.zeiger + 1) % z.puffer.length
      return aus
    }
    default:
      return ein // P-TeTb ist hier schon ausgerollt
  }
}

function kette(bloecke: Block[], zustaende: Zustand[], ein: number, dt: number): number {
  let s = ein
  for (let i = 0; i < bloecke.length; i++) s = schritt(bloecke[i], zustaende[i], s, dt)
  return s
}

interface Reglerzustand {
  integral: number
  /** PT1-gefilterte Regelabweichung fuer den realen D-Anteil */
  eFilter: number
}

function reglerAusgang(r: Regler, rz: Reglerzustand, e: number, dt: number): number {
  let s = 0
  if (r.pAn) s += e
  if (r.iAn) {
    rz.integral += e * dt
    s += rz.integral / r.tn
  }
  if (r.dAn) {
    // D-T1: Tv * s / (1 + Tvz * s), Tvz nicht kleiner als zwei Schritte
    const tvz = Math.max(r.tvz, 2 * dt)
    const a = Math.exp(-dt / tvz)
    // Tv*s/(1+Tvz*s) = Tv/Tvz * (1 - 1/(1+Tvz*s)): Abweichung minus ihr PT1-Abbild
    rz.eFilter = a * rz.eFilter + (1 - a) * e
    s += (r.tv / tvz) * (e - rz.eFilter)
  }
  return r.kp * s
}

export function simuliere(v: Simulationsvorgabe): Simulation {
  const { generator: g, regler } = v
  const bloecke = ausrollen(v.bloecke)
  const geschlossen = regler !== null
  const dauer = v.dauer && v.dauer > 0 ? v.dauer : automatischeDauer(v.bloecke, g, geschlossen)
  // Schrittweite so, dass der Sprungzeitpunkt genau auf das Raster faellt
  const roh = waehleSchrittweite(dauer, bloecke, regler)
  const dt = g.td > 0 ? g.td / Math.ceil(g.td / roh) : roh
  const zustaende = bloecke.map((b) => neuerZustand(b, dt))
  const rz: Reglerzustand = { integral: 0, eFilter: 0 }

  let x = 0
  if (!geschlossen) {
    // Strecke steht vor dem Sprung im Beharrungszustand des Offsets
    let s = g.offset
    for (let i = 0; i < bloecke.length; i++) s = beharrung(bloecke[i], zustaende[i], s)
    x = s
  } else if (g.offset !== 0) {
    // Kreis vorab mit konstantem Sollwert einschwingen lassen
    const vorlauf = Math.min(Math.round((dauer * 3) / dt), MAX_SCHRITTE)
    for (let i = 0; i < vorlauf; i++) {
      const u = reglerAusgang(regler, rz, g.offset - x, dt)
      x = kette(bloecke, zustaende, u, dt)
      if (!Number.isFinite(x) || Math.abs(x) > 1e6) break
    }
    if (!Number.isFinite(x) || Math.abs(x) > 1e6) {
      zustaende.splice(0, zustaende.length, ...bloecke.map((b) => neuerZustand(b, dt)))
      rz.integral = 0; rz.eFilter = 0; x = 0
    } else {
      rz.eFilter = g.offset - x
    }
  }

  const n = Math.round(dauer / dt)
  const jede = Math.max(1, Math.ceil(n / ANZEIGEPUNKTE))
  const t: number[] = [], ein: number[] = [], aus: number[] = []
  const stell: number[] | null = geschlossen ? [] : null
  let abgebrochen = false

  for (let i = 0; i <= n; i++) {
    const zeit = i * dt
    const w = zeit + 1e-9 >= g.td ? g.offset + g.amp : g.offset
    let u = w
    if (geschlossen) u = reglerAusgang(regler, rz, w - x, dt)
    if (i % jede === 0) {
      t.push(zeit); ein.push(w); aus.push(x)
      stell?.push(u)
    }
    const zUeber = v.stoerung && zeit + 1e-9 >= v.stoerung.zeit ? v.stoerung.hoehe : 0
    x = kette(bloecke, zustaende, u + zUeber, dt)
    if (!Number.isFinite(x) || Math.abs(x) > 1e6) { abgebrochen = true; break }
  }

  // Weiterrechnen bis zur Ruhe (hoechstens dreimal so lang), nur fuer den Endwert
  let endwert = x
  if (!abgebrochen) {
    const w = g.offset + g.amp
    const extra = Math.min(3 * n, MAX_SCHRITTE)
    let ruhig = 0
    for (let i = 0; i < extra && ruhig < 200; i++) {
      const u = geschlossen ? reglerAusgang(regler, rz, w - x, dt) : w
      // die Stoerung bleibt bestehen, sobald sie im Bild war
      const zUeber = v.stoerung && v.stoerung.zeit <= dauer ? v.stoerung.hoehe : 0
      const neu = kette(bloecke, zustaende, u + zUeber, dt)
      ruhig = Math.abs(neu - x) < 1e-9 * Math.max(1, Math.abs(neu)) ? ruhig + 1 : 0
      x = neu
      if (!Number.isFinite(x) || Math.abs(x) > 1e6) break
    }
    endwert = Number.isFinite(x) ? x : aus[aus.length - 1]
  }

  return { t, ein, stell, aus, dauer, dt, generator: g, geschlossen, abgebrochen, endwert }
}

/** Linear interpolierter Wert einer Kurve zur Zeit t. */
export function wertBei(sim: Simulation, kurve: number[], zeit: number): number {
  const { t } = sim
  if (!t.length) return NaN
  if (zeit <= t[0]) return kurve[0]
  if (zeit >= t[t.length - 1]) return kurve[t.length - 1]
  const schritt = t[1] - t[0]
  const i = Math.min(t.length - 2, Math.floor((zeit - t[0]) / schritt))
  const f = (zeit - t[i]) / schritt
  return kurve[i] + f * (kurve[i + 1] - kurve[i])
}
