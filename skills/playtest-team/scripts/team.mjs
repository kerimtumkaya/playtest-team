// The playtest team: simulated players of different kinds who play a game's simulation the way real
// people do, and report where each kind gets stuck, bored or lost. Game-independent: a game plugs in
// through an adapter (see references/adapter.md in the playtest-team skill).
// Usage: runTeam(adapter, {minutes, seeds, lang}) returns every run's report and a markdown table;
// findings(reports) lists what the team found.
//
// Move categories an adapter tags its moves with:
//   core       what the game is about and the screen asks for loudly (serve, cook, harvest, slice)
//   care       side tasks that keep things running (feed a fire, clear tables, chase a gull)
//   logistics  orders, deliveries, selling surplus
//   growth     upgrades and hires the game points at (arrows, hire offers)
//   bonus      surprises worth extra (golden items, critics, special orders)
// adapter.anyUpgrades(S) lists every affordable upgrade, as a player can buy from a panel outside the move list.

export const PERSONAS = [
  {id: 'methodical', name: 'Nizami', en: 'Methodical',
    about: 'Does everything in order, follows hints and warnings, upgrades evenly, never looks away.',
    pace: [.8, 1.2], noise: 0, afk: null, skip: [], growth: 'guided', followWarnings: true},
  {id: 'rusher', name: 'Aceleci', en: 'Rusher',
    about: 'Wants to finish fast: levels the stall to hire helpers and open the next region, '
      + 'ignores the rest until something stops.',
    pace: [.6, .9], noise: 0, afk: null, skip: ['logistics', 'bonus'], growth: 'rush', followWarnings: true},
  {id: 'distracted', name: 'Dalgın', en: 'Distracted',
    about: 'Plays in bursts and looks away for long stretches; taps whatever catches the eye.',
    pace: [1.5, 3.5], noise: .35, afk: {every: [40, 90], len: [20, 60]}, skip: [], growth: 'guided',
    followWarnings: false},
  {id: 'skipper', name: 'Atlayan', en: 'Skipper',
    about: 'Only does what is in front of them: serves and cooks, skips trucks, side tasks and surprises; '
      + 'upgrades only when an arrow shouts.',
    pace: [1, 2], noise: .1, afk: {every: [90, 150], len: [10, 25]}, skip: ['logistics', 'care', 'bonus'],
    growth: 'guided', followWarnings: false},
  {id: 'miser', name: 'Cimri', en: 'Miser',
    about: 'Hates spending: hires only, upgrades only with three times the price in the pocket.',
    pace: [1, 1.6], noise: 0, afk: null, skip: [], growth: 'miser', followWarnings: false},
  {id: 'spender', name: 'Savurgan', en: 'Spender',
    about: 'Spends every coin as soon as it lands, on whatever is affordable.',
    pace: [.9, 1.4], noise: .1, afk: null, skip: [], growth: 'spender', followWarnings: false},
  {id: 'slow', name: 'Yavaş', en: 'Slow',
    about: 'Plays correctly but slowly, one move every four to six seconds (an older player, one thumb on a bus).',
    pace: [4, 6], noise: 0, afk: null, skip: [], growth: 'guided', followWarnings: true},
  {id: 'guided', name: 'Uyarıcı', en: 'Guided',
    about: 'Does only what the game tells them: the hint, the warning card, the arrows. '
      + 'Tests whether the guidance alone carries a player.',
    pace: [1, 1.5], noise: 0, afk: null, skip: [], growth: 'warningsOnly', followWarnings: true, onlyGuided: true},
  {id: 'commuter', name: 'Kısa oturumcu', en: 'Commuter',
    about: 'Plays four-minute sessions; the game is saved, closed and loaded again between them.',
    pace: [1, 1.6], noise: .1, afk: null, skip: [], growth: 'guided', followWarnings: true, session: 240},
  {id: 'exploiter', name: 'Kurnaz', en: 'Exploiter',
    about: 'Knows every rule and bends it his way: spends only on what the game requires to move on '
      + '(adapter.isRequired), never on what the game will hand over for free later, and grabs every bonus.',
    pace: [.8, 1.2], noise: 0, afk: null, skip: [], growth: 'exploit', followWarnings: true},
  {id: 'chaos', name: 'Kaotik', en: 'Chaos',
    about: 'Taps everything, fast and at random, including things that are not there.',
    pace: [.15, .3], noise: 1, afk: null, skip: [], growth: 'spender', followWarnings: false, chaos: .3},
];

