// Regelstrecke als Liste von Bloecken in Reihe.
//
// Umsortiert wird ueber Pfeile statt Drag-and-drop: auf dem Handy ist Ziehen
// unzuverlaessig, und die Liste ist kurz.

import Schieber from './Schieber'
import type { Blockart, Streckenblock } from '../rechnen/typen'

interface Props {
  bloecke: Streckenblock[]
  onBloecke: (bloecke: Streckenblock[]) => void
}

let zaehler = 0
export function neuerBlock(art: Blockart): Streckenblock {
  const id = `b${Date.now().toString(36)}${(zaehler++).toString(36)}`
  if (art === 'PT1') return { id, art: 'PT1', k: 1, t1: 1 }
  if (art === 'PT2') return { id, art: 'PT2', k: 1, t: 1, d: 0.7 }
  return { id, art: 'Totzeit', tt: 0.5 }
}

const UEBERSCHRIFT: Record<Blockart, string> = {
  PT1: 'PT1-Glied',
  PT2: 'PT2-Glied',
  Totzeit: 'Totzeit',
}

const FORMEL: Record<Blockart, string> = {
  PT1: 'G(s) = K / (1 + T1·s)',
  PT2: 'G(s) = K / (T²s² + 2·D·T·s + 1)',
  Totzeit: 'G(s) = e^(−Tt·s)',
}

export default function Streckenliste({ bloecke, onBloecke }: Props) {
  const aendere = (index: number, neu: Streckenblock) => {
    const kopie = bloecke.slice()
    kopie[index] = neu
    onBloecke(kopie)
  }

  const verschiebe = (index: number, richtung: -1 | 1) => {
    const ziel = index + richtung
    if (ziel < 0 || ziel >= bloecke.length) return
    const kopie = bloecke.slice()
    const merker = kopie[index]
    kopie[index] = kopie[ziel]
    kopie[ziel] = merker
    onBloecke(kopie)
  }

  const loesche = (index: number) => {
    if (bloecke.length <= 1) return
    onBloecke(bloecke.filter((_, i) => i !== index))
  }

  return (
    <div className="streckenliste">
      {bloecke.map((block, index) => (
        <div className="block" key={block.id}>
          <div className="block-kopf">
            <span className="block-titel">
              {index + 1}. {UEBERSCHRIFT[block.art]}
            </span>
            <span className="block-knoepfe">
              <button
                type="button"
                title="nach oben"
                onClick={() => verschiebe(index, -1)}
                disabled={index === 0}
              >
                ↑
              </button>
              <button
                type="button"
                title="nach unten"
                onClick={() => verschiebe(index, 1)}
                disabled={index === bloecke.length - 1}
              >
                ↓
              </button>
              <button
                type="button"
                title="Block entfernen"
                className="loeschen"
                onClick={() => loesche(index)}
                disabled={bloecke.length <= 1}
              >
                ✕
              </button>
            </span>
          </div>
          <p className="block-formel">{FORMEL[block.art]}</p>

          {block.art === 'PT1' && (
            <>
              <Schieber
                bezeichnung="Verstaerkung"
                formel="K"
                wert={block.k}
                min={0}
                max={10}
                onWert={(k) => aendere(index, { ...block, k })}
              />
              <Schieber
                bezeichnung="Zeitkonstante"
                formel="T1"
                einheit="s"
                wert={block.t1}
                min={0.01}
                max={100}
                logarithmisch
                onWert={(t1) => aendere(index, { ...block, t1: Math.max(0.001, t1) })}
              />
            </>
          )}

          {block.art === 'PT2' && (
            <>
              <Schieber
                bezeichnung="Verstaerkung"
                formel="K"
                wert={block.k}
                min={0}
                max={10}
                onWert={(k) => aendere(index, { ...block, k })}
              />
              <Schieber
                bezeichnung="Zeitkonstante"
                formel="T"
                einheit="s"
                wert={block.t}
                min={0.01}
                max={100}
                logarithmisch
                onWert={(t) => aendere(index, { ...block, t: Math.max(0.001, t) })}
              />
              <Schieber
                bezeichnung="Daempfungsgrad"
                formel="D"
                wert={block.d}
                min={0}
                max={3}
                schritt={0.01}
                hinweis={block.d < 1 ? 'D < 1: schwingend' : 'D ≥ 1: aperiodisch'}
                onWert={(d) => aendere(index, { ...block, d: Math.max(0, d) })}
              />
            </>
          )}

          {block.art === 'Totzeit' && (
            <Schieber
              bezeichnung="Totzeit"
              formel="Tt"
              einheit="s"
              wert={block.tt}
              min={0.01}
              max={50}
              logarithmisch
              onWert={(tt) => aendere(index, { ...block, tt: Math.max(0.001, tt) })}
            />
          )}
        </div>
      ))}

      <div className="block-hinzu">
        <span>Block hinzufuegen:</span>
        {(['PT1', 'PT2', 'Totzeit'] as Blockart[]).map((art) => (
          <button key={art} type="button" onClick={() => onBloecke([...bloecke, neuerBlock(art)])}>
            + {art}
          </button>
        ))}
      </div>
    </div>
  )
}
