"""Sample editable curves, measure distance along them, and offset normal to the ink."""
import math

from .variation import noise, smooth


def sample(anchors, step=3):
    """Catmull-Rom interpolation through the artist's anchors, including both ends."""
    points = []
    for i, (a, b) in enumerate(zip(anchors, anchors[1:])):
        prev, following = anchors[max(0, i - 1)], anchors[min(len(anchors) - 1, i + 2)]
        count = max(1, math.ceil(math.dist(a, b) / step))
        for j in range(count):
            t = j / count
            def coord(k):
                m, n = (b[k] - prev[k]) / 2, (following[k] - a[k]) / 2
                return a[k] + t * (m + t * (3*(b[k]-a[k]) - 2*m - n + t*(2*(a[k]-b[k]) + m + n)))
            points.append((coord(0), coord(1)))
    return [*points, anchors[-1]]


def measure(points):
    distances, normals = [0.0], []
    for a, b in zip(points, points[1:]):
        distances.append(distances[-1] + math.dist(a, b))
    for i in range(len(points)):
        a, b = points[max(0, i-1)], points[min(len(points)-1, i+1)]
        length = math.dist(a, b)
        normals.append(((a[1]-b[1])/length, (b[0]-a[0])/length))
    return distances, normals


def offset(point, normal, amount):
    return point[0] + normal[0]*amount, point[1] + normal[1]*amount


def drift(points, rng, amplitude, wavelength):
    """Two scales of sideways movement, pinned at the ends to preserve joins."""
    distances, normals = measure(points)
    length = distances[-1]
    broad = noise(rng, length, wavelength)
    fine = noise(rng, length, wavelength / 4)
    result = []
    for p, n, s in zip(points, normals, distances):
        end = smooth(min(s, length-s) / min(wavelength, length/3))
        amount = amplitude * end * (.78*broad(s) + .22*fine(s))
        result.append(offset(p, n, amount))
    return result


def path(points, closed=False):
    coords = " ".join(f"{x:.2f},{y:.2f}" for x, y in points)
    return "M" + coords + ("Z" if closed else "")
