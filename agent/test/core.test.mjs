import test from 'node:test';
import assert from 'node:assert/strict';
import {availableDays,isCronDate,transition,actualCost,report,REQUEST_RESERVE} from '../src/core.mjs';
import {checkClaims} from '../src/worker.mjs';

test('release times and the 2026-only December schedule',()=>{
  assert.deepEqual(availableDays(new Date('2026-12-07T04:59:59Z')),[]);
  assert.deepEqual(availableDays(new Date('2026-12-08T08:00:00Z')),[7,8]);
  assert.deepEqual(availableDays(new Date('2026-12-31T08:00:00Z')),[7,8,9,10,11,12]);
  assert.equal(isCronDate(new Date('2027-12-08T08:00:00Z')),false);
  assert.equal(isCronDate(new Date('2026-12-13T08:00:00Z')),false);
  assert.equal(isCronDate(new Date('2026-12-08T08:00:00Z')),true);
});
test('claims reject forks, other workflows, changed repository IDs and non-main branches',()=>{
  const c={repository:'partjarnberg/artofcode-aoc-2026',repository_id:'1453961460',ref:'refs/heads/main',event_name:'workflow_dispatch',workflow_ref:'partjarnberg/artofcode-aoc-2026/.github/workflows/agent.yml@refs/heads/main',run_id:'12345'};
  assert.equal(checkClaims(c),'12345');
  for(const key of ['repository','repository_id','ref','event_name','workflow_ref','run_id']) assert.throws(()=>checkClaims({...c,[key]:'wrong'}));
});
test('budget is reserved before calls; retries cannot reset or exceed the per-puzzle total',()=>{
  const first=crypto.randomUUID(),second=crypto.randomUUID(),third=crypto.randomUUID();
  let state=transition(null,{op:'claim'},'1',1000);
  state=transition(state,{op:'reserve',id:first},'1',1000);
  assert.throws(()=>transition(state,{op:'reserve',id:first},'1',1000),/duplicate/);
  state=transition(state,{op:'reserve',id:second},'1',1000);
  assert.throws(()=>transition(state,{op:'reserve',id:third},'1',1000),/budget/);
  assert.throws(()=>transition(state,{op:'claim'},'2',1001),/already_running/);
  state=transition(state,{op:'settle',id:first,model:'claude-sonnet-5-5',usage:{input_tokens:1000,output_tokens:100}},'1',1001);
  assert.equal(state.spent,3000);
  assert.equal(state.reservations[second].amount,REQUEST_RESERVE);
  assert.throws(()=>transition(state,{op:'settle',id:first,model:'claude-sonnet-5-5',usage:{input_tokens:0,output_tokens:0}},'1',1001),/unknown/);
  state=transition(state,{op:'release'},'1',1001);
  state=transition(state,{op:'claim'},'2',2000);
  assert.equal(state.spent,3000);assert.equal(state.reservations[second].amount,REQUEST_RESERVE);
  assert.equal(report(state).models[0].model_id,'claude-sonnet-5-5');
  assert.equal(report(state).models[0].requests,1);
});
test('unknown billing and incomplete usage never release reservations',()=>{
  assert.throws(()=>actualCost({input_tokens:5}),/missing/);
  assert.throws(()=>actualCost({input_tokens:5,output_tokens:2,cache_creation_input_tokens:10}),/cache/);
  assert.equal(actualCost({input_tokens:100,output_tokens:10,cache_read_input_tokens:100}),500);
});
test('part order, repeated answers, cooldowns and maximum submissions are enforced across runs',()=>{
  let s=transition(null,{op:'claim'},'1',1000);const hash='a'.repeat(64);
  assert.throws(()=>transition(s,{op:'attempt',part:2,hash},'1',1000),/part_one/);
  s=transition(s,{op:'attempt',part:1,hash},'1',1000);
  assert.throws(()=>transition(s,{op:'attempt',part:1,hash},'1',70000),/already_attempted/);
  assert.throws(()=>transition(s,{op:'attempt',part:1,hash:'b'.repeat(64)},'1',1001),/cooldown/);
  s=transition(s,{op:'attempt',part:1,hash:'b'.repeat(64)},'1',70000);
  assert.throws(()=>transition(s,{op:'attempt',part:1,hash:'c'.repeat(64)},'1',140000),/limit/);
  s=transition(s,{op:'approve',part:1},'1',70000);
  assert.throws(()=>transition(s,{op:'published',commit:'a'.repeat(40)},'1',70000),/not_complete/);
  s=transition(s,{op:'approve',part:2},'1',70000);
  s=transition(s,{op:'published',commit:'a'.repeat(40)},'1',70000);
  assert.equal(s.published,'a'.repeat(40));
});

test('Worker URLs accept a trailing slash and whitespace without changing the authentication audience',async()=>{
  const {workerOrigin}=await import('../src/state-client.mjs');
  const origin='https://partjarnberg-aoc-2026-agent.artofcode-advent.workers.dev';
  assert.equal(workerOrigin('  '+origin+'/\n'),origin);
  for(const value of ['',origin+'/state',origin+'?token=x',origin+'#fragment',origin.replace('https:','http:'),'https://example.com']) assert.throws(()=>workerOrigin(value));
});

test('rejection settlement requires the request owner and an explicit HTTP error', () => {
  const id = crypto.randomUUID();
  let state = transition(null, {op: 'claim'}, '1');
  state = transition(state, {op: 'reserve', id}, '1');
  assert.throws(() => transition(state, {op: 'reject', id, status: 400}, '2'), /unknown_reservation/);
  for (const status of [0, 200, 302, 600, '400']) {
    assert.throws(() => transition(state, {op: 'reject', id, status}, '1'), /invalid_rejection/);
  }
  state = transition(state, {op: 'reject', id, status: 400}, '1');
  assert.equal(state.spent, 0);
  assert.deepEqual(state.reservations, {});
});


test('one-off rejected-run repair preserves audit and never touches other spending or runs', async () => {
  const {repairRejectedRun} = await import('../src/repair-rejected-run.mjs');
  const run = '48046597047';
  let original = transition(null, {op: 'claim'}, run);
  for (let i=0; i<2; i++) original = transition(original, {op: 'reserve', id: crypto.randomUUID()}, run);
  original = transition(original, {op: 'release'}, run);
  const repaired = repairRejectedRun(original, 7);
  assert.deepEqual(repaired.reservations, {});
  assert.deepEqual(repaired.reconciledRejectedRun.reservations, original.reservations);
  assert.equal(repaired.spent, 0);
  assert.equal(repairRejectedRun(repaired, 7), repaired);
  assert.equal(repairRejectedRun(original, 8), original);
  for (const changed of [
    {...original, spent: 1}, {...original, approved: [1]},
    {...original, lease: {run: '2', until: Date.now()+60000}},
    {...original, reservations: {x: {run: '2', amount: 4_400_000}}},
  ]) assert.equal(repairRejectedRun(changed, 7), changed);
});
