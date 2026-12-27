# Finite path-placement study

This standalone, deterministic two-player impartial mathematical game uses
normal play (the player without a legal move loses). It is not a change to
Linebound's alignment rules or production engine.

A dot is an available cell and a hash is blocked. A move removes its chosen
cell and immediate neighbors. Rows are disjoint. Each uninterrupted available
run is independent of the others. For a run of length n, the Grundy value is
the smallest nonnegative integer absent among the xor values of the two
remaining runs for every possible move. The xor of component values is the
position value. A winning move is exactly a move to value zero.

The producer computes the finite table and all winning moves. The detached
verifier checks every table entry against its options, rebuilds contiguous
components, scans each literal child position, and compares the entire claim
with the source rows. Its budget counts table option evaluations plus cell
scans across all legal child positions. A short budget gives an explicit
unknown, never verification. Bound: at most 256 cells per row and 4096 total.

Node 22, no dependencies or network:

```sh
printf '["...#..",".#."]\n' > /tmp/path-rows.json
node studies/path-placement/cli.mjs make < /tmp/path-rows.json > /tmp/path-proof.json
node studies/path-placement/cli.mjs verify /tmp/path-proof.json 1000 < /tmp/path-rows.json
node --test test/path-placement-study.test.mjs test/path-placement-certificate.test.mjs
```

The standard native suite includes 8191 literal-mask controls through length
12, 256 disjoint paired masks, detached replay of 511 masks, tampered claims,
and a length-256 mixed-row boundary case. Finite tests are not a proof of all
possible implementations or a claim about real-world decision-making.

## Deterministic isolated source package

```sh
node studies/path-placement/package.mjs /tmp/path-source.tar
mkdir -p /tmp/path-source
tar -xf /tmp/path-source.tar -C /tmp/path-source
cd /tmp/path-source
node --test test/path-placement-study.test.mjs test/path-placement-certificate.test.mjs test/path-placement-cli.test.mjs
```

The source-only USTAR archive carries exactly eleven named files with fixed
metadata and byte order. The regression suite checks two independent builds,
a relocated rebuild, exact contents, and actual native CLI replay. No data,
dependencies, generated binaries or production alignment engine are included.

At the 4096-cell boundary, the 4095 legal-child witness has nim value 10, exactly 32 winning moves, and a replay budget of 16,806,016 logical checks. The native suite also checks 171 finite period-34 pairs starting at index 52 without extrapolating beyond the computed table.
