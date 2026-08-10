// Der gespeicherte Klappzustand kommt aus dem localStorage und ist damit
// alles, was ein Browser oder eine aeltere Fassung der App hinterlassen hat -
// er darf die Oberflaeche unter keinen Umstaenden lahmlegen.

import { describe, expect, it } from 'vitest'
import { VOREINSTELLUNG, liesZustand, schreibZustand } from './abschnitte'

describe('Klappzustand lesen', () => {
  it('nimmt die Voreinstellung, wenn nichts gespeichert ist', () => {
    expect(liesZustand(null)).toEqual(VOREINSTELLUNG)
  })

  it('nimmt die Voreinstellung bei kaputtem Text', () => {
    expect(liesZustand('kein json {{{')).toEqual(VOREINSTELLUNG)
  })

  it('nimmt die Voreinstellung, wenn kein Objekt gespeichert ist', () => {
    expect(liesZustand('42')).toEqual(VOREINSTELLUNG)
    expect(liesZustand('null')).toEqual(VOREINSTELLUNG)
    expect(liesZustand('[1,2]')).toEqual(VOREINSTELLUNG)
  })

  it('uebernimmt gespeicherte Schalter', () => {
    const zustand = liesZustand(JSON.stringify({ stoerung: true, export: true }))
    expect(zustand.stoerung).toBe(true)
    expect(zustand.export).toBe(true)
    expect(zustand.begrenzung).toBe(VOREINSTELLUNG.begrenzung)
  })

  it('ignoriert unbekannte Schluessel und falsche Typen', () => {
    const zustand = liesZustand(JSON.stringify({ stoerung: 'ja', erfunden: true }))
    expect(zustand.stoerung).toBe(VOREINSTELLUNG.stoerung)
    expect(zustand).not.toHaveProperty('erfunden')
  })

  it('laesst sich schreiben und wieder einlesen', () => {
    const zustand = { ...VOREINSTELLUNG, begrenzung: true, vergleich: true }
    expect(liesZustand(schreibZustand(zustand))).toEqual(zustand)
  })

  it('haelt Regelstrecke und Regler offen, den Rest zu', () => {
    expect(VOREINSTELLUNG.stoerung).toBe(false)
    expect(VOREINSTELLUNG.begrenzung).toBe(false)
    expect(VOREINSTELLUNG.einstellregeln).toBe(false)
    expect(VOREINSTELLUNG.vergleich).toBe(false)
    expect(VOREINSTELLUNG.export).toBe(false)
    expect(VOREINSTELLUNG.weitereKennwerte).toBe(false)
  })
})
