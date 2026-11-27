// Entwuerfe Regelstrecke: Rechnung und Zeichnung fuer alle drei Varianten.
// Bewusst klein gehalten. Die echte App rechnet weiter in src/rechnen/.
/* eslint-disable no-unused-vars */

const zahl = (v, stellen = 2) =>
  Number.isFinite(v)
    ? v.toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen })
    : '–'

// ---------- Bloecke ----------

const BLOCKARTEN = {
  Sprung: { name: 'Sprung', pfad: 'M4 16H11V5H25' },
  P: { name: 'P', pfad: 'M4 16H7V5H25', felder: ['k'] },
  PT1: { name: 'P-T1', pfad: 'M4 16C7 8 12 5 25 5', felder: ['k', 't'] },
  PT2s: { name: 'P-T2s', pfad: 'M4 16C8 15 9 1 13 3S18 7 25 6', felder: ['k', 't', 'd'] },
  I: { name: 'I', pfad: 'M4 16L25 4', felder: ['t'] },
  Tt: { name: 'Totzeit', pfad: 'M4 16H14V5H25', felder: ['t'] },
  Regler: { name: 'PI-Regler', pfad: 'M4 16H7V11L25 4', felder: ['kp', 'tn'] },
  Anzeige: { name: 'Anzeige', pfad: 'M4 12C8 12 9 5 13 5S18 12 25 9' },
  Unbekannt: { name: 'Strecke', pfad: '' },
}

const FELDER = {
  k: { label: 'Verstärkung K', min: 0.1, max: 5, schritt: 0.1, einheit: '' },
  t: { label: 'Zeitkonstante T', min: 0.1, max: 10, schritt: 0.1, einheit: 's' },
  d: { label: 'Dämpfung D', min: 0.05, max: 1.5, schritt: 0.05, einheit: '' },
  kp: { label: 'Proportionalbeiwert Kp', min: 0.05, max: 10, schritt: 0.05, einheit: '' },
  tn: { label: 'Nachstellzeit Tn', min: 0.5, max: 30, schritt: 0.5, einheit: 's' },
}

function feldInfo(block, schluessel) {
  const f = { ...FELDER[schluessel] }
  if (schluessel === 't' && block.art === 'Tt') { f.label = 'Totzeit Tt'; f.max = 6 }
  if (schluessel === 't' && block.art === 'I') { f.label = 'Integrierzeit Ti'; f.min = 0.5; f.max = 20 }
  return f
}

function kurztext(b) {
  switch (b.art) {
    case 'P': return `K = ${zahl(b.k, 1)}`
    case 'PT1': return `K = ${zahl(b.k, 1)} · T = ${zahl(b.t, 1)} s`
    case 'PT2s': return `K = ${zahl(b.k, 1)} · T = ${zahl(b.t, 1)} s · D = ${zahl(b.d, 2)}`
    case 'I': return `Ti = ${zahl(b.t, 1)} s`
    case 'Tt': return `Tt = ${zahl(b.t, 1)} s`
    case 'Regler': return `Kp = ${zahl(b.kp, 2)} · Tn = ${zahl(b.tn, 1)} s`
    default: return ''
  }
}

function symbol(art) {
  const pfad = BLOCKARTEN[art]?.pfad || ''
  const kenn = art === 'Unbekannt'
    ? '<text x="14" y="15" text-anchor="middle" style="font:600 13px var(--schrift);fill:var(--text-2)">?</text>'
    : `<path class="kenn" d="${pfad}"/>`
  return `<svg class="symbol" viewBox="0 0 28 20" aria-hidden="true"><path class="achse" d="M3 2V17H26"/>${kenn}</svg>`
}

// ---------- Vorlagen aus LF08 ----------

const VORLAGEN = {
  P: { name: 'P-Strecke', dauer: 16, bloecke: [{ art: 'P', k: 2 }] },
  PT1: { name: 'P-T1-Strecke', dauer: 24, bloecke: [{ art: 'PT1', k: 2, t: 3 }] },
  PTn: { name: 'P-Tn-Strecke', dauer: 40, bloecke: [{ art: 'PT1', k: 1, t: 2 }, { art: 'PT1', k: 1, t: 2 }, { art: 'PT1', k: 2, t: 2 }] },
  PTnTt: { name: 'P-Tn-Tt-Strecke', dauer: 40, bloecke: [{ art: 'PT1', k: 1, t: 2 }, { art: 'PT1', k: 1, t: 2 }, { art: 'PT1', k: 2, t: 2 }, { art: 'Tt', t: 1.5 }] },
  PT2s: { name: 'P-T2s-Strecke', dauer: 24, bloecke: [{ art: 'PT2s', k: 2, t: 1.2, d: 0.3 }] },
  IT1: { name: 'I-T1-Strecke', dauer: 20, bloecke: [{ art: 'I', t: 5 }, { art: 'PT1', k: 1, t: 2 }] },
}

