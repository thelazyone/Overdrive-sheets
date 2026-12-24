"""Portrait contact sheet and lightweight A4 proofs from the print masters."""
from pathlib import Path
import fitz

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'output/alpha-08F'
PACKS = ('Alpha', 'Beta', 'Gamma', 'Missions')
MODES = ('color', 'print')
HEIGHT = 320
TALL = HEIGHT*210/297
GAP, EDGE = 14, 36
GROUP = 4*TALL + 3*GAP
WIDTH = EDGE*2 + GROUP
ROW = HEIGHT + 64
TOP = 84
GOLD = (1, .73, .02)
WHITE = (.98, .98, .98)
MUTED = (.73, .76, .77)


def build_mosaic(*, lightweight=True):
    with fitz.open() as board, fitz.open() as proofs:
        page = board.new_page(width=WIDTH, height=TOP+len(PACKS)*len(MODES)*ROW+EDGE)
        page.draw_rect(page.rect, fill=(.085,.098,.105), color=None)
        page.insert_font(fontname='Heading', fontfile=str(ROOT/'fonts/Eurostile Extended Bold.ttf'))
        page.insert_font(fontname='Body', fontfile=str(ROOT/'fonts/TitilliumWeb-Bold.ttf'))

        def label(x,y,s,size=17,colour=WHITE,font='Heading'):
            page.insert_text((x,y),s,fontsize=size,fontname=font,color=colour)

        label(EDGE,53,'OVERDRIVE',34,GOLD)
        label(EDGE+308,53,'0.8F   /   PRINT PROOFS',18)
        count = 0
        left = EDGE
        bookmarks = []
        for row, pack in enumerate(PACKS):
            for variant, mode in enumerate(MODES):
                top = TOP + (row*len(MODES)+variant)*ROW
                page.draw_line((left,top),(left+GROUP,top),color=(.32,.35,.36),width=1)
                title = 'FLEET '+pack.upper() if pack!='Missions' else 'MISSIONS'
                edition = 'COLOUR' if mode=='color' else 'PRINTER-FRIENDLY'
                label(left,top+34,title,18,GOLD)
                label(left+TALL+GAP,top+34,edition,13)
                bookmarks.append([1,f'{title} / {edition}',count+1])
                x = left
                with fitz.open(OUT/f'{pack}-{mode}.pdf') as pdf:
                    for i,source in enumerate(pdf):
                        if source.rect.width >= source.rect.height:
                            raise ValueError(f'Expected portrait A4 in {pack}, sheet {i+1}')
                        width = TALL
                        if x+width > left+GROUP+.01:
                            raise ValueError(f'Extend the mosaic grid for {pack}')
                        label(x+width-24,top+34,f'{i+1:02}',16,MUTED,'Body')
                        box = fitz.Rect(x,top+48,x+width,top+48+HEIGHT)
                        page.draw_rect(box,fill=(1,1,1),color=None)
                        # Keep original text, vectors and artwork available at every zoom level.
                        page.show_pdf_page(box,pdf,i)
                        if lightweight:
                            raster = source.get_pixmap(dpi=110,alpha=False,colorspace=fitz.csGRAY if mode=='print' else fitz.csRGB)
                            jpg = raster.tobytes('jpeg',jpg_quality=80)
                            proof = proofs.new_page(width=source.rect.width,height=source.rect.height)
                            proof.insert_image(proof.rect,stream=jpg,keep_proportion=False)
                        x += width+GAP
                        count += 1
        summary = f'{len(PACKS)*len(MODES)} PDFS    /    {count} SHEETS'
        font = fitz.Font(fontfile=str(ROOT/'fonts/Eurostile Extended Bold.ttf'))
        label(WIDTH-EDGE-font.text_length(summary,fontsize=19),53,summary,19,MUTED)
        if lightweight:
            proofs.set_toc(bookmarks)
            proofs.save(OUT/'Proofs-light.pdf',garbage=4,deflate=True)
        board.save(OUT/'Mosaic.pdf',garbage=4,deflate=True)
        # 1600 px per sheet, plus a separate chat overview.
        page.get_pixmap(matrix=fitz.Matrix(5,5)).save(OUT/'Mosaic.png')
        page.get_pixmap(matrix=fitz.Matrix(1.6,1.6)).save(OUT/'Mosaic-preview.png')
    print(f'Portrait mosaic rendered from {count} sheets')


