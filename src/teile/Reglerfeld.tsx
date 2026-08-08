// Reglertyp und Reglerparameter.

import { useEffect, useState } from 'react'
import Schieber from './Schieber'
import { zeigtTn, zeigtTvN } from '../rechnen/regler'
import type { Begrenzung, ReglerParameter, Reglertyp } from '../rechnen/typen'

interface Props {
  regler: ReglerParameter
  onRegler: (regler: ReglerParameter) => void
  sollwert: number
  onSollwert: (wert: number) => void
  begrenzung: Begrenzung
  onBegrenzung: (begrenzung: Begrenzung) => void
}

/** Reines Zahlenfeld (kein Schieber) mit deutscher Kommaeingabe, wie im Aufgabentext gefordert. */
function Zahlenfeld({ wert, onWert }: { wert: number; onWert: (wert: number) => void }) {
  const [text, setText] = useState(String(wert))

  useEffect(() => {
    const eigen = Number(text.replace(',', '.'))
    if (!Number.isFinite(eigen) || Math.abs(eigen - wert) > 1e-9) {
      setText(wert.toLocaleString('de-DE', { maximumFractionDigits: 4, useGrouping: false }))
    }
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

const TYPEN: { typ: Reglertyp; erklaerung: string }[] = [
  { typ: 'P', erklaerung: 'nur Verstaerkung, bleibende Regelabweichung' },
  { typ: 'I', erklaerung: 'nur Integralanteil, raeumt die bleibende Regelabweichung weg, aber traege' },
  {
    typ: 'D',
    erklaerung:
      'nur (realer) Differentialanteil. Ein reiner D-Regler regelt eine bleibende Regelabweichung ' +
      'nicht aus, da er nur auf Aenderungen reagiert - bei konstanter Regelabweichung liefert er keine ' +
      'Stellgroesse mehr. In der Praxis kaum eigenstaendig verwendet, hier zu Demonstrationszwecken.',
  },
  { typ: 'PI', erklaerung: 'I-Anteil raeumt die bleibende Regelabweichung weg' },
  { typ: 'PD', erklaerung: 'D-Anteil reagiert auf die Aenderung, bleibende Regelabweichung bleibt bestehen' },
  { typ: 'PID', erklaerung: 'zusaetzlicher D-Anteil reagiert auf die Aenderung' },
]

const FORMEL: Record<Reglertyp, string> = {
  P: 'u(t) = Kp·e(t)',
  I: 'u(t) = (Kp/Tn)·∫e(t)dt',
  D: 'u(t) = Kp·Tv·de(t)/dt',
  PI: 'u(t) = Kp·e(t) + (Kp/Tn)·∫e(t)dt',
  PD: 'u(t) = Kp·e(t) + Kp·Tv·de(t)/dt',
  PID: 'u(t) = Kp·e(t) + (Kp/Tn)·∫e(t)dt + Kp·Tv·de(t)/dt',
}

export default function Reglerfeld({
  regler,
  onRegler,
  sollwert,
  onSollwert,
  begrenzung,
  onBegrenzung,
}: Props) {
  const aktuell = TYPEN.find((t) => t.typ === regler.typ)
  const mitTn = zeigtTn(regler.typ)
  const mitTvN = zeigtTvN(regler.typ)

  return (
    <div className="reglerfeld">
      <div className="typwahl" role="group" aria-label="Reglertyp">
        {TYPEN.map(({ typ }) => (
          <button
            key={typ}
            type="button"
            className={regler.typ === typ ? 'aktiv' : ''}
            onClick={() => onRegler({ ...regler, typ })}
          >
            {typ}
          </button>
        ))}
      </div>
      <p className="typ-erklaerung">{aktuell?.erklaerung}</p>

      <p className="formelzeile">{FORMEL[regler.typ]}</p>

      <Schieber
        bezeichnung="Verstaerkung"
        formel="Kp"
        wert={regler.kp}
        min={0.01}
        max={100}
        logarithmisch
        onWert={(kp) => onRegler({ ...regler, kp: Math.max(0, kp) })}
      />
      <Schieber
        bezeichnung="Nachstellzeit"
        formel="Tn"
        einheit="s"
        wert={regler.tn}
        min={0.01}
        max={100}
        logarithmisch
        aus={!mitTn}
        hinweis={!mitTn ? 'nur bei I-, PI- und PID-Regler' : undefined}
        onWert={(tn) => onRegler({ ...regler, tn: Math.max(0.001, tn) })}
      />
      <Schieber
        bezeichnung="Vorhaltzeit"
        formel="Tv"
        einheit="s"
        wert={regler.tv}
        min={0.01}
        max={100}
        logarithmisch
        aus={!mitTvN}
        hinweis={!mitTvN ? 'nur bei D-, PD- und PID-Regler' : undefined}
        onWert={(tv) => onRegler({ ...regler, tv: Math.max(0, tv) })}
      />
      <Schieber
        bezeichnung="Filterfaktor des D-Anteils"
        formel="N"
        wert={regler.n}
        min={2}
        max={100}
        logarithmisch
        aus={!mitTvN}
        hinweis="realer D-Anteil: Tf = Tv/N. Grosses N heisst naeher am idealen D."
        onWert={(n) => onRegler({ ...regler, n: Math.max(1, n) })}
      />

      <Schieber
        bezeichnung="Sollwertsprung"
        formel="w"
        wert={sollwert}
        min={-5}
        max={5}
        schritt={0.1}
        onWert={onSollwert}
      />

      <div className="begrenzung">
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
          </>
        )}
      </div>
    </div>
  )
}
