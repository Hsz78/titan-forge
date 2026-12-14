import * as THREE from 'three'
import {
  ARM_SPREAD_RAD,
  ELBOW_FLEX_RAD,
  HAND_PALM_OFFSET_Y,
  HAND_PALM_OFFSET_Z,
  JGR_PIVOTS,
} from './jaegerGeometries'

interface ArmSideMetrics {
  shoulder: THREE.Vector3
  vu0: THREE.Vector3
  vf0: THREE.Vector3
  vu0LenSq: number
  vf0LenSq: number
  maxReach: number
  minReach: number
  poleBase: THREE.Vector3
}

function buildArmMetrics(side: -1 | 1): ArmSideMetrics {
  const wristEuler = new THREE.Euler(
    -ELBOW_FLEX_RAD,
    0,
    side * ARM_SPREAD_RAD,
    'XYZ',
  )
  const palmOffset = new THREE.Vector3(
    0,
    HAND_PALM_OFFSET_Y,
    HAND_PALM_OFFSET_Z,
  ).applyEuler(wristEuler)

  const shoulder = new THREE.Vector3(
    ...(side === -1 ? JGR_PIVOTS.shoulderL : JGR_PIVOTS.shoulderR),
  )
  const elbow = new THREE.Vector3(
    ...(side === -1 ? JGR_PIVOTS.elbowL : JGR_PIVOTS.elbowR),
  )
  const palm = new THREE.Vector3(
    ...(side === -1 ? JGR_PIVOTS.wristL : JGR_PIVOTS.wristR),
  ).add(palmOffset)

  const vu0 = new THREE.Vector3().subVectors(elbow, shoulder)
  const vf0 = new THREE.Vector3().subVectors(palm, elbow)
  const vu0LenSq = vu0.lengthSq()
  const vf0LenSq = vf0.lengthSq()
  const l1 = Math.sqrt(vu0LenSq)
  const l2 = Math.sqrt(vf0LenSq)

  return {
    shoulder,
    vu0,
    vf0,
    vu0LenSq,
    vf0LenSq,
    maxReach: l1 + l2 - 0.05,
    minReach: Math.abs(l2 - l1) + 0.35,
    // 传统武术「沉肩坠肘」极向量：位于肩下偏外微后，保证肘尖自然下坠内收，绝不架成两扇门！
    poleBase: new THREE.Vector3(side * 0.62, -1.9, -0.45),
  }
}

const ARM_METRICS_L = buildArmMetrics(-1)
const ARM_METRICS_R = buildArmMetrics(1)

// 零 GC 分配复用的演算暂存量
const _dVec = new THREE.Vector3()
const _dir = new THREE.Vector3()
const _vF = new THREE.Vector3()
const _vP = new THREE.Vector3()
const _vPUnit = new THREE.Vector3()
const _qAlign = new THREE.Quaternion()
const _qTwist = new THREE.Quaternion()
const _e0 = new THREE.Vector3()
const _p0 = new THREE.Vector3()
const _cross = new THREE.Vector3()
const _axisX = new THREE.Vector3(1, 0, 0)
const _polePos = new THREE.Vector3()

export interface ArmIKResult {
  upperQuat: THREE.Quaternion
  elbowRx: number
  reachableDist: number
}

function normalizeAngle(a: number): number {
  let x = a
  while (x > Math.PI) x -= Math.PI * 2
  while (x < -Math.PI) x += Math.PI * 2
  return x
}

/**
 * 双臂通用零分配 2-Bone 解析逆向运动学（IK）解算器（左臂 side=-1 / 右臂 side=+1）：
 * - 严格保持肘部纯单轴机械铰链（elbowJointRef.rotation.x）
 * - 精准计入 ARM_SPREAD_RAD / ELBOW_FLEX_RAD 固有偏置，掌心锁定刀柄误差 < 0.001
 * - 通过「沉肩坠肘」生物力学极向量强制双肘自然下垂收束，彻底根治双臂张开僵硬！
 */
