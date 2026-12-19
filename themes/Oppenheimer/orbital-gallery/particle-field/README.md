# Orbital particle field

Open [the viewer](index.html) directly in Firefox. It plays a 42-second loop with 50,000 visible grains. Drag horizontally or vertically to orbit the field. Arrow keys rotate a focused canvas, and **Reset view** restores the starting three-quarter angle. **Pause** freezes the simulation while you inspect it. Reduced-motion users start paused.

[Watch the earlier 30-second capture](orbital-loop.mp4) · [See the six holds and their morph midpoints](orbital-loop.webp)

Polar doublet (4,1,0) → Spindle (4,2,0) → Four petals (4,2,1) → Axial crown (4,3,0) → Six petals (4,3,1) → Double collar (4,3,2) → Polar doublet.

Change **HOLD_SECONDS** and **MORPH_SECONDS** at the top of [sequence.js](sequence.js) to retime playback. The defaults are five seconds and two seconds. The caption switches at the end of each morph.

### How the grains move between forms

The study samples its initial positions from Polar doublet. Each [unsigned density](../fields.js) is sampled in one octant and reflected
across the three coordinate planes. Only Polar doublet is needed for the first
frame. While playing, [the player](player.js) gives [the renderer](renderer.js)
the browser's idle deadline. Each callback aims for at most 2 ms and six steps.
Steps sample two planes of the octant, upload four gradient planes or build a
portion of the mass table. Pausing keeps partial work for resume. The renderer
binds a field only when complete. If playback catches up, it finishes the
pending field synchronously before starting the morph.
Each endpoint density and its gradient are uploaded once. During a morph, the GPU samples a smoothstep-weighted blend of the two source volumes for both flow and light. The tuned six-petal point sprite, palette and local flow are shared with the single-form study below.

For redistribution, each orbital also has a small table of cumulative mass along polar angle, azimuth and radius. These tables are built from the same density with the spherical volume element. During a step the GPU finds each moving grain's rank along those coordinates and carries it to the corresponding rank in the new blended density. This moves matter into growing lobes even across a saddle where the local gradient is weak. Travel is bounded in sparse regions. Phase and position persist through the last handoff and count changes. Hidden grains continue advancing so increasing the visible count reveals the current form.

### Verification

Run `study.py loop-check`, `study.py loop-bench` or `study.py loop-film` from this folder with Python. Each uses a disposable Firefox profile. Film export also needs FFmpeg.

The loop check compared GPU positions with independent density samples at the holds, midpoints and endpoints for two complete cycles. The largest total-variation distance across 384 spatial bins was 0.038. It also checked a native drag during a morph, pause, camera reset and changing the visible count. The [foreground benchmark](loop-performance.json) records hold and morph cadence separately.

## Six-petal tuning study

The viewer also links to the [single-form study](index.html?single). Select **Flow** to follow a grain through a petal or **Density evolution** to see pockets gather and disperse. **2× detail** magnifies the same population.

[Original and tuned flow at 60 fps](motion.mp4) · [Matched still and point detail](comparison.webp) · [Static count comparison](static-counts.webp) · [Firefox timings](performance.json)

The six-second film shows both versions at 50,000 grains from the same starting positions. The first three seconds show the full orbital. The last three magnify the moving grains 2×. Both sides advance one simulation step per frame with a fixed camera.

### What makes the image

- **Placement.** [sampling.js](sampling.js) samples the existing 96³ Cartesian density for (4,3,1) from [fields.js](../fields.js). A texel is chosen in proportion to its density times its volume. Within each axis, the difference of two uniform samples gives the linear tent around that texel. The resulting 3D distribution follows the trilinearly interpolated field, including its sparse outskirts. All four counts share the same first 10,000 identities.
- **Flow.** [renderer.js](renderer.js) keeps the particles in two alternating WebGL 2 position buffers. Three oblique waves bend their paths through the petals. Each grain has a fixed speed factor, orientation and phase offsets. The shader takes the curl of a density-weighted vector potential, which allows grains to cross density contours while preserving the target distribution in the continuous model. The flow tapers at the boundary, with a small inward correction in the sparse fringe. The GPU advances the positions with midpoint integration.
- **Density evolution.** Two crossing, slowly traveling compressions displace the moving points before projection. Grain spacing changes in the denser regions while the sparse edges taper to ordinary flow. Brightness follows the density at the displaced position.
- **Light.** At the 600 px canvas size, the sprite footprint is 3.9–5.4 px across, including its faint halo. The bright core occupies roughly one pixel. Integrating its intensity over the pixel area lets a moving point pass light smoothly to its neighbor. A small screen-space glow comes from the same additive light buffer.

### Reproduce the single-form study

The viewer requires WebGL 2 with floating-point color-buffer support. The offline commands use the gallery’s existing disposable Firefox profile helper and Python with Pillow. The film uses FFmpeg and reads the original renderer from Git revision `aa444ad298f7`. Run these from the repository root.

```powershell
python -B themes/Oppenheimer/orbital-gallery/particle-field/study.py static
python -B themes/Oppenheimer/orbital-gallery/particle-field/study.py film
python -B themes/Oppenheimer/orbital-gallery/particle-field/study.py check
python -B themes/Oppenheimer/orbital-gallery/particle-field/study.py bench
```

The motion check tracks 2,048 matching identities from the 50,000-grain field, reading positions each frame over the first simulated second. The typical grain covers **3.1× as much screen distance** and changes direction more often within the petal.

| Median measurement | Original | Tuned |
| --- | ---: | ---: |
| Projected path length in one second | 27.9 px | 86.7 px |
| 3D direction change over a quarter-second | 10.8° | 57.6° |

After five simulated minutes at 60 steps per second, all 50,000 particles still sampled positive density. The largest change in any petal’s share was 78 grains (0.16 percentage points). Mean sampled density was 0.403, close to the source distribution’s expected 0.404.

The benchmark runs the **Density evolution** view at 600 × 600 in a foreground Firefox window. Each count gets two passes, ascending then descending, with 60 warmup frames and 600 measured frame intervals per pass. The JSON includes the idle cadence, pooled median frame interval, and FPS from total elapsed frame intervals. A separate 32-frame burst measures combined submission and rendering time with a pixel readback at each end. Firefox did not expose a GPU timer query on this machine, and ordinary JS submission typically fell below its timer resolution. The timings apply to this standalone canvas.

| Grains | Median frame interval | Mean FPS |
| ---: | ---: | ---: |
| 10,000 | 7.80 ms | 120.0 |
| 25,000 | 8.04 ms | 119.9 |
| 50,000 | 8.22 ms | 120.1 |
| 100,000 | 8.09 ms | 120.0 |

The development machine had an NVIDIA GeForce RTX 4070 SUPER. The idle Firefox window averaged 119.9 frames/s in this session. At 50k the tuned field reached the same cadence within measurement variation.
