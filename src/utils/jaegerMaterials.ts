import * as THREE from 'three'

/**
 * 将灰度高度图一次性烘焙为切线空间 RGB 法线贴图（Sobel 3×3）：
 * 相比 bumpMap（每像素 3 次贴图采样 + 屏幕空间偏导模糊），normalMap 仅需 1 次贴图采样（GPU 快 3 倍！），
 * 且装甲深缝、铆钉凸起、焊缝与散热百叶在任意斜视角度都极其锐利立体！
 */
function bakeNormalMapFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  aniso: number,
): THREE.CanvasTexture {
  const S = heightCanvas.width
  const hCtx = heightCanvas.getContext('2d')!
  const src = hCtx.getImageData(0, 0, S, S).data

  const nCan = document.createElement('canvas')
  nCan.width = S
  nCan.height = S
  const nCtx = nCan.getContext('2d')!
  const out = nCtx.createImageData(S, S)
  const dst = out.data

  const sampleH = (x: number, y: number) => {
    const wx = (x + S) & (S - 1)
    const wy = (y + S) & (S - 1)
    return src[(wy * S + wx) * 4] / 255
  }

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const tl = sampleH(x - 1, y - 1)
      const t = sampleH(x, y - 1)
      const tr = sampleH(x + 1, y - 1)
      const l = sampleH(x - 1, y)
      const r = sampleH(x + 1, y)
      const bl = sampleH(x - 1, y + 1)
      const b = sampleH(x, y + 1)
      const br = sampleH(x + 1, y + 1)

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength
      const dz = 1.0
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz)

      const p4 = (y * S + x) * 4
      dst[p4] = Math.round((-dx * invLen * 0.5 + 0.5) * 255)
      dst[p4 + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255)
      dst[p4 + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255)
      dst[p4 + 3] = 255
    }
  }
  nCtx.putImageData(out, 0, 0)

  const tex = new THREE.CanvasTexture(nCan)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = aniso
  tex.needsUpdate = true
  return tex
}

/**
 * 电影级《环太平洋》（危险流浪者 / 暴风赤红）1024×1024 四通道物理耦合 PBR 纹理套件：
 * 1. colorMap（map）：深沉战舰玄青绿钢板（多板块微妙明暗色差 + 海洋盐蚀氧化铁锈迹 + 液压机油向下流痕 + 边缘银灰裸钢掉漆 + 清晰工业警示标线与编号）
 * 2. metalnessMap：核心去塑料秘诀！完整漆面为低金属度重工哑光军舰漆（灰度 82 ≈ M 0.32），掉漆磨损边缘、深划痕与铆钉顶帽为高金属度裸露锻钢（灰度 245 ≈ M 0.96）！
 * 3. roughnessMap：哑光舰漆（灰度 158 ≈ R 0.62）+ 潮湿机油流痕（灰度 94 ≈ R 0.37）+ 干涩铁锈（灰度 214 ≈ R 0.84）+ 裸钢刮擦边缘（灰度 46 ≈ R 0.18）！
 * 4. normalMap：由 1024px 高度图 Sobel 烘焙的切线空间 RGB 法线贴图（深凹装甲缝、凸起铆钉帽、焊缝波纹、散热百叶格栅），GPU 提速 3× 且立体感极强！
 */
