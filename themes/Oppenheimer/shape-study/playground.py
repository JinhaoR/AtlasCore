"""Low-resolution shape auditions. Run with no arguments to play and edit."""
import argparse
import json
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter

from fields import baseline, basis, density, directions, search, validate


ROOT = Path(__file__).resolve().parent
BACKGROUND = (21, 22, 23)
VIEW = (.28, .23)
CYCLE = 5


class Cloud:
    def __init__(self):
        rng = np.random.default_rng(42)
        xyz = directions(4800) + rng.normal(0,.009,(4800,3))
        self.xyz = xyz / np.linalg.norm(xyz,axis=1)[:,None]
        self.table = basis(self.xyz)
        # Grains sample a band of fixed density levels on the outer side of a
        # common radial envelope. The empty directions and lobes are in the data.
        self.level = np.exp(rng.normal(0,.10,len(xyz)))
        r = np.linspace(.12, 4, 4096)
        radial = r/(r*r+.11**2)*np.exp(-.32*r*r)
        self.radii, self.amplitudes = r[::-1], radial[::-1]

    def frame(self, terms, phase, size=144, view=VIEW):
        d = baseline(self.xyz, phase) if terms is None else density(terms,self.table,[phase % 1])[0]
        level = self.level/np.sqrt(np.maximum(d,1e-14))
        radius = np.interp(level,self.amplitudes,self.radii,right=0)
        x,y,z = (self.xyz*radius[:,None]).T
        yaw,pitch = view
        u = np.cos(yaw)*x + np.sin(yaw)*y
        depth = -np.sin(yaw)*x + np.cos(yaw)*y
        v = np.cos(pitch)*z + np.sin(pitch)*depth
        depth = np.cos(pitch)*depth - np.sin(pitch)*z
        # Orthographic view with a fixed exposure and size across all frames.
        scale = size*.31
        px,py = size/2 + scale*u, size/2 - scale*v
        ix,iy = px.astype(int), py.astype(int)
        visible = (radius>0) & (ix>=0) & (iy>=0) & (ix<size-1) & (iy<size-1)
        ix,iy,depth = ix[visible],iy[visible],depth[visible]
        dx,dy = px[visible]-ix,py[visible]-iy
        warm = np.clip(.51+.50*depth,0,1)
        idx = iy*size+ix
        def splat(light):
            image = np.zeros(size*size)
            for offset,weight in [(0,(1-dx)*(1-dy)),(1,dx*(1-dy)),(size,(1-dx)*dy),(size+1,dx*dy)]:
                image += np.bincount(idx+offset,light*weight,minlength=size*size)
            field = image.reshape(size,size) * (size/144)**2
            return 1-np.exp(-1.06*gaussian_filter(field,.84))
        # Solid-angle sampling crowds the valley where petals meet. Give the
        # larger projected shells their share of light so the tips stay legible.
        light = (.48+.80*warm)*(.35+1.6*radius[visible]**2)
        front, back = splat(light*warm), splat(light*(1-warm))
        rgb = np.array(BACKGROUND) + front[:,:,None]*[181,147,98] + back[:,:,None]*[66,97,111]
        return Image.fromarray(np.uint8(np.clip(rgb,0,255)))


def font(size):
    try:
        return ImageFont.truetype("DejaVuSans.ttf",size)
    except OSError:
        return ImageFont.load_default(size=size)


def board(cloud, forms, phases, tile=144):
    margin, heading = 135, 49
    image = Image.new("RGB",(margin+len(phases)*tile+12,heading+len(forms)*(tile+4)+8),BACKGROUND)
    draw = ImageDraw.Draw(image)
    draw.text((13,14),"Shape study",font=font(19),fill="#efe4d4")
    for j,t in enumerate(phases):
        draw.text((margin+(j+.5)*tile,24),f"{t:.0%}",font=font(15),fill="#c8c0b4",anchor="mm")
    for i,form in enumerate(forms):
        top = heading+i*(tile+4)
        draw.line((12,top-2,image.width-12,top-2),fill="#3e3d3a")
        draw.text((13,top+tile*.43),form["name"],font=font(16),fill="#efe4d4")
        kind = "Visual morph" if form["terms"] is None else f'{len(form["terms"])} states'
        draw.text((13,top+tile*.43+23),kind,font=font(13),fill="#aea99e")
        for j,t in enumerate(phases):
            image.paste(cloud.frame(form["terms"],t,tile),(margin+j*tile,top))
    return image


def export(forms, dest):
    dest.mkdir(parents=True,exist_ok=True)
    cloud = Cloud()
    board(cloud,forms,[0,1/6,1/3,.5,2/3,5/6,1]).save(dest/"comparison.png")
    frames = []
    for tick in range(60):
        frame = Image.new("RGB",(len(forms)*166,187),BACKGROUND)
        draw = ImageDraw.Draw(frame)
        for i,form in enumerate(forms):
            frame.paste(cloud.frame(form["terms"],tick/60,164),(i*166,0))
            draw.text(((i+.5)*166,172),form["name"],font=font(14),fill="#e1d9c9",anchor="mm")
        frames.append(frame)
    frames[0].save(dest/"loops.webp",save_all=True,append_images=frames[1:],
                   duration=[round((i+1)*5000/60)-round(i*5000/60) for i in range(60)],
                   loop=0,quality=78,method=4)


