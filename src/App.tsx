import { useEffect, useMemo, useRef, useState } from 'react'
import Diagramm from './teile/Diagramm'
import type { Anzeigeschalter } from './teile/Diagramm'
import Kennwerttafel from './teile/Kennwerttafel'
import Kurvenvergleich from './teile/Kurvenvergleich'
import Reglerfeld from './teile/Reglerfeld'
import Stoerungsfeld from './teile/Stoerungsfeld'
import Streckenliste from './teile/Streckenliste'
import Vorschlagsfeld from './teile/Vorschlagsfeld'
import { berechneKennwerte } from './rechnen/kennwerte'
import { simuliere, waehleDauer } from './rechnen/kreis'
import type { Wendetangente } from './rechnen/einstellregeln'
import type { Begrenzung, ReglerParameter, Stoergroesse, Streckenblock } from './rechnen/typen'
import { exportiereCsv, exportierePng, exportiereSvg } from './export'
import { knapp } from './teile/formate'
import { MAX_SNAPSHOTS } from './teile/snapshot'
import type { Snapshot } from './teile/snapshot'

type Thema = 'automatisch' | 'hell' | 'dunkel'

const START_STRECKE: Streckenblock[] = [
  { id: 'b1', art: 'PT1', k: 1, t1: 1 },
  { id: 'b2', art: 'PT1', k: 1, t1: 1 },
  { id: 'b3', art: 'PT1', k: 1, t1: 1 },
]

const START_REGLER: ReglerParameter = { typ: 'PI', kp: 1, tn: 3, tv: 0.5, n: 10 }

