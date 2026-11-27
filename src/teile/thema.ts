// Darstellung Automatisch / Hell / Dunkel. Gespeichert nur in diesem Browser;
// ohne Speicher (privates Fenster) gilt "automatisch". public/thema.js setzt
// den gespeicherten Wert schon vor dem ersten Zeichnen, damit nichts aufblitzt.

export type Thema = 'auto' | 'hell' | 'dunkel'
const SCHLUESSEL = 'regler-thema'

export function themaLesen(): Thema {
  try {
    const t = localStorage.getItem(SCHLUESSEL)
    return t === 'hell' || t === 'dunkel' ? t : 'auto'
  } catch {
    return 'auto'
  }
}

export function themaSetzen(t: Thema): void {
  if (t === 'auto') document.documentElement.removeAttribute('data-thema')
  else document.documentElement.setAttribute('data-thema', t)
  try { localStorage.setItem(SCHLUESSEL, t) } catch { /* ohne Speicher eben nur fuer diese Sitzung */ }
}
