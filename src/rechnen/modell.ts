// Bausteine wie in WinFACT BORIS: Generator, Streckenbloecke, PID-Regler.
// Reines TypeScript ohne React, damit es sich ohne Oberflaeche testen laesst.

export type Blockart = 'P' | 'PT1' | 'PT2' | 'PTn' | 'PT2s' | 'PTeTb' | 'I' | 'Tt'

/** Ein Streckenblock. Welche Werte gelten, steht in BLOCKARTEN[art].felder. */
export interface Block {
  id: string
  art: Blockart
  /** Verstaerkung */
  k?: number
  /** Zeitkonstante (P-T1, P-Tn, P-T2s) */
  t?: number
  /** erste und zweite Zeitkonstante (P-T2 aperiodisch) */
  t1?: number
  t2?: number
  /** Anzahl gleicher P-T1-Glieder (P-Tn) */
  n?: number
  /** Daempfungsgrad (P-T2s) */
  d?: number
  /** Integrierzeit (I) */
  ti?: number
  /** Totzeit */
  tt?: number
  /** P-TeTb (BORIS): Verzugszeit Te = Tu und Ausgleichszeit Tb = Tg */
  te?: number
  tb?: number
}

/** Sprunggenerator wie in BORIS: springt bei TD von Offset auf Offset + Amplitude. */
export interface Generator {
  amp: number
  offset: number
  td: number
}

/** PID-Regler in BORIS-Form: Kp * (e + 1/Tn * Integral e + Tv * de/dt), jeder Anteil schaltbar. */
export interface Regler {
  kp: number
  tn: number
  tv: number
  /** Verzoegerungszeit des realen D-Anteils */
  tvz: number
  pAn: boolean
  iAn: boolean
  dAn: boolean
}

export type Feld = 'k' | 't' | 't1' | 't2' | 'n' | 'd' | 'ti' | 'tt' | 'te' | 'tb'
export type Reglerfeld = 'kp' | 'tn' | 'tv' | 'tvz'
export type Generatorfeld = 'amp' | 'offset' | 'td'

export interface Feldinfo {
  label: string
  kurz: string
  min: number
  max: number
  schritt: number
  einheit: string
  /** Rastschritt des Schiebers, wo der automatische zu grob waere */
  raster?: number
}

export const FELDER: Record<Feld | Reglerfeld | Generatorfeld, Feldinfo> = {
  k: { label: 'Proportionalbeiwert KP', kurz: 'KP', min: 0.1, max: 10, schritt: 0.1, einheit: '' },
  t: { label: 'Zeitkonstante T', kurz: 'T', min: 0.1, max: 60, schritt: 0.1, einheit: 's' },
  t1: { label: 'Zeitkonstante T1', kurz: 'T1', min: 0.1, max: 60, schritt: 0.1, einheit: 's' },
  t2: { label: 'Zeitkonstante T2', kurz: 'T2', min: 0.1, max: 60, schritt: 0.1, einheit: 's' },
  n: { label: 'Anzahl n', kurz: 'n', min: 1, max: 8, schritt: 1, einheit: '' },
  d: { label: 'Dämpfungsfaktor D', kurz: 'D', min: 0.05, max: 0.95, schritt: 0.05, einheit: '' },
  ti: { label: 'Integrierzeit TIS', kurz: 'TIS', min: 0.1, max: 60, schritt: 0.1, einheit: 's' },
  tt: { label: 'Totzeit Tt', kurz: 'Tt', min: 0.1, max: 30, schritt: 0.1, einheit: 's' },
  te: { label: 'Verzugszeit Te (Tu)', kurz: 'Te', min: 0.05, max: 60, schritt: 0.05, einheit: 's' },
  tb: { label: 'Ausgleichszeit Tb (Tg)', kurz: 'Tb', min: 0.1, max: 200, schritt: 0.1, einheit: 's' },
  kp: { label: 'Proportionalbeiwert KPR', kurz: 'KPR', min: 0.01, max: 20, schritt: 0.01, einheit: '', raster: 0.1 },
  tn: { label: 'Nachstellzeit TN', kurz: 'TN', min: 0.1, max: 200, schritt: 0.1, einheit: 's', raster: 1 },
  tv: { label: 'Vorhaltezeit TV', kurz: 'TV', min: 0, max: 30, schritt: 0.1, einheit: 's' },
  tvz: { label: 'Verzögerungszeit TVz', kurz: 'TVz', min: 0.01, max: 5, schritt: 0.01, einheit: 's' },
  amp: { label: 'Amplitude', kurz: 'Amplitude', min: -10, max: 10, schritt: 0.05, einheit: 'V' },
  offset: { label: 'Offset', kurz: 'Offset', min: -10, max: 10, schritt: 0.05, einheit: 'V' },
  td: { label: 'Verzugszeit TD', kurz: 'TD', min: 0, max: 100, schritt: 0.5, einheit: 's' },
}

