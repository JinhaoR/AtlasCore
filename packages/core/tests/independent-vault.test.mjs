import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../dist/index.js';
import { FakeRepository } from './support/fake-repository.mjs';

const minute = 60_000, day = 24 * 60 * minute;
const nine = Date.UTC(2026, 11, 18, 9);
const configuration = {
  accessTiming: { waitMs: 10, confirmationWindowMs: day * 2, grantDurationMs: day * 2 },
  vaultTiming: { waitMs: day, confirmationWindowMs: day },
  journeyLimits: { lifetimeMs: day * 2, maxHops: 2 },
};
const initial = () => ({
  policy: { whitelist: ['root.example'], blacklist: ['blocked.example'] },
  policyRevision: 0, configuration, configurationRevision: 0, vaultState: core.createVaultState(),
  accessState: core.createAccessState(), journeyState: core.createJourneyState(),
});
const proposal = (s, host, extra = {}) => ({ kind: 'PROPOSE_SITE', basePolicyRevision: s.policyRevision,
  candidatePolicy: { ...s.policy, whitelist: [...s.policy.whitelist, host] }, ...extra });
const settings = { kind: 'PROPOSE_SETTINGS', baseConfigurationRevision: 0, candidateConfiguration: {
  ...configuration, vaultTiming: { waitMs: 5, confirmationWindowMs: 10 },
} };
const confirm = proposalId => ({ kind: 'CONFIRM_POLICY', proposalId });
const cancel = proposalId => ({ kind: 'CANCEL_POLICY', proposalId });
const bulk = (...proposalIds) => ({ kind: 'CONFIRM_SITES', proposalIds });
const plan = (snapshot, now, operation, extra = {}) => core.planAtlasOperation(operation, { snapshot, now, configuration, ...extra });
function apply(s, now, op, extra) {
  const { candidateSnapshot: next, result } = plan(s, now, op, extra);
  assert.ok(next, JSON.stringify(result));
  assert.equal(core.validateAtlasSnapshot(next).ok, true);
  return next;
}
function reject(s, now, op, reason, extra) {
  const { candidateSnapshot, result } = plan(s, now, op, extra);
  assert.deepEqual(result, { type: 'REJECTED', reason });
  assert.equal(candidateSnapshot, null);
}
function threeSites() {
  let s = initial();
  for (const [i, name] of ['a','b','c'].entries()) s = apply(s, nine + i*5*minute,
    proposal(s, name + '.example', { submissionId: 'site_' + name }));
  return s;
}

test('09:06 next day: exact ready set, separate settings and fixed independent deadlines', () => {
  let s = initial();
  s = apply(s, nine, proposal(s, 'a.example'));
  s = apply(s, nine + minute, settings);
  s = apply(s, nine + 5*minute, proposal(s, 'b.example'));
  s = apply(s, nine + 10*minute, proposal(s, 'c.example'));
  const ready = nine + day + 6*minute;
  const ids = s.vaultState.changes.filter(c => c.kind === 'SITE' && core.vaultChangeStatus(c,s,ready) === 'READY').map(c=>c.id);
  assert.deepEqual(ids, [1,3]);
  const c = s.vaultState.changes[3];
  assert.equal(c.readyAt, nine + day + 10*minute);
  reject(s, ready, bulk(...ids,4), 'NOT_READY');
  reject(s, ready, bulk(...ids,2), 'INVALID_OPERATION');
  for (const now of [ready, ready+5*minute]) {
    const next = apply(s, now, bulk(...ids));
    assert.deepEqual(next.policy.whitelist.toSorted(), ['a.example','b.example','root.example']);
    assert.equal(next.policyRevision, 1);
    assert.deepEqual(next.vaultState.changes, [s.vaultState.changes[1], c]);
    assert.deepEqual(next.configuration, configuration);
    const updated = apply(next, now, confirm(2));
    assert.deepEqual(updated.configuration, settings.candidateConfiguration);
    assert.equal(updated.configurationRevision, 1);
    assert.deepEqual(updated.vaultState.changes, [c]);
    assert.deepEqual(updated.policy, next.policy);
    const d = apply(updated, now, proposal(updated, 'd.example')).vaultState.changes.at(-1);
    assert.equal(d.readyAt, now+5);
    assert.equal(d.confirmBy, now+15);
  }
});

