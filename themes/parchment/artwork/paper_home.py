"""Show the artist's PSD and three full-rose treatments in an isolated Atlas Home."""
import argparse
from pathlib import Path
import shutil
import tempfile

from PIL import Image, ImageChops, ImageDraw, ImageFont

from generate import HERE, save_svg
from preview import firefox, geometry, shot, viewport
from whole_rose import VERSIONS, render, saturated_dry_brush


PAPER = HERE.parent/"paper-texture-background.psd"
STUDY = HERE/"studies/paper-faces"
DESKTOP = (2560, 1440)


def prepare(addon, *, border_only=False):
    themes = addon/"ui/themes"
    assets = themes/"parchment"
    for version in VERSIONS:
        shutil.copyfile(STUDY/(version+".svg"),assets/(version+".svg"))
    overlay = 'url("themes/parchment/corner.svg") left top / contain no-repeat'
    if border_only:
        shutil.copyfile(HERE/"studies/topographic-home/border.svg", assets/"border.svg")
        overlay = 'url("themes/parchment/border.svg") center / 100% 100% no-repeat'
    # Read Photoshop's saved RGB composite at its native resolution.
    with Image.open(PAPER) as paper:
        if paper.mode != "RGB":
            raise ValueError(f"Expected an RGB composite in {PAPER.name}; found {paper.mode}")
        paper.save(assets/"paper.webp",format="WEBP",lossless=True,
                   icc_profile=paper.info.get("icc_profile",b""))
    with (themes/"parchment.css").open("a",encoding="utf-8") as css:
        css.write("""
:root[data-theme="parchment"] {
  --page-home-background: """ + overlay + """,
                          url("themes/parchment/paper.webp") center / cover no-repeat, var(--page-background);
  --compass-artwork: var(--paper-study-rose, url("themes/parchment/flat.svg"));
}
@media (max-width: 1000px) {
  :root[data-theme="parchment"] body[data-section="home"] {
    --page-home-compact-background: url("themes/parchment/paper.webp") center / cover no-repeat, var(--page-background);
  }
}
""")


def choose(client, version):
    result = client.script("""
        const [name,done]=arguments, image=new Image(), paper=new Image();
        image.src='themes/parchment/'+name+'.svg'; paper.src='themes/parchment/paper.webp';
        Promise.all([image.decode(),paper.decode()]).then(()=>{
          const c=document.createElement('canvas');c.width=c.height=600;
          const ctx=c.getContext('2d');ctx.drawImage(image,0,0,600,600);
          const alpha=(x,y)=>ctx.getImageData(x,y,1,1).data[3];
          document.documentElement.style.setProperty('--paper-study-rose','url("'+image.src+'")');
          requestAnimationFrame(()=>requestAnimationFrame(()=>done({
            uninked:[[310,130],[303,254],[300,274]].map(p=>alpha(...p)),paint:alpha(290,135),
            paper:[paper.naturalWidth,paper.naturalHeight],background:getComputedStyle(document.body).backgroundImage
          })));
        },()=>done(null));
    """,version,asynchronous=True)
    assert result and result["uninked"]==[0,0,0] and result["paint"]>40, (version,result)
    assert "paper.webp" in result["background"],result


def capture(client, wait):
    viewport(client,wait,DESKTOP)
    STUDY.mkdir(parents=True,exist_ok=True)
    first = None
    details = []
    for version in VERSIONS:
        choose(client,version)
        state = geometry(client)
        assert state["scroll"][:2]==list(DESKTOP) and state["pins"]==6
        image = shot(client)
        assert image.size==DESKTOP
        x,y,w,h = state["wheel"]
        box = (int(x)-3,int(y)-3,round(x+w)+3,round(y+h)+3)
        if first is None:
            first = image
        else:
            changed = ImageChops.difference(first,image).getbbox()
            assert changed and box[0]<=changed[0]<changed[2]<=box[2] and box[1]<=changed[1]<changed[3]<=box[3],changed
        image.save(STUDY/(version+".webp"),lossless=True,method=4)
        details.append(image.crop(box).resize((404,404),Image.Resampling.LANCZOS))
    sheet = Image.new("RGB",(1248,457),"#f7f0df")
    draw = ImageDraw.Draw(sheet)
    for i,(name,detail) in enumerate(zip(VERSIONS.values(),details)):
        x = 10+i*412
        draw.text((x,10),name,font=ImageFont.load_default(size=20),fill="#43362c")
        sheet.paste(detail,(x,44))
    sheet.save(STUDY/"comparison.webp",quality=94,method=5)


