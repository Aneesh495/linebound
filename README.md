# Linebound

Play and analyze generalized m,n,k alignment. Set any rectangular board up to 1,000 × 1,000 and choose a target from 1 to 1,000. The engine supports exact-length wins, optional blocked cells, and digital opening choices. Exact results, verified tactical witnesses and unresolved search each have their own result status.

[Download the preview](https://github.com/Aneesh495/linebound/releases/tag/v0.1.0-preview.2)

## Play

Install Node.js 22 or newer and run `make serve` from the checkout or runnable archive. Open the local URL printed in the terminal. The application uses bundled JavaScript and has no package install or network dependency.

- Start a board in **Setup**, or select **Load target-30 challenge**.
- Click, tap or use the arrows and Enter to place a stone. Drag to pan, use the wheel or pinch to zoom, and click the overview to jump.
- Select **Analyze** for a witness or recommendation. Select **Inspect proof** to copy the verified position and certificate as a single JSON file. **Bot move** applies the result. **Watch bots** lets both sides play.
- Step the replay or move its slider. A placement from an earlier ply starts a new branch there. Export any selected position as JSON.
- Press **Cancel** to terminate the active worker. The current board and move list stay available.
- Setup and the replay cursor save in browser storage for the local server origin.

The challenge’s exact target-30 gap is at row 129, column 128. Analyze it, play the bot move and go back two plies to see a neighboring position with an unresolved search result.

## Commands

| Command | Result |
| --- | --- |
| `make bootstrap`, `make doctor`, `make build`, `make test` | Check runtime, parse source and run fast tests |
| `make exact`, `make prove`, `make tree-proof` | Exhaustive classic comparison, tactical suite, and complete bounded tree witness |
| `make analyze POSITION=/path/to/input.json` | Analyze a position and emit a proof packet when a certificate is available |
| `make verify-proof POSITION=/path/to/packet.json` | Recheck a packet exported by the browser or CLI |
| `make tree-proof POSITION=/path/to/input.json` | Search an individual position with at most 14 empty cells |
| `make verify-proof POSITION=position.json PROOF=certificate.json` | Independently verify an individual certificate |
| `make demo`, `make verify-proof` | Write the challenge and reproduce its verified witness |
| `make bench`, `make stress`, `make arena` | Engine stress and fixed-budget matches |
| `make browser` | Chrome keyboard, touch, zoom, review, cancellation and completion |
| `make acceptance`, `make verify`, `make negative` | Generate evidence, independently check it, and reject manipulated bundles |
| `make docs`, `make release` | Render diagrams with Graphviz and stage checked release archives |

Set `LINEBOUND_CHROME` if Chrome or Chromium has a nonstandard path. Set `LINEBOUND_PORT` to change the loopback port. Set `EVIDENCE` to select an output or existing evidence directory.

## Method and limits

The board keeps 32 × 32 chunks, a counted frontier and four reversible endpoint indexes. Small games use complete minimax with legal symmetries. On larger boards, candidate-ordered alpha-beta proposes moves, and a separate certificate path covers immediate wins, forks and short forcing chains and draws with no viable winning segment. A bounded proof-number search supplies individually checkable trees on small residual games. See [rules](docs/rules.md), [architecture](docs/architecture.md), [evidence](docs/evidence.md), [status](docs/status.md), and [recovery](docs/runbook.md).

### Exact action support

For a bounded position, the `move-support` command reports the minimax
win/draw/loss value of every legal move, plus all moves attaining the root
value. Unlike a single selected candidate, this distinguishes a unique
optimal action from multiple equally optimal actions. If the shared exact
node/time budget is exhausted, it returns unknown rather than publishing
a misleading partial list.

```sh
node scripts/linebound.mjs move-support position.json
```

### Root-action overlap

`node scripts/linebound.mjs branch-overlap POSITION.json 3` counts unique
positions reachable at each exact depth by each initial legal placement,
including shared positions, exclusive positions per root action, and maximum
root support. Area is capped at 16 and depth at five. Terminal positions
are not expanded; blocked cells and opening rules are honored. Shared
reachability does not imply equal minimax values or interchangeable moves.
