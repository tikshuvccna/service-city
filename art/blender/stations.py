"""Stations (work points). Origin = bottom centre, front = +Y. Paint = colour band set by the engine per station.

blender -b --python art/blender/stations.py -- [st_x ...|all] [noprev]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sclib import *   # noqa


def base():
    M('Paint', '#4cc3b5')
    M('Cream', '#fff4e0')
    M('Wood', '#d89a62')
    M('WoodD', '#a86d45')
    M('Dark', '#3f3552')
    M('Metal', '#9aa3b5')
    M('Gold', '#ffc94a')


def slats(b, W, D, z, n, mat='Wood', gap=0.015, t=0.06, along='X'):
    """Plank deck: n planks along `along`, top at z."""
    if along == 'X':
        w = (D - gap * (n - 1)) / n
        for i in range(n):
            b.box((W, w, t), loc=(0, -D / 2 + w / 2 + i * (w + gap), z - t / 2), mat=mat if i % 2 else 'Wood', bevel=0.01)
    else:
        w = (W - gap * (n - 1)) / n
        for i in range(n):
            b.box((w, D, t), loc=(-W / 2 + w / 2 + i * (w + gap), 0, z - t / 2), mat=mat if i % 2 else 'Wood', bevel=0.01)


@model(note='service desk 1.0 x 1.0 x 0.9; label on front panel')
def st_counter():
    base()
    b = B()
    b.box((0.94, 0.9, 0.08), loc=(0, 0, 0.04), mat='Dark', bevel=0.02)
    b.box((0.9, 0.86, 0.72), loc=(0, 0, 0.44), mat='Cream', bevel=0.03, seg=2)
    b.box((0.92, 0.88, 0.1), loc=(0, 0, 0.72), mat='Paint', bevel=0.02)
    b.box((1.0, 1.0, 0.08), loc=(0, 0, 0.86), mat='Wood', bevel=0.025, seg=2)
    b.box((0.6, 0.02, 0.36), loc=(0, 0.435, 0.38), mat='Cream', bevel=0.01)
    b.box((0.64, 0.015, 0.4), loc=(0, 0.43, 0.38), mat='WoodD', bevel=0.01)
    b.cyl(0.06, 0.03, loc=(0.3, 0.25, 0.915), mat='Gold', seg=12)                          # service bell
    b.sphere(0.06, loc=(0.3, 0.25, 0.93), mat='Gold', seg=10, rings=5, cut=0.0)
    b.obj('st_counter')


@model(note='pier end 2.0 x 1.6, deck top 0.3, bollards, sign post (sign board front is blank)')
def st_dock():
    base()
    W, D, H = 2.0, 1.6, 0.3
    b = B()
    slats(b, W, D, H, 7, mat='WoodD', along='X')
    for x in (-0.85, 0.85):
        for y in (-0.65, 0.65):
            b.cyl(0.08, H - 0.06, loc=(x, y, (H - 0.06) / 2), mat='WoodD', seg=8)
    b.box((W + 0.04, 0.08, 0.1), loc=(0, D / 2 - 0.02, H - 0.05), mat='Paint', bevel=0.02)
    for x in (-0.75, 0.75):
        b.lathe([(0.0, H), (0.11, H), (0.09, H + 0.18), (0.13, H + 0.22), (0.13, H + 0.27), (0.0, H + 0.28)],
                 mat='Dark', seg=12, matrix=T((x, 0.55, 0)))
        b.cyl(0.135, 0.04, loc=(x, 0.55, H + 0.27), mat='Paint', seg=12)
    b.tube([(-0.75, 0.55, H + 0.15), (-0.4, 0.72, H + 0.05), (0.0, 0.76, H + 0.02), (0.4, 0.72, H + 0.05),
             (0.75, 0.55, H + 0.15)], 0.025, 'WoodD', seg=6)                                # rope
    b.cyl(0.04, 1.4, loc=(-0.85, -0.6, H + 0.7), mat='WoodD', seg=8)                        # sign post
    b.box((0.8, 0.06, 0.45), loc=(-0.5, -0.6, H + 1.2), mat='Paint', bevel=0.03, seg=2)
    b.box((0.68, 0.01, 0.33), loc=(-0.5, -0.565, H + 1.2), mat='Cream', bevel=0.01)
    b.obj('st_dock')


@model(note='belt segment: 1.0 long (along Y) x 0.9 wide, belt top at 0.5')
def st_conveyor():
    base()
    b = B()
    L, W, H = 1.0, 0.9, 0.5
    for y in (-0.4, 0.4):
        for x in (-0.38, 0.38):
            b.box((0.07, 0.07, H - 0.1), loc=(x, y, (H - 0.1) / 2), mat='Metal', bevel=0.012)
    b.box((W - 0.06, L, 0.08), loc=(0, 0, H - 0.08), mat='Metal', bevel=0.015)
    b.box((W - 0.16, L, 0.03), loc=(0, 0, H - 0.015), mat='Dark')                            # belt surface
    for k in range(6):                                                                     # belt ribs
        b.box((W - 0.16, 0.025, 0.012), loc=(0, -L / 2 + 0.08 + k * 0.168, H + 0.004), mat='Metal')
    for s in (-1, 1):
        b.box((0.06, L, 0.1), loc=(s * (W / 2 - 0.03), 0, H), mat='Paint', bevel=0.02)       # side rails
        for y in (-0.48, 0.48):
            b.cyl(0.045, 0.05, loc=(s * (W / 2 - 0.03), y * 0.85, H - 0.06), rot=(0, PI / 2, 0), mat='Gold', seg=10)
    b.obj('st_conveyor')


@model(note='bookshelf 2.0 x 0.6 x 1.8; Paint crest band')
def st_shelf():
    base()
    cols = ['#ff8a7a', '#4cc3b5', '#ffc94a', '#b9a6ff', '#7fa9d6', '#9fd37a']
    for i, c in enumerate(cols):
        M('Bk%d' % i, c)
    b = B()
    W, D, H = 2.0, 0.6, 1.8
    for s in (-1, 1):
        b.box((0.08, D, H), loc=(s * (W / 2 - 0.04), 0, H / 2), mat='Wood', bevel=0.02)
    b.box((W, 0.04, H), loc=(0, -D / 2 + 0.02, H / 2), mat='WoodD')
    for k in range(5):
        z = 0.06 + k * 0.42
        b.box((W - 0.06, D, 0.05), loc=(0, 0, z), mat='Wood', bevel=0.012)
    b.box((W + 0.06, D + 0.04, 0.1), loc=(0, 0, H + 0.02), mat='Paint', bevel=0.03)
    import random
    rnd = random.Random(7)
    for k in range(4):
        z = 0.085 + k * 0.42
        x = -W / 2 + 0.1
        while x < W / 2 - 0.2:
            w = rnd.uniform(0.06, 0.11)
            hgt = rnd.uniform(0.24, 0.34)
            if rnd.random() < 0.12:
                x += 0.12
                continue
            tilt = 0.18 if rnd.random() < 0.08 else 0.0
            b.box((w, D * 0.75, hgt), loc=(x + w / 2, 0.02, z + hgt / 2), rot=(0, tilt, 0),
                  mat='Bk%d' % rnd.randrange(len(cols)))
            x += w + 0.008
    b.obj('st_shelf')


@model(note='library desk 1.6 x 0.9 with lamp and books; front panel blank for label')
def st_desk():
    base()
    M('Lamp', '#7cc97a')
    M('Glow', '#fff3b0')
    b = B()
    W, D, H = 1.6, 0.9, 0.8
    b.box((W, D, 0.07), loc=(0, 0, H - 0.035), mat='Wood', bevel=0.025, seg=2)
    b.box((W - 0.1, D - 0.15, H - 0.07), loc=(0, -0.05, (H - 0.07) / 2), mat='WoodD', bevel=0.02)
    b.box((W - 0.2, 0.02, 0.4), loc=(0, D / 2 - 0.12, 0.38), mat='Paint', bevel=0.012)
    b.box((W - 0.4, 0.015, 0.26), loc=(0, D / 2 - 0.105, 0.38), mat='Cream', bevel=0.008)
    # lamp
    b.cyl(0.1, 0.03, loc=(-0.55, -0.15, H + 0.015), mat='Gold', seg=12)
    b.cyl(0.015, 0.3, loc=(-0.55, -0.15, H + 0.17), mat='Gold', seg=6)
    b.cyl(0.16, 0.08, loc=(-0.55, -0.1, H + 0.34), rot=(0.25, 0, 0), r2=0.08, mat='Lamp', seg=14)
    b.cyl(0.13, 0.01, loc=(-0.55, -0.095, H + 0.3), rot=(0.25, 0, 0), mat='Glow', seg=14)
    # books + open book
    for i, (c, w) in enumerate((('#ff8a7a', 0.07), ('#4cc3b5', 0.06), ('#b9a6ff', 0.08))):
        M('Bk%d' % i, c)
        b.box((0.3, 0.22, w), loc=(0.5, -0.15, H + 0.035 + sum(x for _, x in ((0, 0.07), (0, 0.06), (0, 0.08))[:i]) + w / 2),
              rot=(0, 0, 0.15 * (i - 1)), mat='Bk%d' % i, bevel=0.01)
    for s in (-1, 1):
        b.box((0.2, 0.26, 0.02), loc=(s * 0.1, 0.15, H + 0.02), rot=(0, s * 0.08, 0), mat='Cream', bevel=0.006)
    b.obj('st_desk')


@model(note='speaker cabinet 1.0 x 1.0 x 1.6; Paint cone rims')
def st_speaker():
    base()
    M('Cone', '#5a4e70')
    b = B()
    W, D, H = 1.0, 1.0, 1.6
    b.box((W, D, H), loc=(0, 0, H / 2), mat='Dark', bevel=0.05, seg=2)
    for (z, r) in ((0.5, 0.34), (1.18, 0.22)):
        b.cyl(r + 0.04, 0.04, loc=(0, D / 2, z), rot=(PI / 2, 0, 0), mat='Paint', seg=20)
        b.lathe([(r, 0.0), (r * 0.8, -0.06), (r * 0.3, -0.12), (0.0, -0.1)], mat='Cone', seg=20,
                matrix=T((0, D / 2 + 0.02, z)) @ Matrix.Rotation(-PI / 2, 4, 'X'))
        b.sphere(r * 0.25, loc=(0, D / 2 - 0.08, z), mat='Metal', seg=10, rings=6)
    b.box((0.5, 0.02, 0.08), loc=(0, D / 2 + 0.005, 1.48), mat='Paint', bevel=0.01)
    for x in (-0.38, 0.38):
        b.box((0.1, 0.1, 0.04), loc=(x, 0.38, 0.02), mat='Metal')
    b.obj('st_speaker')


@model(note='screen 1.6 wide on a stand, screen face (front) flat and blank, top of screen 2.0')
def st_screen():
    base()
    M('Pane', '#d8f1ff')
    b = B()
    b.box((1.7, 0.12, 1.05), loc=(0, 0, 1.45), mat='Dark', bevel=0.04, seg=2)
    b.box((1.55, 0.02, 0.9), loc=(0, 0.06, 1.45), mat='Pane')
    b.box((1.7, 0.125, 0.08), loc=(0, 0, 0.95), mat='Paint', bevel=0.02)
    b.box((0.16, 0.1, 0.95), loc=(0, -0.04, 0.5), mat='Metal', bevel=0.02)
    b.box((0.9, 0.6, 0.08), loc=(0, 0, 0.04), mat='Paint', bevel=0.03, seg=2)
    b.obj('st_screen')


@model(note='1.0 cube station with a big padlock shackle arch on top; keyhole front')
def st_lock():
    base()
    b = B()
    b.box((1.0, 1.0, 0.9), loc=(0, 0, 0.45), mat='Gold', bevel=0.08, seg=2)
    b.box((1.02, 1.02, 0.14), loc=(0, 0, 0.2), mat='Paint', bevel=0.03)
    b.tube([(-0.3, 0, 0.88)] + [(-0.3 * math.cos(PI * i / 10), 0, 1.1 + 0.3 * math.sin(PI * i / 10)) for i in range(1, 10)]
           + [(0.3, 0, 0.88)], 0.07, 'Metal', seg=10)
    b.cyl(0.08, 0.03, loc=(0, 0.505, 0.55), rot=(PI / 2, 0, 0), mat='Dark', seg=14)
    b.box((0.05, 0.03, 0.15), loc=(0, 0.505, 0.45), mat='Dark')
    b.obj('st_lock')


@model(note='freight elevator: 2.2 x 2.2 open platform (top 0.2) in a 2.6 m frame, hazard edge stripes')
def st_elevator():
    base()
    b = B()
    S = 2.2
    b.box((S, S, 0.2), loc=(0, 0, 0.1), mat='Metal', bevel=0.03)
    for k in range(8):                                                                    # hazard stripes front edge
        b.box((S / 8 - 0.02, 0.12, 0.015), loc=(-S / 2 + S / 16 + k * S / 8, S / 2 - 0.07, 0.205),
              mat='Paint' if k % 2 == 0 else 'Dark')
    for i in range(4):
        b.box((S - 0.3, 0.03, 0.01), loc=(0, -0.7 + i * 0.4, 0.205), mat='Dark')
    for x in (-S / 2 - 0.05, S / 2 + 0.05):
        for y in (-S / 2 - 0.05, S / 2 + 0.05):
            b.box((0.14, 0.14, 2.7), loc=(x, y, 1.35), mat='Paint', bevel=0.02)
    for y in (-S / 2 - 0.05, S / 2 + 0.05):
        b.box((S + 0.25, 0.14, 0.14), loc=(0, y, 2.65), mat='Paint', bevel=0.02)
    for x in (-S / 2 - 0.05, S / 2 + 0.05):
        b.box((0.14, S + 0.25, 0.14), loc=(x, 0, 2.65), mat='Paint', bevel=0.02)
        b.box((0.06, S, 0.06), loc=(x, 0, 1.1), mat='Metal')                              # side rails
    b.cyl(0.25, 0.12, loc=(0, 0, 2.72), rot=(0, PI / 2, 0), mat='Dark', seg=16)             # pulley
    for x in (-0.06, 0.06):
        b.cyl(0.015, 2.5, loc=(x, 0, 1.45), mat='Dark', seg=5)
    b.box((0.5, 0.06, 0.06), loc=(0, 0, 0.23), mat='Dark')
    b.obj('st_elevator')


@model(note='pneumatic tube inlet: 0.8 wide, 2.0 tall, mouth faces front at ~1.0 m')
def st_pipe():
    base()
    M('Glass', '#cfeefc')
    b = B()
    b.cyl(0.4, 0.12, loc=(0, 0, 0.06), mat='Dark', seg=18)
    b.cyl(0.26, 0.5, loc=(0, 0, 0.37), mat='Metal', seg=18)
    b.cyl(0.22, 1.4, loc=(0, 0, 1.3), mat='Glass', seg=18)
    for z in (0.65, 1.35, 1.95):
        b.cyl(0.26, 0.08, loc=(0, 0, z), mat='Paint', seg=18)
    b.lathe([(0.12, 0.0), (0.2, 0.0), (0.3, 0.18), (0.27, 0.2), (0.17, 0.05), (0.12, 0.05)], mat='Paint', seg=18,
            matrix=T((0, 0.22, 1.0)) @ Matrix.Rotation(-PI / 2, 4, 'X'))                  # funnel mouth
    b.cyl(0.13, 0.25, loc=(0, 0.12, 1.0), rot=(PI / 2, 0, 0), mat='Metal', seg=14)
    b.cyl(0.22, 0.06, loc=(0, 0, 2.0), mat='Dark', seg=18)
    b.obj('st_pipe')


@model(note='street mailbox 1.0 wide, rounded top, slot front, flag; no brand marks')
def st_mailbox():
    base()
    b = B()
    W = 0.9
    b.box((W, 0.6, 0.7), loc=(0, 0, 0.55), mat='Paint', bevel=0.03, seg=2)
    b.cyl(W / 2, 0.6, loc=(0, 0, 0.9), rot=(PI / 2, 0, 0), mat='Paint', seg=20, scale=(1, 0.6, 1))
    b.box((0.5, 0.03, 0.06), loc=(0, 0.31, 0.8), mat='Dark', bevel=0.012)
    b.box((0.56, 0.02, 0.11), loc=(0, 0.3, 0.8), mat='Metal', bevel=0.012)
    b.box((0.4, 0.02, 0.25), loc=(0, 0.305, 0.45), mat='Cream', bevel=0.01)
    b.box((0.96, 0.66, 0.08), loc=(0, 0, 0.21), mat='Dark', bevel=0.02)
    for x in (-0.3, 0.3):
        b.box((0.1, 0.4, 0.2), loc=(x, 0, 0.1), mat='Dark', bevel=0.02)
    b.cyl(0.02, 0.3, loc=(0.48, 0.1, 0.9), mat='Metal', seg=6)                               # flag
    b.box((0.02, 0.18, 0.1), loc=(0.48, 0.18, 1.0), mat='Gold', bevel=0.008)
    b.obj('st_mailbox')


@model(note='cable-car gondola 2.0 wide, cabin floor at 0.15, hanger grip at ~2.6 m (attach the cable there)')
def st_cablecar():
    base()
    M('Glass', '#d8f1ff')
    b = B()
    W, D, H = 2.0, 1.4, 1.5
    b.box((W, D, 0.15), loc=(0, 0, 0.075), mat='Dark', bevel=0.04)
    b.box((W, D, 0.5), loc=(0, 0, 0.4), mat='Paint', bevel=0.06, seg=2)
    for s in (-1, 1):
        b.box((0.12, D, 1.0), loc=(s * (W / 2 - 0.06), 0, 1.1), mat='Paint', bevel=0.03)
    for y in (-1, 1):
        for x in (-0.33, 0.33):
            b.box((0.08, 0.1, 1.0), loc=(x * 3 * 0.9, y * (D / 2 - 0.05), 1.1), mat='Paint', bevel=0.02)
        b.box((W - 0.24, 0.04, 0.85), loc=(0, y * (D / 2 - 0.06), 1.12), mat='Glass')
    b.box((W + 0.1, D + 0.1, 0.16), loc=(0, 0, 1.66), mat='Cream', bevel=0.05, seg=2)
    b.sphere(0.5, loc=(0, 0, 1.72), scale=(1.9, 1.3, 0.35), mat='Paint', seg=16, rings=6, cut=0.0)
    b.box((0.3, 0.3, 0.12), loc=(0, 0, 1.92), mat='Metal', bevel=0.02)
    b.tube([(0, 0, 1.95), (0, 0, 2.3), (0.15, 0, 2.5), (0.15, 0, 2.6)], 0.05, 'Metal', seg=8)
    b.box((0.5, 0.16, 0.12), loc=(0.15, 0, 2.62), mat='Dark', bevel=0.03)
    for x in (-0.05, 0.35):
        b.cyl(0.07, 0.14, loc=(x, 0, 2.72), rot=(PI / 2, 0, 0), mat='Metal', seg=12)
    b.obj('st_cablecar')


@model(note='DHCP machine 3.0 x 1.2 x 2.0, five sockets along the front at ~1.0 m (x = -1.0,-0.5,0,0.5,1.0), lamp on top')
def st_machine():
    base()
    M('Body', '#e8e0f7')
    M('Lamp', '#ffe27a')
    M('Pane', '#d8f1ff')
    b = B()
    W, D, H = 3.0, 1.2, 1.85
    b.box((W, D, 0.15), loc=(0, 0, 0.075), mat='Dark', bevel=0.04)
    b.box((W - 0.1, D - 0.1, H - 0.15), loc=(0, 0, 0.15 + (H - 0.15) / 2), mat='Body', bevel=0.08, seg=2)
    b.box((W - 0.06, D - 0.06, 0.12), loc=(0, 0, 0.55), mat='Paint', bevel=0.03)
    b.box((W - 0.06, D - 0.06, 0.1), loc=(0, 0, H - 0.08), mat='Paint', bevel=0.03)
    # sockets: recessed frames with a dark slot, along the front at z ~1.0
    for i in range(5):
        x = -1.0 + i * 0.5
        b.box((0.4, 0.06, 0.34), loc=(x, D / 2 - 0.03, 1.0), mat='Metal', bevel=0.03, seg=2)
        b.box((0.3, 0.07, 0.22), loc=(x, D / 2 - 0.02, 1.0), mat='Dark', bevel=0.02)
        b.sphere(0.03, loc=(x, D / 2 - 0.02, 1.24), mat='Lamp', seg=8, rings=5)
    b.box((1.2, 0.04, 0.25), loc=(0, D / 2 - 0.04, 1.45), mat='Pane', bevel=0.02)          # status window
    for s in (-1, 1):                                                                     # side pipes + gauges
        b.tube([(s * 1.4, 0.2, 0.3), (s * 1.6, 0.2, 0.5), (s * 1.6, 0.2, 1.4), (s * 1.4, 0.0, 1.7)], 0.07, 'Metal', seg=10)
        b.cyl(0.14, 0.05, loc=(s * 1.2, D / 2 - 0.03, 0.32), rot=(PI / 2, 0, 0), mat='Cream', seg=14)
        b.box((0.02, 0.06, 0.1), loc=(s * 1.2, D / 2 + 0.0, 0.35), rot=(0, 0.5 * s, 0), mat='Dark')
    # big lamp on top
    b.cyl(0.25, 0.12, loc=(0, 0, H + 0.06), mat='Dark', seg=16)
    b.sphere(0.24, loc=(0, 0, H + 0.12), mat='Lamp', seg=16, rings=8, cut=0.0)
    b.cyl(0.255, 0.04, loc=(0, 0, H + 0.24), mat='Metal', seg=16)
    b.obj('st_machine')


@model(note='lever box 0.8 wide; lever handle leaning back (engine may rotate it visually by swapping)')
def st_lever():
    base()
    b = B()
    b.box((0.8, 0.6, 0.6), loc=(0, 0, 0.3), mat='Cream', bevel=0.05, seg=2)
    b.box((0.82, 0.62, 0.1), loc=(0, 0, 0.5), mat='Paint', bevel=0.02)
    b.box((0.5, 0.1, 0.04), loc=(0, 0, 0.6), mat='Dark', bevel=0.01)
    b.cyl(0.05, 0.12, loc=(0, 0, 0.62), rot=(0, PI / 2, 0), mat='Metal', seg=10)
    b.cyl(0.03, 0.55, loc=(0, -0.12, 0.85), rot=(-0.45, 0, 0), mat='Metal', seg=8)
    b.sphere(0.09, loc=(0, -0.24, 1.1), mat='Paint', seg=12, rings=8)
    b.box((0.3, 0.02, 0.18), loc=(0, 0.305, 0.25), mat='Cream', bevel=0.01)
    b.obj('st_lever')


@model(note='round floor button pad 1.4 diameter, 0.1 tall; Paint ring')
def st_pad():
    base()
    b = B()
    b.cyl(0.7, 0.05, loc=(0, 0, 0.025), mat='Dark', seg=28)
    b.cyl(0.62, 0.05, loc=(0, 0, 0.06), mat='Paint', seg=28)
    b.cyl(0.45, 0.06, loc=(0, 0, 0.07), mat='Cream', seg=28)
    b.cyl(0.42, 0.02, loc=(0, 0, 0.1), mat='Cream', seg=28, r2=0.38)
    b.obj('st_pad')


@model(note='round bin 0.8 with lid')
def st_bin():
    base()
    b = B()
    b.lathe([(0.0, 0.0), (0.32, 0.0), (0.38, 0.75), (0.0, 0.75)], mat='Cream', seg=20)
    b.lathe([(0.35, 0.3), (0.36, 0.3), (0.375, 0.55), (0.365, 0.55)], mat='Paint', seg=20)
    b.lathe([(0.0, 0.75), (0.4, 0.75), (0.4, 0.8), (0.3, 0.86), (0.0, 0.88)], mat='Paint', seg=20)
    b.box((0.2, 0.06, 0.06), loc=(0, 0, 0.9), mat='Dark', bevel=0.02)
    b.obj('st_bin')


@model(note='hover cargo ship, 4.0 long along X, loading side faces +Y, hover pads under the hull (bottom z=0)')
def st_ship():
    base()
    M('Hull', '#fff4e0')
    M('Glass', '#d8f1ff')
    M('Fan', '#5a4e70')
    b = B()
    L, W = 4.0, 1.8
    # hull: loft of rounded rings along X
    rings = []
    n = 14
    for i in range(n):
        t = i / (n - 1)
        x = -L / 2 + L * t
        nose = 1.0 - max(0.0, (t - 0.72) / 0.28) ** 2 * 0.75
        tail = 1.0 - max(0.0, (0.1 - t) / 0.1) ** 2 * 0.25
        hw = W / 2 * nose * tail
        ring = []
        for k in range(12):
            a = TAU * k / 12
            y = hw * math.cos(a)
            z = 0.55 + 0.32 * math.sin(a) * (1.0 if math.sin(a) < 0 else 0.6)
            ring.append((x, y, z))
        rings.append(ring)
    b.loft(rings, lambda c, nrm, i, j: 'Paint' if (abs(c.z - 0.5) < 0.1) else 'Hull')
    b.box((L * 0.7, W * 0.8, 0.06), loc=(-0.2, 0, 0.75), mat='Wood', bevel=0.02)            # deck
    b.box((0.8, 1.0, 0.6), loc=(-1.3, 0, 1.08), mat='Hull', bevel=0.08, seg=2)              # cabin
    b.box((0.82, 0.9, 0.22), loc=(-1.3, 0, 1.18), mat='Glass', bevel=0.02)
    b.box((0.95, 1.1, 0.08), loc=(-1.3, 0, 1.42), mat='Paint', bevel=0.03)
    for (x, y, c) in ((-0.3, 0.3, 'Wood'), (0.25, -0.3, 'WoodD'), (0.3, 0.32, 'Wood'), (-0.2, -0.3, 'Paint')):
        b.box((0.45, 0.45, 0.4), loc=(x, y, 0.98), mat=c, bevel=0.03)
    for x in (-1.3, 1.1):                                                                  # hover fans
        for y in (-0.55, 0.55):
            b.cyl(0.3, 0.12, loc=(x, y, 0.06), mat='Metal', seg=14)
            b.cyl(0.24, 0.13, loc=(x, y, 0.065), mat='Fan', seg=14)
            b.cyl(0.08, 0.3, loc=(x, y, 0.25), mat='Metal', seg=8)
    b.cyl(0.04, 0.6, loc=(0.9, 0, 1.05), mat='Metal', seg=6)                                 # mast + flag
    b.box((0.03, 0.35, 0.22), loc=(0.9, 0.18, 1.25), mat='Paint')
    b.obj('st_ship')


@model(note='concert stage 6 x 3, deck top 0.6, truss arch with lights and speakers')
def st_stage():
    base()
    M('Lamp', '#ffe27a')
    M('Floor', '#5a4e70')
    b = B()
    W, D, H = 6.0, 3.0, 0.6
    b.box((W, D, H - 0.06), loc=(0, 0, (H - 0.06) / 2), mat='Dark', bevel=0.04)
    b.box((W + 0.05, D + 0.05, 0.08), loc=(0, 0, H - 0.04), mat='Floor', bevel=0.03)
    b.box((W - 0.2, 0.04, H - 0.15), loc=(0, D / 2 + 0.005, 0.3), mat='Paint')
    for k in range(10):                                                                   # front skirt scallops
        b.sphere(0.2, loc=(-W / 2 + 0.3 + k * 0.6, D / 2 + 0.02, H - 0.1), scale=(1.4, 0.2, 0.6), mat='Gold', seg=10,
                 rings=5, cut=-0.1)
    for s in (-1, 1):                                                                     # stairs
        for i in range(3):
            b.box((0.8, 0.25, 0.2 * (i + 1)), loc=(s * 2.4, D / 2 + 0.6 - i * 0.25, 0.1 * (i + 1)), mat='Floor', bevel=0.02)
    # truss arch
    for x in (-W / 2 + 0.2, W / 2 - 0.2):
        b.box((0.2, 0.2, 2.8), loc=(x, -D / 2 + 0.3, H + 1.4), mat='Metal', bevel=0.02)
    b.box((W - 0.2, 0.2, 0.2), loc=(0, -D / 2 + 0.3, H + 2.8), mat='Metal', bevel=0.02)
    b.box((W - 0.6, 0.06, 2.5), loc=(0, -D / 2 + 0.2, H + 1.4), mat='Paint')                 # backdrop
    for k in range(7):
        x = -2.4 + k * 0.8
        b.cyl(0.13, 0.25, loc=(x, -D / 2 + 0.5, H + 2.62), rot=(0.7, 0, 0), mat='Dark', seg=10)
        b.cyl(0.1, 0.26, loc=(x, -D / 2 + 0.52, H + 2.61), rot=(0.7, 0, 0), mat='Lamp', seg=10)
    for s in (-1, 1):
        b.box((0.7, 0.6, 1.3), loc=(s * 2.55, -0.6, H + 0.65), mat='Dark', bevel=0.05)
        for z in (0.4, 0.95):
            b.cyl(0.2, 0.04, loc=(s * 2.55, -0.3, H + z), rot=(PI / 2, 0, 0), mat='Paint', seg=14)
    b.obj('st_stage')


@model(note='client house 1.6 wide; big front window + door; Paint = roof')
def st_house():
    base()
    M('Wall', '#ffe2cf')
    M('Glass', '#d8f1ff')
    b = B()
    W, D, H = 1.6, 1.4, 1.3
    b.box((W + 0.1, D + 0.1, 0.12), loc=(0, 0, 0.06), mat='Dark', bevel=0.03)
    b.box((W, D, H), loc=(0, 0, 0.12 + H / 2), mat='Wall', bevel=0.04)
    roof = [(-W / 2 - 0.18, 0.0), (W / 2 + 0.18, 0.0), (0.0, 0.75)]
    b.prism(roof, D + 0.25, mat='Paint', matrix=T((0, 0, 0.12 + H - 0.04)) @ Matrix.Rotation(PI / 2, 4, 'X'), bevel=0.03)
    b.box((0.2, 0.2, 0.5), loc=(0.45, -0.2, 0.12 + H + 0.45), mat='WoodD', bevel=0.02)       # chimney
    b.box((0.45, 0.06, 0.78), loc=(-0.45, D / 2, 0.12 + 0.39), mat='WoodD', bevel=0.02)       # door
    b.sphere(0.035, loc=(-0.3, D / 2 + 0.04, 0.5), mat='Gold', seg=8, rings=5)
    b.box((0.7, 0.06, 0.6), loc=(0.3, D / 2, 0.85), mat='Cream', bevel=0.02)                  # big window
    b.box((0.6, 0.065, 0.5), loc=(0.3, D / 2 + 0.002, 0.85), mat='Glass')
    b.box((0.02, 0.07, 0.5), loc=(0.3, D / 2 + 0.004, 0.85), mat='Cream')
    b.box((0.8, 0.14, 0.06), loc=(0.3, D / 2 + 0.05, 0.53), mat='Paint', bevel=0.02)
    b.obj('st_house')


@model(note='exit arch 2.4 wide, 2.6 tall; Paint band')
def st_gate():
    base()
    b = B()
    for s in (-1, 1):
        b.box((0.35, 0.4, 2.0), loc=(s * 1.2, 0, 1.0), mat='Cream', bevel=0.05, seg=2)
        b.box((0.42, 0.47, 0.15), loc=(s * 1.2, 0, 0.075), mat='Dark', bevel=0.03)
        b.box((0.4, 0.45, 0.12), loc=(s * 1.2, 0, 1.6), mat='Paint', bevel=0.03)
    arc = [(1.2 * math.cos(PI * i / 14), 0, 2.0 + 0.55 * math.sin(PI * i / 14)) for i in range(15)]
    b.tube(arc, 0.17, 'Paint', seg=10)
    b.box((1.0, 0.1, 0.32), loc=(0, 0.12, 2.45), mat='Cream', bevel=0.04)
    b.cyl(0.03, 0.5, loc=(0, 0, 2.75), mat='Metal', seg=6)
    b.prism([(0, 0), (0.35, -0.1), (0, -0.2)], 0.02, mat='Gold', matrix=T((0, 0, 3.0)) @ Matrix.Rotation(PI / 2, 4, 'X'))
    b.obj('st_gate')


@model(note='assembly table 2.4 x 1.0, top at 0.8, 4 slot marks along X at x = -0.9,-0.3,0.3,0.9')
def st_table():
    base()
    b = B()
    W, D, H = 2.4, 1.0, 0.8
    b.box((W, D, 0.08), loc=(0, 0, H - 0.04), mat='Wood', bevel=0.025, seg=2)
    b.box((W - 0.1, D - 0.1, 0.1), loc=(0, 0, H - 0.13), mat='Paint', bevel=0.02)
    for x in (-1.1, 1.1):
        for y in (-0.4, 0.4):
            b.box((0.1, 0.1, H - 0.1), loc=(x, y, (H - 0.1) / 2), mat='WoodD', bevel=0.02)
    for i in range(4):                                                                     # slot marks (frames)
        x = -0.9 + i * 0.6
        for (sx, sy, dx, dy) in ((0.46, 0.03, 0, 0.23), (0.46, 0.03, 0, -0.23), (0.03, 0.46, 0.23, 0), (0.03, 0.46, -0.23, 0)):
            b.box((sx, sy, 0.012), loc=(x + dx, dy, H + 0.004), mat='Paint')
        b.cyl(0.05, 0.012, loc=(x, 0, H + 0.004), mat='Cream', seg=12)
    b.obj('st_table')


@model(note='notice board 2.0 wide on legs; front face flat cream for a label texture (1.8 x 1.0, centre z 1.3)')
def st_board():
    base()
    b = B()
    b.box((2.0, 0.1, 1.2), loc=(0, 0, 1.3), mat='Paint', bevel=0.04, seg=2)
    b.box((1.8, 0.02, 1.0), loc=(0, 0.05, 1.3), mat='Cream')
    for s in (-1, 1):
        b.box((0.1, 0.12, 1.9), loc=(s * 0.85, -0.02, 0.95), mat='WoodD', bevel=0.02)
        b.box((0.16, 0.5, 0.06), loc=(s * 0.85, 0, 0.03), mat='WoodD', bevel=0.02)
    b.prism([(-1.1, 0.0), (1.1, 0.0), (0.9, 0.18), (-0.9, 0.18)], 0.2, mat='Paint',
            matrix=T((0, 0, 1.9)) @ Matrix.Rotation(PI / 2, 4, 'X'), bevel=0.02)
    b.obj('st_board')


@model(note='DNS tower: 1.6 base, 3.5 tall, beacon globe on top, lectern desk at its foot (front)')
def st_tower():
    base()
    M('Wall', '#e8e0f7')
    M('Glass', '#d8f1ff')
    M('Lamp', '#ffe27a')
    b = B()
    b.cyl(0.8, 0.2, loc=(0, -0.1, 0.1), mat='Dark', seg=8)
    b.lathe([(0.7, 0.2), (0.62, 1.2), (0.55, 2.4), (0.5, 2.9), (0.0, 2.9)], mat='Wall', seg=8,
            matrix=T((0, -0.1, 0)))
    for z in (1.2, 2.4):
        b.cyl(0.66 - (z - 1.2) * 0.06, 0.12, loc=(0, -0.1, z), mat='Paint', seg=8)
    for z in (0.75, 1.75):
        for a in (PI / 2, PI / 2 + 0.8, PI / 2 - 0.8):
            r = 0.66 - z * 0.05
            b.box((0.16, 0.06, 0.32), loc=(r * math.cos(a), -0.1 + r * math.sin(a), z), rot=(0, 0, a - PI / 2),
                  mat='Glass', bevel=0.02)
    b.cyl(0.58, 0.1, loc=(0, -0.1, 2.95), mat='Paint', seg=8)
    b.sphere(0.32, loc=(0, -0.1, 3.18), mat='Lamp', seg=14, rings=8)
    for a in (0, PI / 2):                                                                  # globe meridians
        b.lathe([(0.325, -0.01), (0.335, 0.0), (0.325, 0.01)], mat='Gold', seg=16,
                matrix=T((0, -0.1, 3.18)) @ Matrix.Rotation(PI / 2, 4, 'X') @ Matrix.Rotation(a, 4, 'Y'))
    # lectern at the foot (front)
    b.box((0.3, 0.3, 0.9), loc=(0, 0.95, 0.45), mat='WoodD', bevel=0.03)
    b.box((0.6, 0.45, 0.06), loc=(0, 0.98, 0.95), rot=(0.35, 0, 0), mat='Wood', bevel=0.02)
    b.box((0.5, 0.36, 0.012), loc=(0, 0.985, 0.985), rot=(0.35, 0, 0), mat='Cream')
    b.box((0.6, 0.45, 0.06), loc=(0, 0.95, 0.03), mat='Dark', bevel=0.02)
    b.obj('st_tower')


run('stations', 'prop')
