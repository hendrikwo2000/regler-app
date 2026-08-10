// Stellgroessenbegrenzung mit Anti-Windup.
//
// Stand frueher unten im Regler-Panel und machte es damit unuebersichtlich;
// jetzt ein eigener, zugeklappter Abschnitt.

import { useEffect, useState } from 'react'
import type { Begrenzung } from '../rechnen/typen'

interface Props {
  begrenzung: Begrenzung
  onBegrenzung: (begrenzung: Begrenzung) => void
}

/** Reines Zahlenfeld mit deutscher Kommaeingabe. */
function Zahlenfeld({ wert, onWert }: { wert: number; onWert: (wert: number) => void }) {
  const [text, setText] = useState(String(wert))

  useEffect(() => {
    const eigen = Number(text.replace(',', '.'))
    if (!Number.isFinite(eigen) || Math.abs(eigen - wert) > 1e-9) {
      setText(wert.toLocaleString('de-DE', { maximumFractionDigits: 4, useGrouping: false }))
    }
    // Nur bei Aenderung von aussen nachziehen, sonst springt der Cursor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wert])

  return (
    <input
      type="text"
      inputMode="decimal"
      className="begrenzung-zahl"
      value={text}
      onChange={(ereignis) => {
        setText(ereignis.target.value)
        const v = Number(ereignis.target.value.replace(',', '.'))
        if (Number.isFinite(v)) onWert(v)
      }}
    />
  )
}

export default function Begrenzungsfeld({ begrenzung, onBegrenzung }: Props) {
  return (
    <div className="begrenzungsfeld">
      <label className="begrenzung-kopf">
        <input
          type="checkbox"
          checked={begrenzung.aktiv}
          onChange={() => onBegrenzung({ ...begrenzung, aktiv: !begrenzung.aktiv })}
        />
        Stellgroessenbegrenzung aktivieren
      </label>
      {begrenzung.aktiv && (
        <>
          <div className="begrenzung-felder">
            <label>
              u_min
              <Zahlenfeld wert={begrenzung.uMin} onWert={(uMin) => onBegrenzung({ ...begrenzung, uMin })} />
            </label>
            <label>
              u_max
              <Zahlenfeld wert={begrenzung.uMax} onWert={(uMax) => onBegrenzung({ ...begrenzung, uMax })} />
            </label>
          </div>
          {begrenzung.uMin >= begrenzung.uMax && (
            <p className="begrenzung-hinweis">u_min sollte kleiner als u_max sein.</p>
          )}
          <p className="leise">
            Der im Beharrungszustand noetige Stellwert muss innerhalb der Grenzen liegen - sonst
            regelt der Kreis nie auf den Sollwert ein.
          </p>
        </>
      )}
    </div>
  )
}
