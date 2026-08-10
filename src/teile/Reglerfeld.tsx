// Reglertyp und Reglerparameter.

import Abschnitt from './Abschnitt'
import Schieber from './Schieber'
import { zeigtTn, zeigtTvN } from '../rechnen/regler'
import type { ReglerParameter, Reglertyp } from '../rechnen/typen'

interface Props {
  regler: ReglerParameter
  onRegler: (regler: ReglerParameter) => void
  sollwert: number
  onSollwert: (wert: number) => void
  /** Klappzustand der Feineinstellung - liegt aussen, damit er das Neuladen ueberlebt. */
  feineinstellungOffen: boolean
  onFeineinstellung: () => void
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
  {
    typ: 'Schritt',
    erklaerung:
      'abtastender Schrittregler mit Totband: kein P-, I- oder D-Anteil, sondern eine feste ' +
      'Stellgeschwindigkeit je Takt. So arbeiten viele einfache Mikrocontroller-Regelungen. ' +
      'Takt, Totband und Schrittweiten stehen unter "Digitaler Regler".',
  },
]

const FORMEL: Record<Reglertyp, string> = {
  P: 'u(t) = Kp·e(t)',
  I: 'u(t) = (Kp/Tn)·∫e(t)dt',
  D: 'u(t) = Kp·Tv·de(t)/dt',
  PI: 'u(t) = Kp·e(t) + (Kp/Tn)·∫e(t)dt',
  PD: 'u(t) = Kp·e(t) + Kp·Tv·de(t)/dt',
  PID: 'u(t) = Kp·e(t) + (Kp/Tn)·∫e(t)dt + Kp·Tv·de(t)/dt',
  Schritt: 'u(k+1) = u(k) + Schritt · sign(e),  solange |e| > Totband',
}

export default function Reglerfeld({
  regler,
  onRegler,
  sollwert,
  onSollwert,
  feineinstellungOffen,
  onFeineinstellung,
}: Props) {
  const aktuell = TYPEN.find((t) => t.typ === regler.typ)
  const mitTn = zeigtTn(regler.typ)
  const mitTvN = zeigtTvN(regler.typ)
  const mitSchritt = regler.typ === 'Schritt'

  return (
    <div className="reglerfeld">
      <div className="typwahl" role="group" aria-label="Reglertyp">
        {TYPEN.map(({ typ }) => (
          <button
            key={typ}
            type="button"
            className={[
              regler.typ === typ ? 'aktiv' : '',
              typ === 'Schritt' ? 'typ-schritt' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-pressed={regler.typ === typ}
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
        aus={mitSchritt}
        hinweis={mitSchritt ? 'ohne Wirkung: der Schrittregler hat keinen P-Anteil' : undefined}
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
        bezeichnung="Sollwertsprung"
        formel="w"
        wert={sollwert}
        min={-5}
        max={5}
        schritt={0.1}
        onWert={onSollwert}
      />

      {/* Tv und N braucht nur, wer mit dem D-Anteil arbeitet. Der Abschnitt
          geht von selbst auf, sobald ein Reglertyp mit D-Anteil gewaehlt wird -
          sonst waeren die Felder unauffindbar. */}
      <Abschnitt
        titel="Feineinstellung des D-Anteils"
        stand={mitTvN ? undefined : 'ohne Wirkung bei diesem Reglertyp'}
        offen={feineinstellungOffen}
        onSchalten={onFeineinstellung}
      >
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
      </Abschnitt>
    </div>
  )
}
