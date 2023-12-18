# Acceptance protocol

The workload is defined by [profiles.mjs](../scripts/profiles.mjs). Plan schema 4 preserves the preview.1 arena starts, seeds, baselines, ply cap and 20 evaluation-node budget. It records the new bounded tactical probes at the search horizon. This comparison measures the same known suite, including positions used to diagnose the earlier results. The engine is deterministic at the node budget. Wall clocks guard work and are recorded independently. The verifier checks legal play for every trace and reruns the policy for both colors every 97th pair. No strength comparison is inferred from timing noise or positions left open at the ply cap.

| Workload | Frozen scope | Raw evidence and independent check |
| --- | --- | --- |
| Exact | All 5,478 reachable unrotated classic states and six extra profiles | `exact.json`. Bitmask complete classic search and array-based solve for the additional profiles. |
| Stress | 96 seeded random games, up to 60 game-loop iterations, 16,000 sparse placements on 1,000 × 1,000, and target length 1,000 | `stress.json`. Independent maximal-run comparison, 1,258 full winning-move comparisons, and rollback checks. |
| Tactics | 200 cases each for long gaps, blocked threats, overlines, forks, remote counterwins and last-cell wins | `tactical.jsonl`. Input digests, expected classification, verified counts and explicit defender traversal. |
| Threat chains | Twelve five-ply witnesses at k 10/20/30, including 1,000 × 1,000 | `chains.json`. Whole-board defense traversal at each forcing step. |
| Draws | Impossible target on 999 × 999 and sealed segments on 256 × 256 | `draws.json`. Independent viability checks. |
| Bounded proof tree | Five-ply win, omitted-reply control, full classic non-win and budget exhaustion | `tree.json`. Legal move enumeration in the independent verifier. |
| Arena | 2,000 same-input pairs, swapped colors, 4,000 games, two baseline families, k 10/20/30 | `arena.jsonl`, `score.json`. Full legality and terminal replay. |
| Browser | Chrome desktop and emulated touch, actual 1,000 × 1,000 sparse board with 1,800 stones | `browser/browser.json` and unedited captures. Scripted keys/taps, proof export, reload, resize, cancellation and completion. |
| Fault paths | Four invalid imports, expired search, eight semantic mutations and two integrity failures | `controls.json`, `negative-controls.json`. Mutated bundles invoke the production verifier after rehashing where appropriate. |
| Demonstration | 256 × 256 target-30 exact challenge and adjacent replay | `demo.json`. Witness, terminal replay and unresolved bounded result. |

The arena samples 32 to 64 rows and 35 to 69 columns with alternate rule strata and a mix of empty, neutral clustered and tactical starts. A game runs for up to 12 total plies after its starting position. Linebound uses 20 evaluation nodes, depth two, width four, 144 scanned candidates, six root fork candidates, up to three fork candidates for a near-horizon tactical probe, and a 2.5-second failsafe. The greedy comparator uses one ranked move with a 144-cell scan. The classic comparator reads the complete one-cell frontier and directly scores runs for both colors. These are fixed method-specific budgets.

The browser p95 measures elapsed wall time across two animation-frame callbacks for each of 36 zooms. It is a bound for the tested sparse interaction and host. The engine RSS and elapsed time report that machine's process, not isolated allocation sizes. A dense browser board is outside the measured responsiveness gate.

The release index records Node, Chrome, OS, CPU, elapsed time, measured RSS, source SHA, run ID and an attempted/completed denominator. SHA-256 checks detect byte changes. Independent replay checks semantics such as terminal truth, legal moves, coverage and rollups. To reproduce the actual browser interaction use `make browser`; offline evidence verification checks the capture format, recorded input and measured summaries.