export interface Blockinfo {
  name: string
  /** Kennlinie fuer das kleine Symbol im Block (viewBox 0 0 28 20) */
  pfad: string
  felder: Feld[]
  /** Werte eines frisch angehaengten Blocks */
  start: Omit<Block, 'id' | 'art'>
}

export const BLOCKARTEN: Record<Blockart, Blockinfo> = {
  P: { name: 'P', pfad: 'M4 16H7V5H25', felder: ['k'], start: { k: 1 } },
  PT1: { name: 'P-T1', pfad: 'M4 16C7 8 12 5 25 5', felder: ['k', 't'], start: { k: 1, t: 2 } },
  PT2: { name: 'P-T2', pfad: 'M4 16C9 16 10 5 25 5', felder: ['k', 't1', 't2'], start: { k: 1, t1: 2, t2: 1 } },
  PTn: { name: 'P-Tn', pfad: 'M4 16C11 16 11 5 25 5', felder: ['k', 't', 'n'], start: { k: 1, t: 2, n: 3 } },
  PT2s: { name: 'P-T2s', pfad: 'M4 16C8 15 9 1 13 3S18 7 25 6', felder: ['k', 't', 'd'], start: { k: 1, t: 1, d: 0.3 } },
  PTeTb: { name: 'P-TeTb', pfad: 'M4 16C11 16 12 5 25 5', felder: ['k', 'te', 'tb'], start: { k: 1, te: 1, tb: 10 } },
  I: { name: 'I', pfad: 'M4 16L25 4', felder: ['ti'], start: { ti: 5 } },
  Tt: { name: 'Totzeit', pfad: 'M4 16H14V5H25', felder: ['tt'], start: { tt: 1 } },
}

export const SYMBOL = {
  generator: 'M4 16H11V5H25',
  regler: 'M4 16H7V11L25 4',
  anzeige: 'M4 12C8 12 9 5 13 5S18 12 25 9',
}

export interface Vorlage {
  name: string
  /** kurze Beschreibung fuer die Auswahl */
  text: string
  bloecke: Omit<Block, 'id'>[]
  /** Generator wie in der BORIS-Datei */
  generator: Generator
}

/** Die Streckentypen aus LF08. */
/** Die Streckentypen aus LF08, Werte wie in den BORIS-Dateien des Unterrichts. */
export const VORLAGEN: Record<string, Vorlage> = {
  P: { name: 'P-Strecke', text: 'Antwortet sofort im festen Verhältnis', bloecke: [{ art: 'P', k: 2.5 }], generator: { amp: 1, offset: 0, td: 2 } },
  PT1: { name: 'P-T1-Strecke', text: 'Steigt sofort an und nähert sich dem Endwert', bloecke: [{ art: 'PT1', k: 2, t: 3 }], generator: { amp: 1, offset: 0, td: 2 } },
  PTn: { name: 'P-Tn-Strecke', text: 'Mehrere Speicher in Reihe, S-förmiger Anstieg', bloecke: [{ art: 'PTeTb', k: 2, te: 1, tb: 10 }], generator: { amp: 1, offset: 0, td: 0 } },
  PTnTt: {
    name: 'P-Tn-Tt-Strecke',
    text: 'Wie P-Tn, zusätzlich mit Totzeit',
    bloecke: [{ art: 'Tt', tt: 1 }, { art: 'PTeTb', k: 2, te: 1, tb: 10 }],
    generator: { amp: 1, offset: 0, td: 0 },
  },
  PT2s: { name: 'P-T2s-Strecke', text: 'Schwingt über, bevor sie sich beruhigt', bloecke: [{ art: 'PT2s', k: 1.5, t: 0.5, d: 0.2 }], generator: { amp: 1.2, offset: 0.2, td: 2 } },
  IT1: { name: 'I-T1-Strecke', text: 'Wächst ohne Endwert immer weiter', bloecke: [{ art: 'PT1', k: 1, t: 1 }, { art: 'I', ti: 1 }], generator: { amp: 1, offset: 0, td: 0 } },
}

/**
 * Weitere Vorlagen zum Ausprobieren. Sie stehen nur in der Auswahl im Plan -
 * der Aufgabenmodus fragt weiter nur die sechs Typen aus LF08 ab.
 */
