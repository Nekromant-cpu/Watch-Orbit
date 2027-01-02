# Watch Orbit

A browser extension that turns your IMDb ratings into movie and TV recommendations. Open the extension in Firefox, Chrome or Edge to explore recommendations, add notes and navigate a 3D map of movies and series.

Watch Orbit uses one source tree for all three browsers. It starts in English and requires an internet connection. Choose **IMDb → Language → Deutsch** for German. The JustWatch region is independent of the interface language.

Watch Orbit is [source-available for personal, noncommercial use](LICENSE). You can build and modify it privately and [propose changes](CONTRIBUTING.md). Commercial use and independent redistribution are prohibited. [Third-party terms](THIRD_PARTY.md) apply separately.

## Firefox installation and updates

Check [GitHub Releases](https://github.com/Nekromant-cpu/Watch-Orbit/releases) for a stable release containing **Watch-Orbit-firefox.xpi**. A permanent installation requires the Mozilla-signed XPI. Until that file is available, the development build below is temporary.

1. If you have personal notes in the temporary extension, reload the current development build in `about:debugging` before restarting Firefox. In Watch Orbit, open **IMDb → Move personal notes → Save notes**. Store the file privately. It contains readable notes and title IDs, with no ratings.
2. Restart Firefox to end the temporary installation. Download the signed XPI from the release. In `about:addons`, use the gear menu and **Install Add-on From File** if Firefox has not already prompted you to install it.
3. Keep automatic updates enabled for Watch Orbit. When signed in to the same IMDb account, check your notes. If needed, use **Restore notes** to add missing notes. Existing notes are preserved. The optional public title index may need to be downloaded again.

Firefox periodically checks the [update feed](https://raw.githubusercontent.com/Nekromant-cpu/Watch-Orbit/firefox-updates/updates.json) for higher, compatible versions. For an immediate check, use **Check for Updates** in `about:addons`. A permissions change may require your approval. The normal update process is independent of the optional movie catalog download.

Maintainers publish an update by merging a pull request with a higher package version. Once the new commit passes the main tests, [the release workflow](docs/releases.md) requests an unlisted Mozilla signature, verifies both GitHub downloads and updates the Firefox feed. Merges that keep the same version skip publication.

## Development installation

Use Node.js 22.16 or later. From the project root, run

```sh
npm ci
npm run build
```

| Browser | Load the extension |
| --- | --- |
| Firefox | Open `about:debugging#/runtime/this-firefox`, select **Load Temporary Add-on**, then select `dist/firefox/manifest.json`. |
| Chrome | Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `dist/chromium`. |
| Edge | Open `edge://extensions`, enable **Developer mode**, choose **Load unpacked** and select `dist/chromium`. |

The build also creates `dist/Watch-Orbit-firefox.zip` and `dist/Watch-Orbit-chromium.zip`. These local development packages are unsigned. The Firefox signing process runs separately on the protected branch. Chrome and Edge use manual updates for unpacked installations.

For an existing unpacked installation, rebuild in the same folder and use **Reload** in the extension manager. Reopen Watch Orbit from its toolbar icon. Avoid removing the extension if you want to keep local notes.

## Your ratings

The personal connection reads ratings and optional lists through **unofficial** requests from your own signed-in IMDb session. IMDb's [Conditions of Use](https://www.imdb.com/conditions) restrict automated collection without express written consent. Access to the public datasets does not establish permission to retrieve personal ratings or lists automatically. Check the terms and obtain any required permission before using this integration. This project has no affiliation with IMDb.

If you use the connection, sign in at [IMDb](https://www.imdb.com/list/ratings/) in the same browser profile and allow the extension to access `www.imdb.com`. Access to `datasets.imdbws.com` is optional and only needed for the full public catalog. Watch Orbit reuses a suitable IMDb ratings tab in the current window without navigating or closing it. Otherwise it briefly opens its own background tab. Look in the top right of the **Watch Orbit tab** for the number of loaded titles. **Ratings** shows your movies and series, including a count of excluded entries when IMDb also returns episodes or games.

Rate a title on IMDb and return to Watch Orbit. It checks for changes automatically after a visit to IMDb in the same window. Switching between unrelated tabs does not schedule another check. If the connection fails, open the IMDb menu for the specific error. A partial response is discarded. Search and catalog browsing remain available when IMDb cannot confirm a session.

If you can see your ratings in Firefox or LibreWolf but the extension cannot load them, choose **IMDb → Open IMDb** in Watch Orbit. This opens the same ratings shortcut the extension checks. A private window or a separate container can have a different sign-in. If the extension recognizes your account but IMDb rejects the request, automatic checks pause in that Watch Orbit tab. Leave browser protections enabled and use **Check connection** later. Do not share cookies, account IDs or network logs in a bug report.

## Finding something to watch

Select the info icon beside the heading in **Discover** or **Universe** for a short explanation. The [illustrated methods paper](docs/methods.md) follows seven fictional films through [a rating change](docs/methods.md#change-one-rating) and [the lines on the map](docs/methods.md#which-lines-survive). You can [reproduce the example](docs/methods.md#reproduce-the-example) without an IMDb account.

- **Discover** mixes independent interests. Liking a family movie and an action thriller can lead to two different sets of recommendations. Select an interest to explore just that group.
- **Filters → Your IMDb rating** starts at **Unrated only**. Choose **Rated only** to revisit favorites or **Any** to include both. The separate **Catalog rating** uses the public average. Type, genre, release year, runtime, score and interest all narrow the same selection, including **Surprise me**.
- Discover remembers your choices in this browser profile. **Reset** clears them and restores all types and interests, with rated titles excluded. Before you set a rating filter, a failed IMDb check leaves public browsing available with a warning. A saved rating restriction waits for verified ratings. Choose **Any** to browse without them.
- **Filters → IMDb Watchlist** lets you include or exclude Watchlist titles. Choose **Load my lists** to see your own IMDb title lists, then choose a list and **On this list** or **Not on this list**. For example, combine **On Watchlist** with **Not on this list** to skip films you have reserved for a group. Both start at **Any**.
- **Apply** checks the selected lists in a temporary IMDb tab. Active filters refresh at startup and when you return from IMDb. A missing list, denied access or incomplete response blocks matches until you retry or change the filter. See [list access and limitations](docs/discovery-sources.md).
- Use **Where to watch · JustWatch** in title details to check your region. Automatic subscription filtering still needs a supported source.
- **Ratings** lets you add a short note such as “I liked the time travel and the music, but not the violence.” A preview shows recognized topics. English and German notes can be mixed. The local vocabulary can miss context or sarcasm.
- **Search** accepts titles, IMDb URLs and title identifiers such as `tt0816692`. Press `/` to open it. Details include IMDb and JustWatch links. Availability, descriptions and images depend on the providers.
- **Universe** shows rated titles and recommendation candidates. Related titles share clusters and links. Larger nodes indicate stronger recommendations or higher ratings. Click a title to select it and click it again to open details.

### Explore by release year

In **Universe**, drag either end of **Release years** or type the years. Both endpoints count. Set them to the same year to explore one year. Movies use their release year and series use their premiere year. **Include unknown years** starts checked. Clear it to limit the results to dated titles.

The map dims titles outside the range and their connections. Choose **Hide** to remove them from view. If the selected title falls outside the range, the map selects a match without moving the camera. An empty range clears the selection. **Reset years** restores the original view and selection for the current group.

The range stays visible when collapsed and follows you across formats and groups. It is independent of Discover filters. In **Full catalog**, the match count covers the whole group. Large groups show a sample of matching titles on the map.

### Explore the full catalog

Choose **Universe → Full catalog → Download catalog**. Grant access to `datasets.imdbws.com` for this optional download. Watch Orbit builds an index of the movies, short films, TV movies, specials, videos, series and miniseries in the public IMDb title dataset. It excludes individual episodes and games. Dataset coverage and metadata can vary.

The initial transfer is about **242 MB**. One Chromium test indexed **2,899,681 titles** in about **33 seconds**, with about **97 MB** reported for IndexedDB. Times, transfer size and storage vary by device and dataset version. Only the derived public index is retained. Each new session checks the online version before using the index. **Update** downloads a new edition on demand. **IMDb → Remove full catalog** clears it.

The overview shows representative titles and the total size of each group. Open a group on the map or in the group selector. Follow genre, decade, year and, when needed, smaller ranges down to individual titles. The selected path is clickable. Search and recommendations also use the index. For speed, ranking works on shortlists retrieved independently for each interest.

| Control | Action |
| --- | --- |
| Drag / Shift + drag | Rotate / pan |
| Wheel, pinch or + and − | Zoom |
| Arrow keys / Shift + arrows | Select a nearby title / rotate |
| Page Up, Page Down | Step through the titles in the current view |
| Enter / Home | Open details / reset the camera |

## Development

Use the [issue forms](https://github.com/Nekromant-cpu/Watch-Orbit/issues/new/choose) for bugs and feature requests. [Report security vulnerabilities privately](https://github.com/Nekromant-cpu/Watch-Orbit/security/advisories/new). Keep personal IMDb data out of reports.

```sh
npm test
npm run test:browser
npm run test:firefox
```

Install Chromium for the browser test with `npx playwright-core install chromium --no-shell`. Set `BROWSER=msedge` to test an installed Edge browser. The Firefox test uses your installed Firefox or the executable in `FIREFOX_BIN`. Browser tests use temporary profiles. They do not read an existing user account.

Set `FIXTURES=1` for the synthetic Chromium suite, which also verifies catalog updates and removal. Set `ACCOUNT_TEST=1` for the synthetic Firefox account test. Other browser runs use live catalog services. The optional `node tests/index-live.mjs` downloads the public datasets into a disposable browser profile and measures the full index build.

See [releasing and signing](docs/releases.md), [reproducing the Mozilla build](BUILD.md), [architecture](docs/architecture.md), [privacy and security](SECURITY.md), [contributing](CONTRIBUTING.md) and [third-party notices](THIRD_PARTY.md).

Information courtesy of IMDb (https://www.imdb.com). Used with permission.

This product uses the TMDB API but is not endorsed or certified by TMDB.
