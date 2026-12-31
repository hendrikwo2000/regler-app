// Geladene Messung: welche Dateien, wie auswerten - rechts im Inspektor.

import { FELDER } from '../rechnen/modell'
import type { Generator } from '../rechnen/modell'
import type { Messart, Reihe } from '../rechnen/messdaten'
import Feld from './Feld'
import { Titel } from './Inspektor'

export interface Messung {
  x: { name: string; reihe: Reihe }
  y: { name: string; reihe: Reihe } | null
  /** Sprung von Hand, solange keine y-Datei geladen ist */
  hand: Generator
  /** null = Vorschlag aus der Kurve */
  art: Messart | null
  glatt: boolean
}

const ARTEN: [Messart, string][] = [['P', 'P'], ['PT1', 'P-T1 (63 %)'], ['PTn', 'Wendetangente'], ['PT2s', 'Überschwingweite'], ['IT', 'I-T1 (Asymptote)']]

interface Props {
  m: Messung
  aendern: (m: Messung | null) => void
  vorschlag: Messart
}

export default function MessdatenGruppe({ m, aendern, vorschlag }: Props) {
  return (
    <>
      <Titel rechts={<button className="knopf leise" type="button" onClick={() => aendern(null)}>Schließen</button>}>Messdaten</Titel>
      <div className="gruppe">
        <div className="zeile"><span className="l">Regelgröße x<small>{m.x.name}</small></span></div>
        <div className="zeile"><span className="l">Stellgröße y<small>{m.y ? m.y.name : 'keine Datei, Sprung unten eintragen'}</small></span></div>
        <div className="zeile">
          <span className="l">Auswerten als</span>
          <select aria-label="Auswerten als" value={m.art ?? 'auto'} onChange={(e) => aendern({ ...m, art: e.target.value === 'auto' ? null : (e.target.value as Messart) })}>
            <option value="auto">Vorschlag: {ARTEN.find((a) => a[0] === vorschlag)![1]}</option>
            {ARTEN.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <label className="zeile">
          <span className="l">Glätten<small>gegen Messrauschen</small></span>
          <input type="checkbox" checked={m.glatt} onChange={(e) => aendern({ ...m, glatt: e.target.checked })} />
        </label>
        {!m.y && (['amp', 'offset', 'td'] as const).map((k) => (
          <Feld key={k} ohneSchieber info={{ ...FELDER[k], min: -1e6, max: 1e6, label: k === 'amp' ? 'Sprunghöhe' : k === 'offset' ? 'Offset' : 'Sprung bei' }} wert={m.hand[k]} aendern={(v) => aendern({ ...m, hand: { ...m.hand, [k]: v } })} />
        ))}
      </div>
      <p className="fuss">Die Dateien bleiben in deinem Browser, nichts wird hochgeladen.</p>
    </>
  )
}
