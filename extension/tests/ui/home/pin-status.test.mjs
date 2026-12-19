import test from 'node:test';
import assert from 'node:assert/strict';
import { pinAccessStatus, pinAccessStatuses } from '../../../dist/lib/ui/pages/home/pin-status.js';
import { fixture } from '../../support/fixture.mjs';

test('pin labels retain acknowledged access during housekeeping, but never during unavailable authority', async t => {
  const f = await fixture(t), controller = f.controller.getView();
  const view = { controller, temporaryAccess: [], pendingAccess: [] };
  const hostname = controller.snapshot.policy.whitelist[0];
  assert.ok(hostname);
  assert.equal(pinAccessStatus(view, `https://${hostname}/`, 100), 'Allowed');
  for (const status of ['LOADING', 'COMMITTING']) {
    assert.equal(pinAccessStatus({ ...view, controller: { ...controller, status } }, `https://${hostname}/`, 100), 'Allowed');
    assert.equal(pinAccessStatus({ ...view, controller: { ...controller, status, snapshot: null } }, `https://${hostname}/`, 100), 'Access unverified');
  }
  for (const status of ['UNAVAILABLE', 'RECONCILING', 'UNINITIALIZED'])
    assert.equal(pinAccessStatus({ ...view, controller: { ...controller, status } }, `https://${hostname}/`, 100), 'Access unverified');
});

test('pin presentation retains exact temporary deadlines, current policy precedence and no automatic permission', async t => {
  const f = await fixture(t), controller = f.controller.getView(), before = structuredClone(controller);
  const view = { controller, temporaryAccess: [{ hostnames: ['unknown.example'], expiresAt: 200 }], pendingAccess: [] };
  assert.equal(pinAccessStatus(view, 'https://unknown.example/path', 199), 'Temporary access');
  assert.equal(pinAccessStatus(view, 'https://unknown.example/path', 200), 'No saved access rule · checked when opened');
  assert.equal(pinAccessStatus(view, 'https://other.unknown.example/path', 199), 'No saved access rule · checked when opened');
  const blocked = { ...view, controller: { ...controller, snapshot: { ...controller.snapshot, policy: { whitelist: [], blacklist: ['unknown.example'] } } } };
  assert.equal(pinAccessStatus(blocked, 'https://unknown.example/path', 199), 'Blocked');
  assert.deepEqual(controller, before);
});

test('one policy validation per pin batch, preserving order and rechecking the next render', () => {
  let reads = 0;
  const policy = {
    get whitelist() { reads++; return ['allowed.example']; },
    whitelistSubdomains: ['scope.example'], blacklist: ['blocked.scope.example'],
  };
  const view = {
    controller: { status: 'READY', snapshot: { policy } },
    temporaryAccess: [{ hostnames: ['temporary.example', 'blocked.scope.example'], expiresAt: 200 }],
    pendingAccess: [{ hostnames: ['pending.example'], confirmBy: 200 }],
  };
  const urls = ['https://temporary.example/page', 'https://allowed.example/', 'https://blocked.scope.example/',
    'https://child.scope.example/', 'https://pending.example/', 'https://allowed.example/'];
  assert.deepEqual(pinAccessStatuses(view, [], 199), []);
  assert.equal(reads, 0);
  assert.deepEqual(pinAccessStatuses(view, urls, 199), ['Temporary access', 'Allowed', 'Blocked',
    'Domain rule · safety checks apply', 'Access request in progress', 'Allowed']);
  assert.equal(reads, 1);
  policy.blacklist.push('allowed.example');
  const expired = 'No saved access rule · checked when opened';
  assert.deepEqual(pinAccessStatuses(view, urls, 200), [expired, 'Blocked', 'Blocked',
    'Domain rule · safety checks apply', expired, 'Blocked']);
  assert.equal(reads, 2);
  view.controller.status = 'UNAVAILABLE';
  assert.deepEqual(pinAccessStatuses(view, urls, 200), urls.map(() => 'Access unverified'));
});
