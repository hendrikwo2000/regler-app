// Der Rechenkern wird gegen Systeme geprueft, deren Sprungantwort sich von
// Hand ausrechnen laesst. Nur so ist belegbar, dass die Kurven stimmen.

import { describe, expect, it } from 'vitest'
import { ZIELPUNKTE, simuliere } from './kreis'
import { berechneKennwerte } from './kennwerte'
import { hatDAnteil, hatIAnteil } from './regler'
import type { ReglerParameter, Streckenblock } from './typen'

const pRegler = (kp: number): ReglerParameter => ({ typ: 'P', kp, tn: 0, tv: 0, n: 10 })

function pt1(k: number, t1: number, id = 'a'): Streckenblock {
  return { id, art: 'PT1', k, t1 }
}

/** Groesste absolute Abweichung zwischen Simulation und Formel. */
function maxFehler(
  t: Float64Array,
  y: Float64Array,
  formel: (t: number) => number,
): number {
  let max = 0
  for (let i = 0; i < t.length; i++) max = Math.max(max, Math.abs(y[i] - formel(t[i])))
  return max
}

describe('PT1-Strecke ohne Regler', () => {
  it('trifft y = K*(1 - e^(-t/T1))', () => {
    const K = 2
    const T1 = 1.5
    const erg = simuliere({
      strecke: [pt1(K, T1)],
      regler: pRegler(1),
      sollwert: 1,
      geschlossen: false,
      dauer: 10,
      schrittweite: 0.005,
      roh: true,
    })
    expect(maxFehler(erg.t, erg.y, (t) => K * (1 - Math.exp(-t / T1)))).toBeLessThan(1e-9)
  })
})

describe('PT1-Strecke mit P-Regler', () => {
  const K = 2
  const T1 = 1.5
  const Kp = 3
  const kreisverstaerkung = Kp * K
  const tErsatz = T1 / (1 + kreisverstaerkung)
  const yEnd = kreisverstaerkung / (1 + kreisverstaerkung)

  const erg = simuliere({
    strecke: [pt1(K, T1)],
    regler: pRegler(Kp),
    sollwert: 1,
    geschlossen: true,
    dauer: 5,
    schrittweite: 0.0005,
    roh: true,
  })

  it('trifft die analytische Loesung des geschlossenen Kreises', () => {
    expect(maxFehler(erg.t, erg.y, (t) => yEnd * (1 - Math.exp(-t / tErsatz)))).toBeLessThan(1e-9)
  })

  it('liefert die bleibende Regelabweichung 1/(1+Kp*Ks)', () => {
    const k = berechneKennwerte(erg.t, erg.y, 1)
    expect(k.bleibendeRegelabweichung).toBeCloseTo(1 / (1 + kreisverstaerkung), 6)
    expect(k.ueberschwingen).toBeCloseTo(0, 6)
  })

  it('liefert die Ausregelzeit T_ers * ln(20) fuer das 5-Prozent-Band', () => {
    const k = berechneKennwerte(erg.t, erg.y, 1, 0.05)
    expect(k.ausregelzeit).toBeCloseTo(tErsatz * Math.log(20), 3)
    // Ohne Ueberschwingen fallen An- und Ausregelzeit zusammen.
    expect(k.anregelzeit).toBeCloseTo(tErsatz * Math.log(20), 3)
  })

  it('haelt die Stellgroesse endlich (kein Nadelimpuls beim Sprung)', () => {
    expect(erg.u[0]).toBeCloseTo(Kp, 9)
  })

  it('liefert die Anstiegszeit T_ers * ln(9) (10 % auf 90 % des Hubs)', () => {
    const k = berechneKennwerte(erg.t, erg.y, 1)
    expect(k.anstiegszeit).toBeCloseTo(tErsatz * Math.log(9), 3)
  })
})

