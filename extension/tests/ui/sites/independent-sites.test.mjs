import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '@atlas/core';
import { readDestinationWorkspace } from '../../../dist/lib/ui/destinations/draft-storage.js';
import { initializeSites } from '../../../dist/lib/ui/pages/sites/sites-page.js';
import { sitesFixture, metadataKey, original } from '../../support/ui-fixture.mjs';

async function add(f, host, pin = false) {
  f.el('add-site').click();
  f.el('site-hostname').value = host;
  f.el('site-hostname').fire('input');
  f.el('site-name').value = 'My ' + host;
  f.el('site-name').fire('input');
  f.el('site-pin').checked = pin;
  f.el('site-pin').fire('input');
  await f.stage();
}
const changes = f => f.controller.getView().snapshot.vaultState.changes.filter(x => x.kind === 'SITE');

test('three direct additions leave Sites in place and settle only the exact confirmed names and pins', async t => {
  const f = await sitesFixture(t);
  let navigations = 0;
  f.settings.vault = () => ++navigations;
  await add(f, 'a.example', true);
  assert.equal(f.sites.view(), 'browse');
  assert.equal(f.el('add-site').disabled, false);
  assert.equal(f.sites.session().value.draft, null);
  const a = changes(f)[0];
  f.clock.time++;
  await add(f, 'b.example', true); await add(f, 'c.example', true);
  assert.equal(f.proposals(), 3); assert.equal(navigations, 0);
  assert.equal(changes(f)[0].readyAt, a.readyAt);
  assert.equal(evaluate('a.example', f.controller.getView().snapshot.policy).outcome, 'GREYLIST');
  assert.deepEqual(f.sites.metadata(), [original]); assert.deepEqual(f.settings.pins(), []);
  const [,b,c] = changes(f);
  await f.firefox.send({kind:'CANCEL_POLICY', proposalId:c.id});
  f.clock.time = b.readyAt;
  await f.firefox.send({kind:'CONFIRM_POLICY', proposalId:b.id}); await f.flush();
  assert.deepEqual(f.sites.metadata().map(m=>m.label), ['Original','My b.example']);
  assert.deepEqual(f.settings.pins(), ['host:b.example']);
  await f.firefox.send({kind:'CONFIRM_POLICY', proposalId:a.id}); await f.flush();
  assert.deepEqual(f.sites.metadata().map(m=>m.label), ['Original','My b.example','My a.example']);
  assert.deepEqual(f.settings.pins(), ['host:b.example','host:a.example']);
  assert.deepEqual(f.sites.session().value.sites, []);
});

test('a failed display save survives restart and cannot resubmit a protected change', async t => {
  const f = await sitesFixture(t);
  await add(f, 'research.example', true);
  const [a] = changes(f);
  f.mode('FAIL'); f.clock.time = a.readyAt;
  await f.firefox.send({kind:'CONFIRM_POLICY', proposalId:a.id}); await f.flush();
  assert.equal(f.sites.session().value.sites[0].phase,'APPLYING');
  f.mode('OK');
  for (const listener of window.listeners.pagehide ?? []) listener();
  f.clearHandlers();
  const reopened = initializeSites(f.el('sites-section'),f.settings);
  await reopened.initialized; await f.flush(reopened); reopened.render(true);
  assert.deepEqual(reopened.metadata(),[original]);
  f.el('retry-site-details').click(); await f.flush(reopened);
  assert.equal(JSON.parse(f.saved.get(metadataKey)).destinations.at(-1).label,'My research.example');
  assert.equal(f.proposals(),1); assert.deepEqual(f.settings.pins(),['host:research.example']);
});

test('acknowledges the current address, date and action after one submission even on double activation', async t => {
  const f = await sitesFixture(t);
  f.el('add-site').click();
  const address = f.el('site-hostname');
  address.value = 'https://Research.Example:8443/work/item?query=discard';
  address.fire('input'); address.fire('change');
  assert.equal(address.value,'research.example');
  assert.match(f.el('site-address-note').textContent, /all pages and ports on research.example/);
  assert.equal(f.el('site-address-note').hidden, false);
  assert.equal(f.el('site-name').placeholder,'research.example');
  f.el('site-form').fire('submit');
  f.el('site-form').fire('submit');
  await f.flush(); f.sites.render(true);
  assert.equal(f.proposals(),1);
  assert.equal(f.el('sites-feedback').hidden,false);
  assert.match(f.el('sites-feedback').textContent,/research.example added to Vault\. Confirm from .+\d/);
  assert.equal(f.el('sites-status').hidden,true);
  assert.equal(f.el('sites-pending').hidden,false);
  assert.equal(f.el('review-destination-draft').hidden,true);
  assert.equal(f.sites.session().value.version,2);
  assert.doesNotMatch(JSON.stringify(await f.raw.load()), /query=discard/);
});

