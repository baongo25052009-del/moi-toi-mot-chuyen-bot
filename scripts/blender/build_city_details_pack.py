"""
Blender 4.0.2 Headless City Architecture & Detail Pack (0 VND, CPU-only)
========================================================================
Eliminates ALL naked untextured box buildings in background skylines & streets!

Generates 7 detailed, textured, beveled, vertex-AO .glb models:
  public/models/skyscraper_glass.glb -- Curtain-wall glass tower w/ lit office grid, mullions, canopy, penthouse & beacon
  public/models/skyscraper_apt.glb   -- Vietnamese residential high-rise w/ balconies, lit windows, shop arcade & water tank
  public/models/skyscraper_spire.glb -- Iconic stepped-crown landmark tower w/ illuminated sky deck & twin spire
  public/models/shophouse_cafe.glb   -- Colonial yellow café shophouse w/ "CÀ PHÊ PHỐ" crisp VN sign & green striped awning
  public/models/shophouse_pho.glb    -- Pastel mint eatery shophouse w/ "PHỞ BÒ HÀ NỘI" crisp VN sign & warm diner glow
  public/models/planter_bush.glb     -- Concrete boulevard planter box w/ stylized multi-puff shrubs & flower buds
  public/models/pole_banner.glb      -- Crisp vertical streetlamp festival banner ("GIẢI CHẠY 2026")

Run headless:
    blender --background --python scripts/blender/build_city_details_pack.py
"""
import math
import os
import random
import tempfile
import bpy

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(REPO, "public", "models")
TEX_DIR = os.path.join(tempfile.gettempdir(), "blender_city_tex")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)


def find_vn_font():
    for p in [
        os.path.join(REPO, "public", "fonts", "BeVietnamPro-ExtraBold.ttf"),
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]:
        if os.path.exists(p):
            return p
    return None


def make_facade_png(filename, w, h, cols, rows, wall_rgb, win_dark, win_lit, seed, lit_prob=0.34, balcony=False):
    from PIL import Image, ImageDraw
    rng = random.Random(seed)
    img = Image.new("RGBA", (w, h), (*wall_rgb, 255))
    draw = ImageDraw.Draw(img)
    cw, ch = w / cols, h / rows
    for r in range(rows):
        y0 = int(r * ch)
        # Subtle floor cornice shadow line
        draw.rectangle([0, y0, w, y0 + 3], fill=(max(0, wall_rgb[0] - 28), max(0, wall_rgb[1] - 26), max(0, wall_rgb[2] - 20), 255))
        if balcony and r % 1 == 0:
            draw.rectangle([0, int(y0 + ch - 7), w, int(y0 + ch - 2)], fill=(min(255, wall_rgb[0] + 22), min(255, wall_rgb[1] + 20), min(255, wall_rgb[2] + 18), 255))
        for c in range(cols):
            x0 = int(c * cw)
            pad_x = max(4, int(cw * 0.14))
            pad_y = max(5, int(ch * 0.18))
            lit = rng.random() < lit_prob
            col = win_lit if lit else win_dark
            # Subtle sky-gradient variance on dark glass
            if not lit:
                dv = rng.randint(-12, 18)
                col = tuple(max(12, min(240, col[k] + dv)) for k in range(3))
            draw.rectangle([x0 + pad_x, y0 + pad_y, int((c + 1) * cw) - pad_x, int((r + 1) * ch) - pad_y], fill=(*col, 255))
            # Crisp window diagonal specular glint
            if not lit:
                draw.line([x0 + pad_x + 3, y0 + pad_y + 3, x0 + pad_x + int(cw * 0.25), y0 + pad_y + int(ch * 0.45)], fill=(190, 224, 255, 160), width=2)
            # Subtle warm mullion cross
            mx = x0 + int(cw * 0.5)
            draw.line([mx, y0 + pad_y, mx, int((r + 1) * ch) - pad_y], fill=(max(0, wall_rgb[0] - 35), max(0, wall_rgb[1] - 35), max(0, wall_rgb[2] - 35), 255), width=2)
    path = os.path.join(TEX_DIR, filename)
    img.save(path, "PNG")
    return path


