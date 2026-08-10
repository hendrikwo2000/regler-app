// Der Klartext-Satz unter dem Diagramm. Geprueft wird die Aussage, nicht der
// Wortlaut - deshalb steht in den Erwartungen jeweils nur der tragende Teil.

import { describe, expect, it } from 'vitest'
import { beurteile } from './beurteilung'
import { berechneKennwerte } from './kennwerte'
import { simuliere } from './kreis'
import type { Kennwerte } from './kennwerte'
import type { Begrenzung, ReglerParameter, Simulationsergebnis, Streckenblock } from './typen'

/** Kennwerte mit unauffaelligen Werten; die Tests aendern nur, worum es geht. */
function kennwerte(aenderung: Partial<Kennwerte> = {}): Kennwerte {
  return {
    yEnd: 1,
    yExtrem: 1,
    tExtrem: 5,
    ueberschwingen: 0,
    anregelzeit: 2,
    ausregelzeit: 4,
    anstiegszeit: 1.5,
    bleibendeRegelabweichung: 0,
    bandbreite: 0.05,
    toleranz: 0.05,
    eingeschwungen: true,
    itae: 5,
    uMax: 1.2,
    saettigungsAnteil: 0,
    ...aenderung,
  }
}

function ergebnis(aenderung: Partial<Simulationsergebnis> = {}): Simulationsergebnis {
  return {
    t: new Float64Array([0, 1]),
    y: new Float64Array([0, 1]),
    u: new Float64Array([1, 1]),
    e: new Float64Array([1, 0]),
    sollwert: 1,
    schrittweite: 0.01,
    dauer: 1,
    endwert: 1,
    eingeschwungen: true,
    instabil: false,
    itae: 5,
    uMax: 1.2,
    saettigungsAnteil: 0,
    hinweise: [],
    ...aenderung,
  }
}

describe('Beurteilung', () => {
  it('meldet einen instabilen Kreis zuerst', () => {
    const satz = beurteile(kennwerte({ ueberschwingen: 400 }), ergebnis({ instabil: true }))
    expect(satz).toContain('instabil')
    expect(satz).not.toContain('%')
  })

  it('sagt bei einer noch laufenden Kurve, dass die Kennwerte geschaetzt sind', () => {
    const satz = beurteile(kennwerte(), ergebnis({ eingeschwungen: false }))
    expect(satz).toContain('noch nicht')
    expect(satz).toContain('Dauer')
  })

  it('nennt den Anschlag, wenn die Stellgroesse dauerhaft in Saettigung haengt', () => {
    const begrenzung: Begrenzung = { aktiv: true, uMin: 0, uMax: 0.5 }
    const satz = beurteile(
      kennwerte({ saettigungsAnteil: 1, bleibendeRegelabweichung: 0.5, yEnd: 0.5 }),
      ergebnis({ saettigungsAnteil: 1 }),
      begrenzung,
    )
    expect(satz).toContain('Anschlag')
    expect(satz).toContain('0,5')
    expect(satz).toContain('nicht erreichen')
  })

  it('sagt bei einem Sollwertsprung von null, dass es nichts zu regeln gibt', () => {
    const satz = beurteile(
      kennwerte({ yEnd: 0, ueberschwingen: null, uMax: 0 }),
      ergebnis({ sollwert: 0, uMax: 0 }),
    )
    expect(satz).toContain('Kein Sollwertsprung')
  })

  it('sagt bei Kp = 0, dass der Regler gar keine Stellgroesse ausgibt', () => {
    const satz = beurteile(
      kennwerte({ yEnd: 0, ueberschwingen: null, uMax: 0, anregelzeit: 0, ausregelzeit: 0 }),
      ergebnis({ uMax: 0 }),
    )
    expect(satz).toContain('keine Stellgroesse')
    // Genau das ist der Punkt: heute meldet die Tafel hier "Anregelzeit 0,000 s".
    expect(satz).not.toContain('Regelt ruhig ein')
  })

  it('benennt die bleibende Regelabweichung mit Richtung', () => {
    const satz = beurteile(
      kennwerte({ yEnd: 0.5, bleibendeRegelabweichung: 0.5 }),
      ergebnis({ endwert: 0.5 }),
    )
    expect(satz).toContain('0,5')
    expect(satz).toContain('unter dem Sollwert')
    expect(satz).toContain('I-Anteil')
  })

  it('erkennt, wenn die Kurve ueber dem Sollwert stehen bleibt', () => {
    const satz = beurteile(
      kennwerte({ yEnd: 1.4, bleibendeRegelabweichung: -0.4 }),
      ergebnis({ endwert: 1.4 }),
    )
    expect(satz).toContain('ueber dem Sollwert')
  })

  it('nennt starkes Ueberschwingen unruhig', () => {
    const satz = beurteile(kennwerte({ ueberschwingen: 54.3, ausregelzeit: 14.3 }), ergebnis())
    expect(satz).toContain('54,3 %')
    expect(satz).toContain('14,3 s')
    expect(satz).toContain('unruhig')
  })

  it('nennt mittleres Ueberschwingen merklich, ohne es zu verurteilen', () => {
    const satz = beurteile(kennwerte({ ueberschwingen: 18.8, ausregelzeit: 233.7 }), ergebnis())
    expect(satz).toContain('18,8 %')
    expect(satz).toContain('merklich')
    expect(satz).not.toContain('unruhig')
  })

  it('lobt eine ruhige Regelung und nennt die Ausregelzeit', () => {
    const satz = beurteile(kennwerte({ ueberschwingen: 4.3, ausregelzeit: 0.21 }), ergebnis())
    expect(satz).toContain('ruhig')
    expect(satz).toContain('0,21 s')
  })

  it('sagt es, wenn die Kurve im Zeitfenster nicht zur Ruhe kommt', () => {
    const satz = beurteile(kennwerte({ ueberschwingen: 30, ausregelzeit: null }), ergebnis())
    expect(satz).toContain('nicht zur Ruhe')
    // Der Baustein darf nicht zusaetzlich zu einer zweiten Zeitangabe fuehren.
    expect(satz).not.toMatch(/zur Ruhe.*(zur Ruhe|bis es steht)/)
  })

  it('formuliert alle Faelle ohne doppelte Satzbausteine', () => {
    const faelle = [
      kennwerte({ ueberschwingen: 54.3, ausregelzeit: null }),
      kennwerte({ ueberschwingen: 18.8, ausregelzeit: null }),
      kennwerte({ ueberschwingen: 0, ausregelzeit: null }),
      kennwerte({ ueberschwingen: 54.3, ausregelzeit: 14.3 }),
      kennwerte({ ueberschwingen: 18.8, ausregelzeit: 233.7 }),
      kennwerte({ ueberschwingen: 0, ausregelzeit: 0.21 }),
    ]
    for (const kw of faelle) {
      const satz = beurteile(kw, ergebnis())
      expect(satz, satz).not.toMatch(/(zur Ruhe|bis es steht|steht nach)[^.]*(zur Ruhe|bis es steht|steht nach)/)
      expect(satz, satz).toMatch(/\.$/)
    }
  })

  it('erwaehnt bei bleibender Abweichung auch starkes Ueberschwingen', () => {
    const satz = beurteile(
      kennwerte({ yEnd: 0.8, bleibendeRegelabweichung: 0.2, ueberschwingen: 54.3 }),
      ergebnis({ endwert: 0.8 }),
    )
    expect(satz).toContain('unter dem Sollwert')
    expect(satz).toContain('54,3 %')
  })

  it('nennt beim Schrittregler das Totband als Ursache, nicht den fehlenden I-Anteil', () => {
    const satz = beurteile(
      kennwerte({ yEnd: 4.8, bleibendeRegelabweichung: 0.2 }),
      ergebnis({ sollwert: 5, endwert: 4.8 }),
      undefined,
      { totband: 0.25 },
    )
    expect(satz).toContain('Totband')
    expect(satz).not.toContain('I-Anteil')
  })

  it('nennt das Totband nur, wenn die Abweichung auch hineinpasst', () => {
    // Groesser als das Totband: dann liegt es nicht am Band, sondern der
    // Regler kommt schlicht nicht weiter (z. B. Stellbereich am Ende).
    const satz = beurteile(
      kennwerte({ yEnd: 3, bleibendeRegelabweichung: 2 }),
      ergebnis({ sollwert: 5, endwert: 3 }),
      undefined,
      { totband: 0.25 },
    )
    expect(satz).not.toContain('Totband')
  })

  it('haengt bei einem negativen Sollwert keine falsche Richtung an', () => {
    const satz = beurteile(
      kennwerte({ yEnd: -1.5, bleibendeRegelabweichung: -0.5, ueberschwingen: 0 }),
      ergebnis({ sollwert: -2, endwert: -1.5 }),
    )
    // y = -1,5 bei w = -2: dem Betrag nach zu wenig, also "unter dem Sollwert"
    // im Sinne von "erreicht ihn nicht".
    expect(satz).toContain('Sollwert')
    expect(satz).not.toContain('NaN')
  })
})

