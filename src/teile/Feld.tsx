// Ein Wert mit Schieber und Zahlenfeld. Das Zahlenfeld nimmt Komma und Punkt
// und uebernimmt erst, wenn eine vollstaendige Zahl dasteht (siehe eingabe.ts).

import { useEffect, useId, useState } from 'react'
import type { Feldinfo } from '../rechnen/modell'
import { alsZahl, formatiereZahl } from './eingabe'

interface Props {
  info: Feldinfo
  wert: number
  aendern: (wert: number) => void
  /** Schieber weglassen, z. B. fuer die Simulationsdauer */
  ohneSchieber?: boolean
}

export default function Feld({ info, wert, aendern, ohneSchieber }: Props) {
  const id = useId()
  const [text, setText] = useState(formatiereZahl(wert))

  // von aussen geaenderte Werte (Schieber, Einstellregel) ins Feld holen
  useEffect(() => {
    if (alsZahl(text) !== wert) setText(formatiereZahl(wert))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wert])

  return (
    <div className="feld">
      <label htmlFor={id}>{info.label}</label>
      {ohneSchieber ? <span /> : (
        <input
          type="range" min={info.min} max={info.max} step={info.schritt}
          value={Math.min(info.max, Math.max(info.min, wert))}
          aria-label={info.label}
          onChange={(e) => aendern(Number(e.target.value))}
        />
      )}
      <span className="zahlfeld">
        <input
          id={id} inputMode="decimal" autoComplete="off" value={text}
          onChange={(e) => {
            setText(e.target.value)
            const z = alsZahl(e.target.value)
            if (z !== null && z >= info.min && z <= info.max) aendern(z)
          }}
          onBlur={() => setText(formatiereZahl(wert))}
        />
        {info.einheit && <span className="einheit">{info.einheit}</span>}
      </span>
    </div>
  )
}