test('repeating an addition preserves the first name and wait, and only explicit Edit can change them', async t => {
  const f = await sitesFixture(t);
  await add(f,'draft.example');
  const [first] = changes(f);
  f.clock.time++;
  await add(f,'draft.example', true);
  assert.equal(f.proposals(),1);
  assert.equal(f.sites.session().value.sites[0].change.after.pinned,false);
  assert.match(f.el('sites-feedback').textContent,/already in Vault/);
  f.sites.editPending(first.id);
  f.el('site-name').value = 'New name'; f.el('site-name').fire('input');
  f.el('site-pin').checked = true; f.el('site-pin').fire('input');
  await f.stage();
  assert.equal(f.sites.session().value.draft,null);
  assert.equal(f.sites.session().value.sites[0].change.after.metadata.label,'New name');
  assert.deepEqual(changes(f),[first]);
  f.sites.editPending(first.id); f.access('BLACKLIST');
  f.commandMode('FAIL'); await f.stage();
  assert.deepEqual(changes(f),[first]);
  assert.equal(f.sites.session().value.sites.length,1);
  assert.equal(f.sites.session().value.draft.editor.access,'BLACKLIST');
  assert.equal(f.sites.view(),'detail');
  f.commandMode('OK'); await f.stage();
  const [replacement] = changes(f);
  assert.notEqual(replacement.id,first.id);
  assert.ok(replacement.readyAt > first.readyAt);
  assert.deepEqual(replacement.after.blacklist, ['draft.example']);
  assert.deepEqual(f.sites.session().value.sites.map(s=>s.proposalId),[replacement.id]);
  await f.confirm();
  assert.equal(f.sites.metadata().at(-1).label,'New name');
  assert.deepEqual(f.settings.pins(),[]);
});

for (const mode of ['UNKNOWN_BEFORE','UNKNOWN_AFTER']) {
  test(mode + ' preserves the unfinished input until explicit verification without replay',async t=>{
    const f = await sitesFixture(t);
    f.commandMode(mode);
    await add(f,'waiting.example',true);
    assert.equal(f.sites.session().value.sites[0].phase,'PREPARED');
    assert.equal(f.sites.session().value.draft.editor.hostname,'waiting.example');
    assert.equal(f.el('propose-site').disabled,true);
    f.el('keep-site-edit').click(); await f.flush(); f.sites.render(true);
    assert.equal(f.el('verify-site-save').hidden,false);
    f.commandMode('OK'); f.el('verify-site-save').click(); await f.flush(); f.sites.render(true);
    assert.equal(f.proposals(),1);
    assert.equal(f.el('verify-site-save').hidden,true);
    if (mode === 'UNKNOWN_BEFORE') {
      assert.equal(changes(f).length,0);
      assert.equal(f.sites.session().value.draft.editor.hostname,'waiting.example');
      assert.equal(f.el('resume-destination-editor').hidden,false);
    } else {
      assert.equal(f.sites.session().value.draft,null);
      assert.equal(f.sites.session().value.sites[0].proposalId,changes(f)[0].id);
      await f.confirm(); assert.deepEqual(f.settings.pins(),['host:waiting.example']);
    }
  });
}

