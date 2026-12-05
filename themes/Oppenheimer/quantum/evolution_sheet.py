"""Photograph each live Oppenheimer form at five exact times on Atlas Home."""
import io
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageStat


HERE = Path(__file__).resolve().parent
MATTE = "#181917"
FRACTIONS = (0, 0.25, 0.5, 0.75, 1)


def packets(client):
    choices = client.script("""
        return Array.from(document.querySelector('#quantum-packet').options, o => [o.value, o.textContent]);
    """)
    assert {key for key, _ in choices} == {"torus-pure", "torus", "axial"}, choices
    return choices


def font(family, size, weight=450):
    fonts = HERE.parents[1] / "shared/fonts"
    face = ImageFont.truetype(str(fonts / f"{family}-normal-latin.woff2"), size)
    face.set_variation_by_axes([weight])
    return face


def compose(rows, output):
    cell, top, padding = 360, 174, 44
    title = font("cormorant-garamond", 68, 540)
    name = font("cormorant-garamond", 32, 560)
    label = font("source-sans-3", 23)
    left = max(215, int(max(name.getlength(caption) for caption, _ in rows)) + 2*padding)
    width = left + len(FRACTIONS)*cell + padding
    sheet = Image.new("RGB", (width, top + len(rows)*cell + 78), MATTE)
    draw = ImageDraw.Draw(sheet)
    text, dim, line = "#eee1c5", "#bfae91", "#685b48"
    title_text = "Quantum forms" if len(rows) > 1 else rows[0][0]
    draw.text((padding, 76), title_text, fill=text, font=title, anchor="ls")
    draw.text((width-padding, 71), "Atlas  /  Oppenheimer", fill=dim, font=label, anchor="rs")
    draw.line((padding,102,width-padding,102), fill=line)
    draw.text((padding,147), "Form", font=label, fill=dim, anchor="ls")
    for column, fraction in enumerate(FRACTIONS):
        x = left + cell*(column+0.5)
        draw.text((x,147), f"{100 * fraction:g}%", fill=dim, font=label, anchor="ms")
    for row, (caption, views) in enumerate(rows):
        y = top + row*cell
        draw.text((padding, y+cell//2-2), caption, font=name, fill=text, anchor="ls")
        for column, frame in enumerate(views):
            sheet.paste(frame.resize((cell,cell), Image.Resampling.LANCZOS), (left+column*cell,y))
        draw.line((padding,y+cell-1,width-padding,y+cell-1), fill=line)
    draw.text((padding,sheet.height-29),
              "One cycle   ·   Shared camera, magnification and lighting",
              fill=dim, font=label, anchor="ls")
    output.parent.mkdir(exist_ok=True, parents=True)
    sheet.save(output, format="WEBP", lossless=True, method=5)


def seek(client, wait, packet, fraction):
    client.script("""
        const [packet, fraction] = arguments;
        const hub = document.querySelector('#quantum-hub');
        hub.dispatchEvent(new CustomEvent('quantum-sample', {detail:{packet, fraction}}));
    """, packet, fraction)
    wait(lambda: client.script("return document.querySelector('#quantum-hub').dataset.sampled;")
         == f"{packet}:{fraction:g}", f"{packet} at {fraction:g} painted")
    # Keep the actual 100% sample, so an endpoint mismatch stays visible.
    rendered = float(client.script("return document.querySelector('#quantum-hub').dataset.phase;"))
    assert abs(rendered - fraction) < 1e-7, (packet, fraction, rendered)


def set_matte(client):
    # Only the matte and neighboring pin chrome are changed for the contact sheet.
    client.script("""
        const style = document.createElement('style'); style.id='comparison-matte';
        style.textContent = `
            body[data-mode="control"][data-section="home"] { background: #181917; }
            #pinned-primary, #quantum-playback, .compass-composition::before { visibility: hidden; }
            #quantum-hub { outline: none; }
        `;
        document.head.append(style);
    """)


def luminous_extent(image):
    """Diameter of the blurred cloud 12 luminance levels above its uniform matte."""
    gray = image.convert("L")
    matte = Image.new("L", gray.size, gray.getpixel((0,0)))
    smoothed = ImageChops.subtract(gray, matte).filter(ImageFilter.GaussianBlur(6))
    mask = smoothed.point(lambda value: 255 if value >= 12 else 0)
    diameter = 0
    for angle in range(0, 180, 5):
        bounds = mask.rotate(angle, expand=True).getbbox()
        if bounds:
            diameter = max(diameter, bounds[2]-bounds[0])
    assert diameter > 0, "The captured cloud has no visible material."
    w, h = gray.size
    radius = max(2, w//40)
    center = smoothed.crop((w//2-radius,h//2-radius,w//2+radius,h//2+radius))
    return {"diameterPx":diameter, "centerToPeak": round(ImageStat.Stat(center).mean[0]/smoothed.getextrema()[1],3)}


def capture(client, snapshot, wait, output, frames_dir=None, packet=None):
    set_matte(client)
    rows = []
    reference = None
    choices = packets(client)
    if packet:
        choices = [(key, caption) for key, caption in choices if key == packet]
        if not choices:
            raise ValueError(f"Unknown packet: {packet}")
    for key, caption in choices:
        views = []
        for fraction in FRACTIONS:
            seek(client, wait, key, fraction)
            current = client.script("""
                const h = document.querySelector('#quantum-hub');
                return [h.dataset.yaw, h.dataset.pitch, Number(h.dataset.aperture)];
            """)
            image = Image.open(io.BytesIO(snapshot(client, "#quantum-cloud"))).convert("RGB")
            current.extend(image.size)
            reference = current if reference is None else reference
            assert current == reference and current[2] > 0, ("Camera or physical scale changed.", current, reference)
            if frames_dir:
                frames_dir.mkdir(parents=True, exist_ok=True)
                image.save(frames_dir / f"{key}-{int(fraction*100):03d}.png")
            views.append(image)
        # Luminance differences measure redistribution as it appears in the image.
        luma = [im.convert("L") for im in views]
        differences = [ImageStat.Stat(ImageChops.difference(luma[0], other)).mean[0] for other in luma[1:]]
        if key in ("torus-pure", "axial"):
            assert max(differences) < .05, ("A pure orbital should be stationary.", differences)
        else:
            assert max(differences) > .15, (key, "Minimal change through one cycle.", differences)
        assert differences[-1] < .05, (key, "Loop did not close.", differences[-1])
        sizes = [luminous_extent(frame) for frame in views]
        if key in ("torus", "torus-pure"):
            assert max(s["centerToPeak"] for s in sizes) < 0.5, (key, "Opening is lost from the Home view.", sizes)
        print(f"{key}: change {max(differences):.2f}, endpoint {differences[-1]:.3f}, "
              f"diameters {[s['diameterPx'] for s in sizes]}, center/peak {[s['centerToPeak'] for s in sizes]}", flush=True)
        letter = {"torus-pure":"A", "torus":"A+", "axial":"B"}[key]
        rows.append((f"{letter}  ·  {caption}", views))
    compose(rows, output)
    print(f"Comparison: {output.resolve()}", flush=True)
