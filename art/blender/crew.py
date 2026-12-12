"""Crew couriers cr_1..cr_8 (~1.0 m, chunky toys). Shared rigid skeleton:
  cr_N (empty, ground centre) -> Body (hip centre) -> Head (neck), ArmL, ArmR (shoulder);  LegL, LegR (hip) under root.
Front = Blender +Y. L = Blender -X. Paint = uniform / vest (player colour). Paint2 = accent.

blender -b --python art/blender/crew.py -- [cr_1 ...|all] [noprev]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sclib import *   # noqa

HIP = 0.24
NECK = 0.31        # body-local
SH = 0.28          # shoulder height, body-local  (world 0.52)


def skin(h='#f6c9a4'):
    return M('Skin', h)


def torso(b, r0=0.15, r1=0.19, r2=0.16, top=0.34, mat='Paint', seg=18):
    b.lathe([(0.0, -0.02), (r0, -0.02), (r1, 0.10), (r1 * 0.98, 0.2), (r2, 0.30), (0.09, top), (0.0, top)],
            mat=mat, seg=seg)


# ============================================================ 1. cloud-puff kid
@model(he='פּוּפִי - ילד ענן עם כובע שליחים', note='cloud head, courier cap')
def cr_1():
    common()
    M('Paint', '#ff8a7a')
    M('Paint2', '#4cc3b5')
    M('Cloud', '#fffaf2')
    M('Dark', '#5b4a6b')
    root = empty('cr_1')
    b = B()
    torso(b, 0.15, 0.18, 0.15, 0.33)
    for k in range(7):                                   # cloud collar
        a = TAU * k / 7
        b.sphere(0.065, loc=(0.12 * math.cos(a), 0.12 * math.sin(a), 0.29), mat='Cloud', seg=7, rings=5)
    b.cyl(0.05, 0.012, loc=(0.0, 0.18, 0.16), rot=(PI / 2, 0, 0), mat='Paint2', seg=14)      # badge
    b.box((0.33, 0.04, 0.04), loc=(0, 0, 0.0), mat='Dark', bevel=0.015)                         # belt hint
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    h.sphere(0.2, loc=(0, 0, 0.19), scale=(1.05, 0.95, 0.95), mat='Cloud', seg=14, rings=9)
    for (x, y, z, r) in ((-0.17, -0.02, 0.24, 0.1), (0.17, -0.02, 0.24, 0.1), (-0.19, -0.03, 0.12, 0.085),
                         (0.19, -0.03, 0.12, 0.085), (-0.1, -0.1, 0.33, 0.1), (0.1, -0.1, 0.33, 0.1),
                         (0, -0.14, 0.2, 0.12), (0, 0.02, 0.06, 0.12)):
        h.sphere(r, loc=(x, y, z), mat='Cloud', seg=8, rings=5)
    bead_eyes(h, 0.185, 0.2, dx=0.075, r=0.04)
    smile(h, 0.19, 0.12, w=0.04, d=0.022)
    cheeks(h, 0.17, 0.14, dx=0.125)
    # courier cap: dome + forward brim + button
    h.sphere(0.165, loc=(0, -0.02, 0.33), scale=(1, 1, 0.62), mat='Paint2', seg=16, rings=8, cut=0.0)
    h.box((0.22, 0.13, 0.025), loc=(0, 0.17, 0.34), mat='Paint2', rot=(-0.18, 0, 0), bevel=0.012)
    h.sphere(0.025, loc=(0, -0.02, 0.435), mat='Paint', seg=8, rings=5)
    h.box((0.1, 0.02, 0.05), loc=(0, 0.135, 0.37), mat='Cloud', bevel=0.01, rot=(-0.3, 0, 0))   # cap badge
    h.obj('Head', body, (0, 0, NECK))
    arms(body, 'Paint', 'Cloud', 0.19, SH, length=0.2, r=0.045, hand=0.058)
    legs(root, 'Paint', 'Dark', hip=HIP)


# ============================================================ 2. lantern messenger
@model(he='פָּנָסִי - שליח עם ראש פנס נייר', note='paper-lantern head, long messenger coat, scroll tube')
def cr_2():
    common()
    M('Paint', '#4cc3b5')
    M('Paint2', '#ffc94a')
    M('Lamp', '#ffb36b')
    M('Wood', '#6e4a3c')
    M('Cream', '#fff4e0')
    root = empty('cr_2')
    b = B()
    b.lathe([(0.0, -0.1), (0.2, -0.1), (0.2, -0.02), (0.18, 0.12), (0.15, 0.27), (0.08, 0.33), (0.0, 0.33)],
            mat='Paint', seg=18)                                                      # coat with skirt
    b.cyl(0.183, 0.04, loc=(0, 0, 0.1), mat='Paint2', seg=18)                          # belt
    b.box((0.05, 0.03, 0.05), loc=(0, 0.18, 0.1), mat='Wood', bevel=0.01)
    for z in (0.17, 0.24):
        b.sphere(0.017, loc=(0, 0.165 - (z - 0.17) * 0.25, z), mat='Paint2', seg=8, rings=5)
    b.cyl(0.055, 0.3, loc=(0.06, -0.17, 0.17), rot=(0, 0.5, 0), mat='Wood', seg=10)     # scroll tube on back
    b.cyl(0.06, 0.04, loc=(0.06 + 0.15 * math.sin(0.5), -0.17, 0.17 + 0.15 * math.cos(0.5)), rot=(0, 0.5, 0),
          mat='Paint2', seg=10)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    prof = [(0.0, 0.02), (0.1, 0.02)]
    for k in range(7):
        t = k / 6
        rr = 0.12 + 0.11 * math.sin(PI * (0.1 + 0.8 * t))
        prof.append((rr, 0.04 + t * 0.34))
    prof += [(0.1, 0.4), (0.0, 0.4)]
    h.lathe(prof, mat='Lamp', seg=20)
    for k in range(1, 6):                                                              # ribs
        t = k / 6
        rr = 0.12 + 0.11 * math.sin(PI * (0.1 + 0.8 * t))
        h.cyl(rr + 0.006, 0.012, loc=(0, 0, 0.04 + t * 0.34), mat='Wood', seg=20)
    h.cyl(0.11, 0.05, loc=(0, 0, 0.03), mat='Wood', seg=16)
    h.cyl(0.11, 0.05, loc=(0, 0, 0.405), mat='Wood', seg=16)
    h.tube([(-0.06, 0, 0.43), (-0.05, 0, 0.5), (0, 0, 0.53), (0.05, 0, 0.5), (0.06, 0, 0.43)], 0.012, 'Wood', seg=6)
    h.sphere(0.03, loc=(0, 0, 0.53), mat='Paint2', seg=8, rings=6)
    bead_eyes(h, 0.225, 0.24, dx=0.075, r=0.042)
    open_smile(h, 0.222, 0.15, w=0.04, h=0.032)
    cheeks(h, 0.2, 0.17, dx=0.135)
    h.obj('Head', body, (0, 0, NECK))
    arms(body, 'Paint', 'Cream', 0.2, SH, length=0.21, r=0.045, hand=0.056, cuff='Paint2')
    legs(root, 'Wood', 'Wood', hip=HIP, r=0.05)


# ============================================================ 3. paper-airplane-hat girl
@model(he='טִיסָנִית - שליחה עם כובע מטוס נייר ותיק צד', note='paper-plane hat, satchel, long tunic')
def cr_3():
    common()
    skin('#e9b48c')
    M('Paint', '#b9a6ff')
    M('Paint2', '#ff8a7a')
    M('Hair', '#5a3a2e')
    M('Paper', '#fbfbff')
    M('Dark', '#4a3d5c')
    M('Strap', '#a06a44')
    root = empty('cr_3')
    b = B()
    b.lathe([(0.0, -0.11), (0.2, -0.11), (0.17, 0.05), (0.14, 0.2), (0.12, 0.29), (0.06, 0.33), (0.0, 0.33)],
            mat='Paint', seg=18)                                                      # long tunic
    b.cyl(0.07, 0.05, loc=(0, 0, 0.33), mat='Skin', seg=10)
    b.lathe([(0.075, 0.3), (0.11, 0.29), (0.075, 0.33)], mat='Paint2', seg=14)       # collar
    b.tube([(-0.13, 0.08, 0.28), (-0.02, 0.15, 0.16), (0.1, 0.13, 0.02), (0.17, 0.06, -0.06)], 0.014, 'Strap', seg=6)
    b.box((0.08, 0.17, 0.13), loc=(0.2, 0.03, -0.06), mat='Strap', bevel=0.025, seg=2)  # satchel
    b.box((0.085, 0.12, 0.06), loc=(0.205, 0.05, -0.01), mat='Paint2', bevel=0.015)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    h.sphere(0.19, loc=(0, 0, 0.2), mat='Skin', seg=16, rings=10)
    h.sphere(0.2, loc=(0, -0.025, 0.225), scale=(1.02, 1.0, 0.95), mat='Hair', seg=16, rings=10, cut=0.1)
    h.box((0.3, 0.06, 0.08), loc=(0, 0.14, 0.31), mat='Hair', bevel=0.03, seg=2, rot=(0.5, 0, 0))   # fringe
    for s in (-1, 1):                                                              # two braids
        h.tube([(s * 0.16, -0.06, 0.16), (s * 0.19, -0.04, 0.05), (s * 0.18, -0.02, -0.05)], 0.035, 'Hair', seg=8)
        h.sphere(0.03, loc=(s * 0.18, -0.02, -0.07), mat='Paint2', seg=8, rings=5)
    bead_eyes(h, 0.175, 0.2, dx=0.07, r=0.038)
    smile(h, 0.183, 0.12, w=0.035, d=0.018)
    cheeks(h, 0.16, 0.14, dx=0.115)
    # paper-plane hat (nose forward +Y), sitting on the head, wings with dihedral, keel below
    z0 = 0.4
    for sd in (-1, 1):
        pts = [(0, 0.25), (sd * 0.24, -0.2), (sd * 0.02, -0.13)]
        if sd < 0:
            pts = list(reversed(pts))
        h.prism(pts, 0.016, mat='Paper', matrix=T((0, 0, z0)) @ Matrix.Rotation(-0.12, 4, 'X') @ Matrix.Rotation(sd * 0.28, 4, 'Y'))
    h.box((0.03, 0.4, 0.09), loc=(0, 0.0, z0 - 0.04), rot=(-0.12, 0, 0), taper=(1, 0.75, 0.05), mat='Paper')
    h.box((0.035, 0.2, 0.03), loc=(0, -0.05, z0 - 0.08), rot=(-0.12, 0, 0), mat='Paint2', bevel=0.008)
    h.obj('Head', body, (0, 0, NECK + 0.02))
    arms(body, 'Paint', 'Skin', 0.17, SH, length=0.2, r=0.042, hand=0.05, cuff='Paint2')
    legs(root, 'Dark', 'Paint2', hip=HIP, r=0.045)


# ============================================================ 4. little hot-air balloon
@model(he='בַּלּוֹנִית - שליחה כדור פורח עם סל נצרים', note='balloon head with gores, wicker basket body')
def cr_4():
    common()
    M('Paint', '#ffc94a')
    M('Paint2', '#ff8a7a')
    M('Cream', '#fff4e0')
    M('Wicker', '#d69a5c')
    M('Rope', '#8a6046')
    root = empty('cr_4')
    b = B()
    b.lathe([(0.0, -0.05), (0.15, -0.05), (0.19, 0.03), (0.2, 0.22), (0.21, 0.24), (0.17, 0.24), (0.0, 0.24)],
            mat='Wicker', seg=8)                                                     # octagonal basket
    b.lathe([(0.2, 0.15), (0.215, 0.16), (0.22, 0.25), (0.2, 0.26)], mat='Paint', seg=8)   # rim band (uniform)
    b.lathe([(0.193, 0.04), (0.2, 0.05), (0.2, 0.08), (0.193, 0.09)], mat='Paint', seg=8)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    # balloon envelope with vertical gores (loft): from narrow skirt to round top
    seg = 12
    rings = []
    prof = [(0.06, 0.13), (0.12, 0.17), (0.2, 0.26), (0.245, 0.37), (0.25, 0.46), (0.22, 0.55), (0.15, 0.62),
            (0.05, 0.655)]
    for (r, z) in prof:
        rings.append([(r * math.cos(TAU * (k + 0.5) / seg), r * math.sin(TAU * (k + 0.5) / seg), z) for k in range(seg)])
    h.loft(rings, lambda c, n, i, j: ('Paint2' if (j % 2 == 0) else 'Cream') if j >= 0 else 'Paint2', caps=(True, True))
    for s in (-1, 1):                                                              # ropes to basket rim
        for fy in (-1, 1):
            h.tube([(s * 0.06, fy * 0.06, 0.14), (s * 0.15, fy * 0.13, -0.06)], 0.008, 'Rope', seg=5)
    h.cyl(0.07, 0.03, loc=(0, 0, 0.13), mat='Rope', seg=12)
    bead_eyes(h, 0.24, 0.42, dx=0.08, r=0.042)
    open_smile(h, 0.235, 0.33, w=0.045, h=0.034)
    cheeks(h, 0.215, 0.35, dx=0.15)
    h.obj('Head', body, (0, 0, 0.24))
    arms(body, 'Paint', 'Cream', 0.2, 0.24, length=0.17, r=0.04, hand=0.055)
    legs(root, 'Rope', 'Paint2', hip=HIP, r=0.045)


# ============================================================ 5. kite-tail runner with goggles
@model(he='עֲפִיפוֹן - רץ עם עפיפון על הגב ומשקפי תעופה', note='diamond kite on the back, ribbon tail, goggles')
def cr_5():
    common()
    skin('#c98c64')
    M('Paint', '#4c9bff')
    M('Paint2', '#ffc94a')
    M('Hair', '#2f2433')
    M('Kite', '#ff8a7a')
    M('Cream', '#fff4e0')
    M('Glass', '#9fe3ff')
    M('Dark', '#3c3450')
    root = empty('cr_5')
    b = B()
    torso(b, 0.14, 0.17, 0.15, 0.33)
    b.lathe([(0.15, 0.3), (0.17, 0.3), (0.12, 0.36), (0.08, 0.35)], mat='Paint2', seg=16)     # hood roll
    b.box((0.06, 0.02, 0.2), loc=(0, 0.165, 0.15), mat='Paint2', bevel=0.008)                # zip stripe
    # kite on the back: diamond with crossed spars, tilted
    kz = 0.3
    kv = [(0, 0, 0.42), (0.21, 0, 0.12), (0, 0, -0.18), (-0.21, 0, 0.12), (0, 0.04, 0.12)]
    Mk = T((0.04, -0.21, kz)) @ Matrix.Rotation(0.3, 4, 'Y') @ Matrix.Rotation(0.2, 4, 'X')
    vv = [tuple(Mk @ Vector(p)) for p in kv]
    b.raw(vv, [(0, 4, 1), (1, 4, 2)], mat='Kite')
    b.raw(vv, [(2, 4, 3), (3, 4, 0)], mat='Paint2')
    b.raw(vv, [(1, 2, 3, 0)], mat='Kite')
    b.tube([vv[0], vv[2]], 0.01, 'Dark', seg=5)
    b.tube([vv[1], vv[3]], 0.01, 'Dark', seg=5)
    tail = [vv[2], (0.03, -0.27, -0.05), (-0.03, -0.32, -0.13), (0.04, -0.38, -0.18), (0.02, -0.44, -0.2)]
    b.tube(tail, 0.008, 'Dark', seg=5)
    for i, p in enumerate(tail[1:]):
        b.box((0.07, 0.015, 0.045), loc=p, mat=('Paint2', 'Kite', 'Paint2', 'Kite')[i], rot=(0, 0.6 - i * 0.4, 0),
              bevel=0.006)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    h.sphere(0.185, loc=(0, 0, 0.2), mat='Skin', seg=16, rings=10)
    h.sphere(0.192, loc=(0, -0.03, 0.22), mat='Hair', seg=16, rings=10, cut=0.25)
    h.sphere(0.09, loc=(0.03, 0.08, 0.36), scale=(1.3, 1.0, 0.55), rot=(0.4, 0.2, 0), mat='Hair', seg=10, rings=6)
    h.cyl(0.04, 0.1, loc=(-0.02, -0.02, 0.41), rot=(-0.6, -0.3, 0), r2=0.0, mat='Hair', seg=6)
    # goggles on the forehead
    h.lathe([(0.19, 0.27), (0.198, 0.29), (0.198, 0.31), (0.19, 0.33)], mat='Dark', seg=20)
    for s in (-1, 1):
        h.cyl(0.05, 0.05, loc=(s * 0.06, 0.17, 0.31), rot=(PI / 2 - 0.5, 0, 0), mat='Paint2', seg=14)
        h.cyl(0.036, 0.052, loc=(s * 0.06, 0.172, 0.31), rot=(PI / 2 - 0.5, 0, 0), mat='Glass', seg=14)
    bead_eyes(h, 0.172, 0.19, dx=0.068, r=0.036)
    smile(h, 0.178, 0.115, w=0.04, d=0.022)
    cheeks(h, 0.155, 0.135, dx=0.115)
    h.obj('Head', body, (0, 0, NECK))
    arms(body, 'Paint', 'Skin', 0.185, SH, length=0.2, r=0.043, hand=0.05, cuff='Paint2')
    legs(root, 'Dark', 'Cream', hip=HIP, r=0.05, foot_len=1.45)


# ============================================================ 6. bell postman
@model(he='פַּעֲמוֹנִי - דוור בצורת פעמון', note='bell-shaped body, postman cap, shoulder bag')
def cr_6():
    common()
    M('Paint', '#ff7fb0')
    M('Paint2', '#4a5fc1')
    M('Bell', '#ffcf5a')
    M('BellD', '#e0a23a')
    M('Dark', '#4a3d5c')
    M('Cream', '#fff4e0')
    root = empty('cr_6')
    b = B()
    # bell skirt: flares to a lip at the hips
    b.lathe([(0.0, -0.06), (0.25, -0.06), (0.27, -0.03), (0.24, 0.0), (0.2, 0.08), (0.175, 0.2), (0.165, 0.3),
             (0.0, 0.31)], mat='Bell', seg=20)
    b.lathe([(0.272, -0.045), (0.285, -0.02), (0.255, 0.01), (0.24, 0.0)], mat='BellD', seg=20)
    b.lathe([(0.205, 0.06), (0.212, 0.08), (0.2, 0.15), (0.19, 0.16)], mat='Paint', seg=20)    # uniform band
    b.lathe([(0.17, 0.22), (0.24, 0.22), (0.2, 0.31), (0.12, 0.33)], mat='Paint', seg=20)      # shoulder cape
    b.box((0.06, 0.02, 0.06), loc=(0, 0.215, 0.11), mat='Cream', bevel=0.01)               # post badge
    b.sphere(0.04, loc=(0, 0, -0.07), mat='BellD', seg=10, rings=6)                         # clapper peeks out
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    h.sphere(0.18, loc=(0, 0, 0.17), scale=(1, 0.95, 1.0), mat='Bell', seg=18, rings=10)
    bead_eyes(h, 0.165, 0.17, dx=0.068, r=0.038)
    smile(h, 0.17, 0.095, w=0.035, d=0.018)
    cheeks(h, 0.15, 0.11, dx=0.11)
    # postman cap (flat top, peak) + tiny bell loop on top
    h.lathe([(0.0, 0.27), (0.16, 0.27), (0.17, 0.33), (0.19, 0.37), (0.0, 0.38)], mat='Paint2', seg=18)
    h.lathe([(0.163, 0.275), (0.175, 0.3), (0.172, 0.32), (0.16, 0.32)], mat='Paint', seg=18)
    h.box((0.18, 0.12, 0.02), loc=(0, 0.17, 0.28), rot=(-0.25, 0, 0), mat='Dark', bevel=0.01)
    h.tube([(-0.035, 0, 0.375), (-0.03, 0, 0.42), (0, 0, 0.44), (0.03, 0, 0.42), (0.035, 0, 0.375)], 0.014, 'BellD',
           seg=6)
    h.obj('Head', body, (0, 0, NECK))
    arms(body, 'Paint', 'Cream', 0.2, SH, length=0.2, r=0.042, hand=0.055)
    legs(root, 'Dark', 'Paint2', hip=HIP, r=0.045, dx=0.1)


# ============================================================ 7. teapot-round courier
@model(he='קוּמְקוּמִית - שליחה עגולה עם ראש קומקום', note='teapot head with spout, lid hat and handle; scarf')
def cr_7():
    common()
    M('Paint', '#7ccf6a')
    M('Paint2', '#ff8a7a')
    M('Pot', '#cfe9f7')
    M('PotD', '#7fa9d6')
    M('Cream', '#fff4e0')
    M('Dark', '#4a3d5c')
    root = empty('cr_7')
    b = B()
    b.sphere(0.2, loc=(0, 0, 0.14), scale=(1, 0.92, 0.95), mat='Paint', seg=18, rings=10)   # round vest
    b.lathe([(0.14, 0.27), (0.16, 0.28), (0.15, 0.33), (0.08, 0.34)], mat='Paint2', seg=16)  # scarf
    b.box((0.05, 0.03, 0.14), loc=(0.06, 0.15, 0.22), rot=(0.2, 0, -0.2), mat='Paint2', bevel=0.012)
    for z in (0.06, 0.16):
        b.sphere(0.018, loc=(0, 0.19 - abs(z - 0.12) * 0.2, z), mat='Cream', seg=8, rings=5)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    h.sphere(0.23, loc=(0, 0, 0.17), scale=(1, 0.9, 0.78), mat='Pot', seg=16, rings=9)
    h.lathe([(0.226, 0.13), (0.232, 0.15), (0.226, 0.17)], mat='PotD', seg=20)              # glaze band
    for k in range(5):                                                                    # dots
        a = PI / 2 + (k - 2) * 0.5
        h.sphere(0.02, loc=(0.205 * math.cos(a) * 1.0, 0.185 * math.sin(a), 0.27), scale=(1, 1, 0.6), mat='PotD',
                 seg=8, rings=5)
    h.tube([(0.2, 0.0, 0.12), (0.28, 0.0, 0.16), (0.32, 0.0, 0.23), (0.33, 0.0, 0.27)], 0.04, 'Pot', seg=10)
    h.cyl(0.045, 0.02, loc=(0.33, 0, 0.285), mat='PotD', seg=10)
    h.tube([(-0.2, 0, 0.27), (-0.3, 0, 0.27), (-0.32, 0, 0.16), (-0.27, 0, 0.07), (-0.2, 0, 0.08)], 0.028, 'PotD', seg=8)
    h.lathe([(0.0, 0.32), (0.14, 0.3), (0.12, 0.35), (0.05, 0.37), (0.0, 0.375)], mat='Paint2', seg=16)  # lid
    h.sphere(0.04, loc=(0, 0, 0.395), mat='PotD', seg=10, rings=6)
    bead_eyes(h, 0.2, 0.19, dx=0.08, r=0.04)
    open_smile(h, 0.198, 0.11, w=0.04, h=0.03)
    cheeks(h, 0.18, 0.13, dx=0.135)
    h.obj('Head', body, (0, 0, NECK))
    arms(body, 'Cream', 'Cream', 0.205, SH - 0.02, length=0.19, r=0.045, hand=0.055, cuff='Paint')
    legs(root, 'Dark', 'Paint2', hip=HIP, r=0.05, dx=0.095)


# ============================================================ 8. acorn sprout with leaf umbrella
@model(he='בַּלּוּטִי - נבט בלוט עם מטריית עלה', note='acorn head with sprout, leaf umbrella on the backpack')
def cr_8():
    common()
    M('Paint', '#ff9f43')
    M('Paint2', '#fff4e0')
    M('Nut', '#e8b27a')
    M('Cap', '#8a5a3c')
    M('Leaf', '#8fd37a')
    M('LeafD', '#4fa35a')
    M('Dark', '#4a3d5c')
    root = empty('cr_8')
    b = B()
    torso(b, 0.14, 0.17, 0.14, 0.32)
    b.box((0.2, 0.12, 0.22), loc=(0, -0.2, 0.15), mat='Cap', bevel=0.04, seg=2)            # backpack
    b.box((0.16, 0.03, 0.08), loc=(0, -0.265, 0.1), mat='Paint2', bevel=0.012)
    b.tube([(0.07, -0.26, 0.24), (0.1, -0.3, 0.5), (0.12, -0.33, 0.78)], 0.013, 'Cap', seg=6)   # umbrella stalk
    # leaf canopy: elongated dome tilted back behind the head (keeps the face visible from above)
    cm = T((0.12, -0.33, 0.8)) @ Matrix.Rotation(-0.75, 4, 'X') @ Matrix.Rotation(0.25, 4, 'Y') @ Matrix.Diagonal((0.72, 0.72, 0.72, 1))
    b.sphere(0.36, matrix=cm @ Matrix.Diagonal((0.95, 1.25, 0.32, 1)), mat='Leaf', seg=16, rings=8, cut=0.0)
    b.sphere(0.36, matrix=cm @ T((0, 0, -0.004)) @ Matrix.Diagonal((0.93, 1.23, 0.04, 1)), mat='LeafD', seg=16,
             rings=4)
    b.tube([tuple(cm @ Vector((0, -0.45, 0.0))), tuple(cm @ Vector((0, 0.0, 0.118))),
            tuple(cm @ Vector((0, 0.45, 0.0)))], 0.01, 'LeafD', seg=5)
    b.box((0.05, 0.02, 0.05), loc=(0, 0.16, 0.18), mat='Paint2', bevel=0.01)
    body = b.obj('Body', root, (0, 0, HIP))
    h = B()
    h.lathe([(0.0, 0.0), (0.09, 0.01), (0.17, 0.08), (0.195, 0.17), (0.19, 0.26), (0.0, 0.27)], mat='Nut', seg=18)
    h.lathe([(0.0, 0.42), (0.1, 0.4), (0.19, 0.34), (0.215, 0.27), (0.2, 0.24), (0.0, 0.24)], mat='Cap', seg=18)
    for k in range(10):                                                                   # cap scales
        a = TAU * k / 10
        h.sphere(0.032, loc=(0.19 * math.cos(a), 0.19 * math.sin(a), 0.3), scale=(1, 1, 0.6), mat='Cap', seg=6, rings=3)
    h.cyl(0.02, 0.08, loc=(0, 0, 0.45), mat='LeafD', seg=6)
    for s in (-1, 1):                                                                    # sprout leaves
        h.sphere(0.06, loc=(s * 0.05, 0, 0.5), scale=(1.2, 0.5, 0.35), rot=(0, -s * 0.5, 0), mat='Leaf', seg=10, rings=6)
    bead_eyes(h, 0.18, 0.15, dx=0.07, r=0.038)
    smile(h, 0.18, 0.08, w=0.035, d=0.018)
    cheeks(h, 0.16, 0.1, dx=0.115)
    h.obj('Head', body, (0, 0, NECK + 0.01))
    arms(body, 'Paint', 'Nut', 0.18, SH, length=0.2, r=0.043, hand=0.05)
    legs(root, 'Cap', 'Dark', hip=HIP, r=0.045)


run('crew', 'char')
