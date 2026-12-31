// Regelgliedauslegung nach Formelsammlung Kapitel 3 (LF08, V 2.8).
// Alle Faktoren stehen in den Tabellen unten, Seite fuer Seite wie im Original,
// damit sie sich gegen das Papier pruefen lassen.

import type { Block, Generator, Regler } from './modell'
import { ausrollen } from './ersatz'
import { auswerten, auswertenKreis, z } from './auswertung'
import { simuliere } from './simulation'
import { N_TABELLE_TU_T } from './tabellen'

export type Reglertyp = 'P' | 'PI' | 'PD' | 'PID'
export type Regel = 'oppelt' | 'chr' | 'samal' | 'zn' | 'kuhn' | 'kompensation' | 'preuss' | 'kessler'

export interface Variante { id: string; name: string; optionen: { id: string; name: string }[] }

export interface Regelinfo {
  id: Regel
  name: string
  /** Fundstelle in der Formelsammlung */
  quelle: string
  typen: Reglertyp[]
  varianten: Variante[]
  /** wofuer die Regel gedacht ist */
  hinweis: string
}

export const REGELN: Regelinfo[] = [
  { id: 'chr', name: 'Chien/Hrones/Reswick', quelle: 'FS 3.4', typen: ['P', 'PI', 'PID'], hinweis: 'mit Überschwingen xm ≤ 20 %, ohne Überschwingen xm ≤ 5 %',
    varianten: [
      { id: 'ueber', name: 'Überschwingen', optionen: [{ id: 'ohne', name: 'ohne Überschwingen' }, { id: 'mit', name: 'mit Überschwingen' }] },
      { id: 'verhalten', name: 'Verhalten', optionen: [{ id: 'fuehrung', name: 'Führung' }, { id: 'stoerung', name: 'Störung' }] },
    ] },
  { id: 'oppelt', name: 'Oppelt', quelle: 'FS 3.3', typen: ['P', 'PI', 'PD', 'PID'], hinweis: 'optimiertes Störverhalten', varianten: [] },
  { id: 'samal', name: 'Samal', quelle: 'FS 3.5', typen: ['P', 'PI', 'PID'], hinweis: 'empirische Einstellwerte für langsame Regelkreise',
    varianten: [
      { id: 'art', name: 'Verlauf', optionen: [{ id: 'kriechend', name: 'kriechend' }, { id: 'schwingend', name: 'schwingend' }] },
      { id: 'verhalten', name: 'Verhalten', optionen: [{ id: 'fuehrung', name: 'Führung' }, { id: 'stoerung', name: 'Störung' }] },
    ] },
  { id: 'zn', name: 'Ziegler/Nichols (Schwingversuch)', quelle: 'FS 3.6', typen: ['P', 'PI', 'PID'], hinweis: 'aus KPRkrit und Tkrit an der Stabilitätsgrenze', varianten: [] },
  { id: 'kuhn', name: 'Kuhn (T-Summen-Regel)', quelle: 'FS 3.7', typen: ['P', 'PD', 'PI', 'PID'], hinweis: 'normal für P-Tn, schnell für P-T1 oder P-T2',
    varianten: [{ id: 'art', name: 'Einstellung', optionen: [{ id: 'normal', name: 'normal' }, { id: 'schnell', name: 'schnell' }] }] },
  { id: 'kompensation', name: 'Dynamische Kompensation', quelle: 'FS 3.8', typen: ['PI', 'PID'], hinweis: 'PI kompensiert die größte, PID die beiden größten Zeitkonstanten; Dämpfung D wird vorgegeben', varianten: [] },
  { id: 'preuss', name: 'Preuß (Betragsoptimum)', quelle: 'FS 3.9', typen: ['PI', 'PID'], hinweis: 'für KPS / (1 + T·s)^n, D = 1/√2', varianten: [] },
  { id: 'kessler', name: 'Kessler (I-T1)', quelle: 'FS 3.10', typen: ['PI'], hinweis: 'symmetrisches Optimum mit a = 2, dazu P-T1-Führungsfilter', varianten: [] },
]

/** Was eine Regel ueber die Strecke wissen muss. */
export interface Streckendaten {
  /** mit Ausgleich (P-Verhalten) oder ohne (I-Verhalten) */
  ausgleich: boolean
  kps: number
  tu: number
  tg: number
  /** nur ohne Ausgleich */
  kis: number
  tis: number
  t1: number
  /** Zeitkonstanten der Strecke, groesste zuerst (fuer Kompensation) */
  zeitkonstanten: number[]
  /** Summenzeitkonstante (Kuhn): Zeitkonstanten + Totzeit */
  tsum: number
  /** n gleiche Zeitkonstanten T (Preuss) */
  n: number
  T: number
}

