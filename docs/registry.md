# Source, data and dependencies

| Item | Origin and version | Use and limits |
| --- | --- | --- |
| Board, rules, search, oracle, browser and test harness | Original Linebound source, MIT, exact SHA in the release | Runtime and evidence generation |
| Tactical, stress and paired match profiles | Original deterministic generators in [profiles.mjs](../scripts/profiles.mjs), plan schema 3 | No external game data or trained model. Raw reports cite the version and seeds. |
| Built-in challenge | Original fixture in [challenge.mjs](../src/challenge.mjs), position schema 1 | Exact target-30 witness and neighboring replay |
| Browser captures | Actual Chrome run, version in browser.json | Acceptance screenshots tied to the challenge or stress input |
| UI artwork and type | CSS geometric mark and native system fonts | No external image, font or audio downloads |
| Node.js | 22 or newer, MIT and bundled component licenses | JS runtime, standard library, test runner and WebSocket support |
| Google Chrome or Chromium | Browser version recorded per run, Google Chrome terms or Chromium BSD and bundled terms | Browser acceptance and local GUI. Browser executables are not redistributed. |
| GNU or BSD Make and tar | Host executables, GNU GPL or BSD family licenses as distributed | Command aliases and archive formation |
| Graphviz | Host executable, Eclipse Public License | Optional DOT to SVG rendering |
| Checkout and Setup Node actions | GitHub-maintained v4 action lines, MIT | Hosted checkout and Node installation |
| Strategy stealing and threat search papers | References linked in the [architecture](architecture.md) | Method references. No paper, game source or external assets are bundled. |
