import * as THREE from 'three'
import {
  mergeGeometries,
  toCreasedNormals,
} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const MAT_SLOT = {
  GUNMETAL_DARK: 0,
  GUNMETAL_MID: 1,
  GUNMETAL_HEAVY: 2,
  MACHINED_SILVER: 3,
  INNER_FRAME: 4,
  CHROME_PISTON: 5,
  COPPER_HYDRAULIC: 6,
  HAZARD_ORANGE: 7,
  DARK_VENT: 8,
  REACTOR_RING: 9,
  REACTOR_CENTER: 10,
  VISOR_GLOW: 11,
  THRUSTER_GLOW: 12,
  BLADE_EDGE: 13,
  PLASMA_GLOW: 14,
} as const

export type MatSlotIndex = (typeof MAT_SLOT)[keyof typeof MAT_SLOT]

const _mat4 = new THREE.Matrix4()
const _pos = new THREE.Vector3()
const _quat = new THREE.Quaternion()
const _euler = new THREE.Euler()
const _scale = new THREE.Vector3()

export interface TransformOpts {
  pos?: [number, number, number]
  rot?: [number, number, number]
  scale?: [number, number, number]
  /** 硬表面折痕角（弧度），默认 38° */
  creaseAngle?: number
  /** 局部腔体环境光遮蔽系数 */
  aoMultiplier?: number
}

function flipWindingOrderNonIndexed(geo: THREE.BufferGeometry) {
  const pos = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < pos.count; i += 3) {
    for (const attr of [pos, uv]) {
      if (!attr) continue
      const itemSize = attr.itemSize
      const arr = attr.array as Float32Array
      for (let k = 0; k < itemSize; k++) {
        const idx1 = (i + 1) * itemSize + k
        const idx2 = (i + 2) * itemSize + k
        const tmp = arr[idx1]
        arr[idx1] = arr[idx2]
        arr[idx2] = tmp
      }
    }
  }
}

/**
 * 安全克隆源几何体（绝不原地修改共享母模！）、执行空间变换、修正镜像绕序、
 * 生成硬表面锐利折痕法线并烘焙三向投影 UV 与腔体 AO 顶点色。
 */
export function prepareHardSurfaceGeo(
  source: THREE.BufferGeometry,
  opts?: TransformOpts,
): THREE.BufferGeometry {
  // 关键：必须先克隆并转为非索引几何体，防止 toCreasedNormals 原地修改共享母模导致坐标累加错位！
  const working = source.index ? source.toNonIndexed() : source.clone()

  if (opts?.pos || opts?.rot || opts?.scale) {
    _pos.set(...(opts.pos ?? [0, 0, 0]))
    _euler.set(...(opts.rot ?? [0, 0, 0]))
    _quat.setFromEuler(_euler)
    _scale.set(...(opts.scale ?? [1, 1, 1]))
    _mat4.compose(_pos, _quat, _scale)
    working.applyMatrix4(_mat4)

    const det = _scale.x * _scale.y * _scale.z
    if (det < 0) {
      flipWindingOrderNonIndexed(working)
    }
  }

  // 在变换与镜像绕序修正之后统一计算硬表面折痕法线，确保所有面法线 100% 朝外且棱角锐利
  const crease = opts?.creaseAngle ?? (Math.PI * 38) / 180
  working.computeVertexNormals()
  const geo = toCreasedNormals(working, crease)
  if (geo !== working) {
    working.dispose()
  }

  // 统一生成无拉伸世界尺度三向盒式投影 UV，让所有装甲板的接缝/铆钉/划痕比例完全一致
  const posAttr = geo.getAttribute('position')
  const normAttr = geo.getAttribute('normal')
  const count = posAttr.count
  const uvs = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i)
    const y = posAttr.getY(i)
    const z = posAttr.getZ(i)
    const nx = normAttr ? Math.abs(normAttr.getX(i)) : 0
    const ny = normAttr ? Math.abs(normAttr.getY(i)) : 0
    const nz = normAttr ? Math.abs(normAttr.getZ(i)) : 1
    if (nx >= ny && nx >= nz) {
      uvs[i * 2] = z * 1.15
      uvs[i * 2 + 1] = y * 1.15
    } else if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x * 1.15
      uvs[i * 2 + 1] = z * 1.15
    } else {
      uvs[i * 2] = x * 1.15
      uvs[i * 2 + 1] = y * 1.15
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))

  for (const key of Object.keys(geo.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      geo.deleteAttribute(key)
    }
  }

  // 烘焙适度硬表面腔体 AO 与朝上斜面高光权重
  const colors = new Float32Array(count * 3)
  const aoBase = opts?.aoMultiplier ?? 1.0
  geo.computeBoundingBox()
  const bb = geo.boundingBox!
  const spanY = Math.max(0.05, bb.max.y - bb.min.y)

  for (let i = 0; i < count; i++) {
    const y = posAttr.getY(i)
    const ny = normAttr ? normAttr.getY(i) : 0
    const nz = normAttr ? normAttr.getZ(i) : 0
    const localH = (y - bb.min.y) / spanY
    const directionalAO = 0.88 + 0.12 * localH + 0.06 * ny + 0.03 * Math.abs(nz)
    const shade = Math.max(0.68, Math.min(1.08, directionalAO * aoBase))
    colors[i * 3] = shade
    colors[i * 3 + 1] = shade
    colors[i * 3 + 2] = shade
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

  return geo
}

