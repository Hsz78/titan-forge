# 更新日志（CHANGELOG）

本文件记录 `titan-forge` 泰坦锻造平台的开发与变更历史。
格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循语义化版本。

## [Unreleased]

### 变更（Changed）— 2026-12-18
- **头部模块整体重写**（`headGeometry.ts`，仅改头部，不触碰躯干/肩甲/武器/动画）：
  - **头盔与面甲**：头部宽度收窄约 18%，压低墨绿眉檐；额檐下留窄缝阴影槽 + 狭长上挑炽金目镜；额心暗红菱形核心 + 单对纤细金色 V 型天线；重枣色立体 V 型口罩带中央鼻梁纵脊与散热斜缝。
  - **长髯重构**：取消下巴大金托，改为紧贴下颌底缘的极薄弧形暗金饰条；长髯改为 7 片窄柳叶金属髯片（`Shape + ExtrudeGeometry`，深乌黑拉丝暗钢新材质槽 `BEARD_STEEL`），三层错落叠压、扇形收拢聚合为单一尖梢，中段垂直垂落、梢端顺胸甲弧线微前扬；仅中央主髯附两条极细纵向暗金微纹。
  - **低矮头冠与强制镜像双翎**：单层流线暗金束发冠（高度约头盔 17%）嵌暗红棱柱；两侧主/副翎改为细长刀锋状丝带，右翼 `+X` 构建、左翼由 `scale.x = -1` 镜像并开启 `DoubleSide`，确保左右 100% 对称。
  - 新增 `BEARD_LENGTH_SCALES` / `BEARD_WIDTH_SCALES` / `BEARD_FAN_ANGLES` 供 `MechModel` 与 `headPreview` 共用；更新 `head-detail / crown-detail / beard-detail` 展示截图。

### 变更（Changed）— 2026-12-15
- **左肩青龙肩甲重构**：新增 `dragonReliefGeometry.ts`「青龙吞肩」立体浮雕护肩——楔形龙首、后掠龙角、交错獠牙、熔岩红口腔格栅与金焰鳍，叠层沿法线拉开杜绝 Z-fighting，所有饰件根部埋入颅骨/肩甲本体。
- **青龙偃月刀升级**：刀身改为 `THREE.Shape` 贝塞尔轮廓 + 挤出重构，加入开刃楔形收薄、刃口包边亮带、血槽与吞口龙首角牙细节，长宽比更修长锋利。
- **头部整体重构**（`headGeometry.ts`）：多面斜切重工战盔、立体折面重枣面甲、狭长丹凤眼目镜 + 眉心暗红传感器；多层阶梯暗金束发冠与 `CatmullRomCurve3` 后掠凤翅双翎；下颌束髯托 + 7 绺聚拢曲线机械长髯，清除颈部周围零散金色小块与飘带。
- 新增头部 / 单件零件隔离开关预览入口（`headpreview.html`、`preview.html`、`src/dev/`）。
- 项目展示优化：重写中英双语 README（含转台 GIF、主界面与细节截图）、新增 MIT LICENSE、统一界面机体编号为 `GY-001`；新增可选 GitHub Actions 手动部署 GitHub Pages 工作流，并以生产构建发布在线体验站点。

### 计划中
- 补充更多机体型号与总成模块。
- 增加移动端/低配设备的画质降级策略。

## [0.1.0] - 2026-12-09

### 新增（Added）
- 搭建 **React 19 + TypeScript + Three.js（React Three Fiber / Drei + BVH）** 工程骨架，基于 Vite 构建。
- 实装首台机体 **JGR-001 IRON WALL（铁壁 · 重型近战突击型）**，严格参照八宫格概念设定图纸重构。
- 建立 6 大总成 × 29 独立模块的工程参数目录（`src/data/jgr001Catalog.ts`）。
- 实现硬表面造型库、多截面放样母模与 29 模块写实造型（`jaegerGeometries.ts`、`cadGeometry.ts`）。
- 实现多材质组刚体网格合并引擎，全机由 300+ 子网格合并为 **36 个多材质组 Mesh**（`meshBuilder.ts` / `RigidPartBuilder`）。
- 实现四通道耦合轧制装甲钢 / 斑驳橙漆 PBR 材质与 O(1) 高亮调色板（`jaegerMaterials.ts`）。
- 实现同步烘焙高反差工业金属 PMREM 反射环境（`studioEnv.ts`）。
- 实现《环太平洋 1》破碎穹顶风格 7 段硬切吊装运镜与 13 机位云台预设（`assemblyConfig.ts`、`MechModel.tsx`）。
- 实现零回流精密工程 HUD 主控台：FPS/ms 遥测、武器切换、内构透视/拓扑线框/爆炸拆解、检视抽屉与显隐树（`App.tsx`、`BootOverlay.tsx`、`index.css`）。
- 提供 Blender 4.x 29 部件自动化建模/减面/GLB 导出脚本（`scripts/blender_jgr001_pipeline.py`）。

### 变更（Changed）
- 首帧 GPU 着色器与 VAO 预编译（`gl.compile`），消除拼装运镜途中的惰性编译卡顿。
- 悬停/选中高亮改为共享材质数组引用直换，进度轨改用 `transform: scaleX()`，移除 `backdrop-filter: blur()`。

### 性能（Performance）
- Draw Call 与矩阵更新开销降低近 **88%**。
- 开机运镜期间关闭指针 Raycast（0.00ms），主控台单次悬停射线检测耗时 `< 0.04ms`。
- 目标帧率 120 FPS。

### 工程（Chore）
- 初始化 Git 仓库，添加 `.gitignore`（排除 `node_modules`、`dist`、`*.log`）。
- 完成首次提交并以 **公开仓库** 形式发布至 GitHub：<https://github.com/Hsz78/titan-forge>。
