import * as THREE from 'three'
import type { JgrPartId } from '../data/jgr001Catalog'
import {
  chamferRect,
  hexagonalArmor,
  hullSection,
  loftGeometry,
} from './cadGeometry'
import { MAT_SLOT, RigidPartBuilder, prepareHardSurfaceGeo } from './meshBuilder'

function makeBevelPlate(
  pts: [number, number][],
  depth: number,
  bevel = 0.018,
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
  bevel = 0.01,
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

function makeReactorBezel(): THREE.LatheGeometry {
  // 紧凑深嵌式反应堆装甲漏斗（杜绝过大圆盘感，贴合设定图胸口比例）
  const pts = [
    new THREE.Vector2(0.09, -0.06),
    new THREE.Vector2(0.145, -0.05),
    new THREE.Vector2(0.17, 0.045),
    new THREE.Vector2(0.235, 0.065),
    new THREE.Vector2(0.28, 0.02),
    new THREE.Vector2(0.28, -0.065),
    new THREE.Vector2(0.09, -0.065),
  ]
  const geo = new THREE.LatheGeometry(pts, 32)
  geo.rotateX(Math.PI / 2)
  return geo
}

function makeThrusterNozzleBell(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.12, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.28, 0.14),
    new THREE.Vector2(0.26, 0.28),
    new THREE.Vector2(0.21, 0.34),
    new THREE.Vector2(0.16, 0.34),
    new THREE.Vector2(0.18, 0.12),
    new THREE.Vector2(0.12, 0.05),
  ]
  const geo = new THREE.LatheGeometry(pts, 28)
  geo.rotateX(-Math.PI / 2)
  return geo
}

export interface CompiledJgr001Assemblies {
  staticParts: Record<JgrPartId, THREE.BufferGeometry>
  coreRotor: THREE.BufferGeometry
  handL: THREE.BufferGeometry
  handR: THREE.BufferGeometry
  plasmaBarrelL: THREE.BufferGeometry
  plasmaBarrelR: THREE.BufferGeometry
  plasmaShroudL: THREE.BufferGeometry
  plasmaShroudR: THREE.BufferGeometry
  weaponHammerL: THREE.BufferGeometry
  weaponHammerR: THREE.BufferGeometry
  weaponBladeL: THREE.BufferGeometry
  weaponBladeR: THREE.BufferGeometry
  weaponClampL: THREE.BufferGeometry
  weaponClampR: THREE.BufferGeometry
  dispose: () => void
}

/**
 * JGR-001 IRON WALL（铁壁）精细化重塑 29 独立刚体几何库：
 * 修复共享母模克隆问题，强化全身装甲咬合密度、斜面过渡与紧凑深嵌核心比例。
 */
