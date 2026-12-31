# Orbit

Orbit ist eine deutschsprachige Browser-Erweiterung für persönliche Film- und Serientipps. Das Symbol in der Symbolleiste öffnet eine eigene Seite. Orbit braucht eine Internetverbindung. Es gibt keinen eingebauten Filmvorrat und kein zweites Bewertungssystem.

## In Firefox starten

1. Im normalen Firefox-Profil bei [IMDb](https://www.imdb.com/list/ratings/) anmelden. Die Bewertungen dürfen privat bleiben.
2. `about:debugging#/runtime/this-firefox` in die Adresszeile eingeben.
3. **Temporäres Add-on laden** wählen und [dist/firefox/manifest.json](dist/firefox/manifest.json) öffnen. Alternativ die [ZIP-Datei für Firefox](dist/Orbit-firefox.zip) auswählen.
4. Zugriff auf **www.imdb.com** erlauben. Orbit öffnet sich in einem eigenen Tab. Später lässt es sich über das Symbol der Erweiterung öffnen.

Die temporäre Installation gilt bis zum Firefox-Neustart. Für eine dauerhafte Installation in regulärem Firefox verlangt Mozilla eine [Signatur](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/). Die ZIP-Datei kann zur privaten Verteilung als **unlisted** bei Mozilla eingereicht werden. Sie ist nicht signiert und wurde nicht hochgeladen. Die feste Add-on-ID bleibt beim erneuten Bauen erhalten.

## In Chrome oder Edge starten

1. [dist/Orbit-chromium.zip](dist/Orbit-chromium.zip) entpacken oder den bereits vorhandenen Ordner [dist/chromium](dist/chromium/) verwenden.
2. `chrome://extensions` oder `edge://extensions` öffnen und **Entwicklermodus** einschalten.
3. **Entpackte Erweiterung laden** wählen und den Ordner auswählen, in dem die Chromium-Version der Datei `manifest.json` liegt.
4. Im selben Browser bei IMDb anmelden und Orbit öffnen. Für beide Browser gibt es dasselbe Paket.

## So bekommst du Tipps

- **Entdecken** kombiniert aktuelle Titel mit wechselnden Jahrgängen. Orbit lädt passende Genres und Jahrgänge zu deinen IMDb-Sternen nach, bewertet die Kandidaten im Browser und schließt bewertete Filme und Serien aus. Unter **Filter** kannst du Genre, Jahr, Laufzeit und Katalogwertung auswählen. **Mehr entdecken** erweitert die Trefferliste.
- **Suche** öffnet sich auch mit der Taste `/`. Gib einen deutschen oder internationalen Titel, einen IMDb-Link oder eine Nummer wie `tt0816692` ein. Die Suche läuft online über das [TMDB-Add-on](https://tmdb.elfhosted.com/configure) und [Cinemeta](https://www.stremio.com/). Es gibt keine feste Titelauswahl. Die Dienste begrenzen ihre Antworten. Fehlende Zuordnungen oder Lücken sind möglich. **Bei IMDb weitersuchen** öffnet dann die Originalsuche.
- **Mehr Infos** zeigt Beschreibung und Besetzung, führt zur Bewertung auf IMDb und zur Titelsuche auf [JustWatch](https://www.justwatch.com/de). Als Region ist Deutschland voreingestellt. Im IMDb-Menü kannst du Österreich oder die Schweiz wählen. Die allgemeine Wertung auf Postern und Detailseiten kommt aus dem jeweiligen Katalog und kann von der aktuellen IMDb-Wertung abweichen.
- **Bewerten** erfolgt direkt auf IMDb. Wechsle danach zurück in den Orbit-Tab. Die Erweiterung liest den aktuellen Stand. Die grüne Anzeige im IMDb-Menü bestätigt den Abruf, dort steht auch die Anzahl der übernommenen Titel. Einzelfolgen und Spiele zählen nicht als Film oder Serie.
- **Bewertungen** zeigt deine IMDb-Sterne. Der Stift am Poster öffnet eine private Notiz. Ein Beispiel wäre „Ich mochte die Zeitreisen und den schwarzen Humor, aber die Gewalt war mir zu viel.“ Die angezeigten Motive wirken auf die Reihenfolge. Orbit verwendet einen lokalen Wortschatz mit einfachen Verneinungsregeln. Ironie und komplexe Sätze können missverstanden werden.
- **Filmkosmos** zeigt um den gewählten Film oder die Serie herum ähnliche Titel und bis zu zwei passende Favoriten. Ziehen oder Pfeiltasten drehen den Raum. Mausrad oder Plus und Minus ändern den Zoom. Ein Nachbartitel wird per Klick zum neuen Mittelpunkt. Ein Klick in die Mitte öffnet die Details.

## IMDb-Anbindung und Datenschutz

Orbit verwendet die angemeldete Sitzung im selben Browserprofil. Es fragt kein Passwort ab, hat keine Cookie-Berechtigung, nimmt keine fremden Profil-IDs an und schreibt keine Bewertungen auf IMDb. Beim Öffnen, nach der Rückkehr von einem IMDb-Link und gelegentlich im aktiven Tab lädt Orbit die eigene Bewertungsseite kurz in einem Hintergrundtab. Der Browser übermittelt die Sitzung direkt an IMDb. Nur eine vom Konto bestätigte Kennung wird für eine lesende Anfrage genutzt. Der Tab schließt sich wieder, sofern du ihn nicht selbst übernommen hast.

Die Anbindung an die IMDb-Weboberfläche ist **inoffiziell**. IMDb bietet über seine [dokumentierte API](https://help.imdb.com/article/imdb/general-information/introducing-the-imdb-api/G49M5Y59L5N4WABM) keine bestätigte Anmeldefunktion für diesen Zweck an. Änderungen an der Website, verweigerte Zugriffe oder Abruflimits können die Verbindung unterbrechen. Bei Problemen zuerst im selben Browser [die eigene Bewertungsseite](https://www.imdb.com/list/ratings/) und die Website-Berechtigung der Erweiterung prüfen. Unvollständige Antworten werden verworfen. Ohne bestätigte Bewertungen bleibt die Live-Suche verfügbar. Für die persönliche Nutzung sind die [Hinweise von IMDb zur Datennutzung](https://help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX) zu beachten.

Bewertungen und geladene Titel verarbeitet Orbit im Arbeitsspeicher. Notizen und die JustWatch-Region liegen in `storage.sync`. Die Notizen sind nach IMDb-Konto getrennt. Bei aktivierter Browser-Synchronisierung können sie zwischen Installationen desselben Browsers übertragen werden. [Firefox Sync](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/sync) benötigt dafür die Option **Add-ons**. Firefox, Chrome und Edge besitzen getrennte Synchronisierungsdienste. Die Erweiterung prüft Speicherfehler und meldet sie. Bei einer temporären Installation ist die Erhaltung der Notizen über eine Entfernung des Add-ons hinaus nicht garantiert.

ElfHosted und Cinemeta erhalten Suchbegriffe, Titel-IDs, Genre- und Jahrgangsabfragen. TMDB und MetaHub laden Bilder passend zu den Titeln. Dienste sehen dabei die zugehörigen Abrufe, etwa die Poster der sichtbaren Bewertungen. Orbit übermittelt ihnen keine Notiztexte oder persönlichen Sterne. IMDb und JustWatch öffnen sich über die jeweiligen Links. Orbit betreibt keinen eigenen Server und nutzt keine Analyse- oder Werbedienste.

## Entwickeln und prüfen

Node.js 22.16 oder neuer verwenden. Die Quellen in `src/` gelten für alle drei Browser. `build.mjs` erzeugt dieselbe Anwendung mit unterschiedlichen Manifesten und verpackt sie. Alle ausführbaren Skripte und Schriften sind Teil der Erweiterung.

```sh
npm ci
npm run build
npm test
npm run test:firefox
npx playwright-core install chromium --no-shell
npm run test:browser
```

Der Firefox-Test verwendet die installierte Desktop-Version oder den Pfad aus `FIREFOX_BIN`. Für den zusätzlichen Kontotest in Firefox in PowerShell `$env:ACCOUNT_TEST = '1'` setzen und `node tests/firefox.mjs` ausführen. Anschließend die Variable mit `Remove-Item Env:ACCOUNT_TEST` zurücksetzen.

Die Browsertests benötigen Internet für die Filmkataloge. Für Edge in PowerShell vor dem Browsertest `$env:BROWSER = 'msedge'` setzen. Die Tests erzeugen temporäre Profile und greifen auf keine persönlichen Browserprofile zu. Eine simulierte IMDb-Sitzung ersetzt keine Prüfung mit einem echten angemeldeten Konto.

## Quellen

- [TMDB](https://www.themoviedb.org/) über [The Movie Database Addon](https://tmdb.elfhosted.com/). This product uses the TMDB API but is not endorsed or certified by TMDB.
- [Cinemeta](https://github.com/Stremio/stremio-addons/blob/master/docs/tutorial/using-cinemeta.md) und MetaHub für weitere Treffer und Bilder. Rechte an Bildmaterial und Texten verbleiben bei den jeweiligen Rechteinhabern.
- Hinweise zu [Lucide](https://lucide.dev/), Inter und Manrope befinden sich in `LICENSES.txt` im jeweiligen Erweiterungspaket.