test('bulk confirms only requested sites, respects newer metadata and retires expiry while closed', async t=>{
  const f = await sitesFixture(t);
  await add(f,'a.example',true); await add(f,'b.example',true); await add(f,'c.example',true);
  const [a,b,c] = changes(f);
  const newer = { ...original,id:'host:a.example',label:'Elsewhere',primaryHostname:'a.example',hostnames:['a.example'] };
  f.saved.set(metadataKey,JSON.stringify({ version:1,destinations:[original,newer],pending:null }));
  f.clock.time = b.readyAt;
  const response = await f.firefox.send({kind:'CONFIRM_SITES',proposalIds:[b.id,a.id]});
  assert.equal(response.result.type,'COMMITTED'); await f.flush();
  assert.deepEqual(f.sites.metadata().map(s=>s.label),['Original','Elsewhere','My b.example']);
  assert.deepEqual(f.settings.pins(),['host:b.example']);
  assert.equal(f.sites.session().value.sites.find(s=>s.proposalId===a.id).phase,'APPLYING');
  for (const listener of window.listeners.pagehide ?? []) listener();
  f.clearHandlers();
  f.clock.time = c.confirmBy;
  await f.controller.handle({kind:'OBSERVE_TIME'});
  const reopened = initializeSites(f.el('sites-section'),f.settings);
  await reopened.initialized; await f.flush(reopened); reopened.render(true);
  assert.deepEqual(reopened.session().value.sites.map(s=>s.proposalId),[a.id]);
  f.el('keep-site-details').click(); await f.flush(reopened);
  assert.equal(reopened.session().value.sites.length,0);
  assert.deepEqual(f.settings.pins(),['host:b.example']);
  assert.equal(f.proposals(),3);
});

test('a recovered waiting batch keeps its display receipt while a new site starts its own wait', async t=>{
  const f = await sitesFixture(t);
  const prior = await priorBatch(f);
  f.clock.time++;
  await add(f,'new.example');
  assert.equal(changes(f).length,1);
  assert.deepEqual(f.sites.session().value.receipt,prior);
  const [submitted] = changes(f);
  await f.confirm();
  assert.equal(f.sites.metadata().at(-1).label,'Legacy');
  assert.deepEqual(changes(f),[submitted]);
  await f.confirm();
  assert.deepEqual(f.sites.metadata().map(s=>s.label),['Original','Legacy','My new.example']);
});

test('an unrelated confirmation and its pin cannot strand an unfinished addition', async t=>{
  const f = await sitesFixture(t);
  await add(f,'first.example',true);
  f.el('add-site').click();
  f.el('site-hostname').value = 'next.example'; f.el('site-hostname').fire('input');
  await f.flush(); await f.confirm();
  assert.deepEqual(f.settings.pins(),['host:first.example']);
  assert.equal(f.el('site-hostname').value,'next.example');
  await f.stage();
  assert.equal(f.proposals(),2); assert.equal(changes(f)[0].after.whitelist[0],'next.example');
  await f.confirm();
  assert.equal(f.sites.metadata().at(-1).label,'next.example');
});

test('failure to retain the acknowledgement keeps input available for verification without another proposal',async t=>{
  const f = await sitesFixture(t);
  const send = f.settings.propose;
  f.settings.propose = async command=>{
    const response = await send(command);
    if (command.kind === 'PROPOSE_SITE') f.draftMode('FAILED');
    return response;
  };
  await add(f,'kept.example');
  assert.equal(f.proposals(),1);
  assert.equal(f.sites.view(),'detail');
  assert.equal(f.sites.session().value.draft.editor.hostname,'kept.example');
  assert.equal(f.sites.session().value.sites[0].phase,'PREPARED');
  f.el('keep-site-edit').click(); await f.flush();
  f.draftMode('OK'); f.el('retry-destination-draft').click(); await f.flush(); f.sites.render(true);
  f.el('verify-site-save').click(); await f.flush();
  assert.equal(f.sites.session().value.sites[0].phase,'PROPOSED');
  assert.equal(f.proposals(),1);
});

async function priorBatch(f) {
  const old = { ...original, id:'host:old.example',primaryHostname:'old.example',hostnames:['old.example'],label:'Legacy' };
  await f.recover(old.id,{metadata:old,classification:'WHITELIST',pinned:false});
  await f.submit();
  const prior = structuredClone(f.sites.session().value.receipt);
  assert.equal(prior.phase,'PROPOSED');
  assert.equal(f.sites.session().value.version,1);
  return prior;
}

async function restartSites(f) {
  for (const listener of window.listeners.pagehide ?? []) listener();
  f.clearHandlers();
  const reopened = initializeSites(f.el('sites-section'),f.settings);
  await reopened.initialized; await f.flush(reopened); reopened.render(true);
  return reopened;
}