const kopie = (x) => JSON.parse(JSON.stringify(x))

// ---------- Rechnung ----------

function neuerZustand(bloecke) { return bloecke.map(() => ({ y: 0, v: 0, puffer: [] })) }

function schritt(bloecke, zustand, ein, dt) {
  let s = ein
  bloecke.forEach((b, i) => {
    const z = zustand[i]
    switch (b.art) {
      case 'P': s = b.k * s; break
      case 'PT1': z.y += dt * (b.k * s - z.y) / b.t; s = z.y; break
      case 'PT2s': {
        const a = (b.k * s - 2 * b.d * b.t * z.v - z.y) / (b.t * b.t)
        z.v += dt * a; z.y += dt * z.v; s = z.y; break
      }
      case 'I': z.y += dt * s / b.t; s = z.y; break
      case 'Tt': {
        const laenge = Math.max(1, Math.round(b.t / dt))
        z.puffer.push(s)
        s = z.puffer.length > laenge ? z.puffer.shift() : 0
        break
      }
    }
  })
  return s
}

/** Sprungantwort der offenen Strecke: y(t) ist der Sprung am Eingang, x(t) die Antwort. */
function simuliere(bloecke, { t0 = 2, dauer = 40, sprung = 1, dt = 0.005, abtast = 0.05 } = {}) {
  const z = neuerZustand(bloecke)
  const t = [], ein = [], aus = []
  const n = Math.round(dauer / dt), jede = Math.round(abtast / dt)
  for (let i = 0; i <= n; i++) {
    const zeit = i * dt
    const u = zeit >= t0 ? sprung : 0
    const x = schritt(bloecke, z, u, dt)
    if (i % jede === 0) { t.push(zeit); ein.push(u); aus.push(x) }
  }
  return { t, ein, aus, t0, sprung, dauer }
}

/** Geschlossener Kreis mit PI-Regler: Fuehrungssprung w, Antwort x. */
function simuliereKreis(bloecke, regler, { t0 = 2, dauer = 40, sprung = 1, dt = 0.005, abtast = 0.05 } = {}) {
  const z = neuerZustand(bloecke)
  const t = [], ein = [], aus = [], stell = []
  const n = Math.round(dauer / dt), jede = Math.round(abtast / dt)
  let x = 0, integral = 0
  for (let i = 0; i <= n; i++) {
    const zeit = i * dt
    const w = zeit >= t0 ? sprung : 0
    const e = w - x
    integral += e * dt
    const u = regler.kp * (e + integral / regler.tn)
    x = schritt(bloecke, z, u, dt)
    if (i % jede === 0) { t.push(zeit); ein.push(w); aus.push(x); stell.push(u) }
  }
  return { t, ein, aus, stell, t0, sprung, dauer }
}

function istIntegrierend(bloecke) { return bloecke.some((b) => b.art === 'I') }

/** Kennwerte der Sprungantwort samt Wendetangente (Tu, Tg nach der Konstruktion aus dem Unterricht). */
function kennwerte(sim, bloecke = []) {
  const { t, aus: x, t0, sprung } = sim
  const i0 = t.findIndex((v) => v >= t0)
  const x0 = x[Math.max(0, i0 - 1)]
  const xEnd = x[x.length - 1]
  let m = 0, iw = Math.max(1, i0)
  for (let i = Math.max(1, i0); i < x.length; i++) {
    const s = (x[i] - x[i - 1]) / (t[i] - t[i - 1])
    if (Math.abs(s) > Math.abs(m) + 1e-9) { m = s; iw = i }
  }
  const tW = (t[iw] + t[iw - 1]) / 2, xW = (x[iw] + x[iw - 1]) / 2
  const integrierend = istIntegrierend(bloecke)
  const tA = tW - (xW - x0) / m
  const tB = integrierend ? NaN : tW + (xEnd - xW) / m
  const tt = bloecke.filter((b) => b.art === 'Tt').reduce((s, b) => s + b.t, 0)
  const sprunghaft = m * (t[1] - t[0]) > 0.5 * Math.abs(xEnd - x0)
  return {
    x0, xEnd, ks: (xEnd - x0) / sprung, tW, xW, m, tA, tB,
    tu: sprunghaft ? 0 : Math.max(0, tA - t0), tg: tB - tA, tt, integrierend, sprunghaft,
    ki: m / sprung,
  }
}

