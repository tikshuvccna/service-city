"""Island rulers (~1.5 m), same rigid skeleton as the crew:
  ru_x (empty) -> Body (hip centre) -> Head (neck), ArmL, ArmR (shoulder);  LegL, LegR (hip) under root.
Identity props are baked into Body / Head / Arm meshes. Rulers use NO 'Paint' material (they keep their colours).

blender -b --python art/blender/rulers.py -- [ru_x ...|all] [noprev]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sclib import *   # noqa

HIP = 0.40
NECK = 0.50
SH = 0.42          # world ~0.82 = 0.55 of 1.5 m
GOLD = '#ffc94a'


def std(skin='#f1c6a0'):
    common()
    M('Skin', skin)
    M('Gold', GOLD)
    M('Dark', '#3f3552')


def head(h, r=0.24, cz=None, eyes_r=0.046, grin=False, smile_w=0.055, eyes=True):
    cz = r if cz is None else cz
    h.sphere(r, loc=(0, 0, cz), mat='Skin', seg=18, rings=12)
    y = r * 0.93
    if eyes:
        bead_eyes(h, y - 0.01, cz + 0.01, dx=r * 0.37, r=eyes_r)
    if grin:
        M('Tongue', '#ff8fa3')
        open_smile(h, r * 0.92, cz - r * 0.38, w=smile_w * 1.2, h=smile_w * 0.85, R=r, tongue='Tongue')
    else:
        open_smile(h, r * 0.93, cz - r * 0.36, w=smile_w * 0.85, h=smile_w * 0.55, R=r)
    cheeks(h, y - 0.04, cz - r * 0.28, dx=r * 0.6, r=0.042)
    h.sphere(0.035, loc=(0, y + 0.01, cz - r * 0.12), scale=(1.1, 0.8, 0.9), mat='Skin', seg=8, rings=6)   # nose
    return cz


def robe(b, mat, prof=None, trim=None):
    prof = prof or [(0.0, -0.26), (0.28, -0.26), (0.25, -0.1), (0.22, 0.12), (0.22, 0.3), (0.2, 0.42),
                    (0.12, 0.5), (0.0, 0.5)]
    b.lathe(prof, mat=mat, seg=22)
    if trim:
        r0 = prof[1][0]
        b.lathe([(r0 + 0.012, prof[1][1] - 0.005), (r0 + 0.018, prof[1][1] + 0.04), (r0 * 0.97, prof[1][1] + 0.07)],
                mat=trim, seg=22)


def crown_ring(h, z, r, mat='Gold', points=6, ph=0.07, gem=None):
    h.cyl(r, 0.05, loc=(0, 0, z), mat=mat, seg=20)
    for k in range(points):
        a = TAU * k / points + PI / 2
        h.cyl(0.03, ph, loc=(r * math.cos(a), r * math.sin(a), z + 0.025 + ph / 2), r2=0.0, mat=mat, seg=6)
        h.sphere(0.017, loc=(r * math.cos(a), r * math.sin(a), z + 0.025 + ph), mat=mat, seg=6, rings=4)
    if gem:
        h.sphere(0.022, loc=(0, r + 0.005, z), scale=(1, 0.5, 1), mat=gem, seg=8, rings=5)


def legs_r(root, mat, foot, **kw):
    kw.setdefault('dx', 0.11)
    kw.setdefault('r', 0.065)
    kw.setdefault('foot', 0.1)
    legs(root, mat, foot, hip=HIP, **kw)


def arms_r(body, mat, hand_mat, sx=0.27, **kw):
    kw.setdefault('length', 0.3)
    kw.setdefault('r', 0.06)
    kw.setdefault('hand', 0.075)
    return arms(body, mat, hand_mat, sx, SH, **kw)


# ============================================================ 1. Porta, harbour queen
@model(he='המלכה פורטה - מלכת נמל הרציפים', note='captain coat, anchor crown with numbered port tags')
def ru_porta():
    std('#f1c6a0')
    M('Coat', '#35508f')
    M('Cream', '#fff4e0')
    M('Hair', '#a2533a')
    M('Tag', '#ff8a7a')
    root = empty('ru_porta')
    b = B()
    robe(b, 'Coat', [(0.0, -0.28), (0.3, -0.28), (0.26, -0.1), (0.22, 0.12), (0.21, 0.3), (0.2, 0.42), (0.12, 0.5),
                     (0.0, 0.5)], trim='Gold')
    b.prism([(-0.1, 0.0), (0.1, 0.0), (0.0, -0.32)], 0.02, mat='Cream',
            matrix=T((0, 0.205, 0.47)) @ Matrix.Rotation(PI / 2 - 0.12, 4, 'X'))        # white shirt front
    for z in (0.12, 0.22, 0.32):
        for s in (-1, 1):
            b.sphere(0.022, loc=(s * 0.075, 0.215 - (0.32 - z) * 0.04, z), mat='Gold', seg=8, rings=5)
    b.cyl(0.225, 0.05, loc=(0, 0, 0.02), mat='Dark', seg=22)                               # belt
    b.box((0.08, 0.03, 0.06), loc=(0, 0.225, 0.02), mat='Gold', bevel=0.01)
    for s in (-1, 1):                                                                     # epaulettes
        b.sphere(0.08, loc=(s * 0.22, 0, 0.46), scale=(1.1, 1, 0.4), mat='Gold', seg=10, rings=6)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h)
    h.sphere(0.25, loc=(0, -0.03, cz + 0.03), scale=(1.02, 1, 1), mat='Hair', seg=18, rings=10, cut=0.05)
    h.sphere(0.1, loc=(0, -0.2, cz + 0.08), mat='Hair', seg=10, rings=7)                    # bun
    for s in (-1, 1):
        h.sphere(0.1, loc=(s * 0.18, -0.02, cz - 0.08), scale=(0.6, 0.9, 1.4), mat='Hair', seg=10, rings=7)
    z = cz + 0.2
    crown_ring(h, z, 0.19, points=5)
    # anchor on the crown front
    ax, ay, az = 0, 0.205, z + 0.12
    h.cyl(0.014, 0.16, loc=(ax, ay, az), mat='Gold', seg=6)
    h.cyl(0.026, 0.012, loc=(ax, ay, az + 0.09), rot=(PI / 2, 0, 0), mat='Gold', seg=10)
    h.box((0.09, 0.016, 0.016), loc=(ax, ay, az + 0.045), mat='Gold')
    h.tube([(-0.06, ay, az - 0.03), (-0.045, ay, az - 0.075), (0, ay, az - 0.09), (0.045, ay, az - 0.075),
            (0.06, ay, az - 0.03)], 0.013, 'Gold', seg=6)
    # numbered port tags hanging around the crown
    for k, (txt, a) in enumerate((('80', 0.55), ('25', -0.55), ('443', 2.2), ('21', -2.2))):
        a2 = PI / 2 + a
        p = Vector((0.215 * math.cos(a2), 0.215 * math.sin(a2), z - 0.06))
        h.tube([(p.x * 0.93, p.y * 0.93, z - 0.01), tuple(p + Vector((0, 0, 0.03)))], 0.005, 'Dark', seg=4)
        rot = math.atan2(p.y, p.x) - PI / 2
        mt = T(p) @ Matrix.Rotation(rot, 4, 'Z')
        h.box((0.075, 0.014, 0.055), matrix=mt, mat='Tag', bevel=0.008)
        t = glyph_bm(txt, 0.03 if len(txt) < 3 else 0.024, 0.004)
        h.merge(t, 'Cream', False, mt @ T((0, 0.009, 0)) @ Matrix.Rotation(PI, 4, 'Z') @ Matrix.Rotation(PI / 2, 4, 'X'))
    h.obj('Head', body, (0, 0, NECK))
    arms_r(body, 'Coat', 'Cream', cuff='Gold')
    legs_r(root, 'Coat', 'Dark')


# ============================================================ 2. Sync, handshake king
@model(he='המלך סינק - מלך גשר לחיצת היד', note='huge friendly gloves, bridge-arch crown')
def ru_sync():
    std('#d9a27c')
    M('Robe', '#e8615a')
    M('Fur', '#fff4e0')
    M('Glove', '#ffffff')
    M('Hair', '#6b4a3a')
    M('Cable', '#4cc3b5')
    root = empty('ru_sync')
    b = B()
    robe(b, 'Robe', [(0.0, -0.28), (0.31, -0.28), (0.28, -0.1), (0.25, 0.12), (0.24, 0.3), (0.21, 0.42), (0.12, 0.5),
                     (0.0, 0.5)])
    b.lathe([(0.315, -0.29), (0.33, -0.24), (0.3, -0.19), (0.28, -0.2)], mat='Fur', seg=22)
    b.lathe([(0.2, 0.4), (0.26, 0.42), (0.24, 0.5), (0.12, 0.54)], mat='Fur', seg=22)       # fur collar
    for k in range(8):
        a = TAU * k / 8
        b.sphere(0.014, loc=(0.322 * math.cos(a), 0.322 * math.sin(a), -0.25), mat='Dark', seg=6, rings=4)
    b.box((0.06, 0.02, 0.5), loc=(0, 0.23, 0.05), rot=(-0.1, 0, 0), mat='Fur', bevel=0.01)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h, grin=True)
    h.sphere(0.245, loc=(0, -0.04, cz + 0.04), mat='Hair', seg=16, rings=10, cut=0.35)
    for s in (-1, 1):                                                                       # friendly moustache
        h.sphere(0.06, loc=(s * 0.05, 0.215, cz - 0.04), scale=(1.4, 0.6, 0.6), rot=(0, s * 0.3, 0), mat='Hair',
                 seg=10, rings=6)
    z = cz + 0.2
    h.cyl(0.2, 0.05, loc=(0, 0, z), mat='Gold', seg=20)
    # bridge arch crown: two towers left/right joined by a big arch with hanger cables
    for s in (-1, 1):
        h.box((0.06, 0.06, 0.2), loc=(s * 0.17, 0, z + 0.1), mat='Gold', bevel=0.01)
        h.box((0.08, 0.08, 0.03), loc=(s * 0.17, 0, z + 0.21), mat='Gold', bevel=0.01)
    arch = [(s * 0.17 * math.cos(PI * i / 10), 0, z + 0.2 + 0.12 * math.sin(PI * i / 10)) for i in range(11) for s in (1,)]
    h.tube(arch, 0.016, 'Gold', seg=6)
    for i in (2, 4, 6, 8):
        x = 0.17 * math.cos(PI * i / 10)
        h.tube([(x, 0, z + 0.2 + 0.12 * math.sin(PI * i / 10)), (x, 0, z + 0.03)], 0.006, 'Cable', seg=4)
    h.box((0.36, 0.06, 0.02), loc=(0, 0, z + 0.06), mat='Cable', bevel=0.006)              # deck
    h.obj('Head', body, (0, 0, NECK))
    arms_r(body, 'Robe', 'Glove', hand=0.13, hand_scale=(1.0, 0.85, 1.05), cuff='Fur', sx=0.29)
    legs_r(root, 'Dark', 'Robe')


# ============================================================ 3. Segmenta, train conductor queen
@model(he='המלכה סגמנטה - מלכת מסילת המקטעים', note='conductor cap with crown band, numbered badges, whistle')
def ru_segmenta():
    std('#c98c64')
    M('Uni', '#2e8f87')
    M('Cream', '#fff4e0')
    M('Hair', '#2f2433')
    M('B1', '#ff8a7a')
    M('B2', '#b9a6ff')
    root = empty('ru_segmenta')
    b = B()
    robe(b, 'Uni', [(0.0, -0.3), (0.29, -0.3), (0.25, -0.1), (0.21, 0.1), (0.21, 0.3), (0.19, 0.42), (0.12, 0.5),
                    (0.0, 0.5)], trim='Gold')
    b.cyl(0.215, 0.04, loc=(0, 0, 0.1), mat='Gold', seg=22)
    b.prism([(-0.09, 0.0), (0.09, 0.0), (0.0, -0.16)], 0.02, mat='Cream',
            matrix=T((0, 0.19, 0.48)) @ Matrix.Rotation(PI / 2 - 0.15, 4, 'X'))
    for i, (m, x) in enumerate((('B1', -0.11), ('Gold', 0.0), ('B2', 0.11))):            # numbered badges
        b.cyl(0.042, 0.02, loc=(x, 0.212, 0.25), rot=(PI / 2 - 0.1, 0, 0), mat=m, seg=14)
        t = glyph_bm(str(i + 1), 0.05, 0.006)
        b.merge(t, 'Dark', False, T((x, 0.224, 0.25)) @ Matrix.Rotation(PI, 4, 'Z') @ Matrix.Rotation(PI / 2 - 0.1, 4, 'X'))
    b.tube([(-0.12, 0.17, 0.42), (-0.05, 0.215, 0.33), (0.04, 0.215, 0.36)], 0.006, 'Gold', seg=4)   # whistle chain
    b.cyl(0.018, 0.07, loc=(0.06, 0.22, 0.36), rot=(0, PI / 2, 0), mat='Gold', seg=8)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h)
    h.sphere(0.25, loc=(0, -0.03, cz + 0.02), mat='Hair', seg=18, rings=10, cut=0.0)
    h.tube([(0.0, -0.24, cz), (0.02, -0.28, cz - 0.15), (0.0, -0.26, cz - 0.3)], 0.05, 'Hair', seg=8)  # braid
    h.sphere(0.035, loc=(0.0, -0.26, cz - 0.33), mat='B1', seg=8, rings=5)
    z = cz + 0.17
    h.lathe([(0.0, z), (0.23, z), (0.24, z + 0.1), (0.25, z + 0.13), (0.0, z + 0.135)], mat='Uni', seg=20)   # cap
    h.cyl(0.236, 0.045, loc=(0, 0, z + 0.04), mat='Gold', seg=20)
    h.box((0.28, 0.16, 0.025), loc=(0, 0.21, z + 0.01), rot=(-0.2, 0, 0), mat='Dark', bevel=0.012)
    for k in range(5):                                                                     # crown points on top
        a = TAU * k / 5 + PI / 2
        h.cyl(0.03, 0.08, loc=(0.16 * math.cos(a), 0.16 * math.sin(a), z + 0.17), r2=0.0, mat='Gold', seg=6)
    h.obj('Head', body, (0, 0, NECK))
    arms_r(body, 'Uni', 'Cream', cuff='Gold')
    legs_r(root, 'Dark', 'Dark')


# ============================================================ 4. Udpi, live stage king
@model(he='המלך אודפי - מלך אצטדיון השידור החי', note='headphones, star sunglasses, tilted crown, open jacket')
def ru_udpi():
    std('#e0a77f')
    M('Jacket', '#ffc94a')
    M('Shirt', '#b9a6ff')
    M('Hair', '#6a3fb0')
    M('Star', '#ff6fa8')
    M('Phones', '#4cc3b5')
    root = empty('ru_udpi')
    b = B()
    b.lathe([(0.0, -0.05), (0.22, -0.05), (0.23, 0.12), (0.22, 0.3), (0.19, 0.44), (0.1, 0.5), (0.0, 0.5)],
            mat='Shirt', seg=20)
    for s in (-1, 1):                                                                       # open jacket panels
        pts = [(0.03, -0.08), (0.25, -0.08), (0.24, 0.45), (0.06, 0.48)]
        if s < 0:
            pts = [(-x, y) for x, y in reversed(pts)]
        for side_y in (1,):
            b.prism(pts, 0.03, mat='Jacket', matrix=T((0, 0.17, 0.0)) @ Matrix.Rotation(PI / 2, 4, 'X'))
    b.lathe([(0.0, 0.0), (0.24, 0.0), (0.245, 0.3), (0.21, 0.45), (0.0, 0.47)], mat='Jacket', seg=20,
            matrix=T((0, -0.02, 0)) @ Matrix.Diagonal((1, 0.9, 1, 1)))
    for k, z in enumerate((0.05, 0.18, 0.31)):                                               # musical note badges
        b.sphere(0.022, loc=(0.13, 0.205, z + 0.05), mat='Star', seg=8, rings=5)
    b.cyl(0.235, 0.05, loc=(0, 0, -0.02), mat='Dark', seg=20)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h, grin=True, smile_w=0.06, eyes=False)
    for (x, y, z, r) in ((0, -0.04, 0.17, 0.12), (-0.14, -0.04, 0.12, 0.1), (0.14, -0.04, 0.12, 0.1),
                         (-0.08, 0.08, 0.17, 0.09), (0.08, 0.08, 0.17, 0.09), (0, -0.16, 0.06, 0.1),
                         (-0.15, -0.12, 0.02, 0.08), (0.15, -0.12, 0.02, 0.08)):       # curly hair puffs
        h.sphere(r, loc=(x, y, cz + z), mat='Hair', seg=10, rings=7)
    # headphones
    h.tube([(-0.255, 0, cz + 0.02)] + [(-0.26 * math.cos(PI * i / 8), 0, cz + 0.02 + 0.3 * math.sin(PI * i / 8))
                                        for i in range(1, 8)] + [(0.255, 0, cz + 0.02)], 0.022, 'Phones', seg=6)
    for s in (-1, 1):
        h.cyl(0.09, 0.07, loc=(s * 0.25, 0, cz), rot=(0, PI / 2, 0), mat='Phones', seg=16)
        h.cyl(0.06, 0.075, loc=(s * 0.255, 0, cz), rot=(0, PI / 2, 0), mat='Star', seg=14)
    # star sunglasses (replace eyes visually)
    for s in (-1, 1):
        pts = [(0.065 * (1 if i % 2 == 0 else 0.45) * math.cos(PI / 2 + TAU * i / 10),
                0.065 * (1 if i % 2 == 0 else 0.45) * math.sin(PI / 2 + TAU * i / 10)) for i in range(10)]
        h.prism(pts, 0.02, mat='Star', matrix=T((s * 0.09, 0.228, cz + 0.03)) @ Matrix.Rotation(PI / 2, 4, 'X') @ Matrix.Rotation(s * 0.15, 4, 'Y'))
    h.box((0.06, 0.015, 0.015), loc=(0, 0.235, cz + 0.04), mat='Dark')
    # small tilted crown
    ct = B()
    crown_ring(h, cz + 0.29, 0.1, points=5, ph=0.06, gem='Star')
    h.obj('Head', body, (0, 0, NECK))
    hd = bpy.data.objects['Head']
    arms_r(body, 'Jacket', 'Skin', cuff='Shirt')
    legs_r(root, 'Dark', 'Star')


# ============================================================ 5. Domain, librarian king
@model(he='המלך דומיין - מלך הספרייה התלויה', note='tall book-stack crown, round glasses, beard, scroll in hand')
def ru_domain():
    std('#f0c6a4')
    M('Robe', '#7b4b8a')
    M('Beard', '#f4f1ea')
    M('Paper', '#fff4e0')
    M('Bk1', '#ff8a7a')
    M('Bk2', '#4cc3b5')
    M('Bk3', '#ffc94a')
    M('Bk4', '#7fa9d6')
    root = empty('ru_domain')
    b = B()
    robe(b, 'Robe', [(0.0, -0.33), (0.3, -0.33), (0.26, -0.1), (0.22, 0.12), (0.22, 0.3), (0.2, 0.42), (0.12, 0.5),
                     (0.0, 0.5)], trim='Gold')
    b.box((0.07, 0.02, 0.75), loc=(0, 0.22, 0.05), rot=(-0.1, 0, 0), mat='Gold', bevel=0.01)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h)
    h.sphere(0.25, loc=(0, -0.04, cz + 0.02), mat='Beard', seg=16, rings=10, cut=0.2)        # white hair
    for (x, z, r) in ((0, -0.2, 0.14), (-0.1, -0.13, 0.1), (0.1, -0.13, 0.1), (0, -0.32, 0.09), (-0.06, -0.27, 0.08),
                      (0.06, -0.27, 0.08)):                                                   # beard puffs
        h.sphere(r, loc=(x, 0.15 - abs(z) * 0.1, cz + z), scale=(1, 0.7, 1), mat='Beard', seg=10, rings=6)
    for s in (-1, 1):                                                                         # round glasses
        h.lathe([(0.052, -0.006), (0.064, -0.006), (0.064, 0.006), (0.052, 0.006)], mat='Gold', seg=16,
                matrix=T((s * 0.09, 0.236, cz + 0.015)) @ Matrix.Rotation(PI / 2, 4, 'X'))
    h.box((0.06, 0.01, 0.01), loc=(0, 0.245, cz + 0.02), mat='Gold')
    # book-stack crown
    z = cz + 0.2
    h.cyl(0.18, 0.05, loc=(0, 0, z), mat='Gold', seg=18)
    books = [(0.3, 0.22, 0.07, 'Bk1', 0.1), (0.27, 0.2, 0.06, 'Bk2', -0.15), (0.29, 0.21, 0.07, 'Bk3', 0.2),
             (0.24, 0.18, 0.055, 'Bk4', -0.05), (0.26, 0.19, 0.06, 'Bk1', 0.3), (0.21, 0.16, 0.05, 'Bk2', 0.05)]
    zz = z + 0.025
    for (w, d, t, m, rr) in books:
        h.box((w, d, t), loc=(0, 0, zz + t / 2), rot=(0, 0, rr), mat=m, bevel=0.01)
        h.box((w * 0.94, d + 0.004, t * 0.6), loc=(0.01, 0, zz + t / 2), rot=(0, 0, rr), mat='Paper')
        zz += t
    crown_ring(h, zz + 0.02, 0.07, points=4, ph=0.05)
    h.obj('Head', body, (0, 0, NECK))

    def scroll(bb, s):
        if s > 0:   # right hand holds a scroll (horizontal, across the hand)
            bb.cyl(0.04, 0.3, loc=(0.03, 0.03, -0.38), rot=(0, PI / 2, 0.2), mat='Paper', seg=12)
            for e in (-1, 1):
                bb.cyl(0.05, 0.025, loc=(0.03 + e * 0.15 * math.cos(0.2), 0.03 + e * 0.15 * math.sin(0.2), -0.38),
                       rot=(0, PI / 2, 0.2), mat='Gold', seg=10)
    arms_r(body, 'Robe', 'Skin', cuff='Gold', extra=scroll)
    legs_r(root, 'Dark', 'Robe')


# ============================================================ 6. Hyper, web queen
@model(he='המלכה הייפר - מלכת שדרת הדפים', note='browser-window crown with padlock, long dress')
def ru_hyper():
    std('#8d5a3f')
    M('Dress', '#8f7cf0')
    M('Cream', '#fff4e0')
    M('Hair', '#231a2c')
    M('Bar', '#ff8a7a')
    M('Pane', '#cfeeff')
    root = empty('ru_hyper')
    b = B()
    robe(b, 'Dress', [(0.0, -0.36), (0.33, -0.36), (0.27, -0.12), (0.21, 0.1), (0.2, 0.3), (0.19, 0.42), (0.12, 0.5),
                      (0.0, 0.5)], trim='Cream')
    b.lathe([(0.17, 0.4), (0.23, 0.42), (0.2, 0.5), (0.12, 0.53)], mat='Cream', seg=20)        # collar
    for k in range(3):                                                                       # link-chain motif
        b.lathe([(0.03, -0.005), (0.04, -0.005), (0.04, 0.005), (0.03, 0.005)], mat='Gold', seg=12,
                matrix=T((-0.06 + k * 0.06, 0.21, 0.2)) @ Matrix.Rotation(PI / 2, 4, 'X'))
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h)
    h.sphere(0.255, loc=(0, -0.03, cz + 0.02), mat='Hair', seg=18, rings=10, cut=0.05)
    h.box((0.42, 0.18, 0.36), loc=(0, -0.13, cz - 0.15), mat='Hair', bevel=0.08, seg=3, smooth=True)   # long hair
    # browser-window crown: frame + title bar with three dots + pane + padlock
    z = cz + 0.2
    h.cyl(0.19, 0.04, loc=(0, 0, z), mat='Gold', seg=18)
    W, H = 0.36, 0.24
    zc = z + 0.02 + H / 2
    h.box((W, 0.05, H), loc=(0, 0.02, zc), mat='Gold', bevel=0.025, seg=2)
    h.box((W - 0.05, 0.055, H - 0.08), loc=(0, 0.02, zc - 0.025), mat='Pane', bevel=0.01)
    h.box((W - 0.04, 0.056, 0.045), loc=(0, 0.02, zc + H / 2 - 0.04), mat='Bar', bevel=0.01)
    for i, m in enumerate(('Cream', 'Cream', 'Cream')):
        h.sphere(0.012, loc=(-W / 2 + 0.05 + i * 0.03, 0.05, zc + H / 2 - 0.04), mat=m, seg=6, rings=4)
    # padlock on the pane
    h.box((0.08, 0.03, 0.065), loc=(0, 0.06, zc - 0.045), mat='Gold', bevel=0.012)
    h.tube([(-0.025, 0.06, zc - 0.015), (-0.025, 0.06, zc + 0.01), (0, 0.06, zc + 0.03), (0.025, 0.06, zc + 0.01),
            (0.025, 0.06, zc - 0.015)], 0.009, 'Dark', seg=6)
    h.cyl(0.01, 0.01, loc=(0, 0.077, zc - 0.045), rot=(PI / 2, 0, 0), mat='Dark', seg=8)
    h.obj('Head', body, (0, 0, NECK))
    arms_r(body, 'Dress', 'Skin', cuff='Cream')
    legs_r(root, 'Dark', 'Bar')


# ============================================================ 7. FTP, freight elevator king
@model(he='המלך פי.טי.פי - מלך מגדל ההובלה', note='hard-hat crown, strong arms, overalls with tool pocket')
def ru_ftp():
    std('#e6b38d')
    M('Over', '#ff9f43')
    M('Shirt', '#4c9bff')
    M('Hat', '#ffd84a')
    M('Beard', '#6b4a3a')
    M('Cream', '#fff4e0')
    root = empty('ru_ftp')
    b = B()
    b.lathe([(0.0, -0.05), (0.26, -0.05), (0.28, 0.12), (0.28, 0.3), (0.25, 0.44), (0.12, 0.52), (0.0, 0.52)],
            mat='Shirt', seg=20)
    b.lathe([(0.0, -0.12), (0.275, -0.12), (0.285, 0.05), (0.285, 0.22), (0.0, 0.22)], mat='Over', seg=20)
    b.box((0.28, 0.06, 0.2), loc=(0, 0.25, 0.3), mat='Over', bevel=0.02)                       # bib
    for s in (-1, 1):
        b.box((0.05, 0.5, 0.04), loc=(s * 0.1, 0.0, 0.42), rot=(0.15 * 0, 0, 0), mat='Over', bevel=0.01)
        b.sphere(0.022, loc=(s * 0.1, 0.27, 0.38), mat='Gold', seg=8, rings=5)
    b.box((0.13, 0.03, 0.09), loc=(0, 0.285, 0.27), mat='Cream', bevel=0.012)                   # pocket
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h, grin=True)
    for (x, z, r) in ((0, -0.13, 0.11), (-0.12, -0.07, 0.09), (0.12, -0.07, 0.09), (-0.18, 0.02, 0.07), (0.18, 0.02, 0.07)):
        h.sphere(r, loc=(x, 0.13 - abs(x) * 0.3, cz + z), scale=(1, 0.7, 0.9), mat='Beard', seg=10, rings=6)
    # hard hat crown
    z = cz + 0.1
    h.sphere(0.26, loc=(0, 0, z), scale=(1, 1, 0.85), mat='Hat', seg=18, rings=10, cut=0.0)
    h.cyl(0.3, 0.025, loc=(0, 0.03, z + 0.01), mat='Hat', seg=20)
    h.box((0.05, 0.4, 0.03), loc=(0, 0, z + 0.22), rot=(0, 0, 0), mat='Hat', bevel=0.015)
    for k in range(6):
        a = TAU * k / 6 + PI / 2
        h.cyl(0.035, 0.08, loc=(0.2 * math.cos(a), 0.2 * math.sin(a), z + 0.16 + 0.05), r2=0.0, mat='Gold', seg=6)
    h.cyl(0.205, 0.04, loc=(0, 0, z + 0.15), mat='Gold', seg=18)
    h.obj('Head', body, (0, 0, NECK + 0.02))
    arms_r(body, 'Shirt', 'Skin', r=0.085, hand=0.1, cuff='Over', sx=0.32, length=0.27)
    legs_r(root, 'Over', 'Dark', r=0.075)


# ============================================================ 8. SMTP, post queen
@model(he='המלכה סמטפ - מלכת מרכז הדואר', note='envelope cape, stamp brooch, post crown')
def ru_smtp():
    std('#f3cfae')
    M('Dress', '#e85d6a')
    M('Env', '#fff4e0')
    M('Hair', '#e8c25a')
    M('Stamp', '#b9a6ff')
    M('Ink', '#5b4a6b')
    root = empty('ru_smtp')
    b = B()
    robe(b, 'Dress', [(0.0, -0.36), (0.32, -0.36), (0.27, -0.12), (0.21, 0.1), (0.2, 0.3), (0.19, 0.42), (0.12, 0.5),
                      (0.0, 0.5)], trim='Gold')
    # envelope cape on the back (rectangle + flap lines + seal)
    cape = T((0, -0.25, 0.1)) @ Matrix.Rotation(-0.12, 4, 'X')
    b.box((0.5, 0.03, 0.6), matrix=cape, mat='Env', bevel=0.02)
    b.tube([tuple(cape @ Vector((-0.24, -0.02, 0.28))), tuple(cape @ Vector((0, -0.02, 0.0))),
            tuple(cape @ Vector((0.24, -0.02, 0.28)))], 0.01, 'Ink', seg=5)
    b.cyl(0.05, 0.02, matrix=cape @ T((0, -0.025, 0.0)) @ Matrix.Rotation(PI / 2, 4, 'X'), mat='Dress', seg=12)
    # stamp brooch: scalloped square
    sb = T((0, 0.205, 0.35)) @ Matrix.Rotation(PI / 2 - 0.15, 4, 'X')
    b.box((0.09, 0.09, 0.015), matrix=sb, mat='Env')
    for i in range(4):
        for e in (-1, 1):
            for ax in (0, 1):
                p = (-0.0375 + i * 0.025, e * 0.047) if ax == 0 else (e * 0.047, -0.0375 + i * 0.025)
                b.cyl(0.01, 0.015, matrix=sb @ T((p[0], p[1], 0)), mat='Env', seg=6)
    b.box((0.06, 0.06, 0.02), matrix=sb @ T((0, 0, 0.004)), mat='Stamp')
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h)
    h.sphere(0.255, loc=(0, -0.03, cz + 0.02), mat='Hair', seg=18, rings=10, cut=0.0)
    for s in (-1, 1):
        h.sphere(0.09, loc=(s * 0.2, -0.04, cz - 0.1), scale=(0.7, 0.9, 1.3), mat='Hair', seg=10, rings=7)
    z = cz + 0.2
    crown_ring(h, z, 0.17, points=5, gem='Stamp')
    for s in (-1, 1):                                                                         # little wings
        h.prism([(0, 0), (0.12, 0.05), (0.1, -0.01), (0.13, -0.03), (0.08, -0.05)], 0.015, mat='Env',
                matrix=T((s * 0.17, 0, z + 0.02)) @ Matrix.Rotation(PI / 2, 4, 'X') @ Matrix.Diagonal((s, 1, 1, 1)))
    h.obj('Head', body, (0, 0, NECK))
    arms_r(body, 'Dress', 'Skin', cuff='Env')
    legs_r(root, 'Dark', 'Dress')


# ============================================================ 9. Dora, cable-car host king
@model(he='המלך דורה - מארח תחנת הרכבל', note='card-key necklace, four-colour DORA sash, host hat with crown')
def ru_dora():
    std('#b47a55')
    M('Coat', '#3e7f6a')
    M('S1', '#ff8a7a')
    M('S2', '#ffc94a')
    M('S3', '#4cc3b5')
    M('S4', '#b9a6ff')
    M('Cream', '#fff4e0')
    M('Hair', '#2f2433')
    root = empty('ru_dora')
    b = B()
    b.lathe([(0.0, -0.2), (0.27, -0.2), (0.3, 0.0), (0.3, 0.18), (0.26, 0.36), (0.18, 0.47), (0.0, 0.5)],
            mat='Coat', seg=22)                                                            # round jolly body
    # four-colour sash (D-O-R-A), diagonal from the right shoulder to the left hip, hugging the body
    prof = [(0.27, -0.2), (0.3, 0.0), (0.3, 0.18), (0.26, 0.36), (0.18, 0.47)]

    def rad(z):
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            if z0 <= z <= z1:
                return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        return prof[-1][0]
    for i, m in enumerate(('S1', 'S2', 'S3', 'S4')):
        pts = []
        for k in range(9):
            t = k / 8
            x = -0.2 + 0.36 * t
            z = -0.06 + 0.46 * t + (i - 1.5) * 0.04
            R = rad(z) + 0.012
            y = math.sqrt(max(R * R - x * x, 0.0))
            pts.append((x, y, z))
        b.tube(pts, 0.022, m, seg=6)
    # card-key necklace
    b.tube([(-0.1, 0.12, 0.46), (-0.07, 0.24, 0.34), (0, 0.27, 0.28), (0.07, 0.24, 0.34), (0.1, 0.12, 0.46)], 0.008,
           'S1', seg=4)
    b.box((0.1, 0.02, 0.13), loc=(0, 0.285, 0.22), rot=(-0.2, 0, 0), mat='Cream', bevel=0.012)
    b.box((0.102, 0.022, 0.03), loc=(0, 0.287, 0.26), rot=(-0.2, 0, 0), mat='S3')
    for z in (0.02, 0.12):
        b.sphere(0.02, loc=(0, 0.3, z), mat='Gold', seg=8, rings=5)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h, grin=True)
    for s in (-1, 1):
        h.sphere(0.065, loc=(s * 0.055, 0.215, cz - 0.045), scale=(1.5, 0.6, 0.55), rot=(0, s * 0.35, 0), mat='Hair',
                 seg=10, rings=6)
        h.sphere(0.08, loc=(s * 0.21, -0.03, cz + 0.02), scale=(0.6, 1, 1), mat='Hair', seg=10, rings=6)
    z = cz + 0.17
    h.lathe([(0.0, z), (0.3, z), (0.3, z + 0.025), (0.19, z + 0.03), (0.19, z + 0.18), (0.0, z + 0.19)], mat='Coat',
            seg=20)                                                                        # host hat
    for i, m in enumerate(('S1', 'S2', 'S3', 'S4')):
        h.cyl(0.193, 0.025, loc=(0, 0, z + 0.05 + i * 0.025), mat=m, seg=20)
    crown_ring(h, z + 0.21, 0.1, points=5, ph=0.06)
    h.obj('Head', body, (0, 0, NECK))
    arms_r(body, 'Coat', 'Cream', cuff='S2', sx=0.31)
    legs_r(root, 'Dark', 'Coat', dx=0.13)


# ============================================================ 10. Helper, router engineer
@model(he='המהנדסת הלפר - מהנדסת מגדל הבקרה (הנתב)', note='helmet with antennas, work coat, wrench on belt')
def ru_helper():
    std('#f0c3a0')
    M('Coat', '#4cc3b5')
    M('Helm', '#f4f6fb')
    M('Led', '#7ee07a')
    M('Hair', '#7a3b2e')
    M('Metal', '#9aa3b5')
    M('Cream', '#fff4e0')
    root = empty('ru_helper')
    b = B()
    robe(b, 'Coat', [(0.0, -0.33), (0.3, -0.33), (0.26, -0.1), (0.22, 0.1), (0.21, 0.3), (0.19, 0.42), (0.12, 0.5),
                     (0.0, 0.5)])
    b.box((0.05, 0.02, 0.78), loc=(0, 0.22, 0.04), rot=(-0.08, 0, 0), mat='Cream', bevel=0.01)
    b.cyl(0.23, 0.05, loc=(0, 0, 0.06), mat='Dark', seg=20)                                   # belt
    # wrench on the belt (right hip)
    wm = T((0.24, 0.06, -0.02)) @ Matrix.Rotation(0.3, 4, 'Y') @ Matrix.Rotation(0.4, 4, 'Z')
    b.box((0.03, 0.025, 0.24), matrix=wm, mat='Metal', bevel=0.008)
    b.cyl(0.04, 0.025, matrix=wm @ T((0, 0, 0.13)) @ Matrix.Rotation(PI / 2, 4, 'X'), mat='Metal', seg=10)
    b.box((0.03, 0.03, 0.04), matrix=wm @ T((0, 0, 0.16)), mat='Coat')
    b.box((0.1, 0.03, 0.08), loc=(-0.12, 0.2, 0.25), rot=(0, 0, -0.3), mat='Cream', bevel=0.01)   # pocket
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h)
    h.sphere(0.25, loc=(0, -0.04, cz), mat='Hair', seg=16, rings=10, cut=-0.3)
    h.tube([(0, -0.24, cz - 0.05), (0.03, -0.28, cz - 0.2), (0.0, -0.26, cz - 0.33)], 0.045, 'Hair', seg=8)
    # helmet with antennas
    h.sphere(0.27, loc=(0, -0.01, cz + 0.05), scale=(1, 1, 0.9), mat='Helm', seg=18, rings=10, cut=0.15)
    h.lathe([(0.262, cz + 0.08), (0.28, cz + 0.09), (0.275, cz + 0.12), (0.255, cz + 0.12)], mat='Coat', seg=20)
    for i in range(5):
        h.sphere(0.018, loc=(-0.08 + i * 0.04, 0.235, cz + 0.17), mat='Led' if i % 2 == 0 else 'Coat', seg=6, rings=4)
    for (x, y, tilt, ln) in ((-0.13, -0.03, -0.35, 0.28), (0.0, -0.08, -0.1, 0.34), (0.13, -0.03, 0.35, 0.28)):
        top = (x + math.sin(tilt) * ln, y - 0.05, cz + 0.27 + math.cos(tilt) * ln)
        h.tube([(x, y, cz + 0.25), top], 0.014, 'Dark', seg=6)
        h.sphere(0.035, loc=top, mat='Led', seg=8, rings=6)
    h.obj('Head', body, (0, 0, NECK))
    arms_r(body, 'Coat', 'Skin', cuff='Cream')
    legs_r(root, 'Dark', 'Dark')


# ============================================================ 11. Noga, veteran technician mentor
@model(he='נוגה - טכנאית ותיקה, המפקדת של הצוות', note='helmet with lamp, round glasses, tool vest with pockets')
def ru_noga():
    std('#e7b892')
    M('Shirt', '#fff4e0')
    M('Vest', '#8a9a5b')
    M('Skirt', '#4a5f8a')
    M('Helm', '#ffc94a')
    M('Hair', '#c9c4cf')
    M('Lamp', '#fffbe0')
    M('Tool', '#ff8a7a')
    root = empty('ru_noga')
    b = B()
    robe(b, 'Skirt', [(0.0, -0.33), (0.3, -0.33), (0.26, -0.1), (0.22, 0.05), (0.0, 0.05)])
    b.lathe([(0.0, 0.0), (0.22, 0.0), (0.22, 0.3), (0.19, 0.44), (0.1, 0.5), (0.0, 0.5)], mat='Shirt', seg=20)
    b.lathe([(0.0, -0.06), (0.235, -0.06), (0.235, 0.28), (0.2, 0.42), (0.13, 0.45), (0.0, 0.45)], mat='Vest', seg=20)
    b.box((0.05, 0.03, 0.4), loc=(0, 0.232, 0.22), mat='Shirt', bevel=0.01)                   # vest opening
    for s in (-1, 1):                                                                         # pockets + tools
        b.box((0.11, 0.04, 0.1), loc=(s * 0.12, 0.215, 0.08), rot=(0, 0, 0), mat='Vest', bevel=0.012)
        b.box((0.1, 0.045, 0.02), loc=(s * 0.12, 0.22, 0.12), mat='Dark', bevel=0.005)
        b.cyl(0.015, 0.1, loc=(s * 0.11, 0.21, 0.17), mat='Tool' if s > 0 else 'Helm', seg=6)
    b.box((0.08, 0.04, 0.07), loc=(-0.12, 0.2, 0.3), mat='Vest', bevel=0.01)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    cz = head(h)
    h.sphere(0.25, loc=(0, -0.04, cz), mat='Hair', seg=16, rings=10, cut=-0.25)
    h.sphere(0.09, loc=(0, -0.24, cz - 0.02), mat='Hair', seg=10, rings=6)                     # bun
    for s in (-1, 1):
        h.lathe([(0.05, -0.006), (0.062, -0.006), (0.062, 0.006), (0.05, 0.006)], mat='Dark', seg=14,
                matrix=T((s * 0.09, 0.236, cz + 0.015)) @ Matrix.Rotation(PI / 2, 4, 'X'))
    h.box((0.06, 0.01, 0.01), loc=(0, 0.245, cz + 0.02), mat='Dark')
    h.sphere(0.27, loc=(0, -0.01, cz + 0.07), scale=(1, 1.02, 0.85), mat='Helm', seg=18, rings=10, cut=0.2)
    h.cyl(0.3, 0.022, loc=(0, 0.02, cz + 0.12), mat='Helm', seg=20)
    h.box((0.04, 0.4, 0.025), loc=(0, -0.02, cz + 0.3), mat='Helm', bevel=0.012)
    h.cyl(0.05, 0.05, loc=(0, 0.25, cz + 0.2), rot=(PI / 2 - 0.3, 0, 0), mat='Dark', seg=12)   # head lamp
    h.cyl(0.038, 0.052, loc=(0, 0.255, cz + 0.2), rot=(PI / 2 - 0.3, 0, 0), mat='Lamp', seg=12)
    h.obj('Head', body, (0, 0, NECK))
    arms_r(body, 'Shirt', 'Skin', cuff='Vest')
    legs_r(root, 'Dark', 'Vest')


# ============================================================ 12. Raashan, the mischievous spam cloud
@model(he='רעשן - ענן ספאם שובב', note='purple-grey storm puff with grin, wisp legs, envelope stickers')
def ru_raashan():
    common()
    M('Puff', '#a497c9')
    M('PuffL', '#c4b9e3')
    M('PuffD', '#7d71a3')
    M('Env', '#fff4e0')
    M('Zap', '#ffd84a')
    M('Tongue', '#ff8fa3')
    root = empty('ru_raashan')
    b = B()
    for (x, y, z, r, m) in ((0, 0, 0.18, 0.3, 'Puff'), (-0.24, 0.02, 0.12, 0.18, 'PuffL'), (0.24, 0.02, 0.12, 0.18, 'PuffL'),
                            (-0.14, 0.12, -0.02, 0.16, 'Puff'), (0.14, 0.12, -0.02, 0.16, 'Puff'),
                            (0, -0.18, 0.05, 0.2, 'PuffD'), (0, 0.16, 0.25, 0.15, 'PuffL')):
        b.sphere(r, loc=(x, y, z), mat=m, seg=14, rings=9)
    for (x, z, rot) in ((-0.18, 0.2, 0.3), (0.2, 0.0, -0.4)):                                 # envelope stickers
        mt = T((x, 0.27 - abs(x) * 0.25, z)) @ Matrix.Rotation(rot, 4, 'Y') @ Matrix.Rotation(-0.25 * (1 if x < 0 else -1), 4, 'Z')
        b.box((0.11, 0.015, 0.075), matrix=mt, mat='Env', bevel=0.006)
        b.tube([tuple(mt @ Vector((-0.05, 0.01, 0.033))), tuple(mt @ Vector((0, 0.01, 0.0))),
                tuple(mt @ Vector((0.05, 0.01, 0.033)))], 0.005, 'PuffD', seg=4)
    body = b.obj('Body', root, (0, 0, 0.36))
    h = B()
    for (x, y, z, r, m) in ((0, 0, 0.22, 0.27, 'Puff'), (-0.2, -0.02, 0.28, 0.15, 'PuffL'), (0.2, -0.02, 0.28, 0.15, 'PuffL'),
                            (-0.1, -0.06, 0.42, 0.16, 'Puff'), (0.12, -0.04, 0.44, 0.14, 'PuffD'), (0, -0.12, 0.38, 0.17, 'PuffD')):
        h.sphere(r, loc=(x, y, z), mat=m, seg=14, rings=9)
    bead_eyes(h, 0.25, 0.27, dx=0.085, r=0.045, h=1.2)
    for s in (-1, 1):                                                                         # mischievous brows
        h.box((0.08, 0.02, 0.02), loc=(s * 0.09, 0.25, 0.35), rot=(0, s * 0.35, 0), mat='PuffD', bevel=0.008)
    open_smile(h, 0.262, 0.16, w=0.1, h=0.07, R=0.27, tongue='Tongue')
    h.tube([(0.0, -0.05, 0.55), (0.05, -0.03, 0.62), (0.0, 0.0, 0.67), (-0.05, -0.02, 0.63), (-0.02, -0.04, 0.6)],
           0.022, 'PuffD', seg=6)                                                             # curl on top
    for (x, z) in ((-0.32, 0.45), (0.33, 0.4)):                                               # tiny sparks (cute zaps)
        h.prism([(0, 0.06), (0.025, 0.0), (0.005, 0.005), (0.015, -0.06), (-0.025, 0.01), (-0.005, 0.005)], 0.02,
                mat='Zap', matrix=T((x, 0.0, z)) @ Matrix.Rotation(PI / 2, 4, 'X'))
    h.obj('Head', body, (0, 0, 0.3))
    for s, nm in ((-1, 'ArmL'), (1, 'ArmR')):                                                 # puffy cloud arms
        a = B()
        a.sphere(0.075, loc=(0, 0, -0.02), mat='Puff', seg=10, rings=6)
        a.sphere(0.065, loc=(s * 0.01, 0, -0.13), mat='PuffL', seg=10, rings=6)
        a.sphere(0.07, loc=(s * 0.02, 0, -0.24), mat='Puff', seg=10, rings=6)
        a.obj(nm, body, (s * 0.36, 0, 0.18))
    for s, nm in ((-1, 'LegL'), (1, 'LegR')):                                                 # wisp legs
        lg = B()
        lg.cyl(0.08, 0.3, loc=(0, 0, -0.17), r2=0.0, rot=(PI, 0, 0), mat='PuffL', seg=10)
        lg.cyl(0.08, 0.06, loc=(0, 0, -0.01), mat='PuffL', seg=10, r2=0.05)
        lg.obj(nm, root, (s * 0.12, 0, 0.34))


run('rulers', 'char')
