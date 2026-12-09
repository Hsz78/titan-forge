export type JgrAssemblyGroupId =
  | 'Head'
  | 'Torso'
  | 'Shoulder'
  | 'Arms'
  | 'Back'
  | 'Legs'

export type JgrPartId =
  | 'Head_Armor'
  | 'Head_Visor'
  | 'Head_Sensors'
  | 'Torso_Main'
  | 'Chest_Armor'
  | 'Chest_Core'
  | 'Abdomen'
  | 'Shoulder_L'
  | 'Shoulder_R'
  | 'Hydraulic_L'
  | 'Hydraulic_R'
  | 'UpperArm_L'
  | 'UpperArm_R'
  | 'Forearm_L'
  | 'Forearm_R'
  | 'Weapon_L'
  | 'Weapon_R'
  | 'Back_Frame'
  | 'Thruster_L'
  | 'Thruster_R'
  | 'Cooling_System'
  | 'Thigh_L'
  | 'Thigh_R'
  | 'Knee_L'
  | 'Knee_R'
  | 'Shin_L'
  | 'Shin_R'
  | 'Foot_L'
  | 'Foot_R'

export type MeleeWeaponMode = 'impact' | 'blade' | 'plasma'

export type ActionShowcaseMode =
  | 'standby'
  | 'combat'
  | 'plasma_fire'
  | 'heavy_punch'
  | 'blade_slash'
  | 'overdrive'

export interface ActionShowcaseSpec {
  id: ActionShowcaseMode
  cnLabel: string
  shortLabel: string
  description: string
  recommendedWeapon?: MeleeWeaponMode
}

export const ACTION_SHOWCASES: ActionShowcaseSpec[] = [
  {
    id: 'standby',
    cnLabel: '整备待机',
    shortLabel: '待机',
    description: '标准垂直检视姿态，所有关节归零对齐工程基准坐标系。',
  },
  {
    id: 'combat',
    cnLabel: '战斗警戒',
    shortLabel: '警戒',
    description: '低重心格斗压姿，躯干侧转防护、头部动态索敌扫描。',
  },
  {
    id: 'plasma_fire',
    cnLabel: '离子炮齐射',
    shortLabel: '离子炮射',
    description: '双臂变形展开 I-19 等离子粒子炮，蓄能聚变并释放高能等离子束与液压后坐。',
    recommendedWeapon: 'plasma',
  },
  {
    id: 'heavy_punch',
    cnLabel: '重拳突击',
    shortLabel: '重拳连击',
    description: '背部推进瞬时助推，交替发动重型液压直拳与破甲勾拳连击。',
    recommendedWeapon: 'impact',
  },
  {
    id: 'blade_slash',
    cnLabel: '双刃斩击',
    shortLabel: '双刃斩击',
    description: '热能双刃弹出锁止，交叉格挡后施展大开大合双刃斜斩动作。',
    recommendedWeapon: 'blade',
  },
  {
    id: 'overdrive',
    cnLabel: '推进过载',
    shortLabel: '过载悬停',
    description: '背部双主推进器满载点火，机体离地悬停并摆出高机动突进姿态。',
  },
]

export interface JgrPartSpec {
  id: JgrPartId
  group: JgrAssemblyGroupId
  cnName: string
  category: string
  material: string
  mass: string
  status: string
  description: string
  /** 结构拆解偏移量 [x, y, z] */
  explodeOffset: [number, number, number]
  /** 开机拼装滑入起始偏移 [x, y, z] */
  bootOffset: [number, number, number]
  /** 开机拼装进场时间区间 [start, end] in [0..1] */
  bootWindow: [number, number]
  /** 选中聚焦相机位置与目标 */
  focusCamera: {
    position: [number, number, number]
    target: [number, number, number]
  }
}

export interface JgrAssemblyGroupSpec {
  id: JgrAssemblyGroupId
  cnName: string
  parts: JgrPartId[]
}

