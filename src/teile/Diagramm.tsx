// Eigener SVG-Plot.
//
// Bewusst ohne Diagrammbibliothek: Toleranzband, Wendetangente und die
// Kennwert-Marken muessen frei einzeichenbar sein, und der SVG-Export soll
// genau das enthalten, was am Bildschirm steht. Alle Farben stehen als
// Attribut am Element (nicht in einer CSS-Klasse), sonst kaeme die
// exportierte Datei ungestylt heraus.

import { useState } from 'react'
import type { Kennwerte } from '../rechnen/kennwerte'
import type { Wendetangente } from '../rechnen/einstellregeln'
import type { Begrenzung, Simulationsergebnis, Stoergroesse } from '../rechnen/typen'
import { knapp } from './formate'
import { snapshotBezeichnung } from './snapshot'
import type { Snapshot } from './snapshot'

export interface Anzeigeschalter {
  stellgroesse: boolean
  regelabweichung: boolean
  offeneAntwort: boolean
  toleranzband: boolean
  marken: boolean
}

interface Farben {
  grund: string
  gitter: string
  achse: string
  text: string
  y: string
  w: string
  u: string
  e: string
  offen: string
  band: string
  tangente: string
  saettigung: string
  stoerung: string
  snapshots: string[]
}

const HELL: Farben = {
  grund: '#ffffff',
  gitter: '#e5e9f0',
  achse: '#475569',
  text: '#1f2937',
  y: '#0b5fa5',
  w: '#64748b',
  u: '#c2410c',
  e: '#047857',
  offen: '#94a3b8',
  band: '#0b5fa5',
  tangente: '#be123c',
  saettigung: '#dc2626',
  stoerung: '#7c3aed',
  snapshots: ['#d97706', '#0d9488', '#db2777', '#65a30d'],
}

const DUNKEL: Farben = {
  grund: '#111827',
  gitter: '#2b3646',
  achse: '#94a3b8',
  text: '#e5e7eb',
  y: '#60a5fa',
  w: '#94a3b8',
  u: '#fb923c',
  e: '#34d399',
  offen: '#64748b',
  band: '#60a5fa',
  tangente: '#fb7185',
  saettigung: '#f87171',
  stoerung: '#a78bfa',
  snapshots: ['#fbbf24', '#2dd4bf', '#f472b6', '#a3e635'],
}

export const BREITE = 940
export const HOEHE = 500
const RAND = { links: 66, rechts: 66, oben: 22, unten: 46 }

/** Achsenteilung in Schritten aus 1, 2 oder 5 mal Zehnerpotenz. */
function teilung(min: number, max: number, ziel = 6): number[] {
  const spanne = max - min
  if (!(spanne > 0)) return [min]
  const roh = spanne / ziel
  const groesse = Math.pow(10, Math.floor(Math.log10(roh)))
  const rest = roh / groesse
  const schritt = (rest > 5 ? 10 : rest > 2 ? 5 : rest > 1 ? 2 : 1) * groesse
  const werte: number[] = []
  for (let v = Math.ceil(min / schritt) * schritt; v <= max + 1e-9; v += schritt) {
    werte.push(Math.abs(v) < schritt * 1e-9 ? 0 : v)
  }
  return werte
}

function pfad(
  t: Float64Array,
  werte: Float64Array,
  xAbb: (v: number) => number,
  yAbb: (v: number) => number,
  bisZeit: number,
): string {
  let d = ''
  for (let i = 0; i < t.length; i++) {
    if (t[i] > bisZeit) break
    d += (i === 0 ? 'M' : 'L') + xAbb(t[i]).toFixed(2) + ' ' + yAbb(werte[i]).toFixed(2)
  }
  return d
}

/**
 * Wie pfad(), aber nur an Punkten, an denen gehoertDazu(i) zutrifft - mit
 * einem neuen Linienzug (M statt L) nach jeder Luecke. Dient dazu, die
 * Stellgroesse in Saettigungsphasen farblich abzusetzen, ohne einen
 * geschlossenen Diagrammbibliotheks-Umweg zu brauchen.
 */
