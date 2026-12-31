// Gemessene Sprungantworten einlesen (.SIM aus BORIS oder CSV: Zeit und Wert je
// Zeile) und so aufbereiten, dass die normale Auswertung damit rechnen kann.

import type { Block, Generator } from './modell'
import type { Simulation } from './simulation'

export interface Reihe {
  t: number[]
  v: number[]
}

const PUNKTE = 2000

/** Zeilen ohne zwei Zahlen (Ueberschriften, Leerzeilen) werden uebergangen. */
export function leseReihe(text: string): Reihe | { fehler: string } {
  const t: number[] = [], v: number[] = []
  for (const zeile of text.split(/\r?\n/)) {
    const z = zeile.trim()
    // Semikolon (deutsche CSV), sonst Leerraum (.SIM), sonst Komma
    const teile = z.includes(';') ? z.split(';') : /\s/.test(z) ? z.split(/\s+/) : z.split(',')
    const [a, b] = teile.map((s) => s.trim().replace(/,$/, '').replace(/^"|"$/g, '').replace(',', '.'))
    if (!a || !b) continue
    const zeit = Number(a), wert = Number(b)
    if (!Number.isFinite(zeit) || !Number.isFinite(wert)) continue
    if (t.length && zeit <= t[t.length - 1]) continue
    t.push(zeit); v.push(wert)
  }
  return t.length >= 10 ? { t, v } : { fehler: 'Keine Messreihe erkannt: je Zeile Zeit und Wert, mindestens 10 Zeilen.' }
}

/** Sprung aus der y-Datei: Anfangswert, Hoehe und Zeitpunkt (ab Messbeginn). */
export function sprungAus(y: Reihe): Generator {
  const start = y.v[0], ende = y.v[y.v.length - 1]
  const amp = ende - start
  // konstantes y: der Sprung von 0 lag am Anfang der Messung
  if (Math.abs(amp) < 1e-9) return { amp: start || 1, offset: 0, td: 0 }
  const i = y.v.findIndex((w) => Math.abs(w - start) > Math.abs(amp) / 2)
  // bei Sprung zwischen zwei Messpunkten zaehlt der spaetere
  return { amp, offset: start, td: y.t[Math.max(0, i)] - y.t[0] }
}

function wert(r: Reihe, zeit: number, i: { n: number }): number {
  while (i.n < r.t.length - 2 && r.t[i.n + 1] < zeit) i.n++
  const t0 = r.t[i.n], t1 = r.t[i.n + 1]
  const f = Math.min(1, Math.max(0, (zeit - t0) / (t1 - t0)))
  return r.v[i.n] + f * (r.v[i.n + 1] - r.v[i.n])
}

/** Gleitender Mittelwert gegen Messrauschen (Fenster 1 % der Messung). */
function glaetten(x: number[]): number[] {
  const h = Math.max(1, Math.round(x.length / 200))
  return x.map((_, i) => {
    const r = Math.min(h, i, x.length - 1 - i)
    let s = 0
    for (let k = i - r; k <= i + r; k++) s += x[k]
    return s / (2 * r + 1)
  })
}

/**
 * Messung als "Simulation": gleichmaessiges Zeitraster ab 0. Ohne y-Datei wird
 * der Sprung aus sprung nachgebildet.
 */
export function messSimulation(x: Reihe, y: Reihe | null, sprung: Generator, glatt: boolean): Simulation {
  const t0 = x.t[0], dauer = x.t[x.t.length - 1] - t0
  const n = Math.min(PUNKTE, Math.max(x.t.length - 1, 200))
  const t: number[] = [], ein: number[] = []
  let aus: number[] = []
  const ix = { n: 0 }, iy = { n: 0 }
  for (let i = 0; i <= n; i++) {
    const zeit = (dauer * i) / n
    t.push(zeit)
    aus.push(wert(x, t0 + zeit, ix))
    ein.push(y ? wert(y, t0 + zeit, iy) : zeit >= sprung.td ? sprung.offset + sprung.amp : sprung.offset)
  }
  if (glatt) aus = glaetten(aus)
  const letzte = aus.slice(-Math.max(1, Math.round(n / 100)))
  const endwert = letzte.reduce((s, w) => s + w, 0) / letzte.length
  return { t, ein, stell: null, aus, dauer, dt: dauer / n, generator: sprung, geschlossen: false, abgebrochen: false, endwert }
}

export type Messart = 'P' | 'PT1' | 'PTn' | 'PT2s' | 'IT'

/** Zeit vom Sprung bis die Antwort sichtbar loslaeuft. */
function totzeit(sim: Simulation): number {
  const { t, aus, generator: g } = sim
  const i0 = Math.max(0, t.findIndex((v) => v >= g.td))
  const x0 = aus[Math.max(0, i0 - 1)]
  let spanne = 0
  for (const x of aus) spanne = Math.max(spanne, Math.abs(x - x0))
  const i = aus.findIndex((x, k) => k >= i0 && Math.abs(x - x0) > 0.005 * spanne)
  const tt = i < 0 ? 0 : t[i] - g.td
  return tt > 0.01 * sim.dauer ? Math.round((tt - sim.dt) * 100) / 100 : 0
}

/** Vorschlag, wie die Kurve auszuwerten ist - in der Oberflaeche umstellbar. */
export function vorschlag(sim: Simulation): Messart {
  const { t, aus, generator: g, endwert } = sim
  const n = aus.length - 1
  const i0 = Math.max(1, t.findIndex((v) => v >= g.td))
  const x0 = aus[i0 - 1], dx = endwert - x0, r = Math.sign(dx) || 1
  let spitze = -Infinity, sprungweite = 0, steil = 0, iSteil = i0
  for (let i = i0; i <= n; i++) {
    spitze = Math.max(spitze, r * aus[i])
    const s = r * (aus[i] - aus[i - 1])
    if (s > steil) { steil = s; iSteil = i }
    sprungweite = Math.max(sprungweite, s)
  }
  if (sprungweite > 0.9 * Math.abs(dx)) return 'P'
  if (spitze - r * endwert > 0.02 * Math.abs(dx)) return 'PT2s'
  // steigt am Ende noch so schnell wie im Mittel: ohne Ausgleich
  const spaet = r * (aus[n] - aus[Math.round(n * 0.9)]) / (0.1 * n)
  if (spaet > 0.5 * (Math.abs(dx) / (n - i0))) return 'IT'
  // steilste Stelle gleich am Anfang: ein Speicher
  return t[iSteil] - g.td - totzeit(sim) < 0.03 * sim.dauer ? 'PT1' : 'PTn'
}

/** Stellvertreter-Bloecke: sie sagen der Auswertung nur, welches Verfahren sie nehmen soll. */
export function bloeckeFuer(art: Messart, sim: Simulation): Block[] {
  const tt = art === 'P' || art === 'PT1' ? totzeit(sim) : 0
  const haupt: Block = art === 'P' ? { id: 'm', art: 'P', k: 1 }
    : art === 'PT1' ? { id: 'm', art: 'PT1', k: 1, t: 1 }
    : art === 'PT2s' ? { id: 'm', art: 'PT2s', k: 1, t: 1, d: 0.3 }
    : art === 'IT' ? { id: 'm', art: 'I', ti: 1 }
    : { id: 'm', art: 'PTeTb', k: 1, te: 1, tb: 10 }
  return tt > 0 ? [{ id: 'mt', art: 'Tt', tt }, haupt] : [haupt]
}
