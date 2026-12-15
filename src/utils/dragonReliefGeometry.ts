import * as THREE from 'three'
import {
  MAT_SLOT,
  RigidPartBuilder,
  createBevelBoxGeometry,
  type MatSlotIndex,
} from './meshBuilder'

/**
 * 左肩「青龙吞肩」立体护肩（JGR-001「武圣」）—— 第一阶段防闪烁 + 凶狠化重构
 *
 * 坐标轴向核对（重构前已逐轴确认）：
 *   局部 +Z = 龙口正前方；经 dragonShoulderGroup 绕 Y 轴 -90° 后指向机体 -X（左肩外侧）
 *   局部 +Y = 头顶正上方（安装后仍为世界 +Y）
 *   局部 ±X = 头骨厚度方向；安装后映射到机体 ±Z（机体前后）
 *   ⇒ 上/下颚獠牙只沿 ±X 向口腔内侧倾、沿 ±Y 咬合；龙角一律向 -Z 后掠并把根部
 *     反向埋入颅骨 30%，不会向 +Z 漂出龙口，也不会悬空脱模。
 *
 * 抗 Z-fighting 原则：
 *   1) 所有叠加金饰 / 内衬 / 眼窝 / 齿列 / 格栅，与母体表面沿法线拉开 LAYER_GAP（0.012~0.02）；
 *   2) 同一位置不再保留任何共面旧网格（旧方块牙、旧眼片、旧黑口腔、旧悬空角全部删除）；
 *   3) 龙口内腔改为暗猩红散热腔 + 内层熔岩红自发光核心，并加横向金属格栅。
 *
 * 局部坐标系中的安全锚定计算：
 *   · 上颚主犬齿：牙根埋入上颚 30% 高度，牙尖向下探出口腔 70%；
 *   · 下颚副牙：牙根埋入下颌 30% 高度，牙尖向上与上牙交错咬合；
 *   · 龙角首段：根部沿生长方向负偏移 30% 段长，确保至少 25% 没入颅骨实体。
 */

const LAYER_GAP = 0.012
const HEAD_THICKNESS = 0.72
const HEAD_SCALE = 1.15
const HEAD_POS: [number, number, number] = [-3.22, 9.0, 0.3]
const JAW_HINGE = new THREE.Vector3(0, -0.06, 0.24)
const JAW_OPEN = 0.3

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/**
 * 在侧视轮廓 (z, y) 上挤出实体，厚度沿 ±X 居中。
 * taper：吻部向前收窄；topTaper：顶部向内收（上窄下宽），彻底打破长方体剪影。
 */
function profileSolid(
  points: [number, number][],
  thickness: number,
  bevel: number,
  taper = 0,
  topTaper = 0,
): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1])
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  })
  geo.rotateY(-Math.PI / 2)
  geo.translate(thickness / 2, 0, 0)

  if (taper > 0 || topTaper > 0) {
    const pos = geo.getAttribute('position')
    let maxZ = 0
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 0; i < pos.count; i++) {
      maxZ = Math.max(maxZ, pos.getZ(i))
      minY = Math.min(minY, pos.getY(i))
      maxY = Math.max(maxY, pos.getY(i))
    }
    const invMax = 1 / Math.max(maxZ, 0.001)
    const invY = 1 / Math.max(maxY - minY, 0.001)
    for (let i = 0; i < pos.count; i++) {
      const frontK = 1 - taper * clamp01(pos.getZ(i) * invMax)
      const topK =
        1 - topTaper * clamp01((pos.getY(i) - minY) * invY)
      pos.setX(i, pos.getX(i) * frontK * topK)
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
  return geo
}

/** 把局部几何先套上颚 / 下颌子组矩阵，再写入本地组装器。 */
function addToGroup(
  b: RigidPartBuilder,
  slot: MatSlotIndex,
  geo: THREE.BufferGeometry,
  group: THREE.Group,
  aoMultiplier?: number,
) {
  geo.applyMatrix4(group.matrix)
  b.add(slot, geo, aoMultiplier === undefined ? undefined : { aoMultiplier })
  geo.dispose()
}