describe('PT2-Strecke', () => {
  it('trifft die gedaempfte Schwingung fuer D < 1', () => {
    const K = 1.5
    const T = 0.8
    const D = 0.5
    const erg = simuliere({
      strecke: [{ id: 'a', art: 'PT2', k: K, t: T, d: D }],
      regler: pRegler(1),
      sollwert: 1,
      geschlossen: false,
      dauer: 8,
      schrittweite: 0.002,
      roh: true,
    })
    const wd = Math.sqrt(1 - D * D) / T
    const formel = (t: number) =>
      K *
      (1 -
        Math.exp((-D * t) / T) *
          (Math.cos(wd * t) + (D / Math.sqrt(1 - D * D)) * Math.sin(wd * t)))
    expect(maxFehler(erg.t, erg.y, formel)).toBeLessThan(1e-8)
  })

  it('trifft den aperiodischen Grenzfall D = 1', () => {
    const K = 1
    const T = 0.7
    const erg = simuliere({
      strecke: [{ id: 'a', art: 'PT2', k: K, t: T, d: 1 }],
      regler: pRegler(1),
      sollwert: 1,
      geschlossen: false,
      dauer: 8,
      schrittweite: 0.002,
      roh: true,
    })
    expect(maxFehler(erg.t, erg.y, (t) => K * (1 - (1 + t / T) * Math.exp(-t / T)))).toBeLessThan(1e-9)
  })

  it('hat die Ueberschwingweite exp(-D*pi/sqrt(1-D^2))', () => {
    const D = 0.5
    const T = 1
    const erg = simuliere({
      strecke: [{ id: 'a', art: 'PT2', k: 1, t: T, d: D }],
      regler: pRegler(1),
      sollwert: 1,
      geschlossen: false,
      dauer: 20,
      schrittweite: 0.002,
      roh: true,
    })
    const k = berechneKennwerte(erg.t, erg.y, 1)
    const erwartet = Math.exp((-D * Math.PI) / Math.sqrt(1 - D * D)) * 100
    expect(k.ueberschwingen).toBeCloseTo(erwartet, 2)
  })
})

describe('Verkettung', () => {
  const T1 = 1
  const T2 = 2

  it('zwei PT1 in Reihe treffen die Partialbruchloesung', () => {
    const erg = simuliere({
      strecke: [pt1(1, T1, 'a'), pt1(1, T2, 'b')],
      regler: pRegler(1),
      sollwert: 1,
      geschlossen: false,
      dauer: 25,
      schrittweite: 0.005,
      roh: true,
    })
    const formel = (t: number) =>
      1 - (T1 * Math.exp(-t / T1) - T2 * Math.exp(-t / T2)) / (T1 - T2)
    expect(maxFehler(erg.t, erg.y, formel)).toBeLessThan(1e-9)
  })

  it('zwei PT1 in Reihe verhalten sich wie ein PT2 mit D >= 1', () => {
    const T = Math.sqrt(T1 * T2)
    const D = (T1 + T2) / (2 * T)
    expect(D).toBeGreaterThanOrEqual(1)

    const gemeinsam = {
      regler: pRegler(1),
      sollwert: 1,
      geschlossen: false,
      dauer: 25,
      schrittweite: 0.005,
      roh: true,
    } as const
    const kette = simuliere({ strecke: [pt1(1, T1, 'a'), pt1(1, T2, 'b')], ...gemeinsam })
    const ersatz = simuliere({ strecke: [{ id: 'c', art: 'PT2', k: 1, t: T, d: D }], ...gemeinsam })

    let max = 0
    for (let i = 0; i < kette.y.length; i++) max = Math.max(max, Math.abs(kette.y[i] - ersatz.y[i]))
    expect(max).toBeLessThan(1e-9)
  })

  it('die Reihenfolge der Bloecke aendert die Kurve nicht', () => {
    const gemeinsam = {
      regler: pRegler(2),
      sollwert: 1,
      geschlossen: true,
      dauer: 20,
      schrittweite: 0.002,
      roh: true,
    } as const
    const a = simuliere({
      strecke: [pt1(1, 1, 'a'), { id: 'b', art: 'PT2', k: 1, t: 0.6, d: 0.8 }],
      ...gemeinsam,
    })
    const b = simuliere({
      strecke: [{ id: 'b', art: 'PT2', k: 1, t: 0.6, d: 0.8 }, pt1(1, 1, 'a')],
      ...gemeinsam,
    })
    let max = 0
    for (let i = 0; i < a.y.length; i++) max = Math.max(max, Math.abs(a.y[i] - b.y[i]))
    expect(max).toBeLessThan(1e-9)
  })
})

