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

// 对齐 10.00 单位关圣帝君重工机甲与 13.20 单位青龙偃月大刀（已针对右侧检视器留白与顶部刀尖净空精准校零！）
export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'front45',
    group: 'overview',
    cnLabel: '左前45°',
    code: 'CAM-01',
    position: [-16.6, 7.8, 24.4],
    target: [1.85, 6.2, 0.3],
  },
  {
    id: 'front',
    group: 'overview',
    cnLabel: '正面',
    code: 'CAM-02',
    position: [1.8, 6.5, 28.4],
    target: [1.8, 6.3, 0],
  },
  {
    id: 'rear',
    group: 'overview',
    cnLabel: '背面',
    code: 'CAM-03',
    position: [-1.8, 6.2, -26.8],
    target: [-1.8, 5.8, 0],
  },
  {
    id: 'left',
    group: 'overview',
    cnLabel: '左侧',
    code: 'CAM-04',
    position: [-26.8, 6.4, 1.4],
    target: [0, 6.2, 1.4],
  },
  {
    id: 'right',
    group: 'overview',
    cnLabel: '右侧',
    code: 'CAM-05',
    position: [26.8, 6.4, -1.4],
    target: [0, 6.2, -1.4],
  },
  {
    id: 'rear45',
    group: 'overview',
    cnLabel: '右后45°',
    code: 'CAM-06',
    position: [16.4, 7.4, -22.2],
    target: [-1.2, 5.8, 0],
  },
  {
    id: 'under',
    group: 'overview',
    cnLabel: '仰视',
    code: 'CAM-07',
    position: [7.6, -5.8, 15.2],
    target: [0.6, 4.4, 0],
  },

  // === 六大关圣帝君重工核心结构特写（右侧面板展开时亦完整居中于可视画布，绝不被侧栏遮挡！）===
  {
    id: 'head',
    group: 'closeup',
    cnLabel: '武圣头盔',
    code: 'DTL-01',
    position: [2.1, 9.7, 6.15],
    target: [0.42, 9.52, 0.3],
  },
  {
    id: 'core',
    group: 'closeup',
    cnLabel: '机械八卦炉',
    code: 'DTL-02',
    position: [1.15, 7.52, 6.25],
    target: [0.46, 7.48, 1.0],
  },
  {
    id: 'shoulder',
    group: 'closeup',
    cnLabel: '忠义浮雕肩',
    code: 'DTL-03',
    position: [-9.2, 8.85, 0.6],
    target: [-3.35, 8.66, 0.55],
  },
  {
    id: 'weapon',
    group: 'closeup',
    cnLabel: '青龙大刀',
    code: 'DTL-04',
    position: [9.8, 8.2, 13.4],
    target: [3.2, 7.0, 0.8],
  },
  {
    id: 'thruster',
    group: 'closeup',
    cnLabel: '及踝披风',
    code: 'DTL-05',
    position: [4.6, 5.2, -18.8],
    target: [-1.2, 4.6, -1.5],
  },
  {
    id: 'kneeFoot',
    group: 'closeup',
    cnLabel: '战裙重靴',
    code: 'DTL-06',
    position: [6.4, 3.2, 8.8],
    target: [1.0, 3.0, 0.2],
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

// 28 秒《环太平洋》万吨重工慢速吊装整备序列（支持 0.5x / 1x / 2x、暂停、跳过与指挥官签收门禁）
export const BOOT_DURATION_MS = 28000
export const BOOT_REDUCED_DURATION_MS = 3200

export const ASSEMBLY_STAGES: AssemblyStageConfig[] = [
  {
    id: 0,
    code: '工序 00',
    shotLabel: '正面基准机位 · 精检棚校零',
    title: '万吨重工精检棚标尺校零与软箱金属反射场初始化',
    detail: '激活亮灰白工业影棚与双层拓扑精密刻度盘，预加载 1024px 四通道法线/金属度/战损重钢贴图。',
    start: 0.0,
    end: 0.07,
  },
  {
    id: 1,
    code: '工序 01',
    shotLabel: '正面基准机位 · 骨架与全包裹腰腹就位',
    title: '攻城重钢战靴、全包裹多层腹甲与重油污骨架落位',
    detail: '双足重靴稳固接地，360° 包裹式玄青绿腹甲、古青铜玉带与粗大外置液压减震缸锁合。',
    start: 0.07,
    end: 0.27,
  },
  {
    id: 2,
    code: '工序 02',
    shotLabel: '正面基准机位 · 下肢与重装战裙扣合',
    title: '重钢装甲腿、攻城护膝与四向可动重装战裙合拢',
    detail: '万吨下盘重甲与重枣暗红内衬战裙落锁，建立稳固丁字步与防穿模动力学约束。',
    start: 0.27,
    end: 0.47,
  },
  {
    id: 3,
    code: '工序 03',
    shotLabel: '正面基准机位 · 机械八卦核能炉点火',
    title: '重胸护甲闭锁与胸口精密机械八卦核能炉点火',
    detail: '先天八卦八组实体阴阳爻机械卦条合拢，24 齿行星啮合环、S 曲线太极枢轴与 16 叶涡轮高速运转。',
    start: 0.47,
    end: 0.65,
  },
  {
    id: 4,
    code: '工序 04',
    shotLabel: '正面基准机位 · 忠义浮雕肩与青龙大刀挂载',
    title: '左肩「忠」·右肩「义」重钢浮雕肩甲、双臂与 13.2m 青龙大刀就位',
    detail: '暴风赤红式流线弧形巨肩与锻造古青铜「忠」「义」浮雕铭牌锁紧，青龙偃月重工热能大刀无缝接入。',
    start: 0.65,
    end: 0.84,
  },
  {
    id: 5,
    code: '工序 05',
    shotLabel: '正面基准机位 · 及踝机械披风与武圣战盔唤醒',
    title: '5 片三段及踝重装机械披风悬挂、重构凤翅战盔与炽金丹凤眼点亮',
    detail: '流线重枣面战盔落锁，五绺机械长髯前弧垂挂，双目放大炽金丹凤光学目镜霸气点亮。',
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
  { label: '机体编号', value: 'GY-001' },
  { label: '全机高度', value: '76.0 m' },
  { label: '战斗全重', value: '2,480 t' },
  { label: '核炉功率', value: '4,600 MW' },
]
