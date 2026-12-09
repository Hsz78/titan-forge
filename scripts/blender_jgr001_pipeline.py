import argparse
import os
import sys
import bpy
from mathutils import Vector

# =============================================================================
# JGR-001 IRON WALL — Blender 4.x 自动化拆分整理、原点对齐、减面与 GLB 导出脚本
# 运行示例:
#   blender --background --python scripts/blender_jgr001_pipeline.py -- \
#     --input raw_jgr001.glb --output public/models/jgr-001.glb --normalize
# =============================================================================

HIERARCHY_SPEC = {
    "Head": ["Head_Armor", "Head_Visor", "Head_Sensors"],
    "Torso": ["Torso_Main", "Chest_Armor", "Chest_Core", "Abdomen"],
    "Shoulder": ["Shoulder_L", "Shoulder_R", "Hydraulic_L", "Hydraulic_R"],
    "Arms": [
        "UpperArm_L", "UpperArm_R",
        "Forearm_L", "Forearm_R",
        "Weapon_L", "Weapon_R",
    ],
    "Back": ["Back_Frame", "Thruster_L", "Thruster_R", "Cooling_System"],
    "Legs": [
        "Thigh_L", "Thigh_R",
        "Knee_L", "Knee_R",
        "Shin_L", "Shin_R",
        "Foot_L", "Foot_R",
    ],
}

# 各部件相对自身包围盒的机械枢轴锚点 (rx, ry, rz) in [0..1]
PIVOT_ANCHOR_RATIO = {
    "Head_Armor": (0.5, 0.5, 0.15),
    "Head_Visor": (0.5, 0.2, 0.5),
    "Head_Sensors": (0.5, 0.5, 0.3),
    "Torso_Main": (0.5, 0.5, 0.5),
    "Chest_Armor": (0.5, 0.2, 0.5),
    "Chest_Core": (0.5, 0.5, 0.5),
    "Abdomen": (0.5, 0.5, 0.5),
    "Shoulder_L": (0.2, 0.5, 0.45),
    "Shoulder_R": (0.8, 0.5, 0.45),
    "Hydraulic_L": (0.3, 0.5, 0.5),
    "Hydraulic_R": (0.7, 0.5, 0.5),
    "UpperArm_L": (0.5, 0.5, 0.85),
    "UpperArm_R": (0.5, 0.5, 0.85),
    "Forearm_L": (0.5, 0.5, 0.85),
    "Forearm_R": (0.5, 0.5, 0.85),
    "Weapon_L": (0.5, 0.5, 0.75),
    "Weapon_R": (0.5, 0.5, 0.75),
    "Back_Frame": (0.5, 0.8, 0.5),
    "Thruster_L": (0.5, 0.75, 0.6),
    "Thruster_R": (0.5, 0.75, 0.6),
    "Cooling_System": (0.5, 0.7, 0.5),
    "Thigh_L": (0.5, 0.5, 0.88),
    "Thigh_R": (0.5, 0.5, 0.88),
    "Knee_L": (0.5, 0.5, 0.5),
    "Knee_R": (0.5, 0.5, 0.5),
    "Shin_L": (0.5, 0.5, 0.85),
    "Shin_R": (0.5, 0.5, 0.85),
    "Foot_L": (0.5, 0.5, 0.0),
    "Foot_R": (0.5, 0.5, 0.0),
}

# 单部件三角面预算上限（整机控制在 ~65k Tris 以适配 RTX 4060 Laptop 120 FPS）
TARGET_TRIS_BY_GROUP = {
    "Head": 3500,
    "Torso": 4500,
    "Shoulder": 3500,
    "Arms": 3000,
    "Back": 4000,
    "Legs": 3000,
}

# 标准工业 PBR 材质表
PBR_PRESETS = {
    "MAT_Gunmetal_Armor": ((0.22, 0.25, 0.29, 1.0), 0.86, 0.34, None, 0.0),
    "MAT_Inner_Frame": ((0.06, 0.07, 0.09, 1.0), 0.88, 0.44, None, 0.0),
    "MAT_Machined_Silver": ((0.55, 0.59, 0.64, 1.0), 0.92, 0.26, None, 0.0),
    "MAT_Hazard_Orange": ((0.82, 0.36, 0.08, 1.0), 0.58, 0.36, None, 0.0),
    "MAT_Emissive_Orange": ((0.18, 0.08, 0.02, 1.0), 0.30, 0.20, (1.0, 0.46, 0.08, 1.0), 6.0),
}


def get_world_bbox(obj: bpy.types.Object):
    corners = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    xs = [c.x for c in corners]
    ys = [c.y for c in corners]
    zs = [c.z for c in corners]
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def ensure_empty(name: str, parent=None) -> bpy.types.Object:
    obj = bpy.data.objects.get(name)
    if obj is None:
        obj = bpy.data.objects.new(name, None)
        obj.empty_display_type = "PLAIN_AXES"
        obj.empty_display_size = 0.25
        bpy.context.scene.collection.objects.link(obj)
    if parent is not None and obj.parent != parent:
        obj.parent = parent
    return obj


