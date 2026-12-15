import type { ActionShowcaseMode } from '../data/jgr001Catalog'

/**
 * 武圣关圣帝君 × 《环太平洋》春秋大刀 / 青龙偃月刀「武器优先 + 双臂二连杆解析 IK」动作系统
 * 严格遵循传统武术「沉肩坠肘、含胸拔背、腰马合一、前手导向后手发力」力学规范：
 * 1. 统一青龙大刀在胸腔空间中以直观 YXZ 轨迹编排（0,0,0 = 刀竖直朝上、锋刃朝前），彻底杜绝拄地态与挥斩态割裂或倒刃！
 * 2. 左右双臂均支持零分配 2-Bone 解析 IK 精准锁合刀柄前后把位（误差 < 0.001），「沉肩坠肘」极向量杜绝双手张开僵硬！
 * 3. 立刀捋须右手 IK 紧贴活态呼吸微倾拄地巨刀；抱拳礼双臂环抱成圆；拖刀计与力劈华山全程真实双手合劲！
 */
export interface RigPose {
  // 1. 下盘重心（pelvis）
  pelvisX: number
  pelvisY: number
  pelvisZ: number
  pelvisRx: number
  pelvisRy: number
  pelvisRz: number
  // 2. 腰腹扭转（spine）
  spineRx: number
  spineRy: number
  spineRz: number
  // 3. 胸肩传导（chest）
  chestRx: number
  chestRy: number
  chestRz: number
  // 4. 头部（视线锁敌 + 武圣威严凝视）
  headRx: number
  headRyOffset: number
  // 5. 左右臂 FK 基础姿态（抱拳礼 / 立刀捋须左手 / 拖刀左手护胸引手；IK 权重 > 0 时平滑切入双持锁柄）
  armLRx: number
  armLRy: number
  armLRz: number
  elbowLRx: number
  armRRx: number
  armRRy: number
  armRRz: number
  elbowRRx: number
  // 6. 统一青龙偃月大刀编排通道（胸腔局部空间坐标 + YXZ 欧拉角：pitch>0 前劈、pitch<0 后仰/拖刀）
  weaponAttach: number
  weaponX: number
  weaponY: number
  weaponZ: number
  weaponPitch: number
  weaponYaw: number
  weaponRoll: number
  stancePoise: number
  // 7. 双手二连杆解析 IK 锁柄权重与把位（rightGripY 前手导向、leftGripY 后手发力）
  rightHandOnShaft: number
  rightGripY: number
  leftHandOnShaft: number
  leftGripY: number
  // 8. 左右下肢（稳固丁字步 / 并步马步 / 低弓拖刀步 / 腾身劈斩弓步）
  hipLRx: number
  hipLRz: number
  kneeLRx: number
  ankleLRx: number
  hipRRx: number
  hipRRz: number
  kneeRRx: number
  ankleRRx: number
  // 9. 战斗特效与冲击信号
  slashTrail: number
  slashTrailVertical: number
  shockwave: number
  impactFlash: number
  cameraShake: number
  beardStrokeDrive: number
}

/** 物理惯性二次随动（五绺机械长髯 × 2 节 + 5 片及踝三段重装机械披风 + 四向重装战裙） */
export interface SecondaryMotionState {
  beardPitch: number
  beardSway: number
  capeSeg0Pitch: number
  capeSeg1Pitch: number
  capeSeg2Pitch: number
  capeSideSway: number
  capeFlare: number
  skirtFrontLag: number
  skirtLeftLag: number
  skirtRightLag: number
  skirtRearLag: number
}

export const ZERO_RIG_POSE: RigPose = {
  pelvisX: 0,
  pelvisY: 0,
  pelvisZ: 0,
  pelvisRx: 0,
  pelvisRy: 0,
  pelvisRz: 0,
  spineRx: 0,
  spineRy: 0,
  spineRz: 0,
  chestRx: 0,
  chestRy: 0,
  chestRz: 0,
  headRx: 0,
  headRyOffset: 0,
  armLRx: 0,
  armLRy: 0,
  armLRz: 0,
  elbowLRx: 0,
  armRRx: 0,
  armRRy: 0,
  armRRz: 0,
  elbowRRx: 0,
  weaponAttach: 0,
  weaponX: 2.6,
  weaponY: 4.5,
  weaponZ: 1.4,
  weaponPitch: 0,
  weaponYaw: 0.3,
  weaponRoll: 0,
  stancePoise: 0,
  rightHandOnShaft: 0,
  rightGripY: 1.1,
  leftHandOnShaft: 0,
  leftGripY: -1.0,
  hipLRx: 0,
  hipLRz: 0,
  kneeLRx: 0,
  ankleLRx: 0,
  hipRRx: 0,
  hipRRz: 0,
  kneeRRx: 0,
  ankleRRx: 0,
  slashTrail: 0,
  slashTrailVertical: 0,
  shockwave: 0,
  impactFlash: 0,
  cameraShake: 0,
  beardStrokeDrive: 0,
}

type PoseKey = keyof RigPose
const POSE_KEYS = Object.keys(ZERO_RIG_POSE) as PoseKey[]

type ChainGroup = 'lower' | 'waist' | 'chest' | 'weapon' | 'blend' | 'fx'

