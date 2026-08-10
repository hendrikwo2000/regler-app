# Oberflaeche entschlacken

Stand 10.08.2026. Entwurf, abgestimmt mit Hendrik.

## Warum

Die Oberflaeche zeigt im Startzustand **61 Bedienelemente** (13 Schieber,
14 Zahlenfelder, 26 Knoepfe, 6 Checkboxen) und 396 Woerter Text - alles
gleichzeitig, alles gleich gewichtet. Nichts sagt, womit man anfangen soll.
Hendrik selbst, der die App gebaut hat, beschreibt sich beim Bedienen als
ueberfordert; ein Mitschueler waere es erst recht.

Fachlich stimmt die App (49 Tests gruen, Einstellregeln gegen die
Tabellenwerke geprueft). Das Problem liegt allein in der Darbietung.

## Wofuer die App da ist

Werkzeug fuer die Technikerausbildung Elektrotechnik **und Vorzeigeprojekt**.
Daraus folgt die zentrale Randbedingung: der Funktionsumfang muss **sichtbar
bleiben**. Nichts wird geloescht, nichts so tief weggeklappt, dass ein
Betrachter es uebersieht. Eine aufgeraeumte Oberflaeche ist selbst ein
Koennensbeweis - eine beschnittene nicht.

## Was gebaut wird

Drei Aenderungen an der Oberflaeche, dazu vier Fehlerkorrekturen, die beim
Bedienen im Weg stehen. Der Rechenkern (`src/rechnen/`) bleibt unangetastet,
bis auf das Ausduennen instabiler Kurven.

### 1. Abschnitte zum Aufklappen

Jeder Bereich bleibt als Zeile mit Ueberschrift sichtbar, die selteneren sind
zugeklappt:

```
Kopf   Regelkreis-Simulator    [Heizung] [Motordrehzahl] [Lehrbuch-Strecke]   auto|hell|dunkel

LINKS                                    RECHTS
▾ Regelstrecke        (offen)            Diagramm
▾ Regler              (offen)            ► Klartext-Satz              (neu)
  Typ, Kp, Tn                            Anzeige-Schalter
  ▸ Feineinstellung  (zu: Tv, N)         ▾ Kennwerte      (offen, 4 Zeilen)
▸ Stoergroesse        (zu)                 ▸ weitere Kennwerte (zu)
▸ Stellgroessenbegrenzung (zu)           ▸ Kurven vergleichen (zu)
▸ Einstellregeln      (zu)               ▸ Export             (zu)
```

**Nachgemessen nach der Umsetzung:** die im Entwurf geschaetzten "rund 20
Bedienelemente" waren zu optimistisch - es sind 56 statt vorher 61. Die
Schaetzung hatte die Regelstrecke uebersehen: allein die drei PT1-Bloecke
bringen 24 Bedienelemente mit, der Regler weitere 13, und beides muss offen
bleiben, weil es das eigentliche Werkzeug ist.

Was tatsaechlich abgenommen hat, ist die gleichzeitige Forderung an den
Benutzer:

| | vorher | nachher |
|---|---|---|
| Bereiche, die gleichzeitig Aufmerksamkeit verlangen | 8 | 2 (Strecke, Regler) |
| Zeilen in der Kennwerte-Tafel | 9 bis 10 | 4 |
| Woerter auf der Seite | 396 | 251 |
| Einstiegspunkte | keine | 3 Beispiele |
| Deutung des Ergebnisses | keine | ein Satz, immer sichtbar |

Die Zahl der Bedienelemente war die falsche Messgroesse: was ueberfordert hat,
war nicht ihre Menge, sondern dass alles gleich wichtig aussah.

Zwei Verschiebungen gegenueber heute:

- Die **Stellgroessenbegrenzung** wandert aus dem Regler-Panel in einen
  eigenen Abschnitt.
