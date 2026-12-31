// Welche Groesse gerade geregelt wird - fuer Einheiten in Plan und Inspektor.
import { createContext, useContext } from 'react'
import { PRAXIS, VOLT } from '../rechnen/groessen'
import type { GroessenId } from '../rechnen/groessen'

export const Groesse = createContext<GroessenId>('allg')

export function useGroesse() {
  const id = useContext(Groesse)
  const praxis = id === 'allg' ? null : PRAXIS[id]
  return { id, praxis, einheit: praxis?.einheit ?? VOLT }
}
