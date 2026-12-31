# Building Watch Orbit for Mozilla review

Use an unmodified source archive and a clean directory on Ubuntu 24.04 with Node.js 24 and its bundled npm. All dependencies come from the public npm registry. The extension bundles its scripts, styles, icons, fonts and licenses at build time.

```sh
npm ci --no-fund --no-audit
npm run build
```

The self-distributed Firefox submission is `dist/Watch-Orbit-firefox.zip`. Its files are also in `dist/firefox/`. Compare those files to the submitted extension before the Mozilla signature is added. No credentials, account, private configuration, downloaded movie data or network requests to IMDb are needed to build it.

The separate `npm run build:store` command prepares a future store submission without the self-hosted update URL. Do not use the store package to reproduce this unlisted submission.

The extension reads its own user's ratings through a temporary IMDb tab. Without an authenticated session it still supports public browsing and search. The online catalog is opt-in. See SECURITY.md for the request destinations and data flow.
