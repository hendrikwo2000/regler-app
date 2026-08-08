// Export von Diagramm (PNG/SVG) und Daten (CSV).
//
// Exportiert wird immer die helle Fassung des Diagramms auf weissem Grund -
// eine dunkle Grafik ist in einer Facharbeit unbrauchbar.

import { BREITE, HOEHE } from './teile/Diagramm'
import { csvZahl } from './teile/formate'
import { zeigtTn, zeigtTvN } from './rechnen/regler'
import type { Kennwerte } from './rechnen/kennwerte'
import type { Begrenzung, ReglerParameter, Simulationsergebnis, Stoergroesse, Streckenblock } from './rechnen/typen'

function speichere(daten: Blob, dateiname: string): void {
  const adresse = URL.createObjectURL(daten)
  const verweis = document.createElement('a')
  verweis.href = adresse
  verweis.download = dateiname
  document.body.appendChild(verweis)
  verweis.click()
  verweis.remove()
  // Erst nach dem Klick freigeben, sonst ist die Datei leer.
  setTimeout(() => URL.revokeObjectURL(adresse), 10_000)
}

/** SVG-Quelltext des Diagramms, ohne Bildschirm-Beiwerk wie das Fadenkreuz. */
export function svgQuelltext(svg: SVGSVGElement): string {
  const kopie = svg.cloneNode(true) as SVGSVGElement
  kopie.querySelectorAll('[data-export="aus"]').forEach((element) => element.remove())
  kopie.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  kopie.setAttribute('width', String(BREITE))
  kopie.setAttribute('height', String(HOEHE))
  kopie.removeAttribute('class')
  kopie.removeAttribute('style')
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(kopie)
}

export function exportiereSvg(svg: SVGSVGElement, dateiname = 'sprungantwort.svg'): void {
  speichere(new Blob([svgQuelltext(svg)], { type: 'image/svg+xml;charset=utf-8' }), dateiname)
}

