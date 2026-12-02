# 照片检测与处理动效说明

| 字段 | 内容 |
| --- | --- |
| 生效日期 | 2026-12-02 |
| 对应原型版本 | `12.2-1`（标签 `prototype/2026/12.2-1`） |
| 适用范围 | 知拍产品、设计与 iOS / Android / 鸿蒙三端研发 |
| 源码依据 | [`src/components/PhotoProcessingEffect.jsx`](../../src/components/PhotoProcessingEffect.jsx)、[`src/components/photo-processing.js`](../../src/components/photo-processing.js)、[`src/styles/photo-processing.css`](../../src/styles/photo-processing.css) |

## 一、设计目标与边界

照片检测与处理动效只服务一个事实：**正在对当前照片做检测或处理**。照片始终是界面主角，动效必须紧贴照片本身，不额外制造第二套进度叙事。

设计目标：

- 让用户一眼看出“这张照片正在被处理”，同时看清照片内容本身。
- 处理结束时以平滑合焦回到清晰，避免生硬跳变或残留模糊。
- 动效节奏与真实处理时长解耦，既不做虚假进度，也不人为拉长等待。

明确边界：

- 不使用整块深色遮罩覆盖照片，不使用位于页面中央的转圈加载。
- 不展示编造百分比的虚假进度条。
- 不人为延长真实处理时长。
- 不改动现有检测门禁、失败抽屉、重试恢复与交易保护流程；动效只是叠加在既有流程之上的视觉层。

## 二、适用范围与调用入口

当前共 **5 处业务入口**，覆盖 **7 个容器选择器**。动效仅在业务处于检测或处理阶段时启动。

| 业务入口 | 覆盖容器选择器 | 触发场景 |
| --- | --- | --- |
| 个人证件照检测与制作 | `.camera-task-thumbnail`（检测抽屉缩略图）、`.capture-confirm-photo`（拍摄确认）、`.camera-result-photo`（制作/编辑结果） | 检测中、制作中 |
| 通用选图预览 | `.photo-selection-current`（当前选图预览） | 选图后处理或校验中 |
| 六项常用工具工作页 | `.tool-image-stage`（内层图片由 `.tool-image-frame > img` 承载） | 精修、换装、更换背景、裁剪、格式转换、修改大小处理中 |
| 照片冲印固定比例裁剪 | `.print-crop-frame` | 5∶7 自动适配与手动裁剪处理中 |
| 专项采集制作中 | `.collection-task-photo` | 任务照片制作或上传处理中 |

不启动动效的边界（业务处于下列状态时不渲染、不播放）：

- 付款、支付结果查询与原单恢复。
- 保存到设备、写入卡片、下载交付与失败重试保存。
- 静态照片加载、列表与宫格浏览、页面切换与返回。
- 任何未经业务判定为“正在检测或处理”的展示态。

## 三、核心动效拆解与精确参数

### 1. 光学寻焦微糊来回渐变（`photo-focus-hunt`）

照片在检测或处理期间做“微糊 ↔ 稍清晰”的呼吸式来回渐变，模拟镜头寻焦。

- 周期：`1.65s`
- 缓动：`cubic-bezier(0.42, 0, 0.22, 1)`
- 播放：`infinite`
- 关键帧：

| 进度 | 取值 |
| --- | --- |
| `0%` | `filter: blur(4.4px) saturate(0.95)` |
| `44%` | `filter: blur(1.4px) saturate(0.99)` |
| `74%` | `filter: blur(3.6px) saturate(0.96)` |
| `100%` | `filter: blur(4.4px) saturate(0.95)` |

- 施加方式：通过 CSS `:has(> .photo-processing-effect)` 选中承载照片的容器，只对照片 `img` 生效（`will-change: filter`）。
- 只改 `filter`，**不修改 `transform`**，因此冲印裁剪等依赖几何坐标的场景不受影响，裁剪框与照片对位稳定。

### 2. 处理完毕平滑合焦清晰

检测或处理结束（成功、失败或取消）时卸载 `.photo-processing-effect`，照片由“当前微糊”平滑过渡到锐利清晰。

- 过渡属性：`filter`
- 时长：`480ms`
- 缓动：`cubic-bezier(0.16, 1, 0.3, 1)`
- 终点：`blur(0px)`（清晰），无残影、无跳变。
- 该过渡常驻于 7 个选择器的 `> img` 以及 `.tool-image-stage > .tool-image-frame > img`，因此无论以哪种方式结束，收束都走同一曲线。

### 3. 青白流星贴边滑行（SVG 矢量轨道）

流星沿**真实可见照片边界**滑行，而不是沿容器外框。

**可见边界跟随**

- `visiblePhotoBounds` 结合 `object-fit`、`object-position`、`naturalWidth`、`naturalHeight` 与父容器矩形，计算真实可见照片交集；`contain` 留白与裁剪框外区域不参与。
- 通过 `ResizeObserver`（观察容器与图片）、图片 `load` / `error` 事件及窗口 `resize` 动态更新；图片未 `complete` 时先不绘制。
- 尺寸换算为容器百分比：宽 `Math.round(frameRect.width * bounds.width / 100)`，高同理；宽、高均保底 `24px`。
- 圆角：`Math.min(Math.max(parseFloat(borderRadius) || 8, 8), Math.min(width, height) / 4)`。
- 外扩 `PAD = 4px`：SVG `viewBox` 为 `0 0 width + 8 height + 8`，轨道矩形以 `PAD` 内缩，防止头部光晕被裁切。

**轨道与运行参数**

