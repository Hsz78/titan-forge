import * as THREE from 'three'
import { hexagonalArmor, loftGeometry } from './cadGeometry'
import { MAT_SLOT, RigidPartBuilder } from './meshBuilder'

export const HEAD_CENTER_Y = 9.48
export const HEAD_CENTER_Z = 0.28

/** 冲天凤翅双翎铰链挂点（金冠座后侧两翼，半嵌冠体） */
export const GUANYU_PLUME_MOUNTS: readonly (readonly [number, number, number])[] = [
  [0.295, HEAD_CENTER_Y + 0.585, HEAD_CENTER_Z - 0.17],
  [-0.295, HEAD_CENTER_Y + 0.585, HEAD_CENTER_Z - 0.17],
]

type P2 = [number, number]
type P3 = [number, number, number]

// ============================================================================
// 通用几何工具
// ============================================================================

/** 平面多边形拉伸（带倒角，沿 Z 居中） */
function makeBevelPolygon(
  pts: P2[],
  depth: number,
  bevel = 0.016,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1])
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 8,
  })
  geo.translate(0, 0, -depth / 2)
  return geo
}

/** 菱形截面点（眉心传感器 / 冠饰红宝石） */
function diamondPts(halfW: number, halfH: number): P2[] {
  return [
    [0, -halfH],
    [halfW, 0],
    [0, halfH],
    [-halfW, 0],
  ]
}

/**
 * 硬朗多面斜切装甲截面（头盔 / 金冠环）：平直前额 + 中央微脊 + 折角侧颊 + 斜切后脑。
 * w 为总宽，zBack / zFront 为后 / 前缘 z 坐标。
 */
function angSection(
  w: number,
  zBack: number,
  zFront: number,
  ridge = 0.014,
): P2[] {
  const hw = w / 2
  const z1 = zBack + (zFront - zBack) * 0.3
  const z2 = zBack + (zFront - zBack) * 0.62
  const z3 = zBack + (zFront - zBack) * 0.86
  return [
    [hw * 0.46, zBack],
    [hw * 0.86, z1],
    [hw, z2],
    [hw * 0.9, z3],
    [hw * 0.55, zFront],
    [hw * 0.2, zFront + ridge],
    [-hw * 0.2, zFront + ridge],
    [-hw * 0.55, zFront],
    [-hw * 0.9, z3],
    [-hw, z2],
    [-hw * 0.86, z1],
    [-hw * 0.46, zBack],
  ]
}

/** 立体重枣面甲截面：中央纵脊折线（V 型棱面）+ 两侧折面收边 */
function maskSection(
  hw: number,
  zRidge: number,
  zEdge: number,
  zBack: number,
): P2[] {
  const zMid = zRidge + (zEdge - zRidge) * 0.68
  return [
    [0, zRidge],
    [hw * 0.4, zMid],
    [hw * 0.94, zEdge],
    [hw * 0.8, zBack],
    [-hw * 0.8, zBack],
    [-hw * 0.94, zEdge],
    [-hw * 0.4, zMid],
  ]
}

// ============================================================================
// 曲面扫掠生成器（CatmullRomCurve3 弧长参数化，支持区间切片与外移，用于双翎 / 长髯）
// ============================================================================

interface SweepRangeOptions {
  halfWidth: number
  halfThick: number
  radial: 4 | 6
  widthAxis: 'x' | 'curve-plane'
  angleOffset?: number
  /** 全局弧长参数 u∈[0,1] 的宽度 / 厚度系数 */
  widthProfile: (u: number) => number
  thickProfile: (u: number) => number
  /** 生成时从所有顶点减去该向量（用于第二节局部坐标归零） */
  shift?: THREE.Vector3
}

function sweepCurveRange(
  curve: THREE.CatmullRomCurve3,
  u0: number,
  u1: number,
  segments: number,
  opts: SweepRangeOptions,
): THREE.BufferGeometry {
  const radial = opts.radial
  const angleOffset = opts.angleOffset ?? 0
  const xAxis = new THREE.Vector3(1, 0, 0)
  const wDir = new THREE.Vector3()
  const tDir = new THREE.Vector3()
  const tangent = new THREE.Vector3()
  const p = new THREE.Vector3()
  const positions: number[] = []
  const indices: number[] = []
  const shift = opts.shift

  for (let i = 0; i <= segments; i++) {
    const u = THREE.MathUtils.clamp(u0 + (u1 - u0) * (i / segments), 0, 1)
    curve.getPointAt(u, p)
    curve.getTangentAt(u, tangent)
    tangent.normalize()

    if (opts.widthAxis === 'x') {
      wDir.copy(xAxis).addScaledVector(tangent, -xAxis.dot(tangent))
      if (wDir.lengthSq() < 1e-6) wDir.set(0, 0, 1)
    } else {
      wDir.crossVectors(xAxis, tangent)
      if (wDir.lengthSq() < 1e-6) wDir.set(1, 0, 0)
    }
    wDir.normalize()
    tDir.crossVectors(tangent, wDir).normalize()

    const w = opts.halfWidth * opts.widthProfile(u)
    const th = opts.halfThick * opts.thickProfile(u)
    for (let r = 0; r < radial; r++) {
      const a = (r / radial) * Math.PI * 2 + angleOffset
      const cw = Math.cos(a) * w
      const st = Math.sin(a) * th
      let px = p.x + wDir.x * cw + tDir.x * st
      let py = p.y + wDir.y * cw + tDir.y * st
      let pz = p.z + wDir.z * cw + tDir.z * st
      if (shift) {
        px -= shift.x
        py -= shift.y
        pz -= shift.z
      }
      positions.push(px, py, pz)
    }
  }

  for (let i = 0; i < segments; i++) {
    const a = i * radial
    const b = (i + 1) * radial
    for (let r = 0; r < radial; r++) {
      const r2 = (r + 1) % radial
      indices.push(a + r, b + r, b + r2)
      indices.push(a + r, b + r2, a + r2)
    }
  }

  // 端盖（宽 / 厚在末端收敛至极小值，避免退化面）
  const pushCap = (ringStart: number, u: number, flip: boolean) => {
    curve.getPointAt(THREE.MathUtils.clamp(u, 0, 1), p)
    if (shift) p.sub(shift)
    const centerIdx = positions.length / 3
    positions.push(p.x, p.y, p.z)
    for (let r = 0; r < radial; r++) {
      const r2 = (r + 1) % radial
      if (flip) {
        indices.push(centerIdx, ringStart + r2, ringStart + r)
      } else {
        indices.push(centerIdx, ringStart + r, ringStart + r2)
      }
    }
  }
  pushCap(0, u0, true)
  pushCap(segments * radial, u1, false)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

function makeCurve(points: P3[]): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    points.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2])),
    false,
    'catmullrom',
    0.5,
  )
}

