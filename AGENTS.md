# Working on Watch Orbit

- Branch from the latest available main branch. Commit changes on a feature branch and use pull requests. Never bypass repository rules.
- Keep the implementation shared across Firefox, Chrome and Edge. Preserve the browser IDs, note keys and online startup behavior.
- Use English for code, comments, documentation and default UI labels. Keep the optional German translations complete.
- Add regression tests and follow [the contributor guide](CONTRIBUTING.md). Use synthetic accounts and isolated browser profiles. Never print credentials or commit personal data or generated packages.
- Keep the [architecture](docs/architecture.md), [security notes](SECURITY.md) and [third-party notices](THIRD_PARTY.md) current.
- When publication is requested, push the branch, open a pull request and verify its tests. Merge when authorized and verify the new main run independently.