function urteil(kw) {
  if (kw.integrierend) return 'Integrierende Strecke: Die Antwort wächst ohne Beharrungswert weiter. Statt Ks und Tg liest du die Steigung ab.'
  if (kw.sprunghaft) return 'Die Antwort springt sofort mit. Tu und Tg spielen hier keine Rolle.'
  const q = kw.tu / kw.tg
  if (q < 0.1) return `Tu/Tg = ${zahl(q, 2)}, also gut regelbar.`
  if (q < 0.3) return `Tu/Tg = ${zahl(q, 2)}, also noch regelbar.`
  return `Tu/Tg = ${zahl(q, 2)}, also schwer regelbar.`
}

/** PI-Einstellung nach Chien, Hrones, Reswick (aperiodisch, Fuehrungsverhalten). */
function chienHronesReswick(kw) {
  if (kw.integrierend || kw.sprunghaft || !(kw.tu > 0.05)) return { kp: 0.5, tn: 8 }
  return { kp: (0.35 * kw.tg) / (kw.tu * kw.ks), tn: 1.2 * kw.tg }
}

function kennwerteKreis(sim) {
  const { t, aus: x, t0, sprung } = sim
  const xEnd = x[x.length - 1]
  const xMax = Math.max(...x)
  let letzte = t0
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - xEnd) > 0.05 * Math.abs(xEnd)) letzte = t[i]
  return {
    ueber: Math.max(0, (xMax - xEnd) / xEnd) * 100,
    aus: letzte - t0,
    bleibend: sprung - xEnd,
  }
}

function wertBei(sim, zeit) {
  const { t, aus } = sim
  if (zeit <= t[0]) return aus[0]
  const dt = t[1] - t[0]
  const i = Math.min(t.length - 2, Math.floor((zeit - t[0]) / dt))
  const f = (zeit - t[i]) / dt
  return aus[i] + f * (aus[i + 1] - aus[i])
}

// ---------- Diagramm ----------

function schoenerSchritt(bereich, anzahl) {
  const roh = bereich / anzahl
  const p = 10 ** Math.floor(Math.log10(roh))
  const f = roh / p
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p
}

function pfadAus(t, w, sx, sy) {
  let d = ''
  for (let i = 0; i < t.length; i++) d += (i ? 'L' : 'M') + sx(t[i]).toFixed(1) + ' ' + sy(w[i]).toFixed(1)
  return d
}

/**
 * Zeichnet ein Diagramm in ein <svg>.
 * o.sim: Hauptlauf, o.alte: gemerkte Laeufe, o.kw: Kennwerte fuer Tangente,
 * o.tangente: an/aus, o.cursor: {t1, t2} oder null, o.beiCursor: Rueckmeldung.
 */
function diagramm(svg, o) {
  svg._o = o
  if (!svg._an) {
    svg._an = true
    let ziehe = null
    svg.addEventListener('pointerdown', (ev) => {
      const g = ev.target.closest('[data-cursor]')
      if (!g) return
      ziehe = g.dataset.cursor
      svg.setPointerCapture(ev.pointerId)
    })
    svg.addEventListener('pointermove', (ev) => {
      if (!ziehe || !svg._o.cursor) return
      const r = svg.getBoundingClientRect()
      const s = svg._skala
      const zeit = Math.min(s.tMax, Math.max(0, s.zurueck(ev.clientX - r.left)))
      svg._o.cursor[ziehe] = Math.round(zeit * 20) / 20
      zeichne(svg)
      svg._o.beiCursor?.(svg._o.cursor)
    })
    const los = () => { ziehe = null }
    svg.addEventListener('pointerup', los)
    svg.addEventListener('pointercancel', los)
    new ResizeObserver(() => zeichne(svg)).observe(svg)
  }
  zeichne(svg)
}

