import * as THREE from 'three'
import type { JgrPartId } from '../data/jgr001Catalog'
import { chamferRect, hexagonalArmor, loftGeometry } from './cadGeometry'
import {
  BAGUA_CORE_Y,
  BAGUA_CORE_Z,
  GUANYU_PLUME_MOUNTS,
  addShoulderHeraldicPlaque,
  buildMechanicalBaguaCore,
} from './emblemGeometries'
import { addDragonHeadShoulder } from './dragonReliefGeometry'
import { buildGuanYuWarBeard, buildGuanYuWarHelm } from './headGeometry'
import { MAT_SLOT, RigidPartBuilder, prepareHardSurfaceGeo } from './meshBuilder'

// 10.00 单位总高《环太平洋》（危险流浪者 / 暴风赤红）× 武圣关圣帝君核心运动学常量
export const MECH_TOTAL_HEIGHT = 10.0
export const LEG_SPREAD_RAD = (5.8 * Math.PI) / 180
// 收敛自然沉肩基准角（8.0° 替代旧 11°），从骨骼源头消除双臂僵硬外甩！
export const ARM_SPREAD_RAD = (8.0 * Math.PI) / 180
export const ELBOW_FLEX_RAD = (14.0 * Math.PI) / 180

export const UPPER_ARM_LEN = 1.84
export const FOREARM_LEN = 1.76
export const HAND_PALM_OFFSET_Y = -0.46
export const HAND_PALM_OFFSET_Z = 0.08

// 及踝三段重装机械披风每段长度（总长 8.10，自然垂落至 Y ≈ 0.42~0.52 及踝气势剪影！）
export const CAPE_SEG0_LEN = 2.62
export const CAPE_SEG1_LEN = 2.72
export const CAPE_SEG2_LEN = 2.76

export { BAGUA_CORE_Y, BAGUA_CORE_Z }

const SIN_A = Math.sin(ARM_SPREAD_RAD)
const COS_A = Math.cos(ARM_SPREAD_RAD)
const SIN_E = Math.sin(ELBOW_FLEX_RAD)
const COS_E = Math.cos(ELBOW_FLEX_RAD)

// 完整层级骨骼精确世界坐标枢轴
export const JGR_PIVOTS = {
  pelvis: [0, 5.28, 0] as const,
  spine: [0, 5.86, 0] as const,
  chest: [0, 6.76, 0] as const,
  head: [0, 8.84, 0.22] as const,
  shoulderL: [-2.16, 8.18, 0] as const,
  shoulderR: [2.16, 8.18, 0] as const,
  elbowL: [-2.16 - UPPER_ARM_LEN * SIN_A, 8.18 - UPPER_ARM_LEN * COS_A, 0] as const,
  elbowR: [2.16 + UPPER_ARM_LEN * SIN_A, 8.18 - UPPER_ARM_LEN * COS_A, 0] as const,
  wristL: [
    -2.16 - (UPPER_ARM_LEN + FOREARM_LEN) * SIN_A,
    8.18 - UPPER_ARM_LEN * COS_A - FOREARM_LEN * COS_A * COS_E,
    FOREARM_LEN * COS_A * SIN_E,
  ] as const,
  wristR: [
    2.16 + (UPPER_ARM_LEN + FOREARM_LEN) * SIN_A,
    8.18 - UPPER_ARM_LEN * COS_A - FOREARM_LEN * COS_A * COS_E,
    FOREARM_LEN * COS_A * SIN_E,
  ] as const,
  hipL: [-0.84, 5.28, 0] as const,
  hipR: [0.84, 5.28, 0] as const,
  kneeL: [-1.05, 3.28, 0] as const,
  kneeR: [1.05, 3.28, 0] as const,
  ankleL: [-1.32, 0.74, 0] as const,
  ankleR: [1.32, 0.74, 0] as const,
  // 四向可动重装战裙甲独立铰接枢轴（挂接于 pelvis）
  skirtFront: [0, 5.46, 0.88] as const,
  skirtLeft: [-1.28, 5.48, 0.02] as const,
  skirtRight: [1.28, 5.48, 0.02] as const,
  skirtRear: [0, 5.46, -0.86] as const,
  // 柳叶长髯七片三层挂点：沿下巴弧形排布（中低侧高、中前侧后），根部藏于下巴饰条内，梢端扇形收拢聚合
  beardMounts: [
    [-0.168, 9.122, 0.598],
    [-0.114, 9.086, 0.612],
    [-0.06, 9.058, 0.632],
    [0.0, 9.044, 0.652],
    [0.06, 9.058, 0.632],
    [0.114, 9.086, 0.612],
    [0.168, 9.122, 0.598],
  ] as readonly (readonly [number, number, number])[],
  // 左右两根冲天雉尾翎挂点（盔后上方，可做双段柔性弧线摆动）
  plumeMounts: GUANYU_PLUME_MOUNTS,
  // 背后 5 片三段及踝重装「机械披风 / 战袍」拱形肩背铰链挂点（错层叠合、上窄下宽优雅梯形！）
  capeMounts: [
    [-1.24, 8.6, -1.34],
    [-0.62, 8.64, -1.42],
    [0.0, 8.66, -1.46],
    [0.62, 8.64, -1.42],
    [1.24, 8.6, -1.34],
  ] as readonly (readonly [number, number, number])[],
}

function makeBevelPlate(
  pts: [number, number][],
  depth: number,
  bevel = 0.036,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) {
    s.lineTo(pts[i][0], pts[i][1])
  }
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  })
  geo.center()
  return geo
}

function makeAnchoredBevelPlate(
  pts: [number, number][],
  depth: number,
  bevel = 0.02,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) {
    s.lineTo(pts[i][0], pts[i][1])
  }
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  })
  geo.translate(0, 0, -depth / 2)
  return geo
}

/** 预创建大开大合巨型弧形热能刀光 Ribbon 网格（零渲染期分配） */
function makeSlashRibbonGeometry(
  innerR: number,
  outerR: number,
  arcAngle: number,
  segs = 28,
): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    const ang = -arcAngle * (1 - u)
    const c = Math.cos(ang)
    const s = Math.sin(ang)
    const wave = Math.sin(u * Math.PI) * 0.24
    positions.push(wave * 0.3, c * innerR, s * innerR)
    uvs.push(u, 0)
    positions.push(wave, c * outerR, s * outerR)
    uvs.push(u, 1)
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2
    const b = a + 1
    const c = a + 2
    const d = a + 3
    indices.push(a, b, c, b, d, c)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// ============================================================================
// 第二阶段：青龙偃月刀 —— 修长回峰月牙刀身（Shape + bezierCurveTo + 开刃楔形收薄）
//
// 生成坐标约定：X = 刀背→刀刃的宽度，Y = 刀根→刀尖的长度，Z = 刀身厚度。
// 挤出后严格遍历 position 顶点，按 X 归一化位置线性压薄 Z，再 rotateY(-90°)，
// 使宽度映射到武器局部 +Z（锋刃朝前）、长度保持 +Y、厚度映射到 ±X。
// 刀身整体长宽比：高度 3.95 / 有效宽度 0.92 ≈ 4.29 : 1（含刀背倒刺仍 ≥ 4.2:1）。
// ============================================================================
const GUANDAO_BLADE_DEPTH = 0.17
const GUANDAO_BLADE_TAPER_MIN_X = -0.21
const GUANDAO_BLADE_TAPER_MAX_X = 0.72
const GUANDAO_BLADE_ROOT_X = 0.24
const GUANDAO_BLADE_ROOT_Y = 0.02
const GUANDAO_BLADE_TIP_X = 0.0
const GUANDAO_BLADE_TIP_Y = 3.95
const GUANDAO_BLADE_MOUNT_Y = 5.7
const GUANDAO_BLADE_YAW = 0.34

interface GuandaoEdgeControls {
  root: [number, number]
  c1: [number, number]
  c2: [number, number]
  max: [number, number]
  c3: [number, number]
  c4: [number, number]
  tip: [number, number]
}

/**
 * 刃口贝塞尔控制点：inset 为向刀背方向的内收量（0 = 完整锋线）。
 * 根端与尖端的主控制点内收量趋近于 0，保证开刃带两端自然收尖。
 */
function guandaoEdgeControls(inset: number): GuandaoEdgeControls {
  return {
    root: [
      GUANDAO_BLADE_ROOT_X - inset * 0.08,
      GUANDAO_BLADE_ROOT_Y + inset * 0.02,
    ],
    c1: [0.4 - inset * 0.1, 0.65],
    c2: [0.68 - inset, 1.7],
    max: [0.72 - inset, 2.7],
    c3: [0.72 - inset * 0.65, 3.3],
    c4: [0.34 - inset * 0.18, 3.78],
    tip: [
      GUANDAO_BLADE_TIP_X + inset * 0.1,
      GUANDAO_BLADE_TIP_Y - inset * 0.01,
    ],
  }
}

/** 从刀根沿外凸刃线一路画到回峰刀尖。 */
function traceGuandaoEdgeForward(s: THREE.Shape, inset: number) {
  const e = guandaoEdgeControls(inset)
  s.moveTo(e.root[0], e.root[1])
  s.bezierCurveTo(e.c1[0], e.c1[1], e.c2[0], e.c2[1], e.max[0], e.max[1])
  s.bezierCurveTo(e.c3[0], e.c3[1], e.c4[0], e.c4[1], e.tip[0], e.tip[1])
}

/** 从刀尖沿内收刃线反向回到刀根（用于闭合开刃带）。 */
function traceGuandaoEdgeReverse(s: THREE.Shape, inset: number) {
  const e = guandaoEdgeControls(inset)
  s.bezierCurveTo(e.c4[0], e.c4[1], e.c3[0], e.c3[1], e.max[0], e.max[1])
  s.bezierCurveTo(e.c2[0], e.c2[1], e.c1[0], e.c1[1], e.root[0], e.root[1])
}

/**
 * 刀背轮廓：尖端向下 → 中上段反勾挂耳倒刺（龙脊缺口）→ 中下段内凹 → 刀根。
 * 倒刺外挑到 X=-0.20；有效刀身宽度仍控制在 4.2:1 以上。
 */
function traceGuandaoBackSpine(s: THREE.Shape) {
  s.bezierCurveTo(-0.02, 3.68, -0.05, 3.4, -0.08, 3.2)
  s.lineTo(-0.2, 3.06)
  s.lineTo(-0.15, 2.93)
  s.lineTo(-0.06, 2.92)
  s.bezierCurveTo(-0.15, 2.55, -0.16, 2.1, -0.15, 1.7)
  s.bezierCurveTo(-0.13, 1.1, -0.06, 0.5, 0.0, 0.12)
}

/** 深墨绿刀身主体轮廓：刃线整体内收 edgeInset，留出冷银开刃带。 */
function buildGuandaoBladeBodyShape(edgeInset: number): THREE.Shape {
  const s = new THREE.Shape()
  traceGuandaoEdgeForward(s, edgeInset)
  traceGuandaoBackSpine(s)
  const e = guandaoEdgeControls(edgeInset)
  s.quadraticCurveTo(0.12, 0.02, e.root[0], e.root[1])
  s.closePath()
  return s
}

/** 冷银开刃带：完整锋线与内收刃线围成的超薄月牙带，绝不外挂等宽金边。 */
function buildGuandaoEdgeBandShape(edgeInset: number): THREE.Shape {
  const s = new THREE.Shape()
  const outer = guandaoEdgeControls(0)
  const inner = guandaoEdgeControls(edgeInset)
  s.moveTo(outer.root[0], outer.root[1])
  s.bezierCurveTo(
    outer.c1[0],
    outer.c1[1],
    outer.c2[0],
    outer.c2[1],
    outer.max[0],
    outer.max[1],
  )
  s.bezierCurveTo(
    outer.c3[0],
    outer.c3[1],
    outer.c4[0],
    outer.c4[1],
    outer.tip[0],
    outer.tip[1],
  )
  s.lineTo(inner.tip[0], inner.tip[1])
  traceGuandaoEdgeReverse(s, edgeInset)
  s.closePath()
  return s
}

/** 刀背内侧血槽（Fuller）：一条贴合刀背弧度的窄长凹槽。 */
function buildGuandaoFullerShape(): THREE.Shape {
  const s = new THREE.Shape()
  s.moveTo(-0.02, 0.55)
  s.bezierCurveTo(-0.1, 1.15, -0.13, 2.05, -0.06, 3.15)
  s.lineTo(0.0, 3.15)
  s.bezierCurveTo(-0.06, 2.05, -0.04, 1.15, 0.04, 0.55)
  s.closePath()
  return s
}

