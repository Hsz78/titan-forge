<div align="center">

# 泰坦锻造 · GY-001「武圣 · 关羽」

**TITAN FORGE — 重工机甲数字孪生与工程整备平台**

React 19 · TypeScript · Three.js（React Three Fiber / Drei / BVH）· Vite

[![在线体验](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-%E7%AB%8B%E5%8D%B3%E8%BF%9B%E5%85%A5-1b332a?style=for-the-badge)](https://wusheng-mecha.app.workbuddy.host/?sharecode=JA57CT7VSH)
[![License](https://img.shields.io/badge/License-MIT-c8a35a?style=for-the-badge)](./LICENSE)
[![React](https://img.shields.io/badge/React-19-20232a?style=for-the-badge&logo=react&logoColor=61dafb)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-r187-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)

[**🚀 在线体验**](https://wusheng-mecha.app.workbuddy.host/?sharecode=JA57CT7VSH) · [更新日志](./CHANGELOG.md) · [问题反馈](https://github.com/Hsz78/titan-forge/issues)

</div>

![GY-001「武圣 · 关羽」360° 转台](./docs/screenshots/turntable.gif)

> **纯程序化建模**：全机不使用任何外部 3D 模型或贴图文件——装甲、青龙龙首、偃月刀、头冠、机械长髯、材质贴图与反射环境全部由 TypeScript + Three.js 代码实时生成。

---

## 项目简介

**GY-001「武圣 · 关羽」** 是一台 22.5 米级重工近战机甲，将关圣帝君的武圣意象与《环太平洋》式重工业机甲语言结合：墨玉绿轧制装甲、鎏金盘龙肩甲、太极八卦炉芯、13.2 米青龙偃月刀，以及重新设计的重工战盔、重枣面甲、束发金冠、后掠凤翅双翎与七绺机械长髯。

平台提供完整的**数字孪生整备体验**：

- 7 段《环太平洋》风格吊装开机运镜（可随时「跳过整备」直接进入）；
- 29 个独立模块的工程档案、悬停高亮、爆炸拆解、内构透视与拓扑线框；
- 13 个精确校准机位（全景 7 机位 + 6 大总成特写）；
- 4 套传统武术动作演示：**立刀捋须 · 抱拳礼 · 拖刀回马斩 · 力劈华山**，含真实双手持握的春秋大刀解析 IK 与二级柔性运动。

<p align="center">
  <img src="./docs/screenshots/ui-console.png" alt="工程主控台界面" width="100%" />
</p>

<details>
<summary><b>English Overview</b> (click to expand)</summary>

**GY-001 "Wusheng"** is a fully procedural 22.5 m Guan Yu–inspired heavy mecha built with **React 19 + TypeScript + Three.js (React Three Fiber)**. Every armor plate, dragon head, guandao blade, crown feather, mechanical beard strand, PBR texture and studio environment map is generated in code — no external 3D assets.

Highlights: cinematic 7-stage assembly intro, 29 inspectable modules with exploded/cutaway/wireframe views, 13 camera presets, and 4 martial-arts action showcases driven by analytic two-bone arm IK and spring-damped secondary motion. Try it live: [online demo](https://wusheng-mecha.app.workbuddy.host/?sharecode=JA57CT7VSH).

</details>

---

## 快速开始

> 需要 Node.js 20.19+（推荐 22 LTS）。

```bash
git clone https://github.com/Hsz78/titan-forge.git
cd titan-forge
npm install
npm run dev      # 打开 http://localhost:5173
```

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动本地开发服务器（HMR） |
| `npm run build` | 严格类型检查（`tsc -b`）+ Vite 生产构建 |
| `npm run preview` | 本地预览生产构建 |
| `npm run lint` | ESLint 规范检查 |

---

## 操作指南

| 操作 | 说明 |
| --- | --- |
| 鼠标左键拖拽 / 滚轮 / 右键 | 旋转、缩放、平移视角（OrbitControls） |
| **跳过整备** | 跳过开机吊装运镜，直接进入主控台 |
| 顶部工具栏 | 内构透视 · 拓扑线框 · 爆炸拆解 · 自动巡检 · 一键复位 · 重播整备 |
| 右侧「结构检视器」 | 点选 3D 机甲模块或列表查阅 29 份工程档案；切换「总成显隐树」逐组显隐；支持收起面板 |
| 右侧「全景云台机位」 | 13 个机位：正面 / 左前 45° / 背面 / 左右侧 / 右后 45° / 仰视 + 武圣头盔 / 机械八卦炉 / 青龙龙首肩 / 青龙大刀 / 及踝披风 / 战裙重靴 |
| 底部招式胶囊 | 立刀捋须 · 抱拳礼 · 拖刀回马斩 · 力劈华山；另有「武圣头盔 / 核心特写 / 重置视角」 |
| 悬停机甲 | 零重渲染 DOM 提示卡实时显示模块编号、重量与名称 |

---

## 造型与功能亮点

### 左肩「青龙吞肩」立体浮雕护肩

- 新增 `src/utils/dragonReliefGeometry.ts`：楔形龙首颅骨 + 眉脊、张口下颌、交错獠牙、后掠龙角与龙须、熔岩红口腔格栅及金焰状鳍片；
- 全部叠层饰件沿法线拉开间距并埋根入颅骨/肩甲本体，消除 Z-fighting 与悬空脱模；龙首与肩甲弧面咬合，龙颈向后盘入肩甲。

### 13.2m 青龙偃月刀

- 刀身改为 `THREE.Shape` 贝塞尔轮廓 + 挤出重构，长宽比更修长锋利；
- 增加开刃楔形收薄、刃口包边亮带、血槽与刀背倒刺，吞口处装饰龙首角牙；
- 配合 `guandaoKinematics.ts` 的武器优先持握解算与 `martialArtsRig.ts` 的双手合握动作，「拖刀回马斩」与「力劈华山」全程双手锁柄。

### 头部、面甲与凤翅双翎

<p align="center">
  <img src="./docs/screenshots/head-detail.png" alt="头部面甲细节" width="48%" />
  <img src="./docs/screenshots/crown-detail.png" alt="束发冠与凤翅双翎" width="48%" />
</p>

- 新增 `src/utils/headGeometry.ts`：多面斜切重工战盔、深邃眉檐与厚眉骨护板、立体折面重枣色面甲（中央 V 型纵脊 + 侧翼散热缝）；
- 狭长上挑的丹凤眼目镜（琥珀橙自发光）嵌于暗钢眼眶；眉心为斜切古铜金菱形框 + 暗红光学传感器 + 竖向细缝光源；
- 头顶为多层阶梯式暗金束发冠（内收束腰、外翻冠檐、多向镂空槽），冠顶嵌墨绿多面晶核；
- 删除旧直刺天线，改为机械铰链座 + `CatmullRomCurve3` 扫掠生成的后掠反曲凤翅双翎：每侧主刀翎 + 副羽 + 暗钢覆羽三片叠层，根粗尾尖。

### 七绺重工机械长髯

<p align="center">
  <img src="./docs/screenshots/beard-detail.png" alt="机械长髯细节" width="48%" />
  <img src="./docs/screenshots/action-cleave.png" alt="力劈华山动作演示" width="48%" />
</p>

- 下颌束髯托改为暗古铜金梯形托座，带横向压条与五枚铆钉，所有髯束根部向上埋入托座；
- 7 绺髯束以 `CatmullRomCurve3` 三维微曲路径放样，六边形截面 + 沿长度变化的叠甲节纹，中长翼短呈倒三角轮廓，先顺下颌前弧垂落、末段微向外扬；
- 仅最外侧两束点缀极细暗金箍环，颈部周围原零散金块与飘带已清除。

### 动作与交互系统

- **武器优先 + 双臂二连杆解析 IK**（`guandaoKinematics.ts`）：左右手分别锁合刀柄前后把位，误差 < 0.001，配合「沉肩坠肘」极向量；
- **四套动作编排**（`martialArtsRig.ts`）：基于弹簧阻尼的多阶段姿态过渡（`STANCE_BASE` / `SALUTE_STAGES` / `DRAG_SLASH_STAGES` / `CLEAVE_STAGES`）；
- **二级柔性运动**：5 片三段及踝披风、机械长髯、凤翅双翎随身体转动产生惯性摆动，披风按腿部/裙甲姿态自适应抬升避免穿模。

---

## 工程与性能

| 模块 | 说明 |
| --- | --- |
| `src/utils/meshBuilder.ts` | `RigidPartBuilder` 多材质槽刚体几何合并、38° 折痕硬表面法线、腔体 AO 顶点色烘焙 |
| `src/utils/jaegerMaterials.ts` | 程序化四通道轧制装甲钢 PBR（法线/粗糙度/斑驳漆面）+ O(1) 共享材质数组高亮 |
| `src/utils/studioEnv.ts` | 同步烘焙高反差工业金属 PMREM 反射棚与纯白精检背景 |
| `src/components/MechModel.tsx` | R3F 场景、首帧 `gl.compile` 预编译、BVH 加速点选、镜头机位与动作驱动 |
| `src/App.tsx` | 零重渲染 DOM Ref HUD（悬停卡 / 遥测 / 招式卡），`scaleX` GPU 进度轨 |
| `src/dev/` | 隔离预览入口：`/headpreview.html` 多机位头部检视；`/preview.html?part=dragon&view=iso` 单件零件预览 |

**部署**：在线体验站点由生产构建（`dist/`）静态托管发布。仓库同时提供可选的 GitHub Pages 工作流 `.github/workflows/deploy-pages.yml`：在仓库 **Settings → Pages → Build and deployment** 将 Source 设为 **GitHub Actions**，并在 Actions 页手动运行 **Deploy to GitHub Pages** 即可发布到 `https://hsz78.github.io/titan-forge/`（构建时通过 `VITE_BASE=titan-forge` 注入子路径；本地构建默认使用根路径 `/`）。

---

## 目录结构

```text
titan-forge/
├── .github/workflows/deploy-pages.yml   # 可选：手动构建并部署 GitHub Pages
├── docs/screenshots/                    # README 展示截图与 360° 转台 GIF
├── public/                              # favicon / 图标 / 模型资源目录
├── scripts/                             # Blender 4.x 部件导出脚本
├── src/
│   ├── components/
│   │   ├── BootOverlay.tsx              # 吊装开机分镜遥测 HUD 与指挥官签收
│   │   └── MechModel.tsx                # 合并网格场景、BVH 点选、运镜与动作驱动
│   ├── data/jgr001Catalog.ts            # 6 大总成 × 29 模块工程档案与动作配置
│   ├── dev/                             # 头部 / 单件零件隔离预览入口
│   ├── utils/
│   │   ├── cadGeometry.ts               # 多截面硬表面放样母模工具
│   │   ├── dragonReliefGeometry.ts      # 左肩「青龙吞肩」立体浮雕护肩
│   │   ├── emblemGeometries.ts          # 八卦炉芯、肩徽与徽记几何
│   │   ├── guandaoKinematics.ts         # 青龙偃月刀持握解算与双臂解析 IK
│   │   ├── headGeometry.ts              # 战盔 / 面甲 / 束发冠 / 凤翅双翎 / 机械长髯
│   │   ├── jaegerGeometries.ts          # GY-001 全机 29 模块硬表面造型库
│   │   ├── jaegerMaterials.ts           # PBR 材质与 O(1) 高亮调色板
│   │   ├── martialArtsRig.ts            # 武术动作阶段与柔性二级运动
│   │   ├── meshBuilder.ts               # 几何合并、折痕法线、AO 与材质槽
│   │   └── studioEnv.ts                 # 工业金属 PMREM 反射环境
│   ├── App.tsx                          # 主控台界面与交互
│   ├── assemblyConfig.ts                # 13 机位与吊装时间轴配置
│   ├── index.css                        # 精密仪器风格 UI 样式
│   └── main.tsx                         # 应用入口
├── index.html
├── headpreview.html / preview.html      # 预览页入口
├── CHANGELOG.md
└── LICENSE
```

---

## 更新记录

完整的版本变更见 [CHANGELOG.md](./CHANGELOG.md)。最近一次更新（2026-12-15）重构了左肩青龙肩甲、青龙偃月刀、头部面甲/头冠双翎与机械长髯，并新增头部与单件预览入口。

## License

[MIT](./LICENSE) © 2026 Hsz78
