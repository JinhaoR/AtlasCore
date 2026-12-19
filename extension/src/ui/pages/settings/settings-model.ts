import { evaluateMany, readConfiguration, type AtlasConfiguration, type Policy } from '@atlas/core';

/** Read-only settings summary, never authorization or command preparation.
 * Key by complete contents: observation identities may change without new terms,
 * and a mutable caller must not retain stale display information. */
export function createPresetCoverage(hostnames: readonly string[]): (policy: Policy | undefined) => readonly string[] {
  const terms = Object.freeze([...hostnames]);
  let key: string | undefined, missing: readonly string[] = terms;
  return policy => {
    const nextKey = JSON.stringify(policy);
    if (nextKey === key) return missing;
    key = nextKey;
    const decisions = policy && evaluateMany(terms.map(hostname => ({ hostname })), policy);
    missing = decisions ? Object.freeze(terms.filter((_, i) => decisions[i]!.outcome !== 'ALLOW')) : terms;
    return missing;
  };
}

function seconds(milliseconds: number): string {
  const digits = String(milliseconds);
  const whole = digits.length > 3 ? digits.slice(0, -3) : '0';
  const fraction = digits.slice(-3).padStart(3, '0').replace(/0+$/, '');
  return fraction === '' ? whole : `${whole}.${fraction}`;
}

export const durationUnits = { seconds: 1000, minutes: 60_000, hours: 3_600_000, days: 86_400_000 } as const;
export type DurationUnit = keyof typeof durationUnits;

export const timingFields = [
  { id: 'access-wait', label: 'Temporary access wait', value: (config: AtlasConfiguration) => config.accessTiming.waitMs },
  { id: 'access-window', label: 'Temporary access time to confirm', value: (config: AtlasConfiguration) => config.accessTiming.confirmationWindowMs },
  { id: 'grant-duration', label: 'Access duration', value: (config: AtlasConfiguration) => config.accessTiming.grantDurationMs },
  { id: 'vault-wait', label: 'Vault wait', value: (config: AtlasConfiguration) => config.vaultTiming.waitMs },
  { id: 'vault-window', label: 'Vault time to confirm', value: (config: AtlasConfiguration) => config.vaultTiming.confirmationWindowMs },
  { id: 'journey-lifetime', label: 'Journey time limit', value: (config: AtlasConfiguration) => config.journeyLimits.lifetimeMs },
  { id: 'journey-hops', label: 'Maximum steps', value: (config: AtlasConfiguration) => config.journeyLimits.maxHops },
] as const;

type TimingField = typeof timingFields[number];
export type TimingFieldId = TimingField['id'];
export type TimingDraft = Readonly<Record<TimingFieldId, string>>;
export type TimingUnits = Partial<Record<TimingFieldId, DurationUnit>>;

export function timingDisplay(field: TimingField, config: AtlasConfiguration) {
  const value = field.value(config);
  if (field.id === 'journey-hops') return { amount: String(value), unit: 'hops' } as const;
  for (const unit of ['days', 'hours', 'minutes'] as const) {
    if (value % durationUnits[unit] === 0) return { amount: String(value / durationUnits[unit]), unit };
  }
  return { amount: seconds(value), unit: 'seconds' } as const;
}

export function timingLabel(field: TimingField, config: AtlasConfiguration): string {
  const { amount, unit } = timingDisplay(field, config);
  const label = unit === 'hops' ? 'steps' : unit;
  return `${amount} ${amount === '1' ? label.slice(0, -1) : label}`;
}

export function settingsCopy(config: AtlasConfiguration): string {
  return timingFields.map(field => `${field.label}: ${timingLabel(field, config)}`).join(' · ');
}

/** Multiply the decimal as digits before moving its decimal point. A fraction
 * of a millisecond must never round into a valid protected proposal. */
export function timingValue(value: string, unit: DurationUnit | 'hops'): number {
  const parts = value.trim().match(/^\+?(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
  if (!parts) return NaN;
  const fraction = parts[2] ?? '';
  const digits = (parts[1] ?? '') + fraction;
  if (!digits || (unit !== 'hops' && !Object.hasOwn(durationUnits, unit))) return NaN;
  const nonzero = digits.replace(/^0+/, '');
  if (!nonzero) return 0;
  const significant = nonzero.replace(/0+$/, '');
  const shift = Number(parts[3] ?? 0) - fraction.length + nonzero.length - significant.length;
  // A day has at most ten factors of 2 or 5. Multiplication by any offered
  // unit can therefore cancel at most ten trailing decimal places here.
  if (shift < -10 || shift > 15 || significant.length + shift > 16) return NaN;
  const product = String(BigInt(significant) * BigInt(unit === 'hops' ? 1 : durationUnits[unit]));
  const point = product.length + shift;
  if (point <= 0 || point > 16 || /[1-9]/.test(product.slice(point))) return NaN;
  const result = Number(product.slice(0, point).padEnd(point, '0'));
  return Number.isSafeInteger(result) ? result : NaN;
}

export function configurationFromDraft(draft: TimingDraft, units: TimingUnits = {}): AtlasConfiguration | null {
  const milliseconds = (id: TimingFieldId): number => timingValue(draft[id], units[id] ?? 'seconds');
  return readConfiguration({
    accessTiming: { waitMs: milliseconds('access-wait'), confirmationWindowMs: milliseconds('access-window'), grantDurationMs: milliseconds('grant-duration') },
    vaultTiming: { waitMs: milliseconds('vault-wait'), confirmationWindowMs: milliseconds('vault-window') },
    journeyLimits: { lifetimeMs: milliseconds('journey-lifetime'), maxHops: timingValue(draft['journey-hops'], 'hops') },
  });
}
