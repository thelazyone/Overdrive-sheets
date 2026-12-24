"""Build the 0.8F proofs with the Sheets renderers and the author's layered token sheet."""
import base64
import io
import json
import os
from pathlib import Path
import subprocess
import sys

WEB = Path(__file__).resolve().parents[2]
ROOT = WEB.parent
sys.path.insert(0, str(ROOT / 'tmp/alpha-lib'))
from PIL import Image, ImageDraw, ImageFilter
from psd_tools import PSDImage
import fitz
from mosaic import build_mosaic, build_overdrive_mosaic

drive = Path(os.environ.get('OVERDRIVE_ART', 'D:/Drive/Overdrive'))
book = ROOT.parent / 'overdrive-book/book/assets'
work = ROOT / 'tmp/alpha-print'
out = ROOT / 'output/alpha-08F'
for folder in (work, out):
    folder.mkdir(parents=True, exist_ok=True)


def uri(image, fmt='PNG'):
    buf = io.BytesIO()
    image.save(buf, fmt, quality=95)
    return 'data:image/' + fmt.lower() + ';base64,' + base64.b64encode(buf.getvalue()).decode()


tokens = {}


def black(path):
    source = Image.open(path).convert('RGBA')
    image = Image.new('RGB',source.size)
    image.paste(source,mask=source.getchannel('A'))
    return image


def token(key, image, stems, dpi=300, *, shadow_fills=()):
    # The PSD is a 300 dpi A4 sheet. Preserve stem separation, including when rotated.
    width, height = image.size
    override = drive / 'Alpha Fleets' / (key + '.png')
    if override.exists():
        image = black(override)
        if image.size != (width, height):
            raise ValueError(f'{override} needs a {width} x {height} canvas')
    # Separate the near-black backdrop from the model, including its shadows.
    # Close hairline gaps without filling open trusses or spaces between vessels.
    mask = image.convert('L').point(lambda x: 255 if x >= 12 else 0)
    mask = mask.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    for boundary in shadow_fills:
        ImageDraw.Draw(mask).polygon(boundary, fill=255)
    silhouette = mask.point(lambda x: 150 if x else 255)
    tokens[key] = dict(color=uri(image), print=uri(silhouette),
                       w=width*25.4/dpi, h=height*25.4/dpi,
                       stems=[[x*25.4/dpi, y*25.4/dpi] for x,y in stems])


psd = PSDImage.open(drive / 'Images/ship_tokens.psd')
layers = {l.name: l for l in psd.descendants()}
# Original unlettered pictures. Boxes and cross centres below use native PSD coordinates.
capitals = [
    ('glass', 'Layer 8', (262,1185,759,2767), [(510,1541),(510,2369)]),
    ('entropy', 'Layer 9', (880,1976,1384,2807), [(1142,2396)]),
    ('scarcity', 'Layer 11', (872,1099,2151,1803), [(1090,1454),(1917,1454)]),
    ('letter', 'Layer 10', (1614,1976,2118,2807), [(1871,2396)]),
    ('things', 'Layer 6', (221,154,1041,985), [(632,585)]),
    ('course', 'Layer 12', (1123,154,1750,985), [(1444,585)]),
]
for key, name, (x,y,r,b), pegs in capitals:
    layer = layers[name]
    pic = layer.topil().convert('RGBA')
    canvas = Image.new('RGB',(r-x,b-y))
    canvas.paste(pic,(layer.left-x,layer.top-y),pic)
    token(key, canvas, [(a-x,c-y) for a,c in pegs])

escorts = layers['Layer 22']
sheet = escorts.topil().convert('RGB')
# Erase just the old labels. Keep the three ships shown in the current Beta artwork.
for key, box, positions, y, label in [
    ('a1',(146,80,950,681),[297,556,810],305,(163,632,310,670)),
    ('a2',(1027,115,1831,519),[1171,1427,1684],305,(1045,478,1200,508)),
    ('b1',(146,925,950,1384),[286,545,799],1119,(166,1340,290,1378)),
    ('b2',(1027,999,1831,1403),[1171,1427,1684],1168,(1680,1358,1822,1396)),
    ('g1',(122,1963,1087,2568),[254,604,953],2259,(137,2524,290,2560)),
    ('g2',(1123,1963,2088,2568),[1252,1602,1951],2259,(1140,2524,1292,2560)),
    ('shield',(1848,255,2360,720),[2109],483,(1954,676,2265,710)),
    ('gun',(1846,1076,2358,1541),[2109],1311,(1975,1490,2240,1528)),
]:
    x,t,r,b = box
    canvas = sheet.crop((x-escorts.left,t-escorts.top,r-escorts.left,b-escorts.top))
    if label:
        a,c,d,e = label
        ImageDraw.Draw(canvas).rectangle((a-x,c-t,d-x,e-t),fill='black')
    token(key, canvas, [(i-x,y-t) for i in positions])