describe('Beurteilung an echten Rechnungen', () => {
  const pt1 = (k: number, t1: number, id: string): Streckenblock => ({ id, art: 'PT1', k, t1 })

  function satzFuer(strecke: Streckenblock[], regler: ReglerParameter, sollwert = 1): string {
    const erg = simuliere({ strecke, regler, sollwert, geschlossen: true })
    const kw = berechneKennwerte(erg.t, erg.y, sollwert, 0.05, erg.endwert, erg.itae, erg.uMax, erg.saettigungsAnteil)
    return beurteile(kw, erg)
  }

  it('beschreibt die dreifache PT1-Kette mit P-Regler als abweichungsbehaftet', () => {
    const satz = satzFuer(
      [pt1(1, 1, 'a'), pt1(1, 1, 'b'), pt1(1, 1, 'c')],
      { typ: 'P', kp: 4, tn: 3, tv: 0.5, n: 10 },
    )
    expect(satz).toContain('unter dem Sollwert')
    expect(satz).toContain('I-Anteil')
  })

  it('beschreibt denselben Kreis mit PI-Regler als sauber einregelnd', () => {
    const satz = satzFuer(
      [pt1(1, 1, 'a'), pt1(1, 1, 'b'), pt1(1, 1, 'c')],
      { typ: 'PI', kp: 1, tn: 3, tv: 0.5, n: 10 },
    )
    expect(satz).toContain('ruhig')
    expect(satz).not.toContain('Sollwert stehen')
  })

  it('meldet einen weggelaufenen Kreis als instabil', () => {
    const satz = satzFuer(
      [pt1(1, 1, 'a'), pt1(1, 1, 'b'), pt1(1, 1, 'c')],
      { typ: 'P', kp: 50, tn: 3, tv: 0.5, n: 10 },
    )
    expect(satz).toContain('instabil')
  })
})
