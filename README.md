# Regelstrecke

Regelstrecken simulieren und aus der Sprungantwort identifizieren, so wie in
LF08 mit WinFACT BORIS: Strecke aus Blöcken aufbauen, Sprungantwort ansehen,
Kennwerte mit dem passenden Verfahren ablesen, das Ablesen üben und danach den
Regler einstellen.

Live: https://regler-app.pages.dev

## Bedienung

Oben drei Ansichten:

| Ansicht | Wofür |
|---|---|
| **Strecke** | Wirkungsplan aufbauen und die offene Sprungantwort auswerten |
| **Aufgabe** | eine verdeckte Strecke des gewählten Typs ablesen und prüfen lassen |
| **Regelkreis** | dieselbe Strecke mit PID-Regler, Führungssprung, Einstellregeln |

- **Wirkungsplan:** Jeder Block öffnet seine Werte als kleines Fenster darunter.
  Klick daneben oder Escape schließt es. Der **Generator** springt wie in BORIS
  bei der Verzugszeit TD von Offset auf Offset + Amplitude; dort steht auch die
  Simulationszeit. **＋** hängt einen Block an (P, P-T1, P-T2, P-Tn, P-T2s, I, Totzeit).
- **Auswertung je Streckentyp**, so wie im Unterricht:

  | Strecke | Verfahren | Kennwerte |
  |---|---|---|
  | P | Endwert | Ks (und Tt) |
  | P-T1 | 63-%-Punkt | Ks, T (und Tt) |
  | P-Tn, P-Tn-Tt, P-T2 | Wendetangente | Ks, Tu, Tg, Tu/Tg, dazu n und T nach Strejc |
  | P-T2s | Überschwingweite | Ks, ü, Te, D = −ln ü / √(π² + ln² ü), T = Te·√(1−D²)/2π |
  | I-T1 | Asymptote | Ki, T1 |

- **Messung** wie das BORIS-Messfenster: Cursor 1 und 2 ziehen (oder anwählen und
  mit den Pfeiltasten schieben, Umschalt = größere Schritte), Tabelle zeigt t, y
  und x samt Differenz. **Zoom:** auf freier Fläche einen Bereich aufziehen,
  Doppelklick oder „Ganze Kurve“ zurück.
- **Aufgabe:** Streckentyp wählen, die App würfelt Werte, Sprunghöhe und Offset.
  Bei Wendetangente und Asymptote lässt sich eine eigene Gerade mit zwei
  Anfassern anlegen; die App rechnet aus ihr Tu/Tg bzw. Ki/T1. Bis 10 % daneben
  zählt als richtig.
- **Regelkreis:** PID-Block mit einzeln schaltbaren Anteilen (wie in BORIS),
  Einstellregeln Chien/Hrones/Reswick (aperiodisch und 20 %) und
  Ziegler/Nichols aus Ks, Tu, Tg der offenen Strecke. Beim ersten Wechsel wird
  der Regler einmal nach CHR aperiodisch vorbelegt.
- **Direktlinks:** `#aufgabe` und `#kreis` öffnen gleich die Ansicht.
- Darstellung Automatisch / Hell / Dunkel oben rechts, gespeichert im Browser.

## Loslegen

```bash
npm install
npm run dev
```

| Befehl | Wirkung |
|---|---|
| `npm run dev` | Entwicklungsserver auf Port 5173 |
| `npm run test` | Rechenkern gegen analytische Lösungen prüfen |
| `npm run build` | Produktionsbuild nach `dist/` |

## Aufbau

