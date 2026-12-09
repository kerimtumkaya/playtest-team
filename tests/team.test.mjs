// The team's core, tested on the lemonade-stand example and on small broken adapters.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PERSONAS, play, runTeam, findings, nameOf} from '../skills/playtest-team/scripts/team.mjs';
import {adapter} from '../examples/lemonade-stand/team.mjs';
import * as Sim from '../examples/lemonade-stand/sim.js';

const quick = {minutes: 15, seeds: [7]};
const persona = id => PERSONAS.find(p => p.id === id);

test('eleven personas with unique ids and both names', () => {
  assert.equal(PERSONAS.length, 11);
  assert.equal(new Set(PERSONAS.map(p => p.id)).size, 11);
  for (const p of PERSONAS){ assert.ok(p.name); assert.ok(p.en); }
  assert.equal(nameOf(persona('exploiter')), 'Exploiter');
  assert.equal(nameOf(persona('exploiter'), 'tr'), 'Kurnaz');
});

test('the example game: every persona finishes with no findings', () => {
  const {reports, table} = runTeam(adapter, {minutes: 40});
  assert.equal(reports.length, 33);
  assert.deepEqual(findings(reports), {problems: [], broken: false});
  assert.match(table, /\| Methodical \| All streets done \|/);
});

test('a run is replayable: same seed, same report', () => {
  const a = play(adapter, persona('distracted'), {minutes: 10, seed: 21});
  const b = play(adapter, persona('distracted'), {minutes: 10, seed: 21});
  assert.deepEqual(a, b);
});

test('the commuter saves, closes and loads between sessions', () => {
  const r = play(adapter, persona('commuter'), {minutes: 13, seed: 7});
  assert.equal(r.reloads, 3);
  assert.deepEqual(r.reloadDiffs, []);
});

test('Turkish table and names with lang tr', () => {
  const {reports, table} = runTeam(adapter, {...quick, lang: 'tr'});
  assert.match(table, /^15 dakika/);
  assert.match(table, /\| Oyuncu \| Ulaştığı yer \|/);
  assert.ok(reports.some(x => x.name === 'Nizami'));
});

test('errors, broken state and reload differences make the run broken', () => {
  const crashy = {...adapter, apply(S, m){
    if (m.type === 'upgrade') throw new Error('boom');
    return adapter.apply(S, m);
  }};
  const negative = {...adapter, invariants: () => ['coins -1']};
  const forgetful = {...adapter, load: seed => Sim.create(seed)};
  const cases = [[crashy, 'error apply upgrade: boom'], [negative, 'rule broken'],
    [forgetful, 'a reload changed the game']];
  for (const [bad, text] of cases){
    const {problems, broken} = findings(runTeam(bad, quick).reports);
    assert.equal(broken, true);
    assert.ok(problems.some(p => p.includes(text)), text);
  }
});

test('a crash in step or moves ends the run and is reported', () => {
  for (const key of ['step', 'moves']){
    const r = play({...adapter, [key]: () => { throw new Error('dead'); }}, persona('methodical'), {minutes: 1});
    assert.deepEqual(r.errors, [`${key}: dead`]);
  }
  const r = play({...adapter, chaos: () => { throw new Error('nope'); }}, persona('chaos'), {minutes: 1});
  assert.ok(r.errors.every(e => e === 'chaos: nope') && r.errors.length > 0);
});

test('a stall and a warning that stays are findings', () => {
  const stuck = {...adapter, finished: () => false, stage: () => 0, warnings: () => [{kind: 'stuck'}]};
  const {problems} = findings(runTeam(stuck, {minutes: 30, seeds: [7], personas: [persona('methodical')]}).reports);
  assert.ok(problems.some(p => p.includes('no progress for the last 30 min')));
  assert.ok(problems.some(p => p.includes('a stop warning stayed 1800 s')));
});

test('the exploiter: a shortcut and a dead end are both findings', () => {
  const two = [persona('methodical'), persona('exploiter')];
  const fake = (me, ex) => [{persona: 'methodical', name: 'Methodical', finishedMin: me},
    {persona: 'exploiter', name: 'Exploiter', finishedMin: ex}]
    .map(x => ({seed: 7, errors: [], invariant: [], reloadDiffs: [], longestWarning: 0, stuckMin: 0, ...x}));
  assert.match(findings(fake(10, 5)).problems[0], /Exploiter finishes in 5.0 min against Methodical's 10.0/);
  assert.match(findings(fake(10, null)).problems[0], /never finishes/);
  assert.deepEqual(findings(fake(10, 9)).problems, []);
  // the adapter's own trick comes first when it names one
  let used = 0;
  const tricky = {...adapter, exploit: () => (used++ ? null : {type: 'tip', cat: 'bonus'}), isRequired: () => false};
  runTeam(tricky, {minutes: 1, seeds: [7], personas: two});
  assert.ok(used > 1);
});

test('the example game rejects nonsense moves', () => {
  const S = Sim.create(7);
  for (const bad of [-1, 3, null, 'x', 1.5]){
    assert.equal(Sim.squeeze(S, bad), false); assert.equal(Sim.upgrade(S, bad), false);
    assert.equal(Sim.hire(S, bad), false); assert.equal(Sim.serve(S, bad), false);
  }
  S.coins = 0; assert.equal(Sim.buyLemons(S), false); assert.equal(Sim.catchTip(S), false);
});

test('the grocer refills a dry stand, and the last stand finishes the game', () => {
  const S = Sim.create(7);
  S.lemons = 0; S.cups = 0; S.coins = 0;
  Sim.step(S, Sim.DRY_WAIT);
  assert.equal(S.lemons, 3);
  S.open = Sim.STREETS.length; S.coins = 1e6;
  while (!S.finished) assert.ok(Sim.upgrade(S, Sim.STREETS.length - 1));
  assert.ok(Sim.hire(S, 2)); assert.equal(Sim.hire(S, 2), false);
});
