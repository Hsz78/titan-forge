export type CameraPresetId =
  | 'front45'
  | 'front'
  | 'rear'
  | 'left'
  | 'right'
  | 'rear45'
  | 'under'
  | 'head'
  | 'core'
  | 'shoulder'
  | 'weapon'
  | 'thruster'
  | 'kneeFoot'

export type CameraPresetGroup = 'overview' | 'closeup'

export interface CameraPreset {
  id: CameraPresetId
  group: CameraPresetGroup
  cnLabel: string
  code: string
  position: [number, number, number]
  target: [number, number, number]
}

// 采用 35° 中长焦电影镜头压缩透视畸变，赋予 24 米级重型机甲真实巨物压迫感
export const CAMERA_PRESETS: CameraPreset[] = [
  // === 整机全景基准机位（含 360° 底部仰视） ===
  {
    id: 'front45',
    group: 'overview',
    cnLabel: '左前45°',
    code: 'CAM-01',
    position: [-5.8, 0.42, 7.2],
    target: [0, -0.08, 0],
  },
  {
    id: 'front',
    group: 'overview',
    cnLabel: '正面',
    code: 'CAM-02',
    position: [0, -0.04, 9.6],
    target: [0, -0.08, 0],
  },
  {
    id: 'rear',
    group: 'overview',
    cnLabel: '背面',
    code: 'CAM-03',
    position: [0, 0.06, -9.6],
    target: [0, -0.04, 0],
  },
  {
    id: 'left',
    group: 'overview',
    cnLabel: '左侧',
    code: 'CAM-04',
    position: [-9.2, 0.04, 0.04],
    target: [0, -0.08, 0],
  },
  {
    id: 'right',
    group: 'overview',
    cnLabel: '右侧',
    code: 'CAM-05',
    position: [9.2, 0.04, 0.04],
    target: [0, -0.08, 0],
  },
  {
    id: 'rear45',
    group: 'overview',
    cnLabel: '右后45°',
    code: 'CAM-06',
    position: [5.8, 0.68, -7.2],
    target: [0, -0.04, 0],
  },
  {
    id: 'under',
    group: 'overview',
    cnLabel: '仰视',
    code: 'CAM-07',
    position: [2.9, -5.3, 5.4],
    target: [0, -0.55, 0],
  },

  // === 六大机械结构工程特写 ===
  {
    id: 'head',
    group: 'closeup',
    cnLabel: '头雕',
    code: 'DTL-01',
    position: [0.82, 1.94, 2.02],
    target: [0, 1.79, 0.06],
  },
  {
    id: 'core',
    group: 'closeup',
    cnLabel: '炉芯',
    code: 'DTL-02',
    position: [0.72, 1.06, 2.55],
    target: [0, 1.02, 0.36],
  },
  {
    id: 'shoulder',
    group: 'closeup',
    cnLabel: '肩液压',
    code: 'DTL-03',
    position: [-2.6, 1.48, 1.95],
    target: [-1.18, 1.36, 0.04],
  },
  {
    id: 'weapon',
    group: 'closeup',
    cnLabel: '重拳炮',
    code: 'DTL-04',
    position: [-2.55, 0.02, 2.25],
    target: [-1.25, -0.22, 0.16],
  },
  {
    id: 'thruster',
    group: 'closeup',
    cnLabel: '推进器',
    code: 'DTL-05',
    position: [1.35, 0.96, -3.25],
    target: [0, 1.06, -0.62],
  },
  {
    id: 'kneeFoot',
    group: 'closeup',
    cnLabel: '膝战靴',
    code: 'DTL-06',
    position: [2.25, -1.62, 2.75],
    target: [0.56, -1.92, 0.08],
  },
]

export interface AssemblyStageConfig {
  id: number
  code: string
  shotLabel: string
  title: string
  detail: string
  start: number
  end: number
}

// 28 秒慢速沉稳分段拼装（支持 0.5x / 1x / 2x 调速、暂停、一键跳过）
export const BOOT_DURATION_MS = 28000
export const BOOT_REDUCED_DURATION_MS = 3200

export const ASSEMBLY_STAGES: AssemblyStageConfig[] = [
  {
    id: 0,
    code: '工序 00',
    shotLabel: '正面基准机位 · 整备台校零',
    title: '一号精检整备台坐标与照明初始化',
    detail: '正面主监控机位锁定，激活全景金属漫反射照明阵列与地面承重基准环。',
    start: 0.0,
    end: 0.07,
  },
  {
    id: 1,
    code: '工序 01',
    shotLabel: '正面基准机位 · 内构龙骨就位',
    title: '重型三趾战靴、液压腰腹与主承重龙骨缓降',
    detail: '双足重钢战靴平稳落位锚定，四联铜铬液压腰腹、主胸承重框架与双肩液压转轴依次缓降锁合。',
    start: 0.07,
    end: 0.27,
  },
  {
    id: 2,
    code: '工序 02',
    shotLabel: '正面基准机位 · 下肢重甲合拢',
    title: '钟形重胫甲、旋转膝轴鼓与大腿髋甲扣合',
    detail: '双腿外扩重型胫甲、攻城锤多层膝盾与宽体大腿髋部裙甲从两侧缓慢滑入骨架锁死。',
    start: 0.27,
    end: 0.47,
  },
  {
    id: 3,
    code: '工序 03',
    shotLabel: '正面基准机位 · 胸甲与炉芯点火',
    title: '多层斜切重胸甲闭锁与中央核能炉芯点火',
    detail: '左右斜切枪灰防弹胸甲缓慢合拢，中央紧凑炉芯护环嵌入并带动十二叶导流涡轮旋转点火。',
    start: 0.47,
    end: 0.65,
  },
  {
    id: 4,
    code: '工序 04',
    shotLabel: '正面基准机位 · 宽肩与铁拳挂载',
    title: '斑驳橙标宽肩、液压双臂与紧握铁拳装配',
    detail: '重工多折面肩甲、双联铜铬液压上臂、粗壮前臂五指重拳与外侧滑轨武器仓依次缓慢对接。',
    start: 0.65,
    end: 0.84,
  },
  {
    id: 5,
    code: '工序 05',
    shotLabel: '正面基准机位 · 双推进与头盔唤醒',
    title: '背部对称双推进器、重甲头盔落位与全机扫检',
    detail: '背部大型双推进器就位，紧凑重装甲头盔缓慢垂降落锁，狭长橙光光学面罩点亮并完成扫检。',
    start: 0.84,
    end: 1.0,
  },
]

export function getStageIndexAtProgress(progress: number): number {
  for (let i = ASSEMBLY_STAGES.length - 1; i >= 0; i--) {
    if (progress >= ASSEMBLY_STAGES[i].start) {
      return i
    }
  }
  return 0
}

export const UNIT_SPECS = [
  { label: '机体编号', value: 'JGR-001' },
  { label: '全机高度', value: '24.0 m' },
  { label: '战斗全重', value: '1,850 t' },
  { label: '炉芯功率', value: '3,850 MW' },
]
