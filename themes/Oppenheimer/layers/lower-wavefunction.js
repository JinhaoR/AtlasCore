import { generator, scatter, grain, halo } from './deposition.js';

export const settings = { x: 0, y: 0, scale: 100, size: 100, density: 86,
  contrast: 81, variation: 108, core: 82, halo: 6, radius: 2, opacity: 100 };
const centre = 374, width = 238, amplitude = 67, wavelength = 258;
const copper = '#d28048', pale = '#f4bc82';

// Re ψ(x): the sign of a chirped Gaussian packet sets which side of the
// axis receives grains. The loose mantle of compass/tracks.py orbital_lobe
// contracts to zero at each node. Brightness is an artistic exposure.
export function draw(ctx, w, h, s) {
  const scale = s.scale / 100;
  const horizontal = Math.min(w / 1440, h / 660) * scale;
  const vertical = Math.min(w / 1440, h / 920, w <= 760 ? 1 : Math.max(42, h * .52 - 207) / 240) * scale;
  ctx.translate(s.x, h + s.y);
  const random = generator(37031);
  for (let x = -408; x < 1110; x += .5) {
    const u = (x - centre) / width;
    const envelope = Math.exp(-.5 * u * u);
    const psi = envelope * Math.cos(2 * Math.PI * (x - centre) / wavelength + .52 * u * u);
    const weight = Math.abs(psi);
    if (weight < .022) continue;
    const baseline = (-112 + 12 * Math.sin(x / 179 + 3)) * vertical;
    const ridge = baseline - amplitude * psi * vertical;
    const exposure = (.72 + (random() - .5) * s.variation / 100) * weight;
    halo(ctx, x * horizontal, ridge, s.radius, s.halo / 100 * exposure * horizontal);
    grain(ctx, x * horizontal, ridge, .57, pale, exposure * .78 * s.core / 100 * horizontal);
    for (let i = 0; i < 21; i++) {
      const loose = random() < .18;
      const k = .94 + scatter(random) * (loose ? .38 : .117);
      const grainX = x + scatter(random) * (loose ? 1.9 : .65);
      const radius = (.26 + .72 * random()) * s.size / 100;
      const tone = random(), chance = random();
      if (chance > s.density / 100 * (.1 + .68 * weight) * horizontal * Math.sqrt(vertical)) continue;
      const y = baseline - amplitude * psi * k * vertical;
      // Fade the last sparse grains before they collapse into a straight line.
      const opacity = (loose ? .41 : .67) * (.44 + .55 * tone) * (.3 + exposure)
        * Math.min(1, weight * 9) * s.contrast / 100;
      grain(ctx, grainX * horizontal, y, radius, tone > .85 ? pale : copper, opacity);
    }
  }
}