describe('Totzeit', () => {
  const Tt = 2
  const T1 = 1

  it('verschiebt die Kurve zeitlich, ohne die Form zu aendern', () => {
    const gemeinsam = {
      regler: pRegler(1),
      sollwert: 1,
      geschlossen: false,
      dauer: 15,
      schrittweite: 0.004,
      roh: true,
    } as const
    const ohne = simuliere({ strecke: [pt1(1, T1)], ...gemeinsam })
    const mit = simuliere({
      strecke: [pt1(1, T1), { id: 'tt', art: 'Totzeit', tt: Tt }],
      ...gemeinsam,
    })

    const versatz = Math.round(Tt / 0.004)
    let max = 0
    for (let i = versatz; i < mit.y.length; i++) {
      max = Math.max(max, Math.abs(mit.y[i] - ohne.y[i - versatz]))
    }
    expect(max).toBeLessThan(1e-9)

    // Vor Ablauf der Totzeit passiert am Ausgang gar nichts.
    for (let i = 0; i < versatz; i++) expect(mit.y[i]).toBe(0)
  })

  // Rechnerisch ist es egal, ob die Totzeit vor oder hinter dem PT1 steht.
  // Numerisch nicht ganz: steht sie vorne, springt ihr Ausgang mitten in
  // einen RK4-Schritt hinein, und ein Verfahren mit fester Schrittweite kann
  // eine Sprungstelle nicht exakt treffen. Der Fehler ist genau h/6 gross,
  // tritt einmalig an der Flanke auf und halbiert sich mit der Schrittweite -
  // deshalb wird hier nicht auf null geprueft, sondern auf dieses Verhalten.
  const ordnungsFehler = (h: number): number => {
    const gemeinsam = {
      regler: pRegler(1),
      sollwert: 1,
      geschlossen: false,
      dauer: 15,
      schrittweite: h,
      roh: true,
    } as const
    const hinten = simuliere({
      strecke: [pt1(1, T1), { id: 'tt', art: 'Totzeit', tt: Tt }],
      ...gemeinsam,
    })
    const vorne = simuliere({
      strecke: [{ id: 'tt', art: 'Totzeit', tt: Tt }, pt1(1, T1)],
      ...gemeinsam,
    })
    let max = 0
    for (let i = 0; i < hinten.y.length; i++) max = Math.max(max, Math.abs(hinten.y[i] - vorne.y[i]))
    return max
  }

  it('wirkt an jeder Stelle der Kette gleich - bis auf den Diskretisierungsfehler an der Flanke', () => {
    const grob = ordnungsFehler(0.004)
    expect(grob).toBeLessThan(0.004)
  })

  it('dieser Restfehler geht mit der Schrittweite zurueck', () => {
    const grob = ordnungsFehler(0.004)
    const fein = ordnungsFehler(0.002)
    expect(fein).toBeLessThan(0.6 * grob)
  })
})

