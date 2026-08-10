# Regelkreis-Simulator

Regelstrecke (PT1, PT2, Totzeit, beliebig verkettet) und Regler (P, I, D, PI, PD,
PID) einstellen, Sprungantwort des geschlossenen Kreises samt Kennwerten live
sehen, Diagramm und Daten exportieren. Reines Frontend, kein Backend, keine
Datenspeicherung.

Live: **regler-app.pages.dev**, geplant unter **regler.it-wolf.org**

## Bedienung

Alles reagiert live - kein "Berechnen"-Knopf noetig. Sobald ein Schieber, ein
Zahlenfeld oder ein Reglertyp geaendert wird, rechnet die Simulation neu und
Diagramm sowie Kennwerte-Tafel aktualisieren sich sofort.

**Am schnellsten faengt man mit einem Beispiel an** (Knoepfe oben im Kopf):

| Beispiel | Strecke | Regler | Wozu |
|---|---|---|---|
| Heizung | PT1 (K=2; T1=120 s) + Totzeit 20 s | PI, Kp=1, Tn=60 s | traege Strecke mit Verzugszeit; auf P umschalten zeigt die bleibende Regelabweichung |
| Motordrehzahl | PT1 (K=1,5; T1=0,3 s) + PT1 (K=1; T1=0,05 s) | PI, Kp=2, Tn=0,3 s | schnelle Kaskade mit unterlagertem Stromregelkreis |
| Lehrbuch-Strecke | 3 x PT1 (K=1; T1=1 s) | P, Kp=4 | halbes Kkrit = 8, der Ziegler-Nichols-Fall |

Ein Beispiel setzt Strecke, Regler und Sollwert; Stoergroesse, Begrenzung und
Snapshots gehen dabei auf null zurueck.

**Unter dem Diagramm steht immer ein Satz in Klartext**, der die Kurve
beurteilt - ob sie ueberschwingt, wie lange sie braucht, ob eine bleibende
Regelabweichung stehen bleibt oder der Kreis instabil ist. Absichtlich ohne
Stellbefehl: Faustregeln wie "Kp verkleinern" stimmen nicht in jeder Lage.

**Die selteneren Bereiche sind zugeklappt** - Stoergroesse,
Stellgroessenbegrenzung, Einstellregeln, Kurvenvergleich, Export und die
Feineinstellung des D-Anteils. Die Ueberschrift bleibt sichtbar, rechts daneben
steht der aktuelle Stand ("aus", "2 von 4"), damit man einen aktiven Bereich
nicht uebersieht. Was offen war, merkt sich die App ueber das Neuladen hinweg
(`localStorage`, Schluessel `regler-abschnitte`); Strecken- und Reglerwerte
werden weiterhin nicht gespeichert.

Die Kennwerte-Tafel zeigt vier Werte offen - Ueberschwingweite, Ausregelzeit,
bleibende Regelabweichung und Beharrungswert. Anregelzeit, Anstiegszeit, ITAE,
|u|max, Sollwert und die Zeit in Saettigung stehen unter "weitere Kennwerte".

### Grundlagen

1. **Regelstrecke aufbauen** (linke Spalte, oben): Start ist eine Reihenschaltung
   aus drei PT1-Gliedern. Mit `+ PT1` / `+ PT2` / `+ Totzeit` weitere Bloecke
   anhaengen, mit `↑`/`↓` umsortieren, mit `✕` entfernen (mindestens ein Block
   muss bleiben). Jeder Block hat eigene Schieber - K und T1 beim PT1, K, T und
   Daempfungsgrad D beim PT2 (D < 1 schwingt, D ≥ 1 nicht), Tt bei der Totzeit.
   Die Reihenfolge der Bloecke aendert die Kurve rechnerisch nicht, nur die
   Totzeit reagiert an vorderster Stelle numerisch minimal anders (siehe
   *Bekannte Grenzen*).
2. **Reglertyp waehlen** (P, I, D, PI, PD, PID) und Kp/Tn einstellen; Tv und N
   stehen unter "Feineinstellung des D-Anteils", die sich von selbst
   aufklappt, sobald ein Reglertyp mit D-Anteil gewaehlt wird. Felder,
   die der gewaehlte Typ nicht braucht (z. B. Tn beim P-Regler), werden
   automatisch ausgegraut - ihr Wert bleibt aber gespeichert, falls spaeter
   wieder ein Typ mit diesem Anteil gewaehlt wird.
