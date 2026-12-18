import * as THREE from 'three'
import { hexagonalArmor, loftGeometry } from './cadGeometry'
import { MAT_SLOT, RigidPartBuilder } from './meshBuilder'

export const HEAD_CENTER_Y = 9.48
export const HEAD_CENTER_Z = 0.28

/** 双侧细长雉鸡翎铰链挂点（低矮束发金冠后侧两翼，半嵌冠体；右侧为 +X） */
export const GUANYU_PLUME_MOUNTS: readonly (readonly [number, number, number])[] = [
  [0.235, HEAD_CENTER_Y + 0.505, HEAD_CENTER_Z - 0.155],
  [-0.235, HEAD_CENTER_Y + 0.505, HEAD_CENTER_Z - 0.155],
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
  bevel = 0.012,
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
    curveSegments: 6,
  })
  geo.translate(0, 0, -depth / 2)
  return geo
}

/** 菱形截面点（眉心 / 冠饰核心） */
function diamondPts(halfW: number, halfH: number): P2[] {
  return [
    [0, -halfH],
    [halfW, 0],
    [0, halfH],
    [-halfW, 0],
  ]
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const k = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return k * k * (3 - 2 * k)
}

/**
 * 硬朗多面斜切装甲截面（头盔 / 金冠环）：平直前额 + 中央微脊 + 折角侧颊 + 斜切后脑。
 * w 为总宽，zBack / zFront 为后 / 前缘局部 z 坐标。
 */
function angSection(
  w: number,
  zBack: number,
  zFront: number,
  ridge = 0.012,
): P2[] {
  const hw = w / 2
  const z1 = zBack + (zFront - zBack) * 0.3
  const z2 = zBack + (zFront - zBack) * 0.6
  const z3 = zBack + (zFront - zBack) * 0.85
  return [
    [hw * 0.44, zBack],
    [hw * 0.84, z1],
    [hw, z2],
    [hw * 0.9, z3],
    [hw * 0.54, zFront],
    [hw * 0.18, zFront + ridge],
    [-hw * 0.18, zFront + ridge],
    [-hw * 0.54, zFront],
    [-hw * 0.9, z3],
    [-hw, z2],
    [-hw * 0.84, z1],
    [-hw * 0.44, zBack],
  ]
}

/** 立体重枣面甲截面：中央纵脊折线（V 型棱面）+ 两侧折面收边 */
function maskSection(
  hw: number,
  zRidge: number,
  zEdge: number,
  zBack: number,
): P2[] {
  const zMid = zRidge + (zEdge - zRidge) * 0.66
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

function makeCurve(points: P3[]): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    points.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2])),
    false,
    'catmullrom',
    0.5,
  )
}

// ============================================================================
// 曲面扫掠生成器（用于细长双翎 / 下巴弧形细饰条）
// ============================================================================