function pfadSegmente(
  t: Float64Array,
  werte: Float64Array,
  xAbb: (v: number) => number,
  yAbb: (v: number) => number,
  bisZeit: number,
  gehoertDazu: (index: number) => boolean,
): string {
  let d = ''
  let inSegment = false
  for (let i = 0; i < t.length; i++) {
    if (t[i] > bisZeit) break
    if (!gehoertDazu(i)) {
      inSegment = false
      continue
    }
    d += (!inSegment ? 'M' : 'L') + xAbb(t[i]).toFixed(2) + ' ' + yAbb(werte[i]).toFixed(2)
    inSegment = true
  }
  return d
}

interface Props {
  ergebnis: Simulationsergebnis
  kennwerte: Kennwerte
  offen: Simulationsergebnis | null
  tangente: Wendetangente | null
  schalter: Anzeigeschalter
  dunkel: boolean
  begrenzung?: Begrenzung
  stoerung?: Stoergroesse
  snapshots?: Snapshot[]
  /** true = Fassung fuer den Export: helle Farben, kein Fadenkreuz */
  fuerExport?: boolean
  svgRef?: React.Ref<SVGSVGElement>
}

export default function Diagramm({
  ergebnis,
  kennwerte,
  offen,
  tangente,
  schalter,
  dunkel,
  begrenzung,
  stoerung,
  snapshots = [],
  fuerExport = false,
  svgRef,
}: Props) {
  const [zeiger, setZeiger] = useState<number | null>(null)
  const f = fuerExport || !dunkel ? HELL : DUNKEL

  const zeigeOffen = schalter.offeneAntwort && offen !== null
  const tEnde = Math.max(
    ergebnis.t[ergebnis.t.length - 1] || 1,
    zeigeOffen ? offen!.t[offen!.t.length - 1] : 0,
    ...snapshots.map((s) => s.t[s.t.length - 1] || 0),
  )

  // Wertebereich der linken Achse
  let unten = Math.min(0, ergebnis.sollwert)
  let oben = Math.max(0, ergebnis.sollwert)
  const beruecksichtige = (werte: Float64Array, zeiten: Float64Array) => {
    for (let i = 0; i < werte.length; i++) {
      if (zeiten[i] > tEnde) break
      if (werte[i] < unten) unten = werte[i]
      if (werte[i] > oben) oben = werte[i]
    }
  }
  beruecksichtige(ergebnis.y, ergebnis.t)
  if (schalter.regelabweichung) beruecksichtige(ergebnis.e, ergebnis.t)
  if (zeigeOffen) beruecksichtige(offen!.y, offen!.t)
  for (const snap of snapshots) beruecksichtige(snap.y, snap.t)
  const luft = (oben - unten) * 0.08 || 0.1
  unten -= luft
  oben += luft

  // Rechte Achse fuer die Stellgroesse
  let uUnten = 0
  let uOben = 0
  if (schalter.stellgroesse) {
    for (let i = 0; i < ergebnis.u.length; i++) {
      if (ergebnis.u[i] < uUnten) uUnten = ergebnis.u[i]
      if (ergebnis.u[i] > uOben) uOben = ergebnis.u[i]
    }
    const uLuft = (uOben - uUnten) * 0.08 || 0.1
    uUnten -= uLuft
    uOben += uLuft
  }

  const flaeche = {
    x: RAND.links,
    y: RAND.oben,
    breite: BREITE - RAND.links - RAND.rechts,
    hoehe: HOEHE - RAND.oben - RAND.unten,
  }
  const xAbb = (t: number) => flaeche.x + (t / tEnde) * flaeche.breite
  const yAbb = (v: number) => flaeche.y + flaeche.hoehe - ((v - unten) / (oben - unten)) * flaeche.hoehe
  const uAbb = (v: number) =>
    flaeche.y + flaeche.hoehe - ((v - uUnten) / (uOben - uUnten || 1)) * flaeche.hoehe

  const xTicks = teilung(0, tEnde, 8)
  const yTicks = teilung(unten, oben, 6)
  const uTicks = schalter.stellgroesse ? teilung(uUnten, uOben, 6) : []

  const bandOben = kennwerte.yEnd + kennwerte.bandbreite
  const bandUnten = kennwerte.yEnd - kennwerte.bandbreite

  const zeigerIndex = (() => {
    if (zeiger === null) return null
    let besterIndex = 0
    let besterAbstand = Infinity
    for (let i = 0; i < ergebnis.t.length; i++) {
      const abstand = Math.abs(ergebnis.t[i] - zeiger)
      if (abstand < besterAbstand) {
        besterAbstand = abstand
        besterIndex = i
      }
    }
    return besterIndex
  })()

  const beiBewegung = (ereignis: React.MouseEvent<SVGSVGElement>) => {
    if (fuerExport) return
    const kasten = ereignis.currentTarget.getBoundingClientRect()
    const x = ((ereignis.clientX - kasten.left) / kasten.width) * BREITE
    if (x < flaeche.x || x > flaeche.x + flaeche.breite) {
      setZeiger(null)
      return
    }
    setZeiger(((x - flaeche.x) / flaeche.breite) * tEnde)
  }

  // Saettigungspunkte exakt erkennbar: begrenzeStellgroesse() in kreis.ts
  // liefert entweder den unveraenderten Wert oder exakt u_min/u_max zurueck,
  // ein Vergleich auf Gleichheit ist hier also praezise, keine Naeherung.
  const zeigeSaettigung = schalter.stellgroesse && !!begrenzung?.aktiv
  const istGesaettigt = (i: number): boolean =>
    !!begrenzung && (ergebnis.u[i] === begrenzung.uMin || ergebnis.u[i] === begrenzung.uMax)

  const legende: { farbe: string; text: string; gestrichelt?: boolean }[] = [
    { farbe: f.y, text: 'y(t) Regelgroesse' },
    { farbe: f.w, text: 'w Sollwert', gestrichelt: true },
  ]
  if (schalter.stellgroesse) legende.push({ farbe: f.u, text: 'u(t) Stellgroesse' })
  // Nur auffuehren, wenn die Begrenzung auch wirklich einmal gegriffen hat -
  // sonst stand da ein Farbstrich zu einer Kurve, die es gar nicht gibt.
  if (zeigeSaettigung && ergebnis.saettigungsAnteil > 0)
    legende.push({ farbe: f.saettigung, text: 'u(t) in Saettigung' })
  if (schalter.regelabweichung) legende.push({ farbe: f.e, text: 'e(t) Regelabweichung' })
  if (zeigeOffen) legende.push({ farbe: f.offen, text: 'Strecke ohne Regler' })
  if (tangente && schalter.offeneAntwort)
    legende.push({ farbe: f.tangente, text: 'Wendetangente', gestrichelt: true })
  snapshots.forEach((snap, i) =>
    legende.push({ farbe: f.snapshots[i % f.snapshots.length], text: snapshotBezeichnung(i, snap.regler), gestrichelt: true }),
  )

  // Breite des Legendenkastens aus der laengsten Beschriftung geschaetzt.
  // Eine echte Textmessung gaebe es nur ueber das DOM - die Zeichnung soll
  // aber auch fuer den Export ohne Bildschirm richtig herauskommen.
  // 5,4 px je Zeichen ist an den tatsaechlichen Textbreiten gemessen (11 px
  // system-ui liegt zwischen 4,9 und 5,25) und laesst etwas Luft; 42 px sind
  // Rand, Farbstrich und Abstand zum Text.
  const legendeBreite = Math.min(
    flaeche.breite - 8,
    42 + Math.max(...legende.map((e) => e.text.length)) * 5.4,
  )

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${BREITE} ${HOEHE}`}
      width={BREITE}
      height={HOEHE}
      xmlns="http://www.w3.org/2000/svg"
      className="diagramm"
      role="img"
      aria-label="Sprungantwort des Regelkreises"
      onMouseMove={beiBewegung}
      onMouseLeave={() => setZeiger(null)}
    >
      <rect x={0} y={0} width={BREITE} height={HOEHE} fill={f.grund} />

      {/* Gitter */}
      {xTicks.map((v) => (
        <line
          key={`gx${v}`}
          x1={xAbb(v)}
          y1={flaeche.y}
          x2={xAbb(v)}
          y2={flaeche.y + flaeche.hoehe}
          stroke={f.gitter}
          strokeWidth={1}
        />
      ))}
      {yTicks.map((v) => (
        <line
          key={`gy${v}`}
          x1={flaeche.x}
          y1={yAbb(v)}
          x2={flaeche.x + flaeche.breite}
          y2={yAbb(v)}
          stroke={f.gitter}
          strokeWidth={1}
        />
      ))}

      {/* Toleranzband */}
      {schalter.toleranzband && Number.isFinite(kennwerte.bandbreite) && (
        <>
          <rect
            x={flaeche.x}
            y={yAbb(bandOben)}
            width={flaeche.breite}
            height={Math.max(0, yAbb(bandUnten) - yAbb(bandOben))}
            fill={f.band}
            fillOpacity={0.09}
          />
          <text
            x={flaeche.x + flaeche.breite - 6}
            y={yAbb(bandOben) - 4}
            textAnchor="end"
            fontSize={11}
            fill={f.achse}
            fontFamily="system-ui, sans-serif"
          >
            {`Toleranzband ±${(kennwerte.toleranz * 100).toLocaleString('de-DE')} %`}
          </text>
        </>
      )}

      {/* Sollwert */}
      <line
        x1={flaeche.x}
        y1={yAbb(ergebnis.sollwert)}
        x2={flaeche.x + flaeche.breite}
        y2={yAbb(ergebnis.sollwert)}
        stroke={f.w}
        strokeWidth={1.5}
        strokeDasharray="6 4"
      />

      {/* Strecke ohne Regler */}
      {zeigeOffen && (
        <path
          d={pfad(offen!.t, offen!.y, xAbb, yAbb, tEnde)}
          fill="none"
          stroke={f.offen}
          strokeWidth={1.5}
        />
      )}

      {/* Wendetangente */}
      {tangente && schalter.offeneAntwort && (
        <g>
          <line
            x1={xAbb(Math.max(0, tangente.tu))}
            y1={yAbb(0)}
            x2={xAbb(Math.min(tEnde, tangente.tu + tangente.tg))}
            y2={yAbb(Math.min(tangente.yEnd, tangente.steigung * Math.min(tEnde - tangente.tu, tangente.tg)))}
            stroke={f.tangente}
            strokeWidth={1.5}
            strokeDasharray="5 4"
          />
          <line
            x1={xAbb(tangente.tu)}
            y1={flaeche.y + flaeche.hoehe}
            x2={xAbb(tangente.tu)}
            y2={yAbb(0)}
            stroke={f.tangente}
            strokeWidth={1}
            strokeDasharray="2 3"
          />
          <line
            x1={xAbb(tangente.tu + tangente.tg)}
            y1={flaeche.y + flaeche.hoehe}
            x2={xAbb(tangente.tu + tangente.tg)}
            y2={yAbb(tangente.yEnd)}
            stroke={f.tangente}
            strokeWidth={1}
            strokeDasharray="2 3"
          />
          <text
            x={xAbb(tangente.tu)}
            y={flaeche.y + flaeche.hoehe + 28}
            textAnchor="middle"
            fontSize={11}
            fill={f.tangente}
            fontFamily="system-ui, sans-serif"
          >
            Tu
          </text>
          <text
            x={xAbb(tangente.tu + tangente.tg)}
            y={flaeche.y + flaeche.hoehe + 28}
            textAnchor="middle"
            fontSize={11}
            fill={f.tangente}
            fontFamily="system-ui, sans-serif"
          >
            Tu+Tg
          </text>
        </g>
      )}

      {/* Regelabweichung */}
      {schalter.regelabweichung && (
        <path
          d={pfad(ergebnis.t, ergebnis.e, xAbb, yAbb, tEnde)}
          fill="none"
          stroke={f.e}
          strokeWidth={1.6}
        />
      )}

      {/* Stellgroesse auf der rechten Achse */}
      {schalter.stellgroesse && (
        <path
          d={
            zeigeSaettigung
              ? pfadSegmente(ergebnis.t, ergebnis.u, xAbb, uAbb, tEnde, (i) => !istGesaettigt(i))
              : pfad(ergebnis.t, ergebnis.u, xAbb, uAbb, tEnde)
          }
          fill="none"
          stroke={f.u}
          strokeWidth={1.6}
          strokeOpacity={0.9}
        />
      )}
      {zeigeSaettigung && (
        <path
          d={pfadSegmente(ergebnis.t, ergebnis.u, xAbb, uAbb, tEnde, istGesaettigt)}
          fill="none"
          stroke={f.saettigung}
          strokeWidth={2.2}
        />
      )}

      {/* Snapshots: eingefrorene Kurven frueherer Einstellungen zum Vergleich */}
      {snapshots.map((snap, i) => (
        <path
          key={snap.id}
          d={pfad(snap.t, snap.y, xAbb, yAbb, tEnde)}
          fill="none"
          stroke={f.snapshots[i % f.snapshots.length]}
          strokeWidth={1.8}
          strokeOpacity={0.75}
          strokeDasharray="7 4"
        />
      ))}

      {/* Regelgroesse */}
      <path d={pfad(ergebnis.t, ergebnis.y, xAbb, yAbb, tEnde)} fill="none" stroke={f.y} strokeWidth={2.4} />

      {/* Kennwert-Marken */}
      {schalter.marken && (
        <g>
          {kennwerte.ueberschwingen !== null && kennwerte.ueberschwingen > 0.1 && (
            <>
              <circle cx={xAbb(kennwerte.tExtrem)} cy={yAbb(kennwerte.yExtrem)} r={4} fill={f.y} />
              <text
                x={xAbb(kennwerte.tExtrem) + 8}
                y={yAbb(kennwerte.yExtrem) - 6}
                fontSize={11}
                fill={f.text}
                fontFamily="system-ui, sans-serif"
              >
                {`ü = ${knapp(kennwerte.ueberschwingen)} %`}
              </text>
            </>
          )}
          {kennwerte.ausregelzeit !== null && (
            <>
              <line
                x1={xAbb(kennwerte.ausregelzeit)}
                y1={flaeche.y}
                x2={xAbb(kennwerte.ausregelzeit)}
                y2={flaeche.y + flaeche.hoehe}
                stroke={f.achse}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <text
                x={xAbb(kennwerte.ausregelzeit) + 5}
                y={flaeche.y + 14}
                fontSize={11}
                fill={f.achse}
                fontFamily="system-ui, sans-serif"
              >
                Ausregelzeit
              </text>
            </>
          )}
          {stoerung && stoerung.dz !== 0 && stoerung.tz >= 0 && stoerung.tz <= tEnde && (
            <>
              <line
                x1={xAbb(stoerung.tz)}
                y1={flaeche.y}
                x2={xAbb(stoerung.tz)}
                y2={flaeche.y + flaeche.hoehe}
                stroke={f.stoerung}
                strokeWidth={1.5}
                strokeDasharray="6 3"
              />
              <text
                x={xAbb(stoerung.tz) + 5}
                y={flaeche.y + flaeche.hoehe - 8}
                fontSize={11}
                fill={f.stoerung}
                fontFamily="system-ui, sans-serif"
              >
                Stoersprung
              </text>
            </>
          )}
        </g>
      )}

      {/* Achsen */}
      <line
        x1={flaeche.x}
        y1={flaeche.y + flaeche.hoehe}
        x2={flaeche.x + flaeche.breite}
        y2={flaeche.y + flaeche.hoehe}
        stroke={f.achse}
        strokeWidth={1.5}
      />
      <line x1={flaeche.x} y1={flaeche.y} x2={flaeche.x} y2={flaeche.y + flaeche.hoehe} stroke={f.achse} strokeWidth={1.5} />
      {schalter.stellgroesse && (
        <line
          x1={flaeche.x + flaeche.breite}
          y1={flaeche.y}
          x2={flaeche.x + flaeche.breite}
          y2={flaeche.y + flaeche.hoehe}
          stroke={f.u}
          strokeWidth={1.5}
        />
      )}

      {xTicks.map((v) => (
        <text
          key={`tx${v}`}
          x={xAbb(v)}
          y={flaeche.y + flaeche.hoehe + 16}
          textAnchor="middle"
          fontSize={11}
          fill={f.achse}
          fontFamily="system-ui, sans-serif"
        >
          {v.toLocaleString('de-DE', { maximumFractionDigits: 3 })}
        </text>
      ))}
      {yTicks.map((v) => (
        <text
          key={`ty${v}`}
          x={flaeche.x - 8}
          y={yAbb(v) + 4}
          textAnchor="end"
          fontSize={11}
          fill={f.achse}
          fontFamily="system-ui, sans-serif"
        >
          {v.toLocaleString('de-DE', { maximumFractionDigits: 3 })}
        </text>
      ))}
      {uTicks.map((v) => (
        <text
          key={`tu${v}`}
          x={flaeche.x + flaeche.breite + 8}
          y={uAbb(v) + 4}
          textAnchor="start"
          fontSize={11}
          fill={f.u}
          fontFamily="system-ui, sans-serif"
        >
          {v.toLocaleString('de-DE', { maximumFractionDigits: 3 })}
        </text>
      ))}

      <text
        x={flaeche.x + flaeche.breite / 2}
        y={HOEHE - 6}
        textAnchor="middle"
        fontSize={12}
        fill={f.text}
        fontFamily="system-ui, sans-serif"
      >
        t in s
      </text>
      <text
        x={14}
        y={flaeche.y + flaeche.hoehe / 2}
        textAnchor="middle"
        fontSize={12}
        fill={f.text}
        fontFamily="system-ui, sans-serif"
        transform={`rotate(-90 14 ${flaeche.y + flaeche.hoehe / 2})`}
      >
        y, w
      </text>
      {schalter.stellgroesse && (
        <text
          x={BREITE - 12}
          y={flaeche.y + flaeche.hoehe / 2}
          textAnchor="middle"
          fontSize={12}
          fill={f.u}
          fontFamily="system-ui, sans-serif"
          transform={`rotate(-90 ${BREITE - 12} ${flaeche.y + flaeche.hoehe / 2})`}
        >
          u
        </text>
      )}

      {/* Legende. Der Kasten darunter ist noetig, weil die Eintraege sonst
          mitten in den Kurven stehen - mit allen Schaltern an und vier
          Snapshots sind das zwoelf Zeilen quer ueber die Zeichenflaeche. */}
      <g>
        <rect
          x={flaeche.x + 4}
          y={flaeche.y + 4}
          width={legendeBreite}
          height={legende.length * 16 + 8}
          rx={4}
          fill={f.grund}
          fillOpacity={0.88}
          stroke={f.gitter}
        />
        {legende.map((eintrag, i) => (
          <g key={eintrag.text} transform={`translate(${flaeche.x + 12} ${flaeche.y + 18 + i * 16})`}>
            <line
              x1={0}
              y1={-4}
              x2={18}
              y2={-4}
              stroke={eintrag.farbe}
              strokeWidth={2.4}
              strokeDasharray={eintrag.gestrichelt ? '5 3' : undefined}
            />
            <text x={24} y={0} fontSize={11} fill={f.text} fontFamily="system-ui, sans-serif">
              {eintrag.text}
            </text>
          </g>
        ))}
      </g>

      {/* Fadenkreuz - gehoert nicht in den Export */}
      {!fuerExport && zeigerIndex !== null && (
        <g data-export="aus">
          <line
            x1={xAbb(ergebnis.t[zeigerIndex])}
            y1={flaeche.y}
            x2={xAbb(ergebnis.t[zeigerIndex])}
            y2={flaeche.y + flaeche.hoehe}
            stroke={f.achse}
            strokeWidth={1}
          />
          <circle cx={xAbb(ergebnis.t[zeigerIndex])} cy={yAbb(ergebnis.y[zeigerIndex])} r={3.5} fill={f.y} />
          <g
            transform={`translate(${Math.min(
              xAbb(ergebnis.t[zeigerIndex]) + 10,
              flaeche.x + flaeche.breite - 150,
            )} ${flaeche.y + flaeche.hoehe - 74})`}
          >
            <rect width={148} height={66} rx={4} fill={f.grund} stroke={f.gitter} />
            <text x={8} y={18} fontSize={11} fill={f.text} fontFamily="system-ui, sans-serif">
              {`t = ${knapp(ergebnis.t[zeigerIndex])} s`}
            </text>
            <text x={8} y={34} fontSize={11} fill={f.y} fontFamily="system-ui, sans-serif">
              {`y = ${knapp(ergebnis.y[zeigerIndex])}`}
            </text>
            <text x={8} y={50} fontSize={11} fill={f.u} fontFamily="system-ui, sans-serif">
              {`u = ${knapp(ergebnis.u[zeigerIndex])}`}
            </text>
            <text x={8} y={62} fontSize={11} fill={f.e} fontFamily="system-ui, sans-serif">
              {`e = ${knapp(ergebnis.e[zeigerIndex])}`}
            </text>
          </g>
        </g>
      )}
    </svg>
  )
}