3. **Sollwertsprung w** einstellen - die Hoehe des Fuehrungsgroessensprungs bei
   t = 0.
4. **Ergebnis ablesen**: y(t) (blaue Kurve) gegen w (graue gestrichelte Linie).
   Unter dem Diagramm zeigt die Kennwerte-Tafel Ueberschwingweite, Anregelzeit,
   Ausregelzeit, Anstiegszeit, bleibende Regelabweichung, Beharrungswert, ITAE
   und die maximale Stellgroesse. Das Toleranzband (±1/2/5 %) bestimmt, wann
   Anregel- und Ausregelzeit als "erreicht" gelten.
5. Mit der Maus ueber dem Diagramm erscheint ein Fadenkreuz mit den exakten
   Werten (t, y, u, e) an dieser Stelle.

**Worauf achten:** Ein reiner **I-Regler** reagiert traege (kein sofortiger
P-Sprung), ein reiner **D-Regler** regelt eine bleibende Regelabweichung gar
nicht aus - beide sind zu Demonstrationszwecken eingebaut, in der Praxis kaum
eigenstaendig im Einsatz. Erscheint eine gelbe Warnung "instabil" (Kp
verkleinern oder Tn vergroessern) oder "noch nicht eingeschwungen" (Feld
"Dauer" rechts oberhalb des Diagramms von Hand erhoehen, z. B. auf `50`),
ist die Kennwerte-Tafel unsicher bzw. ausgeblendet.

### Etwas tiefer

- **Automatische Einstellregeln** (Panel "Einstellregel anwenden"): Verfahren
  waehlen (Ziegler-Nichols Schwingungsversuch/Sprungantwort, Chien-Hrones-Reswick)
  und auf "Werte ... berechnen und uebernehmen" klicken - Kp/Tn/Tv werden
  automatisch gesetzt. Funktioniert nur fuer P-, PI- und PID-Regler; bei I, D
  und PD erscheint eine Begruendung statt einer Zahl, weil die Tabellenwerke
  dafuer keine Faktoren kennen. Manche Strecken (reine PT1/PT2) werden mit
  einem P-Regler nie instabil - der Schwingungsversuch meldet das dann im
  Klartext, in dem Fall die Sprungantwort-Methode nutzen.
- **Stellgroessenbegrenzung + Anti-Windup**: Checkbox im Regler-Panel aktivieren,
  u_min/u_max setzen. Wichtig: der im Beharrungszustand noetige u-Wert muss
  innerhalb der Grenzen erreichbar sein, sonst regelt der Kreis nie auf w ein
  (Beispiel: bei w = 1 und Streckenverstaerkung K = 1 braucht u_max mindestens
  1). Die Kennwert-Tafel zeigt dann zusaetzlich "Zeit in Saettigung", und die
  u(t)-Kurve (Checkbox "Stellgroesse u(t)" unter dem Diagramm) hebt
  Saettigungsphasen rot hervor.
- **Stoergroessensprung** (Felder Δz/tz unten in der Regelstrecke-Spalte): Δz = 0
  heisst deaktiviert. tz muss innerhalb der Simulationsdauer liegen - sonst
  warnt die Oberflaeche, dass die Stoerung nie eintritt.
