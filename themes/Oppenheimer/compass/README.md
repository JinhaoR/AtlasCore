# Oppenheimer compass studies

[Open the four wheels side by side](comparison.webp). Each is shown at the
same scale with the same six Atlas pins. Local Atlas symbols stand in for
website favicons in the offline preview. The charcoal ground is a common
backdrop for judging the artwork. The rest of the theme is still open.

| Study | What to look for |
| --- | --- |
| [Atomic Age](atom.svg) | A mid-century print atom. Three tilted orbits cross around a cluster of shaded particles. |
| [Electron shells](shells.svg) | A drafting plate of potassium. Its shells hold 2, 8, 8 and 1 electrons. The lone copper-colored outer electron gives the eye a point to follow as the wheel turns. |
| [Probability cloud](cloud.svg) | A stippled, two-lobed orbital. Concentrated grains dissolve into the space around each lobe. |
| [Chamber tracks](chamber.svg) | A photographic plate. One curling particle trail leads the eye through a handful of finer tracks. |

## Try them in Firefox

From the repository root, run:

```powershell
python -B themes/Oppenheimer/compass/native_preview.py --interactive
```

Choose a study from the selector on Home. Drag the wheel, release it to coast,
and try a pin with the mouse or keyboard. Each design uses the existing Atlas
handle, pin buttons, navigation gate and reduced-motion behavior. The preview
runs offline in a disposable Firefox profile with sample pins. Close its window
to finish.

## Artwork and captures

Each SVG is a transparent 600 × 600 sheet centered at (300, 300). The wheel
art and the pin buttons are separate layers. Edit `atom.svg` and `shells.svg`
directly. The seeded grains and particle trails for the other two wheels live
in [tracks.py](tracks.py). Run `python -B themes/Oppenheimer/compass/tracks.py`
to regenerate those two SVGs, then restart the preview.

To refresh the comparison, use a temporary capture folder and run:

```powershell
python -B themes/Oppenheimer/compass/native_preview.py --output-dir .tools/oppenheimer-captures
python -B themes/Oppenheimer/compass/comparison.py .tools/oppenheimer-captures
```

The preview uses the existing Firefox build in `extension/dist`. The contact
sheet uses Pillow and the fonts already bundled with Atlas.
