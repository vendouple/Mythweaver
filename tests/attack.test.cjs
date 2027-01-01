const assert = require('node:assert/strict');
const { test } = require('node:test');
const dice = require('../src/lib/tools/dice.ts');
const store = require('../src/lib/campaign/store.ts');
const { resolveAttack } = require('../src/lib/tools/attack.ts');

function fixture() {
  return { id: 'attack-test-only', status: 'active', campaignType: 'tabletop', difficulty: 'medium', focusedLocationId: 'room', displayEvents: [],
    players: [{ id: 'hero', name: 'Hero', locationId: 'room', stats: [{ name: 'HP', value: 20, maxValue: 20 }] }],
    storyCharacters: [{ id: 'enemy', name: 'Enemy', locationId: 'room', stats: [{ name: 'HP', value: 8, maxValue: 8 }] }],
    locations: [{ id: 'room', turnState: { mode: 'combat', activeId: 'hero' } }] };
}
const args = { strikeId: 'first-strike', attackerId: 'hero', targetId: 'enemy', dc: 10, damageDice: '1d6', partialDamage: 'half' };
const context = { actionKey: 'declared-action', enemyPhase: false };
test('compound attack rolls damage only after a hit, applies HP once, and reuses its receipt', t => {
  const c = fixture(); let attacks = 0; let damageRolls = 0;
  t.mock.method(dice, 'rollD20Mode', () => { attacks++; return { notation: '1d20', rolls: [15], total: 15, modifier: 0 }; });
  t.mock.method(dice, 'rollDice', () => { damageRolls++; return { notation: '1d6', rolls: [6], total: 6, modifier: 0 }; });
  const first = resolveAttack(c, args, context);
  assert.equal(first.hpAfter, 2); assert.equal(first.appliedDamage, 6);
  assert.equal(c.displayEvents.length, 2);
  assert.equal(resolveAttack(c, args, context).deduplicated, true);
  assert.equal(c.storyCharacters[0].stats[0].value, 2);
  assert.equal(attacks, 1); assert.equal(damageRolls, 1);
  assert.throws(() => resolveAttack(c, { ...args, damageDice: '4d6' }, context), /different arguments/);
});
test('misses do not roll damage; campaign difficulty shifts defense once', t => {
  const c = fixture(); c.difficulty = 'hard';
  t.mock.method(dice, 'rollD20Mode', () => ({ notation: '1d20', rolls: [9], total: 9, modifier: 0 }));
  t.mock.method(dice, 'rollDice', () => { throw new Error('must not roll damage'); });
  const result = resolveAttack(c, args, context);
  assert.equal(result.attack.dc, 12); assert.equal(result.hit, false);
  assert.equal(result.hpAfter, 8); assert.equal(c.displayEvents.length, 1);
});
test('partial damage follows the declared rule and zero HP disables the target', t => {
  const c = fixture(); c.storyCharacters[0].stats[0].value = 2;
  t.mock.method(dice, 'rollD20Mode', () => ({ notation: '1d20', rolls: [9], total: 9, modifier: 0 }));
  t.mock.method(dice, 'rollDice', () => ({ notation: '1d6', rolls: [5], total: 5, modifier: 0 }));
  assert.equal(resolveAttack(c, args, context).appliedDamage, 2);
  assert.equal(c.storyCharacters[0].canAct, false);
  assert.ok(c.storyCharacters[0].conditions.includes('downed'));
});
test('unsupported, invalid, disabled, wrong-turn, and cross-zone attacks reject before RNG or mutations', t => {
  t.mock.method(dice, 'rollD20Mode', () => { throw new Error('RNG must not run'); });
  const invalidArgs = [{ ...args, damageDice: 'not dice' }, { ...args, dc: NaN }, { ...args, strikeId: '' }, { ...args, partialDamage: 'invented' },
    { ...args, targetId: 'missing' }, { ...args, targetId: 'hero' }, { ...args, d20Mode: 'always-hit' }];
  for (const input of invalidArgs) {
    const c = fixture(); assert.throws(() => resolveAttack(c, input, context)); assert.equal(c.displayEvents.length, 0); assert.equal(c.storyCharacters[0].stats[0].value, 8);
  }
  const cases = [c => { c.campaignType = 'dnd'; c.rulesMode = 'full'; }, c => { c.players[0].canAct = false; },
    c => { c.locations[0].turnState.activeId = 'other'; }, c => { c.players[0].zoneId = 'near'; c.storyCharacters[0].zoneId = 'far'; },
    c => { c.storyCharacters[0].locationId = 'elsewhere'; }, c => { c.status = 'completed'; }];
  for (const mutate of cases) { const c = fixture(); mutate(c); assert.throws(() => resolveAttack(c, args, context)); assert.equal(c.displayEvents.length, 0); }
});
test('NPC compound attacks require the enemy phase and cannot act while downed', t => {
  const c = fixture(); const npcArgs = { ...args, attackerId: 'enemy', targetId: 'hero' };
  assert.throws(() => resolveAttack(c, npcArgs, context), /enemy phase/);
  c.storyCharacters[0].canAct = false;
  assert.throws(() => resolveAttack(c, npcArgs, { ...context, enemyPhase: true }), /unable to act/);
});

test('critical damage rolls twice with one bonus and retry spends no more HP', t => {
  const c = fixture();
  t.mock.method(dice, 'rollD20Mode', () => ({ notation: '1d20', rolls: [20], total: 20, modifier: 0 }));
  t.mock.method(dice, 'rollDice', () => ({ notation: '1d6+2', rolls: [2], total: 4, modifier: 2 }));
  const strike = { ...args, damageDice: '1d6+2' };
  const result = resolveAttack(c, strike, context);
  assert.equal(result.damage.notation, '2d6+2');
  assert.deepEqual(result.damage.rolls, [2, 2]);
  assert.equal(result.hpAfter, 2);
  assert.equal(resolveAttack(c, strike, context).deduplicated, true);
  assert.equal(c.storyCharacters[0].stats[0].value, 2);
});

test('hard graze does at least one damage, binary miss displays failure', t => {
  t.mock.method(dice, 'rollD20Mode', () => ({ notation: '1d20', rolls: [10], total: 10, modifier: 0 }));
  t.mock.method(dice, 'rollDice', () => ({ notation: '1d6', rolls: [1], total: 1, modifier: 0 }));
  for (const partialDamage of ['none', 'half']) {
    const c = fixture();
    c.difficulty = 'hard';
    const result = resolveAttack(c, { ...args, partialDamage }, context);
    assert.equal(result.appliedDamage, partialDamage === 'none' ? 0 : 1);
    assert.equal(c.displayEvents[0].dice.outcome, partialDamage === 'none' ? 'failure' : 'partial-success');
  }
});
