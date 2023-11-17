# Architecture decisions

## ADR 01. Use a shared JavaScript engine

The Node CLI, verifier harness, and browser worker load ES modules directly. This avoids a second runtime implementation and offline package downloads. The independent verifier still implements its own storage and terminal calculation within the language.

## ADR 02. Allocate square tiles on demand

A 32 × 32 tile gives locality for neighboring moves and avoids allocating the full field at initialization. A stone map supports sparse iteration and keys for transpositions. Both indexes must be updated on placement and undo.

## ADR 03. Index the ends of maximal runs

A prospective adjacent cell meets a maximal run at its endpoint. Store only that endpoint and length. Joining two runs touches a bounded set of keys, and the undo record preserves their prior values so internal search can revert without rescanning.

## ADR 04. Retain simple full-board draws

The rules permit filling the board even when it contains no possible winning segment. This provides predictable replay semantics across exact and blocked variants. Search can return unknown on a board with an unreachable target before it fills.

## ADR 05. Derive role and opening legality from ply

Move histories carry cell IDs, and the side follows from parity. This prevents mismatched role labels on import. Stable center selection resolves even-board ambiguity, and both sides' first-move masks are compared before sharing canonical values.

## ADR 06. Use two transposition identities

A sparse 64-bit key selects a raw transposition record, and the exact sorted identity validates it. A canonical identity is stored separately for checked symmetries on bounded boards. Memo entries hold values because root move coordinates belong to the original orientation.

## ADR 07. Encode immediate and fork witnesses

Small portable certificates make proof inspection and replay practical at the million-cell stress size. The fork grammar accepts two terminal continuations only when a complete threat scan excludes a defender counterwin. A forcing chain covers the replies around one hole and links to a child certificate after the block. The number of composed steps is bounded.

## ADR 08. Expand full replies in residual proof-number search

Use min/sum proof and disproof updates and a finite empty-cell cap. At each defender node the certificate stores every legal reply. This can consume more memory than a coordinate-local candidate expansion and gives a verifier a direct completeness check.

## ADR 09. Keep the heuristic window graph capped

A projection records geometry, obstacles and holes for each active candidate. Cap cached candidates and invalidate aligned changes within the longest exposed endpoint. Iterative search can continue with span ordering when projections are expensive.

## ADR 10. Isolate browser analysis in a worker

The canvas main thread handles responsive placement and view work. A worker runs the shared engine and the flat-board verifier. Cancel terminates the worker, and each posted result is associated with the worker instance that produced it.

## ADR 11. Validate before replacing local state

A temporary board replays a candidate import before session state changes. The current move list and cursor are stored as one versioned value. An invalid saved value opens a clean board and reports recovery. Export supplies the portable copy.

## ADR 12. Freeze experiments and publish through a source-bound draft

Deterministic workloads record seeds, budgets, environment and denominators in the acceptance bundle. Verification checks hashed files and game semantics separately. The hosted job packages archives from a clean checkout and stages assets in a prerelease draft for inspection.
