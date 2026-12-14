import * as THREE from 'three'
import type { JgrPartId } from '../data/jgr001Catalog'
import { chamferRect, hexagonalArmor, loftGeometry } from './cadGeometry'
import {
  BAGUA_CORE_Y,
  BAGUA_CORE_Z,
  addShoulderHeraldicPlaque,
  buildGuanYuWarHelm,
  buildMechanicalBaguaCore,
} from './emblemGeometries'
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
  // 标志性「五绺机械长髯」5 处前移下颌挂点（100% 悬于领甲与胸甲前方，绝不穿胸且不遮挡八卦核心！）
  beardMounts: [
    [-0.19, 9.13, 0.87],
    [-0.095, 9.12, 0.9],
    [0.0, 9.11, 0.92],
    [0.095, 9.12, 0.9],
    [0.19, 9.13, 0.87],
  ] as readonly (readonly [number, number, number])[],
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

export interface CompiledJgr001Assemblies {
  staticParts: Record<JgrPartId, THREE.BufferGeometry>
  /** 标志性「五绺机械长髯」2 节前弧垂落铰接骨节（100% 位于胸甲前方绝不穿模！） */
  beardUpperGeo: THREE.BufferGeometry
  beardLowerGeo: THREE.BufferGeometry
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

  // 巨型冷钢弯月刀身 + 炽橙等离子热能刃口 + 雕棱青龙吞口护手
  const guandaoColdBody = track(
    makeAnchoredBevelPlate(
      [
        [-0.22, 0.0],
        [-0.22, 1.18],
        [-0.38, 1.88],
        [-0.74, 2.24],
        [-0.36, 2.48],
        [-0.2, 3.26],
        [0.24, 3.8],
        [0.94, 3.02],
        [0.9, 1.7],
        [0.58, 0.58],
        [0.36, 0.0],
      ],
      0.15,
      0.03,
    ),
  )
  const guandaoPlasmaEdge = track(
    makeAnchoredBevelPlate(
      [
        [0.48, 0.46],
        [0.82, 1.66],
        [0.86, 2.98],
        [0.22, 3.74],
        [0.14, 4.0],
        [0.56, 3.88],
        [1.22, 3.12],
        [1.2, 1.72],
        [0.78, 0.44],
      ],
      0.052,
      0.01,
    ),
  )
  const dragonHeadGuard = track(
    makeBevelPlate(
      [
        [-0.5, -0.38],
        [0.68, -0.28],
        [0.86, 0.22],
        [0.42, 0.58],
        [-0.18, 0.56],
        [-0.5, 0.44],
      ],
      0.46,
      0.038,
    ),
  )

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

