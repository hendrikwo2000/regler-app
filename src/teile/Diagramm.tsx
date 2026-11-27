// Sprungantwort mit Konstruktion, Messcursorn, eigener Geraden und Zoom.
//
// Bedienung: Cursor 1 und 2 ziehen (oder mit Tab anwaehlen und Pfeiltasten),
// auf freier Flaeche einen Bereich aufziehen = hineinzoomen, Doppelklick =
// ganze Kurve. Im Aufgabenmodus zusaetzlich zwei Anfasser fuer die Gerade.

import { useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as RPointerEvent, KeyboardEvent as RKeyboardEvent } from 'react'
import type { Konstruktion } from '../rechnen/auswertung'
import type { Simulation } from '../rechnen/simulation'
import { wertBei } from '../rechnen/simulation'
import { zahl } from './formate'

export interface Cursor { t1: number; t2: number }
export interface Punkt { t: number; x: number }
export interface Gerade { p1: Punkt; p2: Punkt }
export interface Zoom { von: number; bis: number }

interface Props {
  sim: Simulation
  alte: Simulation[]
  konstruktion: Konstruktion[]
  zeigeStell: boolean
  cursor: Cursor
  setCursor: (c: Cursor) => void
  gerade: Gerade | null
  setGerade: (g: Gerade) => void
  /** Hilfslinien fuer die eigene Gerade (Anfangs- und Endwert bzw. Verlauf vor dem Sprung) */
  hilfen: Konstruktion[]
  zoom: Zoom | null
  setZoom: (z: Zoom | null) => void
  yName: string
  beschreibung: string
  /** Klausurstufe: Karoraster wie auf Papier, ohne Cursor und Zoom */
  papier?: boolean
  /** Ersatzstrecke einer Approximation, gestrichelt ueberlagert */
  ersatz?: Simulation | null
}

function schoenerSchritt(bereich: number, anzahl: number): number {
  const roh = bereich / anzahl
  const p = 10 ** Math.floor(Math.log10(roh))
  const f = roh / p
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p
}

function nachkomma(schritt: number): number {
  return Math.max(0, Math.min(3, -Math.floor(Math.log10(schritt) + 1e-9)))
}

type Ziel = 't1' | 't2' | 'p1' | 'p2' | 'zoom'

