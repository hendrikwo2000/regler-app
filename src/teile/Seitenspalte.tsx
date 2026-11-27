// Rechte Spalte: Kennwerte, Ablesung (Aufgabe), Messung, gemerkte Kurven.

import type { Auswertung, Kennwert, Kreisauswertung, Methode } from '../rechnen/auswertung'
import { stimmt } from '../rechnen/aufgabe'
import type { Simulation } from '../rechnen/simulation'
import { wertBei } from '../rechnen/simulation'
import type { Cursor } from './Diagramm'
import { ICON } from './Symbol'
import { zahl } from './formate'

function Kachel({ bez, wert, einheit, zusatz }: { bez: string; wert: string; einheit?: string; zusatz?: string }) {
  return (
    <div className="kachel">
      <div className="bez">{bez}</div>
      <div className="wert">{wert}{einheit && <small>{einheit}</small>}</div>
      <div className="zusatz">{zusatz ?? ' '}</div>
    </div>
  )
}

export function Streckenkennwerte({ aw }: { aw: Auswertung }) {
  return (
    <section className="karte">
      <h2>Kennwerte <small>· {aw.verfahren}</small></h2>
      <div className="kacheln">
        {aw.werte.map((w) => <Kachel key={w.id} bez={w.bez} wert={zahl(w.wert, w.stellen)} einheit={w.einheit} zusatz={w.zusatz ? `${w.lang}, ${w.zusatz}` : w.lang} />)}
      </div>
      <p className="hinweis">{aw.urteil}</p>
    </section>
  )
}

export function Kreiskennwerte({ k, kp, tn }: { k: Kreisauswertung; kp: string; tn: string }) {
  return (
    <section className="karte">
      <h2>Kennwerte <small>· Führungssprung</small></h2>
      <div className="kacheln">
        <Kachel bez="Überschwingen" wert={k.instabil ? '–' : zahl(k.ueberschwingen, 1)} einheit={k.instabil ? undefined : '%'} />
        <Kachel bez="Ausregelzeit" wert={k.instabil ? '–' : zahl(k.ausregelzeit, 1)} einheit={k.instabil ? undefined : 's'} zusatz="Band ±5 %" />
        <Kachel bez="Bleibende Abw." wert={k.instabil ? '–' : zahl(k.bleibend, 3)} einheit={k.instabil ? undefined : 'V'} zusatz="w − x am Ende" />
        <Kachel bez="Kp" wert={kp} zusatz={tn} />
      </div>
      <p className="hinweis">{k.urteil}</p>
    </section>
  )
}

export function Messung({ sim, cursor }: { sim: Simulation; cursor: Cursor }) {
  const eName = sim.geschlossen ? 'w' : 'y'
  const zeile = (name: string, t: number) => (
    <tr><td>{name}</td><td>{zahl(t, 2)}</td><td>{zahl(wertBei(sim, sim.ein, t), 3)}</td><td>{zahl(wertBei(sim, sim.aus, t), 3)}</td></tr>
  )
  return (
    <section className="karte">
      <h2>Messung</h2>
      <table className="mess">
        <thead><tr><th /><th>t in s</th><th>{eName} in V</th><th>x in V</th></tr></thead>
        <tbody>
          {zeile('Cursor 1', cursor.t1)}
          {zeile('Cursor 2', cursor.t2)}
          <tr className="delta">
            <td>Differenz</td>
            <td>{zahl(cursor.t2 - cursor.t1, 2)}</td>
            <td>{zahl(wertBei(sim, sim.ein, cursor.t2) - wertBei(sim, sim.ein, cursor.t1), 3)}</td>
            <td>{zahl(wertBei(sim, sim.aus, cursor.t2) - wertBei(sim, sim.aus, cursor.t1), 3)}</td>
          </tr>
        </tbody>
      </table>
      <p className="hinweis">Cursor ziehen oder anwählen und mit den Pfeiltasten schieben. Bereich aufziehen zum Vergrößern.</p>
    </section>
  )
}

export interface Gemerkt { id: number; sim: Simulation; name: string; text: string; an: boolean }