export default function App() {
  const [strecke, setStrecke] = useState<Streckenblock[]>(START_STRECKE)
  const [regler, setRegler] = useState<ReglerParameter>(START_REGLER)
  const [sollwert, setSollwert] = useState(1)
  const [toleranz, setToleranz] = useState(0.05)
  const [begrenzung, setBegrenzung] = useState<Begrenzung>({ aktiv: false, uMin: 0, uMax: 10 })
  const [stoerung, setStoerung] = useState<Stoergroesse>(() => ({
    dz: 0,
    tz: waehleDauer(START_STRECKE, START_REGLER, true) / 2,
  }))
  const [tangente, setTangente] = useState<Wendetangente | null>(null)
  const [snapshots, setSnapshots] = useState<Snapshot[]>([])
  const [dauerText, setDauerText] = useState('')
  const [thema, setThema] = useState<Thema>('automatisch')
  const [systemDunkel, setSystemDunkel] = useState(
    () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches,
  )
  const [schalter, setSchalter] = useState<Anzeigeschalter>({
    stellgroesse: false,
    regelabweichung: false,
    offeneAntwort: false,
    toleranzband: true,
    marken: true,
  })

  const exportSvg = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const abfrage = matchMedia('(prefers-color-scheme: dark)')
    const merke = (e: MediaQueryListEvent) => setSystemDunkel(e.matches)
    abfrage.addEventListener('change', merke)
    return () => abfrage.removeEventListener('change', merke)
  }, [])

  const dunkel = thema === 'automatisch' ? systemDunkel : thema === 'dunkel'

  useEffect(() => {
    document.documentElement.dataset.thema = dunkel ? 'dunkel' : 'hell'
  }, [dunkel])

  // Eine geaenderte Strecke macht eine frueher ermittelte Wendetangente ungueltig.
  useEffect(() => setTangente(null), [strecke])

  const manuelleDauer = (() => {
    const wert = Number(dauerText.replace(',', '.'))
    return dauerText.trim() !== '' && Number.isFinite(wert) && wert > 0 ? wert : undefined
  })()

  const ergebnis = useMemo(
    () => simuliere({ strecke, regler, sollwert, geschlossen: true, dauer: manuelleDauer, begrenzung, stoerung }),
    [strecke, regler, sollwert, manuelleDauer, begrenzung, stoerung],
  )

  const offen = useMemo(
    () =>
      schalter.offeneAntwort
        ? simuliere({ strecke, regler, sollwert, geschlossen: false, dauer: manuelleDauer })
        : null,
    [strecke, regler, sollwert, manuelleDauer, schalter.offeneAntwort],
  )

  const kennwerte = useMemo(
    () =>
      berechneKennwerte(
        ergebnis.t,
        ergebnis.y,
        sollwert,
        toleranz,
        ergebnis.endwert,
        ergebnis.itae,
        ergebnis.uMax,
        ergebnis.saettigungsAnteil,
      ),
    [ergebnis, sollwert, toleranz],
  )

  // Tu und Tg sind Zeiten und damit sprunghoehenunabhaengig; die Hoehen der
  // Tangente muessen aber zum tatsaechlichen Sprung passen.
  const tangenteSkaliert = useMemo<Wendetangente | null>(
    () =>
      tangente
        ? {
            ...tangente,
            steigung: tangente.steigung * sollwert,
            yWende: tangente.yWende * sollwert,
            yEnd: tangente.yEnd * sollwert,
          }
        : null,
    [tangente, sollwert],
  )

  const diagrammDaten = {
    ergebnis,
    kennwerte,
    offen,
    tangente: tangenteSkaliert,
    schalter,
    begrenzung,
    stoerung,
    snapshots,
  }

  const schalte = (feld: keyof Anzeigeschalter) =>
    setSchalter((alt) => ({ ...alt, [feld]: !alt[feld] }))

  const snapshotZaehler = useRef(0)
  const snapshotHinzu = () => {
    if (snapshots.length >= MAX_SNAPSHOTS) return
    const id = `s${Date.now().toString(36)}${(snapshotZaehler.current++).toString(36)}`
    setSnapshots((alt) => [...alt, { id, t: ergebnis.t, y: ergebnis.y, regler, kennwerte }])
  }
  const snapshotEntfernen = (id: string) => setSnapshots((alt) => alt.filter((s) => s.id !== id))

  const [exportFehler, setExportFehler] = useState<string | null>(null)

  const png = async () => {
    setExportFehler(null)
    try {
      if (exportSvg.current) await exportierePng(exportSvg.current)
    } catch (fehler) {
      setExportFehler(fehler instanceof Error ? fehler.message : 'Der PNG-Export ist fehlgeschlagen.')
    }
  }

  return (
    <div className="seite">
      <header>
        <div>
          <h1>Regelkreis-Simulator</h1>
          <p className="leise">
            Regelstrecke und PID-Regler einstellen, Sprungantwort und Kennwerte sofort sehen.
          </p>
        </div>
        <div className="themawahl" role="group" aria-label="Darstellung">
          {(['automatisch', 'hell', 'dunkel'] as Thema[]).map((wahl) => (
            <button
              key={wahl}
              type="button"
              className={thema === wahl ? 'aktiv' : ''}
              onClick={() => setThema(wahl)}
            >
              {wahl === 'automatisch' ? 'auto' : wahl}
            </button>
          ))}
        </div>
      </header>

      <main>
        <aside className="einstellungen">
          <section>
            <h2>Regelstrecke</h2>
            <p className="leise">Bloecke wirken in Reihe: der Ausgang eines Blocks ist der Eingang des naechsten.</p>
            <Streckenliste bloecke={strecke} onBloecke={setStrecke} />
            <Stoerungsfeld stoerung={stoerung} onStoerung={setStoerung} />
          </section>

          <section>
            <h2>Regler</h2>
            <Reglerfeld
              regler={regler}
              onRegler={setRegler}
              sollwert={sollwert}
              onSollwert={setSollwert}
              begrenzung={begrenzung}
              onBegrenzung={setBegrenzung}
            />
            <p className="leise fussnote">
              Der D-Anteil ist als realer D-Anteil (DT1) mit der Filterzeit Tf = Tv/N gerechnet. Der
              ideale D-Anteil waere beim Sollwertsprung ein unendlich hoher Impuls.
            </p>
          </section>

          <section>
            <Vorschlagsfeld
              strecke={strecke}
              regler={regler}
              onRegler={setRegler}
              onTangente={setTangente}
            />
          </section>
        </aside>

        <section className="anzeige">
          <div className="diagramm-rahmen">
            <Diagramm {...diagrammDaten} dunkel={dunkel} />
          </div>

          <div className="schalterreihe">
            <label>
              <input
                type="checkbox"
                checked={schalter.stellgroesse}
                onChange={() => schalte('stellgroesse')}
              />
              Stellgroesse u(t)
            </label>
            <label>
              <input
                type="checkbox"
                checked={schalter.regelabweichung}
                onChange={() => schalte('regelabweichung')}
              />
              Regelabweichung e(t)
            </label>
            <label>
              <input
                type="checkbox"
                checked={schalter.offeneAntwort}
                onChange={() => schalte('offeneAntwort')}
              />
              Strecke ohne Regler
            </label>
            <label>
              <input
                type="checkbox"
                checked={schalter.toleranzband}
                onChange={() => schalte('toleranzband')}
              />
              Toleranzband
            </label>
            <label>
              <input type="checkbox" checked={schalter.marken} onChange={() => schalte('marken')} />
              Kennwert-Marken
            </label>
            <label className="dauerfeld">
              Dauer
              <input
                type="text"
                inputMode="decimal"
                placeholder="automatisch"
                value={dauerText}
                onChange={(e) => setDauerText(e.target.value)}
              />
              s
              {dauerText !== '' && (
                <button type="button" onClick={() => setDauerText('')}>
                  auto
                </button>
              )}
            </label>
          </div>

          {ergebnis.hinweise.map((hinweis) => (
            <p className="warnung" key={hinweis}>
              {hinweis}
            </p>
          ))}

          <Kennwerttafel
            kennwerte={kennwerte}
            sollwert={sollwert}
            toleranz={toleranz}
            onToleranz={setToleranz}
            instabil={ergebnis.instabil}
            begrenzungAktiv={begrenzung.aktiv}
          />

          <Kurvenvergleich
            snapshots={snapshots}
            onSnapshotHinzu={snapshotHinzu}
            onSnapshotEntfernen={snapshotEntfernen}
            aktuelleKennwerte={kennwerte}
          />

          <div className="export">
            <h2>Export</h2>
            <div className="knopfreihe">
              <button type="button" onClick={png}>
                Diagramm als PNG
              </button>
              <button
                type="button"
                onClick={() => exportSvg.current && exportiereSvg(exportSvg.current)}
              >
                Diagramm als SVG
              </button>
              <button
                type="button"
                onClick={() => exportiereCsv(ergebnis, kennwerte, regler, strecke, begrenzung, stoerung, snapshots)}
              >
                Kennwerte und Daten als CSV
              </button>
            </div>
            <p className="leise">
              Bilder werden immer auf weissem Grund gespeichert. Die CSV enthaelt{' '}
              {ergebnis.t.length.toLocaleString('de-DE')} Wertepaare mit Semikolon als Trenner und
              Komma als Dezimalzeichen. Schrittweite der Rechnung: {knapp(ergebnis.schrittweite)} s.
            </p>
            {exportFehler && <p className="warnung">{exportFehler}</p>}
          </div>
        </section>
      </main>

      {/* Nur fuer den Export: dieselbe Zeichnung in hell, ohne Fadenkreuz. */}
      <div className="nur-export" aria-hidden="true">
        <Diagramm {...diagrammDaten} dunkel={false} fuerExport svgRef={exportSvg} />
      </div>

      <footer>
        <p className="leise">
          Runge-Kutta 4. Ordnung mit fester Schrittweite, abgeleitet aus der kleinsten Zeitkonstante
          des Systems. Totzeiten laufen ueber einen Ringpuffer, nicht ueber eine Naeherung.
        </p>
      </footer>
    </div>
  )
}
