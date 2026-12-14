import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Focus,
  Grid,
  Layers,
  ListTree,
  RotateCcw,
  RotateCw,
  Shield,
  X,
} from 'lucide-react'
import { MechModel, type CustomCameraTarget } from './components/MechModel'
import { BootOverlay } from './components/BootOverlay'
import {
  createBrightStudioBackgroundTexture,
  createIndustrialStudioEnvMap,
} from './utils/studioEnv'
import {
  CAMERA_PRESETS,
  UNIT_SPECS,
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
} from './data/jgr001Catalog'

// 常量固定数组：严禁在 JSX 中传入内联数组字面量，防止每次重渲染重置 OrbitControls.target！
const INITIAL_ORBIT_TARGET: [number, number, number] = [0.4, 5.6, 0]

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
    title: '重构凤翅战盔与炽金丹凤眼',
    subtitle: '放大双层炽金丹凤目镜 · 流线重枣面甲 · 胸前五绺长髯',
    metric: '武圣头雕',
  },
  {
    id: 'core',
    code: 'SYS-02',
    title: '精密硬表面机械八卦核能炉',
    subtitle: '八组实体阴阳爻机械卦条 · 24齿啮合环 · S曲线太极',
    metric: '4,600 MW',
  },
  {
    id: 'shoulder',
    code: 'SYS-03',
    title: '左肩「忠」· 右肩「义」浮雕巨肩',
    subtitle: '锻造古青铜立体浮雕 × 重枣红盾铭牌 · 弧面战舰肩甲',
    metric: '忠义浮雕',
  },
  {
    id: 'weapon',
    code: 'SYS-04',
    title: '13.2m 青龙偃月重工热能大刀',
    subtitle: '双持合劲无缝衔接 · 龙头青铜护手 · 炽橙热能刃',
    metric: '1.32×高',
  },
  {
    id: 'thruster',
    code: 'SYS-05',
    title: '5 片三段及踝垂坠重装机械披风',
    subtitle: '及踝梯形展开 · 玄青绿外甲×重枣内衬 · 古铜配重下摆',
    metric: '及踝长袍',
  },
  {
    id: 'kneeFoot',
    code: 'SYS-06',
    title: '全包裹腹甲与跟腱重靴',
    subtitle: '360° 密实腹甲玉带 · 四向战裙 · 三趾液压重靴',
    metric: '2,480 t',
  },
]

