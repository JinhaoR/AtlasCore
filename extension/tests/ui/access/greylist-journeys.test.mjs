import test from 'node:test';
import assert from 'node:assert/strict';
import { Node } from '../../support/ui-fixture.mjs';
import { initializeHomeGreylist } from '../../../dist/lib/ui/pages/access/access.js';

function fixture(t) {
  const previous=globalThis.document,roots=new Map(),commands=[],prepared=[],dismissed=[];
  class Element extends Node {
    querySelector(selector) {
      if (!selector.startsWith('#')) return super.querySelector(selector);
      return this.children.find(c => c.id === selector.slice(1)) ?? null;
    }
    closest(selector) {
      if (selector === '#' + this.id || selector === '.' + this.className) return this;
      return this.parentElement?.closest(selector) ?? null;
    }
    get isConnected() { return this.parentElement?.isConnected ?? roots.get(this.id) === this; }
  }
  const el=id=>{if(!roots.has(id)){const node=new Element();node.id=id;roots.set(id,node);}return roots.get(id);};
  const root=el('access-section');
  for(const id of ['pending-access-list','other-journeys','access-announcement','home-journeys-title','temporary-empty','temporary-title','temporary-unavailable','journeys-empty','journeys-unavailable','temporary-count','home-journeys-count'])root.append(el(id));
  globalThis.document={getElementById:el,createElement:tag=>new Element(tag),activeElement:null,body:new Element('body')};
  t.after(()=>{globalThis.document=previous;});
  let response={result:{type:'COMMITTED'}};
  const owner=initializeHomeGreylist(root,{send:async c=>{commands.push(c);return response;},prepare:c=>prepared.push(c),label:h=>h,dismiss:(...args)=>dismissed.push(args)});
  const view={controller:{status:'READY'},contexts:[],pendingAccess:[],temporaryAccess:[]};
  const row = () => el('pending-access-list').children[0];
  const button = (action, list = 'pending-access-list') => el(list).children[0]?.querySelector('.temporary-actions')
    .children.find(node => !node.hidden && node.dataset.action === action);
  return { owner, el, view, commands, prepared, dismissed, response: value => { response = value; }, button,
    status: () => row()?.querySelector('.access-status'), announcement: () => el('access-announcement').textContent };
}

test('the access page distinguishes empty lists from unavailable authority',t=>{
  const f=fixture(t);
  f.owner.render(f.view,50,false,'');
  assert.equal(f.el('temporary-empty').hidden,false);
  assert.equal(f.el('journeys-empty').hidden,false);
  assert.equal(f.el('temporary-unavailable').hidden,true);
  assert.equal(f.el('journeys-unavailable').hidden,true);
  f.view.controller.status='UNAVAILABLE';f.owner.render(f.view,50,false,'');
  assert.equal(f.el('temporary-empty').hidden,true);
  assert.equal(f.el('journeys-empty').hidden,true);
  assert.equal(f.el('temporary-unavailable').hidden,false);
  assert.equal(f.el('journeys-unavailable').hidden,false);
});