| 参数 | 取值 |
| --- | --- |
| 标准化路径 | `pathLength="1000"` |
| 轨道动画 | `photo-comet-orbit`，`2.2s linear infinite` |
| 位移 | `stroke-dashoffset: 0 → -1000` |
| 静态底轨 | `.photo-comet-track`，`rgba(125, 211, 252, 0.16)`，`stroke-width: 1` |
| 头部发光 | 滤镜 `#zhipaiCometGlow`，`feGaussianBlur stdDeviation="2.2"` 与 `SourceGraphic` 合并 |

**主流星层 `MAIN_COMET_LAYERS`（7 层，从尖细长尾到亮白发光头部）**

| # | length | dash | width | stroke | cap | delay |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 210 | `210 790` | 0.7 | `rgba(56, 189, 248, 0.22)` | butt | `-1.738s` |
| 2 | 155 | `155 845` | 1.1 | `rgba(34, 211, 238, 0.4)` | round | `-1.859s` |
| 3 | 105 | `105 895` | 1.6 | `rgba(34, 211, 238, 0.66)` | round | `-1.969s` |
| 4 | 60 | `60 940` | 2.15 | `rgba(125, 211, 252, 0.88)` | round | `-2.068s` |
| 5 | 26 | `26 974` | 2.65 | `#E0F2FE` | round | `-2.1428s` |
| 6 | 10 | `10 990` | 3.4 | `rgba(56, 189, 248, 0.85)` | round（发光） | `-2.178s` |
| 7 | 5 | `5 995` | 2.8 | `#FFFFFF` | round | `-2.189s` |

**伴随流星层 `SECONDARY_COMET_LAYERS`（4 层，对角错相，容器 `opacity: 0.55`）**

| # | length | dash | width | stroke | cap | delay |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 125 | `125 875` | 1.4 | `rgba(34, 211, 238, 0.4)` | round | `-3.025s` |
| 2 | 66 | `66 934` | 1.9 | `rgba(125, 211, 252, 0.66)` | round | `-3.1548s` |
| 3 | 24 | `24 976` | 2.4 | `#E0F2FE` | round | `-3.2472s` |
| 4 | 6 | `6 994` | 2.6 | `#FFFFFF` | round | `-3.2868s` |

### 4. 外置状态文字

`PhotoProcessingStatus` 将状态文案置于照片**下方**，不压住照片主体。

- 字号：`12px`，行高 `1.6`，居中。
- 颜色：辅助色 `var(--ui-muted)`。
- 语义：`role="status"` + `aria-live="polite"`，读屏可获知当前处理状态。

## 四、无障碍与减弱动态降级

系统开启 `prefers-reduced-motion: reduce` 时：

- 关闭模糊寻焦波动（`:has(> .photo-processing-effect) > img` 的 `animation: none`、`filter: none`）。
- 关闭滑动彗尾（`.photo-comet-tail` 的 `animation: none`、`display: none`）。
- 照片保持清晰，并以 `opacity: 0.9` 作为轻量状态提示。
- 保留静态浅青底轨与照片下方的状态文字，信息不丢失。

## 五、三端原生（iOS / Android / 鸿蒙）还原要点

三端按各自原生能力等价实现即可，**不强求照搬 Web 的 SVG 与 CSS 写法**（可用原生图层、着色器、`CADisplayLink`、`Choreographer`、鸿蒙动画系统等）。

三端必须一致的视觉与行为标准：

- **紧贴真实照片可见边**：流星沿 `object-fit` / 裁剪后实际可见的照片边界滑行，`contain` 留白与裁剪框外不被纳入。
- **寻焦来回微糊**：检测/处理期间做周期 `1.65s` 的微糊 ↔ 稍清晰来回渐变，仅影响照片本身。
- **结束平滑清晰**：成功、失败或取消后，以约 `480ms` 的柔和曲线从当前微糊还原到清晰，无残影、无跳变。
- **头部亮白青光晕向后收尖的绕边流星**：多层叠加，头亮尾淡，为主流星加对角错相的伴随流星。
- **失败/取消即时停止**：结束状态立即撤掉动效并恢复清晰。
- **减弱动态降级**：系统开启减少动态效果时关闭模糊波动与滑动彗尾，保留静态细边与状态文字。

禁用项：

- 不得以整块深色遮罩或页面中央转圈替代本动效。
- 不得展示编造百分比的虚假进度条。
- 不得为动效好看而人为延长真实处理时长。
- 不得以动效改写检测门禁、失败抽屉、重试恢复或交易保护逻辑。

## 六、源码定位、验证范围与待验收项

源码与测试：

- [PhotoProcessingEffect.jsx](../../src/components/PhotoProcessingEffect.jsx)
- [photo-processing.js](../../src/components/photo-processing.js)
- [photo-processing.css](../../src/styles/photo-processing.css)
- [photo-processing-lifecycle.test.mjs](../../tests/photo-processing-lifecycle.test.mjs)
- [photo-processing.test.mjs](../../tests/photo-processing.test.mjs)

已完成并记录：

- 源码：动效组件、可见边界计算与样式已落地于上述文件。
- 单测：`tests/photo-processing-lifecycle.test.mjs` 与 `tests/photo-processing.test.mjs` 共 12 项通过。
- 构建：全量 `npm test` 与 `npm run build` 生产构建通过。
- 规范静态检查：Impeccable 对 `PhotoProcessingEffect.jsx` 与 `photo-processing.css` 为 0 error、0 warning（仅 3 条新增青白流星色值 advisory）。

待人工验收：

- 浏览器与真机上的实际画面观感、流星贴合精度与绕边速度。
- 清晰还原的节奏与收束是否自然。
- 减弱动态模式下的降级表现。
- iOS / Android / 鸿蒙三端原生还原效果。
