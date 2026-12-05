# Oppenheimer shape playground

[Watch the four synchronized loops](loops.webp) or [compare seven moments on one sheet](comparison.png). Each loop lasts five seconds. The camera, particle directions, scale and lighting are the same in every row.

| Study | What to look for |
| --- | --- |
| **Crossfold** | The closest match to the brief. Two tips and a waist ring open into a diagonal four-petal shape near one-third of the cycle. One side then swells and the ring reforms off-center. |
| Sidewinder | Three states. Light passes from one side to the other through a cross with unequal arms. The change is quieter than Crossfold. |
| Hourglass | The neck pinches between two bulbs. They flatten into a pair of broad shelves and trade size on the way back. |
| Drawn morph | An artistic baseline. Three hand-shaped angular profiles give explicit control over the waist ring, four petals and final bend. A cubic blend joins them with continuous velocity through the wrap. |

## Try your own

From the repository root, run the following command with Python, Tk, NumPy, SciPy (1.15 or newer) and Pillow (10.1 or newer).

```powershell
python -B themes/Oppenheimer/shape-study/playground.py
```

Choose a loop, drag to turn it, or use the slider to pause and inspect a pose. Each editable row gives **degree, order, amplitude, starting phase in turns, and signed frequency in turns per loop**. Add or remove rows to try two, three or four different states. One quarter turn is 0.25. **Apply values** previews your edit. **Search next seed** auditions 3,600 mixtures and puts the top three in the selector. Edits and new searches live only in that session. Copy any recipe you want to keep.

To reproduce the larger search or regenerate the published comparison:

```powershell
python -B themes/Oppenheimer/shape-study/playground.py --search .tools/shape-audition/my-search --seed 1479 --trials 17000
python -B themes/Oppenheimer/shape-study/playground.py --export themes/Oppenheimer/shape-study
```

Each search writes up to 12 recipes and a contact sheet. [The three picks](picks.json) include their seeds and shortlist positions. They were selected by eye from the sheets for seeds 1479 and 31415, each with 17,000 trials.

## How it works

The field is `Ψ(r,θ,φ,t) = R(r) Σ aⱼ Y_lᵐ(θ,φ) exp[2πi(phaseⱼ − frequencyⱼ t)]`. The amplitudes are normalized. The search samples from all 25 complex harmonics through degree four and gives extra trials to mixtures likely to produce a ring and split petals. Integer relative frequencies close the loop exactly. Frequencies are design parameters. [Spherical harmonic convention](https://dlmf.nist.gov/14.30.E1)

The search compares twelve moments per loop. It rewards a two-pole opening, a four-petal pose later, and a subsequent difference between opposite directions. It filters out mixtures whose entire evolution is a rigid azimuthal rotation or a global phase. The score shortlists shapes for visual inspection.

The small point-cloud preview shows a band of equal-probability-density surfaces. On each of 4,800 fixed directions it finds the outer radius at which `|Ψ|²` reaches that grain’s assigned level. The shared radial amplitude is `R(r) = r exp(−0.32r²)/(r² + 0.11²)` in drawing units. Phase enters through interference. Warm foreground and cool background grains are depth cues, so a change of hue alone cannot create a new pose. The drawn baseline uses the same camera and rendering, with its own explicitly shaped field.
