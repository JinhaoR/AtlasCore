"""Export the standalone gallery's own WebGL views in a disposable Firefox profile."""
import argparse
import base64
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
from contextlib import contextmanager

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
spec = importlib.util.spec_from_file_location("native", ROOT/"extension/scripts/firefox-e2e.py")
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)
PAPER = "#0b090f"
INK = "#f4e8d8"
MUTED = "#bdabae"


@contextmanager
def gallery():
    with tempfile.TemporaryDirectory(prefix="oppenheimer-gallery-") as directory:
        profile = Path(directory)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0))
            port = sock.getsockname()[1]
        prefs = {"marionette.port":port, "browser.shell.checkDefaultBrowser":False,
                 "browser.aboutwelcome.enabled":False, "datareporting.policy.dataSubmissionEnabled":False,
                 "network.proxy.type":1, "network.proxy.http":"127.0.0.1", "network.proxy.http_port":9,
                 "network.proxy.ssl":"127.0.0.1","network.proxy.ssl_port":9}
        (profile/"user.js").write_text("\n".join(f"user_pref({json.dumps(k)}, {json.dumps(v)});" for k,v in prefs.items()))
        exe = os.environ.get("FIREFOX_BINARY") or shutil.which("firefox") or r"C:\Program Files\Mozilla Firefox\firefox.exe"
        proc=subprocess.Popen([exe,"-no-remote","-profile",directory,"-marionette","about:blank"],
                              stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        client=None
        try:
            def connect():
                try: return native.Marionette(port)
                except ConnectionRefusedError: return None
            client=native.wait_for(connect,"gallery Firefox",35)
            client.call("WebDriver:NewSession")
            client.call("WebDriver:Navigate",url=(HERE/"index.html").as_uri())
            error=client.script("return document.querySelector('#fallback').textContent;")
            if error: raise RuntimeError(error)
            yield client,proc
        finally:
            if client:
                try:
                    if proc.poll() is None:client.call("Marionette:Quit",flags=["eForceQuit"])
                finally: client.socket.close()
            try: proc.wait(timeout=8)
            except subprocess.TimeoutExpired: proc.terminate();proc.wait()


def page(client, expression):
    return client.script("""
      const el=document.createElement('script');
      el.textContent='document.documentElement.dataset.plate=JSON.stringify('+arguments[0]+');';
      document.body.append(el);el.remove();
      const value=document.documentElement.dataset.plate;delete document.documentElement.dataset.plate;
      return JSON.parse(value);
    """,expression)


def photograph(client,a,b,t,angle,size,material="original",cycle=0):
    args=",".join(json.dumps(arg) for arg in [a,b,t,*angle,size,material,cycle])
    data=page(client,f"(draw({args}),canvas.toDataURL())")
    return Image.open(io.BytesIO(base64.b64decode(data.split(",")[1]))).convert("RGB")


def font(size,display=False):
    name="cormorant-garamond" if display else "source-sans-3"
    face=ImageFont.truetype(str(ROOT/f"themes/shared/fonts/{name}-normal-latin.woff2"),size)
    face.set_variation_by_axes([520 if display else 445])
    return face


def grid(client, dest, title, columns, rows, size, capture=photograph):
    image=Image.new("RGB",(196+size*len(columns)+22,108+(size+8)*len(rows)+16),PAPER)
    d=ImageDraw.Draw(image)
    d.text((24,12),title,font=font(43,True),fill=INK)
    for j,c in enumerate(columns):
        d.text((196+(j+.5)*size,80),c,font=font(19),fill=MUTED,anchor="mm")
    for i,(name,subtitle,frames) in enumerate(rows):
        y=105+i*(size+8)
        d.line((22,y-4,image.width-22,y-4),fill="#30292e")
        d.text((24,y+size*.5-17),name,font=font(23,True),fill=INK)
        d.text((24,y+size*.5+12),subtitle,font=font(17),fill=MUTED)
        for j,(a,b,t,angle,*material) in enumerate(frames):
            image.paste(capture(client,a,b,t,angle,size,*material),(196+j*size,y))
    image.save(dest,method=5,quality=94)


def run(client,dest,audition):
    names,forms,angles,sequence=page(client,"[names,OrbitalFields.forms,angles,sequence]")
    labels=[f"(4, {l}, {m})" for l,m in forms]
    hero=angles[1]
    sizes=158 if audition else 220
    rows=[(name,labels[i],[(i,i,0,angle) for angle in angles]) for i,name in enumerate(names)]
    grid(client,dest/"forms.webp","Ten orbital forms",["Front","Three-quarter","High"],rows,sizes)
    if audition:
        # All 45 unordered pairs, with the same middle density and same camera.
        n=100; image=Image.new("RGB",(10*n,10*n),PAPER); d=ImageDraw.Draw(image)
        for i in range(10):
            for j in range(i,10):
                image.paste(photograph(client,i,j,.5,hero,n),(j*n,i*n))
                d.text((j*n+2,i*n+1),f"{i}/{j}",font=font(13),fill=INK)
        image.save(dest/"pairs.webp",quality=91)
        return
    pairs=list(zip(sequence,sequence[1:]+sequence[:1]))
    times=[0,.25,.5,.75,1]
    rows=[(names[a],"to "+names[b],[(a,b,t,hero) for t in times]) for a,b in pairs]
    grid(client,dest/"transitions.webp","The handoffs",["Hold","25%","50%","75%","Hold"],rows,176)
    # A compact hero plate with larger individual sculptures.
    size=320
    stills=[(4,angles[0]),(7,hero),(8,hero),(1,hero),(3,hero),(9,angles[2])]
    image=Image.new("RGB",(size*3,(size+72)*2),PAPER);d=ImageDraw.Draw(image)
    for j,(i,angle) in enumerate(stills):
        x,y=(j%3)*size,(j//3)*(size+72)
        image.paste(photograph(client,i,i,0,angle,size),(x,y))
        d.text((x+size*.5,y+size+12),names[i],font=font(27,True),fill=INK,anchor="mt")
        d.text((x+size*.5,y+size+43),labels[i],font=font(16),fill=MUTED,anchor="mt")
    image.save(dest/"selection.webp",quality=95)
    fps=30;size=480
    with tempfile.TemporaryDirectory(prefix="orbital-encode-") as folder:
        target=Path(folder)/"loop.mp4"
        command=["ffmpeg","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{size}x{size}",
                 "-r",str(fps),"-i","-","-c:v","libx264","-crf","16","-pix_fmt","yuv420p","-movflags","+faststart",str(target)]
        with subprocess.Popen(command,stdin=subprocess.PIPE) as encoder:
            for a,b in pairs:
                still=photograph(client,a,b,0,hero,size).tobytes()
                for _ in range(45):encoder.stdin.write(still)
                for k in range(1,19):
                    encoder.stdin.write(photograph(client,a,b,k/18,hero,size).tobytes())
            encoder.stdin.close()
            if encoder.wait():raise RuntimeError("Movie encoding failed")
        shutil.copyfile(target,dest/"loop.mp4")

def materials(client,dest):
    names,forms,hero,seq=page(client,"[names,OrbitalFields.forms,angles[1],sequence]")
    rows=[(title,"",[(i,i,0,hero,material) for i in seq])
          for title,material in [("Previous field","previous"),("Refined field","field")]]
    def still(client,a,b,t,angle,size,material):
        if material=="field":
            return photograph(client,a,b,t,angle,size,material,seq.index(a)/len(seq))
        data=subprocess.check_output(["ffmpeg","-v","error","-i",str(HERE/"first-field.mp4"),
            "-vf",f"select=eq(n\\,{seq.index(a)*63}),scale={size}:{size}:flags=lanczos","-frames:v","1",
            "-f","image2pipe","-c:v","png","-"])
        return Image.open(io.BytesIO(data)).convert("RGB")
    grid(client,dest/"materials.webp","Material study",
         [f"(4, {forms[i][0]}, {forms[i][1]})" for i in seq],rows,264,still)
    size,fps=480,30
    with tempfile.TemporaryDirectory(prefix="field-encode-") as directory:
        target=Path(directory)/"field-loop.mp4"
        compare=Path(directory)/"material-comparison.mp4"
        cmd=["ffmpeg","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{size}x{size}",
             "-r",str(fps),"-i","-","-c:v","libx264","-crf","13","-pix_fmt","yuv420p","-movflags","+faststart",str(target)]
        with subprocess.Popen(cmd,stdin=subprocess.PIPE) as encoder:
            for step,a in enumerate(seq):
                b=seq[(step+1)%len(seq)]
                for frame in range(63):
                    u=max(0,(frame-44)/18)
                    clock=(63*step+frame)/(63*len(seq))
                    encoder.stdin.write(photograph(client,a,b,u,hero,size,"field",clock).tobytes())
            encoder.stdin.close()
            if encoder.wait():raise RuntimeError("Field movie encoding failed")
        # Compare with the first luminous field, using its untouched frames.
        subprocess.run(["ffmpeg","-v","error","-i",str(HERE/"first-field.mp4"),"-i",str(target),
                        "-filter_complex","hstack=inputs=2","-c:v","libx264","-crf","13","-pix_fmt","yuv420p",
                        "-movflags","+faststart",str(compare)],check=True)
        for movie in [target,compare]:shutil.copyfile(movie,dest/movie.name)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output",type=Path,default=HERE)
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument("--audition",action="store_true")
    mode.add_argument("--materials",action="store_true",help="Export the luminous treatment and synchronized comparison")
    mode.add_argument("--open",action="store_true",help="Leave the offline gallery open in a disposable Firefox")
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with gallery() as (client,proc):
        if args.open:
            print("Orbital gallery is open",flush=True)
            proc.wait()
        elif args.materials:
            materials(client,args.output)
        else:
            run(client,args.output,args.audition)
