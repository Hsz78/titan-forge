import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import {
  Activity,
  Camera,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Focus,
  Grid,
  Hammer,
  Layers,
  ListTree,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  RotateCw,
  Shield,
  Swords,
  X,
  Zap,
} from 'lucide-react'
import { MechModel, type CustomCameraTarget } from './components/MechModel'
import { createIndustrialStudioEnvMap } from './utils/studioEnv'
import { BootOverlay } from './components/BootOverlay'
import {
  CAMERA_PRESETS,
  UNIT_SPECS,
  type CameraPresetGroup,
  type CameraPresetId,
} from './assemblyConfig'
import {
  ACTION_SHOWCASES,
  ALL_JGR_PART_IDS,
  JGR_ASSEMBLY_GROUPS,
  JGR_PART_CATALOG,
  type ActionShowcaseMode,
  type JgrAssemblyGroupId,
  type JgrPartId,
  type MeleeWeaponMode,
} from './data/jgr001Catalog'

const SUBSYSTEM_SHORTCUTS: {
  id: CameraPresetId
  code: string
  title: string
  subtitle: string
  metric: string
}[] = [
  {
    id: 'head',
    code: 'SYS-01',
    title: '重装高达头雕与火神炮',
    subtitle: '莫西干主摄 · 双层 V 型天线 · 60mm 火神炮',
    metric: '光学在线',
  },
  {
    id: 'core',
    code: 'SYS-02',
    title: '中央等离子涡轮炉芯',
    subtitle: '八螺栓钢护环 · 十二叶高速转子',
    metric: '3,850 MW',
  },
  {
    id: 'shoulder',
    code: 'SYS-03',
    title: '重工肩甲与外露液压组',
    subtitle: '同心齿轮转轴鼓 · 双联古铜液压缸',
    metric: '42.0 MPa',
  },
  {
    id: 'weapon',
    code: 'SYS-04',
    title: '重拳与 I-19 等离子炮',
    subtitle: '精密五指重拳 · 冲击锤 / 热能刃 / 变形离子炮',
    metric: '三模在线',
  },
  {
    id: 'thruster',
    code: 'SYS-05',
    title: '背部对称双动力推进器',
    subtitle: '大口径斜下喷口 · 过载悬停喷焰',
    metric: '热态待命',
  },
  {
    id: 'kneeFoot',
    code: 'SYS-06',
    title: '旋转膝轴鼓与楔形战靴',
    subtitle: '攻城膝盾 · 悬浮护踝 · 分离式重钢足弓',
    metric: '1,850 t',
  },
]