// ============================================================================
// 凤翅眉冠 / 头盔 / 面甲 轮廓
// ============================================================================

/** 前方 V 型凤翅眉冠（主翎片，自眉心向左右斜上 35°~40° 展翼，末端折角上挑） */
const BROW_WING_MAIN_PTS: P2[] = [
  [0.008, 0.02],
  [0.145, 0.095],
  [0.284, 0.168],
  [0.424, 0.261],
  [0.548, 0.354],
  [0.662, 0.468],
  [0.572, 0.326],
  [0.456, 0.219],
  [0.316, 0.112],
  [0.175, 0.035],
  [0.032, -0.03],
]
/** 眉冠下层短副翅（叠压错落） */
const BROW_WING_SUB_PTS: P2[] = [
  [0.051, -0.025],
  [0.178, 0.033],
  [0.31, 0.089],
  [0.442, 0.171],
  [0.56, 0.255],
  [0.458, 0.149],
  [0.33, 0.055],
  [0.202, -0.009],
  [0.069, -0.065],
]

/** 厚重眉骨护檐（下缘中央 V 型下压，制造深邃眼窝阴影） */
const BROW_PLATE_PTS: P2[] = [
  [-0.47, 0.3],
  [-0.3, 0.335],
  [0, 0.35],
  [0.3, 0.335],
  [0.47, 0.3],
  [0.485, 0.2],
  [0.43, 0.145],
  [0.3, 0.155],
  [0.15, 0.115],
  [0, 0.04],
  [-0.15, 0.115],
  [-0.3, 0.155],
  [-0.43, 0.145],
  [-0.485, 0.2],
]

/** 眉檐下缘暗金 V 型包边 */
const BROW_TRIM_PTS: P2[] = [
  [-0.47, 0.215],
  [-0.425, 0.178],
  [-0.3, 0.182],
  [-0.15, 0.138],
  [0, 0.068],
  [0.15, 0.138],
  [0.3, 0.182],
  [0.425, 0.178],
  [0.47, 0.215],
  [0.452, 0.152],
  [0.418, 0.148],
  [0.298, 0.158],
  [0.148, 0.108],
  [0, 0.032],
  [-0.148, 0.108],
  [-0.298, 0.158],
  [-0.418, 0.148],
  [-0.452, 0.152],
]

/** 眼眶深黑底板（单片贯通，退于眉檐后） */
const EYE_RECESS_PTS: P2[] = [
  [-0.4, 0.055],
  [-0.3, 0.1],
  [-0.12, 0.055],
  [0, -0.01],
  [0.12, 0.055],
  [0.3, 0.1],
  [0.4, 0.055],
  [0.385, -0.075],
  [0.2, -0.085],
  [0, -0.09],
  [-0.2, -0.085],
  [-0.385, -0.075],
]

/** 丹凤眼目镜金属外框（右眼，内眼角低、外眼角犀利上挑） */
const EYE_FRAME_PTS: P2[] = [
  [0.045, 0.03],
  [0.115, 0.06],
  [0.212, 0.09],
  [0.32, 0.126],
  [0.372, 0.152],
  [0.3, 0.09],
  [0.205, 0.052],
  [0.118, 0.022],
  [0.048, -0.01],
]

/** 丹凤眼发光目镜片（狭长锐利，嵌于外框内） */
const EYE_LENS_PTS: P2[] = [
  [0.064, 0.038],
  [0.13, 0.062],
  [0.22, 0.089],
  [0.3, 0.112],
  [0.342, 0.136],
  [0.292, 0.094],
  [0.212, 0.065],
  [0.128, 0.041],
  [0.066, 0.02],
]

/** 鼻梁护甲（衔接眉檐与面甲，分隔双目） */
const NOSE_BRIDGE_PTS: P2[] = [
  [-0.036, 0.07],
  [0.036, 0.07],
  [0.052, -0.02],
  [0.026, -0.072],
  [-0.026, -0.072],
  [-0.052, -0.02],
]

/** 护颊主甲（斜切多层包覆面甲侧翼） */
const CHEEK_PTS: P2[] = [
  [-0.15, 0.1],
  [0.09, 0.06],
  [0.17, -0.02],
  [0.155, -0.19],
  [0.03, -0.255],
  [-0.1, -0.21],
  [-0.175, -0.05],
]

/** 下颌护甲（向内收紧包覆重枣面甲下缘） */
const JAW_PTS: P2[] = [
  [-0.1, 0.07],
  [0.08, 0.045],
  [0.135, -0.05],
  [0.085, -0.16],
  [-0.02, -0.19],
  [-0.105, -0.12],
  [-0.15, -0.02],
]

/** 后颈重甲护壁（上层主甲） */
const NAPE_UPPER_PTS: P2[] = [
  [-0.36, 0.24],
  [0.36, 0.24],
  [0.44, 0.08],
  [0.41, -0.12],
  [0.27, -0.24],
  [-0.27, -0.24],
  [-0.41, -0.12],
  [-0.44, 0.08],
]

/** 后颈重甲护壁（下层副甲） */
const NAPE_LOWER_PTS: P2[] = [
  [-0.28, 0.12],
  [0.28, 0.12],
  [0.33, -0.02],
  [0.25, -0.17],
  [0, -0.22],
  [-0.25, -0.17],
  [-0.33, -0.02],
]

