# Privacy and security

## Reporting a vulnerability

[Submit a private security advisory on GitHub](https://github.com/Nekromant-cpu/Watch-Orbit/security/advisories/new). Include the affected version, browser, impact and steps using synthetic data. Keep security findings out of public issues and pull requests until coordinated disclosure.

Never include cookies, credentials, account IDs, profile URLs, private screenshots, browser profiles, ratings exports or personal notes. Use the [public issue forms](https://github.com/Nekromant-cpu/Watch-Orbit/issues/new/choose) for ordinary bugs and feature requests.

## Permissions

- `scripting` runs the personal readers on an IMDb ratings page. Watch Orbit can use an existing inactive ratings tab in the current window for ratings. It checks the signed-in session again through the same-origin ratings shortcut before reading ratings. A mismatch stops the read. The extension never navigates or closes a borrowed tab.
- `storage` stores notes, preferences, a catalog opt-in flag and a tab reference.
- Access to `www.imdb.com` is used for the unofficial ratings and list connection. The extension has no cookie permission, password field or write operations on IMDb.
- Optional access to `datasets.imdbws.com` downloads public title files and checks their version. The extension bundles its executable code and never evaluates downloaded scripts.

## Data flow

The signed-in browser sends the session to IMDb. Only the account ID in the signed-in session can identify whose ratings to request. Public profile aliases never supply an account ID or a note key. Ratings and recommendation scores are held in memory. Partial or inconsistent rating responses are rejected. The extension closes only its own temporary tab if you have not taken it over. A rejected ratings request or a verification challenge pauses automatic checks in that Watch Orbit tab. Use **Check connection** after resolving the issue. Status messages exclude account identifiers, URLs and response bodies.

While Watch Orbit is open it checks whether the active tab in the same window visited IMDb. Only a flag is kept in memory to refresh ratings when you return. No browsing history is saved.

Notes are keyed by IMDb account and title in browser sync storage. The interface language and JustWatch region use the same storage. A configured browser sync service may transmit these values to other installations of that browser. Firefox, Chrome and Edge have separate sync services. Local removal can discard notes. Sync quotas can prevent saves, in which case the editor displays an error.

Discover filter choices stay in extension-local storage in this browser profile. Type, personal rating mode, genre, year, runtime and catalog threshold apply across accounts. A selected interest is scoped to the verified account and identified by a seed title ID, which can reveal a viewing preference. Reset clears shared choices and the active account's selection.

**Load my lists** requests the signed-in viewer's title list directory in a fresh background tab. Applying or restoring a list filter reads only the selected collections. This includes private lists returned by IMDb to their owner. Every page must match the verified session and owner. A missing, inaccessible or incomplete list blocks both inclusion and exclusion. List IDs and modes are scoped to the verified account in local storage. List names, contents, rating values and recommendation results stay out of filter storage. No list membership is sent to streaming services. As with other cards, displaying posters and opening details can disclose individual title IDs to metadata and image services.

Automatic [offer access](docs/discovery-sources.md) remains unavailable. In the isolated test integration, provider IDs and switch state are shared within the browser profile.

The public IMDb index stays in this browser's IndexedDB. It contains no personal ratings or notes. Live catalog providers receive search text, title IDs, genre, language and year queries. Image providers can infer which posters are displayed. No personal star values or note text are sent to those providers.

External links open IMDb, JustWatch or the methods paper on GitHub. The Discover and Universe help dialogs run locally. Only following the paper link opens GitHub in a new tab, using a fixed URL with a section heading and no referrer, account or list identifiers, ratings or notes.

Firefox checks a public update manifest hosted by GitHub and downloads Mozilla-signed packages from GitHub Releases. GitHub receives the requests, including normal network metadata. These checks do not carry your IMDb ID, notes or ratings. Automatic extension updates and movie catalog updates are separate.

The optional notes backup is an unencrypted local file. It contains title IDs, personal text and an account fingerprint used to catch a file selected for the wrong account. Keep it private and delete it when it is no longer needed. Restoration validates the entire file before writing missing notes to browser sync storage. No file is sent to the project or uploaded to GitHub.

## Release credentials

Treat a version increase in a pull request as a release decision. A successful push test on the current protected `main` commit triggers a read-only check of the merged PR, its base version and the published update feed. The release workflow never checks out a PR head or consumes artifacts from the triggering run. The signing job rebuilds the selected commit and rechecks the commit, test result, version and feed before requesting a signature.

Mozilla API credentials are stored in the repository's `firefox-signing` environment, restricted to the protected `main` branch. Only the signing step receives those secrets. Never paste credentials into issues, pull requests, workflow inputs, logs or chat. Revoke compromised credentials on Mozilla's API credentials page and replace both environment secrets. Changes to release code and workflows must receive the same scrutiny as extension changes.

## Repository checks

CodeQL checks JavaScript and GitHub Actions workflows. Dependabot alerts and security updates flag vulnerable dependencies and propose fixes when available. Secret scanning and push protection help catch exposed credentials. Review security updates with the usual tests before merging.