export async function exportierePng(
  svg: SVGSVGElement,
  dateiname = 'sprungantwort.png',
  skalierung = 2,
): Promise<void> {
  const quelle = svgQuelltext(svg)
  const adresse = URL.createObjectURL(new Blob([quelle], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const bild = new Image()
    bild.width = BREITE
    bild.height = HOEHE
    await new Promise<void>((fertig, fehler) => {
      bild.onload = () => fertig()
      bild.onerror = () => fehler(new Error('Das Diagramm liess sich nicht als Bild laden.'))
      bild.src = adresse
    })
    const flaeche = document.createElement('canvas')
    flaeche.width = BREITE * skalierung
    flaeche.height = HOEHE * skalierung
    const stift = flaeche.getContext('2d')
    if (!stift) throw new Error('Der Browser stellt keine Zeichenflaeche bereit.')
    stift.fillStyle = '#ffffff'
    stift.fillRect(0, 0, flaeche.width, flaeche.height)
    stift.drawImage(bild, 0, 0, flaeche.width, flaeche.height)
    const daten = await new Promise<Blob | null>((fertig) => flaeche.toBlob(fertig, 'image/png'))
    if (!daten) throw new Error('Das PNG liess sich nicht erzeugen.')
    speichere(daten, dateiname)
  } finally {
    URL.revokeObjectURL(adresse)
  }
}

function beschreibeStrecke(strecke: Streckenblock[]): string {
  return strecke
    .map((b) => {
      if (b.art === 'PT1') return `PT1 (K=${csvZahl(b.k, 3)}; T1=${csvZahl(b.t1, 3)} s)`
      if (b.art === 'PT2') return `PT2 (K=${csvZahl(b.k, 3)}; T=${csvZahl(b.t, 3)} s; D=${csvZahl(b.d, 3)})`
      return `Totzeit (Tt=${csvZahl(b.tt, 3)} s)`
    })
    .join(' -> ')
}

/**
 * CSV mit Semikolon als Trenner und Komma als Dezimalzeichen - so oeffnet
 * das deutsche Excel die Datei ohne Nachfrage richtig.
 */
export function exportiereCsv(
  ergebnis: Simulationsergebnis,
  kennwerte: Kennwerte,
  regler: ReglerParameter,
  strecke: Streckenblock[],
  begrenzung: Begrenzung,
  stoerung: Stoergroesse,
  dateiname = 'sprungantwort.csv',
): void {
  const stoerungAktiv = stoerung.dz !== 0
  const zeilen: string[] = []
  const kopf = (name: string, wert: string) => zeilen.push(`# ${name};${wert}`)

  kopf('Regelkreis-Simulator', 'Sprungantwort des geschlossenen Kreises')
  kopf('Regelstrecke', beschreibeStrecke(strecke))
  kopf('Reglertyp', regler.typ)
  kopf('Kp', csvZahl(regler.kp, 4))
  if (zeigtTn(regler.typ)) kopf('Tn in s', csvZahl(regler.tn, 4))
  if (zeigtTvN(regler.typ)) {
    kopf('Tv in s', csvZahl(regler.tv, 4))
    kopf('N (Filterfaktor des D-Anteils)', csvZahl(regler.n, 2))
  }
  kopf('Sollwert w', csvZahl(ergebnis.sollwert, 4))
  kopf('Schrittweite in s', csvZahl(ergebnis.schrittweite, 8))
  kopf('Toleranzband', `${csvZahl(kennwerte.toleranz * 100, 1)} %`)
  kopf('Beharrungswert y(unendlich)', csvZahl(kennwerte.yEnd, 6))
  kopf(
    'Ueberschwingweite in %',
    kennwerte.ueberschwingen === null ? '-' : csvZahl(kennwerte.ueberschwingen, 3),
  )
  kopf('Anregelzeit in s', kennwerte.anregelzeit === null ? '-' : csvZahl(kennwerte.anregelzeit, 4))
  kopf('Ausregelzeit in s', kennwerte.ausregelzeit === null ? '-' : csvZahl(kennwerte.ausregelzeit, 4))
  kopf('Anstiegszeit in s', kennwerte.anstiegszeit === null ? '-' : csvZahl(kennwerte.anstiegszeit, 4))
  kopf('bleibende Regelabweichung', csvZahl(kennwerte.bleibendeRegelabweichung, 6))
  kopf('ITAE', kennwerte.itae === null ? '-' : csvZahl(kennwerte.itae, 6))
  kopf('Maximale Stellgroesse |u|max', kennwerte.uMax === null ? '-' : csvZahl(kennwerte.uMax, 6))
  kopf(
    'Stellgroessenbegrenzung',
    begrenzung.aktiv ? `aktiv (u_min=${csvZahl(begrenzung.uMin, 3)}; u_max=${csvZahl(begrenzung.uMax, 3)})` : 'aus',
  )
  if (begrenzung.aktiv) {
    kopf('Zeit in Saettigung', `${csvZahl(kennwerte.saettigungsAnteil * 100, 2)} %`)
  }
  kopf(
    'Stoergroessensprung',
    stoerungAktiv ? `Δz=${csvZahl(stoerung.dz, 4)} ab tz=${csvZahl(stoerung.tz, 4)} s` : 'aus',
  )
  zeilen.push('')
  zeilen.push(stoerungAktiv ? 't in s;y;u;e;z' : 't in s;y;u;e')
  for (let i = 0; i < ergebnis.t.length; i++) {
    const spalten = [
      csvZahl(ergebnis.t[i], 6),
      csvZahl(ergebnis.y[i], 6),
      csvZahl(ergebnis.u[i], 6),
      csvZahl(ergebnis.e[i], 6),
    ]
    if (stoerungAktiv) {
      spalten.push(csvZahl(ergebnis.t[i] >= stoerung.tz ? stoerung.dz : 0, 6))
    }
    zeilen.push(spalten.join(';'))
  }

  // BOM (als Fluchtsymbol geschrieben, sonst ist es im Quelltext unsichtbar),
  // sonst zeigt Excel Umlaute falsch an.
  speichere(new Blob(['\ufeff' + zeilen.join('\r\n')], { type: 'text/csv;charset=utf-8' }), dateiname)
}
