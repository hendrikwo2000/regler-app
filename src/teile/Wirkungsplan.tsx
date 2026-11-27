// Wirkungsplan wie in BORIS: Generator, Bloecke, Anzeige; im Regelkreis mit
// Vergleichsstelle, PID-Regler und Rueckfuehrung. Ein Block oeffnet seine
// Werte als kleines Fenster direkt darunter.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Block, Blockart, Generator, Regler } from '../rechnen/modell'
import { BLOCKARTEN, FELDER, SYMBOL, VORLAGEN, neuerBlock } from '../rechnen/modell'
import { REGELWERKE, einstellen, reglertyp } from '../rechnen/einstellregel'
import type { Regelwerk } from '../rechnen/einstellregel'
import Feld from './Feld'
import Symbol, { ICON } from './Symbol'
import { zahl } from './formate'

export type Modus = 'strecke' | 'aufgabe' | 'kreis'

interface Props {
  modus: Modus
  vorlage: string
  setVorlage: (v: string) => void
  bloecke: Block[]
  setBloecke: (b: Block[]) => void
  generator: Generator
  setGenerator: (g: Generator) => void
  regler: Regler
  setRegler: (r: Regler) => void
  dauer: number
  dauerManuell: boolean
  setDauer: (d: number | null) => void
  /** Ks, Tu, Tg der offenen Strecke fuer die Einstellregel; null, wenn es keine Wendetangente gibt */
  streckenwerte: { ks: number; tu: number; tg: number } | null
}

const z1 = (v: number | undefined, s = 1) => zahl(v ?? NaN, s)

export function kurztext(b: Block): string {
  switch (b.art) {
    case 'P': return `K ${z1(b.k)}`
    case 'PT1': return `K ${z1(b.k)} · T ${z1(b.t)} s`
    case 'PT2': return `K ${z1(b.k)} · ${z1(b.t1)} / ${z1(b.t2)} s`
    case 'PTn': return `K ${z1(b.k)} · ${Math.round(b.n ?? 1)} × ${z1(b.t)} s`
    case 'PT2s': return `K ${z1(b.k)} · T ${z1(b.t)} s · D ${z1(b.d, 2)}`
    case 'I': return `Ti ${z1(b.ti)} s`
    case 'Tt': return `${z1(b.tt)} s`
  }
}

function reglertext(r: Regler): string {
  const teile = [r.pAn ? `Kp ${zahl(r.kp, 2)}` : '', r.iAn ? `Tn ${zahl(r.tn, 1)} s` : '', r.dAn ? `Tv ${zahl(r.tv, 1)} s` : ''].filter(Boolean)
  return teile.join(' · ') || 'alle Anteile aus'
}

function reglername(r: Regler): string {
  return (r.pAn ? 'P' : '') + (r.iAn ? 'I' : '') + (r.dAn ? 'D' : '') + '-Regler'
}

const PALETTE: Blockart[] = ['P', 'PT1', 'PT2', 'PTn', 'PT2s', 'I', 'Tt']

