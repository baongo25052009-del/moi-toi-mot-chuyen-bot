"""
Blender Headless Asset Builder: Vietnamese / Urban Shophouse -> public/models/shophouse.glb
-------------------------------------------------------------------------------------------
Run headless on CPU (takes ~1-2 seconds, NO GPU needed!):
    blender --background --python scripts/blender/make_shophouse_glb.py -- public/models/shophouse.glb

Use in any location JSON:
    { "gltf": "models/shophouse.glb", "bounds": [5.0, 8.2, 5.2], "at": [6, 0, -6], "turn": -12 }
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
    bsdf.inputs["Roughness"].default_value = 0.78
    if emission > 0:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def box(name, size, loc, mat, bevel=0.04, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    return obj


def build_shophouse():
    clear_scene()
    m_stucco = make_mat("StuccoCream", (0.85, 0.77, 0.64, 1.0))
    m_plinth = make_mat("ConcretePlinth", (0.46, 0.48, 0.53, 1.0))
    m_trim = make_mat("CorniceTrim", (0.93, 0.90, 0.84, 1.0))
    m_awning = make_mat("AwningRed", (0.74, 0.26, 0.22, 1.0))
    m_roof = make_mat("TerracottaRoof", (0.58, 0.27, 0.21, 1.0))
    m_iron = make_mat("DarkIron", (0.14, 0.17, 0.22, 1.0))
    m_lit = make_mat("WarmWindowGlow", (1.0, 0.86, 0.56, 1.0), emission=2.1)
    m_glass = make_mat("DarkGlass", (0.24, 0.34, 0.48, 1.0))
    m_ac = make_mat("ACUnit", (0.86, 0.88, 0.91, 1.0))

    # Plinth & Main Stucco Shell (Blender Z-up -> glTF Y-up)
    box("Plinth", (4.8, 4.8, 0.26), (0, 0, 0.13), m_plinth, 0.02)
    box("Body", (4.6, 4.6, 6.8), (0, 0, 3.65), m_stucco, 0.06)

    # Front Storefront (-Y face in Blender = +Z front in glTF)
    box("PillarL", (0.44, 0.36, 3.1), (-2.12, -2.26, 1.80), m_trim, 0.03)
    box("PillarR", (0.44, 0.36, 3.1), (2.12, -2.26, 1.80), m_trim, 0.03)
    box("ShopFrame", (3.6, 0.14, 2.56), (0, -2.28, 1.54), m_iron, 0.02)
    box("ShopGlow", (3.24, 0.06, 2.24), (0, -2.33, 1.54), m_lit, 0.0)
    box("Awning", (4.5, 1.30, 0.14), (0, -2.84, 2.94), m_awning, 0.03, rot=(math.radians(20), 0, 0))

    # Second Floor Balcony + Railing + French Windows
    box("BalconySlab", (4.86, 1.08, 0.22), (0, -2.74, 3.66), m_trim, 0.03)
    box("Handrail", (4.76, 0.06, 0.06), (0, -3.22, 4.50), m_iron, 0.01)
    for i in range(11):
        rx = -2.2 + i * 0.44
        box(f"Baluster_{i}", (0.04, 0.04, 0.78), (rx, -3.22, 4.10), m_iron, 0.0)
    box("WinFrameL", (1.50, 0.10, 2.05), (-1.0, -2.31, 4.80), m_iron, 0.02)
    box("WinGlowL", (1.26, 0.06, 1.80), (-1.0, -2.35, 4.80), m_lit, 0.0)
    box("WinFrameR", (1.50, 0.10, 2.05), (1.0, -2.31, 4.80), m_iron, 0.02)
    box("WinGlassR", (1.26, 0.06, 1.80), (1.0, -2.35, 4.80), m_glass, 0.0)
    box("AC_Condenser", (0.76, 0.36, 0.56), (1.76, -2.48, 6.24), m_ac, 0.03)

    # Cornice + Pitched Terracotta Roof
    box("Cornice", (5.0, 5.1, 0.24), (0, -0.10, 7.12), m_trim, 0.03)
    box("RoofFront", (5.2, 3.0, 0.18), (0, -1.28, 7.82), m_roof, 0.03, rot=(math.radians(28), 0, 0))
    box("RoofBack", (5.2, 3.0, 0.18), (0, 1.28, 7.82), m_roof, 0.03, rot=(math.radians(-28), 0, 0))


def main():
    argv = sys.argv
    out = argv[argv.index("--") + 1] if "--" in argv else "public/models/shophouse.glb"
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    build_shophouse()
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True)
    print("Exported stylized Blender GLB:", out)


if __name__ == "__main__":
    main()
