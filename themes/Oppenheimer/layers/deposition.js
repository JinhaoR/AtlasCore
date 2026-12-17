// Repeatable helpers for the three hand-tuned exposures. Each owner chooses
// where the grains collect, their ink, and which marks receive any light.
export function generator(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

export const scatter = random => (random() + random() + random() + random() - 2) * 1.73;
export const clamp = value => Math.max(0, Math.min(1, value));

export function grain(ctx, x, y, radius, colour, opacity) {
  if (opacity <= 0) return;
  ctx.globalAlpha = clamp(opacity);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fill();
}

// One local contact print. The spot footprint never depends on core brightness.
export function halo(ctx, x, y, radius, opacity) {
  if (opacity <= 0) return;
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, '#ff8736');
  light.addColorStop(.38, '#ff671488');
  light.addColorStop(1, '#fd540000');
  ctx.globalAlpha = clamp(opacity);
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}
