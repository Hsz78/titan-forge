import * as THREE from 'three'

/**
 * 同步烘焙真实重工摄影棚天幕 PMREM 环境反射贴图（直接挂载至 THREE.Scene.environment）。
 *
 * 亮灰天幕漫反射基底 (#5f6b7a) + 多向高动态柔光灯箱 + 局部深色反差吸光带 (#161c24)，
 * 保证深枪灰金属在 #edf1f6 纯白精检棚背景下既具备强烈冷峻金属高光，又绝不死黑发闷。
 */
export function createIndustrialStudioEnvMap(
  renderer: THREE.WebGLRenderer,
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()

  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color('#5a6575')

  const addPanel = (
    colorHex: string,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    size: [number, number],
  ) => {
    const col = new THREE.Color(colorHex).multiplyScalar(intensity)
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    const geo = new THREE.PlaneGeometry(size[0], size[1])
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(pos[0], pos[1], pos[2])
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2])
    envScene.add(mesh)
    return { geo, mat }
  }

  const disposables = [
    // 顶部大面积工业精检天光柔光箱
    addPanel('#ffffff', 4.8, [0, 13, 2], [0, 0, 0], [20, 12]),
    // 左前 45° 主塑形高光柔光箱（打出装甲倒角银白金属亮棱）
    addPanel('#ffffff', 4.5, [-9, 6, 10], [0, 0.5, 0], [9, 16]),
    // 右前 45° 辅光柔光箱（照亮正面右侧胸甲、腿甲与拳套金属层次）
    addPanel('#e6eef8', 3.1, [9, 4, 10], [0, 0, 0], [9, 14]),
    // 正面大面积柔和漫射屏（防止正对镜头的垂直金属面变黑！）
    addPanel('#dce5f0', 2.3, [0, 1, 14], [0, 0, 0], [18, 12]),
    // 右后与左后冷钢轮廓高光条
    addPanel('#d4e6ff', 4.2, [12, 6, -6], [0, 0.5, 0], [6, 16]),
    addPanel('#e2ecfa', 3.6, [-11, 6, -7], [0, 0.5, 0], [7, 16]),
    // 底部整备台漫反射补光（确保 360° 底部仰视清晰明亮）
    addPanel('#cbd5e1', 2.6, [0, -11, 2], [0, 0, 0], [22, 22]),
    // 侧方局部深炭钢吸光带（提供真实金属明暗反差线条，消除灰蒙塑料感）
    addPanel('#141920', 1.0, [-13, 0, 0], [0, 0, 0], [5, 16]),
    addPanel('#141920', 1.0, [13, 0, 1], [0, 0, 0], [5, 16]),
  ]

  const renderTarget = pmrem.fromScene(envScene, 0.03)

  for (const item of disposables) {
    item.geo.dispose()
    item.mat.dispose()
  }
  pmrem.dispose()

  return renderTarget.texture
}
