import { generator, scatter, grain, halo, clamp } from './deposition.js';

export const settings = { x: 0, y: 0, scale: 63, size: 100, density: 100,
  contrast: 100, variation: 100, core: 76, halo: 24, radius: 3.6, opacity: 50 };
const amber = '#e59252', silver = '#f6d5aa';

// Adapt the two populations in compass/tracks.py trace(): contact grains
// tight to a measured arc and looser condensation. Never jitter the arc.
function trace(ctx, s, { d, seed, ink, width, exposure, hot = [], fadeIn = 0, fadeOut = 0 }) {
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  shape.setAttribute('d', d);
  const length = shape.getTotalLength(), random = generator(seed);
  const variation = s.variation / 100, size = s.size / 100, contrast = s.contrast / 100;
  const step = .75;
  const cores = [];
  // Sample the arc coarsely, then interpolate the fine deposits. Asking
  // Firefox to walk the entire SVG for each individual grain is expensive.
  const stride = 8;
  let previous = shape.getPointAtLength(0), a = previous, b = previous, start = 0, end = 0;
  for (let t = step; t <= length; t += step) {
    if (t > end) {
      start = end;
      end = Math.min(start + stride, length);
      a = b;
      b = shape.getPointAtLength(end);
    }
    const f = (t - start) / (end - start);
    const x = a.x + f * (b.x - a.x), y = a.y + f * (b.y - a.y);
    const u = t / length;
    const fade = (fadeIn ? clamp(u / fadeIn) : 1) * (fadeOut ? clamp((1 - u) / fadeOut) : 1);
    const heat = fade * hot.reduce((v, [centre, span]) =>
      Math.max(v, Math.exp(-(((u - centre) / span) ** 4))), 0);
    const veins = .26 * Math.sin(.042 * t + seed) + .21 * Math.sin(.167 * t) + .14 * Math.sin(.73 * t + seed);
    const load = clamp(.68 + variation * (veins + (random() - .5) * .54));
    const deposit = exposure * load * fade;
    const thickness = width * (.64 + .69 * load);
    if (heat > .01) halo(ctx, x, y, s.radius * (.72 + .4 * load), heat * s.halo / 100 * (.4 + .45 * load));
    for (let n = 0; n < 6; n++) {
      const loose = n >= 3;
      const spread = thickness * (loose ? 1.86 : .5);
      const dx = scatter(random), dy = scatter(random), r = .22 + .58 * random();
      const tone = random();
      if (random() < s.density / 100 * (.08 + .58 * deposit + .27 * heat) * (loose ? .65 : 1)) {
        const opacity = (.3 + tone * .62) * (deposit + .5 * heat) * contrast;
        grain(ctx, x + dx * spread, y + dy * spread, r * size * thickness,
          tone > .85 ? silver : ink, loose ? opacity * .56 : opacity);
      }
    }
    cores.push({ previous, x, y, deposit, thickness, heat });
    previous = { x, y };
  }
  // Print the pale centre last. Brightness changes only this pass.
  ctx.lineCap = 'round';
  for (const { previous, x, y, deposit, thickness, heat } of cores) {
    ctx.strokeStyle = heat > .42 ? '#fff4d7' : ink;
    ctx.globalAlpha = clamp((deposit * .45 + heat * .98) * s.core / 100);
    ctx.lineWidth = thickness * (.45 + heat * .54);
    ctx.beginPath();
    ctx.moveTo(previous.x, previous.y);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
}

// Long exposures cross without flares. Each hot interval is a centre and
// half-length as fractions of arc length. Only one trajectory curls inward.
const left = [
  { d: 'M-30 264 Q226 92 432 -42', ink: silver, seed: 1962, width: .93, exposure: .86 },
  { d: 'M999 134 C788 141 499 250 274 213 C155 193 105 121 145 54 C181 -6 290 2 308 83 C323 151 254 192 205 151 C168 120 191 62 234 68 Q284 75 250 131',
    ink: amber, seed: 1936, width: 1.6, exposure: .94, hot: [[.552, .109], [.77, .036]], fadeIn: .54, fadeOut: .076 },
];
const right = [
  { d: 'M940 189 Q1256 109 1495 -51', ink: silver, seed: 3771, width: .88, exposure: .84, fadeIn: .57 },
  { d: 'M1163 -75 Q1381 82 1475 343', ink: amber, seed: 9907, width: 1.33, exposure: .98, hot: [[.53, .096]] },
];

export function draw(ctx, width, height, s) {
  const available = width <= 760 ? 85 : Math.max(91, height * .52 - 144);
  const fit = Math.min(width / 1440, available / 264, Math.max(.31, (width - 635) / 638));
  const scale = fit * s.scale / 100;
  ctx.translate(s.x, s.y);
  for (const group of [left, right]) {
    ctx.save();
    // Scale inward from each edge so a smaller drawing stays in its corner.
    ctx.translate(group === left ? -30 * scale : width - 1430 * scale, 7 * scale);
    ctx.scale(scale, scale);
    for (const path of group) {
      trace(ctx, { ...s, size: s.size / Math.pow(fit, .48) }, path);
    }
    ctx.restore();
  }
}