```
src/rechnen/       der fachliche Kern, ohne React
  modell.ts          Blockarten, Felder, Vorlagen, automatische Dauer
  simulation.ts      offene Strecke und Regelkreis, feste Schrittweite
  auswertung.ts      Identifikation je Streckentyp, Kennwerte des Kreises
  einstellregel.ts   CHR und Ziegler/Nichols als Tabelle
  aufgabe.ts         Zufallsaufgaben und Prüfen
  kern.test.ts       Tests gegen Systeme mit bekannter Lösung
src/teile/         React-Komponenten
  Wirkungsplan.tsx   Blockkette, Fenster, Palette, PID-Block
  Diagramm.tsx       SVG mit Konstruktion, Cursorn, eigener Gerade, Zoom
  Seitenspalte.tsx   Kennwerte, Messung, Ablesung, gemerkte Kurven
public/thema.js    setzt Hell/Dunkel vor dem ersten Zeichnen (eigene Datei wegen CSP)
docs/entwuerfe/    Gestaltungsentwürfe, werden nicht ausgeliefert
```

## Entscheidungen, die man kennen sollte

- **Rechnung:** P-T1-Glieder exakt (e^(−dt/T)), P-T2s per RK4, Totzeit als
  Ringpuffer, I-Glied mit konstantem Eingang je Schritt. Schrittweite ≤ kleinste
  Zeitkonstante / 200 und so gewählt, dass TD genau auf dem Raster liegt. Im
  Regelkreis sieht der Regler die Regelgröße des vorigen Schritts; bei dieser
  Schrittweite ist der Versatz nicht sichtbar.
- **Offset:** Die offene Strecke startet im Beharrungszustand des Offsets, der
  Regelkreis läuft vorher mit konstantem Sollwert ein. Ein I-Glied hat keinen
  Beharrungszustand und läuft mit Offset schon vor dem Sprung los; die
  Auswertung zieht diese Steigung ab und weist auf die Ungenauigkeit hin.
  Aufgaben mit I-Glied haben deshalb immer Offset 0.
- **Verfahren nach Aufbau:** Welches Verfahren gilt, folgt aus den Blöcken
  (`methodeFuer`). Ein P-T2s, das hinter trägen Gliedern gar nicht überschwingt,
  fällt auf die Wendetangente zurück.
- **Totzeit** kommt aus dem Aufbau, nicht aus der Kurve: Bei flach anlaufenden
  P-Tn-Ketten würde die gemessene Totzeit zu lang.
- **Instabil** heißt: Rechnung weggelaufen oder Schwingung im letzten Viertel
  größer als im zweiten.

## Was geprüft ist

`npm run test`, unter anderem:

| Fall | Erwartung |
|---|---|
| P-T1 | 63,2 % nach T, Endwert K |
| Totzeit | exakt um Tt verschoben |
| Offset | Start im Beharrungszustand, Ks bleibt K |
| P-Tn, n = 3 | Tu/Tg = 0,218, Strejc erkennt n = 3, Tg = 3,695·T |
| P-T2s, D = 0,2 | ü = 0,527, zurückgerechnet D = 0,20 und T (wie auf der LF08-Folie 0,525 → 0,200) |
| I-T1 | Ki = 1/Ti, T1 = Zeitkonstante, auch mit Offset |
| P-Regler an P-T1 | bleibende Abweichung 1/(1 + Kp·Ks) |
| P-Regler an drei gleichen P-T1 | stabil bei Kp = 6, instabil bei Kp = 10 (Kkrit = 8) |
| CHR aperiodisch PI | Kp = 0,35·Tg/(Ks·Tu), Tn = 1,2·Tg |
| Aufgaben | für alle Typen auswertbar und mit dem eigenen Wert prüfbar |

## Bekannte Grenzen

- Die Anfasser der eigenen Geraden lassen sich nur mit Maus oder Finger ziehen,
  nicht per Tastatur.
- Das Werte-Fenster kann am Laptop den oberen Teil des Diagramms verdecken.
- Kein Bode-Diagramm, keine Störgröße, keine Stellgrößenbegrenzung (bewusst
  entfernt, siehe Git-Verlauf bis Commit 6467f39 für die alte Fassung mit
  Schrittregler der ESP32-Lüftersteuerung).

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
