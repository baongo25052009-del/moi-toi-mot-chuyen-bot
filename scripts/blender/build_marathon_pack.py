"""
Blender 4.0.2 Headless Procedural 3D Asset Studio Pack (100% Free / 0 VND)
==========================================================================
Generates 11 sculpted, beveled, vertex-AO-shaded, textured .glb assets for
"Mỗi Tối Một Chuyện" (Remotion + Three.js 2.5D pipeline):

  public/models/prize_table.glb      -- Sculpted award table w/ pleated royal-red cloth, gold trim & oak top (y=0.80m exact!)
  public/models/briefcase_silver.glb -- Rimowa-style ribbed aluminum briefcase w/ brass latches & leather handle (y=0.00m exact!)
  public/models/trophy_gold.glb      -- Champion gold chalice on tiered walnut plinth w/ scrolled twin handles
  public/models/marathon_arch.glb    -- Cross-braced aluminum lattice truss arch w/ LED race clock & crisp VN banner texture
  public/models/grandstand_pro.glb   -- Tiered stadium grandstand w/ multicolored contoured seats & striped awning canopy
  public/models/barricade_pro.glb    -- Tubular steel crowd barrier w/ chevron marathon sponsor vinyl skirt
  public/models/police_cruiser.glb   -- Sculpted patrol sedan w/ recessed cabin, alloy rims, headlights & red/blue lightbar
  public/models/tree_stylized.glb    -- Tapered root-flared trunk, forked boughs & 6 layered painted canopy puffs
  public/models/shophouse_vn.glb     -- Upgraded VN shophouse w/ warm cafe interior, striped awning, shutters, balcony & terracotta roof
  public/models/water_station.glb    -- Peaked marathon hydration pop-up tent w/ blue cloth table & paper water cups
  public/models/streetlamp_pro.glb   -- Cast-iron boulevard lamppost w/ curved gooseneck arm & glowing warm lantern globe

Run headless (CPU-only, ~10-20s total):
    blender --background --python scripts/blender/build_marathon_pack.py
"""
import math
import os
import sys
import tempfile
import bpy
import bmesh

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(REPO, "public", "models")
TEX_DIR = os.path.join(tempfile.gettempdir(), "blender_marathon_tex")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)


def find_vn_font():
    candidates = [
        os.path.join(REPO, "public", "fonts", "BeVietnamPro-ExtraBold.ttf"),
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ]
    for p in candidates:
        if os.path.exists(p):
            return p
    return None