describe('Kennwerte', () => {
  it('liest Ueberschwingen und Zeiten aus einer bekannten Kurve', () => {
    // Kunstliche Kurve: Endwert 1, ein Ueberschwinger von genau 20 %.
    const n = 1001
    const t = new Float64Array(n)
    const y = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      const zeit = i * 0.01
      t[i] = zeit
      y[i] = 1 - Math.exp(-zeit) * Math.cos(2 * Math.PI * zeit)
    }
    // Maximum der Huellkurve liegt bei einer halben Periode.
    const k = berechneKennwerte(t, y, 1, 0.05)
    expect(k.yEnd).toBeCloseTo(1, 3)
    expect(k.ueberschwingen).toBeGreaterThan(0)
    expect(k.anregelzeit).not.toBeNull()
    expect(k.ausregelzeit).not.toBeNull()
    expect(k.ausregelzeit!).toBeGreaterThanOrEqual(k.anregelzeit!)
    expect(k.eingeschwungen).toBe(true)
  })

  it('meldet eine nicht eingeschwungene Kurve', () => {
    const n = 200
    const t = new Float64Array(n)
    const y = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      t[i] = i * 0.1
      y[i] = 0.5 * t[i]
    }
    const k = berechneKennwerte(t, y, 1)
    expect(k.eingeschwungen).toBe(false)
  })
})

describe('Neue Reglertypen (I, D, PD)', () => {
  it('I-Regler hat am Anfang keine Stellgroesse - der Integrator startet bei 0', () => {
    const erg = simuliere({
      strecke: [pt1(2, 1.5)],
      regler: { typ: 'I', kp: 3, tn: 2, tv: 0, n: 10 },
      sollwert: 1,
      geschlossen: true,
      dauer: 5,
      schrittweite: 0.01,
      roh: true,
    })
    expect(erg.u[0]).toBeCloseTo(0, 9)
  })

  it('I-Regler raeumt die bleibende Regelabweichung weg wie ein PI-Regler', () => {
    const erg = simuliere({
      strecke: [pt1(2, 1.5)],
      regler: { typ: 'I', kp: 3, tn: 2, tv: 0, n: 10 },
      sollwert: 1,
      geschlossen: true,
    })
    const k = berechneKennwerte(erg.t, erg.y, 1, 0.05, erg.endwert)
    expect(erg.eingeschwungen).toBe(true)
    // Toleranz passend zum Einschwing-Band (RUHE_BAND = 0,001) der
    // automatischen Simulationsdauer, nicht zur Analytik wie beim P-Regler.
    expect(k.bleibendeRegelabweichung).toBeCloseTo(0, 3)
  })

  it('D-Regler springt bei t=0 auf Kp*N*w - der reale D-Anteil reagiert sofort auf den Sprung', () => {
    const Kp = 2
    const N = 10
    const erg = simuliere({
      strecke: [pt1(1, 1)],
      regler: { typ: 'D', kp: Kp, tn: 0, tv: 0.3, n: N },
      sollwert: 1,
      geschlossen: true,
      dauer: 5,
      schrittweite: 0.005,
      roh: true,
    })
    expect(erg.u[0]).toBeCloseTo(Kp * N * 1, 6)
  })

  it('D-Regler regelt eine bleibende Regelabweichung nicht aus (DC-Verstaerkung des Kreises ist null)', () => {
    const erg = simuliere({
      strecke: [pt1(1, 1)],
      regler: { typ: 'D', kp: 1, tn: 0, tv: 0.5, n: 10 },
      sollwert: 1,
      geschlossen: true,
    })
    const k = berechneKennwerte(erg.t, erg.y, 1, 0.05, erg.endwert)
    expect(erg.eingeschwungen).toBe(true)
    expect(k.yEnd).toBeCloseTo(0, 2)
    expect(k.bleibendeRegelabweichung).toBeCloseTo(1, 2)
  })

  it('PD-Regler hat keinen I-Anteil, PI-Regler keinen D-Anteil', () => {
    const pdRegler: ReglerParameter = { typ: 'PD', kp: 1, tn: 5, tv: 0.5, n: 10 }
    const piRegler: ReglerParameter = { typ: 'PI', kp: 1, tn: 5, tv: 0.5, n: 10 }
    expect(hatIAnteil(pdRegler)).toBe(false)
    expect(hatDAnteil(piRegler)).toBe(false)
    expect(hatIAnteil(piRegler)).toBe(true)
    expect(hatDAnteil(pdRegler)).toBe(true)
  })
})

