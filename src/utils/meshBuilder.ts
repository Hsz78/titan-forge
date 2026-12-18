import * as THREE from 'three'
import {
  mergeGeometries,
  toCreasedNormals,
} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * 关圣帝君 × 《环太平洋》（危险流浪者 / 暴风赤红）万吨重工机甲材质槽位
 */
export const MAT_SLOT = {
  ARMOR_MAIN: 0,      // 玄青绿/战舰暗翡翠重钢烤漆（1024px 4通道耦合法线/金属度/粗糙度/战损贴图）
  ARMOR_SECONDARY: 1, // 深暗玄青战舰装甲副色（同绑 4 通道重工战损贴图）
  OILED_GUNMETAL: 2,  // 重油污枪灰钢骨架/液压/长髯骨节/刀柄（高反光拉丝重钢）
  COLD_STEEL: 3,      // 冷钢弯月刀身/镀铬液压活塞杆/16叶钛钢涡轮
  ANTIQUE_BRONZE: 4,  // 锻造古青铜金：盔冠/凤翅/兽首吞肩/护心镜/龙首护手
  JUJUBE_RED: 5,      // 暴风赤红质感重枣暗朱红：关公面甲/机械披风内衬/战裙内衬
  COPPER_COIL: 6,     // 暗紫铜电磁感应线圈与动力铜管
  DARK_CAVITY: 7,     // 反应堆深凹内壁与散热排风腔
  PLASMA_CORE: 8,     // 胸口八卦太极核能炉琥珀金高亮核心
  VISOR_EMISSIVE: 9,  // 关公狭长上挑炽金丹凤眼目镜
  BLADE_EMISSIVE: 10, // 青龙偃月大刀炽橙色等离子热能刃口
  DRAGON_MAW: 11,     // 左肩龙首暗猩红散热口腔内壁 #7a0c0c
  DRAGON_MAW_GLOW: 12,// 左肩龙首口腔内层熔岩红自发光核心 #cc1111
  DRAGON_EYE: 13,     // 左肩龙首深嵌猩红电子龙眼 #ff2222
  GUANDAO_BLADE: 14,  // 青龙偃月刀身：深墨绿冷铁暗钢 #182620
  GUANDAO_EDGE: 15,   // 青龙偃月刀开刃区：寒光冷银精钢 #d8e2eb
  BEARD_STEEL: 16,    // 关公柳叶长髯：深乌黑拉丝暗钢 #15181e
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
  /** 硬表面折痕角（弧度），默认 36° */
  creaseAngle?: number
  /** 局部腔体环境光遮蔽系数（内构与凹槽越深越小，塑造万吨机甲重量感） */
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
 * 构建真实倒角厚重舰钢板块（ExtrudeGeometry + bevelEnabled），捕捉影棚冷暖高光与掉漆棱线。
 */
export function createBevelBoxGeometry(
  w: number,
  h: number,
  d: number,
  bevel = 0.036,
): THREE.ExtrudeGeometry {
  const b = Math.max(0.005, Math.min(bevel, w * 0.24, h * 0.24, d * 0.34))
  const iw = Math.max(0.004, w - b * 2)
  const ih = Math.max(0.004, h - b * 2)
  const id = Math.max(0.004, d - b * 2)
  const hw = iw / 2
  const hh = ih / 2

  const shape = new THREE.Shape()
  shape.moveTo(-hw, -hh)
  shape.lineTo(hw, -hh)
  shape.lineTo(hw, hh)
  shape.lineTo(-hw, hh)
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: id,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
  })
  geo.center()
  return geo
}

/**
 * 安全克隆源几何体（绝不原地修改共享母模！）、执行空间变换、修正镜像绕序、
 * 生成硬表面 36° 折痕法线、烘焙无拉伸三向盒式投影 UV，并烘焙电影级腔体与自下而上重工 AO 权重。
 */
