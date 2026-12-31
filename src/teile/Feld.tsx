import type { CSSProperties } from 'react'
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

/** 1-2-5-Schritt, der den Bereich in hoechstens etwa 40 Rasten teilt. */
function rasterFuer(spanne: number): number {
  const roh = spanne / 40
  const p = 10 ** Math.floor(Math.log10(roh))
  const f = roh / p
  return Number(((f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p).toPrecision(1))
}

export default function Feld({ info, wert, aendern, ohneSchieber }: Props) {
  const id = useId()
  const [text, setText] = useState(formatiereZahl(wert))

  // von aussen geaenderte Werte (Schieber, Einstellregel) ins Feld holen
  useEffect(() => {
    if (alsZahl(text) !== wert) setText(formatiereZahl(wert))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wert])

  // Schieber rastet in glatten Schritten ein; genaue Werte bleiben im Zahlfeld moeglich
  const raster = info.raster ?? rasterFuer(info.max - info.min)
  const unten = Math.floor(info.min / raster) * raster
  const oben = Math.ceil(info.max / raster) * raster
  // so viele Striche, dass sie nicht zusammenlaufen
  let teile = Math.round((oben - unten) / raster)
  while (teile > 20) teile /= teile % 5 === 0 ? 5 : 2

  return (
    <div className="feld">
      <label htmlFor={id}>{info.label}</label>
      {ohneSchieber ? <span /> : (
        <span className="schieber">
          <input
            type="range" min={unten} max={oben} step={raster}
            value={Math.min(info.max, Math.max(info.min, wert))}
            aria-label={info.label}
            onChange={(e) => aendern(Number(Math.min(info.max, Math.max(info.min, Number(e.target.value))).toFixed(4)))}
          />
          <span className="skala" aria-hidden="true" style={{ '--teile': teile } as CSSProperties} />
          <span className="enden" aria-hidden="true"><span>{formatiereZahl(unten)}</span><span>{formatiereZahl(oben)}</span></span>
        </span>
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