/** 束髯托梯形轮廓（暗古铜金） */
const BEARD_TRAY_PTS: P2[] = [
  [-0.285, 0.075],
  [0.285, 0.075],
  [0.245, -0.065],
  [-0.245, -0.065],
]

/** 颞侧斜切护板（自眉侧向后上方叠压至耳舱，破除头盔圆球感） */
const TEMPLE_FIN_PTS: P2[] = [
  [-0.16, 0.02],
  [0.05, 0.09],
  [0.16, 0.05],
  [0.14, -0.05],
  [0.0, -0.11],
  [-0.14, -0.08],
]

/** 冠顶抓宝石的短爪（非避雷针，仅环抱晶核） */
const CROWN_CLAW_PTS: P2[] = [
  [-0.022, 0],
  [0.022, 0],
  [0.014, 0.12],
  [0, 0.165],
  [-0.014, 0.12],
]

// ============================================================================
// 冲天凤翅双翎：主刀翎 + 中层副羽 + 暗钢短覆羽（向后上方 45°~60° 反曲后掠）
// ============================================================================

const PLUME_MAIN_POINTS: P3[] = [
  [0.015, 0.0, 0.02],
  [0.017, 0.15, -0.045],
  [0.024, 0.31, -0.155],
  [0.034, 0.47, -0.335],
  [0.048, 0.6, -0.565],
  [0.066, 0.68, -0.82],
  [0.088, 0.72, -1.07],
  [0.112, 0.735, -1.3],
]
const PLUME_MID_POINTS: P3[] = [
  [0.04, 0.012, 0.0],
  [0.046, 0.135, -0.03],
  [0.058, 0.26, -0.115],
  [0.075, 0.37, -0.26],
  [0.098, 0.45, -0.455],
  [0.126, 0.495, -0.675],
  [0.155, 0.51, -0.9],
]
const PLUME_COVERT_POINTS: P3[] = [
  [0.06, 0.0, 0.01],
  [0.066, 0.085, -0.02],
  [0.082, 0.17, -0.085],
  [0.106, 0.245, -0.2],
  [0.138, 0.295, -0.36],
  [0.175, 0.315, -0.54],
]

/**
 * 翎羽刀锋截面轮廓：根部饱满、中段略鼓、尾端收尖变薄（末端留极小截面防退化）。
 */
function featherWidthProfile(power: number): (u: number) => number {
  return (u) => {
    const grow = 0.58 + 0.42 * Math.sin(Math.min(1, u / 0.24) * Math.PI * 0.5)
    return grow * Math.max(0.024, Math.pow(Math.max(0, 1 - u), power))
  }
}

function featherThickProfile(u: number): number {
  const sz = Math.max(0.03, 1 - u)
  return (0.78 + 0.22 * (1 - u)) * Math.pow(sz, 0.42)
}

// ============================================================================
// 重工业机械长髯：单束三维曲面（7 束由 headGroup 按挂点 / 比例实例排布成倒三角美髯）
// ============================================================================

const BEARD_STRAND_POINTS: P3[] = [
  [0, 0.08, -0.045],
  [0, 0.035, -0.02],
  [0, -0.02, 0.035],
  [0, -0.095, 0.105],
  [0, -0.175, 0.175],
  [0, -0.255, 0.235],
  [0, -0.33, 0.275],
  [0, -0.4, 0.302],
  [0, -0.465, 0.322],
  [0, -0.52, 0.342],
  [0, -0.56, 0.368],
  [0, -0.585, 0.402],
]
const BEARD_BANDS = 13

/** 横向微叠装甲片（锯齿状叠压节纹，上沿厚、下沿薄） */
function beardRipple(u: number): number {
  if (u <= 0.015 || u >= 0.985) return 1
  const f = (u * BEARD_BANDS) % 1
  return 1 + 0.08 * (0.62 - f)
}

function beardWidthProfile(u: number): number {
  const bulge = 0.9 + 0.16 * Math.sin(Math.PI * Math.min(1, u / 0.9))
  const taper = Math.pow(Math.max(0, 1 - u), 0.4)
  return bulge * Math.max(0.018, taper) * beardRipple(u)
}

function beardThickProfile(u: number): number {
  const taper = Math.pow(Math.max(0, 1 - u), 0.3)
  return (0.82 + 0.18 * (1 - u)) * Math.max(0.02, taper) * (1 + 0.55 * (beardRipple(u) - 1))
}

const BEARD_HALF_WIDTH = 0.066
const BEARD_HALF_THICK = 0.04
/** 上下节分界点（全局弧长参数），上节 0~0.535，下节 0.465~1.0，交叠 0.07 防运动开缝 */
const BEARD_SPLIT = 0.5

export interface GuanYuHeadBundle {
  headArmor: THREE.BufferGeometry
  headVisor: THREE.BufferGeometry
  headSensors: THREE.BufferGeometry
  plumeUpperGeo: THREE.BufferGeometry
  plumeLowerGeo: THREE.BufferGeometry
  plumeLowerOffset: readonly [number, number, number]
}

export interface GuanYuBeardBundle {
  upperGeo: THREE.BufferGeometry
  lowerGeo: THREE.BufferGeometry
  lowerOffset: readonly [number, number, number]
  ringGeo: THREE.BufferGeometry
}

// ============================================================================
// 头部总装：头盔 + 面甲 + 金冠 + 凤翅双翎 + 颈部机械
// ============================================================================

