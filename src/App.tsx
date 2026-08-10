import { useEffect, useMemo, useRef, useState } from 'react'
import Abschnitt from './teile/Abschnitt'
import Begrenzungsfeld from './teile/Begrenzungsfeld'
import Beispielwahl from './teile/Beispielwahl'
import Diagramm from './teile/Diagramm'
import Digitalfeld from './teile/Digitalfeld'
import type { Anzeigeschalter } from './teile/Diagramm'
import Kennwerttafel from './teile/Kennwerttafel'
import Kurvenvergleich from './teile/Kurvenvergleich'
import Reglerfeld from './teile/Reglerfeld'
import Stoerungsfeld from './teile/Stoerungsfeld'
import Streckenliste from './teile/Streckenliste'
import Vorschlagsfeld from './teile/Vorschlagsfeld'
import { useAbschnitte } from './teile/abschnitte'
import { LUEFTERSTEUERUNG, bloeckeVon } from './teile/beispiele'
import type { Beispiel } from './teile/beispiele'
import { berechneKennwerte } from './rechnen/kennwerte'
import { beurteile } from './rechnen/beurteilung'
import { LUEFTER_SCHRITT } from './rechnen/abtastregler'
import { simuliere, waehleDauer } from './rechnen/kreis'
import { zeigtTvN } from './rechnen/regler'
import type { Wendetangente } from './rechnen/einstellregeln'
import type {
  Begrenzung,
  ReglerParameter,
  Schrittreglervorgabe,
  Stoergroesse,
  Streckenblock,
} from './rechnen/typen'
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