const IDLE_WINDOW = 15 * 60;
const rngOf = seed => {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
};
const between = (r, [a, b]) => a + r() * (b - a);
const minute = t => +(t / 60).toFixed(1);
const at = t => (t / 60).toFixed(1) + 'm';
// the persona's display name: the original Turkish names with lang 'tr', English ones otherwise
export const nameOf = (persona, lang = 'en') => (lang === 'tr' ? persona.name : persona.en) || persona.name;

// what the clock shows this tick: progress, broken state, a warning on screen and how long it has stayed
function observe(adapter, c, t){
  const {rep} = c, st = adapter.stage(c.S);
  if (st !== c.lastStage){ rep.stages.push({stage: st, min: minute(t)}); c.lastStage = st; c.stageAt = t; }
  if (rep.finishedMin == null && adapter.finished(c.S)) rep.finishedMin = minute(t);
  const bad = adapter.invariants(c.S);
  if (bad.length) rep.invariant.push(...bad.map(b => `${at(t)} ${b}`));
  if (!adapter.warnings(c.S).length){ c.warnRun = 0; return; }
  if (!c.warnRun) rep.warnings++;
  c.warnRun += c.dt; rep.warningSecs += c.dt; rep.longestWarning = Math.max(rep.longestWarning, c.warnRun);
}

// a session ends: save, close, load; a load that changes the game is a finding
function reload(adapter, c, t){
  c.nextSession = t + c.persona.session; c.rep.reloads++;
  try {
    const T = adapter.load(c.seed, JSON.parse(JSON.stringify(adapter.save(c.S))));
    const d = adapter.diff(c.S, T);
    if (d) c.rep.reloadDiffs.push(`${at(t)} ${d}`);
    c.S = T;
  } catch (e){ c.rep.errors.push('reload: ' + e.message); }
}

// boredom is measured in the first fifteen minutes; later, helpers take work away on purpose
function trackIdle(c, t, doable){
  if (t >= IDLE_WINDOW) return;
  if (!doable.length){ c.rep.idle += c.dt; c.gap += c.dt; } else if (c.gap){ c.rep.gaps.push(c.gap); c.gap = 0; }
}

// the persona's turn: wait for their pace and their breaks, then one move (or one nonsense call)
function act(adapter, c, t, doable){
  const {persona: p, r, rep} = c;
  if (p.afk && t > c.nextAfk){ c.afkUntil = t + between(r, p.afk.len); c.nextAfk = t + between(r, p.afk.every); }
  if (t < c.next || t < c.afkUntil) return;
  c.next = t + between(r, p.pace);
  if (p.chaos && r() < p.chaos){
    try { adapter.chaos(c.S, r); } catch (e){ rep.errors.push('chaos: ' + e.message); }
    return;
  }
  const m = choose(adapter, p, c.S, doable, r);
  if (!m) return;
  try {
    if (adapter.apply(c.S, m)){ rep.moves++; rep.byCat[m.cat] = (rep.byCat[m.cat] || 0) + 1; }
  } catch (e){ rep.errors.push(`apply ${m.type}: ${e.message}`); }
}

// one tick of the clock; false when the game crashed and the run is over
function tick(adapter, c, t){
  try { adapter.step(c.S, c.dt); } catch (e){ c.rep.errors.push('step: ' + e.message); return false; }
  observe(adapter, c, t);
  if (t >= c.nextSession) reload(adapter, c, t);
  let moves;
  try { moves = adapter.moves(c.S); } catch (e){ c.rep.errors.push('moves: ' + e.message); return false; }
  const doable = moves.filter(m => !c.persona.skip.includes(m.cat));
  trackIdle(c, t, doable);
  act(adapter, c, t, doable);
  return true;
}

