# Contributing to Watch Orbit

Read the [personal, noncommercial license](LICENSE) before contributing. Only submit material you have the right to contribute under those terms.

Search [issues](https://github.com/Nekromant-cpu/Watch-Orbit/issues) and pull requests before starting. Use the [bug or feature form](https://github.com/Nekromant-cpu/Watch-Orbit/issues/new/choose) for new reports. [Report security concerns privately](https://github.com/Nekromant-cpu/Watch-Orbit/security/advisories/new). Use synthetic data for examples.

For new features, agree on the goal in a parent issue and track implementation and verification with GitHub sub-issues. Ask a maintainer to link them if you lack repository access.

Start from an up-to-date `main` and work on a separate branch. Keep implementation, comments, commit messages and documentation in English. Provide German UI translations for every new label. The source of truth is in `src/`, `assets/` and `build.mjs`.

Run `npm ci`, `npm test` and `npm run build`. Test with a disposable browser profile. Use `FIXTURES=1` with `node tests/browser.mjs` and `ACCOUNT_TEST=1` with `node tests/firefox.mjs`. Set environment variables in the syntax of your shell.

Open a pull request targeting `main`. Describe the user-visible change, note any changed permissions or network calls and list the tests you ran. Never commit generated packages, downloaded datasets, personal ratings, notes or credentials.

Reference the parent and affected sub-issues in the PR description. Use `Related to #123` for context and one `Closes #124` line per completed issue. Keep the parent open until all its acceptance criteria and sub-issues are complete. Verify the links and issue states after merging.

Leave the package version unchanged for routine work. To publish a stable release, raise the version in a pull request with `npm version patch --no-git-tag-version` (or use `minor` or `major`). Review both package files before merging. After the merge passes the independent main tests, GitHub starts signing and publishing automatically. See [the release guide](docs/releases.md) for recovery steps.

The shared test action runs on pull requests and again on `main`. Wait for **Watch Orbit PR tests** before merging. Changes from external forks require maintainer review before a workflow is approved. Verify **Watch Orbit main tests** separately after merging.