interface SweepRangeOptions {
  halfWidth: number
  halfThick: number
  radial: 4 | 6
  widthAxis: 'x' | 'y' | 'curve-plane' | 'feather'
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
  const yAxis = new THREE.Vector3(0, 1, 0)
  const wDir = new THREE.Vector3()
  const latDir = new THREE.Vector3()
  const planeDir = new THREE.Vector3()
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
    } else if (opts.widthAxis === 'y') {
      wDir.copy(yAxis).addScaledVector(tangent, -yAxis.dot(tangent))
      if (wDir.lengthSq() < 1e-6) wDir.set(0, 0, 1)
    } else if (opts.widthAxis === 'feather') {
      // 刀锋状翎羽：80% 横向 + 60% 曲线平面法向，正/侧视均呈现轻盈丝带宽度
      latDir.copy(xAxis).addScaledVector(tangent, -xAxis.dot(tangent))
      if (latDir.lengthSq() < 1e-6) latDir.set(0, 0, 1)
      latDir.normalize()
      planeDir.crossVectors(xAxis, tangent)
      if (planeDir.lengthSq() < 1e-6) planeDir.set(0, 0, 1)
      planeDir.normalize()
      wDir.copy(latDir).multiplyScalar(0.8).addScaledVector(planeDir, 0.6)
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

// ============================================================================
// 轮廓定义：头盔 / 眉檐 / 眼缝 / 面甲 / 腮甲
// ============================================================================

/** 厚重压低的眉骨护檐（下缘中央 V 型下压，制造眼窝深阴影槽） */
const BROW_PLATE_PTS: P2[] = [
  [-0.36, 0.232],
  [-0.24, 0.256],
  [0, 0.28],
  [0.24, 0.256],
  [0.36, 0.232],
  [0.385, 0.182],
  [0.334, 0.146],
  [0.238, 0.13],
  [0.12, 0.082],
  [0, 0.034],
  [-0.12, 0.082],
  [-0.238, 0.13],
  [-0.334, 0.146],
  [-0.385, 0.182],
]

/** 窄缝眼窝阴影槽（嵌入盔檐之下，绝非黑色大眼罩） */
const EYE_SLOT_PTS: P2[] = [
  [-0.322, 0.12],
  [-0.2, 0.116],
  [-0.085, 0.09],
  [0, 0.074],
  [0.085, 0.09],
  [0.2, 0.116],
  [0.322, 0.12],
  [0.308, 0.048],
  [0.19, 0.064],
  [0.08, 0.042],
  [0, 0.026],
  [-0.08, 0.042],
  [-0.19, 0.064],
  [-0.308, 0.048],
]

/** 右眼炽金目镜片（狭长锐利、外眼角犀利上挑，左眼镜像） */
const EYE_LENS_PTS: P2[] = [
  [0.072, 0.034],
  [0.128, 0.064],
  [0.188, 0.086],
  [0.248, 0.108],
  [0.306, 0.14],
  [0.26, 0.088],
  [0.196, 0.062],
  [0.134, 0.044],
  [0.082, 0.02],
]

/** 鼻梁护甲（纤细楔形，衔接眉檐与重枣面甲纵脊） */
const NOSE_BRIDGE_PTS: P2[] = [
  [-0.032, 0.095],
  [0.032, 0.095],
  [0.04, -0.01],
  [0.02, -0.088],
  [-0.02, -0.088],
  [-0.04, -0.01],
]

/** 后颈重甲护壁（上层主甲） */
const NAPE_UPPER_PTS: P2[] = [
  [-0.29, 0.22],
  [0.29, 0.22],
  [0.355, 0.07],
  [0.33, -0.11],
  [0.21, -0.22],
  [-0.21, -0.22],
  [-0.33, -0.11],
  [-0.355, 0.07],
]

/** 后颈重甲护壁（下层副甲） */
const NAPE_LOWER_PTS: P2[] = [
  [-0.22, 0.11],
  [0.22, 0.11],
  [0.265, -0.02],
  [0.195, -0.16],
  [0, -0.205],
  [-0.195, -0.16],
  [-0.265, -0.02],
]

/** 颞侧斜切护板（叠压于耳舱上方，破除头盔圆钝感） */
const TEMPLE_FIN_PTS: P2[] = [
  [-0.135, 0.015],
  [0.035, 0.08],
  [0.13, 0.045],
  [0.112, -0.045],
  [0.0, -0.095],
  [-0.12, -0.065],
]

/** 右翼单层纤细 V 型金天线（约 36° 斜上舒展，左翼由 scale.x = -1 镜像） */
const V_BROW_WING_PTS: P2[] = [
  [0.02, 0.012],
  [0.052, 0.012],
  [0.112, 0.048],
  [0.18, 0.096],
  [0.25, 0.152],
  [0.322, 0.22],
  [0.26, 0.142],
  [0.188, 0.084],
  [0.114, 0.036],
  [0.054, -0.004],
  [0.02, -0.012],
]

/** 下巴底缘弧形暗金细饰条路径（贴紧红色下巴底缘，绝非宽大托盘） */
const CHIN_TRIM_POINTS: P3[] = [
  [-0.158, HEAD_CENTER_Y - 0.352, HEAD_CENTER_Z + 0.305],
  [-0.125, HEAD_CENTER_Y - 0.392, HEAD_CENTER_Z + 0.356],
  [-0.07, HEAD_CENTER_Y - 0.425, HEAD_CENTER_Z + 0.4],
  [0, HEAD_CENTER_Y - 0.438, HEAD_CENTER_Z + 0.418],
  [0.07, HEAD_CENTER_Y - 0.425, HEAD_CENTER_Z + 0.4],
  [0.125, HEAD_CENTER_Y - 0.392, HEAD_CENTER_Z + 0.356],
  [0.158, HEAD_CENTER_Y - 0.352, HEAD_CENTER_Z + 0.305],
]

// ============================================================================
// 细长雉鸡翎：右侧主翎 + 贴合短副翎，全部控制点 X >= 0（左侧由 scale.x = -1 镜像）
// ============================================================================

const PLUME_MAIN_POINTS: P3[] = [
  [0.0, 0.0, 0.0],
  [0.022, 0.15, -0.05],
  [0.042, 0.33, -0.14],
  [0.058, 0.5, -0.265],
  [0.071, 0.66, -0.425],
  [0.08, 0.79, -0.61],
  [0.087, 0.88, -0.8],
  [0.09, 0.925, -0.96],
]

const PLUME_SUB_POINTS: P3[] = [
  [0.012, 0.0, -0.025],
  [0.03, 0.125, -0.065],
  [0.046, 0.265, -0.145],
  [0.06, 0.41, -0.255],
  [0.071, 0.535, -0.405],
  [0.079, 0.63, -0.57],
  [0.083, 0.69, -0.72],
]

function featherWidthProfile(power: number): (u: number) => number {
  return (u) => {
    const grow = 0.42 + 0.58 * Math.sin(Math.min(1, u / 0.16) * Math.PI * 0.5)
    return grow * Math.max(0.018, Math.pow(Math.max(0, 1 - u), power))
  }
}

function featherThickProfile(u: number): number {
  return (0.72 + 0.28 * (1 - u)) * Math.pow(Math.max(0.03, 1 - u), 0.45)
}

// ============================================================================
// 一体化柳叶长髯（Shape + Extrude 平滑曲面，上宽下尖，垂坠至下端顺胸甲前弧）
// ============================================================================

const BEARD_TOP_Y = 0.005
const BEARD_LENGTH = 0.6
const BEARD_DEPTH = 0.046
const BEARD_BEVEL = 0.009
/** 长髯整体向前弧垂量：胸甲立领与胸板比下巴前凸约 0.2~0.4，髯须需贴其前表面自然垂落 */
const BEARD_SWEEP = 0.52
/** 上 / 下节重叠区（t 为自根部向梢端的归一化长度参数） */
const BEARD_SEAM_T = 0.5
const BEARD_UPPER_END = 0.51
const BEARD_LOWER_START = 0.49

/**
 * 七片髯片实例参数（顺序对应 JGR_PIVOTS.beardMounts：左 3 → 中 → 右 3）。
 * 外侧髯片依次缩短，并通过 Z 轴向内收拢角（BEARD_FAN_ANGLES）让 7 个梢端聚合到下巴中线，
 * 从正面看合并成一片连续的倒三角柳叶轮廓，而非 7 根分离尖刺。
 */
export const BEARD_LENGTH_SCALES = [0.8, 0.86, 0.93, 1.0, 0.93, 0.86, 0.8] as const
export const BEARD_WIDTH_SCALES = [0.94, 0.97, 0.99, 1.0, 0.99, 0.97, 0.94] as const
/** 使梢端 x = mountX + 0.6 * lenScale * sin(angle) 归零的收拢角（弧度） */
export const BEARD_FAN_ANGLES = [
  0.3576, 0.2228, 0.1077, 0, -0.1077, -0.2228, -0.3576,
] as const

function beardY(t: number): number {
  return BEARD_TOP_Y - BEARD_LENGTH * t
}

function beardHalfWidth(t: number): number {
  const rootEase = 0.8 + 0.2 * smoothstep(0, 0.16, t)
  // 单绺柳叶：根部收窄、肩部微展，之后一路平滑收尖（相邻髯片横向大量重叠，无镂空缝隙）
  const taper = Math.pow(Math.max(0, 1 - Math.pow(t, 1.5)), 0.85)
  return Math.max(0.0012, 0.062 * rootEase * taper)
}

/**
 * 髯片前后弯曲：自根部向下是单一连续的柔和前弧（1-(1-t)^2.6），
 * 起始近乎竖直、越往梢端越向前倾，顺着胸甲立领与胸板的隆起自然垂落，
 * 避免根部分叉、中段僵直、梢端突然折弯的“靴形”轮廓。
 */
function beardSweepZ(t: number): number {
  return BEARD_SWEEP * (1 - Math.pow(1 - t, 2.6))
}

/** 髯片横截面微凸弧（让光滑金属髯面捕捉连续高光） */
function beardBulge(t: number, x: number): number {
  const w = beardHalfWidth(t)
  const nx = THREE.MathUtils.clamp(x / (w + 0.014), -1, 1)
  return 0.012 * (1 - nx * nx) * (1 - 0.35 * t)
}

function beardBend(t: number, x: number): number {
  return beardSweepZ(t) + beardBulge(t, x)
}

/**
 * 生成一段平滑柳叶髯片（Shape + Extrude + 顶点前弯 + 横截面微凸）。
 * 根部宽圆、上宽下尖，边缘圆润倒角，无任何横向分节凹槽。
 */
function buildBeardBladePiece(
  t0: number,
  t1: number,
  shift?: THREE.Vector3,
  zRecess = 0,
): THREE.BufferGeometry {
  const samples = 22
  const outline: P2[] = []
  for (let i = 0; i <= samples; i++) {
    const t = t0 + ((t1 - t0) * i) / samples
    outline.push([beardHalfWidth(t), beardY(t)])
  }
  for (let i = samples; i >= 0; i--) {
    const t = t0 + ((t1 - t0) * i) / samples
    outline.push([-beardHalfWidth(t), beardY(t)])
  }

  const shape = new THREE.Shape()
  shape.moveTo(outline[0][0], outline[0][1])
  for (let i = 1; i < outline.length; i++) {
    shape.lineTo(outline[i][0], outline[i][1])
  }
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: BEARD_DEPTH,
    bevelEnabled: true,
    bevelThickness: BEARD_BEVEL,
    bevelSize: BEARD_BEVEL,
    bevelSegments: 2,
    curveSegments: 4,
  })
  geo.translate(0, 0, -BEARD_DEPTH / 2)

  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    let y = pos.getY(i)
    let z = pos.getZ(i) + zRecess
    const t = THREE.MathUtils.clamp((BEARD_TOP_Y - y) / BEARD_LENGTH, 0, 1)
    z += beardBend(t, x)
    if (shift) {
      y -= shift.y
      z -= shift.z
    }
    pos.setXYZ(i, x, y, z)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