export const JGR_ASSEMBLY_GROUPS: JgrAssemblyGroupSpec[] = [
  {
    id: 'Head',
    cnName: '头部总成',
    parts: ['Head_Armor', 'Head_Visor', 'Head_Sensors'],
  },
  {
    id: 'Torso',
    cnName: '胸腹核心总成',
    parts: ['Torso_Main', 'Chest_Armor', 'Chest_Core', 'Abdomen'],
  },
  {
    id: 'Shoulder',
    cnName: '肩部与液压总成',
    parts: ['Shoulder_L', 'Shoulder_R', 'Hydraulic_L', 'Hydraulic_R'],
  },
  {
    id: 'Arms',
    cnName: '双臂与近战武器',
    parts: [
      'UpperArm_L',
      'UpperArm_R',
      'Forearm_L',
      'Forearm_R',
      'Weapon_L',
      'Weapon_R',
    ],
  },
  {
    id: 'Back',
    cnName: '背部双推进总成',
    parts: ['Back_Frame', 'Thruster_L', 'Thruster_R', 'Cooling_System'],
  },
  {
    id: 'Legs',
    cnName: '下肢承重总成',
    parts: [
      'Thigh_L',
      'Thigh_R',
      'Knee_L',
      'Knee_R',
      'Shin_L',
      'Shin_R',
      'Foot_L',
      'Foot_R',
    ],
  },
]