export interface Einstellung {
  typ: Reglertyp
  kp: number
  /** Infinity = ohne I-Anteil */
  tn: number
  /** 0 = ohne D-Anteil */
  tv: number
  /** bei Oppelt PD gibt die Tabelle einen Bereich an */
  tvBereich?: [number, number]
  formeln: string[]
  zusatz?: string
}

type Fehler = { fehler: string }

// ---------- Tabellen ----------
type Zeile = { kp: number; tn?: [number, 'tu' | 'tg'] | 'unendlich'; tv?: [number, 'tu' | 'tg'] }

/** FS 3.4.2 (mit Ausgleich): KPR = kp · Tg/(KPS · Tu). */
const CHR_MIT_AUSGLEICH: Record<string, Partial<Record<Reglertyp, Zeile>>> = {
  'mit-stoerung': { P: { kp: 0.71 }, PI: { kp: 0.71, tn: [2.3, 'tu'] }, PID: { kp: 1.2, tn: [2.3, 'tu'], tv: [0.42, 'tu'] } },
  'mit-fuehrung': { P: { kp: 0.71 }, PI: { kp: 0.59, tn: [1, 'tg'] }, PID: { kp: 0.95, tn: [1.35, 'tg'], tv: [0.47, 'tu'] } },
  'ohne-stoerung': { P: { kp: 0.3 }, PI: { kp: 0.59, tn: [4, 'tu'] }, PID: { kp: 0.95, tn: [2.4, 'tu'], tv: [0.42, 'tu'] } },
  'ohne-fuehrung': { P: { kp: 0.3 }, PI: { kp: 0.34, tn: [1.2, 'tg'] }, PID: { kp: 0.59, tn: [1, 'tg'], tv: [0.5, 'tu'] } },
}
/** FS 3.4.1 (ohne Ausgleich): KPR = kp · 1/(KIS · Tu). */
const CHR_OHNE_AUSGLEICH: Record<string, Partial<Record<Reglertyp, Zeile>>> = {
  'mit-stoerung': { P: { kp: 0.71 }, PI: { kp: 0.71, tn: [2.3, 'tu'] }, PID: { kp: 1.2, tn: [2, 'tu'], tv: [0.42, 'tu'] } },
  'mit-fuehrung': { P: { kp: 0.71 }, PI: { kp: 0.6, tn: 'unendlich' }, PID: { kp: 0.95, tn: 'unendlich', tv: [0.47, 'tu'] } },
  'ohne-stoerung': { P: { kp: 0.3 }, PI: { kp: 0.59, tn: [4, 'tu'] }, PID: { kp: 0.95, tn: [2.4, 'tu'], tv: [0.42, 'tu'] } },
  'ohne-fuehrung': { P: { kp: 0.3 }, PI: { kp: 0.35, tn: 'unendlich' }, PID: { kp: 0.59, tn: 'unendlich', tv: [0.5, 'tu'] } },
}
/** FS 3.3.2 Oppelt mit Ausgleich: KPR = kp · Tg/(KPS · Tu); PD: TV = 0,22 ... 0,5 · Tu. */
const OPPELT_MIT: Record<Reglertyp, Zeile> = {
  P: { kp: 1 }, PI: { kp: 0.8, tn: [3, 'tu'] }, PD: { kp: 1.2, tv: [0.36, 'tu'] }, PID: { kp: 1.2, tn: [2, 'tu'], tv: [0.42, 'tu'] },
}
/** FS 3.3.1 Oppelt ohne Ausgleich: KPR = kp / (KIS · Tu). */
const OPPELT_OHNE: Record<Reglertyp, Zeile> = {
  P: { kp: 0.5 }, PI: { kp: 0.42, tn: [5.8, 'tu'] }, PD: { kp: 0.5, tv: [0.5, 'tu'] }, PID: { kp: 0.4, tn: [3.2, 'tu'], tv: [0.8, 'tu'] },
}
/** FS 3.5 Samal: KPR · Tu/Tg, TN/Tg, TV/Tg. */
const SAMAL: Record<string, Partial<Record<Reglertyp, { kp: number; tn?: number; tv?: number }>>> = {
  'kriechend-stoerung': { P: { kp: 0.11 }, PI: { kp: 0.16, tn: 0.51 }, PID: { kp: 0.68, tn: 0.6, tv: 0.68 } },
  'kriechend-fuehrung': { P: { kp: 0.13 }, PI: { kp: 0.1, tn: 0.57 }, PID: { kp: 0.38, tn: 0.51, tv: 0.6 } },
  'schwingend-stoerung': { P: { kp: 0.22 }, PI: { kp: 0.37, tn: 0.41 }, PID: { kp: 0.7, tn: 0.7, tv: 0.81 } },
  'schwingend-fuehrung': { P: { kp: 0.25 }, PI: { kp: 0.18, tn: 0.46 }, PID: { kp: 0.55, tn: 0.65, tv: 0.75 } },
}
/** FS 3.6 Ziegler/Nichols, Schwingungsversuch. */
const ZN: Partial<Record<Reglertyp, { kp: number; tn?: number; tv?: number }>> = {
  P: { kp: 0.5 }, PI: { kp: 0.45, tn: 0.85 }, PID: { kp: 0.6, tn: 0.5, tv: 0.12 },
}
/** FS 3.7 Kuhn: KPR = kp / KPS, TN und TV als Vielfaches von TSumme. */
const KUHN: Record<string, Partial<Record<Reglertyp, { kp: number; tn?: number; tv?: number }>>> = {
  normal: { P: { kp: 1 }, PD: { kp: 1, tv: 0.33 }, PI: { kp: 0.5, tn: 0.5 }, PID: { kp: 1, tn: 0.66, tv: 0.167 } },
  schnell: { PI: { kp: 1, tn: 0.7 }, PID: { kp: 2, tn: 0.8, tv: 0.167 } },
}