test('out-of-order site confirmations survive a restart and retain matching metadata evidence', async () => {
  const repo = new FakeRepository(threeSites());
  const clock = { now: () => nine + day + 6*minute };
  for (const id of [2,1]) {
    const owner = core.createAtlasController({ repository: repo, configuration, clock, ownerId: 'owner_' + id });
    assert.equal((await owner.open()).status, 'READY');
    assert.equal((await owner.handle(confirm(id))).type, 'COMMITTED');
    assert.equal((await owner.handle(confirm(id))).reason, 'ALREADY_COMMITTED');
  }
  const s = repo.envelope.snapshot;
  assert.equal(s.policyRevision, 2);
  assert.deepEqual(s.policy.whitelist.toSorted(), ['a.example','b.example','root.example']);
  assert.deepEqual(s.vaultState.applied.map(x=>[x.proposalId,x.submissionId,x.policyRevision]), [[2,'site_b',1],[1,'site_a',2]]);
  assert.equal(s.vaultState.changes[0].id, 3);
});

test('expiry while closed and rollback cannot grant access, reopen or partially confirm', () => {
  const s = threeSites();
  const first = s.vaultState.changes[0], boundary = nine + 2*day;
  reject(s, nine+day-1, confirm(first.id), 'NOT_READY');
  assert.equal(apply(s, nine+day, confirm(first.id)).policyRevision, 1);
  assert.equal(apply(s, boundary-1, confirm(first.id)).policyRevision, 1);
  const reopened = plan(structuredClone(s), boundary, { kind: 'OBSERVE_TIME' }).observationSnapshot;
  assert.equal(core.vaultChangeStatus(first, reopened, boundary), 'EXPIRED');
  assert.deepEqual(reopened.policy, initial().policy);
  reject(reopened, boundary, bulk(2,1), 'PROPOSAL_EXPIRED');
  reject(reopened, boundary, confirm(1), 'PROPOSAL_EXPIRED');
  reject(reopened, boundary-1, confirm(1), 'CLOCK_ROLLBACK');
  const again = apply(reopened, boundary, proposal(reopened, 'a.example'));
  assert.deepEqual(again.vaultState.changes.map(c => c.id), [2,3,4]);
  assert.equal(again.vaultState.changes.at(-1).readyAt, boundary + day);
  reject(again, boundary, confirm(1), 'PROPOSAL_NOT_FOUND');
});

test('same intent keeps its deadline, protected edits replace one row, outdated clicks cannot change it', () => {
  const s = threeSites(), later = nine + 11*minute;
  const duplicate = plan(s, later, proposal(s, 'A.EXAMPLE.', { submissionId: 'other' }));
  assert.equal(duplicate.result.id, 1);
  assert.deepEqual(duplicate.candidateSnapshot.vaultState.changes, s.vaultState.changes);
  const same = apply(s, later, proposal(s, 'a.example', { replaceId: 1 }));
  assert.deepEqual(same.vaultState.changes, s.vaultState.changes);
  reject(s, later, proposal(s, 'b.example', { replaceId: 1 }), 'PROPOSAL_CONFLICT');
  reject(s, later, proposal(s, 'd.example', { submissionId: 'site_b' }), 'PROPOSAL_CONFLICT');
  reject(s, later, proposal(s, 'd.example', { replaceId: 4 }), 'PROPOSAL_NOT_FOUND');
  const changed = apply(s, later, proposal(s, 'd.example', { replaceId: 1, submissionId: 'site_d' }));
  const [b,c,d] = changed.vaultState.changes;
  assert.deepEqual([b,c], s.vaultState.changes.slice(1));
  assert.deepEqual([d.id,d.createdAt,d.readyAt], [4,later,later+day]);
  reject(changed, nine+day+10*minute, confirm(4), 'NOT_READY');
  reject(changed, nine+day+10*minute, cancel(1), 'PROPOSAL_NOT_FOUND');
  reject(changed, later+day, bulk(2,1), 'PROPOSAL_NOT_FOUND');
  reject(changed, later+day, proposal(s, 'a.example', { replaceId: 1 }), 'PROPOSAL_NOT_FOUND');
  const committed = apply(changed, later+day, confirm(4));
  assert.equal(core.evaluate('a.example', committed.policy).outcome, 'GREYLIST');
  assert.equal(core.evaluate('d.example', committed.policy).outcome, 'ALLOW');
});