// one persona, one seed: plays for `minutes` and returns what happened
export function play(adapter, persona, {minutes = 90, seed = 7, dt = .25, lang = 'en'} = {}){
  const r = rngOf(seed * 97 + persona.id.length * 13);
  const S = adapter.create(seed);
  const rep = {persona: persona.id, name: nameOf(persona, lang), seed, errors: [], invariant: [], stages: [],
    warnings: 0, warningSecs: 0, longestWarning: 0, idle: 0, gaps: [], moves: 0, finishedMin: null, reloads: 0,
    reloadDiffs: [], byCat: {}};
  const c = {persona, seed, dt, r, S, rep, next: 0, afkUntil: 0, gap: 0, warnRun: 0, lastStage: adapter.stage(S),
    stageAt: 0, nextAfk: persona.afk ? between(r, persona.afk.every) : Infinity,
    nextSession: persona.session || Infinity};
  const total = minutes * 60;
  for (let t = 0; t < total; t += dt) if (!tick(adapter, c, t)) break;
  if (c.gap) rep.gaps.push(c.gap);
  rep.stage = adapter.stage(c.S); rep.stageName = adapter.stageName(rep.stage);
  rep.idleShare = +(rep.idle / Math.min(total, IDLE_WINDOW)).toFixed(2);
  rep.maxGap = +Math.max(0, ...rep.gaps).toFixed(1);
  rep.stuckMin = rep.finishedMin == null ? minute(total - c.stageAt) : 0;
  rep.extra = adapter.summary(c.S);
  return rep;
}

// growth by temperament: which upgrades and hires this persona is willing to make
function wantsGrowth(adapter, persona, S, m){
  if (m.cat !== 'growth') return true;
  switch (persona.growth){
    case 'rush': return m.type === 'hire' || adapter.isCurrentStall(S, m);
    case 'miser': return m.type === 'hire' || (m.cost != null && adapter.coins(S) >= m.cost * 3);
    case 'exploit': return adapter.isRequired(S, m);
    default: return true;
  }
}

// what the screen points at: the warning card first, then hints and arrows. The exploiter reads the warnings too,
// but pays only for what the rules make necessary.
function guidedMoves(adapter, persona, S){
  const guided = persona.followWarnings ? adapter.guidance(S) : [];
  return persona.growth === 'exploit' ? guided.filter(m => m.cat !== 'growth' || adapter.isRequired(S, m)) : guided;
}

// upgrades from the panel, outside the move list: the spender's impulse, the rusher's stall, the exploiter's step
function panelMoves(adapter, persona, S){
  if (persona.growth === 'rush'){
    const st = adapter.anyUpgrades(S).find(m => adapter.isCurrentStall(S, m));
    return st ? [st] : [];
  }
  if (persona.growth === 'exploit') return adapter.anyUpgrades(S).filter(m => adapter.isRequired(S, m));
  return [];
}

function choose(adapter, persona, S, moves, r){
  // the exploiter's own tricks come first, when the game names some (adapter.exploit: a save-scum, a free respec...)
  if (persona.growth === 'exploit' && adapter.exploit){ const x = adapter.exploit(S); if (x) return x; }
  if (persona.noise && r() < persona.noise) return moves[Math.floor(r() * moves.length)];
  // (a guided move need not be in the list: the warning card opens a panel the list knows nothing about)
  const g = guidedMoves(adapter, persona, S)[0];
  if (g && (persona.onlyGuided || r() < .8)) return g;
  const base = persona.onlyGuided ? moves.filter(m => m.cat === 'core') : moves;
  const pool = base.filter(m => wantsGrowth(adapter, persona, S, m));
  if (persona.growth === 'spender'){
    const any = adapter.anyUpgrades(S);
    if (any.length && r() < .5) return any[Math.floor(r() * any.length)];
  }
  return [...pool, ...panelMoves(adapter, persona, S)].sort((a, z) => adapter.urgency(S, a) - adapter.urgency(S, z))[0];
}

// the team: every persona on a few seeds; returns the reports and a markdown table
export function runTeam(adapter, {personas = PERSONAS, seeds = [7, 21, 99], minutes = 90, lang = 'en'} = {}){
  const reports = [];
  for (const p of personas) for (const seed of seeds) reports.push(play(adapter, p, {minutes, seed, lang}));
  return {reports, table: table(personas, reports, minutes, lang)};
}

