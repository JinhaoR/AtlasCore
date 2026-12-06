# Six-petal particle field

Open [the viewer](index.html) directly in Firefox. It starts with a still of 50,000 grains. Select **Flow** to track a grain through a petal, then **Density evolution** to see pockets of light gather and disperse. **2× detail** magnifies the same population. Motion can be paused and starts paused for reduced-motion users.

[Static count comparison](static-counts.webp) · [Seven-second motion comparison](motion.mp4) · [Firefox timings](performance.json)

## What makes the image

- **Placement.** [sampling.js](sampling.js) samples the existing 96³ Cartesian density for (4,3,1) from [fields.js](../fields.js). A texel is chosen in proportion to its density times its volume. Within each axis, the difference of two uniform samples gives the linear tent around that texel. The resulting 3D distribution follows the trilinearly interpolated field, including its sparse outskirts. All four counts share the same first 10,000 identities.
- **Flow.** [renderer.js](renderer.js) keeps the particles in two alternating WebGL 2 position buffers. A midpoint step carries each grain along its density contour. Each has its own speed and slowly turning flow axis. A weak correction toward its starting density limits drift. Only the time, particle count and view settings are sent from JavaScript during playback.
- **Density evolution.** Two crossing, slowly traveling compressions displace the moving points before projection. Grain spacing changes in the denser regions while the sparse edges taper to ordinary flow. Brightness follows the density at the displaced position.
- **Light.** Each point contributes a tiny luminous core and halo to one additive light buffer. The final pass takes its soft glow from that same buffer. Particle count is exposure-compensated so comparisons show grain size and continuity at similar brightness. The camera is fixed across all three views.

## Reproduce the study

The viewer requires WebGL 2 with floating-point color-buffer support. The offline commands use the gallery’s existing disposable Firefox profile helper, Python with Pillow, and FFmpeg for the film. Run these from the repository root.

```powershell
python -B themes/Oppenheimer/orbital-gallery/particle-field/study.py static
python -B themes/Oppenheimer/orbital-gallery/particle-field/study.py film
python -B themes/Oppenheimer/orbital-gallery/particle-field/study.py check
python -B themes/Oppenheimer/orbital-gallery/particle-field/study.py bench
```

The motion check reads actual GPU positions at startup, one second and one simulated minute. At 50k, median projected displacement was **26.9 px** in the first second on the 600 px canvas. After a minute all 50,000 grains still sampled positive density, and the largest change in any petal’s population was 22 grains.

The benchmark runs the **Density evolution** view at 600 × 600 in a foreground Firefox window. Each count gets two passes, ascending then descending, with 60 warmup frames and 600 measured frame intervals per pass. The JSON includes the idle cadence, pooled median frame interval, and FPS from total elapsed frame intervals. A separate 32-frame burst measures combined submission and rendering time with a pixel readback at each end. Firefox did not expose a GPU timer query on this machine, and ordinary JS submission typically fell below its timer resolution. The timings apply to this standalone canvas.

| Grains | Median frame interval | Mean FPS |
| ---: | ---: | ---: |
| 10,000 | 6.58 ms | 164.5 |
| 25,000 | 6.58 ms | 164.9 |
| 50,000 | 6.62 ms | 164.9 |
| 100,000 | 6.59 ms | 164.9 |

Firefox 161 on Windows, with an NVIDIA GeForce RTX 4070 SUPER installed. At 50k the six petals read as volumes with visible grains around their edges. At 100k their edges are smoother and individual motion is easier to see in the magnified view.
