"""Reproducible, separately named variations for artwork made offline."""
import hashlib
import math
import random


def stream(seed, name):
    """Adding a detail to one stroke must not change another stroke."""
    digest = hashlib.sha256(f"{seed}/{name}".encode("utf-8")).digest()
    return random.Random(int.from_bytes(digest, "big"))


def mix(a, b, t):
    return a + (b - a) * t


def smooth(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def noise(rng, length, wavelength):
    """Bounded, continuous variation; x and wavelength use drawing units."""
    knots = [rng.uniform(-1, 1) for _ in range(math.ceil(length / wavelength) + 2)]

    def at(x):
        x = min(length, max(0, x)) / wavelength
        i = int(x)
        return mix(knots[i], knots[i + 1], smooth(x - i))

    return at