test('a stale shared address or parent coverage prevents the entire reviewed set, unrelated removals stay removed', () => {
  let s = initial();
  s = { ...s, policy: { ...s.policy, whitelistSubdomains: ['group.example'] } };
  s = apply(s, nine, proposal(s, 'child.group.example'));
  s = apply(s, nine, proposal(s, 'other.example'));
  const remove = (s, patch) => apply(s, nine, { kind: 'REMOVE_WHITELIST', candidatePolicy: { ...s.policy, ...patch },
    basePolicyRevision: s.policyRevision });
  const unrelated = remove(s, { whitelist: [] });
  const next = apply(unrelated, nine+day, bulk(1,2));
  assert.deepEqual(next.policy.whitelist, ['child.group.example','other.example']);
  const conflicted = remove(s, { whitelistSubdomains: [] });
  assert.equal(core.vaultChangeStatus(conflicted.vaultState.changes[0], conflicted, nine+day), 'CONFLICT');
  reject(conflicted, nine+day, bulk(2,1), 'PROPOSAL_CONFLICT');
  reject(conflicted, nine+day, confirm(1), 'PROPOSAL_CONFLICT');
  const cancelled = apply(conflicted, nine+day, cancel(1));
  assert.equal(apply(cancelled, nine+day, confirm(2)).policy.whitelist.includes('child.group.example'), false);

  const mixed = apply(initial(), nine, proposal(initial(), 'x.example', { scopeHostnames: ['root.example','x.example'] }));
  reject(mixed, nine, { kind:'PROPOSE_SITE', basePolicyRevision: 0,
    candidatePolicy: { whitelist: [], blacklist: [...mixed.policy.blacklist,'root.example'] } }, 'PROPOSAL_CONFLICT');
  const changed = remove(mixed, { whitelist: [] });
  reject(changed, nine+day, confirm(1), 'PROPOSAL_CONFLICT');
  assert.deepEqual(changed.policy.whitelist, []);
});

test('explicit subdomain scopes and manual blocks cannot be changed through another site or managed authority', () => {
  const scope = s => ({ kind: 'PROPOSE_SITE', basePolicyRevision: 0, candidatePolicy: {
    ...s.policy, whitelistSubdomains: ['group.example'] } });
  const s = initial(), exact = apply(s, nine, proposal(s,'a.group.example'));
  reject(exact, nine, scope(exact), 'PROPOSAL_CONFLICT');
  const parent = apply(s, nine, scope(s));
  reject(parent, nine, proposal(parent,'child.group.example'), 'PROPOSAL_CONFLICT');
  assert.equal(apply(parent,nine,proposal(parent,'notgroup.example')).vaultState.changes.length, 2);
  reject(s, nine, proposal(s, 'blocked.example'), 'PROPOSAL_CONFLICT');
  const managed = { managedBlacklist: core.compileManagedBlacklist(['a.group.example']) };
  const nav = { kind: 'CHECK_NAVIGATION', target: { hostname: 'a.group.example' }, context: {contextId:'test', journeyId:null} };
  const broad = apply(parent, nine+day, confirm(1), managed);
  assert.equal(plan(broad,nine+day,nav,managed).result.decision.reason, 'MANAGED_BLACKLISTED');
  reject(exact, nine+day, confirm(1), 'PROPOSAL_CONFLICT', managed);
  const acknowledged = apply(s, nine, proposal(s,'a.group.example'), managed);
  assert.deepEqual(acknowledged.vaultState.changes[0].managedExceptions, ['a.group.example']);
  const live = apply(acknowledged, nine+day, confirm(1), managed);
  assert.equal(plan(live,nine+day,nav,managed).result.decision.reason, 'WHITELISTED');
  assert.equal(core.evaluate('other.group.example',live.policy).outcome, 'GREYLIST');
});