export function solveArmShaftIK(
  side: -1 | 1,
  targetInChestSpace: THREE.Vector3,
  out: ArmIKResult,
): boolean {
  const m = side === -1 ? ARM_METRICS_L : ARM_METRICS_R
  _dVec.subVectors(targetInChestSpace, m.shoulder)
  const rawDist = _dVec.length()
  if (rawDist < 1e-4) return false

  const dist = Math.max(m.minReach, Math.min(m.maxReach, rawDist))
  _dir.copy(_dVec).divideScalar(rawDist)

  // 解精确三角方程：|vu0 + Rx(theta) * vf0|^2 = dist^2
  const A = m.vu0.y * m.vf0.y
  const B = -m.vu0.y * m.vf0.z
  const C =
    (dist * dist - m.vu0LenSq - m.vf0LenSq) * 0.5 - m.vu0.x * m.vf0.x
  const Rab = Math.hypot(A, B)
  if (Rab < 1e-6) return false

  const ratio = Math.max(-1, Math.min(1, C / Rab))
  const phi = Math.atan2(B, A)
  const acosVal = Math.acos(ratio)

  // 选取真实前屈负角根（杜绝肘关节反折！）
  const r1 = normalizeAngle(phi - acosVal)
  const r2 = normalizeAngle(phi + acosVal)
  const score = (ang: number) =>
    ang <= 0.12 && ang >= -2.35 ? Math.abs(ang + 0.92) : 10 + Math.abs(ang + 0.92)
  const theta = score(r1) <= score(r2) ? r1 : r2

  _vF.copy(m.vf0).applyAxisAngle(_axisX, theta)
  _vP.copy(m.vu0).add(_vF)
  const vpLen = _vP.length()
  if (vpLen < 1e-5) return false
  _vPUnit.copy(_vP).divideScalar(vpLen)

  // 1) 将肩→掌轴对准目标方向 _dir
  _qAlign.setFromUnitVectors(_vPUnit, _dir)

  // 2) 绕 _dir 轴自转，将肘部对齐「沉肩坠肘」生物力学极向量（高举过顶时双肘微向前内收，绝不架肘外撇！）
  const highLift = Math.max(0, (targetInChestSpace.y - m.shoulder.y) * 0.55)
  _polePos.set(
    m.poleBase.x - side * highLift * 0.16,
    m.poleBase.y,
    m.poleBase.z + highLift * 0.95,
  )

  _e0.copy(m.vu0).applyQuaternion(_qAlign)
  _e0.addScaledVector(_dir, -_e0.dot(_dir))
  _p0.copy(_polePos).addScaledVector(_dir, -_polePos.dot(_dir))

  const eLen = _e0.length()
  const pLen = _p0.length()
  if (eLen > 1e-4 && pLen > 1e-4) {
    _e0.divideScalar(eLen)
    _p0.divideScalar(pLen)
    const cosT = Math.max(-1, Math.min(1, _e0.dot(_p0)))
    _cross.crossVectors(_e0, _p0)
    const sinT = _dir.dot(_cross)
    const twist = Math.atan2(sinT, cosT)
    _qTwist.setFromAxisAngle(_dir, twist)
    out.upperQuat.multiplyQuaternions(_qTwist, _qAlign)
  } else {
    out.upperQuat.copy(_qAlign)
  }

  out.elbowRx = theta
  out.reachableDist = rawDist
  return true
}

// ============================================================================
// 武器优先统一青龙偃月大刀位姿解算器（活态拄地 ↔ 威严侧立 ↔ 胸腔空间双持挥斩平滑融合！）
// 约定：局部 +Y 为刀杆至刀尖（-3.60 鐏尾 → 0 握把中心 → +9.60 刀尖），+Z 为炽橙弯月锋刃！
// 欧拉序 'YXZ'：先 Yaw(绕竖轴转向) → Pitch(前劈+ / 后仰-) → Roll(左右横斜倾角)！
// ============================================================================

const _wEuler = new THREE.Euler(0, 0, 0, 'YXZ')
const _wLocalPos = new THREE.Vector3()
const _wLocalQuat = new THREE.Quaternion()
const _wLocalMat = new THREE.Matrix4()
const _wScaleOne = new THREE.Vector3(1, 1, 1)
const _wWorldMat = new THREE.Matrix4()
const _wRelMat = new THREE.Matrix4()
const _rootInv = new THREE.Matrix4()
const _combatPos = new THREE.Vector3()
const _combatQuat = new THREE.Quaternion()
const _combatScale = new THREE.Vector3()
const _plantedPos = new THREE.Vector3()
const _plantedQuat = new THREE.Quaternion()
const _plantedBase = new THREE.Vector3()
const _bladeAxisY = new THREE.Vector3()
const _bladeAxisX = new THREE.Vector3()
const _bladeAxisZ = new THREE.Vector3()
const _bladeFwdHint = new THREE.Vector3()
const _basisMat = new THREE.Matrix4()

