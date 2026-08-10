// Aufklappbarer Abschnitt.
//
// Die Ueberschrift bleibt immer sichtbar - man soll auf einen Blick lesen
// koennen, was die App kann, ohne dass alle Bedienelemente gleichzeitig da
// sind. Bewusst ein <button> statt <details>/<summary>: der offen/zu-Zustand
// liegt aussen (in abschnitte.ts) und ueberlebt so das Neuladen.

import type { ReactNode } from 'react'

interface Props {
  titel: string
  /** Kurzer Hinweis rechts in der Kopfzeile, z. B. "aus" oder "2 Snapshots". */
  stand?: string
  offen: boolean
  onSchalten: () => void
  children: ReactNode
}

export default function Abschnitt({ titel, stand, offen, onSchalten, children }: Props) {
  return (
    <section className={`abschnitt${offen ? ' abschnitt-offen' : ''}`}>
      <h2>
        <button type="button" className="abschnitt-kopf" onClick={onSchalten} aria-expanded={offen}>
          <span className="abschnitt-pfeil" aria-hidden="true">
            {offen ? '▾' : '▸'}
          </span>
          <span className="abschnitt-titel">{titel}</span>
          {stand && <span className="abschnitt-stand">{stand}</span>}
        </button>
      </h2>
      {offen && <div className="abschnitt-inhalt">{children}</div>}
    </section>
  )
}