export function prepareHardSurfaceGeo(
  source: THREE.BufferGeometry,
  opts?: TransformOpts,
): THREE.BufferGeometry {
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

  const crease = opts?.creaseAngle ?? (Math.PI * 36) / 180
  working.computeVertexNormals()
  const geo = toCreasedNormals(working, crease)
  if (geo !== working) {
    working.dispose()
  }

  // 10 单位世界尺度无拉伸三向盒式投影 UV（确保重力向下的机油流痕、海洋锈迹与铆钉比例统一锐利！）
  const UV_SCALE = 0.23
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
      uvs[i * 2] = z * UV_SCALE
      uvs[i * 2 + 1] = y * UV_SCALE
    } else if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x * UV_SCALE
      uvs[i * 2 + 1] = z * UV_SCALE
    } else {
      uvs[i * 2] = x * UV_SCALE
      uvs[i * 2 + 1] = y * UV_SCALE
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))

  for (const key of Object.keys(geo.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      geo.deleteAttribute(key)
    }
  }

  // 《环太平洋》重工电影级顶点 AO：强化下表面阴影、板块夹缝暗部与底盘泥尘压重感，根治塑料发平！
  const aoBase = opts?.aoMultiplier ?? 1.0
  const colors = new Float32Array(count * 3)
  geo.computeBoundingBox()
  const bb = geo.boundingBox!
  const yMin = bb.min.y
  const ySpan = Math.max(bb.max.y - yMin, 0.001)

  for (let i = 0; i < count; i++) {
    const wy = posAttr.getY(i)
    const ny = normAttr ? normAttr.getY(i) : 0
    const yNorm = (wy - yMin) / ySpan
    // 顶部受光饱满、底面沉重压暗（0.68..1.00），塑造万吨钢铁体量感
    const hemiAO = 0.72 + 0.28 * Math.max(0, ny * 0.5 + 0.5)
    const gradAO = 0.86 + 0.14 * yNorm
    // 脚踝与小腿下端轻微海洋盐碱/混凝土粉尘微压暗（与流浪者/暴风赤红一致！）
    const groundWeight = wy < 1.6 ? 0.86 + 0.14 * Math.max(0, wy / 1.6) : 1.0
    const shade = Math.min(
      1.0,
      Math.max(0.42, aoBase * hemiAO * gradAO * groundWeight),
    )
    // 极微弱暖锈/冷钢微妙色偏（下沿微暖尘、顶面纯冷钢）
    const dustWarm = wy < 1.3 ? (1 - Math.max(0, wy / 1.3)) * 0.04 : 0
    colors[i * 3] = Math.min(1.0, shade + dustWarm)
    colors[i * 3 + 1] = shade
    colors[i * 3 + 2] = Math.max(0.38, shade - dustWarm * 0.7)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

  return geo
}

/**
 * 刚体多材质组合并构建器：合批降低 Draw Call，配合精简分段数稳跑 60+ FPS。
 */
export class RigidPartBuilder {
  private buckets = new Map<MatSlotIndex, THREE.BufferGeometry[]>()

  add(
    slot: MatSlotIndex,
    source: THREE.BufferGeometry,
    opts?: TransformOpts,
  ): this {
    const prepared = prepareHardSurfaceGeo(source, opts)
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
    const tmp = new THREE.BoxGeometry(size[0], size[1], size[2])
    this.add(slot, tmp, opts)
    tmp.dispose()
    return this
  }

  addBevelBox(
    slot: MatSlotIndex,
    size: [number, number, number],
    bevel = 0.032,
    opts?: TransformOpts,
  ): this {
    const tmp = createBevelBoxGeometry(size[0], size[1], size[2], bevel)
    this.add(slot, tmp, opts)
    tmp.dispose()
    return this
  }

  addCylinder(
    slot: MatSlotIndex,
    rTop: number,
    rBot: number,
    height: number,
    segs = 12,
    opts?: TransformOpts,
  ): this {
    const tmp = new THREE.CylinderGeometry(rTop, rBot, height, segs)
    this.add(slot, tmp, opts)
    tmp.dispose()
    return this
  }

  addSphere(
    slot: MatSlotIndex,
    radius: number,
    segs = 10,
    opts?: TransformOpts,
  ): this {
    const tmp = new THREE.SphereGeometry(radius, segs, Math.max(7, segs - 2))
    this.add(slot, tmp, opts)
    tmp.dispose()
    return this
  }

  addTorus(
    slot: MatSlotIndex,
    radius: number,
    tube: number,
    radialSegs = 6,
    tubularSegs = 16,
    opts?: TransformOpts,
  ): this {
    const tmp = new THREE.TorusGeometry(radius, tube, radialSegs, tubularSegs)
    this.add(slot, tmp, opts)
    tmp.dispose()
    return this
  }

  /** 《环太平洋》流浪者/暴风赤红式粗大双级液压减震缸（重油污枪灰缸筒 + 古青铜密封环 + 镀铬冷钢活塞杆 + 双球铰耳座） */
  addHydraulicActuator(
    from: [number, number, number],
    to: [number, number, number],
    radius = 0.095,
    barrelSlot: MatSlotIndex = MAT_SLOT.OILED_GUNMETAL,
  ): this {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const dir = new THREE.Vector3().subVectors(b, a)
    const len = dir.length()
    if (len < 1e-4) return this
    const dirN = dir.clone().normalize()
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dirN,
    )
    const euler = new THREE.Euler().setFromQuaternion(quat)
    const rot: [number, number, number] = [euler.x, euler.y, euler.z]

    const barrelLen = len * 0.56
    const barrelCenter = a.clone().addScaledVector(dirN, barrelLen * 0.5)
    this.addCylinder(barrelSlot, radius, radius * 1.08, barrelLen, 10, {
      pos: [barrelCenter.x, barrelCenter.y, barrelCenter.z],
      rot,
      aoMultiplier: 0.78,
    })

