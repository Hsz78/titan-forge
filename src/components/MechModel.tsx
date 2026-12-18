import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Bvh } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import {
  ARM_SPREAD_RAD,
  BAGUA_CORE_Y,
  BAGUA_CORE_Z,
  CAPE_SEG0_LEN,
  CAPE_SEG1_LEN,
  ELBOW_FLEX_RAD,
  JGR_PIVOTS,
  createCompiledJgr001Assemblies,
} from '../utils/jaegerGeometries'
import {
  BEARD_FAN_ANGLES,
  BEARD_LENGTH_SCALES,
  BEARD_WIDTH_SCALES,
} from '../utils/headGeometry'
import {
  computeUnifiedGuanDaoPose,
  solveArmShaftIK,
  type ArmIKResult,
} from '../utils/guandaoKinematics'
import {
  createContactShadowTexture,
  createJaegerMaterials,
  getFeatureEdges,
  hasFeatureEdges,
  setCutawayMode,
  updateGlowVisuals,
} from '../utils/jaegerMaterials'
import {
  MartialArtsSpringRig,
  computeAdaptiveSkirtAngles,
} from '../utils/martialArtsRig'
import { CAMERA_PRESETS, type CameraPresetId } from '../assemblyConfig'
import {
  ALL_JGR_PART_IDS,
  JGR_PART_CATALOG,
  type ActionShowcaseMode,
  type JgrPartId,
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
  actionMode: ActionShowcaseMode
  selectedPart: JgrPartId | null
  hiddenParts: ReadonlySet<JgrPartId>
  onHoverPart: (id: JgrPartId | null) => void
  onSelectPart: (id: JgrPartId | null) => void
  fpsElementRef: React.RefObject<HTMLSpanElement | null>
  frameTimeElementRef?: React.RefObject<HTMLSpanElement | null>
  onFirstFrame: () => void
}

const FLOOR_Y = 0.0
const _camPos = new THREE.Vector3()
const _camLook = new THREE.Vector3()
const _guanDaoPos = new THREE.Vector3()
const _guanDaoQuat = new THREE.Quaternion()
const _fkEulerTmp = new THREE.Euler(0, 0, 0, 'XYZ')
const _fkQuatTmp = new THREE.Quaternion()
const _shoulderEulerTmp = new THREE.Euler(0, 0, 0, 'XYZ')
const _shaftGripWorld = new THREE.Vector3()
const _shaftGripChest = new THREE.Vector3()
const _chestInvMat = new THREE.Matrix4()
const _ikResultTmp: ArmIKResult = {
  upperQuat: new THREE.Quaternion(),
  elbowRx: 0,
  reachableDist: 0,
}
const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {}

// 仅 9 组核心重装甲主壳开启投影（512px PCFShadowMap + 地面接触阴影 = 极速 60+ FPS！）
const PRIMARY_SHADOW_PARTS = new Set<JgrPartId>([
  'Torso_Main',
  'Chest_Armor',
  'Abdomen',
  'Shoulder_L',
  'Shoulder_R',
  'Thigh_L',
  'Thigh_R',
  'Shin_L',
  'Shin_R',
])

const BEARD_INDICES = [0, 1, 2, 3, 4, 5, 6] as const
const BEARD_CENTER_INDEX = (BEARD_INDICES.length - 1) / 2
const PLUME_INDICES = [0, 1] as const
const CAPE_INDICES = [0, 1, 2, 3, 4] as const

const DYNAMIC_MESH_LINKS: { key: string; partId: JgrPartId }[] = [
  { key: 'turbineBlades', partId: 'Chest_Core' },
  { key: 'baguaOuterRing', partId: 'Chest_Core' },
  { key: 'taijiInnerDisc', partId: 'Chest_Core' },
  { key: 'skirtFront', partId: 'Abdomen' },
  { key: 'skirtLeft', partId: 'Abdomen' },
  { key: 'skirtRight', partId: 'Abdomen' },
  { key: 'skirtRear', partId: 'Abdomen' },
  { key: 'handL', partId: 'Forearm_L' },
  { key: 'handR', partId: 'Forearm_R' },
  { key: 'guanDaoUnified', partId: 'Weapon_R' },
  ...BEARD_INDICES.flatMap((i) => [
    { key: `beardU_${i}`, partId: 'Head_Sensors' as JgrPartId },
    { key: `beardL_${i}`, partId: 'Head_Sensors' as JgrPartId },
  ]),
  ...PLUME_INDICES.flatMap((i) => [
    { key: `plumeU_${i}`, partId: 'Head_Sensors' as JgrPartId },
    { key: `plumeL_${i}`, partId: 'Head_Sensors' as JgrPartId },
  ]),
  ...CAPE_INDICES.flatMap((i) => [
    { key: `cape0_${i}`, partId: 'Back_Frame' as JgrPartId },
    { key: `cape1_${i}`, partId: 'Back_Frame' as JgrPartId },
    { key: `cape2_${i}`, partId: 'Back_Frame' as JgrPartId },
  ]),
]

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

/** 亮灰白工业影棚双层拓扑地面网格 + 精密双环圆环刻度盘 */
function createPrecisionStudioFloorGeos() {
  const buildGridLines = (size: number, step: number) => {
    const pts: number[] = []
    const half = size / 2
    for (let v = -half; v <= half + 1e-4; v += step) {
      pts.push(-half, 0, v, half, 0, v)
      pts.push(v, 0, -half, v, 0, half)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return geo
  }

  const majorGrid = buildGridLines(64, 2.0)
  const minorGrid = buildGridLines(36, 0.5)

  const dialPts: number[] = []
  const pushCircle = (r: number, segs: number) => {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2
      const a1 = ((i + 1) / segs) * Math.PI * 2
      dialPts.push(
        Math.cos(a0) * r,
        0,
        Math.sin(a0) * r,
        Math.cos(a1) * r,
        0,
        Math.sin(a1) * r,
      )
    }
  }
  pushCircle(4.0, 80)
  pushCircle(4.75, 80)
  pushCircle(4.84, 80)
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2
    const major = i % 6 === 0
    const r0 = major ? 4.0 : 4.56
    dialPts.push(
      Math.cos(a) * r0,
      0,
      Math.sin(a) * r0,
      Math.cos(a) * 4.75,
      0,
      Math.sin(a) * 4.75,
    )
  }
  for (const [x0, z0, x1, z1] of [
    [-5.6, 0, -4.9, 0],
    [4.9, 0, 5.6, 0],
    [0, -5.6, 0, -4.9],
    [0, 4.9, 0, 5.6],
  ]) {
    dialPts.push(x0, 0, z0, x1, 0, z1)
  }
  const dialLinesGeo = new THREE.BufferGeometry()
  dialLinesGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(dialPts, 3),
  )

  const dotPositions: number[] = []
  const dotIndices: number[] = []
  const dotR = 0.062
  const dotRingR = 4.96
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const cx = Math.cos(a) * dotRingR
    const cz = Math.sin(a) * dotRingR
    const base = i * 4
    dotPositions.push(
      cx - dotR,
      0,
      cz - dotR,
      cx + dotR,
      0,
      cz - dotR,
      cx + dotR,
      0,
      cz + dotR,
      cx - dotR,
      0,
      cz + dotR,
    )
    dotIndices.push(base, base + 2, base + 1, base, base + 3, base + 2)
  }
  const dialDotsGeo = new THREE.BufferGeometry()
  dialDotsGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(dotPositions, 3),
  )
  dialDotsGeo.setIndex(dotIndices)

  return {
    majorGrid,
    minorGrid,
    dialLinesGeo,
    dialDotsGeo,
    dispose: () => {
      majorGrid.dispose()
      minorGrid.dispose()
      dialLinesGeo.dispose()
      dialDotsGeo.dispose()
    },
  }
}

