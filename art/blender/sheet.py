"""Contact sheet: python art/blender/sheet.py <out name> <cols> <cellw> id1 id2 ...  (reads art/_raw/previews/<id>.png)
An id may be 'a+b' to put two previews side by side in one cell (e.g. cr_1+cr_1_carry)."""
import os
import sys
from PIL import Image, ImageDraw

P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_raw', 'previews')
out, cols, cw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
names = sys.argv[4:]
ims = []
for n in names:
    parts = [Image.open(os.path.join(P, p + '.png')).convert('RGB') for p in n.split('+')]
    w = sum(p.width for p in parts)
    h = max(p.height for p in parts)
    im = Image.new('RGB', (w, h), 'white')
    x = 0
    for p in parts:
        im.paste(p, (x, 0))
        x += p.width
    im = im.resize((cw, int(im.height * cw / im.width)), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 8 * len(n.split('+')[0]) + 10, 16), fill=(255, 255, 255))
    d.text((5, 3), n.split('+')[0], fill=(20, 20, 40))
    ims.append(im)
ch = max(i.height for i in ims)
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * cw, rows * ch), 'white')
for k, im in enumerate(ims):
    S.paste(im, ((k % cols) * cw, (k // cols) * ch))
S.save(os.path.join(P, out))
print('saved', os.path.join(P, out), S.size)
