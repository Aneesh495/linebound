# Rules and data

The dimensions m and n are positive integers up to 1,000. The target k is a positive integer up to 1,000. X places first, O places second, and turns alternate until a win or an exhausted board. A blocker occupies an intersection for the entire game. Connections use horizontal, vertical, and the two diagonal axes. Coordinate checks apply before converting to a row-major cell ID.

An at-least win requires a maximal consecutive run of length at least k through the latest placement. An exact win requires a maximal run of length k through the placement. Filling a hole in a run of length k+1 counts as an overline in exact mode. If one axis overlines and another has an exact run, the exact axis wins. The engine stores each winning axis of the terminal move. A target of one wins on the first legal placement.

A fully occupied board without a winner is drawn. The engine keeps play legal when k exceeds every axis or blockers remove all possible winning lines. Every turn follows the placement rule until a terminal condition is met.

## Digital opening modes

| Mode | X's first action | O's first action | Later actions |
| --- | --- | --- | --- |
| Free placement | Any empty square | Any empty square | Any empty square |
| Center first | Lower-right choice among central squares | Any empty square | Any empty square |
| Distant reply | Same central square | An empty square with Chebyshev distance greater than 1 from center | Any empty square |

A forced center must be unblocked. Distant reply requires a legal response square at configuration time, even if k=1 ends the game first. These modes have no swap, forbidden cells based on patterns, staged orientations, or special win rules. They are original digital modes.

## Position JSON version 1

```json
{"version":1,"rules":{"rows":3,"cols":3,"k":3,"win":"at-least","opening":"free","blocked":[]},"moves":[4,0,8]}
```

Fields `win`, `opening` and `blocked` default to at-least, free and empty. Blockers and moves are zero-based row-major cell IDs. UI coordinates are one-based. Player labels are derived from ply parity. The complete move history validates opening rules and prevents imports that continue after a terminal move. Save version 1 wraps the position and a replay cursor in a single browser storage record. The browser caps imported text at 8.5 million characters and form-entered obstacle text at 10,000 characters.

## Evidence labels

- `exact` is a complete minimax outcome or a terminal state. The value is relative to the side to move. A single proposed move need not come with a portable certificate for an exact outcome.
- `proved` is backed by an independent certificate. Immediate, fork, chain and tree certificates prove a win. A no-segment certificate proves an eventual draw while ordinary legal moves remain available.
- `disproved` is the bounded tree search's completed refutation of a forced win for the root player. It does not identify draw versus loss.
- `unknown` includes a heuristic recommendation, an exhausted budget, or a game that reached the arena cap. Scores are ordering estimates and have no probability interpretation.
