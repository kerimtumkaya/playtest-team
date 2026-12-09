// The lemonade stand played by the playtest team: the adapter for sim.js. node team.mjs [minutes] [--check]
// Writes team-report.md next to this file; with --check exits 1 when a player hits an error, broken state or a
// reload that changes the game.
import * as Sim from './sim.js';
import {runTeam, findings} from '../../skills/playtest-team/scripts/team.mjs';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const NAMES = [...Sim.STREETS, 'All streets done'];
const top = S => S.open - 1;
const upgradeMove = (S, i) => ({type: 'upgrade', id: i, cat: 'growth', cost: Sim.upgradeCost(S, i)});
const canUpgrade = (S, i) => S.stands[i].lvl < Sim.OPEN_AT + 2 && S.coins >= Sim.upgradeCost(S, i);

export const adapter = {
  create: seed => Sim.create(seed),
  step: (S, dt) => Sim.step(S, dt),
  moves(S){
    const out = [];
    if (S.queue.length && S.cups) out.push({type: 'serve', q: 0, cat: 'core'});
    if (S.lemons && S.cups < 4) out.push({type: 'squeeze', id: top(S), cat: 'core'});
    if (S.lemons < 3 && S.coins >= 4) out.push({type: 'buy', cat: 'logistics'});
    if (S.tip) out.push({type: 'tip', cat: 'bonus'});
    for (let i = 0; i < S.open; i++){
      if (canUpgrade(S, i)) out.push(upgradeMove(S, i));
      const fee = Sim.helperCost(i);
      if (!S.stands[i].helper && S.coins >= fee) out.push({type: 'hire', id: i, cat: 'growth', cost: fee});
    }
    return out;
  },
  anyUpgrades: S => S.stands.slice(0, S.open).map((_, i) => i).filter(i => canUpgrade(S, i))
    .map(i => upgradeMove(S, i)),
  isCurrentStall: (S, m) => m.type === 'upgrade' && m.id === top(S),
  // only the newest stand's levels open the next street; everything else is optional
  isRequired: (S, m) => m.type === 'upgrade' && m.id === top(S),
  coins: S => S.coins,
  urgency: (S, m) => ({tip: 0, serve: 1, buy: 2, squeeze: 3, upgrade: 4, hire: 5})[m.type] ?? 9,
  apply(S, m){
    switch (m.type){
      case 'serve': return Sim.serve(S, m.q);
      case 'squeeze': return Sim.squeeze(S, m.id);
      case 'buy': return Sim.buyLemons(S);
      case 'tip': return Sim.catchTip(S);
      case 'upgrade': return Sim.upgrade(S, m.id);
      case 'hire': return Sim.hire(S, m.id);
    }
    return false;
  },
  // what the screen points at: the warning's fix first, then the arrow on the newest stand
  guidance(S){
    const out = [];
    for (const b of Sim.blocked(S)){
      out.push(b.kind === 'lemons' ? {type: 'buy', cat: 'logistics'} : {type: 'serve', q: 0, cat: 'core'});
    }
    if (canUpgrade(S, top(S))) out.push(upgradeMove(S, top(S)));
    return out;
  },
  same: (a, b) => a.type === b.type && a.id === b.id,
  stage: S => S.finished ? Sim.STREETS.length : top(S),
  stageName: st => NAMES[st],
  finished: S => S.finished,
  invariants(S){
    const bad = [];
    for (const k of ['coins', 'lemons', 'cups']) if (!(S[k] >= 0)) bad.push(`${k} ${S[k]}`);
    return bad;
  },
  warnings: S => Sim.blocked(S),
  save: S => Sim.snapshot(S),
  load: (seed, snap) => Sim.create(seed, snap),
  diff(A, B){
    const a = Sim.snapshot(A), b = Sim.snapshot(B);
    const k = ['coins', 'lemons', 'cups', 'open', 'finished'].find(key => a[key] !== b[key]);
    if (k) return `${k}: ${a[k]} → ${b[k]}`;
    return JSON.stringify(a.stands) === JSON.stringify(b.stands) ? null : 'stands changed';
  },
  // nonsense a frantic thumb can send
  chaos(S, r){
    const any = [-1, 0, 1, 2, 7, null, 'x', 1.5][Math.floor(r() * 8)];
    const calls = [() => Sim.squeeze(S, any), () => Sim.serve(S, any), () => Sim.upgrade(S, any),
      () => Sim.hire(S, any), () => Sim.buyLemons(S), () => Sim.catchTip(S)];
    calls[Math.floor(r() * calls.length)]();
  },
  summary: S => ({coins: Math.round(S.coins), upgrades: S.stats.upgrades, served: S.stats.served, lost: S.stats.lost}),
};

if (process.argv[1] === fileURLToPath(import.meta.url)){
  const minutes = +process.argv[2] || 60, check = process.argv.includes('--check');
  const {reports, table} = runTeam(adapter, {minutes});
  const {problems, broken} = findings(reports);
  const path = x => x.stages.map(s => NAMES[s.stage] + '@' + s.min).join(' ');
  const lines = ['# Lemonade stand: playtest team report', '', table, '',
    '## Findings', '', ...(problems.length ? problems.map(p => '- ' + p) : ['- none']), '',
    '## Per run', '',
    ...reports.map(x => `- ${x.name} seed ${x.seed}: ${path(x)}; moves ${JSON.stringify(x.byCat)}; `
      + JSON.stringify(x.extra))];
  writeFileSync(new URL('./team-report.md', import.meta.url), lines.join('\n') + '\n');
  console.log(table); console.log(problems.length ? problems.join('\n') : 'no findings');
  if (check) process.exit(broken ? 1 : 0);
}
