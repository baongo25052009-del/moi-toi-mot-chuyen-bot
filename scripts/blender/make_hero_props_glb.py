"""
Blender Headless Asset Builder: Hero Stylized Props Pack (Spaceship / Cafe Stall / Lantern) -> .glb
---------------------------------------------------------------------------------------------------
Run headless on CPU (takes ~1-2 seconds, NO GPU needed!):
    blender --background --python scripts/blender/make_hero_props_glb.py -- public/models/hero_spaceship.glb

Then drop directly into any location JSON or locations/_objects.json:
    { "gltf": "models/hero_spaceship.glb", "bounds": [5.6, 2.8, 4.8], "at": [0, 0, -4] }
"""
import sys
import os
import math
import bpy


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = 0.65
    if emission > 0:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def build_spaceship():
    clear_scene()
    m_hull = make_mat("HullWhite", (0.91, 0.93, 0.96, 1.0))
    m_accent = make_mat("AccentRed", (0.85, 0.24, 0.24, 1.0))
    m_dark = make_mat("DarkSteel", (0.18, 0.21, 0.27, 1.0))
    m_canopy = make_mat("CanopyGlow", (0.18, 0.68, 0.92, 1.0), emission=1.8)
    m_plasma = make_mat("PlasmaThruster", (0.34, 0.90, 1.0, 1.0), emission=3.5)

    # Smooth beveled main fuselage
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 1.35))
    hull = bpy.context.active_object
    hull.scale = (4.4, 1.7, 1.25)
    bpy.ops.object.transform_apply(scale=True)
    mod = hull.modifiers.new("Bevel", "BEVEL")
    mod.width = 0.28
    mod.segments = 3
    bpy.ops.object.modifier_apply(modifier=mod.name)
    hull.data.materials.append(m_hull)

    # Sleek nose cone
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.78, depth=2.0, location=(3.15, 0, 1.35), rotation=(0, math.pi / 2, 0))
    nose = bpy.context.active_object
    nose.data.materials.append(m_hull)

    # Glowing cockpit canopy
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.62, location=(1.2, 0, 1.98))
    cap = bpy.context.active_object
    cap.scale = (1.8, 0.92, 0.55)
    bpy.ops.object.transform_apply(scale=True)
    cap.data.materials.append(m_canopy)

    # Delta wings + red tips
    for side in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.55, side * 1.55, 1.15), rotation=(0, 0, side * math.radians(-22)))
        w = bpy.context.active_object
        w.scale = (2.2, 1.95, 0.16)
        bpy.ops.object.transform_apply(scale=True)
        w.data.materials.append(m_hull)

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-1.1, side * 2.45, 1.22))
        tip = bpy.context.active_object
        tip.scale = (1.8, 0.22, 0.36)
        bpy.ops.object.transform_apply(scale=True)
        tip.data.materials.append(m_accent)

        # Twin thrusters + plasma glow
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.36, depth=0.65, location=(-2.45, side * 0.46, 1.25), rotation=(0, math.pi / 2, 0))
        eng = bpy.context.active_object
        eng.data.materials.append(m_dark)

        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.26, depth=0.14, location=(-2.78, side * 0.46, 1.25), rotation=(0, math.pi / 2, 0))
        glow = bpy.context.active_object
        glow.data.materials.append(m_plasma)

        # Rear landing legs
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.9, side * 1.0, 0.36))
        leg = bpy.context.active_object
        leg.scale = (0.22, 0.22, 0.72)
        bpy.ops.object.transform_apply(scale=True)
        leg.data.materials.append(m_dark)

    # Front nose landing leg
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(1.6, 0, 0.36))
    fleg = bpy.context.active_object
    fleg.scale = (0.22, 0.22, 0.72)
    bpy.ops.object.transform_apply(scale=True)
    fleg.data.materials.append(m_dark)


def main():
    argv = sys.argv
    out = argv[argv.index("--") + 1] if "--" in argv else "public/models/hero_spaceship.glb"
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    build_spaceship()
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True)
    print("Exported stylized Blender GLB:", out)


if __name__ == "__main__":
    main()
