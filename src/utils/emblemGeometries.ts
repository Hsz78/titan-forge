import * as THREE from 'three'
import { hexagonalArmor, loftGeometry } from './cadGeometry'
import { MAT_SLOT, RigidPartBuilder } from './meshBuilder'

function makeBevelPolygon(
  pts: [number, number][],
  depth: number,
  bevel = 0.022,
  centerZ = true,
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
  if (centerZ) {
    geo.translate(0, 0, -depth / 2)
  }
  return geo
}

/**
 * 构建真实几何 S 曲线「太极阴阳鱼」单瓣机械钢板（含鱼眼圆孔），
 * 两瓣互补嵌合留出 0.018 间隙，让后方核能炉火透过经典 S 曲线逆光炽亮！
 */
function makeTaijiHalfPlate(radius: number, depth: number): THREE.ExtrudeGeometry {
  const r = radius
  const hr = r * 0.5
  const shape = new THREE.Shape()
  // 外侧半圆弧（从底部 -PI/2 逆时针至顶部 +PI/2）
  shape.absarc(0, 0, r, -Math.PI / 2, Math.PI / 2, false)
  // 上半凹/凸 S 弧（围绕 (0, +r/2) 顺时针画半圆至原点）
  shape.absarc(0, hr, hr, Math.PI / 2, -Math.PI / 2, true)
  // 下半凸/凹 S 弧（围绕 (0, -r/2) 逆时针画半圆回到 -PI/2）
  shape.absarc(0, -hr, hr, Math.PI / 2, (Math.PI * 3) / 2, false)
  shape.closePath()

  // 鱼眼圆孔（位于凸头中心 (0, -hr)）
  const eyeHole = new THREE.Path()
  eyeHole.absarc(0, -hr, r * 0.21, 0, Math.PI * 2, true)
  shape.holes.push(eyeHole)

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 14,
  })
  geo.translate(0, 0, -depth / 2)
  return geo
}

/** 深凹八角护心镜外框（外八角 + 内圆孔） */
function makeOctagonFrame(
  rOut: number,
  rHole: number,
  depth: number,
  bevel: number,
): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape()
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8
    const x = Math.cos(a) * rOut
    const y = Math.sin(a) * rOut
    if (i === 0) outer.moveTo(x, y)
    else outer.lineTo(x, y)
  }
  outer.closePath()

  const hole = new THREE.Path()
  hole.absarc(0, 0, rHole, 0, Math.PI * 2, true)
  outer.holes.push(hole)

  const geo = new THREE.ExtrudeGeometry(outer, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 20,
  })
  geo.translate(0, 0, -depth / 2)
  return geo
}

/** 危险流浪者式真深凹核能涡轮风道内腔 */
function makeDeepReactorDuct(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.24, -0.52),
    new THREE.Vector2(0.48, -0.5),
    new THREE.Vector2(0.55, -0.22),
    new THREE.Vector2(0.58, 0.02),
    new THREE.Vector2(0.62, 0.16),
    new THREE.Vector2(0.84, 0.14),
    new THREE.Vector2(0.84, -0.14),
    new THREE.Vector2(0.74, -0.52),
    new THREE.Vector2(0.24, -0.52),
  ]
  const geo = new THREE.LatheGeometry(pts, 24)
  geo.rotateX(Math.PI / 2)
  return geo
}

// 胸口机械八卦核能炉中心世界坐标（略微下移至 7.48，与五绺长髯完美错开，确保上方「乾」卦 100% 完整外露！）
export const BAGUA_CORE_Y = 7.48
export const BAGUA_CORE_Z = 1.0

export interface MechanicalBaguaCoreBundle {
  chestCoreStatic: THREE.BufferGeometry
  turbineBlades: THREE.BufferGeometry
  baguaOuterRing: THREE.BufferGeometry
  taijiInnerDisc: THREE.BufferGeometry
  coreOpticalGlassGeo: THREE.BufferGeometry
}

/**
 * 精密硬表面「机械八卦核能涡轮炉」总成：
 * - 完整刻画先天八卦八组实体阴阳爻机械卦条（乾☰、兑☱、离☲、震☳、坤☷、艮☶、坎☵、巽☴）
 * - 深暗内凹八角轨道高对比衬托锻造古青铜卦条与 8 枚冷钢角栓
 * - 24 齿行星啮合机械齿轮传动环（逆时针运转）
 * - 真实几何 S 曲线阴阳双色机械太极枢轴（顺时针运转 + 逆光 S 形炽金核焰）
 * - 后置 16 叶高速钛钢涡轮与深嵌紫铜感应线圈风道
 */
