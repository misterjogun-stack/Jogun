# 양몰이 울타리 — 모델 생성 스크립트 (Blender 4.0)
# 실행: blender -b -noaudio --python tools/build_models.py -- assets/models.glb
# 모든 모델을 코드로 만들고 GLB 하나로 내보낸다. 각 모델은 이름 붙은 최상위 오브젝트(Empty)이고,
# 움직이는 부위(다리, 팔, 날개)는 관절 위치에 원점을 둔 자식 오브젝트다. 정면은 Blender -Y (three.js +Z).
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix, noise

random.seed(7)
OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'models.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


MATS = {}


def mat(name, color='#ffffff', rough=0.75, emit=None, estr=0.0, alpha=1.0, double=False, metal=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*lin(emit), 1)
        b.inputs['Emission Strength'].default_value = estr
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND'
    m.use_backface_culling = not double
    MATS[name] = m
    return m


class B:
    """bmesh builder: parts with material index + vertex colors (corner float colour 'Col')."""

    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Col')
        self.mats = []

    def mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def _finish(self, verts, m, M, color):
        bmesh.ops.transform(self.bm, matrix=M, verts=verts)
        idx = self.mi(m)
        faces = {f for v in verts for f in v.link_faces}
        for f in faces:
            f.material_index = idx
            for l in f.loops:
                c = color(l.vert) if callable(color) else color
                l[self.col] = (*c, 1.0)
        return verts

    def sphere(self, m, M=Matrix(), r=1.0, seg=24, ring=16, color=(1, 1, 1)):
        v = bmesh.ops.create_uvsphere(self.bm, u_segments=seg, v_segments=ring, radius=r)['verts']
        return self._finish(v, m, M, color)

    def ico(self, m, M=Matrix(), r=1.0, sub=3, color=(1, 1, 1)):
        v = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=r)['verts']
        return self._finish(v, m, M, color)

    def cone(self, m, M=Matrix(), r1=1.0, r2=1.0, d=1.0, seg=24, color=(1, 1, 1)):
        v = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg,
                                  radius1=r1, radius2=r2, depth=d)['verts']
        return self._finish(v, m, M, color)

    def torus(self, m, M=Matrix(), R=1.0, r=0.2, seg=32, ring=12, color=(1, 1, 1)):
        bm = self.bm
        grid = []
        for i in range(seg):
            a = i / seg * math.tau
            row = []
            for j in range(ring):
                b = j / ring * math.tau
                p = Vector(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
                row.append(bm.verts.new(p))
            grid.append(row)
        for i in range(seg):
            for j in range(ring):
                a, b2 = grid[i], grid[(i + 1) % seg]
                bm.faces.new((a[j], b2[j], b2[(j + 1) % ring], a[(j + 1) % ring]))
        return self._finish([v for row in grid for v in row], m, M, color)

    def strip(self, m, pts, widths, side, colors):
        """tapered ribbon (blade/leaf): pts = centre line, side = unit side vector per point."""
        bm = self.bm
        L, R = [], []
        for p, w, s in zip(pts, widths, side):
            L.append(bm.verts.new(p - s * w))
            R.append(bm.verts.new(p + s * w))
        idx = self.mi(m)
        for i in range(len(pts) - 1):
            f = bm.faces.new((L[i], R[i], R[i + 1], L[i + 1]))
            f.material_index = idx
            for l, k in zip(f.loops, (i, i, i + 1, i + 1)):
                l[self.col] = (*colors[k], 1.0)
        return L + R

    def obj(self, name, parent=None, loc=(0, 0, 0), smooth=True, sub=0):
        me = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        if smooth:
            for p in me.polygons:
                p.use_smooth = True
        if me.color_attributes.get('Col'):
            i = me.color_attributes.find('Col')
            me.color_attributes.active_color_index = i
            me.color_attributes.render_color_index = i
        ob = bpy.data.objects.new(name, me)
        SC.collection.objects.link(ob)
        if sub:
            md = ob.modifiers.new('ss', 'SUBSURF')
            md.levels = sub
            md.render_levels = sub
        ob.location = loc
        if parent:
            ob.parent = parent
        return ob


def root(name):
    e = bpy.data.objects.new(name, None)
    SC.collection.objects.link(e)
    return e


def T(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def S(x, y=None, z=None):
    return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))