/**
 * 四棱锥獠牙：ConeGeometry(radius, height, 4)。
 * pointDown=true 时牙尖朝 -Y（上颚），否则牙尖朝 +Y（下颌）。
 * 牙根埋入颚体 30%：调用方按 y 中心 = 颚面 ∓ 0.2h 放置。
 */
function addFang(
  b: RigidPartBuilder,
  group: THREE.Group,
  x: number,
  yCenter: number,
  z: number,
  radius: number,
  height: number,
  pointDown: boolean,
  inwardLean: number,
) {
  const fang = new THREE.ConeGeometry(radius, height, 4)
  fang.rotateY(Math.PI / 4)
  if (pointDown) fang.rotateX(Math.PI)
  fang.rotateZ((pointDown ? -1 : 1) * inwardLean * Math.sign(x))
  fang.translate(x, yCenter, z)
  addToGroup(b, MAT_SLOT.COLD_STEEL, fang, group, 0.9)
}

interface HornSegment {
  len: number
  r0: number
  r1: number
  dir: THREE.Vector3
}

/**
 * 多节渐细机械龙角：首段根部沿生长方向负偏移 30% 段长，
 * 即 30% 的角根实体没入颅骨内部；后续各节保留 6% 套接重叠。
 */
function addHorn(
  b: RigidPartBuilder,
  root: THREE.Vector3,
  segments: HornSegment[],
) {
  const up = new THREE.Vector3(0, 1, 0)
  let cursor = root.clone()
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    const dir = seg.dir.clone().normalize()
    const embed = seg.len * (i === 0 ? 0.3 : 0.06)
    const start = cursor.clone().addScaledVector(dir, -embed)
    const center = start.clone().addScaledVector(dir, seg.len * 0.5)
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir)
    const mtx = new THREE.Matrix4().compose(
      center,
      quat,
      new THREE.Vector3(1, 1, 1),
    )

    const horn = new THREE.CylinderGeometry(seg.r1, seg.r0, seg.len, 6)
    horn.applyMatrix4(mtx)
    b.add(MAT_SLOT.ANTIQUE_BRONZE, horn)
    horn.dispose()

    const collar = new THREE.CylinderGeometry(
      seg.r0 * 1.16,
      seg.r0 * 1.24,
      seg.len * 0.12,
      8,
    )
    const collarCenter = start
      .clone()
      .addScaledVector(dir, seg.len * 0.06)
    collar.applyMatrix4(
      new THREE.Matrix4().compose(
        collarCenter,
        quat,
        new THREE.Vector3(1, 1, 1),
      ),
    )
    b.add(MAT_SLOT.OILED_GUNMETAL, collar)
    collar.dispose()

    cursor = start.clone().addScaledVector(dir, seg.len)
  }
}

/** 上颅 + 吻部：上窄下宽、前端微收的棱角楔形，绝不再是大号长方体吻部。 */
const HEAD_PROFILE: [number, number][] = [
  [-0.04, 0.46],
  [0.1, 0.62],
  [0.3, 0.7],
  [0.46, 0.66],
  [0.5, 0.52],
  [0.68, 0.46],
  [0.9, 0.36],
  [1.05, 0.25],
  [1.14, 0.1],
  [1.06, 0.02],
  [0.88, 0.0],
  [0.66, -0.02],
  [0.46, -0.06],
  [0.28, -0.12],
  [0.08, -0.16],
]

/** 上唇鎏金护条：比颅骨厚 0.04（每侧 +0.02），轮廓整体抬离吻背，杜绝共面闪烁。 */
const LIP_PROFILE: [number, number][] = [
  [0.5, 0.52],
  [0.68, 0.455],
  [0.9, 0.365],
  [1.04, 0.265],
  [1.12, 0.135],
  [1.06, 0.075],
  [0.92, 0.15],
  [0.72, 0.25],
  [0.54, 0.35],
  [0.48, 0.45],
]

/** 颅顶至鼻梁的纵向鎏金脊：下缘嵌入颅骨 0.02，上缘高出颅顶 0.03~0.05。 */
const CREST_PROFILE: [number, number][] = [
  [0.1, 0.67],
  [0.3, 0.75],
  [0.46, 0.71],
  [0.55, 0.58],
  [0.72, 0.51],
  [0.92, 0.4],
  [1.0, 0.31],
  [1.0, 0.25],
  [0.92, 0.34],
  [0.72, 0.45],
  [0.55, 0.52],
  [0.46, 0.64],
  [0.3, 0.68],
  [0.1, 0.6],
]

