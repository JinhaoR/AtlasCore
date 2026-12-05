# Oppenheimer orbital geometry study

Open the [study viewer](index.html) or the [8.4-second film](proposed-loop.mp4). Watch the dark gap down the middle as the two bowls split into four petals. On the way back, the six petals gather into the same two bowls. Those two handoffs make the strongest case for using these shapes on Home.

The candidate sequence is **Equatorial doublet → Four petals → Double collar → Six petals → Equatorial doublet**. One camera holds at 12° yaw and 22° elevation throughout. That angle opens the collars enough to see into them while keeping the side petals apart. Each pose holds for 1.5 seconds and each morph takes 0.6 seconds. This sequence lives only in the study.

## Ten forms at Home size

Compare the [582 px views](views-582.webp) with the [370 px views](views-370.webp) at their original size. Each cell is a separate Firefox render at the indicated canvas size. These approximate the Home centerpiece at 1536 × 1024 and 1100 × 720 respectively. Each still uses its own preferred angle.

| Form | Yaw / elevation | What survives at the smaller size |
| --- | --- | --- |
| (4,0,0) Shells | 0° / 0° | The concentric bands read clearly, but turning the sphere reveals little new. Leave it out of this loop. |
| (4,1,0) Polar doublet | 0° / 14° | The shallow angle reveals the inside of both bowls and keeps their horizontal gap. A strong alternative opening pose. |
| (4,1,1) Equatorial doublet | 15° / 24° | The narrow vertical opening and two broad sides give the eye somewhere to rest. Use as the opening and closing pose. |
| (4,2,0) Spindle | 15° / 24° | The axial tips stand out. The thinner equatorial belt reads as small separate patches at 370 px. Reserve for a still. |
| (4,2,1) Four petals | 0° / 14° | Four rounded tips remain individually legible around a dark cross. The small inner beads belong to the form's radial bands. The clearest petal pose. |
| (4,2,2) Equatorial rosette | 40° / 82° | Looking almost down the axis exposes all four folds. A shallower view stacks them, and the central beads compete for attention. Leave it out of this group. |
| (4,3,0) Axial crown | 0° / 14° | Two poles frame a pair of narrow shelves. The shelves lose definition first at small size. Reserve for a still. |
| (4,3,1) Six petals | 15° / 24° | The shorter side pair breaks up the four taller tips. Its six-way split is clearest from a gently raised front view. |
| (4,3,2) Double collar | 20° / 30° | Two elliptical rims give this pose the clearest sense of depth. A lower view flattens them into bars. A much higher one superimposes the openings. |
| (4,3,3) Halo | 0° / 62° | The single open ellipse is a strong, quiet still. Its opening narrows at the loop angle. Keep it in reserve. |

## Which handoffs earn their place

The [motion strips](handoffs.webp) show seven moments per pair, including the frames just before and after the midpoint. The [unlit outlines](boundaries.png) trace the projected field at two density levels. They make it easier to tell whether a gap belongs to the underlying shape or is suggested by the lighting.

| Handoff | What to watch |
| --- | --- |
| Doublet → Four petals | Each bowl develops a waist and divides in place. The gap between left and right persists. This is the strongest split. |
| Four petals → Double collar | The upper pair join into one rim and the lower pair into another. The persistent waist makes the change in depth easy to follow. |
| Double collar → Six petals | The weakest of the proposed four. Around halfway the front and back overlap into broad shoulders. By roughly two thirds the side lobes separate and the six tips read again. |
| Six petals → Doublet | The three petals on each side gather into a single bowl. The center stays put all the way back to the opening pose. |
| Four petals → Six petals | The cleanest shortcut. The four main tips stay legible as a smaller pair grows at the waist. If the collar handoff feels too soft in motion, this closes a three-form loop with the same opening and ending. |

I would cut three direct blends. **Polar → Equatorial doublet** briefly fills the center with concentric knots as the two perpendicular splits meet. **Shells → Six petals** lets the shell fade while the emerging petals still look like isolated spots. **Double collar → Halo** closes both openings before the single new one reads. These are weaknesses of the pairings. Halo in particular earns its place as a standalone shape.

**Geometry verdict.** The doublet and the two petal forms carry the animation in outline alone. The collar earns its place as a hold through its depth. Its exit into six petals is the one passage I would keep provisional. In the proposed loop I found no isolated spike or sudden jump that drew the eye away from the body at either review size.

## How the comparison was made

The first pass covered 12 fixed views of every form and all 45 distinct pairs at seven positions from start to finish. Sixteen pairs were checked again at six angles at 370 px, then ten pairs at three nearby angles at 582 px. The proposed loop was captured at 30 fps and all 18 moving frames of each handoff were checked, including the closing leg. At the same particle phase, the last rendered pose of every morph matched the next hold pixel for pixel in Firefox.

The photographs and film use the gallery's existing WebGL renderer, field material and particle cycle. The study calls its existing density blend at each sample. Only the diagnostic outlines are computed separately. They project the same stored 3D fields and trace the 0.15 and 0.40 density thresholds. A projected outline can show a silhouette pinch or overlap, but cannot distinguish two surfaces that line up along the same sightline.

From the repository root, regenerate the plates and film with Firefox, Python, Pillow and ffmpeg. The optional outline diagnostic uses Node, NumPy and SciPy.

```powershell
python -B themes/Oppenheimer/orbital-gallery/geometry-study/study.py
python -B themes/Oppenheimer/orbital-gallery/geometry-study/outlines.py
```

To reproduce the broad orientation and pair comparisons in a scratch directory, pass `--audit .tools/orbital-geometry-screen` to `study.py`.