export class RigidPartBuilder {
  private buckets = new Map<MatSlotIndex, THREE.BufferGeometry[]>()

  add(
    slot: MatSlotIndex,
    geometry: THREE.BufferGeometry,
    opts?: TransformOpts,
  ): this {
    const prepared = prepareHardSurfaceGeo(geometry, opts)
    let list = this.buckets.get(slot)
    if (!list) {
      list = []
      this.buckets.set(slot, list)
    }
    list.push(prepared)
    return this
  }

  addBox(
    slot: MatSlotIndex,
    size: [number, number, number],
    opts?: TransformOpts,
  ): this {
    const g = new THREE.BoxGeometry(size[0], size[1], size[2])
    this.add(slot, g, opts)
    g.dispose()
    return this
  }

  addCylinder(
    slot: MatSlotIndex,
    rTop: number,
    rBot: number,
    height: number,
    radialSegs = 16,
    opts?: TransformOpts,
  ): this {
    const g = new THREE.CylinderGeometry(rTop, rBot, height, radialSegs)
    this.add(slot, g, opts)
    g.dispose()
    return this
  }

  addSphere(
    slot: MatSlotIndex,
    radius: number,
    segs = 16,
    opts?: TransformOpts,
  ): this {
    const g = new THREE.SphereGeometry(radius, segs, segs)
    this.add(slot, g, { ...opts, creaseAngle: Math.PI * 0.45 })
    g.dispose()
    return this
  }

  addTorus(
    slot: MatSlotIndex,
    radius: number,
    tube: number,
    radialSegs = 10,
    tubularSegs = 24,
    opts?: TransformOpts,
  ): this {
    const g = new THREE.TorusGeometry(radius, tube, radialSegs, tubularSegs)
    this.add(slot, g, { ...opts, creaseAngle: Math.PI * 0.45 })
    g.dispose()
    return this
  }

  addHydraulicActuator(
    p1: [number, number, number],
    p2: [number, number, number],
    radius = 0.036,
    barrelSlot: MatSlotIndex = MAT_SLOT.COPPER_HYDRAULIC,
  ): this {
    const v1 = new THREE.Vector3(...p1)
    const v2 = new THREE.Vector3(...p2)
    const dir = new THREE.Vector3().subVectors(v2, v1)
    const len = dir.length()
    if (len < 0.02) return this

    const mid = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5)
    const up = new THREE.Vector3(0, 1, 0)
    const quat = new THREE.Quaternion().setFromUnitVectors(
      up,
      dir.clone().normalize(),
    )
    const eul = new THREE.Euler().setFromQuaternion(quat)
    const rot: [number, number, number] = [eul.x, eul.y, eul.z]

