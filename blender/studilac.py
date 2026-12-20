import bpy, bmesh, numpy as np, math, sys
from mathutils import Vector
OUT = '/home/claude/book/stu/'
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.use_denoising = True
    sc.cycles.device = 'CPU'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.86, 0.84, 0.81, 1); bg.inputs[1].default_value = 0.55
    return sc
def mesh(name, V, F, mat, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F]); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    ob.data.materials.append(mat); return ob
def grid_faces(nh, na, closed=True):
    F = []
    for i in range(nh - 1):
        for j in range(na if closed else na - 1):
            a = i * na + j; b = i * na + (j + 1) % na; F.append((a, b, b + na, a + na))
    return F
def mat(name, col, rough=0.4, sss=0.0, metal=0.0, emit=None, es=0.0, coat=0.0, trans=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (0.9, 0.5, 0.4); b.inputs['Subsurface Scale'].default_value = 0.05
    if coat: b.inputs['Coat Weight'].default_value = coat
    if trans: b.inputs['Transmission Weight'].default_value = trans
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = es
    return m
def lathe(name, rfun, h, nh, na, m, z0=0.0, cap=True):
    V = []
    for i in range(nh):
        t = i / (nh - 1)
        for j in range(na):
            a = 2 * math.pi * j / na; r = rfun(t, a); V.append((r * math.cos(a), r * math.sin(a), z0 + t * h))
    F = grid_faces(nh, na)
    if cap:
        V.append((0, 0, z0)); c0 = len(V) - 1; V.append((0, 0, z0 + h)); c1 = len(V) - 1
        for j in range(na): F.append((c0, (j + 1) % na, j)); F.append((c1, (nh - 1) * na + j, (nh - 1) * na + (j + 1) % na))
    return mesh(name, V, F, m)
def subsurf(ob, lv=2):
    md = ob.modifiers.new('s', 'SUBSURF'); md.levels = lv; md.render_levels = lv
def light(kind, loc, energy, size=1, rot=(0, 0, 0), col=(1, 1, 1)):
    d = bpy.data.lights.new(kind, kind); d.energy = energy; d.color = col
    if kind == 'AREA': d.size = size
    o = bpy.data.objects.new(kind, d); o.location = loc; o.rotation_euler = rot; bpy.context.collection.objects.link(o); return o
def camera(loc, look, lens=50):
    c = bpy.data.cameras.new('c'); c.lens = lens; o = bpy.data.objects.new('cam', c); o.location = loc
    d = Vector(look) - Vector(loc); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); bpy.context.scene.camera = o
    c.dof.use_dof = True; c.dof.focus_distance = d.length; c.dof.aperture_fstop = 4.0; return o
def floor(m):
    V = [(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)]; return mesh('floor', V, [(0, 1, 2, 3)], m, False)
def render(path, w, h):
    sc = bpy.context.scene; sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.filepath = path; bpy.ops.render.render(write_still=True)

# ---------------- sound forms: a melody becomes a profile; the style sets the skin
rng = np.random.default_rng(7)
def melody(n, seed):
    r = np.random.default_rng(seed); notes = r.choice([0, 2, 4, 7, 9, 12, 14], n); vel = 0.5 + 0.5 * r.random(n); return notes, vel
def form_r(notes, vel, style, base=0.11):
    n = len(notes)
    def rf(t, a):
        k = t * (n - 1); i = int(min(n - 2, k)); f = k - i; f = f * f * (3 - 2 * f)
        v = (notes[i] * (1 - f) + notes[i + 1] * f) / 14; e = vel[i] * (1 - f) + vel[i + 1] * f
        prof = base * (0.45 + 0.9 * math.sin(math.pi * min(1, t * 1.05)) ** 0.8) * (0.7 + 0.5 * v * e)
        if t > 0.96: prof *= max(0.05, (1 - t) / 0.04) ** 0.5
        if style == 'ribbed': prof *= 1 + 0.06 * math.sin(a * 14) * (0.4 + e)
        elif style == 'spiky': prof *= 1 + 0.22 * max(0, math.sin(a * 9 + t * 6)) ** 6 * (0.3 + e)
        elif style == 'organic': prof *= 1 + 0.08 * math.sin(a * 3 + t * 9) + 0.05 * math.sin(a * 5 - t * 13)
        else: prof *= 1 + 0.02 * math.sin(a * 2 + t * 4)
        return prof
    return rf

