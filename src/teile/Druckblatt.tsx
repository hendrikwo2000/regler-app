// Aufgabenblatt zum Drucken: Kurve auf Karopapier wie in der Klausur,
// Antwortfelder, auf Seite 2 die Loesung mit Konstruktion und Rechenweg.

import type { Aufgabe } from '../rechnen/aufgabe'
import type { Auswertung, Konstruktion } from '../rechnen/auswertung'
import type { Approximation } from '../rechnen/approximation'
import type { Einstellung, Streckendaten } from '../rechnen/einstellregel'
import type { Simulation } from '../rechnen/simulation'
import type { Frage } from './AufgabeInspektor'
import { regeltext } from './AufgabeInspektor'
import { zahl } from './formate'

interface Props {
  aufgabe: Aufgabe
  sim: Simulation
  aw: Auswertung
  approx: Approximation | null
  einstellung: Einstellung | null
  daten: Streckendaten | null
  fragen: Frage[]
  schliessen: () => void
}

const glatt = (w: number, n: number) => [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100].find((x) => w / x <= n) || 200

function Kurve({ sim, konstruktion }: { sim: Simulation; konstruktion: Konstruktion[] }) {
  // Zeitachse bis zum Einschwingen (mal 1,5), Raster: fuenf kleine Kaestchen je glattem Schritt
  const x0 = sim.aus[0], xE = sim.aus[sim.aus.length - 1]
  let tS = sim.t[sim.t.length - 1]
  for (let i = sim.aus.length - 1; i >= 0; i--) if (Math.abs(sim.aus[i] - xE) > 0.01 * Math.abs(xE - x0)) { tS = sim.t[i]; break }
  const st = glatt(Math.min(sim.dauer, tS * 1.5), 10)
  const T = Math.min(Math.ceil(sim.dauer / st) * st, Math.ceil((tS * 1.5) / st) * st)
  const oben = Math.max(...sim.aus, ...sim.ein) * 1.1
  const unten = Math.min(0, ...sim.aus)
  const ys = glatt(oben - unten, 6), hi = Math.ceil(oben / ys) * ys, lo = Math.floor(unten / ys) * ys
  const ml = 14, mt = 4, pw = 160, ph = 92
  const sx = (t: number) => ml + (t / T) * pw, sy = (v: number) => mt + (1 - (v - lo) / (hi - lo)) * ph
  const nt = Math.round(T / st) * 5, ny = Math.round((hi - lo) / ys) * 5
  const sicht = sim.t.map((_, i) => i).filter((i) => sim.t[i] <= T)
  const pfad = (k: number[]) => sicht.map((i, j) => (j ? 'L' : 'M') + sx(sim.t[i]).toFixed(2) + ' ' + sy(k[i]).toFixed(2)).join('')
  const ts: number[] = [], vs: number[] = []
  for (let t = 0; t <= T + 1e-9; t += st) ts.push(t)
  for (let v = lo; v <= hi + 1e-9; v += ys) vs.push(v)
  return (
    <svg viewBox="0 0 180 110">
      {Array.from({ length: nt + 1 }, (_, i) => <line key={'a' + i} className={i % 5 ? 'karo' : 'karo2'} x1={ml + (i * pw) / nt} x2={ml + (i * pw) / nt} y1={mt} y2={mt + ph} />)}
      {Array.from({ length: ny + 1 }, (_, i) => <line key={'b' + i} className={i % 5 ? 'karo' : 'karo2'} x1={ml} x2={ml + pw} y1={mt + (i * ph) / ny} y2={mt + (i * ph) / ny} />)}
      <line className="achse-p" x1={ml} x2={ml + pw} y1={sy(Math.max(lo, 0))} y2={sy(Math.max(lo, 0))} />
      <line className="achse-p" x1={ml} x2={ml} y1={mt} y2={mt + ph} />
      {ts.map((t) => <text key={'t' + t} className="t" x={sx(t)} y={mt + ph + 4.5} textAnchor="middle">{zahl(t, Number.isInteger(st) ? 0 : 1)}</text>)}
      {vs.map((v) => <text key={'v' + v} className="t" x={ml - 2} y={sy(v) + 1.2} textAnchor="end">{zahl(v, ys < 0.5 ? 2 : ys < 1 ? 1 : 0)}</text>)}
      <text className="t" x={ml + pw} y={mt + ph + 9} textAnchor="end">t in s</text>
      <text className="t" x={ml + 1.5} y={mt + 4}>y(t), x(t) in V</text>
      <path className="ein" d={pfad(sim.ein)} />
      <path className="aus" d={pfad(sim.aus)} />
      {konstruktion.map((k, i) => (k.art === 'gerade' || k.art === 'hilfslinie')
        ? <line key={'k' + i} className={k.art === 'gerade' ? 'ger' : 'hilf'} x1={sx(Math.min(k.t1, T))} y1={sy(k.x1)} x2={sx(Math.min(k.t2, T))} y2={sy(k.x2)} />
        : null)}
    </svg>
  )
}

