// Inspektor rechts: Gruppen wie in den Apple-Einstellungen.

import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Block, Blockart, Generator, Regler } from '../rechnen/modell'
import { BLOCKARTEN, FELDER, SYMBOL, neuerBlock } from '../rechnen/modell'
import type { Auswertung, Kreisauswertung, Stoerauswertung } from '../rechnen/auswertung'
import type { Approximation, Verfahren } from '../rechnen/approximation'
import type { Regel, Streckendaten } from '../rechnen/einstellregel'
import { REGELN, alsRegler, auslegen, reglertyp, schwingversuch } from '../rechnen/einstellregel'
import type { Simulation } from '../rechnen/simulation'
import { wertBei } from '../rechnen/simulation'
import type { Cursor } from './Diagramm'
import Feld from './Feld'
import { useGroesse } from './groesse'
import Symbol, { ICON } from './Symbol'
import { reglername } from './Wirkungsplan'
import { zahl } from './formate'

export function Titel({ children, rechts }: { children: ReactNode; rechts?: ReactNode }) {
  return <div className="gruppe-titel"><span>{children}</span>{rechts}</div>
}

export function Zeile({ l, klein, w, einheit, klasse }: { l: ReactNode; klein?: ReactNode; w: ReactNode; einheit?: string; klasse?: string }) {
  return (
    <div className="zeile">
      <span className="l">{l}{klein && <small>{klein}</small>}</span>
      <span className={'w' + (klasse ? ' ' + klasse : '')}>{w}{einheit && <small>{einheit}</small>}</span>
    </div>
  )
}

export function Rechenweg({ zeilen, titel = 'Rechenweg' }: { zeilen: string[]; titel?: string }) {
  return (
    <details>
      <summary>{titel}</summary>
      <ol className="rechenweg">{zeilen.map((z, i) => <li key={i}>{z}</li>)}</ol>
    </details>
  )
}

const PALETTE: Blockart[] = ['P', 'PT1', 'PT2', 'PTn', 'PT2s', 'PTeTb', 'I', 'Tt']

// ---------- Ausgewaehlter Block ----------
interface BlockProps {
  auswahl: string
  setAuswahl: (a: string) => void
  bloecke: Block[]
  setBloecke: (b: Block[]) => void
  generator: Generator
  setGenerator: (g: Generator) => void
  regler: Regler
  setRegler: (r: Regler) => void
  dauer: number
  dauerManuell: boolean
  setDauer: (d: number | null) => void
  /** Regelkreis: die Bloecke der Strecke werden hier gewaehlt und angehaengt */
  imKreis?: boolean
  stoerung?: { hoehe: number; zeit: number }
  setZHoehe?: (v: number) => void
  setZZeit?: (v: number) => void
}

const ERKLAERT: Record<string, [string, string]> = {
  steller: ['Steller', 'Bildet aus der Reglerausgangsgröße m die Stellgröße y. Hier ideal (Faktor 1).'],
  stell: ['Stellglied', 'Greift in den Massen- oder Energiestrom ein, zum Beispiel als Ventil. Hier ideal (Faktor 1).'],
  mess: ['Messglied', 'Erfasst die Regelgröße x und liefert die Rückführgröße r. Hier ideal (r = x).'],
  steuerglied: ['Steuerglied', 'Gibt eine feste Stellgröße y = w / KS vor. Den Sollwert stellst du links an der Zielgröße c ein.'],
}