for name in ['asteroid_field','ring_mine']:
    image = black(book / (name+'.png'))
    token(name, image, [(image.width/2,image.height/2)])

# Native registration windows on the supplied four-view sheet. Use one
# scale for all stations and leave the bottom of each window clear for type.
art = Path(__file__).parent / 'art'
stations = black(art / 'comm-stations.png')
for index, (cx, cy) in enumerate([(248,468),(740,491),(1306,502),(1774,445)], 1):
    key = f'comm_station_{index:02}'
    if not (drive / 'Alpha Fleets' / (key+'.png')).exists():
        token(key, stations.crop((cx-240,cy-400,cx+240,cy+400)), [(240,400)])

if not (drive / 'Alpha Fleets/debris.png').exists():
    # Leave the lower strip clear for each Debris number.
    debris = black(art / 'debris.png').crop((56,64,976,984))
    # Hand-marked shadows in the bundled screenshot only, in source pixels.
    shadows = [
        [(505,318),(543,320),(553,366),(505,369)],
        [(285,545),(358,480),(374,508),(333,560),(311,586),(290,580)],
        [(514,543),(583,535),(621,554),(596,613),(562,615),(530,634)],
    ]
    token('debris',debris,[(460,460)],
          shadow_fills=[[(x-56,y-64) for x,y in polygon] for polygon in shadows])

if not (drive / 'Alpha Fleets/liner.png').exists():
    # Keep the loose fragments and register the stem on the middle of the hull.
    liner = black(art / 'liner.png').crop((10, 0, 480, 940))
    token('liner',liner.transpose(Image.Transpose.ROTATE_270),[(470,235)])

if not (drive / 'Alpha Fleets/distress.png').exists():
    distress = black(art / 'distress.png').transpose(Image.Transpose.ROTATE_270)
    canvas = Image.new('RGB', (1040,520))
    canvas.paste(distress,(129,23))
    token('distress',canvas,[(520,260)])

stashes = black(art / 'stashes.png')
for index, (cx, cy) in enumerate([(323,515),(831,496)], 1):
    key = f'stash_{index:02}'
    if not (drive / 'Alpha Fleets' / (key+'.png')).exists():
        view = stashes.crop((cx-250,cy-470,cx+250,cy+470))
        canvas = Image.new('RGB',(1080,540))
        canvas.paste(view.transpose(Image.Transpose.ROTATE_270),(70,20))
        token(key,canvas,[(540,270)])

patrol = black(art / 'patrol.png')
for index, (cx, cy) in enumerate([(240,231),(530,235),(824,241),(1124,239)], 1):
    key = f'patrol_{index:02}'
    if not (drive / 'Alpha Fleets' / (key+'.png')).exists():
        token(key,patrol.crop((cx-132,cy-198,cx+132,cy+198)),[(132,198)])

incursors = black(art / 'incursors.png')
for index, (cx, cy) in enumerate([(387,298),(1095,309),(388,648),(1081,628)], 1):
    key = f'incursor_{index:02}'
    if not (drive / 'Alpha Fleets' / (key+'.png')).exists():
        view = incursors.crop((cx-351,cy-140,cx+351,cy+140))
        canvas = Image.new('RGB',(702,468))
        canvas.paste(view,(0,94))
        token(key,canvas,[(351,234)])

targets = black(art / 'targets.png')
for index, (cx, cy) in enumerate([(253,355),(666,346),(1064,318)], 1):
    key = f'target_{index:02}'
    if not (drive / 'Alpha Fleets' / (key+'.png')).exists():
        token(key,targets.crop((cx-216,cy-216,cx+216,cy+216)),[(216,216)])

# Optional mission screenshots use black backgrounds and a centred stem.
for key in ['incursor_01','incursor_02','incursor_03','incursor_04',
            'patrol_01','patrol_02','patrol_03','patrol_04','liner','distress','debris','stash_01','stash_02',
            'target_01','target_02','target_03',
            'comm_station_01','comm_station_02','comm_station_03','comm_station_04']:
    path = drive / 'Alpha Fleets' / (key+'.png')
    if path.exists():
        image = black(path)
        token(key,image,[(image.width/2,image.height/2)])