export function buildMechanicalBaguaCore(): MechanicalBaguaCoreBundle {
  const cy = BAGUA_CORE_Y
  const cz = BAGUA_CORE_Z

  // 1. 静态外框 + 八组实体阴阳爻机械八卦阵 + 深凹核能风道
  const cb = new RigidPartBuilder()

  // 背部枪灰钢八角安装法兰
  const backFlange = makeOctagonFrame(0.99, 0.56, 0.14, 0.028)
  cb.add(MAT_SLOT.OILED_GUNMETAL, backFlange, {
    pos: [0, cy, cz - 0.04],
    aoMultiplier: 0.72,
  })
  backFlange.dispose()

  // 主体锻造古青铜阶梯八角「八卦护心镜」外框
  const outerBezel = makeOctagonFrame(0.95, 0.56, 0.14, 0.032)
  cb.add(MAT_SLOT.ANTIQUE_BRONZE, outerBezel, { pos: [0, cy, cz + 0.04] })
  outerBezel.dispose()

  // 深暗内凹八角八卦底槽（令古青铜三爻卦条在任意机位一眼清晰锐利！）
  const darkTrack = makeOctagonFrame(0.875, 0.575, 0.055, 0.01)
  cb.add(MAT_SLOT.DARK_CAVITY, darkTrack, {
    pos: [0, cy, cz + 0.095],
    aoMultiplier: 0.5,
  })
  darkTrack.dispose()

  // 先天八卦八组实体阴阳爻（[内爻, 中爻, 外爻]，1=阳爻整条，0=阴爻双断条）
  // 角度从右 (0) 逆时针排布：离(右)、兑(右上)、乾(顶)、巽(左上)、坎(左)、艮(左下)、坤(底)、震(右下)
  const FUXI_TRIGRAMS: readonly (readonly [number, number, number])[] = [
    [1, 0, 1], // 0°   右：离 ☲
    [1, 1, 0], // 45°  右上：兑 ☱
    [1, 1, 1], // 90°  顶：乾 ☰
    [0, 1, 1], // 135° 左上：巽 ☴
    [0, 1, 0], // 180° 左：坎 ☵
    [0, 0, 1], // 225° 左下：艮 ☶
    [0, 0, 0], // 270° 底：坤 ☷
    [1, 0, 0], // 315° 右下：震 ☳
  ]
  const yaoRadii = [0.635, 0.715, 0.795] as const

  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4
    const cosA = Math.cos(ang)
    const sinA = Math.sin(ang)
    // 切线方向（与该卦边平行）
    const tx = -sinA
    const ty = cosA
    const rotZ = ang + Math.PI / 2
    const trigram = FUXI_TRIGRAMS[i]

    for (let lineIdx = 0; lineIdx < 3; lineIdx++) {
      const r = yaoRadii[lineIdx]
      const isYang = trigram[lineIdx] === 1
      const cx = cosA * r
      const cyLine = cy + sinA * r
      const zBar = cz + 0.132

      if (isYang) {
        // 阳爻：厚重实体倒角古青铜长条 + 中心微缩冷钢定位铆钉
        cb.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.305, 0.04, 0.046], 0.008, {
          pos: [cx, cyLine, zBar],
          rot: [0, 0, rotZ],
        })
      } else {
        // 阴爻：左右两段独立倒角古青铜短条，中央留出清晰 0.082 深暗断口！
        for (const sgn of [-1, 1] as const) {
          const off = sgn * 0.097
          cb.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.112, 0.04, 0.046], 0.008, {
            pos: [cx + tx * off, cyLine + ty * off, zBar],
            rot: [0, 0, rotZ],
          })
        }
      }
    }

    // 八角分界筋条与冷钢六角锁紧螺栓（位于相邻卦位之间的 22.5° 角位）
    const cornerAng = ang + Math.PI / 8
    const cCos = Math.cos(cornerAng)
    const cSin = Math.sin(cornerAng)
    cb.addBevelBox(MAT_SLOT.OILED_GUNMETAL, [0.036, 0.28, 0.052], 0.006, {
      pos: [cCos * 0.72, cy + cSin * 0.72, cz + 0.125],
      rot: [0, 0, cornerAng - Math.PI / 2],
    })
    cb.addCylinder(MAT_SLOT.COLD_STEEL, 0.046, 0.05, 0.075, 6, {
      pos: [cCos * 0.885, cy + cSin * 0.885, cz + 0.115],
      rot: [Math.PI / 2, 0, cornerAng],
    })
  }

  // 内口径高精冷钢轴承圈 + 深凹涡轮风道 + 紫铜电磁感应线圈 + 后置炽金核能发光盘
  cb.addTorus(MAT_SLOT.COLD_STEEL, 0.568, 0.024, 6, 24, {
    pos: [0, cy, cz + 0.09],
  })
  cb.addTorus(MAT_SLOT.OILED_GUNMETAL, 0.54, 0.034, 6, 24, {
    pos: [0, cy, cz + 0.03],
  })

  const duct = makeDeepReactorDuct()
  cb.add(MAT_SLOT.DARK_CAVITY, duct, {
    pos: [0, cy, cz - 0.11],
    aoMultiplier: 0.54,
  })
  duct.dispose()

  cb.addTorus(MAT_SLOT.COPPER_COIL, 0.52, 0.042, 8, 24, {
    pos: [0, cy, cz - 0.18],
  })
  cb.addTorus(MAT_SLOT.COPPER_COIL, 0.49, 0.036, 6, 20, {
    pos: [0, cy, cz - 0.36],
  })
  for (let i = 0; i < 12; i++) {
    const ca = (i * Math.PI * 2) / 12
    cb.addCylinder(MAT_SLOT.COPPER_COIL, 0.038, 0.038, 0.34, 6, {
      pos: [Math.cos(ca) * 0.505, cy + Math.sin(ca) * 0.505, cz - 0.27],
      rot: [Math.PI / 2, 0, 0],
    })
  }
  cb.addCylinder(MAT_SLOT.DARK_CAVITY, 0.48, 0.48, 0.06, 18, {
    pos: [0, cy, cz - 0.54],
    rot: [Math.PI / 2, 0, 0],
    aoMultiplier: 0.48,
  })
  // 后置核能辐射盘 + 环形逆光辉光环（从太极 S 缝隙与齿轮齿缝透出强烈工业核能光！）
  cb.addCylinder(MAT_SLOT.PLASMA_CORE, 0.44, 0.44, 0.04, 20, {
    pos: [0, cy, cz - 0.46],
    rot: [Math.PI / 2, 0, 0],
  })
  cb.addSphere(MAT_SLOT.PLASMA_CORE, 0.22, 12, { pos: [0, cy, cz - 0.36] })
  cb.addTorus(MAT_SLOT.PLASMA_CORE, 0.4, 0.038, 6, 24, {
    pos: [0, cy, cz - 0.38],
  })
  const chestCoreStatic = cb.build()

  // 2. 16 叶高速旋转倾斜钛钢涡轮扇叶（后置于齿轮与太极枢轴之后）
  const tb = new RigidPartBuilder()
  tb.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.15, 0.17, 0.12, 12, {
    rot: [Math.PI / 2, 0, 0],
  })
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16
    tb.addBevelBox(MAT_SLOT.COLD_STEEL, [0.26, 0.056, 0.024], 0.004, {
      pos: [Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0],
      rot: [0.58, 0, a],
    })
  }
  tb.addTorus(MAT_SLOT.OILED_GUNMETAL, 0.46, 0.02, 6, 20)
  const turbineBlades = tb.build()

  // 3. 精密 24 齿行星啮合齿轮传动环（逆时针旋转，内啮合中心太极枢轴）
  const gb = new RigidPartBuilder()
  gb.addTorus(MAT_SLOT.ANTIQUE_BRONZE, 0.475, 0.026, 6, 24)
  gb.addTorus(MAT_SLOT.OILED_GUNMETAL, 0.42, 0.02, 6, 24)
  // 24 枚精加工冷钢齿牙（内外双啮合视觉层次）
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24
    gb.addBevelBox(MAT_SLOT.COLD_STEEL, [0.056, 0.028, 0.04], 0.004, {
      pos: [Math.cos(a) * 0.505, Math.sin(a) * 0.505, 0],
      rot: [0, 0, a],
    })
    if (i % 2 === 0) {
      gb.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.05, 0.026, 0.038], 0.004, {
        pos: [Math.cos(a) * 0.388, Math.sin(a) * 0.388, 0.005],
        rot: [0, 0, a],
      })
    }
  }
  // 4 组行星小齿轮（点缀精密机械啮合工艺）
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    const px = Math.cos(a) * 0.445
    const py = Math.sin(a) * 0.445
    gb.addCylinder(MAT_SLOT.COLD_STEEL, 0.048, 0.048, 0.055, 8, {
      pos: [px, py, 0.015],
      rot: [Math.PI / 2, 0, 0],
    })
    gb.addCylinder(MAT_SLOT.ANTIQUE_BRONZE, 0.024, 0.024, 0.068, 6, {
      pos: [px, py, 0.02],
      rot: [Math.PI / 2, 0, 0],
    })
  }
  const baguaOuterRing = gb.build()

  // 4. 中心旋转「真实几何 S 曲线机械太极枢轴」
  const sb = new RigidPartBuilder()
  const taijiHalfGeo = makeTaijiHalfPlate(0.322, 0.036)
  // 阳鱼半瓣（锻造古青铜，留出 0.013 中心微缝让后方核能焰火沿经典 S 曲线清晰炽亮！）
  sb.add(MAT_SLOT.ANTIQUE_BRONZE, taijiHalfGeo, {
    pos: [0.013, 0, 0.006],
  })
  // 阴鱼半瓣（重油污枪灰钢，旋转 180° 与阳鱼互补嵌合）
  sb.add(MAT_SLOT.OILED_GUNMETAL, taijiHalfGeo, {
    pos: [-0.013, 0, 0.004],
    rot: [0, 0, Math.PI],
  })
  taijiHalfGeo.dispose()

  // 阳鱼中的阴眼（深暗枪灰金属环 + 深暗腔体）
  sb.addTorus(MAT_SLOT.OILED_GUNMETAL, 0.068, 0.016, 6, 14, {
    pos: [0.013, -0.161, 0.022],
  })
  sb.addCylinder(MAT_SLOT.DARK_CAVITY, 0.052, 0.052, 0.04, 12, {
    pos: [0.013, -0.161, 0.012],
    rot: [Math.PI / 2, 0, 0],
  })
  // 阴鱼中的阳眼（古青铜环 + 炽亮核能光柱）
  sb.addTorus(MAT_SLOT.ANTIQUE_BRONZE, 0.068, 0.016, 6, 14, {
    pos: [-0.013, 0.161, 0.022],
  })
  sb.addCylinder(MAT_SLOT.PLASMA_CORE, 0.054, 0.054, 0.048, 12, {
    pos: [-0.013, 0.161, 0.018],
    rot: [Math.PI / 2, 0, 0],
  })
  // 太极外圈冷钢啮合齿环
  sb.addTorus(MAT_SLOT.COLD_STEEL, 0.348, 0.018, 6, 24, {
    pos: [0, 0, 0.004],
  })
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16
    sb.addBox(MAT_SLOT.COLD_STEEL, [0.03, 0.022, 0.032], {
      pos: [Math.cos(a) * 0.365, Math.sin(a) * 0.365, 0.004],
      rot: [0, 0, a],
    })
  }
  const taijiInnerDisc = sb.build()

  // 5. 高反光弧形光学防护罩（仅覆盖内部涡轮太极腔体，绝不遮糊外圈八卦卦条！）
  const coreOpticalGlassGeo = new THREE.SphereGeometry(
    0.57,
    20,
    10,
    0,
    Math.PI * 2,
    0,
    0.72,
  )
  coreOpticalGlassGeo.rotateX(Math.PI / 2)
  coreOpticalGlassGeo.translate(0, 0, -0.36)

  return {
    chestCoreStatic,
    turbineBlades,
    baguaOuterRing,
    taijiInnerDisc,
    coreOpticalGlassGeo,
  }
}