def read_picks():
    return json.loads((ROOT/"picks.json").read_text(encoding="utf-8"))["forms"] + [
        {"name":"Drawn morph","terms":None}]


def playground(forms, seed, trials):
    import tkinter as tk
    from tkinter import ttk
    from PIL import ImageTk
    root = tk.Tk()
    root.title("Oppenheimer · Shape study")
    root.columnconfigure(0,weight=1)
    cloud = Cloud()
    picture = ttk.Label(root)
    picture.grid(row=0,column=0,padx=12,pady=8,sticky="nsew")
    panel = ttk.Frame(root,padding=10)
    panel.grid(row=0,column=1,sticky="nw")
    menu = ttk.Combobox(panel,state="readonly",width=22)
    menu.pack(fill="x")
    ttk.Label(panel,text="l, m, amplitude, phase (turns), frequency").pack(pady=(15,4))
    editor = tk.Text(panel,height=5,width=33)
    editor.pack()
    status = tk.StringVar()
    playing = tk.BooleanVar(value=True)
    t = tk.DoubleVar(value=0)
    terms, view, drag = forms[0]["terms"], list(VIEW), None
    def show_choice(*_):
        nonlocal terms
        terms = forms[menu.current()]["terms"]
        editor.config(state="normal")
        editor.delete("1.0","end")
        if terms is None:
            editor.insert("1.0","Hand-drawn lobes and ring\nThree smoothly blended poses")
            editor.config(state="disabled")
        else:
            editor.insert("1.0","\n".join(", ".join(f"{n:.8g}" for n in row) for row in terms))
        t.set(0)
        status.set("")
    def update_menu():
        menu["values"] = [f["name"] for f in forms]
        menu.current(0)
        show_choice()
    def apply():
        nonlocal terms
        if terms is None:
            return
        try:
            rows = [[float(v.strip()) for v in line.strip().split(",")]
                    for line in editor.get("1.0","end").splitlines() if line.strip()]
            validate(rows)
        except ValueError as exc:
            status.set(str(exc))
            return
        terms = rows
        forms[menu.current()]["terms"] = rows
        t.set(0)
        status.set("Playing edited values.")
    def again():
        nonlocal seed
        seed += 1
        status.set(f"Searching seed {seed}…")
        root.update_idletasks()
        picks = search(seed,trials)[:3]
        if not picks:
            status.set("No shape-changing candidates. Try another seed.")
            return
        forms[:] = [dict(name=f"Seed {seed} · {i+1}",terms=p) for i,p in enumerate(picks)] + [forms[-1]]
        update_menu()
        status.set(f"Searched {trials} mixtures.")
    menu.bind("<<ComboboxSelected>>",show_choice)
    ttk.Button(panel,text="Apply values",command=apply).pack(fill="x",pady=4)
    ttk.Button(panel,text="Search next seed",command=again).pack(fill="x")
    ttk.Checkbutton(panel,text="Play loop",variable=playing).pack(anchor="w",pady=(12,2))
    scrub = ttk.Scale(panel,from_=0,to=1,variable=t)
    scrub.pack(fill="x")
    scrub.bind("<ButtonPress-1>",lambda e: playing.set(False))
    ttk.Label(panel,text="Drag the cloud to turn it.").pack(anchor="w",pady=4)
    ttk.Label(panel,textvariable=status,wraplength=230).pack(anchor="w")
    def press(e):
        nonlocal drag
        drag = e.x,e.y
    def turn(e):
        nonlocal drag
        if drag:
            view[0] += .012*(e.x-drag[0])
            view[1] = np.clip(view[1]+.012*(e.y-drag[1]),-1.55,1.55)
            drag = e.x,e.y
    picture.bind("<ButtonPress-1>",press)
    picture.bind("<B1-Motion>",turn)
    update_menu()
    prev = time.perf_counter()
    def draw():
        nonlocal prev
        now = time.perf_counter()
        if playing.get():
            t.set((t.get()+(now-prev)/CYCLE)%1)
        prev = now
        image = cloud.frame(terms,t.get(),176,view).resize((352,352),Image.Resampling.BILINEAR)
        picture.image = ImageTk.PhotoImage(image)
        picture.config(image=picture.image)
        root.after(45,draw)
    draw()
    root.mainloop()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--search",type=Path,metavar="DIRECTORY",help="Save 12 shortlisted recipes and their contact sheet")
    mode.add_argument("--export",type=Path,metavar="DIRECTORY",help="Export the curated comparison and looping WebP")
    parser.add_argument("--seed",type=int,default=31415)
    parser.add_argument("--trials",type=int,default=3600)
    args = parser.parse_args()
    if args.trials < 1:
        parser.error("--trials must be positive")
    if args.search:
        args.search.mkdir(parents=True,exist_ok=True)
        forms = [dict(name=f"Study {i+1}",terms=p) for i,p in enumerate(search(args.seed,args.trials))]
        if not forms:
            parser.exit(1,"No shape-changing candidates. Increase --trials.\n")
        (args.search/"candidates.json").write_text(json.dumps(forms,indent=2),encoding="utf-8")
        board(Cloud(),forms,[0,.167,.333,.5,.667,.833,1],92).save(args.search/"shortlist.png")
    elif args.export:
        export(read_picks(),args.export)
    else:
        playground(read_picks(),args.seed,args.trials)