export default function Diagramm(p: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const [groesse, setGroesse] = useState({ w: 0, h: 0 })
  const [ziehe, setZiehe] = useState<Ziel | null>(null)
  const [rahmen, setRahmen] = useState<{ a: number; b: number } | null>(null)

  // sofort messen (der ResizeObserver meldet sich in einem verdeckten Tab nicht) und danach beobachten
  useLayoutEffect(() => {
    const el = svg.current
    if (!el) return
    const messen = () => setGroesse((g) => (g.w === el.clientWidth && g.h === el.clientHeight ? g : { w: el.clientWidth, h: el.clientHeight }))
    messen()
    const ro = new ResizeObserver(messen)
    ro.observe(el)
    window.addEventListener('resize', messen)
    return () => { ro.disconnect(); window.removeEventListener('resize', messen) }
  }, [])

  const { sim } = p
  const { w: W, h: H } = groesse
  const tVon = p.zoom?.von ?? 0
  const tBis = p.zoom?.bis ?? sim.dauer

  // y-Bereich aus dem sichtbaren Ausschnitt
  let lo = Infinity, hi = -Infinity
  const nimm = (s: Simulation, k: number[]) => {
    for (let i = 0; i < s.t.length; i++) if (s.t[i] >= tVon && s.t[i] <= tBis) { lo = Math.min(lo, k[i]); hi = Math.max(hi, k[i]) }
  }
  nimm(sim, sim.aus); nimm(sim, sim.ein)
  if (p.zeigeStell && sim.stell) nimm(sim, sim.stell)
  p.alte.forEach((a) => nimm(a, a.aus))
  if (!p.zoom) { lo = Math.min(lo, 0); hi = Math.max(hi, 0) }
  if (!Number.isFinite(lo)) { lo = 0; hi = 1 }
  if (hi - lo < 1e-9) { hi += 0.5; lo -= 0.5 }
  const rand = (hi - lo) * 0.06
  const ySchritt = schoenerSchritt(hi - lo + 2 * rand, 5)
  const yMin = Math.floor((lo - (p.zoom ? rand : 0)) / ySchritt) * ySchritt
  const yMax = Math.ceil((hi + rand) / ySchritt) * ySchritt

  const ml = 48, mr = 16, mt = 22, mb = p.papier ? 28 : 48
  const pw = Math.max(1, W - ml - mr), ph = Math.max(1, H - mt - mb)
  const sx = (t: number) => ml + ((t - tVon) / (tBis - tVon)) * pw
  const sy = (v: number) => mt + (1 - (v - yMin) / (yMax - yMin)) * ph
  const zurT = (px: number) => tVon + ((px - ml) / pw) * (tBis - tVon)
  const zurX = (py: number) => yMin + (1 - (py - mt) / ph) * (yMax - yMin)

  const pfad = (s: Simulation, k: number[]) => {
    let d = ''
    let erster = true
    for (let i = 0; i < s.t.length; i++) {
      if (s.t[i] < tVon - (s.t[1] - s.t[0]) || s.t[i] > tBis + (s.t[1] - s.t[0])) continue
      d += (erster ? 'M' : 'L') + sx(s.t[i]).toFixed(1) + ' ' + sy(k[i]).toFixed(1)
      erster = false
    }
    return d
  }

  // ---------- Zeiger ----------
  const lokal = (e: RPointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const klemmeT = (t: number) => Math.min(sim.dauer, Math.max(0, t))

  const runter = (e: RPointerEvent<SVGSVGElement>) => {
    const z = (e.target as Element).closest('[data-ziel]')?.getAttribute('data-ziel') as Ziel | null
    const { x, y } = lokal(e)
    if (z) setZiehe(z)
    else if (!p.papier && x >= ml && x <= ml + pw && y >= mt && y <= mt + ph) { setZiehe('zoom'); setRahmen({ a: x, b: x }) }
    else return
    try { svg.current!.setPointerCapture(e.pointerId) } catch { /* ohne Capture geht es auch */ }
  }
  const bewegen = (e: RPointerEvent<SVGSVGElement>) => {
    if (!ziehe) return
    const { x, y } = lokal(e)
    const t = Math.round(klemmeT(zurT(x)) * 100) / 100
    if (ziehe === 't1' || ziehe === 't2') p.setCursor({ ...p.cursor, [ziehe]: t })
    else if ((ziehe === 'p1' || ziehe === 'p2') && p.gerade) p.setGerade({ ...p.gerade, [ziehe]: { t, x: zurX(Math.min(mt + ph, Math.max(mt, y))) } })
    else if (ziehe === 'zoom' && rahmen) setRahmen({ a: rahmen.a, b: Math.min(ml + pw, Math.max(ml, x)) })
  }
  const hoch = () => {
    if (ziehe === 'zoom' && rahmen && Math.abs(rahmen.b - rahmen.a) > 8) {
      const a = zurT(Math.min(rahmen.a, rahmen.b)), b = zurT(Math.max(rahmen.a, rahmen.b))
      if (b - a > sim.dauer / 500) p.setZoom({ von: a, bis: b })
    }
    setZiehe(null); setRahmen(null)
  }
  const taste = (k: 't1' | 't2') => (e: RKeyboardEvent) => {
    const schritt = ((tBis - tVon) / 200) * (e.shiftKey ? 10 : 1)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const t = klemmeT(p.cursor[k] + (e.key === 'ArrowLeft' ? -schritt : schritt))
      p.setCursor({ ...p.cursor, [k]: Math.round(t * 100) / 100 })
    }
  }

  // ---------- Zeichnen ----------
  const ySchritte: number[] = []
  for (let v = yMin; v <= yMax + ySchritt * 1e-6; v += ySchritt) ySchritte.push(v)
  const tSchritt = schoenerSchritt(tBis - tVon, Math.max(4, Math.floor(pw / 90)))
  const tSchritte: number[] = []
  for (let t = Math.ceil(tVon / tSchritt) * tSchritt; t <= tBis + tSchritt * 1e-6; t += tSchritt) tSchritte.push(t)
  const yStellen = nachkomma(ySchritt), tStellen = nachkomma(tSchritt)
  const massHoehe = mt + ph - 12

  // Karopapier: fuenf kleine Kaestchen je Rasterschritt
  const karo: JSX.Element[] = []
  if (p.papier) {
    for (let v = yMin; v <= yMax + 1e-9; v += ySchritt / 5) karo.push(<line key={'ky' + v} className="papier" x1={ml} x2={ml + pw} y1={sy(v)} y2={sy(v)} />)
    for (let t = Math.ceil(tVon / tSchritt) * tSchritt - tSchritt; t <= tBis + 1e-9; t += tSchritt / 5) if (t >= tVon) karo.push(<line key={'kt' + t} className="papier" x1={sx(t)} x2={sx(t)} y1={mt} y2={mt + ph} />)
  }

  const konstruktion = p.konstruktion.map((k, i) => {
    switch (k.art) {
      case 'gerade':
      case 'hilfslinie':
        return <line key={i} className={k.art} x1={sx(k.t1)} y1={sy(k.x1)} x2={sx(k.t2)} y2={sy(k.x2)} />
      case 'punkt':
        return <circle key={i} className="wendepunkt" cx={sx(k.t)} cy={sy(k.x)} r={3} />
      case 'mass': {
        if (!(k.b - k.a > 1e-6)) return null
        const x1 = sx(k.a), x2 = sx(k.b), y = k.x !== undefined ? sy(k.x) : massHoehe
        const breit = x2 - x1 > 8 * k.text.length + 10
        return (
          <g key={i}>
            <line className="mass" x1={x1} x2={x2} y1={y} y2={y} />
            <line className="mass" x1={x1} x2={x1} y1={y - 4} y2={y + 4} />
            <line className="mass" x1={x2} x2={x2} y1={y - 4} y2={y + 4} />
            <text className="mass-text" x={breit ? (x1 + x2) / 2 : x2 + 4} y={y - 6} textAnchor={breit ? 'middle' : 'start'}>{k.text}</text>
          </g>
        )
      }
      case 'massY': {
        const x = sx(k.t), y1 = sy(k.a), y2 = sy(k.b)
        if (Math.abs(y2 - y1) < 2) return null
        return (
          <g key={i}>
            <line className="mass" x1={x} x2={x} y1={y1} y2={y2} />
            <line className="mass" x1={x - 4} x2={x + 4} y1={y1} y2={y1} />
            <line className="mass" x1={x - 4} x2={x + 4} y1={y2} y2={y2} />
            <text className="mass-text" x={x - 6} y={(y1 + y2) / 2 + 4} textAnchor="end">{k.text}</text>
          </g>
        )
      }
    }
  })

  let eigene = null
  if (p.gerade) {
    const { p1, p2 } = p.gerade
    const m = p2.t !== p1.t ? (p2.x - p1.x) / (p2.t - p1.t) : 0
    const xBei = (t: number) => p1.x + m * (t - p1.t)
    eigene = (
      <g>
        {p.hilfen.map((k, i) => (k.art === 'hilfslinie' ? <line key={i} className="hilfslinie" x1={sx(k.t1)} y1={sy(k.x1)} x2={sx(k.t2)} y2={sy(k.x2)} /> : null))}
        <line className="eigene" x1={sx(tVon)} y1={sy(xBei(tVon))} x2={sx(tBis)} y2={sy(xBei(tBis))} />
        {(['p1', 'p2'] as const).map((k) => (
          <circle key={k} data-ziel={k} className="anfasser" cx={sx(p.gerade![k].t)} cy={sy(p.gerade![k].x)} r={7}>
            <title>Anfasser der Geraden ziehen</title>
          </circle>
        ))}
      </g>
    )
  }

  return (
    <svg
      ref={svg} className="diagramm" role="img" aria-label={p.beschreibung}
      viewBox={`0 0 ${W || 1} ${H || 1}`}
      onPointerDown={runter} onPointerMove={bewegen} onPointerUp={hoch} onPointerCancel={hoch}
      onDoubleClick={() => { if (!p.papier) p.setZoom(null) }}
    >
      {W > 0 && (
        <>
          <defs>
            <clipPath id="flaeche"><rect x={ml} y={mt - 2} width={pw} height={ph + 4} /></clipPath>
          </defs>
          {p.papier && karo}
          {ySchritte.map((v) => (
            <g key={'y' + v}>
              <line className={p.papier ? 'papier2' : 'gitter'} x1={ml} x2={ml + pw} y1={sy(v)} y2={sy(v)} />
              <text className="beschr" x={ml - 8} y={sy(v) + 4} textAnchor="end">{zahl(v, yStellen)}</text>
            </g>
          ))}
          {tSchritte.map((t) => (
            <g key={'t' + t}>
              <line className={p.papier ? 'papier2' : 'gitter'} x1={sx(t)} x2={sx(t)} y1={mt} y2={mt + ph} />
              <text className="beschr" x={sx(t)} y={mt + ph + 16} textAnchor="middle">{zahl(t, tStellen)}</text>
            </g>
          ))}
          {yMin <= 0 && yMax >= 0 && <line className="achse" x1={ml} x2={ml + pw} y1={sy(0)} y2={sy(0)} />}
          <text className="einheit" x={ml} y={mt - 8}>{p.yName}</text>
          <text className="einheit" x={ml + pw} y={mt - 8} textAnchor="end">t in s</text>

          <g clipPath="url(#flaeche)">
            {p.alte.map((a, i) => <path key={i} className={'k-alt-' + Math.min(i, 1)} d={pfad(a, a.aus)} />)}
            <path className="k-ein" d={pfad(sim, sim.ein)} />
            {p.zeigeStell && sim.stell && <path className="k-stell" d={pfad(sim, sim.stell)} />}
            {p.ersatz && <path className="k-ersatz" d={pfad(p.ersatz, p.ersatz.aus)} />}
            {konstruktion}
            <path className="k-aus" d={pfad(sim, sim.aus)} />
            {eigene}
          </g>

          {!p.papier && (['t1', 't2'] as const).map((k, i) => {
            const t = p.cursor[k]
            if (t < tVon || t > tBis) return null
            const x = sx(t), y = sy(wertBei(sim, sim.aus, t))
            return (
              <g
                key={k} data-ziel={k} tabIndex={0} role="slider" onKeyDown={taste(k)}
                aria-label={`Cursor ${i + 1}`} aria-valuemin={0} aria-valuemax={sim.dauer} aria-valuenow={t}
                aria-valuetext={`${zahl(t, 2)} Sekunden`}
              >
                <rect className="griff" x={x - 10} y={mt} width={20} height={ph + 40} />
                <line className="cursor" x1={x} x2={x} y1={mt} y2={mt + ph + 24} />
                <rect className="fahne" x={x - 10} y={mt + ph + 24} width={20} height={16} rx={4} />
                <text className="fahne-text" x={x} y={mt + ph + 36} textAnchor="middle">{i + 1}</text>
                <circle className="punkt" cx={x} cy={y} r={4} />
              </g>
            )
          })}
          {rahmen && <rect className="rahmen" x={Math.min(rahmen.a, rahmen.b)} y={mt} width={Math.abs(rahmen.b - rahmen.a)} height={ph} />}
        </>
      )}
    </svg>
  )
}