export default function Druckblatt(p: Props) {
  const a = p.aufgabe
  const titel = a.art === 'erkennen' ? 'Streckenidentifikation' : a.art === 'approximieren' ? 'Streckenapproximation' : 'Regelgliedauslegung'
  const kopf = (zusatz: string) => (
    <div className="kopf">
      <span><b>{titel} · {zusatz}</b><br />LF8 · Hilfsmittel: Taschenrechner, Lineal, Geodreieck, Formelsammlung</span>
      <span>Name: ______________________<br />Datum: ____________</span>
    </div>
  )
  const zeilen = (n: number) => Array.from({ length: n }, (_, i) => <div className="linien" key={i} />)
  const tabelle = (felder: { bez: string; einheit: string }[]) => (
    <table><tbody>
      {Array.from({ length: Math.ceil(felder.length / 2) }, (_, i) => (
        <tr key={i}>{felder.slice(i * 2, i * 2 + 2).map((f) => <td key={f.bez} style={{ width: '50%' }}>{f.bez} =</td>)}</tr>
      ))}
    </tbody></table>
  )
  const loesung = a.art === 'erkennen' ? p.aw.rechenweg : a.art === 'approximieren' ? (p.approx?.rechenweg ?? []) : (p.einstellung?.formeln ?? [])

  return (
    <div className="druck-huelle" role="dialog" aria-label="Aufgabenblatt">
      <div className="druck-leiste">
        <button className="knopf" type="button" onClick={p.schliessen}>Schließen</button>
        <button className="knopf haupt" type="button" onClick={() => window.print()}>Drucken</button>
        <span style={{ color: '#666' }}>Seite 2 enthält die Lösung</span>
      </div>

      <section className="blatt">
        {kopf('Aufgabe')}
        {a.art === 'erkennen' && (
          <>
            <h3>Aufgabe</h3>
            <p>Identifizieren Sie die Strecke aus der nachfolgenden Sprungantwort mit allen notwendigen Parametern und zeichnen Sie ein Blockschaltbild.</p>
            <Kurve sim={p.sim} konstruktion={[]} />
            <h3>Streckentyp und Begründung</h3>{zeilen(2)}
            <h3>Berechnungen</h3>{zeilen(5)}
            <h3>Ergebnis / Blockschaltbild</h3>{zeilen(3)}
          </>
        )}
        {a.art === 'approximieren' && p.approx && (
          <>
            <h3>Aufgabe</h3>
            <p>Approximieren Sie die Strecke aus der nachfolgenden Sprungantwort nach dem Verfahren „{p.approx.name}“. Prüfen Sie zuerst, ob das Verfahren anwendbar ist ({p.approx.bedingung}).</p>
            <Kurve sim={p.sim} konstruktion={[]} />
            <h3>Berechnungen</h3>{zeilen(5)}
            <h3>Ergebnis</h3>{tabelle(p.fragen)}
          </>
        )}
        {a.art === 'auslegen' && p.daten && a.regel && (
          <>
            <h3>Gegeben</h3>
            <p>{p.daten.ausgleich
              ? `Strecke mit Ausgleich: KPS = ${zahl(p.daten.kps, 2)}, Tu = ${zahl(p.daten.tu, 2)} s, Tg = ${zahl(p.daten.tg, 2)} s` +
                (a.regel.regel === 'kuhn' ? `, TΣ = ${zahl(p.daten.tsum, 2)} s` : '') +
                (a.regel.regel === 'preuss' ? `, n = ${p.daten.n}, T = ${zahl(p.daten.T, 2)} s` : '') +
                (a.regel.regel === 'kompensation' ? `, Zeitkonstanten ${p.daten.zeitkonstanten.map((t) => zahl(t, 2)).join(' s, ')} s, D = 0,71` : '')
              : `Strecke ohne Ausgleich (I-T1): KIS = ${zahl(p.daten.kis, 3)} 1/s, TIS = ${zahl(p.daten.tis, 2)} s, T1 = ${zahl(p.daten.t1, 2)} s`}</p>
            <h3>Aufgabe</h3>
            <p>Legen Sie einen {a.regel.typ}-Regler nach {regeltext(a.regel)} aus.</p>
            <h3>Berechnungen</h3>{zeilen(6)}
            <h3>Ergebnis</h3>{tabelle(p.fragen)}
          </>
        )}
      </section>

      <section className="blatt">
        {kopf('Lösung')}
        {a.art !== 'auslegen' && <Kurve sim={p.sim} konstruktion={p.aw.konstruktion} />}
        <h3>Werte</h3>
        <table><tbody>
          {Array.from({ length: Math.ceil(p.fragen.length / 2) }, (_, i) => (
            <tr key={i}>{p.fragen.slice(i * 2, i * 2 + 2).map((f) => (
              <td key={f.id} style={{ width: '50%' }}>{f.bez} = {f.bereich ? `${zahl(f.bereich[0], 2)} … ${zahl(f.bereich[1], 2)}` : zahl(f.wert, f.stellen)}{f.einheit ? ' ' + f.einheit : ''}</td>
            ))}</tr>
          ))}
        </tbody></table>
        <h3>Rechenweg</h3>
        <ol>{loesung.map((z, i) => <li key={i}>{z}</li>)}</ol>
        <p style={{ color: '#555', fontSize: '9.5pt', marginTop: '4mm' }}>Ablesehilfe: t / tmax = lt / ltmax. Ableseabweichungen bis etwa 10 % sind normal.</p>
      </section>
    </div>
  )
}
