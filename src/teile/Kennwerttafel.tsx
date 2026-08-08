// Kennwerte der Sprungantwort unter dem Diagramm.

import type { Kennwerte } from '../rechnen/kennwerte'
import { knapp, zahl } from './formate'

interface Props {
  kennwerte: Kennwerte
  sollwert: number
  toleranz: number
  onToleranz: (toleranz: number) => void
  instabil: boolean
  begrenzungAktiv: boolean
}

export default function Kennwerttafel({
  kennwerte,
  sollwert,
  toleranz,
  onToleranz,
  instabil,
  begrenzungAktiv,
}: Props) {
  if (instabil) {
    return (
      <div className="kennwerte kennwerte-instabil">
        Der Regelkreis ist instabil - es gibt keine Kennwerte. Verstaerkung Kp verkleinern oder
        Nachstellzeit Tn vergroessern.
      </div>
    )
  }

  const eintraege: { name: string; wert: string; titel?: string }[] = [
    {
      name: 'Ueberschwingweite ü',
      wert: kennwerte.ueberschwingen === null ? '–' : `${knapp(kennwerte.ueberschwingen)} %`,
      titel: 'ü = (y_max − y_∞) / y_∞ · 100 %',
    },
    {
      name: 'Anregelzeit',
      wert: kennwerte.anregelzeit === null ? '–' : `${knapp(kennwerte.anregelzeit)} s`,
      titel: 'erstes Erreichen des Toleranzbands',
    },
    {
      name: 'Ausregelzeit',
      wert: kennwerte.ausregelzeit === null ? 'nicht erreicht' : `${knapp(kennwerte.ausregelzeit)} s`,
      titel: 'ab hier bleibt die Kurve im Toleranzband',
    },
    {
      name: 'Anstiegszeit',
      wert: kennwerte.anstiegszeit === null ? '–' : `${knapp(kennwerte.anstiegszeit)} s`,
      titel: 'von 10 % bis 90 % des Hubs - nicht zu verwechseln mit der Anregelzeit (Toleranzband)',
    },
    {
      // Feste Nachkommastellen statt Exponentialschreibweise: beim PI-Regler
      // bleibt numerisch ein Rest von 1e-5 stehen, und "5e-5" liest sich wie
      // ein Messwert, obwohl da fachlich schlicht null steht.
      name: 'bleibende Regelabweichung',
      wert: zahl(kennwerte.bleibendeRegelabweichung, 3),
      titel: 'w − y(t → ∞)',
    },
    { name: 'Beharrungswert y(∞)', wert: zahl(kennwerte.yEnd, 3) },
    {
      name: 'ITAE',
      wert: kennwerte.itae === null ? '–' : knapp(kennwerte.itae),
      titel: 'Integral von t · |e(t)| dt - je kleiner, desto schneller und ruhiger die Regelung insgesamt',
    },
    {
      name: 'Maximale Stellgroesse |u|max',
      wert: kennwerte.uMax === null ? '–' : knapp(kennwerte.uMax),
      titel: 'groesster Betrag von u(t) ueber den gesamten Verlauf',
    },
    { name: 'Sollwert w', wert: zahl(sollwert, 3) },
  ]

  if (begrenzungAktiv) {
    eintraege.push({
      name: 'Zeit in Saettigung',
      wert: `${knapp(kennwerte.saettigungsAnteil * 100)} %`,
      titel: 'Anteil der Simulationsdauer, in dem die Stellgroessenbegrenzung gegriffen hat',
    })
  }

  return (
    <div className="kennwerte">
      <div className="kennwerte-kopf">
        <h2>Kennwerte</h2>
        <label>
          Toleranzband
          <select value={toleranz} onChange={(e) => onToleranz(Number(e.target.value))}>
            <option value={0.01}>±1 %</option>
            <option value={0.02}>±2 %</option>
            <option value={0.05}>±5 %</option>
          </select>
          <span className="leise">des Beharrungswerts</span>
        </label>
      </div>
      <dl>
        {eintraege.map((e) => (
          <div key={e.name} title={e.titel}>
            <dt>{e.name}</dt>
            <dd>{e.wert}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
