import { useEffect, useMemo, useState } from 'react'
import type { Block, Generator, Regler } from './rechnen/modell'
import { ALLE_VORLAGEN, START_REGLER, VORLAGEN, automatischeDauer, bloeckeAus, glatt, neueId, steuerGenerator } from './rechnen/modell'
import type { Darstellung } from './teile/Regelkreisplan'
import { PRAXIS, VOLT } from './rechnen/groessen'
import type { GroessenId } from './rechnen/groessen'
import { Groesse } from './teile/groesse'
import { bloeckeFuer, leseReihe, messSimulation, sprungAus, vorschlag } from './rechnen/messdaten'
import MessdatenGruppe from './teile/Messdaten'
import type { Messung } from './teile/Messdaten'
import { simuliere } from './rechnen/simulation'
import type { Simulation } from './rechnen/simulation'
import { auswerten, auswertenKreis, auswertenStoerung, ausGerade } from './rechnen/auswertung'
import type { Konstruktion } from './rechnen/auswertung'
import { approximiere, VERFAHREN } from './rechnen/approximation'
import type { Verfahren } from './rechnen/approximation'
import { alsRegler, auslegen, schwingversuch, streckendaten } from './rechnen/einstellregel'
import type { Regel } from './rechnen/einstellregel'
import type { Aufgabe, Aufgabenart } from './rechnen/aufgabe'
import { neueApproxAufgabe, neueAufgabe, neueAuslegeAufgabe } from './rechnen/aufgabe'
import Diagramm from './teile/Diagramm'
import type { Cursor, Gerade, Zoom } from './teile/Diagramm'
import Wirkungsplan, { kurztext } from './teile/Wirkungsplan'
import type { Modus } from './teile/Wirkungsplan'
import { ApproxGruppe, BlockGruppe, EinstellregelGruppe, GemerktGruppe, KreisKennwerte, MessungGruppe, StoerKennwerte, StreckenKennwerte } from './teile/Inspektor'
import type { Gemerkt } from './teile/Inspektor'
import AufgabeInspektor, { fragenFuer } from './teile/AufgabeInspektor'
import type { Stufe } from './teile/AufgabeInspektor'
import Druckblatt from './teile/Druckblatt'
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
  typWahl: string | null
  geprueft: boolean
  loesung: boolean
  gerade: Gerade | null
}

const zufallAus = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)]
function erzeuge(art: Aufgabenart, wahl: string): Aufgabe {
  if (art === 'erkennen') return neueAufgabe(wahl === 'zufall' ? zufallAus(Object.keys(VORLAGEN)) : wahl)
  if (art === 'approximieren') return neueApproxAufgabe((wahl === 'zufall' ? zufallAus(VERFAHREN.map((v) => v.id)) : wahl) as Verfahren)
  return neueAuslegeAufgabe(Math.random, wahl === 'zufall' ? undefined : (wahl as Regel))
}
const frisch = (art: Aufgabenart, wahl = 'zufall'): Aufgabenstand => ({ aufgabe: erzeuge(art, wahl), eingaben: {}, typWahl: null, geprueft: false, loesung: false, gerade: null })

function startCursor(dauer: number, td: number): Cursor {
  const rest = dauer - td
  return { t1: Math.round((td + rest * 0.15) * 10) / 10, t2: Math.round((td + rest * 0.5) * 10) / 10 }
}

/** PI nach CHR (ohne Ueberschwingen, Fuehrung), damit der erste Blick auf den Regelkreis nicht instabil ist. */
function vorbelegterRegler(generator: Generator, bloecke: Block[]): Regler {
  const e = auslegen('chr', 'PI', { ueber: 'ohne', verhalten: 'fuehrung' }, streckendaten(bloecke, generator))
  return 'fehler' in e ? START_REGLER : { ...alsRegler(e, START_REGLER), kp: Math.round(e.kp * 100) / 100, tn: Math.round(e.tn * 10) / 10 }
}

