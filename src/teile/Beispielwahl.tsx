// Die Beispiel-Knoepfe im Seitenkopf.

import { BEISPIELE } from './beispiele'
import type { Beispiel } from './beispiele'

interface Props {
  onBeispiel: (beispiel: Beispiel) => void
}

export default function Beispielwahl({ onBeispiel }: Props) {
  return (
    <div className="beispielwahl" role="group" aria-label="Beispiel laden">
      <span>Beispiel laden:</span>
      {BEISPIELE.map((beispiel) => (
        <button
          key={beispiel.schluessel}
          type="button"
          title={beispiel.beschreibung}
          onClick={() => onBeispiel(beispiel)}
        >
          {beispiel.name}
        </button>
      ))}
    </div>
  )
}
