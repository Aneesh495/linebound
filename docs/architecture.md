# Architecture

![The Linebound architecture](diagrams/01-system.svg)

## Engine costs

Let S be the placed stones, F the frontier size, B the blockers, A the board area, and C allocated tiles. State is proportional to S+B+F+1,024C. The length indexes store at most two entries per run per player and orientation. Each placement joins the adjacent endpoints, restores at most four keys per axis on undo, and updates eight neighboring counters. Terminal detection adds four maximal spans in expected constant time. The independent scanner can walk entire lines and allocates A bytes for cells.

Each tile allocates 1,024 bytes of cell data and one record when first occupied. On a dense 1,000 × 1,000 board the 1,024 possible tiles cover the entire grid. A sparse but dispersed workload can also touch all 1,024 tiles, as the 16,000-stone stress case shows. Maps and undo records dominate memory well before the tile array does. Browser and acceptance process memory measurements are whole-process observations. Allocation overhead varies by Node and browser version.

For k greater than one, a terminal placement joins two maximal friendly runs. At least one contains floor(k/2) or more stones. The engine tracks those endpoints on play and undo, probes their neighboring squares, and checks exact length and move legality. This covers remote holes even when the ordinary frontier is far larger than the scan budget. If a probe stops early, an observed win stays valid and an absence claim stays unresolved. The independent verifier still scans from the placement.

A k-segment is viable for a side if it only contains that side's stones and empty cells. Opponent placements and blocks can only remove viable segments. If both players lack such a segment, neither can win. The engine uses border-to-border line walks with a search budget. The verifier recomputes viability by row-major directional counts, and play can continue to a full-board draw under the normal rules.

## Bounded search

Exact minimax skips later siblings after finding value +1 because a win is maximal. Its transposition table uses an incremental 64-bit XOR key and checks a sorted exact identity before reuse. A secondary exact canonical form shares values across symmetries that preserve the board, blockers, and the two opening masks. Exact minimax accepts at most 16 empty cells and has separate node and time bounds. The complete classic comparison checks optimal move values from the independent bitboard state table.

Proof-number search expands the smallest proof count at attacker nodes and the smallest disproof count at defender nodes. It expands complete legal move lists on a residual board of at most 14 empty cells. An OR proof stores one continuation. An AND proof stores all replies. The verifier recreates the reply list from the flat board and rejects any missing reply or nonwinning leaf. This search is exposed through the CLI. Its limit keeps witness size and verifier work bounded.

The large-game fast path tries immediate wins, then candidate forks and bounded forcing chains. Each fork requires two distinct winning continuations, a complete scan for immediate counterwins, and legal continuations under the opening rules. One defense can occupy at most one of the target cells. Its O stone cannot alter contiguous X length at a surviving hole, and the same relation holds with colors reversed. Independent tactical acceptance explicitly replays the selected continuation after every legal opponent reply.

A forcing chain creates one winning hole and rules out immediate counterwins. Replies elsewhere concede a terminal placement at the hole. The certificate includes a child proof after the defender occupies that hole. Chain exploration caps depth and candidate branches. The verifier independently enumerates remote replies for every step, with a million-cell target-30 example in the acceptance bundle. Candidate ordering inspects recent stone neighborhoods first, then older frontier entries without duplication. Immediate threat probes use the separate endpoint index.

The iterative heuristic phase explores a capped candidate list. Span scores prioritize contiguous friendly and opponent runs. The cached window graph records each candidate's best compatible target-length window per axis and its holes. Prefix counters exclude opponent stones and blockers. Exact-mode endpoint checks exclude a window adjacent to an existing stone of its color. Graph capacity limits projections, and an aligned change invalidates only windows it can affect. The current search uses projections for root ordering and a bounded count of open, reachable runs in descendants. Near-horizon wins and forks take priority over that heuristic score. A known immediate threat is blocked when a winning counterplay has not already been found. Move advice remains unresolved after this defensive check.

Alpha-beta keeps pruning local to the chosen candidate tree. Node caps, timed deadlines, and root-state rollback limit search work. Browser Cancel terminates the worker even during a long synchronous expansion. A time budget and node budget are separate, and bounded recommendations do not establish that the returned position is drawn or won.

## View and records

The visible canvas paints a clipped cell rectangle independent of total board area. The overview draws occupied squares and the viewport footprint. Replay holds a live engine plus a complete move list. A seek reverses or replays placements, a subsequent placement truncates the future, and one serialized storage value binds the rules, move list and cursor. Import first validates a candidate so a failed import preserves the open board.

## References

Strategy stealing gives conditional existence results for ordinary alignment where an extra friendly stone cannot hurt and both player roles obey the same rules. It does not choose a move. Exact overrun, obstacles and restricted openings require separate reasoning. [CMU lecture notes](https://www.andrew.cmu.edu/course/21-228/lec3.pdf).

The separation between threat-space exploration and proof-number counting follows known game-search ideas. The engine and verifier here are original and use Linebound's own profiles and rules. [Allis, van den Herik and Huntjens, Go-Moku and Threat-Space Search](https://renju.se/rif/proof/Go-Moku.pdf).

## Diagrams

| Diagram | Editable source |
| --- | --- |
| [Integrated system](diagrams/01-system.svg) | [DOT](diagrams/01-system.dot) |
| [Sparse board layout](diagrams/02-chunks.svg) | [DOT](diagrams/02-chunks.dot) |
| [Interval update and rollback](diagrams/03-intervals.svg) | [DOT](diagrams/03-intervals.dot) |
| [Opening restrictions](diagrams/04-opening.svg) | [DOT](diagrams/04-opening.dot) |
| [Exact search and memoization](diagrams/05-exact.svg) | [DOT](diagrams/05-exact.dot) |
| [Proof-number expansion](diagrams/06-tree.svg) | [DOT](diagrams/06-tree.dot) |
| [Fork defense coverage](diagrams/07-fork.svg) | [DOT](diagrams/07-fork.dot) |
| [Window projection](diagrams/08-windows.svg) | [DOT](diagrams/08-windows.dot) |
| [Browser lifecycle](diagrams/09-browser.svg) | [DOT](diagrams/09-browser.dot) |
| [Import and recovery](diagrams/10-recovery.svg) | [DOT](diagrams/10-recovery.dot) |
| [Paired evaluation](diagrams/11-arena.svg) | [DOT](diagrams/11-arena.dot) |
| [Release provenance](diagrams/12-release.svg) | [DOT](diagrams/12-release.dot) |
