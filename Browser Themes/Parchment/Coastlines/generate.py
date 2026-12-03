"""Generate the Parchment coast layers. Python 3.10+. Only --previews needs Pillow."""
import argparse
from bisect import bisect_right
from itertools import accumulate
from math import ceil, cos, dist, floor, hypot, pi, radians, sin
from pathlib import Path
from random import Random

SIZE = (2560, 1440)
INK, PALE = "#785737", "#AC8964"
STROKE = 3.0  # final artboard pixels
# Anchor coordinates use the 1280 x 720 half-size sketch, origin at top left.
# Out-of-frame endpoints give continuous ink at the trim.
LEFT = [
    (303,-16),(311,12),(300,38),(283,52),(301,64),(330,63),(347,58),
    (379,63),(393,84),(374,91),(350,106),(332,105),(317,98),(301,103),
    (273,96),(263,110),(237,125),(228,147),(234,174),(241,203),(229,216),
    (215,207),(206,188),(190,181),(175,201),(159,218),(161,227),(148,239),
    (145,256),(131,259),(129,268),(144,279),(151,299),(160,312),
    (145,322),(125,329),(113,331),(116,337),(112,343),(100,351),(100,362),(109,357),(115,347),(119,350),(113,368),(100,376),(95,378),
    (94,393),(81,405),(69,405),(51,410),(59,430),(76,455),(80,466),
    (64,462),(50,469),(47,482),(59,501),(75,518),(88,525),(111,540),
    (120,553),(133,569),(148,575),(163,593),(147,599),(117,614),
    (94,627),(77,635),(55,631),(33,639),(15,647),(7,663),(15,675),(-15,705)
]
RIGHT = [
    (1298,62),(1274,75),(1267,94),(1241,83),(1227,95),(1213,111),
    (1209,130),(1213,147),(1200,167),(1187,182),(1174,188),(1155,184),
    (1146,196),(1132,191),(1123,193),(1132,199),(1128,204),(1111,216),(1106,231),(1114,247),(1129,262),
    (1128,280),(1123,292),(1106,306),(1091,315),(1071,314),(1068,322),(1074,321),(1078,317),(1080,322),(1066,332),
    (1059,347),(1049,356),(1045,373),(1057,385),(1074,390),(1090,382),
    (1109,386),(1113,397),(1102,407),(1093,426),(1108,432),(1111,441),
    (1096,449),(1104,459),(1095,467),(1113,475),(1122,493),(1133,502),
    (1152,496),(1168,487),(1179,480),(1190,494),(1205,511),(1192,522),
    (1182,531),(1173,549),(1171,564),(1180,577),(1185,589),(1206,591),
    (1224,587),(1243,590),(1254,603),(1264,619),(1255,643),(1273,649),(1298,662)
]
# Named outlines let each island keep its own random stream when another is edited.
ISLANDS = {
    "western sound": [(255,148),(267,151),(280,147),(291,158),(304,179),(299,193),(286,215),(273,207),(257,201),(252,187),(259,170)],
    "western shoal": [(201,290),(207,277),(215,263),(225,274),(232,287),(225,299),(210,303),(198,298)],
    "western toe": [(131,672),(144,662),(162,658),(182,668),(189,683),(179,702),(157,700),(136,691),(141,681),(128,683)],
    "northern hook": [(1090,114),(1118,114),(1130,103),(1144,97),(1161,106),(1171,117),(1173,136),(1166,144),(1153,137),(1142,149),(1128,156),(1111,149),(1097,137)],
    "eastern shelf": [(1054,608),(1061,593),(1083,577),(1091,579),(1087,590),(1094,589),(1099,604),(1114,614),(1130,617),(1147,631),(1142,649),(1125,657),(1114,668),(1092,666),(1074,661),(1064,647),(1068,629)],
}
# Small reefs follow the dots on the sketch. Sizes are half-length and half-width.
# A single tapered rock profile is distorted by the noise as well as size and angle.
REEFS = [
    (1190,73,14,8,-57),(1225,52,14,11,-36),(1054,154,13,6,-36),
    (1080,184,19,12,-28),(1025,197,9,6,17),(1049,238,15,10,60),
    (1080,265,11,8,-62),(1127,569,12,8,-48),(1198,646,12,7,-18),
    (111,497,6,4,22),(65,589,7,4,-32),(18,591,6,4,24),
]


def blend(a, b, t):
    return tuple(p + (q-p)*t for p, q in zip(a, b))


def regular_stations(anchors, closed):
    """Round anchor corners, then sample by distance so detail has a size in pixels."""
    points = [(2*x, 2*y) for x, y in anchors]
    for _ in range(2):
        pairs = zip(points, points[1:] + (points[:1] if closed else []))
        rounded = [blend(a, b, t) for a, b in pairs for t in (.19, .81)]
        points = rounded if closed else [points[0], *rounded, points[-1]]
    if closed:
        points.append(points[0])
    lengths = list(accumulate((dist(a,b) for a,b in zip(points,points[1:])), initial=0))
    total = lengths[-1]
    count = ceil(total / 2)
    stations = []
    for i in range(count + (0 if closed else 1)):
        s = total*i/count
        j = min(bisect_right(lengths,s)-1,len(points)-2)
        stations.append(blend(points[j],points[j+1],(s-lengths[j])/(lengths[j+1]-lengths[j])))
    return stations, total


def grain(key):
    """Smooth random values between adjacent integer positions on a ruler."""
    knots = {}

    def sample(t):
        i = floor(t)
        for j in (i, i+1):
            if j not in knots:
                knots[j] = Random(f"{key}/{j}").uniform(-1, 1)
        f = t-i
        return knots[i] + (knots[i+1]-knots[i])*f*f*(3-2*f)

    return sample