def R(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


WHITE = (1, 1, 1)



def _box(self, m, M=Matrix(), color=(1, 1, 1)):
    v = bmesh.ops.create_cube(self.bm, size=1.0)['verts']
    return self._finish(v, m, M, color)


B.box = _box


def vc(fn):
    """apply a per-vertex colour function to every corner of the builder so far"""
    def run(b):
        for f in b.bm.faces:
            for l in f.loops:
                l[b.col] = (*fn(l.vert.co), 1)
    return run


# ------------------------------------------------------------------ dog (border collie)
def build_dog():
    D = root('Dog')
    fur = mat('dogfur', '#ffffff', 0.7)
    eye = mat('eye', '#18141a', 0.2)
    shine = mat('shine', '#ffffff', 0.2, emit='#ffffff', estr=0.6)
    nose = mat('nose', '#201a1c', 0.3)
    tongue = mat('tongue', '#ff8a9a', 0.5)
    band = mat('bandana', '#e8463c', 0.6)
    blk, wht = lin('#2a2629'), lin('#fbf6ee')

    b = B()
    body = b.sphere(fur, T(0, 0, 0.38) @ S(0.17, 0.31, 0.165))
    chest = b.sphere(fur, T(0, -0.22, 0.43) @ S(0.14, 0.12, 0.14))

    def bc(p):
        if p.y < -0.17 or p.z < 0.31:
            return wht
        return blk
    for v in body + chest:
        for f in v.link_faces:
            for l in f.loops:
                l[b.col] = (*bc(l.vert.co), 1)
    b.torus(band, T(0, -0.25, 0.47) @ R('X', 70) @ S(1, 1, 0.8), 0.1, 0.028, seg=24, ring=8)
    b.sphere(band, T(0, -0.33, 0.4) @ R('X', 20) @ S(0.06, 0.03, 0.07), seg=12, ring=8)
    b.obj('dog_body', D, sub=1)

    b = B()
    skull = b.sphere(fur, T(0, -0.05, 0.08) @ S(0.155, 0.145, 0.135))
    muz = b.sphere(fur, T(0, -0.19, 0.02) @ S(0.075, 0.1, 0.065), color=wht)

    def hc(p):
        if abs(p.x) < 0.035 + max(0, -p.y - 0.1) * 0.4 and p.y < -0.06:
            return wht
        if p.z < -0.0 and p.y < -0.08:
            return wht
        return blk
    for v in skull:
        for f in v.link_faces:
            for l in f.loops:
                l[b.col] = (*hc(l.vert.co), 1)
    b.sphere(nose, T(0, -0.285, 0.05) @ S(0.034, 0.026, 0.026), seg=14, ring=8)
    b.sphere(tongue, T(0, -0.23, -0.035) @ R('X', -25) @ S(0.032, 0.04, 0.012), seg=12, ring=8)
    for s in (-1, 1):
        b.sphere(eye, T(s * 0.068, -0.165, 0.1) @ S(0.033, 0.02, 0.038), seg=14, ring=10)
        b.sphere(shine, T(s * 0.06, -0.182, 0.118) @ S(0.011), seg=8, ring=6)
        b.sphere(fur, T(s * 0.105, 0.0, 0.17) @ R('Y', s * 35) @ R('X', 15) @ S(0.05, 0.03, 0.085), color=blk, seg=14, ring=8)
    b.obj('dog_head', D, (0, -0.3, 0.55), sub=1)

    for nm, x, y in (('dog_legFL', -0.085, -0.17), ('dog_legFR', 0.085, -0.17), ('dog_legBL', -0.085, 0.17), ('dog_legBR', 0.085, 0.17)):
        b = B()
        b.cone(fur, T(0, 0, -0.11), 0.045, 0.05, 0.22, seg=12, color=blk if y > 0 else wht)
        b.sphere(fur, T(0, -0.015, -0.225) @ S(0.05, 0.062, 0.035), color=wht)
        b.obj(nm, D, (x, y, 0.265), sub=1)

    b = B()
    for k, (y, z, r) in enumerate(((0.02, 0.02, 0.05), (0.07, 0.08, 0.055), (0.1, 0.16, 0.05), (0.11, 0.22, 0.04))):
        b.sphere(fur, T(0, y, z) @ S(r * 0.9, r, r), color=wht if k == 3 else blk, seg=14, ring=8)
    b.obj('dog_tail', D, (0, 0.3, 0.44), sub=1)
    return D


# ------------------------------------------------------------------ sheep
def build_sheep(name, wool_hex, face_hex):
    Sh = root(name)
    wool = mat('wool_' + name, '#ffffff', 0.95)
    face = mat('sheepface', '#ffffff', 0.7)
    eye = MATS['eye']
    shine = MATS['shine']
    wc, fc = lin(wool_hex), lin(face_hex)
    rnd = random.Random(5)
    b = B()
    b.sphere(wool, T(0, 0, 0.44) @ S(0.22, 0.3, 0.19), color=wc)
    for _ in range(34):
        d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), abs(rnd.gauss(0, 1)) * 0.8 - 0.1)).normalized()
        p = Vector((d.x * 0.22, d.y * 0.3, d.z * 0.19 + 0.44))
        r = rnd.uniform(0.08, 0.12)
        k = rnd.uniform(0.93, 1.05)
        b.sphere(wool, T(*p) @ S(r), seg=14, ring=10, color=tuple(c * k for c in wc))
    b.sphere(wool, T(0, 0.31, 0.47) @ S(0.06), seg=12, ring=8, color=wc)
    b.obj(name + '_body', Sh)

    b = B()
    b.sphere(face, T(0, -0.07, -0.02) @ R('X', 25) @ S(0.085, 0.12, 0.095), color=fc)
    for k in range(5):
        a = k / 5 * math.tau
        b.sphere(wool, T(math.cos(a) * 0.05, -0.02 + math.sin(a) * 0.04, 0.08) @ S(0.055), seg=12, ring=8, color=wc)
    for s in (-1, 1):
        b.sphere(face, T(s * 0.1, -0.01, 0.02) @ R('Z', s * 15) @ S(0.075, 0.03, 0.022), color=fc, seg=12, ring=8)
        b.sphere(face, T(s * 0.105, -0.02, 0.018) @ R('Z', s * 15) @ S(0.05, 0.02, 0.014), color=lin('#f2a3a8'), seg=10, ring=6)
        b.sphere(mat('eyewhite', '#ffffff', 0.3), T(s * 0.055, -0.13, 0.03) @ S(0.03, 0.02, 0.032), seg=12, ring=8)
        b.sphere(eye, T(s * 0.057, -0.145, 0.028) @ S(0.018, 0.012, 0.02), seg=10, ring=6)
        b.sphere(shine, T(s * 0.052, -0.155, 0.04) @ S(0.006), seg=6, ring=4)
    b.obj(name + '_head', Sh, (0, -0.32, 0.5), sub=1)

    for nm, x, y in (('FL', -0.11, -0.16), ('FR', 0.11, -0.16), ('BL', -0.11, 0.16), ('BR', 0.11, 0.16)):
        b = B()
        b.cone(face, T(0, 0, -0.14), 0.028, 0.032, 0.27, seg=10, color=fc)
        b.cone(face, T(0, 0, -0.275), 0.036, 0.034, 0.04, seg=10, color=tuple(c * 0.6 for c in fc))
        b.obj(name + '_leg' + nm, Sh, (x, y, 0.3), sub=1)
    return Sh