export function BlockGruppe(p: BlockProps) {
  const { praxis, einheit } = useGroesse()
  // im Praxisbeispiel gelten dessen Einheit und Wertebereich
  const sollfeld = (f: typeof FELDER.amp) => (praxis ? { ...f, ...praxis.soll, einheit: einheit.x } : f)
  if (p.auswahl === 'stoer' && p.stoerung) {
    return (
      <>
        <Titel rechts={p.stoerung.hoehe !== 0 && <button className="knopf leise" type="button" onClick={() => p.setZHoehe?.(0)}>Aus</button>}>Störgröße z</Titel>
        <div className="gruppe">
          <Feld info={{ label: 'Höhe z', kurz: 'z', min: praxis ? -100 : -10, max: praxis ? 100 : 10, schritt: praxis ? 1 : 0.05, einheit: einheit.y }} wert={p.stoerung.hoehe} aendern={(v) => p.setZHoehe?.(v)} />
          <Feld info={{ label: 'Zeitpunkt', kurz: 't', min: 0, max: 2000, schritt: 1, einheit: 's' }} wert={p.stoerung.zeit} aendern={(v) => p.setZZeit?.(v)} ohneSchieber />
        </div>
        <p className="fuss">Springt am Eingang der Strecke. 0 {einheit.y} = keine Störung.{praxis ? ` Hier zum Beispiel: ${praxis.stoerung}, etwa −15 %.` : ''}</p>
      </>
    )
  }
  const erklaert = ERKLAERT[p.auswahl]
  if (erklaert) {
    return (
      <>
        <Titel>{erklaert[0]}</Titel>
        <p className="fuss">{erklaert[1]}</p>
      </>
    )
  }
  if (p.auswahl === 'gen') {
    const g = p.generator
    const setze = (k: keyof Generator) => (v: number) => p.setGenerator({ ...g, [k]: v })
    return (
      <>
        <Titel>Generator</Titel>
        <div className="gruppe">
          <Feld info={sollfeld(FELDER.amp)} wert={g.amp} aendern={setze('amp')} />
          <Feld info={sollfeld(FELDER.offset)} wert={g.offset} aendern={setze('offset')} />
          <Feld info={FELDER.td} wert={g.td} aendern={setze('td')} />
          <Feld info={{ label: 'Simulation bis t', kurz: 't', min: 1, max: 2000, schritt: 1, einheit: 's' }} wert={p.dauer} aendern={(v) => p.setDauer(v)} ohneSchieber />
        </div>
        <p className="fuss">Springt bei TD von Offset auf Offset + Amplitude, wie der Generator in BORIS.{p.dauerManuell && <> <button className="knopf leise" type="button" onClick={() => p.setDauer(null)}>Zeit automatisch</button></>}</p>
      </>
    )
  }
  if (p.auswahl === 'regler') {
    const r = p.regler
    const setze = (k: keyof Regler) => (v: number | boolean) => p.setRegler({ ...r, [k]: v })
    return (
      <>
        <Titel>{reglername(r)}</Titel>
        <div className="gruppe">
          <div className="zeile">
            <span className="l">Anteile</span>
            <div className="seg klein" role="group" aria-label="Anteile">
              {(['pAn', 'iAn', 'dAn'] as const).map((k, i) => (
                <button key={k} type="button" aria-pressed={r[k]} onClick={() => setze(k)(!r[k])}>{['P', 'I', 'D'][i]}</button>
              ))}
            </div>
          </div>
          <Feld info={FELDER.kp} wert={r.kp} aendern={setze('kp')} />
          {r.iAn && <Feld info={FELDER.tn} wert={r.tn} aendern={setze('tn')} />}
          {r.dAn && <Feld info={FELDER.tv} wert={r.tv} aendern={setze('tv')} />}
          {r.dAn && <Feld info={FELDER.tvz} wert={r.tvz} aendern={setze('tvz')} />}
        </div>
        <p className="fuss">KPR · (e + 1/TN · ∫e dt + TV · de/dt), jeder Anteil schaltbar wie im BORIS-Block PID.</p>
      </>
    )
  }
  const block = p.bloecke.find((b) => b.id === p.auswahl) ?? p.bloecke[0]
  if (!block) return null
  const info = BLOCKARTEN[block.art]
  const aendere = (neu: Block) => p.setBloecke(p.bloecke.map((b) => (b.id === block.id ? neu : b)))
  return (
    <>
      <Titel rechts={p.bloecke.length > 1 && (
        <button className="knopf leise" type="button" onClick={() => { const rest = p.bloecke.filter((b) => b.id !== block.id); p.setBloecke(rest); p.setAuswahl(rest[0].id) }}>Entfernen</button>
      )}>{p.imKreis ? `Regelstrecke: ${info.name}` : info.name}</Titel>
      <div className="gruppe">
        {p.imKreis && (
          <div className="zeile streckenliste">
            {p.bloecke.map((b) => (
              <button key={b.id} type="button" className="knopf" aria-pressed={b.id === block.id} onClick={() => p.setAuswahl(b.id)}>{BLOCKARTEN[b.art].name}</button>
            ))}
            <select value="" aria-label="Block anhängen" onChange={(e) => { const n = neuerBlock(e.target.value as Blockart); p.setBloecke([...p.bloecke, n]); p.setAuswahl(n.id) }}>
              <option value="" disabled>+ Block</option>
              {PALETTE.map((a) => <option key={a} value={a}>{BLOCKARTEN[a].name}</option>)}
            </select>
          </div>
        )}
        <div className="zeile">
          <Symbol pfad={info.pfad} />
          <span className="l">Blockart</span>
          <select value={block.art} aria-label="Blockart" onChange={(e) => { const art = e.target.value as Blockart; aendere({ id: block.id, art, ...BLOCKARTEN[art].start }) }}>
            {PALETTE.map((a) => <option key={a} value={a}>{BLOCKARTEN[a].name}</option>)}
          </select>
        </div>
        {info.felder.map((f) => (
          <Feld key={f} info={praxis && f === 'k' ? { ...FELDER.k, min: 0.01, max: 100, schritt: 0.01 } : FELDER[f]} wert={block[f] ?? 0} aendern={(v) => aendere({ ...block, [f]: f === 'n' ? Math.round(v) : v })} />
        ))}
      </div>
      {block.art === 'PTeTb' && <p className="fuss">Wie der BORIS-Block P-TeTb: Die Strecke wird so gebaut, dass Tu = Te und Tg = Tb herauskommen.</p>}
    </>
  )
}

