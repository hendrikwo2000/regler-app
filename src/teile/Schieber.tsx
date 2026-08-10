// Schieber mit Zahlenfeld.
//
// Zeitkonstanten laufen logarithmisch: bei linearer Teilung von 0,01 bis 100
// laege der ganze brauchbare Bereich in den ersten Millimetern.
// Das Zahlenfeld laesst auch Werte ausserhalb der Schieberspanne zu.

import { useEffect, useRef, useState } from 'react'
import { alsZahl, formatiereZahl } from './eingabe'

interface Props {
  bezeichnung: string
  formel?: string
  einheit?: string
  wert: number
  min: number
  max: number
  logarithmisch?: boolean
  schritt?: number
  onWert: (wert: number) => void
  hinweis?: string
  aus?: boolean
}

const STUFEN = 1000

export default function Schieber({
  bezeichnung,
  formel,
  einheit,
  wert,
  min,
  max,
  logarithmisch = false,
  schritt,
  onWert,
  hinweis,
  aus = false,
}: Props) {
  const [text, setText] = useState<string>(() => formatiereZahl(wert))
  const ausDiesemFeld = useRef(false)

  // Nur Aenderungen von aussen (Beispiel geladen, Einstellregel uebernommen,
  // Schieber gezogen) ziehen den Text nach. Beim Tippen bleibt stehen, was
  // getippt wurde - sonst springt das Feld mitten in der Eingabe auf den
  // begrenzten Wert und man kann die Zahl nicht zu Ende schreiben.
  useEffect(() => {
    if (ausDiesemFeld.current) {
      ausDiesemFeld.current = false
      return
    }
    setText(formatiereZahl(wert))
  }, [wert])

  const nachPosition = (position: number): number => {
    const anteil = position / STUFEN
    if (logarithmisch) {
      const untere = Math.max(min, 1e-6)
      return untere * Math.pow(max / untere, anteil)
    }
    return min + (max - min) * anteil
  }

  const nachWert = (v: number): number => {
    const begrenzt = Math.min(max, Math.max(min, v))
    if (logarithmisch) {
      const untere = Math.max(min, 1e-6)
      return (Math.log(begrenzt / untere) / Math.log(max / untere)) * STUFEN
    }
    return ((begrenzt - min) / (max - min)) * STUFEN
  }

  const runde = (v: number): number => {
    if (schritt) return Math.round(v / schritt) * schritt
    const betrag = Math.abs(v)
    const stellen = betrag >= 100 ? 1 : betrag >= 10 ? 2 : betrag >= 1 ? 3 : 4
    return Number(v.toFixed(stellen))
  }

  return (
    <label className={`schieber${aus ? ' schieber-aus' : ''}`}>
      <span className="schieber-kopf">
        <span className="schieber-name">
          {bezeichnung}
          {formel && <em>{formel}</em>}
        </span>
        <input
          type="text"
          inputMode="decimal"
          className="schieber-zahl"
          value={text}
          disabled={aus}
          onChange={(ereignis) => {
            setText(ereignis.target.value)
            const v = alsZahl(ereignis.target.value)
            if (v !== null) {
              ausDiesemFeld.current = true
              onWert(v)
            }
          }}
          // Beim Verlassen steht im Feld wieder der Wert, mit dem tatsaechlich
          // gerechnet wird. Ohne das zeigte das Feld nach einer begrenzten
          // Eingabe dauerhaft etwas anderes an als die Kurve darstellt.
          onBlur={() => setText(formatiereZahl(wert))}
        />
        {einheit && <span className="schieber-einheit">{einheit}</span>}
      </span>
      <input
        type="range"
        min={0}
        max={STUFEN}
        step={1}
        disabled={aus}
        value={nachWert(wert)}
        onChange={(ereignis) => onWert(runde(nachPosition(Number(ereignis.target.value))))}
      />
      {hinweis && <span className="schieber-hinweis">{hinweis}</span>}
    </label>
  )
}