const LABELS = {
  en: {head: ['Player', 'Reached', 'Finished (min)', 'Since last progress (min)', 'Idle, first 15 min',
    'Longest gap, first 15 min (s)', 'Warnings / longest (s)', 'Errors', 'Rule breaks'],
  intro: m => `${m} minutes; one value per seed (comma separated).`},
  tr: {head: ['Oyuncu', 'Ulaştığı yer', 'Bitirdi (dk)', 'Son ilerlemeden beri (dk)', 'İlk 15 dk boş',
    'En uzun boşluk, ilk 15 dk (sn)', 'Uyarı / en uzun (sn)', 'Hata', 'Kural ihlali'],
  intro: m => `${m} dakika, tohum başına bir satır değeri (virgülle).`},
};
const sum = (rs, f) => rs.reduce((a, x) => a + f(x), 0);
function row(name, rs){
  const cells = [name, [...new Set(rs.map(x => x.stageName))].join(' / '),
    rs.map(x => x.finishedMin == null ? '–' : x.finishedMin).join(', '),
    rs.map(x => x.stuckMin).join(', '),
    rs.map(x => Math.round(x.idleShare * 100) + '%').join(', '),
    rs.map(x => x.maxGap).join(', '),
    rs.map(x => x.warnings + '/' + Math.round(x.longestWarning)).join(', '),
    sum(rs, x => x.errors.length),
    sum(rs, x => x.invariant.length + x.reloadDiffs.length)];
  return `| ${cells.join(' | ')} |`;
}
function table(personas, reports, minutes, lang){
  const L = LABELS[lang] || LABELS.en;
  const rows = [`| ${L.head.join(' | ')} |`, `|${'---|'.repeat(L.head.length)}`,
    ...personas.map(p => row(nameOf(p, lang), reports.filter(x => x.persona === p.id)))];
  return L.intro(minutes) + '\n\n' + rows.join('\n');
}

// one player's findings: errors, broken state, reload differences, a warning that stayed, a stall
function runFindings(x, {stuckMin, longWarning}){
  const tag = `${x.name} (seed ${x.seed})`, out = [];
  for (const e of x.errors.slice(0, 3)) out.push(`${tag}: error ${e}`);
  for (const e of x.invariant.slice(0, 3)) out.push(`${tag}: rule broken ${e}`);
  for (const e of x.reloadDiffs.slice(0, 3)) out.push(`${tag}: a reload changed the game ${e}`);
  if (x.longestWarning > longWarning) out.push(`${tag}: a stop warning stayed ${Math.round(x.longestWarning)} s`);
  if (x.stuckMin >= stuckMin) out.push(`${tag}: no progress for the last ${x.stuckMin} min (at ${x.stageName})`);
  return out;
}

// an exploiter who beats the methodical player by far has found a hole in the rules
function exploitFindings(reports, edge){
  const fin = id => reports.filter(x => x.persona === id && x.finishedMin != null).map(x => x.finishedMin);
  const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
  const name = id => (reports.find(x => x.persona === id) || {}).name || id;
  const ex = avg(fin('exploiter')), me = avg(fin('methodical'));
  if (ex != null && me != null && ex < me * edge){
    return [`${name('exploiter')} finishes in ${ex.toFixed(1)} min against ${name('methodical')}'s ${me.toFixed(1)}: `
      + 'skipping upgrades pays, the rules have a hole'];
  }
  if (ex == null && reports.some(x => x.persona === 'exploiter')){
    return [`${name('exploiter')} never finishes: the minimum path the rules allow does not reach the end`];
  }
  return [];
}

// what the team found, one line each (English): the checks every game's report starts from.
// broken: errors, broken state or a reload that changed the game, the rules a release must hold.
export function findings(reports, {stuckMin = 25, longWarning = 180, exploitEdge = .8} = {}){
  const problems = [...reports.flatMap(x => runFindings(x, {stuckMin, longWarning})),
    ...exploitFindings(reports, exploitEdge)];
  const broken = reports.some(x => x.errors.length || x.invariant.length || x.reloadDiffs.length);
  return {problems, broken};
}
