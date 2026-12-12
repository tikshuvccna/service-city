"""sclib: shared helpers for Service City model scripts (characters, glyphs, previews, runner).

Every group script does:  from sclib import *  ;  @model def id(): ...  ;  run()
Command line:  blender -b --python art/blender/<group>.py -- [id ...|all] [noprev] [nosheet]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prlib import *   # noqa

PI = math.pi
REG = {}
META = {}          # id -> dict(he=..., note=...)
GROUP = {'name': 'misc', 'kind': 'prop'}


def model(he='', note=''):
    def deco(fn):
        REG[fn.__name__] = fn
        META[fn.__name__] = dict(he=he, note=note)
        return fn
    return deco


def T(v):
    return Matrix.Translation(Vector(v))


# ---------------------------------------------------------------- palette (shared material roles)
PAL = dict(sky='#bfe3f5', peach='#ffd8c2', cream='#fff4e0', coral='#ff8a7a', teal='#4cc3b5',
           sun='#ffc94a', lav='#b9a6ff', ink='#2a2036')


def common():
    M('EyeD', '#2a2036', rough=0.3)
    M('EyeW', '#ffffff', rough=0.3)
    M('Cheek', '#ff9e9e')


def glyph_bm(text, size, depth, font=None):
    cu = bpy.data.curves.new('_g', 'FONT')
    cu.body = text
    cu.size = size
    cu.extrude = depth / 2
    cu.resolution_u = 2
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    ob = bpy.data.objects.new('_g', cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh()
    t = bmesh.new()
    t.from_mesh(me)
    ob.evaluated_get(dg).to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    bmesh.ops.remove_doubles(t, verts=t.verts, dist=1e-4)
    bmesh.ops.triangulate(t, faces=t.faces)
    return t


def text_on(b, text, loc, size=0.08, depth=0.012, mat='EyeD', face='+Y', rot_extra=0.0):
    """Raised text standing on a face. face '+Y' = facing front, '+Z' = lying on top (reads from front)."""
    t = glyph_bm(text, size, depth)
    if face == '+Y':
        mtx = T(loc) @ Matrix.Rotation(rot_extra, 4, 'Y') @ Matrix.Rotation(PI, 4, 'Z') @ Matrix.Rotation(PI / 2, 4, 'X')
    else:
        mtx = T(loc) @ Matrix.Rotation(PI + rot_extra, 4, 'Z')
    b.merge(t, mat, False, mtx)


# ---------------------------------------------------------------- faces
def bead_eyes(b, y, z, dx=0.075, r=0.045, tilt=0.0, h=1.35):
    """Glossy bead eyes (dark oval + two highlights). y = surface depth where eyes sit."""
    for s in (-1, 1):
        x = s * dx
        b.sphere(r, loc=(x, y, z), scale=(1, 0.45, h), mat='EyeD', seg=10, rings=7)
        b.sphere(r * 0.36, loc=(x + r * 0.32, y + r * 0.36, z + r * 0.45), scale=(1, 0.5, 1), mat='EyeW', seg=6, rings=4)
        b.sphere(r * 0.16, loc=(x - r * 0.3, y + r * 0.36, z - r * 0.55), scale=(1, 0.5, 1), mat='EyeW', seg=5, rings=3)


def smile(b, y, z, w=0.05, d=0.025, mat='EyeD', r=0.01, curve=0.0):
    return open_smile(b, y, z, w * 0.9, d * 1.4, mat, tongue='Cheek')


def line_smile(b, y, z, w=0.05, d=0.025, mat='EyeD', r=0.01, curve=0.0):
    pts = []
    for i in range(9):
        t = -1 + i / 4
        pts.append((t * w, y - curve * t * t, z - (1 - t * t) * d))
    b.tube(pts, r, mat, seg=6)


def open_smile(b, y, z, w=0.06, h=0.04, mat='EyeD', R=0.2, tongue=None):
    """D-shaped open smile (flat top, round bottom). Bent around a surface of horizontal radius R so the
    corners do not sink into a round head. y = surface depth at the mouth centre."""
    poly = [(w * math.cos(PI + PI * i / 10), -h * math.sin(PI * i / 10)) for i in range(11)]
    t = bmesh.new()
    def yy(x):
        return -(x * x) / (2 * R)
    vs = [t.verts.new((x, yy(x) - 0.03, zz)) for x, zz in poly]
    vs2 = [t.verts.new((x, yy(x) + 0.008, zz)) for x, zz in poly]
    t.faces.new(vs)
    t.faces.new(list(reversed(vs2)))
    n = len(vs)
    for i in range(n):
        j = (i + 1) % n
        t.faces.new((vs[i], vs[j], vs2[j], vs2[i]))
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    b.merge(t, mat, False, T((0, y, z)))
    if tongue:
        b.sphere(w * 0.45, loc=(0, y + 0.004, z - h * 0.62), scale=(1.1, 0.25, 0.55), mat=tongue, seg=8, rings=5)


def cheeks(b, y, z, dx=0.12, r=0.035):
    for s in (-1, 1):
        b.sphere(r, loc=(s * dx, y, z), scale=(1, 0.3, 0.65), mat='Cheek', seg=10, rings=6)


# ---------------------------------------------------------------- limbs (shared skeleton)
def legs(root, leg_mat, foot_mat, dx=0.085, hip=0.24, r=0.055, foot=0.085, foot_len=1.3, top_r=None):
    """LegL / LegR children of root, origin at hip joint. Foot sole at z=0."""
    for s, nm in ((-1, 'LegL'), (1, 'LegR')):
        b = B()
        L = hip - foot * 0.55
        b.cyl(top_r or r, L, loc=(0, 0, -L / 2), mat=leg_mat, seg=10, r2=r)
        b.sphere(foot, loc=(0, foot * 0.3, -hip), scale=(0.9, foot_len, 0.85), mat=foot_mat, seg=10, rings=7, cut=0.0)
        b.obj(nm, root, (s * dx, 0, hip))


def arms(body, arm_mat, hand_mat, sx, sz, length=0.24, r=0.045, hand=0.06, splay=0.03, cuff=None, hand_scale=(1, 1, 1),
         extra=None):
    """ArmL / ArmR children of Body, origin at shoulder; arm hangs straight down (-Z) so that a
    rotation of ~80 deg about X swings it forward into a carry pose. extra(b, side) may add details."""
    out = []
    for s, nm in ((-1, 'ArmL'), (1, 'ArmR')):
        b = B()
        b.sphere(r * 1.12, loc=(0, 0, 0), mat=arm_mat, seg=8, rings=5)
        b.tube([(0, 0, 0), (s * splay * 0.5, 0, -length * 0.5), (s * splay, 0, -length)], r, arm_mat, seg=8)
        if cuff:
            b.cyl(r * 1.25, 0.03, loc=(s * splay, 0, -length + 0.005), mat=cuff, seg=10)
        b.sphere(hand, loc=(s * splay, 0, -length - hand * 0.7), scale=hand_scale, mat=hand_mat, seg=9, rings=6)
        if extra:
            extra(b, s)
        out.append(b.obj(nm, body, (s * sx, 0, sz)))
    return out


# ---------------------------------------------------------------- previews
def pose_carry(deg=80.0):
    for nm in ('ArmL', 'ArmR'):
        o = bpy.data.objects.get(nm)
        if o:
            o.rotation_euler.x = math.radians(deg)


def preview(name, kind):
    toonify(0.012 if kind != 'env' else 0.03)
    if kind == 'env':
        preview_scene(sky='#cfeaf8', ground_size=0)
        frame_cam(res=(480, 400), yaw=30, elev=20, margin=0.92, lens=50)
    else:
        preview_scene(sky='#d9eef9', ground='#fff1dc', ground_size=40)
        frame_cam(res=(400, 440), yaw=28, elev=30 if kind != 'char' else 22, margin=0.78 if kind == 'char' else 0.95, lens=55)
    render(os.path.join(PREV, name + '.png'))
    if kind == 'char':
        pose_carry(80)
        # a test crate held at the hands
        lo, hi = bbox()
        h = hi.z - lo.z
        bx = B()
        M('_crate', '#d8a25e')
        sh = bpy.data.objects.get('ArmR')
        z = sh.matrix_world.translation.z if sh else h * 0.55
        s = h * 0.27
        bx.box((s, s, s), loc=(0, 0, 0), mat='_crate', bevel=0.02)
        o = bx.obj('_testcrate', None, (0, 0.2 * h + s / 2, z - 0.05 * h))
        _ = o
        from prlib import _toon_mat
        _toon_mat(bpy.data.materials['_crate'])
        bpy.context.view_layer.update()
        cam = bpy.context.scene.camera
        render(os.path.join(PREV, name + '_carry.png'))


def mats_of():
    s = set()
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            for m in o.data.materials:
                if m and not m.name.startswith('_'):
                    s.add(m.name)
    return sorted(s)


def nodes_of():
    return sorted(o.name for o in bpy.context.scene.objects)


def run(group, kind):
    """kind: char | prop | env."""
    a = args()
    noprev = 'noprev' in a
    names = [x for x in a if x not in ('noprev', 'nosheet')]
    if not names or names == ['all']:
        names = list(REG)
    for nm in names:
        reset()
        REG[nm]()
        bpy.context.view_layer.update()
        export(nm)
        rec = record(nm, dict(group=group, mats=mats_of(), nodes=nodes_of(), **META.get(nm, {})))
        p = os.path.join(MODELS, nm + '.glb')
        rec['bytes'] = os.path.getsize(p)
        with open(os.path.join(RAW, 'manifest', nm + '.json'), 'w') as f:
            json.dump(rec, f)
        if not noprev:
            preview(nm, kind)