describe('ITAE und maximale Stellgroesse', () => {
  const strecke = [pt1(2, 1.5)]
  const regler = pRegler(3)

  it('itae stimmt mit der Trapezregel ueber die volle (rohe) Kurve ueberein', () => {
    const erg = simuliere({
      strecke,
      regler,
      sollwert: 1,
      geschlossen: true,
      dauer: 5,
      schrittweite: 0.01,
      roh: true,
    })
    let erwartet = 0
    for (let i = 1; i < erg.t.length; i++) {
      const f0 = erg.t[i - 1] * Math.abs(erg.e[i - 1])
      const f1 = erg.t[i] * Math.abs(erg.e[i])
      erwartet += 0.5 * (f0 + f1) * (erg.t[i] - erg.t[i - 1])
    }
    expect(erg.itae).toBeCloseTo(erwartet, 6)
  })

  it('uMax ist das Maximum von |u(t)|', () => {
    const erg = simuliere({
      strecke,
      regler,
      sollwert: 1,
      geschlossen: true,
      dauer: 5,
      schrittweite: 0.01,
      roh: true,
    })
    let erwartet = 0
    for (let i = 0; i < erg.u.length; i++) erwartet = Math.max(erwartet, Math.abs(erg.u[i]))
    expect(erg.uMax).toBeCloseTo(erwartet, 9)
  })

  it('itae und uMax bleiben beim Zuschneiden/Ausduennen fuer die Anzeige erhalten', () => {
    const gemeinsam = { strecke, regler, sollwert: 1, geschlossen: true, dauer: 5, schrittweite: 0.0005 } as const
    const roh = simuliere({ ...gemeinsam, roh: true })
    const angezeigt = simuliere(gemeinsam)
    expect(angezeigt.t.length).toBeLessThan(roh.t.length)
    expect(angezeigt.itae).toBeCloseTo(roh.itae, 9)
    expect(angezeigt.uMax).toBeCloseTo(roh.uMax, 9)
  })
})

