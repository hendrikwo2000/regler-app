import { useEffect, useMemo, useState } from 'react'
import type { Block, Generator, Regler } from './rechnen/modell'
import { START_GENERATOR, START_REGLER, VORLAGEN, automatischeDauer, bloeckeAus } from './rechnen/modell'
import { simuliere } from './rechnen/simulation'
import type { Simulation } from './rechnen/simulation'
import { auswerten, auswertenKreis, ausGerade } from './rechnen/auswertung'
import { einstellen } from './rechnen/einstellregel'
import type { Aufgabe } from './rechnen/aufgabe'
import { neueAufgabe } from './rechnen/aufgabe'
import Diagramm from './teile/Diagramm'
import type { Cursor, Gerade, Zoom } from './teile/Diagramm'
import Wirkungsplan, { kurztext } from './teile/Wirkungsplan'
import type { Modus } from './teile/Wirkungsplan'
import { Ablesung, GemerkteKurven, Kreiskennwerte, Messung, Streckenkennwerte } from './teile/Seitenspalte'
import type { Gemerkt } from './teile/Seitenspalte'
import { ICON } from './teile/Symbol'
import { themaLesen, themaSetzen } from './teile/thema'
import type { Thema } from './teile/thema'
import { zahl } from './teile/formate'

const START_VORLAGE = 'PTnTt'

/** Direktlinks: #aufgabe und #kreis oeffnen gleich die passende Ansicht */
function startModus(): Modus {
  const h = typeof location === 'undefined' ? '' : location.hash.slice(1)
  return h === 'aufgabe' || h === 'kreis' ? h : 'strecke'
}

interface Aufgabenstand {
  aufgabe: Aufgabe
  eingaben: Record<string, string>
  geprueft: boolean
  loesung: boolean
  gerade: Gerade | null
}

/** Ks, Tu, Tg der offenen Strecke, wenn sie per Wendetangente auswertbar ist. */
function kennwerteOffen(generator: Generator, bloecke: Block[]): { ks: number; tu: number; tg: number } | null {
  const offen = auswerten(simuliere({ generator, bloecke, regler: null }), bloecke)
  if (offen.methode !== 'PTn') return null
  const w = (id: string) => offen.werte.find((k) => k.id === id)?.wert ?? NaN
  return { ks: w('ks'), tu: w('tu'), tg: w('tg') }
}

/** PI-Regler nach CHR aperiodisch, damit der erste Blick auf den Regelkreis nicht gleich instabil ist. */
function vorbelegterRegler(generator: Generator, bloecke: Block[]): Regler {
  const w = kennwerteOffen(generator, bloecke)
  const e = w && einstellen('chr-0', 'PI', w.ks, w.tu, w.tg)
  return e ? { ...START_REGLER, kp: Math.round(e.kp * 100) / 100, tn: Math.round((e.tn ?? 5) * 10) / 10 } : START_REGLER
}

function startCursor(dauer: number, td: number): Cursor {
  const rest = dauer - td
  return { t1: Math.round((td + rest * 0.15) * 10) / 10, t2: Math.round((td + rest * 0.5) * 10) / 10 }
}

/** Startlage der eigenen Geraden: sichtbar, aber bewusst nicht auf der Loesung. */
function startGerade(sim: Simulation, x0: number, xE: number): Gerade {
  const td = sim.generator.td, rest = sim.dauer - td
  return { p1: { t: td + rest * 0.1, x: x0 + 0.15 * (xE - x0) }, p2: { t: td + rest * 0.45, x: x0 + 0.85 * (xE - x0) } }
}

