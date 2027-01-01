# Working on Watch Orbit

Watch Orbit recommends movies and series from the signed-in user's IMDb ratings. Firefox is the primary target. Keep the implementation shared with Chrome and Edge.

## Code and data

- Edit `src/`, `assets/` and `build.mjs`. Treat `dist/` as generated output. Preserve extension IDs, account-specific note keys and online startup.
- Use English for code, comments, documentation and default UI labels. Update the German translations in `src/de*.js` with any user-facing changes.
- Keep `src/imdb.js` read-only. Verify the signed-in account before reading ratings. Reject partial results and respect access restrictions. Never log credentials, cookies, account IDs, ratings or notes.
- Keep distinct interests separate when changing ranking in `src/engine.js` or candidate selection in `src/discovery.js`. Test with a profile that likes unrelated genres.
- Keep the optional public catalog separate from personal data. Catalog refreshes and browser extension updates are independent.

## Verification

- Follow the [contributor guide](CONTRIBUTING.md). Use Node.js 22.16 or later. Run `npm ci`, `npm test` and `npm run build` for code changes. Add regression tests for changed behavior.
- Use isolated browser profiles and synthetic accounts. After building, run `node tests/firefox.mjs` with `ACCOUNT_TEST=1` and `node tests/browser.mjs` with `FIXTURES=1` for browser changes.
- Keep the [architecture](docs/architecture.md), [security notes](SECURITY.md) and [third-party notices](THIRD_PARTY.md) current. Never commit credentials, personal data, downloaded catalogs or generated packages.

## Git and releases

- Branch from the latest available `main`. Commit changes on a feature branch and use pull requests. Never bypass repository rules.
- When publication is requested, push the branch, open a pull request and verify its tests. Merge when authorized and verify the new `main` run independently.
- **A version increase triggers a release.** Leave the version unchanged for routine work. For a requested stable release, update both package files and follow the [release guide](docs/releases.md). After the merge, check the automatic signing run, GitHub downloads and Firefox update feed.
- GitHub distribution uses unlisted Mozilla signing. A public browser store submission is a separate decision.
