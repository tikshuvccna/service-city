"""Carryable items (0.35-0.6 m). Origin = bottom centre. Paint = tintable main colour.
Each keeps a flat, clean face on top and/or front for the engine's number / name label sprites.

blender -b --python art/blender/items.py -- [it_x ...|all] [noprev]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sclib import *   # noqa


def base():
    M('Paint', '#ff8a7a')
    M('Cream', '#fff4e0')
    M('Ink', '#3f3552')
    M('Gold', '#ffc94a')


@model(note='wooden-look crate; label plates on top and front')
def it_crate():
    base()
    M('Wood', '#c98a55')
    b = B()
    s = 0.44
    b.box((s, s, s), loc=(0, 0, s / 2), mat='Paint', bevel=0.02)
    for (x, y) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):                    # corner posts
        b.box((0.06, 0.06, s + 0.01), loc=(x * (s / 2 - 0.02), y * (s / 2 - 0.02), s / 2), mat='Wood', bevel=0.012)
    for z in (0.025, s - 0.025):                                           # rim slats
        for ax in (0, 1):
            for e in (-1, 1):
                if ax == 0:
                    b.box((s + 0.012, 0.05, 0.05), loc=(0, e * (s / 2 - 0.015), z), mat='Wood')
                else:
                    b.box((0.05, s + 0.012, 0.05), loc=(e * (s / 2 - 0.015), 0, z), mat='Wood')
    b.box((0.24, 0.012, 0.15), loc=(0, s / 2 + 0.004, s / 2), mat='Cream', bevel=0.01)   # front label plate
    b.box((0.26, 0.26, 0.012), loc=(0, 0, s + 0.004), mat='Cream', bevel=0.01)         # top label plate
    b.obj('it_crate')


@model(note='voice/video bubble: light sphere + highlight; label on the front')
def it_bubble():
    M('Paint', '#9fd8ff')
    M('Shine', '#ffffff')
    M('Rim', '#5fb3e8')
    b = B()
    r = 0.22
    b.sphere(r, loc=(0, 0, r + 0.02), mat='Paint', seg=16, rings=10)
    hm = T((0, 0, r + 0.02)) @ Matrix.Rotation(0.15, 4, 'Z') @ Matrix.Rotation(0.8, 4, 'X')
    b.sphere(0.075, matrix=hm @ T((0, r - 0.01, 0)) @ Matrix.Diagonal((1.3, 0.35, 0.75, 1)), mat='Shine', seg=10, rings=6)
    b.sphere(0.03, matrix=T((0, 0, r + 0.02)) @ Matrix.Rotation(0.55, 4, 'Z') @ Matrix.Rotation(0.4, 4, 'X') @ T((0, r - 0.005, 0)) @ Matrix.Diagonal((1, 0.4, 1, 1)), mat='Shine', seg=8, rings=5)
    b.lathe([(0.0, 0.0), (0.1, 0.0), (0.11, 0.015), (0.08, 0.04), (0.0, 0.04)], mat='Rim', seg=16)   # little drip/base
    b.obj('it_bubble')


@model(note='small rail car (TCP segment); flat top cargo lid for the number')
def it_segment():
    base()
    M('Metal', '#8d97a6')
    b = B()
    L, W = 0.5, 0.32
    b.box((W, L, 0.06), loc=(0, 0, 0.09), mat='Ink', bevel=0.012)                       # chassis
    for y in (-0.15, 0.15):
        for s in (-1, 1):
            b.cyl(0.06, 0.04, loc=(s * (W / 2 - 0.01), y, 0.06), rot=(0, PI / 2, 0), mat='Metal', seg=10)
            b.cyl(0.025, 0.045, loc=(s * (W / 2 - 0.01), y, 0.06), rot=(0, PI / 2, 0), mat='Ink', seg=6)
    b.box((W - 0.02, L - 0.06, 0.24), loc=(0, 0, 0.24), mat='Paint', bevel=0.03)
    b.box((W + 0.01, L - 0.03, 0.03), loc=(0, 0, 0.37), mat='Cream', bevel=0.01)          # top lid (label)
    for e in (-1, 1):
        b.cyl(0.02, 0.06, loc=(0, e * (L / 2 + 0.01), 0.1), rot=(PI / 2, 0, 0), mat='Metal', seg=6)   # couplers
        b.sphere(0.025, loc=(0, e * (L / 2 + 0.04), 0.1), mat='Metal', seg=6, rings=4)
    b.box((0.012, L - 0.1, 0.03), loc=(W / 2 - 0.004, 0, 0.24), mat='Cream')
    b.box((0.012, L - 0.1, 0.03), loc=(-W / 2 + 0.004, 0, 0.24), mat='Cream')
    b.obj('it_segment')


@model(note='rolled scroll on a stand; Paint = rollers, ribbon and seal; paper stays cream')
def it_scroll():
    base()
    b = B()
    L = 0.46
    b.cyl(0.09, L, loc=(0, 0, 0.12), rot=(0, PI / 2, 0), mat='Cream', seg=16)
    for e in (-1, 1):
        b.cyl(0.035, 0.07, loc=(e * (L / 2 + 0.03), 0, 0.12), rot=(0, PI / 2, 0), mat='Paint', seg=10)
        b.sphere(0.045, loc=(e * (L / 2 + 0.075), 0, 0.12), mat='Paint', seg=10, rings=7)
        b.box((0.06, 0.16, 0.03), loc=(e * 0.15, 0, 0.015), mat='Ink', bevel=0.01)          # cradle feet
    b.cyl(0.096, 0.07, loc=(0, 0, 0.12), rot=(0, PI / 2, 0), mat='Paint', seg=16)          # ribbon
    b.cyl(0.04, 0.02, loc=(0, 0.1, 0.13), rot=(PI / 2, 0, 0), mat='Gold', seg=12)          # seal
    b.box((0.03, 0.01, 0.07), loc=(-0.02, 0.1, 0.06), rot=(0, 0.3, 0), mat='Paint')
    b.box((0.03, 0.01, 0.07), loc=(0.02, 0.1, 0.06), rot=(0, -0.3, 0), mat='Paint')
    b.obj('it_scroll')


@model(note='address tag card standing in a clip base, lanyard loop on top; front face is blank for the address')
def it_card():
    base()
    b = B()
    b.box((0.3, 0.12, 0.05), loc=(0, 0, 0.025), mat='Ink', bevel=0.02)                     # base clip
    b.box((0.34, 0.03, 0.42), loc=(0, 0, 0.26), mat='Paint', bevel=0.025, seg=2)
    b.box((0.29, 0.01, 0.27), loc=(0, 0.017, 0.24), mat='Cream', bevel=0.01)               # blank address face
    b.box((0.08, 0.034, 0.03), loc=(0, 0, 0.44), mat='Ink', bevel=0.008)                   # slot
    b.tube([(-0.03, 0, 0.45), (-0.08, 0, 0.53), (0, 0, 0.6), (0.08, 0, 0.53), (0.03, 0, 0.45)], 0.012, 'Paint', seg=6)
    b.obj('it_card')


@model(note='web page sheet in a little standing frame (window bar on top); blank front')
def it_page():
    base()
    M('Bar', '#4cc3b5')
    b = B()
    b.box((0.4, 0.06, 0.48), loc=(0, 0, 0.27), mat='Paint', bevel=0.03, seg=2)
    b.box((0.34, 0.01, 0.36), loc=(0, 0.032, 0.25), mat='Cream', bevel=0.005)
    b.box((0.34, 0.012, 0.05), loc=(0, 0.032, 0.47), mat='Bar')
    for i in range(3):
        b.sphere(0.012, loc=(-0.14 + i * 0.03, 0.04, 0.47), mat='Cream', seg=6, rings=4)
    b.box((0.36, 0.2, 0.035), loc=(0, 0.0, 0.0175), mat='Ink', bevel=0.012)                 # foot
    b.obj('it_page')


@model(note='page part: chunky puzzle tile lying flat; label on top')
def it_part():
    base()
    b = B()
    s, t = 0.36, 0.1
    b.box((s, s, t), loc=(0, 0, t / 2), mat='Paint', bevel=0.025, seg=2)
    b.cyl(0.06, t, loc=(s / 2 + 0.035, 0, t / 2), mat='Paint', seg=14)                     # knob right
    b.cyl(0.06, t, loc=(0, s / 2 + 0.035, t / 2), mat='Paint', seg=14)                     # knob front
    b.box((s - 0.08, s - 0.08, 0.01), loc=(0, 0, t + 0.003), mat='Cream', bevel=0.004)
    b.obj('it_part')


@model(note='envelope standing on a small base; front blank, flap lines and a seal')
def it_letter():
    base()
    M('Seal', '#e85d6a')
    b = B()
    W, H, D = 0.46, 0.32, 0.07
    b.box((W, D, H), loc=(0, 0, H / 2 + 0.03), mat='Paint', bevel=0.02, seg=2)
    zt = H + 0.03
    b.prism([(-W / 2 + 0.02, 0.0), (W / 2 - 0.02, 0.0), (0.0, -0.16)], 0.012, mat='Cream',
            matrix=T((0, D / 2 + 0.004, zt - 0.02)) @ Matrix.Rotation(PI / 2, 4, 'X'))      # flap
    b.cyl(0.035, 0.02, loc=(0, D / 2 + 0.015, zt - 0.16), rot=(PI / 2, 0, 0), mat='Seal', seg=12)
    b.box((0.3, 0.14, 0.03), loc=(0, 0, 0.015), mat='Ink', bevel=0.01)
    b.obj('it_letter')


@model(note='file box with folder tab and papers sticking out; front label plate')
def it_file():
    base()
    b = B()
    W, D, H = 0.42, 0.3, 0.3
    b.box((W, D, H), loc=(0, 0, H / 2), mat='Paint', bevel=0.02, seg=2)
    for i, dx in enumerate((-0.1, 0.02, 0.12)):                                            # papers / folders
        b.box((0.36, 0.015, 0.1), loc=(0, -0.08 + i * 0.07, H + 0.02), mat='Cream' if i != 1 else 'Gold', bevel=0.004)
        b.box((0.1, 0.016, 0.05), loc=(dx, -0.08 + i * 0.07, H + 0.08), mat='Cream' if i != 1 else 'Gold', bevel=0.004)
    b.box((0.24, 0.01, 0.13), loc=(0, D / 2 + 0.004, H / 2), mat='Cream', bevel=0.008)
    b.box((0.08, 0.012, 0.025), loc=(0, D / 2 + 0.008, H - 0.05), mat='Ink', bevel=0.006)   # handle slot
    b.obj('it_file')


@model(note='command block: chunky toy brick 2x2 studs; labels on front and top')
def it_block():
    base()
    b = B()
    W, D, H = 0.44, 0.3, 0.24
    b.box((W, D, H), loc=(0, 0, H / 2), mat='Paint', bevel=0.025, seg=2)
    for x in (-0.11, 0.11):
        for y in (-0.07, 0.07):
            b.cyl(0.055, 0.05, loc=(x, y, H + 0.02), mat='Paint', seg=14)
    b.box((0.36, 0.01, 0.13), loc=(0, D / 2 + 0.003, H / 2), mat='Cream', bevel=0.008)
    b.obj('it_block')


@model(note='HTTPS page: page in frame with a big padlock in front')
def it_lockbox():
    base()
    b = B()
    b.box((0.4, 0.06, 0.46), loc=(0, -0.04, 0.26), mat='Paint', bevel=0.03, seg=2)
    b.box((0.34, 0.01, 0.36), loc=(0, -0.008, 0.25), mat='Cream', bevel=0.005)
    b.box((0.36, 0.2, 0.035), loc=(0, 0.0, 0.0175), mat='Ink', bevel=0.012)
    # padlock
    b.box((0.22, 0.08, 0.17), loc=(0, 0.06, 0.15), mat='Gold', bevel=0.03, seg=2)
    b.tube([(-0.07, 0.06, 0.23)] + [(-0.07 * math.cos(PI * i / 8), 0.06, 0.26 + 0.08 * math.sin(PI * i / 8))
                                     for i in range(1, 8)] + [(0.07, 0.06, 0.23)], 0.022, 'Ink', seg=8)
    b.cyl(0.022, 0.012, loc=(0, 0.103, 0.16), rot=(PI / 2, 0, 0), mat='Ink', seg=10)
    b.box((0.015, 0.012, 0.04), loc=(0, 0.103, 0.13), mat='Ink')
    b.obj('it_lockbox')


run('items', 'prop')
