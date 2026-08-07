// Zahlen einheitlich deutsch formatieren.

export function zahl(x: number | null | undefined, stellen = 3): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '–'
  return x.toLocaleString('de-DE', {
    minimumFractionDigits: stellen,
    maximumFractionDigits: stellen,
  })
}

/** Kurze Schreibweise mit sinnvoller Genauigkeit, z. B. fuer Reglerwerte. */
export function knapp(x: number | null | undefined): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '–'
  const betrag = Math.abs(x)
  if (betrag !== 0 && (betrag < 0.001 || betrag >= 100000)) {
    return x.toExponential(2).replace('.', ',')
  }
  const stellen = betrag >= 100 ? 1 : betrag >= 10 ? 2 : 3
  return zahl(x, stellen)
}

/** Zahl fuer die CSV-Datei: Dezimalkomma, keine Tausenderpunkte. */
export function csvZahl(x: number, stellen = 6): string {
  return x.toFixed(stellen).replace('.', ',')
}