def scene_forms():
    reset()
    paper = mat('paper', (0.78, 0.75, 0.71), 0.85); floor(paper)
    glaze = [mat('g1', (0.86, 0.80, 0.74), 0.22, sss=0.25, coat=0.6), mat('g2', (0.55, 0.62, 0.70), 0.18, sss=0.2, coat=0.7), mat('g3', (0.78, 0.45, 0.38), 0.3, sss=0.25, coat=0.5), mat('g4', (0.92, 0.90, 0.86), 0.12, sss=0.3, coat=0.8)]
    plinth = mat('pl', (0.9, 0.88, 0.85), 0.6)
    styles = [('organic', 3, 0.42), ('ribbed', 11, 0.34), ('spiky', 5, 0.38), ('smooth', 21, 0.3)]
    for k, (st, seed, h) in enumerate(styles):
        x = (k - 1.5) * 0.36; nt, vl = melody(9, seed)
        p = lathe('pl%d' % k, lambda t, a: 0.12, 0.04, 2, 48, plinth); p.location = (x, 0, 0)
        o = lathe('f%d' % k, form_r(nt, vl, st), h, 90, 96, glaze[k], z0=0.04); o.location = (x, 0, 0); subsurf(o, 1)
        o.rotation_euler = (0, 0, k * 0.7)
    light('AREA', (-1.2, -1.6, 2.2), 260, 2.2, (0.7, 0, -0.6), (1, 0.95, 0.88)); light('AREA', (1.6, 0.6, 1.2), 90, 1.5, (1.2, 0, 2.0), (0.85, 0.9, 1))
    light('AREA', (0, 1.8, 1.6), 120, 2, (-1.0, 0, 3.14))
    camera((0.0, -2.35, 0.62), (0, 0, 0.2), 58); render(OUT + 'forms_row.png', 2400, 1500)
    camera((0.32, -0.95, 0.48), (-0.18, 0, 0.24), 85); bpy.context.scene.camera.data.dof.aperture_fstop = 2.2; render(OUT + 'forms_close.png', 1400, 1900)