export default function App() {
  const [modus, setModus] = useState<Modus>(startModus)
  const [vorlage, setVorlageRoh] = useState(START_VORLAGE)
  const [bloecke, setBloecke] = useState<Block[]>(() => bloeckeAus(VORLAGEN[START_VORLAGE]))
  const [generator, setGenerator] = useState<Generator>(START_GENERATOR)
  const [regler, setRegler] = useState<Regler>(() => (startModus() === 'kreis' ? vorbelegterRegler(START_GENERATOR, bloeckeAus(VORLAGEN[START_VORLAGE])) : START_REGLER))
  const [dauerManuell, setDauerManuell] = useState<number | null>(null)
  const [zoom, setZoom] = useState<Zoom | null>(null)
  const [konstruktionAn, setKonstruktionAn] = useState(true)
  const [stellAn, setStellAn] = useState(false)
  const [gemerkt, setGemerkt] = useState<Gemerkt[]>([])
  const [aufgabe, setAufgabe] = useState<Aufgabenstand | null>(() => (startModus() === 'aufgabe' ? { aufgabe: neueAufgabe(START_VORLAGE), eingaben: {}, geprueft: false, loesung: false, gerade: null } : null))
  const [thema, setThema] = useState<Thema>(themaLesen)
  // Beim ersten Wechsel in den Regelkreis wird der Regler einmal nach CHR vorbelegt
  const [reglerVorbelegt, setReglerVorbelegt] = useState(() => startModus() === 'kreis')

  const neueAufgabeStand = (v: string): Aufgabenstand => ({ aufgabe: neueAufgabe(v), eingaben: {}, geprueft: false, loesung: false, gerade: null })

  const setVorlage = (v: string) => {
    setVorlageRoh(v)
    setBloecke(bloeckeAus(VORLAGEN[v]))
    setDauerManuell(null)
    setZoom(null)
    setGemerkt([])
    if (modus === 'aufgabe') setAufgabe(neueAufgabeStand(v))
  }

  const wechsleModus = (m: Modus) => {
    if (m === 'kreis' && !reglerVorbelegt) {
      setReglerVorbelegt(true)
      setRegler(vorbelegterRegler(generator, bloecke))
    }
    setModus(m)
    history.replaceState(null, '', m === 'strecke' ? location.pathname : '#' + m)
    setZoom(null)
    if (m === 'aufgabe' && (!aufgabe || aufgabe.aufgabe.vorlage !== vorlage)) setAufgabe(neueAufgabeStand(vorlage))
  }

  // ---------- Rechnen ----------
  const kreis = modus === 'kreis'
  const imAufgabe = modus === 'aufgabe' && aufgabe
  const aktBloecke = imAufgabe ? aufgabe.aufgabe.bloecke : bloecke
  const aktGenerator = imAufgabe ? aufgabe.aufgabe.generator : generator
  const dauer = !imAufgabe && dauerManuell ? dauerManuell : automatischeDauer(aktBloecke, aktGenerator, kreis)

  const sim = useMemo(
    () => simuliere({ generator: aktGenerator, bloecke: aktBloecke, regler: kreis ? regler : null, dauer }),
    [aktGenerator, aktBloecke, kreis, regler, dauer],
  )
  const aw = useMemo(() => (kreis ? null : auswerten(sim, aktBloecke)), [kreis, sim, aktBloecke])
  const kaw = useMemo(() => (kreis ? auswertenKreis(sim) : null), [kreis, sim])

  // Ks, Tu, Tg der offenen Strecke fuer die Einstellregel im Regelkreis
  const streckenwerte = useMemo(() => (kreis ? kennwerteOffen(generator, bloecke) : null), [kreis, generator, bloecke])

  const [cursor, setCursor] = useState<Cursor>(() => startCursor(dauer, aktGenerator.td))
  // Cursor neu setzen bei neuer Ansicht oder Strecke, sonst nur zurueckholen, wenn sie aus dem Bild fallen
  const aufgabenId = imAufgabe ? aufgabe.aufgabe : null
  useEffect(() => { setCursor(startCursor(dauer, aktGenerator.td)) }, [modus, vorlage, aufgabenId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setCursor((c) => (c.t1 > dauer || c.t2 > dauer ? startCursor(dauer, aktGenerator.td) : c)) }, [dauer, aktGenerator.td])

  useEffect(() => { themaSetzen(thema) }, [thema])

  // ---------- Aufgabe ----------
  const geradeMoeglich = !!aw && (aw.methode === 'PTn' || aw.methode === 'IT')
  const ausDerGeraden = imAufgabe && aw && aufgabe.gerade
    ? ausGerade(aw.methode, aw, aktGenerator.td, aktGenerator.amp, aufgabe.gerade.p1, aufgabe.gerade.p2)
    : {}
  const aendereAufgabe = (teil: Partial<Aufgabenstand>) => setAufgabe((a) => (a ? { ...a, ...teil } : a))

  // ---------- Diagramm ----------
  let konstruktion = aw?.konstruktion ?? kaw?.konstruktion ?? []
  if (modus === 'aufgabe' && !aufgabe?.loesung) konstruktion = []
  if (modus !== 'aufgabe' && !konstruktionAn) konstruktion = []
  const alte = modus === 'aufgabe' ? [] : gemerkt.filter((g) => g.an && g.sim.geschlossen === kreis).map((g) => g.sim)
  const gemerktSichtbar = gemerkt.filter((g) => g.sim.geschlossen === kreis)

  const merken = () => {
    const text = kreis
      ? [regler.pAn ? `Kp ${zahl(regler.kp, 2)}` : '', regler.iAn ? `Tn ${zahl(regler.tn, 1)} s` : '', regler.dAn ? `Tv ${zahl(regler.tv, 1)} s` : ''].filter(Boolean).join(' · ')
      : bloecke.map(kurztext).join(' → ')
    setGemerkt((g) => [{ id: Date.now(), sim, name: `Lauf ${g.length + 1}`, text, an: true }, ...g].slice(0, 4))
  }

  const titelLegende = kreis ? ['Sollwert w(t)', 'Regelgröße x(t)'] : ['Stellgröße y(t)', 'Regelgröße x(t)']

  return (
    <>
      <header className="kopf">
        <h1>Regelstrecke</h1>
        <div className="seg" role="group" aria-label="Ansicht">
          {(['strecke', 'aufgabe', 'kreis'] as const).map((m) => (
            <button key={m} type="button" aria-pressed={modus === m} onClick={() => wechsleModus(m)}>
              {{ strecke: 'Strecke', aufgabe: 'Aufgabe', kreis: 'Regelkreis' }[m]}
            </button>
          ))}
        </div>
        <div className="rechts">
          {modus !== 'aufgabe' && (
            <button className="knopf merken" type="button" onClick={merken}>{ICON.merken}<span className="text">Kurve merken</span></button>
          )}
          <div className="thema" role="group" aria-label="Darstellung">
            {(['auto', 'hell', 'dunkel'] as const).map((t) => (
              <button key={t} type="button" aria-pressed={thema === t} onClick={() => setThema(t)} title={{ auto: 'Wie das System', hell: 'Hell', dunkel: 'Dunkel' }[t]} aria-label={{ auto: 'Wie das System', hell: 'Hell', dunkel: 'Dunkel' }[t]}>
                {ICON[t]}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="seite">
        <Wirkungsplan
          modus={modus} vorlage={vorlage} setVorlage={setVorlage}
          bloecke={bloecke} setBloecke={setBloecke}
          generator={generator} setGenerator={setGenerator}
          regler={regler} setRegler={setRegler}
          dauer={dauer} dauerManuell={dauerManuell !== null} setDauer={setDauerManuell}
          streckenwerte={streckenwerte}
        />

        <div className="raster">
          <section className="karte diagramm-karte" aria-label="Sprungantwort">
            <div className="diagramm-kopf">
              <div className="legende">
                <span><i style={{ background: 'var(--kurve-ein)' }} />{titelLegende[0]}</span>
                <span><i style={{ background: 'var(--akzent)' }} />{titelLegende[1]}</span>
              </div>
              <div className="rechts">
                {kreis && (
                  <label className="schalter-zeile"><input type="checkbox" className="schalter" checked={stellAn} onChange={(e) => setStellAn(e.target.checked)} /> Stellgröße y(t)</label>
                )}
                {modus !== 'aufgabe' && (
                  <label className="schalter-zeile"><input type="checkbox" className="schalter" checked={konstruktionAn} onChange={(e) => setKonstruktionAn(e.target.checked)} /> {kreis ? 'Toleranzband' : aw?.verfahren ?? 'Konstruktion'}</label>
                )}
              </div>
            </div>
            <Diagramm
              sim={sim} alte={alte} konstruktion={konstruktion} zeigeStell={kreis && stellAn}
              cursor={cursor} setCursor={setCursor}
              gerade={imAufgabe ? aufgabe.gerade : null}
              setGerade={(g) => aendereAufgabe({ gerade: g })}
              hilfen={!aw ? [] : aw.methode === 'IT' ? aw.konstruktion.slice(0, 1) : [
                { art: 'hilfslinie', t1: 0, x1: aw.x0, t2: sim.dauer, x2: aw.x0 },
                { art: 'hilfslinie', t1: 0, x1: aw.xEnde, t2: sim.dauer, x2: aw.xEnde },
              ]}
              zoom={zoom} setZoom={setZoom}
              yName={kreis ? 'w(t), x(t) in V' : 'y(t), x(t) in V'}
              beschreibung={kreis ? 'Führungssprungantwort des Regelkreises' : 'Sprungantwort der Strecke'}
            />
            <div className="diagramm-fuss">
              <span>{zoom ? `Ausschnitt ${zahl(zoom.von, 1)} bis ${zahl(zoom.bis, 1)} s` : 'Bereich aufziehen zum Vergrößern'}</span>
              {zoom && <button className="knopf leise" type="button" onClick={() => setZoom(null)}>Ganze Kurve</button>}
            </div>
          </section>

          <aside className="seitenspalte">
            {imAufgabe && aw && (
              <Ablesung
                aw={aw}
                eingaben={aufgabe.eingaben}
                setEingabe={(id, w) => aendereAufgabe({ eingaben: { ...aufgabe.eingaben, [id]: w } })}
                geprueft={aufgabe.geprueft} pruefen={() => aendereAufgabe({ geprueft: true })}
                loesung={aufgabe.loesung} setLoesung={(l) => aendereAufgabe({ loesung: l })}
                neu={() => { setAufgabe(neueAufgabeStand(vorlage)); setZoom(null) }}
                geradeMoeglich={geradeMoeglich}
                geradeAn={!!aufgabe.gerade}
                setGeradeAn={(an) => aendereAufgabe({ gerade: an ? startGerade(sim, aw.x0, aw.xEnde) : null })}
                ausGerade={ausDerGeraden}
                uebernehmen={() => {
                  const neu = { ...aufgabe.eingaben }
                  const f = aw.werte
                  for (const [id, v] of Object.entries(ausDerGeraden)) {
                    const k = f.find((w) => w.id === id)
                    if (k?.abfrage) neu[id] = zahl(v, k.stellen)
                  }
                  aendereAufgabe({ eingaben: neu, geprueft: false })
                }}
              />
            )}
            {modus === 'strecke' && aw && <Streckenkennwerte aw={aw} />}
            {kreis && kaw && <Kreiskennwerte k={kaw} kp={regler.pAn ? zahl(regler.kp, 2) : '–'} tn={regler.iAn ? `Tn = ${zahl(regler.tn, 1)} s` : 'ohne I-Anteil'} />}
            <Messung sim={sim} cursor={cursor} />
            {modus !== 'aufgabe' && (
              <GemerkteKurven
                liste={gemerktSichtbar}
                schalten={(id) => setGemerkt((g) => g.map((x) => (x.id === id ? { ...x, an: !x.an } : x)))}
                entfernen={(id) => setGemerkt((g) => g.filter((x) => x.id !== id))}
              />
            )}
          </aside>
        </div>
      </main>
    </>
  )
}
