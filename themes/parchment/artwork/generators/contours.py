"""Related contours along one hillside. Positive spacing prevents folds in tight bays."""
from bisect import bisect_right
import math

from .variation import noise, stream


def hillside(anchors, gaps, seed, roughness, direction=(1,-1), step=2.2):
    """Interpolate height along the drawing; each contour steps farther up the same slope."""
    dx,dy = (v / math.hypot(*direction) for v in direction)
    nx,ny = -dy,dx
    along = [x*dx+y*dy for x,y in anchors]
    height = [x*nx+y*ny for x,y in anchors]
    if any(b<=a for a,b in zip(along,along[1:])):
        raise ValueError("Contour anchors must progress along the drawing direction.")
    grades = [(b-a)/(t-s) for a,b,s,t in zip(height,height[1:],along,along[1:])]
    slopes = [grades[0]]
    for a,b in zip(grades,grades[1:]):
        slopes.append(0 if a*b<=0 else 2*a*b/(a+b))
    slopes.append(grades[-1])

    length = along[-1]-along[0]
    count = math.ceil(length/step)
    surface = stream(seed,"hillside")
    broad, fine = noise(surface,length,26), noise(surface,length,7)
    grade = noise(surface,length,115)
    weathering = [noise(stream(seed,f"slope-{i}"),length,60) for i in range(len(gaps))]
    result = [[] for _ in range(len(gaps)+1)]
    for j in range(count+1):
        distance = j*length/count
        s = along[0]+distance
        i = min(len(grades)-1,bisect_right(along,s)-1)
        span = along[i+1]-along[i]
        t = (s-along[i])/span
        # Cubic Hermite interpolation with level tangents at each crest/trough.
        n = (1-t)**2*((1+2*t)*height[i]+t*span*slopes[i])
        n += t*t*((3-2*t)*height[i+1]-(1-t)*span*slopes[i+1])
        n += roughness*(2.5*broad(distance)+.85*fine(distance))
        for line_index, line in enumerate(result):
            if line_index:
                band = line_index-1
                n += gaps[band]*(1+.35*grade(distance)+.29*weathering[band](distance))
            line.append((s*dx+n*nx,s*dy+n*ny))
    return result