deck = json.loads(Path(os.environ.get('OVERDRIVE_DECK',drive/'Cards Images/Overdrive.overdrive.json')).read_text('utf-8-sig'))
images = {}
for kind in ['character','objective','vessel','overdrive']:
    for card in deck['decks'][kind]['cards']:
        path = card['artwork'].get('path')
        if path and Path(path).is_file() and Path(path).resolve().is_relative_to(drive.resolve()):
            pic = Image.open(path)
            pic.thumbnail((1600,1600))
            images[card['id']] = uri(pic, 'JPEG' if pic.mode == 'RGB' else 'PNG')

overrides = {}
for key,*_ in capitals:
    path = drive / 'Alpha Fleets' / (key+'.json')
    if path.exists():
        overrides[key] = json.loads(path.read_text('utf-8-sig'))
(work/'input.json').write_text(json.dumps(dict(deck=deck, images=images, tokens=tokens, overrides=overrides)))
subprocess.run(['node','scripts/alpha/build.mjs'],cwd=WEB,check=True)
subprocess.run(['node','scripts/alpha/print.mjs'],cwd=WEB,check=True,timeout=180)

subprocess.run(['node','scripts/alpha/print.mjs','--profiles'],cwd=WEB,check=True,timeout=90)

for pack, pages in [('Alpha',4),('Beta',4),('Gamma',4),('Missions',3),('Overdrive',3)]:
    for mode in ('color','print'):
        name = f'{pack}-{mode}.pdf'
        with fitz.open(work/name) as source, fitz.open() as pdf:
            assert len(source)==pages, (name,len(source))
            # Convert before imposition so Chromium's page resources stay local.
            if mode == 'print':
                source.recolor(components=1)
            for i,page in enumerate(source):
                assert abs(page.rect.width-595.28)<2 and abs(page.rect.height-841.89)<2
                assert len(page.get_text().strip())>40, (name,i)
                # Chromium rounds paper dimensions to device units. Centre without scaling.
                target = pdf.new_page(width=210*72/25.4,height=297*72/25.4)
                dx,dy = (target.rect.width-page.rect.width)/2,(target.rect.height-page.rect.height)/2
                target.show_pdf_page(fitz.Rect(dx,dy,dx+page.rect.width,dy+page.rect.height),source,i)
            pdf.save(out/name,garbage=4,deflate=True)
            print(name, pages, 'A4')
(out/'proof-notes.txt').write_bytes((work/'proof-notes.txt').read_bytes())

# Reopen the final files. Check physical dimensions and layout parity, then
# provide a landscape reading preview without rotating the deliverables.
for pack in ('Alpha','Beta','Gamma','Missions'):
    with fitz.open(out/f'{pack}-color.pdf') as color, fitz.open(out/f'{pack}-print.pdf') as mono:
        for i,(a,b) in enumerate(zip(color,mono,strict=True)):
            for page in (a,b):
                assert abs(page.rect.width*25.4/72-210)<.01
                assert abs(page.rect.height*25.4/72-297)<.01
                assert f'SHEET {i+1} OF' in page.get_text()
            if pack=='Missions' and i==1:
                # Cut rectangles can be stroked alone or filled and stroked.
                def marker_boxes(page):
                    return sorted(tuple(round(v,1) for v in d['rect']) for d in page.get_drawings()
                                  if d['type'] in ('s','fs') and d['items'][0][0] in ('l','re')
                                  and min(d['rect'].width,d['rect'].height)>50)
                boxes = marker_boxes(a)
                assert len(boxes)==26 and boxes==marker_boxes(b), (pack,i)
            elif i<2:
                # Token boundaries, counter matrices and cut marks share the
                # same physical coordinates even when interior shapes change.
                def outlines(p):
                    return {tuple(round(v,1) for v in d['rect']) for d in p.get_drawings()
                            if d['rect'].width>60 and d['rect'].height>60 and d['type']=='s'}
                assert outlines(a) & outlines(b), (pack,i)
            for page in (a,b):
                content = ' '.join(page.get_text().upper().split())
                assert not any(label in content for label in ('COUNTER KEY', 'MISSION LOG', 'CONTACT ROUND', '1 DU = 76.2 MM'))
            if pack=='Alpha' and not i:
                for page,variant in [(a,'color'),(b,'print')]:
                    page.get_pixmap(matrix=fitz.Matrix(1.7,1.7).prerotate(-90)).save(out/f'Alpha-{variant}-preview.png')

build_mosaic()
build_overdrive_mosaic()