# ---------------- the object: a tall standing instrument, screen in the middle, speakers on the sides
def scene_object():
    reset()
    paper = mat('paper', (0.80, 0.77, 0.73), 0.9); floor(paper)
    shell = mat('shell', (0.90, 0.88, 0.85), 0.32, sss=0.08, coat=0.4)
    dark = mat('dark', (0.04, 0.04, 0.045), 0.25, coat=0.5)
    grille = mat('grille', (0.62, 0.58, 0.53), 0.5, metal=0.3)
    ring = mat('ring', (1, 0.8, 0.6), 0.3, emit=(1.0, 0.72, 0.5), es=6)
    # body: a soft stele, wider at the base, rounded section
    def body(t, a):
        w = 0.30 * (1.0 - 0.18 * t) * (1 + 0.04 * math.sin(math.pi * t)); d = 0.17 * (1 - 0.25 * t)
        c, s = math.cos(a), math.sin(a); p = 4.0
        r = (abs(c / w) ** p + abs(s / d) ** p) ** (-1 / p)
        return r * (1 if t < 0.97 else max(0.2, (1 - t) / 0.03) ** 0.4)
    b = lathe('body', body, 1.42, 80, 128, shell); subsurf(b, 2)
    # screen: dark glass with a glowing sound-form on it
    scr = bpy.data.objects.new('scr', bpy.data.meshes.new('scr')); bpy.context.collection.objects.link(scr)
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5); bm.to_mesh(scr.data); bm.free()
    scr.scale = (0.30, 0.42, 1); scr.rotation_euler = (math.pi / 2, 0, 0); scr.location = (0, -0.172, 0.86); scr.data.materials.append(dark)
    # the form on screen (a small glowing vessel)
    em = mat('em', (0.6, 0.8, 1), 0.4, emit=(0.55, 0.78, 1.0), es=3.5)
    nt, vl = melody(9, 3); f = lathe('onscreen', form_r(nt, vl, 'organic', 0.05), 0.22, 50, 48, em, z0=0.0); f.location = (0, -0.20, 0.74); f.scale = (1, 0.25, 1)
    # light ring around the screen
    rv = []; rf = []; N = 96
    for i in range(N):
        a = 2 * math.pi * i / N
        for j in range(8):
            b2 = 2 * math.pi * j / 8; R = 0.205 + 0.006 * math.cos(b2)
            rv.append((R * math.cos(a) * 0.82, -0.176 - 0.006 * math.sin(b2), 0.86 + R * math.sin(a) * 1.18))
    for i in range(N):
        for j in range(8): a0 = i * 8 + j; rf.append((a0, i * 8 + (j + 1) % 8, ((i + 1) % N) * 8 + (j + 1) % 8, ((i + 1) % N) * 8 + j))
    mesh('ring', rv, rf, ring)
    # camera eye
    eye = lathe('eye', lambda t, a: 0.028 * math.sin(math.pi * max(0.02, t)) ** 0.5, 0.03, 12, 32, dark); eye.rotation_euler = (math.pi / 2, 0, 0); eye.location = (0, -0.145, 1.21)
    # speakers: pods on both sides, perforated fronts
    for sx in (-1, 1):
        pod = lathe('pod', lambda t, a: 0.11 * math.sin(math.pi * max(0.03, t)) ** 0.6, 0.12, 24, 48, shell); pod.rotation_euler = (math.pi / 2, 0, 0); pod.location = (sx * 0.245, -0.06, 0.72); pod.scale = (1, 1.9, 1); subsurf(pod, 1)
        g = lathe('gr', lambda t, a: 0.095, 0.004, 2, 48, grille); g.rotation_euler = (math.pi / 2, 0, 0); g.location = (sx * 0.245, -0.165, 0.72); g.scale = (1, 1.9, 1)
        for k in range(70):
            rr = 0.085 * math.sqrt(k / 70); aa = k * 2.39996
            h = lathe('h', lambda t, a: 0.0055, 0.004, 2, 10, dark); h.rotation_euler = (math.pi / 2, 0, 0); h.location = (sx * 0.245 + rr * math.cos(aa), -0.168, 0.72 + 1.9 * rr * math.sin(aa))
    # token slot
    slot = lathe('slot', lambda t, a: 0.05, 0.01, 2, 32, dark); slot.rotation_euler = (math.pi / 2, 0, 0); slot.location = (0, -0.16, 0.34); slot.scale = (1.4, 0.18, 1)
    # three printed tokens on the floor
    gl = mat('tok', (0.88, 0.84, 0.78), 0.25, sss=0.3, coat=0.6)
    for k, st in enumerate(['organic', 'ribbed', 'spiky']):
        nt, vl = melody(9, 30 + k); o = lathe('tok%d' % k, form_r(nt, vl, st, 0.028), 0.09, 50, 64, gl); o.location = (0.42 + 0.09 * k, -0.32 + 0.05 * k, 0)
    light('AREA', (-1.4, -1.9, 2.4), 420, 2.4, (0.7, 0, -0.6), (1, 0.95, 0.88)); light('AREA', (1.8, -0.4, 1.4), 140, 1.6, (1.2, 0, 1.8), (0.85, 0.9, 1)); light('AREA', (0, 1.5, 2.0), 160, 2, (-0.9, 0, 3.14))
    camera((0.95, -2.6, 1.05), (0.05, 0, 0.72), 50); render(OUT + "object.png", 1300, 1840)
    camera((0.0, -0.95, 0.88), (0, 0, 0.82), 50); bpy.context.scene.camera.data.dof.aperture_fstop = 2.8; render(OUT + "object_front.png", 1800, 1130)

which = sys.argv[-1]
if which in ('forms', 'all'): scene_forms()
if which in ('object', 'all'): scene_object()
