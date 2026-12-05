// Normalized spherical harmonics Y_l^m = polar(cos θ) exp(i m φ).
// Standard Condon–Shortley signs fix the phase used for the color reference.
export const MODES = {
  torus: { l: 3, m: 3, polar: z => -Math.sqrt(35/(64*Math.PI)) * (1-z*z)**1.5 },
  winding: { l: 4, m: 4, polar: z => 3/16 * Math.sqrt(35/(2*Math.PI)) * (1-z*z)**2 },
  axial: { l: 2, m: 0, polar: z => Math.sqrt(5/(16*Math.PI)) * (3*z*z-1) },
};

// Evaluate the mode on a unit vector in the object's frame. A tilted
// quantization axis is fixed in the material, independent of the camera.
export function angularValue(term, x, y, z) {
  const localY = term.cosTilt*y + term.sinTilt*z;
  const localZ = Math.max(-1, Math.min(1, term.cosTilt*z - term.sinTilt*y));
  const magnitude = term.coefficient * term.mode.polar(localZ);
  const phase = term.mode.m*Math.atan2(localY, x) + term.phase;
  return [magnitude*Math.cos(phase), magnitude*Math.sin(phase)];
}
