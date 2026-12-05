import { angularValue, MODES } from './basis.mjs';

const TAU = 2*Math.PI;
const shellRadius = 0.68, shellWidth = 0.055;
const uniformFraction = 0.08;

function form(label, base, companion, ratio = 0, tilt = 0, phase = 0) {
  const norm = Math.hypot(1, ratio);
  const terms = [{ mode: base, coefficient: 1/norm, cosTilt: 1, sinTilt: 0, phase: 0 }];
  if (companion) {
    terms.push({ mode: companion, coefficient: ratio/norm,
      cosTilt: Math.cos(tilt), sinTilt: Math.sin(tilt), phase });
  }
  return { label, terms };
}

export const PACKETS = {
  'torus-pure': form('Torus', MODES.torus),
  torus: form('Living torus', MODES.torus, MODES.winding, 0.22, 25*Math.PI/180, 0.8),
  axial: form('Axial cloud', MODES.axial),
};

export const SETTINGS = {
  packet: 'torus', cycleDuration: 6, visualSpeed: 1, phaseColor: 0.72, glowStrength: 0.70,
  seed: 1943, quality: 'medium', particleCounts: { low: 18000, medium: 44000, high: 80000 },
};

export function cycleRate(settings) {
  return settings.visualSpeed / settings.cycleDuration;
}

function cumulative(density, start, end) {
  const table = new Float64Array(1025), width = (end-start)/(table.length-1);
  let previous = density(start);
  for (let i=1; i<table.length; i++) {
    const next = density(start + width*i);
    table[i] = table[i-1] + width*(previous+next)/2;
    previous = next;
  }
  return table;
}

function quantile(table, fraction) {
  let left = 0, right = table.length-1;
  const target = fraction * table[right];
  while (right-left > 1) {
    const middle = (left+right) >>> 1;
    if (table[middle] > target) right = middle;
    else left = middle;
  }
  return (left + (target-table[left])/(table[right]-table[left]))/(table.length-1);
}

// Give the angular rotor a common Gaussian thickness in 3D. This is a
// display envelope. Its radial probability includes the r² volume element.
const radialTable = cumulative(r => r*r*Math.exp(-0.5*((r-shellRadius)/shellWidth)**2), 0, 1);
function angularProposal(base, z) {
  return (1-uniformFraction)*base.polar(z)**2 + uniformFraction/(4*Math.PI);
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleCloud(settings = SETTINGS) {
  const packet = PACKETS[settings.packet];
  const count = settings.particleCounts[settings.quality];
  if (!packet || !Number.isSafeInteger(count) || count < 1) throw new RangeError('Choose a form and a positive sample count.');
  const base = packet.terms[0].mode, termCount = packet.terms.length;
  const polarTable = cumulative(z => angularProposal(base, z), -1, 1);
  const basis = new Float32Array(count*2*termCount), positions = new Float32Array(count*3);
  // Shuffle strata in the three independent probability coordinates. Free
  // jitter inside every cell breaks the curves a digit sequence projects
  // onto the rim. Lower tiers still use a prefix of exactly the same grains.
  const cells = 24, cellCount = cells**3, random = seededRandom(settings.seed);
  const order = Uint16Array.from({ length: cellCount }, (_,i) => i);
  for (let i=0; i<count; i++) {
    const index = i % cellCount, pick = index + Math.floor(random()*(cellCount-index));
    const cell = order[pick];
    order[pick] = order[index];
    order[index] = cell;
    const radius = quantile(radialTable, (cell % cells + random())/cells);
    const z = 2*quantile(polarTable, (Math.floor(cell/cells) % cells + random())/cells)-1;
    const phi = TAU*(Math.floor(cell/(cells*cells)) + random())/cells;
    const ring = Math.sqrt(Math.max(0, 1-z*z)), x = ring*Math.cos(phi), y = ring*Math.sin(phi);
    positions[3*i] = radius*x;
    positions[3*i+1] = radius*z;  // physical +z is display up
    positions[3*i+2] = -radius*y;
    // Both modes have the same radial envelope, so it cancels in ψ/√q.
    // The isotropic part of q keeps the estimate bounded near angular nodes.
    const correction = 1/Math.sqrt(angularProposal(base, z));
    for (let j=0; j<termCount; j++) {
      const [real, imaginary] = angularValue(packet.terms[j], x, y, z);
      const offset = 2*(i*termCount+j);
      basis[offset] = real*correction;
      basis[offset+1] = imaginary*correction;
    }
  }
  // Measured in each pair's own beat period, E_l−E_base is exactly 0 or 1
  // cycle. An angular rigid rotor has E_l = ℏ² l(l+1)/(2I).
  const harmonics = termCount === 1 ? Float64Array.of(0) : Float64Array.of(0, 1);
  return { count, positions, basis, termCount, aperture: 1, harmonics };
}