/** 下颌（铰点局部坐标，口角在原点附近；整体绕 X 轴张开 17.2°）。 */
const JAW_PROFILE: [number, number][] = [
  [0.0, 0.02],
  [0.3, 0.0],
  [0.6, -0.04],
  [0.82, -0.1],
  [0.86, -0.2],
  [0.64, -0.27],
  [0.4, -0.25],
  [0.2, -0.16],
  [0.02, -0.1],
]

/** 下颌鎏金下缘：厚度比下颌多 0.04，贴合面天然错开。 */
const JAW_RIM_PROFILE: [number, number][] = [
  [0.04, -0.08],
  [0.2, -0.14],
  [0.42, -0.22],
  [0.64, -0.24],
  [0.86, -0.18],
  [0.86, -0.12],
  [0.66, -0.16],
  [0.44, -0.16],
  [0.24, -0.08],
  [0.08, -0.04],
]

export function addDragonHeadShoulder(out: RigidPartBuilder) {
  const local = new RigidPartBuilder()

  // 独立龙首肩组：所有零件先以局部坐标挂载，最后统一烘焙进 Shoulder_L 合并网格。
  const dragonShoulderGroup = new THREE.Group()
  dragonShoulderGroup.name = 'dragonShoulderGroup'
  dragonShoulderGroup.position.set(...HEAD_POS)
  dragonShoulderGroup.rotation.set(0, -Math.PI / 2, 0, 'XYZ')
  dragonShoulderGroup.scale.setScalar(HEAD_SCALE)
  dragonShoulderGroup.updateMatrix()

  const upperJawGroup = new THREE.Group()
  upperJawGroup.name = 'upperJawGroup'
  upperJawGroup.updateMatrix()

  const lowerJawGroup = new THREE.Group()
  lowerJawGroup.name = 'lowerJawGroup'
  lowerJawGroup.position.copy(JAW_HINGE)
  lowerJawGroup.rotation.x = JAW_OPEN
  lowerJawGroup.updateMatrix()

  // ======================= 1. 上颅 + 吻部楔形主体 =======================
  // 上窄下宽（topTaper 30%）+ 前端收窄（taper 28%），正面呈硬朗梯形而非长方体。
  const skull = profileSolid(HEAD_PROFILE, HEAD_THICKNESS, 0.035, 0.28, 0.3)
  local.add(MAT_SLOT.ARMOR_MAIN, skull)
  skull.dispose()

  // 鎏金上唇护条：两侧各比颅骨外凸 ≥0.015，且轮廓抬离吻背 LAYER_GAP 以上。
  const lip = profileSolid(LIP_PROFILE, HEAD_THICKNESS + 0.06, 0.02, 0, 0.3)
  local.add(MAT_SLOT.ANTIQUE_BRONZE, lip)
  lip.dispose()

  // 颅顶 → 鼻梁纵向鎏金脊：把正面大平板一分为二，形成机械龙首中央脊线。
  const crest = profileSolid(CREST_PROFILE, 0.06, 0.008)
  local.add(MAT_SLOT.ANTIQUE_BRONZE, crest)
  crest.dispose()

  // 颅顶鎏金冠脊（嵌入颅骨 0.03，不与任何面共面）。
  local.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.34, 0.1, 0.36], 0.018, {
    pos: [0, 0.68, 0.22],
    rot: [-0.1, 0, 0],
  })
  local.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.12, 0.08, 0.46], 0.014, {
    pos: [0, 0.7, 0.18],
    rot: [-0.12, 0, 0],
  })

  // 鼻梁鎏金脊：沿吻背下压贴合（前端向下 26°），一端埋入眉骨、一端嵌入鼻头。
  local.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.13, 0.06, 0.36], 0.012, {
    pos: [0, 0.42, 0.72],
    rot: [0.45, 0, 0],
  })
  // 鼻端中央纵向金脊：打破正面大片墨绿平板，强化机械鼻梁。
  local.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.035, 0.15, 0.05], 0.006, {
    pos: [0, 0.07, 1.12],
    rot: [0.1, 0, 0],
  })


  // ======================= 2. 倒八字下压眉骨 + 深嵌猩红龙眼 =======================
  for (const dx of [-1, 1] as const) {
    // 眉骨内端下倾 24°（0.42rad），并整体向鼻梁前下方压 18°（0.32rad），
    // 形成真正「倒八字下压」的厚重眉弓，而不是向前翘起的金板。
    local.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.32, 0.12, 0.26], 0.02, {
      pos: [dx * 0.24, 0.455, 0.49],
      rot: [0.32, dx * 0.08, dx * 0.42],
      aoMultiplier: 0.86,
    })

    // 深陷眼窝底板：内缘埋入颅侧 0.015，再让眼灯沿 +X 外法线抬起 0.022。
    local.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.055, 0.13, 0.32], 0.01, {
      pos: [dx * 0.25, 0.262, 0.6],
      rot: [0.22, -dx * 0.2, 0],
      aoMultiplier: 0.45,
    })
    local.addBevelBox(MAT_SLOT.DRAGON_EYE, [0.048, 0.05, 0.28], 0.008, {
      pos: [dx * 0.272, 0.265, 0.6],
      rot: [0.22, -dx * 0.2, 0],
    })

    // 下颌两侧加宽颊甲：让龙首呈上窄下宽的重工楔形剪影。
    local.addBevelBox(MAT_SLOT.ARMOR_MAIN, [0.18, 0.26, 0.46], 0.026, {
      pos: [dx * 0.345, -0.015, 0.34],
      rot: [0.05, dx * 0.1, dx * 0.08],
      aoMultiplier: 0.9,
    })
    local.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.1, 0.07, 0.34], 0.014, {
      pos: [dx * 0.435, 0.085, 0.33],
      rot: [0.05, dx * 0.1, dx * 0.08],
    })

    // 颊侧横向散热栅：嵌在颊甲外表面，条与条之间错层。
    for (let i = 0; i < 3; i++) {
      local.addBevelBox(MAT_SLOT.COLD_STEEL, [0.03, 0.02, 0.22], 0.004, {
        pos: [dx * 0.445, 0.02 - i * 0.036, 0.34],
        rot: [0.05, dx * 0.1, dx * 0.08],
        aoMultiplier: 0.62,
      })
    }
  }

  // 鼻端双鼻孔：短黑腔嵌入吻端实体，开口与鼻面齐平、后端深埋 0.02。
  for (const dx of [-1, 1] as const) {
    local.addCylinder(MAT_SLOT.DARK_CAVITY, 0.022, 0.022, 0.04, 6, {
      pos: [dx * 0.09, 0.085, 1.125],
      rot: [Math.PI / 2, 0, 0],
      aoMultiplier: 0.4,
    })
  }

  // ======================= 3. 下颌（独立子组，真实铰点张口） =======================
  const jaw = profileSolid(JAW_PROFILE, 0.62, 0.03, 0.12)
  addToGroup(local, MAT_SLOT.ARMOR_SECONDARY, jaw, lowerJawGroup, 0.8)
  const jawRim = profileSolid(JAW_RIM_PROFILE, 0.66, 0.015)
  addToGroup(local, MAT_SLOT.ANTIQUE_BRONZE, jawRim, lowerJawGroup, 0.9)

  // ======================= 4. 暗猩红散热口腔 + 熔岩红核心 + 横向金属格栅 =======================
  // 用开放式的上颚 / 下颌 / 两侧内衬围成真正有纵深的红色口腔（不再是一块贴面红板）。
  // 上颚内侧暗红衬板：离颅骨内壁 0.012，前端延伸到口腔开口。
  local.addBevelBox(MAT_SLOT.DRAGON_MAW, [0.4, 0.022, 0.52], 0.008, {
    pos: [0, -0.012, 0.7],
    rot: [0.03, 0, 0],
    aoMultiplier: 0.5,
  })
  // 左右口腔侧壁：内缘退入颅骨内侧 0.014，形成红色颊腔。
  for (const dx of [-1, 1] as const) {
    local.addBevelBox(MAT_SLOT.DRAGON_MAW, [0.022, 0.15, 0.52], 0.008, {
      pos: [dx * 0.215, -0.09, 0.7],
      rot: [0.03, 0, 0],
      aoMultiplier: 0.48,
    })
  }
  // 下颌内侧暗红衬板：挂 lowerJawGroup，贴合颌顶并抬起 0.012。
  const jawLiner = createBevelBoxGeometry(0.4, 0.022, 0.5, 0.008)
  jawLiner.translate(0, -0.02, 0.45)
  addToGroup(local, MAT_SLOT.DRAGON_MAW, jawLiner, lowerJawGroup, 0.5)
  // 喉部后壁暗红挡板 + 内层熔岩红自发光核心（与后壁留 0.025 空隙）。
  local.addBevelBox(MAT_SLOT.DRAGON_MAW, [0.4, 0.14, 0.05], 0.01, {
    pos: [0, -0.09, 0.42],
    rot: [0.03, 0, 0],
    aoMultiplier: 0.45,
  })
  local.addBevelBox(MAT_SLOT.DRAGON_MAW_GLOW, [0.34, 0.11, 0.04], 0.01, {
    pos: [0, -0.09, 0.49],
    rot: [0.03, 0, 0],
  })
  // 口腔内壁横向散热格栅：使用深枪铁（非冷钢亮白），两端埋进侧壁 0.02。
  for (let i = 0; i < 4; i++) {
    local.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.42, 0.022, 0.03], 0.005, {
      pos: [0, -0.045 - i * 0.042, 0.81],
      rot: [0.08, 0, 0],
      aoMultiplier: 0.55,
    })
  }

  // ======================= 5. 四棱锥獠牙（牙根埋入颚体 30%） =======================
  const toothZ = [1.0, 0.9, 0.79, 0.69, 0.6]
  const toothH = [0.26, 0.23, 0.18, 0.15, 0.13]
  const toothR = [0.046, 0.042, 0.032, 0.028, 0.025]
  const toothX = [0.17, 0.17, 0.16, 0.16, 0.15]
  const jawTopY = (zLocal: number) =>
    -0.02 - 0.05 * clamp01(zLocal / 0.86)

  for (const dx of [-1, 1] as const) {
    for (let i = 0; i < toothZ.length; i++) {
      const z = toothZ[i]
      const h = toothH[i]
      const r = toothR[i]
      const x = dx * toothX[i]

      // 上颚：牙根顶面埋入上唇内侧 0.3h，牙尖朝下探出 0.7h。
      const upperSurfY = 0.002 + 0.02 * clamp01((z - 0.6) / 0.5)
      const upperCenterY = upperSurfY - 0.2 * h
      addFang(local, upperJawGroup, x, upperCenterY, z, r, h, true, 0.12)

      // 下颌：牙根底面埋入颌顶 0.3h，牙尖朝上与上牙交错咬合。
      const zRel = z - JAW_HINGE.z
      const lowerSurfY = jawTopY(zRel)
      const lowerCenterY = lowerSurfY + 0.2 * h
      addFang(local, lowerJawGroup, x, lowerCenterY, zRel, r, h * 0.9, false, 0.12)
    }
  }

  // ======================= 6. 多节渐细后掠龙角（根部 30% 埋入颅骨） =======================
  for (const dx of [-1, 1] as const) {
    // 头顶主龙角：三段渐细，向 -Z 后掠。
    addHorn(local, new THREE.Vector3(dx * 0.18, 0.6, 0.04), [
      {
        len: 0.36,
        r0: 0.075,
        r1: 0.052,
        dir: new THREE.Vector3(dx * 0.22, 0.95, -0.32),
      },
      {
        len: 0.32,
        r0: 0.052,
        r1: 0.032,
        dir: new THREE.Vector3(dx * 0.32, 0.75, -0.62),
      },
      {
        len: 0.27,
        r0: 0.032,
        r1: 0.006,
        dir: new THREE.Vector3(dx * 0.42, 0.48, -0.86),
      },
    ])

    // 两侧副龙角：较短、更外张，加粗确保读成机械龙角而不是细天线。
    addHorn(local, new THREE.Vector3(dx * 0.3, 0.4, 0.1), [
      {
        len: 0.26,
        r0: 0.068,
        r1: 0.046,
        dir: new THREE.Vector3(dx * 0.72, 0.55, -0.42),
      },
      {
        len: 0.22,
        r0: 0.046,
        r1: 0.028,
        dir: new THREE.Vector3(dx * 0.82, 0.36, -0.72),
      },
      {
        len: 0.18,
        r0: 0.028,
        r1: 0.006,
        dir: new THREE.Vector3(dx * 0.88, 0.18, -0.92),
      },
    ])
  }

  // ======================= 7. 颈后鬃甲：三层错层金边甲片 =======================
  const mane: [number, number, number, number][] = [
    [0.3, -0.02, 0.7, -0.92],
    [0.14, -0.16, 0.62, -1.08],
    [-0.02, -0.3, 0.54, -1.24],
  ]
  for (const [dy, dz, width, tilt] of mane) {
    const rot: [number, number, number] = [tilt, 0, 0]
    local.addBevelBox(MAT_SLOT.ARMOR_MAIN, [width, 0.28, 0.1], 0.022, {
      pos: [0, dy, dz],
      rot,
      aoMultiplier: 0.85,
    })
    const edgeOffset = new THREE.Vector3(0, 0.14 + LAYER_GAP + 0.006, 0)
      .applyEuler(new THREE.Euler(tilt, 0, 0))
    local.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [width + 0.02, 0.06, 0.075], 0.01, {
      pos: [0, dy + edgeOffset.y, dz + edgeOffset.z],
      rot,
    })
  }
  // 鬃甲两侧暗红内衬：独立于甲片外侧，避免与金边重叠共面。
  for (const dx of [-1, 1] as const) {
    local.addBevelBox(MAT_SLOT.JUJUBE_RED, [0.08, 0.34, 0.08], 0.012, {
      pos: [dx * 0.4, -0.05, -0.16],
      rot: [0.45, 0, dx * 0.1],
      aoMultiplier: 0.82,
    })
  }

  // ======================= 8. 龙须：自口角向后飘的两根金属管 =======================
  for (const dx of [-1, 1] as const) {
    local.addHydraulicHose(
      [
        [dx * 0.3, -0.1, 1.24],
        [dx * 0.46, 0.02, 0.72],
        [dx * 0.5, 0.0, 0.16],
      ],
      0.045,
      MAT_SLOT.ANTIQUE_BRONZE,
    )
  }

  // ======================= 9. 颈座：与肩甲刚性咬合（无悬空） =======================
  local.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.42, 0.48, 0.44, 12, {
    pos: [0, 0.02, -0.2],
    rot: [Math.PI / 2, 0, 0],
    aoMultiplier: 0.8,
  })
  local.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [0.86, 0.62, 0.46], 0.04, {
    pos: [0, 0.0, -0.42],
    rot: [0.04, 0, 0],
    aoMultiplier: 0.8,
  })

  // ======================= 10. 统一烘焙进 Shoulder_L =======================
  const built = local.build()
  const posAttr = built.getAttribute('position')
  const normAttr = built.getAttribute('normal')
  const uvAttr = built.getAttribute('uv')

  for (const grp of built.groups) {
    const start = grp.start
    const count = grp.count
    const sub = new THREE.BufferGeometry()
    sub.setAttribute(
      'position',
      new THREE.BufferAttribute(
        (posAttr.array as Float32Array).slice(start * 3, (start + count) * 3),
        3,
      ),
    )
    if (normAttr) {
      sub.setAttribute(
        'normal',
        new THREE.BufferAttribute(
          (normAttr.array as Float32Array).slice(start * 3, (start + count) * 3),
          3,
        ),
      )
    }
    if (uvAttr) {
      sub.setAttribute(
        'uv',
        new THREE.BufferAttribute(
          (uvAttr.array as Float32Array).slice(start * 2, (start + count) * 2),
          2,
        ),
      )
    }
    sub.applyMatrix4(dragonShoulderGroup.matrix)
    out.add(grp.materialIndex as MatSlotIndex, sub)
    sub.dispose()
  }
  built.dispose()
}
