# 🌱 Wurzelimperium Quest-Tracker

Eine kleine Web-App, um die Quests aus [Wurzelimperium](https://www.wurzelimperium.de/)
zu verfolgen: Quests abhaken und sehen, was als Nächstes anzupflanzen ist. Läuft
komplett im Browser (kein Login, kein Server) und wird über **GitHub Pages** gehostet.
Der Fortschritt liegt als Datei **im Repo** (`src/data/progress.json`) – kein
localStorage.

Die Quest-Daten stammen aus dem
[Wurzelimperium-Forum](https://wurzelforum.wurzelimperium.de/viewtopic.php?t=80445)
und liegen als statische Datei im Projekt (`src/data/quests.json`).

## Features

- **23 Questreihen · 1244 Quests** – gruppiert (Kakteen-Familie, Erholungsgarten I/II …)
- **Anzeige auf Quest-Ebene**, aktuelle Quest je Reihe wird hervorgehoben
- **Level-Filter** (nur erreichbare Reihen), erledigte ausblenden
- **Fortschritt im Repo** (`src/data/progress.json`) – read-only in der App

## Fortschritt (progress.json)

Die App ist **read-only**: Sie zeigt den Fortschritt nur an. Geändert wird er
ausschließlich durch **Bearbeiten der Datei** `src/data/progress.json` – pro
Reihe die Anzahl erledigter Quests:

```json
{
  "version": 1,
  "level": 18,
  "series": {
    "traditionelle-questreihe": 16,
    "wassergarten": 3
  }
}
```

Das heißt: Quests 1–16 der traditionellen Reihe sind erledigt, Quest 17 ist die
aktuelle. Reihen ohne Eintrag stehen auf 0. Die `seriesId` (z. B.
`traditionelle-questreihe`) steht in der App unter jeder Reihe als Hinweis.

`level` ist dein Spieler-Level und dient als Startwert für den Level-Filter
(`null` = kein Filter). In der Vorlage stehen bereits alle 23 Reihen auf 0.

Ablauf: Zahl anpassen → committen → pushen. Auf der gehosteten Seite erscheint
der neue Stand nach dem automatischen Deploy. Lokal (`npm run dev`) genügt
Speichern der Datei (Hot-Reload).

## Live-Stand (status.json)

Der Bot ([wurzelimperium-daily](https://github.com/FelixBetz/wurzelimperium-daily)) schreibt bei
jedem Lauf (nach Bedarf, spätestens stündlich) eine `status.json` mit Level, Fortschritt je Reihe,
Regalbestand und dem, was gerade wächst. Ist die Repo-Variable `STATUS_URL` gesetzt
(GitHub: Settings › Secrets and variables › Actions › Variables), holt die Seite
diese Datei beim Öffnen. Werte daraus überschreiben `progress.json` und `stock.json`;
Reihen, die der Bot nicht auslesen kann, kommen weiter aus `progress.json`. Ist die
Datei nicht erreichbar, zeigt die Seite „Offline-Stand“ und den eingebauten Stand.

Neben `status.json` liegen `log/` (Tab „Protokoll“: was der Bot in einem Lauf geändert
hat und was sich zwischen zwei Läufen von Hand getan hat, seit Beginn des Protokolls; eine Datei je Tag, die
erst beim Aufklappen geladen wird, `log/index.json` nennt die Tage; der Schalter „Tag“ fasst je Tag alle Läufe des Bots
und alle Änderungen außerhalb zu je einer Karte zusammen: Zahlen summiert, Quests, Level und Reise-Stufe vom ersten bis
zum letzten Stand, dazu Zahl und Dauer der Läufe; „Alles ausklappen“ und „Alles einklappen“ öffnen oder schließen alle
Tage und Karten auf einmal; Filter nach Zeitraum (ohne Wahl die letzten 7 Tage),
Quelle, Bereich (z.B. Mine: jeder Lauf zeigt dann nur diesen Teil), Quests und Level, Hinweisen und Fehlern sowie eine Textsuche über Meldungen, Waren und Questreihen; bis auf Quelle und Quests laden
die Filter alle Tage im Zeitraum) und `history.json`
(Charts, „Verlauf“: ein Eintrag pro Tag). Die Kopfzeile zeigt Wurzeltaler, Punkte, die
nächste Ernte und den geplanten nächsten Lauf; sie warnt, wenn der 15 Minuten überfällig ist.
Dazu eine Prognose fürs nächste Level (🎯): Punkte-Schwellen aus `src/lib/levels.js`, gerechnet
mit dem Schnitt der letzten 7, 14 und 30 vollen Tage aus `history.json` („1 Woche“, „2 Wochen“,
„1 Monat“, in der Kopfzeile kurz 1W, 2W, 1M), im Tooltip mit Spanne aus der schnellsten und langsamsten
Woche des Monats. Im Chart „Punkte“ verlängert je Zeitraum eine gestrichelte Linie den Verlauf bis zur
Schwelle (nur bis etwa 120 Tage voraus). Ist der Verlauf kürzer als der Zeitraum, nennt die Legende die Tage,
die es gibt („8 Tage“). Dieselbe Prognose haben die Charts von Mine (Minenhelme), Bonsai (Zenpunkte),
Vogelpost (XP) und Pilzzucht (Sporen); sie zeigen alles bisher Verdiente (`earned` in `history.json`), `levels` in `status.json` nennt Level
und Rest. Bei Mine, Bonsai und Pilzzucht steigt das Level erst, wenn man die Punkte im Spiel einzahlt; die Prognose zählt mit,
was dafür schon bereitliegt. Im Chart „Wurzeltaler“ zeigt eine graue
Linie den gleitenden Mittelwert über 7 Tage; in den ersten Tagen des Verlaufs mittelt sie über die
Tage, die es schon gibt (der Tooltip nennt die Zahl). Der Chart „Reise-Punkte“ zeigt die Punkte der Saisonalen Reise,
nur für die laufende Saison (ab 2026-12-06 im Verlauf), mit den Stufen als gepunktete Linien: die erreichten im
Bereich der Kurve und die nächste, Gratis-Belohnungen mit Namen. Liegen die Linien zu eng, bleiben nur die Stufen mit
Gratis-Belohnung und die nächste. Die Punkte je Stufe kommen aus `stepFrom`/`stepTo` im Live-Stand.
Oben im Verlauf wählt ein Schalter den Zeitraum aller Charts: alles, 1 Woche, 1 Monat, 3 Monate, 6 Monate oder 1 Jahr. Der
gleitende Mittelwert rechnet dabei mit allen Tagen, auch denen vor dem Zeitraum.
Gesperrte Reihen, die der Bot kennt (Wassergarten, Recyclinghof usw.), schaltet der
Live-Stand frei; der Rest bleibt in `progress.json` unter `locked`.

Kühlt die nächste Quest einer Reihe noch ab, steht das mit der Restzeit im Tab „Nächste Quests“ und im Kopf der
Reihe, in der Seitenleiste als ⏳ (`cooldowns` im Live-Stand). „Spätestens“ steht dort, wo das Spiel die Zeit nicht
nennt und der Bot ab der bemerkten Abgabe rechnet.

„Wächst gerade“ im Tab „Bestand“ steht ganz oben und zeigt eine Zeile je Erntegruppe (`harvests` im Live-Stand): Felder einer Pflanze,
die innerhalb von 6 Minuten reif werden, so wie der Bot sie in einem Lauf erntet, mit den Gärten (G1 bis G5); die Zeit
ist die des letzten Feldes, der Tooltip nennt das erste. „Nach Pflanze“ zählt die Ernten je Pflanze zusammen, die mit
den meisten zuerst; die Zeit ist dann die der nächsten Ernte, der Tooltip nennt alle. „Ertrag“ ist, was dabei ins Regal
kommt: Pflanzen mal Ernte je Pflanze (`crops` im Live-Stand).

Wachstums-Dekos (z. B. „Orgelspieler Olaf“, spart 6 h, 48 h Abklingzeit) stehen im Tab
„Bestand“ mit ihrer Abklingzeit. „Bereit · lohnt“ heißt: Die Deko ist bereit und mindestens
90 % der Pflanzen in ihrem Garten wachsen noch mindestens 90 % der Zeit, die die Deko spart (bei 3 h also 2 h 42 min).

„Stadtpark erneuern“ im selben Tab rechnet vor, was es kostet, alle Dekos einmal zu erneuern, was die Kasse bis zu
ihrem Ablauf bringt und was übrig bleibt; darunter steht, wann welcher Teil dran ist (`park` im Live-Stand).
„Bonsai pro Tag“ zeigt den Verdienst im Schnitt der letzten 10 vollen Tage, die Kosten der Scheren, wann der Bot welche nachkauft und wann welcher Bonsai fertig wird
(`bonsai` im Live-Stand). „Pilzzucht“ zeigt den Pilz, der gerade wächst, mit seiner Größe, dem, was die Ernte jetzt
brächte, und bis wann die letzte Pflege wirkt; wächst keiner, steht dort, was zum Starten fehlt (`mushrooms` im Live-Stand).

Die Infinity-Quest (ab Level 22, bis Quest 500) steht oben im Tab „Nächste Quests“: erledigte
Quests von 500, die aktuelle Quest mit Regal, Abgegebenem und Restkosten, und ob sie offen ist,
abkühlt, beim Bot ausgeschaltet ist (keine Zahl bei `infinityQuestLimit` in der Notiz) oder wartet,
weil der Kontostand darunter liegt.
Darüber steht die Jahresquestreihe im Wurzeltal (eine Quest je Monat): erledigte Monate von zwölf und die Quest
dieses Monats mit Regal, Abgegebenem und Restkosten; spätere Quests nennt das Spiel erst in ihrem Monat. Der Bot liest sie nur; abgeben musst du selbst.
Unter der Infinity-Quest steht die Saisonale Reise: Punkte, Stufe von 30, Ende der Saison, die nächste
Gratis-Belohnung und die offenen Aufgaben mit Frist und ob der Bot sie selbst erledigt („von Hand“
sonst). Die Prognose nimmt an, dass jede Aufgabe erledigt wird (die offenen heute, danach zwei am Tag):
wann die nächste und die letzte Gratis-Belohnung erreicht ist und wie viele Tage Puffer bis Saisonende
bleiben; „Alle Gratis-Belohnungen“ listet jede Stufe mit Datum oder „abgeholt“. Der Bot holt die Gratis-Belohnungen ab und bedient Wimps für Wimp-Aufgaben; das Protokoll
zeigt beides als Chip, dazu gewonnene Reise-Punkte und erreichte Stufen (🎟), auch wenn du eine Aufgabe von Hand
erledigst.

Die Schneeballschlacht (Winter-Event) spielt der Bot selbst: Das Protokoll zeigt mit ❄ die geformten Eis-Schneebälle,
die Würfe mit ihren Punkten und eingefrorene Zwerge.

Die Mine betreibt der Bot ebenfalls: Das Protokoll zeigt mit ⛏ abgeholte Felder mit ihren Minenhelmen, gestartete
Abbaue, gefütterte Energie (mit dem Geld für zugekauftes Futter), gekaufte Spitzhacken, fertigen Schmuck (mit wT),
gestarteten Schmuck und den Maulwurf, wenn er eine neue Ebene gräbt. Der nächste Lauf richtet sich auch nach fertigen
Feldern, fertigem Schmuck und fertigen Ebenen.

Die Vogelpost betreibt der Bot auch: Das Protokoll zeigt mit 🐦 abgeholte Aufträge (mit wT und Federn), losgeschickte
Vögel und das Geld für zugekaufte Pflanzen und neue Vögel. Aufträge, die kein Vogel schafft, nennt er nur; abgelehnt werden
sie im Spiel. Der nächste Lauf richtet sich auch nach der Rückkehr der Vögel.

Die Pilzzucht (Monsterpilzzucht) betreibt der Bot ebenso: Das Protokoll zeigt mit 🍄 geerntete und gestartete Pilze, die
Pflege und das Geld für zugekaufte Pilze. Ihre Questreihe steht wie die der Bonsais mit dem Abgegebenen und dem Cooldown im
Tracker und lässt sich im Anbauplan wählen.

Der Tab „Einstellungen“ zeigt, was der Bot beim letzten Lauf aus der Notiz im Spiel gelesen hat (`settings` im Live-Stand), mit Schaltern, Limits
und Pflanzen (mit Suche: `findPlants` in `note.js`), und erzeugt daraus den Text zum Kopieren in die Notiz. Zeilen mit dem Standardwert des Bots
fehlen darin. Das „?“ hinter einer Zeile erklärt sie. Die Seite selbst ändert nichts am Bot. Alle Zeilen und Standardwerte stehen in `src/lib/note.js`; ein neuer
Schalter in `daily.py` gehört auch dort hinein. Sind die Bienenstöcke zum Umstellen freigegeben (`isBeeSwitch:`) und gibt nichts aus dem Anbauplan
Honig, sagt die Seite das und nennt die Pflanzen, die es tun (`beePlants` im Live-Stand).

Der Anbauplan darin ist eine Liste von Aufträgen, oben zuerst: Questreihen (endlos oder bis zu einer Quest) und Pflanzen mit Menge (bis so viele im
Regal liegen). Ist für einen Auftrag genug im Regal oder schon gepflanzt, bekommt der nächste die Felder; die übrigen füllen die Pflanzen in der Zeile
darunter, in der Notiz stehen sie immer am Ende. Offene Quests kommen mit einem Klick in den Plan, alles andere durch Tippen („bonsai 70“,
„basilikum bis 12000“, `findOrder` in `note.js`). „34 zwiebel“ oder „zwiebel +34“ heißt: genau 34 Stück anpflanzen, gleich als Nächstes. Die Notiz kennt
nur Mengen im Regal, darum rechnet die Seite das Ziel aus (`limitToPlant` in `plan.js`): was im Regal liegt und schon wächst, plus 34-mal die Ernte ohne
das Saatgut; bei 4 Zwiebeln je Pflanze also 102 mehr als jetzt. Liegt zu wenig Saatgut im Regal und der Bot kauft es dazu, können es ein paar Pflanzen
weniger werden. Verlangt die Saisonale Reise, eine bestimmte Pflanze anzupflanzen, und der Plan tut das noch nicht, steht die Aufgabe mit ihrer Frist
als Knopf über dem Eingabefeld (`plantTasks` in `plan.js`), ein Klick macht daraus denselben Auftrag. Die Reihenfolge ändert man durch Ziehen (am Handy mit Pfeilen). Unter jedem Auftrag steht, was noch fehlt
und wann er etwa fertig ist: `src/lib/plan.js` entscheidet wie `plan.py` im Bot und spielt damit die nächsten Wochen
durch (Regal, was gerade wächst, `crops` im Live-Stand mit Wachstumszeit, Ernte, Feldern und Preis je Pflanze und dem gemessenen Effekt des Gießens). Fehlende Pflanzen kauft der Bot je Lauf bis zum Limit (`gardenBuyLimit:`, ohne die Zeile keine); die Vorschau rechnet das mit. Die Zeiten sind Schätzungen: ohne
Wachstums-Dekos und ohne die Quest, die nach der nächsten Abgabe dazukommt. Eine Änderung an der Reihenfolge der Entscheidungen gehört in beide Dateien.

Der Wassergarten hat denselben Anbauplan (`aquaPlants:`, Daten aus `aqua` im Live-Stand). Er hat zwei Teile, im Wasser und am Rand; jede Pflanze
wächst nur in einem davon. Dort gilt ein eigenes Limit (`aquaBuyLimit:`). Bleibt ein Teil leer, weil keine
der Pflanzen dafür im Regal oder im Shop ist, steht das unter der Liste.

Den Bedarf der Reihen, zu denen das Spiel dem Bot nichts sagt (Traditionelle, Kakteen, Mine, Wassergarten), bekommt er aus diesen Questdaten; nach einer Änderung an `src/data/quests.json` neu schreiben:
`node scripts/botQuests.mjs <Ordner des Bots>`.

Lokal: `VITE_STATUS_URL=https://... npm run dev`.

## Regalbestand (stock.json)

`src/data/stock.json` enthält Pflanzen und Honig aus dem Regal. Die Datei wird von
`get_quests.py` (liegt neben dem Bot-Ordner) bei jedem Lauf komplett neu geschrieben:

```json
{
  "version": 1,
  "updatedAt": "2026-11-01T20:15:00",
  "items": {
    "Karotte": 12000,
    "Mirabellenblüten-Honig": 88
  }
}
```

Die Quest-Anzeige zeigt daraus je Gegenstand einen Fortschrittsbalken mit dem Bestand
(📦 Menge), grün sobald er für die Quest reicht. Innerhalb einer Reihe wird der Bestand
der Reihe nach verbraucht: Jede offene Quest zeigt nur, was die offenen Quests davor
übrig lassen. Jede Reihe startet dabei wieder mit dem vollen Bestand. Auf der gehosteten Seite erscheint ein neuer Stand erst nach
Commit und Push. Gegenstände ohne Eintrag (z. B. Riegel oder Dünger) zeigen keinen
Bestand. Quest-Namen werden wie bei den Shop-Preisen zugeordnet, Sonderfälle stehen
unter `aliases` in `shopPrices.json`.

## Shop-Kosten pro Quest

Die Quest-Anzeige kann zusätzlich den **Shop-Preis der benötigten Pflanzen**
berechnen (🛒 … wT). Dafür nutzt die App die Datei
`src/data/shopPrices.json`:

```json
{
  "aliases": {
    "Äpfel": "Apfel",
    "Karotten": "Karotte"
  },
  "prices": {
    "Salat": 0.08,
    "Karotte": 0.06
  }
}
```

- Wert = **wT pro Pflanze/Saatgut**
- Quest-Namen werden automatisch gemappt (z. B. Singular/Plural, Umlaute)
- Zusätzliche Sonderfälle kannst du über `aliases` hinterlegen
- Honig-Items gelten als **nicht shop-kaufbar** (nur herstellbar) und werden
  nicht als fehlender Shop-Preis gezählt
- Fehlende Preise werden als **Teilwert** markiert
- Wenn für eine Quest gar kein Preis hinterlegt ist, zeigt die App
  „keine Shop-Preise“
- In den Quest-Zeilen wird außerdem je benötigter Pflanze der Einzelpreis
  (🛒 Betrag) angezeigt

## Entwicklung

```bash
npm install     # Abhängigkeiten
npm run dev     # Dev-Server (http://localhost:5173)
npm run build   # Produktions-Build nach dist/
npm run preview # Build lokal ansehen
```

## Quest-Daten aktualisieren

Wenn das Forum neue Quests bekommt, die Datei neu erzeugen:

```bash
npm run extract
```

Das Skript `scripts/extract.mjs` lädt den Forum-Thread, parst alle Reihen und
schreibt `src/data/quests.json` neu. Danach committen.

## Deployment (GitHub Pages)

1. Repo auf GitHub anlegen und pushen (Branch `main`).
2. In den Repo-Einstellungen: **Settings → Pages → Build and deployment →
   Source: „GitHub Actions"**.
3. Jeder Push auf `main` baut die App und veröffentlicht sie automatisch
   (siehe `.github/workflows/deploy.yml`).

Der Base-Pfad wird im Workflow automatisch auf den Repo-Namen gesetzt, die App
läuft dann unter `https://<dein-name>.github.io/<repo-name>/`.

## Technik

Vite + Svelte 5 (reines JavaScript). Fortschritt read-only aus
`src/data/progress.json`; kein localStorage, keine Backend-Abhängigkeit.
