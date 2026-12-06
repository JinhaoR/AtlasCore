"""Reproduce the study in desktop Firefox in a disposable profile."""
import argparse
import base64
import io
import json
from pathlib import Path
from statistics import median
import subprocess
import sys
import time

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from plates import INK, PAPER, font, gallery, page


def still(client, count, zoom=1):
    uri = page(client, f"(renderer.draw({count},{zoom}), canvas.toDataURL())")
    return Image.open(io.BytesIO(base64.b64decode(uri.split(",")[1]))).convert("RGB")


def statics(client):
    sheet = Image.new("RGB", (1200, 1288), PAPER)
    labels = ImageDraw.Draw(sheet)
    for i, count in enumerate([10000, 25000, 50000, 100000]):
        x,y = 600*(i%2),644*(i//2)
        sheet.paste(still(client, count), (x,y))
        labels.text((x+300, y+620), f"{count:,} particles", font=font(23), fill=INK, anchor="mm")
    sheet.save(HERE / "static-counts.webp", quality=96, method=5)


def load_script(client, name):
    client.script("let s=document.createElement('script'); s.textContent=arguments[0]; document.body.append(s)",
                  (HERE / name).read_text(encoding="utf-8"))


def verify(client):
    load_script(client, "check.js")
    controls_ok = page(client, """(() => {
      const choose=(select,value)=>{select.value=value;select.dispatchEvent(new Event('change'));};
      draw();
      const original=canvas.toDataURL();
      choose(mode,'flow');
      if (play.disabled) return false;
      if (!playing) play.click();
      if (play.textContent!=='Pause') return false;
      play.click();
      if (playing) return false;
      choose(mode,'evolution');
      choose(count,'100000');
      detail.click();
      const changed=canvas.toDataURL()!==original;
      detail.click();
      choose(count,'50000');
      choose(mode,'static');
      return changed && play.disabled && !playing && canvas.toDataURL()===original;
    })()""")
    if not controls_ok:
        raise RuntimeError("View, count, detail or playback control failed")
    print(json.dumps(page(client, "checkField()"), indent=2))


def benchmark(client):
    load_script(client, "measure.js")
    results = {"machine": page(client, "machine()"), "runs": []}
    intervals = {}
    for count in [0, 10000, 25000, 50000, 100000, 100000, 50000, 25000, 10000]:
        page(client, f"(window.measured=null,measureField({count},true).then(v=>window.measured=v,e=>window.measured={{error:String(e)}}),true)")
        deadline = time.monotonic() + 60
        while time.monotonic() < deadline:
            data = page(client, "window.measured")
            if data is not None:
                break
            time.sleep(.2)
        if not data or data.get("error"):
            raise RuntimeError(f"Benchmark failed: {data}")
        intervals.setdefault(count, []).extend(data.pop("intervals"))
        results["runs"].append({"count": count, **data})
        print(count, data, flush=True)
    results["combined"] = [{"count": count, "frames": len(times), "medianMs": round(median(times),2),
                            "fps": round(1000*len(times)/sum(times),1)} for count,times in intervals.items()]
    (HERE / "performance.json").write_text(json.dumps(results, indent=2)+"\n", encoding="utf-8")


def film(client):
    panel, height, fps = 440, 482, 30
    labels = Image.new("RGB", (panel*3, height), PAPER)
    caption = ImageDraw.Draw(labels)
    for i, label in enumerate(["Static", "Flow", "Density evolution"]):
        caption.text((panel*(i+.5), panel+19), label, font=font(22), fill=INK, anchor="mm")
    page(client, f"(window.strip=document.createElement('canvas'),strip.width={3*panel},strip.height={panel},true)")
    cmd = ["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{panel*3}x{height}",
           "-r",str(fps),"-i","-","-c:v","libx264","-crf","14","-pix_fmt","yuv420p","-movflags","+faststart",str(HERE/"motion.mp4")]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for frame in range(7*fps):
            strength = min(1,frame/fps)
            strength = strength*strength*(3-2*strength)
            capture = f"""(() => {{
              const ctx=strip.getContext('2d');
              if ({frame}) {{renderer.advance(50000,1/60);renderer.advance(50000,1/60);}}
              else {{renderer.draw(50000);ctx.drawImage(canvas,0,0,{panel},{panel});}}
              for (const [i,e] of [0,{strength}].entries()) {{
                renderer.draw(50000,1,true,e);
                ctx.drawImage(canvas,(i+1)*{panel},0,{panel},{panel});
              }}
              return strip.toDataURL('image/png');
            }})()"""
            uri = page(client,capture)
            strip = Image.open(io.BytesIO(base64.b64decode(uri.split(",")[1])))
            labels.paste(strip,(0,0))
            encoder.stdin.write(labels.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Movie encoding failed")


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("task", nargs="?", choices=["static","film","bench","check"], default="static")
    task = args.parse_args().task
    with gallery() as (client, _):
        client.call("WebDriver:Navigate", url=(HERE / "index.html").as_uri())
        error = client.script("return document.querySelector('#status').textContent")
        if error:
            raise RuntimeError(error)
        {"static": statics, "film": film, "bench": benchmark, "check": verify}[task](client)