export const WEITERE_VORLAGEN: Record<string, Vorlage> = {
  I: { name: 'I-Strecke', text: 'Steigt gleichmäßig, ohne Verzögerung', bloecke: [{ art: 'I', ti: 5 }], generator: { amp: 1, offset: 0, td: 1 } },
  ITt: { name: 'I-Tt-Strecke', text: 'Wie I, beginnt erst nach der Totzeit', bloecke: [{ art: 'Tt', tt: 2 }, { art: 'I', ti: 5 }], generator: { amp: 1, offset: 0, td: 1 } },
  PT1Tt: { name: 'P-T1-Tt-Strecke', text: 'Wie P-T1, beginnt erst nach der Totzeit', bloecke: [{ art: 'Tt', tt: 2 }, { art: 'PT1', k: 2, t: 5 }], generator: { amp: 1, offset: 0, td: 1 } },
  PT2: { name: 'P-T2-Strecke (aperiodisch)', text: 'Zwei Speicher, ohne Überschwingen', bloecke: [{ art: 'PT2', k: 2, t1: 5, t2: 2 }], generator: { amp: 1, offset: 0, td: 1 } },
}

export const ALLE_VORLAGEN: Record<string, Vorlage> = { ...VORLAGEN, ...WEITERE_VORLAGEN }

export const START_GENERATOR: Generator = { amp: 1, offset: 0, td: 2 }
export const START_REGLER: Regler = { kp: 1, tn: 5, tv: 1, tvz: 0.1, pAn: true, iAn: true, dAn: false }

let zaehler = 0
export function neueId(): string {
  zaehler += 1
  return 'b' + zaehler
}

export function bloeckeAus(vorlage: Vorlage): Block[] {
  return vorlage.bloecke.map((b) => ({ ...b, id: neueId() }))
}

export function neuerBlock(art: Blockart): Block {
  return { id: neueId(), art, ...BLOCKARTEN[art].start }
}

/** Statische Verstaerkung der Kette. Unendlich, sobald ein I-Glied darin ist. */
export function streckenverstaerkung(bloecke: Block[]): number {
  let ks = 1
  for (const b of bloecke) {
    if (b.art === 'I') return Infinity
    if (b.art !== 'Tt') ks *= b.k ?? 1
  }
  return ks
}

/**
 * Steuerung ohne Rueckfuehrung: feste Stellgroesse y = w / KS aus dem Sollwert.
 * I-Glieder zaehlen nicht zu KS - dort laeuft x davon, das soll man sehen.
 */
export function steuerGenerator(bloecke: Block[], soll: Generator): Generator {
  const ks = streckenverstaerkung(bloecke.filter((b) => b.art !== 'I'))
  return { td: soll.td, amp: soll.amp / ks, offset: soll.offset / ks }
}

/** Grobe Zeitskala der Strecke: Summe aller Verzoegerungen. */
export function zeitskala(bloecke: Block[]): number {
  let s = 0
  for (const b of bloecke) {
    switch (b.art) {
      case 'PT1': s += b.t ?? 0; break
      case 'PT2': s += (b.t1 ?? 0) + (b.t2 ?? 0); break
      case 'PTn': s += (b.t ?? 0) * (b.n ?? 1); break
      case 'PT2s': s += (b.t ?? 0) / Math.max(0.05, b.d ?? 1); break
      case 'I': s += (b.ti ?? 0) * 0.2; break
      case 'Tt': s += b.tt ?? 0; break
      // P-TeTb: Tg entspricht grob der Summe der Zeitkonstanten
      case 'PTeTb': s += (b.te ?? 0) + 0.6 * (b.tb ?? 0); break
    }
  }
  return Math.max(s, 0.5)
}

/** Auf 1-2-5 gerundet nach oben, damit die Zeitachse glatte Zahlen zeigt. */
export function glatt(wert: number): number {
  const p = 10 ** Math.floor(Math.log10(wert))
  const f = wert / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 4 ? 4 : f <= 5 ? 5 : 10) * p
}

/** Passende Simulationsdauer: lang genug, dass die Strecke ihren Endwert erreicht. */
export function automatischeDauer(bloecke: Block[], generator: Generator, geschlossen: boolean): number {
  const integrierend = bloecke.some((b) => b.art === 'I')
  const s = zeitskala(bloecke)
  // I-Strecken brauchen Zeit, bis die Antwort auf der Asymptote liegt (T1 sonst zu klein)
  const nachSprung = integrierend ? Math.max(10 * s, 8) : (geschlossen ? 8 : 4) * s
  return glatt(generator.td + Math.max(nachSprung, 2))
}