export function GemerkteKurven({ liste, schalten, entfernen }: { liste: Gemerkt[]; schalten: (id: number) => void; entfernen: (id: number) => void }) {
  if (!liste.length) return null
  return (
    <section className="karte">
      <h2>Gemerkte Kurven</h2>
      <ul className="liste">
        {liste.map((g, i) => (
          <li key={g.id}>
            <input type="checkbox" checked={g.an} onChange={() => schalten(g.id)} aria-label={`${g.name} anzeigen`} />
            <span className="marke" style={{ background: `var(--kurve-alt-${Math.min(i, 1) + 1})` }} />
            <span className="text">{g.name}<small>{g.text}</small></span>
            <button type="button" className="weg" onClick={() => entfernen(g.id)} aria-label={`${g.name} entfernen`}>{ICON.kreuz}</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

interface AblesungProps {
  aw: Auswertung
  eingaben: Record<string, string>
  setEingabe: (id: string, wert: string) => void
  geprueft: boolean
  pruefen: () => void
  loesung: boolean
  setLoesung: (an: boolean) => void
  neu: () => void
  /** Gerade anlegen ist bei Wendetangente und Asymptote moeglich */
  geradeMoeglich: boolean
  geradeAn: boolean
  setGeradeAn: (an: boolean) => void
  ausGerade: Record<string, number>
  uebernehmen: () => void
}

export function Ablesung(p: AblesungProps) {
  const felder: Kennwert[] = p.aw.werte.filter((w) => w.abfrage)
  const richtig = felder.filter((f) => stimmt(f, p.eingaben[f.id] ?? '')).length
  const geradeText = Object.entries(p.ausGerade)
    .map(([id, v]) => { const f = felder.find((w) => w.id === id); return f ? `${f.bez} = ${zahl(v, f.stellen)}${f.einheit ? ' ' + f.einheit : ''}` : '' })
    .filter(Boolean).join(', ')
  const name: Record<Methode, string> = { P: 'Endwert', PT1: '63-%-Punkt', PTn: 'Wendetangente', PT2s: 'Überschwingweite und Schwingungsdauer', IT: 'Asymptote' }

  return (
    <section className="karte">
      <h2>Deine Ablesung <small>· {name[p.aw.methode]}</small></h2>
      <form className="ablesung" onSubmit={(e) => { e.preventDefault(); p.pruefen() }}>
        {p.geradeMoeglich && (
          <div className="aus-gerade">
            {p.geradeAn ? (
              <>
                <span>Ziehe die zwei Anfasser, bis die Gerade {p.aw.methode === 'IT' ? 'auf der Asymptote' : 'als Wendetangente'} liegt</span>
                {geradeText && <span>Aus deiner Geraden: <span className="mono">{geradeText}</span></span>}
                <span className="knopfreihe" style={{ marginTop: 0 }}>
                  <button className="knopf" type="button" onClick={p.uebernehmen} disabled={!geradeText}>Übernehmen</button>
                  <button className="knopf leise" type="button" onClick={() => p.setGeradeAn(false)}>Gerade entfernen</button>
                </span>
              </>
            ) : (
              <span className="knopfreihe" style={{ marginTop: 0 }}>
                <button className="knopf" type="button" onClick={() => p.setGeradeAn(true)}>{p.aw.methode === 'IT' ? 'Asymptote anlegen' : 'Tangente anlegen'}</button>
              </span>
            )}
          </div>
        )}
        {felder.map((f) => {
          const k = p.geprueft ? (stimmt(f, p.eingaben[f.id] ?? '') ? 'gut' : 'schlecht') : ''
          return (
            <div className="ablese-zeile" key={f.id}>
              <label htmlFor={'e-' + f.id}>{f.bez}<small>{f.lang}</small></label>
              <span className="zahlfeld">
                <input id={'e-' + f.id} inputMode="decimal" autoComplete="off" className={k} value={p.eingaben[f.id] ?? ''} onChange={(e) => p.setEingabe(f.id, e.target.value)} />
                {f.einheit && <span className="einheit">{f.einheit}</span>}
              </span>
              {p.geprueft ? <span className={'zeichen ' + k} aria-label={k === 'gut' ? 'richtig' : 'falsch'}>{k === 'gut' ? ICON.haken : ICON.kreuz}</span> : <span />}
              {p.loesung && <span className="loesung">richtig: {zahl(f.wert, f.stellen)}{f.einheit ? ' ' + f.einheit : ''}</span>}
            </div>
          )
        })}
        {p.geprueft
          ? <p className="ergebnis" role="status">{richtig} von {felder.length} richtig{richtig === felder.length ? '' : ', bis 10 % daneben zählt'}</p>
          : <p className="hinweis" style={{ margin: 0 }}>Bis 10 % daneben zählt als richtig</p>}
        <div className="knopfreihe">
          <button className="knopf haupt" type="submit">Prüfen</button>
          <button className="knopf" type="button" onClick={() => p.setLoesung(!p.loesung)}>{p.loesung ? 'Lösung ausblenden' : 'Lösung zeigen'}</button>
          <button className="knopf leise" type="button" onClick={p.neu}>Neue Strecke</button>
        </div>
      </form>
    </section>
  )
}