export function buildGuanYuWarHelm(): GuanYuHeadBundle {
  const HY = HEAD_CENTER_Y
  const HZ = HEAD_CENTER_Z
  const armorB = new RigidPartBuilder()

  // -------------------------------------------------------------------------
  // A. 多面斜切重工头盔主体（玄青绿主甲）
  // -------------------------------------------------------------------------
  const helmDome = loftGeometry([
    { y: -0.3, pts: angSection(0.62, -0.34, 0.27) },
    { y: -0.14, pts: angSection(0.8, -0.46, 0.36) },
    { y: 0.0, pts: angSection(0.9, -0.51, 0.43) },
    { y: 0.16, pts: angSection(0.93, -0.53, 0.45) },
    { y: 0.32, pts: angSection(0.86, -0.5, 0.4) },
    { y: 0.45, pts: angSection(0.7, -0.43, 0.3) },
    { y: 0.53, pts: angSection(0.52, -0.33, 0.17) },
    { y: 0.575, pts: angSection(0.34, -0.22, 0.05) },
  ])
  armorB.add(MAT_SLOT.ARMOR_MAIN, helmDome, {
    pos: [0, HY, HZ],
    aoMultiplier: 0.94,
    creaseAngle: Math.PI / 9,
  })
  helmDome.dispose()

  // 头盔后部纵向加强脊（从冠座后方下探至后颈护壁）
  const helmRidge = makeBevelPolygon(
    [
      [-0.07, 0.3],
      [0.07, 0.3],
      [0.1, 0.05],
      [0.075, -0.24],
      [0, -0.31],
      [-0.075, -0.24],
      [-0.1, 0.05],
    ],
    0.08,
    0.014,
  )
  armorB.add(MAT_SLOT.ARMOR_MAIN, helmRidge, {
    pos: [0, HY + 0.12, HZ - 0.49],
    rot: [0.16, 0, 0],
    aoMultiplier: 0.9,
  })
  helmRidge.dispose()

  // -------------------------------------------------------------------------
  // B. 厚重眉骨护檐 + 暗金 V 型包边 + 鼻梁护甲
  // -------------------------------------------------------------------------
  const browPlate = makeBevelPolygon(BROW_PLATE_PTS, 0.1, 0.016)
  armorB.add(MAT_SLOT.ARMOR_MAIN, browPlate, {
    pos: [0, HY + 0.015, HZ + 0.45],
    rot: [-0.1, 0, 0],
    aoMultiplier: 0.86,
  })
  browPlate.dispose()

  const browTrim = makeBevelPolygon(BROW_TRIM_PTS, 0.036, 0.006)
  armorB.add(MAT_SLOT.ANTIQUE_BRONZE, browTrim, {
    pos: [0, HY + 0.015, HZ + 0.512],
    rot: [-0.1, 0, 0],
  })
  browTrim.dispose()

  const noseBridge = makeBevelPolygon(NOSE_BRIDGE_PTS, 0.09, 0.01)
  armorB.add(MAT_SLOT.OILED_GUNMETAL, noseBridge, {
    pos: [0, HY + 0.008, HZ + 0.462],
    rot: [-0.06, 0, 0],
    aoMultiplier: 0.8,
  })
  noseBridge.dispose()

  // 颞侧斜切护板（左右镜像，叠压于盔体侧面）
  const templeFin = makeBevelPolygon(TEMPLE_FIN_PTS, 0.06, 0.014)
  for (const side of [-1, 1] as const) {
    armorB.add(MAT_SLOT.ARMOR_SECONDARY, templeFin, {
      pos: [side * 0.43, HY + 0.19, HZ + 0.1],
      rot: [0.02, side * 1.02, -side * 0.06],
      scale: [side, 1, 1],
      aoMultiplier: 0.84,
    })
  }
  templeFin.dispose()

  // -------------------------------------------------------------------------
  // C. 立体切削重枣面甲（中央 V 型纵脊，向下收窄）
  // -------------------------------------------------------------------------
  const faceMask = loftGeometry([
    { y: -0.035, pts: maskSection(0.3, 0.515, 0.43, 0.3) },
    { y: -0.1, pts: maskSection(0.295, 0.548, 0.44, 0.3) },
    { y: -0.19, pts: maskSection(0.265, 0.548, 0.43, 0.28) },
    { y: -0.28, pts: maskSection(0.215, 0.52, 0.405, 0.26) },
    { y: -0.36, pts: maskSection(0.155, 0.472, 0.372, 0.22) },
    { y: -0.42, pts: maskSection(0.09, 0.42, 0.34, 0.2) },
  ])
  armorB.add(MAT_SLOT.JUJUBE_RED, faceMask, {
    pos: [0, HY, HZ],
    aoMultiplier: 0.88,
    creaseAngle: Math.PI / 8,
  })
  faceMask.dispose()

  // 面甲侧翼工业散热缝隙（每侧两道，顺折面贴合半埋）
  for (const side of [-1, 1] as const) {
    armorB.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.095, 0.014, 0.028], 0.004, {
      pos: [side * 0.102, HY - 0.16, HZ + 0.474],
      rot: [0, side * 0.62, 0],
      aoMultiplier: 0.45,
    })
    armorB.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.082, 0.013, 0.028], 0.004, {
      pos: [side * 0.086, HY - 0.215, HZ + 0.463],
      rot: [0, side * 0.62, 0],
      aoMultiplier: 0.45,
    })
  }
  // 面甲人中位置暗金小护片（打破大面积红色）
  const philtrum = makeBevelPolygon(diamondPts(0.024, 0.05), 0.03, 0.006)
  armorB.add(MAT_SLOT.ANTIQUE_BRONZE, philtrum, {
    pos: [0, HY - 0.082, HZ + 0.545],
  })
  philtrum.dispose()

  // -------------------------------------------------------------------------
  // D. 护颊 / 下颌包覆甲（墨绿装甲向内收紧，杜绝“大红嘴”外露）
  // -------------------------------------------------------------------------
  for (const side of [-1, 1] as const) {
    const cheek = makeBevelPolygon(CHEEK_PTS, 0.125, 0.02)
    armorB.add(MAT_SLOT.ARMOR_MAIN, cheek, {
      pos: [side * 0.355, HY - 0.055, HZ + 0.315],
      rot: [0.04, side * 0.62, side * 0.06],
      scale: [side, 1, 1],
      aoMultiplier: 0.88,
    })
    cheek.dispose()

    const jaw = makeBevelPolygon(JAW_PTS, 0.13, 0.022)
    armorB.add(MAT_SLOT.ARMOR_SECONDARY, jaw, {
      pos: [side * 0.3, HY - 0.29, HZ + 0.36],
      rot: [0.1, side * 0.56, -side * 0.16],
      scale: [side, 1, 1],
      aoMultiplier: 0.84,
    })
    jaw.dispose()

    // 护颊下沿暗金细压条
    armorB.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.2, 0.024, 0.04], 0.006, {
      pos: [side * 0.405, HY - 0.245, HZ + 0.29],
      rot: [0.08, side * 0.6, -side * 0.14],
    })
  }

  // -------------------------------------------------------------------------
  // E. 护耳机械舱（紧凑多面体 + 旋转轴鼓 + 后置液压）
  // -------------------------------------------------------------------------
  const earPod = loftGeometry([
    { y: -0.17, pts: hexagonalArmor(0.1, 0.18, 0.6, 0.72) },
    { y: -0.06, pts: hexagonalArmor(0.16, 0.3, 0.62, 0.72) },
    { y: 0.06, pts: hexagonalArmor(0.15, 0.28, 0.62, 0.72) },
    { y: 0.16, pts: hexagonalArmor(0.08, 0.16, 0.62, 0.7) },
  ])
  for (const side of [-1, 1] as const) {
    armorB.add(MAT_SLOT.ARMOR_SECONDARY, earPod, {
      pos: [side * 0.49, HY - 0.03, HZ - 0.05],
      rot: [0, side * 0.05, side * 0.05],
      aoMultiplier: 0.84,
      creaseAngle: Math.PI / 9,
    })
    armorB.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.085, 0.085, 0.04, 12, {
      pos: [side * 0.572, HY - 0.03, HZ - 0.05],
      rot: [0, 0, Math.PI / 2],
      aoMultiplier: 0.78,
    })
    armorB.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.04, 0.046, 0.032, 10, {
      pos: [side * 0.596, HY - 0.03, HZ - 0.05],
      rot: [0, 0, Math.PI / 2],
    })
    armorB.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.03, 0.1, 0.055], 0.006, {
      pos: [side * 0.556, HY - 0.145, HZ - 0.05],
      rot: [0, 0, side * 0.05],
      aoMultiplier: 0.42,
    })
    // 耳后竖向液压缸
    armorB.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.042, 0.042, 0.26, 10, {
      pos: [side * 0.455, HY + 0.08, HZ - 0.25],
      rot: [0.16, 0, side * 0.06],
      aoMultiplier: 0.76,
    })
    armorB.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.055, 0.055, 0.036, 10, {
      pos: [side * 0.444, HY + 0.175, HZ - 0.268],
      rot: [0.16, 0, side * 0.06],
    })
  }
  earPod.dispose()

  // -------------------------------------------------------------------------
  // F. 后颈重甲护壁（双层叠压，封闭后脑下缘）
  // -------------------------------------------------------------------------
  const napeUpper = makeBevelPolygon(NAPE_UPPER_PTS, 0.11, 0.018)
  armorB.add(MAT_SLOT.ARMOR_MAIN, napeUpper, {
    pos: [0, HY - 0.17, HZ - 0.49],
    rot: [0.16, 0, 0],
    aoMultiplier: 0.86,
  })
  napeUpper.dispose()

  const napeLower = makeBevelPolygon(NAPE_LOWER_PTS, 0.1, 0.016)
  armorB.add(MAT_SLOT.ARMOR_SECONDARY, napeLower, {
    pos: [0, HY - 0.32, HZ - 0.51],
    rot: [0.26, 0, 0],
    aoMultiplier: 0.8,
  })
  napeLower.dispose()

  // -------------------------------------------------------------------------
  // G. 暗古铜金机械束髯托（梯形托座 + 横向压条 + 铆钉；髯根全部深埋其内）
  // -------------------------------------------------------------------------
  const beardTray = makeBevelPolygon(BEARD_TRAY_PTS, 0.17, 0.016)
  armorB.add(MAT_SLOT.ANTIQUE_BRONZE, beardTray, {
    pos: [0, HY - 0.37, HZ + 0.53],
    rot: [0.2, 0, 0],
    aoMultiplier: 0.74,
  })
  beardTray.dispose()

  // 下颌托后部锁扣座（与下颌护甲咬合，避免托座悬空）
  armorB.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.36, 0.12, 0.14], 0.02, {
    pos: [0, HY - 0.355, HZ + 0.395],
    rot: [0.2, 0, 0],
    aoMultiplier: 0.72,
  })

  for (const dy of [0.03, -0.03] as const) {
    // 横向压条
    armorB.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.44, 0.022, 0.034], 0.006, {
      pos: [0, HY - 0.37 + dy, HZ + 0.637 + dy * 0.2],
      rot: [0.2, 0, 0],
      aoMultiplier: 0.72,
    })
    // 压条铆钉
    for (const rx of [-0.18, -0.09, 0, 0.09, 0.18] as const) {
      armorB.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.012, 0.012, 0.02, 8, {
        pos: [rx, HY - 0.37 + dy, HZ + 0.656 + dy * 0.2],
        rot: [Math.PI / 2 + 0.2, 0, 0],
      })
    }
  }

  const headArmor = armorB.build()

  // =========================================================================
  // 眼窝 / 丹凤眼 / 眉心传感器（Head_Visor：发光件独立，便于开机点亮）
  // =========================================================================
  const visorB = new RigidPartBuilder()

  const eyeRecess = makeBevelPolygon(EYE_RECESS_PTS, 0.07, 0.01)
  visorB.add(MAT_SLOT.DARK_CAVITY, eyeRecess, {
    pos: [0, HY + 0.045, HZ + 0.435],
    rot: [-0.04, 0, 0],
    aoMultiplier: 0.28,
  })
  eyeRecess.dispose()

  const eyeFrameGeo = makeBevelPolygon(EYE_FRAME_PTS, 0.04, 0.007)
  const eyeLensGeo = makeBevelPolygon(EYE_LENS_PTS, 0.02, 0.004)
  for (const side of [-1, 1] as const) {
    visorB.add(MAT_SLOT.OILED_GUNMETAL, eyeFrameGeo, {
      pos: [0, HY - 0.008, HZ + 0.49],
      rot: [-0.02, side * 0.2, side * 0.02],
      scale: [side, 1, 1],
      aoMultiplier: 0.55,
    })
    visorB.add(MAT_SLOT.VISOR_EMISSIVE, eyeLensGeo, {
      pos: [0, HY - 0.008, HZ + 0.507],
      rot: [-0.02, side * 0.2, side * 0.02],
      scale: [side, 1, 1],
    })
  }
  eyeFrameGeo.dispose()
  eyeLensGeo.dispose()

  // 眉心：斜切古铜金装甲框锁紧暗红传感器 + 竖向细缝光源
  const gemBezel = makeBevelPolygon(diamondPts(0.088, 0.155), 0.052, 0.008)
  visorB.add(MAT_SLOT.ANTIQUE_BRONZE, gemBezel, {
    pos: [0, HY + 0.205, HZ + 0.505],
    rot: [-0.08, 0, 0],
  })
  gemBezel.dispose()

  const gemPlate = makeBevelPolygon(diamondPts(0.06, 0.115), 0.03, 0.005)
  visorB.add(MAT_SLOT.JUJUBE_RED, gemPlate, {
    pos: [0, HY + 0.205, HZ + 0.525],
    rot: [-0.08, 0, 0],
    aoMultiplier: 0.8,
  })
  gemPlate.dispose()

  const gemSlit = makeBevelPolygon(diamondPts(0.017, 0.082), 0.016, 0.003)
  visorB.add(MAT_SLOT.VISOR_EMISSIVE, gemSlit, {
    pos: [0, HY + 0.205, HZ + 0.545],
    rot: [-0.08, 0, 0],
  })
  gemSlit.dispose()

  const headVisor = visorB.build()

  // =========================================================================
  // 头盔金冠 / 凤翅眉冠 / 翎羽铰链 / 颈部机械（Head_Sensors）
  // =========================================================================
  const senB = new RigidPartBuilder()
  const CZ = HZ - 0.03

  // 前方 V 型凤翅眉冠（主翅 + 副翅，左右镜像，薄刃折角上挑）
  const wingMainGeo = makeBevelPolygon(BROW_WING_MAIN_PTS, 0.036, 0.006)
  const wingSubGeo = makeBevelPolygon(BROW_WING_SUB_PTS, 0.03, 0.005)
  for (const side of [-1, 1] as const) {
    senB.add(MAT_SLOT.ANTIQUE_BRONZE, wingMainGeo, {
      pos: [0, HY + 0.29, HZ + 0.505],
      rot: [-0.06, side * 0.3, side * 0.04],
      scale: [side, 1, 1],
    })
    senB.add(MAT_SLOT.ANTIQUE_BRONZE, wingSubGeo, {
      pos: [0, HY + 0.238, HZ + 0.488],
      rot: [-0.04, side * 0.32, side * 0.04],
      scale: [side, 1, 1],
    })
  }
  wingMainGeo.dispose()
  wingSubGeo.dispose()

  // ---- 多层阶梯束发金冠 ----------------------------------------------------
  // 冠座（深枪灰，半埋入盔顶 20%）
  const crownSeat = loftGeometry([
    { y: 0.42, pts: angSection(0.6, -0.33, 0.25) },
    { y: 0.52, pts: angSection(0.64, -0.35, 0.27) },
    { y: 0.585, pts: angSection(0.54, -0.3, 0.22) },
  ])
  senB.add(MAT_SLOT.OILED_GUNMETAL, crownSeat, {
    pos: [0, HY, CZ],
    aoMultiplier: 0.82,
    creaseAngle: Math.PI / 9,
  })
  crownSeat.dispose()

  // 下层外扩冠体（上宽下窄，带倒角折面）
  const crownBody = loftGeometry([
    { y: 0.555, pts: angSection(0.54, -0.29, 0.235) },
    { y: 0.61, pts: angSection(0.62, -0.34, 0.28) },
    { y: 0.665, pts: angSection(0.66, -0.365, 0.3) },
    { y: 0.705, pts: angSection(0.58, -0.325, 0.26) },
  ])
  senB.add(MAT_SLOT.ANTIQUE_BRONZE, crownBody, {
    pos: [0, HY, CZ],
    aoMultiplier: 0.88,
    creaseAngle: Math.PI / 9,
  })
  crownBody.dispose()

  // 冠身镂空机械槽（8 向环列散热槽）
  for (const a of [-0.44, 0, 0.44, 1.35, -1.35, Math.PI - 0.4, Math.PI, Math.PI + 0.4]) {
    senB.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.06, 0.068, 0.036], 0.006, {
      pos: [Math.sin(a) * 0.305, HY + 0.635, CZ + Math.cos(a) * 0.275],
      rot: [0, a, 0],
      aoMultiplier: 0.36,
    })
  }

  // 冠身正面暗红徽钉（小型点缀，无发光）
  const crownEmblem = makeBevelPolygon(
    [
      [-0.08, 0.055],
      [0.08, 0.055],
      [0.06, -0.05],
      [-0.06, -0.05],
    ],
    0.03,
    0.006,
  )
  senB.add(MAT_SLOT.ANTIQUE_BRONZE, crownEmblem, {
    pos: [0, HY + 0.635, HZ + 0.268],
    rot: [-0.15, 0, 0],
  })
  crownEmblem.dispose()
  const crownStud = makeBevelPolygon(diamondPts(0.032, 0.05), 0.02, 0.004)
  senB.add(MAT_SLOT.JUJUBE_RED, crownStud, {
    pos: [0, HY + 0.635, HZ + 0.283],
    rot: [-0.15, 0, 0],
  })
  crownStud.dispose()

  // 中层内收束腰（暗钢）
  const crownWaist = loftGeometry([
    { y: 0.685, pts: angSection(0.49, -0.26, 0.205) },
    { y: 0.725, pts: angSection(0.44, -0.235, 0.18) },
    { y: 0.755, pts: angSection(0.47, -0.25, 0.195) },
  ])
  senB.add(MAT_SLOT.ARMOR_SECONDARY, crownWaist, {
    pos: [0, HY, CZ],
    aoMultiplier: 0.86,
    creaseAngle: Math.PI / 9,
  })
  crownWaist.dispose()

  // 上层外翻冠檐（古铜金）
  const crownLip = loftGeometry([
    { y: 0.745, pts: angSection(0.44, -0.235, 0.18) },
    { y: 0.785, pts: angSection(0.51, -0.28, 0.225) },
    { y: 0.815, pts: angSection(0.44, -0.235, 0.18) },
  ])
  senB.add(MAT_SLOT.ANTIQUE_BRONZE, crownLip, {
    pos: [0, HY, CZ],
    aoMultiplier: 0.9,
    creaseAngle: Math.PI / 9,
  })
  crownLip.dispose()

  // 冠口暗钢承台
  const crownTopPlate = loftGeometry([
    { y: 0.805, pts: hexagonalArmor(0.38, 0.32, 0.62, 0.7, 0, -0.03) },
    { y: 0.835, pts: hexagonalArmor(0.32, 0.26, 0.62, 0.7, 0, -0.03) },
  ])
  senB.add(MAT_SLOT.ARMOR_SECONDARY, crownTopPlate, {
    pos: [0, HY, HZ],
    aoMultiplier: 0.84,
    creaseAngle: Math.PI / 9,
  })
  crownTopPlate.dispose()

  // 冠顶深墨绿多面体晶核（束发冠主石）
  const crownGem = loftGeometry([
    { y: 0.8, pts: hexagonalArmor(0.15, 0.15, 0.6, 0.7, 0, -0.03) },
    { y: 0.855, pts: hexagonalArmor(0.3, 0.27, 0.62, 0.72, 0, -0.03) },
    { y: 0.91, pts: hexagonalArmor(0.25, 0.22, 0.62, 0.72, 0, -0.03) },
    { y: 0.975, pts: hexagonalArmor(0.06, 0.06, 0.6, 0.7, 0, -0.03) },
  ])
  senB.add(MAT_SLOT.ARMOR_MAIN, crownGem, {
    pos: [0, HY, HZ],
    aoMultiplier: 0.96,
    creaseAngle: Math.PI / 9,
  })
  crownGem.dispose()

  // 四枚短爪环抱晶核
  const clawGeo = makeBevelPolygon(CROWN_CLAW_PTS, 0.03, 0.006)
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2
    senB.add(MAT_SLOT.ANTIQUE_BRONZE, clawGeo, {
      pos: [Math.sin(a) * 0.145, HY + 0.82, CZ + Math.cos(a) * 0.132],
      rot: [0.18, a, 0],
      scale: [0.85, 0.82, 1],
    })
  }
  clawGeo.dispose()

  // ---- 双翎铰链承座（冠体后侧两翼）-----------------------------------------
  for (const side of [-1, 1] as const) {
    senB.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [0.2, 0.06, 0.24], 0.014, {
      pos: [side * 0.295, HY + 0.52, HZ - 0.17],
      rot: [0.1, 0, side * 0.08],
      aoMultiplier: 0.82,
    })
    senB.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.17, 0.045, 0.21], 0.01, {
      pos: [side * 0.295, HY + 0.56, HZ - 0.17],
      rot: [0.1, 0, side * 0.08],
    })
  }

  // ---- 颈部机械（紧凑颈柱 + 肋环 + 侧液压 + 后缆，杜绝颈周漂浮金块与彩带）-----
  senB.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.175, 0.205, 0.5, 14, {
    pos: [0, 8.84, HZ - 0.05],
    aoMultiplier: 0.72,
  })
  senB.addCylinder(MAT_SLOT.ARMOR_SECONDARY, 0.215, 0.215, 0.05, 14, {
    pos: [0, 8.72, HZ - 0.05],
    aoMultiplier: 0.8,
  })
  senB.addCylinder(MAT_SLOT.ARMOR_SECONDARY, 0.198, 0.198, 0.036, 14, {
    pos: [0, 8.83, HZ - 0.05],
    aoMultiplier: 0.82,
  })
  senB.addCylinder(MAT_SLOT.ARMOR_SECONDARY, 0.186, 0.186, 0.032, 14, {
    pos: [0, 8.93, HZ - 0.05],
    aoMultiplier: 0.84,
  })
  senB.addTorus(MAT_SLOT.OILED_GUNMETAL, 0.19, 0.016, 6, 16, {
    pos: [0, 8.775, HZ - 0.05],
    rot: [Math.PI / 2, 0, 0],
  })
  senB.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.225, 0.24, 0.07, 12, {
    pos: [0, 9.1, HZ - 0.04],
    aoMultiplier: 0.86,
  })
  for (const side of [-1, 1] as const) {
    senB.addHydraulicActuator(
      [side * 0.38, 8.62, HZ - 0.16],
      [side * 0.27, 9.02, HZ - 0.12],
      0.036,
      MAT_SLOT.OILED_GUNMETAL,
    )
    senB.addHydraulicHose(
      [
        [side * 0.14, 8.66, HZ - 0.26],
        [side * 0.165, 8.86, HZ - 0.42],
        [side * 0.12, 9.02, HZ - 0.42],
      ],
      0.026,
      MAT_SLOT.OILED_GUNMETAL,
    )
  }

  const headSensors = senB.build()

  // =========================================================================
  // 冲天凤翅双翎：机械万向铰链 + 三片叠层刀翎（上段 / 下段共用主翎分界点）
  // =========================================================================
  const mainCurve = makeCurve(PLUME_MAIN_POINTS)
  const midCurve = makeCurve(PLUME_MID_POINTS)
  const covertCurve = makeCurve(PLUME_COVERT_POINTS)
  const seamU = 0.5
  const mainSeam = mainCurve.getPointAt(seamU)
  const plumeLowerOffset: readonly [number, number, number] = [
    mainSeam.x,
    mainSeam.y,
    mainSeam.z,
  ]

  const UPPER_END = 0.535
  const LOWER_START = 0.465

  const plumeUpperB = new RigidPartBuilder()
  // 万向铰链座（半嵌冠体）+ 旋转轴鼓
  plumeUpperB.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.15, 0.2, 0.2], 0.022, {
    pos: [0, 0, -0.01],
    rot: [0.14, 0, 0],
    aoMultiplier: 0.78,
  })
  plumeUpperB.addRotaryJointDrum([0.03, 0.075, 0.04], 0.06, 0.17, 'x')
  plumeUpperB.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.1, 0.035, 0.14], 0.008, {
    pos: [0, 0.102, -0.03],
    rot: [0.24, 0, 0],
  })

  const addPlumeBlade = (
    builder: RigidPartBuilder,
    curve: THREE.CatmullRomCurve3,
    slot: (typeof MAT_SLOT)[keyof typeof MAT_SLOT],
    halfWidth: number,
    halfThick: number,
    power: number,
    u0: number,
    u1: number,
    segments: number,
    shift?: THREE.Vector3,
  ) => {
    const geo = sweepCurveRange(curve, u0, u1, segments, {
      halfWidth,
      halfThick,
      radial: 4,
      widthAxis: 'curve-plane',
      widthProfile: featherWidthProfile(power),
      thickProfile: featherThickProfile,
      shift,
    })
    builder.add(slot, geo)
    geo.dispose()
  }

  // 上段（三片错落叠层）
  addPlumeBlade(
    plumeUpperB,
    mainCurve,
    MAT_SLOT.ANTIQUE_BRONZE,
    0.158,
    0.036,
    0.56,
    0,
    UPPER_END,
    26,
  )
  addPlumeBlade(
    plumeUpperB,
    midCurve,
    MAT_SLOT.ANTIQUE_BRONZE,
    0.098,
    0.026,
    0.52,
    0,
    UPPER_END,
    22,
  )
  addPlumeBlade(
    plumeUpperB,
    covertCurve,
    MAT_SLOT.OILED_GUNMETAL,
    0.078,
    0.022,
    0.52,
    0,
    UPPER_END,
    18,
  )
  const plumeUpperGeo = plumeUpperB.build()

  // 下段（相对主翎分界点归零，随下段组柔性摆动）
  const plumeLowerB = new RigidPartBuilder()
  addPlumeBlade(
    plumeLowerB,
    mainCurve,
    MAT_SLOT.ANTIQUE_BRONZE,
    0.158,
    0.036,
    0.56,
    LOWER_START,
    1,
    26,
    mainSeam,
  )
  addPlumeBlade(
    plumeLowerB,
    midCurve,
    MAT_SLOT.ANTIQUE_BRONZE,
    0.098,
    0.026,
    0.52,
    LOWER_START,
    1,
    22,
    mainSeam,
  )
  addPlumeBlade(
    plumeLowerB,
    covertCurve,
    MAT_SLOT.OILED_GUNMETAL,
    0.078,
    0.022,
    0.52,
    LOWER_START,
    1,
    20,
    mainSeam,
  )
  const plumeLowerGeo = plumeLowerB.build()

  return {
    headArmor,
    headVisor,
    headSensors,
    plumeUpperGeo,
    plumeLowerGeo,
    plumeLowerOffset,
  }
}

