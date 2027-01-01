# Architecture

The release workflow listens for completed test runs. Only a successful push run on the current `main` commit can start automatic release selection. A read-only job verifies the associated merge and compares the stable version to the PR base and the update feed. The protected signing job runs only for a selected version or a validated manual request.

The [release pipeline](releases.md) uses the same sources for self-distribution and future store submissions. Only self-distributed Firefox builds include a custom update URL. The public update feed contains version, minimum Firefox version, GitHub download URL and SHA-256 digest for each published signed XPI. The browser handles update checks and Mozilla signature enforcement. The application does not implement a separate updater.

Watch Orbit is a Manifest V3 extension. The build bundles the client, the catalog worker, fonts and icons locally. Firefox uses background scripts and Chromium uses a service worker. Both run the same toolbar and application code.

## From ratings to recommendations

The [methods paper](methods.md) traces one synthetic profile through [recommendation scoring](methods.md#recommendations) and [Universe connections and placement](methods.md#universe). Its [reproduction steps](methods.md#reproduce-the-example) run the examples against the shared implementation.

1. `imdb.js` recognizes legacy numeric IDs and public profile aliases on localized ratings pages. The signed-in account alone supplies the ID for queries and notes. Watch Orbit rechecks the current session when using an existing ratings tab. Otherwise it creates a temporary tab and allows a brief wait for redirects. It checks identity before each page and rejects partial or duplicate results. Opening Watch Orbit and returning from IMDb trigger checks. Ordinary focus changes and idle time do not poll IMDb.
2. `engine.js` gives each rated title a sparse vector of genres, topics, credited people and other metadata. Six stars are neutral. Seven to ten provide positive evidence and one to five provide negative evidence. Explicit note sentiment overrides the corresponding inferred evidence.
3. Starting with high-rated titles, the engine compares a title with cluster centers that share at least one feature. It joins the best match above a cosine threshold of 0.4 or starts a new group. Genre features are important because many ratings have sparse metadata.
4. `discovery.js` schedules independent requests across interests and formats before expanding a single group. The optional public index also shortlists titles per interest and format. The index weighs genre overlap, release period, vote count and a rating adjusted toward a prior for small samples.
5. The final ranker uses the strongest matching group for each unseen title. Shared positive evidence within the group reinforces a match. Negative evidence can reduce the score across groups. Each result carries a reason and a reference title when available.
6. Reranking gives underrepresented groups a turn. Consecutive titles with the same franchise, cast, genre mix or format receive a penalty. Scores compare candidates in the current pool. They are not probabilities.

The separation of interests and the retrieval and ranking stages draw on [MIND](https://arxiv.org/abs/1904.08030) and [ComiRec](https://arxiv.org/abs/2005.09347). Watch Orbit uses an interpretable local clustering algorithm. It does not train either paper's neural network and has no access to other users' histories. The tests cover behavior on controlled examples. They do not measure recommendation quality for the general population.

## Catalog and map

`index-worker.js` streams the public gzip files, parses tab-separated records and stores a compact column index in IndexedDB. A single transaction replaces the previous edition after a successful parse. A new session checks the server before making a cached edition available. Personal ratings are separate and only enter the worker as title IDs and aggregate search preferences in memory.

For browsing, each title belongs to one primary genre, even though its full set of genres contributes to matching. The hierarchy uses decade, year and ranges of up to 1,200 titles, including undated entries. High-level views favor known and widely rated representatives. Leaf views contain every title in their range. The graph projects 3D coordinates onto a canvas and places a smaller set of accessible labels and posters above it. For dense clusters the links approximate a neighborhood using a bounded set of candidates.

`catalog.js` supplies live title search, localized details and images. English and German share stable feature keys. Only display labels and language-specific provider requests change when switching languages.
