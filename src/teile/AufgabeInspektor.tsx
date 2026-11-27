// Aufgabenbereich im Inspektor: Erkennen, Approximieren, Auslegen.
// Ueben: Pruefen und Loesung jederzeit. Klausur: erst "Abgeben", dann Punkte und Loesung.

import type { Aufgabe, Aufgabenart } from '../rechnen/aufgabe'
import { AUFGABENARTEN, FELDER_JE_TYP, FELDNAMEN, stimmt, typPunkte } from '../rechnen/aufgabe'
import type { Auswertung } from '../rechnen/auswertung'
import type { Approximation, Verfahren } from '../rechnen/approximation'
import { VERFAHREN } from '../rechnen/approximation'
import type { Einstellung, Regel, Streckendaten } from '../rechnen/einstellregel'
import { REGELN } from '../rechnen/einstellregel'
import { BLOCKARTEN, VORLAGEN } from '../rechnen/modell'
import { Rechenweg, Titel, Zeile } from './Inspektor'
import Symbol, { ICON } from './Symbol'
import { zahl } from './formate'

export type Stufe = 'ueben' | 'klausur'

/** Ein abgefragter Wert mit Sollwert und Toleranz. */
export interface Frage { id: string; bez: string; lang: string; einheit: string; stellen: number; wert: number; toleranz: number; bereich?: [number, number] }

/** Typen fuer das Erkennen mit Symbol. */
export const TYPEN: { id: string; name: string; pfad: string }[] = [
  { id: 'P', name: 'P', pfad: BLOCKARTEN.P.pfad },
  { id: 'PT1', name: 'P-T1', pfad: BLOCKARTEN.PT1.pfad },
  { id: 'PTn', name: 'P-Tn', pfad: BLOCKARTEN.PTn.pfad },
  { id: 'PTnTt', name: 'P-Tn-Tt', pfad: BLOCKARTEN.Tt.pfad },
  { id: 'PT2s', name: 'P-T2s', pfad: BLOCKARTEN.PT2s.pfad },
  { id: 'IT1', name: 'I-T1', pfad: BLOCKARTEN.I.pfad },
]

/** Regel samt Varianten als Satz, z. B. "Chien/Hrones/Reswick, ohne Überschwingen, Führung". */
export function regeltext(r: { regel: Regel; varianten: Record<string, string> }): string {
  const info = REGELN.find((x) => x.id === r.regel)!
  const v = info.varianten.map((x) => x.optionen.find((o) => o.id === (r.varianten[x.id] ?? x.optionen[0].id))!.name)
  return [info.name, ...v].join(', ')
}

/** Fragen der aktuellen Aufgabe (Erkennen: abhaengig vom gewaehlten Typ). */
export function fragenFuer(aufgabe: Aufgabe, aw: Auswertung, approx: Approximation[] | null, einstellung: Einstellung | null, typWahl: string | null): Frage[] {
  if (aufgabe.art === 'erkennen') {
    if (!typWahl) return []
    return FELDER_JE_TYP[typWahl].map((id) => {
      const echt = typPunkte(typWahl, aufgabe.vorlage) > 0 ? aw.werte.find((k) => k.id === id) : undefined
      const n = FELDNAMEN[id]
      return { id, bez: n.bez, lang: n.lang, einheit: n.einheit, stellen: echt?.stellen ?? 2, wert: echt?.wert ?? NaN, toleranz: echt?.toleranz ?? 0 }
    })
  }
  if (aufgabe.art === 'approximieren') {
    const ap = approx?.find((a) => a.verfahren === aufgabe.verfahren)
    return (ap?.werte ?? []).filter((w) => w.abfrage).map((w) => ({ id: w.id, bez: w.bez, lang: w.lang, einheit: w.einheit, stellen: w.stellen, wert: w.wert, toleranz: w.toleranz }))
  }
  if (!einstellung) return []
  const tol = (v: number) => Math.max(0.01, 0.03 * Math.abs(v))
  const f: Frage[] = [{ id: 'kpr', bez: 'KPR', lang: 'Proportionalbeiwert', einheit: '', stellen: 2, wert: einstellung.kp, toleranz: tol(einstellung.kp) }]
  if (Number.isFinite(einstellung.tn)) f.push({ id: 'tn', bez: 'TN', lang: 'Nachstellzeit', einheit: 's', stellen: 2, wert: einstellung.tn, toleranz: tol(einstellung.tn) })
  if (einstellung.tv > 0) f.push({ id: 'tv', bez: 'TV', lang: 'Vorhaltezeit', einheit: 's', stellen: 2, wert: einstellung.tv, toleranz: tol(einstellung.tv), bereich: einstellung.tvBereich })
  return f
}