// ============================================================================
// 重工业机械长髯（乌金拉丝钢 + 横向叠甲节纹 + 曲面流线）
// ============================================================================

export function buildGuanYuWarBeard(): GuanYuBeardBundle {
  const fullCurve = makeCurve(BEARD_STRAND_POINTS)
  const seam = fullCurve.getPointAt(BEARD_SPLIT)
  const lowerOffset: readonly [number, number, number] = [seam.x, seam.y, seam.z]

  const upperB = new RigidPartBuilder()
  const upper = sweepCurveRange(fullCurve, 0, 0.535, 40, {
    halfWidth: BEARD_HALF_WIDTH,
    halfThick: BEARD_HALF_THICK,
    radial: 6,
    widthAxis: 'x',
    angleOffset: 0,
    widthProfile: beardWidthProfile,
    thickProfile: beardThickProfile,
  })
  upperB.add(MAT_SLOT.OILED_GUNMETAL, upper)
  upper.dispose()
  const upperGeo = upperB.build()

  const lowerB = new RigidPartBuilder()
  const lower = sweepCurveRange(fullCurve, 0.465, 1, 38, {
    halfWidth: BEARD_HALF_WIDTH,
    halfThick: BEARD_HALF_THICK,
    radial: 6,
    widthAxis: 'x',
    angleOffset: 0,
    widthProfile: beardWidthProfile,
    thickProfile: beardThickProfile,
    shift: seam,
  })
  lowerB.add(MAT_SLOT.OILED_GUNMETAL, lower)
  lower.dispose()
  const lowerGeo = lowerB.build()

  // 最外层髯束中下段：极细暗金锁环（贴合髯束外廓的短箍套，绝非穿珠）
  const ringU = 0.66
  const ringW =
    BEARD_HALF_WIDTH * beardWidthProfile(ringU) * 1.12 + 0.007
  const ringT =
    BEARD_HALF_THICK * beardThickProfile(ringU) * 1.16 + 0.007
  const ringGeoRaw = sweepCurveRange(fullCurve, ringU - 0.014, ringU + 0.014, 2, {
    halfWidth: ringW,
    halfThick: ringT,
    radial: 6,
    widthAxis: 'x',
    angleOffset: 0,
    widthProfile: () => 1,
    thickProfile: () => 1,
  })
  const ringB = new RigidPartBuilder()
  ringB.add(MAT_SLOT.ANTIQUE_BRONZE, ringGeoRaw)
  ringGeoRaw.dispose()
  const ringGeo = ringB.build()

  return {
    upperGeo,
    lowerGeo,
    lowerOffset,
    ringGeo,
  }
}
