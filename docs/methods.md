# Why this recommendation? Why this line?

![Discover alternates interests. Rescue Crew links two groups in Your universe and belongs to Family in Full catalog.](methods.svg)

**High Bridge** comes first because both action favorites support it. **Paper Boat** gets the next turn because you also loved a family film. **Rescue Crew** matches Action best, yet it has a line to Paper Boat because both are family films. That line says nothing about how much you will enjoy either one.

[Recommendations](#recommendations) · [Universe](#universe) · [Reproduce the example](#reproduce-the-example)

## Recommendations

### Seven films

All seven fictional films came out in 2020 and have 1,400 public votes each. The public average is 7 except for High Bridge (8). Night Run and Red Line alone have a tag (Heist), director (J. Lane) and actor (R. Fox). Start without notes.

| Your rating | Film | Genres |
| --- | --- | --- |
| 10 | Kite Day | Family |
| 10 | Night Run | Action, Thriller |
| 9 | Red Line | Action, Thriller, Adventure |
| Unseen | High Bridge, Last Ford | Action, Thriller |
| Unseen | Paper Boat | Family |
| Unseen | Rescue Crew | Family, Action |

### How favorites form interests

[The engine](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/engine.js#L230-L335) processes positive ratings from highest to lowest, breaking ties by genre count (more first), then ID. Each title has a vector $x$ of positive grouping features. Each existing group has a center $c$. The engine compares groups sharing an axis, using the dot product divided by both Euclidean lengths.

```math
a(x,c)=\frac{x\cdot c}{\lVert x\rVert_2\lVert c\rVert_2}
```

The best group wins only if $a>0.4$. Otherwise a new group starts at zero. For 7–10 stars, strength $s=(\text{stars}-6)/4$ and the chosen center accumulates a weighted unit vector.

```math
c \leftarrow c + s\,\frac{x}{\lVert x\rVert_2}
```

On the axes (Action, Thriller, Heist, Adventure), Night Run has $(1,1,0.42,0)$ and Red Line has $(1,1,0.42,0.65)$. Their affinity is **0.9151**. With strengths 1 and 0.75 the center becomes $(1.1431,1.1431,0.4801,0.3024)$. Kite Day shares no axis and keeps its own Family interest.

**Boundary case.** Against Action alone, four unit genres including Action plus an explicitly praised fifth genre give $1/\sqrt{4+1.5^2}=0.4$. They stay separate. Without that praise the fifth weight is 1, so $1/\sqrt{5}=0.4472$ joins. Early assignments can influence later ones.

[Rating scale, notes and feature weights](#feature-weights)

### Which films get considered

[Live requests](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/discovery.js#L25-L57) start here with Action movies, Family movies, then both genres as series, before trying more genres, pages or years. Identical requests collapse. The optional [public index](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/index-core.js#L222-L258) keeps separate shortlists per interest and format, using up to four genres and five years per interest.

High Bridge shares two of the action group's three genres. Its genre overlap is $2\times2/(2+3)=0.8$. Matching the year exactly and shrinking its public average toward 6.5 gives a quality term of $1400(8-6.5)/(1400+1400)=0.75$. Its retrieval score is $3(0.8)+0.52(0.75)+0.32+0.024\ln(1401)\approx3.2839$. All four unseen movies qualify. Retrieval can miss good matches. Only titles in the [combined pool](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/app.js#L116-L123) reach the personal ranker.

### Why High Bridge wins

[Ranking](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/engine.js#L491-L551) skips seen, rated and hidden titles. Each shared genre earns $0.85^2(1+0.75)/(2+1.6)=0.3512$ for High Bridge. Both favorites support both genres. The second match earns an extra 65%, giving 0.9307 before normalization. Divide by $0.7+0.1\sqrt{2(0.85)^2}=0.8202$ (rounded) and add 0.025 for the public average of 8 to get **1.1597**. Night Run supplies the [explanation](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/engine.js#L441-L487) because its stronger rating supports both matches.

Rescue Crew gets 0.2985 from Action and 0.2362 from Family after accounting for its half-matched genre list. Only **0.2985** counts. Two unrelated interests cannot combine to outscore a stronger single match.

[Full scoring equations](#scoring-equations)

### Change one rating

Keep the candidates fixed and change Red Line from 9 to 1. Its Action and Thriller evidence now counts against both action picks. Each genre contributes $0.85^2/3.6$ in favor and the same amount against. The extra reward for matching both survives. High Bridge retains a 0.025 public-score advantage over Last Ford. Paper Boat now leads, and Kite Day replaces Night Run as the reference for Rescue Crew.

| Film | Score with 9 | Rank | Score with 1 | Rank |
| --- | ---: | ---: | ---: | ---: |
| High Bridge | 1.1597 | 1 | 0.1840 | 2 |
| Last Ford | 1.1347 | 2 | 0.1590 | 3 |
| Rescue Crew | 0.3640 | 3 | 0.0433 | 4 |
| Paper Boat | 0.3540 | 4 | 0.3540 | 1 |

[Discover](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/app.js#L373-L383) filters the ranking, then [mixes interests](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/engine.js#L553-L602) for a personal shelf. With the original ratings, High Bridge goes first. For a represented interest with $k$ picks so far, the next priority starts at $(0.46+0.54R/R_{\rm top})/(1+k)$. Last Ford repeats the interest (×0.8) and genre set (×0.78), dropping to **0.3084** against Paper Boat's **0.6248**. The resulting order is High Bridge, Paper Boat, Last Ford, Rescue Crew. Repeated franchises, shared cast and a third consecutive title of the same format also cost priority. The featured carousel needs artwork and a description, so it can differ from this order.

## Universe

A line can point back to the film that explains a recommendation, or join titles with shared metadata. Stars can also sit near each other simply because of the layout. The [sidebar](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/app.js#L715-L720) separately computes [related titles](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/engine.js#L604-L629), so its list can differ from the lines.

### Two ways to group the same films

- **Your universe** uses [personal groups](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/discovery.js#L97-L115) for favorites and the winning interest for recommendations, falling back to a preferred genre, first genre or format. Here Kite Day and Paper Boat form Family. The other five form Action & Thriller.
- **Full catalog** gives [section labels precedence](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/app.js#L654-L676). The first matching genre in the [index's fixed order](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/index-core.js#L4-L41) wins. Family precedes Action, moving Rescue Crew to Family (three films) and leaving four in Action. The other genres still count for matching.

After format filtering, the [catalog hierarchy](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/index-core.js#L164-L220) splits large sections by primary genre, decade, year, then consecutive ranges of up to 1,200. Unknown years have their own bucket. A section of 1,200 titles or fewer shows every member. At year or range leaves the visual groups use secondary genre or format. Larger sections show up to 36 representatives per child by $\ln(1+\text{votes})+25\,\mathbf{1}_{\text{known}}+q/10$. Counts include titles outside that sample.

### Which lines survive

In the opening diagram, filled circles are rated. Solid lines connect Paper Boat to Kite Day and the other three picks to Night Run. Dashed lines complete the six pairs among Night Run, Red Line, High Bridge and Last Ford, and connect Rescue Crew to High Bridge, Kite Day and Paper Boat. These styles explain the ten stored edges. The canvas can hide some of them.

[`connect`](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/graph.js#L32-L91) uses its own weights. A genre weighs 0.9 (Drama 0.55, broad 0.3), a raw tag 1.15, a director 1.55 and each listed actor 0.85. Night Run and Red Line share two genres, Heist, J. Lane and R. Fox. Adventure increases only Red Line's length. Their normalized overlap is

```math
D=2(0.9)^2+1.15^2+1.55^2+0.85^2=6.0675
```

```math
\frac{D}{\sqrt{D}\sqrt{D+0.9^2}}=0.9393\ \text{(rounded)}
```

The edge score approximates cosine overlap between **two titles**. It uses no signed opinions. Ratings can still change grouping, search order and recommendation sources.

1. For each feature, inspect up to six neighbors on each side in graph order, adding only products found within those windows. The denominator uses full vector lengths (1 if empty).
2. A recommendation's distinct source in the view gets a candidate edge score of 1, even without shared metadata. Sort by score and consider two local neighbors and one other-group neighbor scoring at least 0.2.
3. Deduplicate unordered pairs **after** counting slots. The first stored score stands. Incoming links can raise a star's degree above three.

**An omitted line.** Rescue Crew uses its two local slots on Night Run (source) and High Bridge (0.5). Last Ford also scores 0.5 but comes later. Last Ford itself chooses High Bridge and Night Run. Neither end adds the pair.

### Where a star lands

![High Bridge at rank zero is the center. Night Run lies 0.2443 units away, 137.5 degrees clockwise from the positive x axis.](placement.svg)

[`buildGraph`](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/graph.js#L93-L144) orders the home group first, then larger groups. One group sits at the origin, two or three sit around it, and larger sets use concentric rings. Within each group the home title leads, followed by decreasing weight. **Positions are set before edges exist.**

With High Bridge as home, its five-film group has center $(0.56,0,0)$ and radius 0.47. Rank zero sits at the center. Rank one, Night Run, turns through the golden angle $\pi(3-\sqrt{5})\approx137.5^\circ$. Its radial distance is $0.47\sqrt{1.4/5}(0.86+0.16\times0.7640)\approx0.2443$. Moving left 0.1801 and down 0.1650, with a separate depth offset, puts it at $(0.3799,0.1650,0.3591)$.

[Position, projection and star size equations](#projection-equations)

[Drawing](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/graph.js#L222-L242) thins dense views, especially cross-group lines, and highlights up to 12 edges of the active star. [Label placement](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/graph.js#L333-L404) tries the selected poster first, then group labels and other posters, rejecting collisions and clipped labels. Zoom reveals more detail. Below 0.73 it skips other posters. An unlabeled point can still be selected.

## Reproduce the example

The equations describe [Watch Orbit 1.2.2 at f4bc6ad](https://github.com/Nekromant-cpu/Watch-Orbit/tree/f4bc6addb3a5755b82060b3ea074828ca0bd93b8). Use the checkout containing [the synthetic fixture](../tests/methods.test.mjs) with Node.js 22.16 or later. No account or catalog download is needed. Calculations use full precision and report scores and positions to four decimals.

```sh
node --test tests/methods.test.mjs tests/engine.test.mjs tests/graph.test.mjs tests/index.test.mjs
```

The [original ranking tests](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/tests/engine.test.mjs#L99-L180) and [graph tests](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/tests/graph.test.mjs#L33-L90) check broader behavior. These examples verify mechanics. They cannot establish how well recommendations work for real audiences.

**Design influences.** [Li et al., MIND](https://arxiv.org/abs/1904.08030) motivate representing several interests during retrieval. [Cen et al., ComiRec](https://arxiv.org/abs/2005.09347) motivate balancing relevance and variety when combining candidates. Watch Orbit trains neither neural model. Its greedy grouping, evidence weights and penalties are local rules. [Vogel's sunflower model](https://www.sciencedirect.com/science/article/pii/0025556479900804) gives a geometric comparison for the golden-angle spiral. The rings, depth and camera come from Watch Orbit.

## Feature weights

For 7–10 stars, $s=(r-6)/4$. For 1–5, $s=(r-6)/5$. Six or no rating gives zero. A [recognized note](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/engine.js#L115-L192) replaces the corresponding inferred evidence $s w$ with +1 or −1. “I liked the music but hated the acting” adds Soundtrack and criticizes each included actor. Direction works similarly for directors. The bilingual rules can miss sarcasm. Praise on a low rating can help through a separate bucket without creating a favorite.

| Feature | [Scoring weight](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/engine.js#L194-L220) $w$ | Grouping axis with genres present |
| --- | --- | --- |
| Genre | 0.85, Drama 0.6, broad 0.36 | 1, Drama 0.55, Adventure 0.65, Comedy 0.75, Animation 1.1, Family 1.15, broad 0.4 |
| Tag | 1.15 | 0.42 for a separate topic |
| Director, first six cast | 1.55, 0.85 respectively | Only explicit praise |
| Description motif without tags | 0.6 | Only explicit praise |
| Movie of at least 150 minutes | 0.55 | Excluded |

Scoring keeps the largest weight per normalized key. Derived topics add Humor or Time at 0.55 and Time travel or Parallel worlds at 0.7. Missing features contribute nothing. Grouping uses only positive evidence, multiplying praised genres by 1.5 and assigning other explicit axes 1.1. Without genres it uses scoring weights for inferred axes. Rows without positive rating strength or usable axes cannot start a group.

## Scoring equations

For each feature, [the profile](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/engine.js#L372-L426) counts all inferred observations $N$, positive inferred observations $P$ and all explicit opinions $E$. In group $g$, let $n$ and $S$ be the count and sum of positive inferred values, and $e$ the count of explicit positives. Coverage $h=\sqrt{(n+e)/|g|}$ is 1 for the ungrouped bucket. Multiply the local evidence by the candidate's weight $w$.

```math
m_g=w\left[\frac{P+1.6}{N+1.6}\frac{S}{n+1.6}(0.24+0.76h)+\frac{1.8e}{E+1}\right]
```

For each group, sum the feature matches into $T_g$ and take their maximum $M_g$. Let $b_g$ be the fraction of candidate genres present in the group, or 1 if either genre list is empty. The best group supplies the signal (zero without matches). A familiar franchise multiplies it by $f=0.89$, otherwise $f=1$.

```math
A=f\max_g\left[(T_g+0.65(T_g-M_g))(0.7+0.3b_g)\right]
```

For each feature, $D$ is the absolute sum of negative inferred values and $d$ counts explicit negatives across **all** groups. Subtract the weighted penalties and divide by a term using the candidate vector length. Only positive $A-B$ can supply a reference title.

```math
B=\sum_k w_k\left(\frac{D_k}{N_k+1.6}+\frac{1.8d_k}{E_k+1}\right)
```

```math
R=\frac{A-B}{0.7+0.1\lVert w\rVert_2}+0.025\,\mathrm{clamp}(q-7,-2,1.6)
```

The public average $q$ defaults to 7 for missing or zero scores. With no feature evidence the whole score simplifies to $0.05(q-7)$, so High Bridge scores 0.05 and the other films tie at zero. Scores compare the current pool and can exceed 1. They express no probability.

## Projection equations

For group index $i$, radius $G$, member count $m$, positive rank $k$ and global point index $j$ (all indices start at zero), $u$ is the [deterministic noise function](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/graph.js#L27-L30).

```math
\theta=k\pi(3-\sqrt{5})+2.37i,\quad
r=G\sqrt{(k+0.4)/m}\,(0.86+0.16u(j))
```

```math
(\Delta x,\Delta y,\Delta z)=(r\cos\theta,r\sin\theta,1.6G(u(j+193)-0.5))
```

[Graph nodes](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/discovery.js#L97-L115) use personal rating divided by 10 when available. Otherwise the weight is the match divided by 100, clamped to the unit interval. With entries and a ranked candidate, match is the rounded percentage of the best raw score (denominator at least 0.01, result limited to 0–100). Otherwise match is the rounded public average times eight. Full catalog reranks the displayed sample with the rated titles.

[Projection](https://github.com/Nekromant-cpu/Watch-Orbit/blob/f4bc6addb3a5755b82060b3ea074828ca0bd93b8/src/graph.js#L146-L177) rotates by yaw and pitch. For rotated coordinates $(u,v,d)$ the perspective factor is $L=4/(4-d)$. From the panned screen center, the pixel offsets are $Lz(0.45Wu,0.43Hv)$ for zoom $z$, width $W$ and height $H$. For $n$ points of individual weight $w$, the dot radius in pixels is

```math
\mathrm{clamp}\left((1.45+3.35w^2)L\sqrt{z}\,
\mathrm{clamp}\left(\frac{\sqrt{WH/n}}{33},0.43,1.2\right),0.85,13\right)
```

At 800 × 600, zoom 1, no rotation or pan, Night Run projects to (550.2431, 346.7723). Its radius is 6.3282 pixels versus 5.7600 for High Bridge. Both have weight 1. Depth alone accounts for the difference.