test('Journey controls retain context fencing, explicit end and renewal commands',t=>{
  const f=fixture(t),context={tabId:3,contextId:'journey-tab',navigationId:4,hostname:'root.example',
    journey:{id:9,rootHostname:'root.example',phase:'ACTIVE',expiresAt:200}};
  f.view.contexts=[context];f.owner.render(f.view,50,false,'3');
  const end=f.button('end-journey', 'other-journeys');
  assert.equal(f.el('journeys-empty').hidden,true);
  assert.match(end.className, /destructive/);
  assert.equal(end.textContent, 'End Journey');
  assert.match(f.el('other-journeys').textContent, /Journey expires in 0:01/);
  end.click();assert.deepEqual(f.commands.pop(),{kind:'CANCEL_JOURNEY',tabId:3});
  f.owner.render(f.view,60,true,'3');assert.equal(end.disabled,true);
  f.owner.render(f.view,70,false,'3');assert.equal(end,f.button('end-journey', 'other-journeys'));
  f.view.contexts=[];f.owner.render(f.view,80,false,'3');end.click();assert.equal(f.commands.length,0);
  context.journey.phase='ENDED';context.retry={destinationLabel:'Research',journeyId:9};
  f.view.contexts=[context];f.owner.render(f.view,90,false,'3');
  const retry=f.button('restart-journey', 'other-journeys');
  assert.equal(retry.textContent,'Start again');assert.equal(f.commands.length,0);
  retry.click();assert.deepEqual(f.commands.pop(),{kind:'RESTART_JOURNEY',tabId:3,journeyId:9});
});
test('waiting and ready present separate deadlines, keep Cancel focused and announce only the phase change', t => {
  const f = fixture(t);
  f.view.pendingAccess = [{ requestId: 7, hostnames: ['example.org', 'www.example.org'], readyAt: 30000, confirmBy: 90000 }];
  const before = structuredClone(f.view);
  f.owner.render(f.view, 0, false, '');
  const line = f.status(), cancel = f.button('cancel-request');
  assert.equal(line.tag, 'span');
  assert.equal(line.textContent, 'Confirmation available in 0:30');
  assert.equal(f.button('allow-access'), undefined);
  assert.equal(cancel.textContent, 'Cancel request');
  assert.match(cancel.className, /destructive/);
  cancel.click();
  assert.deepEqual(f.commands.pop(), { kind: 'CANCEL_ACCESS', requestId: 7 });
  cancel.focus();
  f.owner.render(f.view, 30000, false, '');
  assert.equal(line, f.status());
  assert.equal(line.textContent, 'Confirm within 1:00');
  const announcement = f.announcement();
  assert.match(announcement, /example.org.*Ready to confirm/);
  assert.doesNotMatch(announcement, /1:00/);
  const allow = f.button('allow-access');
  assert.equal(allow.textContent, 'Allow access');
  assert.doesNotMatch(allow.className, /secondary|destructive/);
  f.owner.render(f.view, 31000, false, '');
  assert.equal(line.textContent, 'Confirm within 0:59');
  assert.equal(f.announcement(), announcement);
  assert.equal(document.activeElement, cancel);
  assert.equal(cancel, f.button('cancel-request'));
  assert.equal(allow, f.button('allow-access'));
  assert.deepEqual(f.commands, []);
  allow.click();
  assert.deepEqual(f.commands, [{ kind: 'CONFIRM_ACCESS', requestId: 7 }]);
  assert.deepEqual(f.view, before);
  f.owner.render(f.view, 90000, false, '');
  assert.equal(f.status(), undefined);
  assert.equal(document.activeElement, f.el('temporary-title'));
  assert.match(f.announcement(), /Request ended/);
});

test('active access has a gated open action and a destructive end action with a fixed expiry', t => {
  const f = fixture(t);
  f.view.temporaryAccess = [{ requestId: 9, hostnames: ['example.org'], expiresAt: 120000 }];
  f.owner.render(f.view, 0, false, '');
  assert.equal(f.status().textContent, 'Access expires in 2:00');
  const end = f.button('end-access'), open = f.button('open-site');
  assert.equal(end.textContent, 'End access');
  assert.match(end.className, /destructive/);
  assert.equal(open.textContent, 'Open site');
  assert.match(open.className, /secondary/);
  end.click();
  assert.deepEqual(f.commands.pop(), { kind: 'END_ACCESS', requestId: 9 });
  open.click();
  assert.deepEqual(f.commands.pop(), { kind: 'OPEN_DESTINATION', url: 'https://example.org/' });
  assert.equal(f.view.temporaryAccess[0].expiresAt, 120000);
  f.owner.render(f.view, 120000, false, '');
  assert.equal(f.status(), undefined);
  assert.match(f.announcement(), /Access ended/);
});

