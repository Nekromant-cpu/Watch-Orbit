# Publishing Watch Orbit

## One-time setup

1. Register at the [Mozilla Developer Hub](https://addons.mozilla.org/developers/), accept Mozilla's developer terms and complete the security checks. Generate an issuer and secret on the [API credentials page](https://addons.mozilla.org/developers/addon/api/key/).
2. In [GitHub environments](https://github.com/Nekromant-cpu/Watch-Orbit/settings/environments), select `firefox-signing`. Allow deployments from the **branch** `main` only. Add the environment secrets `AMO_JWT_ISSUER` and `AMO_JWT_SECRET`. Do not put credentials in the repository or a workflow input.
3. Keep the GitHub repository public and the `firefox-updates` branch available. This separate branch contains a single generated file. The stable [feed URL](https://raw.githubusercontent.com/Nekromant-cpu/Watch-Orbit/firefox-updates/updates.json) is part of every self-distributed Firefox build. Do not rename the repository or branch without a migration plan.
4. Keep required pull requests and the strict **Watch Orbit PR tests** rule on `main`. Review fork runs before approving them. Never allow PRs to supply signing inputs.

## Releasing a stable version

1. Set a higher three-part numeric version in both package files using `npm version 1.2.0 --no-git-tag-version` with the intended new number. Use the already committed number for the first release. Changes go through a pull request.
2. Wait for **Watch Orbit main tests** to pass after merging. Verify the commit and the version in the [main branch](https://github.com/Nekromant-cpu/Watch-Orbit).
3. Open [Release Watch Orbit](https://github.com/Nekromant-cpu/Watch-Orbit/actions/workflows/firefox.yml), choose **Run workflow**, select `main` and enter the tag, for example `v1.2.0`. Use **Check release readiness** to exercise everything before signing without credentials or publication. Leave it unchecked for the real release.
4. Verify the [published release](https://github.com/Nekromant-cpu/Watch-Orbit/releases) and [update feed](https://raw.githubusercontent.com/Nekromant-cpu/Watch-Orbit/firefox-updates/updates.json). On an installed copy of the previous signed version, open `about:addons`, check for updates, restart Firefox and check the version and existing notes. On the first release, install the signed XPI and check that it survives restart. An end-to-end upgrade requires a second, higher signed version.

Alternatively, publishing a non-prerelease through GitHub Releases with a matching `vX.Y.Z` tag at the tested head of `main` requests the same workflow on `main`. In that case GitHub displays the release before the signed asset is available. The manual workflow is preferable because it stages a draft before publishing. Release events created with the workflow's GitHub token do not recursively start new runs. Tags alone and ordinary merges do not start signing.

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