export const JGR_PART_CATALOG: Record<JgrPartId, JgrPartSpec> = {
  // === 头部 ===
  Head_Armor: {
    id: 'Head_Armor',
    group: 'Head',
    cnName: '精密重装高达头雕',
    category: '头部防护壳体',
    material: '深枪灰轧制钛钢 + 精密倒角护甲',
    mass: '18.4 吨',
    status: '锁紧就绪',
    description:
      '融合重工防弹厚甲与高达精密机设：顶部莫西干主摄像机冠、锐利 V 形下压眉檐、梯形双缝排热面罩与警示橙下颚。',
    explodeOffset: [0, 0.72, 0.08],
    bootOffset: [0, 1.15, 0],
    bootWindow: [0.87, 0.96],
    focusCamera: { position: [0.86, 1.96, 2.05], target: [0, 1.79, 0.05] },
  },
  Head_Visor: {
    id: 'Head_Visor',
    group: 'Head',
    cnName: '双目光学与顶冠主摄',
    category: '主战光学传感',
    material: '强化蓝宝石光学镜头',
    mass: '4.2 吨',
    status: '光学阵列在线',
    description:
      '深嵌眉檐暗腔中的锐利上挑双目光学传感镜，联动顶部莫西干前后主辅摄像机，具备全天候热成像与火控测距能力。',
    explodeOffset: [0, 0.62, 0.56],
    bootOffset: [0, 0.25, 0.65],
    bootWindow: [0.91, 0.975],
    focusCamera: { position: [0.58, 1.88, 1.72], target: [0, 1.79, 0.2] },
  },
  Head_Sensors: {
    id: 'Head_Sensors',
    group: 'Head',
    cnName: '双层 V 型天线与火神炮组',
    category: '态势感知 / 近防炮',
    material: '机加工银合金 V 刃 + 镀铬炮管',
    mass: '6.8 吨',
    status: '全频段同步',
    description:
      '零缝隙锚定式双层重工 V 字通信天线、双侧圆形耳部传感舱、太阳穴 60mm 双联火神炮及多节装甲颈椎液压组。',
    explodeOffset: [0, 0.84, -0.38],
    bootOffset: [0, 1.15, -0.2],
    bootWindow: [0.88, 0.965],
    focusCamera: { position: [-1.15, 2.04, 1.75], target: [0, 1.82, 0] },
  },

  // === 胸腹 ===
  Torso_Main: {
    id: 'Torso_Main',
    group: 'Torso',
    cnName: '胸腔主承重框架',
    category: '核心龙骨桁架',
    material: '高强度哑光碳钢',
    mass: '210.0 吨',
    status: '结构完整 100%',
    description:
      '整机力学载荷汇集中心，内置高耸防弹颈围、双肩轴承安装座与主散热风道，直接承载双臂与双推进器反冲力。',
    explodeOffset: [0, 0.08, 0],
    bootOffset: [0, 1.4, 0],
    bootWindow: [0.16, 0.26],
    focusCamera: { position: [1.8, 1.3, 3.6], target: [0, 1.04, 0] },
  },
  Chest_Armor: {
    id: 'Chest_Armor',
    group: 'Torso',
    cnName: '多层斜切重型胸甲',
    category: '正面主防弹层',
    material: '深枪灰复合装甲 + 橙色警戒涂装',
    mass: '142.5 吨',
    status: '螺栓锁死',
    description:
      '上下分层的厚重斜切反应式胸甲，两侧集成斜置工业散热百叶格栅与快拆维修面板，有效偏转正面重火力。',
    explodeOffset: [0, 0.24, 0.84],
    bootOffset: [0, 0.2, 1.45],
    bootWindow: [0.47, 0.59],
    focusCamera: { position: [0.95, 1.15, 2.8], target: [0, 1.04, 0.28] },
  },
  Chest_Core: {
    id: 'Chest_Core',
    group: 'Torso',
    cnName: '中央圆形能源核心',
    category: '高密动力反应堆',
    material: '机加工银灰钢环 + 涡轮转子',
    mass: '96.0 吨',
    status: '3,850 兆瓦稳定输出',
    description:
      '中央凹嵌圆形橙色发光能源核心，外周配备重型八螺栓金属固定环、防爆护爪与内部高速十二叶导流涡轮转子。',
    explodeOffset: [0, 0.12, 1.24],
    bootOffset: [0, 0.05, 1.55],
    bootWindow: [0.53, 0.64],
    focusCamera: { position: [0.7, 1.06, 2.5], target: [0, 1.04, 0.38] },
  },
  Abdomen: {
    id: 'Abdomen',
    group: 'Torso',
    cnName: '外露液压脊柱腹构',
    category: '腰部承重与扭转机构',
    material: '碳钢脊柱 + 镀铬/铜橙液压缸',
    mass: '88.4 吨',
    status: '液压均衡 42 MPa',
    description:
      '多节碳钢脊柱与左右双联斜置重型液压作动缸外露排布，兼顾重拳出击时的腰部大扭矩扭转与上下身减震。',
    explodeOffset: [0, -0.04, 0.24],
    bootOffset: [0, 1.3, 0],
    bootWindow: [0.12, 0.22],
    focusCamera: { position: [1.65, 0.35, 2.85], target: [0, 0.24, 0.08] },
  },

  // === 肩部 ===
  Shoulder_L: {
    id: 'Shoulder_L',
    group: 'Shoulder',
    cnName: '左侧重工装甲肩甲',
    category: '肩部外层防护',
    material: '深枪灰重钢 + 工业橙警戒块',
    mass: '58.0 吨',
    status: '护甲锁定',
    description:
      '三层斜切宽厚左肩重甲，带顶部散热进气槽与橙色工程警戒斜标；下缘刻意上收敞开以暴露下方肩部液压机构。',
    explodeOffset: [-0.88, 0.42, 0.06],
    bootOffset: [-1.45, 0.75, 0],
    bootWindow: [0.65, 0.76],
    focusCamera: { position: [-2.6, 1.65, 2.0], target: [-1.24, 1.48, 0] },
  },
  Shoulder_R: {
    id: 'Shoulder_R',
    group: 'Shoulder',
    cnName: '右侧重工装甲肩甲',
    category: '肩部外层防护',
    material: '深枪灰重钢 + 工业橙警戒块',
    mass: '58.0 吨',
    status: '护甲锁定',
    description:
      '与左肩完全对称的三层斜切右肩重甲，配备检修螺栓板与防碰撞侧翼，为高速冲击突击提供侧翼装甲掩护。',
    explodeOffset: [0.88, 0.42, 0.06],
    bootOffset: [1.45, 0.75, 0],
    bootWindow: [0.66, 0.77],
    focusCamera: { position: [2.6, 1.65, 2.0], target: [1.24, 1.48, 0] },
  },
  Hydraulic_L: {
    id: 'Hydraulic_L',
    group: 'Shoulder',
    cnName: '左肩外露液压与转轴组',
    category: '肩部驱动执行机构',
    material: '机加工钢鼓 + 铜橙/镀铬活塞杆',
    mass: '36.5 吨',
    status: '额定行程正常',
    description:
      '肩甲下方清晰外露的重型旋转轴鼓、C型承重支架、双联高强液压活塞杆及波纹油路管线，直接输出挥拳爆发扭矩。',
    explodeOffset: [-0.52, 0.14, 0.16],
    bootOffset: [-1.15, 0.25, 0],
    bootWindow: [0.19, 0.28],
    focusCamera: { position: [-2.45, 1.38, 1.85], target: [-1.12, 1.28, 0.04] },
  },
  Hydraulic_R: {
    id: 'Hydraulic_R',
    group: 'Shoulder',
    cnName: '右肩外露液压与转轴组',
    category: '肩部驱动执行机构',
    material: '机加工钢鼓 + 铜橙/镀铬活塞杆',
    mass: '36.5 吨',
    status: '额定行程正常',
    description:
      '对称布置的右肩旋转轴鼓、双联外露液压作动缸与高压软管簇，可承受重型近战武器全负荷反冲击载荷。',
    explodeOffset: [0.52, 0.14, 0.16],
    bootOffset: [1.15, 0.25, 0],
    bootWindow: [0.20, 0.29],
    focusCamera: { position: [2.45, 1.38, 1.85], target: [1.12, 1.28, 0.04] },
  },

  // === 双臂与武器 ===
  UpperArm_L: {
    id: 'UpperArm_L',
    group: 'Arms',
    cnName: '左粗壮液压上臂',
    category: '上臂结构总成',
    material: '深枪灰装甲 + 内侧双液压杆',
    mass: '44.2 吨',
    status: '肘铰同步正常',
    description:
      '外侧厚重弧面护甲与内侧双联铜铬液压缸复合构型，底部集成重工业圆柱齿轮肘关节鼓，保证高刚度力量传导。',
    explodeOffset: [-0.66, 0.06, 0.05],
    bootOffset: [-1.4, -0.05, 0.15],
    bootWindow: [0.69, 0.79],
    focusCamera: { position: [-2.6, 0.9, 1.95], target: [-1.22, 0.85, 0] },
  },
  UpperArm_R: {
    id: 'UpperArm_R',
    group: 'Arms',
    cnName: '右粗壮液压上臂',
    category: '上臂结构总成',
    material: '深枪灰装甲 + 内侧双液压杆',
    mass: '44.2 吨',
    status: '肘铰同步正常',
    description:
      '左右对称的重工右臂上臂总成，外露肘关节转轴与双柱作动杆，提供持续重击后的机械吸振缓冲。',
    explodeOffset: [0.66, 0.06, 0.05],
    bootOffset: [1.4, -0.05, 0.15],
    bootWindow: [0.70, 0.80],
    focusCamera: { position: [2.6, 0.9, 1.95], target: [1.22, 0.85, 0] },
  },
  Forearm_L: {
    id: 'Forearm_L',
    group: 'Arms',
    cnName: '左重型前臂与装甲拳套',
    category: '前臂护甲 / 拳击单元',
    material: '多层枪灰钢 + 重型五指拳套',
    mass: '56.8 吨',
    status: '拳套锁紧待命',
    description:
      '厚重多层倒角前臂壳（外侧带工业橙条纹与检修口），集成重型多节五指装甲拳套与外置武器滑轨安装基座。',
    explodeOffset: [-0.78, -0.1, 0.24],
    bootOffset: [-1.55, -0.25, 0.35],
    bootWindow: [0.73, 0.83],
    focusCamera: { position: [-2.65, 0.12, 2.05], target: [-1.26, -0.02, 0.14] },
  },
  Forearm_R: {
    id: 'Forearm_R',
    group: 'Arms',
    cnName: '右重型前臂与装甲拳套',
    category: '前臂护甲 / 拳击单元',
    material: '多层枪灰钢 + 重型五指拳套',
    mass: '56.8 吨',
    status: '拳套锁紧待命',
    description:
      '右侧多层重型前臂装甲与五指装甲拳套，指节表面经钨钢硬化处理，可直接协同模块化武器实施正面破甲冲击。',
    explodeOffset: [0.78, -0.1, 0.24],
    bootOffset: [1.55, -0.25, 0.35],
    bootWindow: [0.74, 0.84],
    focusCamera: { position: [2.65, 0.12, 2.05], target: [1.26, -0.02, 0.14] },
  },
  Weapon_L: {
    id: 'Weapon_L',
    group: 'Arms',
    cnName: '左臂三模复合武器系统',
    category: '冲击拳 / 伸缩刃 / 离子炮',
    material: '钨钢撞锤 + 热能双刃 + I-19 磁轨炮管',
    mass: '32.5 吨',
    status: '三模武器在线',
    description:
      '集成前臂外侧滑轨武器仓（冲击锤/热能双刃）及环太平洋式腕部变形 I-19 等离子粒子炮，支持收拳变炮并蓄能齐射。',
    explodeOffset: [-1.18, -0.14, 0.36],
    bootOffset: [-1.8, -0.15, 0.45],
    bootWindow: [0.76, 0.85],
    focusCamera: { position: [-2.65, 0.08, 1.95], target: [-1.42, -0.04, 0.15] },
  },
  Weapon_R: {
    id: 'Weapon_R',
    group: 'Arms',
    cnName: '右臂三模复合武器系统',
    category: '冲击拳 / 伸缩刃 / 离子炮',
    material: '钨钢撞锤 + 热能双刃 + I-19 磁轨炮管',
    mass: '32.5 吨',
    status: '三模武器在线',
    description:
      '与左臂严格对称的三模复合武器系统，切换离子炮时拳套自动缩回前臂，四瓣装甲护罩分裂并展开青蓝磁轨炮管。',
    explodeOffset: [1.18, -0.14, 0.36],
    bootOffset: [1.8, -0.15, 0.45],
    bootWindow: [0.77, 0.86],
    focusCamera: { position: [2.65, 0.08, 1.95], target: [1.42, -0.04, 0.15] },
  },

  // === 背部 ===
  Back_Frame: {
    id: 'Back_Frame',
    group: 'Back',
    cnName: '背部推进承重桁架',
    category: '动力挂载主框架',
    material: '重型哑光碳钢 H 型架',
    mass: '72.0 吨',
    status: '挂载锁止正常',
    description:
      '固定于主胸腔背面的高刚度 H 型钢构挂载架与高压燃料管路汇流排，均匀分散双推进器全推力爆发时的剪应力。',
    explodeOffset: [0, 0.12, -0.58],
    bootOffset: [0, 0.3, -1.35],
    bootWindow: [0.82, 0.90],
    focusCamera: { position: [1.5, 1.15, -3.2], target: [0, 1.04, -0.5] },
  },
  Thruster_L: {
    id: 'Thruster_L',
    group: 'Back',
    cnName: '左侧大型动力推进器',
    category: '高推力矢量推进仓',
    material: '耐热枪灰罩 + 矢量喷口环',
    mass: '84.0 吨',
    status: '热态待命',
    description:
      '竖直长筒形多层装甲推进仓，集成冷却管路、进气散热栅与底部斜向下大口径橙光涡轮喷口，提供重装短距冲刺推力。',
    explodeOffset: [-0.52, 0.22, -1.04],
    bootOffset: [-0.6, 0.35, -1.6],
    bootWindow: [0.84, 0.93],
    focusCamera: { position: [-1.45, 1.02, -3.15], target: [-0.48, 1.02, -0.68] },
  },
  Thruster_R: {
    id: 'Thruster_R',
    group: 'Back',
    cnName: '右侧大型动力推进器',
    category: '高推力矢量推进仓',
    material: '耐热枪灰罩 + 矢量喷口环',
    mass: '84.0 吨',
    status: '热态待命',
    description:
      '与左推进器镜像对称的大型工业动力推进仓，底部配置多瓣矢量喷口与炽橙发光内涡轮环，支持双机矢量稳姿。',
    explodeOffset: [0.52, 0.22, -1.04],
    bootOffset: [0.6, 0.35, -1.6],
    bootWindow: [0.85, 0.94],
    focusCamera: { position: [1.45, 1.02, -3.15], target: [0.48, 1.02, -0.68] },
  },
  Cooling_System: {
    id: 'Cooling_System',
    group: 'Back',
    cnName: '中央脊柱散热系统',
    category: '热管理与排热阵列',
    material: '银灰高导热合金鳍片',
    mass: '32.6 吨',
    status: '核心温控正常',
    description:
      '夹设于双推进器正中的多层竖直散热鳍片与热交换排气管，实时导出中央反应堆与双推进器产生的峰值废热。',
    explodeOffset: [0, 0.46, -0.82],
    bootOffset: [0, 0.55, -1.45],
    bootWindow: [0.83, 0.92],
    focusCamera: { position: [0.75, 1.28, -2.8], target: [0, 1.15, -0.58] },
  },

  // === 下肢 ===
  Thigh_L: {
    id: 'Thigh_L',
    group: 'Legs',
    cnName: '左宽体大腿与髋甲',
    category: '大腿重装承重段',
    material: '深枪灰多面体钢 + 髋部裙甲',
    mass: '116.0 吨',
    status: '承重稳定',
    description:
      '宽大重型髋部防护裙甲与粗壮多面体大腿装甲，内侧外露大型球铰与股骨液压柱，外侧加装带橙色磨损标的防爆贴甲。',
    explodeOffset: [-0.52, 0.08, 0.24],
    bootOffset: [-1.1, 0.25, 0.35],
    bootWindow: [0.36, 0.47],
    focusCamera: { position: [-2.35, -0.45, 2.65], target: [-0.53, -0.58, 0] },
  },
  Thigh_R: {
    id: 'Thigh_R',
    group: 'Legs',
    cnName: '右宽体大腿与髋甲',
    category: '大腿重装承重段',
    material: '深枪灰多面体钢 + 髋部裙甲',
    mass: '116.0 吨',
    status: '承重稳定',
    description:
      '左右对称的右侧宽体大腿装甲与髋部侧裙甲，负责将上半身超过千吨级自重与冲击载荷高效传导至膝部转轴。',
    explodeOffset: [0.52, 0.08, 0.24],
    bootOffset: [1.1, 0.25, 0.35],
    bootWindow: [0.37, 0.48],
    focusCamera: { position: [2.35, -0.45, 2.65], target: [0.53, -0.58, 0] },
  },
  Knee_L: {
    id: 'Knee_L',
    group: 'Legs',
    cnName: '左多层膝盾与液压关节',
    category: '膝部承重与防护',
    material: '复合膝盾 + 外露齿轮转轴鼓',
    mass: '48.6 吨',
    status: '扭矩 54.0 千牛·米',
    description:
      '前突式双层重型防弹膝盾（带橙色警戒块），侧面清晰外露大型圆柱齿轮转轴鼓与后置双液压吸震连杆。',
    explodeOffset: [-0.42, -0.02, 0.58],
    bootOffset: [-0.85, 0.12, 0.75],
    bootWindow: [0.31, 0.42],
    focusCamera: { position: [-2.3, -1.05, 2.45], target: [-0.57, -1.16, 0.08] },
  },
  Knee_R: {
    id: 'Knee_R',
    group: 'Legs',
    cnName: '右多层膝盾与液压关节',
    category: '膝部承重与防护',
    material: '复合膝盾 + 外露齿轮转轴鼓',
    mass: '48.6 吨',
    status: '扭矩 54.0 千牛·米',
    description:
      '与左膝完全一致的重型多层膝盾与外露液压膝关节机构，可在高速急停或跪姿重击时吸收瞬时峰值过载。',
    explodeOffset: [0.42, -0.02, 0.58],
    bootOffset: [0.85, 0.12, 0.75],
    bootWindow: [0.32, 0.43],
    focusCamera: { position: [2.3, -1.05, 2.45], target: [0.57, -1.16, 0.08] },
  },
  Shin_L: {
    id: 'Shin_L',
    group: 'Legs',
    cnName: '左厚重小腿装甲与液压组',
    category: '小腿防爆承重段',
    material: '深枪灰外扩胫甲 + 双跟腱活塞',
    mass: '104.0 吨',
    status: '锁止正常',
    description:
      '向下外扩的重型工业胫部装甲、侧面防爆护板与后侧外露双镀铬跟腱液压作动杆，赋予机体极低重心与抗倾覆能力。',
    explodeOffset: [-0.52, -0.08, 0.24],
    bootOffset: [-1.1, 0.15, 0.35],
    bootWindow: [0.26, 0.37],
    focusCamera: { position: [-2.45, -1.65, 2.6], target: [-0.6, -1.72, 0.02] },
  },
  Shin_R: {
    id: 'Shin_R',
    group: 'Legs',
    cnName: '右厚重小腿装甲与液压组',
    category: '小腿防爆承重段',
    material: '深枪灰外扩胫甲 + 双跟腱活塞',
    mass: '104.0 吨',
    status: '锁止正常',
    description:
      '右侧厚重小腿复合装甲与双跟腱液压系统，侧面预留检修维护舱盖与冷却格栅。',
    explodeOffset: [0.52, -0.08, 0.24],
    bootOffset: [1.1, 0.15, 0.35],
    bootWindow: [0.27, 0.38],
    focusCamera: { position: [2.45, -1.65, 2.6], target: [0.6, -1.72, 0.02] },
  },
  Foot_L: {
    id: 'Foot_L',
    group: 'Legs',
    cnName: '左重型楔形装甲战靴',
    category: '接地稳态与锚固单元',
    material: '锻造重钢楔甲 + 悬浮护踝',
    mass: '78.5 吨',
    status: '接地锚定',
    description:
      '高达式一体楔形重装战靴：三面悬浮护踝、斜切流线脚背甲、分离式足弓后跟与高抓地力双磁锚钢底（支持 360° 仰视）。',
    explodeOffset: [-0.46, -0.22, 0.34],
    bootOffset: [-0.25, 1.05, 0.2],
    bootWindow: [0.06, 0.17],
    focusCamera: { position: [-2.15, -1.95, 2.65], target: [-0.56, -2.26, 0.08] },
  },
  Foot_R: {
    id: 'Foot_R',
    group: 'Legs',
    cnName: '右重型楔形装甲战靴',
    category: '接地稳态与锚固单元',
    material: '锻造重钢楔甲 + 悬浮护踝',
    mass: '78.5 吨',
    status: '接地锚定',
    description:
      '对称式右侧重型楔形装甲战靴，自然外展英雄站姿倾角与双跟腱缓冲液压缸确保千吨机体开火后坐时稳如铁壁。',
    explodeOffset: [0.46, -0.22, 0.34],
    bootOffset: [0.25, 1.05, 0.2],
    bootWindow: [0.08, 0.19],
    focusCamera: { position: [2.15, -1.95, 2.65], target: [0.56, -2.26, 0.08] },
  },
}

export const ALL_JGR_PART_IDS: JgrPartId[] = Object.keys(
  JGR_PART_CATALOG,
) as JgrPartId[]

export function isJgrPartId(value: string): value is JgrPartId {
  return value in JGR_PART_CATALOG
}