// ============================================================================
// 左右护肩外侧：立体浮雕「忠」（左肩）「义」（右肩）锻造古青铜 × 重枣红底盾铭牌
// ============================================================================

/** 魏碑/楷书重工金属浮雕「忠」笔画多边形（归一化坐标 u∈[-0.48,0.48], v∈[-0.48,0.48]） */
const CHAR_ZHONG_STROKES: [number, number][][] = [
  // 「口」左竖
  [
    [-0.35, 0.36],
    [-0.25, 0.34],
    [-0.2, 0.06],
    [-0.29, 0.05],
  ],
  // 「口」上横（略右上扬 + 顿笔肩角）
  [
    [-0.34, 0.3],
    [0.31, 0.32],
    [0.36, 0.38],
    [0.27, 0.41],
    [-0.32, 0.38],
  ],
  // 「口」右竖
  [
    [0.24, 0.35],
    [0.34, 0.36],
    [0.28, 0.06],
    [0.19, 0.07],
  ],
  // 「口」下横
  [
    [-0.27, 0.07],
    [0.28, 0.09],
    [0.29, 0.16],
    [-0.26, 0.14],
  ],
  // 「中」正中通天主竖
  [
    [-0.056, 0.47],
    [0.064, 0.49],
    [0.05, 0.4],
    [0.046, -0.015],
    [-0.046, -0.015],
    [-0.048, 0.41],
  ],
  // 「心」左点
  [
    [-0.33, -0.14],
    [-0.26, -0.19],
    [-0.36, -0.4],
    [-0.45, -0.35],
    [-0.4, -0.22],
  ],
  // 「心」卧钩（遒劲弧底 + 锐利上挑钩）
  [
    [-0.21, -0.14],
    [-0.14, -0.13],
    [-0.13, -0.28],
    [-0.07, -0.34],
    [0.06, -0.36],
    [0.19, -0.34],
    [0.22, -0.2],
    [0.29, -0.18],
    [0.31, -0.34],
    [0.23, -0.43],
    [0.05, -0.45],
    [-0.12, -0.42],
    [-0.2, -0.33],
  ],
  // 「心」中点
  [
    [-0.07, -0.08],
    [0.015, -0.07],
    [0.1, -0.21],
    [0.025, -0.26],
    [-0.06, -0.15],
  ],
  // 「心」右点
  [
    [0.27, -0.1],
    [0.36, -0.12],
    [0.46, -0.27],
    [0.39, -0.33],
    [0.27, -0.19],
  ],
]