export interface UnifiedGuanDaoInput {
  mode: 'stance' | 'salute' | 'drag_slash' | 'cleave' | 'inspect'
  isBooting: boolean
  bootWeaponProg: number
  explodeFactor: number
  /** 0 = 拄地/侧立，1 = 胸腔空间武器驱动实战挥斩 */
  weaponAttach: number
  /** 胸腔空间大刀中心坐标与 YXZ 欧拉角（pitch>0 前劈，pitch<0 后仰/拖刀） */
  weaponX: number
  weaponY: number
  weaponZ: number
  weaponPitch: number
  weaponYaw: number
  weaponRoll: number
  /** 立刀捋须呼吸活态微倾角 */
  stancePoise: number
  rootMatrixWorld: THREE.Matrix4
  chestInnerMatrixWorld: THREE.Matrix4
}

function smoothHydraulicEaseOut(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  const inv = 1 - c
  return 1 - inv * inv * inv
}

export function computeUnifiedGuanDaoPose(
  input: UnifiedGuanDaoInput,
  outPos: THREE.Vector3,
  outQuat: THREE.Quaternion,
) {
  // 1. 计算胸腔局部空间中的实战大刀目标位姿 → 转换至 rootRef 空间
  _wLocalPos.set(input.weaponX, input.weaponY, input.weaponZ)
  _wEuler.set(input.weaponPitch, input.weaponYaw, input.weaponRoll, 'YXZ')
  _wLocalQuat.setFromEuler(_wEuler)
  _wLocalMat.compose(_wLocalPos, _wLocalQuat, _wScaleOne)
  _wWorldMat.multiplyMatrices(input.chestInnerMatrixWorld, _wLocalMat)
  _rootInv.copy(input.rootMatrixWorld).invert()
  _wRelMat.multiplyMatrices(_rootInv, _wWorldMat)
  _wRelMat.decompose(_combatPos, _combatQuat, _combatScale)

  // 2. 计算拄地 / 威严侧立参考位姿（鐏尾 y=-3.60 严丝合缝拄于 Y=0.00！）
  const attach = Math.max(0, Math.min(1, input.weaponAttach))
  if (input.mode === 'stance' && !input.isBooting && input.explodeFactor < 0.02) {
    // 活态立刀：鐏尾钉稳于地面 (2.92, 0.0, 1.48)，刀身随呼吸与重心微倾 5.5°~7.5°，右手二连杆 IK 紧贴随动！
    _plantedBase.set(2.92, 0.0, 1.48)
    const leanX = -0.045 + input.stancePoise * 0.022
    const leanZ = -0.055 + input.stancePoise * 0.018
    _bladeAxisY.set(leanX, 1.0, leanZ).normalize()
    _bladeFwdHint.set(0.36, 0, 0.933)
    _bladeAxisX.crossVectors(_bladeAxisY, _bladeFwdHint).normalize()
    _bladeAxisZ.crossVectors(_bladeAxisX, _bladeAxisY).normalize()
    _basisMat.makeBasis(_bladeAxisX, _bladeAxisY, _bladeAxisZ)
    _plantedQuat.setFromRotationMatrix(_basisMat)
    _plantedPos.copy(_plantedBase).addScaledVector(_bladeAxisY, 3.6)
  } else {
    // 抱拳礼 / 开机整备 / 拆解态：巨刀威严微倾 4° 直立于右侧外沿，零穿臂零穿肩！
    const liftBoot = input.isBooting
      ? (1 - smoothHydraulicEaseOut(input.bootWeaponProg)) * 7.0
      : 0
    _plantedBase.set(3.56 + input.explodeFactor * 1.4, liftBoot, 0.72)
    _bladeAxisY.set(0.05, 0.997, 0.04).normalize()
    _bladeFwdHint.set(0.34, 0, 0.94)
    _bladeAxisX.crossVectors(_bladeAxisY, _bladeFwdHint).normalize()
    _bladeAxisZ.crossVectors(_bladeAxisX, _bladeAxisY).normalize()
    _basisMat.makeBasis(_bladeAxisX, _bladeAxisY, _bladeAxisZ)
    _plantedQuat.setFromRotationMatrix(_basisMat)
    _plantedPos.copy(_plantedBase).addScaledVector(_bladeAxisY, 3.6)
  }

  // 3. 平滑 S 曲线融合（彻底消除拄地态 ↔ 挥斩态跳变割裂！）
  if (attach <= 0.001) {
    outPos.copy(_plantedPos)
    outQuat.copy(_plantedQuat)
  } else if (attach >= 0.999) {
    outPos.copy(_combatPos)
    outQuat.copy(_combatQuat)
  } else {
    const s = attach * attach * (3 - 2 * attach)
    outPos.lerpVectors(_plantedPos, _combatPos, s)
    outQuat.slerpQuaternions(_plantedQuat, _combatQuat, s)
  }
}