- **Tv und N** wandern in eine Unter-Klappe "Feineinstellung". Sie oeffnet
  sich automatisch, sobald ein Reglertyp mit D-Anteil gewaehlt wird (D, PD,
  PID) - sonst waeren die Felder unauffindbar.

Welche Abschnitte offen sind, merkt sich die App in `localStorage` unter dem
Schluessel `regler-abschnitte`. Fehlt der Eintrag oder ist er unlesbar, gilt
die Voreinstellung oben. Das ist die einzige Speicherung; Strecken- und
Reglerwerte werden weiterhin nicht gespeichert.

**Kennwerte offen:** Ueberschwingweite, Ausregelzeit, bleibende
Regelabweichung, Beharrungswert y(∞). In "weitere Kennwerte": Anregelzeit,
Anstiegszeit, ITAE, |u|max, Zeit in Saettigung, Sollwert w.

### 2. Klartext-Satz unter dem Diagramm

Ein bis zwei Saetze, immer sichtbar, direkt unter dem Diagramm. Beurteilt die
Kurve, gibt aber **keinen Stellbefehl** - Faustregeln wie "Kp verkleinern"
stimmen nicht in jeder Lage, und ein falscher Rat faellt im Vorzeigeprojekt
zurueck.

Reine Funktion `beurteile(kennwerte, ergebnis, begrenzung, sollwert): string`
in einer neuen Datei `src/rechnen/beurteilung.ts`. Kein React, keine
Seiteneffekte, damit direkt testbar. Die Faelle werden in dieser Reihenfolge
geprueft, der erste passende gewinnt:

| Nr | Bedingung | Text |
|---|---|---|
| 1 | `ergebnis.instabil` | "Der Kreis ist instabil - die Regelgroesse laeuft weg." |
| 2 | `!ergebnis.eingeschwungen` | "Die Kurve steht am Ende noch nicht still. Die Kennwerte sind deshalb nur geschaetzt - Dauer erhoehen." |
| 3 | `saettigungsAnteil > 0,9` | "Die Stellgroesse haengt am Anschlag u_max = X. Der Kreis kann den Sollwert nicht erreichen." |
| 4 | `\|e_bleibend\| > 0,02 · \|w\|` | "Bleibt X unter dem Sollwert stehen - ohne I-Anteil verschwindet das nicht." (bei `y∞ > w`: "ueber dem Sollwert") |
| 5 | `ue > 25` | "Schwingt kraeftig ueber (X %) und braucht Y s, bis es steht - fuer die meisten Anwendungen zu unruhig." |
| 6 | `ue > 8` | "Schwingt merklich ueber (X %), steht nach Y s." |
| 7 | sonst | "Regelt ruhig ein, praktisch ohne Ueberschwingen, nach Y s." |

Sonderfaelle: Ist `w = 0`, lautet der Satz "Kein Sollwertsprung eingestellt -
es gibt nichts zu regeln." Ist `Kp = 0` oder liefert der Regler dauerhaft
`u = 0` (reiner I-Regler mit Tn = 0, reiner D-Regler mit Tv = 0), lautet er
"Der Regler gibt keine Stellgroesse aus - die Regelgroesse bleibt bei null."
Diese beiden gehen den Faellen 1-7 voraus, weil dort sonst Zahlen stehen,
die zwar rechnerisch stimmen, aber das Gegenteil dessen nahelegen, was
passiert (heute meldet die Tafel bei Kp = 0 eine "Anregelzeit 0,000 s").

Ist die Ausregelzeit `null` (nie erreicht), tritt an ihre Stelle "und kommt im
Zeitfenster nicht zur Ruhe".

Die bestehenden gelben Warnungen bleiben, wo sie sind. Faelle 1 und 2 doppeln
sie bewusst: der Klartext-Satz ist die eine Stelle, an der immer etwas steht.

### 3. Drei Beispiele