function createPacificRimArmorMaps(maxAnisotropy: number): {
  colorMap: THREE.CanvasTexture
  metalnessMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  bareMetalNormalMap: THREE.CanvasTexture
  bareMetalRoughnessMap: THREE.CanvasTexture
} {
  const S = 1024
  const cCan = document.createElement('canvas')
  cCan.width = S
  cCan.height = S
  const cCtx = cCan.getContext('2d')!

  const mCan = document.createElement('canvas')
  mCan.width = S
  mCan.height = S
  const mCtx = mCan.getContext('2d')!

  const rCan = document.createElement('canvas')
  rCan.width = S
  rCan.height = S
  const rCtx = rCan.getContext('2d')!

  const hCan = document.createElement('canvas')
  hCan.width = S
  hCan.height = S
  const hCtx = hCan.getContext('2d')!

  let seed = 884217
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  // ===== 1. 基底：多板块微妙明暗色差的墨玉绿冷轧钢板（JGR-001「武圣」主装甲色 #183C32！如危险流浪者的船厂分块涂装！）=====
  const hSeams = [0, 256, 512, 768]
  const vSeams = [0, 340, 680]
  // JGR-001 新设定五色体系：主装甲 墨玉绿 #183C32（± 微妙船厂分块明暗差）
  const panelTones = [
    '#183c32',
    '#163a30',
    '#1a3e34',
    '#16392e',
    '#1b3d33',
    '#173b31',
    '#193f35',
    '#15362c',
    '#183c33',
    '#1a3b31',
    '#17382e',
    '#193c32',
  ]
  const vBounds = [0, 340, 680, S]
  const hBounds = [0, 256, 512, 768, S]
  let pIdx = 0
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const x0 = vBounds[col]
      const y0 = hBounds[row]
      const pw = vBounds[col + 1] - x0
      const ph = hBounds[row + 1] - y0
      const tone = panelTones[pIdx++ % panelTones.length]
      const pg = cCtx.createLinearGradient(x0, y0, x0, y0 + ph)
      pg.addColorStop(0, tone)
      pg.addColorStop(1, '#0f2820')
      cCtx.fillStyle = pg
      cCtx.fillRect(x0, y0, pw, ph)
    }
  }

  // 金属度基底：厚重工业烤漆（灰度 86 ≈ M 0.34，彻底杜绝廉价塑料感！）
  mCtx.fillStyle = 'rgb(86,86,86)'
  mCtx.fillRect(0, 0, S, S)

  // 粗糙度基底：半哑光重舰烤漆（灰度 156 ≈ R 0.61）
  rCtx.fillStyle = 'rgb(156,156,156)'
  rCtx.fillRect(0, 0, S, S)

  // 高度基底：中性 128
  hCtx.fillStyle = 'rgb(128,128,128)'
  hCtx.fillRect(0, 0, S, S)

  // 2. 大尺度战舰风化与海雾盐碱色斑（绝无白点噪点！）
  for (let i = 0; i < 48; i++) {
    const cx = rand() * S
    const cy = rand() * S
    const rad = 75 + rand() * 190
    const mode = rand()
    const g = cCtx.createRadialGradient(cx, cy, 8, cx, cy, rad)
    if (mode < 0.45) {
      // 深暗机油/煤烟沉积
      g.addColorStop(0, 'rgba(9, 17, 14, 0.36)')
      g.addColorStop(1, 'rgba(9, 17, 14, 0)')
    } else if (mode < 0.78) {
      // 褪色海风涂装微亮区
      g.addColorStop(0, 'rgba(46, 76, 65, 0.22)')
      g.addColorStop(1, 'rgba(46, 76, 65, 0)')
    } else {
      // 微妙海洋氧化铁锈斑（与流浪者/暴风赤红下盘锈迹一致！）
      g.addColorStop(0, 'rgba(104, 54, 28, 0.22)')
      g.addColorStop(1, 'rgba(104, 54, 28, 0)')
    }
    cCtx.fillStyle = g
    cCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)

    const rg = rCtx.createRadialGradient(cx, cy, 8, cx, cy, rad)
    rg.addColorStop(
      0,
      mode >= 0.78
        ? 'rgba(218,218,218,0.34)'
        : mode < 0.45
          ? 'rgba(112,112,112,0.30)'
          : 'rgba(176,176,176,0.24)',
    )
    rg.addColorStop(1, 'rgba(156,156,156,0)')
    rCtx.fillStyle = rg
    rCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2)
  }

  // 3. 细腻工业轧制冷钢微拉丝纹（仅影响光泽与法线微起伏）
  for (let i = 0; i < 1200; i++) {
    const x = rand() * S
    const y = rand() * S
    const len = 36 + rand() * 150
    const bright = rand() > 0.5
    cCtx.strokeStyle = bright
      ? 'rgba(128, 162, 148, 0.032)'
      : 'rgba(6, 12, 10, 0.05)'
    cCtx.lineWidth = 1
    cCtx.beginPath()
    cCtx.moveTo(x, y)
    cCtx.lineTo(x + len, y)
    cCtx.stroke()

    rCtx.strokeStyle = bright
      ? 'rgba(124,124,124,0.18)'
      : 'rgba(182,182,182,0.18)'
    rCtx.lineWidth = 1
    rCtx.beginPath()
    rCtx.moveTo(x, y)
    rCtx.lineTo(x + len, y)
    rCtx.stroke()

    hCtx.strokeStyle = bright
      ? 'rgba(140,140,140,0.16)'
      : 'rgba(116,116,116,0.16)'
    hCtx.lineWidth = 1
    hCtx.beginPath()
    hCtx.moveTo(x, y)
    hCtx.lineTo(x + len, y)
    hCtx.stroke()
  }

  // ===== 4. 装甲板块深缝 + 海洋铁锈与机油垂直流痕 + 边缘高金属度银灰掉漆（Edge Wear）=====
  const drawArmorSeamWithWear = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    horizontal: boolean,
  ) => {
    // 4A. 板块接缝暗影 AO 洗渍 + 向下重力机油/铁锈流痕（仅横缝下方）
    if (horizontal) {
      const oilGrad = cCtx.createLinearGradient(0, y1, 0, y1 + 56)
      oilGrad.addColorStop(0, 'rgba(6, 11, 9, 0.52)')
      oilGrad.addColorStop(0.45, 'rgba(14, 22, 18, 0.2)')
      oilGrad.addColorStop(1, 'rgba(14, 22, 18, 0)')
      cCtx.fillStyle = oilGrad
      cCtx.fillRect(x1, y1, x2 - x1, 56)

      // 局部潮湿机油反光带（roughness 降低，光泽更有层次）
      const wetGrad = rCtx.createLinearGradient(0, y1, 0, y1 + 36)
      wetGrad.addColorStop(0, 'rgba(92,92,92,0.48)')
      wetGrad.addColorStop(1, 'rgba(156,156,156,0)')
      rCtx.fillStyle = wetGrad
      rCtx.fillRect(x1, y1, x2 - x1, 36)

      // 若干垂直雨蚀/海盐氧化锈流痕
      for (let rx = 24; rx < S; rx += 54) {
        if (rand() < 0.45) continue
        const rh = 24 + rand() * 78
        const rw = 3 + rand() * 7
        const rust = rand() > 0.45
        const sg = cCtx.createLinearGradient(rx, y1, rx, y1 + rh)
        sg.addColorStop(
          0,
          rust ? 'rgba(108, 52, 24, 0.44)' : 'rgba(6, 12, 10, 0.46)',
        )
        sg.addColorStop(1, 'rgba(10, 18, 14, 0)')
        cCtx.fillStyle = sg
        cCtx.fillRect(rx, y1 + 2, rw, rh)
      }
    }

    // 4B. 边缘银灰裸钢掉漆（Edge Wear：色图冷钢银灰 + 金属度 245 高金属 + 粗糙度 46 高反光！）
    const steps = 72
    for (let i = 0; i < steps; i++) {
      if (rand() < 0.28) continue
      const u0 = i / steps
      const u1 = Math.min(1, u0 + (0.008 + rand() * 0.02))
      const sx = x1 + (x2 - x1) * u0
      const sy = y1 + (y2 - y1) * u0
      const ex = x1 + (x2 - x1) * u1
      const ey = y1 + (y2 - y1) * u1
      const side = rand() > 0.5 ? 1 : -1
      const off = side * (3.2 + rand() * 3.8)
      const ox = horizontal ? 0 : off
      const oy = horizontal ? off : 0
      const w = 1.8 + rand() * 3.2

      cCtx.strokeStyle = `rgba(176, 188, 192, ${0.52 + rand() * 0.36})`
      cCtx.lineWidth = w
      cCtx.beginPath()
      cCtx.moveTo(sx + ox, sy + oy)
      cCtx.lineTo(ex + ox, ey + oy)
      cCtx.stroke()

      mCtx.strokeStyle = 'rgb(245,245,245)'
      mCtx.lineWidth = w + 1.4
      mCtx.beginPath()
      mCtx.moveTo(sx + ox, sy + oy)
      mCtx.lineTo(ex + ox, ey + oy)
      mCtx.stroke()

      rCtx.strokeStyle = 'rgb(46,46,46)'
      rCtx.lineWidth = w + 1.4
      rCtx.beginPath()
      rCtx.moveTo(sx + ox, sy + oy)
      rCtx.lineTo(ex + ox, ey + oy)
      rCtx.stroke()

      hCtx.strokeStyle = 'rgb(154,154,154)'
      hCtx.lineWidth = w
      hCtx.beginPath()
      hCtx.moveTo(sx + ox, sy + oy)
      hCtx.lineTo(ex + ox, ey + oy)
      hCtx.stroke()
    }

    // 4C. 深凹装甲焊缝沟槽（法线清晰下凹 + 沟内深暗哑光）
    cCtx.strokeStyle = '#060c0a'
    cCtx.lineWidth = 4.6
    cCtx.beginPath()
    cCtx.moveTo(x1, y1)
    cCtx.lineTo(x2, y2)
    cCtx.stroke()

    mCtx.strokeStyle = 'rgb(30,30,30)'
    mCtx.lineWidth = 4.8
    mCtx.beginPath()
    mCtx.moveTo(x1, y1)
    mCtx.lineTo(x2, y2)
    mCtx.stroke()

    rCtx.strokeStyle = 'rgb(225,225,225)'
    rCtx.lineWidth = 4.8
    rCtx.beginPath()
    rCtx.moveTo(x1, y1)
    rCtx.lineTo(x2, y2)
    rCtx.stroke()

    hCtx.strokeStyle = 'rgb(16,16,16)'
    hCtx.lineWidth = 5.2
    hCtx.beginPath()
    hCtx.moveTo(x1, y1)
    hCtx.lineTo(x2, y2)
    hCtx.stroke()
  }

  for (const hy of hSeams) {
    drawArmorSeamWithWear(0, hy, S, hy, true)
  }
  for (const vx of vSeams) {
    drawArmorSeamWithWear(vx, 0, vx, S, false)
  }
  // 工业检修盖板斜切线
  drawArmorSeamWithWear(340, 256, 412, 328, false)
  drawArmorSeamWithWear(680, 512, 608, 584, false)

  // ===== 5. 整齐的船厂重工铆钉阵列（法线饱满凸起 + 裸钢高金属度 + 垂直油锈流痕）=====
  const drawRivet = (rx: number, ry: number) => {
    const dripH = 18 + rand() * 26
    const isRust = rand() > 0.62
    const dg = cCtx.createLinearGradient(rx, ry, rx, ry + dripH)
    dg.addColorStop(
      0,
      isRust ? 'rgba(102, 48, 22, 0.44)' : 'rgba(5, 10, 8, 0.44)',
    )
    dg.addColorStop(1, 'rgba(5, 10, 8, 0)')
    cCtx.fillStyle = dg
    cCtx.fillRect(rx - 2.4, ry + 2, 4.8, dripH)

    cCtx.fillStyle = '#070e0b'
    cCtx.beginPath()
    cCtx.arc(rx, ry, 5.4, 0, Math.PI * 2)
    cCtx.fill()

    cCtx.fillStyle = '#8b9c96'
    cCtx.beginPath()
    cCtx.arc(rx - 0.8, ry - 0.8, 3.4, 0, Math.PI * 2)
    cCtx.fill()

    mCtx.fillStyle = 'rgb(235,235,235)'
    mCtx.beginPath()
    mCtx.arc(rx, ry, 4.0, 0, Math.PI * 2)
    mCtx.fill()

    rCtx.fillStyle = 'rgb(54,54,54)'
    rCtx.beginPath()
    rCtx.arc(rx, ry, 4.0, 0, Math.PI * 2)
    rCtx.fill()

    hCtx.fillStyle = 'rgb(52,52,52)'
    hCtx.beginPath()
    hCtx.arc(rx, ry, 5.8, 0, Math.PI * 2)
    hCtx.fill()
    hCtx.fillStyle = 'rgb(248,248,248)'
    hCtx.beginPath()
    hCtx.arc(rx, ry, 3.6, 0, Math.PI * 2)
    hCtx.fill()
  }

  for (const hy of hSeams) {
    for (let x = 28; x < S; x += 64) {
      if (Math.abs(x - 340) < 22 || Math.abs(x - 680) < 22) continue
      drawRivet(x, (hy + 18) % S)
      drawRivet(x, (hy - 18 + S) % S)
    }
  }
  for (const vx of vSeams) {
    for (let y = 48; y < S; y += 64) {
      if (hSeams.some((hy) => Math.abs(y - hy) < 26)) continue
      drawRivet((vx + 18) % S, y)
      drawRivet((vx - 18 + S) % S, y)
    }
  }

  // ===== 6. 重工散热排风百叶格栅 + 工业涂装标线（致敬危险流浪者/暴风赤红船厂涂装！）=====
  const drawVentGrille = (gx: number, gy: number, gw: number, gh: number) => {
    cCtx.fillStyle = '#09110e'
    cCtx.fillRect(gx, gy, gw, gh)
    hCtx.fillStyle = 'rgb(30,30,30)'
    hCtx.fillRect(gx, gy, gw, gh)
    rCtx.fillStyle = 'rgb(205,205,205)'
    rCtx.fillRect(gx, gy, gw, gh)

    const slats = 7
    const step = gh / slats
    for (let i = 0; i < slats; i++) {
      const sy = gy + i * step
      cCtx.fillStyle = '#274037'
      cCtx.fillRect(gx + 4, sy + 2, gw - 8, step * 0.46)
      hCtx.fillStyle = 'rgb(220,220,220)'
      hCtx.fillRect(gx + 4, sy + 2, gw - 8, step * 0.44)
      rCtx.fillStyle = 'rgb(96,96,96)'
      rCtx.fillRect(gx + 4, sy + 2, gw - 8, step * 0.44)
    }
  }
  drawVentGrille(432, 64, 168, 92)
  drawVentGrille(756, 578, 178, 94)

  // 低饱和军工喷漆检修标识条与微弱掉漆工业标号（绝不花哨，极度提升真实尺寸比例感！）
  cCtx.save()
  cCtx.fillStyle = 'rgba(205, 184, 136, 0.34)'
  cCtx.fillRect(46, 294, 86, 8)
  cCtx.fillRect(46, 308, 44, 4)
  cCtx.fillRect(722, 814, 92, 8)
  cCtx.fillStyle = 'rgba(186, 198, 194, 0.28)'
  cCtx.font = 'bold 26px Consolas, monospace'
  cCtx.fillText('MK-IV // GY-01', 48, 344)
  cCtx.fillText('HT-8400', 722, 852)
  cCtx.restore()

  // ===== 7. 战损金属划痕（裸露银灰冷钢：高金属度 248 + 高反光 42 + 细凹槽）=====
  for (let i = 0; i < 110; i++) {
    const x = rand() * S
    const y = rand() * S
    const len = 22 + rand() * 88
    const ang = (rand() - 0.5) * 0.78
    const ex = x + Math.cos(ang) * len
    const ey = y + Math.sin(ang) * len

    cCtx.strokeStyle = 'rgba(182, 194, 196, 0.56)'
    cCtx.lineWidth = 1.25
    cCtx.beginPath()
    cCtx.moveTo(x, y)
    cCtx.lineTo(ex, ey)
    cCtx.stroke()

    mCtx.strokeStyle = 'rgb(248,248,248)'
    mCtx.lineWidth = 1.9
    mCtx.beginPath()
    mCtx.moveTo(x, y)
    mCtx.lineTo(ex, ey)
    mCtx.stroke()

    rCtx.strokeStyle = 'rgb(42,42,42)'
    rCtx.lineWidth = 1.9
    rCtx.beginPath()
    rCtx.moveTo(x, y)
    rCtx.lineTo(ex, ey)
    rCtx.stroke()

    hCtx.strokeStyle = 'rgb(48,48,48)'
    hCtx.lineWidth = 1.5
    hCtx.beginPath()
    hCtx.moveTo(x, y)
    hCtx.lineTo(ex, ey)
    hCtx.stroke()
  }

  // ===== 8. 裸露重金属专用 512×512 细腻机械拉丝贴图（用于枪灰骨架、古青铜、冷钢刀身、重枣面甲）=====
  const BS = 512
  const brCan = document.createElement('canvas')
  brCan.width = BS
  brCan.height = BS
  const brCtx = brCan.getContext('2d')!
  const bhCan = document.createElement('canvas')
  bhCan.width = BS
  bhCan.height = BS
  const bhCtx = bhCan.getContext('2d')!

  brCtx.fillStyle = 'rgb(132,132,132)'
  brCtx.fillRect(0, 0, BS, BS)
  bhCtx.fillStyle = 'rgb(128,128,128)'
  bhCtx.fillRect(0, 0, BS, BS)

  for (let i = 0; i < 950; i++) {
    const x = rand() * BS
    const y = rand() * BS
    const len = 32 + rand() * 140
    const bright = rand() > 0.48
    brCtx.strokeStyle = bright
      ? 'rgba(72,72,72,0.34)'
      : 'rgba(182,182,182,0.28)'
    brCtx.lineWidth = 1 + rand() * 1.1
    brCtx.beginPath()
    brCtx.moveTo(x, y)
    brCtx.lineTo(x + len, y)
    brCtx.stroke()

    bhCtx.strokeStyle = bright
      ? 'rgba(156,156,156,0.28)'
      : 'rgba(98,98,98,0.28)'
    bhCtx.lineWidth = 1
    bhCtx.beginPath()
    bhCtx.moveTo(x, y)
    bhCtx.lineTo(x + len, y)
    bhCtx.stroke()
  }
  // 细腻拉丝微划痕（已移除十字接缝线，确保旋转太极枢轴与浮雕字牌无伪十字线！）

  const aniso = Math.max(4, Math.min(8, maxAnisotropy))
  const configureTex = (
    canvas: HTMLCanvasElement,
    isColor: boolean,
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas)
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = aniso
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace
    }
    tex.needsUpdate = true
    return tex
  }

  return {
    colorMap: configureTex(cCan, true),
    metalnessMap: configureTex(mCan, false),
    roughnessMap: configureTex(rCan, false),
    normalMap: bakeNormalMapFromHeightCanvas(hCan, 2.25, aniso),
    bareMetalNormalMap: bakeNormalMapFromHeightCanvas(bhCan, 1.35, aniso),
    bareMetalRoughnessMap: configureTex(brCan, false),
  }
}

