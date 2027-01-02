# Which data can Discover filter?

## Decision for #9

Enable personal rating filters using the existing complete ratings response. Keep Watchlist, custom lists and automatic subscription matching unavailable until there is documented access for this extension. Title details still let the viewer open a regional JustWatch search. Neither a search link nor a provider name proves access to a title.

### IMDb lists (#17, #18)

[IMDb's guidance](https://help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX) restricts extraction from the site. Its [public datasets](https://data.imdb.com/non-commercial-datasets/) contain no viewer collections. The [licensed API overview](https://data.imdb.com/documentation/api-documentation/) describes entertainment metadata. I found no documented delegated access for Watchlist membership or enumeration and reading of an account's private lists. The [list tools](https://help.imdb.com/article/imdb/track-movies-tv/lists-faq/GNQMN47VZSE7KW38) include privacy settings and manual exports. A file import would miss the automatic refresh requested here.

Do not extend the unofficial ratings reader to those operations. Revisit with permission and a supported account-bound API. Require ownership, a complete page sequence and a fresh account check after returning from IMDb. A partial response, challenge, deleted list or account mismatch means unknown, even when excluding members. Keep list contents in memory and separate from any offer request.

### Regional offers (#19)

| Source | Coverage and identifiers | Access and update limits |
| --- | --- | --- |
| TMDB | Resolve an [IMDb ID](https://developer.themoviedb.org/reference/find-by-id) to exactly one matching movie or TV ID. Validate DE, AT and CH independently against [available regions](https://developer.themoviedb.org/reference/watch-providers-available-regions) and the movie and TV provider catalogs. Coverage for an individual service or plan remains unverified without access. | [Developer terms and attribution](https://developer.themoviedb.org/docs/faq) require a key, approved logo and notice, with free attributed noncommercial use and separate commercial licensing. Provider results also require JustWatch credit. No guaranteed update interval, SLA or confirmed cache lifetime for this use was established. |
| JustWatch | The [partner API](https://apis.justwatch.com/docs/api/) lists de_DE, de_AT and de_CH and takes JustWatch or TMDB IDs. [Partner metadata](https://apis.justwatch.com/docs/content_partner/) includes IMDb IDs. Check season and episode completeness with sample data before turning on series. | Contract, partner token and branded title links required. Confirm price, quota, caching and redistribution rights in writing. [Provider feeds](https://apis.justwatch.com/docs/streaming_service/) are typically read every six hours. The partner overview describes daily updates. |
| Watchmode | Another potential supplier of [TV and movie offers](https://api.watchmode.com/). Country and tier coverage would need verification. | The [free plan](https://api.watchmode.com/requestApiKey) offers 2,500 credits per month and up to three countries. [Terms](https://api.watchmode.com/tc) limit free non-image caching to 30 days, require deletion on termination and restrict sharing. Public extension key distribution remains unresolved. |

[WerStreamt.es works with publishers](https://streaming-guide.spiegel.de/ueber-uns/). No public integration rights for Watch Orbit were established. Do not scrape consumer pages.

**Preferred next investigation.** Request terms for a JustWatch regional feed if a partnership becomes feasible. A licensed local snapshot could avoid disclosing individual title lookups. A paid agreement, running a backend and distributing any feed each require separate decisions. Never put a shared key in the bundle, repository or browser storage. Direct API access would require a CSP change and potentially new host permissions. A proxy would see IP addresses and title interests. Limit any approved requests to a public title identifier, media type and country. Keep account identity, ratings, notes, lists and service choices local.

**Match rule.** TMDB Discover for [movies](https://developer.themoviedb.org/reference/discover-movie) and [TV](https://developer.themoviedb.org/reference/discover-tv) can narrow by watch region, provider and monetization. Verify each [movie](https://developer.themoviedb.org/reference/movie-watch-providers), [series](https://developer.themoviedb.org/reference/tv-series-watch-providers) and relevant [season](https://developer.themoviedb.org/reference/tv-season-watch-providers). Require a selected provider in the same country's subscription offer. Reject rentals, purchases, free, ad-supported and channel add-on offers. A flat-rate label alone cannot resolve an ambiguous plan. Treat unresolved tiers, incomplete seasons and missing coverage as unknown. Only a complete current response can confirm absence.

**Freshness.** Keep no live cache until terms are confirmed. If allowed, scope entries to source, title ID, type and country. Expire at the earliest applicable contractual limit, offer end or source refresh deadline. Revalidate before reuse. “Last checked” means the last successful complete lookup, never the date a provider changed its catalog. Show snapshot dates separately. Respect rate limits and leave active filters in force on errors.

### Request budget

Run `node tests/availability-benchmark.mjs` for one featured title and 24 cards. Four workers simulate 125 ms per request. These are local elapsed times with synthetic data. Live network latency and provider quotas remain unmeasured.

| Path | Candidates | Requests | Elapsed | Mean requests/s |
| --- | ---: | ---: | ---: | ---: |
| Mapped IDs, all qualify | 25 | 25 | 0.93 s | 27.0 |
| Resolve then verify, all qualify | 25 | 50 | 1.86 s | 26.8 |
| Resolve then verify, one in five qualifies | 125 | 250 | 8.35 s | 29.9 |

These counts exclude initial catalog queries, season checks, retries and cache hits. Ten sparse pages would cost 2,500 requests. TMDB describes a [variable upper limit](https://developer.themoviedb.org/docs/rate-limiting) around 40 requests/s. Even two concurrent clients could exceed that on a shared key. Budget per source, cap each batch, back off on 429 and let the viewer request more.
