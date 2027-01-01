# Working on Watch Orbit

Watch Orbit recommends movies and series from the signed-in user's IMDb ratings. Firefox is the primary target. Keep the implementation shared with Chrome and Edge.

## Code and data

- Edit `src/`, `assets/` and `build.mjs`. Treat `dist/` as generated output. Preserve extension IDs, account-specific note keys and online startup.
- Use English for code, comments, documentation and default UI labels. Update the German translations in `src/de*.js` with any user-facing changes.
- Keep `src/imdb.js` read-only. Verify the signed-in account before reading ratings. Reject partial results and respect access restrictions. Never log credentials, cookies, account IDs, ratings or notes.
- Keep distinct interests separate when changing ranking in `src/engine.js` or candidate selection in `src/discovery.js`. Test with a profile that likes unrelated genres.
- Keep the optional public catalog separate from personal data. Catalog refreshes and browser extension updates are independent.

## Feature planning and pull requests

- Before implementing each new feature, search open and closed GitHub issues and related pull requests. Reuse relevant issues. Create any missing parent issue and native GitHub sub-issues for the work, including verification. Write them in English and keep personal data out of public reports.
- Describe the user goal and acceptance criteria in the parent. Give each sub-issue a concrete deliverable and a way to verify it. Use GitHub's parent and sub-issue relationship, and record blocking dependencies when work must happen in order.
- In every feature PR description, reference the parent and all affected sub-issues. Use `Related to #123` for context or partial progress and a separate `Closes #124` for each issue fully resolved by a merge into `main`. Only close the parent when all sub-issues and parent acceptance criteria are complete.
- Link dependent PRs, summarize user-visible changes and record tests, permission changes and data flows. After merging, verify the issue links and closure state on GitHub. Keep unfinished work open.

## Verification

- Follow the [contributor guide](CONTRIBUTING.md). Use Node.js 22.16 or later. Run `npm ci`, `npm test` and `npm run build` for code changes. Add regression tests for changed behavior.
- Use isolated browser profiles and synthetic accounts. After building, run `node tests/firefox.mjs` with `ACCOUNT_TEST=1` and `node tests/browser.mjs` with `FIXTURES=1` for browser changes.
- Keep the [architecture](docs/architecture.md), [security notes](SECURITY.md) and [third-party notices](THIRD_PARTY.md) current. Never commit credentials, personal data, downloaded catalogs or generated packages.

## Git and releases

- Branch from the latest available `main`. Commit changes on a feature branch and use pull requests. Never bypass repository rules.
- Automatically publish and merge completed issue work through a pull request without asking for further confirmation, unless the user asks to stop earlier. Once the acceptance criteria are met and local verification passes, push the feature branch and open or update its pull request against `main`.
- Wait for **Watch Orbit PR tests** and all required checks to pass on the latest PR commit. Merge that tested commit once required reviews and repository rules are satisfied. If a check fails, fix the cause and verify the new commit. If blocked, leave the PR open and report what is missing.
- After merging, independently verify **Watch Orbit main tests** on the resulting `main` commit and check the linked issues on GitHub. Report the PR, merge and verification results.
- **A version increase triggers a release.** Leave the version unchanged for routine work. For a requested stable release, update both package files and follow the [release guide](docs/releases.md). After the merge, check the automatic signing run, GitHub downloads and Firefox update feed.
- GitHub distribution uses unlisted Mozilla signing. A public browser store submission is a separate decision.
