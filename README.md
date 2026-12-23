# Offenlage – Browser-Erweiterung

Die Erweiterung zu [Offenlage](https://www.offenlage.de/), dem Überblick über offen lesbare Nachrichten. Sie zeigt auf Nachrichtenseiten, welche Artikel offen lesbar sind und welche hinter einer Paywall liegen. Auf Paywall-Artikeln führt sie zu offen lesbaren Meldungen zum selben Thema.

Sie öffnet keine Bezahlartikel und umgeht keine Paywall.

## Was sie macht

- **Marken an Überschriften:** „offen“ oder „Paywall“, eine pro Artikel.
- **Offene Alternativen:** ein Kasten auf Paywall-Artikeln mit dem Link zum Thema auf Offenlage.
- **Meine Bibliothek:** auf Wunsch ein Link in die Pressesuche der eigenen Stadtbibliothek. Er wird erst beim Klick geöffnet.
- **Eilmeldungen:** auf Wunsch, standardmäßig aus. Safari unterstützt sie nicht.
- **Springer-Medien:** lassen sich ausblenden; ein Hinweis auf ihren Seiten ist möglich. Beides ist standardmäßig aus.

## Woher der Status kommt

1. Zeichen am Teaser: Viele Websites kennzeichnen Bezahlartikel selbst (`TEASER_REGELN` in `gemeinsam.js`).
2. Daten von offenlage.de über bereits geprüfte Artikel.
3. Für unbekannte Artikel lädt die Erweiterung die Artikelseite derselben Website ohne Cookies und liest deren eigene Angabe, etwa `isAccessibleForFree`. Höchstens drei Abrufe gleichzeitig und 80 pro Seite, das Ergebnis bleibt drei Tage gespeichert.

## Datenschutz

Die Erweiterung sammelt nichts über das Surfen. Sie lädt Daten von offenlage.de und speichert Einstellungen und Ergebnisse im Browser. Mehr dazu: https://www.offenlage.de/datenschutz/#erweiterung

## Ausprobieren

**Chrome, Edge, Brave:** `chrome://extensions` öffnen, Entwicklermodus einschalten, „Entpackte Erweiterung laden“ und diesen Ordner auswählen.

**Pakete bauen:** `python3 packen.py` schreibt je eine ZIP-Datei für Chrome, Firefox und Safari nach `dist/`. Es wird nur Python 3 gebraucht. Der Code ist überall derselbe, die Pakete unterscheiden sich im Manifest; für Safari kommen kleine Anpassungen am Fenster dazu.

## Dateien

| Datei | Aufgabe |
|---|---|
| `gemeinsam.js` | Regeln je Website, Zuordnung von Artikeln zu Themen |
| `content.js` | Marken und Kästen auf den Nachrichtenseiten |
| `background.js` | Daten laden, Eilmeldungen |
| `popup.*` | Fenster mit Themen und Einstellungen |

Manche Kommentare nennen Dateien unter `src/` oder `quellen.tsv`. Sie gehören zum Server von Offenlage, der nicht öffentlich ist.

## Fehler melden

Fehlt eine Marke oder ist sie falsch, hilft ein Issue mit der Adresse der Seite und der Überschrift.

## Lizenz

Der Code steht unter der [GNU General Public License, Version 3](LICENSE) oder später. Wer eine veränderte Fassung weitergibt, muss ihren Quelltext unter denselben Bedingungen mitgeben.

**Nicht von der Lizenz umfasst** sind der Name „Offenlage“, das Logo und die Symbole in `icons/` sowie die Daten, die offenlage.de ausliefert. Eigene Fassungen brauchen einen anderen Namen, eigene Symbole und eine eigene Datenquelle.

Die Schriften in `fonts/` (Inter, IBM Plex Mono, Unbounded) stehen unter der SIL Open Font License, siehe `fonts/OFL-*.txt`.

© 2026 André Vatter