test('settings replacement, restore and ordinary sites have separate clocks, identity and write scopes', () => {
  let s = apply(threeSites(), nine+10*minute, settings);
  const changed = { ...settings, candidateConfiguration: { ...configuration, journeyLimits: { lifetimeMs:1200, maxHops:4 } } };
  reject(s,nine+20*minute,changed,'PROPOSAL_CONFLICT');
  reject(s,nine+20*minute,{...changed,replaceId:1},'INVALID_OPERATION');
  s = apply(s,nine+20*minute,{...changed,replaceId:4});
  assert.equal(s.vaultState.changes.at(-1).readyAt,nine+20*minute+day);
  assert.deepEqual(s.vaultState.changes.slice(0,3),threeSites().vaultState.changes);
  reject(s,nine+20*minute,{ kind:'PROPOSE_RESTORE', basePolicyRevision:0, candidatePolicy: {
    whitelist: ['new.example'], blacklist: [] } },'PROPOSAL_CONFLICT');
  s = apply(s,nine+20*minute,{ kind:'PROPOSE_RESTORE', basePolicyRevision:0,
    candidatePolicy:{...s.policy, whitelist: [...s.policy.whitelist, 'new.example']} });
  const ready = nine + day + 20*minute;
  reject(s,ready,bulk(6,1),'INVALID_OPERATION');
  const updated = apply(s,ready,confirm(5));
  reject(updated,ready,settings,'CONFIGURATION_CHANGED');
  assert.equal(updated.policyRevision,0);
  assert.deepEqual(updated.configuration, changed.candidateConfiguration);
  const restored = apply(updated,ready,confirm(6));
  const result = apply(restored,ready,bulk(2,3,1));
  assert.deepEqual(result.policy.whitelist.toSorted(),['a.example','b.example','c.example','new.example','root.example']);
  assert.deepEqual(result.configuration, changed.candidateConfiguration);
  assert.deepEqual(result.vaultState.changes, []);
  reject(result,ready,proposal(s,'z.example'),'POLICY_CHANGED');
});

test('one bulk commit invalidates current requests, grants and Journeys exactly once', () => {
  let s = threeSites();
  const now = nine+10*minute;
  for (const host of ['visit.example','waiting.example'])
    s = apply(s,now,{kind:'START_ACCESS',target:{hostname:host}});
  s = apply(s,now+10,{kind:'CONFIRM_ACCESS',requestId:1});
  s = apply(s,now+10,{kind:'START_JOURNEY',root:{hostname:'root.example'},contextId:'tab'});
  const next = apply(s,nine+day+6*minute,bulk(1,2));
  assert.equal(next.policyRevision,1);
  assert.deepEqual(next.vaultState.applied.map(a=>a.policyRevision), [1,1]);
  assert.deepEqual(next.vaultState.changes,[s.vaultState.changes[2]]);
  assert.equal(next.journeyState.journeys[0].phase,'ENDED');
  assert.equal(next.journeyState.journeys[0].endReason,'POLICY_CHANGED');
  assert.deepEqual(next.accessState.grants,s.accessState.grants);
  reject(next,nine+day+6*minute,{kind:'CONFIRM_ACCESS',requestId:2},'POLICY_CHANGED');
  assert.equal(core.evaluateAccess('visit.example',{ policy:next.policy, policyRevision:next.policyRevision,
    state:next.accessState, now:nine+day+6*minute }).decision.reason,'POLICY_CHANGED');
});

