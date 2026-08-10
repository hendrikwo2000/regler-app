// Parameter des abtastenden Schrittreglers.
//
// Gehoert zum Reglertyp "Schritt" (siehe rechnen/abtastregler.ts). Bei jedem
// anderen Typ steht hier nur der Hinweis, dass die Werte gerade nichts tun -
// weggeblendet werden sie nicht, damit man sie vorbereiten kann.

import Schieber from './Schieber'
import type { Schrittreglervorgabe } from '../rechnen/typen'

interface Props {
  schrittregler: Schrittreglervorgabe
  onSchrittregler: (vorgabe: Schrittreglervorgabe) => void
  /** Ob der Reglertyp "Schritt" gerade gewaehlt ist */
  aktiv: boolean
  /** Setzt Strecke, Sollwert, Begrenzung und alle Schrittwerte auf die ESP32-Lueftersteuerung */
  onLueftersteuerung: () => void
}

export default function Digitalfeld({
  schrittregler,
  onSchrittregler,
  aktiv,
  onLueftersteuerung,
}: Props) {
  const aendere = (teil: Partial<Schrittreglervorgabe>) =>
    onSchrittregler({ ...schrittregler, ...teil })

  // Ein Stellschritt bewegt die Regelgroesse um Schrittweite mal
  // Streckenverstaerkung. Ist das Totband schmaler als ein halber Schritt,
  // findet der Regler keinen Stellwert mehr, der im Band liegt - er pendelt.
  const bandBreite = 2 * schrittregler.totband

  return (
    <div className="digitalfeld">
      {!aktiv && (
        <p className="leise">
          Wirkt erst, wenn oben der Reglertyp <strong>Schritt</strong> gewaehlt ist.
        </p>
      )}

      <Schieber
        bezeichnung="Regeltakt"
        formel="Ts"
        einheit="s"
        wert={schrittregler.takt}
        min={0.001}
        max={5}
        logarithmisch
        aus={!aktiv}
        hinweis="Zwischen zwei Takten bleibt die Stellgroesse unveraendert (Halteglied)."
        onWert={(takt) => aendere({ takt: Math.max(0.001, takt) })}
      />

      <Schieber
        bezeichnung="Totband"
        wert={schrittregler.totband}
        min={0}
        max={5}
        schritt={0.01}
        aus={!aktiv}
        hinweis={`Innerhalb von ±${schrittregler.totband} passiert nichts. Das Band ist damit ${bandBreite.toFixed(2)} breit - ist es schmaler als ein Stellschritt an der Regelgroesse, pendelt der Regler.`}
        onWert={(totband) => aendere({ totband: Math.max(0, totband) })}
      />

      <p className="leise fussnote">
        Drei Geschwindigkeitsstufen: bis zur ersten Schwelle der kleine Schritt, darueber der
        mittlere, ueber der zweiten Schwelle der grosse.
      </p>

      <Schieber
        bezeichnung="Schwelle 1"
        wert={schrittregler.schwelle1}
        min={0}
        max={20}
        schritt={0.1}
        aus={!aktiv}
        onWert={(schwelle1) => aendere({ schwelle1: Math.max(0, schwelle1) })}
      />
      <Schieber
        bezeichnung="Schwelle 2"
        wert={schrittregler.schwelle2}
        min={0}
        max={50}
        schritt={0.1}
        aus={!aktiv}
        onWert={(schwelle2) => aendere({ schwelle2: Math.max(0, schwelle2) })}
      />
      <Schieber
        bezeichnung="Schritt klein"
        wert={schrittregler.schritt1}
        min={0}
        max={50}
        schritt={0.1}
        aus={!aktiv}
        onWert={(schritt1) => aendere({ schritt1: Math.max(0, schritt1) })}
      />
      <Schieber
        bezeichnung="Schritt mittel"
        wert={schrittregler.schritt2}
        min={0}
        max={50}
        schritt={0.1}
        aus={!aktiv}
        onWert={(schritt2) => aendere({ schritt2: Math.max(0, schritt2) })}
      />
      <Schieber
        bezeichnung="Schritt gross"
        wert={schrittregler.schritt3}
        min={0}
        max={50}
        schritt={0.1}
        aus={!aktiv}
        onWert={(schritt3) => aendere({ schritt3: Math.max(0, schritt3) })}
      />
      <Schieber
        bezeichnung="Startwert der Stellgroesse"
        wert={schrittregler.startwert}
        min={0}
        max={255}
        schritt={1}
        aus={!aktiv}
        hinweis="Stellwert bei t = 0. Im ESP32-Code startet der Regler bei voller Aussteuerung und faehrt herunter."
        onWert={(startwert) => aendere({ startwert })}
      />

      <button type="button" className="haupt" onClick={onLueftersteuerung}>
        Werte der ESP32-Lueftersteuerung uebernehmen
      </button>
      <p className="leise fussnote">
        Setzt Reglertyp, Strecke (LM2596 mit RC-Glied), Stellbereich 0…255, Sollwert 5 V und alle
        Werte aus <code>updateVoltReg()</code>. Die Streckenverstaerkung von 0,096 V je Digit ist
        geschaetzt, solange die Kennlinie nicht gemessen ist.
      </p>
    </div>
  )
}
