// Automatische Einstellregeln.

import { useEffect, useState } from 'react'
import { METHODEN, berechneVorschlag } from '../rechnen/einstellregeln'
import type { Methode, Wendetangente } from '../rechnen/einstellregeln'
import type { ReglerParameter, Streckenblock } from '../rechnen/typen'
import { knapp } from './formate'

interface Props {
  strecke: Streckenblock[]
  regler: ReglerParameter
  onRegler: (regler: ReglerParameter) => void
  onTangente: (tangente: Wendetangente | null) => void
}

export default function Vorschlagsfeld({ strecke, regler, onRegler, onTangente }: Props) {
  const [methode, setMethode] = useState<Methode>('zn-schwing')
  const [meldung, setMeldung] = useState<string | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)

  // Meldung und Fehler gelten immer nur fuer die Strecke, an der gerechnet
  // wurde. Blieben sie stehen, behauptete die Oberflaeche nach einem Umbau
  // Falsches - etwa "diese Strecke hat keine Verzugszeit", obwohl inzwischen
  // eine Totzeit angehaengt ist.
  useEffect(() => {
    setMeldung(null)
    setFehler(null)
  }, [strecke])

  const rechne = () => {
    setLaeuft(true)
    setMeldung(null)
    setFehler(null)
    // Der naechste Bildaufbau zeigt erst den Wartezustand, dann wird gerechnet.
    setTimeout(() => {
      const ergebnis = berechneVorschlag(strecke, regler.typ, methode, regler.n)
      if (!ergebnis.erfolg) {
        setFehler(ergebnis.grund)
        onTangente(null)
      } else {
        // Werte, die der gewaehlte Typ nicht braucht, kommen als 0 zurueck.
        // Die alten stehen lassen: sonst haette ein spaeteres Umschalten auf
        // PI ein Tn von 0 - und damit still gar keinen I-Anteil.
        const neu = ergebnis.vorschlag.regler
        onRegler({
          ...neu,
          tn: neu.tn > 0 ? neu.tn : regler.tn,
          tv: neu.tv > 0 ? neu.tv : regler.tv,
        })
        onTangente(ergebnis.vorschlag.wendetangente ?? null)
        const name = METHODEN.find((m) => m.schluessel === methode)?.name ?? methode
        const r = neu
        setMeldung(
          `Berechnet aus ${name}. ${ergebnis.vorschlag.herkunft} ` +
            `Ergibt Kp = ${knapp(r.kp)}` +
            (r.typ !== 'P' ? `, Tn = ${knapp(r.tn)} s` : '') +
            (r.typ === 'PID' ? `, Tv = ${knapp(r.tv)} s` : '') +
            '.',
        )
      }
      setLaeuft(false)
    }, 20)
  }

  const verfahren = METHODEN.find((m) => m.schluessel === methode)?.verfahren

  return (
    <div className="vorschlag">
      <label className="feldzeile">
        Verfahren
        <select value={methode} onChange={(e) => setMethode(e.target.value as Methode)}>
          {METHODEN.map((m) => (
            <option key={m.schluessel} value={m.schluessel}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <p className="leise">
        {verfahren === 'schwingversuch'
          ? 'Kp wird am geschlossenen Kreis so lange erhoeht, bis eine Dauerschwingung steht. Daraus Kkrit und Tkrit.'
          : 'Die Strecke wird ohne Regler gesprungen, an den Wendepunkt eine Tangente gelegt. Daraus Tu, Tg und Ks.'}
      </p>
      <button type="button" className="haupt" onClick={rechne} disabled={laeuft}>
        {laeuft ? 'rechnet …' : `Werte fuer ${regler.typ}-Regler berechnen und uebernehmen`}
      </button>
      {meldung && <p className="meldung">{meldung}</p>}
      {fehler && <p className="warnung">{fehler}</p>}
    </div>
  )
}
