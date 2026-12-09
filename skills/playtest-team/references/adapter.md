# Playtest team: personas and the adapter

The team plays a game's **simulation** (not its screen) the way different kinds of people do, many minutes per
run, on a few seeds, in seconds rather than hours. Each run returns a report: how far the player got,
when they finished, where they sat with no progress, how long they were idle, which warning stayed on screen and
for how long, whether the game broke, and whether saving and loading changed anything.

## The players

| id | English name | Turkish name | How they play | What they catch |
|---|---|---|---|---|
| `methodical` | Methodical | Nizami | Does everything in order, follows hints and warnings, never looks away | The game at its best: balance, idle time, fastest finish |
| `rusher` | Rusher | Aceleci | Levels the newest stall/stage and hires to open the next region; skips logistics and bonuses | Walls a quick tester hits; the cost of forgetting old regions |
| `distracted` | Distracted | Dalgın | Plays in bursts, looks away for long stretches, taps whatever catches the eye | Work that waits for the player, warnings that stay, lost customers |
| `skipper` | Skipper | Atlayan | Only what is in front of them; skips logistics, side tasks and surprises; upgrades only on an arrow | Whether a skippable task can lock the game |
| `miser` | Miser | Cimri | Hires only; upgrades only with three times the price in the pocket | Whether saving up is a way forward |
| `spender` | Spender | Savurgan | Spends every coin on whatever is affordable | Whether the game recovers from bad upgrades |
| `slow` | Slow | Yavaş | Correct, but one move every 4-6 seconds | Patience timers, burned items, whether a slow player can finish |
| `guided` | Guided | Uyarıcı | Does only what the game says: hint, warning card, arrows | Whether the guidance alone carries a player to the end |
| `commuter` | Commuter | Kısa oturumcu | 4-minute sessions; saved, closed and loaded between them | Save and load bugs |
| `exploiter` | Exploiter | Kurnaz | Knows every rule: pays only for what `isRequired` says is needed to move on, grabs every bonus, uses `exploit` tricks | Holes in the rules: a finding when he finishes more than 20% faster than Methodical, or never finishes |
| `chaos` | Chaos | Kaotik | Very fast random taps, including invalid calls (`chaos`) | Crashes, negative money or stock, broken state |

`runTeam(adapter, {lang: 'tr'})` uses the Turkish names and a Turkish table; the default is English.

## API

```js
import {runTeam, findings, play, PERSONAS} from './team.mjs';

const {reports, table} = runTeam(adapter, {minutes: 90, seeds: [7, 21, 99], lang: 'en'});
const {problems, broken} = findings(reports);   // problems: one English line each; broken: errors, broken state or reload differences
```

`findings(reports, {stuckMin: 25, longWarning: 180, exploitEdge: .8})` flags: errors, invariant breaks, reload
differences, a warning on screen longer than `longWarning` seconds, no progress for `stuckMin` minutes, and the
exploiter finishing faster than `exploitEdge` × the methodical player's time (or never).

## The adapter

| Field | Job |
|---|---|
| `create(seed)` | A new game state |
| `step(S, dt)` | Move time forward by `dt` seconds (clear transient events) |
| `moves(S)` | The moves possible now, each `{type, cat, cost?}`; `cat` is one of `core`, `care`, `logistics`, `growth`, `bonus` |
| `anyUpgrades(S)` | Every upgrade the player could buy from a panel (for Spender and Rusher) |
| `isCurrentStall(S, m)` | Whether the move upgrades the newest region's main building / current stage (Rusher) |
| `isRequired(S, m)` | Whether a growth move is needed by the rules to progress (Exploiter skips everything else) |
| `exploit(S)` (optional) | A game-specific trick for the Exploiter, returned as a move (save-scum, free respec...) |
| `coins(S)` | The player's money |
| `urgency(S, m)` | Smaller is more urgent |
| `apply(S, m)` | Make the move; `true` when it happened |
| `guidance(S)` | Moves the screen points at, most important first (the warning card's fix, arrows, offers) |
| `same(a, b)` | Whether two moves are the same |
| `stage(S)`, `stageName(n)`, `finished(S)` | Progress: region or level number, its name, whether the game is over |
| `invariants(S)` | A list of broken-state descriptions (negative money or stock, NaN) |
| `warnings(S)` | The "stopped" warnings on screen now |
| `save(S)`, `load(seed, snap)`, `diff(A, B)` | Save, load; a description when loading changed something, else `null` |
| `chaos(S, r)` | Make one nonsense call (wrong id, missing item...) with the random function `r` |
| `summary(S)` | A small object added to the run's report |

Move categories:

- `core`: what the game is about and the screen asks for loudly (serve, cook, harvest, shoot)
- `care`: side tasks that keep things running (feed a fire, clear tables)
- `logistics`: orders, deliveries, selling surplus
- `growth`: upgrades and hires the game points at
- `bonus`: surprises worth extra (golden items, special orders)

For a real-time action game, `moves` are the sensible actions at that moment and `stage` is the level reached;
the players stay the same.

## Reading the report

- **Finished (min):** one value per seed; `–` means not finished.
- **Since last progress:** for a player who did not finish, minutes since the last stage change. 25+ is stuck.
- **Idle, first 15 min:** the share of time with nothing to do. Later on, helpers take work away on purpose, so
  only the first 15 minutes count. In a wave-based game, waiting for the wave is not boredom.
- **Warnings / longest:** how many "stopped" warnings appeared and the longest one in seconds; 180+ is a finding.
- **Errors, rule breaks:** must be zero.
- **Per run** lines (written by the game's script) show each player's moves by category and upgrades bought:
  an Exploiter who finishes much faster with far fewer upgrades means the rules allow a shortcut.

See `examples/lemonade-stand/` for a complete adapter.
