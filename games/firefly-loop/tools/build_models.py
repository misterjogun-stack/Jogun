# 반딧불 올가미 — 모델 생성 스크립트 (Blender 4.0)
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

# ------------------------------------------------------------------ kid
def build_kid():
    K = root('Kid')
    coat = mat('coat', '#e2664c', 0.7)
    pants = mat('pants', '#2f3a60', 0.8)
    boot = mat('boot', '#5a3727', 0.6)
    skin = mat('skin', '#f3c7a2', 0.6)
    hair = mat('hair', '#4a2c20', 0.55)
    cream = mat('cream', '#f4e8d2', 0.7)
    dark = mat('eye', '#1c1820', 0.25)
    shine = mat('shine', '#ffffff', 0.2, emit='#ffffff', estr=0.6)
    blush = mat('blush', '#f0907f', 0.7)
    straw = mat('straw', '#ffffff', 0.85)
    ribbon = mat('ribbon', '#3d6f8f', 0.6)
    glass = mat('glass', '#d9f2ff', 0.05, alpha=0.28, double=True)
    cork = mat('cork', '#a77a4c', 0.8)
    rope = mat('rope', '#c9a26b', 0.9)
    glow = mat('jarglow', '#ffe9a0', 0.5, emit='#ffd76a', estr=6)

    for s, nm in ((-1, 'kid_legL'), (1, 'kid_legR')):
        b = B()
        b.cone(pants, T(0, 0, -0.1), 0.06, 0.065, 0.2)
        b.sphere(boot, T(0, -0.025, -0.215) @ S(0.07, 0.1, 0.055))
        b.obj(nm, K, (s * 0.075, 0, 0.255), sub=1)

    b = B()
    b.cone(coat, T(0, 0, 0.42), 0.21, 0.13, 0.38, seg=28)
    b.torus(cream, T(0, 0, 0.6) @ S(1, 1, 0.8), 0.118, 0.038)
    for z in (0.52, 0.42, 0.32):
        b.sphere(cream, T(0, -0.155 - (0.52 - z) * 0.11, z) @ S(0.022), seg=12, ring=8)
    b.cone(cream, T(0, 0, 0.245), 0.215, 0.205, 0.03, seg=28)  # hem
    b.obj('kid_body', K, (0, 0, 0), sub=2)

    b = B()
    b.sphere(skin, T(0, 0, 0.16) @ S(0.17, 0.165, 0.165))
    b.sphere(hair, T(0, 0.035, 0.18) @ S(0.178, 0.16, 0.168))
    for s in (-1, 1):
        b.sphere(dark, T(s * 0.058, -0.152, 0.15) @ S(0.022, 0.014, 0.028), seg=12, ring=8)
        b.sphere(shine, T(s * 0.052, -0.165, 0.162) @ S(0.007), seg=8, ring=6)
        b.sphere(blush, T(s * 0.098, -0.128, 0.105) @ S(0.032, 0.012, 0.02), seg=12, ring=8)
    b.sphere(skin, T(0, -0.168, 0.12) @ S(0.016, 0.012, 0.012), seg=10, ring=6)

    def weave(v):
        d = math.hypot(v.co.x, v.co.y)
        k = 0.82 + 0.18 * (math.sin(d * 140) > 0) + 0.05 * math.sin(math.atan2(v.co.y, v.co.x) * 40)
        return tuple(c * k for c in lin('#e2bd72'))

    brim = b.cone(straw, T(0, 0, 0.3), 0.34, 0.34, 0.022, seg=40, color=weave)
    for v in brim:
        d = math.hypot(v.co.x, v.co.y)
        v.co.z -= 0.05 * (d / 0.34) ** 2
    b.cone(straw, T(0, 0, 0.36), 0.155, 0.135, 0.12, seg=32, color=weave)
    b.cone(ribbon, T(0, 0, 0.325), 0.158, 0.156, 0.038, seg=32)
    b.sphere(ribbon, T(0.13, 0.08, 0.33) @ S(0.03, 0.02, 0.022), seg=12, ring=8)
    b.obj('kid_head', K, (0, 0, 0.6), sub=1)

    for s, nm in ((-1, 'kid_armL'), (1, 'kid_armR')):
        b = B()
        b.cone(coat, T(0, 0, -0.1), 0.045, 0.05, 0.19)
        b.torus(cream, T(0, 0, -0.19) @ S(1, 1, 0.8), 0.042, 0.016, seg=16, ring=8)
        b.sphere(skin, T(0, 0, -0.225) @ S(0.042))
        arm = b.obj(nm, K, (s * 0.155, 0, 0.55), sub=1)
        if s == 1:
            j = root('kid_jar')
            j.parent = arm
            j.location = (0, 0, -0.24)
            b = B()
            b.torus(rope, S(1, 1, 1) @ R('Y', 90), 0.03, 0.006, seg=16, ring=6)
            b.cone(cork, T(0, 0, -0.045), 0.05, 0.05, 0.03, seg=20)
            b.obj('kid_jarlid', j, (0, 0, 0), sub=1)
            b = B()
            b.cone(glass, T(0, 0, -0.13), 0.075, 0.06, 0.15, seg=28)
            b.obj('kid_jarglass', j, (0, 0, 0), sub=1)
            b = B()
            b.sphere(glow, S(0.04), seg=12, ring=8)
            b.obj('kid_jarglow', j, (0, 0, -0.13))
    return K


