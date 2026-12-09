import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Bvh } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import { createCompiledJgr001Assemblies } from '../utils/jaegerGeometries'
import {
  createJaegerMaterials,
  getFeatureEdges,
  hasFeatureEdges,
  setCutawayMode,
  updateGlowVisuals,
} from '../utils/jaegerMaterials'
import { CAMERA_PRESETS, type CameraPresetId } from '../assemblyConfig'
import {
  ALL_JGR_PART_IDS,
  JGR_PART_CATALOG,
  type ActionShowcaseMode,
  type JgrPartId,
  type MeleeWeaponMode,
} from '../data/jgr001Catalog'

export interface BootSceneRef {
  current: {
    progress: number
    active: boolean
  }
}

export interface CustomCameraTarget {
  position: [number, number, number]
  target: [number, number, number]
  trigger: number
}

export interface MechModelProps {
  bootDone: boolean
  bootSceneRef: BootSceneRef
  orbitRef: React.RefObject<OrbitControlsImpl | null>
  activePreset: CameraPresetId | null
  presetTrigger: number
  customCameraTarget: CustomCameraTarget | null
  exploded: boolean
  cutaway: boolean
  wireframeMode: boolean
  showcase: boolean
  weaponMode: MeleeWeaponMode
  actionMode: ActionShowcaseMode
  hoveredPart: JgrPartId | null
  selectedPart: JgrPartId | null
  hiddenParts: ReadonlySet<JgrPartId>
  onHoverPart: (id: JgrPartId | null) => void
  onSelectPart: (id: JgrPartId | null) => void
  fpsElementRef: React.RefObject<HTMLSpanElement | null>
  frameTimeElementRef?: React.RefObject<HTMLSpanElement | null>
  onFirstFrame: () => void
}

const FLOOR_Y = -2.42
const _camPos = new THREE.Vector3()
const _camLook = new THREE.Vector3()
const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {}

// 严格对齐机械转轴的世界坐标枢轴（当关节转角全为 0 时，+P 与 -P 精确抵消，零误差还原 29 部件基准坐标）
const PIVOTS = {
  waist: [0, 0.32, 0] as const,
  head: [0, 1.56, 0] as const,
  shoulderL: [-1.02, 1.3, 0] as const,
  shoulderR: [1.02, 1.3, 0] as const,
  elbowL: [-1.14, 0.54, 0.01] as const,
  elbowR: [1.14, 0.54, 0.01] as const,
  hipL: [-0.49, -0.22, 0] as const,
  hipR: [0.49, -0.22, 0] as const,
  kneeL: [-0.52, -1.16, 0] as const,
  kneeR: [0.52, -1.16, 0] as const,
  ankleL: [-0.56, -2.14, 0] as const,
  ankleR: [0.56, -2.14, 0] as const,
}

interface JointPoseTarget {
  bodyY: number
  bodyZ: number
  bodyRx: number
  waistRx: number
  waistRy: number
  waistRz: number
  headRx: number
  headRy: number
  armLRx: number
  armLRy: number
  armLRz: number
  elbowLRx: number
  armRRx: number
  armRRy: number
  armRRz: number
  elbowRRx: number
  hipLRx: number
  hipLRz: number
  kneeLRx: number
  ankleLRx: number
  hipRRx: number
  hipRRz: number
  kneeRRx: number
  ankleRRx: number
  plasmaChargeL: number
  plasmaFireL: number
  plasmaChargeR: number
  plasmaFireR: number
  thrustBoost: number
}

const ZERO_POSE: JointPoseTarget = {
  bodyY: 0,
  bodyZ: 0,
  bodyRx: 0,
  waistRx: 0,
  waistRy: 0,
  waistRz: 0,
  headRx: 0,
  headRy: 0,
  armLRx: 0,
  armLRy: 0,
  armLRz: 0,
  elbowLRx: 0,
  armRRx: 0,
  armRRy: 0,
  armRRz: 0,
  elbowRRx: 0,
  hipLRx: 0,
  hipLRz: 0,
  kneeLRx: 0,
  ankleLRx: 0,
  hipRRx: 0,
  hipRRz: 0,
  kneeRRx: 0,
  ankleRRx: 0,
  plasmaChargeL: 0,
  plasmaFireL: 0,
  plasmaChargeR: 0,
  plasmaFireR: 0,
  thrustBoost: 0,
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1e-6))
  return t * t * (3 - 2 * t)
}

function smoothHydraulicEaseOut(t: number): number {
  const inv = 1 - clamp01(t)
  return 1 - inv * inv * inv
}

function lerpEuler(
  obj: THREE.Object3D | null,
  rx: number,
  ry: number,
  rz: number,
  alpha: number,
) {
  if (!obj) return
  obj.rotation.x = THREE.MathUtils.lerp(obj.rotation.x, rx, alpha)
  obj.rotation.y = THREE.MathUtils.lerp(obj.rotation.y, ry, alpha)
  obj.rotation.z = THREE.MathUtils.lerp(obj.rotation.z, rz, alpha)
}

/**
 * 实时计算 6 种动作展示的关节目标角（严格保证落地动作下双足贴地，绝不悬浮/穿地）
 */