    const collarPos = a.clone().addScaledVector(dirN, barrelLen)
    this.addCylinder(
      MAT_SLOT.ANTIQUE_BRONZE,
      radius * 1.24,
      radius * 1.24,
      radius * 1.1,
      10,
      { pos: [collarPos.x, collarPos.y, collarPos.z], rot },
    )

    const rodLen = len * 0.48
    const rodCenter = a.clone().addScaledVector(dirN, len - rodLen * 0.5)
    this.addCylinder(
      MAT_SLOT.COLD_STEEL,
      radius * 0.56,
      radius * 0.56,
      rodLen,
      10,
      { pos: [rodCenter.x, rodCenter.y, rodCenter.z], rot },
    )

    for (const p of [a, b]) {
      this.addSphere(MAT_SLOT.OILED_GUNMETAL, radius * 0.96, 8, {
        pos: [p.x, p.y, p.z],
        aoMultiplier: 0.75,
      })
    }
    return this
  }

  /** 《环太平洋》重工行星齿轮旋转关节轴鼓（暴风赤红/流浪者关节视觉核心） */
  addRotaryJointDrum(
    pos: [number, number, number],
    radius: number,
    width: number,
    axis: 'x' | 'z' = 'x',
  ): this {
    const rot: [number, number, number] =
      axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]
    const torusRot: [number, number, number] =
      axis === 'x' ? [0, Math.PI / 2, 0] : [0, 0, 0]

    this.addCylinder(MAT_SLOT.OILED_GUNMETAL, radius, radius, width, 14, {
      pos,
      rot,
      aoMultiplier: 0.74,
    })
    for (const side of [-1, 1] as const) {
      const off = side * (width * 0.5 + 0.015)
      const p: [number, number, number] =
        axis === 'x'
          ? [pos[0] + off, pos[1], pos[2]]
          : [pos[0], pos[1], pos[2] + off]
      this.addTorus(
        MAT_SLOT.ANTIQUE_BRONZE,
        radius * 0.74,
        radius * 0.11,
        6,
        14,
        { pos: p, rot: torusRot },
      )
      this.addCylinder(
        MAT_SLOT.COLD_STEEL,
        radius * 0.38,
        radius * 0.38,
        0.05,
        10,
        { pos: p, rot },
      )
    }
    return this
  }

  /** 舰桥/机甲重型吊装耳环与滚架保护栏（流浪者肩颈标志性工业细节） */
  addLiftLug(
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    scale = 1.0,
  ): this {
    this.addBevelBox(
      MAT_SLOT.OILED_GUNMETAL,
      [0.14 * scale, 0.22 * scale, 0.24 * scale],
      0.016 * scale,
      { pos, rot, aoMultiplier: 0.78 },
    )
    this.addTorus(
      MAT_SLOT.COLD_STEEL,
      0.11 * scale,
      0.028 * scale,
      6,
      12,
      {
        pos: [pos[0], pos[1] + 0.12 * scale, pos[2]],
        rot,
      },
    )
    return this
  }

  /** 重型高压液压油管 / 颈部紫铜缆束 */
  addHydraulicHose(
    points: [number, number, number][],
    radius = 0.048,
    slot: MatSlotIndex = MAT_SLOT.DARK_CAVITY,
  ): this {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
    )
    const tube = new THREE.TubeGeometry(curve, 8, radius, 6, false)
    this.add(slot, tube, { aoMultiplier: 0.74 })
    tube.dispose()
    return this
  }

  build(): THREE.BufferGeometry {
    const slots = Array.from(this.buckets.keys()).sort((a, b) => a - b)
    const perSlotGeos: THREE.BufferGeometry[] = []
    const groupMeta: { materialIndex: number; count: number }[] = []

    for (const slot of slots) {
      const list = this.buckets.get(slot)!
      const mergedSlot =
        list.length === 1 ? list[0] : mergeGeometries(list, false)
      if (!mergedSlot) {
        throw new Error(`Failed to merge geometry bucket for slot ${slot}`)
      }
      if (list.length > 1) {
        list.forEach((g) => g.dispose())
      }
      perSlotGeos.push(mergedSlot)
      groupMeta.push({
        materialIndex: slot,
        count: mergedSlot.getAttribute('position').count,
      })
    }

    const finalGeo =
      perSlotGeos.length === 1
        ? perSlotGeos[0]
        : mergeGeometries(perSlotGeos, false)
    if (!finalGeo) {
      throw new Error('Failed to build final multi-group BufferGeometry')
    }
    if (perSlotGeos.length > 1) {
      perSlotGeos.forEach((g) => g.dispose())
    }

    finalGeo.clearGroups()
    let start = 0
    for (const gm of groupMeta) {
      finalGeo.addGroup(start, gm.count, gm.materialIndex)
      start += gm.count
    }

    finalGeo.computeBoundingBox()
    finalGeo.computeBoundingSphere()
    return finalGeo
  }
}