const KEY_TO_CHAIN: Record<PoseKey, ChainGroup> = {
  pelvisX: 'lower',
  pelvisY: 'lower',
  pelvisZ: 'lower',
  pelvisRx: 'lower',
  pelvisRy: 'lower',
  pelvisRz: 'lower',
  hipLRx: 'lower',
  hipLRz: 'lower',
  kneeLRx: 'lower',
  ankleLRx: 'lower',
  hipRRx: 'lower',
  hipRRz: 'lower',
  kneeRRx: 'lower',
  ankleRRx: 'lower',

  spineRx: 'waist',
  spineRy: 'waist',
  spineRz: 'waist',

  chestRx: 'chest',
  chestRy: 'chest',
  chestRz: 'chest',
  headRx: 'chest',
  headRyOffset: 'chest',

  armLRx: 'weapon',
  armLRy: 'weapon',
  armLRz: 'weapon',
  elbowLRx: 'weapon',
  armRRx: 'weapon',
  armRRy: 'weapon',
  armRRz: 'weapon',
  elbowRRx: 'weapon',
  weaponX: 'weapon',
  weaponY: 'weapon',
  weaponZ: 'weapon',
  weaponPitch: 'weapon',
  weaponYaw: 'weapon',
  weaponRoll: 'weapon',
  stancePoise: 'weapon',
  beardStrokeDrive: 'weapon',

  weaponAttach: 'blend',
  rightHandOnShaft: 'blend',
  rightGripY: 'blend',
  leftHandOnShaft: 'blend',
  leftGripY: 'blend',

  slashTrail: 'fx',
  slashTrailVertical: 'fx',
  shockwave: 'fx',
  impactFlash: 'fx',
  cameraShake: 'fx',
}

const CHAIN_SPRING: Record<ChainGroup, { omega: number; zeta: number }> = {
  lower: { omega: 12.5, zeta: 0.92 },
  waist: { omega: 14.0, zeta: 0.88 },
  chest: { omega: 14.5, zeta: 0.86 },
  weapon: { omega: 16.0, zeta: 0.85 },
  blend: { omega: 12.0, zeta: 0.96 },
  fx: { omega: 22.0, zeta: 0.96 },
}

