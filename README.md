# Regelkreis-Simulator

Regelstrecke (PT1, PT2, Totzeit, beliebig verkettet) und Regler (P, I, D, PI, PD,
PID) einstellen, Sprungantwort des geschlossenen Kreises samt Kennwerten live
sehen, Diagramm und Daten exportieren. Reines Frontend, kein Backend, keine
Datenspeicherung.

Live: **regler-app.pages.dev**, geplant unter **regler.it-wolf.org**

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
  kreis.ts         Schrittweite, Simulationsdauer, Zuschnitt, Stabilitaet
  kennwerte.ts     ue, An-/Ausregel-/Anstiegszeit, bleibende Regelabweichung, ITAE
  einstellregeln.ts  Schwingungsversuch, Wendetangente, alle Tabellen
  *.test.ts        Tests gegen Systeme mit bekannter Loesung
src/teile/       React-Komponenten (Diagramm ist ein eigenes SVG)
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

## Bekannte Grenzen

- Steht eine **Totzeit ganz vorne** in der Kette, springt ihr Ausgang mitten in
  einen RK4-Schritt. Ein Verfahren mit fester Schrittweite kann eine Sprungstelle
  nicht exakt treffen; der Fehler ist genau h/6 gross, tritt einmalig an der
  Flanke auf und halbiert sich mit der Schrittweite. Ein Test prueft genau das.
- Kein Bode-Diagramm. Bewusst nicht in v1.
- Liegen die Zeitkonstanten extrem weit auseinander, greift die Grenze von
  300 000 Rechenschritten. Die Oberflaeche sagt das dann.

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
