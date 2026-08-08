// Snapshot-Liste und Vergleichstabelle unter dem Diagramm.

import type { Kennwerte } from '../rechnen/kennwerte'
import { MAX_SNAPSHOTS, snapshotBezeichnung } from './snapshot'
import type { Snapshot } from './snapshot'
import { knapp, zahl } from './formate'

interface Props {
  snapshots: Snapshot[]
  onSnapshotHinzu: () => void
  onSnapshotEntfernen: (id: string) => void
  aktuelleKennwerte: Kennwerte
}

/** Dieselben sechs Kennwerte, die auch die Kennwerttafel zeigt (plus Anstiegszeit/ITAE aus Teil 1). */
const SPALTEN: { name: string; wert: (k: Kennwerte) => string }[] = [
  { name: 'Ueberschwingweite ü', wert: (k) => (k.ueberschwingen === null ? '–' : `${knapp(k.ueberschwingen)} %`) },
  { name: 'Anregelzeit', wert: (k) => (k.anregelzeit === null ? '–' : `${knapp(k.anregelzeit)} s`) },
  { name: 'Ausregelzeit', wert: (k) => (k.ausregelzeit === null ? 'nicht erreicht' : `${knapp(k.ausregelzeit)} s`) },
  { name: 'Anstiegszeit', wert: (k) => (k.anstiegszeit === null ? '–' : `${knapp(k.anstiegszeit)} s`) },
  { name: 'bleibende Regelabweichung', wert: (k) => zahl(k.bleibendeRegelabweichung, 3) },
  { name: 'ITAE', wert: (k) => (k.itae === null ? '–' : knapp(k.itae)) },
]

export default function Kurvenvergleich({ snapshots, onSnapshotHinzu, onSnapshotEntfernen, aktuelleKennwerte }: Props) {
  const voll = snapshots.length >= MAX_SNAPSHOTS

  return (
    <div className="kurvenvergleich">
      <div className="kurvenvergleich-kopf">
        <h2>Kurvenvergleich</h2>
        <button type="button" onClick={onSnapshotHinzu} disabled={voll} title={voll ? `Maximal ${MAX_SNAPSHOTS} Snapshots - zuerst einen entfernen` : undefined}>
          + Snapshot hinzufuegen
        </button>
      </div>

      {snapshots.length === 0 ? (
        <p className="leise">
          Friert die aktuelle Kurve samt Reglerparametern ein, um mehrere Einstellungen im Diagramm zu ueberlagern.
        </p>
      ) : (
        <>
          <ul className="snapshot-liste">
            {snapshots.map((s, i) => (
              <li key={s.id}>
                <span className={`snapshot-farbe snapshot-farbe-${i}`} aria-hidden="true" />
                {snapshotBezeichnung(i, s.regler)}
                <button type="button" className="loeschen" title="Snapshot entfernen" onClick={() => onSnapshotEntfernen(s.id)}>
                  ✕
                </button>
              </li>
            ))}
          </ul>

          <div className="kurvenvergleich-tabelle">
            <table>
              <thead>
                <tr>
                  <th />
                  {SPALTEN.map((s) => (
                    <th key={s.name}>{s.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Aktuell</td>
                  {SPALTEN.map((s) => (
                    <td key={s.name}>{s.wert(aktuelleKennwerte)}</td>
                  ))}
                </tr>
                {snapshots.map((snap, i) => (
                  <tr key={snap.id}>
                    <td>
                      <span className={`snapshot-farbe snapshot-farbe-${i}`} aria-hidden="true" />
                      {snapshotBezeichnung(i, snap.regler)}
                    </td>
                    {SPALTEN.map((s) => (
                      <td key={s.name}>{s.wert(snap.kennwerte)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