# ------------------------------------------------------------------ wolf
def build_wolf():
    Wf = root('Wolf')
    fur = mat('wolffur', '#ffffff', 0.75)
    eyey = mat('wolfeye', '#ffd23f', 0.3, emit='#ffcf33', estr=0.4)
    pup = MATS['eye']
    nose = MATS['nose']
    top, mid, bel = lin('#5a6170'), lin('#8a93a3'), lin('#e4e0d6')

    def wc(p, zc):
        t = (p.z - zc)
        if t < -0.06:
            return bel
        return mix(mid, top, min(1, max(0, (t + 0.02) / 0.12)))
    b = B()
    vs = b.sphere(fur, T(0, 0, 0.5) @ S(0.17, 0.4, 0.18))
    vs2 = b.sphere(fur, T(0, -0.27, 0.56) @ S(0.17, 0.16, 0.18))
    for v in vs + vs2:
        for f in v.link_faces:
            for l in f.loops:
                l[b.col] = (*wc(l.vert.co, 0.5), 1)
    b.obj('wolf_body', Wf, sub=1)

    b = B()
    sk = b.sphere(fur, T(0, -0.04, 0.06) @ S(0.15, 0.15, 0.13))
    sn = b.cone(fur, T(0, -0.2, 0.0) @ R('X', 90), 0.08, 0.045, 0.2, seg=16)
    for v in sk + sn:
        for f in v.link_faces:
            for l in f.loops:
                p = l.vert.co
                l[b.col] = (*(bel if (p.z < 0.0 or (abs(p.x) > 0.1 and p.y < -0.05)) else mix(mid, top, 0.5)), 1)
    b.sphere(nose, T(0, -0.31, 0.02) @ S(0.035, 0.03, 0.028), seg=12, ring=8)
    for s in (-1, 1):
        b.sphere(eyey, T(s * 0.065, -0.15, 0.1) @ S(0.032, 0.02, 0.026), seg=14, ring=8)
        b.sphere(pup, T(s * 0.065, -0.168, 0.1) @ S(0.01, 0.008, 0.022), seg=8, ring=6)
        b.box(pup, T(s * 0.07, -0.15, 0.14) @ R('Y', -s * 22) @ S(0.07, 0.02, 0.016), color=lin('#3a3f4a'))
        ear = b.cone(fur, T(s * 0.085, 0.0, 0.18) @ R('Y', s * 18) @ R('X', -8), 0.055, 0.004, 0.16, seg=4, color=top)
        b.cone(fur, T(s * 0.084, -0.02, 0.17) @ R('Y', s * 18) @ R('X', -8), 0.03, 0.003, 0.1, seg=4, color=lin('#e3a4a6'))
        b.sphere(fur, T(s * 0.12, -0.04, -0.02) @ S(0.05, 0.06, 0.06), color=bel, seg=12, ring=8)
    b.obj('wolf_head', Wf, (0, -0.42, 0.66), sub=0)

    for nm, x, y in (('FL', -0.09, -0.25), ('FR', 0.09, -0.25), ('BL', -0.09, 0.25), ('BR', 0.09, 0.25)):
        b = B()
        b.cone(fur, T(0, 0, -0.17), 0.045, 0.055, 0.34, seg=12, color=mid)
        b.sphere(fur, T(0, -0.015, -0.34) @ S(0.05, 0.065, 0.035), color=bel)
        b.obj('wolf_leg' + nm, Wf, (x, y, 0.38), sub=1)
    b = B()
    for k, (y, z, r) in enumerate(((0.03, 0.0, 0.06), (0.12, -0.03, 0.08), (0.22, -0.07, 0.085), (0.31, -0.1, 0.07), (0.38, -0.12, 0.045))):
        b.sphere(fur, T(0, y, z) @ S(r * 0.85, r * 1.2, r), color=bel if k == 4 else mid)
    b.obj('wolf_tail', Wf, (0, 0.4, 0.56), sub=1)
    return Wf