function evaluateActionPose(
  mode: ActionShowcaseMode,
  t: number,
  out: JointPoseTarget,
) {
  Object.assign(out, ZERO_POSE)
  if (mode === 'standby') return

  if (mode === 'combat') {
    const breath = Math.sin(t * 2.1)
    const scan = Math.sin(t * 0.95)
    const crouch = 0.24 + 0.025 * breath
    out.bodyY = -1.92 * (1 - Math.cos(crouch))
    out.waistRx = 0.06 + 0.015 * breath
    out.waistRy = 0.24
    out.headRx = 0.06
    out.headRy = -0.22 + scan * 0.16
    // 左臂前置格挡，右臂蓄力备战
    out.armLRx = -0.62 + 0.04 * breath
    out.armLRz = -0.14
    out.elbowLRx = -0.68
    out.armRRx = -0.24 - 0.04 * breath
    out.armRRz = 0.18
    out.elbowRRx = -0.78
    // 稳重格斗下盘（脚踝精确补偿，双靴稳踩地面）
    out.hipLRx = -crouch
    out.hipLRz = -0.05
    out.kneeLRx = crouch * 2
    out.ankleLRx = -crouch
    out.hipRRx = -crouch
    out.hipRRz = 0.05
    out.kneeRRx = crouch * 2
    out.ankleRRx = -crouch
    return
  }

  if (mode === 'plasma_fire') {
    // 进入即快速抬臂锁定水平瞄准，循环 3.2 秒（蓄能聚变 -> 双炮高能等离子束齐射 + 液压后坐 -> 再蓄能）
    const aim = smoothstep(0.0, 0.35, t)
    const cyc = (t % 3.2) / 3.2
    const chargeR =
      smoothstep(0.06, 0.36, cyc) * (1 - smoothstep(0.76, 0.9, cyc))
    const fireR =
      smoothstep(0.36, 0.42, cyc) * (1 - smoothstep(0.72, 0.8, cyc))
    const chargeL =
      smoothstep(0.14, 0.44, cyc) * (1 - smoothstep(0.84, 0.96, cyc))
    const fireL =
      smoothstep(0.44, 0.5, cyc) * (1 - smoothstep(0.8, 0.88, cyc))

    const recoilR = fireR * (0.14 + 0.03 * Math.sin(t * 48))
    const recoilL = fireL * (0.14 + 0.03 * Math.sin(t * 48 + 1.2))
    const jitterR = chargeR * 0.014 * Math.sin(t * 55)
    const jitterL = chargeL * 0.014 * Math.sin(t * 52 + 1)

    const crouch = 0.28 * aim + 0.06 * (fireR + fireL)
    out.bodyY = -1.92 * (1 - Math.cos(crouch))
    out.bodyZ = -0.06 * (fireR + fireL)
    out.waistRx = 0.05 * aim - 0.07 * (fireR + fireL)
    out.waistRy = (-0.2 + 0.14 * fireR - 0.12 * fireL) * aim
    out.headRx = 0.05 * aim
    out.headRy = -out.waistRy * 0.85

    // 双臂主/副离子炮平举锁定正前方（-1.33 + 固有 -0.24 = -1.57 精确水平瞄准！）
    out.armRRx = -1.33 * aim + recoilR + jitterR
    out.armRRy = -0.05 * aim
    out.armRRz = 0.1 * aim
    out.elbowRRx = 0.06 * aim - recoilR * 0.4

    out.armLRx = -1.29 * aim + recoilL + jitterL
    out.armLRy = 0.06 * aim
    out.armLRz = -0.12 * aim
    out.elbowLRx = 0.05 * aim - recoilL * 0.4

    out.hipLRx = -crouch
    out.hipLRz = -0.06 * aim
    out.kneeLRx = crouch * 2
    out.ankleLRx = -crouch
    out.hipRRx = -crouch
    out.hipRRz = 0.06 * aim
    out.kneeRRx = crouch * 2
    out.ankleRRx = -crouch

    out.plasmaChargeR = Math.max(chargeR, fireR)
    out.plasmaFireR = fireR
    out.plasmaChargeL = Math.max(chargeL, fireL)
    out.plasmaFireL = fireL
    out.thrustBoost = (fireR + fireL) * 0.42
    return
  }

  if (mode === 'heavy_punch') {
    // 3.6 秒火箭肘击重拳连击：蓄力拉肩 -> 推进器点火 -> 右重直拳 -> 左上勾拳
    const cyc = (t % 3.6) / 3.6
    const rightWind = smoothstep(0.0, 0.18, cyc) * (1 - smoothstep(0.2, 0.32, cyc))
    const rightStrike =
      smoothstep(0.2, 0.32, cyc) * (1 - smoothstep(0.42, 0.54, cyc))
    const leftWind =
      smoothstep(0.48, 0.64, cyc) * (1 - smoothstep(0.66, 0.78, cyc))
    const leftStrike =
      smoothstep(0.66, 0.78, cyc) * (1 - smoothstep(0.88, 0.98, cyc))

    const crouch = 0.28 + 0.06 * (rightWind + leftWind)
    out.bodyY = -1.92 * (1 - Math.cos(crouch))
    out.bodyZ = 0.12 * (rightStrike + leftStrike) - 0.06 * (rightWind + leftWind)
    out.waistRx = 0.08 + 0.1 * (rightStrike + leftStrike)
    out.waistRy =
      0.34 * rightWind -
      0.42 * rightStrike -
      0.32 * leftWind +
      0.4 * leftStrike
    out.headRx = 0.04
    out.headRy = -out.waistRy * 0.82

    // 右臂：蓄力后拉 -> 直线暴击重拳
    out.armRRx = -0.35 + 0.55 * rightWind - 1.05 * rightStrike
    out.armRRz = 0.22 + 0.14 * rightWind - 0.1 * rightStrike
    out.elbowRRx = -0.82 - 0.32 * rightWind + 0.72 * rightStrike

    // 左臂：护胸 -> 蓄力 -> 爆裂重拳
    out.armLRx = -0.45 + 0.52 * leftWind - 0.96 * leftStrike
    out.armLRz = -0.22 - 0.14 * leftWind + 0.1 * leftStrike
    out.elbowLRx = -0.85 - 0.3 * leftWind + 0.66 * leftStrike

    out.hipLRx = -crouch
    out.hipLRz = -0.06
    out.kneeLRx = crouch * 2
    out.ankleLRx = -crouch
    out.hipRRx = -crouch
    out.hipRRz = 0.06
    out.kneeRRx = crouch * 2
    out.ankleRRx = -crouch
    out.thrustBoost = Math.max(rightStrike, leftStrike) * 0.9
    return
  }

  if (mode === 'blade_slash') {
    // 3.8 秒高达式热能双刃斩击：双刃交叉护胸 -> 外展横扫双斩 -> 交替斜劈
    const cyc = (t % 3.8) / 3.8
    const crossGuard =
      smoothstep(0.0, 0.22, cyc) * (1 - smoothstep(0.26, 0.38, cyc))
    const twinSweep =
      smoothstep(0.26, 0.4, cyc) * (1 - smoothstep(0.56, 0.68, cyc))
    const diagSlash =
      smoothstep(0.64, 0.78, cyc) * (1 - smoothstep(0.88, 1.0, cyc))

    const crouch = 0.26 + 0.06 * twinSweep + 0.04 * diagSlash
    out.bodyY = -1.92 * (1 - Math.cos(crouch))
    out.bodyZ = 0.08 * twinSweep
    out.waistRx = 0.1 + 0.08 * twinSweep
    out.waistRy = -0.34 * diagSlash + 0.12 * Math.sin(t * 2.2) * (1 - diagSlash)
    out.headRx = 0.08
    out.headRy = -out.waistRy * 0.78

    // 左刃臂
    out.armLRx = -0.85 * crossGuard - 0.75 * twinSweep - 0.3 * diagSlash - 0.25
    out.armLRz = 0.28 * crossGuard - 0.78 * twinSweep - 0.32 * diagSlash - 0.15
    out.elbowLRx = -0.92 * crossGuard - 0.22 * twinSweep - 0.45

    // 右刃臂
    out.armRRx = -0.92 * crossGuard - 0.75 * twinSweep - 1.15 * diagSlash - 0.25
    out.armRRz = -0.28 * crossGuard + 0.78 * twinSweep + 0.42 * diagSlash + 0.15
    out.elbowRRx = -0.92 * crossGuard - 0.22 * twinSweep - 0.35

    out.hipLRx = -crouch
    out.hipLRz = -0.07
    out.kneeLRx = crouch * 2
    out.ankleLRx = -crouch
    out.hipRRx = -crouch
    out.hipRRz = 0.07
    out.kneeRRx = crouch * 2
    out.ankleRRx = -crouch
    out.thrustBoost = (twinSweep + diagSlash) * 0.55
    return
  }

  if (mode === 'overdrive') {
    // 推进过载悬停：双主推进器满载喷焰，机体腾空并摆出高达 Seed 式滞空突击姿态
    const hover = Math.sin(t * 2.6)
    const sway = Math.sin(t * 1.3)
    out.bodyY = 0.46 + 0.085 * hover
    out.bodyZ = 0.06 * Math.cos(t * 1.8)
    out.bodyRx = 0.16 + 0.025 * hover
    out.waistRx = 0.06
    out.waistRy = 0.12 * sway
    out.headRx = -0.18
    out.headRy = -0.1 * sway
    // 双臂向后翼展张开
    out.armLRx = 0.28 + 0.06 * hover
    out.armLRz = -0.44
    out.elbowLRx = -0.42
    out.armRRx = 0.28 + 0.06 * hover
    out.armRRz = 0.44
    out.elbowRRx = -0.42
    // 双腿滞空前后交错弯曲，脚尖自然下垂
    out.hipLRx = -0.34
    out.hipLRz = -0.12
    out.kneeLRx = 0.72
    out.ankleLRx = 0.34
    out.hipRRx = 0.14
    out.hipRRz = 0.12
    out.kneeRRx = 0.42
    out.ankleRRx = 0.42
    out.thrustBoost = 1.0
  }
}

