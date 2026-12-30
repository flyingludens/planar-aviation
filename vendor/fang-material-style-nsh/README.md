# nsh —— Native Shell 实现层

[Native Shell](https://nsh.dev)（nsh）是 longbridge 的 Rust 原生 UI 框架，不是 WebView：TSX 跑在 QuickJS 里，渲染走 AppKit / Win32 的原生视图，没有 DOM、没有 CSS、没有自定义元素。nsh 也支持 Web 目标，同一份 TSX 可以打成浏览器里的 HTML/CSS 页面。

本目录是 fang-material-style 的 nsh 平台实现，与 `web/` 同一套语义的另一面。

- 组件：`nsh/components/*.tsx`，一个组件一个文件，名字是 `Fd*`（`<fd-*>` 标签在 nsh 里不存在）。
- 令牌真源：深色基础令牌在 [tokens/fd-tokens.json](../tokens/fd-tokens.json)（全部 `fd-` 命名，由 `tools/gen-fd-tokens.mjs` 统一收归生成）；浅色覆盖在 [tokens/nsh-light.mjs](../tokens/nsh-light.mjs)。`nsh/theme.json` 按 NSH 官方格式输出 `cssVars.light` / `cssVars.dark` 成对主题，同时包含 `fd-*` 兼容令牌与官方语义角色（background、foreground、card、popover、muted、primary、secondary、accent、destructive、border、input、ring、success、warning、info 等）；`motion.generated.ts` 与主题由 `tools/gen-nsh-theme.mjs` 同源生成。改令牌先改上游并跑 `npm run gen:fd-tokens && npm run gen:nsh-theme`，`check-nsh-theme` 校验同步。
- 用法（nshm 模块）：模块描述在 `nsh/nsh.json`（包名 `fang-material-style-nsh`）。在应用根执行 `nsh add --path …/fang-material-style/nsh`，应用 `nsh.json` 的 `"theme"` 指向 `…/nsh/theme.json`，然后 `import { FdButton } from "fang-material-style-nsh"`；Lucide 图标随模块文件一起打包。
- 只使用 nsh 里存在的原语：`View / Text / Scroll / Image` 来自 `nsh`，`Input` 与交互控件（`Button / Dialog / Sheet / Select / Switch / Progress / Tabs / Tab`）来自 `nsh/base`。`--fd-*` CSS 变量、`@material/web`、`lit` 在这里不存在。
- 组件样式只读 `fd-*` 令牌（CSS 变量 `--fd-*`、色类 `*-fd-color-*` / `*-fd-state-*`、`token("fd-*")`）与主题语义角色，不写 `md-*` 令牌、裸色值或 Tailwind 调色板类；`nsh/base` 的行为原语由对应的 `Fd*` 组件封装（`Select` 只在 `select.tsx`，`Dialog` 只在 `dialog.tsx`；`Button` 可被按钮、筛选片、分段项、清单行、侧栏项和文件选择器等 UI 组件封装）。所有可交互控件具备 `focus-visible` 焦点环、`active` 按下反馈、禁用与触摸热区。
- 图标用 Lucide 官方 SVG（`nsh/components/icons/`，ISC 许可，附 LICENSE），不用 View 手画。
- 包入口唯一指向 `nsh/components/index.ts`（无 `nsh/index.ts` 中转层）；31 个 `Fd*` 基础组件、5 个页面布局模板（源码在 `nsh/templates/`，由主入口统一 re-export）与其 `FdXxxProps` 接口、联合类型全部在这里显式导出。每个公开 prop 都有 JSDoc；带参数的事件回调统一传单个对象（如 `onValueChange({ value })`、`onOpenChange({ open })`、`onQueryChange({ query })`）。

## 组件（31 个基础组件）

- 按钮与输入：`FdButton`、`FdIcon`（内置 Lucide 单色 SVG 图标，传 `label` 有语义、不传则按装饰隐藏）、`FdSegmented`、`FdTextField`、`FdField`、`FdSelect`、`FdSwitch`、`FdFormField`、`FdChip`
- 表面与排版：`FdShell`、`FdAppbar`、`FdStatusbar`、`FdCard`、`FdSection`、`FdRow`（含可选 `description` 副说明）、`FdActions`、`FdNote`、`FdState`、`FdSplit`、`FdList`、`FdListRow`（`leading` 槽、`meta` 支持字符串或 JSX 控件）、`FdBadge`、`FdProgress`、`FdToolbar`
- 导航与页签：`FdSidebar`（200 宽胶囊导航）、`FdTabs`（不等宽页签，`options`/`label` 契约，横向/竖向、下划线/pill 指示条由底层原生跟随）
- 弹层与文件：`FdDialog`、`FdDrawer`（`side`: right / left / top / bottom，含固定底部 `actions` 槽）、`FdSaveDialog`、`FdFilePicker`
- 浮层消息：`FdMessage`（`position: fixed` 脱离文档流，`open` 受控、`tone` 为 `neutral | positive | negative`，语义只换字色、不推挤任何元素；关闭计时交给调用方）

前 21 件中 `FdButton` 对应 web 直接用的官方 `md-*-button`，其余 20 件与 `web/fd-components/` 同名能力对应；后加的 9 件来自其它使用方项目重复手写证据（完整来源与 Props 见 [STYLE_SPEC.md](../STYLE_SPEC.md) 文末 §7）。

## 页面布局模板（5 个，`nsh/templates/`）

直接从包主入口 import 就生成规范页面骨架（固定区/滚动区/动作位置/状态条已排好）：
`FdPanelPage`（顶栏+工具条+主区+可选 dock+状态条）、`FdSidebarPage`（左侧 200 导航+右侧详情头与滚动区）、`FdMasterDetailPage`（主从双栏，`side="left"` 左列表右详情或 `side="right"` 右检查栏，可选 `listHeader` 搜索头）、`FdFormWindowPage`（独立表单窗口：固定标题栏+滚动表单+固定贴底左右动作区）、`FdFormDialog`（表单弹窗：左辅助/右取消确认固定底栏、`busy` 防重、错误槽）。

模板传了 `testID` 时，内部关键区域按 `${testID}Appbar` / `${testID}Toolbar` / `${testID}Body` / `${testID}Statusbar` 等规则派生子 `testID`（`FdFormDialog` 派生 `${testID}Cancel`、`${testID}Submit`）。`nsh/templates/` 与 `nsh/components/` 一样受 `check-nsh-layer`、`check-nsh-typography`、`check-nsh-naming` 扫描。

## 平台映射约定

- 插槽变 props：web 的命名槽在 nsh 里是 props（`actions` / `footer` / `detail` / `list`）。
- 事件变 `onXxx` 回调，值为受控（与现有 nsh 组件一致）。
- 不照搬 DOM 专属属性（`name`、`spellcheck`、`type` 等）。`FdTextField` 暴露的是 nsh 的输入能力：`readOnly`、`autoFocus`、`maxLength`、`password`、`keyboardType`、`invalid`、`onSubmit`、`onKeyPress`、`variant`、`compact`。
- 选项契约统一：`FdSelect`、`FdSegmented`、`FdTabs` 的选项列表 prop 都叫 `options`，选项文字字段都叫 `label`（`FdSelect` 内部把 `label`/`group` 映射成 `nsh/base` 的 `title`/`group`）。
- `FdSegmented` 的选中态是一颗绝对定位的滑块（默认 `testID` 为 `${testID}Indicator`，也可由 `indicatorTestID` 指定），切档时用 `ref.animateLayout(FD_STATE_SLIDE)` 平滑改变滑块的横坐标与宽度（120ms、motion.json 标准曲线），各档字色同时渐变。滑块节点常驻挂载、只改 `style`；不能放进条件子分支或返回 JSX 的子函数里，否则 nsh 会重建节点导致动画丢失。
- `FdSaveDialog` / `FdFilePicker` 的全部文案由调用方传入（与 web 一致）；`FdDialog` / `FdDrawer` 的关闭文案默认“关闭”，可用 `closeLabel` 覆盖。
- 不退场属性：web 的 `closing` 是消费方管理的退场态；nsh 的 `Dialog` / `Sheet` 自己负责出入场动画。

## 字阶、颜色与布局稳定

- 黑白钉纯：黑用纯黑 `#000000`（`fd-color-background` / `fd-color-surface`），白用纯白 `#ffffff`（`fd-color-on-surface` 等全部浅色前景角色，值取 MD 的纯白 `onError` 角色而非近白 `#f2f2f3`）；中性状态叠底与发丝边框的透明度也统一基于纯白计算，门禁禁止任何 `#f2f2f3` 混入。

- 按钮文字颜色与选中态不用主题色做文字色：原本用 `text-fd-color-primary` 作文字色的 `text`/`outlined` 版式改为白墨 `fd-color-on-surface`（纯白）；原本文字就不是主题色的版式（`filled` 的 `on-primary` 白字、`tonal` 的浅字）和按钮容器底色保持原样不动；选中态底色保持中性色。门禁禁止组件文字类 `text-fd-color-primary` 与 `selected:*primary` 类。

- 每个 `<Text>` 必须写同一角色 `R` 的完整四件套：`text-(length:--fd-type-R)`、`leading-(--fd-type-R-line-height)`、`tracking-(--fd-type-R-tracking)` 与 `fontWeight: token("fd-type-R-weight")`（`R` 只能是 4 档之一：`caption`/`body`/`label`/`title`），颜色只用主题角色类（不写调色板色类或 `leading-*` 默认行高刻度）。`npm run check:nsh-typography` 静态扫全部源码，`gallery/Typography.test.tsx` 再用运行时计算样式核对四元组与字色令牌。
- 行内控件行不放随交互变长变短的读数文字（`选中值：…`、`当前目录：…`）；即时反馈写进 `FdStatusbar`（三轨布局互不推，文本 `truncate` 单行省略）。`FdSaveDialog` 的文件名与位置用同一三列网格排布，两个输入控件左右边缘对齐。`FdSegmented` 轨道按内容自适应宽度、标签不截断（不设固定轨道宽；各档 `flex: auto`，调用方显式给宽时平分余量），滑块按当前档位实测帧横移。

## 命名约定

- 每个组件导出并使用 `FdXxxProps` 接口（不写内联匿名参数类型）；联合取值类型命名跟 prop 走（`FdButtonVariant`、`FdDialogSize`、`FdFieldAlign`、`FdDrawerSide`），不叫孤立的 `*Kind`。
- 可访问名：`FdSelect` / `FdSegmented` 用 `label`（与各自 web 同名件的 aria-label 属性一致）；`FdTextField` / `FdButton` 用 `accessibilityLabel`。同一组件不同时声明两个名字。
- 紧凑尺寸统一叫 `compact`（正布尔，默认 false），不用 `hitTarget={false}` 这类反义命名。
- 从 web 继承的词表分裂**不单独改 nsh**，保持跨端同名：`FdSaveDialog`/`FdFilePicker` 的标题可访问名用 `heading`（而 `FdDialog`/`FdSection`/`FdAppbar` 用 `title`），`FdSaveDialog` 的 `filename` 对应 `onNameChange`（web `name-change` 事件），`FdListRow` 选中态叫 `active`（而 `FdButton` 叫 `selected`）。`FdFilePicker.heading` 只作文件列表与面包屑的可访问名，可见分组标题用 `groupHeading`。
- 禁晦涩缩写段 `btn` / `sel` / `sec` / `seg`（变量、函数、常量、`testID` 与测试选择器同样受限），分别写全 `button` / `select` / `section` / `segmented`。
- 类名拼接函数固定叫 `classNames`（文件 `class-names.ts`），不叫泛名 `join`；局部函数名说清返回值（`confirmTarget`、`fileExtensionLabel`），不用 `answer` 这类代词式名字。
- gallery 目录按角色分：`sections/` 只放 `*Section.tsx`（`FdSection` 分区），`cards/` 只放 `*Card.tsx`（`FdCard` 卡片），弹层示例放 `overlays/`（`DialogOverlay`/`DrawerOverlay`/`SaveDialogOverlay`）。共享状态与样例数据按域命名：`gallery-state.ts`、`file-picker-state.ts`、`fixture-options.ts`（选项/标签样例，导出名统一复数 `*_LABELS` / `*_OPTIONS`）、`file-tree.ts`、`open-app.ts`（导出 `openGallery` / `openFilesGallery` / `openFixture`）。Gallery 页签把组件总览与文件选择器分开，避免在滚动页里嵌套滚动区；模板夹具通过启动参数 `host.params.fixture` 由主 `App.tsx` 切换，全项目只在 `gallery/App.tsx` 调一次 `mount()`。

## 总览页与测试

仓库根的 `nsh.json` 是总览应用配置（`entry` 指向 `gallery/App.tsx`，`theme` 指向 `nsh/theme.json`）；根目录 `DESIGN.md` 与 `gallery/DESIGN.md` 记录设计标准与 9 类动效清单；`web/nsh.json` 标记独立的非 NSH Web 目标，避免 NSH 审计把浏览器 DOM/React 代码当成 NSH 源码。官方验证：`nsh check`、`nsh build`、`nsh test`、`nsh-dev-guide` 的 `check_code` 与 `audit_project` 均零 findings；
`gallery/` 放基础组件总览代码（从 `fang-material-style-nsh` 包名导入）与 12 个测试文件、36 条测试（含直接引用 5 个页面模板与 9 个新组件的测试入口 `gallery/template-fixtures/`）。nsh 命令在项目根运行：

```bash
npm run check:nsh   # nsh check：类型检查
npm run test:nsh    # nsh test：无头测试
```

命名与令牌门禁在仓库根随 `npm run check` 跑（也可单跑 `npm run check:nsh-naming`、`npm run check:nsh-layer`、`npm run check:nsh-typography`）。注：`nsh check` 的静态 Tailwind 扫描器对字面量 `class="..."` 里的 `(--fd-…)` 自定义变量会误报 `unknown class`，实测运行时计算样式与 `nsh test` 构建（零警告）均正常。

本机没有 nsh 命令时先安装：`curl -fsSL https://nsh.dev/install.sh | sh`。

把总览页打成浏览器可打开的静态站点：

```bash
nsh package --target web
```