describe('Stellgroessenbegrenzung und Anti-Windup', () => {
  const strecke = [pt1(2, 1.5)]
  const regler: ReglerParameter = { typ: 'PID', kp: 3, tn: 2, tv: 0.3, n: 10 }
  const gemeinsam = { strecke, regler, sollwert: 1, geschlossen: true, dauer: 5, schrittweite: 0.001 } as const

  it('laesst das Verhalten bei ausgeschalteter Begrenzung exakt unveraendert (Pflicht-Akzeptanzkriterium)', () => {
    const ohne = simuliere({ ...gemeinsam, roh: true })
    const mitAusgeschalteterBegrenzung = simuliere({
      ...gemeinsam,
      roh: true,
      begrenzung: { aktiv: false, uMin: -0.1, uMax: 0.1 },
    })
    let maxAbweichung = 0
    for (let i = 0; i < ohne.y.length; i++) {
      maxAbweichung = Math.max(maxAbweichung, Math.abs(ohne.y[i] - mitAusgeschalteterBegrenzung.y[i]))
    }
    expect(maxAbweichung).toBe(0)
    expect(mitAusgeschalteterBegrenzung.saettigungsAnteil).toBe(0)
  })

  it('haelt u(t) innerhalb von u_min/u_max, wenn die Begrenzung aktiv ist', () => {
    const erg = simuliere({
      ...gemeinsam,
      roh: true,
      begrenzung: { aktiv: true, uMin: -0.5, uMax: 0.5 },
    })
    for (let i = 0; i < erg.u.length; i++) {
      expect(erg.u[i]).toBeGreaterThanOrEqual(-0.5 - 1e-12)
      expect(erg.u[i]).toBeLessThanOrEqual(0.5 + 1e-12)
    }
    // Mit dem hohen Kp dieses Reglers wird die enge Grenze auch tatsaechlich erreicht.
    expect(erg.saettigungsAnteil).toBeGreaterThan(0)
  })

  /**
   * Einfacher, von der Produktionslogik unabhaengiger Euler-Vergleichslauf:
   * PI-Regler mit Stellgroessenbegrenzung, einmal mit und einmal ohne
   * Conditional Integration. Dient nur als Referenz fuer den
   * Anti-Windup-Akzeptanztest - kein Teil des Rechenkerns. Euler statt RK4
   * reicht, weil beide Varianten mit demselben (groben) Verfahren laufen und
   * nur relativ zueinander verglichen werden.
   */
  function naiverEulerVergleich(opts: {
    K: number
    T1: number
    Kp: number
    Tn: number
    uMin: number
    uMax: number
    sollwert: number
    dauer: number
    dt: number
    antiWindup: boolean
  }): number[] {
    const { K, T1, Kp, Tn, uMin, uMax, sollwert, dauer, dt, antiWindup } = opts
    let y = 0
    let integrator = 0
    const werte: number[] = []
    for (let zeit = 0; zeit <= dauer; zeit += dt) {
      const e = sollwert - y
      const uUnclamped = Kp * e + (Kp / Tn) * integrator
      const gesaettigt = (uUnclamped > uMax && e > 0) || (uUnclamped < uMin && e < 0)
      if (!antiWindup || !gesaettigt) integrator += e * dt
      const u = Math.min(uMax, Math.max(uMin, uUnclamped))
      y += ((-y + K * u) / T1) * dt
      werte.push(y)
    }
    return werte
  }

  it('Anti-Windup erholt sich nach der Saettigung schneller und mit weniger Ueberschwingen als naive Begrenzung', () => {
    // Kp hoch genug fuer deutliches Ueberschwingen, u_max/u_min eng genug fuer
    // Saettigung, aber komfortabel ueber dem stationaeren u (= w/K = 1), sonst
    // liegt der Beharrungswert selbst schon auf der Grenze.
    const basis = { K: 1, T1: 1, Kp: 10, Tn: 1, uMin: -2, uMax: 2, sollwert: 1, dauer: 20, dt: 0.001 }
    const naiv = naiverEulerVergleich({ ...basis, antiWindup: false })
    const antiWindupReferenz = naiverEulerVergleich({ ...basis, antiWindup: true })

    // Die reale Engine mit Conditional Integration soll sich dem Referenzlauf
    // annaehern - nicht der naiven Variante ohne Anti-Windup.
    const kette = [pt1(basis.K, basis.T1)]
    const piRegler: ReglerParameter = { typ: 'PI', kp: basis.Kp, tn: basis.Tn, tv: 0, n: 10 }
    const engine = simuliere({
      strecke: kette,
      regler: piRegler,
      sollwert: basis.sollwert,
      geschlossen: true,
      dauer: basis.dauer,
      schrittweite: basis.dt,
      roh: true,
      begrenzung: { aktiv: true, uMin: basis.uMin, uMax: basis.uMax },
    })

    const ueberschwingen = (y: number[] | Float64Array) => {
      let max = -Infinity
      for (let i = 0; i < y.length; i++) max = Math.max(max, y[i])
      return max - basis.sollwert
    }

    expect(ueberschwingen(antiWindupReferenz)).toBeLessThan(ueberschwingen(naiv))
    expect(ueberschwingen(engine.y)).toBeLessThan(ueberschwingen(naiv))

    // "Ausregelzeit" wie in kennwerte.ts: Zeitpunkt, ab dem die Kurve
    // dauerhaft im 2-%-Band um w bleibt - mit Anti-Windup deutlich frueher.
    const ausregelzeit = (y: number[] | Float64Array, dt: number) => {
      let letzterAusserhalb = -1
      for (let i = 0; i < y.length; i++) {
        if (Math.abs(y[i] - basis.sollwert) > 0.02) letzterAusserhalb = i
      }
      return letzterAusserhalb < 0 ? 0 : letzterAusserhalb * dt
    }

    expect(ausregelzeit(antiWindupReferenz, basis.dt)).toBeLessThan(ausregelzeit(naiv, basis.dt))
    expect(ausregelzeit(engine.y, engine.schrittweite)).toBeLessThan(ausregelzeit(naiv, basis.dt))
  })
})