# ------------------------------------------------------------------ frog
def build_frog():
    F = root('Frog')
    skin = mat('frogskin', '#ffffff', 0.45)
    eyew = mat('frogeye', '#e8c94e', 0.25)
    pup = mat('pupil', '#121212', 0.2)
    shine = MATS['shine']
    top, belly, spot = lin('#4e9c45'), lin('#d3e28e'), lin('#2f6b35')

    def fcol(v):
        z = v.co.z
        t = max(0.0, min(1.0, (z - 0.06) / 0.1))
        c = mix(belly, top, t)
        n = noise.noise(v.co * 18)
        if t > 0.6 and n > 0.25:
            c = mix(c, spot, 0.8)
        return c

    b = B()
    b.sphere(skin, T(0, 0, 0.12) @ R('X', -12) @ S(0.19, 0.25, 0.12), color=fcol)
    b.sphere(skin, T(0, -0.15, 0.15) @ S(0.15, 0.12, 0.09), color=fcol)
    for s in (-1, 1):
        b.sphere(skin, T(s * 0.085, -0.16, 0.215) @ S(0.06), color=top)
        b.sphere(eyew, T(s * 0.092, -0.19, 0.235) @ S(0.045), seg=16, ring=10)
        b.sphere(pup, T(s * 0.094, -0.226, 0.24) @ S(0.026, 0.012, 0.016), seg=12, ring=8)
        b.sphere(shine, T(s * 0.084, -0.232, 0.255) @ S(0.009), seg=8, ring=6)
        b.sphere(skin, T(s * 0.15, -0.2, 0.03) @ S(0.035, 0.06, 0.03), color=top)
        b.sphere(skin, T(s * 0.16, -0.26, 0.012) @ S(0.045, 0.035, 0.012), color=belly)
    b.obj('frog_body', F, sub=1)
    for s, nm in ((-1, 'frog_legL'), (1, 'frog_legR')):
        b = B()
        b.sphere(skin, T(s * 0.04, -0.03, 0) @ R('Z', s * 20) @ S(0.06, 0.12, 0.055), color=fcol)
        b.sphere(skin, T(s * 0.07, -0.08, -0.06) @ S(0.045, 0.1, 0.03), color=top)
        b.sphere(skin, T(s * 0.08, -0.17, -0.075) @ S(0.06, 0.05, 0.012), color=belly)
        b.obj(nm, F, (s * 0.13, 0.12, 0.085), sub=1)
    return F