const zz = (v: number) => z(v, v !== 0 && Math.abs(v) < 0.1 ? 3 : 2)

export function auslegen(regel: Regel, typ: Reglertyp, varianten: Record<string, string>, d: Streckendaten, extra: { kkrit?: number; tkrit?: number; dVorgabe?: number } = {}): Einstellung | Fehler {
  const info = REGELN.find((r) => r.id === regel)!
  if (!info.typen.includes(typ)) return { fehler: `${info.name} kennt keinen ${typ}-Regler.` }
  const v = (id: string) => varianten[id] ?? info.varianten.find((x) => x.id === id)?.optionen[0].id ?? ''

  if (regel === 'chr' || regel === 'oppelt') {
    const zeile = regel === 'chr'
      ? (d.ausgleich ? CHR_MIT_AUSGLEICH : CHR_OHNE_AUSGLEICH)[`${v('ueber')}-${v('verhalten')}`][typ]
      : (d.ausgleich ? OPPELT_MIT : OPPELT_OHNE)[typ]
    if (!zeile) return { fehler: 'Diese Kombination steht nicht in der Tabelle.' }
    if (!(d.tu > 0)) return { fehler: 'Die Regel braucht Tu > 0 aus der Wendetangente bzw. Asymptote.' }
    const bezug = (x: [number, 'tu' | 'tg']) => x[0] * (x[1] === 'tu' ? d.tu : d.tg)
    const name = (x: [number, 'tu' | 'tg']) => `${zz(x[0])} · ${x[1] === 'tu' ? 'Tu' : 'Tg'}`
    let kp: number, kpFormel: string
    if (d.ausgleich) {
      if (!(d.kps > 0 && d.tg > 0)) return { fehler: 'Die Regel braucht KPS, Tu und Tg.' }
      kp = (zeile.kp * d.tg) / (d.kps * d.tu)
      kpFormel = `KPR = ${zz(zeile.kp)} · Tg / (KPS · Tu) = ${zz(zeile.kp)} · ${zz(d.tg)} / (${zz(d.kps)} · ${zz(d.tu)}) = ${zz(kp)}`
    } else {
      if (!(d.kis > 0)) return { fehler: 'Die Regel braucht KIS und Tu (= T1) der Strecke ohne Ausgleich.' }
      kp = zeile.kp / (d.kis * d.tu)
      kpFormel = `KPR = ${zz(zeile.kp)} / (KIS · Tu) = ${zz(zeile.kp)} / (${zz(d.kis)} · ${zz(d.tu)}) = ${zz(kp)}`
    }
    const tn = zeile.tn === undefined || zeile.tn === 'unendlich' ? Infinity : bezug(zeile.tn)
    const tv = zeile.tv ? bezug(zeile.tv) : 0
    const formeln = [kpFormel]
    if (zeile.tn === 'unendlich') formeln.push('TN = ∞ (ohne I-Anteil)')
    else if (zeile.tn) formeln.push(`TN = ${name(zeile.tn)} = ${zz(tn)} s`)
    const pdBereich = regel === 'oppelt' && d.ausgleich && typ === 'PD'
    if (pdBereich) formeln.push(`TV = 0,22 … 0,5 · Tu = ${zz(0.22 * d.tu)} … ${zz(0.5 * d.tu)} s (Mitte ${zz(tv)} s)`)
    else if (zeile.tv) formeln.push(`TV = ${name(zeile.tv)} = ${zz(tv)} s`)
    return { typ, kp, tn, tv, formeln, tvBereich: pdBereich ? [0.22 * d.tu, 0.5 * d.tu] : undefined }
  }

  if (regel === 'samal') {
    const zeile = SAMAL[`${v('art')}-${v('verhalten')}`][typ]
    if (!zeile) return { fehler: 'Diese Kombination steht nicht in der Tabelle.' }
    if (!d.ausgleich || !(d.tu > 0 && d.tg > 0)) return { fehler: 'Samal braucht Tu und Tg einer Strecke mit Ausgleich.' }
    const kp = (zeile.kp * d.tg) / d.tu
    const tn = zeile.tn ? zeile.tn * d.tg : Infinity
    const tv = zeile.tv ? zeile.tv * d.tg : 0
    return {
      typ, kp, tn, tv,
      formeln: [
        `KPR · Tu/Tg = ${zz(zeile.kp)}  →  KPR = ${zz(zeile.kp)} · ${zz(d.tg)} / ${zz(d.tu)} = ${zz(kp)}`,
        ...(zeile.tn ? [`TN / Tg = ${zz(zeile.tn)}  →  TN = ${zz(tn)} s`] : []),
        ...(zeile.tv ? [`TV / Tg = ${zz(zeile.tv)}  →  TV = ${zz(tv)} s`] : []),
      ],
      zusatz: 'Die Tabelle der Formelsammlung nennt KPR · Tu/Tg ohne KPS.',
    }
  }

  if (regel === 'zn') {
    const zeile = ZN[typ]!
    const { kkrit, tkrit } = extra
    if (!(kkrit && tkrit)) return { fehler: 'Die Strecke erreicht mit einem P-Regler keine Stabilitätsgrenze (kein KPRkrit).' }
    const kp = zeile.kp * kkrit, tn = zeile.tn ? zeile.tn * tkrit : Infinity, tv = zeile.tv ? zeile.tv * tkrit : 0
    return {
      typ, kp, tn, tv,
      formeln: [
        `Schwingversuch: KPRkrit = ${zz(kkrit)}, Tkrit = ${zz(tkrit)} s`,
        `KPR = ${zz(zeile.kp)} · KPRkrit = ${zz(kp)}`,
        ...(zeile.tn ? [`TN = ${zz(zeile.tn)} · Tkrit = ${zz(tn)} s`] : []),
        ...(zeile.tv ? [`TV = ${zz(zeile.tv)} · Tkrit = ${zz(tv)} s`] : []),
      ],
    }
  }

  if (regel === 'kuhn') {
    const zeile = KUHN[v('art')][typ]
    if (!zeile) return { fehler: `Die ${v('art') === 'schnell' ? 'schnelle' : 'normale'} Einstellung kennt keinen ${typ}-Regler.` }
    if (!d.ausgleich || !(d.kps > 0 && d.tsum > 0)) return { fehler: 'Kuhn braucht KPS und die Summenzeitkonstante TΣ einer Strecke mit Ausgleich.' }
    const kp = zeile.kp / d.kps, tn = zeile.tn ? zeile.tn * d.tsum : Infinity, tv = zeile.tv ? zeile.tv * d.tsum : 0
    return {
      typ, kp, tn, tv,
      formeln: [
        `TΣ = ${zz(d.tsum)} s`,
        `KPR = ${zz(zeile.kp)} / KPS = ${zz(kp)}`,
        ...(zeile.tn ? [`TN = ${zz(zeile.tn)} · TΣ = ${zz(tn)} s`] : []),
        ...(zeile.tv ? [`TV = ${zz(zeile.tv)} · TΣ = ${zz(tv)} s`] : []),
      ],
    }
  }

  if (regel === 'kompensation') {
    const D = extra.dVorgabe ?? 1 / Math.SQRT2
    const [t1, t2, t3] = d.zeitkonstanten
    if (!d.ausgleich || !(d.kps > 0)) return { fehler: 'Kompensation braucht eine Strecke mit Ausgleich.' }
    if (typ === 'PI') {
      if (!(t1 > 0 && t2 > 0)) return { fehler: 'PI-Kompensation braucht eine P-T2-Strecke mit T1 > T2.' }
      const tn = t1, kp = tn / (4 * d.kps * D * D * t2)
      return { typ, kp, tn, tv: 0, formeln: [`T1 = ${zz(t1)} s > T2 = ${zz(t2)} s, D = ${zz(D)}`, `TN = T1 = ${zz(tn)} s`, `KPR = TN / (4 · KPS · D² · T2) = ${zz(kp)}`] }
    }
    if (!(t1 > 0 && t2 > 0 && t3 > 0)) return { fehler: 'PID-Kompensation braucht eine P-T3-Strecke mit T1 > T2 > T3.' }
    const tn = t1 + t2, tv = (t1 * t2) / (t1 + t2), kp = tn / (4 * d.kps * D * D * t3)
    return { typ, kp, tn, tv, formeln: [`T1 = ${zz(t1)} s, T2 = ${zz(t2)} s, T3 = ${zz(t3)} s, D = ${zz(D)}`, `KPR = (T1 + T2) / (4 · KPS · D² · T3) = ${zz(kp)}`, `TN = T1 + T2 = ${zz(tn)} s`, `TV = T1 · T2 / (T1 + T2) = ${zz(tv)} s`] }
  }

  if (regel === 'preuss') {
    const { n, T, kps } = d
    if (!d.ausgleich || !(kps > 0 && T > 0)) return { fehler: 'Preuß braucht KPS, n und T einer P-Tn-Strecke.' }
    if (typ === 'PI') {
      if (!(n > 1)) return { fehler: 'Preuß PI braucht n > 1.' }
      const kp = (1 / (4 * kps)) * ((n + 2) / (n - 1)), tn = (T / 3) * (n + 2)
      return { typ, kp, tn, tv: 0, formeln: [`n = ${n}, T = ${zz(T)} s`, `KPR = 1/(4 · KPS) · (n + 2)/(n − 1) = ${zz(kp)}`, `TN = T/3 · (n + 2) = ${zz(tn)} s`] }
    }
    if (!(n > 2)) return { fehler: 'Preuß PID braucht n > 2.' }
    const kp = (1 / (16 * kps)) * ((7 * n + 16) / (n - 2)), tn = (T / 15) * (7 * n + 16), tv = (T * (n * n + 4 * n + 3)) / (7 * n + 16)
    return { typ, kp, tn, tv, formeln: [`n = ${n}, T = ${zz(T)} s`, `KPR = 1/(16 · KPS) · (7n + 16)/(n − 2) = ${zz(kp)}`, `TN = T/15 · (7n + 16) = ${zz(tn)} s`, `TV = T · (n² + 4n + 3)/(7n + 16) = ${zz(tv)} s`] }
  }

  // Kessler fuer I-T1
  if (d.ausgleich || !(d.tis > 0 && d.t1 > 0)) return { fehler: 'Kessler gilt für I-T1-Strecken (braucht TIS und T1).' }
  const a = 2
  const kp = (1 / a) * (d.tis / d.t1), tn = a * a * d.t1
  return {
    typ, kp, tn, tv: 0,
    formeln: [`a = 2, TIS = ${zz(d.tis)} s, T1 = ${zz(d.t1)} s`, `KPR = 1/a · TIS / T1 = ${zz(kp)}`, `TN = a² · T1 = ${zz(tn)} s`, `Führungsfilter: KPF = 1, T1F = TN = ${zz(tn)} s`],
    zusatz: 'Ohne den P-T1-Führungsfilter schwingt der Kreis beim Führungssprung deutlich über.',
  }
}