/** Voreinstellung des Schrittreglers: die Werte aus dem ESP32-Code. */
const START_SCHRITTREGLER: Schrittreglervorgabe = {
  ...LUEFTER_SCHRITT,
  takt: 0.06,
  startwert: 0,
}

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
  const [schrittregler, setSchrittregler] = useState<Schrittreglervorgabe>(START_SCHRITTREGLER)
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

  const { zustand: offen, schalte: schalteAbschnitt, oeffne: oeffneAbschnitt } = useAbschnitte()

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

  // Tv und N ohne sichtbares Feld einzustellen ist unmoeglich - also geht die
  // Feineinstellung von selbst auf, sobald ein Reglertyp sie ueberhaupt nutzt.
  useEffect(() => {
    if (zeigtTvN(regler.typ)) oeffneAbschnitt('feineinstellung')
  }, [regler.typ, oeffneAbschnitt])

  const manuelleDauer = (() => {
    const wert = Number(dauerText.replace(',', '.'))
    return dauerText.trim() !== '' && Number.isFinite(wert) && wert > 0 ? wert : undefined
  })()

  const ergebnis = useMemo(
    () =>
      simuliere({
        strecke,
        regler,
        sollwert,
        geschlossen: true,
        dauer: manuelleDauer,
        begrenzung,
        stoerung,
        schrittregler,
      }),
    [strecke, regler, sollwert, manuelleDauer, begrenzung, stoerung, schrittregler],
  )

  const offeneAntwort = useMemo(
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

  const urteil = useMemo(
    () =>
      beurteile(
        kennwerte,
        ergebnis,
        begrenzung,
        regler.typ === 'Schritt' ? schrittregler : undefined,
      ),
    [kennwerte, ergebnis, begrenzung, regler.typ, schrittregler],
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
    offen: offeneAntwort,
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

  /**
   * Beispiel laden. Stoergroesse, Begrenzung und Snapshots gehen dabei
   * zurueck auf null - sonst traegt man Einstellungen aus einem ganz anderen
   * System mit und wundert sich ueber die Kurve.
   */
  const ladeBeispiel = (beispiel: Beispiel) => {
    const neueStrecke = bloeckeVon(beispiel)
    setStrecke(neueStrecke)
    setRegler(beispiel.regler)
    setSollwert(beispiel.sollwert)
    setBegrenzung({ aktiv: false, uMin: 0, uMax: 10 })
    setStoerung({ dz: 0, tz: waehleDauer(neueStrecke, beispiel.regler, true) / 2 })
    setSnapshots([])
    setDauerText('')
  }

  /**
   * Hendriks ESP32-Lueftersteuerung in einem Zug: Strecke, Regler, Sollwert,
   * Stellbereich und Schrittwerte. Ohne das muessten acht Zahlen von Hand
   * eingetragen werden, bevor man ueberhaupt etwas sieht.
   */
  const ladeLueftersteuerung = () => {
    const neueStrecke = LUEFTERSTEUERUNG.strecke()
    setStrecke(neueStrecke)
    setRegler({ ...regler, typ: 'Schritt' })
    setSollwert(LUEFTERSTEUERUNG.sollwert)
    setBegrenzung({ ...LUEFTERSTEUERUNG.begrenzung })
    setSchrittregler(START_SCHRITTREGLER)
    setStoerung({ dz: 0, tz: 3 })
    setSnapshots([])
    setDauerText('')
    oeffneAbschnitt('begrenzung')
  }

  const [exportFehler, setExportFehler] = useState<string | null>(null)

  const png = async () => {
    setExportFehler(null)
    try {
      if (exportSvg.current) await exportierePng(exportSvg.current)
    } catch (fehler) {
      setExportFehler(fehler instanceof Error ? fehler.message : 'Der PNG-Export ist fehlgeschlagen.')
    }
  }

  const stoerungStand = stoerung.dz === 0 ? 'aus' : `Δz = ${knapp(stoerung.dz)} ab ${knapp(stoerung.tz)} s`
  const begrenzungStand = begrenzung.aktiv
    ? `${knapp(begrenzung.uMin)} bis ${knapp(begrenzung.uMax)}`
    : 'aus'
  const vergleichStand =
    snapshots.length === 0 ? 'keine' : `${snapshots.length} von ${MAX_SNAPSHOTS}`

  return (
    <div className="seite">
      <header>
        <div>
          <h1>Regelkreis-Simulator</h1>
          <p className="leise">
            Regelstrecke und PID-Regler einstellen, Sprungantwort und Kennwerte sofort sehen.
          </p>
        </div>
        <Beispielwahl onBeispiel={ladeBeispiel} />
        <div className="themawahl" role="group" aria-label="Darstellung">
          {(['automatisch', 'hell', 'dunkel'] as Thema[]).map((wahl) => (
            <button
              key={wahl}
              type="button"
              className={thema === wahl ? 'aktiv' : ''}
              aria-pressed={thema === wahl}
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
          </section>

          <section>
            <h2>Regler</h2>
            <Reglerfeld
              regler={regler}
              onRegler={setRegler}
              sollwert={sollwert}
              onSollwert={setSollwert}
              feineinstellungOffen={offen.feineinstellung}
              onFeineinstellung={() => schalteAbschnitt('feineinstellung')}
            />
          </section>

          <Abschnitt
            titel="Stoergroesse"
            stand={stoerungStand}
            offen={offen.stoerung}
            onSchalten={() => schalteAbschnitt('stoerung')}
          >
            <Stoerungsfeld stoerung={stoerung} onStoerung={setStoerung} />
          </Abschnitt>

          <Abschnitt
            titel="Stellgroessenbegrenzung"
            stand={begrenzungStand}
            offen={offen.begrenzung}
            onSchalten={() => schalteAbschnitt('begrenzung')}
          >
            <Begrenzungsfeld begrenzung={begrenzung} onBegrenzung={setBegrenzung} />
          </Abschnitt>

          <Abschnitt
            titel="Digitaler Regler"
            stand={regler.typ === 'Schritt' ? `Takt ${knapp(schrittregler.takt)} s` : 'stetig'}
            offen={offen.digital}
            onSchalten={() => schalteAbschnitt('digital')}
          >
            <Digitalfeld
              schrittregler={schrittregler}
              onSchrittregler={setSchrittregler}
              aktiv={regler.typ === 'Schritt'}
              onLueftersteuerung={ladeLueftersteuerung}
            />
          </Abschnitt>

          <Abschnitt
            titel="Einstellregel anwenden"
            offen={offen.einstellregeln}
            onSchalten={() => schalteAbschnitt('einstellregeln')}
          >
            <Vorschlagsfeld
              strecke={strecke}
              regler={regler}
              onRegler={setRegler}
              onTangente={setTangente}
            />
          </Abschnitt>
        </aside>

        <section className="anzeige">
          <div className="diagramm-rahmen">
            <Diagramm {...diagrammDaten} dunkel={dunkel} />
          </div>

          <p className="beurteilung" role="status">
            {urteil}
          </p>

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
            weitereOffen={offen.weitereKennwerte}
            onWeitere={() => schalteAbschnitt('weitereKennwerte')}
          />

          <Abschnitt
            titel="Kurven vergleichen"
            stand={vergleichStand}
            offen={offen.vergleich}
            onSchalten={() => schalteAbschnitt('vergleich')}
          >
            <Kurvenvergleich
              snapshots={snapshots}
              onSnapshotHinzu={snapshotHinzu}
              onSnapshotEntfernen={snapshotEntfernen}
              aktuelleKennwerte={kennwerte}
            />
          </Abschnitt>

          <Abschnitt titel="Export" offen={offen.export} onSchalten={() => schalteAbschnitt('export')}>
            <div className="export">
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
                  onClick={() =>
                    exportiereCsv(
                      ergebnis,
                      kennwerte,
                      regler,
                      strecke,
                      begrenzung,
                      stoerung,
                      snapshots,
                      'sprungantwort.csv',
                      regler.typ === 'Schritt' ? schrittregler : undefined,
                    )
                  }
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
          </Abschnitt>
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
