# Build status

The preview runs locally from Node.js 22 or newer. The release asset `linebound-evidence.tar.gz` is the canonical measured record for the named source. Inspect `meta.json` for the exact workload identity and `score.json` for all game results. The GitHub workflow records the generation, verification and package smoke tests.

| Requirement | Outcome | Implementation and evidence |
| --- | --- | --- |
| Rectangular, exact, blocked, opening and edge rules | Passed | [Board](../src/board.mjs), [oracle](../src/oracle.mjs), `exact.json`, `tactical.jsonl` |
| Classic root and both optimal policies | Passed | [Bitboard comparison](../scripts/exact-gate.mjs), `exact.json` |
| 1,000 × 1,000 sparse engine and 1,000-long line | Passed | [Stress](../scripts/stress.mjs), `stress.json` |
| Large tactical suite and whole-board defense coverage | Passed | [Tactical campaign](../scripts/tactical-gate.mjs), `tactical.jsonl` |
| Paired arena workload and failure semantics | Passed | [Arena](../scripts/arena.mjs), `arena.jsonl`, `score.json`, `controls.json` |
| Remote endpoint probes and early draw certificates | Passed | [Stress](../scripts/stress.mjs), [draw proof](../src/draw.mjs), `stress.json`, `draws.json` |
| Browser proof export and replay | Passed | [Chrome harness](../scripts/browser.mjs), `browser/browser.json` |
| Max-size sparse browser, touch and cancellation | Passed | [Chrome harness](../scripts/browser.mjs), browser records and captures |
| Integrated exact target-30 game and adjacent unresolved replay | Passed | [Demo](../scripts/tactical-gate.mjs), `demo.json` |
| Semantic verifier mutation controls | Passed | [Mutation runner](../scripts/negative.mjs), `negative-controls.json` |
| General deep large-board witness coverage | Unverified | Forced-win certificates cover immediate placements, forks, short composed threat chains, and bounded residual proof trees. General deep composition on large residual boards is open. |
| Empirical superiority over both baselines | Unverified | Interpret the arena counts alongside the cap and baseline. |
| Stable release scope | Unverified | This version is a prerelease and the full requested implementation scope remains open. |
