import * as THREE from 'three'

interface SynthesizedPbrMaps {
  gunmetalAlbedo: THREE.CanvasTexture
  hazardAlbedo: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  normalMap: THREE.DataTexture
  dispose: () => void
}

/**
 * 一次性程序化合成四通道耦合工业装甲钢 PBR 贴图组（512×512）：
 * 1. 轧制装甲钢底色与装甲接缝油污 + 边缘裸金属磨损划痕（gunmetalAlbedo）
 * 2. 工业安全橙防锈漆斑驳掉漆露钢底贴图（hazardAlbedo —— 对齐参考图肩甲/头盔橙漆磨损！）
 * 3. 高反差物理粗糙度贴图（划痕裸钢 0.16 / 轧制钢面 0.36~0.48 / 缝隙油泥 0.72）
 * 4. 真实切线空间 RGB 法线贴图（精密装甲接缝凹槽、齐平铆钉、微划痕与锻造纹理）
 */
function createHeavySteelPbrMaps(): SynthesizedPbrMaps {
  const S = 512
  const heightField = new Float32Array(S * S)
  const wearField = new Float32Array(S * S)

  let seed = 9021
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  // 1. 精密轧制钢板微纹理（柔和细腻的轧制金属肌理，杜绝粗糙横条纹感）
  for (let y = 0; y < S; y++) {
    const millGrain =
      Math.sin(y * 0.42) * 0.024 +
      Math.cos(y * 1.35) * 0.016 +
      Math.sin(y * 4.1) * 0.01
    for (let x = 0; x < S; x++) {
      const blotch =
        Math.sin(x * 0.045 + y * 0.03) * Math.cos(x * 0.025 - y * 0.05) * 0.085
      heightField[y * S + x] = 0.5 + millGrain + blotch
    }
  }

  // 2. 工业装甲分块接缝凹槽（深槽 + 槽边微磨损亮棱）
  const carveSeamH = (yCenter: number, x0: number, x1: number) => {
    for (let dy = -3; dy <= 3; dy++) {
      const yy = (yCenter + dy + S) % S
      const depth = dy === 0 ? -0.42 : Math.abs(dy) === 1 ? -0.24 : 0.05
      const edgeWear = Math.abs(dy) >= 2 ? 0.55 : 0
      for (let x = x0; x < x1; x++) {
        const xx = (x + S) % S
        heightField[yy * S + xx] += depth
        wearField[yy * S + xx] = Math.max(wearField[yy * S + xx], edgeWear)
      }
    }
  }

  const carveSeamV = (xCenter: number, y0: number, y1: number) => {
    for (let dx = -3; dx <= 3; dx++) {
      const xx = (xCenter + dx + S) % S
      const depth = dx === 0 ? -0.42 : Math.abs(dx) === 1 ? -0.24 : 0.05
      const edgeWear = Math.abs(dx) >= 2 ? 0.55 : 0
      for (let y = y0; y < y1; y++) {
        const yy = (y + S) % S
        heightField[yy * S + xx] += depth
        wearField[yy * S + xx] = Math.max(wearField[yy * S + xx], edgeWear)
      }
    }
  }

  carveSeamH(16, 0, S)
  carveSeamH(256, 0, S)
  carveSeamV(16, 0, S)
  carveSeamV(256, 0, 256)
  carveSeamH(136, 16, 256)

  // 3. 齐平沉头内六角螺栓/铆钉阵列
  const stampRivet = (cx: number, cy: number, r = 5) => {
    for (let dy = -r - 1; dy <= r + 1; dy++) {
      for (let dx = -r - 1; dx <= r + 1; dx++) {
        const d = Math.hypot(dx, dy)
        if (d > r + 1) continue
        const xx = (cx + dx + S) % S
        const yy = (cy + dy + S) % S
        const idx = yy * S + xx
        if (d > r - 1.2) {
          heightField[idx] -= 0.28 // 沉头环缝
        } else {
          heightField[idx] += 0.12 // 螺栓顶面
          wearField[idx] = Math.max(wearField[idx], 0.45)
        }
      }
    }
  }

  for (let x = 40; x < S; x += 56) {
    stampRivet(x, 30, 4)
    stampRivet(x, 242, 4)
    stampRivet(x, 272, 4)
  }

  // 4. 实战金属裸钢划痕与斑驳掉漆磨损区（消除均匀塑料感的核心细节）
  for (let i = 0; i < 340; i++) {
    let sx = rand() * S
    let sy = rand() * S
    const angle = (rand() - 0.5) * 1.2
    const len = 8 + rand() * 38
    const vx = Math.cos(angle)
    const vy = Math.sin(angle)
    const strength = 0.35 + rand() * 0.65
    for (let step = 0; step < len; step++) {
      const xx = ((Math.round(sx) % S) + S) % S
      const yy = ((Math.round(sy) % S) + S) % S
      const idx = yy * S + xx
      heightField[idx] -= 0.09 * strength
      wearField[idx] = Math.min(1, wearField[idx] + 0.75 * strength)
      sx += vx
      sy += vy
    }
  }

  // 大块边角掉漆磨损簇（供工业橙警戒漆边缘自然剥落露出深枪灰底钢）
  for (let i = 0; i < 65; i++) {
    const cx = Math.floor(rand() * S)
    const cy = Math.floor(rand() * S)
    const rx = 8 + Math.floor(rand() * 26)
    const ry = 4 + Math.floor(rand() * 14)
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const normD = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)
        if (normD > 1) continue
        const xx = (cx + dx + S) % S
        const yy = (cy + dy + S) % S
        wearField[yy * S + xx] = Math.max(
          wearField[yy * S + xx],
          (1 - normD) * 0.92,
        )
      }
    }
  }

  // 5. 生成三张 CanvasTexture（Gunmetal Albedo / Hazard Chipped Orange Albedo / Roughness）
  const gunCanvas = document.createElement('canvas')
  gunCanvas.width = S
  gunCanvas.height = S
  const gunCtx = gunCanvas.getContext('2d')!
  const gunImg = gunCtx.createImageData(S, S)

  const hazCanvas = document.createElement('canvas')
  hazCanvas.width = S
  hazCanvas.height = S
  const hazCtx = hazCanvas.getContext('2d')!
  const hazImg = hazCtx.createImageData(S, S)

  const rghCanvas = document.createElement('canvas')
  rghCanvas.width = S
  rghCanvas.height = S
  const rghCtx = rghCanvas.getContext('2d')!
  const rghImg = rghCtx.createImageData(S, S)

  // 6. 同时由高度场中心差分生成切线空间 RGB 法线贴图（细腻锐利不噪杂）
  const normalData = new Uint8Array(S * S * 4)
  const normalStrength = 1.55

  for (let y = 0; y < S; y++) {
    const yUp = ((y - 1 + S) % S) * S
    const yDn = ((y + 1) % S) * S
    const yRow = y * S

    for (let x = 0; x < S; x++) {
      const idx = yRow + x
      const p4 = idx * 4
      const h = heightField[idx]
      const w = wearField[idx]

      // (A) 枪灰装甲钢 Albedo：精密厚重冷炭钢 + 装甲刻线暗槽 + 细腻边缘露钢磨损
      const seamDarken = h < 0.3 ? 0.52 : 1.0
      const baseV = (138 + (h - 0.5) * 44) * seamDarken
      const scratchBoost = w * 46
      const gr = Math.max(30, Math.min(238, Math.round(baseV * 0.94 + scratchBoost)))
      const gg = Math.max(32, Math.min(242, Math.round(baseV * 0.98 + scratchBoost)))
      const gb = Math.max(36, Math.min(248, Math.round(baseV * 1.05 + scratchBoost)))
      gunImg.data[p4] = gr
      gunImg.data[p4 + 1] = gg
      gunImg.data[p4 + 2] = gb
      gunImg.data[p4 + 3] = 255

      // (B) 工业安全橙斑驳掉漆 Albedo：磨损度 > 0.52 处油漆剥落露出深枪灰底钢！
      if (w > 0.56 || h < 0.28) {
        hazImg.data[p4] = Math.round(gr * 0.58)
        hazImg.data[p4 + 1] = Math.round(gg * 0.58)
        hazImg.data[p4 + 2] = Math.round(gb * 0.62)
      } else if (w > 0.42) {
        // 掉漆边缘浅底漆过渡边
        hazImg.data[p4] = 232
        hazImg.data[p4 + 1] = 152
        hazImg.data[p4 + 2] = 88
      } else {
        const paintVar = (h - 0.5) * 45
        hazImg.data[p4] = Math.max(140, Math.min(245, Math.round(212 + paintVar)))
        hazImg.data[p4 + 1] = Math.max(55, Math.min(145, Math.round(98 + paintVar * 0.6)))
        hazImg.data[p4 + 2] = Math.max(15, Math.min(65, Math.round(28 + paintVar * 0.3)))
      }
      hazImg.data[p4 + 3] = 255

      // (C) 物理粗糙度：裸钢划痕低粗糙高反射(42/255≈0.16)，缝隙高粗糙哑光(195/255≈0.76)
      let roughByte = 112 + (0.5 - h) * 95 - w * 68
      if (h < 0.3) roughByte = 198
      const rb = Math.max(36, Math.min(225, Math.round(roughByte)))
      rghImg.data[p4] = rb
      rghImg.data[p4 + 1] = rb
      rghImg.data[p4 + 2] = rb
      rghImg.data[p4 + 3] = 255

      // (D) 切线空间法线计算
      const xL = (x - 1 + S) % S
      const xR = (x + 1) % S
      const dX = (heightField[yRow + xR] - heightField[yRow + xL]) * normalStrength
      const dY = (heightField[yDn + x] - heightField[yUp + x]) * normalStrength
      const invLen = 1 / Math.hypot(dX, dY, 1)
      normalData[p4] = Math.round((-dX * invLen * 0.5 + 0.5) * 255)
      normalData[p4 + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255)
      normalData[p4 + 2] = Math.round((invLen * 0.5 + 0.5) * 255)
      normalData[p4 + 3] = 255
    }
  }

  gunCtx.putImageData(gunImg, 0, 0)
  hazCtx.putImageData(hazImg, 0, 0)
  rghCtx.putImageData(rghImg, 0, 0)

  const configTex = <T extends THREE.Texture>(tex: T, isSRGB: boolean): T => {
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(1.5, 1.5)
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace
    tex.anisotropy = 4
    tex.needsUpdate = true
    return tex
  }

  const gunmetalAlbedo = configTex(new THREE.CanvasTexture(gunCanvas), true)
  const hazardAlbedo = configTex(new THREE.CanvasTexture(hazCanvas), true)
  const roughnessMap = configTex(new THREE.CanvasTexture(rghCanvas), false)
  const normalMap = configTex(
    new THREE.DataTexture(normalData, S, S, THREE.RGBAFormat),
    false,
  )
  normalMap.generateMipmaps = true
  normalMap.minFilter = THREE.LinearMipmapLinearFilter
  normalMap.magFilter = THREE.LinearFilter

  return {
    gunmetalAlbedo,
    hazardAlbedo,
    roughnessMap,
    normalMap,
    dispose: () => {
      gunmetalAlbedo.dispose()
      hazardAlbedo.dispose()
      roughnessMap.dispose()
      normalMap.dispose()
    },
  }
}

