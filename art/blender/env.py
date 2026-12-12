"""Environment pieces. Origin = ground centre; islands have a FLAT walkable top at z = 0 (rock hangs below).
Front = +Y. Paint = recolourable (flag cloth, hovercraft body, balloon stripes).

blender -b --python art/blender/env.py -- [env_x ...|all] [noprev]
"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sclib import *   # noqa


def base():
    M('Paint', '#ff8a7a')
    M('Cream', '#fff4e0')
    M('Wood', '#d89a62')
    M('WoodD', '#a86d45')
    M('Dark', '#3f3552')
    M('Metal', '#9aa3b5')
    M('Gold', '#ffc94a')


def island(name, D, seed, top='Grass', nseg=40):
    base()
    M('Grass', '#a8dc8c')
    M('GrassD', '#86c474')
    M('Pave', '#f3e3c8')
    M('Soil', '#c9a07a')
    M('Rock', '#d8c3b4')
    M('RockD', '#b9a2a6')
    M('RockL', '#a99cc4')
    M('Crys', '#b9a6ff')
    M('Crys2', '#9fe3ff')
    M('Root', '#8a6a52')
    rnd = random.Random(seed)
    R = D / 2
    ph = [rnd.uniform(0, TAU) for _ in range(4)]

    def rr(a, k=1.0):
        return R * (1 + k * (0.07 * math.sin(3 * a + ph[0]) + 0.05 * math.sin(5 * a + ph[1]) + 0.03 * math.sin(8 * a + ph[2])))
    b = B()
    rings = []
    # walkable top ring (z = 0) then grass lip, soil, rock bands tapering to a point
    layers = [(1.0, 0.0), (1.0, -0.22), (0.985, -0.3), (0.94, -0.55), (0.86, -0.1 * D), (0.72, -0.2 * D),
              (0.52, -0.32 * D), (0.3, -0.45 * D), (0.1, -0.56 * D)]
    for i, (f, z) in enumerate(layers):
        ring = []
        for k in range(nseg):
            a = TAU * k / nseg
            n = 1.0 if i < 3 else (1.0 + rnd.uniform(-0.06, 0.06))
            zz = z if i < 3 else z * (1 + rnd.uniform(-0.08, 0.08))
            r = rr(a) * f * n
            ring.append((r * math.cos(a), r * math.sin(a), zz))
        rings.append(ring)

    def mf(c, nrm, i, j):
        if j == -1:
            return top if i == 0 else 'RockL'
        if i == 0:
            return 'GrassD'
        if i == 1:
            return 'Soil'
        if i < 4:
            return 'Rock'
        return ('RockD', 'Rock', 'RockL', 'RockL', 'RockL')[min(i - 4, 4)]
    b.loft(rings, mf, smooth=False, caps=(True, True))
    if top == 'Pave':
        # paving: thin tile lines are not geometry (keeps the top flat); add a grass border ring inside the edge
        ring_in = [(rr(TAU * k / nseg) * 0.93 * math.cos(TAU * k / nseg), rr(TAU * k / nseg) * 0.93 * math.sin(TAU * k / nseg), 0.003)
                   for k in range(nseg)]
        ring_out = [(rr(TAU * k / nseg) * 0.995 * math.cos(TAU * k / nseg), rr(TAU * k / nseg) * 0.995 * math.sin(TAU * k / nseg), 0.003)
                    for k in range(nseg)]
        b.raw(ring_in + ring_out, [(nseg + k, nseg + (k + 1) % nseg, (k + 1) % nseg, k) for k in range(nseg)],
              mat='Grass')
    # hanging roots and crystals under the rim
    for k in range(int(D * 0.9)):
        a = rnd.uniform(0, TAU)
        r = rr(a) * rnd.uniform(0.55, 0.85)
        z0 = -0.12 * D * rnd.uniform(0.9, 1.4)
        p0 = (r * math.cos(a), r * math.sin(a), z0)
        if k % 3 == 0:
            ln = rnd.uniform(0.6, 1.4) * D / 10
            b.cyl(0.12 * D / 10, ln, loc=(p0[0], p0[1], z0 - ln / 2 + 0.05), r2=0.0, rot=(PI, 0, rnd.uniform(0, 1)),
                  mat='Crys' if k % 2 else 'Crys2', seg=5, smooth=False)
        else:
            ln = rnd.uniform(1.2, 2.8) * D / 10
            pts = [p0]
            for s in range(1, 4):
                pts.append((p0[0] + rnd.uniform(-0.15, 0.15), p0[1] + rnd.uniform(-0.15, 0.15), z0 - ln * s / 3))
            b.tube(pts, 0.04 * D / 10 + 0.02, 'Root', seg=5)
    b.obj(name)


@model(note='small floating island, ~8 m, grass top')
def env_island_s():
    island('env_island_s', 8.0, 3, 'Grass', 32)


@model(note='medium floating island, ~14 m, grass top')
def env_island_m():
    island('env_island_m', 14.0, 11, 'Grass', 40)


@model(note='large floating island, ~22 m, pastel paving top with a grass border')
def env_island_l():
    island('env_island_l', 22.0, 23, 'Pave', 48)


@model(note='cloud puff cluster ~3.4 m wide (place below / around islands)')
def env_cloud():
    M('Cloud', '#ffffff')
    M('CloudS', '#e6e0f7')
    b = B()
    rnd = random.Random(5)
    for (x, y, z, r) in ((0, 0, 0.6, 0.9), (-0.9, 0.1, 0.4, 0.65), (0.95, -0.05, 0.45, 0.7), (-0.4, 0.5, 0.35, 0.55),
                         (0.45, 0.5, 0.3, 0.55), (0.3, -0.5, 0.35, 0.6), (-1.5, 0.0, 0.25, 0.4), (1.6, 0.1, 0.25, 0.4)):
        b.sphere(r, loc=(x, y, z), mat='Cloud', seg=12, rings=8)
    b.sphere(1.75, loc=(0, 0, 0.22), scale=(1.0, 0.55, 0.14), mat='CloudS', seg=16, rings=6)
    b.obj('env_cloud')


@model(note='pastel round tree ~2.6 m')
def env_tree():
    M('Bark', '#a86d45')
    M('Leaf', '#ffb7c5')
    M('Leaf2', '#ffd2dc')
    b = B()
    b.cyl(0.14, 1.2, loc=(0, 0, 0.6), r2=0.1, mat='Bark', seg=8)
    b.tube([(0, 0, 0.9), (0.3, 0, 1.3)], 0.06, 'Bark', seg=6)
    for (x, y, z, r, m) in ((0, 0, 1.75, 0.75, 'Leaf'), (0.45, 0.1, 1.5, 0.5, 'Leaf2'), (-0.4, -0.1, 1.55, 0.5, 'Leaf'),
                            (0.05, 0.25, 2.2, 0.45, 'Leaf2')):
        b.sphere(r, loc=(x, y, z), mat=m, seg=12, rings=8)
    b.cyl(0.35, 0.06, loc=(0, 0, 0.03), mat='Bark', seg=10, r2=0.2)
    b.obj('env_tree')


@model(note='street lamp ~2.3 m, lantern top')
def env_lamp():
    base()
    M('Glow', '#fff3b0')
    b = B()
    b.cyl(0.2, 0.12, loc=(0, 0, 0.06), mat='Dark', seg=10)
    b.cyl(0.05, 1.9, loc=(0, 0, 1.0), mat='Dark', seg=8)
    b.tube([(0, 0, 1.9), (0, 0.15, 2.05), (0, 0.35, 2.05)], 0.03, 'Dark', seg=6)
    b.lathe([(0.0, 1.62), (0.1, 1.64), (0.14, 1.75), (0.12, 1.92), (0.0, 1.94)], mat='Glow', seg=10,
            matrix=T((0, 0.35, 0.05)))
    b.cyl(0.16, 0.06, loc=(0, 0.35, 2.03), mat='Gold', seg=10, r2=0.06)
    b.cyl(0.11, 0.04, loc=(0, 0.35, 1.67), mat='Gold', seg=10)
    b.obj('env_lamp')


@model(note='flag on a 2.5 m pole; Paint = cloth')
def env_flag():
    base()
    b = B()
    b.cyl(0.04, 2.5, loc=(0, 0, 1.25), mat='Metal', seg=8)
    b.sphere(0.07, loc=(0, 0, 2.52), mat='Gold', seg=8, rings=6)
    b.cyl(0.18, 0.08, loc=(0, 0, 0.04), mat='Dark', seg=10)
    # wavy cloth: grid of verts with a sine wave, double-sided
    nx, nz = 8, 4
    Lc, Hc = 1.0, 0.65
    vs = []
    for i in range(nx + 1):
        for j in range(nz + 1):
            x = Lc * i / nx
            vs.append((x + 0.04, 0.08 * math.sin(x * 5.5) * (x / Lc + 0.2), 2.4 - Hc + Hc * j / nz))
    faces = []
    for i in range(nx):
        for j in range(nz):
            a = i * (nz + 1) + j
            faces.append((a, a + nz + 1, a + nz + 2, a + 1))
    b.raw(vs, faces, mat='Paint', smooth=True)
    b.raw(vs, [tuple(reversed(f)) for f in faces], mat='Paint', smooth=True)
    b.obj('env_flag')


@model(note='bridge segment: 1 m long (along Y) x 2 m wide; deck TOP at z=0 (flush with island tops), rope rails')
def env_bridge():
    base()
    M('Rope', '#c79a6a')
    b = B()
    for i in range(4):
        y = -0.375 + i * 0.25
        b.box((2.0, 0.22, 0.08), loc=(0, y, -0.04), rot=(0, 0, 0.02 * (i % 2 * 2 - 1)), mat='Wood' if i % 2 else 'WoodD',
              bevel=0.015)
    for x in (-0.95, 0.95):
        b.box((0.08, 1.0, 0.06), loc=(x, 0, -0.1), mat='Dark')
        b.cyl(0.04, 0.85, loc=(x, -0.45, 0.42), mat='WoodD', seg=6)
        b.sphere(0.05, loc=(x, -0.45, 0.86), mat='WoodD', seg=6, rings=4)
        b.tube([(x, -0.5, 0.8), (x, 0.0, 0.72), (x, 0.5, 0.8)], 0.025, 'Rope', seg=6)
        b.tube([(x, -0.5, 0.4), (x, 0.0, 0.34), (x, 0.5, 0.4)], 0.02, 'Rope', seg=6)
    b.obj('env_bridge')


@model(note='team hovercraft ~3 m; Paint = body; child nodes Hull, Rotor1, Rotor2 (rotors spin about the glTF Z axis, fore-aft)')
def env_hovercraft():
    base()
    M('Skirt', '#5a4e70')
    M('Glass', '#d8f1ff')
    M('Seat', '#4cc3b5')
    root = empty('env_hovercraft')
    b = B()
    # rounded rectangular skirt + body (loft)
    def rring(hw, hl, z, n=20):
        out = []
        for k in range(n):
            a = TAU * k / n
            cx, cy = math.cos(a), math.sin(a)
            x = hw * math.copysign(abs(cx) ** 0.6, cx)
            y = hl * math.copysign(abs(cy) ** 0.6, cy)
            out.append((x, y, z))
        return out
    b.loft([rring(0.85, 1.35, 0.05), rring(1.0, 1.5, 0.22), rring(1.0, 1.5, 0.35), rring(0.95, 1.45, 0.4)],
           lambda c, n, i, j: 'Skirt' if i < 2 and j >= 0 else ('Skirt' if j == -1 and c.z < 0.2 else 'Paint'),
           caps=(True, False))
    b.loft([rring(0.95, 1.45, 0.4), rring(0.9, 1.4, 0.62), rring(0.78, 1.25, 0.66)],
           lambda c, n, i, j: 'Paint' if j >= 0 else 'Cream', caps=(False, True))
    b.box((1.2, 0.08, 0.35), loc=(0, 0.75, 0.82), rot=(-0.5, 0, 0), mat='Glass', bevel=0.03)        # windshield
    for (x, y) in ((-0.35, 0.15), (0.35, 0.15), (-0.35, -0.45), (0.35, -0.45)):
        b.box((0.45, 0.45, 0.14), loc=(x, y, 0.73), mat='Seat', bevel=0.05, seg=2)
        b.box((0.45, 0.12, 0.35), loc=(x, y - 0.2, 0.88), mat='Seat', bevel=0.05, seg=2)
    b.box((1.9, 0.12, 0.1), loc=(0, 1.38, 0.5), mat='Gold', bevel=0.03)                             # bumper
    for s in (-1, 1):
        b.sphere(0.08, loc=(s * 0.6, 1.42, 0.52), scale=(1, 0.5, 1), mat='Cream', seg=8, rings=5)      # headlights
        # fan ducts at the back
        b.lathe([(0.42, -0.1), (0.46, -0.1), (0.46, 0.1), (0.42, 0.1)], mat='Paint', seg=20,
                matrix=T((s * 0.5, -1.35, 1.05)) @ Matrix.Rotation(PI / 2, 4, 'X'))
        b.box((0.08, 0.08, 0.5), loc=(s * 0.5, -1.3, 0.7), mat='Dark')
    b.box((0.06, 0.4, 0.6), loc=(0, -1.45, 1.05), mat='Cream', bevel=0.02)                         # rudder fin
    b.obj('Hull', root)
    for i, s in enumerate((-1, 1)):
        r = B()
        r.cyl(0.07, 0.12, loc=(0, 0, 0), rot=(PI / 2, 0, 0), mat='Dark', seg=10)
        for k in range(4):
            a = TAU * k / 4 + 0.3
            r.box((0.09, 0.025, 0.36), loc=(0.18 * math.sin(a), 0, 0.18 * math.cos(a)), rot=(0.4, a, 0), mat='Cream',
                  bevel=0.01)
        r.obj('Rotor%d' % (i + 1), root, (s * 0.5, -1.35, 1.05))



@model(note='harbour crane ~4.2 m with jib and hook; Paint = structure')
def env_crane():
    base()
    b = B()
    b.box((1.2, 1.2, 0.3), loc=(0, 0, 0.15), mat='Dark', bevel=0.05)
    b.cyl(0.4, 0.3, loc=(0, 0, 0.45), mat='Metal', seg=12)
    for (x, y) in ((-0.22, -0.22), (0.22, -0.22), (-0.22, 0.22), (0.22, 0.22)):
        b.box((0.08, 0.08, 3.2), loc=(x, y, 2.2), mat='Paint')
    for z in range(6):
        zz = 0.8 + z * 0.55
        for e in (-0.22, 0.22):
            b.box((0.5, 0.05, 0.05), loc=(0, e, zz), mat='Paint')
            b.box((0.05, 0.5, 0.05), loc=(e, 0, zz), mat='Paint')
        b.box((0.04, 0.04, 0.62), loc=(0, 0.22, zz + 0.27), rot=(0, 0.75 * (1 if z % 2 else -1), 0), mat='Paint')
    b.box((0.7, 0.7, 0.5), loc=(0, 0, 3.9), mat='Cream', bevel=0.05)                           # cabin
    b.box((0.72, 0.4, 0.25), loc=(0, 0.16, 3.95), mat='Metal')
    b.box((0.25, 3.2, 0.25), loc=(0, 1.3, 4.3), mat='Paint', bevel=0.03)                       # jib
    b.box((0.6, 0.8, 0.6), loc=(0, -0.6, 4.15), mat='Dark', bevel=0.05)                        # counterweight
    b.cyl(0.015, 1.6, loc=(0, 2.7, 3.45), mat='Dark', seg=5)
    b.tube([(0, 2.7, 2.65), (0, 2.7, 2.45), (0.1, 2.7, 2.38), (0.13, 2.7, 2.5)], 0.035, 'Gold', seg=6)   # hook
    b.obj('env_crane')


@model(note='decor hot-air balloon ~4.5 m tall; Paint = stripes; place it floating (origin at basket bottom)')
def env_balloon():
    base()
    M('Env', '#fff4e0')
    M('Basket', '#c98a55')
    M('Sand', '#e8d4a8')
    b = B()
    seg = 16
    prof = [(0.25, 1.4), (0.6, 1.65), (1.15, 2.2), (1.45, 2.9), (1.5, 3.4), (1.32, 3.95), (0.9, 4.35), (0.3, 4.55)]
    rings = [[(r * math.cos(TAU * (k + 0.5) / seg), r * math.sin(TAU * (k + 0.5) / seg), z) for k in range(seg)]
             for (r, z) in prof]
    b.loft(rings, lambda c, n, i, j: ('Paint' if j % 2 == 0 else 'Env') if j >= 0 else 'Paint', caps=(True, True))
    b.lathe([(1.46, 2.85), (1.53, 2.9), (1.53, 3.05), (1.47, 3.1)], mat='Gold', seg=seg)
    b.lathe([(0.0, 0.0), (0.4, 0.0), (0.45, 0.55), (0.0, 0.55)], mat='Basket', seg=8)
    b.lathe([(0.44, 0.5), (0.5, 0.52), (0.5, 0.6), (0.43, 0.6)], mat='WoodD', seg=8)
    for k in range(4):
        a = TAU * k / 4 + PI / 4
        b.tube([(0.42 * math.cos(a), 0.42 * math.sin(a), 0.58), (0.28 * math.cos(a), 0.28 * math.sin(a), 1.42)], 0.015,
               'WoodD', seg=4)
        b.sphere(0.1, loc=(0.47 * math.cos(a + 0.4), 0.47 * math.sin(a + 0.4), 0.35), scale=(1, 1, 1.3), mat='Sand',
                 seg=8, rings=5)
    b.cyl(0.15, 0.15, loc=(0, 0, 1.0), mat='Metal', seg=10)
    b.obj('env_balloon')


@model(note='rail track segment 1 m (along Y), rail top at 0.1')
def env_rail():
    base()
    b = B()
    for y in (-0.33, 0.0, 0.33):
        b.box((1.3, 0.18, 0.06), loc=(0, y, 0.03), mat='WoodD', bevel=0.012)
    for x in (-0.45, 0.45):
        b.box((0.06, 1.0, 0.05), loc=(x, 0, 0.085), mat='Metal')
        b.box((0.1, 1.0, 0.02), loc=(x, 0, 0.065), mat='Dark')
    b.obj('env_rail')


run('env', 'env')
