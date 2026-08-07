// Reglertyp und Reglerparameter.

import Schieber from './Schieber'
import type { ReglerParameter, Reglertyp } from '../rechnen/typen'

interface Props {
  regler: ReglerParameter
  onRegler: (regler: ReglerParameter) => void
  sollwert: number
  onSollwert: (wert: number) => void
}

const TYPEN: { typ: Reglertyp; erklaerung: string }[] = [
  { typ: 'P', erklaerung: 'nur Verstaerkung, bleibende Regelabweichung' },
  { typ: 'PI', erklaerung: 'I-Anteil raeumt die bleibende Regelabweichung weg' },
  { typ: 'PID', erklaerung: 'zusaetzlicher D-Anteil reagiert auf die Aenderung' },
]

export default function Reglerfeld({ regler, onRegler, sollwert, onSollwert }: Props) {
  const aktuell = TYPEN.find((t) => t.typ === regler.typ)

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

      <p className="formelzeile">u(t) = Kp·e(t) + (Kp/Tn)·∫e(t)dt + Kp·Tv·de(t)/dt</p>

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
        aus={regler.typ === 'P'}
        hinweis={regler.typ === 'P' ? 'beim P-Regler abgeschaltet' : undefined}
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
        aus={regler.typ !== 'PID'}
        hinweis={regler.typ !== 'PID' ? 'nur beim PID-Regler' : undefined}
        onWert={(tv) => onRegler({ ...regler, tv: Math.max(0, tv) })}
      />
      <Schieber
        bezeichnung="Filterfaktor des D-Anteils"
        formel="N"
        wert={regler.n}
        min={2}
        max={100}
        logarithmisch
        aus={regler.typ !== 'PID'}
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
    </div>
  )
}