function zeichne(svg) {
  const o = svg._o
  const W = svg.clientWidth, H = svg.clientHeight
  if (!W || !H) return
  const { sim } = o
  const ml = 44, mr = 16, mt = 20, mb = o.cursor ? 48 : 32
  const tMax = sim.dauer
  const alleWerte = [...sim.aus, ...sim.ein, ...(o.alte || []).flatMap((a) => a.aus)]
  let yMin = Math.min(0, ...alleWerte), yMax = Math.max(...alleWerte)
  const ySchritt = schoenerSchritt(yMax - yMin || 1, 5)
  yMax = Math.ceil((yMax * 1.04) / ySchritt) * ySchritt
  yMin = Math.floor(yMin / ySchritt) * ySchritt
  const tSchritt = schoenerSchritt(tMax, Math.max(4, Math.floor(W / 90)))
  const pw = W - ml - mr, ph = H - mt - mb
  const sx = (t) => ml + (t / tMax) * pw
  const sy = (v) => mt + (1 - (v - yMin) / (yMax - yMin)) * ph
  svg._skala = { tMax, zurueck: (px) => ((px - ml) / pw) * tMax }

  let h = ''
  for (let v = yMin; v <= yMax + 1e-9; v += ySchritt) {
    h += `<line class="gitter" x1="${ml}" x2="${W - mr}" y1="${sy(v)}" y2="${sy(v)}"/>`
    h += `<text class="beschr" x="${ml - 8}" y="${sy(v) + 4}" text-anchor="end">${zahl(v, ySchritt < 1 ? 1 : 0)}</text>`
  }
  for (let t = 0; t <= tMax + 1e-9; t += tSchritt) {
    h += `<line class="gitter" x1="${sx(t)}" x2="${sx(t)}" y1="${mt}" y2="${mt + ph}"/>`
    h += `<text class="beschr" x="${sx(t)}" y="${mt + ph + 16}" text-anchor="middle">${zahl(t, 0)}</text>`
  }
  h += `<line class="achse" x1="${ml}" x2="${W - mr}" y1="${sy(0)}" y2="${sy(0)}"/>`
  h += `<text class="einheit" x="${W - mr}" y="${mt + ph + 16}" text-anchor="end" dx="0" dy="0"></text>`
  h += `<text class="einheit" x="${ml}" y="${mt - 8}" text-anchor="start">${o.yEinheit || 'y(t), x(t) in V'}</text>`
  h += `<text class="einheit" x="${W - mr}" y="${mt - 8}" text-anchor="end">t in s</text>`

  ;(o.alte || []).forEach((a, i) => { h += `<path class="k-alt-${Math.min(i, 1)}" d="${pfadAus(a.t, a.aus, sx, sy)}"/>` })
  h += `<path class="k-ein" d="${pfadAus(sim.t, sim.ein, sx, sy)}"/>`

  const kw = o.kw
  if (o.tangente && kw && !kw.sprunghaft) {
    const ende = kw.integrierend ? Math.min(tMax, kw.tW + (yMax - kw.xW) / kw.m) : kw.tB
    const yEnde = kw.integrierend ? kw.xW + kw.m * (ende - kw.tW) : kw.xEnd
    h += `<line class="hilfslinie" x1="${ml}" x2="${W - mr}" y1="${sy(kw.xEnd)}" y2="${sy(kw.xEnd)}"/>`
    h += `<line class="tangente" x1="${sx(kw.tA)}" y1="${sy(kw.x0)}" x2="${sx(ende)}" y2="${sy(yEnde)}"/>`
    if (!kw.integrierend) h += `<line class="hilfslinie" x1="${sx(kw.tB)}" x2="${sx(kw.tB)}" y1="${sy(kw.xEnd)}" y2="${mt + ph}"/>`
    // Masslinien fuer Tu und Tg knapp ueber der Zeitachse
    const ym = mt + ph - 12
    const mass = (a, b, text) => {
      if (!(b - a > 0.05)) return ''
      const x1 = sx(a), x2 = sx(b)
      const breit = x2 - x1 > 26
      return `<line class="mass" x1="${x1}" x2="${x2}" y1="${ym}" y2="${ym}"/>` +
        `<line class="mass" x1="${x1}" x2="${x1}" y1="${ym - 4}" y2="${ym + 4}"/><line class="mass" x1="${x2}" x2="${x2}" y1="${ym - 4}" y2="${ym + 4}"/>` +
        `<text class="mass-text" x="${breit ? (x1 + x2) / 2 : x2 + 4}" y="${ym - 6}" text-anchor="${breit ? 'middle' : 'start'}">${text}</text>`
    }
    h += mass(sim.t0, kw.tA, 'Tu')
    if (!kw.integrierend) h += mass(kw.tA, kw.tB, 'Tg')
  }

  h += `<path class="k-aus" d="${pfadAus(sim.t, sim.aus, sx, sy)}"/>`

  if (o.cursor) {
    ;['t1', 't2'].forEach((k, i) => {
      const zeit = o.cursor[k]
      const x = sx(zeit), y = sy(wertBei(sim, zeit))
      h += `<g data-cursor="${k}">`
      h += `<rect class="griff" x="${x - 10}" y="${mt}" width="20" height="${ph + 36}"/>`
      h += `<line class="cursor" x1="${x}" x2="${x}" y1="${mt}" y2="${mt + ph + 22}"/>`
      h += `<rect class="fahne" x="${x - 10}" y="${mt + ph + 22}" width="20" height="16" rx="4"/>`
      h += `<text class="fahne-text" x="${x}" y="${mt + ph + 34}" text-anchor="middle">${i + 1}</text>`
      h += `<circle class="punkt" cx="${x}" cy="${y}" r="4"/>`
      h += `</g>`
    })
  }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
  svg.innerHTML = h
}