/** 预创建柔和径向光晕贴图（零性能开销替代 Bloom） */
function createRadialGlowTexture(
  innerRgba: string,
  midRgba: string,
  outerRgba: string,
): THREE.CanvasTexture {
  const S = 128
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0.0, innerRgba)
  g.addColorStop(0.35, midRgba)
  g.addColorStop(0.7, outerRgba)
  g.addColorStop(1.0, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** 预创建大刀热能弧形劈斩残影贴图 */
function createSlashTrailTexture(): THREE.CanvasTexture {
  const W = 256
  const H = 64
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(W, H)
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1)
    const radial =
      Math.pow(v, 1.6) * Math.sin(Math.min(1, v * 1.1) * Math.PI * 0.92)
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1)
      const along = Math.pow(u, 1.4) * (1 - Math.max(0, (u - 0.92) / 0.08))
      const alpha = Math.max(0, Math.min(1, radial * along * 1.6))
      const hot = Math.pow(v * u, 2.0)
      const p4 = (y * W + x) * 4
      img.data[p4] = 255
      img.data[p4 + 1] = Math.round(98 + hot * 148)
      img.data[p4 + 2] = Math.round(24 + hot * 155)
      img.data[p4 + 3] = Math.round(alpha * 255)
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** 预创建「力劈华山」砸地扩散尘浪冲击光环贴图 */
function createShockwaveDustTexture(): THREE.CanvasTexture {
  const S = 256
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')!
  const c = S / 2
  const g = ctx.createRadialGradient(c, c, S * 0.24, c, c, S * 0.5)
  g.addColorStop(0.0, 'rgba(255, 166, 62, 0)')
  g.addColorStop(0.32, 'rgba(138, 104, 44, 0.22)')
  g.addColorStop(0.62, 'rgba(255, 134, 32, 0.74)')
  g.addColorStop(0.78, 'rgba(255, 224, 152, 0.94)')
  g.addColorStop(0.9, 'rgba(148, 163, 184, 0.42)')
  g.addColorStop(1.0, 'rgba(148, 163, 184, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** 预创建柔和地面接触阴影贴图（Contact Shadow） */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const S = 256
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(S / 2, S / 2, 16, S / 2, S / 2, S / 2)
  g.addColorStop(0.0, 'rgba(16, 24, 28, 0.44)')
  g.addColorStop(0.45, 'rgba(20, 30, 38, 0.22)')
  g.addColorStop(0.78, 'rgba(30, 41, 59, 0.05)')
  g.addColorStop(1.0, 'rgba(30, 41, 59, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

export interface JaegerMaterialSet {
  armorMain: THREE.MeshStandardMaterial
  armorSecondary: THREE.MeshStandardMaterial
  oiledGunmetal: THREE.MeshStandardMaterial
  coldSteel: THREE.MeshStandardMaterial
  antiqueBronze: THREE.MeshStandardMaterial
  jujubeRed: THREE.MeshStandardMaterial
  copperCoil: THREE.MeshStandardMaterial
  darkCavity: THREE.MeshStandardMaterial
  plasmaCore: THREE.MeshStandardMaterial
  visorEmissive: THREE.MeshStandardMaterial
  bladeEmissive: THREE.MeshStandardMaterial
  dragonMaw: THREE.MeshStandardMaterial
  dragonMawGlow: THREE.MeshStandardMaterial
  dragonEye: THREE.MeshStandardMaterial
  guandaoBlade: THREE.MeshStandardMaterial
  guandaoEdge: THREE.MeshStandardMaterial
  beardSteel: THREE.MeshStandardMaterial
  paletteArray: THREE.Material[]
  hoverPaletteArray: THREE.Material[]
  selectPaletteArray: THREE.Material[]
  ghostPaletteArray: THREE.Material[]
  ghostHoverPaletteArray: THREE.Material[]
  ghostSelectPaletteArray: THREE.Material[]
  edgeLineMaterial: THREE.LineBasicMaterial
  coreOpticalGlassMat: THREE.MeshStandardMaterial
  coreHaloShellMat: THREE.MeshBasicMaterial
  bladeHaloMat: THREE.MeshBasicMaterial
  reactorGlowSpriteMat: THREE.SpriteMaterial
  slashTrailMat: THREE.MeshBasicMaterial
  shockwaveMat: THREE.MeshBasicMaterial
  allMaterials: THREE.Material[]
  dispose: () => void
}

function makeHighlightClone(
  base: THREE.Material,
  tintHex: string,
  intensity: number,
): THREE.Material {
  const cloned = base.clone()
  if (cloned instanceof THREE.MeshStandardMaterial) {
    cloned.emissive = new THREE.Color(tintHex)
    cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity, intensity)
  } else if (cloned instanceof THREE.MeshBasicMaterial) {
    cloned.color = cloned.color.clone().lerp(new THREE.Color(tintHex), 0.35)
  }
  return cloned
}

export function createJaegerMaterials(maxAnisotropy = 8): JaegerMaterialSet {
  const {
    colorMap,
    metalnessMap,
    roughnessMap,
    normalMap,
    bareMetalNormalMap,
    bareMetalRoughnessMap,
  } = createPacificRimArmorMaps(maxAnisotropy)

  const coreGlowTex = createRadialGlowTexture(
    'rgba(255, 248, 226, 0.96)',
    'rgba(233, 178, 60, 0.65)',
    'rgba(166, 199, 181, 0.16)',
  )
  const slashTrailTex = createSlashTrailTexture()
  const shockwaveTex = createShockwaveDustTexture()

  // === 1. 主装甲：战舰玄青绿厚漆 + 裸露高反光钢边（metalnessMap 精确区分哑光舰漆 0.34 与裸钢 0.96，彻底根治塑料感！）===
  const armorMain = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: colorMap,
    metalness: 1.0, // 由 metalnessMap 驱动：完整漆面 0.34，掉漆/划痕/铆钉 0.96！
    metalnessMap,
    roughness: 1.0, // 由 roughnessMap 驱动：哑光漆 0.61，机油 0.37，裸钢 0.18！
    roughnessMap,
    normalMap,
    normalScale: new THREE.Vector2(1.18, 1.18),
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    envMapIntensity: 1.65,
  })

  // === 2. 次级装甲：深枪铁 #202629（色图冷轧钢板 × 冷灰乘色，渲染为低饱和深枪铁副甲！）===
  const armorSecondary = new THREE.MeshStandardMaterial({
    color: '#ffa1d1', // × 墨玉绿贴图 ≈ 深枪铁 #202629（中性冷铁灰，乘色仅为通道配平）
    map: colorMap,
    metalness: 1.0,
    metalnessMap,
    roughness: 0.96,
    roughnessMap,
    normalMap,
    normalScale: new THREE.Vector2(1.12, 1.12),
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    envMapIntensity: 1.55,
  })

  // === 3. 裸露骨架、粗大液压缸、长髯骨节与大刀八棱柄：重油污枪灰钢（高反光拉丝重金属）===
  const oiledGunmetal = new THREE.MeshStandardMaterial({
    color: '#252b34',
    metalness: 0.92,
    roughness: 0.56, // × bareMetalRoughnessMap (0.52 均值) ≈ 0.29，拉丝处低至 0.16！
    roughnessMap: bareMetalRoughnessMap,
    normalMap: bareMetalNormalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    envMapIntensity: 1.85,
    side: THREE.DoubleSide,
  })

  // === 4. 青绿冷钢：弯月刀身主体（青绿色金属）、镀铬液压活塞杆与 16 叶钛钢涡轮扇叶 ===
  const coldSteel = new THREE.MeshStandardMaterial({
    color: '#a3bbb0',
    metalness: 0.96,
    roughness: 0.42, // × bareMetalRoughnessMap ≈ 0.21 锋利冷钢高光！
    roughnessMap: bareMetalRoughnessMap,
    normalMap: bareMetalNormalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    envMapIntensity: 2.0,
  })

  // === 5. 鎏金 #B18A42：冲天盔冠/凤翅/兽首吞肩/护心镜/龙首护手（沉稳锻造鎏金，严禁亮黄塑料金！）===
  const antiqueBronze = new THREE.MeshStandardMaterial({
    color: '#b18a42',
    metalness: 0.9,
    roughness: 0.54, // × bareMetalRoughnessMap ≈ 0.28 沉稳古铜锻造光泽！
    roughnessMap: bareMetalRoughnessMap,
    normalMap: bareMetalNormalMap,
    normalScale: new THREE.Vector2(0.68, 0.68),
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    envMapIntensity: 1.82,
    // 双面渲染：镜像翎羽 / 天线以 scale.x = -1 克隆时法线翻转不发黑
    side: THREE.DoubleSide,
    // 紧贴装甲表面的鎏金装饰条沿深度略微前推，配合几何法线间距根治 Z-fighting
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })

  // === 6. 机械披风主面料与朱红内衬：暗赤红 #801F27（厚重暗赤红重甲漆面质感）===
  const jujubeRed = new THREE.MeshStandardMaterial({
    color: '#801f27',
    metalness: 0.54,
    roughness: 0.64,
    roughnessMap: bareMetalRoughnessMap,
    normalMap: bareMetalNormalMap,
    normalScale: new THREE.Vector2(0.58, 0.58),
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    envMapIntensity: 1.48,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })

  // === 7. 胸口反应堆深腔电磁感应紫铜线圈 ===
  const copperCoil = new THREE.MeshStandardMaterial({
    color: '#8f3a26',
    metalness: 0.92,
    roughness: 0.34,
    normalMap: bareMetalNormalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    envMapIntensity: 1.65,
  })

  // === 8. 深暗反应堆内壁与散热排风腔 ===
  const darkCavity = new THREE.MeshStandardMaterial({
    color: '#0e1318',
    metalness: 0.65,
    roughness: 0.62,
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    envMapIntensity: 0.65,
  })

  // === 9~11. 自发光「青龙衔珠」暖金核心、狭长红色光学目镜与青玉色能源刀刃 ===
  // 胸口青龙衔珠反应堆最内层：高亮度暖金色能源光（辅助光源暖金）
  const plasmaCore = new THREE.MeshStandardMaterial({
    color: '#fff3d2',
    emissive: '#e9b23c',
    emissiveIntensity: 2.4,
    metalness: 0.05,
    roughness: 0.1,
    toneMapped: false,
  })

  // 头部狭长锐利炽金目镜：#ffaa22 琥珀金自发光，杜绝粉白发灰
  const visorEmissive = new THREE.MeshStandardMaterial({
    color: '#ffcc66',
    emissive: '#ffaa22',
    emissiveIntensity: 1.8,
    metalness: 0.08,
    roughness: 0.1,
    toneMapped: false,
  })

  // 青龙偃月刀：暖金琥珀能源刃口（对照设定图刀刃细节：凸侧贴边暖金发光，杜绝「荧光棒」过曝）
  const bladeEmissive = new THREE.MeshStandardMaterial({
    color: '#ffd98a',
    emissive: '#f5a623',
    emissiveIntensity: 1.05,
    metalness: 0.9,
    roughness: 0.22,
    toneMapped: true,
  })

  // === 12~14. 左肩青龙龙首专用：暗猩红口腔 / 熔岩红内层核心 / 猩红电子龙眼 ===
  const dragonMaw = new THREE.MeshStandardMaterial({
    color: '#7a0c0c',
    metalness: 0.4,
    roughness: 0.5,
    normalMap: bareMetalNormalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    envMapIntensity: 1.05,
  })

  const dragonMawGlow = new THREE.MeshStandardMaterial({
    color: '#3a0606',
    emissive: '#cc1111',
    emissiveIntensity: 0.7,
    metalness: 0.2,
    roughness: 0.5,
    toneMapped: true,
  })

  const dragonEye = new THREE.MeshStandardMaterial({
    color: '#ff2222',
    emissive: '#ff0000',
    emissiveIntensity: 1.5,
    metalness: 0.08,
    roughness: 0.16,
    toneMapped: false,
  })

  // === 15~16. 青龙偃月刀专用：深墨绿冷铁暗钢刀身 + 寒光冷银开刃区 ===
  const guandaoBlade = new THREE.MeshStandardMaterial({
    color: 0x182620,
    emissive: 0x0a1a12,
    emissiveIntensity: 0.28,
    metalness: 0.85,
    roughness: 0.35,
    normalMap: bareMetalNormalMap,
    normalScale: new THREE.Vector2(0.34, 0.34),
    transparent: false,
    depthWrite: true,
    vertexColors: false,
    envMapIntensity: 2.1,
  })

  const guandaoEdge = new THREE.MeshStandardMaterial({
    color: 0xd8e2eb,
    metalness: 0.96,
    roughness: 0.14,
    normalMap: bareMetalNormalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    transparent: false,
    depthWrite: true,
    envMapIntensity: 2.35,
  })

  // === 17. 关公柳叶长髯专用：深乌黑拉丝暗钢 #15181e，光滑连续流线高光 ===
  const beardSteel = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    metalness: 0.78,
    roughness: 0.3,
    normalMap: bareMetalNormalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    envMapIntensity: 1.75,
    side: THREE.DoubleSide,
  })

  // 胸口核能涡轮炉高反光弧形光学防护罩（通透低雾度，绝不糊化机械八卦与太极 S 曲线！）
  const coreOpticalGlassMat = new THREE.MeshStandardMaterial({
    color: '#dce9f5',
    metalness: 0.24,
    roughness: 0.05,
    envMapIntensity: 2.6,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  })

  const coreHaloShellMat = new THREE.MeshBasicMaterial({
    color: '#e9b23c',
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  const bladeHaloMat = new THREE.MeshBasicMaterial({
    color: '#cfe4ff',
    transparent: true,
    opacity: 0.1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })

  const reactorGlowSpriteMat = new THREE.SpriteMaterial({
    map: coreGlowTex,
    color: '#ffd67e',
    transparent: true,
    opacity: 0.54,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  const slashTrailMat = new THREE.MeshBasicMaterial({
    map: slashTrailTex,
    color: '#b7e3cc',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })

  const shockwaveMat = new THREE.MeshBasicMaterial({
    map: shockwaveTex,
    color: '#ffe2a8',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  })

  const paletteArray: THREE.Material[] = [
    armorMain,
    armorSecondary,
    oiledGunmetal,
    coldSteel,
    antiqueBronze,
    jujubeRed,
    copperCoil,
    darkCavity,
    plasmaCore,
    visorEmissive,
    bladeEmissive,
    dragonMaw,
    dragonMawGlow,
    dragonEye,
    guandaoBlade,
    guandaoEdge,
    beardSteel,
  ]

  const hoverPaletteArray = paletteArray.map((m) =>
    makeHighlightClone(m, '#52786a', 0.16),
  )
  const selectPaletteArray = paletteArray.map((m) =>
    makeHighlightClone(m, '#9a6b1e', 0.34),
  )

  const ghostBaseMat = new THREE.MeshBasicMaterial({
    color: '#e2e8f0',
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 1.5,
  })
  const ghostHoverMat = new THREE.MeshBasicMaterial({
    color: '#bbf7d0',
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 1.5,
  })
  const ghostSelectMat = new THREE.MeshBasicMaterial({
    color: '#fde68a',
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 1.5,
  })

  const ghostPaletteArray = paletteArray.map(() => ghostBaseMat)
  const ghostHoverPaletteArray = paletteArray.map(() => ghostHoverMat)
  const ghostSelectPaletteArray = paletteArray.map(() => ghostSelectMat)

  const edgeLineMaterial = new THREE.LineBasicMaterial({
    color: '#183c32',
  })

  const allMaterials: THREE.Material[] = [
    ...paletteArray,
    ...hoverPaletteArray,
    ...selectPaletteArray,
    ghostBaseMat,
    ghostHoverMat,
    ghostSelectMat,
    edgeLineMaterial,
    coreOpticalGlassMat,
    coreHaloShellMat,
    bladeHaloMat,
    reactorGlowSpriteMat,
    slashTrailMat,
    shockwaveMat,
  ]

  return {
    armorMain,
    armorSecondary,
    oiledGunmetal,
    coldSteel,
    antiqueBronze,
    jujubeRed,
    copperCoil,
    darkCavity,
    plasmaCore,
    visorEmissive,
    bladeEmissive,
    dragonMaw,
    dragonMawGlow,
    dragonEye,
    guandaoBlade,
    guandaoEdge,
    beardSteel,
    paletteArray,
    hoverPaletteArray,
    selectPaletteArray,
    ghostPaletteArray,
    ghostHoverPaletteArray,
    ghostSelectPaletteArray,
    edgeLineMaterial,
    coreOpticalGlassMat,
    coreHaloShellMat,
    bladeHaloMat,
    reactorGlowSpriteMat,
    slashTrailMat,
    shockwaveMat,
    allMaterials,
    dispose: () => {
      colorMap.dispose()
      metalnessMap.dispose()
      roughnessMap.dispose()
      normalMap.dispose()
      bareMetalNormalMap.dispose()
      bareMetalRoughnessMap.dispose()
      coreGlowTex.dispose()
      slashTrailTex.dispose()
      shockwaveTex.dispose()
      allMaterials.forEach((m) => m.dispose())
    },
  }
}

export function setCutawayMode(mats: JaegerMaterialSet, cutaway: boolean) {
  const outerIndices = [0, 1, 4, 5]
  for (const idx of outerIndices) {
    const base = mats.paletteArray[idx]
    const hov = mats.hoverPaletteArray[idx]
    const sel = mats.selectPaletteArray[idx]
    for (const m of [base, hov, sel]) {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.transparent = cutaway
        m.opacity = cutaway ? 0.24 : 1.0
        m.depthWrite = !cutaway
        m.needsUpdate = true
      }
    }
  }
}

export function updateGlowVisuals(
  mats: JaegerMaterialSet,
  coreIgnition: number,
  pulse: number,
  sensorGlow: number,
  bladeHeat: number,
  flashBoost: number,
  slashOpacity: number,
  shockwaveOpacity: number,
) {
  mats.plasmaCore.emissiveIntensity =
    (0.2 + 2.4 * coreIgnition + flashBoost * 1.0) * pulse
  mats.visorEmissive.emissiveIntensity =
    (0.2 + 1.7 * sensorGlow + flashBoost * 0.5) * (0.94 + 0.06 * pulse)
  mats.bladeEmissive.emissiveIntensity =
    0.16 + 0.7 * bladeHeat + flashBoost * 0.5
  mats.coreHaloShellMat.opacity =
    Math.min(0.5, 0.22 * coreIgnition + flashBoost * 0.2) * pulse
  mats.reactorGlowSpriteMat.opacity =
    Math.min(0.4, 0.26 * coreIgnition + flashBoost * 0.18) * pulse
  mats.bladeHaloMat.opacity = Math.min(0.18, 0.03 + 0.06 * bladeHeat)
  mats.slashTrailMat.opacity = Math.min(0.88, Math.max(0, slashOpacity * 0.85))
  mats.shockwaveMat.opacity = Math.min(
    0.9,
    Math.max(0, shockwaveOpacity * 0.88),
  )
}

const featureEdgeCache = new WeakMap<
  THREE.BufferGeometry,
  THREE.EdgesGeometry
>()

export function getFeatureEdges(
  geometry: THREE.BufferGeometry,
  thresholdAngle = 30,
): THREE.EdgesGeometry {
  let cached = featureEdgeCache.get(geometry)
  if (!cached) {
    cached = new THREE.EdgesGeometry(geometry, thresholdAngle)
    featureEdgeCache.set(geometry, cached)
  }
  return cached
}

export function hasFeatureEdges(geometry: THREE.BufferGeometry): boolean {
  return featureEdgeCache.has(geometry)
}