describe('Stoergroessensprung', () => {
  it('laesst das Verhalten bei dz = 0 exakt unveraendert (Pflicht-Akzeptanzkriterium)', () => {
    const strecke = [pt1(2, 1.5)]
    const regler = pRegler(3)
    const gemeinsam = {
      strecke,
      regler,
      sollwert: 1,
      geschlossen: true,
      dauer: 5,
      schrittweite: 0.001,
      roh: true,
    } as const
    const ohne = simuliere(gemeinsam)
    const mitAusgeschalteterStoerung = simuliere({ ...gemeinsam, stoerung: { dz: 0, tz: 2 } })
    let maxAbweichung = 0
    for (let i = 0; i < ohne.y.length; i++) {
      maxAbweichung = Math.max(maxAbweichung, Math.abs(ohne.y[i] - mitAusgeschalteterStoerung.y[i]))
    }
    expect(maxAbweichung).toBe(0)
  })

  it('folgt vor tz der Ruhelage und ab tz der analytischen Stoerantwort einer PT1-Strecke mit P-Regler', () => {
    // Sollwert 0: vor tz herrscht Ruhe (y = 0), ab tz wirkt z(t) am selben
    // Streckeneingang wie sonst u - die Stoerantwort hat deshalb dieselbe
    // Form wie eine normale Sprungantwort, nur mit K*dz statt w als Ziel und
    // um tz verschoben.
    const K = 2
    const T1 = 1.5
    const Kp = 3
    const dz = 1
    const tz = 2
    const erg = simuliere({
      strecke: [pt1(K, T1)],
      regler: pRegler(Kp),
      sollwert: 0,
      geschlossen: true,
      dauer: 6,
      schrittweite: 0.0005,
      roh: true,
      stoerung: { dz, tz },
    })
    const kreisverstaerkung = Kp * K
    const tErsatz = T1 / (1 + kreisverstaerkung)
    const yEnd = (K * dz) / (1 + kreisverstaerkung)
    let maxFehler = 0
    for (let i = 0; i < erg.t.length; i++) {
      const t = erg.t[i]
      const erwartet = t < tz ? 0 : yEnd * (1 - Math.exp(-(t - tz) / tErsatz))
      maxFehler = Math.max(maxFehler, Math.abs(erg.y[i] - erwartet))
    }
    // z(t) springt genau auf einen Rasterpunkt: wie bei der Totzeit an einer
    // Sprungstelle (siehe "Totzeit"-Tests oben) macht RK4 mit fester
    // Schrittweite dort einen einmaligen Fehler von der Groessenordnung
    // h/6 * Ableitungssprung, hier K*dz/T1 - kein Modellfehler.
    const ableitungssprung = (K * dz) / T1
    expect(maxFehler).toBeLessThan((ableitungssprung / 6) * erg.schrittweite * 2)
  })

  it('regelt einen Stoersprung nach dem Erreichen des Sollwerts wieder aus (I-Anteil)', () => {
    const erg = simuliere({
      strecke: [pt1(1, 1)],
      regler: { typ: 'PI', kp: 2, tn: 1, tv: 0, n: 10 },
      sollwert: 1,
      geschlossen: true,
      stoerung: { dz: -0.5, tz: 5 },
    })
    expect(erg.instabil).toBe(false)
    expect(erg.eingeschwungen).toBe(true)
    const k = berechneKennwerte(erg.t, erg.y, 1, 0.05, erg.endwert)
    expect(k.bleibendeRegelabweichung).toBeCloseTo(0, 2)
  })

  it('meldet, wenn tz ausserhalb der (fest vorgegebenen) Simulationsdauer liegt', () => {
    const erg = simuliere({
      strecke: [pt1(1, 1)],
      regler: pRegler(1),
      sollwert: 1,
      geschlossen: true,
      dauer: 3,
      stoerung: { dz: 1, tz: 10 },
    })
    expect(erg.hinweise.join(' ')).toContain('tz')
  })

  it('deckt einen spaeten Stoersprung auch bei automatischer Dauer ab, statt ihn abzuschneiden', () => {
    const erg = simuliere({
      strecke: [pt1(1, 1)],
      regler: pRegler(1),
      sollwert: 1,
      geschlossen: true,
      stoerung: { dz: 0.3, tz: 20 },
    })
    expect(erg.dauer).toBeGreaterThan(20)
    expect(erg.hinweise.join(' ')).not.toContain('tz')
  })
})