  // 五绺机械长髯：精致流线收束双节铰链骨节（100% 位于胸甲前方 Z ≈ +1.24..+1.32，绝不穿胸且完美让出胸口机械八卦核心！）
  let beardUpperGeo: THREE.BufferGeometry
  {
    const b = new RigidPartBuilder()
    b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.05, 0.05, 0.068, 8, {
      pos: [0, -0.02, 0.01],
    })
    b.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.084, 0.26, 0.068], 0.012, {
      pos: [0, -0.13, 0.095],
      rot: [-0.58, 0, 0],
    })
    b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.046, 0.046, 0.06, 8, {
      pos: [0, -0.24, 0.18],
      rot: [-0.54, 0, 0],
    })
    b.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.078, 0.26, 0.064], 0.011, {
      pos: [0, -0.36, 0.265],
      rot: [-0.46, 0, 0],
    })
    b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.044, 0.044, 0.06, 8, {
      pos: [0, -0.46, 0.34],
      rot: [-0.22, 0, 0],
    })
    beardUpperGeo = b.build()
  }

  let beardLowerGeo: THREE.BufferGeometry
  {
    const b = new RigidPartBuilder()
    b.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.07, 0.2, 0.056], 0.01, {
      pos: [0, -0.1, 0.022],
      rot: [-0.14, 0, 0],
    })
    b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.04, 0.036, 0.052, 8, {
      pos: [0, -0.21, 0.042],
    })
    // 锐利锥形机械髯梢（精准止于胸口机械八卦炉上方，100% 露出「乾」卦三阳爻！）
    b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.036, 0.009, 0.22, 6, {
      pos: [0, -0.33, 0.052],
      rot: [-0.08, 0, 0],
    })
    beardLowerGeo = b.build()
  }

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
      // 外侧重工金属立体浮雕铭牌——左肩「忠」、右肩「义」（锻造古青铜浮雕 × 重枣红盾芯，100% 端正不反字！）
      addShoulderHeraldicPlaque(b, side, [side * 3.42, 8.66, 0])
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
      const wpAnchor: [number, number, number] = [
        faCenter[0] + side * 0.6 * COS_A,
        faCenter[1] + 0.6 * SIN_A * 0.2,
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
  {
    const b = new RigidPartBuilder()
    b.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.165, 0.165, 8.0, 8, {
      pos: [0, 1.05, 0],
    })
    for (const gy of [-2.75, -1.45, -0.75, 0.75, 2.25, 3.65, 4.75]) {
      b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.208, 0.208, 0.2, 8, {
        pos: [0, gy, 0],
      })
    }
    // 前后双把位重枣红防滑缠柄环（直观对应真实春秋大刀前手导向 + 后手发力双握区！）
    for (const ry of [-2.35, -2.05, -1.75, -0.46, -0.15, 0.15, 0.46]) {
      b.addCylinder(MAT_SLOT.JUJUBE_RED, 0.19, 0.19, 0.13, 8, {
        pos: [0, ry, 0],
      })
    }
    // 尾端锻造古青铜破甲鐏（精准终止于 y = -3.60！）
    b.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.198, 0.036, 0.66, 8, {
      pos: [0, -3.27, 0],
    })
    // 龙头形古青铜吞口护手 + 双龙角 + 机械朱红战缨环
    b.add(MAT_SLOT.ANTIQUE_BRONZE, dragonHeadGuard, {
      pos: [0, 5.4, 0.08],
      rot: [0, Math.PI / 2, 0],
    })
    for (const side of [-1, 1] as const) {
      b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.09, 0.62, 0.15], 0.016, {
        pos: [side * 0.27, 5.48, -0.28],
        rot: [-0.56, 0, side * 0.24],
      })
      b.addBevelBox(MAT_SLOT.VISOR_EMISSIVE, [0.06, 0.11, 0.15], 0.01, {
        pos: [side * 0.26, 5.48, 0.13],
      })
    }
    b.addBevelBox(MAT_SLOT.JUJUBE_RED, [0.5, 0.26, 0.38], 0.022, {
      pos: [0, 5.1, 0.02],
    })
    // 机械战缨饰环（龙头下方三片紧凑垂落重枣红战缨甲，增加古兵器灵气！）
    for (const ang of [-0.45, 0, 0.45]) {
      b.addBevelBox(MAT_SLOT.JUJUBE_RED, [0.08, 0.56, 0.14], 0.014, {
        pos: [Math.sin(ang) * 0.26, 4.72, -0.28 - Math.cos(ang) * 0.08],
        rot: [0.24, 0, -ang * 0.3],
      })
    }
    // 宽大厚重冷钢弯月刀身 + 强化夹板 + 散热槽 + 回龙倒钩 + 炽橙热能刃口
    b.add(MAT_SLOT.COLD_STEEL, guandaoColdBody, {
      pos: [0, 5.7, 0],
      rot: [0, -Math.PI / 2, 0],
    })
    b.addBevelBox(MAT_SLOT.ARMOR_MAIN, [0.24, 2.42, 0.36], 0.024, {
      pos: [0, 6.98, 0.04],
    })
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.27, 2.22, 0.16], 0.018, {
      pos: [0, 6.98, -0.06],
    })
    for (let i = 0; i < 6; i++) {
      b.addBox(MAT_SLOT.DARK_CAVITY, [0.28, 0.24, 0.14], {
        pos: [0, 6.14 + i * 0.38, -0.19],
      })
    }
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.15, 0.4, 0.48], 0.02, {
      pos: [0, 7.86, -0.56],
      rot: [0.58, 0, 0],
    })
    b.add(MAT_SLOT.BLADE_EMISSIVE, guandaoPlasmaEdge, {
      pos: [0, 5.7, 0],
      rot: [0, -Math.PI / 2, 0],
    })
    guanDao = b.build()
  }

  // 贴合弯月刃口弧度的专属异形热能光晕壳
  const guanDaoBladeHaloGeo = makeAnchoredBevelPlate(
    [
      [0.46, 0.42],
      [0.82, 1.66],
      [0.88, 2.98],
      [0.2, 3.78],
      [0.1, 4.08],
      [0.62, 3.94],
      [1.34, 3.14],
      [1.32, 1.68],
      [0.84, 0.38],
    ],
    0.16,
    0.02,
  )
  guanDaoBladeHaloGeo.rotateY(-Math.PI / 2)
  guanDaoBladeHaloGeo.translate(0, 5.7, 0)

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

    // 外层战损玄青绿舰钢主甲（下摆段带威仪微燕尾斜切角！）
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
    b.add(MAT_SLOT.ARMOR_MAIN, outerPlate, { pos: [0, 0, -0.042] })
    outerPlate.dispose()

    // 外表面中央立体加强脊（增强流动立体剪影，消除平板感！）
    const midW = (topW + botW) * 0.5
    b.addBevelBox(
      MAT_SLOT.ARMOR_SECONDARY,
      [midW * 0.34, len * 0.84, 0.038],
      0.01,
      { pos: [0, -len * 0.5, -0.088] },
    )
    b.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.065, len * 0.78, 0.028], 0.006, {
      pos: [0, -len * 0.5, -0.108],
    })

    // 内层暴风赤红重枣暗红衬甲（转身挥刀时大面积翻涌惊艳视觉！）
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

  const capeSeg0Geo = buildCapeTier(0.68, 0.84, CAPE_SEG0_LEN, 0)
  const capeSeg1Geo = buildCapeTier(0.84, 1.0, CAPE_SEG1_LEN, 1)
  const capeSeg2Geo = buildCapeTier(1.0, 1.16, CAPE_SEG2_LEN, 2)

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
