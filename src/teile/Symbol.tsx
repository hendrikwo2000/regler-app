// Blocksymbol: die Sprungantwort als kleine Kennlinie, wie im Wirkungsplan nach DIN.

export default function Symbol({ pfad, raetsel = false }: { pfad: string; raetsel?: boolean }) {
  return (
    <svg className="symbol" viewBox="0 0 28 20" aria-hidden="true">
      <path className="achse" d="M3 2V17H26" />
      {raetsel ? <text x="14" y="15" textAnchor="middle">?</text> : <path className="kenn" d={pfad} />}
    </svg>
  )
}

export const ICON = {
  plus: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
  ),
  pfeil: (
    <svg viewBox="0 0 24 12" width="20" height="12" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true"><path d="M0 6h22M18 2l4 4-4 4" /></svg>
  ),
  merken: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 2.5h8v11L8 10.5l-4 3z" /></svg>
  ),
  haken: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" /></svg>
  ),
  kreuz: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
  ),
  auto: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="8" cy="8" r="5.5" /><path d="M8 2.5v11A5.5 5.5 0 0 0 8 2.5z" fill="currentColor" stroke="none" /></svg>
  ),
  hell: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><circle cx="8" cy="8" r="3" /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" /></svg>
  ),
  dunkel: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z" /></svg>
  ),
}