def ensure_pbr_materials():
    created = {}
    for mat_name, (base_col, metal, rough, emit_col, emit_str) in PBR_PRESETS.items():
        mat = bpy.data.materials.get(mat_name)
        if mat is None:
            mat = bpy.data.materials.new(name=mat_name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = base_col
            bsdf.inputs["Metallic"].default_value = metal
            bsdf.inputs["Roughness"].default_value = rough
            if emit_col is not None and "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = emit_col
                bsdf.inputs["Emission Strength"].default_value = emit_str
        created[mat_name] = mat
    return created


def normalize_height_and_ground(meshes, target_height_m=4.80, floor_z=-2.42):
    """统一将机甲缩放到 Web 场景标准高度 (4.80 单位) 且足底精确贴合指定平面。"""
    if not meshes:
        return
    all_min = Vector((1e9, 1e9, 1e9))
    all_max = Vector((-1e9, -1e9, -1e9))
    for obj in meshes:
        bmin, bmax = get_world_bbox(obj)
        all_min.x = min(all_min.x, bmin.x)
        all_min.y = min(all_min.y, bmin.y)
        all_min.z = min(all_min.z, bmin.z)
        all_max.x = max(all_max.x, bmax.x)
        all_max.y = max(all_max.y, bmax.y)
        all_max.z = max(all_max.z, bmax.z)

    height = max(1e-4, all_max.z - all_min.z)
    scale_factor = target_height_m / height
    center_x = (all_min.x + all_max.x) * 0.5
    center_y = (all_min.y + all_max.y) * 0.5

    for obj in meshes:
        obj.location.x = (obj.location.x - center_x) * scale_factor
        obj.location.y = (obj.location.y - center_y) * scale_factor
        obj.location.z = (obj.location.z - all_min.z) * scale_factor + floor_z
        obj.scale *= scale_factor

    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def set_origin_by_ratio(obj: bpy.types.Object, ratio=(0.5, 0.5, 0.5)):
    bmin, bmax = get_world_bbox(obj)
    target = Vector((
        bmin.x + (bmax.x - bmin.x) * ratio[0],
        bmin.y + (bmax.y - bmin.y) * ratio[1],
        bmin.z + (bmax.z - bmin.z) * ratio[2],
    ))
    bpy.context.scene.cursor.location = target
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR", center="MEDIAN")


def clean_and_decimate_mesh(obj: bpy.types.Object, max_tris: int):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    obj.data.calc_loop_triangles()
    current_tris = len(obj.data.loop_triangles)
    if current_tris > max_tris:
        ratio = max(0.08, max_tris / float(current_tris))
        dec = obj.modifiers.new(name="JGR_Decimate", type="DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = ratio
        dec.use_collapse_triangulate = False
        bpy.ops.object.modifier_apply(modifier=dec.name)

    wn = obj.modifiers.new(name="JGR_WeightedNormal", type="WEIGHTED_NORMAL")
    wn.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=wn.name)


def build_hierarchy_and_validate():
    root = ensure_empty("JGR-001")
    group_empties = {g: ensure_empty(g, parent=root) for g in HIERARCHY_SPEC}
    materials = ensure_pbr_materials()

    found_parts = []
    missing_parts = []

    for group_name, part_names in HIERARCHY_SPEC.items():
        parent_empty = group_empties[group_name]
        max_tris = TARGET_TRIS_BY_GROUP[group_name]

        for part_name in part_names:
            obj = bpy.data.objects.get(part_name)
            if obj is None or obj.type != "MESH":
                missing_parts.append(part_name)
                continue

            found_parts.append(obj)
            set_origin_by_ratio(obj, PIVOT_ANCHOR_RATIO.get(part_name, (0.5, 0.5, 0.5)))
            world_mat = obj.matrix_world.copy()
            obj.parent = parent_empty
            obj.matrix_world = world_mat

            clean_and_decimate_mesh(obj, max_tris)

            if len(obj.data.materials) == 0:
                if part_name in ("Head_Visor", "Chest_Core"):
                    obj.data.materials.append(materials["MAT_Emissive_Orange"])
                elif part_name in ("Abdomen", "Back_Frame", "Hydraulic_L", "Hydraulic_R"):
                    obj.data.materials.append(materials["MAT_Inner_Frame"])
                else:
                    obj.data.materials.append(materials["MAT_Gunmetal_Armor"])

            obj["partId"] = part_name
            obj["assemblyGroup"] = group_name

    print(f"[JGR-001] 已整理部件: {len(found_parts)} / 29")
    if missing_parts:
        print(f"[JGR-001] 尚未找到以下命名部件（请检查拆分命名）: {', '.join(missing_parts)}")
    return root, found_parts


def export_glb(output_path: str):
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_extras=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"[JGR-001] Three.js 优化版 GLB 已导出: {output_path}")


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="JGR-001 IRON WALL Blender 预处理与导出管线")
    parser.add_argument("--input", type=str, default="", help="可选：待导入的原始 GLB 文件路径")
    parser.add_argument("--output", type=str, default="", help="可选：导出优化后的 Three.js GLB 路径")
    parser.add_argument("--normalize", action="store_true", help="是否自动归一化身高至 4.80 并贴地")
    args = parser.parse_args(argv)

    if args.input and os.path.exists(args.input):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=args.input)

    if args.normalize:
        all_meshes = [o for o in bpy.data.objects if o.type == "MESH"]
        normalize_height_and_ground(all_meshes, target_height_m=4.80, floor_z=-2.42)

    build_hierarchy_and_validate()

    if args.output:
        export_glb(args.output)


if __name__ == "__main__":
    main()