    this.addCylinder(
      MAT_SLOT.CHROME_PISTON,
      radius * 0.64,
      radius * 0.64,
      len * 0.94,
      12,
      { pos: [mid.x, mid.y, mid.z], rot },
    )

    const barrelCenter = new THREE.Vector3().lerpVectors(v1, v2, 0.34)
    this.addCylinder(barrelSlot, radius, radius, len * 0.56, 14, {
      pos: [barrelCenter.x, barrelCenter.y, barrelCenter.z],
      rot,
    })

    const glandCenter = new THREE.Vector3().lerpVectors(v1, v2, 0.62)
    this.addCylinder(
      MAT_SLOT.MACHINED_SILVER,
      radius * 1.14,
      radius * 1.14,
      Math.min(0.05, len * 0.11),
      14,
      { pos: [glandCenter.x, glandCenter.y, glandCenter.z], rot },
    )

    for (const t of [0.04, 0.96]) {
      const cPos = new THREE.Vector3().lerpVectors(v1, v2, t)
      this.addCylinder(
        MAT_SLOT.INNER_FRAME,
        radius * 1.14,
        radius * 1.14,
        Math.min(0.06, len * 0.12),
        12,
        { pos: [cPos.x, cPos.y, cPos.z], rot, aoMultiplier: 0.88 },
      )
    }

    return this
  }

  addRotaryJointDrum(
    pos: [number, number, number],
    outerRadius: number,
    width: number,
    axis: 'x' | 'z' = 'x',
  ): this {
    const rot: [number, number, number] =
      axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]

    this.addCylinder(MAT_SLOT.INNER_FRAME, outerRadius, outerRadius, width, 24, {
      pos,
      rot,
      aoMultiplier: 0.88,
    })
    this.addCylinder(
      MAT_SLOT.MACHINED_SILVER,
      outerRadius * 0.72,
      outerRadius * 0.72,
      width + 0.03,
      20,
      { pos, rot },
    )
    this.addCylinder(
      MAT_SLOT.GUNMETAL_DARK,
      outerRadius * 0.46,
      outerRadius * 0.46,
      width + 0.055,
      16,
      { pos, rot },
    )
    this.addCylinder(
      MAT_SLOT.COPPER_HYDRAULIC,
      outerRadius * 0.22,
      outerRadius * 0.22,
      width + 0.075,
      12,
      { pos, rot },
    )
    return this
  }

  addHydraulicHose(
    pts: [number, number, number][],
    radius = 0.022,
    tubularSegs = 14,
  ): this {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(...p)),
    )
    const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, radius, 8, false)
    this.add(MAT_SLOT.INNER_FRAME, tubeGeo, {
      creaseAngle: Math.PI * 0.45,
      aoMultiplier: 0.8,
    })
    tubeGeo.dispose()
    return this
  }

  build(): THREE.BufferGeometry {
    const slotMergedGeos: THREE.BufferGeometry[] = []
    const slotIndices: MatSlotIndex[] = []

    const sortedSlots = Array.from(this.buckets.keys()).sort((a, b) => a - b)
    for (const slot of sortedSlots) {
      const list = this.buckets.get(slot)!
      if (list.length === 0) continue
      const singleSlotGeo =
        list.length === 1 ? list[0] : mergeGeometries(list, false)
      if (list.length > 1) {
        list.forEach((g) => g.dispose())
      }
      slotMergedGeos.push(singleSlotGeo)
      slotIndices.push(slot)
    }

    if (slotMergedGeos.length === 0) {
      return new THREE.BufferGeometry()
    }

    const finalGeo = mergeGeometries(slotMergedGeos, true)
    slotMergedGeos.forEach((g) => g.dispose())

    for (let i = 0; i < finalGeo.groups.length; i++) {
      finalGeo.groups[i].materialIndex = slotIndices[i]
    }

    finalGeo.computeBoundingSphere()
    finalGeo.computeBoundingBox()
    this.buckets.clear()
    return finalGeo
  }
}