export default function App() {
  const [modus, setModus] = useState<Modus>(startModus)
  const [vorlage, setVorlageRoh] = useState(START_VORLAGE)
  const [bloecke, setBloecke] = useState<Block[]>(() => bloeckeAus(VORLAGEN[START_VORLAGE]))
  const [generator, setGenerator] = useState<Generator>(VORLAGEN[START_VORLAGE].generator)
  const [regler, setRegler] = useState<Regler>(() => (startModus() === 'kreis' ? vorbelegterRegler(VORLAGEN[START_VORLAGE].generator, bloeckeAus(VORLAGEN[START_VORLAGE])) : START_REGLER))
  const [reglerVorbelegt, setReglerVorbelegt] = useState(() => startModus() === 'kreis')
  const [auswahl, setAuswahl] = useState<string>(() => (startModus() === 'kreis' ? 'regler' : 'gen'))
  const [darstellung, setDarstellungRoh] = useState<Darstellung>('einfach')
  // Geladene Messdaten ersetzen in der Ansicht Strecke die eigene Strecke
  const [messung, setMessung] = useState<Messung | null>(null)
  const [ladeFehler, setLadeFehler] = useState('')
  // Praxisbeispiel im Regelkreis: eigener Stand, damit "Allgemein" (V), Strecke und Aufgabe unberuehrt bleiben
  const [groesse, setGroesseRoh] = useState<GroessenId>('allg')
  const [praxisStand, setPraxisStand] = useState<{ bloecke: Block[]; generator: Generator; regler: Regler } | null>(null)
  // Stoergroesse z, 0 = aus; ohne eigenen Zeitpunkt nach dem Einschwingen
  const [zHoehe, setZHoehe] = useState(0)
  const [zZeit, setZZeit] = useState<number | null>(null)
  const [dauerManuell, setDauerManuell] = useState<number | null>(null)
  const [zoom, setZoom] = useState<Zoom | null>(null)
  const [konstruktionAn, setKonstruktionAn] = useState(true)
  const [stellAn, setStellAn] = useState(false)
  const [gemerkt, setGemerkt] = useState<Gemerkt[]>([])
  const [approxWahl, setApproxWahl] = useState<Verfahren | null>(null)
  const [thema, setThema] = useState<Thema>(themaLesen)
  const [themaGewaehlt, setThemaGewaehlt] = useState(false)
  const [druck, setDruck] = useState(false)

  // Aufgaben: je Art ein eigener Stand, damit das Umschalten nichts verwirft
  const [art, setArt] = useState<Aufgabenart>('erkennen')
  const [stufe, setStufe] = useState<Stufe>('ueben')
  const [wahl, setWahl] = useState<Record<Aufgabenart, string>>({ erkennen: 'zufall', approximieren: 'zufall', auslegen: 'zufall' })
  const [staende, setStaende] = useState<Partial<Record<Aufgabenart, Aufgabenstand>>>(() => (startModus() === 'aufgabe' ? { erkennen: frisch('erkennen') } : {}))
  const stand = staende[art] ?? null
  const aendereStand = (teil: Partial<Aufgabenstand>) => setStaende((s) => (s[art] ? { ...s, [art]: { ...s[art]!, ...teil } } : s))
  useEffect(() => {
    if (modus === 'aufgabe' && !staende[art]) setStaende((s) => ({ ...s, [art]: frisch(art, wahl[art]) }))
  }, [modus, art]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { themaSetzen(thema, themaGewaehlt) }, [thema, themaGewaehlt])

  const setVorlage = (v: string) => {
    setVorlageRoh(v)
    setBloecke(bloeckeAus(ALLE_VORLAGEN[v]))
    setGenerator(ALLE_VORLAGEN[v].generator)
    setDauerManuell(null)
    setZoom(null)
    setGemerkt([])
    setApproxWahl(null)
    if (modus !== 'kreis') setAuswahl('gen')
  }

  const wechsleModus = (m: Modus) => {
    if (m === 'kreis' && !reglerVorbelegt) {
      setReglerVorbelegt(true)
      setRegler(vorbelegterRegler(generator, bloecke))
    }
    if (m === 'kreis') setAuswahl('regler')
    else if (auswahl === 'regler') setAuswahl('gen')
    setModus(m)
    setZoom(null)
    history.replaceState(null, '', m === 'strecke' ? location.pathname : '#' + m)
  }

  const setDarstellung = (d: Darstellung) => {
    setDarstellungRoh(d)
    setAuswahl(d === 'steuer' ? 'steuerglied' : 'regler')
    setZoom(null)
  }

  const setGroesse = (g: GroessenId) => {
    setGroesseRoh(g)
    if (g === 'allg') setPraxisStand(null)
    else {
      const p = PRAXIS[g]
      setPraxisStand({ bloecke: p.bloecke.map((b) => ({ ...b, id: neueId() })), generator: { amp: p.sollwert, offset: 0, td: 0 }, regler: p.regler })
    }
    setZHoehe(0)
    setZZeit(null)
    setDauerManuell(null)
    setZoom(null)
    setGemerkt((l) => l.filter((x) => !x.sim.geschlossen))
    setAuswahl(darstellung === 'steuer' ? 'steuerglied' : 'regler')
  }
  const praxis = modus === 'kreis' && groesse !== 'allg' ? PRAXIS[groesse] : null
  const ps = praxis ? praxisStand : null
  // Was im Regelkreis gerade gilt: das Praxisbeispiel oder die eigene Strecke
  const kBloecke = ps?.bloecke ?? bloecke
  const kGenerator = ps?.generator ?? generator
  const kRegler = ps?.regler ?? regler
  const setKBloecke = (b: Block[]) => (ps ? setPraxisStand({ ...ps, bloecke: b }) : setBloecke(b))
  const setKGenerator = (g: Generator) => (ps ? setPraxisStand({ ...ps, generator: g }) : setGenerator(g))
  const setKRegler = (r: Regler) => (ps ? setPraxisStand({ ...ps, regler: r }) : setRegler(r))
  const einheit = praxis?.einheit ?? VOLT

  /** Eine oder zwei Dateien: Namen mit "y" vorn sind die Stellgroesse */
  const ladeDateien = async (dateien: File[]) => {
    const gelesen: { name: string; reihe: Exclude<ReturnType<typeof leseReihe>, { fehler: string }> }[] = []
    for (const d of dateien.slice(0, 2)) {
      const reihe = leseReihe(await d.text())
      if ('fehler' in reihe) { setLadeFehler(`${d.name}: ${reihe.fehler}`); return }
      gelesen.push({ name: d.name, reihe })
    }
    const y = gelesen.find((g) => /^y/i.test(g.name)) ?? (gelesen.length === 2 ? gelesen.find((g) => new Set(g.reihe.v).size <= 3) : undefined)
    const x = gelesen.find((g) => g !== y)
    const nurY = !x && y && messung
    if (!x && !nurY) { setLadeFehler('Bitte zuerst die Datei mit der Regelgröße x laden.'); return }
    setLadeFehler('')
    setMessung(nurY ? { ...messung, y } : { x: x!, y: y ?? null, hand: { amp: 1, offset: 0, td: 0 }, art: null, glatt: false })
    setZoom(null)
    setGemerkt([])
    setApproxWahl(null)
  }
  const mess = modus === 'strecke' ? messung : null
  const messSim = useMemo(
    () => (mess ? messSimulation(mess.x.reihe, mess.y?.reihe ?? null, mess.y ? sprungAus(mess.y.reihe) : mess.hand, mess.glatt) : null),
    [mess],
  )
  const messVorschlag = useMemo(() => (messSim ? vorschlag(messSim) : 'PTn'), [messSim])
  const messBloecke = useMemo(() => (messSim ? bloeckeFuer(mess?.art ?? messVorschlag, messSim) : null), [messSim, mess?.art, messVorschlag])

  // ---------- Rechnen ----------
  // Steuerung: Ansicht Regelkreis, gerechnet wird aber die offene Strecke
  const steuern = modus === 'kreis' && darstellung === 'steuer'
  const kreis = modus === 'kreis' && !steuern
  const aufgabeAktiv = modus === 'aufgabe' && stand
  const aktBloecke = aufgabeAktiv ? stand.aufgabe.bloecke : messBloecke ?? kBloecke
  const aktGenerator = aufgabeAktiv ? stand.aufgabe.generator : messSim?.generator ?? kGenerator
  const simGenerator = useMemo(() => (steuern ? steuerGenerator(aktBloecke, aktGenerator) : aktGenerator), [steuern, aktBloecke, aktGenerator])
  const basisDauer = praxis ? praxis.dauer : automatischeDauer(aktBloecke, aktGenerator, kreis)
  const stoerZeit = zZeit ?? basisDauer
  const gestoert = modus === 'kreis' && zHoehe !== 0
  const dauer = messSim ? messSim.dauer : !aufgabeAktiv && dauerManuell ? dauerManuell : gestoert ? (praxis ? stoerZeit + basisDauer : glatt(stoerZeit + basisDauer)) : basisDauer
  const stoerung = useMemo(() => (gestoert ? { hoehe: zHoehe, zeit: stoerZeit } : undefined), [gestoert, zHoehe, stoerZeit])

  const sim = useMemo(
    () => messSim ?? simuliere({ generator: simGenerator, bloecke: aktBloecke, regler: kreis ? kRegler : null, dauer, stoerung }),
    [messSim, simGenerator, aktBloecke, kreis, kRegler, dauer, stoerung],
  )
  // Lauf ohne z: Fuehrungskennwerte bleiben von der Stoerung unberuehrt
  const simOhne = useMemo(
    () => (stoerung ? simuliere({ generator: simGenerator, bloecke: aktBloecke, regler: kreis ? kRegler : null, dauer }) : sim),
    [stoerung, sim, simGenerator, aktBloecke, kreis, kRegler, dauer],
  )
  const staw = useMemo(() => (stoerung && stoerung.zeit < dauer ? auswertenStoerung(sim, simOhne, stoerung.zeit) : null), [stoerung, sim, simOhne, dauer])
  const aw = useMemo(() => auswerten(kreis ? simuliere({ generator: aktGenerator, bloecke: aktBloecke, regler: null }) : sim, aktBloecke), [kreis, sim, aktGenerator, aktBloecke])
  const kaw = useMemo(() => (kreis ? auswertenKreis(simOhne) : null), [kreis, simOhne])
  const approxNoetig = modus !== 'kreis' && aw.methode === 'PTn' && (modus === 'strecke' || stand?.aufgabe.art === 'approximieren')
  const approx = useMemo(() => (approxNoetig ? approximiere(sim, aktBloecke) : null), [approxNoetig, sim, aktBloecke])
  const daten = useMemo(() => {
    if (kreis) return streckendaten(kBloecke, kGenerator)
    if (aufgabeAktiv && stand.aufgabe.art === 'auslegen') return streckendaten(stand.aufgabe.bloecke, stand.aufgabe.generator)
    return null
  }, [kreis, kBloecke, kGenerator, aufgabeAktiv, stand?.aufgabe]) // eslint-disable-line react-hooks/exhaustive-deps
  const einstellung = useMemo(() => {
    if (!aufgabeAktiv || stand.aufgabe.art !== 'auslegen' || !daten || !stand.aufgabe.regel) return null
    const r = stand.aufgabe.regel
    const krit = r.regel === 'zn' ? schwingversuch(stand.aufgabe.bloecke) : null
    const e = auslegen(r.regel, r.typ, r.varianten, daten, { kkrit: krit?.kkrit, tkrit: krit?.tkrit })
    return 'fehler' in e ? null : e
  }, [aufgabeAktiv, stand?.aufgabe, daten]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Aufgabe ----------
  const klausur = modus === 'aufgabe' && stufe === 'klausur'
  const zeigeLoesung = !!aufgabeAktiv && (stand.geprueft || (stand.loesung && !klausur))
  const ausDerGeraden = aufgabeAktiv && stand.gerade ? ausGerade(aw.methode, aw, stand.gerade.p1, stand.gerade.p2) : {}
  const startGerade = (): Gerade => {
    const td = sim.generator.td, rest = sim.dauer - td
    return { p1: { t: td + rest * 0.1, x: aw.x0 + 0.15 * (aw.xEnde - aw.x0) }, p2: { t: td + rest * 0.45, x: aw.x0 + 0.85 * (aw.xEnde - aw.x0) } }
  }

  // Ersatzstrecke einer Approximation gestrichelt ueber die Kurve
  const ersatzVerfahren = modus === 'strecke' ? approxWahl : aufgabeAktiv && stand.aufgabe.art === 'approximieren' && zeigeLoesung ? stand.aufgabe.verfahren ?? null : null
  const ersatz: Simulation | null = useMemo(() => {
    const a = approx?.find((x) => x.verfahren === ersatzVerfahren)
    if (!a || !a.ersatz.length) return null
    const e = simuliere({ generator: aktGenerator, bloecke: a.ersatz, regler: null, dauer })
    // eine Messung beginnt nicht unbedingt bei KPS * Offset: Ersatzkurve auf ihren Anfang legen
    const versatz = messSim ? messSim.aus[0] - e.aus[0] : 0
    return versatz ? { ...e, aus: e.aus.map((x) => x + versatz) } : e
  }, [approx, ersatzVerfahren, aktGenerator, dauer, messSim])

  const [cursor, setCursor] = useState<Cursor>(() => startCursor(dauer, aktGenerator.td))
  const aufgabeId = aufgabeAktiv ? stand.aufgabe : null
  useEffect(() => { setCursor(startCursor(dauer, aktGenerator.td)) }, [modus, vorlage, aufgabeId, groesse, messung?.x, messung?.y]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setCursor((c) => (c.t1 > dauer || c.t2 > dauer ? startCursor(dauer, aktGenerator.td) : c)) }, [dauer, aktGenerator.td])

  // ---------- Diagramm ----------
  let konstruktion: Konstruktion[] = (kreis ? kaw?.konstruktion : aw.konstruktion) ?? []
  if (modus === 'aufgabe' && (!zeigeLoesung || stand?.aufgabe.art === 'auslegen')) konstruktion = []
  if (steuern || (modus !== 'aufgabe' && !konstruktionAn)) konstruktion = []
  if (stoerung && staw) konstruktion = [...konstruktion, { art: 'hilfslinie', t1: stoerung.zeit, x1: 0, t2: stoerung.zeit, x2: simOhne.generator.offset + (steuern ? kGenerator.amp : simOhne.generator.amp) }]
  const alte = modus === 'aufgabe' || steuern || mess ? [] : gemerkt.filter((g) => g.an && g.sim.geschlossen === kreis).map((g) => g.sim)

  const merken = () => {
    const text = kreis
      ? [kRegler.pAn ? `KPR ${zahl(kRegler.kp, 2)}` : '', kRegler.iAn ? `TN ${zahl(kRegler.tn, 1)} s` : '', kRegler.dAn ? `TV ${zahl(kRegler.tv, 1)} s` : '', stoerung ? `z ${zahl(zHoehe, 2)} ${einheit.y}` : ''].filter(Boolean).join(' · ')
      : kBloecke.map(kurztext).join(' → ')
    setGemerkt((g) => [{ id: Date.now(), sim, name: `Lauf ${g.length + 1}`, text, an: true }, ...g].slice(0, 4))
  }

  const neueAufgabeJetzt = () => { setStaende((s) => ({ ...s, [art]: frisch(art, wahl[art]) })); setZoom(null) }
  const imKreis = () => {
    if (!stand || !einstellung) return
    setBloecke(stand.aufgabe.bloecke.map((b) => ({ ...b })))
    setGenerator(stand.aufgabe.generator)
    setRegler(alsRegler(einstellung, START_REGLER))
    setReglerVorbelegt(true)
    setDauerManuell(null)
    setZHoehe(0)
    setGroesseRoh('allg')
    setPraxisStand(null)
    setAuswahl('regler')
    setModus('kreis')
    history.replaceState(null, '', '#kreis')
  }

  const legende = kreis ? ['Sollwert w(t)', 'Regelgröße x(t)'] : ['Stellgröße y(t)', 'Regelgröße x(t)']
  const achse = !praxis ? (kreis ? 'w(t), x(t) in V' : 'y(t), x(t) in V')
    : kreis ? `w(t), x(t) in ${einheit.x} · y(t) in ${einheit.y}` : `x(t) in ${einheit.x} · y(t) in ${einheit.y}`
  const schalteGemerkt = (id: number) => setGemerkt((g) => g.map((x) => (x.id === id ? { ...x, an: !x.an } : x)))
  const entferneGemerkt = (id: number) => setGemerkt((g) => g.filter((x) => x.id !== id))

  return (
    <Groesse.Provider value={praxis ? groesse : 'allg'}>
      <header className="leiste">
        <h1>Regelstrecke</h1>
        <div className="mitte">
          <div className="seg" role="group" aria-label="Ansicht">
            {(['strecke', 'aufgabe', 'kreis'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={modus === m} onClick={() => wechsleModus(m)}>
                {{ strecke: 'Strecke', aufgabe: 'Aufgabe', kreis: 'Regelkreis' }[m]}
              </button>
            ))}
          </div>
        </div>
        <div className="rechts">
          {modus === 'aufgabe'
            ? <button className="ikon" type="button" onClick={() => setDruck(true)} title="Aufgabenblatt drucken" aria-label="Aufgabenblatt drucken">{ICON.drucken}</button>
            : !steuern && !mess && <button className="ikon" type="button" onClick={merken} title="Kurve merken" aria-label="Kurve merken">{ICON.merken}</button>}
          <button
            className="ikon" type="button"
            onClick={() => { setThema(thema === 'dunkel' ? 'hell' : 'dunkel'); setThemaGewaehlt(true) }}
            title={thema === 'dunkel' ? 'Hell einschalten' : 'Dunkel einschalten'} aria-label={thema === 'dunkel' ? 'Hell einschalten' : 'Dunkel einschalten'}
          >{thema === 'dunkel' ? ICON.sonne : ICON.mond}</button>
        </div>
      </header>

      <div className="koerper">
        <main className="inhalt">
          <Wirkungsplan
            modus={modus} vorlage={vorlage} setVorlage={setVorlage} ohneVorlage={modus === 'aufgabe'}
            bloecke={modus === 'kreis' ? kBloecke : bloecke} setBloecke={(b) => { if (modus === 'kreis') setKBloecke(b); else setBloecke(b); setApproxWahl(null) }}
            generator={aktGenerator} regler={kRegler} groesse={groesse} setGroesse={setGroesse}
            auswahl={auswahl} setAuswahl={setAuswahl}
            darstellung={darstellung} setDarstellung={setDarstellung} stoerhoehe={zHoehe}
            messung={mess ? { x: mess.x.name, y: mess.y?.name ?? null } : null} ladeDateien={ladeDateien} ladeFehler={ladeFehler}
            raetsel={stand?.aufgabe.art === 'auslegen' ? 'Strecke (Werte gegeben)' : 'Strecke'}
          />

          <section className="diagramm-flaeche" aria-label="Sprungantwort">
            <div className="dia-kopf">
              <div className="legende">
                <span><i style={{ background: 'var(--kurve-ein)' }} />{legende[0]}{mess && !mess.y ? ' (angenommen)' : ''}</span>
                <span><i style={{ background: 'var(--blau)' }} />{legende[1]}</span>
                {ersatz && <span><i style={{ background: 'var(--label)' }} />Ersatzstrecke</span>}
                {stoerung && <span>z = {zahl(stoerung.hoehe, 2)} {einheit.y} ab {zahl(stoerung.zeit, 1)} s</span>}
              </div>
              <div className="rechts">
                {kreis && <label className="haken-zeile"><input type="checkbox" checked={stellAn} onChange={(e) => setStellAn(e.target.checked)} /> Stellgröße y(t)</label>}
                {modus !== 'aufgabe' && !steuern && <label className="haken-zeile"><input type="checkbox" checked={konstruktionAn} onChange={(e) => setKonstruktionAn(e.target.checked)} /> {kreis ? 'Toleranzband' : aw.verfahren}</label>}
                {modus === 'aufgabe' && (
                  <div className="seg klein" role="group" aria-label="Stufe">
                    <button type="button" aria-pressed={stufe === 'ueben'} onClick={() => setStufe('ueben')}>Üben</button>
                    <button type="button" aria-pressed={stufe === 'klausur'} onClick={() => { setStufe('klausur'); setZoom(null); aendereStand({ gerade: null, loesung: false }) }}>Klausur</button>
                  </div>
                )}
              </div>
            </div>
            <Diagramm
              sim={sim} alte={alte} konstruktion={konstruktion} zeigeStell={kreis && stellAn} ersatz={ersatz}
              cursor={cursor} setCursor={setCursor}
              gerade={aufgabeAktiv && !klausur ? stand.gerade : null}
              setGerade={(g) => aendereStand({ gerade: g })}
              hilfen={steuern ? [] : aw.methode === 'IT' ? aw.konstruktion.slice(0, 1) : [
                { art: 'hilfslinie', t1: 0, x1: aw.x0, t2: sim.dauer, x2: aw.x0 },
                { art: 'hilfslinie', t1: 0, x1: aw.xEnde, t2: sim.dauer, x2: aw.xEnde },
              ]}
              zoom={zoom} setZoom={setZoom} papier={klausur}
              yName={achse}
              beschreibung={kreis ? 'Führungssprungantwort des Regelkreises' : steuern ? 'Sprungantwort der Steuerung' : 'Sprungantwort der Strecke'}
            />
            <div className="dia-fuss">
              <span>{klausur ? 'Klausur: ablesen wie auf Papier' : zoom ? `Ausschnitt ${zahl(zoom.von, 1)} bis ${zahl(zoom.bis, 1)} s` : 'Bereich aufziehen zum Vergrößern'}</span>
              {zoom && !klausur && <button className="knopf leise" type="button" onClick={() => setZoom(null)}>Ganze Kurve</button>}
            </div>
          </section>
        </main>

        <aside className="inspektor" aria-label="Inspektor">
          {modus === 'strecke' && (
            <>
              {mess ? <MessdatenGruppe m={mess} aendern={(m) => { setMessung(m); setApproxWahl(null); setZoom(null) }} vorschlag={messVorschlag} /> : <BlockGruppe
                auswahl={auswahl} setAuswahl={setAuswahl} bloecke={bloecke} setBloecke={(b) => { setBloecke(b); setApproxWahl(null) }}
                generator={generator} setGenerator={setGenerator} regler={regler} setRegler={setRegler}
                dauer={dauer} dauerManuell={dauerManuell !== null} setDauer={setDauerManuell}
              />}
              <StreckenKennwerte aw={aw} />
              {approx && <ApproxGruppe liste={approx} gewaehlt={approxWahl} setGewaehlt={setApproxWahl} />}
              <MessungGruppe sim={sim} cursor={cursor} />
              <GemerktGruppe liste={mess ? [] : gemerkt.filter((g) => !g.sim.geschlossen)} schalten={schalteGemerkt} entfernen={entferneGemerkt} />
            </>
          )}
          {kreis && kaw && daten && (
            <>
              <BlockGruppe
                auswahl={auswahl} setAuswahl={setAuswahl} bloecke={kBloecke} setBloecke={setKBloecke}
                generator={kGenerator} setGenerator={setKGenerator} regler={kRegler} setRegler={setKRegler}
                dauer={dauer} dauerManuell={dauerManuell !== null} setDauer={setDauerManuell} imKreis
                stoerung={{ hoehe: zHoehe, zeit: stoerZeit }} setZHoehe={setZHoehe} setZZeit={setZZeit}
              />
              <EinstellregelGruppe regler={kRegler} setRegler={setKRegler} daten={daten} bloecke={kBloecke} />
              <KreisKennwerte k={kaw} />
              {staw && !kaw.instabil && <StoerKennwerte s={staw} />}
              <MessungGruppe sim={sim} cursor={cursor} />
              <GemerktGruppe liste={gemerkt.filter((g) => g.sim.geschlossen)} schalten={schalteGemerkt} entfernen={entferneGemerkt} />
            </>
          )}
          {steuern && (
            <>
              <BlockGruppe
                auswahl={auswahl} setAuswahl={setAuswahl} bloecke={kBloecke} setBloecke={setKBloecke}
                generator={kGenerator} setGenerator={setKGenerator} regler={kRegler} setRegler={setKRegler}
                dauer={dauer} dauerManuell={dauerManuell !== null} setDauer={setDauerManuell} imKreis
                stoerung={{ hoehe: zHoehe, zeit: stoerZeit }} setZHoehe={setZHoehe} setZZeit={setZZeit}
              />
              <p className="fuss">{kBloecke.some((b) => b.art === 'I') ? 'Eine I-Strecke lässt sich ohne Rückführung nicht steuern: x läuft davon.' : 'Ohne Rückführung: Die Stellgröße ist fest, x wird nicht mit w verglichen.'}</p>
              {staw && <StoerKennwerte s={staw} steuerung />}
              <MessungGruppe sim={sim} cursor={cursor} />
            </>
          )}
          {aufgabeAktiv && (
            <>
              <AufgabeInspektor
                art={art} setArt={setArt} stufe={stufe}
                aufgabe={stand.aufgabe} aw={aw} approx={approx} einstellung={einstellung} daten={daten}
                eingaben={stand.eingaben} setEingabe={(id, v) => aendereStand({ eingaben: { ...stand.eingaben, [id]: v } })}
                typWahl={stand.typWahl} setTypWahl={(t) => aendereStand({ typWahl: t, geprueft: false })}
                geprueft={stand.geprueft} pruefen={() => aendereStand({ geprueft: true })}
                loesung={stand.loesung} setLoesung={(l) => aendereStand({ loesung: l })}
                wahl={wahl[art]} setWahl={(w) => setWahl((x) => ({ ...x, [art]: w }))} neu={neueAufgabeJetzt}
                geradeAn={!!stand.gerade} setGeradeAn={(an) => aendereStand({ gerade: an ? startGerade() : null })}
                ausGerade={ausDerGeraden}
                uebernehmen={() => {
                  const neu = { ...stand.eingaben }
                  for (const [id, v] of Object.entries(ausDerGeraden)) neu[id] = zahl(v, 2)
                  aendereStand({ eingaben: neu, geprueft: false })
                }}
                imKreis={imKreis}
              />
              {!klausur && stand.aufgabe.art !== 'auslegen' && <MessungGruppe sim={sim} cursor={cursor} />}
            </>
          )}
        </aside>
      </div>

      {druck && aufgabeAktiv && (
        <Druckblatt
          aufgabe={stand.aufgabe} sim={sim} aw={aw}
          approx={approx?.find((a) => a.verfahren === stand.aufgabe.verfahren) ?? null}
          einstellung={einstellung} daten={daten}
          fragen={fragenFuer(stand.aufgabe, aw, approx, einstellung, stand.aufgabe.art === 'erkennen' ? stand.aufgabe.vorlage : null)}
          schliessen={() => setDruck(false)}
        />
      )}
    </Groesse.Provider>
  )
}