/** Reglertyp aus den eingeschalteten Anteilen. */
export function reglertyp(r: Regler): Reglertyp | null {
  if (!r.pAn) return null
  if (r.iAn && r.dAn) return 'PID'
  if (r.iAn) return 'PI'
  if (r.dAn) return 'PD'
  return 'P'
}

/** Einstellung in einen Regler fuer die Simulation uebersetzen. */
export function alsRegler(e: Einstellung, alt: Regler): Regler {
  return {
    ...alt,
    kp: e.kp,
    tn: Number.isFinite(e.tn) ? e.tn : alt.tn,
    tv: e.tv > 0 ? e.tv : alt.tv,
    pAn: true,
    iAn: Number.isFinite(e.tn),
    dAn: e.tv > 0,
  }
}

/** Streckendaten aus dem Aufbau und der offenen Sprungantwort. */
export function streckendaten(bloecke: Block[], generator: Generator): Streckendaten {
  const sim = simuliere({ generator, bloecke, regler: null })
  const aw = auswerten(sim, bloecke)
  const w = (id: string) => aw.werte.find((k) => k.id === id)?.wert ?? NaN
  const ausgleich = aw.methode !== 'IT'
  const roh = ausrollen(bloecke)
  const zk: number[] = []
  let tt = 0
  for (const b of roh) {
    if (b.art === 'PT1') zk.push(b.t ?? 0)
    if (b.art === 'PT2') zk.push(b.t1 ?? 0, b.t2 ?? 0)
    if (b.art === 'PTn') for (let i = 0; i < Math.round(b.n ?? 1); i++) zk.push(b.t ?? 0)
    if (b.art === 'PT2s') zk.push(2 * (b.d ?? 1) * (b.t ?? 0))
    if (b.art === 'Tt') tt += b.tt ?? 0
  }
  zk.sort((a, b) => b - a)
  // Eine reine I-Strecke hat T1 = 0; aus Rechenrauschen wuerde sonst ein riesiges KPR
  const t1 = w('t1') < 0.01 ? 0 : w('t1')
  const tu = ausgleich ? w('tu') : t1
  const tg = w('tg')
  // n und T: einzelnes P-Tn direkt, sonst aus der Tabelle (FS 1.1.2)
  const einzig = roh.filter((b) => b.art !== 'Tt')
  let n = NaN, T = NaN
  if (einzig.length === 1 && einzig[0].art === 'PTn') { n = Math.round(einzig[0].n ?? 1); T = einzig[0].t ?? NaN }
  else if (einzig.length === 1 && einzig[0].art === 'PT1') { n = 1; T = einzig[0].t ?? NaN }
  else if (ausgleich && tu > 0 && tg > 0) {
    let zeile = N_TABELLE_TU_T[0]
    for (const zl of N_TABELLE_TU_T) if (Math.abs(zl.tuTg - tu / tg) < Math.abs(zeile.tuTg - tu / tg)) zeile = zl
    n = zeile.n; T = tg / zeile.tgT
  }
  return {
    ausgleich,
    kps: ausgleich ? w('kps') : 1,
    tu: Number.isFinite(tu) ? tu : NaN,
    tg,
    kis: w('kis'), tis: w('tis'), t1,
    zeitkonstanten: zk,
    tsum: zk.reduce((s, x) => s + x, 0) + tt,
    n, T,
  }
}