/** 魏碑/楷书重工金属浮雕「义」笔画多边形（归一化坐标 u∈[-0.48,0.48], v∈[-0.48,0.50]） */
const CHAR_YI_STROKES: [number, number][][] = [
  // 顶部主点（略微上提拉大与撇捺交点气口，书法结体更端庄舒朗！）
  [
    [-0.1, 0.45],
    [0.02, 0.5],
    [0.14, 0.35],
    [0.06, 0.27],
    [-0.08, 0.37],
  ],
  // 长撇（右上起笔 → 舒展弧扫向左下锋芒）
  [
    [0.2, 0.35],
    [0.32, 0.31],
    [0.33, 0.22],
    [0.2, 0.01],
    [0.02, -0.18],
    [-0.19, -0.34],
    [-0.45, -0.46],
    [-0.42, -0.38],
    [-0.19, -0.22],
    [-0.03, -0.04],
    [0.12, 0.16],
  ],
  // 长捺（左上斜落 → 跨中交汇 → 厚重武圣捺脚出锋）
  [
    [-0.36, 0.19],
    [-0.27, 0.24],
    [-0.11, 0.1],
    [0.08, -0.08],
    [0.28, -0.25],
    [0.47, -0.36],
    [0.46, -0.45],
    [0.29, -0.46],
    [0.14, -0.34],
    [-0.05, -0.15],
    [-0.23, 0.03],
    [-0.36, 0.13],
  ],
]

/**
 * 构建左右护肩外侧「忠」「义」重工金属立体浮雕盾铭牌：
 * 通过正交右手法则基底严格映射，确保从左外侧看「忠」、从右外侧看「义」均 100% 笔画端正、绝不镜像反字！
 */