// ---------- Kennwerte der Strecke ----------
export function StreckenKennwerte({ aw }: { aw: Auswertung }) {
  return (
    <>
      <Titel>Kennwerte · {aw.verfahren}</Titel>
      <div className="gruppe">
        {aw.werte.map((w) => (
          <Zeile key={w.id} l={w.bez} klein={w.zusatz ? `${w.lang}, ${w.zusatz}` : w.lang} w={zahl(w.wert, w.stellen)} einheit={w.einheit} />
        ))}
        <Rechenweg zeilen={aw.rechenweg} />
      </div>
      <p className="fuss">{aw.urteil}</p>
    </>
  )
}

// ---------- Approximation ----------
export function ApproxGruppe({ liste, gewaehlt, setGewaehlt }: { liste: Approximation[]; gewaehlt: Verfahren | null; setGewaehlt: (v: Verfahren | null) => void }) {
  const aktiv = liste.find((a) => a.verfahren === gewaehlt)
  return (
    <>
      <Titel>Approximation</Titel>
      <div className="gruppe">
        {liste.map((a) => {
          const haupt = a.werte.filter((w) => ['t1', 't2', 'T', 'n', 'beta', 'tt', 'alpha'].includes(w.id)).slice(0, 3)
          return (
            <button key={a.verfahren} type="button" className="approx-zeile" aria-pressed={gewaehlt === a.verfahren} onClick={() => setGewaehlt(gewaehlt === a.verfahren ? null : a.verfahren)}>
              <span className="l">{a.name}<small>{a.anwendbar ? a.bedingung : `nicht anwendbar: ${a.bedingung}`}</small></span>
              <span className="w">{a.anwendbar ? haupt.map((w) => `${w.bez} ${zahl(w.wert, w.stellen)}${w.einheit ? ' ' + w.einheit : ''}`).join(' · ') : '–'}</span>
            </button>
          )
        })}
        {aktiv && <Rechenweg titel={`Rechenweg ${aktiv.name}`} zeilen={aktiv.rechenweg} />}
      </div>
      <p className="fuss">{aktiv ? 'Die Ersatzstrecke ist gestrichelt über die Kurve gelegt.' : 'Ein Verfahren antippen legt seine Ersatzstrecke gestrichelt über die Kurve.'}</p>
    </>
  )
}

