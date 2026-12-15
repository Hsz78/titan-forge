import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronRight,
  Pause,
  Play,
  ShieldCheck,
  SkipForward,
  Video,
} from 'lucide-react'
import {
  ASSEMBLY_STAGES,
  BOOT_DURATION_MS,
  BOOT_REDUCED_DURATION_MS,
  getStageIndexAtProgress,
} from '../assemblyConfig'
import type { BootSceneRef } from './MechModel'

export interface BootOverlayProps {
  bootSceneRef: BootSceneRef
  rendererReady: boolean
  firstFrameReady: boolean
  fpsElementRef: React.RefObject<HTMLSpanElement | null>
  onComplete: () => void
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

export function BootOverlay({
  bootSceneRef,
  rendererReady,
  firstFrameReady,
  fpsElementRef,
  onComplete,
}: BootOverlayProps) {
  const [prefersReduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )

  const [stageIdx, setStageIdx] = useState(0)
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1)
  const [paused, setPaused] = useState(false)
  const [awaitingCommander, setAwaitingCommander] = useState(false)
  const [exiting, setExiting] = useState(false)

  const barRef = useRef<HTMLDivElement>(null)
  const pctRef = useRef<HTMLSpanElement>(null)
  const speedRef = useRef(speed)
  const pausedRef = useRef(paused)
  const lastStageRef = useRef(0)

  useEffect(() => {
    speedRef.current = speed
  }, [speed])
  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  const readinessRef = useRef({
    rendererReady: false,
    firstFrameReady: false,
  })

  useEffect(() => {
    readinessRef.current.rendererReady = rendererReady
    readinessRef.current.firstFrameReady = firstFrameReady
  }, [rendererReady, firstFrameReady])

  const accumulatedMsRef = useRef(0)
  // 整备终结标志：一旦跳过/签收，tick 循环立即停止回写 progress/active，
  // 杜绝提前跳过时 tick 把进度回退、active 重置为 true 导致机甲卡在散架装配态！
  const finishedRef = useRef(false)

