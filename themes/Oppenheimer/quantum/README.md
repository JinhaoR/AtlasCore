# Oppenheimer Home centerpiece

[Atlas Home](home.webp) · [Compare the three forms through one cycle](evolution.webp)

From the repository root, open Oppenheimer Home in a disposable, offline Firefox profile.

```powershell
python -B themes/Oppenheimer/quantum/preview.py --interactive
```

Drag the cloud to turn it. Its internal motion continues while the site pins stay in place. Focus the cloud for arrow-key rotation, **Space** to pause or play and **Home** to restore the opening view. Reduced motion starts paused.

Add **`--study`** to the launch command to show the candidate selector and tuning controls. Close the preview window to finish.

## What the comparison shows

| Candidate | Form |
| --- | --- |
| A · Pure torus | A complex Y₃³ mode. Density is proportional to sin⁶θ around the axis. The complex phase winds three times around the ring. It provides the stationary reference. |
| A+ · Evolving torus (Home) | The same ring with a weak Y₄⁴ mode on an axis tilted by 25°. Its bright crescent shifts from one side to the other over six seconds, while the central opening stays visible. |
| B · Axial cloud | A pure d_z² angular mode. Its equatorial band and two polar regions give a more directional silhouette. Drag this stationary reference to see all three regions. |

These are angular states of a quantum rotor. A shared, smooth radial envelope gives the angular distribution visible thickness. The shell thickness and the conversion from beat period to seconds on screen are artistic choices. In A+ the relative phase of the two modes drives the density variation. A and B each contain one mode and stay still until you turn the camera. [Spherical harmonic formulas](https://books.physics.oregonstate.edu/GCF/hydroform.html)

The Y₄⁴ amplitude is 0.22 relative to Y₃³, about 4.6% of the normalized state by weight. That gives the ring enough asymmetry for the beat to be visible with the camera still. From the same angle, the axial cloud reads more strongly as two separate masses.

WebGL draws 44,000 fixed grains by default. The renderer caches the complex amplitudes at each grain and combines them using elapsed time. Complex phase shifts the tint continuously between muted cyan and gold. Projected density builds the soft body and a faint halo at reduced resolution. A fine grain pass preserves detail at full resolution, and the densest parts approach warm ivory. The Canvas 2D fallback draws 18,000 grains.

At a Firefox content size of 1536 × 1024, the visible ring measures 512–514 CSS pixels across the five captures. The previous quantum cloud measured about 392 px and the Celestial compass measured 483 px at that size. The comparison measures the visible artwork across its longest axis, excluding the canvas margins and the site pins.

The playback target is 60 frames per second. Firefox 161.0.1 on the test machine produced 59.9–60.0 changed frames per second across the three desktop sizes on both paths. WebGL was tested in a visible window, Canvas 2D with WebGL disabled in headless Firefox. These measurements track browser drawing cadence over four seconds.

## Source and verification

| Responsibility | File |
| --- | --- |
| Candidate states, envelope and sampling | [state.mjs](state.mjs) |
| Fine grain, soft light, projection and software fallback | [render.mjs](render.mjs) |
| Camera, playback, keyboard and reduced motion | [home.mjs](home.mjs) |
| Artwork and pin placement across viewport sizes | [cloud.css](cloud.css) |
| Development-only candidate selector | [experiments.mjs](experiments.mjs) |

```powershell
node --test themes/Oppenheimer/quantum/state.test.mjs
python -B themes/Oppenheimer/quantum/preview.py --windowed --home themes/Oppenheimer/quantum/home.webp
python -B themes/Oppenheimer/quantum/preview.py --windowed --compare
python -B themes/Oppenheimer/quantum/preview.py --windowed --output-dir .tools/oppenheimer-torus-review/native
```

Use `--disable-webgl` to exercise the Canvas 2D fallback. The launcher uses the built Atlas UI. If the build is missing, run `npm.cmd --prefix extension run build` first.