/** 独立状态徽标：仅由 DOM Ref 驱动悬停提示，鼠标划过 3D 机甲时零 React 重渲染！ */
function App() {
  const orbitRef = useRef<OrbitControlsImpl | null>(null)
  const fpsElementRef = useRef<HTMLSpanElement | null>(null)
  const frameTimeElementRef = useRef<HTMLSpanElement | null>(null)
  const hoverCardRef = useRef<HTMLDivElement | null>(null)
  const hoverIdRef = useRef<HTMLSpanElement | null>(null)
  const hoverMassRef = useRef<HTMLSpanElement | null>(null)
  const hoverNameRef = useRef<HTMLDivElement | null>(null)
  const hoverStatusRef = useRef<HTMLDivElement | null>(null)
  const actionCardRef = useRef<HTMLDivElement | null>(null)

  const bootSceneRef = useRef({
    progress: 0,
    active: true,
  })
  const envMapRef = useRef<THREE.Texture | null>(null)
  const bgTexRef = useRef<THREE.Texture | null>(null)

  const [bootKey, setBootKey] = useState(0)
  const [bootDone, setBootDone] = useState(false)
  const [rendererReady, setRendererReady] = useState(false)
  const [firstFrameReady, setFirstFrameReady] = useState(false)

  useEffect(() => {
    return () => {
      envMapRef.current?.dispose()
      bgTexRef.current?.dispose()
    }
  }, [])

  const [activePreset, setActivePreset] = useState<CameraPresetId | null>(
    'front',
  )
  const [presetTrigger, setPresetTrigger] = useState(0)
  const [customCameraTarget, setCustomCameraTarget] =
    useState<CustomCameraTarget | null>(null)

  const [exploded, setExploded] = useState(false)
  const [cutaway, setCutaway] = useState(false)
  const [wireframeMode, setWireframeMode] = useState(false)
  const [showcase, setShowcase] = useState(false)
  const [actionMode, setActionMode] = useState<ActionShowcaseMode>('stance')

  // 右侧「结构检视器」支持顶部醒目【收起面板】平滑滑出右侧，仅留边缘【展开面板】标签
  const [drawerOpen, setDrawerOpen] = useState(true)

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

  // 纯 DOM Ref 更新悬停卡片（0 React setState，彻底消除 3D 视口划动卡顿与视角抖动！）
  const handleHoverPart = useCallback((id: JgrPartId | null) => {
    const hCard = hoverCardRef.current
    const aCard = actionCardRef.current
    if (!hCard || !aCard) return
    if (id) {
      const spec = JGR_PART_CATALOG[id]
      if (hoverIdRef.current) hoverIdRef.current.textContent = spec.id
      if (hoverMassRef.current) hoverMassRef.current.textContent = spec.mass
      if (hoverNameRef.current) hoverNameRef.current.textContent = spec.cnName
      if (hoverStatusRef.current)
        hoverStatusRef.current.textContent = spec.status
      hCard.style.display = 'block'
      aCard.style.display = 'none'
    } else {
      hCard.style.display = 'none'
      aCard.style.display = 'block'
    }
  }, [])

  const handleFirstFrame = useCallback(() => {
    setFirstFrameReady(true)
  }, [])

  const handleBootComplete = useCallback(() => {
    setBootDone(true)
    setActivePreset('front45')
    setPresetTrigger((n) => n + 1)
  }, [])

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
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const showAllParts = useCallback(() => {
    setHiddenParts(new Set())
  }, [])

  const handleToggleExploded = useCallback(() => {
    setExploded((prev) => !prev)
  }, [])

  const handleSelectAction = useCallback((mode: ActionShowcaseMode) => {
    setActionMode(mode)
    setExploded(false)
  }, [])

  const handleRestoreFull = useCallback(() => {
    setExploded(false)
    setCutaway(false)
    setWireframeMode(false)
    setShowcase(false)
    setActionMode('stance')
    setHiddenParts(new Set())
    setSelectedPart(null)
    selectCameraPreset('front45')
  }, [selectCameraPreset])

  const handleReplayBoot = () => {
    bootSceneRef.current.progress = 0
    bootSceneRef.current.active = true
    setExploded(false)
    setCutaway(false)
    setWireframeMode(false)
    setShowcase(false)
    setActionMode('stance')
    handleHoverPart(null)
    setSelectedPart(null)
    setHiddenParts(new Set())
    setBootDone(false)
    setBootKey((k) => k + 1)
  }

  const toggleGroupExpand = (groupId: JgrAssemblyGroupId) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }))
  }

  const selectedSpec = selectedPart ? JGR_PART_CATALOG[selectedPart] : null
  const activeActionSpec = useMemo(
    () =>
      ACTION_SHOWCASES.find((a) => a.id === actionMode) ?? ACTION_SHOWCASES[0],
    [actionMode],
  )
  const visibleCount = ALL_JGR_PART_IDS.length - hiddenParts.size
  const isModifiedState =
    exploded ||
    cutaway ||
    wireframeMode ||
    showcase ||
    actionMode !== 'stance' ||
    hiddenParts.size > 0

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#e6ecf2] text-slate-800 select-none">
      {/* 60+ FPS 原生抗锯齿亮灰白工业影棚（零 EffectComposer / 切线法线+金属度四通道贴图 / BVH 加速 / 自适应 DPR） */}
      <Canvas
        className="fixed inset-0 w-full h-full"
        dpr={[1, 1.35]}
        shadows
        camera={{ position: [0.3, 5.2, 24.0], fov: 35, near: 0.2, far: 150 }}
        gl={{
          antialias: true,
          stencil: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        onCreated={({ gl, scene }) => {
          gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35))
          gl.shadowMap.enabled = true
          gl.shadowMap.type = THREE.PCFShadowMap

          const bgTex = createBrightStudioBackgroundTexture()
          bgTexRef.current = bgTex
          scene.background = bgTex
          scene.fog = new THREE.FogExp2(0xe6ecf2, 0.011)

          const envTex = createIndustrialStudioEnvMap(gl)
          envMapRef.current = envTex
          scene.environment = envTex
          setRendererReady(true)
        }}
        onPointerMissed={() => {
          if (bootDone) setSelectedPart(null)
        }}
      >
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
          actionMode={actionMode}
          selectedPart={selectedPart}
          hiddenParts={hiddenParts}
          onHoverPart={handleHoverPart}
          onSelectPart={handleSelectPart}
          fpsElementRef={fpsElementRef}
          frameTimeElementRef={frameTimeElementRef}
          onFirstFrame={handleFirstFrame}
        />

        <OrbitControls
          ref={orbitRef}
          makeDefault
          enabled={bootDone}
          target={INITIAL_ORBIT_TARGET}
          enableDamping
          dampingFactor={0.08}
          enablePan
          enableZoom
          minDistance={3.4}
          maxDistance={42}
          minPolarAngle={0.05}
          maxPolarAngle={Math.PI - 0.05}
          onStart={handleUserOrbitStart}
        />
      </Canvas>

      {/* ==================== 28 秒《环太平洋》万吨重工吊装整备启动动画 ==================== */}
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

      {/* ==================== 工程主控台（完整顶部导航栏 + 可折叠右侧检视器 + 底部极简招式胶囊） ==================== */}
      {bootDone && (
        <>
          {/* 左上角：武圣关羽重工铭牌 + 实时 FPS/ms + 零重渲染悬停/招式状态卡 */}
          <div className="fixed top-4 left-4 z-30 flex flex-col gap-2 w-[250px] pointer-events-none">
            <div className="studio-card rounded-xl overflow-hidden pointer-events-auto">
              <div className="bg-[#1b332a] px-3.5 py-2 flex items-center justify-between text-white">
                <div className="flex items-center gap-1.5">
                  <Crosshair size={13} className="text-[#d6b36a]" />
                  <span className="text-[11.5px] font-bold tracking-[0.14em]">
                    泰坦锻造 · 武圣总控
                  </span>
                </div>
                <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-[#7a1919] text-white font-bold">
                  GY-001
                </span>
              </div>

              <div className="px-3.5 py-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-base font-bold tracking-wider text-slate-900">
                    关圣帝君 · 重工
                  </span>
                  <span className="text-[10px] font-bold text-[#8a682c]">
                    万吨重装战将
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1 mt-2 pt-2 border-t border-slate-200">
                  {UNIT_SPECS.map((spec) => (
                    <div key={spec.label} className="min-w-0">
                      <div className="text-[9.5px] text-slate-400 truncate">
                        {spec.label}
                      </div>
                      <div className="font-mono-tech text-[10.5px] font-bold text-slate-900 mt-0.5">
                        {spec.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-2 pt-1.5 border-t border-slate-200/80 flex items-center justify-between text-[10.5px]">
                  <span className="flex items-center gap-1.5 text-slate-500">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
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

            {/* 零重渲染悬停信息卡（由 DOM Ref 直接切换显示） */}
            <div
              ref={hoverCardRef}
              style={{ display: 'none' }}
              className="studio-card rounded-xl px-3.5 py-2 border-l-4 border-l-[#8a682c]"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  ref={hoverIdRef}
                  className="font-mono-tech text-[10.5px] font-bold text-[#8a682c]"
                />
                <span
                  ref={hoverMassRef}
                  className="font-mono-tech text-[10px] text-slate-400"
                />
              </div>
              <div
                ref={hoverNameRef}
                className="text-xs font-bold text-slate-900 mt-0.5"
              />
              <div
                ref={hoverStatusRef}
                className="text-[10.5px] text-emerald-700 font-semibold mt-0.5"
              />
            </div>

            <div
              ref={actionCardRef}
              className="studio-card rounded-xl px-3.5 py-2 border-l-4 border-l-[#1b332a]"
            >
              {selectedSpec ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[10.5px] font-bold text-[#8a682c]">
                      {selectedSpec.id}
                    </span>
                    <span className="font-mono-tech text-[10px] text-slate-400">
                      {selectedSpec.mass}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5">
                    {selectedSpec.cnName}
                  </div>
                  <div className="text-[10.5px] text-emerald-700 font-semibold mt-0.5">
                    {selectedSpec.status}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[11px] font-bold text-slate-900">
                    {exploded
                      ? '29 刚体结构爆炸拆解中'
                      : activeActionSpec.cnLabel}
                  </div>
                  <div className="text-[10.5px] text-slate-500 mt-0.5 leading-4">
                    {exploded
                      ? '已切至工程基准姿态，支持点选任意重钢模块与单独隐藏检视。'
                      : activeActionSpec.description}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* ==================== 完整恢复：右上角抗抖动工程导航总控条 ==================== */}
          <div className="fixed top-4 right-4 z-30 flex items-center justify-end gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={() => setCutaway((v) => !v)}
              className={`nav-btn ${cutaway ? 'nav-btn-jade' : ''}`}
            >
              <Eye size={13} />
              <span>内构透视</span>
            </button>

            <button
              type="button"
              onClick={() => setWireframeMode((v) => !v)}
              className={`nav-btn ${wireframeMode ? 'nav-btn-jade' : ''}`}
            >
              <Grid size={13} />
              <span>拓扑线框</span>
            </button>

            <button
              type="button"
              onClick={handleToggleExploded}
              className={`nav-btn ${exploded ? 'nav-btn-red' : ''}`}
            >
              <Layers size={13} />
              <span>爆炸拆解</span>
            </button>

            <button
              type="button"
              onClick={() => setShowcase((v) => !v)}
              className={`nav-btn ${showcase ? 'nav-btn-bronze' : ''}`}
            >
              <RotateCw size={13} />
              <span>自动巡检</span>
            </button>

            <button
              type="button"
              onClick={handleRestoreFull}
              disabled={!isModifiedState}
              className={`nav-btn ${isModifiedState ? 'nav-btn-bronze' : ''}`}
            >
              <Shield size={13} />
              <span>一键复位</span>
            </button>

            <button
              type="button"
              onClick={handleReplayBoot}
              className="nav-btn nav-btn-jade"
            >
              <RotateCcw size={13} />
              <span>重播整备</span>
            </button>
          </div>

          {/* ==================== 右边缘：收起态常驻【展开面板】小标签 ==================== */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="展开结构检视器面板"
            className={`fixed top-1/2 right-0 -translate-y-1/2 z-30 studio-card rounded-l-xl border-r-0 px-2 py-4 flex flex-col items-center gap-1.5 text-slate-800 hover:bg-[#1b332a] hover:text-white cursor-pointer transition-transform duration-300 ease-out will-change-transform ${
              drawerOpen
                ? 'translate-x-full pointer-events-none'
                : 'translate-x-0'
            }`}
          >
            <ChevronLeft size={16} />
            <span
              className="text-xs font-bold tracking-widest"
              style={{ writingMode: 'vertical-rl' }}
            >
              展开面板
            </span>
          </button>

          {/* ==================== 右侧可折叠「结构检视器」面板 ==================== */}
          <aside
            className={`fixed top-[58px] right-4 bottom-20 z-20 w-[306px] studio-card rounded-xl flex flex-col overflow-hidden transition-transform duration-300 ease-out will-change-transform ${
              drawerOpen
                ? 'translate-x-0'
                : 'translate-x-[calc(100%+24px)] pointer-events-none'
            }`}
          >
            <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-slate-200 bg-slate-50/90 shrink-0">
              <div className="flex items-center gap-2">
                <Crosshair size={14} className="text-[#8a682c]" />
                <span className="text-xs font-bold tracking-wider text-slate-900">
                  结构检视器
                </span>
                <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 font-semibold">
                  {visibleCount}/29
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold text-slate-700 bg-white border border-slate-300 hover:bg-[#1b332a] hover:text-white hover:border-[#1b332a] transition-colors cursor-pointer"
              >
                <span>收起面板</span>
                <ChevronRight size={13} />
              </button>
            </div>

            <div className="flex border-b border-slate-200 bg-slate-100/70 shrink-0">
              <button
                type="button"
                onClick={() => setInspectorTab('info')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  inspectorTab === 'info'
                    ? 'bg-white text-slate-900 border-b-2 border-[#8a682c]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Shield size={12} />
                <span>重工档案</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('tree')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  inspectorTab === 'tree'
                    ? 'bg-white text-slate-900 border-b-2 border-[#8a682c]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <ListTree size={12} />
                <span>总成显隐树</span>
              </button>
            </div>

            {inspectorTab === 'info' ? (
              <div className="p-3 overflow-y-auto studio-scroll space-y-2.5 flex-1">
                {selectedSpec ? (
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
                      <div>
                        <span className="font-mono-tech text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#1b332a] text-[#e0c078]">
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
                      <div className="bg-slate-50 rounded-lg p-2 border border-slate-200">
                        <div className="text-slate-400 text-[10px]">
                          功能分类
                        </div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {selectedSpec.category}
                        </div>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-2 border border-slate-200">
                        <div className="text-slate-400 text-[10px]">
                          单件质量
                        </div>
                        <div className="font-mono-tech font-bold text-slate-900 mt-0.5">
                          {selectedSpec.mass}
                        </div>
                      </div>
                      <div className="col-span-2 bg-slate-50 rounded-lg p-2 border border-slate-200">
                        <div className="text-slate-400 text-[10px]">
                          重工金属工艺
                        </div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          战舰玄青绿四通道 PBR / 锻造古青铜 / 重油污拉丝枪灰钢
                        </div>
                      </div>
                    </div>

                    <div className="text-xs leading-5 text-slate-600 bg-white rounded-lg p-2.5 border border-slate-200">
                      {selectedSpec.description}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => focusPartCamera(selectedSpec.id)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold bg-[#1b332a] hover:bg-[#8a682c] text-white transition-colors cursor-pointer"
                      >
                        <Focus size={13} />
                        <span>飞镜特写</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePartVisibility(selectedSpec.id)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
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
                    <div className="text-[11px] text-slate-500 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80">
                      点选三维机体任意模块查阅档案，或点击下方直达六大武圣核心特写：
                    </div>
                    {SUBSYSTEM_SHORTCUTS.map((item) => {
                      const active = activePreset === item.id
                      return (
                        <button
                          type="button"
                          key={item.id}
                          onClick={() => selectCameraPreset(item.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'border-[#8a682c] bg-amber-50/70'
                              : 'border-slate-200/90 bg-white hover:border-slate-400'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono-tech text-[10px] font-bold text-slate-400 shrink-0">
                                {item.code}
                              </span>
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {item.title}
                              </span>
                            </div>
                            <span className="font-mono-tech text-[10px] font-bold text-[#8a682c] shrink-0">
                              {item.metric}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 mt-0.5">
                            {item.subtitle}
                          </div>
                        </button>
                      )
                    })}

                    <div className="pt-2 mt-2 border-t border-slate-200">
                      <div className="text-[10.5px] font-bold text-slate-500 mb-1.5">
                        全景云台机位
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {CAMERA_PRESETS.filter(
                          (p) => p.group === 'overview',
                        ).map((p) => (
                          <button
                            type="button"
                            key={p.id}
                            onClick={() => selectCameraPreset(p.id)}
                            className={`py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                              activePreset === p.id
                                ? 'bg-[#1b332a] text-white border-[#1b332a]'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            {p.cnLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col min-h-0 flex-1">
                <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200 text-[11px] bg-slate-50">
                  <span className="text-slate-500">6 大总成 · 29 独立刚体</span>
                  {hiddenParts.size > 0 && (
                    <button
                      type="button"
                      onClick={showAllParts}
                      className="text-[#8a682c] font-bold hover:underline cursor-pointer"
                    >
                      全部显示
                    </button>
                  )}
                </div>
                <div className="p-2 overflow-y-auto studio-scroll space-y-1 flex-1">
                  {JGR_ASSEMBLY_GROUPS.map((grp) => {
                    const isOpen = expandedGroups[grp.id]
                    const hiddenInGroup = grp.parts.filter((pid) =>
                      hiddenParts.has(pid),
                    ).length
                    return (
                      <div
                        key={grp.id}
                        className="border border-slate-200 rounded-lg bg-white overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => toggleGroupExpand(grp.id)}
                          className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            {isOpen ? (
                              <ChevronDown size={13} />
                            ) : (
                              <ChevronRight size={13} />
                            )}
                            <span>{grp.cnName}</span>
                          </span>
                          <span className="font-mono-tech text-[10px] text-slate-400">
                            {grp.parts.length - hiddenInGroup}/
                            {grp.parts.length}
                          </span>
                        </button>

                        {isOpen && (
                          <div className="border-t border-slate-100 divide-y divide-slate-100">
                            {grp.parts.map((pid) => {
                              const pSpec = JGR_PART_CATALOG[pid]
                              const isHidden = hiddenParts.has(pid)
                              const isSel = selectedPart === pid
                              return (
                                <div
                                  key={pid}
                                  className={`flex items-center justify-between gap-1 px-2.5 py-1 text-[11px] ${
                                    isSel
                                      ? 'bg-amber-50 text-[#8a682c] font-bold'
                                      : 'hover:bg-slate-50 text-slate-700'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedPart(pid)
                                      focusPartCamera(pid)
                                    }}
                                    className={`flex-1 text-left truncate cursor-pointer ${
                                      isHidden ? 'line-through opacity-40' : ''
                                    }`}
                                  >
                                    <span>{pSpec.cnName}</span>
                                    <span className="font-mono-tech text-[10px] text-slate-400 ml-1.5">
                                      {pid}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => togglePartVisibility(pid)}
                                    className={`p-1 transition-colors cursor-pointer ${
                                      isHidden
                                        ? 'text-slate-400 hover:text-slate-900'
                                        : 'text-slate-500 hover:text-[#8a682c]'
                                    }`}
                                    title={isHidden ? '显示该模块' : '隐藏该模块'}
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
          </aside>

          {/* ==================== 底部居中：极简磨砂白胶囊招式与特写控制栏（自适应防截断！） ==================== */}
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 studio-pill rounded-full px-2.5 py-1.5 flex items-center gap-1 whitespace-nowrap max-w-[96vw] pointer-events-auto">
            {ACTION_SHOWCASES.map((act) => {
              const active = !exploded && actionMode === act.id
              const cls =
                act.id === 'drag_slash' || act.id === 'cleave'
                  ? 'pill-btn-red'
                  : 'pill-btn-jade'
              return (
                <button
                  type="button"
                  key={act.id}
                  onClick={() => handleSelectAction(act.id)}
                  title={act.description}
                  className={`pill-btn ${active ? cls : ''}`}
                >
                  {act.shortLabel}
                </button>
              )
            })}

            <div className="w-[1px] h-5 bg-slate-300/80 mx-1 shrink-0" />

            <button
              type="button"
              onClick={() => selectCameraPreset('head')}
              className={`pill-btn ${
                activePreset === 'head' ? 'pill-btn-bronze' : ''
              }`}
            >
              <Focus size={13} />
              <span>武圣头盔</span>
            </button>

            <button
              type="button"
              onClick={() => selectCameraPreset('core')}
              className={`pill-btn ${
                activePreset === 'core' ? 'pill-btn-bronze' : ''
              }`}
            >
              <Focus size={13} />
              <span>核心特写</span>
            </button>

            <button
              type="button"
              onClick={handleRestoreFull}
              className="pill-btn"
              title="重置视角与初始立刀捋须势"
            >
              <RotateCcw size={13} />
              <span>重置视角</span>
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export default App