  useEffect(() => {
    const totalDuration = prefersReduced
      ? BOOT_REDUCED_DURATION_MS
      : BOOT_DURATION_MS
    let lastTime = performance.now()
    let raf = 0

    const tick = (now: number) => {
      if (finishedRef.current) {
        bootSceneRef.current.progress = 1
        bootSceneRef.current.active = false
        return
      }
      const dtMs = Math.min(now - lastTime, 50)
      lastTime = now

      const r = readinessRef.current
      const gpuReady = r.rendererReady && r.firstFrameReady

      if (gpuReady && !pausedRef.current) {
        accumulatedMsRef.current = Math.min(
          totalDuration,
          accumulatedMsRef.current + dtMs * speedRef.current,
        )
      }

      const progress = gpuReady
        ? clamp01(accumulatedMsRef.current / totalDuration)
        : 0

      bootSceneRef.current.progress = progress
      bootSceneRef.current.active = true

      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${progress.toFixed(4)})`
      }
      if (pctRef.current) {
        pctRef.current.textContent = `${Math.round(progress * 100)}%`
      }

      const nextStage = getStageIndexAtProgress(progress)
      if (nextStage !== lastStageRef.current) {
        lastStageRef.current = nextStage
        setStageIdx(nextStage)
      }

      if (progress >= 1 && gpuReady) {
        setAwaitingCommander(true)
        return
      }

      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [prefersReduced, bootSceneRef])

  const enterHangar = useCallback(() => {
    if (exiting) return
    finishedRef.current = true
    bootSceneRef.current.progress = 1
    bootSceneRef.current.active = false
    if (barRef.current) barRef.current.style.transform = 'scaleX(1)'
    if (pctRef.current) pctRef.current.textContent = '100%'
    setExiting(true)
    window.setTimeout(() => {
      bootSceneRef.current.progress = 1
      bootSceneRef.current.active = false
      onCompleteRef.current()
    }, 180)
  }, [exiting, bootSceneRef])

  useEffect(() => {
    if (!awaitingCommander) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        enterHangar()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [awaitingCommander, enterHangar])

  const currentStage = ASSEMBLY_STAGES[stageIdx]

  return (
    <div
      className={`fixed inset-0 z-40 pointer-events-none flex flex-col justify-between p-4 md:p-6 select-none text-slate-800 transition-opacity duration-200 ${
        exiting ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* 顶部亮白工业精检整备遥测栏 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="studio-card rounded-xl overflow-hidden flex items-stretch pointer-events-auto">
          <div className="bg-[#1b332a] px-4 py-2.5 flex flex-col justify-center text-white">
            <div className="text-xs font-bold tracking-[0.2em]">泰坦锻造</div>
            <div className="font-mono-tech text-[10px] text-[#d6b36a] mt-0.5">
              JGR-001 · 武圣关羽
            </div>
          </div>
          <div className="px-4 py-2.5 flex flex-col justify-center">
            <div className="text-xs font-bold text-slate-900 tracking-wider">
              《环太平洋》万吨重工整备井 · 实时吊装合体监控
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
              <Video size={12} className="text-[#8a682c]" />
              <span>
                当前分镜：
                <strong className="text-slate-900 font-semibold">
                  {awaitingCommander
                    ? '全景英雄基准机位 · 等待指挥官签收'
                    : currentStage.shotLabel}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* 右上帧率 + 倍速 + 暂停 + 跳过整备 */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="studio-card rounded-lg px-3 py-2 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span
              ref={fpsElementRef}
              className="font-mono-tech text-xs font-bold text-slate-900"
            >
              -- FPS
            </span>
          </div>

          {!awaitingCommander && (
            <>
              <div className="studio-card rounded-lg flex items-center p-0.5">
                {([0.5, 1, 2] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    className={`font-mono-tech text-[11px] px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                      speed === s
                        ? 'bg-[#1b332a] text-white font-bold'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
                <div className="w-[1px] h-4 bg-slate-300 mx-0.5" />
                <button
                  type="button"
                  onClick={() => setPaused((v) => !v)}
                  className="flex items-center gap-1 text-xs px-2.5 py-1.5 font-semibold text-slate-700 hover:text-[#8a682c] transition-colors cursor-pointer"
                >
                  {paused ? <Play size={12} /> : <Pause size={12} />}
                  <span>{paused ? '继续' : '暂停'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={enterHangar}
                className="studio-card rounded-lg flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-[#1b332a] hover:text-white transition-colors cursor-pointer"
              >
                <SkipForward size={13} />
                <span>跳过整备</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 中区：左侧 6 步吊装工序轨 + 中央 100% 完成门禁 */}
      <div className="flex items-center justify-between gap-4 my-auto">
        <div className="hidden lg:flex flex-col w-64 studio-card rounded-xl overflow-hidden">
          <div className="bg-[#1b332a] text-white px-3.5 py-2 flex items-center justify-between text-[11px]">
            <span className="font-bold tracking-wider">重工吊装工序序列</span>
            <span className="font-mono-tech text-[#d6b36a]">
              0{Math.min(stageIdx, 5)} / 05
            </span>
          </div>
          <div className="p-2.5 space-y-1.5">
            {ASSEMBLY_STAGES.map((stage) => {
              const done = stageIdx > stage.id || awaitingCommander
              const active = !done && stageIdx === stage.id
              return (
                <div
                  key={stage.id}
                  className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded text-xs border-l-2 ${
                    done
                      ? 'border-emerald-600 bg-emerald-50/70 text-slate-800 font-medium'
                      : active
                        ? 'border-[#8a682c] bg-amber-50 text-slate-950 font-bold'
                        : 'border-transparent text-slate-400'
                  }`}
                >
                  <span className="truncate">{stage.title}</span>
                  <span
                    className={`font-mono-tech text-[10px] shrink-0 ${
                      done
                        ? 'text-emerald-700'
                        : active
                          ? 'text-[#8a682c]'
                          : 'text-slate-400'
                    }`}
                  >
                    {done ? '已锁死' : active ? '作业中' : '待命'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* 100% 拼装完成后的「欢迎指挥官」授权确认面板 */}
        <div className="flex-1 flex items-center justify-center">
          {awaitingCommander && (
            <div
              className="relative rounded-xl overflow-hidden max-w-md w-full pointer-events-auto border border-[#b8933f]/60 shadow-[0_18px_60px_rgba(0,0,0,0.62)]"
              style={{
                background: 'rgba(10, 20, 16, 0.84)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
              }}
            >
              {/* 四角暗金战术刻度线 */}
              <span className="pointer-events-none absolute left-2 top-2 h-4 w-4 border-l border-t border-[#d6b36a]" />
              <span className="pointer-events-none absolute right-2 top-2 h-4 w-4 border-r border-t border-[#d6b36a]" />
              <span className="pointer-events-none absolute left-2 bottom-2 h-4 w-4 border-l border-b border-[#d6b36a]" />
              <span className="pointer-events-none absolute right-2 bottom-2 h-4 w-4 border-r border-b border-[#d6b36a]" />

              <div className="px-8 py-7 text-center">
                <div className="flex items-center justify-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#d6b36a]">
                  <ShieldCheck size={14} />
                  JGR-001 // 武圣 · 关羽
                </div>
                <div className="text-3xl font-bold tracking-[0.22em] text-[#f3ebd9] mt-3">
                  欢迎指挥官
                </div>
                <div className="text-xs text-emerald-200/80 mt-2.5 tracking-[0.08em]">
                  全机整备完毕，核心已上线
                </div>
                <button
                  type="button"
                  onClick={enterHangar}
                  className="mt-6 w-full flex items-center justify-center gap-2 py-3 px-6 rounded-lg bg-gradient-to-r from-[#8a682c] to-[#b8933f] hover:from-[#a07a33] hover:to-[#cda350] text-[#14100a] text-xs font-bold tracking-[0.2em] transition-colors cursor-pointer"
                >
                  <span>启动主控</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="hidden lg:block w-64" />
      </div>

      {/* 底部零回流 GPU scaleX 进度监测台 */}
      <div className="studio-card rounded-xl overflow-hidden pointer-events-auto">
        <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded bg-[#1b332a] text-[#e0c078]">
                {awaitingCommander ? '整备就绪' : currentStage.code}
              </span>
              <span className="text-sm font-bold text-slate-900 truncate">
                {awaitingCommander
                  ? '全机 29 独立重钢模块合体与激光基准扫检完成'
                  : currentStage.title}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1 truncate">
              {awaitingCommander
                ? '可点击中央或右侧按钮（或按 Enter / 空格键）进入 360° 工程主控台。'
                : currentStage.detail}
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="text-[11px] font-medium text-slate-500">
                {awaitingCommander ? '等待指挥官签收' : '总成吊装完成度'}
              </div>
              <span
                ref={pctRef}
                className="font-mono-tech text-xl font-bold text-slate-900"
              >
                0%
              </span>
            </div>

            {awaitingCommander && (
              <button
                type="button"
                onClick={enterHangar}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-xs font-bold tracking-wider bg-[#8a682c] text-white hover:bg-[#1b332a] transition-colors cursor-pointer"
              >
                <span>确认进入主控页面</span>
                <ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="h-1.5 bg-slate-200 overflow-hidden">
          <div
            ref={barRef}
            className={`h-full origin-left will-change-transform ${
              awaitingCommander ? 'bg-emerald-600' : 'bg-[#8a682c]'
            }`}
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
      </div>
    </div>
  )
}
