# Regelstrecke

Regelstrecken simulieren, identifizieren, approximieren und den Regler
auslegen, so wie in LF08 mit WinFACT BORIS und der Formelsammlung V 2.8.
Dazu ein Aufgabenbereich zur Klausurvorbereitung mit Üben- und Klausurstufe
und druckbaren Aufgabenblättern.

Live: https://regler-app.pages.dev

## Bedienung

Aufbau nach Apple Human Interface Guidelines: links Wirkungsplan und
Diagramm, rechts der Inspektor. Oben drei Ansichten, rechts oben Kurve merken
(bzw. Drucken) und ein Knopf für Hell/Dunkel (Sonne/Mond, ohne Wahl folgt er
dem System).

| Ansicht | Wofür |
|---|---|
| **Strecke** | Wirkungsplan aufbauen, Sprungantwort auswerten, approximieren |
| **Aufgabe** | Erkennen, Approximieren, Auslegen; Üben oder Klausur; drucken |
| **Regelkreis** | PID-Regler, Einstellregeln aus Kapitel 3, Führungssprung |

- **Wirkungsplan:** Ein Klick wählt Generator, Block oder Regler aus, die Werte
  stehen im Inspektor. ＋ hängt einen Block an: P, P-T1, P-T2, P-Tn, P-T2s,
  **P-TeTb** (wie in BORIS über Te und Tb), I, Totzeit. Die Vorlagen haben die
  Werte aus den BORIS-Dateien des Unterrichts.
- **Auswertung in Schulschreibweise (FS Kapitel 2):**

  | Strecke | Verfahren | Kennwerte |
  |---|---|---|
  | P | Endwert | KPS (und Tt) |
  | P-T1 | 63-%-Methode und ln-Methode | KPS, T1 |
  | P-Tn, P-Tn-Tt, P-T2, P-TeTb | Wendetangente | KPS, Tu, Tg, Tu/Tg mit fünfstufiger Regelbarkeit |
  | P-T2s | Überschwingweite | KPS, ü, D = 1/√(1 + (π/ln ü)²), Te = 2·tmax, ω₀ |
  | I-T1 | Asymptote | KPS = 1, KIS, TIS, T1 |

  Unter „Rechenweg“ steht jede Rechnung Zeile für Zeile.
- **Approximation (FS Kapitel 1):** Wendetangente → P-T2 (T1 ≠ T2), n gleiche
  Zeitkonstanten, P-T3 mit β, Ormanns, Zeitprozentkennwerte, Strejc. Ein
  Verfahren antippen legt seine Ersatzstrecke gestrichelt über die Kurve.
- **Einstellregeln (FS Kapitel 3):** Chien/Hrones/Reswick (alle Spalten, mit
  und ohne Ausgleich), Oppelt, Samal, Ziegler/Nichols mit Schwingversuch,
  Kuhn, dynamische Kompensation, Preuß, Kessler. Faktoren wie in der
  Formelsammlung, der Reglertyp folgt den eingeschalteten P/I/D-Anteilen.
- **Messung** wie das BORIS-Messfenster: zwei Cursor (ziehen oder Pfeiltasten),
  t, y und x samt Differenz. Bereich aufziehen = Zoom.
- **Aufgabe:**
  - *Erkennen:* Streckentyp ist verdeckt. Typ wählen, Parameter eintragen, das
    Blockschaltbild entsteht aus den Antworten. P-Tn statt P-Tn-Tt gibt
    halbe Punkte.
  - *Approximieren:* Strecke passend zum Verfahren, alle Zwischenwerte abfragen.
  - *Auslegen:* Streckenwerte gegeben, Regler nach einer Regel auslegen, danach
    „Im Regelkreis ansehen“.
  - *Üben:* Cursor, Messung, eigene Tangente bzw. Asymptote, Lösung jederzeit.
  - *Klausur:* Karoraster wie auf Papier, keine Cursor und Messwerte, Punkte
    und Lösung erst nach „Abgeben“.
  - *Drucken:* Aufgabenblatt mit Kurve auf Karopapier, Lösung auf Seite 2.
- **Direktlinks:** `#aufgabe` und `#kreis`.

## Loslegen

```bash
npm install
npm run dev
```

| Befehl | Wirkung |
|---|---|
| `npm run dev` | Entwicklungsserver auf Port 5173 |
| `npm run test` | Rechenkern gegen analytische Lösungen und die Formelsammlung prüfen |
| `npm run build` | Produktionsbuild nach `dist/` |

## Aufbau