const CHAIN_LAG_SECONDS: Record<ChainGroup, number> = {
  lower: 0.0,
  waist: 0.08,
  chest: 0.14,
  weapon: 0.2,
  blend: 0.06,
  fx: 0.2,
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

function smoothstep01(u: number): number {
  const t = clamp01(u)
  return t * t * (3 - 2 * t)
}

/** 爆发前段：由静止急速加速（easeInQuart），制造蓄力后的雷霆爆发。 */
function easeInQuart(u: number): number {
  const t = clamp01(u)
  return t * t * t * t
}

/** 力竭回正段：极快脱离打击点后缓慢收势（easeOutCubic），呈现液压阻尼缓冲。 */
function easeOutCubic(u: number): number {
  const inv = 1 - clamp01(u)
  return 1 - inv * inv * inv
}

interface PoseStage {
  t: number
  pose: Partial<RigPose>
}

// ============================================================================
// 四套春秋大刀 / 青龙偃月刀真实武术动作编排（武器优先 + 双手二连杆 IK 沉肩坠肘合劲）
// ============================================================================

/** ① 默认待机——【立刀捋须·威震华夏】（稳固丁字步、右手 IK 紧握活态呼吸微倾拄地巨刀、左手沉肘收束优雅捋须） */
export const STANCE_BASE: Partial<RigPose> = {
  pelvisY: -0.18,
  pelvisZ: 0.04,
  pelvisRy: 0.18,
  spineRx: 0.02,
  spineRy: 0.07,
  chestRx: 0.01,
  headRx: 0.03,
  headRyOffset: -0.05,
  hipLRx: -0.24,
  hipLRz: -0.04,
  kneeLRx: 0.42,
  ankleLRx: -0.18,
  hipRRx: 0.1,
  hipRRz: 0.06,
  kneeRRx: 0.22,
  ankleRRx: -0.32,
  // 左手沉肩坠肘优雅轻抚长髯外侧（完美让出胸口机械八卦核心！）
  armLRx: -0.96,
  armLRy: 0.62,
  armLRz: 0.16,
  elbowLRx: -1.32,
  // 右手二连杆 IK 紧贴拄地大刀 y=+1.65 把位，随呼吸与刀杆微倾灵动随动，彻底告别死板固定！
  armRRx: -0.36,
  armRRy: -0.06,
  armRRz: 0.04,
  elbowRRx: -0.44,
  weaponAttach: 0.0,
  weaponX: 2.38,
  weaponY: 3.95,
  weaponZ: 1.85,
  weaponPitch: 0.06,
  weaponYaw: 0.25,
  weaponRoll: -0.06,
  rightHandOnShaft: 1.0,
  rightGripY: 1.65,
  leftHandOnShaft: 0.0,
  leftGripY: -1.0,
}

/** ② 【抱拳礼·义薄云天】（大刀侧立地面、沉肩坠肘微开吸气 → 双臂环抱成圆、左掌掩右拳悬于胸前庄严致意！） */
export const SALUTE_STAGES: PoseStage[] = [
  {
    t: 0.0,
    pose: {
      pelvisY: -0.14,
      hipLRx: -0.16,
      kneeLRx: 0.32,
      ankleLRx: -0.16,
      hipRRx: -0.16,
      kneeRRx: 0.32,
      ankleRRx: -0.16,
      armLRx: -0.18,
      armLRz: 0.04,
      elbowLRx: -0.34,
      armRRx: -0.18,
      armRRz: -0.04,
      elbowRRx: -0.34,
      weaponAttach: 0.0,
      rightHandOnShaft: 0.0,
      leftHandOnShaft: 0.0,
    },
  },
  // 吸气含胸聚劲（紧凑坠肘微开，绝不大字张臂）
  {
    t: 0.52,
    pose: {
      pelvisY: -0.28,
      spineRx: -0.04,
      hipLRx: -0.28,
      hipLRz: 0.03,
      kneeLRx: 0.56,
      ankleLRx: -0.28,
      hipRRx: -0.28,
      hipRRz: -0.03,
      kneeRRx: 0.56,
      ankleRRx: -0.28,
      armLRx: -0.46,
      armLRy: 0.16,
      armLRz: -0.12,
      elbowLRx: -0.64,
      armRRx: -0.46,
      armRRy: -0.16,
      armRRz: 0.12,
      elbowRRx: -0.64,
      weaponAttach: 0.0,
      rightHandOnShaft: 0.0,
      leftHandOnShaft: 0.0,
    },
  },
  // 沉肩坠肘、双臂环抱成圆：左掌掩右拳紧贴于胸前 Z ≈ +2.05（掌拳相接、肘尖下垂！）
  {
    t: 1.15,
    pose: {
      pelvisY: -0.22,
      spineRx: 0.05,
      chestRx: 0.04,
      headRx: 0.09,
      hipLRx: -0.22,
      hipLRz: 0.03,
      kneeLRx: 0.44,
      ankleLRx: -0.22,
      hipRRx: -0.22,
      hipRRz: -0.03,
      kneeRRx: 0.44,
      ankleRRx: -0.22,
      // 抱拳礼：肩先前抬外展，肘部保持在胸甲前方 Z>1.3，再向内合抱，杜绝小臂穿胸
      armLRx: -0.58,
      armLRy: 1.2,
      armLRz: -0.05,
      elbowLRx: -1.62,
      armRRx: -0.58,
      armRRy: -1.2,
      armRRz: 0.05,
      elbowRRx: -1.62,
      weaponAttach: 0.0,
      rightHandOnShaft: 0.0,
      leftHandOnShaft: 0.0,
      impactFlash: 0.24,
    },
  },
  {
    t: 3.15,
    pose: {
      pelvisY: -0.2,
      spineRx: 0.05,
      chestRx: 0.03,
      headRx: 0.08,
      hipLRx: -0.2,
      hipLRz: 0.03,
      kneeLRx: 0.4,
      ankleLRx: -0.2,
      hipRRx: -0.2,
      hipRRz: -0.03,
      kneeRRx: 0.4,
      ankleRRx: -0.2,
      // 抱拳礼：肩先前抬外展，肘部保持在胸甲前方 Z>1.3，再向内合抱，杜绝小臂穿胸
      armLRx: -0.58,
      armLRy: 1.2,
      armLRz: -0.05,
      elbowLRx: -1.62,
      armRRx: -0.58,
      armRRy: -1.2,
      armRRz: 0.05,
      elbowRRx: -1.62,
      weaponAttach: 0.0,
      rightHandOnShaft: 0.0,
      leftHandOnShaft: 0.0,
    },
  },
  {
    t: 4.3,
    pose: {
      pelvisY: -0.14,
      hipLRx: -0.16,
      kneeLRx: 0.32,
      ankleLRx: -0.16,
      hipRRx: -0.16,
      kneeRRx: 0.32,
      ankleRRx: -0.16,
      armLRx: -0.18,
      armLRz: 0.04,
      elbowLRx: -0.34,
      armRRx: -0.18,
      armRRz: -0.04,
      elbowRRx: -0.34,
      weaponAttach: 0.0,
      rightHandOnShaft: 0.0,
      leftHandOnShaft: 0.0,
    },
  },
]

/** ③ 【拖刀计·回马斩】（提刀低桩侧身隐刀后拖 + 左手沉肘护胸引势 → 拧腰双手合握刀柄 180° 回马横斩 → 低弓双持压刀定势！） */
export const DRAG_SLASH_STAGES: PoseStage[] = [
  // 0. 顺势提刀起势（紧接拄地立刀坐标无缝丝滑提起，外倾避开右肩！）
  {
    t: 0.0,
    pose: {
      ...STANCE_BASE,
      weaponAttach: 1.0,
      weaponX: 3.15,
      weaponY: 4.75,
      weaponZ: 1.65,
      weaponPitch: 0.08,
      weaponYaw: 0.42,
      weaponRoll: -0.34,
      rightHandOnShaft: 1.0,
      rightGripY: 0.8,
      leftHandOnShaft: 0.0,
      leftGripY: -0.95,
    },
  },
  // 1. 低桩侧身隐刀拖步蓄力（右臂沉肩后拖巨刀低掠右后外侧，左手紧收护胸引势绝不张臂！）
  {
    t: 1.08,
    pose: {
      pelvisY: -0.62,
      pelvisZ: -0.26,
      pelvisRy: -0.86,
      spineRx: 0.14,
      spineRy: -0.32,
      chestRx: 0.06,
      chestRy: -0.16,
      headRx: 0.04,
      headRyOffset: 0.14,
      hipLRx: -0.56,
      hipLRz: -0.1,
      kneeLRx: 0.96,
      ankleLRx: -0.4,
      hipRRx: 0.22,
      hipRRz: 0.12,
      kneeRRx: 0.36,
      ankleRRx: -0.58,
      // 左手沉肩屈肘护胸引手（紧收胸前偏左，彻底消除风车张臂！）
      armLRx: -0.94,
      armLRy: 0.48,
      armLRz: 0.08,
      elbowLRx: -1.24,
      // 巨刀低拖于右后外侧（外移避开右肩与右腿 > 1.25，刀刃后掠低悬！）
      weaponAttach: 1.0,
      weaponX: 3.45,
      weaponY: 5.2,
      weaponZ: 0.35,
      weaponPitch: -1.78,
      weaponYaw: 0.68,
      weaponRoll: -0.38,
      rightHandOnShaft: 1.0,
      rightGripY: -0.2,
      leftHandOnShaft: 0.0,
      leftGripY: -0.95,
    },
  },
  // 2. 骤然拧腰启动回马横扫（腰胯先甩，左手平滑精准扣合后柄，前手导向后手发力！）
  {
    t: 1.56,
    pose: {
      pelvisY: -0.54,
      pelvisZ: 0.16,
      pelvisRy: 0.24,
      spineRx: 0.12,
      spineRy: 0.18,
      chestRx: 0.06,
      chestRy: 0.12,
      headRx: 0.02,
      hipLRx: -0.5,
      hipLRz: -0.08,
      kneeLRx: 0.88,
      ankleLRx: -0.38,
      hipRRx: -0.12,
      hipRRz: 0.1,
      kneeRRx: 0.52,
      ankleRRx: -0.4,
      armLRx: -0.82,
      armLRy: 0.42,
      armLRz: 0.1,
      elbowLRx: -0.92,
      // 双手合握刀柄于胸前右侧启势横扫（yaw = +0.76 → 接下来狂扫至 -0.54！）
      weaponAttach: 1.0,
      weaponX: 0.65,
      weaponY: 6.18,
      weaponZ: 2.32,
      weaponPitch: 1.24,
      weaponYaw: 0.72,
      weaponRoll: -1.08,
      rightHandOnShaft: 1.0,
      rightGripY: 0.88,
      leftHandOnShaft: 1.0,
      leftGripY: -0.95,
      slashTrail: 0.85,
      slashTrailVertical: 0.0,
      impactFlash: 0.72,
    },
  },
  // 3. 雷霆回马大横扫爆发点（双手合握前推后拉，巨刃于身前划出 180°+ 炽橙热能弧！）
  {
    t: 1.94,
    pose: {
      pelvisY: -0.52,
      pelvisZ: 0.44,
      pelvisRy: 0.9,
      spineRx: 0.1,
      spineRy: 0.34,
      chestRx: 0.05,
      chestRy: 0.16,
      headRx: 0.02,
      hipLRx: -0.48,
      hipLRz: -0.08,
      kneeLRx: 0.86,
      ankleLRx: -0.38,
      hipRRx: -0.26,
      hipRRz: 0.1,
      kneeRRx: 0.64,
      ankleRRx: -0.38,
      armLRx: -0.78,
      armLRy: 0.38,
      armLRz: 0.08,
      elbowLRx: -0.88,
      weaponAttach: 1.0,
      weaponX: -0.08,
      weaponY: 6.32,
      weaponZ: 2.38,
      weaponPitch: 1.3,
      weaponYaw: -0.52,
      weaponRoll: -1.2,
      rightHandOnShaft: 1.0,
      rightGripY: 0.88,
      leftHandOnShaft: 1.0,
      leftGripY: -0.95,
      slashTrail: 1.0,
      slashTrailVertical: 0.0,
      impactFlash: 0.96,
      cameraShake: 0.18,
    },
  },
  // 4. 低弓步双手合握斜擎压刀顿挫定势（前手控锋、后手扣柄沉腰，双肘下坠收束，威仪如山！）
  {
    t: 2.62,
    pose: {
      pelvisY: -0.54,
      pelvisZ: 0.24,
      pelvisRy: 0.3,
      spineRx: 0.08,
      spineRy: 0.12,
      chestRy: 0.06,
      headRx: 0.03,
      hipLRx: -0.52,
      hipLRz: -0.08,
      kneeLRx: 0.9,
      ankleLRx: -0.38,
      hipRRx: 0.18,
      hipRRz: 0.1,
      kneeRRx: 0.3,
      ankleRRx: -0.48,
      armLRx: -0.76,
      armLRy: 0.42,
      armLRz: 0.1,
      elbowLRx: -0.9,
      weaponAttach: 1.0,
      weaponX: 0.28,
      weaponY: 6.08,
      weaponZ: 2.2,
      weaponPitch: 0.84,
      weaponYaw: 0.34,
      weaponRoll: -0.58,
      rightHandOnShaft: 1.0,
      rightGripY: 0.95,
      leftHandOnShaft: 1.0,
      leftGripY: -1.05,
      slashTrail: 0.0,
      slashTrailVertical: 0.0,
      impactFlash: 0.0,
      cameraShake: 0.0,
    },
  },
  {
    t: 3.72,
    pose: {
      pelvisY: -0.5,
      pelvisZ: 0.22,
      pelvisRy: 0.28,
      spineRx: 0.07,
      spineRy: 0.1,
      chestRy: 0.05,
      headRx: 0.03,
      hipLRx: -0.5,
      hipLRz: -0.08,
      kneeLRx: 0.86,
      ankleLRx: -0.36,
      hipRRx: 0.16,
      hipRRz: 0.1,
      kneeRRx: 0.28,
      ankleRRx: -0.44,
      armLRx: -0.74,
      armLRy: 0.42,
      armLRz: 0.1,
      elbowLRx: -0.88,
      weaponAttach: 1.0,
      weaponX: 0.3,
      weaponY: 6.12,
      weaponZ: 2.18,
      weaponPitch: 0.8,
      weaponYaw: 0.32,
      weaponRoll: -0.54,
      rightHandOnShaft: 1.0,
      rightGripY: 0.95,
      leftHandOnShaft: 1.0,
      leftGripY: -1.05,
    },
  },
  {
    t: 4.8,
    pose: {
      ...STANCE_BASE,
      weaponAttach: 1.0,
      weaponX: 3.15,
      weaponY: 4.75,
      weaponZ: 1.65,
      weaponPitch: 0.08,
      weaponYaw: 0.42,
      weaponRoll: -0.34,
      rightHandOnShaft: 1.0,
      rightGripY: 0.8,
      leftHandOnShaft: 0.0,
      leftGripY: -0.95,
    },
  },
]

/** ④ 【青龙出海·力劈华山】（全程真实双手合握！沉胯聚劲 → 腾身双持擎刀过顶不架肘 → 身刀合一雷霆纵劈急停顿挫！） */
export const CLEAVE_STAGES: PoseStage[] = [
  // 0. 起势双持合刀（右手前握、左手后扣）
  {
    t: 0.0,
    pose: {
      ...STANCE_BASE,
      weaponAttach: 1.0,
      weaponX: 0.35,
      weaponY: 6.55,
      weaponZ: 2.38,
      weaponPitch: 0.24,
      weaponYaw: 0.24,
      weaponRoll: -0.44,
      rightHandOnShaft: 1.0,
      rightGripY: 0.88,
      leftHandOnShaft: 1.0,
      leftGripY: -0.92,
    },
  },
  // 1. 沉胯蓄势、双手紧合把位、双肘内收下坠（含胸拔背蓄满山岳整劲！）
  {
    t: 0.52,
    pose: {
      pelvisY: -0.58,
      pelvisZ: -0.2,
      pelvisRy: -0.18,
      spineRx: 0.1,
      spineRy: -0.08,
      hipLRx: -0.48,
      hipLRz: -0.06,
      kneeLRx: 0.86,
      ankleLRx: -0.38,
      hipRRx: -0.44,
      hipRRz: 0.06,
      kneeRRx: 0.8,
      ankleRRx: -0.36,
      armLRx: -0.84,
      armLRy: 0.44,
      armLRz: 0.12,
      elbowLRx: -0.86,
      weaponAttach: 1.0,
      weaponX: 0.32,
      weaponY: 6.38,
      weaponZ: 2.36,
      weaponPitch: 0.18,
      weaponYaw: 0.22,
      weaponRoll: -0.46,
      rightHandOnShaft: 1.0,
      rightGripY: 0.88,
      leftHandOnShaft: 1.0,
      leftGripY: -0.92,
    },
  },
  // 2. 力拔山兮 · 蹬地腾身 + 双手合握高擎巨刀过顶（双臂内收沉肩，绝不架成“两扇门”，刀身避开凤翅与披风！）
  {
    t: 1.24,
    pose: {
      pelvisY: 0.56,
      pelvisZ: 0.08,
      pelvisRy: -0.14,
      spineRx: -0.14,
      spineRy: -0.06,
      chestRx: -0.08,
      headRx: -0.06,
      hipLRx: -0.42,
      hipLRz: -0.06,
      kneeLRx: 0.74,
      ankleLRx: 0.2,
      hipRRx: 0.16,
      hipRRz: 0.06,
      kneeRRx: 0.34,
      ankleRRx: 0.2,
      armLRx: -2.02,
      armLRy: 0.36,
      armLRz: 0.12,
      elbowLRx: -0.58,
      // 双手高擎于前额右上方（pitch = -0.54 刀锋昂扬向后上方蓄势，100% 避开头盔凤翅！）
      weaponAttach: 1.0,
      weaponX: 0.42,
      weaponY: 9.2,
      weaponZ: 1.88,
      weaponPitch: -0.54,
      weaponYaw: 0.22,
      weaponRoll: -0.38,
      rightHandOnShaft: 1.0,
      rightGripY: 0.85,
      leftHandOnShaft: 1.0,
      leftGripY: -0.9,
      impactFlash: 0.38,
    },
  },
  // 3. 身刀合一 · 雷霆纵劈砸地急停顿挫（前手前推压刀、后手猛拉杠杆，弯月锋刃精准急停于地平上方 0.45~0.65！）
  {
    t: 1.66,
    pose: {
      pelvisY: -0.68,
      pelvisZ: 0.62,
      pelvisRy: 0.16,
      spineRx: 0.2,
      spineRy: 0.08,
      chestRx: 0.12,
      headRx: 0.04,
      hipLRx: -0.6,
      hipLRz: -0.06,
      kneeLRx: 1.0,
      ankleLRx: -0.4,
      hipRRx: 0.2,
      hipRRz: 0.08,
      kneeRRx: 0.38,
      ankleRRx: -0.58,
      armLRx: -0.82,
      armLRy: 0.42,
      armLRz: 0.1,
      elbowLRx: -0.9,
      // 顺正前偏右纵劈通道下斩（Z=2.45, Y=6.32），双腿与躯干全程 > 1.2 零穿模，双手 0.000 锁柄，刀尖劈至 Y≈0.55！
      weaponAttach: 1.0,
      weaponX: 0.48,
      weaponY: 6.32,
      weaponZ: 2.45,
      weaponPitch: 1.72,
      weaponYaw: 0.18,
      weaponRoll: -0.26,
      rightHandOnShaft: 1.0,
      rightGripY: 0.78,
      leftHandOnShaft: 1.0,
      leftGripY: -0.86,
      slashTrail: 1.0,
      slashTrailVertical: 1.0,
      shockwave: 1.0,
      impactFlash: 1.0,
      cameraShake: 0.24,
    },
  },
  // 4. 霸气双持压刀定势（刹那回力微稳刀势，地面尘浪持续扩散）
  {
    t: 3.55,
    pose: {
      pelvisY: -0.64,
      pelvisZ: 0.58,
      pelvisRy: 0.14,
      spineRx: 0.18,
      spineRy: 0.06,
      chestRx: 0.1,
      headRx: 0.04,
      hipLRx: -0.58,
      hipLRz: -0.06,
      kneeLRx: 0.96,
      ankleLRx: -0.38,
      hipRRx: 0.18,
      hipRRz: 0.08,
      kneeRRx: 0.36,
      ankleRRx: -0.54,
      armLRx: -0.8,
      armLRy: 0.42,
      armLRz: 0.1,
      elbowLRx: -0.88,
      weaponAttach: 1.0,
      weaponX: 0.46,
      weaponY: 6.36,
      weaponZ: 2.44,
      weaponPitch: 1.66,
      weaponYaw: 0.18,
      weaponRoll: -0.28,
      rightHandOnShaft: 1.0,
      rightGripY: 0.78,
      leftHandOnShaft: 1.0,
      leftGripY: -0.86,
      slashTrail: 0.0,
      slashTrailVertical: 1.0,
      shockwave: 0.0,
      impactFlash: 0.0,
      cameraShake: 0.0,
    },
  },
  // 5. 提刀收势过弯（先略提把位外撇鐏尾，全程避开左膝 > 1.0 绝不穿腿！）
  {
    t: 4.18,
    pose: {
      pelvisY: -0.42,
      pelvisZ: 0.3,
      pelvisRy: 0.04,
      spineRx: 0.08,
      spineRy: 0.02,
      chestRx: 0.04,
      headRx: 0.03,
      hipLRx: -0.4,
      hipLRz: -0.05,
      kneeLRx: 0.68,
      ankleLRx: -0.28,
      hipRRx: 0.14,
      hipRRz: 0.07,
      kneeRRx: 0.28,
      ankleRRx: -0.42,
      weaponAttach: 1.0,
      weaponX: 0.48,
      weaponY: 7.25,
      weaponZ: 2.48,
      weaponPitch: 0.86,
      weaponYaw: 0.26,
      weaponRoll: -0.62,
      rightHandOnShaft: 1.0,
      rightGripY: 0.84,
      leftHandOnShaft: 1.0,
      leftGripY: -0.9,
    },
  },
  {
    t: 4.85,
    pose: {
      ...STANCE_BASE,
      weaponAttach: 1.0,
      weaponX: 0.35,
      weaponY: 6.55,
      weaponZ: 2.38,
      weaponPitch: 0.24,
      weaponYaw: 0.24,
      weaponRoll: -0.44,
      rightHandOnShaft: 1.0,
      rightGripY: 0.88,
      leftHandOnShaft: 1.0,
      leftGripY: -0.92,
    },
  },
]

function sampleTrackValue(
  stages: PoseStage[],
  duration: number,
  sampleTime: number,
  key: PoseKey,
): number {
  const cyc = ((sampleTime % duration) + duration) % duration
  let idx = 0
  for (let i = 0; i < stages.length - 1; i++) {
    if (cyc >= stages[i].t && cyc <= stages[i + 1].t) {
      idx = i
      break
    }
  }
  const s0 = stages[idx]
  const s1 = stages[Math.min(idx + 1, stages.length - 1)]
  const span = Math.max(1e-4, s1.t - s0.t)
  const u = (cyc - s0.t) / span
  // 非线性力量节奏：劈向打击帧用 easeInQuart 极速爆发；离开打击帧用 easeOutCubic 液压缓冲回正。
  const endImpact = (s1.pose.impactFlash ?? 0)
  const startImpact = (s0.pose.impactFlash ?? 0)
  const k =
    endImpact > 0.5
      ? easeInQuart(u)
      : startImpact > 0.5
        ? easeOutCubic(u)
        : smoothstep01(u)
  const v0 = (s0.pose[key] as number | undefined) ?? ZERO_RIG_POSE[key]
  const v1 = (s1.pose[key] as number | undefined) ?? ZERO_RIG_POSE[key]
  return v0 + (v1 - v0) * k
}

/**
 * 关圣帝君临界阻尼弹簧状态机（含五绺长髯防穿胸补偿 + 5 片三段及踝重装机械披风防穿地防穿腿波浪解算 + 冲击环计时）
 */
export class MartialArtsSpringRig {
  readonly pose: RigPose = { ...ZERO_RIG_POSE, ...STANCE_BASE }
  readonly secondary: SecondaryMotionState = {
    beardPitch: -0.04,
    beardSway: 0,
    capeSeg0Pitch: 0.16,
    capeSeg1Pitch: -0.04,
    capeSeg2Pitch: -0.03,
    capeSideSway: 0,
    capeFlare: 0,
    skirtFrontLag: 0,
    skirtLeftLag: 0,
    skirtRightLag: 0,
    skirtRearLag: 0,
  }
  shockwaveProgress = 0

  private target: RigPose = { ...ZERO_RIG_POSE, ...STANCE_BASE }
  private vel: Record<PoseKey, number>
  private secVel: SecondaryMotionState = {
    beardPitch: 0,
    beardSway: 0,
    capeSeg0Pitch: 0,
    capeSeg1Pitch: 0,
    capeSeg2Pitch: 0,
    capeSideSway: 0,
    capeFlare: 0,
    skirtFrontLag: 0,
    skirtLeftLag: 0,
    skirtRightLag: 0,
    skirtRearLag: 0,
  }
  private prevShockTrigger = 0

  constructor() {
    this.vel = {} as Record<PoseKey, number>
    for (const k of POSE_KEYS) {
      this.vel[k] = 0
    }
  }

  step(
    mode: ActionShowcaseMode,
    actionTime: number,
    worldTime: number,
    rawDelta: number,
  ) {
    // 真实帧间隔（上限 0.12s，覆盖 8fps 极低帧率）。动作必须在真实时间里推进：
    // 若把 dt 直接钳到 1/60，低帧率机器上整套动作会变成 1/4 慢放、看起来像「崩坏」。
    const rawDt = Math.min(Math.max(rawDelta, 1e-4), 0.12)
    // 弹簧为显式积分，需按 ≤1/60s 细分步长保证数值稳定；细分只影响精度，不改变真实推进时间。
    const subSteps = Math.max(1, Math.ceil(rawDt / (1 / 60)))
    const dt = rawDt / subSteps

    if (mode === 'inspect') {
      Object.assign(this.target, ZERO_RIG_POSE)
    } else if (mode === 'stance') {
      Object.assign(this.target, ZERO_RIG_POSE, STANCE_BASE)
      const breath = Math.sin(worldTime * 1.4)
      const stroke = Math.sin(worldTime * 1.35)
      const strokeCos = Math.cos(worldTime * 1.35)
      const poise = Math.sin(worldTime * 0.78)
      this.target.pelvisY += breath * 0.034
      this.target.pelvisRy += poise * 0.038
      this.target.spineRx += breath * 0.014
      this.target.chestRx += breath * 0.012
      this.target.headRyOffset = -0.05 + Math.sin(worldTime * 0.62) * 0.11
      // 左手于长髯外侧沉肘柔缓捋须（绝不遮挡胸口机械八卦核心！）
      this.target.armLRx = -0.96 + stroke * 0.075
      this.target.elbowLRx = -1.32 - stroke * 0.13
      this.target.armLRy = 0.62 + strokeCos * 0.025
      // 拄地青龙大刀随呼吸与重心微倾律动，右手二连杆 IK 紧随握稳，活态自然不死板！
      this.target.stancePoise = poise * 0.75 + breath * 0.35
      this.target.beardStrokeDrive = stroke
    } else {
      const stages =
        mode === 'salute'
          ? SALUTE_STAGES
          : mode === 'drag_slash'
            ? DRAG_SLASH_STAGES
            : CLEAVE_STAGES
      const duration = stages[stages.length - 1].t

      for (const k of POSE_KEYS) {
        const chain = KEY_TO_CHAIN[k]
        const laggedTime = Math.max(0, actionTime - CHAIN_LAG_SECONDS[chain])
        this.target[k] = sampleTrackValue(stages, duration, laggedTime, k)
      }

      const breath = Math.sin(worldTime * 1.85) * 0.012
      this.target.chestRx += breath
      this.target.pelvisY += breath * 0.35
    }

    for (let s = 0; s < subSteps; s++) {
      for (const k of POSE_KEYS) {
        const { omega, zeta } = CHAIN_SPRING[KEY_TO_CHAIN[k]]
        const x = this.pose[k]
        const v = this.vel[k]
        const t = this.target[k]
        const acc = omega * omega * (t - x) - 2 * zeta * omega * v
        const nextV = v + acc * dt
        this.vel[k] = nextV
        this.pose[k] = x + nextV * dt
      }
    }

    if (this.pose.shockwave > 0.45 && this.prevShockTrigger <= 0.45) {
      this.shockwaveProgress = 0.01
    }
    this.prevShockTrigger = this.pose.shockwave
    if (this.shockwaveProgress > 0) {
      this.shockwaveProgress += rawDt * 1.15
      if (this.shockwaveProgress >= 1) {
        this.shockwaveProgress = 0
      }
    }

    const bodyYawVel = this.vel.pelvisRy + this.vel.spineRy + this.vel.chestRy
    const bodyPitch = this.pose.spineRx + this.pose.chestRx
    const pelvisYVel = this.vel.pelvisY
    const pelvisZVel = this.vel.pelvisZ

    const stepSec = (
      key: keyof SecondaryMotionState,
      driveTarget: number,
      omega: number,
      zeta: number,
    ) => {
      // 与主弹簧一致：按细分步长积分，低帧率下依然按真实时间收敛，不会慢放漂移。
      for (let s = 0; s < subSteps; s++) {
        const x = this.secondary[key]
        const v = this.secVel[key]
        const acc = omega * omega * (driveTarget - x) - 2 * zeta * omega * v
        const nv = v + acc * dt
        this.secVel[key] = nv
        this.secondary[key] = x + nv * dt
      }
    }

    // 4A. 五绺机械长髯：强制防穿胸前倾角补偿（100% 悬于胸甲前方！）
    const rawBeardPitch =
      -Math.max(0, this.pose.headRx) * 0.95 -
      Math.max(0, bodyPitch) * 0.42 -
      Math.abs(this.pose.beardStrokeDrive) * 0.06 -
      Math.max(0, -pelvisYVel) * 0.04
    const beardPitchTarget = Math.min(-0.02, Math.max(-0.55, rawBeardPitch))
    const beardSwayTarget = Math.max(
      -0.3,
      Math.min(0.3, -bodyYawVel * 0.14 + this.pose.beardStrokeDrive * 0.055),
    )
    stepSec('beardPitch', beardPitchTarget, 8.8, 0.56)
    stepSec('beardSway', beardSwayTarget, 7.6, 0.52)

    // 4B. 背后 5 片三段及踝重装机械披风：真实重力垂坠弧线解算！
    // 披风挂接于胸腔，上身前倾 bodyPitch 会自动带动挂点抬升并向后仰，故中下两段引入重力回垂补偿，
    // 静态稳立及踝悬于 Y ≈ 0.46，下蹲定势呈优雅厚重下垂钟形曲线（彻底消除僵直斜板感！），高速挥斩时澎湃后扬且永不穿地穿腿！
    const motionEnergy = Math.min(
      1.0,
      Math.abs(bodyYawVel) * 0.24 +
        Math.abs(pelvisZVel) * 0.34 +
        Math.abs(pelvisYVel) * 0.28 +
        this.pose.impactFlash * 0.42,
    )
    const crouchDepth = Math.max(0, -this.pose.pelvisY)
    const rearLegExt = Math.max(0, this.pose.hipLRx, this.pose.hipRRx)
    const fwdLean = Math.max(0, bodyPitch)
    const seg0Target = Math.min(
      0.52,
      Math.max(
        0.14,
        0.16 +
          crouchDepth * 0.22 +
          rearLegExt * 0.16 -
          fwdLean * 0.35 +
          motionEnergy * 0.24,
      ),
    )
    const seg1Target = Math.min(
      0.24,
      Math.max(-0.28, -0.05 - fwdLean * 0.45 + motionEnergy * 0.24),
    )
    const seg2Target = Math.min(
      0.24,
      Math.max(-0.26, -0.04 - fwdLean * 0.36 + motionEnergy * 0.26),
    )
    stepSec('capeSeg0Pitch', seg0Target, 7.0, 0.58)
    stepSec('capeSeg1Pitch', seg1Target, 5.8, 0.52)
    stepSec('capeSeg2Pitch', seg2Target, 4.9, 0.48)
    const capeSideTarget = Math.max(-0.46, Math.min(0.46, -bodyYawVel * 0.2))
    stepSec('capeSideSway', capeSideTarget, 6.0, 0.52)
    stepSec('capeFlare', motionEnergy * 0.34 + crouchDepth * 0.14, 6.4, 0.58)

    // 4C. 四向重装战裙弹性延迟
    const skirtLiftDrive = Math.max(
      0,
      -this.pose.hipLRx,
      -this.pose.hipRRx,
      -pelvisYVel * 0.28,
    )
    stepSec('skirtFrontLag', skirtLiftDrive * 0.2, 10.5, 0.54)
    stepSec(
      'skirtLeftLag',
      Math.max(0, -this.pose.hipLRz) * 0.3 + Math.abs(bodyYawVel) * 0.05,
      10.0,
      0.54,
    )
    stepSec(
      'skirtRightLag',
      Math.max(0, this.pose.hipRRz) * 0.3 + Math.abs(bodyYawVel) * 0.05,
      10.0,
      0.54,
    )
    stepSec(
      'skirtRearLag',
      Math.max(0, this.pose.hipLRx, this.pose.hipRRx) * 0.28 +
        Math.max(0, pelvisZVel) * 0.1,
      9.6,
      0.56,
    )
  }
}

export function computeAdaptiveSkirtAngles(
  pose: RigPose,
  sec?: SecondaryMotionState,
): {
  frontRx: number
  leftRx: number
  leftRz: number
  rightRx: number
  rightRz: number
  rearRx: number
} {
  const maxFwdLeg = Math.max(0, -pose.hipLRx, -pose.hipRRx)
  const maxBackLeg = Math.max(0, pose.hipLRx, pose.hipRRx)
  const frontRx = -0.06 - maxFwdLeg * 0.72 - (sec?.skirtFrontLag ?? 0)
  const leftRx = pose.hipLRx * 0.42
  const leftRz =
    -0.1 -
    Math.max(0, -pose.hipLRz) * 0.85 -
    maxFwdLeg * 0.22 -
    (sec?.skirtLeftLag ?? 0)
  const rightRx = pose.hipRRx * 0.42
  const rightRz =
    0.1 +
    Math.max(0, pose.hipRRz) * 0.85 +
    maxFwdLeg * 0.22 +
    (sec?.skirtRightLag ?? 0)
  const rearRx = 0.08 + maxBackLeg * 0.78 + (sec?.skirtRearLag ?? 0)
  return { frontRx, leftRx, leftRz, rightRx, rightRz, rearRx }
}





