# Abtastender Schrittregler mit Totband

Stand 10.08.2026. Entwurf, abgestimmt mit Hendrik.

## Warum

Hendrik hat eine Lueftersteuerung auf einem ESP32-S3 (Facharbeit,
`Komplett_Luefter_Test.ino`). Darin steckt genau ein echter Regelkreis:
`updateVoltReg()` regelt die Ausgangsspannung eines LM2596-Step-Down ueber
einen INA228 als Messglied. Diesen Kreis will er im Simulator nachbilden.

**Wichtiger Nebenbefund aus der Code-Analyse:** die Luefterdrehzahl wird
*nicht* geregelt. `fanPwmPct` wird ausschliesslich aus dem Web-Slider gesetzt
(`handleSetPwm`), nie aus `rpmOpt`/`rpmTacho`. Der Luefter laeuft in reiner
Steuerung; der Slider heisst zwar "Solldrehzahl", ist aber ein Stellgrad.

## Was der vorhandene Regler ist

Kein PID, sondern ein **Schrittregler mit Totband**:

```c
float err = voltTargetV - v;
if (fabs(err) <= VOLT_DEADBAND) return;      // 0,25 V
int step = 1;
if      (fabs(err) > 3.0) step = 6;
else if (fabs(err) > 1.0) step = 2;
if (err > 0) writePwmvDuty(pwmvDutyRaw - step);
else         writePwmvDuty(pwmvDutyRaw + step);
```

- Kein P-Anteil: die Stellgroesse ist nicht proportional zum Fehler, sie
  *laeuft* mit fester Geschwindigkeit. Der Stellwert ist selbst der Integrator.
- Drei Geschwindigkeitsstufen: 1, 2 oder 6 Digit je 60-ms-Takt.
- Totband +-0,25 V: eine gewollte bleibende Regelabweichung.
- Anti-Windup ist implizit sauber: `writePwmvDuty()` klemmt auf 0..255, und
  weil der Integrator derselbe Wert ist, kann er nicht aufwinden.

## Was der Simulator dafuer braucht

### 1. Abtastung mit Halteglied

Bisher rechnet der Kern zeitkontinuierlich - der Regler sieht den Fehler in
jedem Augenblick. Der ESP32 rechnet alle 60 ms und haelt die Stellgroesse
dazwischen fest.

Neuer Vorgabetyp:

```ts
export interface Abtastung {
  /** aus (Standard) heisst exakt das bisherige, zeitkontinuierliche Verhalten */
  aktiv: boolean
  /** Regeltakt in Sekunden */
  takt: number
}
```

Umsetzung in `integriere()`: ist die Abtastung aktiv, wird die Stellgroesse
nur an den Taktpunkten neu bestimmt und dazwischen gehalten. Die Strecke sieht
waehrend des RK4-Schritts ein konstantes u - auch an den Zwischenstufen.

**Schrittweite:** der Takt muss ein ganzzahliges Vielfaches der Rechenschritt-
weite sein, sonst faellt der Taktpunkt zwischen zwei Stuetzstellen (dieselbe
Falle wie bei der Totzeit). Deshalb wird die automatisch gewaehlte
Schrittweite auf `takt / ceil(takt / h)` gerundet, mindestens 10 Schritte je
Takt, damit die Strecke zwischen zwei Takten sauber aufgeloest ist.

### 2. Schrittregler als siebter Reglertyp

`Reglertyp` wird um `'Schritt'` erweitert. Er hat weder P- noch I- noch
D-Anteil; `hatPAnteil`/`hatIAnteil`/`hatDAnteil` liefern dafuer false, damit
die vorhandene kontinuierliche Rechnung ihn nie anfasst.

Eigene Datei `src/rechnen/abtastregler.ts` mit einer reinen Funktion:

```ts
export interface Schrittparameter {
  totband: number
  /** Fehlergrenzen der Geschwindigkeitsstufen, aufsteigend */
  schwelle1: number   // darueber gilt schritt2
  schwelle2: number   // darueber gilt schritt3
  schritt1: number
  schritt2: number
  schritt3: number
}

export function naechsteStellgroesse(
  u: number, e: number, p: Schrittparameter,
): number
```

Voreinstellung genau wie im ESP32-Code: Totband 0,25, Schwellen 1,0 und 3,0,
Schritte 1, 2 und 6.

Die Stellgroessenbegrenzung uebernimmt die vorhandene `Begrenzung` (0..255).
Aufwinden ist damit ausgeschlossen, weil der Stellwert selbst der Speicher ist -
dieselbe Eigenschaft wie im Original.

### 3. Totband

Steckt in `naechsteStellgroesse`. Nur dort, nicht als eigener Baustein: es ist
eine Eigenschaft dieses Reglers, kein Streckenglied.

## Streckenmodell der Lueftersteuerung

Ohne Messdaten linear ueber Hendriks eigenen Stellbereich geschaetzt:
1,5 V bis 26 V auf 255 Digit sind **0,096 V je Digit**.

