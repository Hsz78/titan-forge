import * as THREE from 'three'
import {
  ALL_JGR_PART_IDS,
  JGR_PART_CATALOG,
  isJgrPartId,
  type JgrPartId,
} from '../data/jgr001Catalog'

export interface IndexedJgrGlb {
  root: THREE.Object3D
  parts: Partial<Record<JgrPartId, THREE.Object3D>>
  basePositions: Map<JgrPartId, THREE.Vector3>
  missingParts: JgrPartId[]
}

/**
 * 将通过 scripts/blender_jgr001_pipeline.py 导出的外部 GLB 场景按 29 个规范命名节点建立索引，
 * 使外部 Blender 模型可直接无缝接入 TITAN FORGE 的悬停高亮、点击选中、结构拆解与独立显隐系统。
 */
export function indexJgr001GlbScene(scene: THREE.Object3D): IndexedJgrGlb {
  const parts: Partial<Record<JgrPartId, THREE.Object3D>> = {}
  const basePositions = new Map<JgrPartId, THREE.Vector3>()

  scene.traverse((obj) => {
    const rawName = obj.userData?.partId ?? obj.name
    if (typeof rawName === 'string' && isJgrPartId(rawName)) {
      parts[rawName] = obj
      basePositions.set(rawName, obj.position.clone())
      obj.traverse((child) => {
        child.userData.partId = rawName
      })
    }
  })

  const missingParts = ALL_JGR_PART_IDS.filter((id) => !parts[id])

  return {
    root: scene,
    parts,
    basePositions,
    missingParts,
  }
}

/**
 * 统一对索引后的外部 GLB 执行平滑爆炸拆解与显隐同步（可在 useFrame 中零分配调用）。
 */
export function applyExplodeToIndexedGlb(
  indexed: IndexedJgrGlb,
  explodeFactor: number,
  hiddenParts: ReadonlySet<JgrPartId>,
) {
  for (const id of ALL_JGR_PART_IDS) {
    const node = indexed.parts[id]
    const base = indexed.basePositions.get(id)
    if (!node || !base) continue

    node.visible = !hiddenParts.has(id)
    const [ex, ey, ez] = JGR_PART_CATALOG[id].explodeOffset
    node.position.set(
      base.x + ex * explodeFactor,
      base.y + ey * explodeFactor,
      base.z + ez * explodeFactor,
    )
  }
}