# ------------------------------------------------------------------ fence parts
def build_fence():
    wood = mat('wood', '#ffffff', 0.85)
    wc, wd = lin('#c98b4f'), lin('#9c6536')
    Fp = root('fence_post')
    b = B()
    vs = b.cone(wood, T(0, 0, 0.3), 0.06, 0.055, 0.6, seg=10)
    b.sphere(wood, T(0, 0, 0.6) @ S(0.058, 0.058, 0.03), seg=10, ring=6)
    vc(lambda p: mix(wc, wd, 0.5 + 0.5 * math.sin(p.z * 40 + math.atan2(p.y, p.x) * 3)) if p.z < 0.59 else mix(wc, wd, 0.3))(b)
    b.obj('fence_post_mesh', Fp, sub=1)
    Fr = root('fence_rail')
    b = B()
    b.box(wood, S(1.0, 0.04, 0.08))
    vc(lambda p: mix(lin('#d9a066'), wd, 0.3 + 0.3 * math.sin(p.x * 60)))(b)
    b.obj('fence_rail_mesh', Fr, smooth=False)


# ------------------------------------------------------------------ props
def build_props():
    leaf = mat('leaf', '#ffffff', 0.8)
    bark = mat('bark', '#ffffff', 0.9)
    rnd = random.Random(11)

    def puff(b, c, r, dk, lt, n=6):
        out = []
        for k in range(n):
            d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), abs(rnd.gauss(0, 1)) * 0.6)).normalized()
            p = Vector(c) + d * r * 0.55
            rr = r * rnd.uniform(0.5, 0.7)
            out += b.sphere(leaf, T(*p) @ S(rr), seg=18, ring=12)
        out += b.sphere(leaf, T(*c) @ S(r * 0.75), seg=18, ring=12)
        for v in out:
            for f in v.link_faces:
                if f.material_index != b.mi(leaf):
                    continue
                for l in f.loops:
                    t = (l.vert.co.z - (c[2] - r)) / (2 * r)
                    l[b.col] = (*mix(dk, lt, max(0, min(1, t))), 1)
        return out

    T1 = root('tree_round')
    b = B()
    b.cone(bark, T(0, 0, 0.7), 0.16, 0.1, 1.4, seg=12, color=lin('#8a5a38'))
    puff(b, (0, 0, 1.75), 0.85, lin('#3f9a3e'), lin('#a8e36a'), 7)
    for k in range(6):
        a = rnd.uniform(0, math.tau)
        b.sphere(mat('apple', '#e8433a', 0.4), T(math.cos(a) * 0.72, math.sin(a) * 0.72, rnd.uniform(1.5, 2.1)) @ S(0.07), seg=10, ring=8)
    b.obj('tree_round_mesh', T1)

    T2 = root('tree_pine')
    b = B()
    b.cone(bark, T(0, 0, 0.4), 0.12, 0.09, 0.8, seg=10, color=lin('#7a4e30'))
    for k, (z, r, h) in enumerate(((0.95, 0.7, 0.9), (1.45, 0.55, 0.8), (1.9, 0.38, 0.7))):
        b.cone(leaf, T(0, 0, z), r, 0.02, h, seg=16, color=mix(lin('#2f8a4a'), lin('#6cc46a'), k / 2))
    b.obj('tree_pine_mesh', T2, sub=1)

    Bu = root('bush')
    b = B()
    puff(b, (0, 0, 0.38), 0.45, lin('#3f9a3e'), lin('#93d75f'), 6)
    for k in range(8):
        a = rnd.uniform(0, math.tau)
        b.sphere(mat('bflower', '#ff8fb8', 0.5), T(math.cos(a) * 0.42, math.sin(a) * 0.42, rnd.uniform(0.35, 0.7)) @ S(0.045), seg=10, ring=6)
    b.obj('bush_mesh', Bu)

    for i, (sx, sz) in enumerate(((1.0, 0.6), (0.7, 0.75), (1.3, 0.45))):
        Rk = root('rock_%d' % i)
        b = B()
        vs = b.ico(mat('rock', '#ffffff', 0.85), Matrix(), 0.45, 2)
        for v in vs:
            v.co += v.co.normalized() * noise.noise(v.co * 2 + Vector((i, 0, 0))) * 0.09
            v.co.x *= sx
            v.co.z = v.co.z * sz + 0.12 * sz
        vc(lambda p: mix(lin('#8e979e'), lin('#dfe4e6'), max(0, min(1, (p.z + 0.05) / 0.4))))(b)
        b.obj('rock_%d_mesh' % i, Rk, sub=1)

    for nm, petal, ctr in (('flowers_yellow', '#ffd84a', '#f08a24'), ('flowers_pink', '#ff9cc6', '#ffe066'), ('flowers_white', '#ffffff', '#ffc93d')):
        Fl = root(nm)
        stem = mat('stem', '#4f9e3e', 0.8)
        pm = mat('petal_' + nm, petal, 0.6, double=True)
        cm = mat('ctr_' + nm, ctr, 0.5)
        b = B()
        for i in range(6):
            a = rnd.uniform(0, math.tau)
            r = rnd.uniform(0.02, 0.22)
            x, y, h = math.cos(a) * r, math.sin(a) * r, rnd.uniform(0.16, 0.32)
            b.cone(stem, T(x, y, h / 2), 0.01, 0.008, h, seg=6)
            for k in range(7):
                b.sphere(pm, T(x, y, h) @ R('Z', k / 7 * 360) @ T(0.035, 0, 0) @ S(0.034, 0.018, 0.008), seg=10, ring=6)
            b.sphere(cm, T(x, y, h + 0.006) @ S(0.02, 0.02, 0.012), seg=10, ring=6)
        b.obj(nm + '_mesh', Fl)

    G = root('grass_lime')
    gm = mat('grass', '#ffffff', 0.8, double=True)
    b = B()
    for _ in range(36):
        a = rnd.uniform(0, math.tau)
        r = 0.18 * math.sqrt(rnd.random())
        base = Vector((math.cos(a) * r, math.sin(a) * r, -0.02))
        out = Vector((math.cos(a) + rnd.uniform(-.4, .4), math.sin(a) + rnd.uniform(-.4, .4), 0)).normalized()
        side = out.cross(Vector((0, 0, 1))).normalized()
        h = rnd.uniform(0.25, 0.5)
        pts = [base + out * (0.3 * h * (k / 4) ** 2) + Vector((0, 0, h * k / 4)) for k in range(5)]
        b.strip(gm, pts, [0.045 * (1 - k / 4) + 0.003 for k in range(5)], [side] * 5,
                [mix(lin('#3f8f2f'), lin('#b9ec6a'), k / 4) for k in range(5)])
    b.obj('grass_lime_mesh', G)

    Hb = root('hay')
    b = B()
    hay = mat('hay', '#ffffff', 0.95)
    b.cone(hay, T(0, 0, 0.36) @ R('Y', 90), 0.36, 0.36, 0.8, seg=28)
    vc(lambda p: mix(lin('#e6b94d'), lin('#f6dc8a'), 0.5 + 0.5 * math.sin(p.x * 30 + math.atan2(p.z - 0.36, p.y) * 6)) if abs(p.x) < 0.39 else
       mix(lin('#d8a43c'), lin('#f2d27a'), 0.5 + 0.5 * math.sin(math.hypot(p.y, p.z - 0.36) * 60)))(b)
    b.obj('hay_mesh', Hb, sub=1)

    Mu = root('mushroom')
    b = B()
    for x, y, h, r in ((0, 0, 0.16, 0.1), (0.13, 0.05, 0.1, 0.06)):
        b.cone(mat('mstem', '#fbf3e4', 0.7), T(x, y, h / 2), r * 0.4, r * 0.35, h, seg=12)
        b.sphere(mat('mcap', '#e8433a', 0.5), T(x, y, h) @ S(r, r, r * 0.6), seg=18, ring=10)
        for k in range(5):
            a = k * 1.3 + x * 9
            b.sphere(mat('mdot', '#ffffff', 0.5), T(x + math.cos(a) * r * 0.55, y + math.sin(a) * r * 0.55, h + r * 0.42) @ S(r * 0.17, r * 0.17, r * 0.06), seg=8, ring=6)
    b.obj('mushroom_mesh', Mu)

    Ba = root('barn')
    b = B()
    red, white, roof = mat('barnred', '#d9473b', 0.8), mat('trim', '#fbf5ea', 0.7), mat('roof', '#6b4a3e', 0.8)
    b.box(red, T(0, 0, 0.9) @ S(2.4, 2.0, 1.8))
    bm = b.bm
    vs = [bm.verts.new(p) for p in ((-1.3, -1.1, 1.8), (1.3, -1.1, 1.8), (0, -1.1, 2.75), (-1.3, 1.1, 1.8), (1.3, 1.1, 1.8), (0, 1.1, 2.75))]
    for f, mm in (((vs[0], vs[1], vs[2]), red), ((vs[3], vs[5], vs[4]), red), ((vs[0], vs[2], vs[5], vs[3]), roof), ((vs[1], vs[4], vs[5], vs[2]), roof)):
        ff = bm.faces.new(f)
        ff.material_index = b.mi(mm)
        for l in ff.loops:
            l[b.col] = (1, 1, 1, 1)
    b.box(white, T(0, -1.01, 0.62) @ S(0.9, 0.04, 1.2))
    b.box(red, T(0, -1.03, 0.62) @ S(0.75, 0.04, 1.05))
    b.box(white, T(0, -1.05, 0.62) @ R('Y', 54) @ S(1.25, 0.03, 0.09))
    b.box(white, T(0, -1.05, 0.62) @ R('Y', -54) @ S(1.25, 0.03, 0.09))
    b.box(white, T(0, -1.02, 1.9) @ S(0.5, 0.04, 0.4))
    for x in (-1.21, 1.21):
        b.box(white, T(x, -1.01, 0.9) @ S(0.1, 0.06, 1.8))
    b.obj('barn_mesh', Ba, smooth=False)


build_dog()
build_sheep('Sheep', '#fbf8f0', '#3b3434')
build_sheep('SheepBlack', '#4a4550', '#2a2526')
build_wolf()
build_fence()
build_props()

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True,
                          export_colors=True, export_normals=True, export_texcoords=False,
                          export_materials='EXPORT', use_selection=False)
print('EXPORTED', OUT)