function extrudeGuandaoShape(
  shape: THREE.Shape,
  depth: number,
  bevel = 0.004,
): THREE.ExtrudeGeometry {
  return new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 28,
  })
}

/**
 * 核心开刃逻辑：按 X 轴（刀背 → 刀刃）归一化位置，线性的把 Z 轴厚度从
 * 刀背满厚压薄到刀锋 0.02 倍（0.17 × 0.02 ≈ 0.0034，落在 0.002~0.004）。
 */
function taperGuandaoBladeThickness(
  geo: THREE.BufferGeometry,
  depth: number,
): THREE.BufferGeometry {
  geo.translate(0, 0, -depth / 2)
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const span = GUANDAO_BLADE_TAPER_MAX_X - GUANDAO_BLADE_TAPER_MIN_X
  const invSpan = 1 / span
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const t = Math.max(
      0,
      Math.min(1, (x - GUANDAO_BLADE_TAPER_MIN_X) * invSpan),
    )
    const thicknessScale = THREE.MathUtils.lerp(1, 0.02, t)
    pos.setZ(i, pos.getZ(i) * thicknessScale)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  geo.rotateY(-Math.PI / 2)
  return geo
}

function createGuandaoBladeParts(): {
  body: THREE.BufferGeometry
  edge: THREE.BufferGeometry
  fuller: THREE.BufferGeometry
  halo: THREE.BufferGeometry
} {
  const body = taperGuandaoBladeThickness(
    extrudeGuandaoShape(buildGuandaoBladeBodyShape(0.045), GUANDAO_BLADE_DEPTH),
    GUANDAO_BLADE_DEPTH,
  )
  const edge = taperGuandaoBladeThickness(
    extrudeGuandaoShape(buildGuandaoEdgeBandShape(0.045), GUANDAO_BLADE_DEPTH),
    GUANDAO_BLADE_DEPTH,
  )
  const fuller = taperGuandaoBladeThickness(
    extrudeGuandaoShape(buildGuandaoFullerShape(), 0.205, 0.003),
    0.205,
  )

  const halo = new THREE.ExtrudeGeometry(buildGuandaoEdgeBandShape(0.075), {
    steps: 1,
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 32,
  })
  halo.translate(0, 0, -0.006)
  halo.rotateY(-Math.PI / 2)
  halo.translate(0, GUANDAO_BLADE_MOUNT_Y, 0)
  halo.rotateY(GUANDAO_BLADE_YAW)

  return { body, edge, fuller, halo }
}

/** 侧视轮廓挤出（龙首上颚 / 下颌）：形状 (Z,Y)，厚度沿 ±X 居中。 */
function makeGuandaoSideProfile(
  points: [number, number][],
  thickness: number,
  bevel: number,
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
    curveSegments: 16,
  })
  geo.rotateY(-Math.PI / 2)
  geo.translate(thickness / 2, 0, 0)
  geo.computeVertexNormals()
  return geo
}

/** 多节渐细后掠龙角（武器吞口专用）。 */
function addGuandaoHorn(
  b: RigidPartBuilder,
  root: THREE.Vector3,
  dirs: THREE.Vector3[],
  lens: number[],
  radii: [number, number][],
) {
  const up = new THREE.Vector3(0, 1, 0)
  let cursor = root.clone()
  for (let i = 0; i < dirs.length; i++) {
    const dir = dirs[i].clone().normalize()
    const len = lens[i]
    const [r0, r1] = radii[i]
    const embed = len * (i === 0 ? 0.25 : 0.05)
    const start = cursor.clone().addScaledVector(dir, -embed)
    const center = start.clone().addScaledVector(dir, len * 0.5)
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir)
    const mtx = new THREE.Matrix4().compose(
      center,
      quat,
      new THREE.Vector3(1, 1, 1),
    )
    const horn = new THREE.CylinderGeometry(r1, r0, len, 6)
    horn.applyMatrix4(mtx)
    b.add(MAT_SLOT.ANTIQUE_BRONZE, horn)
    horn.dispose()

    const collar = new THREE.CylinderGeometry(
      r0 * 1.14,
      r0 * 1.22,
      len * 0.14,
      8,
    )
    const collarCenter = start.clone().addScaledVector(dir, len * 0.07)
    collar.applyMatrix4(
      new THREE.Matrix4().compose(
        collarCenter,
        quat,
        new THREE.Vector3(1, 1, 1),
      ),
    )
    b.add(MAT_SLOT.OILED_GUNMETAL, collar)
    collar.dispose()
    cursor = start.clone().addScaledVector(dir, len)
  }
}

/** 四棱锥龙牙：上颚 pointDown=true 向下咬合，下颌 false 向上咬合。 */
function addGuandaoFang(
  b: RigidPartBuilder,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  pointDown: boolean,
  lean = 0.1,
) {
  const fang = new THREE.ConeGeometry(radius, height, 4)
  fang.rotateY(Math.PI / 4)
  if (pointDown) fang.rotateX(Math.PI)
  fang.rotateZ((pointDown ? -1 : 1) * lean * Math.sign(x))
  fang.translate(x, y, z)
  b.add(MAT_SLOT.COLD_STEEL, fang, { aoMultiplier: 0.86 })
  fang.dispose()
}

export interface CompiledJgr001Assemblies {
  staticParts: Record<JgrPartId, THREE.BufferGeometry>
  /** 标志性「三层柳叶长髯」2 节垂坠铰接（平滑曲面，100% 位于胸甲前方绝不穿模） */
  beardUpperGeo: THREE.BufferGeometry
  beardLowerGeo: THREE.BufferGeometry
  beardLowerOffset: readonly [number, number, number]
  /** 中央主髯表面极细纵向暗金微纹（随主髯摆动的上下节） */
  beardInlayUpperGeo: THREE.BufferGeometry
  beardInlayLowerGeo: THREE.BufferGeometry
  /** 左右细长雉鸡翎（上段 + 梢段，右侧 +X 构建，左侧以 scale.x = -1 镜像） */
  plumeUpperGeo: THREE.BufferGeometry
  plumeLowerGeo: THREE.BufferGeometry
  plumeLowerOffset: readonly [number, number, number]
  /** 胸口「精密硬表面机械八卦核能涡轮炉」动态组件 */
  turbineBlades: THREE.BufferGeometry
  baguaOuterRing: THREE.BufferGeometry
  taijiInnerDisc: THREE.BufferGeometry
  coreOpticalGlassGeo: THREE.BufferGeometry
  /** 四向可动重装战裙甲 */
  skirtFront: THREE.BufferGeometry
  skirtLeft: THREE.BufferGeometry
  skirtRight: THREE.BufferGeometry
  skirtRear: THREE.BufferGeometry
  /** 背后 5 片三段及踝重装「机械披风 / 战袍」（上窄下宽优雅梯形，自然垂落至 Y ≈ 0.45！） */
  capeSeg0Geo: THREE.BufferGeometry
  capeSeg1Geo: THREE.BufferGeometry
  capeSeg2Geo: THREE.BufferGeometry
  /** 双手精密重装机械手 */
  handL: THREE.BufferGeometry
  handR: THREE.BufferGeometry
  /** 13.20 单位（1.32× 身高）巨型「青龙偃月重工热能大刀」（沿局部 +Y：鐏尾 -3.60 → 握把 0.00 → 刀尖 +9.60） */
  guanDao: THREE.BufferGeometry
  guanDaoBladeHaloGeo: THREE.BufferGeometry
  guanDaoSlashTrail: THREE.BufferGeometry
  shockwaveRingGeo: THREE.BufferGeometry
  dispose: () => void
}

/**
 * 关圣帝君 × 《环太平洋》（危险流浪者 / 暴风赤红）电影级万吨重工硬表面几何总库（精修重塑版）：
 * 1. 重构流线凤翅战盔头雕 + 显著放大 2.3× 炽金丹凤眼 + 立体折面重枣面甲 + 胸前五绺机械长髯
 * 2. 胸口精密硬表面机械八卦核能涡轮炉（完整先天八卦八组实体阴阳爻 + 24 齿行星啮合环 + S 曲线太极枢轴 + 16 叶涡轮）
 * 3. 左右多折面弧形重钢肩甲 + 外侧立体铸造古青铜浮雕铭牌：左肩「忠」、右肩「义」（零反字！）
 * 4. 背后 5 片三段铰链式及踝垂坠重装机械披风（Y ≈ 0.42~0.52、上窄下宽优雅梯形、古青铜下摆配重边）
 * 5. 去方块化倒三角英雄胸腹、360° 全包裹叠层腹甲玉带、多层斜切护臂护胫与重工龙头青龙偃月大刀
 */