def warp_for(name, length, options, closed):
    # Each band slides parallel strips sideways. A strip's displacement depends
    # only on its position across the strips, so a bend cannot fold over itself.
    rng = Random(f"{options.seed}/{name}")
    scale = min(1, length/650) if closed else 1
    bands = []
    for spacing, amplitude in [(86,22), (32,12), (13,6.4), (5.8,2.8)][:options.detail]:
        angle = rng.uniform(0, pi)
        for direction, strength in [(angle, 1), (angle+pi/2, .72)]:
            bands.append((cos(direction), sin(direction), max(4,spacing*scale),
                          amplitude*scale*options.roughness*strength, grain(rng.getrandbits(64))))
    exposure = grain(f"{options.seed}/{name}/exposure")

    def warp(point):
        x, y = point
        for dx, dy, spacing, relief, noise in bands:
            across = x*dx + y*dy
            shift = relief * noise(across/spacing) * (.95 + .5*exposure(across/(225*scale)))
            x, y = x-dy*shift, y+dx*shift
        return x, y

    return warp


def coast(anchors, name, options, closed=False, sea_side=1):
    points, length = regular_stations(anchors, closed)
    warp = warp_for(name, length, options, closed)
    width = STROKE if not closed else 2.1+.6*min(1,length/650)
    strokes = [([warp(p) for p in points], closed, INK, width, 1)]
    if not options.shorelines or length < 240:
        return strokes

    # Short tide marks on the seaward side of gentle bends. Stop a mark at a
    # sharp turn where an offset line would pinch or cross a narrow headland.
    rng = Random(f"{options.seed}/{name}/tides")
    i = rng.randint(12,30)
    while i < len(points)-24:
        end = min(len(points)-10, i+rng.randint(17,66))
        tide = []
        for j in range(i,end):
            x,y = points[j]
            ax,ay = points[j-8]
            bx,by = points[j+8]
            dx,dy = bx-ax,by-ay
            chord = hypot(dx,dy)
            if chord < .96*(hypot(x-ax,y-ay)+hypot(bx-x,by-y)):
                break
            offset = sea_side*(9 + 4*sin(pi*(j-i)/(end-i))) / chord
            tide.append(warp((x+dy*offset,y-dx*offset)))
        if len(tide) >= 10:
            strokes.append((tide,False,PALE,1.3,.58))
        i = j+rng.randint(18,57)
    return strokes


def write_layer(path, strokes):
    lines = ['<svg xmlns="http://www.w3.org/2000/svg" width="2560" height="1440" viewBox="0 0 2560 1440">',
             '<g fill="none" stroke-linecap="round" stroke-linejoin="round">']
    for points, closed, ink, width, opacity in strokes:
        coords = ' '.join(f'{x:.1f},{y:.1f}' for x,y in points)
        lines.append(f'<path stroke="{ink}" stroke-width="{width:.2f}" stroke-opacity="{opacity}" d="M{coords}{" Z" if closed else ""}"/>')
    path.write_text('\n'.join([*lines,'</g>','</svg>','']), encoding='utf-8')


def preview(strokes):
    from PIL import Image, ImageColor, ImageDraw
    scale = 3
    im = Image.new("RGBA", tuple(scale*d for d in SIZE))
    pen = ImageDraw.Draw(im)
    for points, closed, ink, width, opacity in strokes:
        xy = [(round(scale*x),round(scale*y)) for x,y in points]
        pen.line(xy + (xy[:1] if closed else []), fill=(*ImageColor.getrgb(ink),round(opacity*255)),
                 width=round(scale*width), joint='curve')
    return im.resize(SIZE, Image.Resampling.LANCZOS)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--seed', type=int, default=1492)
    parser.add_argument('--roughness', type=float, default=1, help='displacement multiplier (0 to 2)')
    parser.add_argument('--detail', type=int, choices=range(1,5), default=4, help='number of spatial scales')
    parser.add_argument('--shorelines', action=argparse.BooleanOptionalAction, default=True)
    parser.add_argument('--previews', action='store_true', help='also render PNGs using Pillow')
    parser.add_argument('--out', type=Path, default=Path(__file__).resolve().parent)
    opt = parser.parse_args()
    if not 0 <= opt.roughness <= 2:
        parser.error('--roughness must be between 0 and 2')
    opt.out.mkdir(parents=True,exist_ok=True)
    islands = dict(ISLANDS)
    for x,y,a,b,angle in REEFS:
        rng = Random(f'{opt.seed}/reef/{x}/{y}')
        theta = radians(angle)
        lip = rng.uniform(-.6,.3)
        outline = [(-1,0),(-.42,-.62),(lip,-1),(.45,-.69),(1,-.2),(.72,.35),(.24,.47),(-.2,1),(-.77,.48)]
        islands[f'reef-{x}-{y}'] = [(x+u*a*cos(theta)-v*b*sin(theta),y+u*a*sin(theta)+v*b*cos(theta)) for u,v in outline]
    layers = {
        'left': coast(LEFT,'left',opt),
        'right': coast(RIGHT,'right',opt,sea_side=-1),
        'islands': [stroke for name, anchors in islands.items() for stroke in coast(anchors,name,opt,closed=True)],
    }
    if opt.previews:
        from PIL import Image
        paper = Image.new('RGBA', SIZE, '#F7EED7')
    for name, strokes in layers.items():
        path = opt.out / f'coastline-{name}.svg'
        write_layer(path, strokes)
        if opt.previews:
            image = preview(strokes)
            image.save(path.with_suffix('.png'))
            paper.alpha_composite(image)
    if opt.previews:
        paper.convert('RGB').save(opt.out/'placement-preview.png')


if __name__ == '__main__':
    main()