# ------------------------------------------------------------------ moth (night butterfly)
def build_moth():
    Mo = root('Moth')
    body = mat('mothbody', '#3a2e52', 0.9)
    wing = mat('mothwing', '#ffffff', 0.6, emit='#cfd4ff', estr=0.35, double=True)
    b = B()
    b.sphere(body, S(0.03, 0.12, 0.03))
    b.sphere(body, T(0, -0.13, 0.005) @ S(0.032))
    for s in (-1, 1):
        b.cone(body, T(s * 0.03, -0.2, 0.03) @ R('Z', s * 25) @ R('X', 70) @ T(0, 0, 0), 0.004, 0.003, 0.12, seg=6)
        b.sphere(body, T(s * 0.058, -0.25, 0.05) @ S(0.012), seg=8, ring=6)
    b.obj('moth_body', Mo)

    outline = [(0.0, -0.05), (0.08, -0.16), (0.19, -0.23), (0.3, -0.22), (0.34, -0.12), (0.27, -0.03),
               (0.17, 0.0), (0.25, 0.06), (0.26, 0.16), (0.19, 0.24), (0.1, 0.23), (0.04, 0.12), (0.0, 0.05)]
    inner, mid, edge, eyes, eyec = lin('#f6f2ff'), lin('#a9b6ff'), lin('#ff9fcd'), lin('#3d3f9c'), lin('#fff6d8')

    def wcol(v):
        x, y = v.x, v.y
        d = math.hypot(x, y * 0.9) / 0.33
        c = mix(inner, mid, min(1, d * 1.2)) if d < 0.8 else mix(mid, edge, min(1, (d - 0.8) / 0.25))
        for cx, cy, r in ((0.2, -0.13, 0.05), (0.17, 0.12, 0.035)):
            e = math.hypot(x - cx, y - cy)
            if e < r:
                c = eyec if e < r * 0.35 else eyes
        return c

    for s, nm in ((1, 'moth_wingR'), (-1, 'moth_wingL')):
        b = B()
        bm = b.bm
        c = bm.verts.new((0.02 * s, 0, 0))
        ring = [bm.verts.new((x * s, y, 0)) for x, y in outline]
        for i in range(len(ring) - 1):
            bm.faces.new((c, ring[i], ring[i + 1]) if s > 0 else (c, ring[i + 1], ring[i]))
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=3, use_grid_fill=True)
        for f in bm.faces:
            f.material_index = b.mi(wing)
            for l in f.loops:
                p = l.vert.co
                l[b.col] = (*wcol(Vector((abs(p.x), p.y, 0))), 1)
        for v in bm.verts:
            v.co.z += 0.03 * (abs(v.co.x) / 0.34) ** 2
        b.obj(nm, Mo, smooth=True)
    return Mo


# ------------------------------------------------------------------ firefly
def build_firefly():
    Fi = root('Firefly')
    b = B()
    b.sphere(mat('ffbody', '#2a2118', 0.6), S(0.018, 0.04, 0.016))
    b.sphere(mat('fftail', '#f4ff9a', 0.4, emit='#e8ff6a', estr=8), T(0, 0.045, -0.004) @ S(0.02, 0.026, 0.017))
    w = mat('ffwing', '#e9f0ff', 0.2, alpha=0.45, double=True)
    for s in (-1, 1):
        b.sphere(w, T(s * 0.025, 0.01, 0.015) @ R('Z', s * 25) @ S(0.02, 0.045, 0.003), seg=12, ring=6)
    b.obj('firefly_mesh', Fi)
    return Fi


