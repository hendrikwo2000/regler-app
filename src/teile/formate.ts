// Zahlen einheitlich deutsch formatieren.

export function zahl(x: number | null | undefined, stellen = 3): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '–'
  return x.toLocaleString('de-DE', {
    minimumFractionDigits: stellen,
    maximumFractionDigits: stellen,
  })
}
