"""
Blender Headless Asset Builder: Stylized City Bus -> public/models/city_bus.glb
-------------------------------------------------------------------------------
Run headless on CPU (takes ~1-2 seconds, NO GPU needed!):
    blender --background --python scripts/blender/make_bus_glb.py -- public/models/city_bus.glb

Then use it inside any location JSON or locations/_objects.json:
    { "gltf": "models/city_bus.glb", "bounds": [7.6, 3.0, 2.4], "at": [-4.6, 0, 2.2], "turn": -16 }

Location3D.tsx automatically applies:
  - Bottom-center grounding at (0, 0, 0)
  - Stylized twoTone shading + warm PointLight illumination
  - Crisp InkPass world outlines
  - Real directional shadow casting & receiving
"""
import sys
import os
import math
import bpy
import bmesh


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = 0.75
    if emission > 0:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def add_beveled_box(name, size, loc, mat, bevel=0.05, rot=(0, 0, 0)):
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


def add_wheel(name, loc, tire_mat, rim_mat):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=24, radius=0.48, depth=0.28,
        location=loc, rotation=(math.pi / 2, 0, 0),
    )
    tire = bpy.context.active_object
    tire.name = name + "_tire"
    mod = tire.modifiers.new("Bevel", "BEVEL")
    mod.width = 0.04
    mod.segments = 2
    bpy.ops.object.modifier_apply(modifier=mod.name)
    tire.data.materials.append(tire_mat)

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16, radius=0.25, depth=0.31,
        location=loc, rotation=(math.pi / 2, 0, 0),
    )
    rim = bpy.context.active_object
    rim.name = name + "_rim"
    rim.data.materials.append(rim_mat)


def build_bus():
    clear_scene()
    m_blue = make_mat("BusBlue", (0.15, 0.36, 0.58, 1.0))
    m_cream = make_mat("BusCream", (0.90, 0.87, 0.80, 1.0))
    m_stripe = make_mat("BusStripe", (0.91, 0.66, 0.20, 1.0))
    m_dark = make_mat("BusDark", (0.11, 0.14, 0.19, 1.0))
    m_glass = make_mat("BusGlass", (0.20, 0.34, 0.50, 1.0))
    m_lit = make_mat("BusInteriorGlow", (1.0, 0.87, 0.58, 1.0), emission=2.0)
    m_head = make_mat("Headlight", (1.0, 0.95, 0.78, 1.0), emission=3.0)
    m_tail = make_mat("Taillight", (1.0, 0.24, 0.24, 1.0), emission=2.5)
    m_led = make_mat("RouteLED", (1.0, 0.70, 0.20, 1.0), emission=2.4)
    m_tire = make_mat("Tire", (0.08, 0.09, 0.12, 1.0))
    m_rim = make_mat("Rim", (0.70, 0.74, 0.80, 1.0))

    # Chassis, lower body, stripe, upper cabin, roof & AC pods (Z-up in Blender -> Y-up in glTF)
    add_beveled_box("Chassis", (7.2, 2.15, 0.36), (0, 0, 0.44), m_dark, 0.03)
    add_beveled_box("LowerBody", (7.5, 2.34, 1.02), (0, 0, 0.96), m_blue, 0.08)
    add_beveled_box("Stripe", (7.56, 2.38, 0.14), (0, 0, 1.38), m_stripe, 0.02)
    add_beveled_box("UpperCabin", (7.42, 2.30, 1.24), (0, 0, 2.04), m_cream, 0.10)
    add_beveled_box("RoofCap", (7.10, 2.12, 0.18), (0, 0, 2.70), m_cream, 0.06)
    add_beveled_box("AC_Rear", (1.75, 1.30, 0.26), (-1.2, 0, 2.90), m_rim, 0.06)
    add_beveled_box("AC_Front", (1.50, 1.22, 0.24), (1.1, 0, 2.89), m_rim, 0.06)

    # Bumpers
    add_beveled_box("BumperFront", (0.24, 2.40, 0.28), (3.76, 0, 0.48), m_dark, 0.05)
    add_beveled_box("BumperRear", (0.24, 2.40, 0.28), (-3.76, 0, 0.48), m_dark, 0.05)

    # Front windshield, LED header, headlights & taillights
    add_beveled_box("WindshieldFrame", (0.08, 2.08, 1.18), (3.72, 0, 1.94), m_dark, 0.02)
    add_beveled_box("WindshieldGlass", (0.05, 1.92, 1.02), (3.75, 0, 1.94), m_glass, 0.01)
    add_beveled_box("LEDHousing", (0.08, 1.48, 0.24), (3.72, 0, 2.54), m_dark, 0.02)
    add_beveled_box("LEDStrip", (0.04, 1.26, 0.14), (3.75, 0, 2.54), m_led, 0.0)
    add_beveled_box("HeadL", (0.10, 0.34, 0.20), (3.74, 0.78, 0.84), m_head, 0.03)
    add_beveled_box("HeadR", (0.10, 0.34, 0.20), (3.74, -0.78, 0.84), m_head, 0.03)
    add_beveled_box("TailL", (0.10, 0.30, 0.22), (-3.74, 0.80, 0.86), m_tail, 0.03)
    add_beveled_box("TailR", (0.10, 0.30, 0.22), (-3.74, -0.80, 0.86), m_tail, 0.03)

    # 4 lit side windows on both sides + folding front door
    for i in range(4):
        wx = -2.45 + i * 1.48
        for side in (-1, 1):
            add_beveled_box(f"WinF_{i}_{side}", (1.36, 0.08, 0.98), (wx, side * 1.15, 1.92), m_dark, 0.02)
            add_beveled_box(f"WinG_{i}_{side}", (1.22, 0.05, 0.84), (wx, side * 1.18, 1.92), m_lit, 0.01)
            add_beveled_box(f"WinM_{i}_{side}", (0.06, 0.06, 0.86), (wx, side * 1.19, 1.92), m_dark, 0.0)

    # Folding passenger door (+Y side in Blender = +Z front-facing side in glTF)
    add_beveled_box("DoorFrame", (0.98, 0.08, 1.92), (2.78, -1.15, 1.46), m_dark, 0.02)
    add_beveled_box("DoorGlass1", (0.38, 0.05, 1.56), (2.54, -1.18, 1.46), m_lit, 0.01)
    add_beveled_box("DoorGlass2", (0.38, 0.05, 1.56), (3.02, -1.18, 1.46), m_lit, 0.01)

    # 4 Wheels
    for wx in (-2.2, 2.2):
        for wy in (-1.12, 1.12):
            add_wheel(f"Wheel_{wx}_{wy}", (wx, wy, 0.48), m_tire, m_rim)


def main():
    argv = sys.argv
    out = argv[argv.index("--") + 1] if "--" in argv else "public/models/city_bus.glb"
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    build_bus()
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
    )
    print("Exported stylized Blender GLB:", out)


if __name__ == "__main__":
    main()
