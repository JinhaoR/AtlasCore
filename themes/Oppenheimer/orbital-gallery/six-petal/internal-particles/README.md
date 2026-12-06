# Moving points in the first Luminous Field

[Open the live comparison](index.html) or [watch the eight-second A/B clip](comparison.mp4). Look at the left-facing blue petal, where individual points are easy to follow against the darker interior. The **Short trails** control switches B to C at the current instant. Pause to compare the same point in both views.

**A** uses the first material from the original film. Its thin density shell gives the petals their distinct edges. The recovered shader uses the original fixed three-quarter camera (yaw 0.34 and elevation 0.52 radians), noise tile, palette and 13% screen bloom. The six-petal hold begins at frame 63. [Archived first film](../../first-field.mp4) · [Recovered shader](first-field.glsl)

**B** renders that same pose with the tiny flecks averaged to their local light contribution. This retains the brightness of the underlying shell, including at the overlaps. The 640 moving points are drawn separately. The two backgrounds are baked once at the original 480 px size.

Each point starts at a density-weighted location in the original 3D texture and keeps its position, velocity and preferred density. It follows a curved path along the local density contour. A gentle restoring force limits drift, and nearer material dims points seen through it. The simulation continues for as long as the viewer plays. **C** draws the same points with up to 67 ms of faint position history. [Particle motion](flow.js)

From the repository root, the following commands reproduce the stills, motion check and preview. The live comparison runs locally in Firefox. Exporting uses the gallery's disposable Firefox profile, Python, Pillow and ffmpeg.

```powershell
python -B themes/Oppenheimer/orbital-gallery/six-petal/internal-particles/bake.py
node themes/Oppenheimer/orbital-gallery/six-petal/internal-particles/flow.test.cjs
python -B themes/Oppenheimer/orbital-gallery/six-petal/internal-particles/preview.py
```