Knoepfe im Kopf. Ein Klick setzt Strecke, Regler und Sollwert; Snapshots,
Stoergroesse und Begrenzung werden dabei zurueckgesetzt. Werte sind
durchgerechnet (siehe "Geprueft"):

| Knopf | Strecke | Regler | Ergebnis |
|---|---|---|---|
| Heizung | PT1 (K=2; T1=120 s) -> Totzeit (Tt=20 s) | PI, Kp=1, Tn=60 s | ue 18,8 %, Ausregelzeit 233,7 s |
| Motordrehzahl | PT1 (K=1,5; T1=0,3 s) -> PT1 (K=1; T1=0,05 s) | PI, Kp=2, Tn=0,3 s | ue 4,3 %, Ausregelzeit 0,21 s |
| Lehrbuch-Strecke | 3 x PT1 (K=1; T1=1 s) | P, Kp=4 | ue 54,3 %, bleibende Regelabweichung 0,2 |

Begruendung der Auswahl:

- **Heizung**: traege Strecke mit Verzugszeit. Auf P umschalten macht die
  bleibende Regelabweichung 0,33 sichtbar; die Sprungantwort-Einstellregel
  liefert Kp = 2,55 / Tn = 66,7 s und damit einen sichtbaren Vergleich.
- **Motordrehzahl**: der zweite PT1-Block ist der unterlagerte Stromregelkreis.
  Er ist nicht nur fachlich richtiger als ein einzelnes PT1, sondern noetig,
  damit das Wendetangenten-Verfahren ueberhaupt anwendbar ist - bei einem
  einzelnen PT1 lehnt es mit "keine Verzugszeit Tu" ab.
- **Lehrbuch-Strecke**: heutiger Startzustand, aber mit P-Regler bei Kp = 4 -
  genau dem halben Kkrit = 8, also dem Ziegler-Nichols-Fall aus dem
  Unterricht.

Der Startzustand der App bleibt wie heute (3 x PT1, PI, Kp=1, Tn=3 s).

## Fehler, die mitbehoben werden

1. **Einfrieren bei instabiler Kurve.** `simuliere` ueberspringt bei
   `instabil` das Ausduennen (`kreis.ts`, Ende der Funktion) und reicht bis zu
   300.001 Punkte an das Diagramm weiter; gemessen 956 ms Rechenzeit plus ein
   SVG-Pfad mit 300.000 Punkten. Beim Ziehen eines Schiebers steht die Seite
   dann sekundenlang. Behebung: auch im instabilen Fall auf `ZIELPUNKTE`
   ausduennen. Der Zuschnitt bleibt aus - die weglaufende Kurve soll ganz zu
   sehen sein, nur eben mit 2000 statt 300.000 Punkten.
2. **Zahlenfelder zeigen etwas anderes, als gerechnet wird.** `Schieber`
   uebernimmt jeden endlichen Wert (`Number('') === 0`), die Aufrufer klemmen
   still per `Math.max(0.001, …)`, und der Textabgleich laeuft nur bei
   Aenderung des *Werts*. Folge: das Feld laesst sich nicht leeren (springt
   auf 0,001) und zeigt nach Eingabe von "-2" weiter "-2", waehrend mit 0,001
   gerechnet wird. Behebung: leerer Text ist ein erlaubter Zwischenzustand
   (kein `onWert`), und beim Verlassen des Feldes wird der tatsaechlich
   verwendete Wert zurueckgeschrieben.
3. **Fehlermeldung der Einstellregeln bleibt stehen.** Nach Streckenaenderung
   behauptet sie Falsches ("Diese Strecke hat praktisch keine Verzugszeit Tu",
   obwohl inzwischen eine Totzeit angehaengt ist). Behebung: Meldung und
   Fehler zuruecksetzen, sobald sich die Strecke aendert - analog zur
   Wendetangente in `App.tsx`.