- **Abtastender Schrittregler** (Reglertyp "Schritt", Panel "Digitaler
  Regler"): kein P-, I- oder D-Anteil, sondern eine feste Stellgeschwindigkeit
  je Takt, dazu ein Totband. So arbeiten viele einfache
  Mikrocontroller-Regelungen. Zwischen zwei Takten bleibt die Stellgroesse
  unveraendert (Halteglied) - im Diagramm als Treppe zu sehen, wenn man
  "Stellgroesse u(t)" einschaltet. Der Knopf "Werte der ESP32-Lueftersteuerung
  uebernehmen" setzt Strecke, Stellbereich und alle Schrittwerte in einem Zug,
  siehe *Beispiel: eine echte Mikrocontroller-Regelung*.
- **Kurvenvergleich**: "+ Snapshot hinzufuegen" friert die aktuelle Kurve samt
  Reglerparametern ein (bis zu vier gleichzeitig, farbig unterscheidbar im
  Diagramm und in der Vergleichstabelle). Praktisch, um z. B. zwei
  Kp-Werte direkt gegenueberzustellen, bevor man sich entscheidet.
- **Export**: PNG/SVG exportieren immer die helle Fassung des Diagramms; die
  CSV enthaelt zusaetzlich alle Kennwerte im Kopf sowie - falls Snapshots aktiv
  sind - deren Kennwerte als Vergleich (nicht als eigene Zeitreihen, siehe
  *Entscheidungen*).

### Beispiel: PID-Regler tunen und gegen eine Stoerung pruefen

1. Regelstrecke auf eine Strecke mit spuerbarer Verzugszeit umbauen: einen
   PT1-Block auf K = 2, T1 = 3 s setzen und einen Totzeit-Block mit Tt = 1 s
   anhaengen (die anderen beiden PT1-Bloecke entfernen).
2. Reglertyp PID waehlen, im Panel "Einstellregel anwenden" das Verfahren
   "Ziegler-Nichols, Sprungantwort" waehlen und uebernehmen. Das Diagramm zeigt
   jetzt eine typische PID-Sprungantwort mit sichtbarem Ueberschwingen.
3. Auf "+ Snapshot hinzufuegen" klicken - diese Einstellung ist jetzt als
   Referenz eingefroren.
4. Kp im Regler-Panel von Hand etwas verkleinern (z. B. auf drei Viertel des
   Werts) und erneut einen Snapshot aufnehmen. In der Vergleichstabelle stehen
   beide Kurven nebeneinander: kleineres Kp heisst meist weniger Ueberschwingen,
   aber laengere Anregelzeit.
5. Stoergroessensprung aktivieren: Δz auf einen kleinen negativen Wert setzen
   (z. B. -0,3) und tz auf einen Zeitpunkt nach dem ersten Einschwingen legen.
   Die violette gestrichelte Markierung "Stoersprung" zeigt im Diagramm, wo die
   Stoerung eintritt; bei funktionierendem I-Anteil regelt die aktuelle Kurve
   danach wieder auf w zurueck - gut zu sehen im Vergleich mit den
   eingefrorenen (von der Stoerung nicht betroffenen) Snapshots.

### Beispiel: eine echte Mikrocontroller-Regelung

Der Knopf "Werte der ESP32-Lueftersteuerung uebernehmen" im Panel *Digitaler
Regler* laedt die Spannungsregelung aus `Komplett_Luefter_Test.ino`
(`updateVoltReg()`): ein LM2596-Step-Down, dessen Ausgangsspannung ueber eine
Feedback-PWM verstellt und mit einem INA228 zurueckgemessen wird.

| Groesse | Wert | Herkunft |
|---|---|---|
| Strecke | PT1 (K = 0,096; T = 10 ms) → PT1 (K = 1; T = 1 ms) | RC-Glied vor dem Feedback-Pin (~16 Hz), dahinter die schnelle LM2596-Eigenregelung |
| Stellbereich | 0 bis 255 | `writePwmvDuty()` klemmt den PWM-Tastgrad |
| Regeltakt | 60 ms | `VOLT_CTRL_INTERVAL_MS` |
| Totband | ±0,25 V | `VOLT_DEADBAND` |
| Schrittweiten | 1 / 2 / 6 Digit bei 1 V und 3 V | die drei Stufen in `updateVoltReg()` |

Was man daran sieht:

1. Die Stellgroesse steigt als **Treppe**, nicht als Kurve - jeder Absatz ist
   ein Regeltakt.
2. Die drei Geschwindigkeitsstufen sind als **Knicke** erkennbar: erst 6 Digit
   je Takt, dann 2, dann 1.
3. Am Ende bleiben rund 0,2 V Abweichung stehen. Das ist **kein Fehler,
   sondern das Totband** - der Klartext-Satz unter dem Diagramm sagt das auch
   so, statt einen fehlenden I-Anteil dafuer verantwortlich zu machen.
4. Verkleinert man das Totband unter die halbe Schrittweite (hier unter rund
   0,048 V), findet der Regler keinen Stellwert mehr, der im Band liegt - er
   **pendelt**. Bei 0,25 V liegt Faktor 5 Reserve dazwischen, deshalb steht
   die echte Hardware ruhig.

Die Streckenverstaerkung von 0,096 V je Digit ist geschaetzt (1,5 bis 26 V
ueber 255 Digit). Sobald die Kennlinie gemessen ist, gehoert der Wert in
`src/teile/beispiele.ts` ersetzt - es ist die einzige Stelle.

## Loslegen

```bash
npm install
npm run dev
```

| Befehl | Wirkung |
|---|---|
| `npm run dev` | Entwicklungsserver auf Port 5173 |
| `npm run test` | Rechenkern gegen analytische Loesungen pruefen |
| `npm run build` | Produktionsbuild nach `dist/` |

Im Agentenbetrieb liegt der Dev-Server als Eintrag `regler` in
`Documents/Claude-Code/.claude/launch.json`.

## Aufbau

```
src/rechnen/     der fachliche Kern, ohne React - hier steckt die Physik
  solver.ts        Runge-Kutta 4. Ordnung, feste Schrittweite
  strecke.ts       PT1/PT2 im Zustandsraum, Totzeit als Ringpuffer
  regler.ts        P/I/D-Anteile einzeln zuschaltbar, D-Anteil als DT1
  abtastregler.ts  Schrittregler mit Totband, arbeitet nur zu Taktzeitpunkten
  kreis.ts         Schrittweite, Simulationsdauer, Zuschnitt, Stabilitaet
  kennwerte.ts     ue, An-/Ausregel-/Anstiegszeit, bleibende Regelabweichung, ITAE
  beurteilung.ts   der Klartext-Satz unter dem Diagramm, reine Funktion
  einstellregeln.ts  Schwingungsversuch, Wendetangente, alle Tabellen
  *.test.ts        Tests gegen Systeme mit bekannter Loesung
src/teile/       React-Komponenten (Diagramm ist ein eigenes SVG)
  Abschnitt.tsx    aufklappbarer Bereich, offen/zu kommt von aussen
  abschnitte.ts    Klappzustand samt Speicherung im localStorage
  beispiele.ts     die drei Startpunkte, keine Komponente
  eingabe.ts       Zahlenfelder deuten und zurueckschreiben
  snapshot.ts      Datentyp und Bezeichnung fuer den Kurvenvergleich, keine Komponente
src/export.ts    PNG / SVG / CSV
```

## Entscheidungen, die man kennen sollte

**Der D-Anteil ist ein realer D-Anteil (DT1)** mit `Kp·Tv·s / (1 + (Tv/N)·s)`,
N standardmaessig 10 und einstellbar. Der ideale D-Anteil waere beim
Sollwertsprung ein unendlich hoher Impuls und ergaebe mit einer PT1-Strecke eine
algebraische Schleife (u haengt von de/dt ab, de/dt von dy/dt, dy/dt wieder von
u). Mit dem Filter haengt u nur von Zustaenden und e ab. In der Facharbeit ist
das als "realer Differenzierer" die uebliche Darstellung.

**Die Totzeit ist keine Naeherung.** Kein Padé, sondern ein Ringpuffer mit der
Aufloesung der Simulationsschrittweite; Zwischenstufen von RK4 werden linear
interpoliert.

**Die Schrittweite** ist die schnellste Bewegung des Systems geteilt durch 50 -
also die kleinste Zeitkonstante, im geschlossenen Kreis zusaetzlich begrenzt
durch "traegste Zeitkonstante / (1 + Kp·Ks)". Der zweite Teil ist noetig, weil
der geschlossene Kreis schneller ist als die Strecke allein (eine PT1-Strecke
mit P-Regler hat T1/(1+Kp·Ks)).

**Kennwerte kommen aus der vollen Rechnung**, die angezeigte Kurve ist danach
auf den interessanten Bereich zugeschnitten. Ohne diese Trennung meldete ein
PI-Regler eine bleibende Regelabweichung, die es gar nicht gibt. ITAE und
|u|max gelten aus demselben Grund fuer die volle Rechnung, mit der Trapezregel
auf dem festen Zeitraster aufsummiert statt auf der fuer die Anzeige
ausgeduennten Kurve.

**Das Toleranzband bezieht sich auf den Beharrungswert** y(unendlich),
umschaltbar zwischen ±1 %, ±2 % und ±5 %.

**Die Abtastung haengt am Reglertyp "Schritt"** und ist nicht frei mit P/I/D
kombinierbar. Ein abtastender PI-Regler braucht einen *diskreten* Integrator
(`I += e*Ts` je Takt); der vorhandene I-Anteil ist dagegen ein
kontinuierlicher RK4-Zustand. Beides zu mischen - Stellwert gehalten, aber
Integrator laeuft weiter - waere ein Modell, das keiner realen Regelung
entspricht. Die Rechenschrittweite wird beim Schrittregler so gewaehlt, dass
der Takt ein ganzzahliges Vielfaches davon ist (mindestens zehn Schritte je
Takt), sonst faellt ein Taktpunkt zwischen zwei Stuetzstellen.

**Reglertypen P, I, D, PI, PD, PID** schalten P-, I- und D-Anteil einzeln zu -
ein reiner D-Regler etwa hat keinen P-Anteil und keinen I-Anteil, siehe
`hatPAnteil`/`hatIAnteil`/`hatDAnteil` in `regler.ts`. Ein reiner I- oder
D-Regler ist kein Standardtyp der Regelungstechnik und in der Praxis kaum
eigenstaendig im Einsatz - hier zu Demonstrationszwecken eingebaut, der
D-Regler mit entsprechendem Warnhinweis in der Oberflaeche.

**Anti-Windup per Conditional Integration** friert bei aktiver
Stellgroessenbegrenzung den I-Anteil ein, statt ihn ungebremst weiterlaufen
zu lassen, solange die Stellgroesse in Richtung tieferer Saettigung will
(`friertIntegratorEin`/`begrenzeStellgroesse` in `kreis.ts`). Die uebliche
Lehrbuch-Formulierung ist diskret (`I += (Kp/Tn)*e*dt` je Abtastschritt);
hier ist der I-Anteil ein kontinuierlicher RK4-Zustand, deshalb wirkt die
Bedingung als Ableitung, die pro RK4-Teilschritt ausgewertet wird - inhaltlich
dieselbe Idee, nur auf die vorhandene Zustandsraum-Architektur uebertragen.
Begrenzung und Einfrieren gelten auch an den RK4-Zwischenstufen, nicht nur an
den aufgezeichneten Rasterpunkten.

**Der Stoergroessensprung z(t)** wirkt additiv auf den Streckeneingang
(`u_applied + z`), erst hinter Begrenzung und Anti-Windup. `waehleDauer` in
`kreis.ts` bezieht tz mit ein und verlaengert die automatische
Simulationsdauer bis tz plus noch einmal so viel Zeit wie fuer den
Fuehrungssprung selbst - sonst haette die "eingeschwungen"-Erkennung die
Rechnung schon vor der Stoerung fuer fertig gehalten und sie waere aus der
Kurve herausgefallen.

**Snapshots exportieren nicht als CSV-Zeitreihe.** Jeder Snapshot kann eine
andere Schrittweite und Laenge haben (je nachdem, welche Strecke/Regler zum
Zeitpunkt der Aufnahme galten) - zusaetzliche Spalten pro Snapshot gaebe es
nur durch Interpolation auf ein gemeinsames Zeitraster, und das waeren dann
erfundene statt gemessene Werte. Robuster: die Zeitreihe bleibt bei der
aktiven Kurve, die Snapshots stehen als reine Kennwerte (keine Zeitreihen,
also unproblematisch) im CSV-Kopf zum Vergleich.

## Einstellregeln

Alle Faktoren stehen in `src/rechnen/einstellregeln.ts` als Tabelle beieinander -
**gegen das eigene Tabellenbuch pruefen**, es kursieren leicht unterschiedliche
CHR-Varianten. Sie gelten nur fuer P-, PI- und PID-Regler - Ziegler-Nichols und
CHR kennen keine eigenen Faktoren fuer I-, D- oder PD-Regler, das Vorschlagsfeld
lehnt diese drei Typen deshalb mit Begruendung ab statt Werte zu erfinden.
Eingebaut sind:

- Ziegler-Nichols, Schwingungsversuch (Kkrit, Tkrit)
- Ziegler-Nichols, Sprungantwort (Tu, Tg, Ks)
- Chien-Hrones-Reswick, alle vier Spalten: Fuehrung/Stoerung x 0 %/20 % Ueberschwingen

Der Schwingungsversuch schachtelt Kkrit ein (verdoppeln bis aufklingend, dann
halbieren). Strecken, die mit einem P-Regler gar nicht instabil werden (PT1,
PT2), melden das im Klartext statt eine Zahl zu erfinden. Genauso die
Wendetangente bei einer Strecke ohne Verzugszeit.

## Was geprueft ist

`npm run test` rechnet unter anderem gegen:

| Fall | Sollwert |
|---|---|
| PT1 offen | `y = K(1−e^(−t/T1))` |
| PT1 mit P-Regler | `T_ers = T1/(1+Kp·Ks)`, bleibende Abweichung `w/(1+Kp·Ks)` |
| PT2 mit D < 1 | gedaempfte Schwingung, `ue = exp(−Dπ/√(1−D²))` |
| PT2 mit D = 1 | `y = K(1−(1+t/T)e^(−t/T))` |
| PT1 → PT1 in Reihe | Partialbruchloesung und Gleichheit mit dem passenden PT2 |
| PT1 + Totzeit | punktgenau die verschobene PT1-Kurve |
| Schwingungsversuch an PT1³ | **Kkrit = 8**, **Tkrit = 2π/√3 = 3,6276 s** |
| Wendetangente an PT1³ | **Tu = 0,80547 s**, **Tg = 3,69453 s** |

Dazu die Oberflaechenseite: jeder Fall des Klartext-Satzes einzeln, die drei
Beispiele (starten stabil und eingeschwungen, liefern die im Abschnitt
*Bedienung* genannten Kennwerte), das Deuten von Eingabetext und der
gespeicherte Klappzustand gegen kaputte Werte im localStorage.

## Bekannte Grenzen

- Steht eine **Totzeit ganz vorne** in der Kette, springt ihr Ausgang mitten in
  einen RK4-Schritt. Ein Verfahren mit fester Schrittweite kann eine Sprungstelle
  nicht exakt treffen; der Fehler ist genau h/6 gross, tritt einmalig an der
  Flanke auf und halbiert sich mit der Schrittweite. Ein Test prueft genau das.
- Kein Bode-Diagramm. Bewusst nicht in v1.
- Liegen die Zeitkonstanten extrem weit auseinander, greift die Grenze von
  300 000 Rechenschritten. Die Oberflaeche sagt das dann. In dieser Lage
  dauert eine Neurechnung bis zu drei Sekunden - bei einem instabilen Kreis
  laeuft zusaetzlich die Gegenprobe mit fuenffach feinerer Schrittweite.
  Die Kurve wird inzwischen aber auch im instabilen Fall auf 2000 Punkte
  ausgeduennt; vorher gingen bis zu 300 001 Punkte in einen einzigen
  SVG-Pfad und legten die Oberflaeche beim Schieberziehen lahm.
- Das mobile Layout ist noch nicht angepasst: die Einstellungen stehen vor dem
  Diagramm, die Achsenbeschriftung skaliert auf wenige Pixel herunter, und das
  Fadenkreuz haengt an der Maus (kein Touch).

## Deploy

Cloudflare Pages, Projekt `regler-app`, Git-Anbindung an
`github.com/hendrikwo2000/regler-app`, Produktionszweig `main`,
Build-Befehl `npm run build`, Ausgabeverzeichnis `dist`.
**Push auf `main` geht live.**

Offen: die Custom Domain `regler.it-wolf.org` ist im Pages-Projekt eingetragen,
steht aber auf "pending", solange der DNS-Eintrag fehlt - CNAME `regler` auf
`regler-app.pages.dev`, Proxy an.

Die Node-Version fuer den Build steht in `.node-version`, die Sicherheits-Header
in `public/_headers` (kommen beim Build nach `dist/`).
