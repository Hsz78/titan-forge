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
  | 'stance'
  | 'salute'
  | 'drag_slash'
  | 'cleave'
  | 'inspect'

export interface ActionShowcaseSpec {
  id: ActionShowcaseMode
  cnLabel: string
  shortLabel: string
  description: string
}

export const ACTION_SHOWCASES: ActionShowcaseSpec[] = [
  {
    id: 'stance',
    cnLabel: '① 立刀捋须·威震华夏',
    shortLabel: '立刀捋须',
    description:
      '稳固丁字步沉肩坠肘，右手活态握持拄地 13.2m 青龙偃月大刀随息微动，左手收束轻抚五绺长髯。',
  },
  {
    id: 'salute',
    cnLabel: '② 抱拳礼·义薄云天',
    shortLabel: '抱拳礼',
    description:
      '青龙大刀威严侧立，沉肩坠肘不架臂，双臂环抱成圆、左掌掩右拳悬于胸前庄严下压致意。',
  },
  {
    id: 'drag_slash',
    cnLabel: '③ 拖刀计·回马斩',
    shortLabel: '拖刀回马斩',
    description:
      '低桩沉胯隐刀后拖 + 左手护胸引势 → 骤然拧腰双手合握刀柄推拉发劲，回马横扫划出炽橙热能弧！',
  },
  {
    id: 'cleave',
    cnLabel: '④ 青龙出海·力劈华山',
    shortLabel: '力劈华山',
    description:
      '全程真实春秋大刀双手合握：前手控锋后手发力，沉肩举刀过顶 → 身刀合一雷霆纵劈急停引爆尘浪！',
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
  /** 结构拆解偏移量 [x, y, z]（10.00 单位尺度） */
  explodeOffset: [number, number, number]
  /** 开机拼装滑入起始偏移 [x, y, z]（10.00 单位尺度） */
  bootOffset: [number, number, number]
  /** 开机拼装进场时间区间 [start, end] in [0..1] */
  bootWindow: [number, number]
  /** 选中聚焦相机位置与目标（10.00 单位尺度） */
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
    cnName: '双臂与三模武器',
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
  // === 头部（武圣机械头冠 + 狭长红色传感器 + 额间红色能源宝石 + 五绺机械长髯）===
  Head_Armor: {
    id: 'Head_Armor',
    group: 'Head',
    cnName: '武圣机械头冠与多折面甲',
    category: 'JGR-001 武圣重工头盔',
    material: '墨玉绿多层装甲 + 深枪铁面甲 + 鎏金机械冠角',
    mass: '22.4 吨',
    status: '锁紧就绪',
    description:
      '融合《环太平洋》防爆面罩与武圣头冠：墨玉绿多层头部装甲、鎏金机械冠角与多折面下颌护甲，后脑带多层散热结构。',
    explodeOffset: [0, 1.55, 0.16],
    bootOffset: [0, 2.5, 0],
    bootWindow: [0.87, 0.96],
    focusCamera: { position: [2.1, 9.6, 5.2], target: [0, 9.1, 0.25] },
  },
  Head_Visor: {
    id: 'Head_Visor',
    group: 'Head',
    cnName: '狭长锐利红色光学传感器',
    category: '主战光学传感阵列',
    material: '高亮红色发光目镜 + 额间红色能源宝石',
    mass: '4.6 吨',
    status: '红色目镜在线',
    description:
      '狭长锐利的红色发光光学传感器深嵌于暗影眼眶之下，额间红色能源宝石同步呼吸，出招时自动锁敌凝视前方。',
    explodeOffset: [0, 1.35, 1.15],
    bootOffset: [0, 0.6, 1.4],
    bootWindow: [0.91, 0.975],
    focusCamera: { position: [1.3, 9.52, 3.8], target: [0, 9.32, 0.5] },
  },
  Head_Sensors: {
    id: 'Head_Sensors',
    group: 'Head',
    cnName: '冲天古铜盔冠、凤翅护耳与五绺长髯',
    category: '武圣盔冠 / 物理摆动长髯',
    material: '锻造古青铜 + 重油污枪灰机械骨节',
    mass: '9.8 吨',
    status: '物理防穿模在线',
    description:
      '高耸古青铜雕棱冲天盔冠、双侧后扬重甲凤翅护耳与 5 束前弧垂落机械长髯，自带防穿胸动力学补偿。',
    explodeOffset: [0, 1.78, -0.82],
    bootOffset: [0, 2.5, -0.45],
    // 五绺机械长髯是整台机甲最后落位的部件（盔冠/目镜装完之后才披挂上脸）
    bootWindow: [0.972, 0.998],
    focusCamera: { position: [-2.6, 9.9, 4.9], target: [0, 9.3, 0.25] },
  },

  // === 胸腹（Y = 4.70 ~ 9.05）===
  Torso_Main: {
    id: 'Torso_Main',
    group: 'Torso',
    cnName: '胸腔金属龙骨与高装甲护领',
    category: '核心承重骨架',
    material: '裸露深枪灰高金属碳钢',
    mass: '210.0 吨',
    status: '结构完整 100%',
    description:
      '整机力学载荷汇集中心，顶部集成紧凑锐利倾斜高装甲护领环抱脖颈，正面为深凹涡轮风道预留真实内腔空间。',
    explodeOffset: [0, 0.18, 0],
    bootOffset: [0, 3.0, 0],
    bootWindow: [0.16, 0.26],
    focusCamera: { position: [3.8, 8.3, 7.6], target: [0, 7.8, 0] },
  },
  Chest_Armor: {
    id: 'Chest_Armor',
    group: 'Torso',
    cnName: '双层倒角斜切重胸甲',
    category: '正面主防弹层',
    material: '哑光深蓝灰烤漆复合装甲',
    mass: '142.5 吨',
    status: '螺栓锁死',
    description:
      '全倒角多折面斜切反应式胸甲，两侧集成散热百叶格栅与极少面积安全橙机械卡扣，消除生硬直角方块感。',
    explodeOffset: [0, 0.5, 1.75],
    bootOffset: [0, 0.45, 3.1],
    bootWindow: [0.47, 0.59],
    focusCamera: { position: [2.1, 7.9, 6.2], target: [0, 7.72, 0.8] },
  },
  Chest_Core: {
    id: 'Chest_Core',
    group: 'Torso',
    cnName: '精密硬表面机械八卦核能炉',
    category: '先天八卦机械阵 / 深凹核涡轮',
    material: '八组实体阴阳爻古青铜卦条 + 24齿啮合环 + S曲线太极枢轴',
    mass: '112.0 吨',
    status: '4,600 兆瓦稳态输出',
    description:
      '深嵌于胸腔的精密硬表面机械八卦阵：清晰刻画乾坤震巽坎离艮兑八组实体阴阳爻卦条、24 齿行星啮合环、真实 S 曲线旋转机械太极与 16 叶核能涡轮。',
    explodeOffset: [0, 0.25, 2.55],
    bootOffset: [0, 0.12, 3.4],
    bootWindow: [0.53, 0.64],
    focusCamera: { position: [1.15, 7.52, 6.25], target: [0.46, 7.48, 1.0] },
  },
  Abdomen: {
    id: 'Abdomen',
    group: 'Torso',
    cnName: '360° 全包裹腹甲、青铜玉带与四向战裙',
    category: '全包裹重装腰腹与自适应裙甲',
    material: '墨玉绿叠甲 + 锻造古青铜玉带 + 重枣红内衬战裙',
    mass: '118.4 吨',
    status: '防穿模联动在线',
    description:
      '满宽多层交叠前腹厚钢甲、侧肋包裹甲、古青铜兽面玉带与粗大外置液压柱，彻底包裹腰部并联动四向重装战裙。',
    explodeOffset: [0, -0.1, 0.55],
    bootOffset: [0, 2.8, 0],
    bootWindow: [0.12, 0.22],
    focusCamera: { position: [3.6, 5.5, 6.6], target: [0, 5.3, 0.15] },
  },

  // === 肩部（左肩机械青龙首装甲 · 右肩将军重甲 + 锻造鎏金「义」字浮雕铭牌）===
  Shoulder_L: {
    id: 'Shoulder_L',
    group: 'Shoulder',
    cnName: '左肩机械青龙首装甲肩甲',
    category: '三维机械龙首 / 青龙龙角与鳞甲',
    material: '墨玉绿多折面龙甲 + 鎏金多段龙角 + 暗金龙眼传感器 + 紫铜龙须',
    mass: '74.0 吨',
    status: '重甲锁定',
    description:
      '真实三维空间机械青龙首：多段金属龙角、暗金色发光龙眼、多层独立龙鳞装甲板与獠牙咬合机构，龙颈经旋转轴承与双组液压活塞锁入弧形巨肩。',
    explodeOffset: [-1.85, 0.88, 0.12],
    bootOffset: [-3.1, 1.6, 0],
    bootWindow: [0.65, 0.76],
    focusCamera: { position: [-9.2, 8.85, 0.6], target: [-3.1, 8.9, 0.3] },
  },
  Shoulder_R: {
    id: 'Shoulder_R',
    group: 'Shoulder',
    cnName: '右肩将军重甲「义」字浮雕肩甲',
    category: '东方古代将军重甲 / 「义」字鎏金浮雕',
    material: '墨玉绿多层装甲 + 鎏金「义」字浮雕 + 暗赤红底盾',
    mass: '74.0 吨',
    status: '重甲锁定',
    description:
      '东方古代将军重甲式多层装甲巨肩，外侧镶嵌铸铁背衬×鎏金立体浮雕「义」字盾牌，外露液压组件与复杂装甲连接结构，与左肩龙首相呼应。',
    explodeOffset: [1.85, 0.88, 0.12],
    bootOffset: [3.1, 1.6, 0],
    bootWindow: [0.66, 0.77],
    focusCamera: { position: [9.2, 8.85, -0.6], target: [3.35, 8.66, -0.55] },
  },
  Hydraulic_L: {
    id: 'Hydraulic_L',
    group: 'Shoulder',
    cnName: '左肩裸露高金属转轴液压组',
    category: '肩部驱动执行机构',
    material: '深枪灰金属轴鼓 + 古铜/镀铬液压缸',
    mass: '36.5 吨',
    status: '额定行程正常',
    description:
      '肩甲下方裸露的正交同心旋转轴鼓、双联倾斜液压驱动缸与波纹油路管，与哑光外甲形成强烈金属质感对比。',
    explodeOffset: [-1.1, 0.3, 0.35],
    bootOffset: [-2.4, 0.55, 0],
    bootWindow: [0.19, 0.28],
    focusCamera: { position: [-5.2, 8.3, 4.0], target: [-2.05, 8.15, 0.08] },
  },
  Hydraulic_R: {
    id: 'Hydraulic_R',
    group: 'Shoulder',
    cnName: '右肩裸露高金属转轴液压组',
    category: '肩部驱动执行机构',
    material: '深枪灰金属轴鼓 + 古铜/镀铬液压缸',
    mass: '36.5 吨',
    status: '额定行程正常',
    description:
      '对称布置的右肩高金属旋转轴鼓与双联倾斜液压作动缸，稳定承受重拳与离子炮齐射反冲扭矩。',
    explodeOffset: [1.1, 0.3, 0.35],
    bootOffset: [2.4, 0.55, 0],
    bootWindow: [0.2, 0.29],
    focusCamera: { position: [5.2, 8.3, 4.0], target: [2.05, 8.15, 0.08] },
  },

  // === 双臂与武器（A-Pose 11° 外展 + 16° 微屈肘，Y = 3.85 ~ 8.15）===
  UpperArm_L: {
    id: 'UpperArm_L',
    group: 'Arms',
    cnName: '左液压上臂与暴露肘鼓',
    category: '上臂结构总成',
    material: '哑光烤漆护甲 + 高金属双联液压',
    mass: '44.2 吨',
    status: '肘铰同步正常',
    description:
      '自然外展 11° A-Pose 构型，内建圆柱骨架与前侧双联液压肌肉杆，底部集成裸露高金属大型肘关节轴鼓。',
    explodeOffset: [-1.4, 0.14, 0.12],
    bootOffset: [-3.0, -0.1, 0.32],
    bootWindow: [0.69, 0.79],
    focusCamera: { position: [-5.5, 7.2, 4.3], target: [-2.25, 7.1, 0] },
  },
  UpperArm_R: {
    id: 'UpperArm_R',
    group: 'Arms',
    cnName: '右液压上臂与暴露肘鼓',
    category: '上臂结构总成',
    material: '哑光烤漆护甲 + 高金属双联液压',
    mass: '44.2 吨',
    status: '肘铰同步正常',
    description:
      '左右对称的右液压上臂，倒角外甲包覆内部高金属骨骼与双柱作动杆，保证高刚度力量传导。',
    explodeOffset: [1.4, 0.14, 0.12],
    bootOffset: [3.0, -0.1, 0.32],
    bootWindow: [0.7, 0.8],
    focusCamera: { position: [5.5, 7.2, 4.3], target: [2.25, 7.1, 0] },
  },
  Forearm_L: {
    id: 'Forearm_L',
    group: 'Arms',
    cnName: '左倒角重前臂与五指重拳',
    category: '前臂护甲 / 变形腕炮单元',
    material: '哑光倒角护甲 + 精密五指机械拳',
    mass: '56.8 吨',
    status: '拳套锁紧待命',
    description:
      '自然微屈 16° 前臂装甲配饱满三节五指高达重拳；切换离子炮时重拳自动收拢，前臂分裂展开 I-19 等离子炮管。',
    explodeOffset: [-1.65, -0.2, 0.5],
    bootOffset: [-3.3, -0.5, 0.75],
    bootWindow: [0.73, 0.83],
    focusCamera: { position: [-5.5, 5.1, 4.7], target: [-2.65, 5.0, 0.3] },
  },
  Forearm_R: {
    id: 'Forearm_R',
    group: 'Arms',
    cnName: '右倒角重前臂与五指重拳',
    category: '前臂护甲 / 变形腕炮单元',
    material: '哑光倒角护甲 + 精密五指机械拳',
    mass: '56.8 吨',
    status: '拳套锁紧待命',
    description:
      '右侧倒角前臂与精密五指装甲拳套，支持与左侧同步变形为 I-19 离子炮并执行蓄能光束齐射。',
    explodeOffset: [1.65, -0.2, 0.5],
    bootOffset: [3.3, -0.5, 0.75],
    bootWindow: [0.74, 0.84],
    focusCamera: { position: [5.5, 5.1, 4.7], target: [2.65, 5.0, 0.3] },
  },
  Weapon_L: {
    id: 'Weapon_L',
    group: 'Arms',
    cnName: '左外臂重钢防弹盾板',
    category: '前臂重型格挡护盾',
    material: '墨玉绿重钢 + 锻造古青铜脊条',
    mass: '34.5 吨',
    status: '护臂锁定',
    description:
      '安装于左前臂外侧的厚重战舰防弹格挡板，辅以古青铜加强脊与重枣红徽饰，兼顾近战格挡与捋须动作配重。',
    explodeOffset: [-2.45, -0.3, 0.78],
    bootOffset: [-3.8, -0.35, 0.95],
    bootWindow: [0.76, 0.85],
    focusCamera: { position: [-6.4, 4.8, 5.4], target: [-2.8, 4.2, 0.4] },
  },
  Weapon_R: {
    id: 'Weapon_R',
    group: 'Arms',
    cnName: '13.2m「青龙偃月重工热能大刀」',
    category: '1.32 倍身高重工主兵器',
    material: '八棱枪灰钢长柄 + 龙头古铜护手 + 冷钢热能弯月刃',
    mass: '68.0 吨',
    status: '热能刃口炽亮',
    description:
      '总长 13.20 单位的重工青龙偃月大刀：八棱重钢长柄、龙头青铜护手、冷钢弯月刀身、六孔刀背散热阵与炽橙等离子刃口。',
    explodeOffset: [2.45, -0.3, 0.78],
    bootOffset: [3.8, -0.35, 0.95],
    bootWindow: [0.77, 0.86],
    focusCamera: { position: [8.8, 8.2, 11.4], target: [2.4, 7.2, 0.8] },
  },

  // === 背部（重型背包 + 5 片三段及踝垂坠重装机械披风）===
  Back_Frame: {
    id: 'Back_Frame',
    group: 'Back',
    cnName: '双涡轮背包承重架与 5 片三段及踝重装机械披风',
    category: '及踝三段铰链战袍 / 动力挂载',
    material: '暗赤红外甲 + 墨玉绿内衬 + 古青铜下摆配重边',
    mass: '132.0 吨',
    status: '及踝垂坠随动在线',
    description:
      '背部一体式披风护领轭梁挂载 5 片三段铰链及踝重装长披风，上窄下宽梯形展开至脚踝上方，配古青铜重工配重边与防穿地随动解算。',
    explodeOffset: [0, 0.26, -1.25],
    bootOffset: [0, 0.65, -2.9],
    bootWindow: [0.82, 0.9],
    focusCamera: { position: [5.4, 5.2, -16.6], target: [0, 4.4, -1.5] },
  },
  Thruster_L: {
    id: 'Thruster_L',
    group: 'Back',
    cnName: '左流浪者式重型涡轮排气推进舱',
    category: '背部紧凑动力排气舱',
    material: '墨玉绿重钢舱体 + 枪灰斜置排气管',
    mass: '64.0 吨',
    status: '涡轮稳态怠速',
    description:
      '参考危险流浪者背部重工紧凑涡轮推进舱与斜置排气烟囱，提供腾空力劈华山时的瞬时矢量爆发推力。',
    explodeOffset: [-1.15, 0.45, -2.15],
    bootOffset: [-1.3, 0.75, -3.4],
    bootWindow: [0.84, 0.93],
    focusCamera: { position: [-4.2, 8.4, -8.5], target: [-1.1, 7.8, -1.5] },
  },
  Thruster_R: {
    id: 'Thruster_R',
    group: 'Back',
    cnName: '右流浪者式重型涡轮排气推进舱',
    category: '背部紧凑动力排气舱',
    material: '墨玉绿重钢舱体 + 枪灰斜置排气管',
    mass: '64.0 吨',
    status: '涡轮稳态怠速',
    description:
      '右侧对称重型涡轮排气推进舱与下拉瓦尔矢量喷口，隐藏于重装机械披风内侧稳定输出。',
    explodeOffset: [1.15, 0.45, -2.15],
    bootOffset: [1.3, 0.75, -3.4],
    bootWindow: [0.85, 0.94],
    focusCamera: { position: [4.2, 8.4, -8.5], target: [1.1, 7.8, -1.5] },
  },
  Cooling_System: {
    id: 'Cooling_System',
    group: 'Back',
    cnName: '中央脊柱散热系统',
    category: '热管理与排热阵列',
    material: '精磨金属高导热鳍片',
    mass: '32.6 吨',
    status: '核心温控正常',
    description:
      '夹设于双推进器正中的十层 CNC 金属散热鳍片与双纵置镀铬冷却导管，实时导出反应堆与推进器废热。',
    explodeOffset: [0, 0.96, -1.75],
    bootOffset: [0, 1.2, -3.1],
    bootWindow: [0.83, 0.92],
    focusCamera: { position: [1.7, 8.2, -5.9], target: [0, 7.95, -1.32] },
  },

  // === 下肢（占总高 54%，Y = 0.00 ~ 5.40）===
  Thigh_L: {
    id: 'Thigh_L',
    group: 'Legs',
    cnName: '左倒角大腿与髋部裙甲',
    category: '大腿重装承重段',
    material: '哑光深蓝灰烤漆 + 髋部倒角裙甲',
    mass: '116.0 吨',
    status: '承重稳定',
    description:
      '沿 6.5° 自然 A-Pose 轴线布置的粗壮倒角股甲，内部为高金属股骨柱与长程前内侧液压驱动缸。',
    explodeOffset: [-1.15, 0.16, 0.52],
    bootOffset: [-2.3, 0.55, 0.75],
    bootWindow: [0.36, 0.47],
    focusCamera: { position: [-4.8, 4.6, 5.8], target: [-0.95, 4.35, 0] },
  },
  Thigh_R: {
    id: 'Thigh_R',
    group: 'Legs',
    cnName: '右倒角大腿与髋部裙甲',
    category: '大腿重装承重段',
    material: '哑光深蓝灰烤漆 + 髋部倒角裙甲',
    mass: '116.0 吨',
    status: '承重稳定',
    description:
      '对称式右侧宽体大腿装甲与髋部侧裙甲，高效承托上半身自重并顺畅过渡至加大膝关节。',
    explodeOffset: [1.15, 0.16, 0.52],
    bootOffset: [2.3, 0.55, 0.75],
    bootWindow: [0.37, 0.48],
    focusCamera: { position: [4.8, 4.6, 5.8], target: [0.95, 4.35, 0] },
  },
  Knee_L: {
    id: 'Knee_L',
    group: 'Legs',
    cnName: '左加大破甲膝盾与大轴鼓',
    category: '膝部承重与防护',
    material: '双层倒角膝盾 + 高金属旋转轴鼓',
    mass: '48.6 吨',
    status: '扭矩 54.0 千牛·米',
    description:
      '加大双层前突攻城膝盾（顶部点缀小块安全橙），两侧完整暴露大型高金属旋转轴鼓与后膝双液压杆。',
    explodeOffset: [-0.9, -0.05, 1.25],
    bootOffset: [-1.8, 0.25, 1.6],
    bootWindow: [0.31, 0.42],
    focusCamera: { position: [-4.6, 3.5, 5.2], target: [-1.02, 3.32, 0.2] },
  },
  Knee_R: {
    id: 'Knee_R',
    group: 'Legs',
    cnName: '右加大破甲膝盾与大轴鼓',
    category: '膝部承重与防护',
    material: '双层倒角膝盾 + 高金属旋转轴鼓',
    mass: '48.6 吨',
    status: '扭矩 54.0 千牛·米',
    description:
      '左右对称的加大双层破甲膝盾与裸露旋转关节轴鼓，兼顾重型近战撞击与深蹲蓄力稳定性。',
    explodeOffset: [0.9, -0.05, 1.25],
    bootOffset: [1.8, 0.25, 1.6],
    bootWindow: [0.32, 0.43],
    focusCamera: { position: [4.6, 3.5, 5.2], target: [1.02, 3.32, 0.2] },
  },
  Shin_L: {
    id: 'Shin_L',
    group: 'Legs',
    cnName: '左修长倒梯形装甲小腿',
    category: '下肢拉长承重与推进',
    material: '哑光烤漆胫甲 + 双跟腱古铜液压',
    mass: '108.0 吨',
    status: '减震行程 100%',
    description:
      '拉长至 2.58 单位的修长倒梯形装甲小腿，显著优化整机腿身比例，后侧配备裸露高金属双跟腱粗液压缸。',
    explodeOffset: [-1.15, -0.18, 0.5],
    bootOffset: [-2.3, 0.32, 0.75],
    bootWindow: [0.26, 0.37],
    focusCamera: { position: [-5.0, 2.2, 5.6], target: [-1.16, 2.02, 0.05] },
  },
  Shin_R: {
    id: 'Shin_R',
    group: 'Legs',
    cnName: '右修长倒梯形装甲小腿',
    category: '下肢拉长承重与推进',
    material: '哑光烤漆胫甲 + 双跟腱古铜液压',
    mass: '108.0 吨',
    status: '减震行程 100%',
    description:
      '对称式右侧修长装甲小腿与侧翼旋转阻尼舱，将膝部与宽大战靴自然衔接。',
    explodeOffset: [1.15, -0.18, 0.5],
    bootOffset: [2.3, 0.32, 0.75],
    bootWindow: [0.27, 0.38],
    focusCamera: { position: [5.0, 2.2, 5.6], target: [1.16, 2.02, 0.05] },
  },
  Foot_L: {
    id: 'Foot_L',
    group: 'Legs',
    cnName: '左多段式宽大机械战靴',
    category: '接地稳态与锚固单元',
    material: '三面悬浮护踝 + 多段倒角重钢靴',
    mass: '78.5 吨',
    status: '接地锚定 Y=0.00',
    description:
      '多段式宽大接地战靴：三面悬浮倒角护踝、中央主楔甲与双侧稳态辅助趾甲、独立重钢后跟与平底磁锚（支持 360° 仰视）。',
    explodeOffset: [-1.0, -0.45, 0.72],
    bootOffset: [-0.55, 2.2, 0.45],
    bootWindow: [0.06, 0.17],
    focusCamera: { position: [-4.5, 1.1, 5.6], target: [-1.32, 0.45, 0.16] },
  },
  Foot_R: {
    id: 'Foot_R',
    group: 'Legs',
    cnName: '右多段式宽大机械战靴',
    category: '接地稳态与锚固单元',
    material: '三面悬浮护踝 + 多段倒角重钢靴',
    mass: '78.5 吨',
    status: '接地锚定 Y=0.00',
    description:
      '对称式右侧多段宽大机械战靴，自然 7° 外八字接地压强分散构型确保 1,850 吨重甲在开火后坐时稳如磐石。',
    explodeOffset: [1.0, -0.45, 0.72],
    bootOffset: [0.55, 2.2, 0.45],
    bootWindow: [0.08, 0.19],
    focusCamera: { position: [4.5, 1.1, 5.6], target: [1.32, 0.45, 0.16] },
  },
}

export const ALL_JGR_PART_IDS: JgrPartId[] = Object.keys(
  JGR_PART_CATALOG,
) as JgrPartId[]

export function isJgrPartId(value: string): value is JgrPartId {
  return value in JGR_PART_CATALOG
}