4. **Legende ohne Hintergrund** liegt mitten in den Kurven. Behebung: dasselbe
   Kaestchen wie beim Fadenkreuz (`rect` mit `f.grund`), Breite aus der
   laengsten Beschriftung.

Ausserdem der Einzeiler: **"u(t) in Saettigung"** erscheint in der Legende,
sobald die Begrenzung aktiv ist - auch ohne jede Saettigung. Bedingung um
`saettigungsAnteil > 0` ergaenzen.

## Nicht in dieser Runde

Bewusst aufgeschoben, damit der Umbau ueberschaubar bleibt: das mobile Layout
(Diagramm erst nach 2400 px Scrollen, Beschriftung effektiv 6,1 px, Knoepfe
23 x 24 px, kein Fadenkreuz per Touch), Zustand in der URL zum Teilen,
`aria-pressed` und Live-Regionen, Snapshot-Bezeichnungen, D-Anteil wahlweise
auf y, I-Glied als Streckenblock.

## Aufbau

| Datei | Aenderung |
|---|---|
| `src/teile/Abschnitt.tsx` | neu: aufklappbarer Abschnitt (Ueberschrift, Pfeil, Inhalt), gesteuert von aussen |
| `src/teile/abschnitte.ts` | neu: Zustand der Klappen, Lesen/Schreiben in localStorage |
| `src/rechnen/beurteilung.ts` | neu: `beurteile(...)` - reine Funktion, liefert den Klartext-Satz |
| `src/rechnen/beurteilung.test.ts` | neu: ein Test je Fall der Tabelle |
| `src/teile/beispiele.ts` | neu: die drei Szenarien als Datensaetze |
| `src/teile/Beispielwahl.tsx` | neu: die drei Knoepfe im Kopf |
| `src/App.tsx` | Abschnitte einsetzen, Beispiele laden, Klartext-Satz einsetzen, Meldung der Einstellregeln bei Streckenaenderung loeschen |
| `src/teile/Reglerfeld.tsx` | Begrenzung raus, Tv/N in "Feineinstellung" |
| `src/teile/Kennwerttafel.tsx` | vier Zeilen offen, Rest in "weitere Kennwerte" |
| `src/teile/Schieber.tsx` | leeres Feld erlaubt, Wert beim Verlassen zurueckschreiben |
| `src/teile/Streckenliste.tsx` | Klemmung sichtbar machen statt still |
| `src/teile/Diagramm.tsx` | Legende mit Hintergrund, Saettigungseintrag nur bei echter Saettigung |
| `src/rechnen/kreis.ts` | instabile Kurven ausduennen |
| `src/rechnen/simulation.test.ts` | Test ergaenzen: instabiles Ergebnis hat hoechstens `ZIELPUNKTE` Punkte |
| `src/teile/beispiele.test.ts` | neu: die drei Beispiele starten stabil und liefern die Kennwerte der Tabelle |
| `README.md` | Bedienungsanleitung auf die neue Gliederung ziehen |

`Abschnitt.tsx` bekommt den offen/zu-Zustand als Eigenschaft und meldet
Aenderungen nach oben; das Merken liegt allein in `abschnitte.ts`. So bleibt
die Komponente ohne eigenes Gedaechtnis und einzeln pruefbar.

## Geprueft

Die Werte der drei Beispiele und die Laufzeiten stammen aus Messungen gegen
den bestehenden Rechenkern am 10.08.2026 (Wegwerf-Test, nicht eingecheckt).
Alle drei starten stabil und eingeschwungen; die teuerste Rechnung war die
Heizung mit 15 ms.

Nach dem Umbau muessen gruen sein: die vorhandenen 49 Tests, die neuen Tests
zu Beurteilung, Beispielen und Ausduennung. Dazu von Hand im Browser: alle
Abschnitte auf und zu, Neuladen behaelt den Klappzustand, die drei Beispiele,
Zahlenfeld leeren und neu tippen, ein instabiler Kreis bleibt bedienbar.