export function addShoulderHeraldicPlaque(
  b: RigidPartBuilder,
  side: -1 | 1,
  pos: [number, number, number],
) {
  // 右手正交基底：local +X 为读者从左到右，local +Y 略微向内倾贴合肩甲，local +Z 为朝向外侧法线
  const tilt = 0.13
  const cT = Math.cos(tilt)
  const sT = Math.sin(tilt)
  const basisX = new THREE.Vector3(0, 0, side === -1 ? 1 : -1)
  const basisY = new THREE.Vector3(-side * sT, cT, 0)
  const basisZ = new THREE.Vector3(side * cT, sT, 0)
  const rotMat = new THREE.Matrix4().makeBasis(basisX, basisY, basisZ)
  const euler = new THREE.Euler().setFromRotationMatrix(rotMat, 'XYZ')
  const plaqueRot: [number, number, number] = [euler.x, euler.y, euler.z]

  // 先在局部 XY(+Z朝外) 中完整拼装盾牌与浮雕文字，再一次性刚体变换至肩甲外侧！
  const local = new RigidPartBuilder()

  // 1. 最底层重枪灰钢八角挂装基座（与战舰肩甲咬合）
  const basePlate = makeBevelPolygon(
    [
      [-0.56, -0.66],
      [0.0, -0.76],
      [0.56, -0.66],
      [0.68, -0.44],
      [0.68, 0.48],
      [0.54, 0.68],
      [0.0, 0.74],
      [-0.54, 0.68],
      [-0.68, 0.48],
      [-0.68, -0.44],
    ],
    0.1,
    0.024,
    false,
  )
  local.add(MAT_SLOT.OILED_GUNMETAL, basePlate, {
    pos: [0, 0, -0.02],
    aoMultiplier: 0.76,
  })
  basePlate.dispose()

  // 2. 锻造古青铜厚重边框（高耸外框包裹重枣红内盾）
  const bronzeRim = makeBevelPolygon(
    [
      [-0.51, -0.6],
      [0.0, -0.69],
      [0.51, -0.6],
      [0.62, -0.4],
      [0.62, 0.44],
      [0.49, 0.62],
      [0.0, 0.67],
      [-0.49, 0.62],
      [-0.62, 0.44],
      [-0.62, -0.4],
    ],
    0.09,
    0.022,
    false,
  )
  local.add(MAT_SLOT.ANTIQUE_BRONZE, bronzeRim, { pos: [0, 0, 0.03] })
  bronzeRim.dispose()

  // 3. 深暗金属内凹阴刻槽（提升古青铜框与红底铭牌之间的重工层次）
  const innerChannel = makeBevelPolygon(
    [
      [-0.44, -0.51],
      [0.0, -0.58],
      [0.44, -0.51],
      [0.53, -0.35],
      [0.53, 0.38],
      [0.42, 0.53],
      [-0.42, 0.53],
      [-0.53, 0.38],
      [-0.53, -0.35],
    ],
    0.04,
    0.01,
    false,
  )
  local.add(MAT_SLOT.DARK_CAVITY, innerChannel, {
    pos: [0, 0, 0.088],
    aoMultiplier: 0.52,
  })
  innerChannel.dispose()

  // 4. 重枣暗朱红战将盾芯底板（承托金色立体浮雕「忠」「义」，反差极大！）
  const redTablet = makeBevelPolygon(
    [
      [-0.4, -0.47],
      [0.0, -0.53],
      [0.4, -0.47],
      [0.48, -0.32],
      [0.48, 0.35],
      [0.38, 0.49],
      [-0.38, 0.49],
      [-0.48, 0.35],
      [-0.48, -0.32],
    ],
    0.042,
    0.012,
    false,
  )
  local.add(MAT_SLOT.JUJUBE_RED, redTablet, { pos: [0, 0, 0.098] })
  redTablet.dispose()

  // 5. 四角冷钢六角装甲铆栓 + 顶底古青铜固定卡爪
  for (const [rx, ry] of [
    [-0.52, 0.46],
    [0.52, 0.46],
    [-0.52, -0.46],
    [0.52, -0.46],
  ]) {
    local.addCylinder(MAT_SLOT.COLD_STEEL, 0.042, 0.046, 0.08, 6, {
      pos: [rx, ry, 0.125],
      rot: [Math.PI / 2, 0, 0],
    })
  }
  local.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.34, 0.1, 0.11], 0.016, {
    pos: [0, 0.65, 0.09],
  })
  local.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.28, 0.1, 0.11], 0.016, {
    pos: [0, -0.66, 0.09],
  })

  // 6. 立体铸造「忠」(左肩) / 「义」(右肩) 3D 倒角浮雕笔画
  // 先铺一层略宽的深枪灰铸铁背衬（增加厚重暗边立体感），再叠高耸锻造古青铜主浮雕字！
  const strokes = side === -1 ? CHAR_ZHONG_STROKES : CHAR_YI_STROKES
  const sx = 0.86
  const sy = 0.92
  for (const rawPts of strokes) {
    const scaledPts: [number, number][] = rawPts.map(([u, v]) => [
      u * sx,
      v * sy,
    ])
    const shadowStroke = makeBevelPolygon(scaledPts, 0.045, 0.016, false)
    local.add(MAT_SLOT.OILED_GUNMETAL, shadowStroke, {
      pos: [0, -0.008, 0.124],
      aoMultiplier: 0.65,
    })
    shadowStroke.dispose()

    const goldStroke = makeBevelPolygon(scaledPts, 0.056, 0.012, false)
    local.add(MAT_SLOT.ANTIQUE_BRONZE, goldStroke, {
      pos: [0, 0, 0.148],
    })
    goldStroke.dispose()
  }

  // 把局部多材质几何的每个 slot 拆开直接按最终肩甲位姿写回主构建器（零材质槽错位！）
  const builtPlaque = local.build()
  // builtPlaque has groups per materialIndex; extract each group cleanly into b
  const posAttr = builtPlaque.getAttribute('position')
  const normAttr = builtPlaque.getAttribute('normal')
  const uvAttr = builtPlaque.getAttribute('uv')
  for (const grp of builtPlaque.groups) {
    const sub = new THREE.BufferGeometry()
    const start = grp.start
    const count = grp.count
    sub.setAttribute(
      'position',
      new THREE.BufferAttribute(
        (posAttr.array as Float32Array).slice(start * 3, (start + count) * 3),
        3,
      ),
    )
    if (normAttr) {
      sub.setAttribute(
        'normal',
        new THREE.BufferAttribute(
          (normAttr.array as Float32Array).slice(
            start * 3,
            (start + count) * 3,
          ),
          3,
        ),
      )
    }
    if (uvAttr) {
      sub.setAttribute(
        'uv',
        new THREE.BufferAttribute(
          (uvAttr.array as Float32Array).slice(start * 2, (start + count) * 2),
          2,
        ),
      )
    }
    b.add(grp.materialIndex as Parameters<RigidPartBuilder['add']>[0], sub, {
      pos,
      rot: plaqueRot,
    })
    sub.dispose()
  }
  builtPlaque.dispose()
}

// ============================================================================
// 重构关圣帝君重工战盔头雕：显著放大「炽金丹凤眼」+ 流线收束古代大将凤翅战盔
// ============================================================================

export const HEAD_CENTER_Y = 9.48
export const HEAD_CENTER_Z = 0.28

export interface GuanYuHeadBundle {
  headArmor: THREE.BufferGeometry
  headVisor: THREE.BufferGeometry
  headSensors: THREE.BufferGeometry
}