function messTabelle(sim, c) {
  const x1 = wertBei(sim, c.t1), x2 = wertBei(sim, c.t2)
  return `<thead><tr><th></th><th>t in s</th><th>x in V</th></tr></thead><tbody>
    <tr><td>Cursor 1</td><td>${zahl(c.t1, 2)}</td><td>${zahl(x1, 3)}</td></tr>
    <tr><td>Cursor 2</td><td>${zahl(c.t2, 2)}</td><td>${zahl(x2, 3)}</td></tr>
    <tr class="delta"><td>Differenz</td><td>${zahl(c.t2 - c.t1, 2)}</td><td>${zahl(x2 - x1, 3)}</td></tr></tbody>`
}

// Eingabefelder fuer einen Block: Schieber plus Zahl, beide gekoppelt.
function felderHtml(block) {
  const felder = BLOCKARTEN[block.art].felder || []
  return felder.map((s) => {
    const f = feldInfo(block, s)
    const id = 'f-' + s
    return `<div class="feld"><label for="${id}">${f.label}</label>
      <input type="range" min="${f.min}" max="${f.max}" step="${f.schritt}" value="${block[s]}" data-feld="${s}" aria-label="${f.label}">
      <span class="zahlfeld"><input id="${id}" type="number" min="${f.min}" max="${f.max}" step="${f.schritt}" value="${block[s]}" data-feld="${s}">${f.einheit ? `<span class="einheit">${f.einheit}</span>` : ''}</span></div>`
  }).join('')
}

function felderBinden(wurzel, block, nachher) {
  wurzel.querySelectorAll('[data-feld]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const v = parseFloat(inp.value)
      if (!Number.isFinite(v)) return
      block[inp.dataset.feld] = v
      wurzel.querySelectorAll(`[data-feld="${inp.dataset.feld}"]`).forEach((a) => { if (a !== inp) a.value = v })
      nachher()
    })
  })
}

const ICON = {
  plus: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>',
  pfeil: '<svg viewBox="0 0 24 12" width="20" height="12" fill="none" stroke="currentColor" stroke-width="1.25"><path d="M0 6h22M18 2l4 4-4 4"/></svg>',
  merken: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2.5h8v11L8 10.5l-4 3z"/></svg>',
  haken: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5l3 3 6-7"/></svg>',
  kreuz: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
}

// ---------- Darstellung: Automatisch / Hell / Dunkel ----------
// Gespeichert nur in diesem Browser. Ohne Speicher (privates Fenster) gilt "automatisch".
const THEMA_SCHLUESSEL = 'regler-thema'

function themaLesen() {
  try { return localStorage.getItem(THEMA_SCHLUESSEL) || 'auto' } catch { return 'auto' }
}

function themaSetzen(wert) {
  if (wert === 'auto') document.documentElement.removeAttribute('data-thema')
  else document.documentElement.setAttribute('data-thema', wert)
  try { localStorage.setItem(THEMA_SCHLUESSEL, wert) } catch { /* egal */ }
}

function themaSchalter(ziel, nachher) {
  const arten = [
    { wert: 'auto', name: 'Wie das System', icon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11A5.5 5.5 0 0 0 8 2.5z" fill="currentColor" stroke="none"/></svg>' },
    { wert: 'hell', name: 'Hell', icon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/></svg>' },
    { wert: 'dunkel', name: 'Dunkel', icon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z"/></svg>' },
  ]
  const zeichne = () => {
    const jetzt = themaLesen()
    ziel.innerHTML = arten.map((a) => `<button type="button" data-thema-wahl="${a.wert}" aria-pressed="${a.wert === jetzt}" aria-label="${a.name}" title="${a.name}">${a.icon}</button>`).join('')
    ziel.querySelectorAll('[data-thema-wahl]').forEach((b) => b.addEventListener('click', (ev) => {
      ev.stopPropagation()
      themaSetzen(b.dataset.themaWahl)
      zeichne()
      nachher?.()
    }))
  }
  ziel.classList.add('thema')
  ziel.setAttribute('role', 'group')
  ziel.setAttribute('aria-label', 'Darstellung')
  zeichne()
}
