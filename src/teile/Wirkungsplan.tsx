// Wirkungsplan wie in BORIS: Generator, Bloecke, Anzeige. Im Regelkreis steht
// stattdessen der feste Plan aus Regelkreisplan.tsx. Ein Klick waehlt einen
// Block aus, seine Werte stehen dann im Inspektor rechts.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Regelkreisplan from './Regelkreisplan'
import type { Darstellung } from './Regelkreisplan'
import { PRAXIS } from '../rechnen/groessen'
import type { GroessenId } from '../rechnen/groessen'
import { useGroesse } from './groesse'
import type { Block, Blockart, Generator, Regler } from '../rechnen/modell'
import { ALLE_VORLAGEN, BLOCKARTEN, SYMBOL, neuerBlock } from '../rechnen/modell'
import Symbol, { ICON } from './Symbol'
import { zahl } from './formate'

export type Modus = 'strecke' | 'aufgabe' | 'kreis'
/** 'gen', 'regler' oder die id eines Blocks */
export type Auswahl = string

interface Props {
  modus: Modus
  vorlage: string
  setVorlage: (v: string) => void
  /** im Aufgabenmodus: Auswahl der Aufgabenstrecke ausblenden */
  ohneVorlage?: boolean
  bloecke: Block[]
  setBloecke: (b: Block[]) => void
  generator: Generator
  regler: Regler
  auswahl: Auswahl
  setAuswahl: (a: Auswahl) => void
  /** Beschriftung des verdeckten Blocks im Aufgabenmodus */
  raetsel?: string
  darstellung: Darstellung
  setDarstellung: (d: Darstellung) => void
  stoerhoehe: number
  /** geladene Messung (nur Ansicht Strecke), sonst null */
  messung: { x: string; y: string | null } | null
  ladeDateien: (d: File[]) => void
  ladeFehler: string
  groesse: GroessenId
  setGroesse: (g: GroessenId) => void
}

const z1 = (v: number | undefined, s = 1) => zahl(v ?? NaN, s)

export function kurztext(b: Block): string {
  switch (b.art) {
    case 'P': return `KP ${z1(b.k)}`
    case 'PT1': return `KP ${z1(b.k)} · T ${z1(b.t)} s`
    case 'PT2': return `KP ${z1(b.k)} · ${z1(b.t1)} / ${z1(b.t2)} s`
    case 'PTn': return `KP ${z1(b.k)} · ${Math.round(b.n ?? 1)} × ${z1(b.t)} s`
    case 'PT2s': return `KP ${z1(b.k)} · T ${z1(b.t)} s · D ${z1(b.d, 2)}`
    case 'PTeTb': return `KP ${z1(b.k)} · Te ${z1(b.te)} · Tb ${z1(b.tb)} s`
    case 'I': return `TIS ${z1(b.ti)} s`
    case 'Tt': return `Tt ${z1(b.tt)} s`
  }
}

export function reglername(r: Regler): string {
  const n = (r.pAn ? 'P' : '') + (r.iAn ? 'I' : '') + (r.dAn ? 'D' : '')
  return (n || 'Kein') + '-Regler'
}

export function reglertext(r: Regler): string {
  const teile = [r.pAn ? `KPR ${zahl(r.kp, 2)}` : '', r.iAn ? `TN ${zahl(r.tn, 1)} s` : '', r.dAn ? `TV ${zahl(r.tv, 1)} s` : ''].filter(Boolean)
  return teile.join(' · ') || 'alle Anteile aus'
}

export function generatortext(g: Generator): string {
  return g.offset !== 0 ? `${zahl(g.offset, 2)} → ${zahl(g.offset + g.amp, 2)} V bei ${zahl(g.td, 1)} s` : `${zahl(g.amp, 2)} V bei ${zahl(g.td, 1)} s`
}

/** Sollwert im Regelkreis: nur der Wert, die Zeiten stehen im Fenster */
function sollwerttext(g: Generator, einheit: string): string {
  return g.offset !== 0 ? `${zahl(g.offset, 2)} → ${zahl(g.offset + g.amp, 2)} ${einheit}` : `${zahl(g.amp, 2)} ${einheit}`
}

const PALETTE: Blockart[] = ['P', 'PT1', 'PT2', 'PTn', 'PT2s', 'PTeTb', 'I', 'Tt']