| Block | Wert | Herkunft |
|---|---|---|
| PT1 | K = 0,096; T = 0,010 s | RC-Glied R44/C19/R45, ~16 Hz laut Code-Kommentar |
| PT1 | K = 1; T = 0,001 s | LM2596-Eigenregelung samt Ausgangsfilter |
| Begrenzung | 0 bis 255 | `writePwmvDuty()` |
| Takt | 0,060 s | `VOLT_CTRL_INTERVAL_MS` |

Die doppelte Vorzeichenumkehr (hoeherer Tastgrad = niedrigere Spannung, und
der Regler dreht es zurueck) wird weggelassen; sie hebt sich auf. Das gehoert
als Kommentar in den Code, nicht als stille Vereinfachung.

Die INA228-Wandlungszeit (wenige ms) wird vernachlaessigt - gegenueber 60 ms
Takt faellt sie nicht ins Gewicht.

## Erwartetes Ergebnis (von Hand vorab gerechnet)

Sprung auf 5 V aus dem Stillstand, 5 V / 0,096 = 52 Digit noetig:

| Phase | Fehler | Schritt | Digit | Takte | Dauer |
|---|---|---|---|---|---|
| 1 | 5 → 3 V | 6 | 21 | 3,5 | ~0,21 s |
| 2 | 3 → 1 V | 2 | 21 | 10,4 | ~0,63 s |
| 3 | 1 → 0,25 V | 1 | 7,8 | 7,8 | ~0,47 s |

Zusammen **rund 1,3 s** bis ins Totband, mit sichtbaren Knicken an den
Stufenwechseln. Weicht die Simulation stark davon ab, stimmt etwas nicht.

Ein Schritt bewirkt 0,096 V, das Totband ist 0,25 V breit - der Regler kann
also nicht darueber hinausschiessen und steht ruhig. **Verkleinert man das
Totband unter eine Schrittweite, entsteht ein Grenzzyklus.** Genau das soll
sich im Simulator zeigen lassen; ein Test haelt beides fest.

## Einbau in die Oberflaeche

Erst vor wenigen Stunden wurde die Oberflaeche entschlackt (siehe
`2026-08-10-oberflaeche-entschlacken-entwurf.md`) - das Neue darf sie nicht
wieder zustellen. Deshalb:

- Neuer **zugeklappter** Abschnitt "Digitaler Regler" mit Regeltakt und
  Totband. Im Kopf steht der Stand: "stetig" oder "Takt 60 ms".
- Der Schrittregler kommt als siebter Knopf in die Reglertyp-Wahl.
- Die Schwellen und Schrittweiten stehen im selben Abschnitt, damit man
  durchspielen kann, was ihre Aenderung bewirkt.

Wer die Grundfunktion nutzt, sieht davon nichts.

## Auswirkungen auf Vorhandenes

- **Kennwerte:** bleiben gueltig. Die bleibende Regelabweichung ist beim
  Schrittregler echt (Totband), nicht numerisch - genau das soll die Tafel
  zeigen.
- **Beurteilung:** braucht einen zusaetzlichen Fall. Bei aktivem Totband ist
  "ohne I-Anteil verschwindet das nicht" die falsche Begruendung; dort muss
  das Totband als Ursache genannt werden.
- **Einstellregeln:** lehnen den Schrittregler ab, wie sie es schon fuer I, D
  und PD tun - Ziegler-Nichols und CHR kennen dafuer keine Faktoren.
- **Export:** CSV-Kopf bekommt Takt und Totband, wenn die Abtastung aktiv ist.

## Aufbau

| Datei | Aenderung |
|---|---|
| `src/rechnen/abtastregler.ts` | neu: `naechsteStellgroesse`, Schrittparameter, Voreinstellung |
| `src/rechnen/abtastregler.test.ts` | neu: jede Stufe, Totband, Grenzzyklus, Begrenzung |
| `src/rechnen/typen.ts` | `Reglertyp` um `'Schritt'`, neuer Typ `Abtastung`, Vorgabe erweitert |
| `src/rechnen/regler.ts` | `'Schritt'` hat keinen P/I/D-Anteil |
| `src/rechnen/kreis.ts` | Halteglied, Schrittweite auf den Takt ausrichten, Schrittregler aufrufen |
| `src/rechnen/beurteilung.ts` | Totband als Ursache der bleibenden Abweichung |
| `src/rechnen/einstellregeln.ts` | `'Schritt'` ablehnen |
| `src/teile/Digitalfeld.tsx` | neu: Takt, Totband, Schwellen, Schrittweiten |
| `src/teile/Reglerfeld.tsx` | siebter Typ-Knopf |
| `src/App.tsx` | Abschnitt einhaengen, Zustand halten |
| `src/export.ts` | Takt und Totband in den CSV-Kopf |
| `README.md` | neuer Abschnitt zum abtastenden Regler |

## Nicht in dieser Runde

Quantisierung des Stellwerts auf ganze Digit (der Schrittregler laeuft ohnehin
in ganzen Schritten, solange man die Schrittweiten ganzzahlig laesst), die
Messverzoegerung des INA228, und die Nachbildung der Drehzahlregelung - die
gibt es im ESP32-Code gar nicht.