export function buildGuanYuWarHelm(): GuanYuHeadBundle {
  const HY = HEAD_CENTER_Y
  const HZ = HEAD_CENTER_Z

  // 1. Head_Armor：流线收束多折面战盔穹顶 + 高扬卧蚕眉护额 + 立体多折面重枣面甲 + 护颊重甲
  const armorB = new RigidPartBuilder()

  // 5 截面流线收束战盔主穹（告别笨重方钵感，呈现古代大将收束威仪轮廓！）
  const helmDome = loftGeometry([
    { y: -0.24, pts: hexagonalArmor(0.88, 0.98, 0.56, 0.68, 0, -0.05) },
    { y: 0.04, pts: hexagonalArmor(1.06, 1.14, 0.56, 0.72, 0, -0.03) },
    { y: 0.28, pts: hexagonalArmor(0.98, 1.1, 0.54, 0.74, 0, -0.05) },
    { y: 0.48, pts: hexagonalArmor(0.74, 0.88, 0.52, 0.72, 0, -0.08) },
    { y: 0.62, pts: hexagonalArmor(0.46, 0.62, 0.52, 0.68, 0, -0.1) },
  ])
  armorB.add(MAT_SLOT.ARMOR_MAIN, helmDome, { pos: [0, HY + 0.06, HZ] })
  helmDome.dispose()

  // 盔顶叠层护甲脊（增强侧剪影流畅层次）
  const browCowl = makeBevelPolygon(
    [
      [-0.5, -0.06],
      [0.0, -0.15],
      [0.5, -0.06],
      [0.56, 0.08],
      [0.0, 0.14],
      [-0.56, 0.08],
    ],
    0.26,
    0.024,
  )
  armorB.add(MAT_SLOT.ARMOR_SECONDARY, browCowl, {
    pos: [0, HY + 0.3, HZ + 0.46],
    rot: [0.22, 0, 0],
  })
  browCowl.dispose()

  // 古青铜 V 型威严压眉护额（抬高于丹凤眼上方，完全露出双目同时强化霸气！）
  for (const side of [-1, 1] as const) {
    const bronzeBrowTrim = makeBevelPolygon(
      [
        [0.0, -0.04],
        [0.44, 0.06],
        [0.48, 0.14],
        [0.0, 0.05],
      ],
      0.14,
      0.014,
    )
    armorB.add(MAT_SLOT.ANTIQUE_BRONZE, bronzeBrowTrim, {
      pos: [0, HY + 0.265, HZ + 0.56],
      rot: [0.16, side * 0.22, 0],
      scale: [side, 1, 1],
    })
    bronzeBrowTrim.dispose()

    // 凌厉上扬重钢「卧蚕眉」（与丹凤眼平行上挑，留出清晰眼眶高度！）
    const browBlade = makeBevelPolygon(
      [
        [0.04, -0.015],
        [0.4, 0.085],
        [0.43, 0.14],
        [0.06, 0.048],
      ],
      0.12,
      0.012,
    )
    armorB.add(MAT_SLOT.OILED_GUNMETAL, browBlade, {
      pos: [0, HY + 0.195, HZ + 0.585],
      rot: [0.12, side * 0.24, 0],
      scale: [side, 1, 1],
    })
    browBlade.dispose()
  }
  // 眉心重枣红将印护额徽
  const foreheadCrest = makeBevelPolygon(
    [
      [0, -0.11],
      [0.11, 0.02],
      [0.07, 0.16],
      [-0.07, 0.16],
      [-0.11, 0.02],
    ],
    0.12,
    0.018,
  )
  armorB.add(MAT_SLOT.JUJUBE_RED, foreheadCrest, {
    pos: [0, HY + 0.34, HZ + 0.57],
    rot: [-0.14, 0, 0],
  })
  foreheadCrest.dispose()

  // 立体多折面「重枣暗红战将面甲」（告别平板块，左右颧骨折面 + 刚毅鼻梁棱 + 收束下颌！）
  const faceCore = makeBevelPolygon(
    [
      [-0.22, -0.26],
      [0.22, -0.26],
      [0.34, -0.02],
      [0.36, 0.1],
      [0.0, 0.04],
      [-0.36, 0.1],
      [-0.34, -0.02],
    ],
    0.24,
    0.026,
  )
  armorB.add(MAT_SLOT.JUJUBE_RED, faceCore, {
    pos: [0, HY - 0.12, HZ + 0.48],
    rot: [0.06, 0, 0],
  })
  faceCore.dispose()

  // 立体鼻梁护棱（衔接眉心与面颊）
  const noseBridge = makeBevelPolygon(
    [
      [-0.055, -0.15],
      [0.055, -0.15],
      [0.08, 0.14],
      [-0.08, 0.14],
    ],
    0.14,
    0.016,
  )
  armorB.add(MAT_SLOT.JUJUBE_RED, noseBridge, {
    pos: [0, HY - 0.01, HZ + 0.59],
    rot: [0.08, 0, 0],
  })
  noseBridge.dispose()

  // 左右立体斜切颧骨面颊 + 重钢/古青铜收束护颊重甲（塑造凌厉冷峻英雄脸庞！）
  for (const side of [-1, 1] as const) {
    const cheekPlane = makeBevelPolygon(
      [
        [0.06, -0.24],
        [0.28, -0.18],
        [0.38, 0.04],
        [0.08, 0.02],
      ],
      0.13,
      0.016,
    )
    armorB.add(MAT_SLOT.JUJUBE_RED, cheekPlane, {
      pos: [side * 0.06, HY - 0.12, HZ + 0.54],
      rot: [0.04, side * 0.34, 0],
      scale: [side, 1, 1],
    })
    cheekPlane.dispose()

    // 流线前掠战盔护颊（玄青绿重钢 + 古青铜下沿刃边，包裹面部两侧显出精致比例！）
    const cheekGuard = makeBevelPolygon(
      [
        [-0.26, -0.32],
        [0.22, -0.24],
        [0.2, 0.24],
        [-0.3, 0.12],
      ],
      0.11,
      0.02,
    )
    armorB.add(MAT_SLOT.ARMOR_MAIN, cheekGuard, {
      pos: [side * 0.44, HY - 0.08, HZ + 0.24],
      rot: [0.06, side * 0.88, side * -0.12],
      scale: [side, 1, 1],
    })
    cheekGuard.dispose()

    armorB.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.055, 0.36, 0.12], 0.01, {
      pos: [side * 0.34, HY - 0.14, HZ + 0.46],
      rot: [0.16, side * 0.38, side * -0.22],
    })
  }

  // 流线 V 形收束固髯下颌护甲（与重枣面甲浑然一体，消除旧横向方条感，同时令五绺长髯 100% 悬于胸甲前方！）
  const chinGuard = makeBevelPolygon(
    [
      [-0.22, -0.09],
      [0.0, -0.14],
      [0.22, -0.09],
      [0.27, 0.04],
      [-0.27, 0.04],
    ],
    0.16,
    0.018,
  )
  armorB.add(MAT_SLOT.OILED_GUNMETAL, chinGuard, {
    pos: [0, HY - 0.29, HZ + 0.54],
    rot: [0.1, 0, 0],
  })
  chinGuard.dispose()
  const chinBronzeTrim = makeBevelPolygon(
    [
      [-0.18, -0.04],
      [0.0, -0.08],
      [0.18, -0.04],
      [0.22, 0.03],
      [-0.22, 0.03],
    ],
    0.15,
    0.014,
  )
  armorB.add(MAT_SLOT.ANTIQUE_BRONZE, chinBronzeTrim, {
    pos: [0, HY - 0.34, HZ + 0.56],
    rot: [0.1, 0, 0],
  })
  chinBronzeTrim.dispose()

  // 分层战盔后顿项护颈垂甲（流线贴合后脑，去笨重方块感！）
  const rearNeckFlap = makeBevelPolygon(
    [
      [-0.42, -0.34],
      [0.42, -0.34],
      [0.52, 0.16],
      [-0.52, 0.16],
    ],
    0.12,
    0.022,
  )
  armorB.add(MAT_SLOT.ARMOR_SECONDARY, rearNeckFlap, {
    pos: [0, HY - 0.16, HZ - 0.54],
    rot: [0.28, 0, 0],
  })
  rearNeckFlap.dispose()
  armorB.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.84, 0.07, 0.12], 0.012, {
    pos: [0, HY - 0.42, HZ - 0.62],
    rot: [0.28, 0, 0],
  })

  const headArmor = armorB.build()

  // 2. Head_Visor：显著放大（面积 > 2.3×）且锐利凌厉的双层「炽金丹凤眼」光学目镜！
  const visorB = new RigidPartBuilder()
  // 深暗装甲眼眶底槽（大面积深邃暗影框，令炽金双目在全身远景也一眼炯炯有神！）
  const eyeSocket = makeBevelPolygon(
    [
      [-0.45, -0.05],
      [0.0, -0.11],
      [0.45, -0.05],
      [0.49, 0.16],
      [0.0, 0.07],
      [-0.49, 0.16],
    ],
    0.16,
    0.014,
  )
  visorB.add(MAT_SLOT.DARK_CAVITY, eyeSocket, {
    pos: [0, HY + 0.075, HZ + 0.48],
    aoMultiplier: 0.42,
  })
  eyeSocket.dispose()

  // 放大版狭长上挑「炽金丹凤眼」主发光目镜 + 金属眼睑装甲框（每眼宽 0.40、高 0.125！）
  const eyeOuterFrameGeo = makeBevelPolygon(
    [
      [-0.19, -0.068],
      [-0.02, -0.088],
      [0.14, -0.032],
      [0.24, 0.105],
      [0.07, 0.102],
      [-0.1, 0.036],
    ],
    0.055,
    0.008,
  )
  const eyeCoreLensGeo = makeBevelPolygon(
    [
      [-0.175, -0.052],
      [-0.02, -0.07],
      [0.13, -0.018],
      [0.22, 0.092],
      [0.07, 0.085],
      [-0.085, 0.024],
    ],
    0.064,
    0.009,
  )
  for (const side of [-1, 1] as const) {
    // 暗枪灰金属眼眶包边（rotY = side * +0.27 使外眼角沿颧骨自然向后包覆！）
    visorB.add(MAT_SLOT.OILED_GUNMETAL, eyeOuterFrameGeo, {
      pos: [side * 0.228, HY + 0.076, HZ + 0.595],
      rot: [0.02, side * 0.27, 0],
      scale: [side, 1, 1],
      aoMultiplier: 0.6,
    })
    // 高亮炽金丹凤目镜本体（突出于 Z = HZ + 0.624，全身/特写均锐利炯炯且绝不被眼槽遮挡！）
    visorB.add(MAT_SLOT.VISOR_EMISSIVE, eyeCoreLensGeo, {
      pos: [side * 0.232, HY + 0.078, HZ + 0.624],
      rot: [0.02, side * 0.27, 0],
      scale: [side, 1, 1],
    })
    // 古青铜下眼睑锐棱
    visorB.addBevelBox(MAT_SLOT.ANTIQUE_BRONZE, [0.32, 0.026, 0.055], 0.005, {
      pos: [side * 0.23, HY - 0.002, HZ + 0.605],
      rot: [0.06, side * 0.27, side * 0.26],
    })
  }
  eyeOuterFrameGeo.dispose()
  eyeCoreLensGeo.dispose()

  const headVisor = visorB.build()

  // 3. Head_Sensors：雕棱冲天古青铜盔冠 + 三层流线后掠凤翅护耳 + 颈部双联镀铬液压与紫铜缆束
  const senB = new RigidPartBuilder()

  // 盔顶阶梯古青铜基座 + 流畅弧掠冲天冠（绝无高达 V 字天线！）
  const crownBase = makeBevelPolygon(
    [
      [-0.18, 0.0],
      [0.18, 0.0],
      [0.13, 0.18],
      [-0.13, 0.18],
    ],
    0.88,
    0.022,
  )
  senB.add(MAT_SLOT.ANTIQUE_BRONZE, crownBase, {
    pos: [0, HY + 0.64, HZ - 0.06],
  })
  crownBase.dispose()

  // 流线后掠雕棱冲天主冠刃（Ry(-PI/2) 将局部 +X 映射至世界 +Z 前额，-X 优雅向后掠出！）
  const crownCrestProfile = makeBevelPolygon(
    [
      [-0.44, 0.0],
      [0.34, 0.0],
      [0.24, 0.34],
      [0.06, 0.62],
      [-0.18, 0.74],
      [-0.56, 0.52],
      [-0.4, 0.22],
    ],
    0.11,
    0.018,
  )
  senB.add(MAT_SLOT.ANTIQUE_BRONZE, crownCrestProfile, {
    pos: [0, HY + 0.72, HZ - 0.04],
    rot: [0, -Math.PI / 2, 0],
  })
  crownCrestProfile.dispose()

  // 冲天冠中央重枣红缨脊（与重枣面、披风内衬形成色彩呼应）
  const crownPlumeProfile = makeBevelPolygon(
    [
      [-0.36, 0.08],
      [0.12, 0.12],
      [-0.08, 0.56],
      [-0.64, 0.42],
      [-0.46, 0.18],
    ],
    0.15,
    0.016,
  )
  senB.add(MAT_SLOT.JUJUBE_RED, crownPlumeProfile, {
    pos: [0, HY + 0.82, HZ - 0.12],
    rot: [0, -Math.PI / 2, 0],
  })
  crownPlumeProfile.dispose()

  // 前额正中雕棱古铜冲天牌
  const frontCrestPlaque = makeBevelPolygon(
    [
      [-0.11, 0.0],
      [0.11, 0.0],
      [0.15, 0.22],
      [0.0, 0.42],
      [-0.15, 0.22],
    ],
    0.12,
    0.016,
  )
  senB.add(MAT_SLOT.ANTIQUE_BRONZE, frontCrestPlaque, {
    pos: [0, HY + 0.46, HZ + 0.44],
    rot: [-0.24, 0, 0],
  })
  frontCrestPlaque.dispose()

  // 双侧三层流线后掠「凤翅护耳」（外战舰玄青绿主翼 + 古青铜锋利翼脊 + 内重枣红羽片）
  const wingOuter = makeBevelPolygon(
    [
      [0.0, -0.14],
      [0.18, -0.12],
      [0.52, 0.2],
      [0.78, 0.72],
      [0.64, 0.92],
      [0.28, 0.56],
      [0.05, 0.2],
    ],
    0.085,
    0.016,
  )
  const wingBronzeSpine = makeBevelPolygon(
    [
      [0.12, -0.13],
      [0.22, -0.1],
      [0.58, 0.22],
      [0.84, 0.76],
      [0.68, 0.98],
      [0.58, 0.86],
      [0.7, 0.7],
      [0.46, 0.2],
    ],
    0.115,
    0.014,
  )
  const wingInnerVane = makeBevelPolygon(
    [
      [0.04, -0.06],
      [0.34, 0.18],
      [0.58, 0.62],
      [0.44, 0.68],
      [0.18, 0.36],
    ],
    0.06,
    0.012,
  )

  for (const side of [-1, 1] as const) {
    const ex = side * 0.54
    // 精密机械旋转耳鼓
    senB.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.21, 0.21, 0.16, 12, {
      pos: [ex, HY + 0.04, HZ - 0.05],
      rot: [0, 0, Math.PI / 2],
    })
    senB.addTorus(MAT_SLOT.ANTIQUE_BRONZE, 0.165, 0.032, 6, 14, {
      pos: [ex + side * 0.08, HY + 0.04, HZ - 0.05],
      rot: [0, Math.PI / 2, 0],
    })
    senB.addCylinder(MAT_SLOT.COLD_STEEL, 0.07, 0.07, 0.2, 8, {
      pos: [ex + side * 0.02, HY + 0.04, HZ - 0.05],
      rot: [0, 0, Math.PI / 2],
    })
    // 流线后掠三层凤翅（rotY = side * +0.44 令双凤翅优雅锐利地向后上方展开！）
    const wingPos: [number, number, number] = [side * 0.56, HY + 0.08, HZ - 0.09]
    const wingRot: [number, number, number] = [-0.26, side * 0.44, 0]
    senB.add(MAT_SLOT.ARMOR_MAIN, wingOuter, {
      pos: wingPos,
      rot: wingRot,
      scale: [side, 1, 1],
    })
    senB.add(MAT_SLOT.ANTIQUE_BRONZE, wingBronzeSpine, {
      pos: wingPos,
      rot: wingRot,
      scale: [side, 1, 1],
    })
    senB.add(MAT_SLOT.JUJUBE_RED, wingInnerVane, {
      pos: [side * 0.53, HY + 0.06, HZ - 0.11],
      rot: wingRot,
      scale: [side, 1, 1],
    })

    // 颈部双联镀铬液压杆 + 暗紫铜高压缆束
    senB.addHydraulicActuator(
      [side * 0.36, 8.54, 0.28],
      [side * 0.26, 9.1, 0.3],
      0.065,
      MAT_SLOT.OILED_GUNMETAL,
    )
    senB.addHydraulicHose(
      [
        [side * 0.42, 8.68, 0.08],
        [side * 0.35, 8.92, -0.05],
        [side * 0.25, 9.12, 0.06],
      ],
      0.042,
      MAT_SLOT.COPPER_COIL,
    )
  }
  wingOuter.dispose()
  wingBronzeSpine.dispose()
  wingInnerVane.dispose()

  // 颈柱骨架
  senB.addCylinder(MAT_SLOT.OILED_GUNMETAL, 0.28, 0.34, 0.68, 14, {
    pos: [0, 8.88, HZ - 0.05],
    aoMultiplier: 0.72,
  })
  const headSensors = senB.build()

  return { headArmor, headVisor, headSensors }
}