// ---------- Einstellregel im Regelkreis ----------
export function EinstellregelGruppe({ regler, setRegler, daten, bloecke }: { regler: Regler; setRegler: (r: Regler) => void; daten: Streckendaten; bloecke: Block[] }) {
  const [regel, setRegel] = useState<Regel>('chr')
  const [varianten, setVarianten] = useState<Record<string, string>>({})
  const [dVorgabe, setD] = useState(1 / Math.SQRT2)
  const info = REGELN.find((r) => r.id === regel)!
  const typ = reglertyp(regler)
  const krit = useMemo(() => (regel === 'zn' ? schwingversuch(bloecke) : null), [regel, bloecke])
  const e = typ ? auslegen(regel, typ, varianten, daten, { kkrit: krit?.kkrit, tkrit: krit?.tkrit, dVorgabe }) : { fehler: 'Erst P-, I- oder D-Anteil wählen.' }
  return (
    <>
      <Titel>Einstellregel · {typ ?? '–'}</Titel>
      <div className="gruppe">
        <div className="zeile">
          <span className="l">Regel<small>{info.quelle}</small></span>
          <select value={regel} onChange={(ev) => { setRegel(ev.target.value as Regel); setVarianten({}) }} aria-label="Einstellregel">
            {REGELN.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        {info.varianten.map((v) => (
          <div className="zeile" key={v.id}>
            <span className="l">{v.name}</span>
            <select value={varianten[v.id] ?? v.optionen[0].id} onChange={(ev) => setVarianten({ ...varianten, [v.id]: ev.target.value })} aria-label={v.name}>
              {v.optionen.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
        ))}
        {regel === 'kompensation' && <Feld info={{ label: 'Dämpfung D (Vorgabe)', kurz: 'D', min: 0.3, max: 1.5, schritt: 0.01, einheit: '' }} wert={dVorgabe} aendern={setD} />}
        {'fehler' in e
          ? <div className="zeile"><span className="l" style={{ color: 'var(--label-2)' }}>{e.fehler}</span></div>
          : <ol className="rechenweg" style={{ paddingTop: 10 }}>{e.formeln.map((f, i) => <li key={i}>{f}</li>)}</ol>}
      </div>
      <p className="fuss">{info.hinweis}. Der Reglertyp folgt den eingeschalteten Anteilen im Regler-Block.{!('fehler' in e) && e.zusatz ? ' ' + e.zusatz : ''}</p>
      <div className="knopfreihe">
        <button className="knopf haupt" type="button" disabled={'fehler' in e} onClick={() => { if (!('fehler' in e)) setRegler(alsRegler(e, regler)) }}>Übernehmen</button>
      </div>
    </>
  )
}

export function KreisKennwerte({ k }: { k: Kreisauswertung }) {
  const { einheit } = useGroesse()
  return (
    <>
      <Titel>Kennwerte · Führungssprung</Titel>
      <div className="gruppe">
        <Zeile l="Überschwingen" klein="xm bezogen auf den Sprung" w={k.instabil ? '–' : zahl(k.ueberschwingen, 1)} einheit={k.instabil ? undefined : '%'} />
        <Zeile l="Ausregelzeit" klein="Band ±5 %" w={k.instabil ? '–' : zahl(k.ausregelzeit, 1)} einheit={k.instabil ? undefined : 's'} />
        <Zeile l="Bleibende Regeldifferenz" klein="w − x am Ende" w={k.instabil ? '–' : zahl(k.bleibend, 3)} einheit={k.instabil ? undefined : einheit.x} />
      </div>
      <p className="fuss">{k.urteil}</p>
    </>
  )
}

export function StoerKennwerte({ s, steuerung = false }: { s: Stoerauswertung; steuerung?: boolean }) {
  const { einheit } = useGroesse()
  return (
    <>
      <Titel>Kennwerte · Störung</Titel>
      <div className="gruppe">
        <Zeile l="Größte Abweichung" klein="durch z allein" w={zahl(s.abweichung, 3)} einheit={einheit.x} />
        {!steuerung && <Zeile l="Ausregelzeit" klein="ab z, Band ±5 % vom Sollwertsprung" w={s.ausregelzeit === null ? '–' : zahl(s.ausregelzeit, 1)} einheit={s.ausregelzeit === null ? undefined : 's'} />}
        <Zeile l="Bleibende Abweichung" klein="durch z" w={zahl(s.bleibend, 3)} einheit={einheit.x} />
      </div>
      <p className="fuss">{steuerung ? 'Die Steuerung merkt von der Störung nichts und gleicht sie nicht aus.' : s.ausregelzeit === null ? 'Bis zum Ende nicht ins Band zurück. Mit I-Anteil verschwindet die Abweichung.' : 'Der Regler fängt die Störung ab.'}</p>
    </>
  )
}

/** Messcursor als Leiste direkt unter dem Diagramm - ohne Scrollen sichtbar */
export function MessLeiste({ sim, cursor }: { sim: Simulation; cursor: Cursor }) {
  const { einheit } = useGroesse()
  const e = sim.geschlossen ? 'w' : 'y'
  const ue = sim.geschlossen ? einheit.x : einheit.y
  const x1 = wertBei(sim, sim.aus, cursor.t1), x2 = wertBei(sim, sim.aus, cursor.t2)
  const y1 = wertBei(sim, sim.ein, cursor.t1), y2 = wertBei(sim, sim.ein, cursor.t2)
  const spalte = (name: string, t: number, ein: string, x: string) => (
    <div>
      <span className="name">{name}</span>
      <b>{zahl(t, 2)} s</b>
      <span>{x}</span>
      <span>{ein}</span>
    </div>
  )
  return (
    <div className="messleiste" aria-label="Messung" title="Cursor ziehen oder mit den Pfeiltasten schieben">
      {spalte('Cursor 1', cursor.t1, `${e} = ${zahl(y1, 3)} ${ue}`, `x = ${zahl(x1, 3)} ${einheit.x}`)}
      {spalte('Cursor 2', cursor.t2, `${e} = ${zahl(y2, 3)} ${ue}`, `x = ${zahl(x2, 3)} ${einheit.x}`)}
      {spalte('Differenz', cursor.t2 - cursor.t1, `Δ${e} = ${zahl(y2 - y1, 3)} ${ue}`, `Δx = ${zahl(x2 - x1, 3)} ${einheit.x}`)}
    </div>
  )
}

export interface Gemerkt { id: number; sim: Simulation; name: string; text: string; an: boolean }

export function GemerktGruppe({ liste, schalten, entfernen }: { liste: Gemerkt[]; schalten: (id: number) => void; entfernen: (id: number) => void }) {
  if (!liste.length) return null
  return (
    <>
      <Titel>Gemerkte Kurven</Titel>
      <div className="gruppe">
        {liste.map((g, i) => (
          <div className="zeile" key={g.id}>
            <input type="checkbox" checked={g.an} onChange={() => schalten(g.id)} aria-label={`${g.name} anzeigen`} style={{ accentColor: 'var(--blau)' }} />
            <span className="marke" style={{ background: `var(--alt-${Math.min(i, 1) + 1})` }} />
            <span className="l">{g.name}<small>{g.text}</small></span>
            <button type="button" className="liste-knopf" onClick={() => entfernen(g.id)} aria-label={`${g.name} entfernen`}>{ICON.kreuz}</button>
          </div>
        ))}
      </div>
    </>
  )
}

export { SYMBOL }
