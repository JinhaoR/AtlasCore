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
    result = page(client, "(() => {try{return checkField()}catch(e){return {error:String(e)}}})()")
    if "error" in result:
        raise RuntimeError(result["error"])
    print(json.dumps(result, indent=2))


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
    # Render the actual earlier shader with its original integrator. Only the
    # comparison exporter needs the Git revision; the viewer runs from files.
    before = subprocess.check_output(["git","show","aa444ad298f739de0221b9f2ab3e12949fb8f6cb:./renderer.js"],
                                     cwd=HERE, encoding="utf-8")
    client.script("""const s=document.createElement('script');
      s.textContent='window.beforeRenderer=(()=>{'+arguments[0]+';return particleRenderer;})();';
      document.body.append(s);s.remove();""", before)
    page(client, """(() => {
      const oldCanvas=document.createElement('canvas');
      oldCanvas.width=oldCanvas.height=600;
      const original=beforeRenderer(oldCanvas);
      const strip=document.createElement('canvas');
      strip.width=1200;strip.height=600;
      const ctx=strip.getContext('2d');
      window.compareFrame=(step,zoom)=>{
        for (const [i,r] of [original,renderer].entries()) {
          if (step) r.advance(50000,1/60);
          r.draw(50000,zoom,true,0);
          ctx.drawImage(r.gl.canvas,i*600,0);
        }
        return strip.toDataURL();
      };
      return true;
    })()""")

    def frame(step,zoom):
        uri = page(client,f"compareFrame({int(step)},{zoom})")
        return Image.open(io.BytesIO(base64.b64decode(uri.split(",")[1]))).convert("RGB")

    width,height,fps = 1200,644,60
    caption_font=font(22)
    def labelled(view, zoom):
        sheet = Image.new("RGB",(width,height),PAPER)
        sheet.paste(view,(0,44))
        draw = ImageDraw.Draw(sheet)
        for i,label in enumerate(["Original","Tuned"]):
            draw.text((300+600*i,21),f"{label}  ·  50,000 grains  ·  {zoom}×",
                      font=caption_font,fill=INK,anchor="mm")
        return sheet

    matched=labelled(frame(False,1),1)
    still_sheet=Image.new("RGB",(width,height+214),PAPER)
    still_sheet.paste(matched)
    close_up=labelled(frame(False,2),2)
    still_sheet.paste(close_up.crop((0,0,width,44)),(0,height))
    still_sheet.paste(close_up.crop((0,104,width,274)),(0,height+44))
    still_sheet.save(HERE/"comparison.webp",lossless=True,method=4)

    cmd = ["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{width}x{height}",
           "-r",str(fps),"-i","-","-c:v","libx264","-preset","slow","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart",str(HERE/"motion.mp4")]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        encoder.stdin.write(matched.tobytes())
        for i in range(1,6*fps):
            zoom=1 if i<3*fps else 2
            encoder.stdin.write(labelled(frame(True,zoom),zoom).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Movie encoding failed")


def verify_loop(client):
    load_script(client, "loop-check.js")
    report=page(client,"(() => {try{return checkLoop()}catch(e){return {error:String(e)}}})()")
    print(json.dumps(report),flush=True)
    if "error" in report or report["glError"] or report["worstDistance"]>.065 or report["maxStep"]>.14:
        raise RuntimeError("Loop distribution or continuity check failed")
    # Start a real drag just inside a morph. Firefox supplies pointer capture.
    page(client,"(() => {for(let t=0;t<HOLD_SECONDS+.1;t+=1/60) renderer.advance(50000,1/60);draw();play.click();return true})()")
    x,y=page(client,"(() => {const r=canvas.getBoundingClientRect();return [Math.round(r.left+r.width*.5),Math.round(r.top+100)]})()")
    before=page(client,"renderer.seconds")
    client.call("WebDriver:PerformActions", actions=[{"type":"pointer","id":"orbit","parameters":{"pointerType":"mouse"},
        "actions":[{"type":"pointerMove","x":x,"y":y},{"type":"pointerDown","button":0},
                   {"type":"pointerMove","duration":180,"x":x+64,"y":y+42},{"type":"pointerUp","button":0}]}])
    client.call("WebDriver:ReleaseActions")
    after=page(client,"(play.click(),renderer.seconds)")
    ok=page(client,"""(() => {
      const sample=renderer.snapshot(1024);
      if (view.some((v,i)=>Math.abs(v-defaultView[i])<.01)) return false;
      draw();const dragged=canvas.toDataURL();
      document.querySelector('#reset').click();
      if (canvas.toDataURL()===dragged) return false;
      for (const n of ['10000','100000','50000']) {count.value=n;count.dispatchEvent(new Event('change'));}
      const positions=renderer.snapshot(1024);
      return view.every((v,i)=>v===defaultView[i]) && sample.every((v,i)=>v===positions[i]);
    })()""")
    if not ok or after<=before or after!=page(client,"renderer.seconds"):
        raise RuntimeError("Drag, reset, pause or count check failed")


def loop_benchmark(client):
    load_script(client,"measure.js")
    page(client,"(window.result=null,measureLoop().then(r=>window.result=r,e=>window.result={error:String(e)}),true)")
    deadline=time.monotonic()+page(client,"cycleSeconds")*2+10
    while time.monotonic()<deadline:
        time.sleep(.25)
        result=page(client,"window.result")
        if result is not None:
            if "error" in result:
                raise RuntimeError(result["error"])
            print(json.dumps(result),flush=True)
            (HERE/"loop-performance.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")
            return
    raise RuntimeError("Loop benchmark timed out")


def loop_film(client):
    fps=30
    orbitals,hold,morph,cycle=page(client,"[orbitals,HOLD_SECONDS,MORPH_SECONDS,cycleSeconds]")
    size=600
    sheet=Image.new("RGB",(len(orbitals)*220,496),PAPER)
    text=ImageDraw.Draw(sheet)
    captures={}
    for i,(name,l,m) in enumerate(orbitals):
        x=220*i
        text.text((x+110,13),name,font=font(18),fill=INK,anchor="mm")
        text.text((x+110,259),"Toward "+orbitals[(i+1)%len(orbitals)][0],font=font(16),fill=INK,anchor="mm")
        captures[round((i*(hold+morph)+hold/2)*fps)]=(x,27)
        captures[round((i*(hold+morph)+hold+morph/2)*fps)]=(x,274)
    label_font=font(19)
    movie=Image.new("RGB",(size,size+36),PAPER)
    caption=ImageDraw.Draw(movie)
    cmd=["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{size}x{size+36}",
         "-r",str(fps),"-i","-","-c:v","libx264","-preset","fast","-crf","20","-pix_fmt","yuv420p",
         "-movflags","+faststart",str(HERE/"orbital-loop.mp4")]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for i in range(round(cycle*fps)):
            capture=f"""(() => {{
              if ({i}) {{renderer.advance(50000,1/{2*fps});renderer.advance(50000,1/{2*fps});}}
              draw();return [canvas.toDataURL(),caption.textContent];
            }})()"""
            uri,label=page(client,capture)
            image=Image.open(io.BytesIO(base64.b64decode(uri.split(",")[1]))).convert("RGB")
            if i in captures:
                sheet.paste(image.resize((220,220),Image.Resampling.LANCZOS),captures[i])
            movie.paste(image,(0,0))
            caption.rectangle((0,size,size,size+36),fill=PAPER)
            caption.text((size//2,size+17),label,font=label_font,fill=INK,anchor="mm")
            encoder.stdin.write(movie.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Loop encoding failed")
    sheet.save(HERE/"orbital-loop.webp",quality=95,method=5)


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    tasks={"static":statics,"film":film,"bench":benchmark,"check":verify,
           "loop-check":verify_loop,"loop-film":loop_film,"loop-bench":loop_benchmark}
    args.add_argument("task", nargs="?", choices=tasks, default="loop-check")
    task = args.parse_args().task
    with gallery() as (client, _):
        query="?paused" if task.startswith("loop") else "?single"
        client.call("WebDriver:Navigate", url=(HERE / "index.html").as_uri()+query)
        error = client.script("return document.querySelector('#status').textContent")
        if error:
            raise RuntimeError(error)
        tasks[task](client)