export const MechModel = memo(function MechModel({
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
  actionMode,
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
  const actionTimeRef = useRef(0)
  const lastActionModeRef = useRef<ActionShowcaseMode>(actionMode)
  const springRigRef = useRef<MartialArtsSpringRig | null>(null)
  const hoveredPartRef = useRef<JgrPartId | null>(null)

  const assemblies = useMemo(() => createCompiledJgr001Assemblies(), [])
  const mats = useMemo(
    () => createJaegerMaterials(gl.capabilities.getMaxAnisotropy()),
    [gl],
  )
  const floorGeos = useMemo(() => createPrecisionStudioFloorGeos(), [])
  const contactShadowTex = useMemo(() => createContactShadowTexture(), [])
  const coreHaloGeo = useMemo(() => new THREE.SphereGeometry(0.3, 12, 8), [])

  const edgeGeoList = useMemo(
    () => [
      ...ALL_JGR_PART_IDS.map((id) => ({
        key: id,
        geo: assemblies.staticParts[id],
      })),
      { key: 'turbineBlades', geo: assemblies.turbineBlades },
      { key: 'baguaOuterRing', geo: assemblies.baguaOuterRing },
      { key: 'taijiInnerDisc', geo: assemblies.taijiInnerDisc },
      { key: 'skirtFront', geo: assemblies.skirtFront },
      { key: 'skirtLeft', geo: assemblies.skirtLeft },
      { key: 'skirtRight', geo: assemblies.skirtRight },
      { key: 'skirtRear', geo: assemblies.skirtRear },
      { key: 'handL', geo: assemblies.handL },
      { key: 'handR', geo: assemblies.handR },
      { key: 'guanDaoUnified', geo: assemblies.guanDao },
      ...CAPE_INDICES.flatMap((i) => [
        { key: `cape0_${i}`, geo: assemblies.capeSeg0Geo },
        { key: `cape1_${i}`, geo: assemblies.capeSeg1Geo },
        { key: `cape2_${i}`, geo: assemblies.capeSeg2Geo },
      ]),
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
      floorGeos.dispose()
      contactShadowTex.dispose()
      coreHaloGeo.dispose()
      mats.dispose()
    }
  }, [assemblies, floorGeos, contactShadowTex, coreHaloGeo, mats, edgeGeoList])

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
  const dynamicMeshesRef = useRef<Record<string, THREE.Mesh | null>>({})

  // O(1) 命令式单部件材质更新（鼠标悬停零 React 重渲染！）
  const applyMaterialForPart = useCallback(
    (id: JgrPartId) => {
      const baseArr = wireframeMode ? mats.ghostPaletteArray : mats.paletteArray
      const hoverArr = wireframeMode
        ? mats.ghostHoverPaletteArray
        : mats.hoverPaletteArray
      const selectArr = wireframeMode
        ? mats.ghostSelectPaletteArray
        : mats.selectPaletteArray

      const isSelected = selectedPart === id
      const isHovered = !isSelected && hoveredPartRef.current === id
      const targetMat = isSelected ? selectArr : isHovered ? hoverArr : baseArr

      const staticMesh = partMeshesRef.current[id]
      if (staticMesh) {
        staticMesh.material = targetMat
      }
      for (let i = 0; i < DYNAMIC_MESH_LINKS.length; i++) {
        const link = DYNAMIC_MESH_LINKS[i]
        if (link.partId !== id) continue
        const m = dynamicMeshesRef.current[link.key]
        if (m) m.material = targetMat
      }
    },
    [mats, selectedPart, wireframeMode],
  )

  useEffect(() => {
    if (!wireframeMode) return
    for (const item of edgeGeoList) {
      const line = edgeLinesRef.current[item.key]
      if (line && line.geometry !== getFeatureEdges(item.geo)) {
        line.geometry = getFeatureEdges(item.geo)
      }
    }
  }, [wireframeMode, edgeGeoList])

  useEffect(() => {
    for (const id of ALL_JGR_PART_IDS) {
      applyMaterialForPart(id)
    }
  }, [applyMaterialForPart])

  const setHoveredImperative = useCallback(
    (nextId: JgrPartId | null) => {
      const prevId = hoveredPartRef.current
      if (prevId === nextId) return
      hoveredPartRef.current = nextId
      if (prevId) applyMaterialForPart(prevId)
      if (nextId) applyMaterialForPart(nextId)
      document.body.style.cursor = bootDone && nextId ? 'pointer' : 'auto'
      onHoverPart(nextId)
    },
    [applyMaterialForPart, bootDone, onHoverPart],
  )

  useEffect(() => {
    if (!bootDone) {
      hoveredPartRef.current = null
      document.body.style.cursor = 'auto'
    }
    return () => {
      document.body.style.cursor = 'auto'
    }
  }, [bootDone])

  // 帧率遥测 + 智能 60FPS 自适应 DPR 稳帧控制器（彻底根治高分屏/核显掉至 10 帧！）
  const fpsAccumRef = useRef({
    frames: 0,
    elapsed: 0,
    govElapsed: 0,
    govFrames: 0,
    lowStreak: 0,
      currentDpr: Math.min(
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      1.25,
    ),
  })

  // 相机预设补间状态（任何用户鼠标拖拽/滚轮操作立即中断，且硬上限 1.35 秒自动释放，彻底根治视角转不动！）
  const camPresetGoalRef = useRef<{
    active: boolean
    elapsed: number
    pos: THREE.Vector3
    target: THREE.Vector3
  }>({
    active: false,
    elapsed: 0,
    pos: new THREE.Vector3(-14.8, 7.0, 20.6),
    target: new THREE.Vector3(0.4, 5.6, 0),
  })

  // 监听 OrbitControls 'start' + Canvas pointerdown / wheel：用户一旦交互立刻无条件释放相机补间！
  useEffect(() => {
    const cancelTween = () => {
      camPresetGoalRef.current.active = false
    }
    const dom = gl.domElement
    dom.addEventListener('pointerdown', cancelTween, { passive: true })
    dom.addEventListener('wheel', cancelTween, { passive: true })
    const controls = orbitRef.current
    if (controls) {
      controls.addEventListener('start', cancelTween)
    }
    return () => {
      dom.removeEventListener('pointerdown', cancelTween)
      dom.removeEventListener('wheel', cancelTween)
      if (controls) {
        controls.removeEventListener('start', cancelTween)
      }
    }
  }, [gl, orbitRef, bootDone])

  useEffect(() => {
    if (!activePreset) {
      camPresetGoalRef.current.active = false
      return
    }
    const preset = CAMERA_PRESETS.find((c) => c.id === activePreset)
    if (!preset) return
    camPresetGoalRef.current.pos.set(...preset.position)
    camPresetGoalRef.current.target.set(...preset.target)
    camPresetGoalRef.current.elapsed = 0
    camPresetGoalRef.current.active = true
  }, [activePreset, presetTrigger])

  useEffect(() => {
    if (!customCameraTarget) return
    camPresetGoalRef.current.pos.set(...customCameraTarget.position)
    camPresetGoalRef.current.target.set(...customCameraTarget.target)
    camPresetGoalRef.current.elapsed = 0
    camPresetGoalRef.current.active = true
  }, [customCameraTarget])

  // 层级骨骼节点 Ref
  const rootRef = useRef<THREE.Group>(null)
  const pelvisJointRef = useRef<THREE.Group>(null)
  const spineJointRef = useRef<THREE.Group>(null)
  const chestJointRef = useRef<THREE.Group>(null)
  const chestInnerSpaceRef = useRef<THREE.Group>(null)
  const headJointRef = useRef<THREE.Group>(null)

  // 五绺机械长髯（5 束 × 2 节前弧垂落铰链）
  const beardUpperRefs = useRef<(THREE.Group | null)[]>([])
  const beardLowerRefs = useRef<(THREE.Group | null)[]>([])

  // 左右冲天雉尾翎（2 根 × 上段/梢段双节柔性摆动）
  const plumeUpperRefs = useRef<(THREE.Group | null)[]>([])
  const plumeLowerRefs = useRef<(THREE.Group | null)[]>([])

  // 背后 5 片三段及踝重装分段式机械披风（5 片 × 3 节铰链）
  const capeSeg0Refs = useRef<(THREE.Group | null)[]>([])
  const capeSeg1Refs = useRef<(THREE.Group | null)[]>([])
  const capeSeg2Refs = useRef<(THREE.Group | null)[]>([])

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

  const skirtFrontRef = useRef<THREE.Group>(null)
  const skirtLeftRef = useRef<THREE.Group>(null)
  const skirtRightRef = useRef<THREE.Group>(null)
  const skirtRearRef = useRef<THREE.Group>(null)

  // 胸口深嵌精密机械八卦核能涡轮炉动态 Ref
  const turbineBladesRef = useRef<THREE.Group>(null)
  const baguaOuterRingRef = useRef<THREE.Group>(null)
  const taijiInnerDiscRef = useRef<THREE.Group>(null)
  const coreHaloShellRef = useRef<THREE.Mesh>(null)
  const reactorGlowSpriteRef = useRef<THREE.Sprite>(null)

  // 统一无缝 13.2m 青龙偃月重工热能大刀
  const guanDaoUnifiedRef = useRef<THREE.Group>(null)
  const guanDaoTrailGroupRef = useRef<THREE.Group>(null)
  const shockwaveMeshRef = useRef<THREE.Mesh>(null)
  const contactShadowRef = useRef<THREE.Mesh>(null)
  const keyLightRef = useRef<THREE.DirectionalLight>(null)
  const scanPlaneRef = useRef<THREE.Group>(null)
  const scanRingMatRef = useRef<THREE.MeshBasicMaterial>(null)

  const handlePartOver = useCallback(
    (id: JgrPartId, e: ThreeEvent<PointerEvent>) => {
      if (!bootDone) return
      e.stopPropagation()
      setHoveredImperative(id)
    },
    [bootDone, setHoveredImperative],
  )

  const handlePartOut = useCallback(
    (id: JgrPartId, e: ThreeEvent<PointerEvent>) => {
      if (!bootDone) return
      e.stopPropagation()
      if (hoveredPartRef.current === id) {
        setHoveredImperative(null)
      }
    },
    [bootDone, setHoveredImperative],
  )

  const handlePartClick = useCallback(
    (id: JgrPartId, e: ThreeEvent<MouseEvent>) => {
      if (!bootDone) return
      e.stopPropagation()
      onSelectPart(id)
    },
    [bootDone, onSelectPart],
  )

  useFrame((state, delta) => {
    if (!prewarmedRef.current) {
      prewarmedRef.current = true
      gl.compile(scene, camera)
      onFirstFrame()
    }

    if (!springRigRef.current) {
      springRigRef.current = new MartialArtsSpringRig()
    }

    // 开发期取景锁：设置 window.__GY_LOCKCAM = { p:[x,y,z], t:[x,y,z] } 可强制固定机位（用于局部核对）
    const lockCam = (window as unknown as { __GY_LOCKCAM?: { p: number[]; t: number[] } }).__GY_LOCKCAM
    if (lockCam) {
      camera.position.set(lockCam.p[0], lockCam.p[1], lockCam.p[2])
      camera.lookAt(lockCam.t[0], lockCam.t[1], lockCam.t[2])
      camera.updateMatrixWorld()
    }

    // 1. 实时帧率遥测 + 智能 60FPS 自适应 DPR 守护（纯 DOM Ref，零 React setState！）
    const fps = fpsAccumRef.current
    fps.frames += 1
    fps.elapsed += delta
    fps.govFrames += 1
    fps.govElapsed += delta

    if (fps.elapsed >= 0.4) {
      const currentFps = Math.round(fps.frames / fps.elapsed)
      const msPerFrame = ((fps.elapsed / fps.frames) * 1000).toFixed(1)
      if (fpsElementRef.current) {
        fpsElementRef.current.textContent = `${currentFps} FPS`
      }
      if (frameTimeElementRef?.current) {
        frameTimeElementRef.current.textContent = `${msPerFrame} ms`
      }
      // 暴露只读诊断遥测供性能自检使用
      ;(window as unknown as Record<string, unknown>).__GY_TELEMETRY = {
        fps: currentFps,
        ms: Number(msPerFrame),
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        dpr: Number(gl.getPixelRatio().toFixed(2)),
        actionMode,
        bootDone,
        camTweenActive: camPresetGoalRef.current.active,
        camPos: [
          Number(camera.position.x.toFixed(2)),
          Number(camera.position.y.toFixed(2)),
          Number(camera.position.z.toFixed(2)),
        ],
      }
      fps.frames = 0
      fps.elapsed = 0
    }

    // 智能 60FPS 自适应分辨率与阴影守护：高分屏/核显/软渲染若持续低于 50 FPS，先降 DPR 至 0.85；若仍低于 38 FPS 则自动切换至接触阴影以稳保 60 帧！
    if (fps.govElapsed >= 1.2) {
      const avgFps = fps.govFrames / fps.govElapsed
      if (avgFps < 50) {
        fps.lowStreak += 1
        if (fps.currentDpr > 0.85) {
          fps.currentDpr = Math.max(
            0.85,
            Number((fps.currentDpr - 0.15).toFixed(2)),
          )
          gl.setPixelRatio(fps.currentDpr)
          fps.lowStreak = 0
        } else if (
          avgFps < 38 &&
          fps.lowStreak >= 2 &&
          keyLightRef.current?.castShadow
        ) {
          keyLightRef.current.castShadow = false
          fps.lowStreak = 0
        }
      } else {
        fps.lowStreak = 0
      }
      fps.govFrames = 0
      fps.govElapsed = 0
    }

    // 真实帧间隔（上限 0.12s）。动作演出必须按真实时间推进：
    // 若钳到 0.05，低帧率机器上整套动作会变成慢放，观感等同「动作崩坏」。
    const dt = Math.min(delta, 0.12)
    const t = state.clock.elapsedTime
    const { progress: p, active: isBooting } = bootSceneRef.current

    // 2. 启动机位与云台平滑运镜（绝不与用户拖拽争抢控制权！）
    if (isBooting) {
      const k = smoothstep(0.0, 1.0, p)
      _camPos.set(
        0.3,
        THREE.MathUtils.lerp(5.2, 6.0, k),
        THREE.MathUtils.lerp(24.0, 25.2, k),
      )
      _camLook.set(0.3, THREE.MathUtils.lerp(5.2, 5.8, k), 0)
      camera.position.lerp(_camPos, 1 - Math.exp(-4.5 * dt))
      camera.lookAt(_camLook)
    } else if (camPresetGoalRef.current.active && orbitRef.current) {
      camPresetGoalRef.current.elapsed += dt
      const camAlpha = 1 - Math.exp(-8.5 * dt)
      camera.position.lerp(camPresetGoalRef.current.pos, camAlpha)
      orbitRef.current.target.lerp(camPresetGoalRef.current.target, camAlpha)
      orbitRef.current.update()
      if (
        camPresetGoalRef.current.elapsed >= 1.35 ||
        (camera.position.distanceTo(camPresetGoalRef.current.pos) < 0.06 &&
          orbitRef.current.target.distanceTo(camPresetGoalRef.current.target) <
            0.06)
      ) {
        camPresetGoalRef.current.active = false
      }
    }

    // 3. 29 独立部件 28 秒开机吊装拼装 + 爆炸拆解 + 独立显隐
    const targetExplode = !isBooting && exploded ? 1 : 0
    explodeRef.current = THREE.MathUtils.lerp(
      explodeRef.current,
      targetExplode,
      1 - Math.exp(-7.0 * dt),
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

    // 4. 关圣帝君临界阻尼弹簧 + 大开大合零穿模武术动力链
    if (lastActionModeRef.current !== actionMode) {
      lastActionModeRef.current = actionMode
      actionTimeRef.current = 0
    }
    const effectiveAction: ActionShowcaseMode =
      isBooting || exploded ? 'inspect' : actionMode
    if (effectiveAction !== 'inspect' && effectiveAction !== 'stance') {
      actionTimeRef.current += dt
    }

    const rig = springRigRef.current
    rig.step(effectiveAction, actionTimeRef.current, t, dt)
    const pose = rig.pose
    const sec = rig.secondary

    if (pelvisJointRef.current) {
      pelvisJointRef.current.position.set(
        pose.pelvisX,
        pose.pelvisY,
        pose.pelvisZ,
      )
      pelvisJointRef.current.rotation.set(
        pose.pelvisRx,
        pose.pelvisRy,
        pose.pelvisRz,
      )
    }
    if (spineJointRef.current) {
      spineJointRef.current.rotation.set(
        pose.spineRx,
        pose.spineRy,
        pose.spineRz,
      )
    }
    if (chestJointRef.current) {
      chestJointRef.current.rotation.set(
        pose.chestRx,
        pose.chestRy,
        pose.chestRz,
      )
    }

    const bodyYaw = pose.pelvisRy + pose.spineRy + pose.chestRy
    const compHeadYaw = Math.max(
      -0.62,
      Math.min(0.62, -bodyYaw * 0.72 + pose.headRyOffset),
    )
    if (headJointRef.current) {
      headJointRef.current.rotation.set(pose.headRx, compHeadYaw, 0)
    }

    // 4A. 七绺机械长髯 2 节前弧物理摆动（含转头抬升防穿胸补偿，100% 悬于胸甲前方！）
    const beardYawLift = -Math.abs(compHeadYaw) * 0.32
    for (let i = 0; i < BEARD_INDICES.length; i++) {
      const fanOffset = (i - BEARD_CENTER_INDEX) * 0.05
      const phase = Math.sin(t * 2.1 + i * 0.7) * 0.02
      // 梢节相位滞后，令整束髯须沿柔和弧线波动，而非僵硬地整体平移。
      const tipWave = Math.sin(t * 1.9 + i * 0.55 - 0.7)
      const uG = beardUpperRefs.current[i]
      const lG = beardLowerRefs.current[i]
      if (uG) {
        uG.rotation.set(
          Math.min(-0.02, sec.beardPitch * 0.55 + beardYawLift + phase),
          0,
          fanOffset + sec.beardSway * 0.5 + Math.sin(t * 1.9 + i * 0.55) * 0.03,
        )
      }
      if (lG) {
        lG.rotation.set(
          sec.beardPitch * 0.45 + phase * 1.2 + tipWave * 0.06,
          0,
          sec.beardSway * 0.62 + tipWave * 0.08,
        )
      }
    }

    // 4A2. 冲天雉尾翎双段柔性摆动：梢节相位滞后形成优雅弧线，绝非刚性直棒。
    //      装配动画里翎羽是整机最后落位的一件：必须等盔冠/目镜/长髯都锁死才立起来。
    const plumeGate = isBooting ? smoothstep(0.982, 0.998, p) : 1
    for (let s = 0; s < 2; s++) {
      const sidePhase = s * 0.7
      const windBase = Math.sin(t * 1.45 + sidePhase)
      const windTip = Math.sin(t * 1.45 + sidePhase - 0.85)
      const baseSway = -0.05 + Math.min(0, sec.beardPitch) * 0.2
      const pU = plumeUpperRefs.current[s]
      const pL = plumeLowerRefs.current[s]
      if (pU) {
        pU.visible = plumeGate > 0.004
        pU.scale.setScalar(Math.max(0.001, plumeGate))
        pU.rotation.set(
          baseSway + windBase * 0.035,
          0,
          Math.sin(t * 1.05 + sidePhase) * 0.03,
        )
      }
      if (pL) {
        pL.rotation.set(
          windTip * 0.075 + Math.min(0, sec.beardPitch) * 0.15,
          0,
          Math.sin(t * 1.05 + sidePhase - 0.6) * 0.06,
        )
      }
    }

    // 4B. 背后 5 片三段及踝重装「机械披风 / 战袍」：严格垂直下垂，仅绕 X 轴向后微摆！
    // 严禁绕 Z / Y 轴旋转，否则披风会像翅膀一样向两侧劈开。
    for (let i = 0; i < 5; i++) {
      const wave = Math.sin(t * 1.75 + i * 0.65) * 0.024
      const s0 = capeSeg0Refs.current[i]
      const s1 = capeSeg1Refs.current[i]
      const s2 = capeSeg2Refs.current[i]
      if (s0) {
        s0.rotation.set(sec.capeSeg0Pitch + wave * 0.5 + 0.05, 0, 0)
      }
      if (s1) {
        s1.rotation.set(sec.capeSeg1Pitch + wave * 0.9 + 0.1, 0, 0)
      }
      if (s2) {
        s2.rotation.set(sec.capeSeg2Pitch + wave * 1.2 + 0.16, 0, 0)
      }
    }

    // 4C. 应用下肢与战裙骨架
    if (hipLJointRef.current) {
      hipLJointRef.current.rotation.set(pose.hipLRx, 0, pose.hipLRz)
    }
    if (hipRJointRef.current) {
      hipRJointRef.current.rotation.set(pose.hipRRx, 0, pose.hipRRz)
    }
    if (kneeLJointRef.current) {
      kneeLJointRef.current.rotation.set(pose.kneeLRx, 0, 0)
    }
    if (kneeRJointRef.current) {
      kneeRJointRef.current.rotation.set(pose.kneeRRx, 0, 0)
    }
    if (ankleLJointRef.current) {
      ankleLJointRef.current.rotation.set(pose.ankleLRx, 0, 0)
    }
    if (ankleRJointRef.current) {
      ankleRJointRef.current.rotation.set(pose.ankleRRx, 0, 0)
    }

    const sk = computeAdaptiveSkirtAngles(pose, sec)
    if (skirtFrontRef.current) skirtFrontRef.current.rotation.set(sk.frontRx, 0, 0)
    if (skirtLeftRef.current)
      skirtLeftRef.current.rotation.set(sk.leftRx, 0, sk.leftRz)
    if (skirtRightRef.current)
      skirtRightRef.current.rotation.set(sk.rightRx, 0, sk.rightRz)
    if (skirtRearRef.current) skirtRearRef.current.rotation.set(sk.rearRx, 0, 0)

    // 5. 唯一统一 13.20m 青龙偃月重工热能大刀无缝位姿解算（武器优先：活态拄地 ↔ 实战双持丝滑融合，零瞬移零倒刃！）
    const weaponHidden = !isBooting && hiddenParts.has('Weapon_R')
    const bootWeaponProg = isBooting
      ? clamp01((p - 0.74) / (0.86 - 0.74))
      : 1
    const weaponVisible = !weaponHidden && bootWeaponProg > 0.01
    const isCombatSwing =
      !isBooting &&
      !exploded &&
      (effectiveAction === 'drag_slash' || effectiveAction === 'cleave')

    if (
      guanDaoUnifiedRef.current &&
      rootRef.current &&
      chestInnerSpaceRef.current
    ) {
      guanDaoUnifiedRef.current.visible = weaponVisible
      if (weaponVisible) {
        chestInnerSpaceRef.current.updateWorldMatrix(true, false)
        computeUnifiedGuanDaoPose(
          {
            mode: effectiveAction,
            isBooting,
            bootWeaponProg,
            explodeFactor: exp,
            weaponAttach: isBooting || exploded ? 0 : pose.weaponAttach,
            weaponX: pose.weaponX,
            weaponY: pose.weaponY,
            weaponZ: pose.weaponZ,
            weaponPitch: pose.weaponPitch,
            weaponYaw: pose.weaponYaw,
            weaponRoll: pose.weaponRoll,
            stancePoise: pose.stancePoise,
            rootMatrixWorld: rootRef.current.matrixWorld,
            chestInnerMatrixWorld: chestInnerSpaceRef.current.matrixWorld,
          },
          _guanDaoPos,
          _guanDaoQuat,
        )
        guanDaoUnifiedRef.current.position.copy(_guanDaoPos)
        guanDaoUnifiedRef.current.quaternion.copy(_guanDaoQuat)
        guanDaoUnifiedRef.current.updateWorldMatrix(true, false)
      }
    }

    // 5B. 双臂通用 FK + 二连杆解析 IK 精准锁合刀柄前后把位（沉肩坠肘、双手合劲，彻底告别手臂僵硬张开！）
    const applyArmWithIK = (
      side: -1 | 1,
      armJoint: THREE.Group | null,
      elbowJoint: THREE.Group | null,
      shoulderArmor: THREE.Group | null,
      fkRx: number,
      fkRy: number,
      fkRz: number,
      fkElbowRx: number,
      ikWeightRaw: number,
      gripY: number,
    ) => {
      if (!armJoint || !elbowJoint) return
      _fkEulerTmp.set(fkRx, fkRy, fkRz, 'XYZ')
      _fkQuatTmp.setFromEuler(_fkEulerTmp)
      let solvedElbow = fkElbowRx

      const ikW =
        !isBooting && !exploded && weaponVisible ? clamp01(ikWeightRaw) : 0

      if (
        ikW > 0.002 &&
        chestInnerSpaceRef.current &&
        guanDaoUnifiedRef.current
      ) {
        _shaftGripWorld
          .set(0, gripY, 0)
          .applyMatrix4(guanDaoUnifiedRef.current.matrixWorld)
        _chestInvMat.copy(chestInnerSpaceRef.current.matrixWorld).invert()
        _shaftGripChest.copy(_shaftGripWorld).applyMatrix4(_chestInvMat)

        if (solveArmShaftIK(side, _shaftGripChest, _ikResultTmp)) {
          const s = ikW * ikW * (3 - 2 * ikW)
          armJoint.quaternion.copy(_fkQuatTmp).slerp(_ikResultTmp.upperQuat, s)
          solvedElbow = THREE.MathUtils.lerp(
            fkElbowRx,
            _ikResultTmp.elbowRx,
            s,
          )
        } else {
          armJoint.quaternion.copy(_fkQuatTmp)
        }
      } else {
        armJoint.quaternion.copy(_fkQuatTmp)
      }

      elbowJoint.rotation.set(solvedElbow, 0, 0)
      if (shoulderArmor) {
        _shoulderEulerTmp.setFromQuaternion(armJoint.quaternion, 'XYZ')
        shoulderArmor.rotation.set(
          _shoulderEulerTmp.x * 0.28,
          _shoulderEulerTmp.y * 0.2,
          _shoulderEulerTmp.z * 0.3,
        )
      }
    }

    applyArmWithIK(
      -1,
      armLJointRef.current,
      elbowLJointRef.current,
      shoulderArmorLRef.current,
      pose.armLRx,
      pose.armLRy,
      pose.armLRz,
      pose.elbowLRx,
      pose.leftHandOnShaft,
      pose.leftGripY,
    )
    applyArmWithIK(
      1,
      armRJointRef.current,
      elbowRJointRef.current,
      shoulderArmorRRef.current,
      pose.armRRx,
      pose.armRRy,
      pose.armRRz,
      pose.elbowRRx,
      pose.rightHandOnShaft,
      pose.rightGripY,
    )

    // 6. 大开大合巨型热能刀光 + 力劈华山砸地扩散尘浪冲击环
    if (guanDaoTrailGroupRef.current) {
      const showTrail =
        !isBooting && !wireframeMode && isCombatSwing && pose.slashTrail > 0.04
      guanDaoTrailGroupRef.current.visible = showTrail
      if (showTrail) {
        guanDaoTrailGroupRef.current.rotation.set(
          0,
          pose.slashTrailVertical > 0.5 ? 0 : Math.PI / 2,
          0,
        )
        const sc = 0.9 + pose.slashTrail * 0.24
        guanDaoTrailGroupRef.current.scale.set(sc, sc, sc)
      }
    }

    let shockOpacity = 0
    if (shockwaveMeshRef.current) {
      const sw = rig.shockwaveProgress
      const showSw = !isBooting && !wireframeMode && sw > 0.005 && sw < 0.99
      shockwaveMeshRef.current.visible = showSw
      if (showSw) {
        const s = 0.45 + sw * 2.35
        shockwaveMeshRef.current.scale.set(s, 1, s)
        shockwaveMeshRef.current.position.set(0.6, FLOOR_Y + 0.04, 5.2)
        shockOpacity = Math.sin(sw * Math.PI) * (1 - sw * 0.35)
      }
    }

    // 7. 胸口深嵌「八卦太极核能涡轮炉」动态运转
    const pCoreIgnite = isBooting ? smoothstep(0.56, 0.65, p) : 1
    const sensorGlow = isBooting ? smoothstep(0.92, 0.975, p) : 1
    const flashBoost = isBooting ? 0 : pose.impactFlash

    if (turbineBladesRef.current) {
      turbineBladesRef.current.rotation.z +=
        dt * (4.5 + flashBoost * 6.5) * pCoreIgnite
    }
    if (baguaOuterRingRef.current) {
      baguaOuterRingRef.current.rotation.z -=
        dt * (1.2 + flashBoost * 2.6) * pCoreIgnite
    }
    if (taijiInnerDiscRef.current) {
      taijiInnerDiscRef.current.rotation.z +=
        dt * (2.1 + flashBoost * 3.8) * pCoreIgnite
    }

    const pulse = 0.93 + 0.07 * Math.sin(t * 2.8)
    if (coreHaloShellRef.current) {
      coreHaloShellRef.current.visible = !wireframeMode && pCoreIgnite > 0.02
      const hs = (1.0 + flashBoost * 0.3) * pulse
      coreHaloShellRef.current.scale.set(hs, hs, hs)
    }
    if (reactorGlowSpriteRef.current) {
      reactorGlowSpriteRef.current.visible =
        !wireframeMode && pCoreIgnite > 0.02
      const rs = (1.15 + flashBoost * 0.55) * pulse
      reactorGlowSpriteRef.current.scale.set(rs, rs, 1)
    }

    updateGlowVisuals(
      mats,
      pCoreIgnite,
      pulse,
      sensorGlow,
      isCombatSwing ? 1.0 : 0.55,
      flashBoost,
      isBooting ? 0 : pose.slashTrail,
      shockOpacity,
    )

    // 8. 地面接触阴影 + 启动扫检环
    if (contactShadowRef.current) {
      const lift = Math.max(0, pose.pelvisY)
      const s = Math.max(0.75, 1.0 - lift * 0.16)
      contactShadowRef.current.scale.set(s, s, 1)
      contactShadowRef.current.position.set(
        pose.pelvisX * 0.6,
        FLOOR_Y + 0.002,
        pose.pelvisZ * 0.6,
      )
    }

    const scanSweep = smoothstep(0.955, 0.996, p)
    const showScan = isBooting && p >= 0.955 && p <= 0.997
    if (scanPlaneRef.current) {
      scanPlaneRef.current.visible = showScan
      if (showScan) {
        scanPlaneRef.current.position.y = THREE.MathUtils.lerp(
          11.2,
          0.08,
          scanSweep,
        )
      }
    }
    if (scanRingMatRef.current) {
      scanRingMatRef.current.opacity = Math.sin(scanSweep * Math.PI) * 0.85
    }

    // 9+10. 机甲根节点：展示旋转 + 砸地冲击后坐力。
    // 冲击震动施加于机甲本体（rootRef）而非相机：相机完全交由 OrbitControls 掌控，
    // 杜绝震屏偏移被阻尼云台「吃进」球坐标后残留累积，根治动作结束后视角剧烈晃动！
    if (rootRef.current) {
      if (!isBooting && showcase) {
        rootRef.current.rotation.y += dt * 0.3
      } else {
        rootRef.current.rotation.y = THREE.MathUtils.lerp(
          rootRef.current.rotation.y,
          0,
          1 - Math.exp(-5.0 * dt),
        )
      }

      const shake = !isBooting ? Math.max(0, pose.cameraShake) : 0
      if (shake > 0.004) {
        // 低频厚重砸地后坐：机体下压回弹 + 微幅横摆/俯仰，随弹簧信号自然衰减归零。
        rootRef.current.position.set(
          Math.sin(t * 31) * shake * 0.34,
          -Math.abs(Math.sin(t * 37)) * shake * 0.46,
          Math.sin(t * 24) * shake * 0.18,
        )
        rootRef.current.rotation.x = Math.sin(t * 29) * shake * 0.02
        rootRef.current.rotation.z = Math.cos(t * 25) * shake * 0.016
      } else {
        rootRef.current.position.set(0, 0, 0)
        rootRef.current.rotation.x = 0
        rootRef.current.rotation.z = 0
      }
    }
  })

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
        castShadow={PRIMARY_SHADOW_PARTS.has(id)}
        receiveShadow={false}
        frustumCulled={false}
        onPointerOver={bootDone ? (e) => handlePartOver(id, e) : undefined}
        onPointerOut={bootDone ? (e) => handlePartOut(id, e) : undefined}
        onClick={bootDone ? (e) => handlePartClick(id, e) : undefined}
      />
      {wireframeMode && (
        <lineSegments
          ref={(node) => {
            edgeLinesRef.current[id] = node
          }}
          material={mats.edgeLineMaterial}
          frustumCulled={false}
          raycast={NOOP_RAYCAST}
        />
      )}
      {extraChildren}
    </group>
  )

  return (
    <group>
      {/* 高对比工业影棚精简双主光 + 半球补光 + 512px 紧凑阴影（GPU 提速 40% 且立体反差更锐利！） */}
      <hemisphereLight
        color="#f6faff"
        groundColor="#c7d2de"
        intensity={0.55}
      />
      <directionalLight
        ref={keyLightRef}
        position={[-10, 21, 15]}
        intensity={2.85}
        color="#fff6e8"
        castShadow
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-camera-near={6}
        shadow-camera-far={44}
        shadow-camera-left={-8.5}
        shadow-camera-right={8.5}
        shadow-camera-top={13}
        shadow-camera-bottom={-3}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <directionalLight
        position={[14, 14, -14]}
        intensity={2.35}
        color="#cfe4ff"
      />

      {/* ==================== 亮灰白影棚双层工业网格 + 精密圆环刻度盘 + 紧凑阴影与接触阴影 ==================== */}
      <mesh
        position={[0, FLOOR_Y - 0.002, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <planeGeometry args={[18, 18]} />
        <shadowMaterial transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh
        ref={contactShadowRef}
        position={[0, FLOOR_Y + 0.002, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={NOOP_RAYCAST}
      >
        <planeGeometry args={[9.2, 9.2]} />
        <meshBasicMaterial
          map={contactShadowTex}
          transparent
          depthWrite={false}
          side={THREE.FrontSide}
        />
      </mesh>
      <lineSegments
        geometry={floorGeos.minorGrid}
        position={[0, FLOOR_Y + 0.003, 0]}
        raycast={NOOP_RAYCAST}
      >
        <lineBasicMaterial
          color="#cbd5e1"
          transparent
          opacity={0.24}
          depthWrite={false}
        />
      </lineSegments>
      <lineSegments
        geometry={floorGeos.majorGrid}
        position={[0, FLOOR_Y + 0.005, 0]}
        raycast={NOOP_RAYCAST}
      >
        <lineBasicMaterial
          color="#94a3b8"
          transparent
          opacity={0.35}
          depthWrite={false}
        />
      </lineSegments>
      <lineSegments
        geometry={floorGeos.dialLinesGeo}
        position={[0, FLOOR_Y + 0.008, 0]}
        raycast={NOOP_RAYCAST}
      >
        <lineBasicMaterial
          color="#475569"
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </lineSegments>
      <mesh
        geometry={floorGeos.dialDotsGeo}
        position={[0, FLOOR_Y + 0.01, 0]}
        raycast={NOOP_RAYCAST}
      >
        <meshBasicMaterial
          color="#8a682c"
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* 力劈华山砸地扩散地面尘浪光环 */}
      <mesh
        ref={shockwaveMeshRef}
        geometry={assemblies.shockwaveRingGeo}
        material={mats.shockwaveMat}
        visible={false}
        raycast={NOOP_RAYCAST}
      />

      {/* 启动整备激光校准扫检环 */}
      <group ref={scanPlaneRef} position={[0, 11.2, 0]} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={NOOP_RAYCAST}>
          <ringGeometry args={[3.9, 4.35, 48]} />
          <meshBasicMaterial
            ref={scanRingMatRef}
            color="#8a682c"
            transparent
            opacity={0}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* ==================== 关圣帝君 × 《环太平洋》BVH 空间加速武术骨骼树 ==================== */}
      <Bvh firstHitOnly enabled={bootDone}>
        <group ref={rootRef} name="GY-001">
          {/* 唯一统一无缝 13.2m 青龙偃月重工热能大刀（活态拄地 ↔ 实战双持丝滑融合！） */}
          <group
            ref={guanDaoUnifiedRef}
            position={[3.62, 3.6, 0.72]}
            visible={false}
          >
            <mesh
              ref={(m) => {
                dynamicMeshesRef.current.guanDaoUnified = m
              }}
              geometry={assemblies.guanDao}
              material={mats.paletteArray}
              frustumCulled={false}
              onPointerOver={
                bootDone ? (e) => handlePartOver('Weapon_R', e) : undefined
              }
              onPointerOut={
                bootDone ? (e) => handlePartOut('Weapon_R', e) : undefined
              }
              onClick={
                bootDone ? (e) => handlePartClick('Weapon_R', e) : undefined
              }
            />
            {!wireframeMode && (
              <mesh
                geometry={assemblies.guanDaoBladeHaloGeo}
                material={mats.bladeHaloMat}
                raycast={NOOP_RAYCAST}
              />
            )}
            {wireframeMode && (
              <lineSegments
                ref={(n) => {
                  edgeLinesRef.current.guanDaoUnified = n
                }}
                material={mats.edgeLineMaterial}
                frustumCulled={false}
                raycast={NOOP_RAYCAST}
              />
            )}
            <group ref={guanDaoTrailGroupRef} visible={false}>
              <mesh
                geometry={assemblies.guanDaoSlashTrail}
                material={mats.slashTrailMat}
                raycast={NOOP_RAYCAST}
              />
            </group>
          </group>

          {/* 骨盆重心节点 */}
          <group position={JGR_PIVOTS.pelvis}>
            <group ref={pelvisJointRef}>
              <group
                position={[
                  -JGR_PIVOTS.pelvis[0],
                  -JGR_PIVOTS.pelvis[1],
                  -JGR_PIVOTS.pelvis[2],
                ]}
              >
                {renderPartNode(
                  'Abdomen',
                  <>
                    <group position={JGR_PIVOTS.skirtFront}>
                      <group ref={skirtFrontRef}>
                        <mesh
                          ref={(m) => {
                            dynamicMeshesRef.current.skirtFront = m
                          }}
                          geometry={assemblies.skirtFront}
                          material={mats.paletteArray}
                          frustumCulled={false}
                          raycast={NOOP_RAYCAST}
                        />
                        {wireframeMode && (
                          <lineSegments
                            ref={(n) => {
                              edgeLinesRef.current.skirtFront = n
                            }}
                            material={mats.edgeLineMaterial}
                            frustumCulled={false}
                            raycast={NOOP_RAYCAST}
                          />
                        )}
                      </group>
                    </group>
                    <group position={JGR_PIVOTS.skirtLeft}>
                      <group ref={skirtLeftRef}>
                        <mesh
                          ref={(m) => {
                            dynamicMeshesRef.current.skirtLeft = m
                          }}
                          geometry={assemblies.skirtLeft}
                          material={mats.paletteArray}
                          frustumCulled={false}
                          raycast={NOOP_RAYCAST}
                        />
                        {wireframeMode && (
                          <lineSegments
                            ref={(n) => {
                              edgeLinesRef.current.skirtLeft = n
                            }}
                            material={mats.edgeLineMaterial}
                            frustumCulled={false}
                            raycast={NOOP_RAYCAST}
                          />
                        )}
                      </group>
                    </group>
                    <group position={JGR_PIVOTS.skirtRight}>
                      <group ref={skirtRightRef}>
                        <mesh
                          ref={(m) => {
                            dynamicMeshesRef.current.skirtRight = m
                          }}
                          geometry={assemblies.skirtRight}
                          material={mats.paletteArray}
                          frustumCulled={false}
                          raycast={NOOP_RAYCAST}
                        />
                        {wireframeMode && (
                          <lineSegments
                            ref={(n) => {
                              edgeLinesRef.current.skirtRight = n
                            }}
                            material={mats.edgeLineMaterial}
                            frustumCulled={false}
                            raycast={NOOP_RAYCAST}
                          />
                        )}
                      </group>
                    </group>
                    <group position={JGR_PIVOTS.skirtRear}>
                      <group ref={skirtRearRef}>
                        <mesh
                          ref={(m) => {
                            dynamicMeshesRef.current.skirtRear = m
                          }}
                          geometry={assemblies.skirtRear}
                          material={mats.paletteArray}
                          frustumCulled={false}
                          raycast={NOOP_RAYCAST}
                        />
                        {wireframeMode && (
                          <lineSegments
                            ref={(n) => {
                              edgeLinesRef.current.skirtRear = n
                            }}
                            material={mats.edgeLineMaterial}
                            frustumCulled={false}
                            raycast={NOOP_RAYCAST}
                          />
                        )}
                      </group>
                    </group>
                  </>,
                )}

                {/* 腰腹脊柱节点 */}
                <group position={JGR_PIVOTS.spine}>
                  <group ref={spineJointRef}>
                    <group
                      position={[
                        -JGR_PIVOTS.spine[0],
                        -JGR_PIVOTS.spine[1],
                        -JGR_PIVOTS.spine[2],
                      ]}
                    >
                      {/* 胸腔节点 */}
                      <group position={JGR_PIVOTS.chest}>
                        <group ref={chestJointRef}>
                          <group
                            ref={chestInnerSpaceRef}
                            position={[
                              -JGR_PIVOTS.chest[0],
                              -JGR_PIVOTS.chest[1],
                              -JGR_PIVOTS.chest[2],
                            ]}
                          >
                            {renderPartNode('Torso_Main')}
                            {renderPartNode('Chest_Armor')}

                            {/* 胸口深嵌精密硬表面「机械八卦核能涡轮炉」 */}
                            {renderPartNode(
                              'Chest_Core',
                              <>
                                <group
                                  ref={turbineBladesRef}
                                  position={[0, BAGUA_CORE_Y, BAGUA_CORE_Z - 0.3]}
                                >
                                  <mesh
                                    ref={(m) => {
                                      dynamicMeshesRef.current.turbineBlades = m
                                    }}
                                    geometry={assemblies.turbineBlades}
                                    material={mats.paletteArray}
                                    frustumCulled={false}
                                    raycast={NOOP_RAYCAST}
                                  />
                                  {wireframeMode && (
                                    <lineSegments
                                      ref={(n) => {
                                        edgeLinesRef.current.turbineBlades = n
                                      }}
                                      material={mats.edgeLineMaterial}
                                      frustumCulled={false}
                                      raycast={NOOP_RAYCAST}
                                    />
                                  )}
                                </group>
                                <group
                                  ref={baguaOuterRingRef}
                                  position={[
                                    0,
                                    BAGUA_CORE_Y,
                                    BAGUA_CORE_Z - 0.09,
                                  ]}
                                >
                                  <mesh
                                    ref={(m) => {
                                      dynamicMeshesRef.current.baguaOuterRing = m
                                    }}
                                    geometry={assemblies.baguaOuterRing}
                                    material={mats.paletteArray}
                                    frustumCulled={false}
                                    raycast={NOOP_RAYCAST}
                                  />
                                  {wireframeMode && (
                                    <lineSegments
                                      ref={(n) => {
                                        edgeLinesRef.current.baguaOuterRing = n
                                      }}
                                      material={mats.edgeLineMaterial}
                                      frustumCulled={false}
                                      raycast={NOOP_RAYCAST}
                                    />
                                  )}
                                </group>
                                <group
                                  ref={taijiInnerDiscRef}
                                  position={[
                                    0,
                                    BAGUA_CORE_Y,
                                    BAGUA_CORE_Z - 0.02,
                                  ]}
                                >
                                  <mesh
                                    ref={(m) => {
                                      dynamicMeshesRef.current.taijiInnerDisc = m
                                    }}
                                    geometry={assemblies.taijiInnerDisc}
                                    material={mats.paletteArray}
                                    frustumCulled={false}
                                    raycast={NOOP_RAYCAST}
                                  />
                                  {wireframeMode && (
                                    <lineSegments
                                      ref={(n) => {
                                        edgeLinesRef.current.taijiInnerDisc = n
                                      }}
                                      material={mats.edgeLineMaterial}
                                      frustumCulled={false}
                                      raycast={NOOP_RAYCAST}
                                    />
                                  )}
                                </group>
                                <mesh
                                  ref={coreHaloShellRef}
                                  position={[
                                    0,
                                    BAGUA_CORE_Y,
                                    BAGUA_CORE_Z - 0.36,
                                  ]}
                                  geometry={coreHaloGeo}
                                  material={mats.coreHaloShellMat}
                                  raycast={NOOP_RAYCAST}
                                />
                                <sprite
                                  ref={reactorGlowSpriteRef}
                                  position={[
                                    0,
                                    BAGUA_CORE_Y,
                                    BAGUA_CORE_Z - 0.24,
                                  ]}
                                  material={mats.reactorGlowSpriteMat}
                                  raycast={NOOP_RAYCAST}
                                />
                                {!wireframeMode && (
                                  <mesh
                                    position={[
                                      0,
                                      BAGUA_CORE_Y,
                                      BAGUA_CORE_Z + 0.02,
                                    ]}
                                    geometry={assemblies.coreOpticalGlassGeo}
                                    material={mats.coreOpticalGlassMat}
                                    raycast={NOOP_RAYCAST}
                                  />
                                )}
                              </>,
                            )}

                            {/* 背后 5 片三段及踝重装「机械披风 / 战袍」（垂落至脚踝上方 Y ≈ 0.45！） */}
                            {renderPartNode(
                              'Back_Frame',
                              <>
                                {JGR_PIVOTS.capeMounts.map((pos, idx) => (
                                  <group
                                    key={idx}
                                    position={[pos[0], pos[1], pos[2]]}
                                  >
                                    <group
                                      ref={(el) => {
                                        capeSeg0Refs.current[idx] = el
                                      }}
                                    >
                                      <mesh
                                        ref={(m) => {
                                          dynamicMeshesRef.current[
                                            `cape0_${idx}`
                                          ] = m
                                        }}
                                        geometry={assemblies.capeSeg0Geo}
                                        material={mats.paletteArray}
                                        frustumCulled={false}
                                        raycast={NOOP_RAYCAST}
                                      />
                                      {wireframeMode && (
                                        <lineSegments
                                          ref={(n) => {
                                            edgeLinesRef.current[
                                              `cape0_${idx}`
                                            ] = n
                                          }}
                                          material={mats.edgeLineMaterial}
                                          frustumCulled={false}
                                          raycast={NOOP_RAYCAST}
                                        />
                                      )}
                                      <group position={[0, -CAPE_SEG0_LEN, 0]}>
                                        <group
                                          ref={(el) => {
                                            capeSeg1Refs.current[idx] = el
                                          }}
                                        >
                                          <mesh
                                            ref={(m) => {
                                              dynamicMeshesRef.current[
                                                `cape1_${idx}`
                                              ] = m
                                            }}
                                            geometry={assemblies.capeSeg1Geo}
                                            material={mats.paletteArray}
                                            frustumCulled={false}
                                            raycast={NOOP_RAYCAST}
                                          />
                                          {wireframeMode && (
                                            <lineSegments
                                              ref={(n) => {
                                                edgeLinesRef.current[
                                                  `cape1_${idx}`
                                                ] = n
                                              }}
                                              material={mats.edgeLineMaterial}
                                              frustumCulled={false}
                                              raycast={NOOP_RAYCAST}
                                            />
                                          )}
                                          <group
                                            position={[0, -CAPE_SEG1_LEN, 0]}
                                          >
                                            <group
                                              ref={(el) => {
                                                capeSeg2Refs.current[idx] = el
                                              }}
                                            >
                                              <mesh
                                                ref={(m) => {
                                                  dynamicMeshesRef.current[
                                                    `cape2_${idx}`
                                                  ] = m
                                                }}
                                                geometry={
                                                  assemblies.capeSeg2Geo
                                                }
                                                material={mats.paletteArray}
                                                frustumCulled={false}
                                                raycast={NOOP_RAYCAST}
                                              />
                                              {wireframeMode && (
                                                <lineSegments
                                                  ref={(n) => {
                                                    edgeLinesRef.current[
                                                      `cape2_${idx}`
                                                    ] = n
                                                  }}
                                                  material={
                                                    mats.edgeLineMaterial
                                                  }
                                                  frustumCulled={false}
                                                  raycast={NOOP_RAYCAST}
                                                />
                                              )}
                                            </group>
                                          </group>
                                        </group>
                                      </group>
                                    </group>
                                  </group>
                                ))}
                              </>,
                            )}
                            {renderPartNode('Cooling_System')}
                            {renderPartNode('Thruster_L')}
                            {renderPartNode('Thruster_R')}

                            {/* 关圣帝君头部：冲天凤翅战盔 + 重枣面 + 丹凤眼 + 100% 胸前五绺机械长髯 */}
                            <group position={JGR_PIVOTS.head}>
                              <group ref={headJointRef}>
                                <group
                                  position={[
                                    -JGR_PIVOTS.head[0],
                                    -JGR_PIVOTS.head[1],
                                    -JGR_PIVOTS.head[2],
                                  ]}
                                >
                                  {renderPartNode('Head_Armor')}
                                  {renderPartNode('Head_Visor')}
                                  {renderPartNode(
                                    'Head_Sensors',
                                    <>
                                      {JGR_PIVOTS.beardMounts.map(
                                        (bPos, idx) => {
                                          const lenS = BEARD_LENGTH_SCALES[idx]
                                          const widthS = BEARD_WIDTH_SCALES[idx]
                                          return (
                                            <group
                                              key={idx}
                                              position={[
                                                bPos[0],
                                                bPos[1],
                                                bPos[2],
                                              ]}
                                              rotation={[
                                                0,
                                                0,
                                                BEARD_FAN_ANGLES[idx],
                                              ]}
                                              scale={[widthS, lenS, 1]}
                                            >
                                              <group
                                                ref={(el) => {
                                                  beardUpperRefs.current[idx] =
                                                    el
                                                }}
                                              >
                                                <mesh
                                                  ref={(m) => {
                                                    dynamicMeshesRef.current[
                                                      `beardU_${idx}`
                                                    ] = m
                                                  }}
                                                  geometry={
                                                    assemblies.beardUpperGeo
                                                  }
                                                  material={mats.paletteArray}
                                                  frustumCulled={false}
                                                  raycast={NOOP_RAYCAST}
                                                />
                                                {idx ===
                                                  BEARD_CENTER_INDEX && (
                                                  <mesh
                                                    geometry={
                                                      assemblies.beardInlayUpperGeo
                                                    }
                                                    material={
                                                      mats.paletteArray
                                                    }
                                                    frustumCulled={false}
                                                    raycast={NOOP_RAYCAST}
                                                  />
                                                )}
                                                <group
                                                  position={[
                                                    assemblies
                                                      .beardLowerOffset[0],
                                                    assemblies
                                                      .beardLowerOffset[1],
                                                    assemblies
                                                      .beardLowerOffset[2],
                                                  ]}
                                                >
                                                  <group
                                                    ref={(el) => {
                                                      beardLowerRefs.current[
                                                        idx
                                                      ] = el
                                                    }}
                                                  >
                                                    <mesh
                                                      ref={(m) => {
                                                        dynamicMeshesRef.current[
                                                          `beardL_${idx}`
                                                        ] = m
                                                      }}
                                                      geometry={
                                                        assemblies.beardLowerGeo
                                                      }
                                                      material={
                                                        mats.paletteArray
                                                      }
                                                      frustumCulled={false}
                                                      raycast={NOOP_RAYCAST}
                                                    />
                                                    {idx ===
                                                      BEARD_CENTER_INDEX && (
                                                      <mesh
                                                        geometry={
                                                          assemblies.beardInlayLowerGeo
                                                        }
                                                        material={
                                                          mats.paletteArray
                                                        }
                                                        frustumCulled={false}
                                                        raycast={NOOP_RAYCAST}
                                                      />
                                                    )}
                                                  </group>
                                                </group>
                                              </group>
                                            </group>
                                          )
                                        },
                                      )}
                                    </>,
                                  )}
                                  {/* 冲天雉尾翎：左右双段柔性翎羽，随头部与风势优雅弧线摆动 */}
                                  {JGR_PIVOTS.plumeMounts.map((pPos, idx) => {
                                    const side = idx === 0 ? 1 : -1
                                    return (
                                      <group
                                        key={`plume_${idx}`}
                                        position={[pPos[0], pPos[1], pPos[2]]}
                                        rotation={[0, side * -0.42, 0]}
                                        scale={[side, 1, 1]}
                                      >
                                        <group
                                          ref={(el) => {
                                            plumeUpperRefs.current[idx] = el
                                          }}
                                        >
                                          <mesh
                                            ref={(m) => {
                                              dynamicMeshesRef.current[
                                                `plumeU_${idx}`
                                              ] = m
                                            }}
                                            geometry={assemblies.plumeUpperGeo}
                                            material={mats.paletteArray}
                                            frustumCulled={false}
                                            raycast={NOOP_RAYCAST}
                                          />
                                          <group
                                            position={[
                                              assemblies.plumeLowerOffset[0],
                                              assemblies.plumeLowerOffset[1],
                                              assemblies.plumeLowerOffset[2],
                                            ]}
                                          >
                                            <group
                                              ref={(el) => {
                                                plumeLowerRefs.current[idx] = el
                                              }}
                                            >
                                              <mesh
                                                ref={(m) => {
                                                  dynamicMeshesRef.current[
                                                    `plumeL_${idx}`
                                                  ] = m
                                                }}
                                                geometry={
                                                  assemblies.plumeLowerGeo
                                                }
                                                material={mats.paletteArray}
                                                frustumCulled={false}
                                                raycast={NOOP_RAYCAST}
                                              />
                                            </group>
                                          </group>
                                        </group>
                                      </group>
                                    )
                                  })}
                                </group>
                              </group>
                            </group>

                            {/* 左臂运动链 */}
                            <group position={JGR_PIVOTS.shoulderL}>
                              <group ref={shoulderArmorLRef}>
                                <group
                                  position={[
                                    -JGR_PIVOTS.shoulderL[0],
                                    -JGR_PIVOTS.shoulderL[1],
                                    -JGR_PIVOTS.shoulderL[2],
                                  ]}
                                >
                                  {renderPartNode('Shoulder_L')}
                                  {renderPartNode('Hydraulic_L')}
                                </group>
                              </group>
                              <group ref={armLJointRef}>
                                <group
                                  position={[
                                    -JGR_PIVOTS.shoulderL[0],
                                    -JGR_PIVOTS.shoulderL[1],
                                    -JGR_PIVOTS.shoulderL[2],
                                  ]}
                                >
                                  {renderPartNode('UpperArm_L')}
                                  <group position={JGR_PIVOTS.elbowL}>
                                    <group ref={elbowLJointRef}>
                                      <group
                                        position={[
                                          -JGR_PIVOTS.elbowL[0],
                                          -JGR_PIVOTS.elbowL[1],
                                          -JGR_PIVOTS.elbowL[2],
                                        ]}
                                      >
                                        {renderPartNode(
                                          'Forearm_L',
                                          <group
                                            position={JGR_PIVOTS.wristL}
                                            rotation={[
                                              -ELBOW_FLEX_RAD,
                                              0,
                                              -ARM_SPREAD_RAD,
                                            ]}
                                          >
                                            <mesh
                                              ref={(m) => {
                                                dynamicMeshesRef.current.handL =
                                                  m
                                              }}
                                              geometry={assemblies.handL}
                                              material={mats.paletteArray}
                                              frustumCulled={false}
                                              raycast={NOOP_RAYCAST}
                                            />
                                            {wireframeMode && (
                                              <lineSegments
                                                ref={(n) => {
                                                  edgeLinesRef.current.handL = n
                                                }}
                                                material={mats.edgeLineMaterial}
                                                frustumCulled={false}
                                                raycast={NOOP_RAYCAST}
                                              />
                                            )}
                                          </group>,
                                        )}
                                        {renderPartNode('Weapon_L')}
                                      </group>
                                    </group>
                                  </group>
                                </group>
                              </group>
                            </group>

                            {/* 右臂运动链 + 战斗挥斩态 13.2m 青龙偃月重工热能大刀 */}
                            <group position={JGR_PIVOTS.shoulderR}>
                              <group ref={shoulderArmorRRef}>
                                <group
                                  position={[
                                    -JGR_PIVOTS.shoulderR[0],
                                    -JGR_PIVOTS.shoulderR[1],
                                    -JGR_PIVOTS.shoulderR[2],
                                  ]}
                                >
                                  {renderPartNode('Shoulder_R')}
                                  {renderPartNode('Hydraulic_R')}
                                </group>
                              </group>
                              <group ref={armRJointRef}>
                                <group
                                  position={[
                                    -JGR_PIVOTS.shoulderR[0],
                                    -JGR_PIVOTS.shoulderR[1],
                                    -JGR_PIVOTS.shoulderR[2],
                                  ]}
                                >
                                  {renderPartNode('UpperArm_R')}
                                  <group position={JGR_PIVOTS.elbowR}>
                                    <group ref={elbowRJointRef}>
                                      <group
                                        position={[
                                          -JGR_PIVOTS.elbowR[0],
                                          -JGR_PIVOTS.elbowR[1],
                                          -JGR_PIVOTS.elbowR[2],
                                        ]}
                                      >
                                        {renderPartNode(
                                          'Forearm_R',
                                          <group
                                            position={JGR_PIVOTS.wristR}
                                            rotation={[
                                              -ELBOW_FLEX_RAD,
                                              0,
                                              ARM_SPREAD_RAD,
                                            ]}
                                          >
                                            <mesh
                                              ref={(m) => {
                                                dynamicMeshesRef.current.handR =
                                                  m
                                              }}
                                              geometry={assemblies.handR}
                                              material={mats.paletteArray}
                                              frustumCulled={false}
                                              raycast={NOOP_RAYCAST}
                                            />
                                            {wireframeMode && (
                                              <lineSegments
                                                ref={(n) => {
                                                  edgeLinesRef.current.handR = n
                                                }}
                                                material={mats.edgeLineMaterial}
                                                frustumCulled={false}
                                                raycast={NOOP_RAYCAST}
                                              />
                                            )}
                                          </group>,
                                        )}
                                        {renderPartNode('Weapon_R')}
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
                </group>

                {/* 左下肢运动链 */}
                <group position={JGR_PIVOTS.hipL}>
                  <group ref={hipLJointRef}>
                    <group
                      position={[
                        -JGR_PIVOTS.hipL[0],
                        -JGR_PIVOTS.hipL[1],
                        -JGR_PIVOTS.hipL[2],
                      ]}
                    >
                      {renderPartNode('Thigh_L')}
                      <group position={JGR_PIVOTS.kneeL}>
                        <group ref={kneeLJointRef}>
                          <group
                            position={[
                              -JGR_PIVOTS.kneeL[0],
                              -JGR_PIVOTS.kneeL[1],
                              -JGR_PIVOTS.kneeL[2],
                            ]}
                          >
                            {renderPartNode('Knee_L')}
                            {renderPartNode('Shin_L')}
                            <group position={JGR_PIVOTS.ankleL}>
                              <group ref={ankleLJointRef}>
                                <group
                                  position={[
                                    -JGR_PIVOTS.ankleL[0],
                                    -JGR_PIVOTS.ankleL[1],
                                    -JGR_PIVOTS.ankleL[2],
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

                {/* 右下肢运动链 */}
                <group position={JGR_PIVOTS.hipR}>
                  <group ref={hipRJointRef}>
                    <group
                      position={[
                        -JGR_PIVOTS.hipR[0],
                        -JGR_PIVOTS.hipR[1],
                        -JGR_PIVOTS.hipR[2],
                      ]}
                    >
                      {renderPartNode('Thigh_R')}
                      <group position={JGR_PIVOTS.kneeR}>
                        <group ref={kneeRJointRef}>
                          <group
                            position={[
                              -JGR_PIVOTS.kneeR[0],
                              -JGR_PIVOTS.kneeR[1],
                              -JGR_PIVOTS.kneeR[2],
                            ]}
                          >
                            {renderPartNode('Knee_R')}
                            {renderPartNode('Shin_R')}
                            <group position={JGR_PIVOTS.ankleR}>
                              <group ref={ankleRJointRef}>
                                <group
                                  position={[
                                    -JGR_PIVOTS.ankleR[0],
                                    -JGR_PIVOTS.ankleR[1],
                                    -JGR_PIVOTS.ankleR[2],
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
          </group>
        </group>
      </Bvh>
    </group>
  )
})
