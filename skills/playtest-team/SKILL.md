---
name: playtest-team
description: Run or set up a simulated playtest team (eleven player types) on a game's simulation before a release or after a gameplay change, and turn its findings into fixes.
---

# Playtest team

Eleven simulated players play the game's simulation the way different people do: the methodical one, the rusher, the distracted one, the skipper, the miser, the spender, the slow one, the one who only follows the game's guidance, the commuter who saves and reloads every four minutes, the exploiter who bends every rule, and chaos. The core is `scripts/team.mjs` in this skill; `references/adapter.md` describes every player, the adapter interface and how to read the report. `examples/lemonade-stand/` in the skill's repository is a complete, small adapter.

## Setting it up for a game
1. The game needs a pure, seeded simulation: a state, a `step(state, dt)`, and the moves a player can make. If the game logic lives in rendering or input code, extract one first; the team never touches the screen.
2. Copy `scripts/team.mjs` into the repository (for example `test/playtest-team/team.mjs`) and note where it came from, so updates can be copied over it later; do not edit the copy.
3. Write `test/team.mjs` with an adapter (every field in `references/adapter.md`) and a small runner: `runTeam(adapter, {minutes})`, `findings(reports)`, write the table and findings to `test/team-report.md`, exit 1 with `--check` when `broken` is true. The lemonade-stand example's runner can be copied with only its import path changed.
4. Tag moves honestly: `core` is what the screen asks for loudly, `growth` is what arrows and offers point at, `isRequired` is only what the rules make necessary to progress. Wrong tags make the players lie.
5. Add `node test/team.mjs 90 --check` to the game's test command.

## Running it
1. `node test/team.mjs 90` writes the report.
2. Read the table: who did not finish, who sat with no progress for 25+ minutes, warnings that stayed over 180 s, idle time in the first 15 minutes. Compare the Exploiter with the Methodical player: finishing more than 20% faster, or never finishing, means the rules have a hole or a dead end. The per-run lines show each player's moves by category and upgrades bought.
3. For each finding, trace one run (wrap the adapter's `warnings`/`step` in a scratch script and log the state per minute) until the cause is clear, fix the game, and rerun the whole team.
4. Report to the developer as one table, then the findings and what was changed.

## Rules
- A finding is fixed in the game, never by weakening the player type.
- Guidance (warnings, arrows, hints) must lead a player who only follows it (Guided) to the end; if it does not, the guidance is the bug.
- Every player must finish without errors, broken state or reload differences before a release.
