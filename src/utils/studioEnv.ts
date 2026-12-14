import * as THREE from 'three'

/**
 * 《环太平洋》重工摄影棚高对比工业桁架软箱环境贴图（Studio Gantry Softbox PMREM）：
 * 深邃暗钢吸光背景（#0d1218）+ 强力顶部桁架柔光灯带 + 冷暖双侧塑形反光板 + 锐利黑旗，
 * 让战损玄青绿重钢（哑光漆面低金属度 vs 边缘掉漆高金属度裸钢）、锻造古青铜与重油污枪灰骨架
 * 呈现出电影级《流浪者 / 暴风赤红》的真实重金属明暗反差，彻底告别均匀发灰的塑料感！
 */
export function createIndustrialStudioEnvMap(
  renderer: THREE.WebGLRenderer,
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()

  const envScene = new THREE.Scene()
  // 深暗摄影棚基调，确保倒角棱线和裸露钢面映出锐利黑白金属过渡！
  envScene.background = new THREE.Color('#0e141b')

  const disposables: { dispose: () => void }[] = []

  const addPanel = (
    w: number,
    h: number,
    colorHex: string,
    intensity: number,
    pos: [number, number, number],
  ) => {
    const geo = new THREE.PlaneGeometry(w, h)
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(...pos)
    mesh.lookAt(0, 0, 0)
    envScene.add(mesh)
    disposables.push(geo, mat)
  }

  // 顶部双列工业龙门桁架灯带（中间留出暗缝，形成真实机库天窗条状高光！）
  addPanel(14, 4.2, '#ffffff', 5.6, [0, 11.4, 3.6])
  addPanel(14, 3.6, '#eaf2fc', 4.8, [0, 11.4, -3.8])
  // 前上方 45° 主塑形条形灯（切出胸甲护心镜、凤翅战盔与双层肩甲的锐利斜切高光）
  addPanel(11, 2.4, '#fff8ec', 4.6, [-3.0, 8.6, 9.8])
  // 左侧暖工业反光墙 + 右侧冷钢轮廓灯带
  addPanel(4.2, 12.5, '#ffecd4', 4.1, [-11.5, 3.4, 4.8])
  addPanel(4.0, 12.5, '#cfe4ff', 4.5, [11.6, 4.0, -2.6])
  // 后上方强烈冷白轮廓背光（在披风与冷钢巨刃边缘拉出锋利银边）
  addPanel(15, 3.8, '#dcecff', 4.2, [0, 7.8, -11.4])
  // 影棚地面柔和冷灰反弹光（防止装甲下沿死黑）
  addPanel(24, 24, '#9aa8b8', 0.85, [0, -9.2, 0])

  // 强对比工业黑旗（切断多余漫反射，塑造《环太平洋》金属倒角的冷冽钢感）
  addPanel(10.5, 6.2, '#040608', 1.0, [-7.2, -1.0, -7.2])
  addPanel(10.5, 6.2, '#040608', 1.0, [7.2, -0.8, 7.2])
  addPanel(13.0, 4.8, '#05080c', 1.0, [0, 1.2, 11.2])
  addPanel(13.0, 4.6, '#05080c', 1.0, [0, -0.6, -11.0])

  const renderTarget = pmrem.fromScene(envScene, 0.025)

  for (const d of disposables) {
    d.dispose()
  }
  pmrem.dispose()

  return renderTarget.texture
}

/**
 * 干净高级亮灰白工业影棚渐变背景（#eef2f6 -> #e5ebf1 -> #d8e0e9），
 * 与 THREE.FogExp2(0xe6ecf2, 0.011) 无缝融合，Early-Z 零全屏过绘。
 */
export function createBrightStudioBackgroundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, 0, 256)
  grad.addColorStop(0.0, '#eef2f6')
  grad.addColorStop(0.48, '#e6ecf2')
  grad.addColorStop(0.82, '#dde4ec')
  grad.addColorStop(1.0, '#d3dce6')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 4, 256)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}