def build_overdrive_mosaic():
    """Clip the 3-column review sheets to the card trim, retaining the original symbols."""
    mm = 72/25.4
    w, h, gap = 63*mm, 88*mm, 3*mm
    with fitz.open(OUT/'Overdrive-color.pdf') as doc, fitz.open() as board:
        page = board.new_page(width=3*w+4*gap, height=6*h+7*gap)
        page.draw_rect(page.rect, color=None, fill=(.215,.23,.24))
        for i in range(17):
            row, col = divmod(i,3)
            x, y = (4.5+69*col)*mm, (39+134*(row%2))*mm
            left = gap+col*(w+gap)+((w+gap)/2 if row==5 else 0)
            top = gap+row*(h+gap)
            page.show_pdf_page(fitz.Rect(left,top,left+w,top+h),doc,row//2,
                               clip=fitz.Rect(x,y,x+w,y+h))
        board.save(OUT/'Overdrive-mosaic.pdf',garbage=4,deflate=True)
        page.get_pixmap(matrix=fitz.Matrix(3,3)).save(OUT/'Overdrive-mosaic.png')
    build_wide_overdrive_mosaic()


def build_wide_overdrive_mosaic():
    """Six trait columns with three upright cards each, leaving the last slot open."""
    traits=['Military','Trade','Exploration','Industry','Science','Generic']
    font=ROOT/'web/src/studio/fonts/Orbitron-Bold.ttf'
    face=fitz.Font(fontfile=str(font))
    mm=72/25.4
    w,h,g,edge,top=63*mm,88*mm,2*mm,4*mm,12*mm
    with fitz.open(OUT/'Overdrive-color.pdf') as doc,fitz.open() as mosaic:
        page=mosaic.new_page(width=2*edge+6*w+5*g,height=top+3*h+2*g+edge)
        page.draw_rect(page.rect,color=None,fill=(.155,.17,.18))
        page.insert_font(fontname='Orbitron',fontfile=str(font))
        for col,name in enumerate(traits):
            x=edge+col*(w+g)
            label=name.upper()
            page.insert_text((x+(w-face.text_length(label,10.5))/2,8*mm),label,fontname='Orbitron',fontsize=10.5,color=(1,.76,.045))
        for i in range(17):
            row,col=i%3,i//3
            x,y=(4.5+69*row)*mm,(39+134*(col%2))*mm
            clip=fitz.Rect(x,y,x+w,y+h)
            source=doc[col//2]
            code=f'OVDR_{i+1:02d}'
            assert code in source.get_text(clip=clip),(code,source.get_text(clip=clip)[:45])
            a,b=edge+col*(w+g),top+row*(h+g)
            page.show_pdf_page(fitz.Rect(a,b,a+w,b+h),doc,col//2,clip=clip)
        mosaic.save(OUT/'Overdrive-6x3.pdf',garbage=4,deflate=True)

        # Align body baselines with whole pixels at both export sizes.
        # Measure regular lines across the deck, excluding paragraph and OR gaps.
        steps=[]
        for sheet in doc:
            columns={}
            for block in sheet.get_text("dict",flags=fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES)["blocks"]:
                for line in block.get("lines",[]):
                    span=line["spans"][0]
                    if 7.4 < span["size"] < 7.6:
                        x,y=span["origin"]
                        columns.setdefault(round(x),set()).add(y)
            for column in columns.values():
                ys=sorted(column)
                steps.extend(b-a for a,b in zip(ys,ys[1:]) if 7 < b-a < 10)
        advance=sum(steps)/len(steps) if steps else 8
        scale = 44/advance
        pix = page.get_pixmap(matrix=fitz.Matrix(scale,scale))
        pix.save(OUT/'Overdrive-6x3.png')
        pix.shrink(2)
        pix.save(OUT/'Overdrive-6x3-preview.png')


if __name__ == '__main__':
    build_mosaic()
    build_overdrive_mosaic()