```
src/rechnen/        der fachliche Kern, ohne React
  modell.ts           Blockarten, Felder, Vorlagen (Werte aus den BORIS-Dateien)
  ersatz.ts           P-T2 analytisch, Ersatz für P-TeTb
  simulation.ts       offene Strecke und Regelkreis, Endwert aus Weiterrechnung
  auswertung.ts       Identifikation je Streckentyp mit Rechenweg
  approximation.ts    FS Kapitel 1
  einstellregel.ts    FS Kapitel 3, Streckendaten, Schwingversuch
  tabellen.ts         Tabellen der Formelsammlung
  aufgabe.ts          Aufgaben und Prüfen
  *.test.ts           Tests
src/teile/
  Wirkungsplan.tsx    Blockkette mit Auswahl und Palette
  Diagramm.tsx        SVG mit Konstruktion, Cursorn, eigener Geraden, Zoom, Karopapier
  Inspektor.tsx       Block, Kennwerte, Approximation, Einstellregel, Messung
  AufgabeInspektor.tsx Erkennen, Approximieren, Auslegen
  Druckblatt.tsx      Aufgabenblatt zum Drucken
public/thema.js     setzt Hell/Dunkel vor dem ersten Zeichnen (eigene Datei wegen CSP)
docs/entwuerfe/     Gestaltungsentwürfe und Folienabgleich, werden nicht ausgeliefert
```

## Entscheidungen, die man kennen sollte

- **Endwert aus Weiterrechnung:** Die Anzeige endet oft kurz vor dem
  Beharrungswert. Die Simulation rechnet unsichtbar weiter, bis die Kurve
  ruht; KPS und alle Prozentzeiten nutzen diesen Endwert.
- **P-TeTb** wird so gebaut, dass Tu = Te und Tg = Tb exakt herauskommen:
  9,6489 < Tb/Te ≤ 20,088 als P-T2 mit T1 ≠ T2 (α per Iteration),
  darüber P-T1 mit Totzeit, darunter n gleiche Glieder plus Totzeit.
- **P-T3 (β)** liest β aus einer einmal gerechneten Kennlinie Tg/Tu(β) ab,
  beide Fälle (β > 1 und β < 1).
- **Oppelt PD mit Ausgleich:** Die Tabelle nennt TV = 0,22 … 0,5 · Tu. Beim
  Übernehmen wird die Mitte genommen, beim Prüfen zählt der ganze Bereich.
- **Samal:** Die Tabelle gibt KPR · Tu/Tg ohne KPS an; so ist es umgesetzt.
- **CHR ohne Ausgleich, Führung:** TN = ∞, also ohne I-Anteil.
- **Offset bei I-Strecken:** läuft schon vor dem Sprung los; die Auswertung
  zieht diese Steigung ab, Aufgaben mit I-Glied haben Offset 0.
- **Totzeit** kommt aus dem Aufbau, nicht aus der Kurve.

## Was geprüft ist

`npm run test` (52 Tests), unter anderem:

| Fall | Erwartung |
|---|---|
| P-T1 | 63,2 % nach T, Endwert K |
| P-T2s, D = 0,2 | ü = 0,527, D = 0,20, ω₀ = 1/T (Folie: 0,525 → 0,200) |
| P-Tn, n = 3 | Tu/Tg = 0,218 |
| I-T1 | KIS = 1/TIS, T1 = Zeitkonstante, auch mit Offset |
| 2_P-Tn-Tt.bsy | Totzeit 1 s + P-TeTb (2; 1 s; 10 s): Tu = 2 s, Tg = 10 s, KPS = 2 |
| P-TeTb | trifft Te und Tb für Tb/Te = 4, 10, 15, 40 |
| Approximation | P-T2, n·T, P-T3 (β = 2), Ormanns, Zeitprozent, Strejc finden bekannte Strecken wieder |
| Einstellregeln | Faktoren von Oppelt, CHR (Seite 18), Kuhn, Preuß, Kompensation, Kessler |
| Schwingversuch | drei gleiche P-T1: KPRkrit = 8, Tkrit = 2π/√3 |
| Aufgaben | jede gestellte Aufgabe ist lösbar und mit dem eigenen Wert richtig |

## Bekannte Grenzen

- Die Anfasser der eigenen Geraden lassen sich nur mit Maus oder Finger ziehen.
- Kein Einlesen von BORIS-Messdateien (.SIM), kein zweiter Sprung, kein
  Störsprung, keine Sprungantwort einzelner Regelglieder.
- Kein Bode-Diagramm.

## Deploy

Cloudflare Pages, Projekt `regler-app`, Git-Anbindung an
`github.com/hendrikwo2000/regler-app`, Produktionszweig `main`,
Build-Befehl `npm run build`, Ausgabeverzeichnis `dist`.
**Push auf `main` geht live.**

Offen: die Custom Domain `regler.it-wolf.org` ist im Pages-Projekt eingetragen,
steht aber auf "pending", solange der DNS-Eintrag fehlt - CNAME `regler` auf
`regler-app.pages.dev`, Proxy an.

Die Node-Version für den Build steht in `.node-version`, die Sicherheits-Header
in `public/_headers` (kommen beim Build nach `dist/`).