describe('Stabilitaet', () => {
  it('erkennt einen weglaufenden Kreis', () => {
    const erg = simuliere({
      strecke: [pt1(1, 1, 'a'), pt1(1, 1, 'b'), pt1(1, 1, 'c')],
      regler: pRegler(50),
      sollwert: 1,
      geschlossen: true,
    })
    expect(erg.instabil).toBe(true)
    expect(erg.hinweise.join(' ')).toContain('instabil')
  })

  it('haelt eine dreifache PT1-Kette unterhalb von Kkrit = 8 stabil', () => {
    const erg = simuliere({
      strecke: [pt1(1, 1, 'a'), pt1(1, 1, 'b'), pt1(1, 1, 'c')],
      regler: pRegler(7),
      sollwert: 1,
      geschlossen: true,
    })
    expect(erg.instabil).toBe(false)
  })

  // Eine instabile Kurve wurde frueher ungeausduennt weitergereicht - bis zu
  // 300.001 Punkte in einem SVG-Pfad. Das Zeichnen legte die Oberflaeche fuer
  // Sekunden lahm, und zwar genau dann, wenn man am Schieber dreht.
  it('duennt auch eine instabile Kurve auf die Zielpunktzahl aus', () => {
    const erg = simuliere({
      strecke: [pt1(1, 1, 'a'), { id: 'b', art: 'PT2', k: 1, t: 1, d: 0.7 }, { id: 'c', art: 'Totzeit', tt: 0.5 }],
      regler: { typ: 'PID', kp: 9, tn: 4, tv: 0.3786, n: 100 },
      sollwert: 1,
      geschlossen: true,
    })
    expect(erg.instabil).toBe(true)
    expect(erg.t.length).toBeLessThanOrEqual(ZIELPUNKTE + 2)
    expect(erg.y.length).toBe(erg.t.length)
    expect(erg.u.length).toBe(erg.t.length)
    expect(erg.e.length).toBe(erg.t.length)
  })

  it('behaelt beim Ausduennen den Anfang und das Ende der instabilen Kurve', () => {
    const vorgabe = {
      strecke: [pt1(1, 1, 'a'), pt1(1, 1, 'b'), pt1(1, 1, 'c')],
      regler: pRegler(50),
      sollwert: 1,
      geschlossen: true,
    }
    const gezeigt = simuliere(vorgabe)
    const voll = simuliere({ ...vorgabe, roh: true })
    expect(gezeigt.t[0]).toBe(voll.t[0])
    expect(gezeigt.t[gezeigt.t.length - 1]).toBe(voll.t[voll.t.length - 1])
    expect(gezeigt.y[gezeigt.y.length - 1]).toBe(voll.y[voll.y.length - 1])
  })
})
