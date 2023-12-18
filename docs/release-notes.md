## Linebound 0.1.0 preview

- Play rectangular alignment with at-least and exact wins, blockers, and three digital opening modes.
- Analyze classic and small positions with exact minimax. Inspect independently verified immediate wins, forks and forcing chains, or run a bounded proof-number search from the CLI.
- Play the built-in 256 × 256 target-30 challenge and step through the replay. The browser also supports keyboard placement, touch, an overview, local recovery and JSON import/export.
- Run the application with Node.js 22 or newer. Unpack the runnable archive, enter the `linebound` directory, run `make serve`, and open the printed address.

### Preview 2 changes

- Find remote immediate threats from indexed endpoints. Evaluate reachable line ends and tactical replies at the search horizon.
- Independently certify draws when both players lack a viable winning segment.
- Copy a self-contained proof from **Inspect proof**, then run `make verify-proof POSITION=proof.json` to check it.

The Linux acceptance bundle contains 5,478 classic states checked against a bitboard solver, 1,200 tactical positions, 4,000 games in 2,000 matched pairs, twelve verified forcing chains, four browser captures, and the max-board stress profile. Extract the bundle to a separate directory and pass its path to `make verify EVIDENCE=/path/to/evidence`. `SOURCE_COMMIT` binds the runnable archive and evidence to the release source. `SHA256SUMS` identifies the hosted bytes.

This is a preview. Large-position exact proofs are bounded to the documented witness families and small residual games. The arena has a fixed 12-ply cap and unresolved games remain unresolved. Stable-release acceptance is open.
