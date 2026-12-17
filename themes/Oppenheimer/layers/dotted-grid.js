import { generator, grain, halo, clamp } from './deposition.js';

// Same plate, pitch, falloff and low corner lights as background-preview.
// Scale affects the lattice. Paper grain has its own size in screen pixels.
export const settings = { x: 0, y: 0, scale: 100, size: 94, density: 100,
  contrast: 88, variation: 92, core: 112, halo: 14, radius: 4, opacity: 100 };
const cell = 154, intervals = 11;
const seed = 1942;

// Wrap each noise lattice over a single tile, including the neighbours
// sampled at its right and bottom edges. Only the tooth repeats, not the grid.
function field(seed, pitch, side) {
  const rand = generator(seed);
  const cells = Math.round(side / pitch), columns = cells + 1;
  const samples = new Float32Array(columns * columns);
  for (let j = 0; j < cells; ++j) {
    const start = j * columns;
    for (let i = 0; i < cells; ++i) samples[start + i] = rand();
    samples[start + cells] = samples[start];
  }
  samples.copyWithin(cells * columns, 0, columns);
  return (x, y) => {
    x *= cells / side;
    y *= cells / side;
    const i = Math.floor(y) * columns + Math.floor(x), a = x % 1, b = y % 1;
    return (1 - b) * (samples[i] * (1 - a) + samples[i + 1] * a)
      + b * (samples[i + columns] * (1 - a) + samples[i + columns + 1] * a);
  };
}

function surface(ctx, width, height, s) {
  const side = 448;
  const tile = document.createElement('canvas');
  tile.width = tile.height = Math.round(side * Math.min(devicePixelRatio, 2));
  const paper = tile.getContext('2d');
  const plate = paper.createImageData(tile.width, tile.height);
  const speck = field(seed, 1.08 * s.size / 100, side);
  const clusters = field(seed + 11, 3.35 * s.size / 100, side);
  const patches = field(seed + 51, 89, side);
  const fleck = generator(seed + 97);
  const strength = s.contrast / 100, variation = s.variation / 100;
  let i = 0;
  for (let row = 0; row < plate.height; ++row) {
    const y = row * side / plate.height;
    for (let col = 0; col < plate.width; ++col) {
      const x = col * side / plate.width;
      const patch = clamp(.64 + (patches(x, y) - .5) * 1.25 * variation);
      const clump = clusters(x, y) - .5;
      const tooth = speck(x, y) - .48 + clump * .65 + (fleck() - .5) * .28;
      const amount = clamp(.18 + .82 * (patch + clump * .56 * variation));
      const mark = fleck() < s.density / 130 ? strength * amount * tooth : 0;
      const light = mark > 0;
      plate.data[i++] = light ? 58 : 2;
      plate.data[i++] = light ? 43 : 1;
      plate.data[i++] = light ? 31 : 1;
      plate.data[i++] = Math.abs(mark) * (light ? 156 : 364);
    }
  }
  paper.putImageData(plate, 0, 0);
  ctx.save();
  const pattern = ctx.createPattern(tile, 'repeat');
  pattern.setTransform(new DOMMatrix().scale(side / tile.width));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

// Interpolate the original bottom mask, then add the two edge masks.
function fade(x, y) {
  const z = 1 - y;
  const rise = z < .36 ? .6 - .133 * z / .36 :
    z < .6 ? .467 - .4 * (z - .36) / .24 : .067 * clamp((.9 - z) / .3);
  const edge = clamp(1 - Math.hypot(Math.min(x, 1 - x) / .46, z / .78)) * .667;
  return rise + edge * (1 - rise);
}

function grid(ctx, width, height, s) {
  const pitch = cell / intervals * s.scale / 100;
  const cx = width / 2 + s.x, cy = height - 22 + s.y;
  for (let j = Math.floor(-cy / pitch); j <= Math.ceil((height - cy) / pitch); ++j) {
    for (let i = Math.floor(-cx / pitch); i <= Math.ceil((width - cx) / pitch); ++i) {
      if (i % intervals && j % intervals) continue;
      const x = cx + pitch * i, y = cy + pitch * j;
      const major = !(i % intervals || j % intervals);
      const rand = generator(7318177 + i * 307 + j * 14591);
      rand(); // Decorrelate adjacent lattice indices before varying the deposit.
      const weight = fade(x / width, y / height) * (1 + (rand() - .5) * .58 * s.variation / 100);
      const exposure = (major ? .21 : .12) * weight * s.core / 100;
      halo(ctx, x, y, s.radius * (major ? 1.5 : 1), weight * s.halo / 380);
      grain(ctx, x, y, major ? 2.45 : 1.42, '#fca25e', exposure * .68);
      for (let n = 0; n < (major ? 14 : 6); ++n) {
        const a = rand() * 6.283, r = (major ? 3.7 : 2.4) * rand();
        grain(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, .32 + .51 * rand(), '#fabc7f', exposure * .68);
      }
    }
  }
}

// Premultiplied stops from the study's original 31% corner illumination.
export const ground = `radial-gradient(ellipse 29% 42% at -3% 108%, #ff993a43, #ff871b16 40%, #e7621304 70%, transparent),
  radial-gradient(ellipse 35% 44% at 104% 111%, #ff97363e, #f0751812 40%, #e7621304 70%, transparent),
  radial-gradient(ellipse 110% 100% at 50% 108%, #da5e1f08, transparent), #0d0705`;

export function draw(ctx, width, height, s) {
  surface(ctx, width, height, s);
  grid(ctx, width, height, s);
}