export function createCompiledJgr001Assemblies(): CompiledJgr001Assemblies {
  const tempDisposables: THREE.BufferGeometry[] = []
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    tempDisposables.push(g)
    return g
  }

  // ===================== 1. 胸腹、肩甲与四肢去方块化多折面母模 =====================
  const torsoHull = track(
    loftGeometry([
      { y: -0.86, pts: hexagonalArmor(2.58, 1.58, 0.62, 0.68) },
      { y: 0.06, pts: hexagonalArmor(3.26, 1.88, 0.6, 0.66, 0, -0.02) },
      { y: 0.78, pts: hexagonalArmor(3.44, 1.84, 0.58, 0.66, 0, -0.04) },
      { y: 1.04, pts: hexagonalArmor(2.84, 1.48, 0.62, 0.7, 0, -0.06) },
    ]),
  )
  // 多层交错斜面战舰主胸甲（左右对称斜切围合中央八角机械八卦核能炉）
  const chestHeavyPlate = track(
    makeBevelPlate(
      [
        [-0.78, -0.6],
        [0.64, -0.48],
        [0.88, 0.24],
        [0.44, 0.66],
        [-0.58, 0.54],
        [-0.86, 0.08],
      ],
      0.32,
      0.046,
    ),
  )
  const chestLowerPlate = track(
    makeBevelPlate(
      [
        [-0.56, -0.34],
        [0.54, -0.26],
        [0.66, 0.22],
        [0.18, 0.36],
        [-0.6, 0.24],
      ],
      0.34,
      0.042,
    ),
  )
  // 360° 全包裹厚重腹甲环带（保持实心厚重绝不细腰空洞，表面升级为交错斜切大将叠甲！）
  const wrappedAbHull = track(
    loftGeometry([
      { y: -0.78, pts: hexagonalArmor(2.48, 1.56, 0.64, 0.7) },
      { y: 0.0, pts: hexagonalArmor(2.42, 1.52, 0.64, 0.7) },
      { y: 0.78, pts: hexagonalArmor(2.58, 1.6, 0.62, 0.68) },
    ]),
  )
  const abChevronPlate = track(
    makeBevelPlate(
      [
        [-1.04, -0.18],
        [0.0, -0.28],
        [1.04, -0.18],
        [1.12, 0.16],
        [0.0, 0.08],
        [-1.12, 0.16],
      ],
      0.24,
      0.034,
    ),
  )

  // 四向重装战裙甲（增加多折面战将边缘层次）
  const skirtFrontPlate = track(
    makeAnchoredBevelPlate(
      [
        [-0.48, 0.0],
        [0.48, 0.0],
        [0.44, -0.74],
        [0.32, -1.2],
        [0.0, -1.42],
        [-0.32, -1.2],
        [-0.44, -0.74],
      ],
      0.15,
      0.028,
    ),
  )
  const skirtSidePlate = track(
    makeAnchoredBevelPlate(
      [
        [-0.62, 0.0],
        [0.62, 0.0],
        [0.78, -0.82],
        [0.62, -1.22],
        [0.16, -1.46],
        [-0.54, -1.28],
        [-0.68, -0.68],
      ],
      0.16,
      0.03,
    ),
  )
  const skirtRearPlate = track(
    makeAnchoredBevelPlate(
      [
        [-0.9, 0.0],
        [0.9, 0.0],
        [1.02, -0.96],
        [0.62, -1.24],
        [0.0, -1.36],
        [-0.62, -1.24],
        [-1.02, -0.96],
      ],
      0.15,
      0.03,
    ),
  )

  // 暴风赤红式流线多折面弧形战舰肩甲（六边形流线放样替代旧方形 chamferRect，告别方块肩！）
  const pacificPauldronOuter = track(
    loftGeometry([
      { y: -0.84, pts: hexagonalArmor(1.62, 1.88, 0.56, 0.62, 0.06, 0) },
      { y: -0.14, pts: hexagonalArmor(1.88, 2.04, 0.58, 0.64, 0.04, 0) },
      { y: 0.44, pts: hexagonalArmor(1.56, 1.72, 0.56, 0.62, -0.04, 0) },
      { y: 0.84, pts: hexagonalArmor(0.96, 1.18, 0.54, 0.6, -0.12, 0) },
    ]),
  )
  const pacificPauldronCap = track(
    makeBevelPlate(
      [
        [-0.78, -0.44],
        [0.78, -0.42],
        [1.14, 0.06],
        [0.72, 0.52],
        [-0.64, 0.46],
        [-0.96, 0.04],
      ],
      0.24,
      0.042,
    ),
  )

  // 重装四肢、重钢拳与 13.2m 青龙偃月重工热能大刀母模
  const bicepShell = track(
    loftGeometry([
      { y: -0.6, pts: hexagonalArmor(0.9, 0.98, 0.58, 0.66) },
      { y: 0.04, pts: hexagonalArmor(1.12, 1.18, 0.56, 0.64) },
      { y: 0.6, pts: hexagonalArmor(0.94, 1.0, 0.58, 0.66) },
    ]),
  )
  const forearmHull = track(
    loftGeometry([
      { y: -0.78, pts: hexagonalArmor(0.84, 0.92, 0.62, 0.68) },
      { y: -0.06, pts: hexagonalArmor(1.16, 1.24, 0.56, 0.66) },
      { y: 0.58, pts: hexagonalArmor(1.04, 1.12, 0.58, 0.66) },
      { y: 0.78, pts: hexagonalArmor(0.84, 0.92, 0.6, 0.68) },
    ]),
  )
  const forearmBracer = track(
    makeBevelPlate(
      [
        [-0.4, -0.74],
        [0.4, -0.68],
        [0.54, 0.46],
        [0.24, 0.8],
        [-0.36, 0.56],
      ],
      0.22,
      0.038,
    ),
  )
  const armBucklerShield = track(
    makeBevelPlate(
      [
        [-0.34, -0.74],
        [0.0, -0.88],
        [0.34, -0.74],
        [0.42, 0.46],
        [0.0, 0.82],
        [-0.42, 0.46],
      ],
      0.18,
      0.032,
    ),
  )
  const handBackPlate = track(
    makeBevelPlate(
      [
        [-0.27, -0.22],
        [0.27, -0.22],
        [0.3, 0.1],
        [0.2, 0.24],
        [-0.2, 0.24],
        [-0.3, 0.1],
      ],
      0.12,
      0.024,
    ),
  )

  // 青龙偃月刀身、开刃带、血槽、龙吞口全部在武器生成段按局部坐标即时构建，
  // 不再预生成旧版「胖月牙 + 暖金粗边 + 大棕方块」母模。

  // 流线重工下肢母模（收窄膝踝转折 + 多折面护股/攻城膝盾/战舰首护胫）
  const thighHull = track(
    loftGeometry([
      { y: -0.98, pts: hexagonalArmor(0.96, 1.06, 0.56, 0.66) },
      { y: -0.04, pts: hexagonalArmor(1.32, 1.4, 0.56, 0.66) },
      { y: 0.7, pts: hexagonalArmor(1.36, 1.46, 0.56, 0.66) },
      { y: 1.0, pts: hexagonalArmor(1.12, 1.2, 0.6, 0.68) },
    ]),
  )
  const thighFrontCrest = track(
    makeBevelPlate(
      [
        [-0.36, -0.78],
        [0.36, -0.78],
        [0.48, 0.48],
        [0.28, 0.88],
        [-0.28, 0.88],
        [-0.48, 0.48],
      ],
      0.2,
      0.036,
    ),
  )
  const thighOuterArmor = track(
    makeBevelPlate(
      [
        [-0.46, -0.78],
        [0.42, -0.7],
        [0.58, 0.52],
        [0.24, 0.9],
        [-0.46, 0.6],
      ],
      0.24,
      0.04,
    ),
  )
  const kneeBastionMain = track(
    loftGeometry([
      { y: -0.6, pts: hexagonalArmor(0.94, 0.56, 0.54, 0.84) },
      { y: 0.14, pts: hexagonalArmor(1.2, 0.7, 0.54, 0.84) },
      { y: 0.76, pts: hexagonalArmor(0.76, 0.46, 0.5, 0.84) },
    ]),
  )
  const kneeSubShield = track(
    makeBevelPlate(
      [
        [-0.42, -0.32],
        [0.0, -0.44],
        [0.42, -0.32],
        [0.52, 0.18],
        [0.26, 0.4],
        [-0.26, 0.4],
        [-0.52, 0.18],
      ],
      0.19,
      0.034,
    ),
  )
  const shinBellHull = track(
    loftGeometry([
      { y: -1.24, pts: hexagonalArmor(0.9, 1.04, 0.54, 0.66) },
      { y: -0.32, pts: hexagonalArmor(1.28, 1.4, 0.54, 0.66, 0, -0.04) },
      { y: 0.6, pts: hexagonalArmor(1.22, 1.34, 0.54, 0.66, 0, -0.04) },
      { y: 1.24, pts: hexagonalArmor(0.96, 1.08, 0.56, 0.68) },
    ]),
  )
  const shinGreaveFront = track(
    makeBevelPlate(
      [
        [-0.4, -1.08],
        [0.0, -1.22],
        [0.4, -1.08],
        [0.52, 0.36],
        [0.34, 1.16],
        [-0.34, 1.16],
        [-0.52, 0.36],
      ],
      0.26,
      0.042,
    ),
  )
  const shinLateralPod = track(
    loftGeometry([
      { y: -0.84, pts: hexagonalArmor(0.48, 1.24, 0.58, 0.62) },
      { y: 0.08, pts: hexagonalArmor(0.56, 1.38, 0.58, 0.62) },
      { y: 0.74, pts: hexagonalArmor(0.4, 1.02, 0.58, 0.62) },
    ]),
  )
  const midfootHull = track(
    loftGeometry([
      { y: 0.08, pts: chamferRect(1.28, 1.36, 0.16, 0, -0.04) },
      { y: 0.34, pts: chamferRect(1.18, 1.2, 0.16, 0, -0.08) },
      { y: 0.58, pts: chamferRect(0.92, 0.92, 0.14, 0, -0.1) },
    ]),
  )
  const toeCenterHull = track(
    loftGeometry([
      { y: 0.08, pts: hexagonalArmor(0.86, 0.86, 0.7, 0.96, 0, 0.94) },
      { y: 0.32, pts: hexagonalArmor(0.76, 0.7, 0.64, 0.96, 0, 0.86) },
      { y: 0.46, pts: chamferRect(0.56, 0.36, 0.07, 0, 0.72) },
    ]),
  )
  const toeFlankPod = track(
    loftGeometry([
      { y: 0.08, pts: hexagonalArmor(0.42, 0.68, 0.68, 0.94) },
      { y: 0.28, pts: hexagonalArmor(0.36, 0.52, 0.62, 0.94, 0, -0.04) },
      { y: 0.38, pts: chamferRect(0.26, 0.28, 0.05, 0, -0.08) },
    ]),
  )
  const heelHull = track(
    loftGeometry([
      { y: 0.08, pts: chamferRect(1.16, 0.68, 0.13, 0, -0.58) },
      { y: 0.44, pts: chamferRect(1.0, 0.54, 0.11, 0, -0.54) },
    ]),
  )
  const ankleGuardPlate = track(
    makeBevelPlate(
      [
        [-0.36, -0.22],
        [0.36, -0.22],
        [0.42, 0.06],
        [0.24, 0.32],
        [-0.24, 0.32],
        [-0.42, 0.06],
      ],
      0.12,
      0.024,
    ),
  )

  const staticParts = {} as Record<JgrPartId, THREE.BufferGeometry>

  // =========================================================================
  // 1. HEAD（重构流线凤翅战盔 + 显著放大炽金丹凤眼 + 立体折面重枣面甲 + 胸前五绺长髯）
  // =========================================================================
  const headBundle = buildGuanYuWarHelm()
  staticParts.Head_Armor = headBundle.headArmor
  staticParts.Head_Visor = headBundle.headVisor
  staticParts.Head_Sensors = headBundle.headSensors
  const plumeUpperGeo = headBundle.plumeUpperGeo
  const plumeLowerGeo = headBundle.plumeLowerGeo
  const plumeLowerOffset = headBundle.plumeLowerOffset

  // 柳叶长髯：三层聚合平滑曲面，上宽下尖、下端顺胸甲前弧轻扬
  const beardBundle = buildGuanYuWarBeard()
  const beardUpperGeo = beardBundle.upperGeo
  const beardLowerGeo = beardBundle.lowerGeo
  const beardLowerOffset = beardBundle.lowerOffset
  const beardInlayUpperGeo = beardBundle.inlayUpperGeo
  const beardInlayLowerGeo = beardBundle.inlayLowerGeo

  // =========================================================================
  // 2. TORSO（倒三角英雄重工胸甲 + 精密硬表面机械八卦核心 + 360° 全包裹叠层腹甲与玉带）
  // =========================================================================
  {
    const b = new RigidPartBuilder()
    b.add(MAT_SLOT.OILED_GUNMETAL, torsoHull, {
      pos: [0, 7.76, -0.06],
      aoMultiplier: 0.78,
    })
    // 领甲退让于 Z_max = +0.66（内收贴合颈腔，头雕特写下绝不在长髯背后露出生硬横条！）
    b.addBevelBox(MAT_SLOT.ARMOR_MAIN, [1.12, 0.28, 0.36], 0.034, {
      pos: [0, 8.64, 0.44],
      rot: [0.22, 0, 0],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.78, 0.06, 0.08], 0.012, {
      pos: [0, 8.76, 0.57],
      rot: [0.22, 0, 0],
    })
    // 流浪者式后颈重甲指挥护壁 + 左右锁骨防滚架与吊装耳环
    b.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [1.58, 0.7, 0.34], 0.04, {
      pos: [0, 8.96, -0.58],
      rot: [-0.16, 0, 0],
    })
    for (const side of [-1, 1] as const) {
      b.addBevelBox(MAT_SLOT.ARMOR_MAIN, [0.26, 0.62, 0.98], 0.036, {
        pos: [side * 0.94, 8.94, -0.02],
        rot: [0.06, 0, side * -0.22],
      })
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.11, 0.1, 0.86], 0.016, {
        pos: [side * 1.0, 9.22, -0.02],
        rot: [0.04, 0, side * -0.22],
      })
      b.addLiftLug([side * 1.18, 9.06, 0.18], [0, Math.PI / 2, side * -0.18], 1.1)
      b.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.88, 0.98, 1.22], 0.044, {
        pos: [side * 1.7, 8.16, 0],
        aoMultiplier: 0.74,
      })
      // 胸肩外露粗大斜撑液压杆（强化万吨重工业机械密度）
      b.addHydraulicActuator(
        [side * 1.5, 8.74, 0.48],
        [side * 0.92, 7.22, 0.84],
        0.074,
        MAT_SLOT.OILED_GUNMETAL,
      )
    }
    staticParts.Torso_Main = b.build()
  }

  {
    const b = new RigidPartBuilder()
    for (const side of [-1, 1] as const) {
      // 多折面斜切战舰主胸甲（左右围合中央八角机械八卦核心，层次极其丰富！）
      b.add(MAT_SLOT.ARMOR_MAIN, chestHeavyPlate, {
        pos: [side * 1.22, 8.0, 0.8],
        rot: [0.12, side * -0.28, side * 0.1],
        scale: [side, 1, 1],
      })
      // 暴风赤红重枣红胸徽条 + 古青铜加强铆接护扣
      b.addBevelBox(MAT_SLOT.JUJUBE_RED, [0.48, 0.17, 0.12], 0.022, {
        pos: [side * 1.36, 8.32, 0.95],
        rot: [0.12, side * -0.28, side * 0.16],
      })
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.22, 0.28, 0.14], 0.022, {
        pos: [side * 1.06, 8.34, 0.99],
        rot: [0.12, side * -0.24, side * 0.1],
      })
      // 胸甲鎏金龙鳞浮雕（JGR-001 新设定：青龙盘胸金纹覆甲）
      for (let g = 0; g < 2; g++) {
        b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.34, 0.14, 0.09], 0.012, {
          pos: [side * 1.3, 8.06 - g * 0.3, 0.98],
          rot: [0.12, side * -0.28, side * 0.12],
        })
      }
      // 锁骨双侧重工涡轮进气百叶舱
      b.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.56, 0.28, 0.24], 0.018, {
        pos: [side * 1.28, 8.74, 0.52],
        rot: [0.24, side * -0.18, 0],
        aoMultiplier: 0.58,
      })
      for (const lx of [-0.15, 0, 0.15]) {
        b.addBox(MAT_SLOT.COLD_STEEL, [0.036, 0.22, 0.08], {
          pos: [side * 1.28 + lx, 8.74, 0.62],
          rot: [0.24, side * -0.18, 0],
        })
      }
      // 下胸斜切护肋副甲（替换旧方块，衔接八角八卦框与 360° 叠层腹甲！）
      b.add(MAT_SLOT.ARMOR_SECONDARY, chestLowerPlate, {
        pos: [side * 1.12, 7.1, 0.78],
        rot: [-0.14, side * -0.26, side * -0.08],
        scale: [side, 1, 1],
      })
      // 胸肋外侧倒角包覆甲（与腰腹无缝衔接，塑造刚劲倒三角轮廓）
      b.addBevelBox(MAT_SLOT.ARMOR_MAIN, [0.58, 1.34, 1.44], 0.048, {
        pos: [side * 1.54, 7.56, 0.0],
        rot: [0, 0, side * -0.11],
      })
      // 胸侧重工散热百叶
      b.addBox(MAT_SLOT.DARK_CAVITY, [0.46, 0.34, 0.1], {
        pos: [side * 1.28, 7.58, 0.94],
        rot: [0, side * -0.28, 0],
        aoMultiplier: 0.56,
      })
      for (const ly of [-0.09, -0.03, 0.03, 0.09]) {
        b.addBox(MAT_SLOT.ANTIQUE_BRONZE, [0.4, 0.026, 0.06], {
          pos: [side * 1.28, 7.58 + ly, 0.99],
          rot: [0.35, side * -0.28, 0],
        })
      }
    }
    // 青龙盘绕核心：环抱八卦炉外圈的鎏金龙鳞甲环（青龙衔珠之「青龙」盘绕意象）
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const rr = 1.16
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.2, 0.1, 0.06], 0.01, {
        pos: [Math.cos(a) * rr, BAGUA_CORE_Y + Math.sin(a) * rr, BAGUA_CORE_Z + 0.04],
        rot: [0, 0, a + Math.PI / 2],
      })
    }
    // 上胸锁骨护桥（Z_max 严控退让于五绺长髯后方）
    b.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [1.26, 0.3, 0.3], 0.036, {
      pos: [0, 8.5, 0.78],
      rot: [0.22, 0, 0],
    })
    b.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [1.18, 0.3, 0.34], 0.038, {
      pos: [0, 6.76, 0.84],
      rot: [-0.18, 0, 0],
    })
    staticParts.Chest_Armor = b.build()
  }

  // Chest_Core：精密硬表面「机械八卦核能涡轮炉」（八组实体阴阳爻 + 24 齿啮合环 + S 曲线太极 + 16 叶涡轮）
  const baguaBundle = buildMechanicalBaguaCore()
  staticParts.Chest_Core = baguaBundle.chestCoreStatic
  const turbineBlades = baguaBundle.turbineBlades
  const baguaOuterRing = baguaBundle.baguaOuterRing
  const taijiInnerDisc = baguaBundle.taijiInnerDisc
  const coreOpticalGlassGeo = baguaBundle.coreOpticalGlassGeo

  // Abdomen：360° 全包裹厚重战舰腰腹甲（三层交叠大将 V 棱腹甲 + 侧肋重钢 + 宽厚古青铜兽面玉带 + 粗大双联液压柱）
  {
    const b = new RigidPartBuilder()
    b.add(MAT_SLOT.OILED_GUNMETAL, wrappedAbHull, {
      pos: [0, 6.12, -0.02],
      aoMultiplier: 0.76,
    })
    for (const [idx, vy] of [6.56, 6.18, 5.8].entries()) {
      const sW = 1.04 - idx * 0.04
      b.add(
        idx === 1 ? MAT_SLOT.ARMOR_SECONDARY : MAT_SLOT.ARMOR_MAIN,
        abChevronPlate,
        {
          pos: [0, vy, 0.73 - idx * 0.02],
          rot: [0.06, 0, 0],
          scale: [sW, 1, 1],
        },
      )
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.46, 0.075, 0.08], 0.012, {
        pos: [0, vy - 0.03, 0.88 - idx * 0.02],
      })
    }
    for (const side of [-1, 1] as const) {
      b.addBevelBox(MAT_SLOT.ARMOR_MAIN, [0.58, 1.58, 1.48], 0.045, {
        pos: [side * 1.15, 6.14, -0.02],
        rot: [0, 0, side * -0.06],
      })
      b.addBevelBox(MAT_SLOT.JUJUBE_RED, [0.14, 1.2, 1.14], 0.022, {
        pos: [side * 1.36, 6.14, -0.02],
      })
      b.addHydraulicActuator(
        [side * 1.28, 6.84, 0.46],
        [side * 1.1, 5.42, 0.5],
        0.095,
        MAT_SLOT.OILED_GUNMETAL,
      )
      b.addHydraulicActuator(
        [side * 1.28, 6.8, -0.46],
        [side * 1.1, 5.42, -0.5],
        0.092,
        MAT_SLOT.OILED_GUNMETAL,
      )
      b.addSphere(MAT_SLOT.COLD_STEEL, 0.34, 10, {
        pos: [side * 0.84, 5.28, 0],
      })
    }
    b.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [2.24, 1.56, 0.58], 0.044, {
      pos: [0, 6.14, -0.68],
    })
    // 宽厚战将古青铜玉带与兽面浮雕带扣 + 厚重骨盆底座
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [2.62, 0.25, 1.78], 0.032, {
      pos: [0, 5.56, 0.02],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.68, 0.46, 0.24], 0.032, {
      pos: [0, 5.56, 0.93],
    })
    b.addBevelBox(MAT_SLOT.JUJUBE_RED, [0.32, 0.24, 0.12], 0.018, {
      pos: [0, 5.56, 1.04],
    })
    for (const side of [-1, 1] as const) {
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.42, 0.28, 0.16], 0.02, {
        pos: [side * 0.78, 5.56, 0.9],
        rot: [0, side * 0.26, 0],
      })
    }
    b.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [2.22, 0.78, 1.42], 0.048, {
      pos: [0, 5.2, 0],
      aoMultiplier: 0.76,
    })
    b.addBevelBox(MAT_SLOT.ARMOR_MAIN, [0.92, 0.96, 0.86], 0.048, {
      pos: [0, 5.04, 0.46],
    })
    b.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [1.18, 0.88, 0.76], 0.044, {
      pos: [0, 5.08, -0.5],
    })
    staticParts.Abdomen = b.build()
  }

  // 四向可动重装战裙甲
  let skirtFront: THREE.BufferGeometry
  {
    const b = new RigidPartBuilder()
    b.add(MAT_SLOT.ARMOR_MAIN, skirtFrontPlate, { pos: [0, 0, 0.14] })
    b.add(MAT_SLOT.JUJUBE_RED, skirtFrontPlate, {
      pos: [0, -0.02, 0.05],
      scale: [0.92, 0.94, 0.58],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.9, 0.1, 0.18], 0.018, {
      pos: [0, -0.04, 0.16],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.14, 1.02, 0.09], 0.016, {
      pos: [0, -0.66, 0.24],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.58, 0.09, 0.1], 0.014, {
      pos: [0, -1.04, 0.23],
    })
    skirtFront = b.build()
  }
  const buildSideSkirt = (side: -1 | 1): THREE.BufferGeometry => {
    const b = new RigidPartBuilder()
    b.add(MAT_SLOT.ARMOR_MAIN, skirtSidePlate, {
      pos: [side * 0.18, 0, 0],
      rot: [0, Math.PI / 2, side * -0.14],
    })
    b.add(MAT_SLOT.JUJUBE_RED, skirtSidePlate, {
      pos: [side * 0.08, -0.02, 0],
      rot: [0, Math.PI / 2, side * -0.14],
      scale: [0.92, 0.92, 0.56],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.11, 0.1, 1.2], 0.018, {
      pos: [side * 0.22, -0.06, 0],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.11, 0.1, 1.18], 0.016, {
      pos: [side * 0.36, -1.02, 0],
    })
    return b.build()
  }
  const skirtLeft = buildSideSkirt(-1)
  const skirtRight = buildSideSkirt(1)

  let skirtRear: THREE.BufferGeometry
  {
    const b = new RigidPartBuilder()
    b.add(MAT_SLOT.ARMOR_SECONDARY, skirtRearPlate, {
      pos: [0, 0, -0.14],
      rot: [-0.14, 0, 0],
    })
    b.add(MAT_SLOT.JUJUBE_RED, skirtRearPlate, {
      pos: [0, -0.02, -0.05],
      rot: [-0.14, 0, 0],
      scale: [0.92, 0.94, 0.56],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [1.7, 0.1, 0.18], 0.018, {
      pos: [0, -0.06, -0.16],
    })
    skirtRear = b.build()
  }

  // =========================================================================
  // 3. SHOULDER（多折面流线重钢巨肩 + 外侧立体浮雕铭牌：左肩「忠」、右肩「义」！）
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const shId: JgrPartId = side === -1 ? 'Shoulder_L' : 'Shoulder_R'
    const hyId: JgrPartId = side === -1 ? 'Hydraulic_L' : 'Hydraulic_R'

    {
      const b = new RigidPartBuilder()
      // 第 1 层：多折面弧形暴风赤红战舰主肩穹（去方块化六边形流线放样！）
      b.add(MAT_SLOT.ARMOR_MAIN, pacificPauldronOuter, {
        pos: [side * 2.52, 8.66, 0],
        rot: [0, 0, side * -0.18],
        scale: [side, 1, 1],
      })
      // 前后重工排风散热百叶槽
      for (const zDir of [-1, 1] as const) {
        b.addBox(MAT_SLOT.DARK_CAVITY, [0.82, 0.42, 0.14], {
          pos: [side * 2.5, 8.58, zDir * 0.94],
          rot: [0, 0, side * -0.18],
          aoMultiplier: 0.55,
        })
        for (const ly of [-0.1, 0, 0.1]) {
          b.addBox(MAT_SLOT.COLD_STEEL, [0.74, 0.04, 0.08], {
            pos: [side * 2.5, 8.58 + ly, zDir * 1.0],
            rot: [zDir * 0.3, 0, side * -0.18],
          })
        }
      }
      // 第 2 层：顶盖叠合弧形重甲 + 古青铜加强脊梁 + 重工吊装耳环
      b.add(MAT_SLOT.ARMOR_SECONDARY, pacificPauldronCap, {
        pos: [side * 2.56, 9.44, 0],
        rot: [Math.PI / 2, side * 0.24, 0],
        scale: [side, 1, 1],
      })
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [1.62, 0.14, 0.34], 0.024, {
        pos: [side * 2.62, 9.58, 0],
        rot: [0, 0, side * -0.22],
      })
      b.addLiftLug([side * 2.16, 9.48, 0.44], [0, 0, side * -0.14], 0.95)
      // 下缘暴风赤红暗朱红防弹内衬边
      b.addBevelBox(MAT_SLOT.JUJUBE_RED, [0.22, 0.34, 1.6], 0.026, {
        pos: [side * 3.18, 7.94, 0],
        rot: [0, 0, side * -0.22],
      })
      // 左肩：机械青龙首装甲（JGR-001 新设定：真实三维龙首融入弧形巨肩）；
      // 右肩：东方古代将军重甲 + 外侧锻造鎏金「义」字浮雕铭牌（100% 端正不反字！）
      if (side === -1) {
        addDragonHeadShoulder(b)
      } else {
        addShoulderHeraldicPlaque(b, side, [side * 3.42, 8.66, 0])
      }
      staticParts[shId] = b.build()
    }

    {
      const b = new RigidPartBuilder()
      b.addRotaryJointDrum([side * 2.04, 8.18, 0], 0.5, 0.92, 'z')
      b.addRotaryJointDrum([side * 2.2, 8.18, 0], 0.42, 0.78, 'x')
      b.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.74, 0.56, 0.98], 0.04, {
        pos: [side * 2.02, 8.0, 0],
        aoMultiplier: 0.74,
      })
      b.addHydraulicActuator(
        [side * 1.84, 8.48, 0.44],
        [side * 2.38, 7.42, 0.38],
        0.11,
        MAT_SLOT.OILED_GUNMETAL,
      )
      b.addHydraulicActuator(
        [side * 1.84, 8.48, -0.44],
        [side * 2.38, 7.42, -0.38],
        0.11,
        MAT_SLOT.OILED_GUNMETAL,
      )
      b.addHydraulicHose(
        [
          [side * 1.74, 8.52, 0.52],
          [side * 2.16, 8.3, 0.68],
          [side * 2.4, 7.72, 0.52],
        ],
        0.058,
      )
      staticParts[hyId] = b.build()
    }
  }

  // =========================================================================
  // 4. ARMS + 13.20 单位（1.32× 身高）巨型「青龙偃月重工热能大刀」
  // =========================================================================
  let handL!: THREE.BufferGeometry
  let handR!: THREE.BufferGeometry

  for (const side of [-1, 1] as const) {
    const upId: JgrPartId = side === -1 ? 'UpperArm_L' : 'UpperArm_R'
    const faId: JgrPartId = side === -1 ? 'Forearm_L' : 'Forearm_R'
    const wpId: JgrPartId = side === -1 ? 'Weapon_L' : 'Weapon_R'

    const elPivot = side === -1 ? JGR_PIVOTS.elbowL : JGR_PIVOTS.elbowR
    const wrPivot = side === -1 ? JGR_PIVOTS.wristL : JGR_PIVOTS.wristR
    const armRotZ = side * ARM_SPREAD_RAD

    {
      const b = new RigidPartBuilder()
      const ux = side * (2.16 + 0.92 * SIN_A)
      const uy = 8.18 - 0.92 * COS_A
      b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.33, 0.31, 1.56, 12, {
        pos: [ux, uy, 0],
        rot: [0, 0, armRotZ],
        aoMultiplier: 0.74,
      })
      b.add(MAT_SLOT.ARMOR_MAIN, bicepShell, {
        pos: [ux + side * 0.04, uy + 0.04, -0.02],
        rot: [0, 0, armRotZ],
      })
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.3, 0.98, 0.72], 0.036, {
        pos: [ux + side * 0.5, uy + 0.02, -0.02],
        rot: [0, 0, armRotZ + side * -0.05],
      })
      b.addHydraulicActuator(
        [side * 2.06, 7.84, 0.34],
        [elPivot[0] - side * 0.16, elPivot[1] + 0.22, 0.36],
        0.086,
        MAT_SLOT.OILED_GUNMETAL,
      )
      b.addRotaryJointDrum([elPivot[0], elPivot[1], elPivot[2]], 0.42, 0.9, 'x')
      b.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [0.64, 0.52, 0.5], 0.038, {
        pos: [elPivot[0], elPivot[1], elPivot[2] - 0.42],
        rot: [0, 0, armRotZ],
      })
      staticParts[upId] = b.build()
    }

    const faCenter: [number, number, number] = [
      (elPivot[0] + wrPivot[0]) * 0.5,
      (elPivot[1] + wrPivot[1]) * 0.5,
      (elPivot[2] + wrPivot[2]) * 0.5,
    ]
    const faRot: [number, number, number] = [-ELBOW_FLEX_RAD, 0, armRotZ]

    {
      const b = new RigidPartBuilder()
      b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.29, 0.26, 1.56, 12, {
        pos: faCenter,
        rot: faRot,
        aoMultiplier: 0.74,
      })
      b.add(MAT_SLOT.ARMOR_MAIN, forearmHull, { pos: faCenter, rot: faRot })
      b.add(MAT_SLOT.ARMOR_SECONDARY, forearmBracer, {
        pos: [faCenter[0] + side * 0.5, faCenter[1] + 0.04, faCenter[2]],
        rot: [-ELBOW_FLEX_RAD, Math.PI / 2, side * -0.05],
        scale: [1, 1, side],
      })
      b.addHydraulicActuator(
        [elPivot[0] + side * 0.06, elPivot[1] - 0.08, elPivot[2] - 0.36],
        [faCenter[0] + side * 0.1, faCenter[1] - 0.12, faCenter[2] - 0.3],
        0.08,
        MAT_SLOT.OILED_GUNMETAL,
      )
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.88, 0.19, 0.94], 0.024, {
        pos: [
          wrPivot[0] - side * 0.02,
          wrPivot[1] + 0.04,
          wrPivot[2] - 0.02,
        ],
        rot: faRot,
      })
      staticParts[faId] = b.build()

      // 精密重装五指机械手
      const hb = new RigidPartBuilder()
      hb.addSphere(MAT_SLOT.COLD_STEEL, 0.22, 10, { pos: [0, -0.02, 0] })
      hb.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.26, 0.24, 0.16, 10, {
        pos: [0, -0.1, 0],
      })
      hb.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.42, 0.44, 0.58], 0.032, {
        pos: [0, -0.34, 0.02],
      })
      hb.add(MAT_SLOT.ARMOR_MAIN, handBackPlate, {
        pos: [side * 0.24, -0.34, 0.02],
        rot: [0, Math.PI / 2, 0],
        scale: [1, 1, side],
      })
      hb.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.14, 0.1, 0.6], 0.018, {
        pos: [side * 0.22, -0.54, 0.02],
      })
      const fingerSpecs: [number, number][] = [
        [0.21, 0.97],
        [0.07, 1.04],
        [-0.07, 0.98],
        [-0.205, 0.86],
      ]
      for (const [fz, lenScale] of fingerSpecs) {
        hb.addBevelBox(
          MAT_SLOT.ARMOR_MAIN,
          [0.19, 0.23 * lenScale, 0.125],
          0.02,
          { pos: [side * 0.18, -0.64, fz], rot: [0, 0, side * -0.12] },
        )
        hb.addBevelBox(
          MAT_SLOT.OILED_GUNMETAL,
          [0.26 * lenScale, 0.15, 0.12],
          0.018,
          { pos: [side * 0.02, -0.78, fz], rot: [0, 0, side * 0.12] },
        )
        hb.addBevelBox(
          MAT_SLOT.OILED_GUNMETAL,
          [0.16, 0.17 * lenScale, 0.11],
          0.016,
          { pos: [-side * 0.13, -0.66, fz], rot: [0, 0, side * 0.28] },
        )
      }
      hb.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.18, 0.2, 0.16], 0.02, {
        pos: [-side * 0.11, -0.32, 0.32],
        rot: [0.18, side * 0.16, side * 0.14],
      })
      hb.addBevelBox(MAT_SLOT.ARMOR_MAIN, [0.18, 0.22, 0.145], 0.02, {
        pos: [-side * 0.03, -0.49, 0.35],
        rot: [0.22, 0, side * 0.24],
      })
      if (side === -1) handL = hb.build()
      else handR = hb.build()

      // 左右外臂多折面六角重装护臂盾（告别方块护板！）
      // 护臂盾紧贴小臂外表面（偏移由 0.60 收到 0.44），杜绝悬浮空气间隙
      const wpAnchor: [number, number, number] = [
        faCenter[0] + side * 0.44 * COS_A,
        faCenter[1] + 0.44 * SIN_A * 0.2,
        faCenter[2],
      ]
      const wb = new RigidPartBuilder()
      wb.add(MAT_SLOT.ARMOR_MAIN, armBucklerShield, {
        pos: wpAnchor,
        rot: [-ELBOW_FLEX_RAD, Math.PI / 2, armRotZ],
        scale: [1, 1, side],
      })
      wb.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.1, 1.38, 0.18], 0.016, {
        pos: [wpAnchor[0] + side * 0.11, wpAnchor[1], wpAnchor[2]],
        rot: faRot,
      })
      wb.addBevelBox(MAT_SLOT.JUJUBE_RED, [0.12, 0.44, 0.44], 0.02, {
        pos: [wpAnchor[0] + side * 0.09, wpAnchor[1] + 0.44, wpAnchor[2]],
        rot: faRot,
      })
      staticParts[wpId] = wb.build()
    }
  }

  // =========================================================================
  // 13.20 单位（1.32× 身高）巨型「青龙偃月重工热能大刀」
  // 局部坐标系沿 +Y：鐏尾 y = -3.60，主握把 y = 0.00，左辅手把位 y ≈ -2.05，龙头护手 y = +5.30，刀尖 y = +9.60！
  // =========================================================================
  let guanDao: THREE.BufferGeometry
  let guanDaoBladeHaloGeo: THREE.BufferGeometry
  {
    const b = new RigidPartBuilder()

    // ---------- 1. 柄身：暗枪铁主杆 + 四条纵向锻棱（高光脊，避免一根光溜溜的黑棍） ----------
    b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.165, 0.165, 8.0, 14, {
      pos: [0, 1.05, 0],
    })
    for (const [ox, oz] of [
      [0.128, 0],
      [-0.128, 0],
      [0, 0.128],
      [0, -0.128],
    ] as const) {
      b.addBevelBox(MAT_SLOT.COLD_STEEL, [0.05, 8.0, 0.05], 0.008, {
        pos: [ox, 1.05, oz],
        aoMultiplier: 0.82,
      })
    }

    // ---------- 2. 古青铜束环（疏密交替，像真兵器上的铜箍） ----------
    const collars: [number, number, number][] = [
      [-3.34, 0.2, 0.16],
      [-2.86, 0.19, 0.12],
      [-2.56, 0.215, 0.1],
      [-1.44, 0.215, 0.1],
      [-1.12, 0.19, 0.12],
      [-0.72, 0.19, 0.12],
      [0.62, 0.19, 0.12],
      [0.94, 0.215, 0.1],
      [1.72, 0.2, 0.14],
      [2.5, 0.2, 0.14],
      [3.28, 0.2, 0.14],
      [4.06, 0.2, 0.14],
      [4.62, 0.21, 0.12],
      [4.98, 0.225, 0.14],
    ]
    for (const [gy, r, h] of collars) {
      b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, r, r, h, 12, { pos: [0, gy, 0] })
      b.addCylinder(MAT_SLOT.DARK_CAVITY, r * 0.82, r * 0.82, h * 0.4, 10, {
        pos: [0, gy + h * 0.5, 0],
      })
    }

    // ---------- 3. 两处重枣红缠柄（前后手把位，逐圈缠绳） ----------
    for (const gy of [-2.35, -2.05, -1.75, -0.46, -0.15, 0.15, 0.46]) {
      b.addCylinder(MAT_SLOT.JUJUBE_RED, 0.192, 0.192, 0.13, 12, {
        pos: [0, gy, 0],
      })
      b.addTorus(MAT_SLOT.JUJUBE_RED, 0.176, 0.022, 6, 12, {
        pos: [0, gy + 0.075, 0],
        rot: [Math.PI / 2, 0, 0],
      })
    }

    // ---------- 4. 尾端破甲鐏（铜质锥 + 莲花箍） ----------
    b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.198, 0.036, 0.66, 12, {
      pos: [0, -3.27, 0],
    })
    b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.24, 0.24, 0.1, 12, {
      pos: [0, -2.94, 0],
    })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.07, 0.16, 0.05], 0.008, {
        pos: [Math.cos(a) * 0.2, -3.02, Math.sin(a) * 0.2],
        rot: [0, -a, 0.35],
      })
    }

    // ---------- 5. 吞口：多部件机械龙首（上颚 / 下颌 / 鳃甲 / 龙角 / 液压锁 / 环箍） ----------
    const upperJaw = makeGuandaoSideProfile(
      [
        [-0.3, 0.0],
        [-0.27, 0.16],
        [-0.12, 0.26],
        [0.08, 0.23],
        [0.26, 0.16],
        [0.38, 0.07],
        [0.32, 0.02],
        [0.14, 0.03],
        [0.0, 0.01],
        [-0.12, 0.02],
      ],
      0.42,
      0.02,
    )
    b.add(MAT_SLOT.ANTIQUE_BRONZE, upperJaw, { pos: [0, 5.78, 0] })
    upperJaw.dispose()

    const lowerJaw = makeGuandaoSideProfile(
      [
        [-0.25, -0.02],
        [-0.06, -0.04],
        [0.18, -0.07],
        [0.3, -0.13],
        [0.18, -0.2],
        [0.0, -0.22],
        [-0.2, -0.16],
      ],
      0.36,
      0.018,
    )
    b.add(MAT_SLOT.OILED_GUNMETAL, lowerJaw, { pos: [0, 5.56, 0] })
    lowerJaw.dispose()
    // 下颌暗金护唇 + 冷钢前缘（避免整颗龙首变成一整块金色）
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.26, 0.06, 0.2], 0.01, {
      pos: [0, 5.545, 0.15],
      rot: [-0.08, 0, 0],
    })
    b.addBevelBox(MAT_SLOT.COLD_STEEL, [0.2, 0.035, 0.1], 0.006, {
      pos: [0, 5.525, 0.27],
      rot: [-0.08, 0, 0],
      aoMultiplier: 0.84,
    })

    // 口腔暗腔：让刀根真正“插进龙喉”
    b.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.24, 0.24, 0.42], 0.012, {
      pos: [0, 5.64, 0.08],
      rot: [0.04, 0, 0],
    })
    b.addBevelBox(MAT_SLOT.DRAGON_MAW, [0.17, 0.17, 0.32], 0.008, {
      pos: [0, 5.64, 0.18],
      rot: [0.04, 0, 0],
      aoMultiplier: 0.5,
    })
    b.addBevelBox(MAT_SLOT.DRAGON_MAW_GLOW, [0.12, 0.08, 0.18], 0.005, {
      pos: [0, 5.645, 0.22],
      rot: [0.04, 0, 0],
    })
    // 上下颚之间的暗色口腔顶/底，强化“吞口”深度
    b.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.22, 0.03, 0.2], 0.004, {
      pos: [0, 5.78, 0.28],
      rot: [0.1, 0, 0],
      aoMultiplier: 0.5,
    })
    b.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.2, 0.03, 0.18], 0.004, {
      pos: [0, 5.565, 0.3],
      rot: [-0.08, 0, 0],
      aoMultiplier: 0.5,
    })

    // 颅骨 / 后颈：深枪铁重甲，避免整颗头都是棕色
    b.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.34, 0.3, 0.24], 0.024, {
      pos: [0, 5.8, -0.34],
      rot: [0.08, 0, 0],
      aoMultiplier: 0.78,
    })

    // 上颚眉甲 / 鼻梁 / 鼻吻 / 龙鳃护耳
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.3, 0.07, 0.22], 0.012, {
      pos: [0, 5.95, -0.02],
      rot: [0.14, 0, 0],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.22, 0.06, 0.18], 0.01, {
      pos: [0, 5.99, 0.16],
      rot: [0.24, 0, 0],
    })
    // 前伸鼻吻与冷钢鼻梁，正面不再是方形金砖
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.26, 0.1, 0.16], 0.014, {
      pos: [0, 5.86, 0.34],
      rot: [0.18, 0, 0],
    })
    b.addBevelBox(MAT_SLOT.COLD_STEEL, [0.2, 0.035, 0.1], 0.006, {
      pos: [0, 5.815, 0.4],
      rot: [0.18, 0, 0],
      aoMultiplier: 0.86,
    })
    for (const side of [-1, 1] as const) {
      b.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.05, 0.032, 0.06], 0.005, {
        pos: [side * 0.072, 5.89, 0.425],
        rot: [0.18, 0, side * 0.1],
      })
      // 眉骨下压
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.12, 0.06, 0.2], 0.01, {
        pos: [side * 0.16, 5.93, 0.14],
        rot: [0.12, 0, side * 0.22],
      })
      // 龙鳃主甲 / 副甲 / 暗槽
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.08, 0.26, 0.3], 0.016, {
        pos: [side * 0.235, 5.75, -0.08],
        rot: [0.16, 0, side * 0.24],
      })
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.05, 0.17, 0.21], 0.01, {
        pos: [side * 0.26, 5.82, -0.02],
        rot: [0.1, 0, side * 0.32],
      })
      b.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.028, 0.07, 0.17], 0.006, {
        pos: [side * 0.283, 5.73, -0.06],
        rot: [0.16, 0, side * 0.24],
      })
      // 龙眼：深凹眼窝 + 窄长暖金能源狭缝（前移到鳃甲之前，正/侧视均可见）
      b.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.05, 0.1, 0.22], 0.008, {
        pos: [side * 0.235, 5.87, 0.16],
        rot: [0.06, 0, side * 0.18],
      })
      b.addBevelBox(MAT_SLOT.DRAGON_EYE, [0.055, 0.062, 0.17], 0.006, {
        pos: [side * 0.255, 5.875, 0.17],
        rot: [0.06, 0, side * 0.18],
      })
      b.addBevelBox(MAT_SLOT.COLD_STEEL, [0.06, 0.025, 0.14], 0.005, {
        pos: [side * 0.24, 5.915, 0.19],
        rot: [0.08, 0, side * 0.2],
        aoMultiplier: 0.86,
      })
      // 后掠耳鳍
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.04, 0.18, 0.16], 0.008, {
        pos: [side * 0.27, 5.84, -0.24],
        rot: [0.1, 0, side * 0.45],
      })
      b.addBevelBox(MAT_SLOT.COLD_STEEL, [0.02, 0.12, 0.12], 0.006, {
        pos: [side * 0.285, 5.87, -0.27],
        rot: [0.1, 0, side * 0.45],
        aoMultiplier: 0.86,
      })
      // 冷钢上下颚咬合边
      b.addBevelBox(MAT_SLOT.COLD_STEEL, [0.06, 0.035, 0.34], 0.008, {
        pos: [side * 0.18, 5.765, 0.03],
        rot: [0.04, 0, 0],
        aoMultiplier: 0.84,
      })
      b.addBevelBox(MAT_SLOT.COLD_STEEL, [0.06, 0.03, 0.28], 0.008, {
        pos: [side * 0.17, 5.56, 0.02],
        rot: [-0.04, 0, 0],
        aoMultiplier: 0.84,
      })
      // 颊侧鳞甲
      for (let i = 0; i < 3; i++) {
        b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.04, 0.08, 0.12], 0.006, {
          pos: [side * 0.262, 5.88 + i * 0.05, -0.18 + i * 0.02],
          rot: [0.15, 0, side * 0.3],
          aoMultiplier: 0.9,
        })
      }
      // 颌下短须刺
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.04, 0.14, 0.06], 0.006, {
        pos: [side * 0.16, 5.36, 0.18],
        rot: [0.5, 0, side * 0.2],
      })
    }
    // 上颚与颅骨之间的暗缝，打破整块金甲的厚重感
    b.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.32, 0.02, 0.18], 0.004, {
      pos: [0, 5.9, -0.18],
      rot: [0.1, 0, 0],
    })

    // 颅顶鳞甲（三片错层，不遮刀根）
    for (let i = 0; i < 3; i++) {
      b.addBevelBox(
        MAT_SLOT.ANTIQUE_BRONZE,
        [0.28 - i * 0.05, 0.045, 0.13],
        0.008,
        {
          pos: [0, 5.92 + i * 0.032, -0.34 + i * 0.1],
          rot: [0.18 + i * 0.08, 0, 0],
          aoMultiplier: 0.9,
        },
      )
    }

    // 多节渐细后掠龙角
    for (const side of [-1, 1] as const) {
      addGuandaoHorn(
        b,
        new THREE.Vector3(side * 0.17, 5.92, -0.36),
        [
          new THREE.Vector3(side * 0.42, 0.24, -0.88),
          new THREE.Vector3(side * 0.52, -0.18, -0.84),
        ],
        [0.32, 0.24],
        [
          [0.055, 0.032],
          [0.032, 0.011],
        ],
      )
      // 颌侧短鬃刺
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.045, 0.2, 0.07], 0.008, {
        pos: [side * 0.245, 5.56, -0.2],
        rot: [0.42, 0, side * 0.28],
      })
    }

    // 四棱锥龙牙：上颚向下咬合、下颌向上咬合，牙根埋入约 30%
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 3; i++) {
        addGuandaoFang(
          b,
          side * (0.125 - i * 0.012),
          5.745 - 0.03,
          0.03 + i * 0.105,
          0.026,
          0.11,
          true,
          0.14,
        )
        addGuandaoFang(
          b,
          side * (0.118 - i * 0.012),
          5.555 + 0.03,
          0.05 + i * 0.105,
          0.024,
          0.1,
          false,
          0.14,
        )
      }
    }

    // 前方獠牙：位于刀根之前，正面/侧面都能看到龙口咬合
    for (const side of [-1, 1] as const) {
      addGuandaoFang(
        b,
        side * 0.16,
        5.755,
        0.4,
        0.032,
        0.15,
        true,
        0.18,
      )
      addGuandaoFang(
        b,
        side * 0.15,
        5.565,
        0.37,
        0.03,
        0.13,
        false,
        0.18,
      )
      addGuandaoFang(
        b,
        side * 0.135,
        5.755,
        0.29,
        0.026,
        0.12,
        true,
        0.16,
      )
      addGuandaoFang(
        b,
        side * 0.125,
        5.565,
        0.27,
        0.024,
        0.105,
        false,
        0.16,
      )
    }
    // 冷钢下颌前缘 + 小型鼻角 / 额脊
    b.addBevelBox(MAT_SLOT.COLD_STEEL, [0.18, 0.04, 0.12], 0.006, {
      pos: [0, 5.53, 0.26],
      rot: [-0.1, 0, 0],
      aoMultiplier: 0.84,
    })
    addGuandaoHorn(
      b,
      new THREE.Vector3(0, 5.98, 0.31),
      [new THREE.Vector3(0, 0.55, 0.83)],
      [0.22],
      [[0.045, 0.012]],
    )
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.16, 0.05, 0.14], 0.008, {
      pos: [0, 6.01, 0.06],
      rot: [0.2, 0, 0],
    })
    b.addBevelBox(MAT_SLOT.COLD_STEEL, [0.06, 0.03, 0.1], 0.004, {
      pos: [0, 6.035, 0.08],
      rot: [0.2, 0, 0],
      aoMultiplier: 0.86,
    })

    // 龙须：从鼻吻两侧后掠的暗金金属丝
    for (const side of [-1, 1] as const) {
      b.addHydraulicHose(
        [
          [side * 0.2, 5.86, 0.28],
          [side * 0.3, 5.82, 0.05],
          [side * 0.36, 5.72, -0.22],
          [side * 0.3, 5.62, -0.4],
        ],
        0.012,
        MAT_SLOT.ANTIQUE_BRONZE,
      )
      b.addHydraulicHose(
        [
          [side * 0.17, 5.8, 0.3],
          [side * 0.27, 5.72, 0.1],
          [side * 0.32, 5.6, -0.15],
          [side * 0.26, 5.5, -0.32],
        ],
        0.009,
        MAT_SLOT.ANTIQUE_BRONZE,
      )
    }

    // 机械液压锁扣：双侧压紧刀根
    for (const side of [-1, 1] as const) {
      b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.052, 0.052, 0.15, 10, {
        pos: [side * 0.205, 5.68, 0.03],
        rot: [0, 0, Math.PI / 2],
      })
      b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.068, 0.068, 0.035, 10, {
        pos: [side * 0.245, 5.68, 0.03],
        rot: [0, 0, Math.PI / 2],
      })
      b.addHydraulicActuator(
        [side * 0.24, 5.6, -0.22],
        [side * 0.16, 5.68, 0.12],
        0.022,
        MAT_SLOT.OILED_GUNMETAL,
      )
    }

    // 双层金属环箍 + 阶梯锁环（吞口与刀杆衔接处）
    for (const [ry, rr, rr2] of [
      [5.32, 0.275, 0.033],
      [5.24, 0.29, 0.036],
    ] as const) {
      b.addTorus(MAT_SLOT.ANTIQUE_BRONZE, rr, rr2, 6, 18, {
        pos: [0, ry, 0],
        rot: [Math.PI / 2, 0, 0],
      })
      b.addCylinder(MAT_SLOT.COLD_STEEL, rr * 0.82, rr * 0.82, 0.035, 14, {
        pos: [0, ry - 0.018, 0],
      })
    }
    for (const [sy, sr, sh] of [
      [5.18, 0.285, 0.045],
      [5.12, 0.265, 0.04],
      [5.06, 0.245, 0.035],
    ] as const) {
      b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, sr, sr, sh, 14, {
        pos: [0, sy, 0],
      })
      b.addCylinder(MAT_SLOT.DARK_CAVITY, sr * 0.78, sr * 0.78, sh * 0.4, 10, {
        pos: [0, sy + sh * 0.3, 0],
      })
    }

    // 刀喉红缨：暗红金属丝束，垂坠后微微上扬
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 1.15
      const sx = Math.sin(a)
      const cz = Math.cos(a)
      b.addHydraulicHose(
        [
          [sx * 0.1, 5.02, cz * 0.09],
          [sx * 0.18, 4.78, cz * 0.16],
          [sx * 0.27, 4.52, cz * 0.24],
          [sx * 0.33, 4.6, cz * 0.3],
        ],
        0.018,
        MAT_SLOT.JUJUBE_RED,
      )
      b.addSphere(MAT_SLOT.ANTIQUE_BRONZE, 0.022, 6, {
        pos: [sx * 0.33, 4.6, cz * 0.3],
        scale: [1, 1.35, 1],
      })
    }

    // ---------- 6. 刀身：修长回峰月牙 + 冷银开刃带 + 反勾龙脊 + 血槽 ----------
    const bladeParts = createGuandaoBladeParts()
    b.add(MAT_SLOT.GUANDAO_BLADE, bladeParts.body, {
      pos: [0, GUANDAO_BLADE_MOUNT_Y, 0],
      aoMultiplier: 0.82,
    })
    bladeParts.body.dispose()
    b.add(MAT_SLOT.GUANDAO_EDGE, bladeParts.edge, {
      pos: [0, GUANDAO_BLADE_MOUNT_Y, 0],
    })
    bladeParts.edge.dispose()
    b.add(MAT_SLOT.GUANDAO_EDGE, bladeParts.fuller, {
      pos: [0, GUANDAO_BLADE_MOUNT_Y, 0],
      aoMultiplier: 0.95,
    })
    bladeParts.fuller.dispose()
    // 血槽中央拉丝暗线，强化“凹槽”读感
    for (const sx of [-1, 1] as const) {
      for (let i = 0; i < 5; i++) {
        b.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.012, 0.3, 0.024], 0.003, {
          pos: [sx * 0.084, 6.45 + i * 0.47, -0.055 - i * 0.006],
          rot: [-0.04 + i * 0.01, 0, 0],
          aoMultiplier: 0.5,
        })
      }
    }

    // 刀背反勾挂耳倒刺：冷钢侧向钩刃 + 暗金铆钉，对应 Shape 缺口位置
    const spineHook = makeGuandaoSideProfile(
      [
        [-0.04, 0.14],
        [-0.14, 0.18],
        [-0.26, 0.1],
        [-0.3, -0.01],
        [-0.2, -0.08],
        [-0.08, -0.05],
        [0.02, 0.02],
      ],
      0.2,
      0.008,
    )
    b.add(MAT_SLOT.COLD_STEEL, spineHook, { pos: [0, 8.62, -0.12] })
    spineHook.dispose()
    b.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.14, 0.035, 0.09], 0.004, {
      pos: [0, 8.57, -0.16],
      rot: [0.1, 0, 0],
      aoMultiplier: 0.5,
    })
    for (const sx of [-1, 1] as const) {
      b.addSphere(MAT_SLOT.ANTIQUE_BRONZE, 0.017, 6, {
        pos: [sx * 0.105, 8.63, -0.12],
      })
    }

    // 刀背中上段冷钢脊甲 + 暗金铆钉
    for (const [sy, sz, sh, tilt] of [
      [6.6, -0.13, 0.16, 0.12],
      [7.25, -0.145, 0.18, 0.16],
      [7.95, -0.15, 0.2, 0.2],
      [8.7, -0.135, 0.26, 0.3],
    ] as const) {
      for (const sx of [-1, 1] as const) {
        b.addBevelBox(MAT_SLOT.COLD_STEEL, [0.022, sh, 0.055], 0.007, {
          pos: [sx * 0.078, sy, sz],
          rot: [tilt, 0, 0],
          aoMultiplier: 0.8,
        })
        b.addSphere(MAT_SLOT.ANTIQUE_BRONZE, 0.014, 6, {
          pos: [sx * 0.094, sy + sh * 0.32, sz],
        })
      }
    }

    // 工业加强筋 + 铆钉（冷银横筋，打破暗绿刀面的整块感）
    for (const [ry, rz, rw] of [
      [6.62, 0.12, 0.3],
      [7.42, 0.1, 0.26],
      [8.12, 0.08, 0.2],
    ] as const) {
      for (const sx of [-1, 1] as const) {
        b.addBevelBox(MAT_SLOT.GUANDAO_EDGE, [0.018, 0.04, rw], 0.006, {
          pos: [sx * 0.068, ry, rz],
          rot: [0, 0, 0],
          aoMultiplier: 0.95,
        })
        for (const rz2 of [rz - rw * 0.5, rz + rw * 0.5]) {
          b.addSphere(MAT_SLOT.ANTIQUE_BRONZE, 0.014, 6, {
            pos: [sx * 0.076, ry, rz2],
          })
        }
      }
    }

    // 血槽两侧铆钉（两面各 5 颗）
    for (const sx of [-1, 1] as const) {
      for (let i = 0; i < 5; i++) {
        b.addSphere(MAT_SLOT.ANTIQUE_BRONZE, 0.013, 6, {
          pos: [sx * 0.074, 6.35 + i * 0.52, -0.02],
        })
      }
    }

    guanDao = b.build()
    // 整把刀绕柄轴再拧 34°：刀面斜对镜头
    guanDao.rotateY(GUANDAO_BLADE_YAW)

    // 贴合新刃线的冷银刀光壳（与刀身同锚点、同向旋转）
    guanDaoBladeHaloGeo = bladeParts.halo
  }

  const guanDaoSlashTrail = makeSlashRibbonGeometry(4.6, 9.9, Math.PI * 1.12, 28)
  const shockwaveRingGeo = new THREE.PlaneGeometry(11.0, 11.0)
  shockwaveRingGeo.rotateX(-Math.PI / 2)

  // =========================================================================
  // 5. BACK（双涡轮重工推进背包 + 5 片三段铰链及踝垂坠重装机械披风！）
  // =========================================================================
  {
    const b = new RigidPartBuilder()
    b.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [2.3, 2.24, 0.68], 0.048, {
      pos: [0, 7.76, -1.06],
      aoMultiplier: 0.74,
    })
    // 重装披风肩背一体式护领轭梁（无缝衔接双肩与 5 片垂坠披风！）
    const mantleYoke = makeBevelPlate(
      [
        [-1.62, -0.26],
        [1.62, -0.26],
        [1.46, 0.28],
        [0.0, 0.38],
        [-1.46, 0.28],
      ],
      0.46,
      0.038,
    )
    b.add(MAT_SLOT.ARMOR_MAIN, mantleYoke, { pos: [0, 8.66, -1.3] })
    mantleYoke.dispose()
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [3.14, 0.15, 0.54], 0.02, {
      pos: [0, 8.88, -1.3],
    })
    b.addBevelBox(MAT_SLOT.JUJUBE_RED, [2.6, 0.14, 0.12], 0.016, {
      pos: [0, 8.62, -1.54],
    })
    for (const [cx, cy, cz] of JGR_PIVOTS.capeMounts) {
      b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.11, 0.11, 0.52, 8, {
        pos: [cx, cy, cz],
        rot: [0, 0, Math.PI / 2],
      })
    }
    for (const side of [-1, 1] as const) {
      b.addHydraulicActuator(
        [side * 0.86, 7.05, -1.1],
        [side * 0.56, 5.75, -0.88],
        0.088,
        MAT_SLOT.OILED_GUNMETAL,
      )
    }
    staticParts.Back_Frame = b.build()
  }

  {
    const b = new RigidPartBuilder()
    b.addBevelBox(MAT_SLOT.ARMOR_MAIN, [0.72, 2.28, 0.58], 0.04, {
      pos: [0, 7.82, -1.26],
    })
    for (let i = 0; i < 8; i++) {
      b.addBevelBox(
        i % 2 === 0 ? MAT_SLOT.ANTIQUE_BRONZE : MAT_SLOT.OILED_GUNMETAL,
        [0.54, 0.08, 0.22],
        0.012,
        { pos: [0, 8.54 - i * 0.21, -1.5], rot: [0.16, 0, 0] },
      )
    }
    staticParts.Cooling_System = b.build()
  }

  for (const side of [-1, 1] as const) {
    const thId: JgrPartId = side === -1 ? 'Thruster_L' : 'Thruster_R'
    const b = new RigidPartBuilder()
    b.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [0.88, 1.54, 0.62], 0.044, {
      pos: [side * 0.96, 7.72, -1.24],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.7, 0.12, 0.66], 0.018, {
      pos: [side * 0.96, 8.42, -1.24],
    })
    b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.18, 0.22, 0.56, 10, {
      pos: [side * 0.96, 8.88, -1.16],
      rot: [-0.26, 0, side * -0.1],
    })
    b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.25, 0.36, 0.4, 12, {
      pos: [side * 0.96, 6.84, -1.34],
      rot: [0.32, 0, 0],
    })
    staticParts[thId] = b.build()
  }

  // 背后 5 片三段及踝重装「机械披风 / 战袍」（总长 8.10，自然垂落至脚踝上方 Y ≈ 0.45！）
  // 上窄下宽优雅梯形展开 + 外玄青绿战损舰钢 + 内暴风赤红暗红衬甲 + 下摆古青铜重工配重边！
  const buildCapeTier = (
    topW: number,
    botW: number,
    len: number,
    tier: 0 | 1 | 2,
  ): THREE.BufferGeometry => {
    const b = new RigidPartBuilder()
    // 顶部精密重钢铰链转轴（每段流畅折转）
    b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.055, 0.055, topW * 0.9, 8, {
      pos: [0, 0, 0],
      rot: [0, 0, Math.PI / 2],
    })
    b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.068, 0.068, topW * 0.22, 8, {
      pos: [0, 0, 0],
      rot: [0, 0, Math.PI / 2],
    })

    // 外层暗赤红厚重战袍布甲（JGR-001 新设定：深红色披风 + 暗金纹饰 + 墨玉绿内衬）
    const outerPts: [number, number][] =
      tier === 2
        ? [
            [-topW * 0.5, -0.03],
            [topW * 0.5, -0.03],
            [botW * 0.5, -len + 0.14],
            [botW * 0.28, -len],
            [-botW * 0.28, -len],
            [-botW * 0.5, -len + 0.14],
          ]
        : [
            [-topW * 0.5, -0.03],
            [topW * 0.5, -0.03],
            [botW * 0.5, -len],
            [-botW * 0.5, -len],
          ]
    const outerPlate = makeAnchoredBevelPlate(outerPts, 0.072, 0.016)
    b.add(MAT_SLOT.JUJUBE_RED, outerPlate, { pos: [0, 0, -0.042] })
    outerPlate.dispose()

    // 中央暗金鎏金纹饰脊（置于可见正面，深红战袍上的暗金传统纹饰流动立体剪影！）
    const midW = (topW + botW) * 0.5
    b.addBevelBox(
      MAT_SLOT.ANTIQUE_BRONZE,
      [midW * 0.34, len * 0.84, 0.038],
      0.01,
      { pos: [0, -len * 0.5, 0.058] },
    )
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.065, len * 0.78, 0.028], 0.006, {
      pos: [0, -len * 0.5, 0.078],
    })

    // 可见正面暗赤红战袍主面（JGR-001 新设定：红色披风主导视觉！）
    const innerPts: [number, number][] =
      tier === 2
        ? [
            [-topW * 0.46, -0.05],
            [topW * 0.46, -0.05],
            [botW * 0.46, -len + 0.16],
            [botW * 0.26, -len + 0.04],
            [-botW * 0.26, -len + 0.04],
            [-botW * 0.46, -len + 0.16],
          ]
        : [
            [-topW * 0.46, -0.05],
            [topW * 0.46, -0.05],
            [botW * 0.46, -len + 0.03],
            [-botW * 0.46, -len + 0.03],
          ]
    const innerPlate = makeAnchoredBevelPlate(innerPts, 0.048, 0.012)
    b.add(MAT_SLOT.JUJUBE_RED, innerPlate, { pos: [0, 0, 0.022] })
    innerPlate.dispose()

    // 墨玉绿内衬压边（翻飞时露出的绿色衬里细节）
    b.addBevelBox(MAT_SLOT.ARMOR_MAIN, [topW * 0.9, 0.06, 0.03], 0.008, {
      pos: [0, -len + 0.1, 0.05],
    })

    // 节间锻造古青铜压条
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [topW * 0.94, 0.072, 0.11], 0.012, {
      pos: [0, -0.09, -0.018],
    })

    if (tier === 2) {
      // 最底端：厚重锻造古青铜战袍下摆配重边 + 双侧铆接配重块（及踝垂坠分量感拉满！）
      b.addBevelBox(
        MAT_SLOT.ANTIQUE_BRONZE,
        [botW * 0.96, 0.18, 0.135],
        0.018,
        { pos: [0, -len + 0.16, -0.018] },
      )
      b.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [botW * 0.62, 0.1, 0.145], 0.014, {
        pos: [0, -len + 0.07, -0.018],
      })
      for (const sgn of [-1, 1] as const) {
        b.addCylinder(MAT_SLOT.COLD_STEEL, 0.04, 0.042, 0.15, 6, {
          pos: [sgn * botW * 0.36, -len + 0.17, -0.018],
          rot: [Math.PI / 2, 0, 0],
        })
      }
    }
    return b.build()
  }

  const capeSeg0Geo = buildCapeTier(1.18, 1.52, CAPE_SEG0_LEN, 0)
  const capeSeg1Geo = buildCapeTier(1.52, 1.94, CAPE_SEG1_LEN, 1)
  const capeSeg2Geo = buildCapeTier(1.94, 2.42, CAPE_SEG2_LEN, 2)

  // =========================================================================
  // 6. LEGS（多层折面护股 + 攻城膝盾 + 战舰首护胫 + OSIH 双跟腱减震 + 三趾攻城战靴）
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const thgId: JgrPartId = side === -1 ? 'Thigh_L' : 'Thigh_R'
    const kneId: JgrPartId = side === -1 ? 'Knee_L' : 'Knee_R'
    const shnId: JgrPartId = side === -1 ? 'Shin_L' : 'Shin_R'
    const fotId: JgrPartId = side === -1 ? 'Foot_L' : 'Foot_R'

    const hipP = side === -1 ? JGR_PIVOTS.hipL : JGR_PIVOTS.hipR
    const kneeP = side === -1 ? JGR_PIVOTS.kneeL : JGR_PIVOTS.kneeR
    const ankleP = side === -1 ? JGR_PIVOTS.ankleL : JGR_PIVOTS.ankleR
    const legRotZ = side * LEG_SPREAD_RAD

    {
      const b = new RigidPartBuilder()
      const tx = (hipP[0] + kneeP[0]) * 0.5
      const ty = (hipP[1] + kneeP[1]) * 0.5
      b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.39, 0.35, 1.98, 12, {
        pos: [tx, ty, 0],
        rot: [0, 0, legRotZ],
        aoMultiplier: 0.74,
      })
      b.add(MAT_SLOT.ARMOR_MAIN, thighHull, {
        pos: [tx, ty, 0.04],
        rot: [0, side * 0.08, legRotZ],
      })
      b.add(MAT_SLOT.ARMOR_SECONDARY, thighFrontCrest, {
        pos: [tx, ty + 0.04, 0.68],
        rot: [-0.04, side * 0.08, legRotZ],
      })
      b.add(MAT_SLOT.ARMOR_SECONDARY, thighOuterArmor, {
        pos: [tx + side * 0.65, ty + 0.04, 0.06],
        rot: [0, Math.PI / 2, legRotZ],
        scale: [1, 1, side],
      })
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.54, 0.11, 0.14], 0.016, {
        pos: [tx, ty + 0.56, 0.78],
        rot: [-0.04, side * 0.08, legRotZ],
      })
      // 大腿前甲鎏金龙鳞浮雕排（JGR-001 新设定：金纹覆甲，提升鎏金占比）
      for (let g = 0; g < 3; g++) {
        b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.4, 0.16, 0.1], 0.014, {
          pos: [tx, ty + 0.28 - g * 0.34, 0.8],
          rot: [-0.04, side * 0.08, legRotZ],
        })
      }
      b.addHydraulicActuator(
        [hipP[0] - side * 0.26, hipP[1] - 0.14, 0.48],
        [kneeP[0] - side * 0.24, kneeP[1] + 0.36, 0.52],
        0.088,
        MAT_SLOT.OILED_GUNMETAL,
      )
      staticParts[thgId] = b.build()
    }

    {
      const b = new RigidPartBuilder()
      const kx = kneeP[0]
      const ky = kneeP[1]
      b.addRotaryJointDrum([kx, ky, 0], 0.52, 1.3, 'x')
      b.addHydraulicActuator(
        [kx - 0.24, ky + 0.54, -0.5],
        [kx - 0.24, ky - 0.58, -0.58],
        0.086,
        MAT_SLOT.OILED_GUNMETAL,
      )
      b.addHydraulicActuator(
        [kx + 0.24, ky + 0.54, -0.5],
        [kx + 0.24, ky - 0.58, -0.58],
        0.086,
        MAT_SLOT.OILED_GUNMETAL,
      )
      b.add(MAT_SLOT.ARMOR_MAIN, kneeBastionMain, {
        pos: [kx, ky + 0.12, 0.68],
        rot: [-0.14, side * 0.08, 0],
      })
      b.add(MAT_SLOT.ARMOR_SECONDARY, kneeSubShield, {
        pos: [kx, ky - 0.32, 0.75],
        rot: [0.16, side * 0.08, 0],
      })
      b.addBevelBox(MAT_SLOT.JUJUBE_RED, [0.42, 0.17, 0.14], 0.022, {
        pos: [kx + side * 0.04, ky + 0.46, 0.88],
        rot: [-0.14, side * 0.08, 0],
      })
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.58, 0.1, 0.16], 0.016, {
        pos: [kx + side * 0.04, ky + 0.26, 0.93],
        rot: [-0.14, side * 0.08, 0],
      })
      staticParts[kneId] = b.build()
    }

    {
      const b = new RigidPartBuilder()
      const sx = (kneeP[0] + ankleP[0]) * 0.5
      const sy = (kneeP[1] + ankleP[1]) * 0.5
      b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.37, 0.33, 2.48, 12, {
        pos: [sx, sy, -0.04],
        rot: [0, 0, legRotZ],
        aoMultiplier: 0.74,
      })
      b.add(MAT_SLOT.ARMOR_MAIN, shinBellHull, {
        pos: [sx, sy, 0],
        rot: [0, side * 0.09, legRotZ],
      })
      b.add(MAT_SLOT.ARMOR_SECONDARY, shinGreaveFront, {
        pos: [sx, sy + 0.02, 0.66],
        rot: [0.05, side * 0.09, legRotZ],
      })
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.14, 1.56, 0.12], 0.018, {
        pos: [sx + side * 0.03, sy + 0.04, 0.8],
        rot: [0.05, side * 0.09, legRotZ],
      })
      b.add(MAT_SLOT.ARMOR_MAIN, shinLateralPod, {
        pos: [sx + side * 0.66, sy - 0.12, 0.04],
        rot: [0, 0, legRotZ + side * -0.08],
      })
      b.addRotaryJointDrum([sx + side * 0.76, sy - 0.3, -0.04], 0.27, 0.36, 'x')
      b.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [0.96, 0.88, 0.5], 0.044, {
        pos: [sx, sy + 0.44, -0.66],
        rot: [-0.18, 0, 0],
      })
      for (const ax of [-0.24, 0.24]) {
        b.addHydraulicActuator(
          [sx + ax, sy + 0.22, -0.7],
          [ankleP[0] + ax, ankleP[1] + 0.04, -0.62],
          0.09,
          MAT_SLOT.OILED_GUNMETAL,
        )
      }
      staticParts[shnId] = b.build()
    }

    {
      const b = new RigidPartBuilder()
      const fx = ankleP[0] + side * 0.03
      const stanceY = side * 0.14
      const cosY = Math.cos(stanceY)
      const sinY = Math.sin(stanceY)
      const fPos = (
        lx: number,
        y: number,
        lz: number,
      ): [number, number, number] => [
        fx + lx * cosY + lz * sinY,
        y,
        -lx * sinY + lz * cosY,
      ]

      b.addSphere(MAT_SLOT.COLD_STEEL, 0.28, 10, { pos: fPos(0, 0.74, 0) })
      b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.29, 0.33, 0.34, 12, {
        pos: fPos(0, 0.62, -0.02),
      })
      b.addRotaryJointDrum(fPos(0, 0.74, 0), 0.25, 1.08, 'x')
      b.add(MAT_SLOT.ARMOR_SECONDARY, ankleGuardPlate, {
        pos: fPos(0, 0.84, 0.52),
        rot: [-0.28, stanceY, 0],
      })
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.48, 0.08, 0.14], 0.014, {
        pos: fPos(0, 0.68, 0.56),
        rot: [-0.28, stanceY, 0],
      })
      for (const aSide of [-1, 1] as const) {
        b.add(MAT_SLOT.ARMOR_MAIN, ankleGuardPlate, {
          pos: fPos(aSide * 0.58, 0.78, 0.02),
          rot: [0, stanceY + Math.PI / 2, aSide * 0.14],
          scale: [0.94, 0.94, 1],
        })
      }
      b.add(MAT_SLOT.OILED_GUNMETAL, midfootHull, {
        pos: fPos(0, 0, 0),
        rot: [0, stanceY, 0],
      })
      b.add(MAT_SLOT.ARMOR_MAIN, toeCenterHull, {
        pos: fPos(0, 0, 0),
        rot: [0, stanceY, 0],
      })
      for (const tSide of [-1, 1] as const) {
        b.add(MAT_SLOT.ARMOR_SECONDARY, toeFlankPod, {
          pos: fPos(tSide * 0.52, 0, 0.78),
          rot: [0, stanceY - tSide * 0.08, 0],
        })
      }
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.22, 0.085, 0.5], 0.016, {
        pos: fPos(0, 0.36, 0.94),
        rot: [0.42, stanceY, 0],
      })
      b.add(MAT_SLOT.ARMOR_MAIN, heelHull, {
        pos: fPos(0, 0, 0),
        rot: [0, stanceY, 0],
      })
      b.addBox(MAT_SLOT.OILED_GUNMETAL, [1.28, 0.08, 1.16], {
        pos: fPos(0, 0.04, 0.68),
        rot: [0, stanceY, 0],
        aoMultiplier: 0.74,
      })
      b.addBox(MAT_SLOT.OILED_GUNMETAL, [1.12, 0.08, 0.66], {
        pos: fPos(0, 0.04, -0.58),
        rot: [0, stanceY, 0],
        aoMultiplier: 0.74,
      })
      staticParts[fotId] = b.build()
    }
  }

  tempDisposables.forEach((g) => g.dispose())

  const allBuilt: THREE.BufferGeometry[] = [
    ...Object.values(staticParts),
    beardUpperGeo,
    beardLowerGeo,
    beardInlayUpperGeo,
    beardInlayLowerGeo,
    plumeUpperGeo,
    plumeLowerGeo,
    turbineBlades,
    baguaOuterRing,
    taijiInnerDisc,
    coreOpticalGlassGeo,
    skirtFront,
    skirtLeft,
    skirtRight,
    skirtRear,
    capeSeg0Geo,
    capeSeg1Geo,
    capeSeg2Geo,
    handL,
    handR,
    guanDao,
    guanDaoBladeHaloGeo,
    guanDaoSlashTrail,
    shockwaveRingGeo,
  ]

  for (const g of allBuilt) {
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals()
    }
  }

  return {
    staticParts,
    beardUpperGeo,
    beardLowerGeo,
    beardLowerOffset,
    beardInlayUpperGeo,
    beardInlayLowerGeo,
    plumeUpperGeo,
    plumeLowerGeo,
    plumeLowerOffset,
    turbineBlades,
    baguaOuterRing,
    taijiInnerDisc,
    coreOpticalGlassGeo,
    skirtFront,
    skirtLeft,
    skirtRight,
    skirtRear,
    capeSeg0Geo,
    capeSeg1Geo,
    capeSeg2Geo,
    handL,
    handR,
    guanDao,
    guanDaoBladeHaloGeo,
    guanDaoSlashTrail,
    shockwaveRingGeo,
    dispose: () => {
      allBuilt.forEach((g) => g.dispose())
    },
  }
}

export { prepareHardSurfaceGeo }