# ------------------------------------------------------------------ vegetation & props
def blade_clump(name, n, rad, hmin, hmax, root_c, tip_c, wmax=0.035, lean=0.35, mat_name='grass'):
    G = root(name)
    m = mat(mat_name, '#ffffff', 0.85, double=True)
    b = B()
    for _ in range(n):
        a = random.uniform(0, math.tau)
        r = rad * math.sqrt(random.random())
        base = Vector((math.cos(a) * r, math.sin(a) * r, -0.02))
        out = Vector((math.cos(a), math.sin(a), 0))
        out = (out * (0.4 + r / rad) + Vector((random.uniform(-.4, .4), random.uniform(-.4, .4), 0))).normalized()
        h = random.uniform(hmin, hmax)
        bend = random.uniform(0.15, lean)
        side = out.cross(Vector((0, 0, 1))).normalized()
        pts, ws, sd, cs = [], [], [], []
        tint = random.uniform(0.75, 1.15)
        for k in range(6):
            t = k / 5
            pts.append(base + out * (bend * h * t * t) + Vector((0, 0, h * t - bend * h * 0.35 * t ** 3)))
            ws.append(wmax * (1 - t) ** 0.8 + 0.002)
            sd.append(side)
            cs.append(tuple(min(1.5, c * tint) for c in mix(root_c, tip_c, t ** 0.8)))
        b.strip(m, pts, ws, sd, cs)
    b.obj(name + '_mesh', G)
    return G