def make_sign_png(filename, size, bg, border, title, sub=None, title_color=(255, 244, 148, 255)):
    from PIL import Image, ImageDraw, ImageFont
    w, h = size
    img = Image.new("RGBA", (w, h), bg)
    draw = ImageDraw.Draw(img)
    draw.rectangle([6, 6, w - 7, h - 7], outline=border, width=8)
    fp = find_vn_font()
    f1 = ImageFont.truetype(fp, int(h * (0.42 if not sub else 0.36))) if fp else ImageFont.load_default()
    if sub:
        f2 = ImageFont.truetype(fp, int(h * 0.20)) if fp else ImageFont.load_default()
        draw.text((w // 2, int(h * 0.38)), title, font=f1, fill=title_color, anchor="mm", stroke_width=3, stroke_fill=(24, 14, 10, 255))
        draw.text((w // 2, int(h * 0.74)), sub, font=f2, fill=(255, 255, 255, 255), anchor="mm", stroke_width=2, stroke_fill=(24, 14, 10, 255))
    else:
        draw.text((w // 2, h // 2), title, font=f1, fill=title_color, anchor="mm", stroke_width=3, stroke_fill=(24, 14, 10, 255))
    path = os.path.join(TEX_DIR, filename)
    img.save(path, "PNG")
    return path


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.0, roughness=0.58, emission=0.0, tex_path=None):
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


def add_box(name, size, loc, mat, bevel=0.03, segments=1, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(32)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, r, depth, loc, mat, verts=12, rot=(0, 0, 0), r_top=None):
    if r_top is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r_top, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    return obj


def add_uv_plane(name, w, h, loc, mat, rot=(math.radians(90), 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (w, h, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    obj.data.materials.append(mat)
    return obj


def add_four_facades(prefix, w, d, h, z_center, mat):
    # Front (-Y), Back (+Y), Left (-X), Right (+X) — offset 0.16m proud of outer wall box to prevent clipping/z-fighting
    add_uv_plane(f"{prefix}_F", w - 0.12, h, (0, -d * 0.5 - 0.16, z_center), mat, rot=(math.radians(90), 0, 0))
    add_uv_plane(f"{prefix}_B", w - 0.12, h, (0, d * 0.5 + 0.16, z_center), mat, rot=(math.radians(90), 0, math.radians(180)))
    add_uv_plane(f"{prefix}_L", d - 0.12, h, (-w * 0.5 - 0.16, 0, z_center), mat, rot=(math.radians(90), 0, math.radians(-90)))
    add_uv_plane(f"{prefix}_R", d - 0.12, h, (w * 0.5 + 0.16, 0, z_center), mat, rot=(math.radians(90), 0, math.radians(90)))


def export_glb(name):
    out = os.path.join(OUT_DIR, f"{name}.glb")
    zs = []
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            for v in obj.data.vertices:
                zs.append((obj.matrix_world @ v.co).z)
    zmin = min(zs) if zs else 0.0
    zmax = max(zs) if zs else 1.0
    span = max(0.3, zmax - zmin)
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
                wz = (mw @ mesh.vertices[mesh.loops[li].vertex_index].co).z
                u = max(0.0, min(1.0, (wz - zmin) / span))
                ao = 0.78 + 0.22 * math.sqrt(u)
                ca.data[li].color = (ao * 0.96, ao * 0.95, ao, 1.0)
    bpy.ops.export_scene.gltf(
        filepath=out, export_format="GLB", export_yup=True, export_apply=True,
        export_texcoords=True, export_normals=True, export_attributes=True, export_materials="EXPORT",
    )
    print(f"Exported {name}.glb ({os.path.getsize(out)/1024:.1f} KB)")


def build_skyscraper_glass():
    clear_scene()
    tex = make_facade_png("glass_tower.png", 512, 1024, 6, 14, (68, 92, 128), (44, 78, 126), (255, 224, 140), seed=101, lit_prob=0.38)
    m_facade = make_mat("GlassFacade", (1, 1, 1, 1), metallic=0.35, roughness=0.25, tex_path=tex)
    m_frame = make_mat("SteelFrame", (0.24, 0.30, 0.42, 1.0), metallic=0.65, roughness=0.34)
    m_lobby = make_mat("LobbyGlow", (1.0, 0.88, 0.56, 1.0), emission=1.8)
    m_beacon = make_mat("BeaconRed", (1.0, 0.2, 0.2, 1.0), emission=3.0)

    add_box("Podium", (19.6, 17.6, 5.2), (0, 0, 2.6), m_frame, 0.12)
    add_box("Lobby", (12.0, 17.9, 3.6), (0, 0, 2.0), m_lobby, 0.05)
    add_box("Canopy", (14.4, 3.2, 0.45), (0, -9.8, 4.3), m_frame, 0.06)
    add_box("Core", (17.2, 15.2, 39.0), (0, 0, 24.7), m_frame, 0.15)
    add_four_facades("Glass", 17.2, 15.2, 38.2, 24.7, m_facade)
    # Horizontal architectural floor ledges
    for z in (14.0, 24.0, 34.0, 44.3):
        add_box(f"Band_{z}", (18.0, 16.0, 0.65), (0, 0, z), m_frame, 0.06)
    # Penthouse + mechanical room + antenna mast + beacon
    add_box("Penthouse", (11.6, 10.2, 4.8), (0, 0, 46.8), m_frame, 0.12)
    add_cyl("Mast", 0.32, 9.0, (0, 0, 53.5), m_frame, verts=8, r_top=0.10)
    add_cyl("Beacon", 0.55, 0.9, (0, 0, 58.0), m_beacon, verts=10)
    export_glb("skyscraper_glass")


def build_skyscraper_apt():
    clear_scene()
    tex = make_facade_png("apt_tower.png", 512, 1024, 5, 12, (226, 206, 178), (58, 72, 98), (255, 214, 126), seed=202, lit_prob=0.45, balcony=True)
    m_facade = make_mat("AptFacade", (1, 1, 1, 1), roughness=0.72, tex_path=tex)
    m_trim = make_mat("AptConcrete", (0.85, 0.78, 0.68, 1.0), roughness=0.74)
    m_accent = make_mat("AptTerracotta", (0.72, 0.31, 0.24, 1.0), roughness=0.68)
    m_tank = make_mat("WaterTank", (0.74, 0.78, 0.84, 1.0), metallic=0.65, roughness=0.35)
    m_shop = make_mat("ArcadeGlow", (1.0, 0.84, 0.50, 1.0), emission=1.7)

    add_box("Base", (18.4, 14.8, 4.8), (0, 0, 2.4), m_accent, 0.10)
    add_box("Arcade", (15.0, 15.1, 3.2), (0, 0, 1.8), m_shop, 0.04)
    add_box("Body", (17.2, 13.6, 33.0), (0, 0, 21.3), m_trim, 0.12)
    add_four_facades("Apt", 17.2, 13.6, 32.0, 21.3, m_facade)
    # Protruding balcony slabs on front/back
    for i in range(5):
        bz = 10.5 + i * 5.8
        add_box(f"BalF_{i}", (17.6, 1.1, 0.42), (0, -7.25, bz), m_trim, 0.05)
    add_box("Parapet", (18.2, 14.6, 1.4), (0, 0, 38.4), m_accent, 0.08)
    add_box("Elev", (6.2, 5.2, 4.0), (-3.2, 1.2, 40.8), m_trim, 0.08)
    add_cyl("Tank", 1.8, 3.4, (4.2, -1.0, 40.5), m_tank, verts=14)
    export_glb("skyscraper_apt")


def build_skyscraper_spire():
    clear_scene()
    tex = make_facade_png("spire_tower.png", 512, 1024, 8, 18, (46, 68, 108), (38, 82, 142), (255, 232, 150), seed=303, lit_prob=0.42)
    m_facade = make_mat("SpireGlass", (1, 1, 1, 1), metallic=0.45, roughness=0.22, tex_path=tex)
    m_metal = make_mat("SpireFrame", (0.20, 0.28, 0.44, 1.0), metallic=0.72, roughness=0.30)
    m_glow = make_mat("DeckGlow", (0.45, 0.88, 1.0, 1.0), emission=2.4)
    m_beacon = make_mat("SpireBeacon", (1.0, 0.25, 0.20, 1.0), emission=3.0)

    add_box("Tier1", (21.0, 19.0, 38.0), (0, 0, 19.0), m_metal, 0.16)
    add_four_facades("T1", 21.0, 19.0, 37.0, 19.0, m_facade)
    add_box("SkyDeck", (22.0, 20.0, 1.3), (0, 0, 38.4), m_glow, 0.08)
    add_box("Tier2", (15.0, 14.0, 18.0), (0, 0, 48.0), m_metal, 0.14)
    add_four_facades("T2", 15.0, 14.0, 17.0, 48.0, m_facade)
    add_box("Crown", (9.2, 9.2, 6.2), (0, 0, 60.0), m_glow, 0.10)
    add_cyl("SpireL", 0.38, 14.0, (-1.8, 0, 70.0), m_metal, verts=8, r_top=0.10)
    add_cyl("SpireR", 0.46, 20.0, (1.8, 0, 73.0), m_metal, verts=8, r_top=0.10)
    add_cyl("Tip", 0.65, 1.0, (1.8, 0, 83.2), m_beacon, verts=10)
    export_glb("skyscraper_spire")


def build_shophouse_cafe():
    clear_scene()
    sign_png = make_sign_png("sign_cafe.png", (512, 128), (22, 82, 54, 255), (250, 204, 21, 255), "CÀ PHÊ PHỐ", "CÀ PHÊ SỮA ĐÁ • BÁNH NGỌT")
    m_wall = make_mat("ColonialYellow", (0.95, 0.79, 0.36, 1.0), roughness=0.72)
    m_plinth = make_mat("CafePlinth", (0.38, 0.36, 0.34, 1.0), roughness=0.84)
    m_trim = make_mat("CreamTrim", (0.98, 0.95, 0.88, 1.0), roughness=0.65)
    m_green = make_mat("ShutterGreen", (0.11, 0.42, 0.28, 1.0), roughness=0.58)
    m_roof = make_mat("RoofTile", (0.62, 0.24, 0.18, 1.0), roughness=0.70)
    m_lit = make_mat("WarmCafe", (1.0, 0.84, 0.46, 1.0), emission=2.1)
    m_sign = make_mat("CafeSign", (1, 1, 1, 1), emission=1.1, tex_path=sign_png)

    add_box("Plinth", (5.2, 5.2, 0.34), (0, 0, 0.17), m_plinth, 0.03)
    add_box("Body", (5.0, 5.0, 7.2), (0, 0, 3.94), m_wall, 0.06)
    add_box("PillarL", (0.46, 0.38, 3.3), (-2.26, -2.42, 1.98), m_trim, 0.03)
    add_box("PillarR", (0.46, 0.38, 3.3), (2.26, -2.42, 1.98), m_trim, 0.03)
    add_box("ShopGlow", (3.85, 0.08, 2.55), (0, -2.50, 1.64), m_lit, 0.0)
    add_uv_plane("Sign", 4.2, 0.88, (0, -2.62, 3.38), m_sign, rot=(math.radians(90), 0, 0))
    for i in range(9):
        add_box(f"Awn_{i}", (0.50, 1.32, 0.11), (-2.0 + i * 0.50, -3.0, 2.86), m_green if i % 2 == 0 else m_trim, 0.02, rot=(math.radians(22), 0, 0))
    add_box("Balcony", (5.2, 1.12, 0.24), (0, -2.92, 4.02), m_trim, 0.03)
    add_box("Rail", (5.08, 0.08, 0.80), (0, -3.40, 4.52), m_green, 0.02)
    for wx in (-1.15, 1.15):
        add_box(f"Win_{wx}", (1.30, 0.06, 1.85), (wx, -2.52, 5.20), m_lit, 0.0)
        add_box(f"ShutL_{wx}", (0.34, 0.08, 1.88), (wx - 0.82, -2.56, 5.20), m_green, 0.015)
        add_box(f"ShutR_{wx}", (0.34, 0.08, 1.88), (wx + 0.82, -2.56, 5.20), m_green, 0.015)
    add_box("Cornice", (5.42, 5.46, 0.30), (0, -0.08, 7.64), m_trim, 0.04)
    add_box("RoofF", (5.68, 3.22, 0.20), (0, -1.36, 8.34), m_roof, 0.03, rot=(math.radians(27), 0, 0))
    add_box("RoofB", (5.68, 3.22, 0.20), (0, 1.36, 8.34), m_roof, 0.03, rot=(math.radians(-27), 0, 0))
    export_glb("shophouse_cafe")


def build_shophouse_pho():
    clear_scene()
    sign_png = make_sign_png("sign_pho.png", (512, 128), (185, 28, 28, 255), (253, 224, 71, 255), "PHỞ BÒ HÀ NỘI", "NÓNG HỔI • MỞ CỬA CẢ NGÀY")
    m_wall = make_mat("MintStucco", (0.72, 0.89, 0.82, 1.0), roughness=0.74)
    m_plinth = make_mat("PhoPlinth", (0.42, 0.44, 0.48, 1.0), roughness=0.84)
    m_trim = make_mat("PhoCream", (0.97, 0.96, 0.92, 1.0), roughness=0.65)
    m_red = make_mat("PhoRed", (0.78, 0.16, 0.16, 1.0), roughness=0.58)
    m_roof = make_mat("PhoRoof", (0.48, 0.24, 0.20, 1.0), roughness=0.72)
    m_lit = make_mat("PhoGlow", (1.0, 0.86, 0.54, 1.0), emission=2.1)
    m_sign = make_mat("PhoSign", (1, 1, 1, 1), emission=1.1, tex_path=sign_png)

    add_box("Plinth", (5.2, 5.2, 0.34), (0, 0, 0.17), m_plinth, 0.03)
    add_box("Body", (5.0, 5.0, 6.9), (0, 0, 3.79), m_wall, 0.06)
    add_box("PillarL", (0.46, 0.38, 3.2), (-2.26, -2.42, 1.94), m_trim, 0.03)
    add_box("PillarR", (0.46, 0.38, 3.2), (2.26, -2.42, 1.94), m_trim, 0.03)
    add_box("ShopGlow", (3.85, 0.08, 2.50), (0, -2.50, 1.60), m_lit, 0.0)
    add_uv_plane("Sign", 4.2, 0.88, (0, -2.62, 3.30), m_sign, rot=(math.radians(90), 0, 0))
    for i in range(9):
        add_box(f"Awn_{i}", (0.50, 1.30, 0.11), (-2.0 + i * 0.50, -3.0, 2.78), m_red if i % 2 == 0 else m_trim, 0.02, rot=(math.radians(22), 0, 0))
    add_box("Balcony", (5.2, 1.08, 0.24), (0, -2.90, 3.92), m_trim, 0.03)
    add_box("Rail", (5.08, 0.08, 0.78), (0, -3.38, 4.40), m_red, 0.02)
    for wx in (-1.15, 1.15):
        add_box(f"Win_{wx}", (1.30, 0.06, 1.80), (wx, -2.52, 5.05), m_lit, 0.0)
        add_box(f"ShutL_{wx}", (0.32, 0.08, 1.84), (wx - 0.80, -2.56, 5.05), m_red, 0.015)
        add_box(f"ShutR_{wx}", (0.32, 0.08, 1.84), (wx + 0.80, -2.56, 5.05), m_red, 0.015)
    add_box("Cornice", (5.40, 5.44, 0.28), (0, -0.08, 7.36), m_trim, 0.04)
    add_box("RoofF", (5.66, 3.20, 0.20), (0, -1.36, 8.06), m_roof, 0.03, rot=(math.radians(27), 0, 0))
    add_box("RoofB", (5.66, 3.20, 0.20), (0, 1.36, 8.06), m_roof, 0.03, rot=(math.radians(-27), 0, 0))
    export_glb("shophouse_pho")


def build_planter_bush():
    clear_scene()
    m_stone = make_mat("PlanterStone", (0.76, 0.74, 0.70, 1.0), roughness=0.80)
    m_soil = make_mat("SoilDark", (0.24, 0.17, 0.12, 1.0), roughness=0.95)
    m_leaf1 = make_mat("BushMid", (0.18, 0.56, 0.26, 1.0), roughness=0.76)
    m_leaf2 = make_mat("BushHi", (0.32, 0.68, 0.30, 1.0), roughness=0.72)
    m_flw1 = make_mat("FlowerYellow", (0.98, 0.82, 0.20, 1.0), roughness=0.55)
    m_flw2 = make_mat("FlowerRed", (0.94, 0.24, 0.28, 1.0), roughness=0.55)

    add_box("Box", (2.6, 0.96, 0.50), (0, 0, 0.25), m_stone, 0.04)
    add_box("Rim", (2.74, 1.10, 0.12), (0, 0, 0.50), m_stone, 0.03)
    add_box("Soil", (2.36, 0.76, 0.08), (0, 0, 0.53), m_soil, 0.01)
    for i, (bx, r, m) in enumerate([(-0.82, 0.42, m_leaf1), (-0.28, 0.48, m_leaf2), (0.30, 0.45, m_leaf1), (0.86, 0.40, m_leaf2)]):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(bx, 0, 0.82))
        obj = bpy.context.active_object
        obj.name = f"Bush_{i}"
        obj.scale = (1.1, 0.95, 0.85)
        bpy.ops.object.transform_apply(scale=True)
        for p in obj.data.polygons:
            p.use_smooth = True
        obj.data.materials.append(m)
    for idx, (fx, fy, fz, fm) in enumerate([(-0.7, -0.3, 1.06, m_flw1), (0.15, -0.28, 1.14, m_flw2), (0.72, -0.24, 1.04, m_flw1)]):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.09, location=(fx, fy, fz))
        o = bpy.context.active_object
        o.name = f"Flw_{idx}"
        o.data.materials.append(fm)
    export_glb("planter_bush")


def build_pole_banner():
    clear_scene()
    b_png = make_sign_png("pole_banner_vn.png", (192, 448), (29, 78, 216, 255), (250, 204, 21, 255), "CHẠY", "2026")
    m_bar = make_mat("PoleBar", (0.20, 0.24, 0.30, 1.0), metallic=0.80, roughness=0.30)
    m_flag = make_mat("PoleBanner", (1, 1, 1, 1), roughness=0.55, tex_path=b_png)
    add_cyl("Pole", 0.045, 4.4, (0, 0, 2.2), m_bar, verts=8)
    add_cyl("ArmTop", 0.025, 0.95, (0.48, 0, 4.1), m_bar, verts=6, rot=(0, math.radians(90), 0))
    add_cyl("ArmBot", 0.025, 0.95, (0.48, 0, 2.3), m_bar, verts=6, rot=(0, math.radians(90), 0))
    add_uv_plane("FlagF", 0.84, 1.72, (0.48, -0.02, 3.2), m_flag, rot=(math.radians(90), 0, 0))
    add_uv_plane("FlagB", 0.84, 1.72, (0.48, 0.02, 3.2), m_flag, rot=(math.radians(90), 0, math.radians(180)))
    export_glb("pole_banner")


def main():
    for fn in [
        build_skyscraper_glass,
        build_skyscraper_apt,
        build_skyscraper_spire,
        build_shophouse_cafe,
        build_shophouse_pho,
        build_planter_bush,
        build_pole_banner,
    ]:
        fn()
    print(f"DONE: Built 7 detailed city architecture GLB models into {OUT_DIR}")


if __name__ == "__main__":
    main()
