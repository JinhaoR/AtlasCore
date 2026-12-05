"""Angular amplitudes, a hand-authored comparison, and a seeded shape search."""
from math import gcd
import numpy as np
from scipy.special import sph_harm_y


MODES = [(l, m) for l in range(5) for m in range(-l, l + 1)]
TAU = 2 * np.pi


def directions(n):
    i = np.arange(n) + .5
    z = 1 - 2*i/n
    phi = i * np.pi * (3 - np.sqrt(5))
    r = np.sqrt(1-z*z)
    return np.column_stack((r*np.cos(phi), r*np.sin(phi), z))


def basis(xyz):
    theta, phi = np.arccos(xyz[:, 2]), np.arctan2(xyz[:, 1], xyz[:, 0])
    return np.array([sph_harm_y(l, m, theta, phi) for l, m in MODES])


def validate(terms):
    if not 2 <= len(terms) <= 4 or any(len(row) != 5 for row in terms):
        raise ValueError("Use 2–4 rows of l, m, amplitude, phase in turns, frequency.")
    modes = []
    for l, m, amp, phase, freq in terms:
        if (l, m) not in MODES or amp <= 0 or not np.isfinite([amp, phase, freq]).all() or freq != int(freq):
            raise ValueError("Use l = 0–4, |m| ≤ l, positive amplitude and integer frequency.")
        modes.append((l, m))
    if len(set(modes)) != len(modes):
        raise ValueError("Choose different basis states for each row.")


def coefficients(terms, times):
    rows = np.array(terms)
    a = rows[:, 2]
    return (a/np.linalg.norm(a)) * np.exp(1j*TAU*(rows[:, 3] - np.asarray(times)[:, None]*rows[:, 4]))


def density(terms, table, times):
    modes = [MODES.index((row[0], row[1])) for row in terms]
    psi = np.einsum('ti,ij->tj', coefficients(terms, times), table[modes], optimize=False)
    return 4*np.pi*abs(psi)**2  # average over the sphere is one


def baseline(xyz, t):
    """Three explicitly drawn angular silhouettes; no wavefunction or basis states."""
    x, y, z = xyz.T
    def bump(axis, sharpness):
        return np.exp(sharpness*(xyz @ np.asarray(axis) - 1))
    top = 1.65*(np.exp(8*(z-1)) + np.exp(-8*(z+1)))
    ring = .95*np.exp(-18*z*z)
    # Four diagonal petals face the reference camera at a shallow angle.
    u, v = (x+y*.22)/np.hypot(1,.22), z
    petals = sum(np.exp(7*((a*u+b*v)/np.sqrt(2)-1)) for a,b in [(1,1),(1,-1),(-1,1),(-1,-1)])
    bent = 1.8*bump((.8,0,.6),5) + 1.1*bump((-.6,.48,-.64),7) + .6*np.exp(-15*(z+.28*x-.12)**2)
    poses = [.16+top+ring, .16+1.65*petals, .16+bent]
    stage = (t % 1)*3
    index = int(stage)
    f = stage-index
    f = f*f*(3-2*f)
    return ((1-f)*poses[index]+f*poses[(index+1)%3])**2


def centered(a):
    a = a - a.mean(axis=-1, keepdims=True)
    return a / np.maximum(1e-12, np.linalg.norm(a, axis=-1, keepdims=True))


def proposal(rng, index):
    count = int(rng.choice([2,3,4], p=[.15,.32,.53]))
    has_accent = index % 6 == 5
    if has_accent:
        # A weak odd-degree term can tip the balance after four petals emerge.
        axial = [(0,0), (4,0)][int(rng.integers(2))]
        petal = (int(rng.choice([2,4])), int(rng.choice([-2,-1,1,2])))
        accents = [p for p in MODES if p[0] % 2]
        modes = [(2,0), axial, petal, accents[int(rng.integers(len(accents)))]]
    elif index % 3 == 0:
        chosen = rng.choice(len(MODES), size=count, replace=False)
        modes = [MODES[i] for i in chosen]
    else:
        # Bias part of the search toward a vertical opening pose and split petals.
        pair = int(rng.choice([1,2]))
        pool = [(2,0), (2,pair), (2,-pair)]
        if index % 3 == 1:
            pool += [p for p in MODES if p[0] % 2]
        else:
            pool += [(0,0), (4,0), (4,pair), (4,-pair)]
        flank = rng.choice(len(pool)-1, size=count-1, replace=False)
        modes = [pool[0], *(pool[i+1] for i in flank)]
    terms = [[l,m,round(float(rng.uniform(.36,1.3)),3),
             round(float(rng.random()),3) if j else 0,
             int(rng.choice([-2,-1,0,1,2])) if j else 0] for j,(l,m) in enumerate(modes)]
    if has_accent:
        terms[-1][2] = round(float(rng.uniform(.16,.65)),3)
    divisor = gcd(*(row[4] for row in terms)) or 1
    for row in terms:
        row[4] //= divisor
    return terms


def spin_only(terms):
    # If k = a*m+b, the entire movie is just an azimuthal turn and global phase.
    m, k = np.array([(r[1], r[4]) for r in terms]).T
    different = np.flatnonzero(m != m[0])
    if not len(different):
        return np.all(k == k[0])
    i = different[0]
    return np.all((k-k[0])*(m[i]-m[0]) == (m-m[0])*(k[i]-k[0]))


def search(seed=31415, trials=3600):
    rng = np.random.default_rng(seed)
    xyz = directions(180)
    table = basis(xyz)
    x,y,z = xyz.T
    opening = centered(.85*(3*z*z-1)**2 + .38*np.exp(-18*z*z))
    # A four-petal target in several upright planes and two inclinations.
    clovers = []
    for azimuth in (-.6,.15,.65):
        h = x*np.cos(azimuth)+y*np.sin(azimuth)
        for angle in (0,np.pi/4):
            u,v = h*np.cos(angle)+z*np.sin(angle), z*np.cos(angle)-h*np.sin(angle)
            clovers.append(centered((u*u-v*v)**2))
    clovers = np.asarray(clovers)
    times = np.arange(12)/12
    opposite_table = basis(-xyz)
    ranked = []
    for i in range(trials):
        terms = proposal(rng, i)
        if spin_only(terms):
            continue
        d = density(terms, table, times)
        fields = centered(d)
        axial = fields @ opening
        split = (fields @ clovers.T).max(axis=1)
        # Each shape must happen at its own beat. Look for an asymmetric later pose.
        odd = abs(d-density(terms, opposite_table, times)).mean(axis=1)/2
        scores = []
        for delta in (3,4,5,6):
            bend = np.maximum.reduce([np.roll(odd,-j) for j in range(delta+1,11)])
            change = 1-(fields*np.roll(fields,-delta,axis=0)).sum(axis=1)
            petals = np.roll(split,-delta)
            score = axial + petals + .45*np.minimum(axial,petals) + .58*np.minimum(bend,.9) + .42*np.minimum(change,1.2)
            scores.append(score)
        scores = np.asarray(scores)
        beat, start = np.unravel_index(scores.argmax(), scores.shape)
        score = float(scores[beat,start])
        for r in terms:
            r[3] = float((r[3]-times[start]*r[4])%1)
        ranked.append((score, terms))
    ranked.sort(key=lambda result: -result[0])
    finalists, seen = [], set()
    for score,terms in ranked:
        key = frozenset((r[0],r[1]) for r in terms)
        if key in seen:
            continue
        seen.add(key)
        finalists.append(terms)
        if len(finalists) == 12:
            break
    return finalists