def make_banner_png(filename, size, bg, border, title, subtitle=None, stripes=False):
    path = os.path.join(TEX_DIR, filename)
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        return None
    w, h = size
    img = Image.new("RGBA", (w, h), bg)
    draw = ImageDraw.Draw(img)
    if stripes:
        sw = max(24, w // 18)
        for x in range(-h, w + h, sw * 2):
            draw.polygon([(x, 0), (x + sw, 0), (x + sw - h // 2, h), (x - h // 2, h)], fill=(255, 255, 255, 240))
    if border:
        draw.rectangle([8, 8, w - 9, h - 9], outline=border, width=10)
    font_path = find_vn_font()
    f_big = ImageFont.truetype(font_path, int(h * (0.44 if not subtitle else 0.34))) if font_path else ImageFont.load_default()
    if subtitle:
        f_sm = ImageFont.truetype(font_path, int(h * 0.19)) if font_path else ImageFont.load_default()
        draw.text((w // 2, int(h * 0.36)), title, font=f_big, fill=(255, 243, 148, 255), anchor="mm", stroke_width=3, stroke_fill=(28, 16, 12, 255))
        draw.text((w // 2, int(h * 0.72)), subtitle, font=f_sm, fill=(255, 255, 255, 255), anchor="mm", stroke_width=2, stroke_fill=(28, 16, 12, 255))
    elif title:
        draw.text((w // 2, h // 2), title, font=f_big, fill=(255, 242, 130, 255), anchor="mm", stroke_width=4, stroke_fill=(32, 14, 14, 255))
    img.save(path, "PNG")
    return path


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.0, roughness=0.55, emission=0.0, tex_path=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission > 0:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = emission
    if tex_path and os.path.exists(tex_path):
        img = bpy.data.images.load(tex_path)
        try:
            img.pack()
        except Exception:
            pass
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if emission > 0:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    return mat


def apply_bevel(obj, width=0.025, segments=2):
    if width <= 0:
        return obj
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def shade_smooth(obj):
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_box(name, size, loc, mat, bevel=0.02, segments=2, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        apply_bevel(obj, bevel, segments)
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, r, depth, loc, mat, verts=16, rot=(0, 0, 0), bevel=0.0, r_top=None):
    if r_top is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r_top, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        apply_bevel(obj, bevel, 1)
    shade_smooth(obj)
    obj.data.materials.append(mat)
    return obj


def add_uv_plane(name, width, height, loc, mat, rot=(math.radians(90), 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (width, height, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    obj.data.materials.append(mat)
    return obj


def add_beam(name, p0, p1, radius, mat, verts=8):
    dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    if length < 1e-4:
        return None
    mx, my, mz = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=length, location=(mx, my, mz))
    obj = bpy.context.active_object
    obj.name = name
    from mathutils import Vector
    vec = Vector((dx, dy, dz)).normalized()
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(vec)
    obj.rotation_mode = "XYZ"
    shade_smooth(obj)
    obj.data.materials.append(mat)
    return obj


def export_glb(name):
    # Apply subtle ground-contact AO vertex gradient (only gentle darkening near z=0 for non-textured meshes)
    out = os.path.join(OUT_DIR, f"{name}.glb")
    zs = []
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            for v in obj.data.vertices:
                zs.append((obj.matrix_world @ v.co).z)
    zmin = min(zs) if zs else 0.0
    zmax = max(zs) if zs else 1.0
    span = max(0.25, zmax - zmin)
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        has_tex = any(
            m and m.use_nodes and any(n.type == "TEX_IMAGE" for n in m.node_tree.nodes)
            for m in obj.data.materials
        )
        has_emit = any(
            m and m.use_nodes and m.node_tree.nodes.get("Principled BSDF")
            and m.node_tree.nodes.get("Principled BSDF").inputs["Emission Strength"].default_value > 0.3
            for m in obj.data.materials
        )
        if has_tex or has_emit:
            continue
        mesh = obj.data
        ca = mesh.color_attributes.get("Col") or mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
        mw = obj.matrix_world
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi = mesh.loops[li].vertex_index
                wz = (mw @ mesh.vertices[vi].co).z
                u = max(0.0, min(1.0, (wz - zmin) / span))
                ao = 0.78 + 0.22 * math.sqrt(u)
                ca.data[li].color = (ao * 0.96, ao * 0.95, ao, 1.0)

    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_materials="EXPORT",
    )
    kb = os.path.getsize(out) / 1024.0
    print(f"Exported {name}.glb ({kb:.1f} KB)")


# ============================================================ 1. Sculpted Marathon Prize Table (EXACT top z = 0.800m!)
def build_prize_table():
    clear_scene()
    m_wood = make_mat("TableOak", (0.56, 0.35, 0.19, 1.0), roughness=0.46)
    m_dark_wood = make_mat("TableWalnut", (0.31, 0.19, 0.11, 1.0), roughness=0.52)
    m_brass = make_mat("BrassCap", (0.92, 0.72, 0.24, 1.0), metallic=0.88, roughness=0.22)
    m_velvet = make_mat("VelvetCrimson", (0.76, 0.11, 0.16, 1.0), roughness=0.82)
    m_velvet_dk = make_mat("VelvetDeep", (0.56, 0.07, 0.12, 1.0), roughness=0.85)
    m_gold_trim = make_mat("GoldSatin", (0.95, 0.78, 0.28, 1.0), metallic=0.65, roughness=0.30)

    # 4 sturdy turned wooden legs w/ brass foot ferrules seated at z=0.000
    for sx in (-0.78, 0.78):
        for sy in (-0.34, 0.34):
            add_cyl(f"Leg_{sx}_{sy}", 0.048, 0.72, (sx, sy, 0.36), m_dark_wood, verts=12)
            add_cyl(f"Foot_{sx}_{sy}", 0.056, 0.08, (sx, sy, 0.04), m_brass, verts=12)

    # Lower stretcher frame
    add_box("StretcherB", (1.56, 0.055, 0.055), (0, 0.34, 0.18), m_dark_wood, 0.01)
    add_box("StretcherF", (1.56, 0.055, 0.055), (0, -0.34, 0.18), m_dark_wood, 0.01)
    add_box("StretcherL", (0.055, 0.68, 0.055), (-0.78, 0, 0.18), m_dark_wood, 0.01)
    add_box("StretcherR", (0.055, 0.68, 0.055), (0.78, 0, 0.18), m_dark_wood, 0.01)

    # Solid beveled oak apron + EXACT top slab (top face = 0.76 + 0.04 = 0.800m EXACT!)
    add_box("Apron", (1.64, 0.76, 0.12), (0, 0, 0.69), m_wood, 0.018)
    add_box("TopSlab", (1.84, 0.92, 0.08), (0, 0, 0.76), m_wood, 0.022, segments=3)

    # Pleated crimson velvet tablecloth skirt + gold satin border trim (wraps cleanly beneath oak rim)
    add_box("ClothBody", (1.76, 0.88, 0.56), (0, 0, 0.44), m_velvet, 0.025)
    for i in range(9):
        px = -0.76 + i * 0.19
        mat_p = m_velvet_dk if i % 2 else m_velvet
        add_cyl(f"PleatF_{i}", 0.058, 0.54, (px, -0.44, 0.44), mat_p, verts=10)
        add_cyl(f"PleatB_{i}", 0.058, 0.54, (px, 0.44, 0.44), mat_p, verts=10)
    # Gold satin skirt hem & front award runner banner
    add_box("GoldHem", (1.81, 0.94, 0.055), (0, 0, 0.175), m_gold_trim, 0.012)
    add_box("GoldTopTrim", (1.85, 0.94, 0.024), (0, 0, 0.72), m_gold_trim, 0.008)
    # Slightly raised emerald/royal cloth runner strip flush with 0.800m top!
    add_box("RunnerTop", (0.72, 0.924, 0.006), (0, 0, 0.799), m_velvet, 0.002)
    add_box("RunnerFront", (0.72, 0.04, 0.62), (0, -0.462, 0.48), m_velvet, 0.012)
    add_box("RunnerFrontGold", (0.78, 0.03, 0.06), (0, -0.468, 0.18), m_gold_trim, 0.008)
    export_glb("prize_table")


# ============================================================ 2. Sculpted Rimowa-Style Ribbed Silver Briefcase
def build_briefcase_silver():
    clear_scene()
    m_alu = make_mat("BrushedAluminum", (0.82, 0.85, 0.90, 1.0), metallic=0.88, roughness=0.22)
    m_rib = make_mat("RibHighlight", (0.91, 0.93, 0.96, 1.0), metallic=0.92, roughness=0.18)
    m_chrome = make_mat("ChromeTrim", (0.30, 0.34, 0.42, 1.0), metallic=0.85, roughness=0.28)
    m_brass = make_mat("BrassLatch", (0.96, 0.77, 0.22, 1.0), metallic=0.90, roughness=0.18)
    m_leather = make_mat("HandleLeather", (0.11, 0.11, 0.14, 1.0), roughness=0.62)

    # 4 rubber feet sitting flush at z=0.000
    for sx in (-0.21, 0.21):
        for sy in (-0.06, 0.06):
            add_cyl(f"Foot_{sx}_{sy}", 0.018, 0.022, (sx, sy, 0.011), m_leather, verts=10)

    # Main chamfered aluminum clamshell body (0.56 x 0.17 x 0.36, bottom = 0.020)
    add_box("CaseShell", (0.56, 0.17, 0.36), (0, 0, 0.20), m_alu, bevel=0.032, segments=3)
    # Center dark-chrome valence gasket seam
    add_box("ValenceSeam", (0.566, 0.018, 0.366), (0, 0, 0.20), m_chrome, bevel=0.005)

    # 7 vertical embossed Rimowa structural ribs on front (-Y) and back (+Y)
    for i in range(7):
        rx = -0.21 + i * 0.07
        add_box(f"RibF_{i}", (0.022, 0.016, 0.30), (rx, -0.088, 0.20), m_rib, bevel=0.006, segments=2)
        add_box(f"RibB_{i}", (0.022, 0.016, 0.30), (rx, 0.088, 0.20), m_rib, bevel=0.006, segments=2)

    # 8 protective dark-chrome corner bumpers
    for sx in (-0.258, 0.258):
        for sy in (-0.072, 0.072):
            for sz in (0.044, 0.356):
                add_box(f"Corner_{sx}_{sy}_{sz}", (0.056, 0.048, 0.056), (sx, sy, sz), m_chrome, bevel=0.012, segments=2)

    # Twin gold/brass combination latches on top edge
    for lx in (-0.15, 0.15):
        add_box(f"LatchBase_{lx}", (0.072, 0.188, 0.046), (lx, 0, 0.365), m_brass, bevel=0.008)
        add_box(f"LatchKey_{lx}", (0.022, 0.194, 0.020), (lx, 0, 0.365), m_chrome, bevel=0.004)

    # Ergonomic curved carrying handle & mounts on top
    add_box("MountL", (0.036, 0.042, 0.045), (-0.082, 0, 0.398), m_chrome, bevel=0.008)
    add_box("MountR", (0.036, 0.042, 0.045), (0.082, 0, 0.398), m_chrome, bevel=0.008)
    add_box("Grip", (0.18, 0.038, 0.032), (0, 0, 0.422), m_leather, bevel=0.014, segments=3)
    export_glb("briefcase_silver")


# ============================================================ 3. Sculpted Gold Champion Trophy
def build_trophy_gold():
    clear_scene()
    m_gold = make_mat("TrophyGold", (1.0, 0.80, 0.18, 1.0), metallic=0.95, roughness=0.14)
    m_walnut = make_mat("PlinthWalnut", (0.24, 0.14, 0.09, 1.0), roughness=0.40)
    m_plaque = make_mat("GoldPlaque", (0.98, 0.84, 0.36, 1.0), metallic=0.88, roughness=0.20)

    # Tiered walnut plinth
    add_box("Base1", (0.26, 0.22, 0.06), (0, 0, 0.03), m_walnut, 0.01)
    add_box("Base2", (0.20, 0.18, 0.08), (0, 0, 0.10), m_walnut, 0.01)
    add_box("Plaque", (0.13, 0.012, 0.045), (0, -0.094, 0.10), m_plaque, 0.003)

    # Pedestal collar + fluted stem + chalice bowl
    add_cyl("Collar1", 0.072, 0.036, (0, 0, 0.158), m_gold, verts=20)
    add_cyl("Stem", 0.028, 0.11, (0, 0, 0.23), m_gold, verts=16, r_top=0.042)
    add_cyl("BowlLower", 0.055, 0.08, (0, 0, 0.32), m_gold, verts=24, r_top=0.115)
    add_cyl("BowlUpper", 0.115, 0.14, (0, 0, 0.43), m_gold, verts=24, r_top=0.148)
    add_cyl("LipRim", 0.155, 0.022, (0, 0, 0.502), m_gold, verts=24, bevel=0.006)

    # Scrolled twin tubular handles (angled segmented arcs)
    for sx in (-1, 1):
        pts = [
            (sx * 0.13, 0, 0.46),
            (sx * 0.20, 0, 0.45),
            (sx * 0.21, 0, 0.38),
            (sx * 0.16, 0, 0.32),
            (sx * 0.09, 0, 0.31),
        ]
        for i in range(len(pts) - 1):
            add_beam(f"Handle_{sx}_{i}", pts[i], pts[i + 1], 0.016, m_gold, verts=10)
    export_glb("trophy_gold")


# ============================================================ 4. Curved Truss Marathon Start/Finish Arch
def build_marathon_arch():
    clear_scene()
    m_truss = make_mat("ArchSteel", (0.86, 0.89, 0.93, 1.0), metallic=0.80, roughness=0.28)
    m_base = make_mat("BallastConcrete", (0.45, 0.47, 0.54, 1.0), roughness=0.85)
    m_red = make_mat("ArchRed", (0.86, 0.14, 0.18, 1.0), roughness=0.45)
    m_blue = make_mat("ArchBlue", (0.12, 0.32, 0.72, 1.0), roughness=0.42)
    m_clock = make_mat("ClockBox", (0.10, 0.12, 0.16, 1.0), roughness=0.40)
    banner_png = make_banner_png(
        "marathon_arch_vn.png", (1024, 224),
        bg=(205, 28, 36, 255), border=(255, 214, 70, 255),
        title="GIẢI MARATHON THÀNH PHỐ", subtitle="XUẤT PHÁT  •  42.195 KM  •  VỀ ĐÍCH",
    )
    clock_png = make_banner_png(
        "race_clock.png", (384, 128),
        bg=(16, 20, 28, 255), border=(239, 68, 68, 255),
        title="01:59:42",
    )
    m_banner = make_mat("BannerVN", (0.85, 0.14, 0.18, 1.0), roughness=0.55, tex_path=banner_png)
    m_led = make_mat("ClockLED", (0.98, 0.25, 0.25, 1.0), emission=1.8, tex_path=clock_png)

    half_x = 4.6
    h_top = 5.4
    for sx in (-half_x, half_x):
        # Concrete ballast plinth
        add_box(f"Base_{sx}", (1.35, 1.35, 0.44), (sx, 0, 0.22), m_base, 0.04)
        # 4 vertical truss posts
        offs = [(-0.28, -0.28), (0.28, -0.28), (-0.28, 0.28), (0.28, 0.28)]
        for ox, oy in offs:
            add_cyl(f"Post_{sx}_{ox}_{oy}", 0.055, h_top, (sx + ox, oy, 0.44 + h_top * 0.5), m_truss, verts=8)
        # Horizontal & diagonal X-bracing rings
        for k in range(6):
            z0 = 0.44 + k * (h_top / 6.0)
            z1 = 0.44 + (k + 1) * (h_top / 6.0)
            add_beam(f"HB_f_{sx}_{k}", (sx - 0.28, -0.28, z1), (sx + 0.28, -0.28, z1), 0.032, m_truss)
            add_beam(f"HB_b_{sx}_{k}", (sx - 0.28, 0.28, z1), (sx + 0.28, 0.28, z1), 0.032, m_truss)
            add_beam(f"XD1_{sx}_{k}", (sx - 0.28, -0.28, z0), (sx + 0.28, -0.28, z1), 0.025, m_truss)
            add_beam(f"XD2_{sx}_{k}", (sx + 0.28, -0.28, z0), (sx - 0.28, -0.28, z1), 0.025, m_truss)
        # Red/blue sponsor sleeve wrap
        add_box(f"TowerWrap_{sx}", (0.76, 0.76, 1.35), (sx, 0, 1.15), m_blue if sx < 0 else m_red, 0.03)

    # Overhead truss span + curved roof canopy
    add_box("TopBeamHousing", (9.9, 1.15, 1.56), (0, 0, 5.55), m_red, 0.06, segments=2)
    add_box("RoofCapBlue", (10.3, 1.48, 0.24), (0, 0, 6.42), m_blue, 0.05)
    add_box("SideTrimL", (0.38, 1.24, 1.66), (-4.96, 0, 5.55), m_blue, 0.04)
    add_box("SideTrimR", (0.38, 1.24, 1.66), (4.96, 0, 5.55), m_blue, 0.04)

    # High-res Vietnamese banner textures on front (-Y) and back (+Y)
    add_uv_plane("BannerFront", 9.3, 1.38, (0, -0.59, 5.55), m_banner, rot=(math.radians(90), 0, 0))
    add_uv_plane("BannerBack", 9.3, 1.38, (0, 0.59, 5.55), m_banner, rot=(math.radians(90), 0, math.radians(180)))

    # Digital LED race clock mounted centered beneath arch
    add_box("ClockFrame", (2.1, 0.28, 0.68), (0, -0.25, 4.46), m_clock, 0.03)
    add_uv_plane("ClockFace", 1.94, 0.56, (0, -0.40, 4.46), m_led, rot=(math.radians(90), 0, 0))
    export_glb("marathon_arch")


# ============================================================ 5. Tiered Stadium Grandstand w/ Seats & Canopy
def build_grandstand_pro():
    clear_scene()
    m_conc = make_mat("StandConcrete", (0.64, 0.66, 0.72, 1.0), roughness=0.80)
    m_steel = make_mat("StandSteel", (0.20, 0.25, 0.34, 1.0), metallic=0.72, roughness=0.36)
    m_roof_r = make_mat("AwningRed", (0.82, 0.17, 0.20, 1.0), roughness=0.50)
    m_roof_w = make_mat("AwningCream", (0.95, 0.93, 0.88, 1.0), roughness=0.55)
    seat_mats = [
        make_mat("SeatRed", (0.84, 0.16, 0.22, 1.0), roughness=0.45),
        make_mat("SeatBlue", (0.14, 0.36, 0.78, 1.0), roughness=0.45),
        make_mat("SeatGold", (0.92, 0.72, 0.14, 1.0), roughness=0.45),
        make_mat("SeatGreen", (0.12, 0.60, 0.36, 1.0), roughness=0.45),
    ]
    # Concrete base slab + 5 stepped spectator tiers
    for row in range(5):
        y = -1.6 + row * 0.72
        z_h = 0.55 + row * 0.56
        add_box(f"Tier_{row}", (11.2, 0.74, z_h), (0, y, z_h * 0.5), m_conc, 0.025)
        # Individual contoured stadium seats per row
        sm = seat_mats[row % len(seat_mats)]
        for col in range(14):
            sx = -4.95 + col * 0.76
            add_box(f"Seat_{row}_{col}", (0.50, 0.38, 0.10), (sx, y - 0.06, z_h + 0.05), sm, 0.02)
            add_box(f"Back_{row}_{col}", (0.50, 0.09, 0.38), (sx, y + 0.14, z_h + 0.24), sm, 0.02)
    # Front handrail & side walls
    add_box("FrontWall", (11.3, 0.20, 0.95), (0, -2.02, 0.48), m_conc, 0.02)
    add_beam("FrontRail", (-5.5, -2.02, 1.12), (5.5, -2.02, 1.12), 0.045, m_steel)
    for sx in (-5.5, 5.5):
        add_box(f"SideGuard_{sx}", (0.18, 4.0, 1.6), (sx, -0.08, 1.8), m_steel, 0.02)
    # Canopy steel columns + sloped striped red-cream awning roof
    for cx in (-5.2, -1.75, 1.75, 5.2):
        add_cyl(f"ColBack_{cx}", 0.11, 5.3, (cx, 1.85, 2.65), m_steel, verts=10)
        add_beam(f"Rafter_{cx}", (cx, 1.95, 5.25), (cx, -2.2, 4.65), 0.08, m_steel)
    for i in range(12):
        sx = -5.5 + i * 1.0
        add_box(
            f"Stripe_{i}", (1.02, 4.7, 0.16), (sx, -0.1, 5.05),
            m_roof_r if i % 2 == 0 else m_roof_w, 0.02,
            rot=(math.radians(8.5), 0, 0),
        )
    export_glb("grandstand_pro")


# ============================================================ 6. Tubular Steel Crowd Barricade w/ Sponsor Banner
def build_barricade_pro():
    clear_scene()
    m_steel = make_mat("BarricadeSteel", (0.76, 0.80, 0.86, 1.0), metallic=0.80, roughness=0.30)
    m_foot = make_mat("BarricadeFoot", (0.16, 0.18, 0.22, 1.0), roughness=0.72)
    skirt_png = make_banner_png(
        "barricade_vn.png", (512, 160),
        bg=(234, 88, 12, 255), border=(255, 255, 255, 255),
        title="MARATHON", stripes=True,
    )
    m_skirt = make_mat("SponsorVinyl", (0.92, 0.36, 0.08, 1.0), roughness=0.55, tex_path=skirt_png)

    # Wide steel feet seated cleanly at z=0.000
    for sx in (-1.35, 1.35):
        add_box(f"Foot_{sx}", (0.16, 0.56, 0.06), (sx, 0, 0.03), m_foot, 0.015)
        add_cyl(f"EndPost_{sx}", 0.036, 0.98, (sx, 0, 0.52), m_steel, verts=10)
    add_beam("TopRail", (-1.35, 0, 1.00), (1.35, 0, 1.00), 0.038, m_steel, verts=10)
    add_beam("BotRail", (-1.35, 0, 0.22), (1.35, 0, 0.22), 0.030, m_steel, verts=10)
    for i in range(9):
        rx = -1.08 + i * 0.27
        add_cyl(f"Bar_{i}", 0.018, 0.78, (rx, 0, 0.61), m_steel, verts=8)
    # Draped front/back sponsor vinyl skirt
    add_box("SkirtCore", (2.46, 0.04, 0.66), (0, 0, 0.60), m_skirt, 0.008)
    add_uv_plane("SkirtFront", 2.42, 0.62, (0, -0.024, 0.60), m_skirt, rot=(math.radians(90), 0, 0))
    add_uv_plane("SkirtBack", 2.42, 0.62, (0, 0.024, 0.60), m_skirt, rot=(math.radians(90), 0, math.radians(180)))
    export_glb("barricade_pro")


# ============================================================ 7. Sculpted Police Patrol Cruiser
def build_police_cruiser():
    clear_scene()
    m_white = make_mat("CarWhite", (0.94, 0.95, 0.97, 1.0), metallic=0.25, roughness=0.28)
    m_blue = make_mat("PatrolBlue", (0.10, 0.28, 0.70, 1.0), metallic=0.30, roughness=0.28)
    m_glass = make_mat("CarGlass", (0.14, 0.22, 0.34, 1.0), metallic=0.70, roughness=0.14)
    m_tire = make_mat("TireRubber", (0.11, 0.11, 0.13, 1.0), roughness=0.88)
    m_rim = make_mat("AlloyRim", (0.82, 0.85, 0.90, 1.0), metallic=0.90, roughness=0.22)
    m_head = make_mat("Headlight", (1.0, 0.95, 0.76, 1.0), emission=2.6)
    m_tail = make_mat("Taillight", (0.98, 0.15, 0.15, 1.0), emission=2.0)
    m_redbar = make_mat("LightbarRed", (1.0, 0.16, 0.16, 1.0), emission=3.0)
    m_blubar = make_mat("LightbarBlue", (0.16, 0.45, 1.0, 1.0), emission=3.0)

    # Lower body + blue police stripe + sculpted upper cabin (drives along +X)
    add_box("Chassis", (4.5, 1.86, 0.72), (0, 0, 0.64), m_white, 0.12, segments=3)
    add_box("PatrolStripe", (4.56, 1.90, 0.22), (0, 0, 0.64), m_blue, 0.04)
    add_box("BumperF", (0.28, 1.88, 0.24), (2.22, 0, 0.44), m_blue, 0.06)
    add_box("BumperR", (0.28, 1.88, 0.24), (-2.22, 0, 0.44), m_blue, 0.06)
    add_box("Cabin", (2.35, 1.66, 0.62), (-0.18, 0, 1.24), m_white, 0.16, segments=3)
    add_box("WindshieldBand", (2.40, 1.70, 0.36), (-0.18, 0, 1.22), m_glass, 0.08, segments=2)
    # Red & blue roof lightbar
    add_box("BarMount", (0.34, 1.08, 0.08), (-0.08, 0, 1.56), m_tire, 0.02)
    add_box("BarRed", (0.26, 0.44, 0.16), (-0.08, -0.26, 1.64), m_redbar, 0.04)
    add_box("BarBlue", (0.26, 0.44, 0.16), (-0.08, 0.26, 1.64), m_blubar, 0.04)
    # Headlights & taillights
    for sy in (-0.64, 0.64):
        add_box(f"HL_{sy}", (0.10, 0.36, 0.18), (2.24, sy, 0.72), m_head, 0.03)
        add_box(f"TL_{sy}", (0.10, 0.34, 0.16), (-2.24, sy, 0.74), m_tail, 0.03)
    # 4 tires + silver alloy rims seated flush at z=0.000
    for sx in (-1.38, 1.38):
        for sy in (-0.90, 0.90):
            add_cyl(f"Tire_{sx}_{sy}", 0.36, 0.26, (sx, sy, 0.36), m_tire, verts=18, rot=(math.radians(90), 0, 0))
            add_cyl(f"Rim_{sx}_{sy}", 0.21, 0.29, (sx, sy, 0.36), m_rim, verts=12, rot=(math.radians(90), 0, 0))
    export_glb("police_cruiser")


# ============================================================ 8. Stylized Painted Boulevard Tree
def build_tree_stylized():
    clear_scene()
    m_bark = make_mat("TreeBark", (0.40, 0.27, 0.18, 1.0), roughness=0.90)
    m_leaf_hi = make_mat("LeafSunlit", (0.34, 0.68, 0.28, 1.0), roughness=0.72)
    m_leaf_mid = make_mat("LeafMid", (0.21, 0.54, 0.24, 1.0), roughness=0.78)
    m_leaf_dk = make_mat("LeafShadow", (0.14, 0.39, 0.22, 1.0), roughness=0.84)

    # Root flare + tapered trunk + 3 forked boughs
    add_cyl("RootFlare", 0.50, 0.55, (0, 0, 0.275), m_bark, verts=10, r_top=0.30)
    add_cyl("TrunkMain", 0.30, 2.35, (0, 0, 1.65), m_bark, verts=10, r_top=0.20)
    add_beam("BranchL", (0, 2.3, 2.3), (-0.95, 0.1, 3.6), 0.13, m_bark)
    add_beam("BranchR", (0, 2.3, 2.3), (0.98, -0.25, 3.5), 0.12, m_bark)
    add_beam("BranchB", (0, 2.2, 2.4), (0.1, 0.85, 3.7), 0.12, m_bark)

    # Sculpted multi-puff canopy (ico spheres for crisp faceted painted look!)
    puffs = [
        (0.0, 0.0, 4.45, 1.55, m_leaf_mid),
        (0.35, -0.45, 4.95, 1.12, m_leaf_hi),
        (-1.12, -0.15, 3.85, 1.15, m_leaf_mid),
        (1.18, -0.20, 3.78, 1.10, m_leaf_hi),
        (-0.25, 0.92, 4.05, 1.18, m_leaf_dk),
        (-0.62, 0.35, 3.55, 0.96, m_leaf_dk),
    ]
    for idx, (x, y, z, r, mat) in enumerate(puffs):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(x, y, z))
        obj = bpy.context.active_object
        obj.name = f"Canopy_{idx}"
        obj.scale = (1.08, 1.0, 0.84)
        bpy.ops.object.transform_apply(scale=True)
        shade_smooth(obj)
        obj.data.materials.append(mat)
    export_glb("tree_stylized")


# ============================================================ 9. Upgraded Vietnamese Corner Shophouse
def build_shophouse_vn():
    clear_scene()
    m_stucco = make_mat("StuccoWarm", (0.90, 0.80, 0.62, 1.0), roughness=0.78)
    m_plinth = make_mat("StonePlinth", (0.44, 0.46, 0.52, 1.0), roughness=0.86)
    m_trim = make_mat("CorniceCream", (0.95, 0.92, 0.86, 1.0), roughness=0.68)
    m_shutter = make_mat("ShutterGreen", (0.16, 0.46, 0.36, 1.0), roughness=0.62)
    m_awning_r = make_mat("ShopAwningR", (0.80, 0.20, 0.20, 1.0), roughness=0.58)
    m_awning_w = make_mat("ShopAwningW", (0.96, 0.94, 0.88, 1.0), roughness=0.60)
    m_roof = make_mat("TerracottaTile", (0.64, 0.26, 0.19, 1.0), roughness=0.72)
    m_iron = make_mat("WroughtIron", (0.13, 0.15, 0.20, 1.0), metallic=0.68, roughness=0.40)
    m_lit = make_mat("CafeGlow", (1.0, 0.84, 0.48, 1.0), emission=2.3)
    m_leaf = make_mat("PlanterLeaf", (0.20, 0.58, 0.26, 1.0), roughness=0.78)
    m_ac = make_mat("ACBox", (0.86, 0.88, 0.91, 1.0), roughness=0.45)

    add_box("Plinth", (5.2, 5.2, 0.34), (0, 0, 0.17), m_plinth, 0.03)
    add_box("Body", (5.0, 5.0, 7.1), (0, 0, 3.88), m_stucco, 0.06)
    # Ground floor recessed glowing storefront w/ columns & mullions
    add_box("PillarL", (0.48, 0.38, 3.2), (-2.26, -2.42, 1.94), m_trim, 0.03)
    add_box("PillarR", (0.48, 0.38, 3.2), (2.26, -2.42, 1.94), m_trim, 0.03)
    add_box("ShopGlow", (3.85, 0.08, 2.50), (0, -2.50, 1.62), m_lit, 0.0)
    for mx in (-1.2, 0, 1.2):
        add_box(f"Mullion_{mx}", (0.08, 0.14, 2.56), (mx, -2.54, 1.62), m_iron, 0.01)
    # Striped fabric awning
    for i in range(9):
        ax = -2.0 + i * 0.50
        add_box(
            f"Awn_{i}", (0.50, 1.38, 0.12), (ax, -3.02, 3.06),
            m_awning_r if i % 2 == 0 else m_awning_w, 0.02, rot=(math.radians(22), 0, 0),
        )
    # 2nd-floor balcony + ironwork + flower box + shutters
    add_box("Balcony", (5.16, 1.15, 0.24), (0, -2.92, 3.86), m_trim, 0.03)
    add_box("RailTop", (5.04, 0.06, 0.06), (0, -3.44, 4.74), m_iron, 0.01)
    for i in range(13):
        add_box(f"Bal_{i}", (0.04, 0.04, 0.78), (-2.4 + i * 0.4, -3.44, 4.35), m_iron, 0.0)
    add_box("Planter", (1.6, 0.34, 0.28), (-1.1, -3.28, 4.12), m_roof, 0.02)
    add_box("Foliage", (1.45, 0.30, 0.26), (-1.1, -3.28, 4.36), m_leaf, 0.08)
    for wx in (-1.15, 1.15):
        add_box(f"WinG_{wx}", (1.30, 0.06, 1.85), (wx, -2.51, 5.05), m_lit, 0.0)
        add_box(f"ShutL_{wx}", (0.32, 0.08, 1.88), (wx - 0.80, -2.56, 5.05), m_shutter, 0.015)
        add_box(f"ShutR_{wx}", (0.32, 0.08, 1.88), (wx + 0.80, -2.56, 5.05), m_shutter, 0.015)
    add_box("AC", (0.78, 0.38, 0.56), (1.92, -2.68, 6.45), m_ac, 0.03)
    # Ornate cornice & pitched terracotta roof
    add_box("Cornice", (5.38, 5.42, 0.28), (0, -0.10, 7.52), m_trim, 0.04)
    add_box("RoofF", (5.65, 3.2, 0.20), (0, -1.36, 8.22), m_roof, 0.03, rot=(math.radians(27), 0, 0))
    add_box("RoofB", (5.65, 3.2, 0.20), (0, 1.36, 8.22), m_roof, 0.03, rot=(math.radians(-27), 0, 0))
    export_glb("shophouse_vn")


# ============================================================ 10. Marathon Hydration Pop-Up Tent & Water Station
def build_water_station():
    clear_scene()
    m_pole = make_mat("TentAlu", (0.82, 0.85, 0.90, 1.0), metallic=0.80, roughness=0.28)
    m_canopy = make_mat("TentBlue", (0.14, 0.44, 0.88, 1.0), roughness=0.58)
    m_cloth = make_mat("WaterCloth", (0.94, 0.96, 0.99, 1.0), roughness=0.72)
    m_jug = make_mat("WaterJug", (0.28, 0.78, 0.96, 1.0), roughness=0.22)
    m_cup = make_mat("PaperCup", (0.98, 0.98, 1.0, 1.0), roughness=0.60)
    for sx in (-1.65, 1.65):
        for sy in (-0.95, 0.95):
            add_cyl(f"Pole_{sx}_{sy}", 0.04, 2.25, (sx, sy, 1.125), m_pole, verts=8)
    # Peaked pyramid canopy roof
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=2.62, radius2=0.06, depth=0.85, location=(0, 0, 2.66), rotation=(0, 0, math.radians(45)))
    roof = bpy.context.active_object
    roof.name = "CanopyRoof"
    roof.scale = (1.0, 0.62, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    roof.data.materials.append(m_canopy)
    # Draped table (EXACT top z=0.78m) + water jugs + rows of paper cups
    add_box("WaterTable", (2.9, 0.84, 0.78), (0, 0, 0.39), m_cloth, 0.025)
    add_cyl("JugL", 0.14, 0.34, (-0.98, 0.05, 0.95), m_jug, verts=14)
    add_cyl("JugR", 0.14, 0.34, (0.98, 0.05, 0.95), m_jug, verts=14)
    for i in range(6):
        add_cyl(f"Cup_{i}", 0.045, 0.10, (-0.55 + i * 0.22, -0.18, 0.83), m_cup, verts=10, r_top=0.06)
    export_glb("water_station")


# ============================================================ 11. Boulevard Cast-Iron Streetlamp
def build_streetlamp_pro():
    clear_scene()
    m_iron = make_mat("LampIron", (0.14, 0.22, 0.20, 1.0), metallic=0.68, roughness=0.38)
    m_glow = make_mat("LanternGlow", (1.0, 0.90, 0.62, 1.0), emission=3.0)
    add_cyl("Plinth", 0.22, 0.68, (0, 0, 0.34), m_iron, verts=10, r_top=0.14)
    add_cyl("Shaft", 0.085, 4.6, (0, 0, 2.95), m_iron, verts=12, r_top=0.055)
    pts = [(0, 0, 5.20), (0, -0.25, 5.58), (0, -0.68, 5.66), (0, -0.96, 5.42)]
    for i in range(len(pts) - 1):
        add_beam(f"Arm_{i}", pts[i], pts[i + 1], 0.042, m_iron, verts=8)
    add_cyl("Hood", 0.26, 0.16, (0, -0.96, 5.34), m_iron, verts=12, r_top=0.08)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.15, location=(0, -0.96, 5.14))
    bulb = bpy.context.active_object
    bulb.name = "Bulb"
    shade_smooth(bulb)
    bulb.data.materials.append(m_glow)
    export_glb("streetlamp_pro")


def main():
    builders = [
        build_prize_table,
        build_briefcase_silver,
        build_trophy_gold,
        build_marathon_arch,
        build_grandstand_pro,
        build_barricade_pro,
        build_police_cruiser,
        build_tree_stylized,
        build_shophouse_vn,
        build_water_station,
        build_streetlamp_pro,
    ]
    for fn in builders:
        fn()
    print(f"DONE: Built {len(builders)} sculpted Blender 4.0.2 GLB assets into {OUT_DIR}")


if __name__ == "__main__":
    main()