export interface JaegerMaterialSet {
  gunmetalDark: THREE.MeshStandardMaterial
  gunmetalMid: THREE.MeshStandardMaterial
  gunmetalHeavy: THREE.MeshStandardMaterial
  machinedSilver: THREE.MeshStandardMaterial
  innerFrame: THREE.MeshStandardMaterial
  chromePiston: THREE.MeshStandardMaterial
  copperHydraulic: THREE.MeshStandardMaterial
  hazardOrange: THREE.MeshStandardMaterial
  darkVent: THREE.MeshStandardMaterial
  reactorRing: THREE.MeshStandardMaterial
  reactorCenter: THREE.MeshBasicMaterial
  visorGlow: THREE.MeshBasicMaterial
  thrusterGlow: THREE.MeshBasicMaterial
  bladeEdge: THREE.MeshStandardMaterial
  plasmaGlow: THREE.MeshBasicMaterial
  /** 与 MAT_SLOT (0..14) 严格对齐的共享材质数组，供合并后的多材质组 Mesh O(1) 绑定 */
  paletteArray: THREE.Material[]
  hoverPaletteArray: THREE.Material[]
  selectPaletteArray: THREE.Material[]
  /** 拓扑线框模式：全部槽位指向同一张无光照幽灵底色材质（零着色开销） */
  ghostPaletteArray: THREE.Material[]
  ghostHoverPaletteArray: THREE.Material[]
  ghostSelectPaletteArray: THREE.Material[]
  /** 拓扑特征棱线共享材质 */
  edgeLineMaterial: THREE.LineBasicMaterial
  /** 离子炮能量特效（蓄能球 / 光束 / 推进尾焰）共享材质 */
  plasmaFxCore: THREE.MeshBasicMaterial
  plasmaFxHalo: THREE.MeshBasicMaterial
  thrusterPlume: THREE.MeshBasicMaterial
  thrusterPlumeCore: THREE.MeshBasicMaterial
  armorMats: THREE.MeshStandardMaterial[]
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

export function createJaegerMaterials(): JaegerMaterialSet {
  const maps = createHeavySteelPbrMaps()
  const normScale = new THREE.Vector2(0.55, 0.55)
  const subtleNorm = new THREE.Vector2(0.32, 0.32)

  // 0: 主深枪灰轧制重装甲钢（层次清晰、绝不死黑的冷峻重金属色泽）
  const gunmetalDark = new THREE.MeshStandardMaterial({
    color: '#6e7b8c',
    map: maps.gunmetalAlbedo,
    metalness: 0.84,
    roughness: 0.34,
    roughnessMap: maps.roughnessMap,
    normalMap: maps.normalMap,
    normalScale: normScale,
    vertexColors: true,
    envMapIntensity: 1.55,
  })

  // 1: 中阶钛枪灰钢（用于上层斜面胸甲、膝盾、前臂主盾与头盔眉檐，拉开丰富明暗对比）
  const gunmetalMid = new THREE.MeshStandardMaterial({
    color: '#8e9bad',
    map: maps.gunmetalAlbedo,
    metalness: 0.86,
    roughness: 0.28,
    roughnessMap: maps.roughnessMap,
    normalMap: maps.normalMap,
    normalScale: normScale,
    vertexColors: true,
    envMapIntensity: 1.65,
  })

  // 2: 深炭锻钢（用于重型战靴底座、推进器下段、装甲内衬层）
  const gunmetalHeavy = new THREE.MeshStandardMaterial({
    color: '#505a68',
    map: maps.gunmetalAlbedo,
    metalness: 0.82,
    roughness: 0.38,
    roughnessMap: maps.roughnessMap,
    normalMap: maps.normalMap,
    normalScale: normScale,
    vertexColors: true,
    envMapIntensity: 1.45,
  })

  // 3: CNC 机加工亮银合金（核心护环、转轴轴承圈、前臂滑轨、散热鳍片）
  const machinedSilver = new THREE.MeshStandardMaterial({
    color: '#c8d2df',
    map: maps.gunmetalAlbedo,
    metalness: 0.92,
    roughness: 0.21,
    roughnessMap: maps.roughnessMap,
    normalMap: maps.normalMap,
    normalScale: subtleNorm,
    vertexColors: true,
    envMapIntensity: 1.85,
  })

  // 4: 内部高强度深灰碳钢骨架
  const innerFrame = new THREE.MeshStandardMaterial({
    color: '#39414d',
    map: maps.gunmetalAlbedo,
    metalness: 0.78,
    roughness: 0.44,
    roughnessMap: maps.roughnessMap,
    normalMap: maps.normalMap,
    normalScale: subtleNorm,
    vertexColors: true,
    envMapIntensity: 1.35,
  })

  // 5: 镜面精磨镀铬液压活塞芯杆
  const chromePiston = new THREE.MeshStandardMaterial({
    color: '#e5ecf4',
    metalness: 0.99,
    roughness: 0.11,
    vertexColors: true,
    envMapIntensity: 2.2,
  })

  // 6: 工业阳极古铜橙液压外缸筒（参考图肩部/上臂特写标志性金属橙铜液压套筒）
  const copperHydraulic = new THREE.MeshStandardMaterial({
    color: '#d87a32',
    map: maps.gunmetalAlbedo,
    metalness: 0.93,
    roughness: 0.27,
    roughnessMap: maps.roughnessMap,
    vertexColors: true,
    envMapIntensity: 1.9,
  })

  // 7: 做旧斑驳掉漆工业安全橙警戒钢板（绝非干净塑料橙！）
  const hazardOrange = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: maps.hazardAlbedo,
    metalness: 0.66,
    roughness: 0.44,
    roughnessMap: maps.roughnessMap,
    normalMap: maps.normalMap,
    normalScale: normScale,
    vertexColors: true,
    envMapIntensity: 1.45,
  })

  // 8: 深黑液压波纹软管与进气百叶暗腔
  const darkVent = new THREE.MeshStandardMaterial({
    color: '#0e1217',
    metalness: 0.55,
    roughness: 0.68,
    vertexColors: true,
    envMapIntensity: 0.85,
  })

  // 9..13: 工业受控自发光（仅限核芯、狭长面罩、双推进器涡轮内腔、热能刃口）
  const reactorRing = new THREE.MeshStandardMaterial({
    color: '#2a1306',
    emissive: '#ff6e12',
    emissiveIntensity: 0,
    metalness: 0.55,
    roughness: 0.22,
  })

  const reactorCenter = new THREE.MeshBasicMaterial({
    color: '#2a1306',
  })

  const visorGlow = new THREE.MeshBasicMaterial({
    color: '#2a1306',
  })

  const thrusterGlow = new THREE.MeshBasicMaterial({
    color: '#2a1306',
  })

  const bladeEdge = new THREE.MeshStandardMaterial({
    color: '#9aa5b4',
    emissive: '#ff6a10',
    emissiveIntensity: 0,
    metalness: 0.95,
    roughness: 0.18,
    vertexColors: true,
    envMapIntensity: 2.0,
  })

  // 14: 离子炮等离子线圈（冷青色受控自发光）
  const plasmaGlow = new THREE.MeshBasicMaterial({
    color: '#0b1c24',
  })

  // 严格对应 MAT_SLOT 0..14 顺序
  const paletteArray: THREE.Material[] = [
    gunmetalDark,
    gunmetalMid,
    gunmetalHeavy,
    machinedSilver,
    innerFrame,
    chromePiston,
    copperHydraulic,
    hazardOrange,
    darkVent,
    reactorRing,
    reactorCenter,
    visorGlow,
    thrusterGlow,
    bladeEdge,
    plasmaGlow,
  ]

  const hoverPaletteArray = paletteArray.map((m) =>
    makeHighlightClone(m, '#ff9234', 0.28),
  )
  const selectPaletteArray = paletteArray.map((m) =>
    makeHighlightClone(m, '#ff6812', 0.56),
  )

  const armorMats = [
    gunmetalDark,
    gunmetalMid,
    gunmetalHeavy,
    machinedSilver,
    hazardOrange,
  ]

  const ghostMat = new THREE.MeshBasicMaterial({
    color: '#e4e9f0',
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
  const ghostHoverMat = new THREE.MeshBasicMaterial({
    color: '#ffd9b8',
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
  const ghostSelectMat = new THREE.MeshBasicMaterial({
    color: '#ffbf8a',
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
  const ghostPaletteArray = paletteArray.map(() => ghostMat)
  const ghostHoverPaletteArray = paletteArray.map(() => ghostHoverMat)
  const ghostSelectPaletteArray = paletteArray.map(() => ghostSelectMat)

  const edgeLineMaterial = new THREE.LineBasicMaterial({
    color: '#334155',
    transparent: true,
    opacity: 0.82,
  })

  const plasmaFxCore = new THREE.MeshBasicMaterial({
    color: '#effdff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
  })
  const plasmaFxHalo = new THREE.MeshBasicMaterial({
    color: '#22c3ee',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  })
  const thrusterPlume = new THREE.MeshBasicMaterial({
    color: '#ff7b1c',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  })
  const thrusterPlumeCore = new THREE.MeshBasicMaterial({
    color: '#fff6d8',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  })

  const allMaterials = [
    ...paletteArray,
    ...hoverPaletteArray,
    ...selectPaletteArray,
    ghostMat,
    ghostHoverMat,
    ghostSelectMat,
    edgeLineMaterial,
    plasmaFxCore,
    plasmaFxHalo,
    thrusterPlume,
    thrusterPlumeCore,
  ]

  return {
    gunmetalDark,
    gunmetalMid,
    gunmetalHeavy,
    machinedSilver,
    innerFrame,
    chromePiston,
    copperHydraulic,
    hazardOrange,
    darkVent,
    reactorRing,
    reactorCenter,
    visorGlow,
    thrusterGlow,
    bladeEdge,
    plasmaGlow,
    paletteArray,
    hoverPaletteArray,
    selectPaletteArray,
    ghostPaletteArray,
    ghostHoverPaletteArray,
    ghostSelectPaletteArray,
    edgeLineMaterial,
    plasmaFxCore,
    plasmaFxHalo,
    thrusterPlume,
    thrusterPlumeCore,
    armorMats,
    allMaterials,
    dispose: () => {
      maps.dispose()
      allMaterials.forEach((m) => m.dispose())
    },
  }
}

export function setCutawayMode(set: JaegerMaterialSet, enabled: boolean) {
  const armorIndices = [0, 1, 2, 3, 7]
  for (const idx of armorIndices) {
    for (const arr of [
      set.paletteArray,
      set.hoverPaletteArray,
      set.selectPaletteArray,
    ]) {
      const m = arr[idx]
      if (m instanceof THREE.MeshStandardMaterial) {
        m.transparent = enabled
        m.opacity = enabled ? 0.18 : 1.0
        m.depthWrite = !enabled
        m.needsUpdate = true
      }
    }
  }
}

/**
 * 拓扑特征棱线缓存：每个合并几何体只在首次需要时（或开机后空闲时段）提取一次 28° 特征棱，
 * 取代 material.wireframe 的全三角形 GL_LINES 绘制（后者会让线段数暴涨 3 倍并逐帧重算索引而卡死）。
 */
const edgeCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()

export function getFeatureEdges(
  geometry: THREE.BufferGeometry,
): THREE.BufferGeometry {
  let edges = edgeCache.get(geometry)
  if (!edges) {
    edges = new THREE.EdgesGeometry(geometry, 28)
    edgeCache.set(geometry, edges)
  }
  return edges
}

export function hasFeatureEdges(geometry: THREE.BufferGeometry): boolean {
  return edgeCache.has(geometry)
}

const OFF_ORANGE = new THREE.Color('#241106')
const ON_ORANGE = new THREE.Color('#ff7214')
const HOT_CORE = new THREE.Color('#ffebc2')
const VISOR_ORANGE = new THREE.Color('#ff821e')
const THRUSTER_ORANGE = new THREE.Color('#ff6c10')
const PLASMA_OFF = new THREE.Color('#0b1c24')
const PLASMA_IDLE = new THREE.Color('#1a7f9c')
const PLASMA_HOT = new THREE.Color('#c9f6ff')

export function updateGlowVisuals(
  set: JaegerMaterialSet,
  coreIgnite: number,
  pulse: number,
  sensorGlow: number,
  bladeHeat: number,
  plasmaArmed = 0,
  plasmaCharge = 0,
  plasmaFire = 0,
  thrustBoost = 0,
  plumeFlicker = 1,
) {
  set.reactorRing.emissiveIntensity = coreIgnite * 3.5 * pulse
  set.reactorRing.color.copy(OFF_ORANGE).lerp(ON_ORANGE, coreIgnite)
  set.reactorCenter.color.copy(OFF_ORANGE).lerp(HOT_CORE, coreIgnite)
  set.visorGlow.color.copy(OFF_ORANGE).lerp(VISOR_ORANGE, sensorGlow)
  set.thrusterGlow.color
    .copy(OFF_ORANGE)
    .lerp(THRUSTER_ORANGE, sensorGlow)
    .lerp(HOT_CORE, thrustBoost * 0.7)
  set.plasmaGlow.color
    .copy(PLASMA_OFF)
    .lerp(PLASMA_IDLE, plasmaArmed)
    .lerp(PLASMA_HOT, plasmaCharge)
  set.bladeEdge.emissiveIntensity = bladeHeat * 2.2 * pulse

  // 离子炮能量球/光束与推进过载尾焰透明度同步更新
  const fxReady = plasmaArmed > 0.7
  set.plasmaFxCore.opacity = fxReady
    ? Math.min(0.95, 0.25 + plasmaCharge * 0.55 + plasmaFire * 0.3)
    : 0
  set.plasmaFxHalo.opacity = fxReady
    ? Math.min(0.65, 0.12 + plasmaCharge * 0.3 + plasmaFire * 0.35)
    : 0
  set.thrusterPlume.opacity =
    thrustBoost > 0.05 ? Math.min(0.84, thrustBoost * plumeFlicker) : 0
  set.thrusterPlumeCore.opacity =
    thrustBoost > 0.05 ? Math.min(0.95, thrustBoost * (plumeFlicker + 0.12)) : 0

  // 同步克隆调色板中的自发光槽位 (9..13)
  const syncStdSlot = (slot: number, minHover: number, minSelect: number) => {
    const base = set.paletteArray[slot] as THREE.MeshStandardMaterial
    const h = set.hoverPaletteArray[slot] as THREE.MeshStandardMaterial
    const s = set.selectPaletteArray[slot] as THREE.MeshStandardMaterial
    h.color.copy(base.color)
    s.color.copy(base.color)
    h.emissiveIntensity = Math.max(base.emissiveIntensity, minHover)
    s.emissiveIntensity = Math.max(base.emissiveIntensity, minSelect)
  }

  syncStdSlot(9, 0.35, 0.65)
  syncStdSlot(13, 0.3, 0.6)

  for (const slot of [10, 11, 12, 14]) {
    const base = set.paletteArray[slot] as THREE.MeshBasicMaterial
    ;(set.hoverPaletteArray[slot] as THREE.MeshBasicMaterial).color.copy(
      base.color,
    )
    ;(set.selectPaletteArray[slot] as THREE.MeshBasicMaterial).color.copy(
      base.color,
    )
  }
}
