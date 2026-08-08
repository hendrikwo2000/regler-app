// Stoergroessensprung: wirkt additiv auf den Streckeneingang.

import Schieber from './Schieber'
import type { Stoergroesse } from '../rechnen/typen'

interface Props {
  stoerung: Stoergroesse
  onStoerung: (stoerung: Stoergroesse) => void
}

export default function Stoerungsfeld({ stoerung, onStoerung }: Props) {
  return (
    <div className="stoerung">
      <Schieber
        bezeichnung="Stoergroessensprung"
        formel="Δz"
        wert={stoerung.dz}
        min={-5}
        max={5}
        schritt={0.1}
        hinweis="0 = deaktiviert. Wirkt additiv auf den Streckeneingang: u(t) + z(t)."
        onWert={(dz) => onStoerung({ ...stoerung, dz })}
      />
      <Schieber
        bezeichnung="Zeitpunkt des Stoersprungs"
        formel="tz"
        einheit="s"
        wert={stoerung.tz}
        min={0}
        max={100}
        aus={stoerung.dz === 0}
        hinweis={stoerung.dz === 0 ? 'nur bei aktivem Stoersprung' : undefined}
        onWert={(tz) => onStoerung({ ...stoerung, tz: Math.max(0, tz) })}
      />
    </div>
  )
}
