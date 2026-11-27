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
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d="M5.5 3h9v14L10 13.5 5.5 17z" /></svg>
  ),
  haken: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" /></svg>
  ),
  kreuz: (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
  ),
  sonne: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><circle cx="10" cy="10" r="3.5" /><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4" /></svg>
  ),
  mond: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d="M16 12.5A6.5 6.5 0 0 1 7.5 4a6.5 6.5 0 1 0 8.5 8.5z" /></svg>
  ),
  drucken: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d="M6 7V3h8v4M6 14H4V8h12v6h-2M6 11h8v6H6z" /></svg>
  ),
}