test('direct display save preserves a waiting 0.4.5 batch, its confirmation and both sets of names',async t=>{
  const f = await sitesFixture(t), prior = await priorBatch(f);
  f.edit(); f.el('site-name').value = 'New display'; f.el('site-name').fire('input');
  await f.stage();
  assert.equal(f.sites.metadata()[0].label,'New display');
  assert.deepEqual(f.sites.session().value.receipt,prior);
  const reopened = await restartSites(f);
  const batch = f.controller.getView().snapshot.vaultState.pendingProposal;
  assert.equal(batch.id,prior.proposalId);
  f.clock.time = batch.readyAt;
  await f.firefox.send({kind:'CONFIRM_POLICY',proposalId:batch.id}); await f.flush(reopened);
  assert.deepEqual(reopened.metadata().map(s=>s.label),['New display','Legacy']);
  assert.equal(f.proposals(),1);
});

for (const action of ['DISPLAY','REMOVAL']) {
  test(action + ' can resume after restart alongside a waiting legacy batch and its cancellation',async t=>{
    const f = await sitesFixture(t), prior = await priorBatch(f);
    f.mode('FAIL');
    if (action === 'DISPLAY') {
      f.edit(); f.el('site-name').value = 'Retried'; f.el('site-name').fire('input'); await f.stage();
    } else {
      f.el('sites-list').children.find(n=>n.dataset.destinationId===original.id).children[1].click();
      f.el('remove-site').click(); await f.flush();
      assert.equal(f.removals(),1);
      assert.equal(evaluate('root.example',f.controller.getView().snapshot.policy).outcome,'GREYLIST');
    }
    const saved = (await f.raw.load()).value;
    assert.equal(saved.receipt.kind,action);
    assert.equal(saved.receipt.phase,'APPLYING');
    assert.deepEqual(saved.parkedLegacy,prior);
    assert.equal(readDestinationWorkspace({...saved,parkedLegacy:{...prior,phase:'DONE'}}),null);
    assert.equal(readDestinationWorkspace({...saved,parkedLegacy:{...prior,candidatePolicy:{whitelist:[],blacklist:[]}}}),null);
    f.mode('OK');
    const reopened = await restartSites(f);
    assert.equal(reopened.frozenReceipt(prior.proposalId).proposalId,prior.proposalId);
    f.el('retry-site-save').click(); await f.flush(reopened); reopened.render(true);
    assert.deepEqual(reopened.session().value.receipt,prior);
    assert.equal(reopened.session().value.parkedLegacy,undefined);
    assert.deepEqual(reopened.metadata().map(s=>s.label),action==='DISPLAY'?['Retried']:[]);
    const batch = f.controller.getView().snapshot.vaultState.pendingProposal;
    if (action==='REMOVAL') {
      f.clock.time = batch.readyAt;
      const response = await f.firefox.send({kind:'CONFIRM_POLICY',proposalId:batch.id});
      assert.equal(response.result.type,'REJECTED');
    }
    await f.firefox.send({kind:'CANCEL_POLICY',proposalId:batch.id}); await f.flush(reopened); reopened.render(true);
    assert.equal(f.el('add-site').disabled,false);
    assert.equal(f.el('sites-pending').hidden,true);
    assert.equal(f.proposals(),1);
    assert.equal(f.removals(),action==='DISPLAY'?0:1);
  });
}

test('a different legacy confirmation during display recovery retains both edits without replay',async t=>{
  const f = await sitesFixture(t);
  await priorBatch(f);
  f.mode('FAIL'); f.edit();
  f.el('site-name').value = 'Retried'; f.el('site-name').fire('input'); await f.stage();
  const batch = f.controller.getView().snapshot.vaultState.pendingProposal;
  f.clock.time = batch.readyAt;
  await f.firefox.send({kind:'CONFIRM_POLICY',proposalId:batch.id});
  f.mode('OK');
  const reopened = await restartSites(f);
  f.el('retry-site-save').click(); await f.flush(reopened); reopened.render(true);
  assert.deepEqual(reopened.metadata().map(s=>s.label),['Retried','Legacy']);
  assert.equal(f.el('add-site').disabled,false);
  assert.equal(f.proposals(),1);
});