test('when busy releases, recover a blurred action without stealing focus from a different target', t => {
  const f = fixture(t);
  f.view.pendingAccess = [{ requestId: 7, hostnames: ['example.org'], readyAt: 0, confirmBy: 60000 }];
  f.owner.render(f.view, 0, false, '');
  const cancel = f.button('cancel-request');
  cancel.focus();
  f.owner.render(f.view, 1000, true, '');
  document.body.focus();
  f.owner.render(f.view, 2000, false, '');
  assert.equal(document.activeElement, cancel);
  f.owner.render(f.view, 3000, true, '');
  f.el('temporary-title').focus();
  f.owner.render(f.view, 4000, false, '');
  assert.equal(document.activeElement, f.el('temporary-title'));
});

test('busy and unavailable authority disable inline permission actions without falling back to cached access',t=>{
  const f=fixture(t);f.view.pendingAccess=[{requestId:7,hostnames:['example.org'],readyAt:0,confirmBy:200}];
  f.owner.render(f.view,50,true,'');f.button('allow-access').click();assert.equal(f.commands.length,0);
  f.button('cancel-request').click();assert.equal(f.commands.length,0);
  f.view.controller.status='UNAVAILABLE';f.owner.render(f.view,50,false,'');assert.equal(f.el('temporary-unavailable').hidden,false);assert.equal(f.status(),undefined);
});
test('an intercepted site discloses prepared exact scope and never substitutes a missing context',t=>{
  const f=fixture(t),context={tabId:3,contextId:'one',navigationId:4,hostname:'example.org',latest:{type:'ASSESSMENT',decision:{outcome:'GREYLIST',reason:'UNLISTED'}},effect:'REMOVED',accessScope:null};
  f.view.contexts=[context];f.owner.render(f.view,50,false,'3');assert.deepEqual(f.prepared,[context]);assert.equal(f.status().textContent, 'Checking address…');assert.equal(f.button('request-access'), undefined);
  context.accessScope={status:'READY',id:'scope-one',hostnames:['example.org','www.example.org']};f.owner.render(f.view,50,false,'3');
  assert.match(f.el('pending-access-list').textContent,/example.org, www.example.org/);
  f.button('dismiss').click();assert.deepEqual(f.dismissed,[['one',4]]);assert.equal(f.commands.length,0);
  const old=f.button('request-access');old.click();assert.deepEqual(f.commands.pop(),{kind:'START_ACCESS',tabId:3,scopeId:'scope-one'});
  f.view.contexts=[];f.owner.render(f.view,50,false,'3');old.click();assert.equal(f.commands.length,0);assert.match(f.el('pending-access-list').textContent,/original tab has closed/);
});

test('cancelled prompt is detached only after acknowledged persistence, including its complete alias scope',async t=>{
  const f=fixture(t);
  f.view.contexts=[{tabId:3,contextId:'one',navigationId:4,hostname:'www.example.org'}];
  f.view.pendingAccess=[{requestId:7,hostnames:['example.org','www.example.org'],readyAt:100,confirmBy:200}];
  for(const response of [undefined,{result:{type:'BLOCKED',reason:'WRITE_FAILED'}},{result:{type:'BLOCKED',reason:'UNKNOWN_COMMIT'}},{result:{type:'REJECTED'}}]){
    f.response(response);f.owner.render(f.view,50,false,'3');f.button('cancel-request').click();await Promise.resolve();
    assert.deepEqual(f.dismissed,[]);assert.equal(f.el('pending-access-list').children.length,1);
  }
  f.response({result:{type:'COMMITTED'}});f.button('cancel-request').click();await Promise.resolve();assert.deepEqual(f.dismissed,[['one',4]]);
  f.view.pendingAccess=[];f.owner.render(f.view,50,false,'');assert.equal(f.el('pending-access-list').children.length,0);
});

test('ending access does not dismiss an unrelated selected site',async t=>{
  const f=fixture(t);f.view.contexts=[{tabId:3,contextId:'other',navigationId:4,hostname:'different.org',latest:{type:'ASSESSMENT',decision:{outcome:'ALLOW'}}}];
  f.view.temporaryAccess=[{requestId:9,hostnames:['example.org'],expiresAt:200}];
  f.owner.render(f.view,50,false,'3');f.button('end-access').click();await Promise.resolve();assert.deepEqual(f.dismissed,[]);
});