export default function Wirkungsplan(p: Props) {
  const [offen, setOffen] = useState<string | null>(null)
  const [werk, setWerk] = useState<Regelwerk>('chr-0')
  const [meldung, setMeldung] = useState('')
  const karte = useRef<HTMLElement>(null)
  const plan = useRef<HTMLDivElement>(null)
  const fenster = useRef<HTMLDivElement>(null)
  const [rueck, setRueck] = useState<{ left: number; width: number; top: number; height: number } | null>(null)

  const kreis = p.modus === 'kreis'
  const aufgabe = p.modus === 'aufgabe'

  useEffect(() => { setOffen(null) }, [p.modus, p.vorlage])
  useEffect(() => { setMeldung('') }, [offen])

  // Klick daneben oder Escape schliesst das Fenster
  useEffect(() => {
    if (!offen) return
    const klick = (e: MouseEvent) => {
      const el = e.target as Element
      if (!el.closest('.fenster') && !el.closest('[data-anker]')) setOffen(null)
    }
    const taste = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const war = offen
      setOffen(null)
      karte.current?.querySelector<HTMLElement>(`[data-anker="${war}"]`)?.focus()
    }
    document.addEventListener('pointerdown', klick)
    document.addEventListener('keydown', taste)
    return () => { document.removeEventListener('pointerdown', klick); document.removeEventListener('keydown', taste) }
  }, [offen])

  // Fenster unter seinen Block setzen, Rueckfuehrung vermessen
  useLayoutEffect(() => {
    const k = karte.current
    if (!k) return
    const kr = k.getBoundingClientRect()
    if (offen && fenster.current) {
      const anker = k.querySelector(`[data-anker="${offen}"]`)
      if (anker) {
        const br = anker.getBoundingClientRect()
        const breite = fenster.current.offsetWidth
        const links = Math.max(12, Math.min(br.left - kr.left, kr.width - breite - 12))
        fenster.current.style.left = links + 'px'
        fenster.current.style.top = br.bottom - kr.top + 10 + 'px'
        const spitze = fenster.current.querySelector<HTMLElement>('.spitze')
        if (spitze) spitze.style.left = Math.max(12, Math.min(breite - 24, br.left - kr.left - links + 20)) + 'px'
      }
    }
    if (kreis && plan.current) {
      const pr = plan.current.getBoundingClientRect()
      const a = plan.current.querySelector('.summe')?.getBoundingClientRect()
      const e = plan.current.querySelector('[data-ende]')?.getBoundingClientRect()
      if (a && e) {
        const neu = { left: a.left + a.width / 2 - pr.left, width: e.left + e.width / 2 - a.left - a.width / 2, top: a.bottom - pr.top, height: pr.bottom - a.bottom - 8 }
        // nur bei echter Aenderung setzen, sonst rendert der Effekt sich endlos selbst
        setRueck((alt) => (alt && Object.keys(neu).every((k) => Math.abs(alt[k as keyof typeof neu] - neu[k as keyof typeof neu]) < 0.5) ? alt : neu))
      }
    }
  })
  useEffect(() => {
    const neu = () => setRueck(null)
    window.addEventListener('resize', neu)
    return () => window.removeEventListener('resize', neu)
  }, [])

  const schalte = (anker: string) => setOffen(offen === anker ? null : anker)
  const pfeil = <span className="verbindung">{ICON.pfeil}</span>

  const knopf = (anker: string, pfad: string, name: string, param: string) => (
    <button
      type="button" className="block" data-anker={anker} aria-expanded={offen === anker} aria-haspopup="dialog"
      onClick={() => schalte(anker)}
    >
      <Symbol pfad={pfad} />
      <span><span className="name">{name}</span><span className="param">{param}</span></span>
    </button>
  )
  const fest = (pfad: string, name: string, param: string, extra?: Record<string, string>) => (
    <span className="block fest" {...extra}><Symbol pfad={pfad} /><span><span className="name">{name}</span><span className="param">{param}</span></span></span>
  )

  const gen = p.generator
  const gentext = gen.offset !== 0 ? `${zahl(gen.offset, 2)} → ${zahl(gen.offset + gen.amp, 2)} V bei ${zahl(gen.td, 1)} s` : `${zahl(gen.amp, 2)} V bei ${zahl(gen.td, 1)} s`

  // ---------- Fensterinhalt ----------
  let inhalt: ReactNode = null
  const block = p.bloecke.find((b) => b.id === offen)
  if (offen === 'gen') {
    const setze = (k: keyof Generator) => (v: number) => p.setGenerator({ ...gen, [k]: v })
    inhalt = (
      <>
        <div className="ueber"><Symbol pfad={SYMBOL.generator} /><h3>Generator</h3></div>
        <Feld info={FELDER.amp} wert={gen.amp} aendern={setze('amp')} />
        <Feld info={FELDER.offset} wert={gen.offset} aendern={setze('offset')} />
        <Feld info={FELDER.td} wert={gen.td} aendern={setze('td')} />
        <Feld info={{ label: 'Simulation bis t', kurz: 't', min: 1, max: 2000, schritt: 1, einheit: 's' }} wert={p.dauer} aendern={(v) => p.setDauer(v)} ohneSchieber />
        <div className="unten">
          <p className="hinweis">{aufgabe ? 'Im Aufgabenmodus ist der Generator vorgegeben' : 'Springt bei TD von Offset auf Offset + Amplitude'}</p>
          {p.dauerManuell && <button className="knopf leise" type="button" onClick={() => p.setDauer(null)}>Zeit automatisch</button>}
        </div>
      </>
    )
  } else if (offen === 'regler') {
    const r = p.regler
    const typ = reglertyp(r)
    const setze = (k: keyof Regler) => (v: number | boolean) => p.setRegler({ ...r, [k]: v })
    const anwenden = () => {
      if (!typ) { setMeldung('Für diese Kombination von Anteilen gibt es keine Einstellregel'); return }
      if (!p.streckenwerte) { setMeldung('Die Regel braucht Tu und Tg aus der Wendetangente. Diese Strecke hat keine.'); return }
      const e = einstellen(werk, typ, p.streckenwerte.ks, p.streckenwerte.tu, p.streckenwerte.tg)
      if (!e) { setMeldung('Die Regel braucht Tu > 0. Diese Strecke hat keine Verzugszeit.'); return }
      p.setRegler({ ...r, kp: Math.round(e.kp * 100) / 100, tn: e.tn ? Math.round(e.tn * 10) / 10 : r.tn, tv: e.tv ? Math.round(e.tv * 10) / 10 : r.tv })
      setMeldung(`${typ}-Werte aus Ks ${zahl(p.streckenwerte.ks, 2)}, Tu ${zahl(p.streckenwerte.tu, 2)} s, Tg ${zahl(p.streckenwerte.tg, 2)} s übernommen`)
    }
    inhalt = (
      <>
        <div className="ueber"><Symbol pfad={SYMBOL.regler} /><h3>{reglername(r)}</h3></div>
        <div className="anteile" role="group" aria-label="Anteile">
          {(['pAn', 'iAn', 'dAn'] as const).map((k, i) => (
            <label key={k}><input type="checkbox" checked={r[k]} onChange={(e) => setze(k)(e.target.checked)} />{['P', 'I', 'D'][i]}-Anteil</label>
          ))}
        </div>
        <Feld info={FELDER.kp} wert={r.kp} aendern={setze('kp')} />
        {r.iAn && <Feld info={FELDER.tn} wert={r.tn} aendern={setze('tn')} />}
        {r.dAn && <Feld info={FELDER.tv} wert={r.tv} aendern={setze('tv')} />}
        {r.dAn && <Feld info={FELDER.tvz} wert={r.tvz} aendern={setze('tvz')} />}
        <div className="unten">
          <select className="auswahl" value={werk} onChange={(e) => setWerk(e.target.value as Regelwerk)} aria-label="Einstellregel">
            {REGELWERKE.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <button className="knopf" type="button" onClick={anwenden}>Einstellen</button>
        </div>
        {meldung && <p className="hinweis" role="status">{meldung}</p>}
      </>
    )
  } else if (offen === 'plus') {
    inhalt = (
      <>
        <div className="ueber"><h3>Block anhängen</h3></div>
        <div className="palette">
          {PALETTE.map((art) => (
            <button key={art} type="button" onClick={() => { const n = neuerBlock(art); p.setBloecke([...p.bloecke, n]); setOffen(n.id) }}>
              <Symbol pfad={BLOCKARTEN[art].pfad} />{BLOCKARTEN[art].name}
            </button>
          ))}
        </div>
      </>
    )
  } else if (block) {
    const info = BLOCKARTEN[block.art]
    const aendere = (neu: Block) => p.setBloecke(p.bloecke.map((b) => (b.id === block.id ? neu : b)))
    inhalt = (
      <>
        <div className="ueber">
          <Symbol pfad={info.pfad} /><h3>{info.name}</h3>
          <select
            className="auswahl" value={block.art} aria-label="Blockart"
            onChange={(e) => { const art = e.target.value as Blockart; aendere({ id: block.id, art, ...BLOCKARTEN[art].start }) }}
          >
            {PALETTE.map((a) => <option key={a} value={a}>{BLOCKARTEN[a].name}</option>)}
          </select>
        </div>
        {info.felder.map((f) => (
          <Feld key={f} info={FELDER[f]} wert={block[f] ?? 0} aendern={(v) => aendere({ ...block, [f]: f === 'n' ? Math.round(v) : v })} />
        ))}
        <div className="unten">
          <span />
          {p.bloecke.length > 1 && (
            <button className="knopf leise" type="button" onClick={() => { p.setBloecke(p.bloecke.filter((b) => b.id !== block.id)); setOffen(null) }}>Entfernen</button>
          )}
        </div>
      </>
    )
  }

  return (
    <section className="karte plan-karte" ref={karte} aria-label="Wirkungsplan">
      <div className="plan-kopf">
        <h2>Wirkungsplan</h2>
        <label className="vorlage"><span>{aufgabe ? 'Streckentyp' : 'Vorlage'}</span>
          <select className="auswahl" value={p.vorlage} onChange={(e) => p.setVorlage(e.target.value)}>
            {Object.entries(VORLAGEN).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
          </select>
        </label>
      </div>
      <div className={'plan' + (kreis ? ' kreis' : '')} ref={plan}>
        {aufgabe ? (
          <>
            {fest(SYMBOL.generator, 'Sprung y', gentext)}{pfeil}
            <span className="block raetsel"><Symbol pfad="" raetsel /><span><span className="name">{VORLAGEN[p.vorlage].name}</span><span className="param">Werte verdeckt</span></span></span>{pfeil}
            {fest(SYMBOL.anzeige, 'Anzeige', 'x(t)')}
          </>
        ) : (
          <>
            {knopf('gen', SYMBOL.generator, kreis ? 'Sollwert w' : 'Sprung y', gentext)}{pfeil}
            {kreis && <><span className="summe" aria-label="Vergleichsstelle">−</span>{pfeil}{knopf('regler', SYMBOL.regler, reglername(p.regler), reglertext(p.regler))}{pfeil}</>}
            {p.bloecke.map((b) => <span key={b.id} style={{ display: 'contents' }}>{knopf(b.id, BLOCKARTEN[b.art].pfad, BLOCKARTEN[b.art].name, kurztext(b))}{pfeil}</span>)}
            <button type="button" className="plus-block" data-anker="plus" aria-label="Block anhängen" aria-expanded={offen === 'plus'} onClick={() => schalte('plus')}>{ICON.plus}</button>{pfeil}
            {fest(SYMBOL.anzeige, 'Anzeige', 'x(t)', { 'data-ende': '' })}
            {kreis && rueck && <div className="rueck" style={rueck}><span>Rückführung x</span></div>}
          </>
        )}
      </div>
      {offen && inhalt && (
        <div className="fenster" ref={fenster} role="dialog" aria-label="Werte einstellen">
          <span className="spitze" />
          {inhalt}
        </div>
      )}
    </section>
  )
}