export function createCompiledJgr001Assemblies(): CompiledJgr001Assemblies {
  const tempDisposables: THREE.BufferGeometry[] = []
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    tempDisposables.push(g)
    return g
  }

  // ===================== 硬表面放样与倒角母模 =====================
  // —— 头部：厚重工业质感 × 《高达》精密机械头雕（顶冠主摄像机脊 / 双层 V 型天线 / 锐利双目 / 梯形双缝面罩 / 60mm 火神炮）——
  const craniumHull = track(
    loftGeometry([
      { y: -0.11, pts: hexagonalArmor(0.36, 0.42, 0.56, 0.72, 0, -0.04) },
      { y: 0.01, pts: hexagonalArmor(0.42, 0.47, 0.54, 0.72, 0, -0.03) },
      { y: 0.11, pts: hexagonalArmor(0.37, 0.43, 0.52, 0.74, 0, -0.04) },
      { y: 0.18, pts: hexagonalArmor(0.24, 0.32, 0.48, 0.76, 0, -0.05) },
    ]),
  )
  const mohicanCrest = track(
    loftGeometry([
      { y: 0.0, pts: chamferRect(0.11, 0.42, 0.018, 0, -0.03) },
      { y: 0.068, pts: chamferRect(0.095, 0.37, 0.016, 0, -0.04) },
      { y: 0.105, pts: chamferRect(0.068, 0.3, 0.012, 0, -0.06) },
    ]),
  )
  const foreheadCrest = track(
    makeBevelPlate(
      [
        [-0.036, 0.036],
        [0.036, 0.036],
        [0.032, -0.008],
        [0, -0.044],
        [-0.032, -0.008],
      ],
      0.038,
      0.007,
    ),
  )
  const browPlate = track(
    makeBevelPlate(
      [
        [-0.088, -0.02],
        [0.085, 0.004],
        [0.092, 0.036],
        [-0.082, 0.022],
      ],
      0.068,
      0.008,
    ),
  )
  const cheekGuard = track(
    makeBevelPlate(
      [
        [-0.048, -0.098],
        [0.044, -0.072],
        [0.058, 0.055],
        [-0.042, 0.072],
      ],
      0.056,
      0.009,
    ),
  )
  const faceMask = track(
    makeBevelPlate(
      [
        [-0.064, -0.062],
        [0.064, -0.062],
        [0.094, 0.036],
        [-0.094, 0.036],
      ],
      0.064,
      0.01,
    ),
  )
  const eyeLens = track(
    makeBevelPlate(
      [
        [-0.046, -0.011],
        [0.036, -0.013],
        [0.056, 0.016],
        [-0.042, 0.011],
      ],
      0.014,
      0.003,
    ),
  )
  const vFinMain = track(
    makeAnchoredBevelPlate(
      [
        [0, -0.012],
        [0.265, 0.118],
        [0.32, 0.172],
        [0.245, 0.158],
        [0, 0.026],
      ],
      0.016,
      0.004,
    ),
  )
  const vFinSub = track(
    makeAnchoredBevelPlate(
      [
        [0, -0.01],
        [0.165, 0.032],
        [0.205, 0.062],
        [0.145, 0.058],
        [0, 0.016],
      ],
      0.014,
      0.003,
    ),
  )
  const rearHeadPlate = track(
    makeBevelPlate(
      [
        [-0.145, -0.068],
        [0.145, -0.068],
        [0.115, 0.08],
        [-0.115, 0.08],
      ],
      0.058,
      0.01,
    ),
  )

  const torsoHull = track(
    loftGeometry([
      { y: -0.46, pts: hullSection(1.12, -0.42, 0.34, 0.64, 0.72) },
      { y: -0.08, pts: hullSection(1.48, -0.48, 0.44, 0.6, 0.7) },
      { y: 0.26, pts: hullSection(1.66, -0.5, 0.48, 0.58, 0.68) },
      { y: 0.5, pts: hullSection(1.36, -0.42, 0.38, 0.62, 0.72) },
    ]),
  )

  // 斜方肌装甲进气护肩座（自然外倾过渡至肩线，消除呆板方块感）
  const trapCowlGeo = track(
    loftGeometry([
      { y: -0.18, pts: hexagonalArmor(0.36, 0.48, 0.62, 0.72) },
      { y: 0.08, pts: hexagonalArmor(0.28, 0.4, 0.58, 0.7) },
      { y: 0.2, pts: chamferRect(0.2, 0.28, 0.04) },
    ]),
  )

  const chestPecUpper = track(
    makeBevelPlate(
      [
        [-0.31, -0.15],
        [0.25, -0.21],
        [0.41, 0.05],
        [0.27, 0.24],
        [-0.25, 0.21],
      ],
      0.13,
      0.02,
    ),
  )
  const chestPecLower = track(
    makeBevelPlate(
      [
        [-0.25, -0.15],
        [0.25, -0.19],
        [0.33, 0.06],
        [-0.19, 0.11],
      ],
      0.1,
      0.016,
    ),
  )
  const reactorBezel = track(makeReactorBezel())

  const abChevron = track(
    loftGeometry([
      { y: -0.075, pts: hullSection(0.9, -0.32, 0.3, 0.58, 0.7) },
      { y: 0.075, pts: hullSection(0.98, -0.34, 0.34, 0.58, 0.7) },
    ]),
  )
  const codpieceHull = track(
    loftGeometry([
      { y: -0.28, pts: chamferRect(0.3, 0.32, 0.055) },
      { y: 0.0, pts: hexagonalArmor(0.48, 0.48, 0.56, 0.76) },
      { y: 0.24, pts: chamferRect(0.56, 0.5, 0.08) },
    ]),
  )

  // 重型多折面弧顶肩甲
  const pauldronDome = track(
    loftGeometry([
      { y: -0.1, pts: hexagonalArmor(0.78, 0.86, 0.62, 0.66) },
      { y: 0.12, pts: hexagonalArmor(0.88, 0.84, 0.58, 0.64) },
      { y: 0.3, pts: hexagonalArmor(0.68, 0.64, 0.62, 0.68) },
      { y: 0.4, pts: chamferRect(0.42, 0.44, 0.07) },
    ]),
  )
  const pauldronFrontSlope = track(
    makeBevelPlate(
      [
        [-0.22, -0.22],
        [0.22, -0.22],
        [0.3, 0.14],
        [0.16, 0.26],
        [-0.16, 0.26],
        [-0.28, 0.12],
      ],
      0.09,
      0.016,
    ),
  )
  const pauldronSideSkirt = track(
    makeBevelPlate(
      [
        [-0.26, -0.16],
        [0.26, -0.16],
        [0.32, 0.12],
        [-0.3, 0.12],
      ],
      0.09,
      0.016,
    ),
  )

  const bicepShell = track(
    loftGeometry([
      { y: -0.25, pts: hexagonalArmor(0.4, 0.44, 0.6, 0.66) },
      { y: 0.04, pts: hexagonalArmor(0.48, 0.52, 0.58, 0.64) },
      { y: 0.25, pts: hexagonalArmor(0.42, 0.46, 0.62, 0.68) },
    ]),
  )
  const forearmHull = track(
    loftGeometry([
      { y: -0.35, pts: chamferRect(0.35, 0.38, 0.06) },
      { y: -0.04, pts: hexagonalArmor(0.5, 0.54, 0.58, 0.66) },
      { y: 0.26, pts: hexagonalArmor(0.46, 0.52, 0.6, 0.68) },
      { y: 0.36, pts: chamferRect(0.36, 0.42, 0.055) },
    ]),
  )
  const forearmShield = track(
    makeBevelPlate(
      [
        [-0.18, -0.33],
        [0.18, -0.31],
        [0.23, 0.23],
        [0.08, 0.36],
        [-0.17, 0.22],
      ],
      0.09,
      0.016,
    ),
  )

  // 前臂嵌入式近战武器：长度严格匹配护套，收起时 100% 隐藏于前臂武器鞘内！
  const weaponPodBase = track(
    makeBevelPlate(
      [
        [-0.13, -0.32],
        [0.13, -0.3],
        [0.15, 0.3],
        [-0.11, 0.32],
      ],
      0.1,
      0.014,
    ),
  )
  const impactRamGeo = track(
    makeBevelPlate(
      [
        [-0.12, -0.18],
        [0.12, -0.18],
        [0.15, 0.11],
        [0.08, 0.2],
        [-0.08, 0.2],
        [-0.15, 0.11],
      ],
      0.13,
      0.015,
    ),
  )
  const bladeMainGeo = track(
    makeBevelPlate(
      [
        [-0.05, -0.26],
        [0.025, -0.36],
        [0.065, -0.16],
        [0.055, 0.2],
        [-0.045, 0.2],
      ],
      0.026,
      0.005,
    ),
  )
  const bladeSubGeo = track(
    makeBevelPlate(
      [
        [-0.04, -0.2],
        [0.02, -0.28],
        [0.05, -0.12],
        [0.045, 0.16],
        [-0.04, 0.16],
      ],
      0.02,
      0.004,
    ),
  )

  const thrusterBodyHull = track(
    loftGeometry([
      { y: -0.42, pts: hexagonalArmor(0.48, 0.54, 0.64, 0.68) },
      { y: 0.06, pts: hexagonalArmor(0.54, 0.6, 0.6, 0.66) },
      { y: 0.42, pts: hexagonalArmor(0.46, 0.52, 0.64, 0.7) },
      { y: 0.56, pts: chamferRect(0.34, 0.38, 0.06) },
    ]),
  )
  const thrusterArmorCowl = track(
    makeBevelPlate(
      [
        [-0.19, -0.36],
        [0.19, -0.36],
        [0.23, 0.26],
        [0.11, 0.42],
        [-0.11, 0.42],
        [-0.23, 0.26],
      ],
      0.11,
      0.016,
    ),
  )
  const thrusterBell = track(makeThrusterNozzleBell())

  const hipTassetFront = track(
    makeBevelPlate(
      [
        [-0.19, -0.25],
        [0.19, -0.29],
        [0.23, 0.16],
        [-0.17, 0.21],
      ],
      0.085,
      0.016,
    ),
  )
  const hipPodSide = track(
    loftGeometry([
      { y: -0.28, pts: chamferRect(0.2, 0.62, 0.045) },
      { y: 0.08, pts: chamferRect(0.22, 0.56, 0.045) },
      { y: 0.26, pts: chamferRect(0.16, 0.44, 0.035) },
    ]),
  )
  const thighHull = track(
    loftGeometry([
      { y: -0.46, pts: hexagonalArmor(0.52, 0.56, 0.6, 0.68) },
      { y: -0.04, pts: hexagonalArmor(0.64, 0.68, 0.56, 0.66) },
      { y: 0.32, pts: hexagonalArmor(0.66, 0.7, 0.58, 0.68) },
      { y: 0.48, pts: hexagonalArmor(0.52, 0.56, 0.62, 0.7) },
    ]),
  )
  const thighOuterArmor = track(
    makeBevelPlate(
      [
        [-0.19, -0.35],
        [0.17, -0.31],
        [0.25, 0.23],
        [0.09, 0.4],
        [-0.19, 0.27],
      ],
      0.095,
      0.018,
    ),
  )
  const kneeBastionMain = track(
    loftGeometry([
      { y: -0.23, pts: hexagonalArmor(0.35, 0.19, 0.5, 0.85) },
      { y: 0.06, pts: hexagonalArmor(0.45, 0.25, 0.5, 0.85) },
      { y: 0.29, pts: hexagonalArmor(0.29, 0.17, 0.46, 0.85) },
    ]),
  )
  const shinBellHull = track(
    loftGeometry([
      { y: -0.47, pts: hexagonalArmor(0.52, 0.58, 0.58, 0.68) },
      { y: -0.14, pts: hexagonalArmor(0.66, 0.72, 0.56, 0.66, 0, -0.02) },
      { y: 0.22, pts: hexagonalArmor(0.64, 0.7, 0.54, 0.66, 0, -0.02) },
      { y: 0.45, pts: hexagonalArmor(0.5, 0.56, 0.58, 0.68) },
    ]),
  )
  const shinGreaveFront = track(
    makeBevelPlate(
      [
        [-0.15, -0.4],
        [0.15, -0.4],
        [0.21, 0.15],
        [0.13, 0.4],
        [-0.13, 0.4],
        [-0.21, 0.15],
      ],
      0.1,
      0.018,
    ),
  )
  const shinLateralPod = track(
    loftGeometry([
      { y: -0.34, pts: chamferRect(0.2, 0.54, 0.045) },
      { y: 0.02, pts: chamferRect(0.24, 0.6, 0.045) },
      { y: 0.28, pts: chamferRect(0.17, 0.44, 0.035) },
    ]),
  )
  // —— 战靴：厚重工业 × 高达式整体楔形重装战靴（与小腿比例饱满协调、零多余凸起）——
  const midfootHull = track(
    loftGeometry([
      { y: 0.04, pts: chamferRect(0.54, 0.6, 0.06, 0, -0.02) },
      { y: 0.145, pts: chamferRect(0.5, 0.54, 0.06, 0, -0.04) },
      { y: 0.25, pts: chamferRect(0.38, 0.4, 0.052, 0, -0.05) },
    ]),
  )
  const toeCapHull = track(
    loftGeometry([
      { y: 0.04, pts: hexagonalArmor(0.52, 0.36, 0.72, 0.96, 0, 0.39) },
      { y: 0.13, pts: hexagonalArmor(0.47, 0.3, 0.64, 0.96, 0, 0.36) },
      { y: 0.19, pts: chamferRect(0.36, 0.16, 0.035, 0, 0.3) },
    ]),
  )
  const heelHull = track(
    loftGeometry([
      { y: 0.04, pts: chamferRect(0.48, 0.28, 0.05, 0, -0.27) },
      { y: 0.18, pts: chamferRect(0.42, 0.22, 0.045, 0, -0.25) },
    ]),
  )
  const ankleGuardPlate = track(
    makeBevelPlate(
      [
        [-0.145, -0.095],
        [0.145, -0.095],
        [0.165, 0.018],
        [0.095, 0.12],
        [-0.095, 0.12],
        [-0.165, 0.018],
      ],
      0.048,
      0.01,
    ),
  )
  const instepPlate = track(
    makeBevelPlate(
      [
        [-0.175, -0.125],
        [0.175, -0.125],
        [0.145, 0.12],
        [-0.145, 0.12],
      ],
      0.06,
      0.012,
    ),
  )
  const handBackPlate = track(
    makeBevelPlate(
      [
        [-0.125, -0.105],
        [0.125, -0.105],
        [0.136, 0.045],
        [0.092, 0.11],
        [-0.092, 0.11],
        [-0.136, 0.045],
      ],
      0.052,
      0.01,
    ),
  )
  const plasmaShroudPetal = track(
    makeBevelPlate(
      [
        [-0.068, -0.24],
        [0.068, -0.24],
        [0.082, 0.15],
        [0.048, 0.24],
        [-0.048, 0.24],
        [-0.082, 0.15],
      ],
      0.038,
      0.008,
    ),
  )
  const cannonMuzzle = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.068, -0.44),
        new THREE.Vector2(0.085, -0.44),
        new THREE.Vector2(0.112, -0.56),
        new THREE.Vector2(0.158, -0.56),
        new THREE.Vector2(0.165, -0.49),
        new THREE.Vector2(0.132, -0.39),
        new THREE.Vector2(0.068, -0.39),
      ],
      28,
    ),
  )

  const staticParts = {} as Record<JgrPartId, THREE.BufferGeometry>

  // =========================================================================
  // 1. HEAD（头部总成：厚重工业装甲 × 高达精密头雕，含莫西干主摄像机冠、双层 V 型天线、锐利双目、双缝面罩与 60mm 火神炮）
  // =========================================================================
  const HY = 1.79
  const HZ = 0.02
  {
    const b = new RigidPartBuilder()
    // 多截面重装颅壳
    b.add(MAT_SLOT.GUNMETAL_DARK, craniumHull, { pos: [0, HY, HZ] })
    // 标志性高达莫西干顶部主摄像机脊
    b.add(MAT_SLOT.GUNMETAL_MID, mohicanCrest, {
      pos: [0, HY + 0.162, HZ],
    })
    b.addBox(MAT_SLOT.DARK_VENT, [0.082, 0.056, 0.032], {
      pos: [0, HY + 0.214, HZ + 0.174],
      rot: [-0.14, 0, 0],
    })
    b.addBox(MAT_SLOT.DARK_VENT, [0.074, 0.044, 0.028], {
      pos: [0, HY + 0.212, HZ - 0.242],
      rot: [0.16, 0, 0],
    })
    // 额部中央五边形天线冠座
    b.add(MAT_SLOT.HAZARD_ORANGE, foreheadCrest, {
      pos: [0, HY + 0.098, HZ + 0.222],
      rot: [-0.2, 0, 0],
    })
    for (const side of [-1, 1] as const) {
      // 下压式锐利 V 形眉檐（向中央收束、外侧微扬，塑造凌厉机械神态）
      b.add(MAT_SLOT.GUNMETAL_MID, browPlate, {
        pos: [side * 0.095, HY + 0.048, HZ + 0.205],
        rot: [0.24, side * 0.28, side * 0.12],
        scale: [side, 1, 1],
      })
      // 两侧斜切重装颊甲（包裹面罩边缘，带沉头银栓与散热进气槽）
      b.add(MAT_SLOT.GUNMETAL_DARK, cheekGuard, {
        pos: [side * 0.15, HY - 0.042, HZ + 0.152],
        rot: [0.08, side * 0.56, side * -0.06],
        scale: [side, 1, 1],
      })
      b.addBox(MAT_SLOT.DARK_VENT, [0.016, 0.052, 0.036], {
        pos: [side * 0.168, HY - 0.056, HZ + 0.168],
        rot: [0.08, side * 0.56, 0],
      })
      b.addCylinder(MAT_SLOT.MACHINED_SILVER, 0.011, 0.011, 0.018, 8, {
        pos: [side * 0.175, HY - 0.086, HZ + 0.175],
        rot: [Math.PI / 2, side * 0.56, 0],
      })
      // 太阳穴 60mm 火神炮装甲护罩
      b.addBox(MAT_SLOT.GUNMETAL_MID, [0.052, 0.044, 0.11], {
        pos: [side * 0.155, HY + 0.082, HZ + 0.115],
        rot: [0, side * 0.1, 0],
      })
    }
    // 精密梯形高达面罩 + 双道水平机械排热缝
    b.add(MAT_SLOT.GUNMETAL_MID, faceMask, {
      pos: [0, HY - 0.066, HZ + 0.194],
      rot: [0.14, 0, 0],
    })
    for (const vy of [-0.054, -0.078]) {
      b.addBox(MAT_SLOT.DARK_VENT, [0.082, 0.011, 0.022], {
        pos: [0, HY + vy, HZ + 0.228],
        rot: [0.14, 0, 0],
      })
    }
    // 鼻梁中央装甲脊
    b.addBox(MAT_SLOT.GUNMETAL_HEAVY, [0.028, 0.068, 0.048], {
      pos: [0, HY + 0.005, HZ + 0.208],
      rot: [0.08, 0, 0],
    })
    // 警示橙精密下颚块
    b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.072, 0.038, 0.062], {
      pos: [0, HY - 0.122, HZ + 0.196],
      rot: [0.22, 0, 0],
    })
    // 后脑层叠倾斜重甲
    b.add(MAT_SLOT.GUNMETAL_HEAVY, rearHeadPlate, {
      pos: [0, HY + 0.015, HZ - 0.245],
      rot: [0.3, 0, 0],
    })
    b.addBox(MAT_SLOT.GUNMETAL_DARK, [0.22, 0.08, 0.09], {
      pos: [0, HY - 0.075, HZ - 0.225],
      rot: [0.18, 0, 0],
    })
    staticParts.Head_Armor = b.build()
  }

  {
    const b = new RigidPartBuilder()
    // 深嵌暗色眼眶阴影腔
    b.addBox(MAT_SLOT.DARK_VENT, [0.27, 0.062, 0.06], {
      pos: [0, HY + 0.006, HZ + 0.178],
      aoMultiplier: 0.7,
    })
    // 锐利上挑双目光学传感镜
    for (const side of [-1, 1] as const) {
      b.add(MAT_SLOT.VISOR_GLOW, eyeLens, {
        pos: [side * 0.062, HY + 0.007, HZ + 0.21],
        rot: [0.06, side * 0.26, side * 0.14],
        scale: [side, 1, 1],
      })
    }
    // 头顶莫西干主摄像机（前/后双光学窗口）
    b.addBox(MAT_SLOT.VISOR_GLOW, [0.062, 0.036, 0.018], {
      pos: [0, HY + 0.214, HZ + 0.188],
      rot: [-0.14, 0, 0],
    })
    b.addBox(MAT_SLOT.VISOR_GLOW, [0.056, 0.028, 0.016], {
      pos: [0, HY + 0.212, HZ - 0.252],
      rot: [0.16, 0, 0],
    })
    staticParts.Head_Visor = b.build()
  }

  {
    const b = new RigidPartBuilder()
    // 零缝隙锚定式双层重工 V 字天线（机加工亮银主刃 + 工业警戒橙副刃，统一向后上方舒展掠起）
    for (const side of [-1, 1] as const) {
      b.add(MAT_SLOT.MACHINED_SILVER, vFinMain, {
        pos: [0, HY + 0.1, HZ + 0.226],
        rot: [-0.08, side * 0.3, 0],
        scale: [side, 1, 1],
      })
      b.add(MAT_SLOT.HAZARD_ORANGE, vFinSub, {
        pos: [0, HY + 0.086, HZ + 0.222],
        rot: [-0.06, side * 0.36, 0],
        scale: [side, 1, 1],
      })
      // 两侧圆形耳部传感舱（CNC 亮银轴承环 + 暗色排热栅格）
      const ex = side * 0.21
      b.addCylinder(MAT_SLOT.GUNMETAL_MID, 0.082, 0.082, 0.065, 22, {
        pos: [ex, HY - 0.005, HZ - 0.02],
        rot: [0, 0, Math.PI / 2],
      })
      b.addTorus(MAT_SLOT.MACHINED_SILVER, 0.062, 0.011, 8, 24, {
        pos: [ex + side * 0.035, HY - 0.005, HZ - 0.02],
        rot: [0, Math.PI / 2, 0],
      })
      b.addCylinder(MAT_SLOT.DARK_VENT, 0.048, 0.048, 0.018, 18, {
        pos: [ex + side * 0.035, HY - 0.005, HZ - 0.02],
        rot: [0, 0, Math.PI / 2],
      })
      for (const gy of [-0.02, 0, 0.02]) {
        b.addBox(MAT_SLOT.INNER_FRAME, [0.01, 0.007, 0.082], {
          pos: [ex + side * 0.044, HY - 0.005 + gy, HZ - 0.02],
        })
      }
      // 太阳穴 60mm 双联火神炮镀铬炮管
      b.addCylinder(MAT_SLOT.CHROME_PISTON, 0.011, 0.011, 0.085, 10, {
        pos: [side * 0.155, HY + 0.082, HZ + 0.155],
        rot: [Math.PI / 2, 0, 0],
      })
      b.addCylinder(MAT_SLOT.DARK_VENT, 0.0065, 0.0065, 0.088, 8, {
        pos: [side * 0.155, HY + 0.082, HZ + 0.158],
        rot: [Math.PI / 2, 0, 0],
      })
      // 紧凑后掠通信稳定翼（替代突兀兔耳长杆）
      b.addBox(MAT_SLOT.GUNMETAL_MID, [0.018, 0.16, 0.045], {
        pos: [side * 0.23, HY + 0.075, HZ - 0.135],
        rot: [-0.62, side * 0.12, side * -0.18],
      })
      // 颈部双联铜铬液压驱动缸与波纹管束
      b.addHydraulicActuator(
        [side * 0.12, 1.48, 0.07],
        [side * 0.1, 1.66, 0.06],
        0.024,
      )
      b.addHydraulicHose(
        [
          [side * 0.17, 1.49, 0.03],
          [side * 0.18, 1.58, -0.01],
          [side * 0.14, 1.67, -0.04],
        ],
        0.02,
      )
    }
    // 装甲多节颈椎主轴
    b.addCylinder(MAT_SLOT.INNER_FRAME, 0.095, 0.115, 0.24, 18, {
      pos: [0, 1.59, HZ - 0.02],
      aoMultiplier: 0.8,
    })
    for (const ny of [1.54, 1.61]) {
      b.addCylinder(MAT_SLOT.GUNMETAL_HEAVY, 0.125, 0.132, 0.038, 16, {
        pos: [0, ny, HZ - 0.01],
      })
    }
    // 后脑战术加密数据链模块
    b.addBox(MAT_SLOT.GUNMETAL_HEAVY, [0.16, 0.11, 0.09], {
      pos: [0, HY + 0.03, HZ - 0.285],
      rot: [0.22, 0, 0],
    })
    b.addBox(MAT_SLOT.MACHINED_SILVER, [0.11, 0.026, 0.026], {
      pos: [0, HY + 0.05, HZ - 0.332],
      rot: [0.22, 0, 0],
    })
    staticParts.Head_Sensors = b.build()
  }

  // =========================================================================
  // 2. TORSO（胸腹总成：斜方肌过渡肩领 + 多层 V 型重胸甲 + 紧凑深嵌炉芯 + 液压腹构）
  // =========================================================================
  {
    const b = new RigidPartBuilder()
    b.add(MAT_SLOT.GUNMETAL_HEAVY, torsoHull, {
      pos: [0, 1.04, -0.02],
      aoMultiplier: 0.9,
    })
    b.addCylinder(MAT_SLOT.INNER_FRAME, 0.25, 0.3, 0.22, 18, {
      pos: [0, 1.5, 0.02],
      aoMultiplier: 0.8,
    })
    b.addBox(MAT_SLOT.GUNMETAL_MID, [0.44, 0.13, 0.22], {
      pos: [0, 1.48, 0.25],
      rot: [0.28, 0, 0],
    })
    b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.18, 0.045, 0.05], {
      pos: [-0.07, 1.46, 0.35],
      rot: [0.28, 0, 0],
    })
    // 自然外倾的斜方肌装甲进气座（完美衔接头颈与两侧宽肩）
    for (const side of [-1, 1] as const) {
      b.add(MAT_SLOT.GUNMETAL_DARK, trapCowlGeo, {
        pos: [side * 0.42, 1.64, -0.04],
        rot: [0.1, side * -0.1, side * -0.26],
      })
      b.addBox(MAT_SLOT.DARK_VENT, [0.16, 0.1, 0.04], {
        pos: [side * 0.4, 1.66, 0.18],
        rot: [0.14, 0, side * -0.22],
      })
      b.addBox(MAT_SLOT.INNER_FRAME, [0.34, 0.4, 0.5], {
        pos: [side * 0.78, 1.28, 0],
        aoMultiplier: 0.85,
      })
    }
    staticParts.Torso_Main = b.build()
  }

  {
    const b = new RigidPartBuilder()
    for (const side of [-1, 1] as const) {
      b.add(MAT_SLOT.GUNMETAL_MID, chestPecUpper, {
        pos: [side * 0.46, 1.18, 0.39],
        rot: [0.14, side * -0.26, side * 0.1],
        scale: [side, 1, 1],
      })
      b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.2, 0.075, 0.055], {
        pos: [side * 0.54, 1.28, 0.45],
        rot: [0.14, side * -0.26, side * 0.22],
      })
      b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.18, 0.05, 0.045], {
        pos: [side * 0.32, 0.98, 0.48],
        rot: [0.1, side * -0.22, side * -0.28],
      })
      b.add(MAT_SLOT.GUNMETAL_DARK, chestPecLower, {
        pos: [side * 0.44, 0.83, 0.37],
        rot: [-0.1, side * -0.26, side * -0.08],
        scale: [side, 1, 1],
      })
      b.addBox(MAT_SLOT.GUNMETAL_HEAVY, [0.24, 0.46, 0.54], {
        pos: [side * 0.64, 0.96, 0.02],
        rot: [0, 0, side * -0.14],
      })
      b.addBox(MAT_SLOT.DARK_VENT, [0.22, 0.15, 0.045], {
        pos: [side * 0.5, 1.01, 0.45],
        rot: [0, side * -0.26, 0],
      })
      for (const ly of [-0.045, -0.015, 0.015, 0.045]) {
        b.addBox(MAT_SLOT.MACHINED_SILVER, [0.19, 0.015, 0.028], {
          pos: [side * 0.5, 1.01 + ly, 0.47],
          rot: [0.35, side * -0.26, 0],
        })
      }
    }
    b.addBox(MAT_SLOT.GUNMETAL_DARK, [0.42, 0.15, 0.15], {
      pos: [0, 1.34, 0.42],
      rot: [0.22, 0, 0],
    })
    b.addBox(MAT_SLOT.GUNMETAL_HEAVY, [0.38, 0.15, 0.15], {
      pos: [0, 0.74, 0.39],
      rot: [-0.2, 0, 0],
    })
    staticParts.Chest_Armor = b.build()
  }

  // Chest_Core：精致深嵌式圆形炉芯（彻底消除大圆饼感！）
  {
    const b = new RigidPartBuilder()
    b.add(MAT_SLOT.GUNMETAL_DARK, reactorBezel, { pos: [0, 1.04, 0.44] })
    b.addTorus(MAT_SLOT.MACHINED_SILVER, 0.18, 0.024, 10, 28, {
      pos: [0, 1.04, 0.485],
    })
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4
      b.addCylinder(MAT_SLOT.INNER_FRAME, 0.016, 0.016, 0.035, 8, {
        pos: [
          Math.cos(ang) * 0.225,
          1.04 + Math.sin(ang) * 0.225,
          0.495,
        ],
        rot: [Math.PI / 2, 0, 0],
      })
    }
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4
      b.addBox(MAT_SLOT.GUNMETAL_MID, [0.1, 0.042, 0.05], {
        pos: [
          Math.cos(ang) * 0.2,
          1.04 + Math.sin(ang) * 0.2,
          0.5,
        ],
        rot: [0, 0, ang],
      })
    }
    b.addCylinder(MAT_SLOT.DARK_VENT, 0.17, 0.17, 0.045, 28, {
      pos: [0, 1.04, 0.43],
      rot: [Math.PI / 2, 0, 0],
    })
    b.addTorus(MAT_SLOT.REACTOR_RING, 0.125, 0.026, 10, 28, {
      pos: [0, 1.04, 0.468],
    })
    b.addCylinder(MAT_SLOT.REACTOR_CENTER, 0.072, 0.072, 0.025, 24, {
      pos: [0, 1.04, 0.48],
      rot: [Math.PI / 2, 0, 0],
    })
    staticParts.Chest_Core = b.build()
  }

  let coreRotor: THREE.BufferGeometry
  {
    const rb = new RigidPartBuilder()
    for (let i = 0; i < 6; i++) {
      rb.addBox(MAT_SLOT.CHROME_PISTON, [0.024, 0.28, 0.018], {
        rot: [0, 0, (i * Math.PI) / 6],
      })
    }
    rb.addCylinder(MAT_SLOT.INNER_FRAME, 0.045, 0.045, 0.03, 14, {
      rot: [Math.PI / 2, 0, 0],
    })
    coreRotor = rb.build()
  }

  {
    const b = new RigidPartBuilder()
    b.addCylinder(MAT_SLOT.INNER_FRAME, 0.35, 0.33, 0.72, 18, {
      pos: [0, 0.28, -0.02],
      aoMultiplier: 0.78,
    })
    for (const [idx, vy] of [0.46, 0.3, 0.14].entries()) {
      b.add(
        idx === 1 ? MAT_SLOT.GUNMETAL_MID : MAT_SLOT.GUNMETAL_DARK,
        abChevron,
        { pos: [0, vy, 0.02] },
      )
    }
    for (const side of [-1, 1] as const) {
      b.addHydraulicActuator(
        [side * 0.42, 0.58, 0.18],
        [side * 0.3, -0.02, 0.22],
        0.04,
      )
      b.addHydraulicActuator(
        [side * 0.46, 0.56, -0.18],
        [side * 0.34, -0.02, -0.2],
        0.036,
      )
      b.addHydraulicHose(
        [
          [side * 0.48, 0.52, 0.02],
          [side * 0.42, 0.26, 0.08],
          [side * 0.36, 0.0, 0.04],
        ],
        0.024,
      )
      b.addSphere(MAT_SLOT.CHROME_PISTON, 0.17, 18, {
        pos: [side * 0.47, -0.22, 0],
      })
    }
    b.addBox(MAT_SLOT.INNER_FRAME, [1.0, 0.36, 0.6], {
      pos: [0, -0.18, 0],
      aoMultiplier: 0.82,
    })
    b.add(MAT_SLOT.GUNMETAL_DARK, codpieceHull, { pos: [0, -0.2, 0.25] })
    b.addBox(MAT_SLOT.GUNMETAL_MID, [0.22, 0.24, 0.09], {
      pos: [0, -0.22, 0.46],
      rot: [-0.12, 0, 0],
    })
    b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.11, 0.07, 0.028], {
      pos: [0, -0.16, 0.51],
      rot: [-0.12, 0, 0],
    })
    b.add(MAT_SLOT.GUNMETAL_HEAVY, codpieceHull, {
      pos: [0, -0.2, -0.25],
      scale: [1.08, 0.94, -0.84],
    })
    staticParts.Abdomen = b.build()
  }

  // =========================================================================
  // 3. SHOULDER（紧密咬合躯干的宽厚工业重肩 + 下方敞开外露铜铬液压轴鼓）
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const shId: JgrPartId = side === -1 ? 'Shoulder_L' : 'Shoulder_R'
    const hyId: JgrPartId = side === -1 ? 'Hydraulic_L' : 'Hydraulic_R'

    {
      const b = new RigidPartBuilder()
      b.add(MAT_SLOT.GUNMETAL_DARK, pauldronDome, {
        pos: [side * 1.14, 1.5, 0],
        rot: [0, 0, side * -0.2],
      })
      b.add(MAT_SLOT.GUNMETAL_MID, pauldronSideSkirt, {
        pos: [side * 1.46, 1.44, 0],
        rot: [0, Math.PI / 2, side * -0.34],
      })
      b.add(MAT_SLOT.HAZARD_ORANGE, pauldronFrontSlope, {
        pos: [side * 1.24, 1.54, 0.26],
        rot: [0.4, side * 0.34, side * -0.22],
        scale: [side, 1, 1],
      })
      b.addBox(MAT_SLOT.GUNMETAL_HEAVY, [0.28, 0.14, 0.12], {
        pos: [side * 1.3, 1.41, 0.36],
        rot: [0.34, side * 0.34, side * -0.22],
      })
      b.addBox(MAT_SLOT.DARK_VENT, [0.18, 0.07, 0.045], {
        pos: [side * 1.32, 1.4, 0.41],
        rot: [0.34, side * 0.34, side * -0.22],
      })
      b.add(MAT_SLOT.GUNMETAL_MID, pauldronFrontSlope, {
        pos: [side * 1.22, 1.52, -0.26],
        rot: [-0.4, side * -0.34, side * -0.22],
        scale: [side, 1, 1],
      })
      b.addBox(MAT_SLOT.GUNMETAL_MID, [0.32, 0.09, 0.36], {
        pos: [side * 1.06, 1.84, 0],
        rot: [0, 0, side * -0.14],
      })
      staticParts[shId] = b.build()
    }

    {
      const b = new RigidPartBuilder()
      b.addRotaryJointDrum([side * 0.98, 1.3, 0], 0.23, 0.4, 'z')
      b.addRotaryJointDrum([side * 1.04, 1.3, 0], 0.19, 0.34, 'x')
      b.addBox(MAT_SLOT.INNER_FRAME, [0.32, 0.24, 0.44], {
        pos: [side * 0.96, 1.22, 0],
        aoMultiplier: 0.84,
      })
      b.addHydraulicActuator(
        [side * 0.88, 1.4, 0.16],
        [side * 1.08, 0.96, 0.14],
        0.04,
      )
      b.addHydraulicActuator(
        [side * 0.88, 1.4, -0.16],
        [side * 1.08, 0.96, -0.14],
        0.04,
      )
      b.addHydraulicHose(
        [
          [side * 0.82, 1.42, 0.2],
          [side * 1.0, 1.34, 0.26],
          [side * 1.1, 1.1, 0.2],
        ],
        0.024,
      )
      staticParts[hyId] = b.build()
    }
  }

  // =========================================================================
  // 4. ARMS（液压上臂 + 收束精工前臂 + 高达式可收缩重拳 + 环太平洋 I-19 变形离子炮 + 嵌入式冲击锤/热能双刃）
  // =========================================================================
  let handL!: THREE.BufferGeometry
  let handR!: THREE.BufferGeometry
  let plasmaBarrelL!: THREE.BufferGeometry
  let plasmaBarrelR!: THREE.BufferGeometry
  let plasmaShroudL!: THREE.BufferGeometry
  let plasmaShroudR!: THREE.BufferGeometry
  let weaponHammerL!: THREE.BufferGeometry
  let weaponHammerR!: THREE.BufferGeometry
  let weaponBladeL!: THREE.BufferGeometry
  let weaponBladeR!: THREE.BufferGeometry
  let weaponClampL!: THREE.BufferGeometry
  let weaponClampR!: THREE.BufferGeometry

  for (const side of [-1, 1] as const) {
    const upId: JgrPartId = side === -1 ? 'UpperArm_L' : 'UpperArm_R'
    const faId: JgrPartId = side === -1 ? 'Forearm_L' : 'Forearm_R'
    const wpId: JgrPartId = side === -1 ? 'Weapon_L' : 'Weapon_R'

    {
      const b = new RigidPartBuilder()
      b.addCylinder(MAT_SLOT.INNER_FRAME, 0.15, 0.14, 0.62, 16, {
        pos: [side * 1.1, 0.88, 0],
        rot: [0, 0, side * -0.07],
        aoMultiplier: 0.82,
      })
      b.add(MAT_SLOT.GUNMETAL_DARK, bicepShell, {
        pos: [side * 1.15, 0.9, -0.02],
        rot: [0, 0, side * -0.07],
      })
      b.addBox(MAT_SLOT.GUNMETAL_MID, [0.15, 0.42, 0.34], {
        pos: [side * 1.32, 0.9, -0.02],
        rot: [0, 0, side * -0.11],
      })
      b.addHydraulicActuator(
        [side * 1.0, 1.15, 0.11],
        [side * 1.06, 0.62, 0.14],
        0.035,
      )
      b.addHydraulicActuator(
        [side * 1.07, 1.15, 0.18],
        [side * 1.13, 0.62, 0.19],
        0.033,
      )
      b.addRotaryJointDrum([side * 1.14, 0.54, 0.01], 0.19, 0.4, 'x')
      b.addBox(MAT_SLOT.GUNMETAL_HEAVY, [0.26, 0.2, 0.2], {
        pos: [side * 1.15, 0.54, -0.17],
      })
      staticParts[upId] = b.build()
    }

    {
      const b = new RigidPartBuilder()
      const fx = side * 1.17
      b.add(MAT_SLOT.GUNMETAL_DARK, forearmHull, {
        pos: [fx, 0.12, 0.1],
        rot: [-0.24, 0, side * -0.05],
      })
      b.add(MAT_SLOT.GUNMETAL_MID, forearmShield, {
        pos: [fx + side * 0.23, 0.14, 0.09],
        rot: [-0.24, Math.PI / 2, 0],
        scale: [1, 1, side],
      })
      b.addHydraulicHose(
        [
          [fx - side * 0.08, 0.5, 0.1],
          [fx - side * 0.12, 0.35, 0.2],
          [fx - side * 0.08, 0.2, 0.16],
        ],
        0.025,
      )
      b.addHydraulicActuator(
        [fx + side * 0.04, 0.48, -0.14],
        [fx + side * 0.06, 0.08, -0.06],
        0.035,
      )
      b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.035, 0.24, 0.15], {
        pos: [fx + side * 0.275, 0.18, 0.12],
        rot: [-0.24, 0, 0],
      })
      // 精致收束式腕口护环（衔接前臂与可变形腕关节，消除僵硬大烟囱感）
      b.addBox(MAT_SLOT.GUNMETAL_MID, [0.34, 0.11, 0.37], {
        pos: [fx + side * 0.02, -0.2, 0.185],
        rot: [-0.24, 0, side * -0.04],
      })
      b.addCylinder(MAT_SLOT.DARK_VENT, 0.14, 0.14, 0.06, 20, {
        pos: [fx + side * 0.02, -0.22, 0.19],
        rot: [-0.24, 0, side * -0.04],
      })
      staticParts[faId] = b.build()

      // —— 动态机械手（以腕关节局部原点 [side * 1.19, -0.22, 0.19], rot [-0.24, 0, side * -0.04] 构建）——
      // 厚重工业 × MG 高达饱满比例五指重拳：加厚手掌与指节防撞护甲、零细小干瘪感、大拇指自然内扣！
      // 切换离子炮模式时整手平滑缩入前臂舱内！
      const hbHand = new RigidPartBuilder()
      hbHand.addSphere(MAT_SLOT.CHROME_PISTON, 0.105, 16, { pos: [0, -0.01, 0] })
      hbHand.addCylinder(MAT_SLOT.INNER_FRAME, 0.128, 0.118, 0.075, 16, {
        pos: [0, -0.045, 0],
        aoMultiplier: 0.82,
      })
      // 饱满厚实掌心内构块
      hbHand.addBox(MAT_SLOT.INNER_FRAME, [0.195, 0.2, 0.27], {
        pos: [0, -0.155, 0.008],
        aoMultiplier: 0.84,
      })
      // 倒角六边形厚重手背主盾 + 警示橙标志 + CNC 亮银指节重型防撞梁
      hbHand.add(MAT_SLOT.GUNMETAL_MID, handBackPlate, {
        pos: [side * 0.108, -0.152, 0.008],
        rot: [0, Math.PI / 2, 0],
        scale: [1, 1, side],
      })
      hbHand.addBox(MAT_SLOT.HAZARD_ORANGE, [0.022, 0.11, 0.058], {
        pos: [side * 0.142, -0.15, 0.022],
      })
      hbHand.addBox(MAT_SLOT.MACHINED_SILVER, [0.068, 0.056, 0.278], {
        pos: [side * 0.095, -0.252, 0.008],
      })
      // 四指饱满重装紧握机械指（正面与侧面均厚实方正，紧密锁合零缝隙）
      const fingerSpecs: [number, number][] = [
        [0.102, 0.97],
        [0.034, 1.04],
        [-0.034, 0.98],
        [-0.1, 0.86],
      ]
      for (const [fz, lenScale] of fingerSpecs) {
        hbHand.addBox(MAT_SLOT.GUNMETAL_MID, [0.092, 0.112 * lenScale, 0.06], {
          pos: [side * 0.082, -0.3, fz],
          rot: [0, 0, side * -0.12],
        })
        hbHand.addCylinder(MAT_SLOT.INNER_FRAME, 0.026, 0.026, 0.062, 10, {
          pos: [side * 0.068, -0.352, fz],
          rot: [Math.PI / 2, 0, 0],
        })
        hbHand.addBox(MAT_SLOT.GUNMETAL_DARK, [0.128 * lenScale, 0.072, 0.058], {
          pos: [side * 0.004, -0.365, fz],
          rot: [0, 0, side * 0.12],
        })
        hbHand.addBox(MAT_SLOT.INNER_FRAME, [0.078, 0.082 * lenScale, 0.054], {
          pos: [-side * 0.066, -0.308, fz],
          rot: [0, 0, side * 0.28],
        })
      }
      // 重装甲紧扣大拇指（贴合食指/中指前外侧，绝不松散下垂）
      hbHand.addBox(MAT_SLOT.GUNMETAL_DARK, [0.09, 0.095, 0.08], {
        pos: [-side * 0.055, -0.145, 0.155],
        rot: [0.18, side * 0.16, side * 0.14],
      })
      hbHand.addBox(MAT_SLOT.GUNMETAL_MID, [0.088, 0.105, 0.072], {
        pos: [-side * 0.015, -0.228, 0.172],
        rot: [0.22, 0, side * 0.24],
      })
      hbHand.addBox(MAT_SLOT.GUNMETAL_DARK, [0.105, 0.072, 0.068], {
        pos: [side * 0.05, -0.282, 0.148],
        rot: [0.1, 0, side * -0.2],
      })

      // —— 环太平洋风格 I-19 变形等离子粒子炮（局部腕关节坐标，沿 -Y 轴前伸展开）——
      // 1) 核心电磁加速炮管 + 三重青蓝等离子发光线圈 + 喇叭形重甲炮口
      const pb = new RigidPartBuilder()
      pb.addCylinder(MAT_SLOT.INNER_FRAME, 0.088, 0.082, 0.5, 20, {
        pos: [0, -0.24, 0],
        aoMultiplier: 0.78,
      })
      for (const cy of [-0.14, -0.26, -0.38]) {
        pb.addTorus(MAT_SLOT.PLASMA_GLOW, 0.104, 0.022, 10, 26, {
          pos: [0, cy, 0],
          rot: [Math.PI / 2, 0, 0],
        })
        pb.addTorus(MAT_SLOT.MACHINED_SILVER, 0.118, 0.015, 8, 26, {
          pos: [0, cy + 0.048, 0],
          rot: [Math.PI / 2, 0, 0],
        })
      }
      // 四向纵向磁轨导流槽（亮银导轨 + 青蓝发光等离子导槽）
      for (let k = 0; k < 4; k++) {
        const ang = (k * Math.PI) / 2 + Math.PI / 4
        pb.addBox(MAT_SLOT.PLASMA_GLOW, [0.022, 0.36, 0.022], {
          pos: [Math.cos(ang) * 0.098, -0.26, Math.sin(ang) * 0.098],
          rot: [0, -ang, 0],
        })
        pb.addCylinder(MAT_SLOT.CHROME_PISTON, 0.014, 0.014, 0.44, 10, {
          pos: [Math.cos(ang) * 0.128, -0.23, Math.sin(ang) * 0.128],
        })
      }
      // 扩张式重甲离子炮口冠
      pb.add(MAT_SLOT.GUNMETAL_HEAVY, cannonMuzzle, { pos: [0, -0.02, 0] })
      pb.addTorus(MAT_SLOT.MACHINED_SILVER, 0.142, 0.016, 8, 28, {
        pos: [0, -0.56, 0],
        rot: [Math.PI / 2, 0, 0],
      })
      pb.addTorus(MAT_SLOT.PLASMA_GLOW, 0.106, 0.02, 10, 26, {
        pos: [0, -0.555, 0],
        rot: [Math.PI / 2, 0, 0],
      })
      pb.addCylinder(MAT_SLOT.PLASMA_GLOW, 0.088, 0.088, 0.025, 22, {
        pos: [0, -0.52, 0],
      })

      // 2) 四瓣式外张重甲散热护罩（还原环太平洋危险流浪者手臂变形成炮的机械分裂感）
      const ps = new RigidPartBuilder()
      const shroudAngles = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]
      for (let k = 0; k < shroudAngles.length; k++) {
        const ang = shroudAngles[k]
        const cx = Math.sin(ang) * 0.155
        const cz = Math.cos(ang) * 0.155
        ps.add(
          k % 2 === 0 ? MAT_SLOT.GUNMETAL_DARK : MAT_SLOT.GUNMETAL_MID,
          plasmaShroudPetal,
          {
            pos: [cx, -0.27, cz],
            rot: [0, ang, 0],
          },
        )
        // 外侧斑驳安全橙警戒条与液压反冲杆
        if (k === 1 || k === 3) {
          ps.addBox(MAT_SLOT.HAZARD_ORANGE, [0.085, 0.12, 0.024], {
            pos: [Math.sin(ang) * 0.184, -0.24, Math.cos(ang) * 0.184],
            rot: [0, ang, 0],
          })
        }
        ps.addHydraulicActuator(
          [Math.sin(ang) * 0.13, 0.02, Math.cos(ang) * 0.13],
          [Math.sin(ang) * 0.16, -0.34, Math.cos(ang) * 0.16],
          0.02,
        )
      }

      if (side === -1) {
        handL = hbHand.build()
        plasmaBarrelL = pb.build()
        plasmaShroudL = ps.build()
      } else {
        handR = hbHand.build()
        plasmaBarrelR = pb.build()
        plasmaShroudR = ps.build()
      }
    }

    // Weapon_L / Weapon_R（坐标原点与 MechModel 动态组 [side * 1.45, 0.12, 0.1] 严格对齐）
    {
      const wx = side * 1.45
      const wy = 0.12
      const wz = 0.1
      const b = new RigidPartBuilder()
      b.add(MAT_SLOT.GUNMETAL_HEAVY, weaponPodBase, {
        pos: [wx, wy, wz],
        rot: [-0.24, Math.PI / 2, 0],
      })
      for (const rz of [-0.075, 0.075]) {
        b.addBox(MAT_SLOT.MACHINED_SILVER, [0.03, 0.66, 0.028], {
          pos: [wx + side * 0.05, wy - 0.02, wz + rz],
          rot: [-0.24, 0, 0],
        })
      }
      staticParts[wpId] = b.build()

      const cb = new RigidPartBuilder()
      for (const cy of [-0.18, 0.16]) {
        cb.addBox(MAT_SLOT.HAZARD_ORANGE, [0.042, 0.075, 0.21], {
          pos: [side * 0.06, cy, 0],
        })
      }

      const hb = new RigidPartBuilder()
      hb.add(MAT_SLOT.GUNMETAL_MID, impactRamGeo, {
        pos: [side * 0.065, 0, 0],
        rot: [0, Math.PI / 2, 0],
      })
      hb.addBox(MAT_SLOT.MACHINED_SILVER, [0.11, 0.065, 0.21], {
        pos: [side * 0.07, -0.19, 0],
      })
      for (const pz of [-0.06, 0.06]) {
        hb.addCylinder(MAT_SLOT.COPPER_HYDRAULIC, 0.024, 0.024, 0.22, 12, {
          pos: [side * 0.065, 0.2, pz],
        })
      }

      const bb = new RigidPartBuilder()
      bb.add(MAT_SLOT.BLADE_EDGE, bladeMainGeo, {
        pos: [side * 0.045, -0.02, 0.04],
        rot: [0, Math.PI / 2, 0],
      })
      bb.add(MAT_SLOT.MACHINED_SILVER, bladeSubGeo, {
        pos: [side * 0.045, 0.02, -0.045],
        rot: [0, Math.PI / 2, 0],
      })

      if (side === -1) {
        weaponClampL = cb.build()
        weaponHammerL = hb.build()
        weaponBladeL = bb.build()
      } else {
        weaponClampR = cb.build()
        weaponHammerR = hb.build()
        weaponBladeR = bb.build()
      }
    }
  }

  // =========================================================================
  // 5. BACK（背部承重桁架 + 中央散热脊柱塔 + 两台对称大型竖直动力推进器）
  // =========================================================================
  {
    const b = new RigidPartBuilder()
    b.addBox(MAT_SLOT.INNER_FRAME, [0.92, 1.0, 0.28], {
      pos: [0, 1.06, -0.42],
      aoMultiplier: 0.8,
    })
    for (const side of [-1, 1] as const) {
      b.addBox(MAT_SLOT.GUNMETAL_HEAVY, [0.26, 0.3, 0.28], {
        pos: [side * 0.4, 1.24, -0.5],
      })
      b.addHydraulicActuator(
        [side * 0.34, 0.74, -0.46],
        [side * 0.17, 0.12, -0.35],
        0.035,
      )
      b.addHydraulicHose(
        [
          [side * 0.42, 0.82, -0.52],
          [side * 0.3, 0.46, -0.46],
          [side * 0.15, 0.14, -0.36],
        ],
        0.024,
      )
    }
    staticParts.Back_Frame = b.build()
  }

  {
    const b = new RigidPartBuilder()
    b.addBox(MAT_SLOT.GUNMETAL_DARK, [0.28, 1.08, 0.26], {
      pos: [0, 1.15, -0.56],
    })
    b.addBox(MAT_SLOT.GUNMETAL_MID, [0.22, 0.22, 0.2], {
      pos: [0, 1.64, -0.56],
      rot: [0.22, 0, 0],
    })
    for (let i = 0; i < 10; i++) {
      const fy = 1.54 - i * 0.092
      b.addBox(
        i % 2 === 0 ? MAT_SLOT.MACHINED_SILVER : MAT_SLOT.GUNMETAL_HEAVY,
        [0.22, 0.036, 0.11],
        {
          pos: [0, fy, -0.69],
          rot: [0.18, 0, 0],
        },
      )
    }
    for (const px of [-0.11, 0.11]) {
      b.addCylinder(MAT_SLOT.CHROME_PISTON, 0.022, 0.022, 0.94, 10, {
        pos: [px, 1.14, -0.65],
      })
    }
    staticParts.Cooling_System = b.build()
  }

  for (const side of [-1, 1] as const) {
    const thId: JgrPartId = side === -1 ? 'Thruster_L' : 'Thruster_R'
    const b = new RigidPartBuilder()
    const tx = side * 0.46
    const ty = 1.15
    const tz = -0.65

    b.add(MAT_SLOT.GUNMETAL_DARK, thrusterBodyHull, {
      pos: [tx, ty, tz],
      rot: [0.08, side * 0.05, side * -0.04],
    })
    b.add(MAT_SLOT.GUNMETAL_MID, thrusterArmorCowl, {
      pos: [tx, ty + 0.11, tz - 0.27],
      rot: [0.08, side * 0.05, side * -0.04],
    })
    b.addBox(MAT_SLOT.DARK_VENT, [0.24, 0.15, 0.045], {
      pos: [tx, ty + 0.42, tz - 0.31],
      rot: [0.12, 0, 0],
    })
    b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.075, 0.26, 0.16], {
      pos: [tx + side * 0.21, ty + 0.2, tz - 0.19],
      rot: [0.08, 0, side * -0.06],
    })
    b.addHydraulicHose(
      [
        [tx + side * 0.25, ty + 0.32, tz + 0.05],
        [tx + side * 0.27, ty, tz + 0.02],
        [tx + side * 0.21, ty - 0.32, tz - 0.05],
      ],
      0.024,
    )

    const nx = tx
    const ny = 0.72
    const nz = -0.79
    const pitch = 0.52
    b.add(MAT_SLOT.GUNMETAL_HEAVY, thrusterBell, {
      pos: [nx, ny, nz],
      rot: [pitch, 0, 0],
    })
    b.addTorus(MAT_SLOT.MACHINED_SILVER, 0.23, 0.026, 10, 28, {
      pos: [nx, ny - Math.sin(pitch) * 0.05, nz - Math.cos(pitch) * 0.05],
      rot: [pitch, 0, 0],
    })
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4
      b.addBox(MAT_SLOT.INNER_FRAME, [0.065, 0.038, 0.2], {
        pos: [
          nx + Math.cos(ang) * 0.255,
          ny + Math.sin(ang) * 0.21 - 0.06,
          nz - 0.11,
        ],
        rot: [pitch, 0, ang],
      })
    }
    b.addTorus(MAT_SLOT.REACTOR_RING, 0.16, 0.03, 10, 24, {
      pos: [nx, ny - Math.sin(pitch) * 0.14, nz - Math.cos(pitch) * 0.14],
      rot: [pitch, 0, 0],
    })
    b.addCylinder(MAT_SLOT.THRUSTER_GLOW, 0.155, 0.155, 0.038, 24, {
      pos: [nx, ny - Math.sin(pitch) * 0.18, nz - Math.cos(pitch) * 0.18],
      rot: [Math.PI / 2 + pitch, 0, 0],
    })
    b.addCylinder(MAT_SLOT.INNER_FRAME, 0.05, 0.065, 0.075, 14, {
      pos: [nx, ny - Math.sin(pitch) * 0.17, nz - Math.cos(pitch) * 0.17],
      rot: [Math.PI / 2 + pitch, 0, 0],
    })

    staticParts[thId] = b.build()
  }

  // =========================================================================
  // 6. LEGS（紧凑咬合髋甲 + 粗壮股甲 + 前突攻城膝盾与圆形转轴鼓 + 钟形重小腿 + 接地三趾战靴）
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const thgId: JgrPartId = side === -1 ? 'Thigh_L' : 'Thigh_R'
    const kneId: JgrPartId = side === -1 ? 'Knee_L' : 'Knee_R'
    const shnId: JgrPartId = side === -1 ? 'Shin_L' : 'Shin_R'
    const fotId: JgrPartId = side === -1 ? 'Foot_L' : 'Foot_R'

    {
      const b = new RigidPartBuilder()
      b.add(MAT_SLOT.GUNMETAL_MID, hipTassetFront, {
        pos: [side * 0.34, -0.22, 0.36],
        rot: [0.12, side * -0.18, side * -0.08],
        scale: [side, 1, 1],
      })
      b.add(MAT_SLOT.GUNMETAL_DARK, hipPodSide, {
        pos: [side * 0.7, -0.18, 0.02],
        rot: [0, 0, side * -0.16],
      })
      b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.035, 0.18, 0.16], {
        pos: [side * 0.8, -0.14, 0.06],
        rot: [0, 0, side * -0.16],
      })

      const lx = side * 0.49
      b.addCylinder(MAT_SLOT.INNER_FRAME, 0.19, 0.17, 0.94, 16, {
        pos: [lx, -0.64, 0],
        rot: [0, 0, side * 0.04],
        aoMultiplier: 0.82,
      })
      b.add(MAT_SLOT.GUNMETAL_DARK, thighHull, {
        pos: [lx, -0.64, 0.02],
        rot: [0, side * 0.06, side * 0.04],
      })
      b.add(MAT_SLOT.GUNMETAL_MID, thighOuterArmor, {
        pos: [lx + side * 0.29, -0.62, 0.04],
        rot: [0, Math.PI / 2, side * 0.04],
        scale: [1, 1, side],
      })
      b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.035, 0.2, 0.13], {
        pos: [lx + side * 0.345, -0.56, 0.08],
        rot: [0, 0, side * 0.04],
      })
      b.addHydraulicActuator(
        [lx - side * 0.15, -0.24, 0.19],
        [lx - side * 0.13, -0.96, 0.21],
        0.036,
      )
      staticParts[thgId] = b.build()
    }

    {
      const b = new RigidPartBuilder()
      const kx = side * 0.52
      const ky = -1.16
      b.addRotaryJointDrum([kx, ky, 0], 0.24, 0.58, 'x')
      b.addHydraulicActuator(
        [kx - 0.095, ky + 0.22, -0.21],
        [kx - 0.095, ky - 0.26, -0.25],
        0.035,
      )
      b.addHydraulicActuator(
        [kx + 0.095, ky + 0.22, -0.21],
        [kx + 0.095, ky - 0.26, -0.25],
        0.035,
      )
      b.add(MAT_SLOT.GUNMETAL_MID, kneeBastionMain, {
        pos: [kx, ky + 0.05, 0.3],
        rot: [-0.14, side * 0.06, 0],
      })
      b.addBox(MAT_SLOT.GUNMETAL_DARK, [0.32, 0.2, 0.13], {
        pos: [kx, ky - 0.16, 0.33],
        rot: [0.16, side * 0.06, 0],
      })
      b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.16, 0.06, 0.045], {
        pos: [kx + side * 0.05, ky + 0.18, 0.39],
        rot: [-0.14, side * 0.06, 0],
      })
      staticParts[kneId] = b.build()
    }

    {
      const b = new RigidPartBuilder()
      const sx = side * 0.55
      const sy = -1.72
      b.addCylinder(MAT_SLOT.INNER_FRAME, 0.18, 0.16, 0.92, 16, {
        pos: [sx, sy, -0.02],
        rot: [0, 0, side * 0.03],
        aoMultiplier: 0.82,
      })
      b.add(MAT_SLOT.GUNMETAL_DARK, shinBellHull, {
        pos: [sx, sy, 0],
        rot: [0, side * 0.07, side * 0.03],
      })
      b.add(MAT_SLOT.GUNMETAL_MID, shinGreaveFront, {
        pos: [sx, sy, 0.3],
        rot: [0.06, side * 0.07, side * 0.03],
      })
      b.add(MAT_SLOT.GUNMETAL_MID, shinLateralPod, {
        pos: [sx + side * 0.31, sy - 0.06, 0.02],
        rot: [0, 0, side * -0.08],
      })
      b.addRotaryJointDrum([sx + side * 0.36, sy - 0.14, -0.02], 0.13, 0.16, 'x')
      b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.035, 0.2, 0.15], {
        pos: [sx + side * 0.42, sy - 0.02, 0.06],
        rot: [0, 0, side * -0.08],
      })
      b.addBox(MAT_SLOT.GUNMETAL_HEAVY, [0.13, 0.54, 0.46], {
        pos: [sx - side * 0.26, sy - 0.08, 0],
      })
      b.addBox(MAT_SLOT.GUNMETAL_MID, [0.44, 0.36, 0.22], {
        pos: [sx, sy + 0.18, -0.29],
        rot: [-0.18, 0, 0],
      })
      for (const ax of [-0.1, 0.1]) {
        b.addHydraulicActuator(
          [sx + ax, sy + 0.04, -0.31],
          [sx + ax, sy - 0.46, -0.33],
          0.036,
        )
      }
      b.addHydraulicHose(
        [
          [sx, sy + 0.12, -0.35],
          [sx, sy - 0.18, -0.39],
          [sx, sy - 0.44, -0.35],
        ],
        0.024,
      )
      staticParts[shnId] = b.build()
    }

    {
      // 重塑战靴：厚重工业 × 高达式楔形重装足部（自然外八字英雄站姿、紧凑协调比例、悬浮踝甲、分离式后跟足弓）
      const b = new RigidPartBuilder()
      const fx = side * 0.56
      const stanceY = side * 0.1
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

      // 裸露镀铬踝关节球轴 + 双侧旋转阻尼轴鼓
      b.addSphere(MAT_SLOT.CHROME_PISTON, 0.125, 16, { pos: fPos(0, -2.14, 0) })
      b.addCylinder(MAT_SLOT.INNER_FRAME, 0.12, 0.135, 0.14, 16, {
        pos: fPos(0, -2.18, -0.01),
        aoMultiplier: 0.8,
      })
      b.addRotaryJointDrum(fPos(0, -2.14, 0), 0.105, 0.45, 'x')

      // 高达式三面悬浮护踝装甲（前盾 + 左右护翼，饱满包裹脚踝机械球轴）
      b.add(MAT_SLOT.GUNMETAL_MID, ankleGuardPlate, {
        pos: fPos(0, -2.07, 0.22),
        rot: [-0.28, stanceY, 0],
      })
      for (const aSide of [-1, 1] as const) {
        b.add(MAT_SLOT.GUNMETAL_DARK, ankleGuardPlate, {
          pos: fPos(aSide * 0.25, -2.09, 0.01),
          rot: [0, stanceY + Math.PI / 2, aSide * 0.14],
          scale: [0.88, 0.92, 1],
        })
      }

      // 中足承重装甲底盘
      b.add(MAT_SLOT.GUNMETAL_HEAVY, midfootHull, {
        pos: fPos(0, -2.415, 0),
        rot: [0, stanceY, 0],
      })
      // 斜切流线脚背主甲 + 警示橙标志板
      b.add(MAT_SLOT.GUNMETAL_MID, instepPlate, {
        pos: fPos(0, -2.205, 0.21),
        rot: [-0.62, stanceY, 0],
      })
      b.addBox(MAT_SLOT.HAZARD_ORANGE, [0.16, 0.03, 0.088], {
        pos: fPos(0, -2.205, 0.28),
        rot: [-0.56, stanceY, 0],
      })
      // 一体化高达重装脚尖楔块（彻底摒弃奇怪的三叉鸭掌，坡面整洁齐平）
      b.add(MAT_SLOT.GUNMETAL_MID, toeCapHull, {
        pos: fPos(0, -2.415, 0),
        rot: [0, stanceY, 0],
      })
      // 贴合脚尖斜面的齐平中央装甲脊与前端护趾防撞钢条
      b.addBox(MAT_SLOT.GUNMETAL_DARK, [0.068, 0.032, 0.22], {
        pos: fPos(0, -2.275, 0.395),
        rot: [0.42, stanceY, 0],
      })
      b.addBox(MAT_SLOT.GUNMETAL_HEAVY, [0.34, 0.05, 0.055], {
        pos: fPos(0, -2.365, 0.545),
        rot: [0, stanceY, 0],
      })
      // 分离式重钢后跟配重块（与前掌间保留经典高达足弓机械凹槽）
      b.add(MAT_SLOT.GUNMETAL_DARK, heelHull, {
        pos: fPos(0, -2.415, 0),
        rot: [0, stanceY, 0],
      })
      b.addBox(MAT_SLOT.GUNMETAL_HEAVY, [0.36, 0.1, 0.12], {
        pos: fPos(0, -2.335, -0.39),
        rot: [0, stanceY, 0],
      })
      // 后跟双联短程承重液压缓冲缸
      for (const hx of [-0.11, 0.11]) {
        b.addHydraulicActuator(
          fPos(hx, -2.14, -0.15),
          fPos(hx, -2.32, -0.34),
          0.026,
        )
      }

      // 高抓地力前后分段式重钢鞋底垫板（严格贴合地面 y = -2.415，足底仰视整洁精密）
      b.addBox(MAT_SLOT.INNER_FRAME, [0.51, 0.04, 0.48], {
        pos: fPos(0, -2.395, 0.31),
        rot: [0, stanceY, 0],
        aoMultiplier: 0.8,
      })
      b.addBox(MAT_SLOT.INNER_FRAME, [0.46, 0.04, 0.28], {
        pos: fPos(0, -2.395, -0.27),
        rot: [0, stanceY, 0],
        aoMultiplier: 0.8,
      })
      b.addCylinder(MAT_SLOT.MACHINED_SILVER, 0.105, 0.105, 0.02, 18, {
        pos: fPos(0, -2.41, 0.26),
        aoMultiplier: 0.88,
      })
      b.addCylinder(MAT_SLOT.MACHINED_SILVER, 0.085, 0.085, 0.02, 16, {
        pos: fPos(0, -2.41, -0.26),
        aoMultiplier: 0.88,
      })

      staticParts[fotId] = b.build()
    }
  }

  tempDisposables.forEach((g) => g.dispose())

  const allBuilt: THREE.BufferGeometry[] = [
    ...Object.values(staticParts),
    coreRotor,
    handL,
    handR,
    plasmaBarrelL,
    plasmaBarrelR,
    plasmaShroudL,
    plasmaShroudR,
    weaponHammerL,
    weaponHammerR,
    weaponBladeL,
    weaponBladeR,
    weaponClampL,
    weaponClampR,
  ]

  for (const g of allBuilt) {
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals()
    }
  }

  return {
    staticParts,
    coreRotor,
    handL,
    handR,
    plasmaBarrelL,
    plasmaBarrelR,
    plasmaShroudL,
    plasmaShroudR,
    weaponHammerL,
    weaponHammerR,
    weaponBladeL,
    weaponBladeR,
    weaponClampL,
    weaponClampR,
    dispose: () => {
      allBuilt.forEach((g) => g.dispose())
    },
  }
}

export { prepareHardSurfaceGeo }