export default function Wirkungsplan(p: Props) {
  const [palette, setPalette] = useState(false)
  const karte = useRef<HTMLElement>(null)
  const plan = useRef<HTMLDivElement>(null)
  const [palettePos, setPalettePos] = useState({ left: 0, top: 0 })
  const kreis = p.modus === 'kreis'
  const { praxis, einheit } = useGroesse()
  const aufgabe = p.modus === 'aufgabe'

  // Palette schliessen bei Klick daneben oder Escape
  useEffect(() => {
    if (!palette) return
    const klick = (e: MouseEvent) => { if (!(e.target as Element).closest('.palette-fenster, .plus-block')) setPalette(false) }
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') setPalette(false) }
    document.addEventListener('pointerdown', klick)
    document.addEventListener('keydown', taste)
    return () => { document.removeEventListener('pointerdown', klick); document.removeEventListener('keydown', taste) }
  }, [palette])

  useLayoutEffect(() => {
    const k = karte.current, pl = plan.current
    if (!k || !pl) return
    if (palette) {
      const plus = pl.querySelector('.plus-block')?.getBoundingClientRect()
      const kr = k.getBoundingClientRect()
      if (plus) {
        const pos = { left: Math.max(0, Math.min(plus.left - kr.left, kr.width - 300)), top: plus.bottom - kr.top + 8 }
        setPalettePos((alt) => (alt.left === pos.left && alt.top === pos.top ? alt : pos))
      }
    }
  })

  const pfeil = <span className="verbindung">{ICON.pfeil}</span>
  const knopf = (id: Auswahl, pfad: string, name: string, param: string) => (
    <button type="button" className="block" aria-pressed={p.auswahl === id} onClick={() => p.setAuswahl(id)}>
      <Symbol pfad={pfad} />
      <span><span className="name">{name}</span><span className="param">{param}</span></span>
    </button>
  )
  const fest = (pfad: string, name: string, param: string) => (
    <span className="block fest"><Symbol pfad={pfad} /><span><span className="name">{name}</span><span className="param">{param}</span></span></span>
  )

  return (
    <section ref={karte} style={{ position: 'relative' }} aria-label="Wirkungsplan">
      <div className="plan-kopf">
        <h2>Wirkungsplan</h2>
        {kreis && (
          <div className="seg klein" role="group" aria-label="Darstellung">
            {([['einfach', 'Einfach'], ['norm', 'DIN IEC'], ['steuer', 'Steuerung']] as const).map(([d, name]) => (
              <button key={d} type="button" aria-pressed={p.darstellung === d} onClick={() => p.setDarstellung(d)}>{name}</button>
            ))}
          </div>
        )}
        {kreis && (
          <label className="vorlage groesse"><span>Geregelt wird</span>
            <select className="auswahl" value={p.groesse} onChange={(e) => p.setGroesse(e.target.value as GroessenId)}>
              <option value="allg">Allgemein (V)</option>
              {Object.entries(PRAXIS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
            </select>
          </label>
        )}
        {p.modus === 'strecke' && (
          <label className="knopf laden">Messdaten laden
            <input type="file" multiple accept=".sim,.csv,.txt" onChange={(e) => { p.ladeDateien([...(e.target.files ?? [])]); e.target.value = '' }} />
          </label>
        )}
        {!p.ohneVorlage && !praxis && !p.messung && (
          <label className="vorlage"><span>Vorlage</span>
            <select className="auswahl" value={p.vorlage} onChange={(e) => p.setVorlage(e.target.value)}>
              {Object.entries(ALLE_VORLAGEN).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
            </select>
          </label>
        )}
      </div>
      {kreis ? (
        <Regelkreisplan
          darstellung={p.darstellung} auswahl={p.auswahl} setAuswahl={p.setAuswahl}
          streckeGewaehlt={p.bloecke.some((b) => b.id === p.auswahl)} streckeWaehlen={() => p.setAuswahl(p.bloecke[0].id)}
          sollwert={sollwerttext(p.generator, einheit.x)} stoerung={p.stoerhoehe === 0 ? 'aus' : `${zahl(p.stoerhoehe, 2)} ${einheit.y}`}
          praxis={praxis} regler={p.darstellung === 'norm' ? reglername(p.regler).replace('-Regler', '') : reglername(p.regler)}
          strecke={praxis ? praxis.anlage : p.bloecke.length > 1 ? `${p.bloecke.length} Blöcke` : BLOCKARTEN[p.bloecke[0].art].name}
        />
      ) : (
      <div className="plan" ref={plan}>
        {p.messung ? (
          <>
            {fest(SYMBOL.generator, 'Sprung y', p.messung.y ?? 'von Hand')}{pfeil}
            {fest(SYMBOL.anzeige, 'Messstrecke', 'gemessen')}{pfeil}
            {fest(SYMBOL.anzeige, 'Anzeige x(t)', p.messung.x)}
          </>
        ) : aufgabe ? (
          <>
            {fest(SYMBOL.generator, 'Sprung y', generatortext(p.generator))}{pfeil}
            <span className="block raetsel"><Symbol pfad="" raetsel /><span><span className="name">{p.raetsel ?? 'Strecke'}</span><span className="param">Werte verdeckt</span></span></span>{pfeil}
            {fest(SYMBOL.anzeige, 'Anzeige', 'x(t)')}
          </>
        ) : (
          <>
            {knopf('gen', SYMBOL.generator, 'Sprung y', generatortext(p.generator))}{pfeil}
            {p.bloecke.map((b) => <span key={b.id} style={{ display: 'contents' }}>{knopf(b.id, BLOCKARTEN[b.art].pfad, BLOCKARTEN[b.art].name, kurztext(b))}{pfeil}</span>)}
            <button type="button" className="plus-block" aria-label="Block anhängen" aria-expanded={palette} onClick={() => setPalette(!palette)}>{ICON.plus}</button>{pfeil}
            {fest(SYMBOL.anzeige, 'Anzeige', 'x(t)')}
          </>
        )}
      </div>
      )}
      {p.modus === 'strecke' && p.ladeFehler && <p className="fuss" role="alert" style={{ color: 'var(--rot)' }}>{p.ladeFehler}</p>}
      {palette && (
        <div className="palette-fenster" style={palettePos} role="dialog" aria-label="Block anhängen">
          <div className="palette">
            {PALETTE.map((art) => (
              <button key={art} type="button" onClick={() => { const n = neuerBlock(art); p.setBloecke([...p.bloecke, n]); p.setAuswahl(n.id); setPalette(false) }}>
                <Symbol pfad={BLOCKARTEN[art].pfad} />{BLOCKARTEN[art].name}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
