# Reproduction and recovery

## 1. Verify the long gap

Run `make demo`. The input, certificate, terminal replay and adjacent unresolved state are in `build/demo.json`. Run `make verify-proof POSITION=build/demo.json` to rescan the witness. The flow runs through [challenge.mjs](../src/challenge.mjs), [tactical-gate.mjs](../scripts/tactical-gate.mjs), and [oracle.mjs](../src/oracle.mjs). Run `make serve` and load the same challenge in Chrome.

## 2. Compare both sides of classic play

Run `make exact`. The bitmask solver opens every legal continuation, stops at terminal positions, and compares the exact value and recommended move at each distinct state. Check [exact-gate.mjs](../scripts/exact-gate.mjs) and [exact.mjs](../src/exact.mjs). Run `make tree-proof` for a five-ply tree whose reply list is checked independently.

## 3. Recover from a malformed import or interrupted analysis

Open **Import / export**, save the JSON, and try a copy with a duplicate move ID. The prompt reports the illegal ply. Close it to resume the previous board. For an active analysis, press **Cancel** and select **Analyze** to start a new worker. If the local browser storage is corrupt, the next load reports recovery and opens the classic board. Paste the saved JSON to resume. See [app.mjs](../web/app.mjs), [worker.mjs](../web/worker.mjs), and [board.mjs](../src/board.mjs).

## 4. Verify a release archive outside its checkout

Check `SHA256SUMS` against all downloaded assets using `sha256sum -c SHA256SUMS` or `shasum -a 256 -c SHA256SUMS`. Extract the runnable and evidence archives into separate directories. In the runnable folder, run `make test demo verify-proof` and `make verify EVIDENCE=/absolute/path/to/evidence`. The packaged [evidence checker](../scripts/evidence.mjs) compares `SOURCE_COMMIT` and the workload metadata with the supplied records. Run `make negative EVIDENCE=/absolute/path/to/evidence` to repeat the checked semantic failures.

## 5. Resume a failed acceptance job

Read `failure.json` from the versioned staging directory, or download the failed workflow's partial-evidence artifact when available. Correct the cause and use a fresh `EVIDENCE` path. Choose a Chrome executable with `LINEBOUND_CHROME` if discovery fails. Browser runs keep a temporary profile outside the evidence directory and clean it when the process exits. Evidence verification accepts a complete directory and returns a nonzero exit code for missing files, changed inputs or failed semantics.