def capture_topography(folder):
    """Proof the two map sheets against the original paper-faces dry-brush Home."""
    def stage_map(addon):
        prepare(addon)
        assets = addon / "ui/themes/parchment"
        for layer in ("contours", "border"):
            shutil.copyfile(folder / (layer+".svg"), assets / (layer+".svg"))

    with tempfile.TemporaryDirectory(prefix="atlas-map-proof-") as tmp:
        with firefox(Path(tmp), HERE/"generated", False, prepare=stage_map) as (client, wait, version):
            viewport(client, wait, DESKTOP)
            choose(client, "brush")
            before, state = shot(client), geometry(client)
            loaded = client.script("""
                const done=arguments[0], base='themes/parchment/';
                const images=['border.svg','contours.svg'].map(name=>{
                    const im=new Image(); im.src=base+name; return im;
                });
                Promise.all(images.map(im=>im.decode())).then(()=>{
                    const old=getComputedStyle(document.body).backgroundImage;
                    if(!old.includes('corner.svg') || !old.includes('paper.webp')) return done(false);
                    const rule='url("'+images[0].src+'") center / 100% 100% no-repeat, '+
                        'url("'+images[1].src+'") center / cover no-repeat, '+
                        'url("'+new URL(base+'paper.webp',document.baseURI).href+'") center / cover no-repeat, var(--page-background)';
                    document.documentElement.style.setProperty('--page-home-background',rule);
                    requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)));
                },()=>done(false));
            """, asynchronous=True)
            revised = geometry(client)
            assert loaded and "border.svg" in revised["corner"]
            after = shot(client)
            diff = ImageChops.difference(before, after)
            assert diff.getbbox() and not diff.crop((740, 100, 1820, 1360)).getbbox(), "Home center changed"
            assert not diff.crop((1440, 40, 2330, 143)).getbbox(), "Navigation artwork overlap"
            for key in ("roseImage", "wheel", "search", "pins", "bearings", "scroll"):
                assert revised[key] == state[key], key
            after.save(folder/"home.webp", lossless=True, method=5)
            after.crop((0, 0, 760, 540)).save(folder/"detail.webp", lossless=True, method=5)
            for size in ((1600, 1000), (960, 760)):
                viewport(client, wait, size)
                g = geometry(client)
                assert g["pins"] == 6 and g["scroll"][0] == size[0] and "brush.svg" in g["roseImage"]
                assert ("border.svg" in g["corner"]) == (size[0] > 1000)
            print(f"Firefox {version}. Dry-brush Home at 2560 x 1440, desktop frame and narrow paper verified.")


def capture_border_home():
    folder = HERE/"studies/bordered-home"
    folder.mkdir(parents=True, exist_ok=True)
    artwork = folder/"saturated-brush.svg"
    save_svg(artwork, saturated_dry_brush())

    def stage(addon):
        prepare(addon, border_only=True)
        shutil.copyfile(artwork, addon/"ui/themes/parchment"/artwork.name)

    with tempfile.TemporaryDirectory(prefix="atlas-border-proof-") as tmp:
        with firefox(Path(tmp), HERE/"generated", False, prepare=stage) as (client, wait, version):
            viewport(client, wait, DESKTOP)
            choose(client, "brush")
            before = shot(client)
            choose(client, artwork.stem)
            state = geometry(client)
            after = shot(client)
            assert state["pins"] == 6 and state["scroll"][:2] == list(DESKTOP)
            backgrounds = state["corner"]
            assert "border.svg" in backgrounds and "paper.webp" in backgrounds
            assert "contours.svg" not in backgrounds and "corner.svg" not in backgrounds
            x, y, w, h = state["rose"]
            bounds = (int(x), int(y), round(x+w)+1, round(y+h)+1)
            changed = ImageChops.difference(before, after).getbbox()
            assert changed and bounds[0]<=changed[0]<changed[2]<=bounds[2] and bounds[1]<=changed[1]<changed[3]<=bounds[3]
            after.save(folder/"home.webp", lossless=True, method=5)

            left, right = (im.crop(bounds) for im in (before, after))
            gap = 16
            sheet = Image.new("RGB", (left.width*2 + 3*gap, left.height+64), "#f6efdf")
            for index, (label, detail) in enumerate((("Original dry brush", left), ("Richer pigments", right))):
                start = gap + index * (left.width + gap)
                ImageDraw.Draw(sheet).text((start, gap), label, font=ImageFont.load_default(size=20), fill="#483b2d")
                sheet.paste(detail, (start, 48))
            sheet.save(folder/"compass-comparison.webp", lossless=True, method=5)
            print(f"Firefox {version}. Bordered Home at 2560 x 1440. All changed pixels fall inside the compass.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--interactive",choices=VERSIONS,help="Try one version in a temporary Firefox window")
    mode.add_argument("--border-home", action="store_true", help="Proof the richer dry-brush compass with the survey border")
    args = parser.parse_args()
    if args.border_home:
        capture_border_home()
        return
    STUDY.mkdir(parents=True,exist_ok=True)
    for name in VERSIONS:
        save_svg(STUDY/(name+".svg"),render(name))
    with tempfile.TemporaryDirectory(prefix="atlas-paper-proof-") as tmp:
        with firefox(Path(tmp),HERE/"generated",bool(args.interactive),prepare=prepare) as (client,wait,version):
            if args.interactive:
                client.call("WebDriver:MaximizeWindow")
                choose(client,args.interactive)
                input("Press Enter here to close the isolated Home preview. ")
            else:
                capture(client,wait)
                print(f"Firefox {version}. Three 2560 x 1440 Home captures; paper exposure checked.")


if __name__=="__main__":
    main()
