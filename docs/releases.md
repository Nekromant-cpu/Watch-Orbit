# Publishing Watch Orbit

## One-time setup

1. Register at the [Mozilla Developer Hub](https://addons.mozilla.org/developers/), accept Mozilla's developer terms and complete the security checks. Generate an issuer and secret on the [API credentials page](https://addons.mozilla.org/developers/addon/api/key/).
2. In [GitHub environments](https://github.com/Nekromant-cpu/Watch-Orbit/settings/environments), select `firefox-signing`. Allow deployments from the **branch** `main` only. Add the environment secrets `AMO_JWT_ISSUER` and `AMO_JWT_SECRET`. Do not put credentials in the repository or a workflow input.
3. Keep the GitHub repository public and the `firefox-updates` branch available. This separate branch contains a single generated file. The stable [feed URL](https://raw.githubusercontent.com/Nekromant-cpu/Watch-Orbit/firefox-updates/updates.json) is part of every self-distributed Firefox build. Do not rename the repository or branch without a migration plan.
4. Keep required pull requests and the strict **Watch Orbit PR tests** rule on `main`. Review fork runs before approving them. Never allow PRs to supply signing inputs.

## Releasing a stable version

1. For a release, run `npm version patch --no-git-tag-version` on a feature branch. Use `minor`, `major` or an explicit higher three-part version when appropriate. Review and commit `package.json` and `package-lock.json` together. Leave the version unchanged for routine merges.
2. Merge the reviewed PR after **Watch Orbit PR tests** pass. Keep `main` at this commit until the release finishes. GitHub reruns **Watch Orbit main tests** on the merged commit.
3. [Release Watch Orbit](https://github.com/Nekromant-cpu/Watch-Orbit/actions/workflows/firefox.yml) starts automatically after a successful main test run. Its read-only selection job checks that the current commit came from a merged PR targeting this repository's `main`. The version must exceed the version at the PR base and every entry in the update feed. Repeated test runs for published versions and ordinary merges skip the signing job. Failed or cancelled checks, PR runs and stale commits cannot trigger automatic signing.
4. Verify the [published release](https://github.com/Nekromant-cpu/Watch-Orbit/releases) and [update feed](https://raw.githubusercontent.com/Nekromant-cpu/Watch-Orbit/firefox-updates/updates.json). On an installed copy of the previous signed version, open `about:addons`, check for updates, restart Firefox and check the version and existing notes.

## Manual checks and retries

For a rehearsal or recovery, open [Release Watch Orbit](https://github.com/Nekromant-cpu/Watch-Orbit/actions/workflows/firefox.yml), choose **Run workflow**, select `main` and enter the matching tag, for example `v1.2.2`. Enable **Check release readiness** to stop before signing and publication. Leave it unchecked to resume a release after fixing a transient failure. The tested commit must still match any existing tag. If `main` changes after a submission, use a higher version in a new PR.

Publishing a stable GitHub Release manually with a matching tag at the tested head of `main` still requests the same workflow. GitHub may display that release before its signed asset is available. Prefer the automatic path, which stages a draft first. Tags alone do not start signing. Releases created by the workflow's GitHub token do not recursively start new runs.

## Checks and recovery

The workflow checks the version, commit, test run and existing channel. It sends the Firefox ZIP and [reproducible source](../BUILD.md) to [Mozilla's Add-ons API](https://mozilla.github.io/addons-server/topics/api/addons.html) for **unlisted** signing. Mozilla may require review. The workflow compares the downloaded checksum with Mozilla's, checks the packaged files against the tested build, then uploads the XPI and Chromium ZIP. It downloads both public assets again before updating the feed using the existing file revision. Firefox verifies the Mozilla signature and the digest in the [update manifest](https://extensionworkshop.com/documentation/manage/updating-your-extension/).

- If credentials are absent or validation fails, review the run and the Developer Hub. No unsigned build is advertised.
- If Mozilla needs more time, rerun the same version on the same commit once approved. It can resume an existing submission. Keep the release commit at the tip of `main` until publication completes.
- If an upload fails, rerun the same version. The workflow refuses to replace mismatched assets or roll the feed back. A changed payload requires a new version. Publish a higher version containing a fix to recover from a broken release.
- An empty feed is expected before the first approved release. GitHub caching and the browser's regular update interval can delay visibility.

## Future browser stores

Use `npm run build:store` to prepare separate ZIPs in `dist/store/`. These are review candidates, not published listings. Before submission, confirm the permissions and third-party data disclosures, the rights to use the IMDb integration and media, and the availability of reviewer instructions and a public privacy policy. Use only synthetic accounts in reviewer materials.

- **[Firefox Add-ons](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/)**. Keep the existing add-on ID. The store build omits the self-hosted update URL. Coordinate versions and test migration using a final signed distribution update so existing installations can follow Mozilla's channel. Keep the existing endpoint available throughout.
- **[Chrome Web Store](https://developer.chrome.com/docs/webstore/publish/)** and **[Microsoft Edge Add-ons](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)**. Use the Chromium store ZIP without a development key. Register the two listings separately. Verify store-assigned IDs, migration of notes and permissions for each browser. Unpacked installations may require a manual switch to the store package.