export function MechModel({
  bootDone,
  bootSceneRef,
  orbitRef,
  activePreset,
  presetTrigger,
  customCameraTarget,
  exploded,
  cutaway,
  wireframeMode,
  showcase,
  weaponMode,
  actionMode,
  hoveredPart,
  selectedPart,
  hiddenParts,
  onHoverPart,
  onSelectPart,
  fpsElementRef,
  frameTimeElementRef,
  onFirstFrame,
}: MechModelProps) {
  const { camera, gl, scene } = useThree()
  const prewarmedRef = useRef(false)
  const explodeRef = useRef(0)
  const bladeMorphRef = useRef(0)
  const plasmaMorphRef = useRef(0)
  const actionTimeRef = useRef(0)
  const lastActionModeRef = useRef<ActionShowcaseMode>(actionMode)
  const poseTargetRef = useRef<JointPoseTarget>({ ...ZERO_POSE })
  const edgeWarmIdxRef = useRef(0)

  const assemblies = useMemo(() => createCompiledJgr001Assemblies(), [])
  const mats = useMemo(() => createJaegerMaterials(), [])

  // 共享能量特效轻量化母模（零纹理、零光照，满帧零开销）
  const fxGeos = useMemo(() => {
    const orb = new THREE.SphereGeometry(0.13, 16, 16)
    const ring = new THREE.TorusGeometry(0.18, 0.018, 8, 28)
    const beamCore = new THREE.CylinderGeometry(0.068, 0.095, 7.0, 14, 1, true)
    const beamHalo = new THREE.CylinderGeometry(0.165, 0.23, 7.0, 16, 1, true)
    const plumeOuter = new THREE.ConeGeometry(0.19, 1.35, 16, 1, true)
    plumeOuter.translate(0, -0.675, 0)
    const plumeInner = new THREE.ConeGeometry(0.095, 0.92, 14, 1, true)
    plumeInner.translate(0, -0.46, 0)
    return {
      orb,
      ring,
      beamCore,
      beamHalo,
      plumeOuter,
      plumeInner,
      dispose: () => {
        orb.dispose()
        ring.dispose()
        beamCore.dispose()
        beamHalo.dispose()
        plumeOuter.dispose()
        plumeInner.dispose()
      },
    }
  }, [])

  // 全部需要支持 120FPS 特征棱线的几何列表（供后台逐帧渐进预热）
  const edgeGeoList = useMemo(
    () => [
      ...ALL_JGR_PART_IDS.map((id) => ({
        key: id,
        geo: assemblies.staticParts[id],
      })),
      { key: 'coreRotor', geo: assemblies.coreRotor },
      { key: 'handL', geo: assemblies.handL },
      { key: 'handR', geo: assemblies.handR },
      { key: 'plasmaBarrelL', geo: assemblies.plasmaBarrelL },
      { key: 'plasmaBarrelR', geo: assemblies.plasmaBarrelR },
      { key: 'plasmaShroudL', geo: assemblies.plasmaShroudL },
      { key: 'plasmaShroudR', geo: assemblies.plasmaShroudR },
      { key: 'weaponClampL', geo: assemblies.weaponClampL },
      { key: 'weaponClampR', geo: assemblies.weaponClampR },
      { key: 'weaponHammerL', geo: assemblies.weaponHammerL },
      { key: 'weaponHammerR', geo: assemblies.weaponHammerR },
      { key: 'weaponBladeL', geo: assemblies.weaponBladeL },
      { key: 'weaponBladeR', geo: assemblies.weaponBladeR },
    ],
    [assemblies],
  )

  useEffect(() => {
    return () => {
      for (const item of edgeGeoList) {
        if (hasFeatureEdges(item.geo)) {
          getFeatureEdges(item.geo).dispose()
        }
      }
      assemblies.dispose()
      fxGeos.dispose()
      mats.dispose()
    }
  }, [assemblies, fxGeos, mats, edgeGeoList])

  useEffect(() => {
    setCutawayMode(mats, cutaway)
  }, [mats, cutaway])

  const partGroupsRef = useRef<Partial<Record<JgrPartId, THREE.Group | null>>>(
    {},
  )
  const partMeshesRef = useRef<Partial<Record<JgrPartId, THREE.Mesh | null>>>(
    {},
  )
  const edgeLinesRef = useRef<Record<string, THREE.LineSegments | null>>({})
  const coreRotorMeshRef = useRef<THREE.Mesh>(null)
  const forearmDynamicMeshesRef = useRef<{
    L: THREE.Mesh[]
    R: THREE.Mesh[]
  }>({ L: [], R: [] })
  const weaponDynamicMeshesRef = useRef<{
    L: THREE.Mesh[]
    R: THREE.Mesh[]
  }>({ L: [], R: [] })

  // 线框切换时，立即补齐尚未在空闲帧预热的特征棱线（零 material.wireframe 卡顿！）
  useEffect(() => {
    if (!wireframeMode) return
    for (const item of edgeGeoList) {
      const line = edgeLinesRef.current[item.key]
      if (line && line.geometry !== getFeatureEdges(item.geo)) {
        line.geometry = getFeatureEdges(item.geo)
      }
    }
  }, [wireframeMode, edgeGeoList])

  // O(1) 单模块材质切换（同时覆盖实体 PBR 模式与 120FPS 蓝图幽灵线框模式！）
  useEffect(() => {
    const baseArr = wireframeMode ? mats.ghostPaletteArray : mats.paletteArray
    const hoverArr = wireframeMode
      ? mats.ghostHoverPaletteArray
      : mats.hoverPaletteArray
    const selectArr = wireframeMode
      ? mats.ghostSelectPaletteArray
      : mats.selectPaletteArray

    for (const id of ALL_JGR_PART_IDS) {
      const mesh = partMeshesRef.current[id]
      if (!mesh) continue
      const isSelected = selectedPart === id
      const isHovered = !isSelected && hoveredPart === id
      const targetPalette = isSelected
        ? selectArr
        : isHovered
          ? hoverArr
          : baseArr

      mesh.material = targetPalette

      if (id === 'Chest_Core' && coreRotorMeshRef.current) {
        coreRotorMeshRef.current.material = targetPalette
      } else if (id === 'Forearm_L') {
        for (const m of forearmDynamicMeshesRef.current.L) {
          if (m) m.material = targetPalette
        }
      } else if (id === 'Forearm_R') {
        for (const m of forearmDynamicMeshesRef.current.R) {
          if (m) m.material = targetPalette
        }
      } else if (id === 'Weapon_L') {
        for (const m of weaponDynamicMeshesRef.current.L) {
          if (m) m.material = targetPalette
        }
      } else if (id === 'Weapon_R') {
        for (const m of weaponDynamicMeshesRef.current.R) {
          if (m) m.material = targetPalette
        }
      }
    }
  }, [hoveredPart, selectedPart, wireframeMode, mats])

  useEffect(() => {
    document.body.style.cursor = bootDone && hoveredPart ? 'pointer' : 'auto'
    return () => {
      document.body.style.cursor = 'auto'
    }
  }, [bootDone, hoveredPart])

  const fpsAccumRef = useRef({ frames: 0, elapsed: 0 })

  const camPresetGoalRef = useRef<{
    active: boolean
    pos: THREE.Vector3
    target: THREE.Vector3
  }>({
    active: false,
    pos: new THREE.Vector3(0, -0.04, 9.6),
    target: new THREE.Vector3(0, -0.08, 0),
  })

  useEffect(() => {
    if (!activePreset) {
      camPresetGoalRef.current.active = false
      return
    }
    const found = CAMERA_PRESETS.find((p) => p.id === activePreset)
    if (!found) return
    camPresetGoalRef.current = {
      active: true,
      pos: new THREE.Vector3(...found.position),
      target: new THREE.Vector3(...found.target),
    }
  }, [activePreset, presetTrigger])

  useEffect(() => {
    if (!customCameraTarget) return
    camPresetGoalRef.current = {
      active: true,
      pos: new THREE.Vector3(...customCameraTarget.position),
      target: new THREE.Vector3(...customCameraTarget.target),
    }
  }, [customCameraTarget])

  // 根与层级关节枢轴 Refs
  const rootRef = useRef<THREE.Group>(null)
  const bodyMotionRef = useRef<THREE.Group>(null)
  const waistJointRef = useRef<THREE.Group>(null)
  const headJointRef = useRef<THREE.Group>(null)
  const shoulderArmorLRef = useRef<THREE.Group>(null)
  const shoulderArmorRRef = useRef<THREE.Group>(null)
  const armLJointRef = useRef<THREE.Group>(null)
  const armRJointRef = useRef<THREE.Group>(null)
  const elbowLJointRef = useRef<THREE.Group>(null)
  const elbowRJointRef = useRef<THREE.Group>(null)
  const hipLJointRef = useRef<THREE.Group>(null)
  const hipRJointRef = useRef<THREE.Group>(null)
  const kneeLJointRef = useRef<THREE.Group>(null)
  const kneeRJointRef = useRef<THREE.Group>(null)
  const ankleLJointRef = useRef<THREE.Group>(null)
  const ankleRJointRef = useRef<THREE.Group>(null)

  // 动态武器与能量特效 Refs
  const turbineRotorGroupRef = useRef<THREE.Group>(null)
  const handGroupLRef = useRef<THREE.Group>(null)
  const handGroupRRef = useRef<THREE.Group>(null)
  const plasmaBarrelGroupLRef = useRef<THREE.Group>(null)
  const plasmaBarrelGroupRRef = useRef<THREE.Group>(null)
  const plasmaShroudGroupLRef = useRef<THREE.Group>(null)
  const plasmaShroudGroupRRef = useRef<THREE.Group>(null)
  const plasmaFxGroupLRef = useRef<THREE.Group>(null)
  const plasmaFxGroupRRef = useRef<THREE.Group>(null)
  const plasmaOrbLRef = useRef<THREE.Mesh>(null)
  const plasmaOrbRRef = useRef<THREE.Mesh>(null)
  const plasmaRingLRef = useRef<THREE.Mesh>(null)
  const plasmaRingRRef = useRef<THREE.Mesh>(null)
  const plasmaBeamLRef = useRef<THREE.Group>(null)
  const plasmaBeamRRef = useRef<THREE.Group>(null)
  const thrusterPlumeLRef = useRef<THREE.Group>(null)
  const thrusterPlumeRRef = useRef<THREE.Group>(null)

  const bladeSlideLRef = useRef<THREE.Group>(null)
  const bladeSlideRRef = useRef<THREE.Group>(null)
  const hammerSlideLRef = useRef<THREE.Group>(null)
  const hammerSlideRRef = useRef<THREE.Group>(null)
  const lockClampLRef = useRef<THREE.Group>(null)
  const lockClampRRef = useRef<THREE.Group>(null)

  const gridRef = useRef<THREE.GridHelper>(null)
  const padRingMatRef = useRef<THREE.MeshBasicMaterial>(null)
  const scanPlaneRef = useRef<THREE.Group>(null)
  const scanRingMatRef = useRef<THREE.MeshBasicMaterial>(null)

  useEffect(() => {
    if (gridRef.current) {
      const mat = gridRef.current.material as THREE.LineBasicMaterial
      mat.transparent = true
      mat.depthWrite = false
      mat.opacity = 0.28
    }
  }, [])

  const bindInteraction = (id: JgrPartId) =>
    bootDone
      ? {
          onPointerOver: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation()
            onHoverPart(id)
          },
          onPointerOut: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation()
            onHoverPart(null)
          },
          onClick: (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation()
            onSelectPart(id)
          },
        }
      : undefined

  useFrame((state, delta) => {
    if (!prewarmedRef.current) {
      prewarmedRef.current = true
      gl.compile(scene, camera)
      onFirstFrame()
    }

    // 0. 后台渐进预热特征棱线缓存（每帧最多 2 个部件，彻底消灭首次点击拓扑线框卡顿）
    if (edgeWarmIdxRef.current < edgeGeoList.length) {
      for (let k = 0; k < 2 && edgeWarmIdxRef.current < edgeGeoList.length; k++) {
        const item = edgeGeoList[edgeWarmIdxRef.current++]
        const line = edgeLinesRef.current[item.key]
        const edges = getFeatureEdges(item.geo)
        if (line && line.geometry !== edges) {
          line.geometry = edges
        }
      }
    }

    // 1. 帧率与单帧耗时更新（零 React setState）
    const fps = fpsAccumRef.current
    fps.frames += 1
    fps.elapsed += delta
    if (fps.elapsed >= 0.4) {
      const currentFps = Math.round(fps.frames / fps.elapsed)
      const msPerFrame = ((fps.elapsed / fps.frames) * 1000).toFixed(1)
      if (fpsElementRef.current) {
        fpsElementRef.current.textContent = `${currentFps} FPS`
      }
      if (frameTimeElementRef?.current) {
        frameTimeElementRef.current.textContent = `${msPerFrame} ms`
      }
      fps.frames = 0
      fps.elapsed = 0
    }

    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const { progress: p, active: isBooting } = bootSceneRef.current

    // 2. 启动正面沉稳机位 / 主控台平滑运镜
    if (isBooting) {
      const k = smoothstep(0.0, 1.0, p)
      _camPos.set(
        0,
        THREE.MathUtils.lerp(-0.22, -0.04, k),
        THREE.MathUtils.lerp(9.1, 9.6, k),
      )
      _camLook.set(0, THREE.MathUtils.lerp(-0.24, -0.08, k), 0)
      camera.position.lerp(_camPos, dt * 4.0)
      camera.lookAt(_camLook)
    } else if (camPresetGoalRef.current.active && orbitRef.current) {
      camera.position.lerp(camPresetGoalRef.current.pos, dt * 6.0)
      orbitRef.current.target.lerp(camPresetGoalRef.current.target, dt * 6.0)
      orbitRef.current.update()
      if (
        camera.position.distanceTo(camPresetGoalRef.current.pos) < 0.025 &&
        orbitRef.current.target.distanceTo(camPresetGoalRef.current.target) <
          0.025
      ) {
        camPresetGoalRef.current.active = false
      }
    }

    // 3. 29 独立部件拼装 + 爆炸拆解 + 独立显隐
    const targetExplode = !isBooting && exploded ? 1 : 0
    explodeRef.current = THREE.MathUtils.lerp(
      explodeRef.current,
      targetExplode,
      dt * 6.0,
    )
    const exp = explodeRef.current

    for (let i = 0; i < ALL_JGR_PART_IDS.length; i++) {
      const id = ALL_JGR_PART_IDS[i]
      const grp = partGroupsRef.current[id]
      if (!grp) continue
      const spec = JGR_PART_CATALOG[id]
      const prog = isBooting
        ? clamp01(
            (p - spec.bootWindow[0]) /
              (spec.bootWindow[1] - spec.bootWindow[0] || 1e-5),
          )
        : 1

      const isHiddenByUser = !isBooting && hiddenParts.has(id)
      if (prog <= 0.001 || isHiddenByUser) {
        grp.visible = false
        continue
      }
      grp.visible = true
      const e = smoothHydraulicEaseOut(prog)
      const inv = 1 - e
      const [bx, by, bz] = spec.bootOffset
      const [ex, ey, ez] = spec.explodeOffset
      grp.position.set(
        bx * inv + ex * exp,
        by * inv + ey * exp,
        bz * inv + ez * exp,
      )
    }

    // 4. 关节层级动作展示动画（启动或爆炸拆解时自动归零）
    if (lastActionModeRef.current !== actionMode) {
      lastActionModeRef.current = actionMode
      actionTimeRef.current = 0
    }
    const effectiveAction: ActionShowcaseMode =
      isBooting || exploded ? 'standby' : actionMode
    if (effectiveAction !== 'standby') {
      actionTimeRef.current += dt
    }
    const pose = poseTargetRef.current
    evaluateActionPose(effectiveAction, actionTimeRef.current, pose)

    const jointAlpha = Math.min(1, dt * 8.5)
    if (bodyMotionRef.current) {
      bodyMotionRef.current.position.y = THREE.MathUtils.lerp(
        bodyMotionRef.current.position.y,
        pose.bodyY,
        jointAlpha,
      )
      bodyMotionRef.current.position.z = THREE.MathUtils.lerp(
        bodyMotionRef.current.position.z,
        pose.bodyZ,
        jointAlpha,
      )
      bodyMotionRef.current.rotation.x = THREE.MathUtils.lerp(
        bodyMotionRef.current.rotation.x,
        pose.bodyRx,
        jointAlpha,
      )
    }
    lerpEuler(
      waistJointRef.current,
      pose.waistRx,
      pose.waistRy,
      pose.waistRz,
      jointAlpha,
    )
    lerpEuler(headJointRef.current, pose.headRx, pose.headRy, 0, jointAlpha)
    // 重型肩甲仅随上臂做约 48% 随动抬升，既气势十足又绝不穿透胸甲
    lerpEuler(
      shoulderArmorLRef.current,
      pose.armLRx * 0.45,
      pose.armLRy * 0.4,
      pose.armLRz * 0.55,
      jointAlpha,
    )
    lerpEuler(
      shoulderArmorRRef.current,
      pose.armRRx * 0.45,
      pose.armRRy * 0.4,
      pose.armRRz * 0.55,
      jointAlpha,
    )
    lerpEuler(
      armLJointRef.current,
      pose.armLRx,
      pose.armLRy,
      pose.armLRz,
      jointAlpha,
    )
    lerpEuler(
      armRJointRef.current,
      pose.armRRx,
      pose.armRRy,
      pose.armRRz,
      jointAlpha,
    )
    lerpEuler(elbowLJointRef.current, pose.elbowLRx, 0, 0, jointAlpha)
    lerpEuler(elbowRJointRef.current, pose.elbowRRx, 0, 0, jointAlpha)
    lerpEuler(
      hipLJointRef.current,
      pose.hipLRx,
      0,
      pose.hipLRz,
      jointAlpha,
    )
    lerpEuler(
      hipRJointRef.current,
      pose.hipRRx,
      0,
      pose.hipRRz,
      jointAlpha,
    )
    lerpEuler(kneeLJointRef.current, pose.kneeLRx, 0, 0, jointAlpha)
    lerpEuler(kneeRJointRef.current, pose.kneeRRx, 0, 0, jointAlpha)
    lerpEuler(ankleLJointRef.current, pose.ankleLRx, 0, 0, jointAlpha)
    lerpEuler(ankleRJointRef.current, pose.ankleRRx, 0, 0, jointAlpha)

    // 5. 三模双臂武器切换：冲击拳 / 伸缩热能刃 / 环太平洋 I-19 变形离子炮
    const targetBlade = weaponMode === 'blade' ? 1 : 0
    const targetPlasma = weaponMode === 'plasma' ? 1 : 0
    bladeMorphRef.current = THREE.MathUtils.lerp(
      bladeMorphRef.current,
      targetBlade,
      dt * 7.5,
    )
    plasmaMorphRef.current = THREE.MathUtils.lerp(
      plasmaMorphRef.current,
      targetPlasma,
      dt * 6.8,
    )
    const bm = bladeMorphRef.current
    const pm = plasmaMorphRef.current

    // 5A. 外侧滑轨武器仓（冲击锤 vs 热能双刃）
    const showBlades = bm > 0.02
    const bladeSlide = THREE.MathUtils.lerp(0.08, -0.52, bm)
    if (bladeSlideLRef.current) {
      bladeSlideLRef.current.visible = showBlades
      bladeSlideLRef.current.position.y = bladeSlide
    }
    if (bladeSlideRRef.current) {
      bladeSlideRRef.current.visible = showBlades
      bladeSlideRRef.current.position.y = bladeSlide
    }
    const retractHammer = Math.max(bm, pm)
    const hammerSlide = THREE.MathUtils.lerp(-0.2, 0.08, retractHammer)
    if (hammerSlideLRef.current) hammerSlideLRef.current.position.y = hammerSlide
    if (hammerSlideRRef.current) hammerSlideRRef.current.position.y = hammerSlide
    const clampSpread = 0.024 * retractHammer
    if (lockClampLRef.current) lockClampLRef.current.position.x = -clampSpread
    if (lockClampRRef.current) lockClampRRef.current.position.x = clampSpread

    // 5B. 腕部变形机械手 ↔ 环太平洋 I-19 等离子炮
    const showHands = pm < 0.72
    const handRetractY = THREE.MathUtils.lerp(0, 0.3, pm)
    const handScale = THREE.MathUtils.lerp(1, 0.62, pm)
    for (const hGrp of [handGroupLRef.current, handGroupRRef.current]) {
      if (!hGrp) continue
      hGrp.visible = showHands
      hGrp.position.y = handRetractY
      hGrp.scale.setScalar(handScale)
    }

    const showPlasma = pm > 0.03
    const barrelSlideY = THREE.MathUtils.lerp(0.44, -0.02, pm)
    const shroudSlideY = THREE.MathUtils.lerp(0.36, -0.02, pm)
    const shroudFlare = THREE.MathUtils.lerp(0.76, 1.04, pm)
    for (const [bGrp, sGrp, fireRecoil] of [
      [
        plasmaBarrelGroupLRef.current,
        plasmaShroudGroupLRef.current,
        pose.plasmaFireL,
      ],
      [
        plasmaBarrelGroupRRef.current,
        plasmaShroudGroupRRef.current,
        pose.plasmaFireR,
      ],
    ] as const) {
      if (bGrp) {
        bGrp.visible = showPlasma
        bGrp.position.y = barrelSlideY + fireRecoil * 0.09
      }
      if (sGrp) {
        sGrp.visible = showPlasma
        sGrp.position.y = shroudSlideY + fireRecoil * 0.04
        sGrp.scale.set(shroudFlare, 1, shroudFlare)
      }
    }

    // 5C. 离子炮蓄能能量球与等离子光束特效
    const updatePlasmaFx = (
      fxGrp: THREE.Group | null,
      orb: THREE.Mesh | null,
      ring: THREE.Mesh | null,
      beam: THREE.Group | null,
      charge: number,
      fire: number,
    ) => {
      const armedIdle =
        !isBooting && weaponMode === 'plasma' && pm > 0.8 ? 0.32 : 0
      const level = Math.max(armedIdle, charge)
      const active = showPlasma && level > 0.04
      if (!fxGrp) return
      fxGrp.visible = active
      if (!active) return

      const flicker = 0.92 + 0.08 * Math.sin(t * 36)
      if (orb) {
        const s = (0.35 + level * 0.95 + fire * 0.4) * flicker
        orb.scale.setScalar(s)
      }
      if (ring) {
        ring.visible = charge > 0.1 || fire > 0.05
        const rs = 0.65 + (charge * 0.7 + fire * 0.6) * (0.85 + 0.15 * Math.sin(t * 28))
        ring.scale.setScalar(rs)
        ring.rotation.z = t * 5.2
      }
      if (beam) {
        beam.visible = fire > 0.04
        if (beam.visible) {
          const beamW = (0.45 + fire * 0.95) * (0.88 + 0.12 * Math.sin(t * 60))
          beam.scale.set(beamW, 0.35 + fire * 0.65, beamW)
        }
      }
    }

    updatePlasmaFx(
      plasmaFxGroupLRef.current,
      plasmaOrbLRef.current,
      plasmaRingLRef.current,
      plasmaBeamLRef.current,
      pose.plasmaChargeL,
      pose.plasmaFireL,
    )
    updatePlasmaFx(
      plasmaFxGroupRRef.current,
      plasmaOrbRRef.current,
      plasmaRingRRef.current,
      plasmaBeamRRef.current,
      pose.plasmaChargeR,
      pose.plasmaFireR,
    )

    const peakPlasmaCharge = Math.max(pose.plasmaChargeL, pose.plasmaChargeR)
    const peakPlasmaFire = Math.max(pose.plasmaFireL, pose.plasmaFireR)

    // 5D. 背部双推进器过载喷焰
    const showPlumes = !isBooting && pose.thrustBoost > 0.05
    const plumeFlicker = 0.72 + 0.16 * Math.sin(t * 42)
    for (const plume of [thrusterPlumeLRef.current, thrusterPlumeRRef.current]) {
      if (!plume) continue
      plume.visible = showPlumes
      if (showPlumes) {
        const lenScale =
          (0.45 + pose.thrustBoost * 0.95) * (0.9 + 0.12 * Math.sin(t * 50))
        plume.scale.set(
          0.7 + pose.thrustBoost * 0.45,
          lenScale,
          0.7 + pose.thrustBoost * 0.45,
        )
      }
    }

    // 6. 炉芯涡轮、光学面罩、等离子线圈与能量尾焰驱动
    const pCoreIgnite = isBooting ? smoothstep(0.56, 0.65, p) : 1
    if (turbineRotorGroupRef.current) {
      const spinSpeed =
        0.35 +
        pCoreIgnite * (4.8 + pose.thrustBoost * 4.5 + peakPlasmaCharge * 3.5)
      turbineRotorGroupRef.current.rotation.z -= dt * spinSpeed
    }
    const pulse =
      p >= 0.9 || !isBooting ? 0.92 + 0.08 * Math.sin(t * 2.8) : 1
    const sensorGlow = isBooting ? smoothstep(0.92, 0.975, p) : 1
    updateGlowVisuals(
      mats,
      pCoreIgnite,
      pulse,
      sensorGlow,
      bm,
      pm,
      peakPlasmaCharge,
      peakPlasmaFire,
      isBooting ? 0 : pose.thrustBoost,
      plumeFlicker,
    )

    // 7. 地面锚环与终场激光校准扫检
    if (padRingMatRef.current) {
      padRingMatRef.current.opacity = isBooting
        ? 0.22 + smoothstep(0.02, 0.14, p) * 0.56
        : 0.76
    }
    const scanSweep = smoothstep(0.955, 0.996, p)
    const showScan = isBooting && p >= 0.955 && p <= 0.997
    if (scanPlaneRef.current) {
      scanPlaneRef.current.visible = showScan
      if (showScan) {
        scanPlaneRef.current.position.y = THREE.MathUtils.lerp(
          2.35,
          -2.38,
          scanSweep,
        )
      }
    }
    if (scanRingMatRef.current) {
      scanRingMatRef.current.opacity = Math.sin(scanSweep * Math.PI) * 0.8
    }

    // 8. 自动巡检 360° 旋转
    if (rootRef.current) {
      if (!isBooting && showcase) {
        rootRef.current.rotation.y += dt * 0.32
      } else {
        rootRef.current.rotation.y = THREE.MathUtils.lerp(
          rootRef.current.rotation.y,
          0,
          dt * 4.5,
        )
      }
    }
  })

  // 渲染单个独立部件节点（带 120FPS 特征棱线叠加层）
  const renderPartNode = (
    id: JgrPartId,
    extraChildren?: React.ReactNode,
  ) => (
    <group
      key={id}
      name={id}
      ref={(node) => {
        partGroupsRef.current[id] = node
      }}
    >
      <mesh
        ref={(node) => {
          partMeshesRef.current[id] = node
        }}
        geometry={assemblies.staticParts[id]}
        material={mats.paletteArray}
        frustumCulled={false}
        {...bindInteraction(id)}
      />
      <lineSegments
        ref={(node) => {
          edgeLinesRef.current[id] = node
        }}
        material={mats.edgeLineMaterial}
        visible={wireframeMode}
        frustumCulled={false}
        raycast={NOOP_RAYCAST}
      />
      {extraChildren}
    </group>
  )

  const renderForearmDynamic = (side: -1 | 1) => {
    const isL = side === -1
    const partId: JgrPartId = isL ? 'Forearm_L' : 'Forearm_R'
    const slotKey = isL ? 'L' : 'R'
    const handGeo = isL ? assemblies.handL : assemblies.handR
    const barrelGeo = isL ? assemblies.plasmaBarrelL : assemblies.plasmaBarrelR
    const shroudGeo = isL ? assemblies.plasmaShroudL : assemblies.plasmaShroudR
    const handKey = isL ? 'handL' : 'handR'
    const barrelKey = isL ? 'plasmaBarrelL' : 'plasmaBarrelR'
    const shroudKey = isL ? 'plasmaShroudL' : 'plasmaShroudR'

    return (
      <group
        position={[side * 1.19, -0.22, 0.19]}
        rotation={[-0.24, 0, side * -0.04]}
      >
        {/* 可收缩高达精密重拳 */}
        <group ref={isL ? handGroupLRef : handGroupRRef}>
          <mesh
            ref={(m) => {
              if (m) forearmDynamicMeshesRef.current[slotKey][0] = m
            }}
            geometry={handGeo}
            material={mats.paletteArray}
            frustumCulled={false}
            {...bindInteraction(partId)}
          />
          <lineSegments
            ref={(node) => {
              edgeLinesRef.current[handKey] = node
            }}
            material={mats.edgeLineMaterial}
            visible={wireframeMode}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          />
        </group>

        {/* 环太平洋 I-19 变形等离子粒子炮核心炮管 */}
        <group
          ref={isL ? plasmaBarrelGroupLRef : plasmaBarrelGroupRRef}
          visible={false}
        >
          <mesh
            ref={(m) => {
              if (m) forearmDynamicMeshesRef.current[slotKey][1] = m
            }}
            geometry={barrelGeo}
            material={mats.paletteArray}
            frustumCulled={false}
            {...bindInteraction(partId)}
          />
          <lineSegments
            ref={(node) => {
              edgeLinesRef.current[barrelKey] = node
            }}
            material={mats.edgeLineMaterial}
            visible={wireframeMode}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          />

          {/* 离子炮炮口蓄能聚变球 + 能量激波环 + 等离子光束 */}
          <group
            ref={isL ? plasmaFxGroupLRef : plasmaFxGroupRRef}
            position={[0, -0.58, 0]}
            visible={false}
          >
            <mesh
              ref={isL ? plasmaOrbLRef : plasmaOrbRRef}
              geometry={fxGeos.orb}
              material={mats.plasmaFxCore}
              raycast={NOOP_RAYCAST}
            />
            <mesh
              ref={isL ? plasmaRingLRef : plasmaRingRRef}
              geometry={fxGeos.ring}
              material={mats.plasmaFxHalo}
              rotation={[Math.PI / 2, 0, 0]}
              raycast={NOOP_RAYCAST}
            />
            <group
              ref={isL ? plasmaBeamLRef : plasmaBeamRRef}
              visible={false}
            >
              <mesh
                position={[0, -3.5, 0]}
                geometry={fxGeos.beamCore}
                material={mats.plasmaFxCore}
                raycast={NOOP_RAYCAST}
              />
              <mesh
                position={[0, -3.5, 0]}
                geometry={fxGeos.beamHalo}
                material={mats.plasmaFxHalo}
                raycast={NOOP_RAYCAST}
              />
            </group>
          </group>
        </group>

        {/* 四瓣分裂重甲散热护罩 */}
        <group
          ref={isL ? plasmaShroudGroupLRef : plasmaShroudGroupRRef}
          visible={false}
        >
          <mesh
            ref={(m) => {
              if (m) forearmDynamicMeshesRef.current[slotKey][2] = m
            }}
            geometry={shroudGeo}
            material={mats.paletteArray}
            frustumCulled={false}
            {...bindInteraction(partId)}
          />
          <lineSegments
            ref={(node) => {
              edgeLinesRef.current[shroudKey] = node
            }}
            material={mats.edgeLineMaterial}
            visible={wireframeMode}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          />
        </group>
      </group>
    )
  }

  const renderWeaponDynamic = (side: -1 | 1) => {
    const isL = side === -1
    const partId: JgrPartId = isL ? 'Weapon_L' : 'Weapon_R'
    const slotKey = isL ? 'L' : 'R'
    return (
      <group position={[side * 1.45, 0.12, 0.1]} rotation={[-0.24, 0, 0]}>
        <group ref={isL ? lockClampLRef : lockClampRRef}>
          <mesh
            ref={(m) => {
              if (m) weaponDynamicMeshesRef.current[slotKey][0] = m
            }}
            geometry={isL ? assemblies.weaponClampL : assemblies.weaponClampR}
            material={mats.paletteArray}
            frustumCulled={false}
            {...bindInteraction(partId)}
          />
          <lineSegments
            ref={(node) => {
              edgeLinesRef.current[isL ? 'weaponClampL' : 'weaponClampR'] = node
            }}
            material={mats.edgeLineMaterial}
            visible={wireframeMode}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          />
        </group>
        <group ref={isL ? hammerSlideLRef : hammerSlideRRef} position={[0, -0.2, 0]}>
          <mesh
            ref={(m) => {
              if (m) weaponDynamicMeshesRef.current[slotKey][1] = m
            }}
            geometry={isL ? assemblies.weaponHammerL : assemblies.weaponHammerR}
            material={mats.paletteArray}
            frustumCulled={false}
            {...bindInteraction(partId)}
          />
          <lineSegments
            ref={(node) => {
              edgeLinesRef.current[isL ? 'weaponHammerL' : 'weaponHammerR'] =
                node
            }}
            material={mats.edgeLineMaterial}
            visible={wireframeMode}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          />
        </group>
        <group
          ref={isL ? bladeSlideLRef : bladeSlideRRef}
          position={[0, 0.08, 0]}
          visible={false}
        >
          <mesh
            ref={(m) => {
              if (m) weaponDynamicMeshesRef.current[slotKey][2] = m
            }}
            geometry={isL ? assemblies.weaponBladeL : assemblies.weaponBladeR}
            material={mats.paletteArray}
            frustumCulled={false}
            {...bindInteraction(partId)}
          />
          <lineSegments
            ref={(node) => {
              edgeLinesRef.current[isL ? 'weaponBladeL' : 'weaponBladeR'] = node
            }}
            material={mats.edgeLineMaterial}
            visible={wireframeMode}
            frustumCulled={false}
            raycast={NOOP_RAYCAST}
          />
        </group>
      </group>
    )
  }

  return (
    <group>
      {/* 均衡高反差工业摄影棚灯光组（配合 THREE.Scene.environment PMREM 天幕反射，呈现清晰深枪灰金属层次） */}
      <ambientLight intensity={0.42} color="#f8fafc" />
      <hemisphereLight
        color="#ffffff"
        groundColor="#64748b"
        intensity={0.85}
      />
      <directionalLight
        position={[-6.0, 10.0, 8.0]}
        intensity={2.75}
        color="#fffbf5"
      />
      <directionalLight
        position={[6.5, 4.0, 7.5]}
        intensity={1.45}
        color="#e2ecfa"
      />
      <directionalLight
        position={[5.0, 6.5, -7.5]}
        intensity={2.0}
        color="#cbe1ff"
      />

      {/* 地面工程基准双环与全透明精密网格（360° 底部仰视零黑板遮挡） */}
      <mesh position={[0, FLOOR_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.86, 1.91, 64]} />
        <meshBasicMaterial
          ref={padRingMatRef}
          color="#d96b1f"
          transparent
          opacity={0.76}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, FLOOR_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.26, 2.28, 64]} />
        <meshBasicMaterial
          color="#94a3b8"
          transparent
          opacity={0.45}
          side={THREE.DoubleSide}
        />
      </mesh>
      <gridHelper
        ref={gridRef}
        args={[22, 44, '#94a3b8', '#cbd5e1']}
        position={[0, FLOOR_Y - 0.004, 0]}
      />

      {/* 全机激光校准环 */}
      <group ref={scanPlaneRef} position={[0, 2.35, 0]} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.65, 1.88, 64]} />
          <meshBasicMaterial
            ref={scanRingMatRef}
            color="#d96b1f"
            transparent
            opacity={0}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* BVH 空间加速 + 精确枢轴层级骨架（所有 29 部件保留独立命名与零误差基准坐标） */}
      <Bvh firstHitOnly enabled={bootDone}>
        <group ref={rootRef} name="JGR-001">
          <group ref={bodyMotionRef}>
            {/* 骨盆与腰腹核心 */}
            {renderPartNode('Abdomen')}

            {/* 上半身腰部枢轴 */}
            <group position={PIVOTS.waist}>
              <group ref={waistJointRef}>
                <group
                  position={[
                    -PIVOTS.waist[0],
                    -PIVOTS.waist[1],
                    -PIVOTS.waist[2],
                  ]}
                >
                  {renderPartNode('Torso_Main')}
                  {renderPartNode('Chest_Armor')}
                  {renderPartNode(
                    'Chest_Core',
                    <group
                      ref={turbineRotorGroupRef}
                      position={[0, 1.04, 0.455]}
                    >
                      <mesh
                        ref={coreRotorMeshRef}
                        geometry={assemblies.coreRotor}
                        material={mats.paletteArray}
                        frustumCulled={false}
                        {...bindInteraction('Chest_Core')}
                      />
                      <lineSegments
                        ref={(node) => {
                          edgeLinesRef.current.coreRotor = node
                        }}
                        material={mats.edgeLineMaterial}
                        visible={wireframeMode}
                        frustumCulled={false}
                        raycast={NOOP_RAYCAST}
                      />
                    </group>,
                  )}
                  {renderPartNode('Back_Frame')}
                  {renderPartNode('Cooling_System')}
                  {renderPartNode(
                    'Thruster_L',
                    <group
                      ref={thrusterPlumeLRef}
                      position={[-0.46, 0.62, -0.95]}
                      rotation={[Math.PI / 2 - 0.52, 0, 0]}
                      visible={false}
                    >
                      <mesh
                        geometry={fxGeos.plumeOuter}
                        material={mats.thrusterPlume}
                        raycast={NOOP_RAYCAST}
                      />
                      <mesh
                        geometry={fxGeos.plumeInner}
                        material={mats.thrusterPlumeCore}
                        raycast={NOOP_RAYCAST}
                      />
                    </group>,
                  )}
                  {renderPartNode(
                    'Thruster_R',
                    <group
                      ref={thrusterPlumeRRef}
                      position={[0.46, 0.62, -0.95]}
                      rotation={[Math.PI / 2 - 0.52, 0, 0]}
                      visible={false}
                    >
                      <mesh
                        geometry={fxGeos.plumeOuter}
                        material={mats.thrusterPlume}
                        raycast={NOOP_RAYCAST}
                      />
                      <mesh
                        geometry={fxGeos.plumeInner}
                        material={mats.thrusterPlumeCore}
                        raycast={NOOP_RAYCAST}
                      />
                    </group>,
                  )}

                  {/* 头部颈椎枢轴 */}
                  <group position={PIVOTS.head}>
                    <group ref={headJointRef}>
                      <group
                        position={[
                          -PIVOTS.head[0],
                          -PIVOTS.head[1],
                          -PIVOTS.head[2],
                        ]}
                      >
                        {renderPartNode('Head_Armor')}
                        {renderPartNode('Head_Visor')}
                        {renderPartNode('Head_Sensors')}
                      </group>
                    </group>
                  </group>

                  {/* 左肩与左臂运动链 */}
                  <group position={PIVOTS.shoulderL}>
                    <group ref={shoulderArmorLRef}>
                      <group
                        position={[
                          -PIVOTS.shoulderL[0],
                          -PIVOTS.shoulderL[1],
                          -PIVOTS.shoulderL[2],
                        ]}
                      >
                        {renderPartNode('Shoulder_L')}
                        {renderPartNode('Hydraulic_L')}
                      </group>
                    </group>
                    <group ref={armLJointRef}>
                      <group
                        position={[
                          -PIVOTS.shoulderL[0],
                          -PIVOTS.shoulderL[1],
                          -PIVOTS.shoulderL[2],
                        ]}
                      >
                        {renderPartNode('UpperArm_L')}
                        <group position={PIVOTS.elbowL}>
                          <group ref={elbowLJointRef}>
                            <group
                              position={[
                                -PIVOTS.elbowL[0],
                                -PIVOTS.elbowL[1],
                                -PIVOTS.elbowL[2],
                              ]}
                            >
                              {renderPartNode(
                                'Forearm_L',
                                renderForearmDynamic(-1),
                              )}
                              {renderPartNode(
                                'Weapon_L',
                                renderWeaponDynamic(-1),
                              )}
                            </group>
                          </group>
                        </group>
                      </group>
                    </group>
                  </group>

                  {/* 右肩与右臂运动链 */}
                  <group position={PIVOTS.shoulderR}>
                    <group ref={shoulderArmorRRef}>
                      <group
                        position={[
                          -PIVOTS.shoulderR[0],
                          -PIVOTS.shoulderR[1],
                          -PIVOTS.shoulderR[2],
                        ]}
                      >
                        {renderPartNode('Shoulder_R')}
                        {renderPartNode('Hydraulic_R')}
                      </group>
                    </group>
                    <group ref={armRJointRef}>
                      <group
                        position={[
                          -PIVOTS.shoulderR[0],
                          -PIVOTS.shoulderR[1],
                          -PIVOTS.shoulderR[2],
                        ]}
                      >
                        {renderPartNode('UpperArm_R')}
                        <group position={PIVOTS.elbowR}>
                          <group ref={elbowRJointRef}>
                            <group
                              position={[
                                -PIVOTS.elbowR[0],
                                -PIVOTS.elbowR[1],
                                -PIVOTS.elbowR[2],
                              ]}
                            >
                              {renderPartNode(
                                'Forearm_R',
                                renderForearmDynamic(1),
                              )}
                              {renderPartNode(
                                'Weapon_R',
                                renderWeaponDynamic(1),
                              )}
                            </group>
                          </group>
                        </group>
                      </group>
                    </group>
                  </group>
                </group>
              </group>
            </group>

            {/* 左下肢运动链（髋 -> 膝 -> 踝） */}
            <group position={PIVOTS.hipL}>
              <group ref={hipLJointRef}>
                <group
                  position={[-PIVOTS.hipL[0], -PIVOTS.hipL[1], -PIVOTS.hipL[2]]}
                >
                  {renderPartNode('Thigh_L')}
                  <group position={PIVOTS.kneeL}>
                    <group ref={kneeLJointRef}>
                      <group
                        position={[
                          -PIVOTS.kneeL[0],
                          -PIVOTS.kneeL[1],
                          -PIVOTS.kneeL[2],
                        ]}
                      >
                        {renderPartNode('Knee_L')}
                        {renderPartNode('Shin_L')}
                        <group position={PIVOTS.ankleL}>
                          <group ref={ankleLJointRef}>
                            <group
                              position={[
                                -PIVOTS.ankleL[0],
                                -PIVOTS.ankleL[1],
                                -PIVOTS.ankleL[2],
                              ]}
                            >
                              {renderPartNode('Foot_L')}
                            </group>
                          </group>
                        </group>
                      </group>
                    </group>
                  </group>
                </group>
              </group>
            </group>

            {/* 右下肢运动链（髋 -> 膝 -> 踝） */}
            <group position={PIVOTS.hipR}>
              <group ref={hipRJointRef}>
                <group
                  position={[-PIVOTS.hipR[0], -PIVOTS.hipR[1], -PIVOTS.hipR[2]]}
                >
                  {renderPartNode('Thigh_R')}
                  <group position={PIVOTS.kneeR}>
                    <group ref={kneeRJointRef}>
                      <group
                        position={[
                          -PIVOTS.kneeR[0],
                          -PIVOTS.kneeR[1],
                          -PIVOTS.kneeR[2],
                        ]}
                      >
                        {renderPartNode('Knee_R')}
                        {renderPartNode('Shin_R')}
                        <group position={PIVOTS.ankleR}>
                          <group ref={ankleRJointRef}>
                            <group
                              position={[
                                -PIVOTS.ankleR[0],
                                -PIVOTS.ankleR[1],
                                -PIVOTS.ankleR[2],
                              ]}
                            >
                              {renderPartNode('Foot_R')}
                            </group>
                          </group>
                        </group>
                      </group>
                    </group>
                  </group>
                </group>
              </group>
            </group>
          </group>
        </group>
      </Bvh>
    </group>
  )
}