/** 主髯表面极细纵向暗金微纹（贴附在髯片前表面，宽仅数毫米） */
function buildBeardVein(
  t0: number,
  t1: number,
  xFrac: number,
  shift?: THREE.Vector3,
  zRecess = 0,
): THREE.BufferGeometry {
  const segments = 14
  const halfLine = 0.0024
  const positions: number[] = []
  const indices: number[] = []
  const frontZ = BEARD_DEPTH / 2 + BEARD_BEVEL + 0.0012
  for (let i = 0; i <= segments; i++) {
    const t = t0 + ((t1 - t0) * i) / segments
    const w = beardHalfWidth(t)
    const cx = xFrac * w
    const y = beardY(t)
    const xL = cx - halfLine
    const xR = cx + halfLine
    let zl = frontZ + beardBend(t, xL) + zRecess
    let zr = frontZ + beardBend(t, xR) + zRecess
    let yy = y
    if (shift) {
      yy -= shift.y
      zl -= shift.z
      zr -= shift.z
    }
    positions.push(xL, yy, zl, xR, yy, zr)
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2
    const b = (i + 1) * 2
    indices.push(a, b, b + 1, a, b + 1, a + 1)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

const PLUME_SEAM_U = 0.5
const PLUME_UPPER_END = 0.53
const PLUME_LOWER_START = 0.47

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
  /** 仅中央主髯表面：极细纵向暗金微纹（上 / 下节，随主髯同步摆动） */
  inlayUpperGeo: THREE.BufferGeometry
  inlayLowerGeo: THREE.BufferGeometry
}

// ============================================================================
// 头部总装：收窄重工头盔 + 重枣面甲 + 低矮束发冠 + 细长双翎 + 精简颈部
// ============================================================================

export function buildGuanYuWarHelm(): GuanYuHeadBundle {
  const HY = HEAD_CENTER_Y
  const HZ = HEAD_CENTER_Z
  const armorB = new RigidPartBuilder()

  // -------------------------------------------------------------------------
  // A. 收窄多面斜切头盔主体（宽度较旧版收窄约 18%，玄青绿重甲）
  // -------------------------------------------------------------------------
  const helmDome = loftGeometry([
    { y: -0.26, pts: angSection(0.46, -0.26, 0.2) },
    { y: -0.1, pts: angSection(0.6, -0.36, 0.28) },
    { y: 0.06, pts: angSection(0.7, -0.43, 0.335) },
    { y: 0.22, pts: angSection(0.74, -0.45, 0.355) },
    { y: 0.36, pts: angSection(0.69, -0.42, 0.315) },
    { y: 0.48, pts: angSection(0.57, -0.34, 0.235) },
    { y: 0.56, pts: angSection(0.4, -0.24, 0.135) },
    { y: 0.6, pts: angSection(0.22, -0.14, 0.035) },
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
      [-0.05, 0.26],
      [0.05, 0.26],
      [0.075, 0.04],
      [0.055, -0.2],
      [0, -0.27],
      [-0.055, -0.2],
      [-0.075, 0.04],
    ],
    0.07,
    0.012,
  )
  armorB.add(MAT_SLOT.ARMOR_MAIN, helmRidge, {
    pos: [0, HY + 0.14, HZ - 0.43],
    rot: [0.14, 0, 0],
    aoMultiplier: 0.9,
  })
  helmRidge.dispose()

  // -------------------------------------------------------------------------
  // B. 压低眉骨护檐 + 窄缝眼窝阴影槽 + 纤细鼻梁
  // -------------------------------------------------------------------------
  const browPlate = makeBevelPolygon(BROW_PLATE_PTS, 0.14, 0.018)
  armorB.add(MAT_SLOT.ARMOR_MAIN, browPlate, {
    pos: [0, HY + 0.02, HZ + 0.355],
    rot: [-0.12, 0, 0],
    aoMultiplier: 0.88,
  })
  browPlate.dispose()

  // 眉檐上沿极细枪灰压线（弱化眉檐厚度感，保持冷峻）
  armorB.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [0.56, 0.024, 0.05], 0.006, {
    pos: [0, HY + 0.268, HZ + 0.35],
    rot: [-0.12, 0, 0],
    aoMultiplier: 0.86,
  })

  const noseBridge = makeBevelPolygon(NOSE_BRIDGE_PTS, 0.07, 0.008)
  armorB.add(MAT_SLOT.ARMOR_SECONDARY, noseBridge, {
    pos: [0, HY + 0.03, HZ + 0.432],
    rot: [-0.3, 0, 0],
    aoMultiplier: 0.82,
  })
  noseBridge.dispose()

  // 颞侧斜切护板（左右镜像，叠压于盔体上侧）
  const templeFin = makeBevelPolygon(TEMPLE_FIN_PTS, 0.05, 0.012)
  for (const side of [-1, 1] as const) {
    armorB.add(MAT_SLOT.ARMOR_SECONDARY, templeFin, {
      pos: [side * 0.345, HY + 0.19, HZ + 0.06],
      rot: [0.02, side * 1.04, -side * 0.06],
      scale: [side, 1, 1],
      aoMultiplier: 0.84,
    })
  }
  templeFin.dispose()

  // -------------------------------------------------------------------------
  // C. 立体切削重枣面甲（中央 V 型鼻梁纵脊，向下自然收窄至下巴尖）
  // -------------------------------------------------------------------------
  const faceMask = loftGeometry([
    { y: -0.008, pts: maskSection(0.212, 0.492, 0.388, 0.26) },
    { y: -0.06, pts: maskSection(0.21, 0.526, 0.404, 0.26) },
    { y: -0.15, pts: maskSection(0.194, 0.52, 0.398, 0.25) },
    { y: -0.24, pts: maskSection(0.162, 0.494, 0.38, 0.24) },
    { y: -0.32, pts: maskSection(0.122, 0.455, 0.355, 0.225) },
    { y: -0.39, pts: maskSection(0.076, 0.41, 0.325, 0.21) },
    { y: -0.435, pts: maskSection(0.032, 0.365, 0.295, 0.205) },
  ])
  armorB.add(MAT_SLOT.JUJUBE_RED, faceMask, {
    pos: [0, HY, HZ],
    aoMultiplier: 0.9,
    creaseAngle: Math.PI / 8,
  })
  faceMask.dispose()

  // 面甲两侧极细工业散热斜缝（贴合折面，取代笨重块面）
  for (const side of [-1, 1] as const) {
    armorB.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.072, 0.01, 0.022], 0.003, {
      pos: [side * 0.094, HY - 0.155, HZ + 0.462],
      rot: [0, side * 0.6, side * 0.16],
      aoMultiplier: 0.42,
    })
    armorB.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.06, 0.009, 0.022], 0.003, {
      pos: [side * 0.082, HY - 0.21, HZ + 0.448],
      rot: [0, side * 0.58, side * 0.16],
      aoMultiplier: 0.42,
    })
  }

  // -------------------------------------------------------------------------
  // D. 一体收束式下颌装甲壳（宽额窄颌倒三角硬朗轮廓，斜切折面收至尖下巴）
  // -------------------------------------------------------------------------
  const jawShell = loftGeometry([
    { y: -0.03, pts: angSection(0.735, -0.445, 0.325) },
    { y: -0.1, pts: angSection(0.69, -0.42, 0.325) },
    { y: -0.18, pts: angSection(0.595, -0.37, 0.305) },
    { y: -0.26, pts: angSection(0.47, -0.305, 0.282) },
    { y: -0.34, pts: angSection(0.33, -0.235, 0.255) },
    { y: -0.405, pts: angSection(0.185, -0.165, 0.228) },
    { y: -0.44, pts: angSection(0.075, -0.105, 0.212) },
  ])
  armorB.add(MAT_SLOT.ARMOR_MAIN, jawShell, {
    pos: [0, HY, HZ],
    aoMultiplier: 0.92,
    creaseAngle: Math.PI / 9,
  })
  jawShell.dispose()

  // -------------------------------------------------------------------------
  // E. 紧凑护耳机械舱（多面体 + 轴鼓 + 小口径液压）
  // -------------------------------------------------------------------------
  const earPod = loftGeometry([
    { y: -0.14, pts: hexagonalArmor(0.075, 0.14, 0.6, 0.72) },
    { y: -0.05, pts: hexagonalArmor(0.12, 0.235, 0.62, 0.72) },
    { y: 0.05, pts: hexagonalArmor(0.112, 0.22, 0.62, 0.72) },
    { y: 0.13, pts: hexagonalArmor(0.06, 0.12, 0.62, 0.7) },
  ])
  for (const side of [-1, 1] as const) {
    armorB.add(MAT_SLOT.ARMOR_SECONDARY, earPod, {
      pos: [side * 0.385, HY - 0.02, HZ - 0.06],
      rot: [0, side * 0.05, side * 0.05],
      aoMultiplier: 0.84,
      creaseAngle: Math.PI / 9,
    })
    armorB.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.066, 0.066, 0.036, 12, {
      pos: [side * 0.452, HY - 0.02, HZ - 0.06],
      rot: [0, 0, Math.PI / 2],
      aoMultiplier: 0.78,
    })
    armorB.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.03, 0.036, 0.026, 10, {
      pos: [side * 0.47, HY - 0.02, HZ - 0.06],
      rot: [0, 0, Math.PI / 2],
    })
    armorB.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.026, 0.082, 0.045], 0.005, {
      pos: [side * 0.44, HY - 0.115, HZ - 0.06],
      rot: [0, 0, side * 0.05],
      aoMultiplier: 0.42,
    })
  }
  earPod.dispose()

  // -------------------------------------------------------------------------
  // F. 后颈重甲护壁（双层叠压，封闭后脑下缘）
  // -------------------------------------------------------------------------
  const napeUpper = makeBevelPolygon(NAPE_UPPER_PTS, 0.1, 0.016)
  armorB.add(MAT_SLOT.ARMOR_MAIN, napeUpper, {
    pos: [0, HY - 0.17, HZ - 0.4],
    rot: [0.15, 0, 0],
    aoMultiplier: 0.86,
  })
  napeUpper.dispose()

  const napeLower = makeBevelPolygon(NAPE_LOWER_PTS, 0.09, 0.014)
  armorB.add(MAT_SLOT.ARMOR_SECONDARY, napeLower, {
    pos: [0, HY - 0.31, HZ - 0.42],
    rot: [0.24, 0, 0],
    aoMultiplier: 0.8,
  })
  napeLower.dispose()

  // -------------------------------------------------------------------------
  // G. 下巴底缘弧形暗金细饰条（极薄、紧贴红色下巴底缘，彻底取消宽大金托）
  // -------------------------------------------------------------------------
  const chinTrimCurve = makeCurve(CHIN_TRIM_POINTS)
  const chinTrim = sweepCurveRange(chinTrimCurve, 0, 1, 18, {
    halfWidth: 0.02,
    halfThick: 0.012,
    radial: 4,
    widthAxis: 'y',
    angleOffset: Math.PI / 4,
    widthProfile: () => 1,
    thickProfile: () => 1,
  })
  armorB.add(MAT_SLOT.ANTIQUE_BRONZE, chinTrim, { aoMultiplier: 0.92 })
  chinTrim.dispose()

  const headArmor = armorB.build()

  // =========================================================================
  // 眼窝阴影槽 / 炽金目镜 / 额心暗红菱形核心（Head_Visor）
  // =========================================================================
  const visorB = new RigidPartBuilder()

  const eyeSlot = makeBevelPolygon(EYE_SLOT_PTS, 0.035, 0.006)
  visorB.add(MAT_SLOT.DARK_CAVITY, eyeSlot, {
    pos: [0, HY, HZ + 0.392],
    rot: [-0.05, 0, 0],
    aoMultiplier: 0.22,
  })
  eyeSlot.dispose()

  const eyeLensGeo = makeBevelPolygon(EYE_LENS_PTS, 0.016, 0.003)
  for (const side of [-1, 1] as const) {
    visorB.add(MAT_SLOT.VISOR_EMISSIVE, eyeLensGeo, {
      pos: [0, HY + 0.004, HZ + 0.412],
      rot: [-0.03, side * 0.12, 0],
      scale: [side, 1, 1],
    })
  }
  eyeLensGeo.dispose()

  // 额心：斜切暗古铜金菱形框 + 精致小巧暗红菱形核心
  const gemBezel = makeBevelPolygon(diamondPts(0.06, 0.102), 0.04, 0.007)
  visorB.add(MAT_SLOT.ANTIQUE_BRONZE, gemBezel, {
    pos: [0, HY + 0.2, HZ + 0.425],
    rot: [-0.12, 0, 0],
  })
  gemBezel.dispose()

  const gemCore = makeBevelPolygon(diamondPts(0.036, 0.068), 0.03, 0.005)
  visorB.add(MAT_SLOT.JUJUBE_RED, gemCore, {
    pos: [0, HY + 0.2, HZ + 0.444],
    rot: [-0.12, 0, 0],
    aoMultiplier: 0.86,
  })
  gemCore.dispose()

  const headVisor = visorB.build()

  // =========================================================================
  // 单层金色 V 型天线 / 低矮束发金冠 / 颈部机械（Head_Sensors）
  // =========================================================================
  const senB = new RigidPartBuilder()
  const CZ = HZ - 0.06

  // 单层纤细 V 型天线（仅一对，左右以 scale.x = -1 精确镜像）
  const browWingGeo = makeBevelPolygon(V_BROW_WING_PTS, 0.018, 0.003)
  for (const side of [-1, 1] as const) {
    senB.add(MAT_SLOT.ANTIQUE_BRONZE, browWingGeo, {
      pos: [0, HY + 0.198, HZ + 0.45],
      rot: [-0.1, side * 0.08, 0],
      scale: [side, 1, 1],
    })
  }
  browWingGeo.dispose()

  // ---- 贴合式低矮束发金冠（单层流线，高度紧贴盔顶）-----------------------
  // 冠底暗钢收边环（贴住盔体弧面，半埋入 25%）
  const crownBase = loftGeometry([
    { y: 0.425, pts: angSection(0.73, -0.405, 0.312) },
    { y: 0.47, pts: angSection(0.7, -0.385, 0.295) },
    { y: 0.5, pts: angSection(0.645, -0.35, 0.255) },
  ])
  senB.add(MAT_SLOT.ARMOR_SECONDARY, crownBase, {
    pos: [0, HY, CZ],
    aoMultiplier: 0.84,
    creaseAngle: Math.PI / 9,
  })
  crownBase.dispose()

  // 单层流线暗金冠体（紧贴头顶弧线，总高约 0.155 ≈ 头盔高度 17%）
  const crownBand = loftGeometry([
    { y: 0.455, pts: angSection(0.725, -0.4, 0.308) },
    { y: 0.5, pts: angSection(0.67, -0.362, 0.268) },
    { y: 0.545, pts: angSection(0.575, -0.305, 0.205) },
    { y: 0.58, pts: angSection(0.45, -0.235, 0.135) },
    { y: 0.605, pts: angSection(0.34, -0.175, 0.082) },
    { y: 0.623, pts: angSection(0.24, -0.125, 0.035) },
  ])
  senB.add(MAT_SLOT.ANTIQUE_BRONZE, crownBand, {
    pos: [0, HY, CZ],
    aoMultiplier: 0.94,
    creaseAngle: Math.PI / 9,
  })
  crownBand.dispose()

  // 冠身环列 6 道细窄镂空槽（沿冠面斜切，保持轻盈精干）
  for (const a of [-0.5, 0, 0.5, 2.7, Math.PI, -2.7]) {
    senB.addBevelBox(MAT_SLOT.DARK_CAVITY, [0.064, 0.038, 0.032], 0.005, {
      pos: [Math.sin(a) * 0.29, HY + 0.535, CZ + Math.cos(a) * 0.235],
      rot: [0.3, a, 0],
      aoMultiplier: 0.36,
    })
  }

  // 冠前中央细小暗红棱柱
  const crownGemHousing = makeBevelPolygon(diamondPts(0.036, 0.07), 0.026, 0.005)
  senB.add(MAT_SLOT.ANTIQUE_BRONZE, crownGemHousing, {
    pos: [0, HY + 0.552, CZ + 0.235],
    rot: [-0.22, 0, 0],
  })
  crownGemHousing.dispose()
  const crownGem = makeBevelPolygon(diamondPts(0.02, 0.046), 0.02, 0.004)
  senB.add(MAT_SLOT.JUJUBE_RED, crownGem, {
    pos: [0, HY + 0.552, CZ + 0.25],
    rot: [-0.22, 0, 0],
    aoMultiplier: 0.9,
  })
  crownGem.dispose()

  // ---- 双翎铰链承座（低矮，半嵌金冠后侧两翼）-------------------------------
  for (const side of [-1, 1] as const) {
    senB.addBevelBox(MAT_SLOT.ARMOR_SECONDARY, [0.095, 0.09, 0.13], 0.012, {
      pos: [side * 0.235, HY + 0.485, HZ - 0.155],
      rot: [0.12, 0, side * 0.08],
      aoMultiplier: 0.82,
    })
    senB.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.034, 0.038, 0.1, 10, {
      pos: [side * 0.235, HY + 0.505, HZ - 0.155],
      rot: [0, 0, Math.PI / 2],
    })
  }

  // ---- 颈部机械（随头围收窄的紧凑颈柱 + 三道肋环 + 短液压 + 后缆）----------
  senB.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.152, 0.18, 0.5, 14, {
    pos: [0, 8.85, HZ - 0.07],
    aoMultiplier: 0.72,
  })
  senB.addCylinder(MAT_SLOT.ARMOR_SECONDARY, 0.188, 0.188, 0.045, 14, {
    pos: [0, 8.73, HZ - 0.07],
    aoMultiplier: 0.8,
  })
  senB.addCylinder(MAT_SLOT.ARMOR_SECONDARY, 0.174, 0.174, 0.034, 14, {
    pos: [0, 8.835, HZ - 0.07],
    aoMultiplier: 0.82,
  })
  senB.addCylinder(MAT_SLOT.ARMOR_SECONDARY, 0.162, 0.162, 0.03, 14, {
    pos: [0, 8.93, HZ - 0.07],
    aoMultiplier: 0.84,
  })
  senB.addTorus(MAT_SLOT.OILED_GUNMETAL, 0.166, 0.014, 6, 16, {
    pos: [0, 8.78, HZ - 0.07],
    rot: [Math.PI / 2, 0, 0],
  })
  senB.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.198, 0.21, 0.065, 12, {
    pos: [0, 9.095, HZ - 0.06],
    aoMultiplier: 0.86,
  })
  for (const side of [-1, 1] as const) {
    senB.addHydraulicActuator(
      [side * 0.335, 8.63, HZ - 0.17],
      [side * 0.24, 9.01, HZ - 0.13],
      0.032,
      MAT_SLOT.OILED_GUNMETAL,
    )
    senB.addHydraulicHose(
      [
        [side * 0.12, 8.67, HZ - 0.26],
        [side * 0.145, 8.86, HZ - 0.4],
        [side * 0.105, 9.01, HZ - 0.4],
      ],
      0.022,
      MAT_SLOT.OILED_GUNMETAL,
    )
  }

  const headSensors = senB.build()

  // =========================================================================
  // 细长雉鸡翎：右侧主翎 + 贴合短副翎（全部 +X 构建，左侧由 scale.x = -1 镜像）
  // =========================================================================
  const mainCurve = makeCurve(PLUME_MAIN_POINTS)
  const subCurve = makeCurve(PLUME_SUB_POINTS)
  const mainSeam = mainCurve.getPointAt(PLUME_SEAM_U)
  const plumeLowerOffset: readonly [number, number, number] = [
    mainSeam.x,
    mainSeam.y,
    mainSeam.z,
  ]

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
      widthAxis: 'feather',
      widthProfile: featherWidthProfile(power),
      thickProfile: featherThickProfile,
      shift,
    })
    builder.add(slot, geo)
    geo.dispose()
  }

  // 上段（含小型机械转向铰链座）
  const plumeUpperB = new RigidPartBuilder()
  plumeUpperB.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.07, 0.095, 0.105], 0.012, {
    pos: [0, -0.005, -0.005],
    rot: [0.14, 0, 0],
    aoMultiplier: 0.8,
  })
  plumeUpperB.addRotaryJointDrum([0, 0.035, -0.01], 0.042, 0.09, 'x')
  plumeUpperB.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.05, 0.028, 0.08], 0.006, {
    pos: [0, 0.075, -0.018],
    rot: [0.24, 0, 0],
  })
  addPlumeBlade(
    plumeUpperB,
    mainCurve,
    MAT_SLOT.ANTIQUE_BRONZE,
    0.068,
    0.022,
    0.55,
    0,
    PLUME_UPPER_END,
    28,
  )
  addPlumeBlade(
    plumeUpperB,
    subCurve,
    MAT_SLOT.OILED_GUNMETAL,
    0.042,
    0.016,
    0.6,
    0,
    PLUME_UPPER_END,
    24,
  )
  const plumeUpperGeo = plumeUpperB.build()

  // 下段（相对主翎分界点归零，随下段组柔性摆动）
  const plumeLowerB = new RigidPartBuilder()
  addPlumeBlade(
    plumeLowerB,
    mainCurve,
    MAT_SLOT.ANTIQUE_BRONZE,
    0.068,
    0.022,
    0.55,
    PLUME_LOWER_START,
    1,
    28,
    mainSeam,
  )
  addPlumeBlade(
    plumeLowerB,
    subCurve,
    MAT_SLOT.OILED_GUNMETAL,
    0.042,
    0.016,
    0.6,
    PLUME_LOWER_START,
    1,
    24,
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
// 一体化三层柳叶长髯（蒙皮上下两节，供现有 2 节物理摆动直接驱动）
// ============================================================================

export function buildGuanYuWarBeard(): GuanYuBeardBundle {
  const seamY = beardY(BEARD_SEAM_T)
  const seamZ = beardBend(BEARD_SEAM_T, 0)
  const lowerOffset: readonly [number, number, number] = [0, seamY, seamZ]
  const shift = new THREE.Vector3(0, seamY, seamZ)

  const upperB = new RigidPartBuilder()
  const upper = buildBeardBladePiece(0, BEARD_UPPER_END)
  upperB.add(MAT_SLOT.BEARD_STEEL, upper)
  upper.dispose()
  const upperGeo = upperB.build()

  const lowerB = new RigidPartBuilder()
  const lower = buildBeardBladePiece(BEARD_LOWER_START, 1, shift, -0.0008)
  lowerB.add(MAT_SLOT.BEARD_STEEL, lower)
  lower.dispose()
  const lowerGeo = lowerB.build()

  // 仅主髯（中央最长一束）表面的极细纵向暗金微纹，分上下两节随动
  const inlayUpperB = new RigidPartBuilder()
  for (const xFrac of [-0.24, 0.24] as const) {
    const vein = buildBeardVein(0.12, BEARD_UPPER_END - 0.015, xFrac)
    inlayUpperB.add(MAT_SLOT.ANTIQUE_BRONZE, vein)
    vein.dispose()
  }
  const inlayUpperGeo = inlayUpperB.build()

  const inlayLowerB = new RigidPartBuilder()
  for (const xFrac of [-0.24, 0.24] as const) {
    const vein = buildBeardVein(
      BEARD_LOWER_START + 0.015,
      0.8,
      xFrac,
      shift,
      -0.0008,
    )
    inlayLowerB.add(MAT_SLOT.ANTIQUE_BRONZE, vein)
    vein.dispose()
  }
  const inlayLowerGeo = inlayLowerB.build()

  return {
    upperGeo,
    lowerGeo,
    lowerOffset,
    inlayUpperGeo,
    inlayLowerGeo,
  }
}
