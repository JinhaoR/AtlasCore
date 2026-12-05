import test from 'node:test';
import assert from 'node:assert/strict';
import { configurationFromDraft, timingDisplay, timingFields, timingValue } from '../../../dist/lib/ui/pages/settings/settings-model.js';

const draft = () => ({
  'access-wait': '1.001', 'access-window': '30', 'grant-duration': '600',
  'vault-wait': '1e2', 'vault-window': '20', 'journey-lifetime': '90', 'journey-hops': '4',
});

test('settings proposals retain exact millisecond terms for decimal and scientific input', () => {
  const input = draft();
  const before = structuredClone(input);
  const configuration = configurationFromDraft(input);
  assert.equal(configuration.accessTiming.waitMs, 1001);
  assert.equal(configuration.vaultTiming.waitMs, 100000);
  assert.equal(configuration.journeyLimits.maxHops, 4);
  assert.deepEqual(input, before);
  assert.equal(configurationFromDraft({ ...input, 'access-wait': '9007199254740.991' }).accessTiming.waitMs, Number.MAX_SAFE_INTEGER);
  assert.equal(configurationFromDraft({ ...input, 'access-wait': '0.0010' }).accessTiming.waitMs, 1);
  assert.equal(configurationFromDraft({ ...input, 'access-wait': '.001' }).accessTiming.waitMs, 1);
});

test('settings drafts cannot round fractional milliseconds or invalid bounds into a valid proposal', () => {
  for (const value of ['1.0005', '1000000000000.0001', '0.0004', '0', '-1', '', '.', 'Infinity', 'NaN', '9007199254740.992', '9007199254740992']) {
    assert.equal(configurationFromDraft({ ...draft(), 'access-wait': value }), null, value);
  }
  for (const value of ['0', '1.5', '4.0000000000000001', '-1', '', 'Infinity', '9007199254740992']) {
    assert.equal(configurationFromDraft({ ...draft(), 'journey-hops': value }), null, value);
  }
});

test('rendering existing settings preserves every millisecond when proposing an unchanged draft', () => {
  for (const [wait, unit] of [['0.001', 'seconds'], ['1.01', 'seconds'], ['60', 'minutes'], ['10800', 'hours'], ['172800', 'days'], ['9007199254740.991', 'seconds']]) {
    const values = Object.fromEntries(timingFields.map(field => [field.id, field.id === 'journey-hops' ? '4' : wait]));
    const configuration = configurationFromDraft(values);
    const amounts = {}, units = {};
    for (const field of timingFields) {
      const displayed = timingDisplay(field, configuration);
      amounts[field.id] = displayed.amount;
      if (field.id !== 'journey-hops') {
        assert.equal(displayed.unit, unit);
        units[field.id] = displayed.unit;
      }
    }
    assert.deepEqual(configurationFromDraft(amounts, units), configuration);
  }
});

test('changing units preserves equivalent durations and rejects fractional milliseconds', () => {
  for (const [amount, unit] of [['86400', 'seconds'], ['1440', 'minutes'], ['24', 'hours'], ['1', 'days']]) {
    assert.equal(timingValue(amount, unit), 86_400_000);
  }
  assert.equal(timingValue('0.00005', 'minutes'), 3);
  assert.equal(timingValue('1.00005', 'minutes'), 60_003);
  assert.equal(timingValue('0.0009765625', 'days'), 84_375);
  assert.equal(timingValue('1.' + '0'.repeat(10000), 'minutes'), 60_000);
  assert.ok(Number.isNaN(timingValue('1e-8', 'days')));
  assert.ok(Number.isNaN(timingValue('0.00000000001', 'hours')));
});
