// Hell oder dunkel ueber einen Knopf (Sonne/Mond). Ohne gespeicherte Wahl gilt
// die Systemeinstellung. public/thema.js setzt den Wert schon vor dem ersten
// Zeichnen, damit nichts aufblitzt.

export type Thema = 'hell' | 'dunkel'
const SCHLUESSEL = 'regler-thema'

export function themaLesen(): Thema {
  try {
    const t = localStorage.getItem(SCHLUESSEL)
    if (t === 'hell' || t === 'dunkel') return t
  } catch { /* ohne Speicher: System */ }
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dunkel' : 'hell'
}

export function themaSetzen(t: Thema, merken: boolean): void {
  document.documentElement.setAttribute('data-thema', t)
  if (!merken) return
  try { localStorage.setItem(SCHLUESSEL, t) } catch { /* ohne Speicher nur fuer diese Sitzung */ }
}
