# playtest-team

[![ci](https://github.com/kerimtumkaya/playtest-team/actions/workflows/ci.yml/badge.svg)](https://github.com/kerimtumkaya/playtest-team/actions/workflows/ci.yml)

A [Claude](https://claude.com) skill and a dependency-free JavaScript module that puts **eleven simulated
players** on a game before real players see it. Each one plays the game's simulation the way a different kind of
person does, for 90 minutes of game time on three seeds, in a few seconds. The report says who got stuck, who got
bored, which warning nobody could clear, whether the game broke, and whether saving and loading changed anything.

```
| Player     | Reached          | Finished (min) | Since last progress (min) | Idle, first 15 min | ... | Errors | Rule breaks |
|------------|------------------|----------------|---------------------------|--------------------|-----|--------|-------------|
| Methodical | All streets done | 1.8, 2.5, 2.4  | 0, 0, 0                   | 35%, 53%, 53%      | ... | 0      | 0           |
| Skipper    | Market Square    | –, –, –        | 59.5, 59.4, 59.2          | 96%, 97%, 96%      | ... | 0      | 0           |
```

That second row is a real finding from the example game in this repository: a player who never buys supplies,
or runs out of money with an empty stand, was stuck forever. The fix is three lines in the game.

## The team

| Player | Plays like | Catches |
|---|---|---|
| Methodical | does everything in order, follows every hint | the game at its best: balance, idle time, fastest finish |
| Rusher | races to the next region, ignores the rest | walls a quick tester hits, the cost of forgetting old regions |
| Distracted | plays in bursts, looks away for long stretches | work that waits for the player, warnings that stay |
| Skipper | only does what is in front of them | whether a skippable task can lock the game |
| Miser | upgrades only with three times the price saved | whether saving up is a way forward |
| Spender | spends every coin at once, at random | whether the game recovers from bad choices |
| Slow | one correct move every 4-6 seconds | patience timers a slow player cannot beat |
| Guided | does only what the game tells them | whether the guidance alone carries a player to the end |
| Commuter | 4-minute sessions, saved and reloaded in between | save and load bugs |
| **Exploiter** | knows every rule and bends it: pays only for what progress requires, grabs every bonus, uses game-specific tricks | holes in the rules: a finding when he finishes 20% faster than Methodical, or never finishes |
| Chaos | fast random taps, including invalid calls | crashes, negative money, broken state |

The Exploiter is the one I have not seen elsewhere. Balance bots usually play well or play badly; the Exploiter
plays *cheaply*, and the gap between him and the Methodical player measures how much of the game's progression
is optional. A game can also hand him its own tricks (`exploit`): a save-scum, a free respec, a farmable level.

Every player also has a Turkish name (Nizami, Aceleci, Kurnaz...) because the team was born in Turkish;
`runTeam(adapter, {lang: 'tr'})` uses them.

## How it works

The team never touches the screen. A game plugs in through an **adapter** over its pure, seeded simulation:
`create`, `step`, `moves` (tagged `core`, `care`, `logistics`, `growth`, `bonus`), `apply`, `guidance` (what the
screen points at), `isRequired` (what the rules make necessary), `warnings`, `invariants`, `save`/`load`/`diff`,
`chaos` and a few more. Every field is described in
[`skills/playtest-team/references/adapter.md`](skills/playtest-team/references/adapter.md).

```js
import {runTeam, findings} from './team.mjs';

const {reports, table} = runTeam(adapter, {minutes: 90, seeds: [7, 21, 99]});
const {problems, broken} = findings(reports);
console.log(table, problems);
process.exit(broken ? 1 : 0);
```

[`examples/lemonade-stand/`](examples/lemonade-stand) is a complete small game (about 80 lines) and its adapter:

```bash
node examples/lemonade-stand/team.mjs 60 --check   # writes examples/lemonade-stand/team-report.md
```

## Install the skill

Download `playtest-team.skill` from the [latest release](https://github.com/kerimtumkaya/playtest-team/releases/latest),
or build it with `sh tools/package.sh`.

- **Claude apps:** upload the `.skill` file in your skills settings.
- **Claude Code:** copy `skills/playtest-team/` into `~/.claude/skills/` (or your project's `.claude/skills/`).

Then ask Claude to "set up the playtest team" on a game: it extracts a simulation if needed, writes the adapter,
runs the team, traces each finding to its cause and fixes the game, never the player.

## Development

```bash
npm test     # node:test with coverage (≥ 80% lines) and the example game with --check
```

No dependencies; Node 22 or newer.

## Limits

The team plays a model of the game, so it finds what the simulation contains: progression walls, soft-locks,
rule holes, save bugs and state corruption. It does not see layout, readability or feel; pair it with real
players and a UI test on a phone screen.

## License

MIT. See [LICENSE](LICENSE).
