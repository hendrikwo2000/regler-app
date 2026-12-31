// Der Regelkreis als fester Plan in einer Zeile, wie in den Lehrbildern:
// "Einfach", nach DIN IEC 60050-351 und als Steuerung ohne Rueckfuehrung.
// Die Darstellung aendert nur das Bild - gerechnet wird in App.tsx.

import type { ReactNode } from 'react'
import type { Praxis } from '../rechnen/groessen'

export type Darstellung = 'einfach' | 'norm' | 'steuer'

interface Props {
  darstellung: Darstellung
  auswahl: string
  setAuswahl: (a: string) => void
  /** true, wenn gerade ein Block der Strecke ausgewaehlt ist */
  streckeGewaehlt: boolean
  streckeWaehlen: () => void
  sollwert: string
  regler: string
  strecke: string
  stoerung: string
  /** Praxisbeispiel mit eigenen Blocknamen, sonst null */
  praxis: Praxis | null
}

const Y = 130

export default function Regelkreisplan(p: Props) {
  const d = p.darstellung
  const hoehe = d === 'norm' ? 268 : d === 'einfach' ? 240 : 200

  const linie = (pfad: string, pfeil = true) => <path className="l" d={pfad} markerEnd={pfeil ? 'url(#kreispfeil)' : undefined} />
  const text = (x: number, y: number, t: string, klasse = '', anker: 'start' | 'middle' | 'end' = 'middle') => <text x={x} y={y} className={klasse} textAnchor={anker}>{t}</text>
  const punkt = (x: number) => <circle className="punkt" cx={x} cy={Y} r={4} />
  const rahmen = (x: number, y: number, b: number, h: number, name: string, strich: string) => (
    <>
      <rect className="rahmen" x={x} y={y} width={b} height={h} strokeDasharray={strich} />
      {text(x + b - 6, y + 14, name, 'klein', 'end')}
    </>
  )
  const summe = (x: number) => (
    <>
      <circle className="summe" cx={x} cy={Y} r={11} />
      {text(x - 16, Y + 28, '–')}
    </>
  )
  const klickbar = (gewaehlt: boolean, klick: () => void, name: string, inhalt: ReactNode, klasse = '') => (
    <g
      className={'kb' + (klasse ? ' ' + klasse : '')} role="button" tabIndex={0} aria-pressed={gewaehlt} aria-label={name} onClick={klick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); klick() } }}
    >{inhalt}</g>
  )
  const block = (id: string, x: number, b: number, titel: string, zusatz: string, y = Y - 27) => {
    const istStrecke = id === 'strecke'
    return klickbar(
      istStrecke ? p.streckeGewaehlt : p.auswahl === id,
      istStrecke ? p.streckeWaehlen : () => p.setAuswahl(id),
      `${titel} ${zusatz}`.trim(),
      <>
        <rect x={x} y={y} width={b} height={54} />
        {text(x + b / 2, y + (zusatz ? 23 : 32), titel)}
        {zusatz && text(x + b / 2, y + 42, zusatz, 'klein')}
      </>,
    )
  }
  /** Die Eingangsgroesse links: ein Klick zeigt Sollwert und Zeiten */
  const eingang = (x: number, name: string) => klickbar(p.auswahl === 'gen', () => p.setAuswahl('gen'), `${name} ${p.sollwert}`,
    <>
      <rect x={4} y={Y - 46} width={x} height={76} />
      {text(4 + x / 2, Y - 26, name)}
      {text(4 + x / 2, Y + 20, p.sollwert, 'klein')}
    </>, 'eingang')

  /** Stoergroesse: Pfeil und Wert sind zusammen anklickbar */
  const stoer = (x: number, oben: number) => klickbar(p.auswahl === 'stoer', () => p.setAuswahl('stoer'), `Störgröße z ${p.stoerung}`,
    <>
      <rect x={x - 10} y={oben - 16} width={150} height={44} />
      {linie(`M${x} ${oben}V${Y - 28}`)}
      {text(x + 12, oben, 'z', 'k', 'start')}
      {text(x + 12, oben + 20, p.praxis ? `${p.praxis.stoerung}: ${p.stoerung}` : p.stoerung, 'klein', 'start')}
    </>, 'eingang')

  const n = p.praxis
  const groessenname = n ? n.name.split(' (')[0] : ''

  return (
    <div className="kreisplan">
      <svg viewBox={`0 0 990 ${hoehe}`} role="group" aria-label="Wirkungsplan des Regelkreises">
        <defs>
          <marker id="kreispfeil" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path className="spitze" d="M0 0L10 5L0 10z" /></marker>
        </defs>

        {d === 'einfach' && (
          <>
            {eingang(130, 'Führungsgröße w')}
            {linie(`M134 ${Y}H169`)}{summe(180)}{linie(`M191 ${Y}H319`)}{linie(`M490 ${Y}H609`)}{linie(`M790 ${Y}H980`)}
            {block('regler', 320, 170, 'Regler', p.regler)}
            {block('strecke', 610, 180, 'Regelstrecke', p.strecke)}
            {stoer(700, 40)}
            {punkt(870)}{linie(`M870 ${Y}V215H180V${Y + 12}`)}
            {text(255, Y - 24, 'Regeldifferenz')}{text(255, Y + 22, 'e', 'k')}
            {text(550, Y - 24, 'Stellgröße')}{text(550, Y + 22, 'y', 'k')}
            {text(930, Y - 24, 'Regelgröße')}{text(930, Y + 22, 'x', 'k')}{text(930, Y + 42, groessenname, 'klein')}
            {text(525, 208, 'Rückführung')}
          </>
        )}

        {d === 'norm' && (
          <>
            {rahmen(160, 62, 205, 126, 'Regler', '10 4 2 4')}
            {rahmen(150, 40, 385, 158, 'Regeleinrichtung', '8 5')}
            {rahmen(415, 72, 280, 106, 'Stelleinrichtung', '10 4 2 4')}
            {linie(`M8 ${Y}H39`)}{block('gen', 40, 95, 'w-Bildner', p.sollwert)}{linie(`M135 ${Y}H178`)}{summe(189)}{linie(`M200 ${Y}H224`)}
            {block('regler', 225, 125, 'Regelglied', p.regler)}{linie(`M350 ${Y}H424`)}
            {block('steller', 425, 100, 'Steller', n?.steller ?? '')}{linie(`M525 ${Y}H574`)}
            {block('stell', 575, 110, 'Stellglied', n?.stellglied ?? '')}{linie(`M685 ${Y}H714`)}
            {block('strecke', 715, 150, 'Regelstrecke', p.strecke)}{linie(`M865 ${Y}H982`)}
            {stoer(790, 24)}{punkt(905)}{linie(`M905 ${Y}V236H566`)}
            {block('mess', 445, 120, 'Messglied', n?.messglied ?? '', 209)}{linie(`M445 236H189V${Y + 12}`)}
            {text(20, Y - 8, 'c', 'k')}{text(150, Y - 8, 'w', 'k')}{text(212, Y - 8, 'e', 'k')}{text(392, Y - 8, 'm', 'k')}
            {text(550, Y - 8, 'y', 'k')}{text(940, Y - 8, 'x', 'k')}{text(205, 228, 'r', 'k')}{text(940, Y + 20, groessenname, 'klein')}
          </>
        )}

        {d === 'steuer' && (
          <>
            {rahmen(150, 50, 420, 126, 'Steuereinrichtung', '8 5')}
            {rahmen(355, 72, 365, 100, 'Stelleinrichtung', '10 4 2 4')}
            {eingang(105, 'Zielgröße c')}
            {linie(`M109 ${Y}H189`)}
            {block('steuerglied', 190, 150, 'Steuerglied', 'y = w / KS')}{linie(`M340 ${Y}H399`)}
            {block('steller', 400, 110, 'Steller', n?.steller ?? '')}{linie(`M510 ${Y}H589`)}
            {block('stell', 590, 115, 'Stellglied', n?.stellglied ?? '')}{linie(`M705 ${Y}H744`)}
            {block('strecke', 745, 150, 'Steuerstrecke', p.strecke)}{linie(`M895 ${Y}H982`)}
            {stoer(820, 24)}
            {text(370, Y - 8, 'm', 'k')}{text(550, Y - 8, 'y', 'k')}{text(940, Y - 8, 'x', 'k')}{text(940, Y + 20, groessenname, 'klein')}
          </>
        )}
      </svg>
    </div>
  )
}
