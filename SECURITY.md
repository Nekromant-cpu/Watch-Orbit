# Privacy and security

## Permissions

- `scripting` runs the ratings reader in a temporary IMDb tab that the extension creates.
- `storage` stores notes, preferences, a catalog opt-in flag and a tab reference.
- Access to `www.imdb.com` is used for the unofficial ratings connection. The extension has no cookie permission, password field or rating mutation.
- Optional access to `datasets.imdbws.com` downloads public title files and checks their version. The extension bundles its executable code and never evaluates downloaded scripts.

## Data flow

The signed-in browser sends the session to IMDb. Ratings and recommendation scores are held in memory. Partial or inconsistent rating responses are rejected. The extension closes only its own temporary tab if you have not taken it over.

Notes are keyed by IMDb account and title in browser sync storage. The interface language and JustWatch region use the same storage. A configured browser sync service may transmit these values to other installations of that browser. Firefox, Chrome and Edge have separate sync services. Local removal can discard notes. Sync quotas can prevent saves, in which case the editor displays an error.

The public IMDb index stays in this browser's IndexedDB. It contains no personal ratings or notes. Live catalog providers receive search text, title IDs, genre, language and year queries. Image providers can infer which posters are displayed. No personal star values or note text are sent to those providers. Following an external link opens IMDb or a JustWatch search.

## Reporting an issue

Please use a private report to the repository owner for sensitive findings. Do not post passwords, session identifiers, account IDs, private screenshots, browser profiles, ratings exports or personal notes in public issues. Synthetic fixtures are sufficient for reproducing most problems.