test('strict command boundaries and malformed persisted changes fail closed', () => {
  const s = threeSites();
  for (const command of [bulk(),bulk(1,1),bulk(1,'2'),bulk(1,0),bulk(1,NaN),{...bulk(1,2),everything:true},
    { ...confirm(1), candidatePolicy: initial().policy },{...settings,replaceId:undefined},
    { ...proposal(s,'a.example'), readyAt:0 }, proposal(s,'a.example',{ submissionId:'https://abc.invalid' }),
    proposal(s,'a.example',{scopeHostnames:['a.example','a.example']}),
    proposal(s,'a.example',{scopeHostnames:['b.example']})]) {
    const result = plan(s,nine+day+6*minute,command);
    assert.equal(result.result.type,'REJECTED',JSON.stringify(command));
    assert.equal(result.candidateSnapshot,null);
  }
  for (const mutate of [
    (v) => { delete v.schema; }, (v) => { v.schema=3; }, (v) => { delete v.applied; },
    (v) => { v.nextProposalId=3; }, (v) => { v.changes[1].id=1; }, (v) => { v.changes.reverse(); },
    (_,a) => { a.confirmBy++; }, (_,a) => { a.readyAt--; }, (_,a) => { a.createdAt++; },
    (_,a) => { a.baseConfigurationRevision++; }, (_,a) => { a.basePolicyRevision++; },
    (_,a) => { a.submissionId='site_b'; }, (_,a) => { a.scopeHostnames.push('BAD_HOST'); },
    (_,a) => { a.after.whitelist.push('unreviewed.example'); }, (_,a) => { a.before.whitelist.push('a.example'); },
    (_,a) => { a.coverage.whitelistSubdomains.push('a.example'); }, (_,a) => { a.unrecognized=true; },
    (v) => { v.applied.push({proposalId:1,policyRevision:1,configurationRevision:0}); },
  ]) {
    const damaged = structuredClone(s);
    mutate(damaged.vaultState,damaged.vaultState.changes[0]);
    assert.equal(core.validateAtlasSnapshot(damaged).ok,false,String(mutate));
    assert.equal(plan(damaged,nine+day,confirm(1)).observationSnapshot,null,String(mutate));
  }
});

test('actual previous Vault schema migrates one intact batch with identity, stale guard and fixed deadlines', () => {
  const prior = initial();
  // Shape persisted by 0.4.5, including a previous confirmation and protected configuration.
  prior.policyRevision = 1;
  prior.vaultState = {
    pendingProposal: { id: 8, basePolicyRevision: 1, baseConfigurationRevision: 0,
      candidatePolicy:{ whitelist: ['a.example','b.example','root.example'], blacklist:['blocked.example'] },
      candidateConfiguration: configuration, createdAt: nine, readyAt: nine+day, confirmBy: nine+2*day },
    nextProposalId: 9, lastObservedAt: nine, policyRevision: 1,
    lastApplied: { proposalId:7, policyRevision:1, configurationRevision:0 },
  };
  assert.equal(core.validateAtlasSnapshot(prior).ok,false);
  const { snapshot } = core.migrateAtlasSnapshotV2(prior);
  assert.deepEqual(snapshot.vaultState, { ...prior.vaultState, changes: [], applied: [], schema: 2 });
  assert.equal(core.migrateAtlasSnapshotV2(snapshot).ok,false);
  assert.equal(core.migrateAtlasSnapshotV2({ ...prior, vaultState:{...prior.vaultState, schema:2} }).ok,false);
  assert.equal(core.migrateAtlasSnapshotV2({ ...prior, vaultState:{...prior.vaultState, pendingProposal:{} } }).ok,false);
  assert.equal(core.migrateAtlasSnapshotV2({ ...prior, journeyState:null }).ok,false);
  reject(snapshot,nine+day-1,confirm(8),'NOT_READY');
  reject(snapshot,nine+day,bulk(8),'INVALID_OPERATION');
  reject(snapshot,nine+day,proposal(snapshot,'a.example'),'PROPOSAL_CONFLICT');
  const more = apply(snapshot,nine,proposal(snapshot,'c.example'));
  const ready = apply(more,nine+day,confirm(8));
  assert.deepEqual(ready.policy,prior.vaultState.pendingProposal.candidatePolicy);
  assert.equal(ready.vaultState.lastApplied.proposalId,8);
  assert.deepEqual(apply(ready,nine+day,confirm(9)).policy.whitelist,['a.example','b.example','root.example','c.example']);
  const stale = core.migrateAtlasSnapshotV2({ ...prior, policyRevision:2 }).snapshot;
  reject(stale,nine+day,confirm(8),'POLICY_CHANGED');
  assert.equal(apply(stale,nine+day,cancel(8)).vaultState.pendingProposal,null);
  reject(snapshot,nine+2*day,confirm(8),'PROPOSAL_EXPIRED');
  const next = apply(snapshot,nine+2*day,{ kind:'PROPOSE_POLICY',candidatePolicy:prior.vaultState.pendingProposal.candidatePolicy });
  assert.equal(next.vaultState.pendingProposal.id,9);
  assert.equal(next.vaultState.pendingProposal.readyAt,nine+3*day);
});

