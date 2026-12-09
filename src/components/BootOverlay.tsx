import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronRight, Pause, Play, ShieldCheck, SkipForward, Video } from 'lucide-react'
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

  // 全程仅在工序切换时触发 React 更新（共 6 次）；进度条采用 scaleX GPU 合成，零 DOM 回流！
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

  useEffect(() => {
    const totalDuration = prefersReduced
      ? BOOT_REDUCED_DURATION_MS
      : BOOT_DURATION_MS
    let lastTime = performance.now()
    let raf = 0

    const tick = (now: number) => {
      const dtMs = Math.min(now - lastTime, 50)
      lastTime = now

      const r = readinessRef.current
      const gpuReady = r.rendererReady && r.firstFrameReady

      // 等待首帧 WebGL 预编译完成后再推进时间轴，确保第 0 秒起绝对丝滑满帧！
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
    bootSceneRef.current.progress = 1
    if (barRef.current) barRef.current.style.transform = 'scaleX(1)'
    if (pctRef.current) pctRef.current.textContent = '100%'
    setExiting(true)
    window.setTimeout(() => {
      bootSceneRef.current.active = false
      onCompleteRef.current()
    }, 320)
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
      className={`fixed inset-0 z-40 pointer-events-none flex flex-col justify-between p-4 md:p-6 select-none text-slate-900 transition-opacity duration-300 ${
        exiting ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* 顶部整备遥测栏 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="eng-panel eng-corners flex items-stretch pointer-events-auto">
          <div className="eng-panel-dark px-3.5 py-2.5 flex flex-col justify-center">
            <div className="text-xs font-bold tracking-[0.2em] text-white">
              泰坦锻造
            </div>
            <div className="font-mono-tech text-[10px] text-[#e8792a] mt-0.5">
              JGR-001 · 铁壁
            </div>
          </div>
          <div className="px-4 py-2.5 flex flex-col justify-center">
            <div className="text-xs font-bold text-slate-900 tracking-wider">
              一号重型机甲吊装整备井 · 实时合体监控
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-600 mt-0.5">
              <Video size={12} className="text-[#d96b1f]" />
              <span>
                当前分镜：
                <strong className="text-slate-900 font-semibold">
                  {awaitingCommander
                    ? '全景英雄基准机位 · 等待指令'
                    : currentStage.shotLabel}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* 右上帧率监控 + 倍速与跳过控制 */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="eng-panel px-3 py-2 flex items-center gap-2">
            <span className="w-2 h-2 bg-emerald-600" />
            <span
              ref={fpsElementRef}
              className="font-mono-tech text-xs font-bold text-slate-800"
            >
              -- FPS
            </span>
          </div>

          {!awaitingCommander && (
            <>
              <div className="eng-panel flex items-center p-0.5">
                {([0.5, 1, 2] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSpeed(s)}
                    className={`font-mono-tech text-[11px] px-2.5 py-1.5 transition-colors cursor-pointer ${
                      speed === s
                        ? 'bg-[#1b212a] text-white font-bold'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
                <div className="w-[1px] h-4 bg-slate-900/15 mx-0.5" />
                <button
                  onClick={() => setPaused((v) => !v)}
                  className="flex items-center gap-1 text-xs px-2.5 py-1.5 font-medium text-slate-700 hover:text-[#d96b1f] transition-colors cursor-pointer"
                >
                  {paused ? <Play size={12} /> : <Pause size={12} />}
                  <span>{paused ? '继续' : '暂停'}</span>
                </button>
              </div>

              <button
                onClick={enterHangar}
                className="eng-panel flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-[#d96b1f] hover:text-[#c25711] transition-colors cursor-pointer"
              >
                <SkipForward size={13} />
                <span>跳过整备</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 中区：左侧紧凑工序轨 + 中央无遮挡视口（仅在 100% 完成时弹出指挥官确认门禁） */}
      <div className="flex items-center justify-between gap-4 my-auto">
        <div className="hidden lg:flex flex-col w-60 eng-panel">
          <div className="eng-panel-dark px-3 py-1.5 flex items-center justify-between text-[11px]">
            <span className="font-semibold tracking-wider">重工吊装工序序列</span>
            <span className="font-mono-tech text-[#e8792a]">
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
                  className={`flex items-center justify-between gap-2 px-2 py-1 text-xs border-l-2 ${
                    done
                      ? 'border-emerald-600 bg-slate-900/[0.02] text-slate-800 font-medium'
                      : active
                        ? 'border-[#d96b1f] bg-[#d96b1f]/10 text-slate-950 font-bold'
                        : 'border-transparent text-slate-400'
                  }`}
                >
                  <span className="truncate">{stage.title}</span>
                  <span
                    className={`font-mono-tech text-[10px] shrink-0 ${
                      done
                        ? 'text-emerald-700'
                        : active
                          ? 'text-[#c25711]'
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
            <div className="eng-panel eng-corners max-w-md w-full pointer-events-auto">
              <div className="eng-panel-dark px-5 py-2.5 flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-[0.18em] text-[#e8792a]">
                  JGR-001 IRON WALL · 出击前最终签收
                </span>
                <ShieldCheck size={15} className="text-emerald-400" />
              </div>
              <div className="px-7 py-6 text-center">
                <div className="text-xs font-semibold tracking-[0.14em] text-emerald-700">
                  29 组重型装甲与液压总成锁死 · 炉芯 3,850 MW 稳态运行
                </div>
                <div className="text-3xl font-bold tracking-[0.22em] text-slate-900 mt-2.5">
                  欢迎指挥官
                </div>
                <div className="text-xs text-slate-600 mt-2 leading-5">
                  JGR-001「铁壁」重型突击机甲已完成全机吊装与激光基准校验，请授权接入工程主控台。
                </div>
                <button
                  onClick={enterHangar}
                  className="mt-5 w-full flex items-center justify-center gap-2 py-3 px-6 bg-[#1b212a] hover:bg-[#d96b1f] text-white text-xs font-bold tracking-[0.18em] transition-colors cursor-pointer"
                >
                  <span>确认进入主控页面</span>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="hidden lg:block w-60" />
      </div>

      {/* 底部零回流 GPU 进度监测台 */}
      <div className="eng-panel eng-corners pointer-events-auto">
        <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="font-mono-tech text-[11px] font-bold px-2 py-0.5 bg-[#1b212a] text-[#f59e0b]">
                {awaitingCommander ? '整备就绪' : currentStage.code}
              </span>
              <span className="text-sm font-bold text-slate-900 truncate">
                {awaitingCommander
                  ? '全机 29 独立机械模块合体与激光扫检完成'
                  : currentStage.title}
              </span>
            </div>
            <div className="text-xs text-slate-600 mt-1 truncate">
              {awaitingCommander
                ? '可点击中央或右侧按钮（或按 Enter / 空格键）切入 360° 工程主控视图。'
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
                onClick={enterHangar}
                className="flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold tracking-wider bg-[#d96b1f] text-white hover:bg-[#b85614] transition-colors cursor-pointer"
              >
                <span>确认进入主控页面</span>
                <ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>

        {/* GPU transform: scaleX 进度轨，彻底杜绝每帧修改 width 引起的浏览器 Layout 回流 */}
        <div className="h-1.5 bg-slate-200 overflow-hidden">
          <div
            ref={barRef}
            className={`h-full origin-left will-change-transform ${
              awaitingCommander ? 'bg-emerald-600' : 'bg-[#d96b1f]'
            }`}
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
      </div>
    </div>
  )
}
