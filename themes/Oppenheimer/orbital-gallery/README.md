# Orbital sculpture gallery

[Open the first Luminous Field with moving particles](six-petal/internal-particles/index.html) for the current six-petal motion study.

[Compare the two six-petal materials](six-petal/material/comparison.png) at the same fixed pose. The [earlier motion study](six-petal/index.html) compares moving points and short trails.

[Compare the fixed-camera geometry study](geometry-study/README.md) for all ten preferred views, the proposed loop, and the handoffs worth keeping or cutting.

[Watch the synchronized material comparison](material-comparison.mp4). The previous luminous field is on the left and the refined field is on the right. Both use the same camera and the same four-form sequence. [Refined loop](field-loop.mp4) · [Material stills](materials.webp).

[Open the interactive gallery](index.html) to compare either material at the same pose, turn any of the ten forms or scrub a transition. It runs locally in a WebGL 2 browser. The [original film](loop.mp4), [individual sculptures](selection.webp), [ten-form angle sheet](forms.webp) and [transition sheet](transitions.webp) document the approved geometry.

## What earned a place in the loop

| From | To | Why keep this transition |
| --- | --- | --- |
| Four petals (4,2,1) | Six petals (4,3,1) | Two smaller petals emerge at the waist. The central dark gap keeps the silhouette readable. |
| Six petals (4,3,1) | Double collar (4,3,2) | The petal tips join into two open arcs before the rings close. This is the clearest reason to try the design in 3D. |
| Double collar (4,3,2) | Polar doublet (4,1,0) | The upper opening fills while the lower opening reveals a smaller cup. The shared horizontal gap ties the poses together. |
| Polar doublet (4,1,0) | Four petals (4,2,1) | The caps divide diagonally. This is the softest midpoint, and the first cut to revisit if the loop needs tightening. |

The camera stays fixed in the film. Each hold is 1.5 seconds and each morph is 0.6 seconds for this audition. The loop returns to its first pose in 8.4 seconds.

## What the other views showed

| Form | Visual assessment |
| --- | --- |
| Shells (4,0,0) | The concentric bands read from the front. Turning the sphere adds little, and projecting the outer shell partly fills the dark radial gaps of the print. |
| Equatorial doublet (4,1,1) | A strong sideways split. The nested bright centers crowd one another in the oblique view. |
| Spindle (4,2,0) | A strong still sculpture. The oblique view separates the tips, ring and dark core. Its direct morph to Four petals leaves several small competing highlights. |
| Equatorial rosette (4,2,2) | The high view reveals four folds. They overlap from the side. |
| Axial crown (4,3,0) | Attractive paired shelves in profile. The high view stacks them behind the tips. |
| Halo (4,3,3) | The simplest still. A high camera opens a clean dark bore. In the fixed sequence camera it gives a similar beat to Double collar. |

## How to change the study

[fields.js](fields.js) defines ten scalar volumes on the same 96³ grid. The radial peaks and angular gaps follow the reference's vertical slices. Their widths, reach and azimuthal shaping are drawing choices. Some slices open into petals in depth, while others sweep into collars. The labels identify the reference forms.

[sculpture.js](sculpture.js) blends the two densities **at each 3D sample** before projecting and lighting the result. At slider position `t`, the mix weight is `u = t²(3 − 2t)` and the density is `(1 − u)Dᵢ + uDⱼ`. Translucent density surfaces catch an upper-left light. A narrow band of warm-white highlights and a soft bloom sit over violet shadows. [gallery.js](gallery.js) owns the camera, controls and sequence.

[The field material](field-material.js) concentrates light in irregular pockets inside the orbital. Wisps and grain fall away into the transparent gaps, and only bright emission feeds the blurred halo. A separate pass draws 16 tiny grains. Twelve stay close to the volume. Four can drift outward, briefly brighten, fade and reappear along another direction. Their positions and brightness repeat over the same 8.4-second loop. The [first field movie](first-field.mp4) supplies the comparison frames.

To re-export from the repository root, use Python with Pillow, Firefox and ffmpeg on PATH (or set `FIREFOX_BINARY` for Firefox). The exporter photographs the same WebGL canvas used in the gallery, in a temporary profile.

```powershell
python -B themes/Oppenheimer/orbital-gallery/plates.py
python -B themes/Oppenheimer/orbital-gallery/plates.py --materials
```

For the full set of 45 pair midpoints, run with `--audition --output .tools/orbital-gallery/pairs`. Indices 0 through 9 on that sheet follow the order of the ten-form angle sheet.