let ownerSerial = 0;
async function open(repo, clock) {
  const owner = core.createAtlasController({ repository:repo, clock, configuration, ownerId:'owner_'+(++ownerSerial) });
  assert.equal((await owner.open()).status,'READY');
  return owner;
}
const fixed = time => ({ now:() => time });

test('second-window cancellation and competing replacements consume exactly what was visible', async () => {
  const repo = new FakeRepository(threeSites()), clock = fixed(nine+day+6*minute);
  const first = await open(repo,clock), second = await open(repo,clock);
  const ids = first.getView().snapshot.vaultState.changes.slice(0,2).map(c=>c.id);
  assert.equal((await second.handle(cancel(2))).type,'COMMITTED');
  const stale = await first.handle(bulk(...ids));
  assert.equal(stale.reason,'PROPOSAL_NOT_FOUND');
  assert.equal(repo.envelope.snapshot.policyRevision,0);
  const command = proposal(repo.envelope.snapshot,'d.example',{replaceId:1});
  assert.equal((await second.handle(command)).type,'COMMITTED');
  assert.equal((await first.handle(command)).reason,'PROPOSAL_NOT_FOUND');
  assert.deepEqual(repo.envelope.snapshot.vaultState.changes.map(c=>c.id),[3,4]);
  assert.equal((await first.handle(confirm(1))).reason,'PROPOSAL_NOT_FOUND');
  assert.equal((await first.handle(confirm(4))).reason,'NOT_READY');
});

