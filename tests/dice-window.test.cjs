const assert = require('node:assert/strict');
const { test } = require('node:test');
const { judgeD20Outcome, difficultyDcBias } = require('../src/lib/tools/dice.ts');
const { extractChecks } = require('../src/lib/aqua/choiceChecks.ts');

test('DC 10 lock and near misses across all difficulty shifts', () => {
  for (const difficulty of ['easy', 'medium', 'hard', 'insane']) {
    const dc = 10 + difficultyDcBias(difficulty);
    const judge = (delta, partialWindow) => judgeD20Outcome({ total: dc + delta, dc, partialWindow }).outcome;
    assert.equal(judge(0), 'success');
    assert.equal(judge(-1), 'partial-success');
    assert.equal(judge(-2), 'partial-success');
    assert.equal(judge(-3), 'failure');
    assert.equal(judge(-1, 0), 'failure');
    assert.equal(judge(-4, 4), 'partial-success');
    assert.equal(judge(-3, 99), 'failure');
    assert.equal(judge(-5, 4), 'hard-failure');
  }
  assert.equal(judgeD20Outcome({ total: 8, natural: 1, dc: 10 }).outcome, 'critical-failure');
});

test('planned solo checks keep the ruling private, including zero', () => {
  const actions = [0, 3].map(partialWindow => ({ title: 'Pick lock', prompt: 'I pick the lock.', checkDc: 10, partialWindow }));
  assert.deepEqual(extractChecks([{ playerId: 'a', actions }], 'a').map(x => x.partialWindow), [0, 3]);
  assert.doesNotMatch(JSON.stringify(actions), /partialWindow|checkDc/);
});