export function frageStimmt(f: Frage, eingabe: string): boolean {
  if (f.bereich) {
    const v = Number(eingabe.trim().replace(',', '.'))
    return Number.isFinite(v) && v >= f.bereich[0] * 0.97 && v <= f.bereich[1] * 1.03
  }
  return stimmt(f, eingabe)
}

/** Blockschaltbild aus dem gewaehlten Typ und den eingetragenen Werten. */
export function Blockschaltbild({ typ, werte }: { typ: string; werte: Record<string, string> }) {
  const kette: { pfad: string; oben: string }[] = []
  const w = (id: string, bez: string, e = '') => (werte[id] ? `${bez} = ${werte[id]}${e ? ' ' + e : ''}` : bez)
  if (typ === 'P') kette.push({ pfad: BLOCKARTEN.P.pfad, oben: w('kps', 'KPS') })
  if (typ === 'PT1') kette.push({ pfad: BLOCKARTEN.PT1.pfad, oben: `${w('kps', 'KPS')}   ${w('t1', 'T1', 's')}` })
  if (typ === 'PTn') kette.push({ pfad: BLOCKARTEN.PTn.pfad, oben: `${w('kps', 'KPS')}   ${w('tu', 'Tu', 's')}   ${w('tg', 'Tg', 's')}` })
  if (typ === 'PTnTt') kette.push({ pfad: BLOCKARTEN.Tt.pfad, oben: 'Tt' }, { pfad: BLOCKARTEN.PTn.pfad, oben: `${w('kps', 'KPS')}   ${w('tu', 'Tu', 's')}   ${w('tg', 'Tg', 's')}` })
  if (typ === 'PT2s') kette.push({ pfad: BLOCKARTEN.PT2s.pfad, oben: `${w('kps', 'KPS')}   ${w('d', 'D')}   ${w('w0', 'ω₀', '1/s')}` })
  if (typ === 'IT1') kette.push({ pfad: BLOCKARTEN.PT1.pfad, oben: `KPS = 1   ${w('t1', 'T1', 's')}` }, { pfad: BLOCKARTEN.I.pfad, oben: w('kis', 'KIS', '1/s') })
  const breite = 70, abstand = 30, links = 34
  const gesamt = links + kette.length * breite + (kette.length - 1) * abstand + 34
  return (
    <svg viewBox={`0 0 ${gesamt} 96`} role="img" aria-label="Blockschaltbild">
      <text x="4" y="66" fontSize="10" fill="currentColor">y(t)</text>
      <text x={gesamt - 24} y="66" fontSize="10" fill="currentColor">x(t)</text>
      {kette.map((k, i) => {
        const x = links + i * (breite + abstand)
        return (
          <g key={i}>
            <path d={`M${x - (i ? abstand : links - 2)} 72H${x}M${x - 6} 68l6 4-6 4`} stroke="currentColor" fill="none" />
            <rect x={x} y={52} width={breite} height={40} rx={4} fill="none" stroke="currentColor" />
            <g transform={`translate(${x + 14} 58) scale(1.5)`}><path d="M3 2V17H26" stroke="currentColor" opacity="0.4" fill="none" /><path d={k.pfad} stroke="var(--blau)" strokeWidth="1.2" fill="none" /></g>
            <text x={x + breite / 2} y={44} fontSize="9" textAnchor="middle" fill="currentColor">{k.oben}</text>
          </g>
        )
      })}
      <path d={`M${links + kette.length * breite + (kette.length - 1) * abstand} 72H${gesamt - 4}M${gesamt - 10} 68l6 4-6 4`} stroke="currentColor" fill="none" />
    </svg>
  )
}