test('one commit per bulk activation, atomic failure, duplicate click and both unknown outcomes without replay', async () => {
  for (const mode of ['success','failed','conflict','unknown-saved','unknown-lost']) {
    const s = threeSites(), repo = new FakeRepository(s);
    const owner = await open(repo,fixed(nine+day+6*minute));
    const baseline = repo.commits.length;
    if (mode === 'failed') repo.steps.push((r,db)=>db.fail(r));
    if (mode === 'conflict') repo.steps.push((r,db)=>{
      db.replace(apply(db.envelope.snapshot,nine+day+6*minute,cancel(2)));
      return db.apply(r);
    });
    if (mode.startsWith('unknown')) repo.steps.push((r,db)=>db.unknown(r,mode === 'unknown-saved'));
    const ids = [1,2], first = owner.handle({ kind:'CONFIRM_SITES', proposalIds:ids });
    ids.push(3);
    const reply = await first;
    assert.equal(reply.type,mode === 'success' ? 'COMMITTED':'BLOCKED');
    assert.equal(repo.commits.length,baseline+1);
    const saved = mode === 'success' || mode === 'unknown-saved';
    if (mode.startsWith('unknown')) {
      assert.equal(owner.getView().status,'RECONCILING');
      assert.equal(owner.getView().snapshot.policyRevision,0);
      assert.equal((await owner.handle(bulk(1,2))).type,'BLOCKED');
      repo.settle(owner.getView().pendingCommitId);
    }
    assert.equal((await owner.open()).status,'READY');
    const active = owner.getView().snapshot;
    assert.deepEqual(active.policy.whitelist,saved ? ['root.example','a.example','b.example']:s.policy.whitelist);
    assert.deepEqual(active.vaultState.applied.map(c=>c.proposalId),saved ? [1,2]:[]);
    assert.deepEqual(active.vaultState.changes.map(c=>c.id),saved ? [3] : mode === 'conflict' ? [1,3]:[1,2,3]);
    if (saved) assert.equal((await owner.handle(bulk(1,2))).reason,'ALREADY_COMMITTED');
    assert.equal(repo.commits.length,baseline+1);
  }
});

test('failed protected replacement preserves original IDs and clocks and is never published prematurely', async () => {
  const repo = new FakeRepository(threeSites()), owner = await open(repo,fixed(nine+20*minute));
  repo.steps.push((r,db)=>db.fail(r));
  const reply = await owner.handle(proposal(repo.envelope.snapshot,'d.example',{replaceId:1,submissionId:'replacement'}));
  assert.equal(reply.reason,'WRITE_FAILED');
  assert.deepEqual(repo.envelope.snapshot.vaultState.changes,threeSites().vaultState.changes);
  assert.deepEqual(owner.getView().snapshot.vaultState.changes,threeSites().vaultState.changes);
  const reopened = await open(repo,fixed(nine+day));
  assert.equal((await reopened.handle(confirm(1))).type,'COMMITTED');
});

test('review reports only the staged changes against the latest committed terms and never advances time', () => {
  const before = threeSites(), current = apply(before,nine+day+5*minute,confirm(2));
  const review = plan(current,nine+day+6*minute,{kind:'REVIEW_POLICY',proposalId:1});
  assert.equal(review.observationSnapshot,null);
  assert.equal(review.candidateSnapshot,null);
  assert.deepEqual(review.result.review.whitelist,{added:['a.example'],removed:[]});
  assert.equal(review.result.review.phase,'READY');
  assert.deepEqual(review.result.review.candidatePolicy.whitelist,['root.example','b.example','a.example']);
  assert.deepEqual(current.vaultState.changes,[before.vaultState.changes[0],before.vaultState.changes[2]]);
});

test('retired identities and edited-in-place terms cannot target an old button even after an external write', async () => {
  for (const action of ['reappear','rewrite']) {
    const s = threeSites(), repo = new FakeRepository(s);
    const clock = fixed(nine + day + 6*minute);
    const owner = await open(repo,clock);
    const forged = structuredClone(repo.envelope.snapshot);
    if (action === 'reappear') {
      assert.equal((await owner.handle(cancel(1))).type,'COMMITTED');
    } else {
      forged.vaultState.changes[0].scopeHostnames = ['other.example'];
      forged.vaultState.changes[0].after.whitelist = ['other.example'];
    }
    assert.equal(core.validateAtlasSnapshot(forged).ok,true);
    repo.replace(forged);
    assert.equal((await owner.handle(confirm(1))).reason,'STORAGE_ROLLBACK');
    assert.equal(repo.envelope.snapshot.policyRevision,0);
  }
});