def build_veg():
    blade_clump('grass_green', 70, 0.28, 0.35, 0.85, lin('#0f2a1b'), lin('#7cbf6a'))
    blade_clump('grass_gold', 80, 0.32, 0.45, 1.05, lin('#3a2814'), lin('#e3ad5e'), lean=0.45)
    blade_clump('grass_teal', 60, 0.25, 0.3, 0.7, lin('#0d2629'), lin('#69b8a8'))
    blade_clump('grass_tall', 90, 0.4, 0.9, 1.6, lin('#14261c'), lin('#9bb86a'), wmax=0.04, lean=0.5)

    # cattails
    Rd = root('reeds')
    st = mat('reedstem', '#ffffff', 0.8, double=True)
    head = mat('reedhead', '#5b3a25', 0.9)
    b = B()
    for i in range(6):
        a = random.uniform(0, math.tau)
        r = random.uniform(0, 0.15)
        bx, by = math.cos(a) * r, math.sin(a) * r
        h = random.uniform(1.1, 1.6)
        tilt = Matrix.Rotation(random.uniform(-0.12, 0.12), 4, 'X') @ Matrix.Rotation(random.uniform(-0.12, 0.12), 4, 'Y')
        b.cone(st, T(bx, by, 0) @ tilt @ T(0, 0, h / 2), 0.012, 0.008, h, seg=8, color=lin('#4f7a45'))
        b.cone(head, T(bx, by, 0) @ tilt @ T(0, 0, h - 0.1), 0.032, 0.032, 0.18, seg=12)
    for i in range(10):
        a = random.uniform(0, math.tau)
        out = Vector((math.cos(a), math.sin(a), 0))
        side = out.cross(Vector((0, 0, 1)))
        h = random.uniform(0.8, 1.3)
        pts = [Vector((0, 0, 0)) + out * (0.3 * h * (k / 5) ** 2) + Vector((0, 0, h * k / 5)) for k in range(6)]
        b.strip(st, pts, [0.03 * (1 - k / 5) + 0.003 for k in range(6)], [side] * 6,
                [mix(lin('#1d3322'), lin('#7fa560'), k / 5) for k in range(6)])
    b.obj('reeds_mesh', Rd, sub=0)

    # rocks
    for i, (sx, sz) in enumerate(((1.0, 0.55), (0.75, 0.7), (1.3, 0.4))):
        Rk = root('rock_%d' % i)
        m = mat('rock', '#ffffff', 0.9)
        b = B()
        stone, moss, dark = lin('#5f6b70'), lin('#4c7d46'), lin('#2c3336')
        vs = b.ico(m, Matrix(), 0.5, 3)
        off = Vector((i * 3.1, i * 1.7, 0.3))
        for v in vs:
            n = v.co.normalized()
            v.co += n * (noise.fractal(v.co * 2.2 + off, 0.6, 2.0, 4) * 0.13)
            v.co.x *= sx
            v.co.z = v.co.z * sz
        bmesh.ops.translate(b.bm, vec=(0, 0, 0.12 * sz), verts=vs)
        bm = b.bm
        bm.normal_update()
        for f in bm.faces:
            for l in f.loops:
                nz = l.vert.normal.z
                c = mix(dark, stone, min(1, max(0, (l.vert.co.z + 0.05) / 0.25)))
                if nz > 0.55 and noise.noise(l.vert.co * 5 + off) > -0.15:
                    c = mix(c, moss, min(1, (nz - 0.55) * 3))
                l[b.col] = (*c, 1)
        b.obj('rock_%d_mesh' % i, Rk, sub=1)

    # glowing mushrooms
    Mu = root('mushrooms')
    stem = mat('mstem', '#efe3cc', 0.7)
    cap = mat('mcap', '#7ff2ef', 0.4, emit='#5ff0ff', estr=1.6)
    dot = mat('mdot', '#f4fffe', 0.4, emit='#e8ffff', estr=2.0)
    b = B()
    for x, y, h, r in ((0, 0, 0.2, 0.085), (0.11, 0.06, 0.13, 0.06), (-0.08, 0.09, 0.1, 0.05), (0.05, -0.1, 0.08, 0.04)):
        lean = R('X', random.uniform(-12, 12)) @ R('Y', random.uniform(-12, 12))
        b.cone(stem, T(x, y, 0) @ lean @ T(0, 0, h / 2), r * 0.38, r * 0.3, h, seg=12)
        cv = b.sphere(cap, T(x, y, 0) @ lean @ T(0, 0, h) @ S(r, r, r * 0.55), seg=18, ring=10)
        for v in cv:
            if v.co.z < (h - 0.0) * 0.98 + 0:
                pass
        for k in range(4):
            a = k * 1.7 + x * 10
            b.sphere(dot, T(x, y, 0) @ lean @ T(math.cos(a) * r * 0.5, math.sin(a) * r * 0.5, h + r * 0.45) @ S(r * 0.13, r * 0.13, r * 0.05), seg=8, ring=6)
    b.obj('mushrooms_mesh', Mu)

    # flowers
    for nm, petal_c, kind in (('flowers_white', '#f5f2ff', 'daisy'), ('flowers_blue', '#8ea8ff', 'bell')):
        Fl = root(nm)
        stemm = mat('fstem', '#4c7a43', 0.8)
        pet = mat('petal_' + kind, petal_c, 0.6, emit=petal_c, estr=0.25, double=True)
        ctr = mat('fcenter', '#f2c94c', 0.5, emit='#f2c94c', estr=0.3)
        b = B()
        for i in range(5):
            a = random.uniform(0, math.tau)
            r = random.uniform(0.02, 0.2)
            x, y, h = math.cos(a) * r, math.sin(a) * r, random.uniform(0.18, 0.36)
            b.cone(stemm, T(x, y, h / 2), 0.008, 0.006, h, seg=6)
            if kind == 'daisy':
                for k in range(10):
                    ang = k / 10 * 360
                    b.sphere(pet, T(x, y, h) @ R('Z', ang) @ T(0.035, 0, 0) @ R('Y', -12) @ S(0.032, 0.011, 0.004), seg=10, ring=6)
                b.sphere(ctr, T(x, y, h + 0.004) @ S(0.018, 0.018, 0.01), seg=12, ring=8)
            else:
                b.cone(pet, T(x, y, h - 0.02) @ R('X', 160), 0.04, 0.012, 0.06, seg=10)
                b.sphere(ctr, T(x, y, h - 0.06) @ S(0.01), seg=8, ring=6)
        b.obj(nm + '_mesh', Fl)

    # stump
    St = root('stump')
    bark = mat('bark', '#ffffff', 0.95)
    b = B()
    barkc, ringc, ringd = lin('#4a3324'), lin('#c09466'), lin('#8a6442')
    vs = b.cone(bark, T(0, 0, 0.18), 0.4, 0.33, 0.36, seg=32)
    for v in vs:
        if v.co.z < 0.35:
            a = math.atan2(v.co.y, v.co.x)
            k = 1 + 0.06 * math.sin(a * 9) + 0.04 * noise.noise(v.co * 6)
            v.co.x *= k
            v.co.y *= k
    for f in {f for v in vs for f in v.link_faces}:
        for l in f.loops:
            p = l.vert.co
            if p.z > 0.355 and f.normal.z > 0.9:
                d = math.hypot(p.x, p.y)
                l[b.col] = (*(ringc if math.sin(d * 70) > -0.3 else ringd), 1)
            else:
                l[b.col] = (*tuple(c * (0.8 + 0.25 * noise.noise(p * 12)) for c in barkc), 1)
    for k in range(5):
        a = k / 5 * math.tau + 0.4
        b.sphere(bark, T(math.cos(a) * 0.36, math.sin(a) * 0.36, 0.03) @ R('Z', math.degrees(a)) @ S(0.2, 0.07, 0.06), color=barkc)
    b.obj('stump_mesh', St)

    # log
    Lg = root('log')
    b = B()
    vs = b.cone(bark, T(0, 0, 0.19) @ R('Y', 90), 0.19, 0.17, 1.6, seg=24)
    for f in {f for v in vs for f in v.link_faces}:
        for l in f.loops:
            p = l.vert.co
            if abs(f.normal.x) > 0.9:
                d = math.hypot(p.y, p.z - 0.19)
                l[b.col] = (*(ringc if math.sin(d * 70) > -0.3 else ringd), 1)
            else:
                c = tuple(c * (0.8 + 0.25 * noise.noise(p * 10)) for c in barkc)
                if p.z > 0.3 and noise.noise(p * 4) > 0:
                    c = mix(c, lin('#4c7d46'), 0.7)
                l[b.col] = (*c, 1)
    b.obj('log_mesh', Lg)

    # foliage helper: fluffy clusters of leaf cards around a core
    leafm = mat('leaf', '#ffffff', 0.8, double=True)
    corem = mat('leafcore', '#ffffff', 0.9)

    def foliage(b, c, rad, n, ll, dk, lt, squash=0.8, seed=0.0):
        core = b.ico(corem, T(*c) @ S(rad * 0.82, rad * 0.82, rad * 0.82 * squash), 1.0, 2,
                     color=mix(dk, lt, 0.12))
        for v in core:
            v.co += (v.co - Vector(c)).normalized() * noise.noise(v.co * 3 + Vector((seed, 0, 0))) * rad * 0.12
        for _ in range(n):
            d = Vector((random.gauss(0, 1), random.gauss(0, 1), abs(random.gauss(0, 1)) * 0.9 - 0.15)).normalized()
            r = rad * (0.78 + 0.28 * random.random())
            base = Vector(c) + Vector((d.x * r, d.y * r, d.z * r * squash))
            out = (d + Vector((random.uniform(-.5, .5), random.uniform(-.5, .5), random.uniform(-.2, .5)))).normalized()
            side = out.cross(Vector((random.uniform(-1, 1), random.uniform(-1, 1), 1))).normalized()
            L = ll * random.uniform(0.7, 1.3)
            pts = [base, base + out * L * 0.5 + Vector((0, 0, -0.08 * L)), base + out * L + Vector((0, 0, -0.25 * L))]
            ws = [L * 0.06, L * 0.24, 0.004]
            up = max(0.0, min(1.0, (base.z - (c[2] - rad)) / (2 * rad * squash)))
            tint = random.uniform(0.8, 1.2)
            warm = random.random() < 0.12
            cb = mix(dk, lt, 0.25 + up * 0.45)
            ct = mix(dk, lt, 0.6 + up * 0.5)
            if warm:
                ct = mix(ct, lin('#c9b24e'), 0.5)
            cols = [tuple(x * tint for x in cb), tuple(x * tint for x in mix(cb, ct, 0.6)), tuple(x * tint for x in ct)]
            b.strip(leafm, pts, ws, [side] * 3, cols)

    # bush
    Bu = root('bush')
    b = B()
    dk, lt = lin('#0f2a1c'), lin('#5c9a55')
    foliage(b, (0, 0, 0.5), 0.5, 260, 0.2, dk, lt, 0.85, 1.0)
    for k in range(4):
        a = k / 4 * math.tau + 0.5
        foliage(b, (math.cos(a) * 0.42, math.sin(a) * 0.42, 0.32), 0.3, 110, 0.16, dk, lt, 0.85, k + 2.0)
    for k in range(7):
        a = random.uniform(0, math.tau)
        rr = random.uniform(0.25, 0.6)
        b.sphere(mat('berry', '#e8566f', 0.35, emit='#ff6f8a', estr=0.4), T(math.cos(a) * rr, math.sin(a) * rr, 0.5 + random.uniform(-.1, .35)) @ S(0.035), seg=10, ring=6)
    b.obj('bush_mesh', Bu)

    # tree (border)
    Tr = root('tree')
    b = B()
    trunk = b.cone(bark, T(0, 0, 1.3), 0.3, 0.14, 2.6, seg=16, color=lin('#3b2a20'))
    for v in trunk:
        v.co.x += noise.noise(v.co * 1.5) * 0.06
    for k in range(4):
        a = k / 4 * math.tau
        b.sphere(bark, T(math.cos(a) * 0.3, math.sin(a) * 0.3, 0.06) @ R('Z', math.degrees(a)) @ S(0.35, 0.09, 0.08), color=lin('#3b2a20'))
    dk, lt = lin('#0b2420'), lin('#3f7b62')
    for k, (x, y, z, r) in enumerate(((0, 0, 3.0, 1.15), (0.7, 0.3, 2.55, 0.8), (-0.6, 0.4, 2.7, 0.85), (0.1, -0.7, 2.6, 0.8), (0.1, 0.1, 3.75, 0.75))):
        foliage(b, (x, y, z), r, 300, 0.42, dk, lt, 0.8, k * 3.0)
    b.obj('tree_mesh', Tr)

    # lily pads + lotus
    Li = root('lilypad')
    padm = mat('pad', '#ffffff', 0.5)
    lotus = mat('lotus', '#ffb3cf', 0.5, emit='#ff9cc4', estr=0.5, double=True)
    b = B()
    for k, (x, y, r) in enumerate(((0, 0, 0.3), (0.45, 0.2, 0.22), (-0.2, 0.42, 0.18))):
        bm = b.bm
        c = bm.verts.new((x, y, 0.01))
        ring = []
        for i in range(25):
            a = 0.35 + i / 24 * (math.tau - 0.35)
            ring.append(bm.verts.new((x + math.cos(a) * r, y + math.sin(a) * r, 0.01)))
        for i in range(24):
            f = bm.faces.new((c, ring[i], ring[i + 1]))
            f.material_index = b.mi(padm)
            for l in f.loops:
                d = (l.vert.co.xy - Vector((x, y))).length / r
                l[b.col] = (*mix(lin('#2f6b39'), lin('#58a052'), d), 1)
        if k == 0:
            for i in range(8):
                b.sphere(lotus, T(x, y, 0.06) @ R('Z', i * 45) @ T(0.05, 0, 0.0) @ R('Y', -45) @ S(0.06, 0.03, 0.012), seg=10, ring=6)
            b.sphere(MATS['fcenter'], T(x, y, 0.07) @ S(0.025, 0.025, 0.015))
    b.obj('lilypad_mesh', Li, smooth=True)


build_kid()
build_frog()
build_moth()
build_firefly()
build_veg()

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True,
                          export_colors=True, export_normals=True, export_texcoords=False,
                          export_materials='EXPORT', use_selection=False)
print('EXPORTED', OUT)
