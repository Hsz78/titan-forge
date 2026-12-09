import * as THREE from 'three'

export type P2 = [number, number]

export interface LoftSection {
  y: number
  pts: P2[]
}

export function chamferRect(
  w: number,
  d: number,
  c: number,
  cx = 0,
  cz = 0,
): P2[] {
  const hw = w / 2
  const hd = d / 2
  const k = Math.max(0.005, Math.min(c, hw * 0.9, hd * 0.9))
  return [
    [cx + hw - k, cz - hd],
    [cx + hw, cz - hd + k],
    [cx + hw, cz + hd - k],
    [cx + hw - k, cz + hd],
    [cx - hw + k, cz + hd],
    [cx - hw, cz + hd - k],
    [cx - hw, cz - hd + k],
    [cx - hw + k, cz - hd],
  ]
}

export function hexagonalArmor(
  w: number,
  d: number,
  frontBevel = 0.62,
  rearBevel = 0.65,
  cx = 0,
  cz = 0,
): P2[] {
  const hw = w / 2
  const hd = d / 2
  return [
    [cx + hw * rearBevel, cz - hd],
    [cx + hw, cz - hd * 0.25],
    [cx + hw * 0.92, cz + hd * 0.42],
    [cx + hw * frontBevel, cz + hd],
    [cx - hw * frontBevel, cz + hd],
    [cx - hw * 0.92, cz + hd * 0.42],
    [cx - hw, cz - hd * 0.25],
    [cx - hw * rearBevel, cz - hd],
  ]
}

export function hullSection(
  w: number,
  zBack: number,
  zFront: number,
  frontRatio = 0.62,
  backRatio = 0.68,
): P2[] {
  const hw = w / 2
  const zMid = zBack + (zFront - zBack) * 0.56
  return [
    [hw * backRatio, zBack],
    [hw, zMid - (zFront - zBack) * 0.14],
    [hw * 0.95, zMid + (zFront - zBack) * 0.12],
    [hw * frontRatio, zFront],
    [-hw * frontRatio, zFront],
    [-hw * 0.95, zMid + (zFront - zBack) * 0.12],
    [-hw, zMid - (zFront - zBack) * 0.14],
    [-hw * backRatio, zBack],
  ]
}

function signedAreaXZ(pts: P2[]): number {
  let sum = 0
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i]
    const [x2, z2] = pts[(i + 1) % pts.length]
    sum += x1 * z2 - x2 * z1
  }
  return sum / 2
}

/**
 * 多截面放样生成锐利硬表面三维机械零件，自动生成连续柱面 UV 供拉丝金属粗糙度贴图均匀包裹。
 */
export function loftGeometry(
  sections: LoftSection[],
  capBottom = true,
  capTop = true,
): THREE.BufferGeometry {
  const sorted = [...sections].sort((a, b) => a.y - b.y)
  const n = sorted[0].pts.length
  const yMin = sorted[0].y
  const ySpan = Math.max(0.001, sorted[sorted.length - 1].y - yMin)

  const oriented = sorted.map((sec) => ({
    y: sec.y,
    v: (sec.y - yMin) / ySpan,
    pts: signedAreaXZ(sec.pts) < 0 ? [...sec.pts].reverse() : sec.pts,
  }))

  const positions: number[] = []
  const uvs: number[] = []

  const pushTri = (
    ax: number,
    ay: number,
    az: number,
    au: number,
    av: number,
    bx: number,
    by: number,
    bz: number,
    bu: number,
    bv: number,
    cx: number,
    cy: number,
    cz: number,
    cu: number,
    cv: number,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz)
    uvs.push(au, av, bu, bv, cu, cv)
  }

  for (let s = 0; s < oriented.length - 1; s++) {
    const low = oriented[s]
    const high = oriented[s + 1]
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const u0 = i / n
      const u1 = (i + 1) / n
      const [ax, az] = low.pts[i]
      const [bx, bz] = low.pts[j]
      const [cx, cz] = high.pts[j]
      const [dx, dz] = high.pts[i]

      pushTri(
        ax, low.y, az, u0, low.v,
        dx, high.y, dz, u0, high.v,
        cx, high.y, cz, u1, high.v,
      )
      pushTri(
        ax, low.y, az, u0, low.v,
        cx, high.y, cz, u1, high.v,
        bx, low.y, bz, u1, low.v,
      )
    }
  }

  if (capBottom) {
    const bot = oriented[0]
    let cx = 0
    let cz = 0
    for (const [x, z] of bot.pts) {
      cx += x
      cz += z
    }
    cx /= n
    cz /= n
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const [ax, az] = bot.pts[i]
      const [bx, bz] = bot.pts[j]
      pushTri(
        cx, bot.y, cz, 0.5, 0.5,
        ax, bot.y, az, 0.5 + ax, 0.5 + az,
        bx, bot.y, bz, 0.5 + bx, 0.5 + bz,
      )
    }
  }

  if (capTop) {
    const top = oriented[oriented.length - 1]
    let cx = 0
    let cz = 0
    for (const [x, z] of top.pts) {
      cx += x
      cz += z
    }
    cx /= n
    cz /= n
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const [ax, az] = top.pts[i]
      const [bx, bz] = top.pts[j]
      pushTri(
        cx, top.y, cz, 0.5, 0.5,
        bx, top.y, bz, 0.5 + bx, 0.5 + bz,
        ax, top.y, az, 0.5 + ax, 0.5 + az,
      )
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.computeVertexNormals()
  return geo
}
