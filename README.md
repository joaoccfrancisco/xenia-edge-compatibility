# Xenia Edge compatibility for Windows

Community compatibility reports for [Xenia Edge](https://github.com/has207/xenia-edge)
on Windows, one issue per game.

**Browse the list:** https://joaoccfrancisco.github.io/xenia-edge-compatibility/
**Report a game:** [open the report form](https://github.com/joaoccfrancisco/xenia-edge-compatibility/issues/new?template=compatibility_report.yml)

Edge has moved far from Canary (XBLIG/XNA, original Xbox titles through xefu,
Live, its own GPU and kernel work), so a game's Canary state often doesn't
describe Edge. This list tracks Edge on its own. For per-game config fixes, the
[Canary list](https://github.com/xenia-canary/game-compatibility/issues) is still
worth checking.

Not affiliated with the Xenia or Xenia Edge projects.

## How reporting works

1. Fill in the form. Every field is checked automatically. If something is
   wrong, a comment says what, and the check runs again when you edit the issue.
2. The issue is renamed `TITLEID — Name` and labelled with its status,
   performance, type and GPU backend.
3. If the game already has an issue, your report is added there as a comment
   and your issue is closed. Use the form for every report, including updates.
4. A game's status is the one from its **latest** report.

## Status

| Ring | Status | Meaning |
| --- | --- | --- |
| 4 green | Playable | Can be finished, minor issues at most |
| 3 green | In-Game | Reaches gameplay with significant issues |
| 2 green | Intro | Crashes before or during gameplay |
| 1 green | Loads | Menus, but no gameplay |
| all red | Doesn't boot | Doesn't start or crashes at once |

## Data

On every change, a workflow rebuilds two files from the open issues and
redeploys the site:

- [`data/compatibility.json`](data/compatibility.json): everything the site shows,
  including each game's report history.
- [`data/compatibility_data.json`](data/compatibility_data.json): the same format
  as `xenia-canary/game-compatibility`'s file (`id`, `title`, `state`, `url`, …),
  also published as the `compatibility_data.json` asset of the
  `game-compatibility` release. Xenia Edge can read it with the code it already
  uses for the Canary list.

## Maintaining

- **First setup:** in *Settings → Pages*, set *Source* to **GitHub Actions**. Then
  run **Set up labels** and **Compatibility data** once from the *Actions* tab.
- **Fix a report:** edit the issue body; the data is rebuilt.
- **Remove a report:** close the issue (or delete the bot's report comment).
- **Tests:** `node --test scripts/*.test.mjs` (Node 20+, no dependencies).

The site is plain HTML, CSS and JavaScript in [`site/`](site/), with no build step.

## License

BSD 3-Clause, see [LICENSE](LICENSE). Reports and screenshots belong to the people who posted them.
