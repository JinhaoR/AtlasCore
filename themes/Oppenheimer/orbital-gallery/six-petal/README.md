# Six petals in transmission

The [current internal particle study](internal-particles/index.html) returns to the first, clear-rimmed Luminous Field. The comparisons below document the later surface experiments.

## Static material comparison

[Compare A and B at the same scale](material/comparison.png) or [open B at 720 px](material/field.png).
A is the existing particle-free still. In B, two diagonal petals concentrate amber light toward their inner ends. Look through the upper-left petal for the faint engraved arc and the rim of the petal behind it. The glow comes from a filtered copy of the brightest parts of the field.

The [field shader](material/field.glsl) uses the same density volume and fixed camera as A. To regenerate the static proof, run `python -B themes/Oppenheimer/orbital-gallery/six-petal/material/compare.py` from the repository root.

## Earlier motion comparison

[Open the comparison](index.html) and switch between A, B and C while it plays. All three are in one film, so switching views preserves the position of every point. The [720 px still](orbital.png) lets you inspect the six petals and their overlaps on their own.

| View | What to watch |
| --- | --- |
| A · Orbital alone | The upper left petal overlaps the side petal. You can follow its rim through the overlap. The center stays open. |
| B · Moving points | Fourteen points travel on tilted ellipses with periods of 4.5, 6, 9 or 18 seconds. The narrow paths cross the hub and the wide ones arc around the tips. A point dims as it passes behind a petal wall. |
| C · Short trails | Each point follows exactly the same path as B. The trail samples up to 95 ms of that path and is capped at seven pixels on a 520 px panel. Pause and alternate B and C to see the tail behind a fast point. |

B is my pick at Home size. A point crossing a dark gap and dimming under the next petal already conveys motion and depth. C makes the direction of the faster points a little easier to follow, most noticeably near the outer tips.

The shader reads the gallery's original `(4,3,1)` density field at its study angle of 15° yaw and 24° elevation. Both walls contribute light and transmit the background. The boundary uses the same center density as the clean gallery sculpture with a 25% wider transition band, giving its edge response 80% of the original slope. The smooth amber and muted-blue lighting is fixed. The existing dark engraved plate shows through the petals.

A single still supplies the orbital to all three panels. The two moving layers use the same optical thickness as the still to account for the material between each point and the camera. The complete comparison loops in 18 seconds at 48 fps.

To re-export, run the following from the repository root with Firefox, Node, ffmpeg and Python with Pillow, NumPy and SciPy. The surface render uses a disposable Firefox profile. Use `--surface-only` for a lighting proof or `--film-only` to change motion using the existing still.

```powershell
python -B themes/Oppenheimer/orbital-gallery/six-petal/render.py
```
