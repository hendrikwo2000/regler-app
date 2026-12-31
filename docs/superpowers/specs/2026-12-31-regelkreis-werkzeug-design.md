# Regelkreis im Look "Werkzeug"

Stand 31.12.2026. Vorlage zum Ansehen: `docs/entwuerfe/a5-kreis.html` (Look 1).

## Absicht

Die App soll einfacher zu bedienen und uebersichtlicher sein, sich mehr wie
WinFACT BORIS anfuehlen und nicht nach KI aussehen. Der Regelkreis soll wie im
Unterricht gezeichnet sein, und man soll sehen, welche Groesse man regelt.

**Ziele:** fester Wirkungsplan in einer Zeile, drei Darstellungen, waehlbare
Regelgroesse, Stoergroesse z, mehr Streckentypen, Messdaten laden.

**Keine Ziele:** freie Zeichenflaeche, Handy als Hauptgeraet (Laptop zuerst).

**Gescheitert waere es,** wenn Aufgabenmodus, Approximation, Einstellregeln oder
Druckblatt danach fehlen oder andere Zahlen liefern als heute.

## Wege

| Weg | Dafuer | Dagegen |
|-----|--------|---------|
| **Fester Plan (gewaehlt)** | immer uebersichtlich, einfach, wie die Lehrbilder | Block-Anordnung nicht frei |
| Freie Zeichenflaeche wie BORIS | naeher am Unterricht | viel Arbeit, schwerer zu bedienen, am Handy kaum nutzbar |

Look: **Werkzeug** (kantig, graue Leisten, gelbliche Bloecke), nicht "Skript".

## Oberflaeche

- Oben: Strecke | Aufgabe | Regelkreis, rechts Kurve merken und Sonne/Mond.
- Werkzeugzeile: "Geregelt wird", Darstellung, "Messdaten laden".
- Darunter der Wirkungsplan in voller Breite, darunter links das Diagramm,
  rechts die Einstellungen des angetippten Blocks samt Kennwerten.
- Alle drei Ansichten im selben Look. Das Druckblatt bleibt, wie es ist.
- Darstellungen im Regelkreis:
  - **Einfach:** w, Vergleich, Regler, Regelstrecke, Rueckfuehrung, z.
  - **DIN IEC:** dazu w-Bildner, Regelglied, Steller, Stellglied, Messglied,
    Rahmen Regler / Regel- / Stelleinrichtung; c, w, e, m, y, x, r, z.
  - **Steuerung:** Steuerglied, Steller, Stellglied, Steuerstrecke, ohne
    Rueckfuehrung; feste Stellgroesse y = w / KS.
- Besteht die Strecke aus mehreren Bloecken, stehen sie im Fenster des Blocks
  "Regelstrecke" (anhaengen, entfernen, einstellen) - so bleibt der Plan einzeilig.

## Funktion

- **Regelgroesse:** "Allgemein (V)" ist Standard und verhaelt sich wie heute
  (wichtig fuer Klausuraufgaben). Dazu Temperatur, Fuellstand, Drehzahl, Druck:
  setzt Blocknamen, Einheiten, Stoerung und Beispielwerte.
- **Stoergroesse z:** Sprung am Streckeneingang, Hoehe und Zeitpunkt
  einstellbar, Standard 0 (aus).
- **Streckentypen neu:** I, I-Tt, P-T1-Tt, P-T2 aperiodisch als Vorlagen.
- **Messdaten:** `.SIM` aus BORIS (zwei Spalten Zeit und Wert, E-Schreibweise)
  und CSV; eine Datei fuer x, wahlweise eine fuer y. Auswertung mit
  Wendetangente und Messcursor. Die Datei bleibt im Browser.

## Meine Festlegungen (bitte pruefen)

- Die Darstellung aendert nur das Bild; Steller, Stellglied und Messglied sind
  in der Rechnung ideal (Faktor 1) und im Fenster nur erklaert.
- Die Beispielwerte je Regelgroesse sind frei gewaehlt, keine Anlagendaten.
- Dunkelmodus bleibt.

## Reihenfolge (jede Stufe fuer sich live)

1. Look Werkzeug und einzeiliger Wirkungsplan mit drei Darstellungen.
2. Stoergroesse z.
3. Regelgroesse mit Praxisbeispielen.
4. Neue Streckentypen.
5. Messdaten laden.

## Dem Umsetzer ueberlassen

Aufteilung der Komponenten, Zeichnung des Plans (SVG), Tests. Alle bestehenden
Tests bleiben gruen; neue Rechenwege bekommen eigene Gegenrechnungen.