/** Schwingversuch: KPRkrit per Intervallhalbierung, Tkrit aus der Schwingung an der Grenze. */
export function schwingversuch(bloecke: Block[]): { kkrit: number; tkrit: number } | null {
  const g: Generator = { amp: 1, offset: 0, td: 0 }
  const p = (kp: number): Regler => ({ kp, tn: 1, tv: 0, tvz: 0.1, pAn: true, iAn: false, dAn: false })
  const dauer = Math.max(20, 60 * ausrollen(bloecke).reduce((s, b) => s + (b.t ?? 0) + (b.t1 ?? 0) + (b.t2 ?? 0) + (b.tt ?? 0) + (b.n ?? 0) * (b.t ?? 0), 0) / 3)
  const instabil = (kp: number) => auswertenKreis(simuliere({ generator: g, bloecke, regler: p(kp), dauer })).instabil
  let lo = 0, hi = 1
  while (!instabil(hi)) { lo = hi; hi *= 2; if (hi > 4096) return null }
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (instabil(m)) hi = m; else lo = m }
  const kkrit = (lo + hi) / 2
  // Periodendauer: Abstand der Maxima in der zweiten Haelfte
  const sim = simuliere({ generator: g, bloecke, regler: p(kkrit), dauer })
  const { t, aus } = sim
  const maxima: number[] = []
  for (let i = Math.floor(t.length / 2); i < t.length - 1; i++) if (aus[i] > aus[i - 1] && aus[i] >= aus[i + 1]) maxima.push(t[i])
  if (maxima.length < 2) return null
  const tkrit = (maxima[maxima.length - 1] - maxima[0]) / (maxima.length - 1)
  return { kkrit, tkrit }
}