interface Props {
  art: Aufgabenart
  setArt: (a: Aufgabenart) => void
  stufe: Stufe
  aufgabe: Aufgabe
  aw: Auswertung
  approx: Approximation[] | null
  einstellung: Einstellung | null
  daten: Streckendaten | null
  eingaben: Record<string, string>
  setEingabe: (id: string, v: string) => void
  typWahl: string | null
  setTypWahl: (t: string) => void
  geprueft: boolean
  pruefen: () => void
  loesung: boolean
  setLoesung: (l: boolean) => void
  wahl: string
  setWahl: (w: string) => void
  neu: () => void
  geradeAn: boolean
  setGeradeAn: (an: boolean) => void
  ausGerade: Record<string, number>
  uebernehmen: () => void
  imKreis: () => void
}

export default function AufgabeInspektor(p: Props) {
  const klausur = p.stufe === 'klausur'
  const fragen = fragenFuer(p.aufgabe, p.aw, p.approx, p.einstellung, p.typWahl)
  const zeigen = p.geprueft || (!klausur && p.loesung)
  const richtigFelder = fragen.filter((f) => frageStimmt(f, p.eingaben[f.id] ?? '')).length
  const typP = p.art === 'erkennen' && p.typWahl ? typPunkte(p.typWahl, p.aufgabe.vorlage) : 0
  const maxP = p.art === 'erkennen' ? 1 + FELDER_JE_TYP[p.aufgabe.vorlage].length : fragen.length
  const punkte = (p.art === 'erkennen' ? typP : 0) + richtigFelder
  const ap = p.approx?.find((a) => a.verfahren === p.aufgabe.verfahren)
  const methodeGerade = p.aw.methode === 'PTn' || p.aw.methode === 'IT'
  const geradeText = Object.entries(p.ausGerade)
    .map(([id, v]) => { const f = fragen.find((x) => x.id === id); return f ? `${f.bez} = ${zahl(v, f.stellen)}${f.einheit ? ' ' + f.einheit : ''}` : '' })
    .filter(Boolean).join(', ')

  const auswahlNeu = p.art === 'erkennen'
    ? [['zufall', 'Zufälliger Typ'], ...Object.entries(VORLAGEN).map(([k, v]) => [k, v.name])]
    : p.art === 'approximieren'
      ? [['zufall', 'Zufälliges Verfahren'], ...VERFAHREN.map((v) => [v.id, v.name])]
      : [['zufall', 'Zufällige Regel'], ...REGELN.map((r) => [r.id, r.name])]

  const feldZeile = (f: Frage) => {
    const k = p.geprueft ? (frageStimmt(f, p.eingaben[f.id] ?? '') ? 'gut' : 'schlecht') : ''
    return (
      <div className="zeile" key={f.id}>
        <label className="l" htmlFor={'a-' + f.id}>{f.bez}<small>{f.lang}{zeigen && Number.isFinite(f.wert) ? ` · richtig: ${f.bereich ? `${zahl(f.bereich[0], 2)} … ${zahl(f.bereich[1], 2)}` : zahl(f.wert, f.stellen)}${f.einheit ? ' ' + f.einheit : ''}` : ''}</small></label>
        <span className="zahlfeld breit">
          <input id={'a-' + f.id} inputMode="decimal" autoComplete="off" className={k} value={p.eingaben[f.id] ?? ''} onChange={(e) => p.setEingabe(f.id, e.target.value)} disabled={klausur && p.geprueft} />
          {f.einheit && <span className="einheit">{f.einheit}</span>}
        </span>
        {p.geprueft ? <span className={'zeichen ' + k} aria-label={k === 'gut' ? 'richtig' : 'falsch'}>{k === 'gut' ? ICON.haken : ICON.kreuz}</span> : <span className="zeichen" />}
      </div>
    )
  }

  return (
    <>
      <div className="seg voll" role="group" aria-label="Aufgabenart">
        {AUFGABENARTEN.map((a) => <button key={a.id} type="button" aria-pressed={p.art === a.id} onClick={() => p.setArt(a.id)}>{a.name}</button>)}
      </div>

      {p.art === 'erkennen' && (
        <>
          <Titel>1 · STRECKENTYP</Titel>
          <div className="gruppe">
            <div className="typen">
              {TYPEN.map((t) => (
                <button key={t.id} type="button" aria-pressed={p.typWahl === t.id} disabled={klausur && p.geprueft}
                  className={zeigen && t.id === p.aufgabe.vorlage ? 'richtig' : ''} onClick={() => p.setTypWahl(t.id)}>
                  <Symbol pfad={t.pfad} />{t.name}
                </button>
              ))}
            </div>
          </div>
          <Titel>2 · PARAMETER</Titel>
          <div className="gruppe">
            {p.typWahl ? fragen.map(feldZeile) : <div className="zeile"><span className="l" style={{ color: 'var(--label-3)' }}>Erst den Streckentyp wählen</span></div>}
          </div>
          {p.typWahl && (
            <>
              <Titel>3 · BLOCKSCHALTBILD</Titel>
              <div className="gruppe"><div className="bsb"><Blockschaltbild typ={p.typWahl} werte={p.eingaben} /></div></div>
            </>
          )}
        </>
      )}

      {p.art === 'approximieren' && ap && (
        <>
          <Titel>AUFGABE</Titel>
          <div className="gruppe"><div className="gegeben">Approximieren Sie die Strecke aus der Sprungantwort nach dem Verfahren <b>{ap.name}</b>. Bedingung: {ap.bedingung}.</div></div>
          <Titel>DEINE WERTE</Titel>
          <div className="gruppe">{fragen.map(feldZeile)}</div>
        </>
      )}

      {p.art === 'auslegen' && p.aufgabe.regel && p.daten && (
        <>
          <Titel>GEGEBEN</Titel>
          <div className="gruppe">
            {p.daten.ausgleich ? (
              <>
                <Zeile l="KPS" w={zahl(p.daten.kps, 2)} />
                <Zeile l="Tu" w={zahl(p.daten.tu, 2)} einheit="s" />
                <Zeile l="Tg" w={zahl(p.daten.tg, 2)} einheit="s" />
                {p.aufgabe.regel.regel === 'kuhn' && <Zeile l="TΣ" klein="Summenzeitkonstante" w={zahl(p.daten.tsum, 2)} einheit="s" />}
                {p.aufgabe.regel.regel === 'preuss' && <Zeile l="n · T" klein="gleiche Zeitkonstanten" w={`${p.daten.n} × ${zahl(p.daten.T, 2)}`} einheit="s" />}
                {p.aufgabe.regel.regel === 'kompensation' && <Zeile l="Zeitkonstanten" klein="D = 0,71 vorgegeben" w={p.daten.zeitkonstanten.map((t) => zahl(t, 2)).join(' · ')} einheit="s" />}
              </>
            ) : (
              <>
                <Zeile l="KIS" w={zahl(p.daten.kis, 3)} einheit="1/s" />
                <Zeile l="TIS" w={zahl(p.daten.tis, 2)} einheit="s" />
                <Zeile l="T1 = Tu" w={zahl(p.daten.t1, 2)} einheit="s" />
              </>
            )}
          </div>
          <Titel>AUFGABE</Titel>
          <div className="gruppe"><div className="gegeben">Legen Sie einen <b>{p.aufgabe.regel.typ}-Regler</b> nach <b>{regeltext(p.aufgabe.regel)}</b> aus.</div></div>
          <Titel>DEINE WERTE</Titel>
          <div className="gruppe">{fragen.map(feldZeile)}</div>
        </>
      )}

      {!klausur && p.art !== 'auslegen' && methodeGerade && (p.art === 'erkennen' || p.aufgabe.verfahren === 'wtv' || p.aufgabe.verfahren === 'nT' || p.aufgabe.verfahren === 'pt3') && (
        <>
          <Titel>HILFE</Titel>
          <div className="gruppe">
            {p.geradeAn ? (
              <>
                <div className="zeile"><span className="l">Anfasser ziehen, bis die Gerade {p.aw.methode === 'IT' ? 'auf der Asymptote' : 'als Wendetangente'} liegt<small>{geradeText ? 'Aus deiner Geraden: ' + geradeText : ''}</small></span></div>
                <div className="zeile">
                  <button className="knopf" type="button" onClick={p.uebernehmen} disabled={!geradeText}>Übernehmen</button>
                  <button className="knopf leise" type="button" onClick={() => p.setGeradeAn(false)}>Gerade entfernen</button>
                </div>
              </>
            ) : (
              <div className="zeile"><button className="knopf" type="button" onClick={() => p.setGeradeAn(true)}>{p.aw.methode === 'IT' ? 'Asymptote anlegen' : 'Tangente anlegen'}</button></div>
            )}
          </div>
        </>
      )}

      <div className="knopfreihe">
        <button className="knopf haupt" type="button" onClick={p.pruefen} disabled={(klausur && p.geprueft) || (p.art === 'erkennen' && !p.typWahl)}>{klausur ? 'Abgeben' : 'Prüfen'}</button>
        {!klausur && <button className="knopf" type="button" onClick={() => p.setLoesung(!p.loesung)}>{p.loesung ? 'Lösung ausblenden' : 'Lösung'}</button>}
        {p.art === 'auslegen' && zeigen && <button className="knopf" type="button" onClick={p.imKreis}>Im Regelkreis ansehen</button>}
      </div>

      {p.geprueft && (
        <p className="fuss status" role="status" style={{ marginTop: 12 }}>
          <span className="punkte">{zahl(punkte, punkte % 1 ? 1 : 0)} von {maxP} Punkten</span>
          {p.art === 'erkennen' && <><br />{typP === 1 ? 'Streckentyp richtig.' : typP === 0.5 ? `Fast: Es war eine ${VORLAGEN[p.aufgabe.vorlage].name}.` : `Streckentyp falsch, es war eine ${VORLAGEN[p.aufgabe.vorlage].name}.`}</>}
          {!klausur && richtigFelder < fragen.length && <><br />Bis 10 % daneben zählt (beim Auslegen 3 %).</>}
        </p>
      )}

      {zeigen && (
        <>
          <Titel>LÖSUNG</Titel>
          <div className="gruppe">
            {p.art === 'erkennen' && <Rechenweg titel={`Rechenweg · ${p.aw.verfahren}`} zeilen={p.aw.rechenweg} />}
            {p.art === 'approximieren' && ap && <Rechenweg titel={`Rechenweg · ${ap.name}`} zeilen={[...p.aw.rechenweg.slice(0, 1), ...ap.rechenweg]} />}
            {p.art === 'auslegen' && p.einstellung && <Rechenweg titel="Rechenweg" zeilen={p.einstellung.formeln} />}
          </div>
        </>
      )}

      <Titel>NEUE AUFGABE</Titel>
      <div className="gruppe">
        <div className="zeile">
          <select value={p.wahl} onChange={(e) => p.setWahl(e.target.value)} aria-label="Art der neuen Aufgabe" style={{ flex: 1, maxWidth: 'none' }}>
            {auswahlNeu.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <button className="knopf" type="button" onClick={p.neu}>Neu</button>
        </div>
      </div>
      {klausur && <p className="fuss">Klausur: Raster wie auf Papier, keine Cursor, keine Messwerte. Ablesen mit t / tmax = lt / ltmax. Punkte und Lösung erst nach dem Abgeben.</p>}
    </>
  )
}

export type { Verfahren }