function App() {
  const orbitRef = useRef<OrbitControlsImpl | null>(null)
  const fpsElementRef = useRef<HTMLSpanElement | null>(null)
  const frameTimeElementRef = useRef<HTMLSpanElement | null>(null)
  const bootSceneRef = useRef({
    progress: 0,
    active: true,
  })

  const [bootKey, setBootKey] = useState(0)
  const [bootDone, setBootDone] = useState(false)
  const [rendererReady, setRendererReady] = useState(false)
  const [firstFrameReady, setFirstFrameReady] = useState(false)
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false)

  const envMapRef = useRef<THREE.Texture | null>(null)

  useEffect(() => {
    return () => {
      envMapRef.current?.dispose()
    }
  }, [])

  const [activePreset, setActivePreset] = useState<CameraPresetId | null>(
    'front',
  )
  const [presetTrigger, setPresetTrigger] = useState(0)
  const [customCameraTarget, setCustomCameraTarget] =
    useState<CustomCameraTarget | null>(null)
  const [cameraGroupTab, setCameraGroupTab] =
    useState<CameraPresetGroup>('overview')

  const [exploded, setExploded] = useState(false)
  const [cutaway, setCutaway] = useState(false)
  const [wireframeMode, setWireframeMode] = useState(false)
  const [showcase, setShowcase] = useState(false)
  const [weaponMode, setWeaponMode] = useState<MeleeWeaponMode>('impact')
  const [actionMode, setActionMode] = useState<ActionShowcaseMode>('standby')
  const [drawerOpen, setDrawerOpen] = useState(true)

  // 29 独立部件工程检视状态
  const [hoveredPart, setHoveredPart] = useState<JgrPartId | null>(null)
  const [selectedPart, setSelectedPart] = useState<JgrPartId | null>(null)
  const [hiddenParts, setHiddenParts] = useState<Set<JgrPartId>>(
    () => new Set(),
  )
  const [inspectorTab, setInspectorTab] = useState<'info' | 'tree'>('info')
  const [expandedGroups, setExpandedGroups] = useState<
    Record<JgrAssemblyGroupId, boolean>
  >({
    Head: true,
    Torso: true,
    Shoulder: true,
    Arms: false,
    Back: false,
    Legs: false,
  })

  const handleFirstFrame = useCallback(() => {
    setFirstFrameReady(true)
  }, [])

  const handleBootComplete = useCallback(() => {
    setBootDone(true)
    setActivePreset('front')
    setPresetTrigger((n) => n + 1)
    setShowWelcomeBanner(true)
  }, [])

  useEffect(() => {
    if (!showWelcomeBanner) return
    const timer = window.setTimeout(() => setShowWelcomeBanner(false), 3200)
    return () => window.clearTimeout(timer)
  }, [showWelcomeBanner])

  const selectCameraPreset = useCallback((id: CameraPresetId) => {
    setCustomCameraTarget(null)
    setActivePreset(id)
    setPresetTrigger((n) => n + 1)
  }, [])

  const focusPartCamera = useCallback((id: JgrPartId) => {
    const spec = JGR_PART_CATALOG[id]
    setActivePreset(null)
    setCustomCameraTarget({
      position: spec.focusCamera.position,
      target: spec.focusCamera.target,
      trigger: Date.now(),
    })
  }, [])

  const handleUserOrbitStart = useCallback(() => {
    setActivePreset(null)
  }, [])

  const handleSelectPart = useCallback((id: JgrPartId | null) => {
    setSelectedPart(id)
    if (id) {
      setDrawerOpen(true)
      setInspectorTab('info')
    }
  }, [])

  const togglePartVisibility = useCallback((id: JgrPartId) => {
    setHiddenParts((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }, [])

  const showAllParts = useCallback(() => {
    setHiddenParts(new Set())
  }, [])

  const handleToggleExploded = useCallback(() => {
    setExploded((prev) => {
      const next = !prev
      if (next) setActionMode('standby')
      return next
    })
  }, [])

  const handleSelectAction = useCallback((mode: ActionShowcaseMode) => {
    setActionMode(mode)
    if (mode !== 'standby') {
      setExploded(false)
      const spec = ACTION_SHOWCASES.find((a) => a.id === mode)
      if (spec?.recommendedWeapon) {
        setWeaponMode(spec.recommendedWeapon)
      }
    }
  }, [])

  const handleRestoreFull = useCallback(() => {
    setExploded(false)
    setCutaway(false)
    setWireframeMode(false)
    setShowcase(false)
    setActionMode('standby')
    setWeaponMode('impact')
    setHiddenParts(new Set())
    setSelectedPart(null)
    selectCameraPreset('front')
  }, [selectCameraPreset])

  const handleReplay = () => {
    bootSceneRef.current.progress = 0
    bootSceneRef.current.active = true
    setShowWelcomeBanner(false)
    setExploded(false)
    setCutaway(false)
    setWireframeMode(false)
    setShowcase(false)
    setActionMode('standby')
    setWeaponMode('impact')
    setHoveredPart(null)
    setSelectedPart(null)
    setHiddenParts(new Set())
    setBootDone(false)
    setBootKey((k) => k + 1)
  }

  const toggleGroupExpand = (groupId: JgrAssemblyGroupId) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }))
  }

  const visiblePresets = useMemo(
    () => CAMERA_PRESETS.filter((p) => p.group === cameraGroupTab),
    [cameraGroupTab],
  )

  const selectedSpec = selectedPart ? JGR_PART_CATALOG[selectedPart] : null
  const hoveredSpec = hoveredPart ? JGR_PART_CATALOG[hoveredPart] : null
  const activeInspectSpec = hoveredSpec ?? selectedSpec
  const activeActionSpec = useMemo(
    () => ACTION_SHOWCASES.find((a) => a.id === actionMode)!,
    [actionMode],
  )
  const visibleCount = ALL_JGR_PART_IDS.length - hiddenParts.size
  const isModifiedState =
    exploded ||
    cutaway ||
    wireframeMode ||
    showcase ||
    actionMode !== 'standby' ||
    weaponMode !== 'impact' ||
    hiddenParts.size > 0

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#edf1f6] text-slate-900 select-none">
      {/* 35° 电影中长焦透视 + 刚体多材质合并 + 120FPS 特征棱线框 + 同步 PMREM 高反差工业反射 */}
      <Canvas
        className="fixed inset-0 w-full h-full"
        dpr={[1, 1.5]}
        camera={{ position: [0, -0.22, 9.1], fov: 35, near: 0.1, far: 80 }}
        gl={{
          antialias: true,
          stencil: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.12,
        }}
        onCreated={({ gl, scene }) => {
          const envTex = createIndustrialStudioEnvMap(gl)
          envMapRef.current = envTex
          scene.environment = envTex
          setRendererReady(true)
        }}
        onPointerMissed={() => {
          if (bootDone) setSelectedPart(null)
        }}
      >
        <color attach="background" args={['#edf1f6']} />

        <MechModel
          bootDone={bootDone}
          bootSceneRef={bootSceneRef}
          orbitRef={orbitRef}
          activePreset={activePreset}
          presetTrigger={presetTrigger}
          customCameraTarget={customCameraTarget}
          exploded={exploded}
          cutaway={cutaway}
          wireframeMode={wireframeMode}
          showcase={showcase}
          weaponMode={weaponMode}
          actionMode={actionMode}
          hoveredPart={hoveredPart}
          selectedPart={selectedPart}
          hiddenParts={hiddenParts}
          onHoverPart={setHoveredPart}
          onSelectPart={handleSelectPart}
          fpsElementRef={fpsElementRef}
          frameTimeElementRef={frameTimeElementRef}
          onFirstFrame={handleFirstFrame}
        />

        <OrbitControls
          ref={orbitRef}
          makeDefault
          enabled={bootDone}
          enableDamping
          dampingFactor={0.08}
          enablePan
          enableZoom
          minDistance={1.8}
          maxDistance={17}
          minPolarAngle={0.04}
          maxPolarAngle={Math.PI - 0.04}
          onStart={handleUserOrbitStart}
        />
      </Canvas>

      {/* 《环太平洋 1》风格整备吊装启动遥测界面 */}
      {!bootDone && (
        <BootOverlay
          key={bootKey}
          bootSceneRef={bootSceneRef}
          rendererReady={rendererReady}
          firstFrameReady={firstFrameReady}
          fpsElementRef={fpsElementRef}
          onComplete={handleBootComplete}
        />
      )}

      {/* 严谨工业数字孪生工程主控台（四角绝对锚定，悬停/点击零回流抖动、零文字消失） */}
      {bootDone && (
        <>
          {/* ==================== 左上角：固定锚定机体铭牌（含 FPS 遥测）+ 独立悬停读数槽 ==================== */}
          <div className="fixed top-4 left-4 z-30 flex flex-col gap-2 w-[238px] pointer-events-none">
            <div className="eng-panel eng-corners pointer-events-auto">
              <div className="eng-panel-dark px-3 py-1.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Crosshair size={13} className="text-[#e8792a]" />
                  <span className="text-[11px] font-bold tracking-[0.18em] text-white">
                    泰坦锻造 · 精检总控
                  </span>
                </div>
                <span className="font-mono-tech text-[10px] px-1.5 py-0.5 bg-[#d96b1f] text-white font-bold">
                  一号机
                </span>
              </div>

              <div className="p-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-base font-bold tracking-wider text-slate-900">
                    JGR-001 铁壁
                  </span>
                  <span className="text-[10px] font-semibold text-[#c25711]">
                    重型近战突击型
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1 mt-2 pt-2 border-t border-slate-900/12">
                  {UNIT_SPECS.map((spec) => (
                    <div key={spec.label} className="min-w-0">
                      <div className="text-[9.5px] text-slate-500 truncate">
                        {spec.label}
                      </div>
                      <div className="font-mono-tech text-[10.5px] font-bold text-slate-900 mt-0.5">
                        {spec.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* 内置实时 FPS + 帧耗时遥测（独立不挤占顶部导航栏宽度） */}
                <div className="mt-2 pt-1.5 border-t border-slate-900/10 flex items-center justify-between text-[10.5px]">
                  <span className="flex items-center gap-1.5 text-slate-500">
                    <span className="w-1.5 h-1.5 bg-emerald-600" />
                    <span>实时渲染遥测</span>
                  </span>
                  <span className="flex items-center gap-1.5 font-mono-tech">
                    <span
                      ref={fpsElementRef}
                      className="font-bold text-slate-900"
                    >
                      -- FPS
                    </span>
                    <span className="text-slate-300">|</span>
                    <span ref={frameTimeElementRef} className="text-slate-500">
                      -- ms
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {/* 独立固定槽位显示悬停模块/动作说明/欢迎提示，绝对不影响右上导航栏排布！ */}
            {activeInspectSpec ? (
              <div className="eng-panel px-3 py-2 border-l-2 border-l-[#d96b1f]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-[11px] font-bold text-[#c25711]">
                    {activeInspectSpec.id}
                  </span>
                  <span className="font-mono-tech text-[10px] text-slate-500">
                    {activeInspectSpec.mass}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">
                  {activeInspectSpec.cnName}
                </div>
                <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                  {activeInspectSpec.status}
                </div>
              </div>
            ) : actionMode !== 'standby' ? (
              <div className="eng-panel px-3 py-2 border-l-2 border-l-[#0e7490]">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0e7490]">
                  <Activity size={12} />
                  <span>正在演示：{activeActionSpec.cnLabel}</span>
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5 leading-4">
                  {activeActionSpec.description}
                </div>
              </div>
            ) : showWelcomeBanner ? (
              <div className="eng-panel px-3 py-2 border-l-2 border-l-emerald-600 text-[11px] font-semibold text-slate-700">
                指挥官权限已激活 · 29 组独立刚体支持点选与动作演示
              </div>
            ) : null}
          </div>

          {/* ==================== 右上角：抗抖动固定工程导航总控条（零重叠、零白字白底） ==================== */}
          <div className="fixed top-4 right-4 z-30 flex items-center justify-end gap-1 pointer-events-auto">
            {/* 三模双臂武器切换（冲击拳 / 伸缩刃 / 环太平洋离子炮） */}
            <div className="eng-panel h-[31px] px-0.5 flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setWeaponMode('impact')}
                className={`eng-seg-btn ${
                  weaponMode === 'impact' ? 'eng-seg-btn-dark' : ''
                }`}
              >
                <Hammer size={12} />
                <span>冲击拳</span>
              </button>
              <button
                type="button"
                onClick={() => setWeaponMode('blade')}
                className={`eng-seg-btn ${
                  weaponMode === 'blade' ? 'eng-seg-btn-orange' : ''
                }`}
              >
                <Swords size={12} />
                <span>伸缩刃</span>
              </button>
              <button
                type="button"
                onClick={() => setWeaponMode('plasma')}
                className={`eng-seg-btn ${
                  weaponMode === 'plasma' ? 'eng-seg-btn-cyan' : ''
                }`}
              >
                <Zap size={12} />
                <span>离子炮</span>
              </button>
            </div>

            {/* 视图与结构检视按钮（固定文案、固定字重、明确高对比激活态，永不白字白底、永不移位！） */}
            <button
              type="button"
              onClick={() => setCutaway((v) => !v)}
              className={`eng-nav-btn ${cutaway ? 'eng-nav-btn-dark' : ''}`}
            >
              <Eye size={13} />
              <span>内构透视</span>
            </button>

            <button
              type="button"
              onClick={() => setWireframeMode((v) => !v)}
              className={`eng-nav-btn ${
                wireframeMode ? 'eng-nav-btn-dark' : ''
              }`}
            >
              <Grid size={13} />
              <span>拓扑线框</span>
            </button>

            <button
              type="button"
              onClick={handleToggleExploded}
              className={`eng-nav-btn ${exploded ? 'eng-nav-btn-orange' : ''}`}
            >
              <Layers size={13} />
              <span>爆炸拆解</span>
            </button>

            <button
              type="button"
              onClick={() => setShowcase((v) => !v)}
              className={`eng-nav-btn ${showcase ? 'eng-nav-btn-dark' : ''}`}
            >
              <RotateCw size={13} />
              <span>自动巡检</span>
            </button>

            {/* 一键复位常驻占位（未变更时置灰禁用，防止动态挂载导致整排导航栏左右跳动） */}
            <button
              type="button"
              onClick={handleRestoreFull}
              disabled={!isModifiedState}
              className={`eng-nav-btn ${
                isModifiedState ? 'eng-nav-btn-emerald' : ''
              }`}
            >
              <Shield size={13} />
              <span>一键复位</span>
            </button>

            <button
              type="button"
              onClick={handleReplay}
              className="eng-nav-btn eng-nav-btn-dark"
            >
              <RotateCcw size={13} />
              <span>重播整备</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="eng-nav-btn px-2"
              title={drawerOpen ? '收起工程检视抽屉' : '展开工程检视抽屉'}
            >
              {drawerOpen ? (
                <PanelRightClose size={15} />
              ) : (
                <PanelRightOpen size={15} />
              )}
            </button>
          </div>

          {/* ==================== 右侧可折叠工程检视器（独立锚定，不随顶部或悬停位移） ==================== */}
          {drawerOpen && (
            <div className="fixed top-[64px] right-4 bottom-[64px] z-20 hidden md:flex items-center pointer-events-none">
              <div className="flex flex-col w-[304px] max-h-full eng-panel eng-corners overflow-hidden pointer-events-auto">
                {/* 抽屉深枪灰顶栏与双页签切换 */}
                <div className="eng-panel-dark px-3.5 py-2 flex items-center justify-between shrink-0">
                  <span className="text-[11px] font-bold tracking-[0.16em]">
                    模块结构工程检视器
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#e8792a]">
                    可见 {visibleCount}/29
                  </span>
                </div>

                <div className="flex border-b border-slate-900/12 bg-slate-100 shrink-0">
                  <button
                    type="button"
                    onClick={() => setInspectorTab('info')}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      inspectorTab === 'info'
                        ? 'bg-white text-slate-950 border-b-2 border-[#d96b1f]'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Shield size={12} />
                    <span>模块档案</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('tree')}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      inspectorTab === 'tree'
                        ? 'bg-white text-slate-950 border-b-2 border-[#d96b1f]'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <ListTree size={12} />
                    <span>总成显隐树</span>
                  </button>
                </div>

                {inspectorTab === 'info' ? (
                  <div className="p-3 overflow-y-auto eng-scroll space-y-2.5">
                    {selectedSpec ? (
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-900/10">
                          <div>
                            <span className="font-mono-tech text-[10px] font-bold px-1.5 py-0.5 bg-[#1b212a] text-[#f59e0b]">
                              {selectedSpec.id}
                            </span>
                            <div className="text-sm font-bold text-slate-900 mt-1">
                              {selectedSpec.cnName}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedPart(null)}
                            className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
                            title="取消选中"
                          >
                            <X size={14} />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                          <div className="bg-slate-900/[0.035] p-2 border border-slate-900/8">
                            <div className="text-slate-500 text-[10px]">
                              功能分类
                            </div>
                            <div className="font-semibold text-slate-900 mt-0.5">
                              {selectedSpec.category}
                            </div>
                          </div>
                          <div className="bg-slate-900/[0.035] p-2 border border-slate-900/8">
                            <div className="text-slate-500 text-[10px]">
                              单件质量
                            </div>
                            <div className="font-mono-tech font-bold text-slate-900 mt-0.5">
                              {selectedSpec.mass}
                            </div>
                          </div>
                          <div className="col-span-2 bg-slate-900/[0.035] p-2 border border-slate-900/8">
                            <div className="text-slate-500 text-[10px]">
                              装甲与结构材料
                            </div>
                            <div className="font-semibold text-slate-900 mt-0.5">
                              {selectedSpec.material}
                            </div>
                          </div>
                          <div className="col-span-2 bg-slate-900/[0.035] p-2 border border-slate-900/8 flex items-center justify-between">
                            <span className="text-slate-500 text-[10px]">
                              工况遥测
                            </span>
                            <span className="font-semibold text-emerald-700">
                              {selectedSpec.status}
                            </span>
                          </div>
                        </div>

                        <div className="text-xs leading-5 text-slate-600 bg-white p-2.5 border border-slate-900/10">
                          {selectedSpec.description}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => focusPartCamera(selectedSpec.id)}
                            className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold bg-[#1b212a] hover:bg-[#d96b1f] text-white transition-colors cursor-pointer"
                          >
                            <Focus size={13} />
                            <span>飞镜特写</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              togglePartVisibility(selectedSpec.id)
                            }
                            className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold border border-slate-900/20 text-slate-800 hover:bg-slate-900/5 transition-colors cursor-pointer"
                          >
                            {hiddenParts.has(selectedSpec.id) ? (
                              <>
                                <Eye size={13} />
                                <span>恢复显示</span>
                              </>
                            ) : (
                              <>
                                <EyeOff size={13} />
                                <span>单独隐藏</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="text-[11px] text-slate-500 px-2 py-1.5 bg-slate-900/[0.03] border border-slate-900/8">
                          点击三维机体任意装甲或液压总成读取档案，或选择六大核心分系统特写：
                        </div>
                        {SUBSYSTEM_SHORTCUTS.map((item) => {
                          const active = activePreset === item.id
                          return (
                            <button
                              type="button"
                              key={item.id}
                              onClick={() => {
                                setCameraGroupTab('closeup')
                                selectCameraPreset(item.id)
                              }}
                              className={`w-full text-left px-2.5 py-2 border transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#d96b1f] bg-[#d96b1f]/10'
                                  : 'border-slate-900/10 bg-white hover:border-slate-900/35'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono-tech text-[10px] font-bold text-slate-400">
                                    {item.code}
                                  </span>
                                  <span className="text-xs font-bold text-slate-900">
                                    {item.title}
                                  </span>
                                </div>
                                <span className="font-mono-tech text-[10px] font-bold text-[#c25711]">
                                  {item.metric}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {item.subtitle}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col min-h-0 flex-1">
                    <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-900/10 text-[11px] bg-slate-50">
                      <span className="text-slate-500">
                        6 大总成 · 29 独立命名节点
                      </span>
                      {hiddenParts.size > 0 && (
                        <button
                          type="button"
                          onClick={showAllParts}
                          className="text-[#c25711] font-bold hover:underline cursor-pointer"
                        >
                          全部显示
                        </button>
                      )}
                    </div>
                    <div className="p-2 overflow-y-auto eng-scroll space-y-1">
                      {JGR_ASSEMBLY_GROUPS.map((grp) => {
                        const isOpen = expandedGroups[grp.id]
                        const hiddenInGroup = grp.parts.filter((pid) =>
                          hiddenParts.has(pid),
                        ).length
                        return (
                          <div
                            key={grp.id}
                            className="border border-slate-900/12 bg-white"
                          >
                            <button
                              type="button"
                              onClick={() => toggleGroupExpand(grp.id)}
                              className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-900/[0.04] cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5">
                                {isOpen ? (
                                  <ChevronDown size={13} />
                                ) : (
                                  <ChevronRight size={13} />
                                )}
                                <span>{grp.cnName}</span>
                              </span>
                              <span className="font-mono-tech text-[10px] text-slate-500">
                                {grp.parts.length - hiddenInGroup}/
                                {grp.parts.length}
                              </span>
                            </button>

                            {isOpen && (
                              <div className="border-t border-slate-900/8 divide-y divide-slate-900/6">
                                {grp.parts.map((pid) => {
                                  const pSpec = JGR_PART_CATALOG[pid]
                                  const isHidden = hiddenParts.has(pid)
                                  const isSel = selectedPart === pid
                                  return (
                                    <div
                                      key={pid}
                                      className={`flex items-center justify-between gap-1 px-2.5 py-1 text-[11px] ${
                                        isSel
                                          ? 'bg-[#d96b1f]/12 text-[#c25711] font-bold'
                                          : 'hover:bg-slate-900/[0.03] text-slate-700'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedPart(pid)
                                          focusPartCamera(pid)
                                        }}
                                        onMouseEnter={() => setHoveredPart(pid)}
                                        onMouseLeave={() =>
                                          setHoveredPart(null)
                                        }
                                        className={`flex-1 text-left truncate cursor-pointer ${
                                          isHidden
                                            ? 'line-through opacity-40'
                                            : ''
                                        }`}
                                      >
                                        <span>{pSpec.cnName}</span>
                                        <span className="font-mono-tech text-[10px] text-slate-400 ml-1.5">
                                          {pid}
                                        </span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          togglePartVisibility(pid)
                                        }
                                        className={`p-1 transition-colors cursor-pointer ${
                                          isHidden
                                            ? 'text-slate-400 hover:text-slate-900'
                                            : 'text-slate-600 hover:text-[#c25711]'
                                        }`}
                                        title={
                                          isHidden ? '显示该模块' : '隐藏该模块'
                                        }
                                      >
                                        {isHidden ? (
                                          <EyeOff size={12} />
                                        ) : (
                                          <Eye size={12} />
                                        )}
                                      </button>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== 左下角：固定锚定动作展示演示坞 ==================== */}
          <div className="fixed bottom-4 left-4 z-30 eng-panel h-8 px-1 flex items-center gap-0.5 pointer-events-auto">
            <div className="flex items-center gap-1 px-1.5 mr-0.5 border-r border-slate-900/15 text-[11px] font-bold text-slate-700 whitespace-nowrap">
              <Activity size={12} className="text-[#d96b1f]" />
              <span>动作</span>
            </div>
            {ACTION_SHOWCASES.map((act) => {
              const active = actionMode === act.id
              const activeClass =
                act.id === 'plasma_fire'
                  ? 'eng-seg-btn-cyan'
                  : act.id === 'blade_slash' || act.id === 'overdrive'
                    ? 'eng-seg-btn-orange'
                    : 'eng-seg-btn-dark'
              return (
                <button
                  type="button"
                  key={act.id}
                  onClick={() => handleSelectAction(act.id)}
                  title={act.description}
                  className={`eng-seg-btn ${active ? activeClass : ''}`}
                >
                  {act.shortLabel}
                </button>
              )
            })}
          </div>

          {/* ==================== 右下角：固定锚定云台机位矩阵坞 ==================== */}
          <div className="fixed bottom-4 right-4 z-30 eng-panel h-8 px-1 flex items-center gap-0.5 pointer-events-auto">
            <div className="flex items-center gap-0.5 pr-1 mr-0.5 border-r border-slate-900/15">
              <Camera size={12} className="text-slate-600 mx-1 shrink-0" />
              <button
                type="button"
                onClick={() => setCameraGroupTab('overview')}
                className={`eng-seg-btn text-[11px] ${
                  cameraGroupTab === 'overview' ? 'eng-seg-btn-dark' : ''
                }`}
              >
                全景(7)
              </button>
              <button
                type="button"
                onClick={() => setCameraGroupTab('closeup')}
                className={`eng-seg-btn text-[11px] ${
                  cameraGroupTab === 'closeup' ? 'eng-seg-btn-dark' : ''
                }`}
              >
                特写(6)
              </button>
            </div>

            {visiblePresets.map((preset) => {
              const active = activePreset === preset.id
              return (
                <button
                  type="button"
                  key={preset.id}
                  onClick={() => selectCameraPreset(preset.id)}
                  className={`eng-seg-btn ${active ? 'eng-seg-btn-orange' : ''}`}
                >
                  {preset.cnLabel}
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

export default App