test('exhaustion and stale settings never alter a deadline or produce an invalid candidate', () => {
  for (const patch of [
    { vaultState: { ...initial().vaultState, nextProposalId: Number.MAX_SAFE_INTEGER } },
    { policyRevision: Number.MAX_SAFE_INTEGER },
    { configurationRevision: Number.MAX_SAFE_INTEGER },
  ]) {
    const s = { ...initial(), ...patch };
    if (patch.vaultState) reject(s,nine,proposal(s,'a.example'),'ID_EXHAUSTED');
    else {
      const proposed = apply(s,nine,patch.policyRevision ? proposal(s,'a.example')
        : { ...settings,baseConfigurationRevision:s.configurationRevision });
      reject(proposed,nine+day,confirm(1),'REVISION_EXHAUSTED');
    }
  }
  reject(initial(), Number.MAX_SAFE_INTEGER,proposal(initial(),'a.example'),'TIME_OVERFLOW');
  const current = apply(initial(), nine, settings);
  const stale = { ...current, configurationRevision:1 };
  reject(stale,nine+day,confirm(1),'PROPOSAL_CONFLICT');
  assert.equal(apply(stale,nine+day,cancel(1)).vaultState.changes.length,0);
});

test('history and pending work stay bounded and ordered by issue and commit separately', () => {
  const entry = threeSites().vaultState.changes[0];
  const changes = Array.from({length:256},(_,i) => {
    const host = 'n' + i + '.example';
    return { ...entry,id:i+1,scopeHostnames:[host],after:{...entry.after,whitelist:[host]},submissionId:'s'+i };
  });
  const s = { ...initial(),vaultState:{...initial().vaultState, lastObservedAt:nine, changes, nextProposalId:257} };
  assert.equal(core.validateAtlasSnapshot(s).ok,true);
  reject(s,nine,proposal(s,'other.example'),'VAULT_FULL');
  const expired = apply(s,nine+2*day,proposal(s,'other.example'));
  assert.equal(expired.vaultState.changes.length,1);
  const applied = Array.from({length:1024},(_,i)=>({proposalId:i+1,policyRevision:i+1,configurationRevision:0}));
  const full = { ...initial(),policyRevision:1024,vaultState:{ ...initial().vaultState,
    applied,policyRevision:1024,nextProposalId:1025 } };
  const last = apply(full,nine,proposal(full,'x.example'));
  const next = apply(last,nine+day,confirm(1025));
  assert.equal(next.vaultState.applied.length,1024);
  assert.equal(next.vaultState.applied[0].proposalId,2);
  assert.equal(next.vaultState.applied.at(-1).proposalId,1025);
  reject(next,nine+day,confirm(1),'PROPOSAL_NOT_FOUND');
});

test('one multi-address edit freezes its explicit terms without retaining caller-owned arrays', () => {
  const s = initial();
  const op = proposal(s,'a.example',{
    scopeHostnames:['root.example','a.example','b.example'],
    candidatePolicy:{ whitelist:['a.example','b.example'], blacklist:['blocked.example','root.example'],
      whitelistSubdomains:['b.example'] }, submissionId:'multi',
  });
  const queued = apply(s,nine,op);
  op.scopeHostnames.push('later.example');
  op.candidatePolicy.whitelist[0]='later.example';
  const c = queued.vaultState.changes[0];
  assert.throws(()=>c.after.whitelist.push('other.example'), TypeError);
  assert.deepEqual(c.scopeHostnames,['a.example','b.example','root.example']);
  assert.deepEqual(c.after.whitelist,['a.example','b.example']);
  assert.equal(core.evaluate('a.example',queued.policy).outcome,'GREYLIST');
  assert.equal(core.evaluate('root.example',queued.policy).outcome,'ALLOW');
  const current = apply(queued,nine+day,confirm(1));
  assert.equal(core.evaluate('a.example',current.policy).outcome,'ALLOW');
  assert.equal(core.evaluate('later.example',current.policy).outcome,'GREYLIST');
  assert.equal(core.evaluate('child.b.example',current.policy).reason,'WHITELISTED_SCOPE');
  assert.equal(core.evaluate('root.example',current.policy).reason,'BLACKLISTED');
  assert.equal(current.policyRevision,1);
});
