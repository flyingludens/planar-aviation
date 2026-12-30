# planar-aviation

独立运行的 Native Shell（NSH）小说写作应用「planar aviation」，从 Electron / DSH 插件仓库中提取而来。工程只依赖 NSH 运行时与随仓库携带的组件库，不包含 Electron 主进程、Web 插件或宿主服务代码。

## 运行与验证

```bash
nsh check   # 类型与原生源码检查
nsh build   # 打包 gallery 入口
nsh test    # 全量行为回归（58 条）
npm run check && npm run build && npm run test
```

## 目录结构

- `App.tsx`：唯一挂载入口，负责三屏分支、窗口标题栏与测试夹具切换（`host.params.fixture`）。
- `src/pages/`：欢迎页、书架页、写作页。
- `src/components/`：应用级对话框、编辑器、目录、调查板等组件。
- `src/data/` 与 `domain/`：文件读写、模型与提示词、书籍/章节领域模型。
- `ui/`：应用自有 ui 层组件（例如 `ShelfNewBookButton`）；功能页面不直接导入 `nsh/base`。
- `vendor/fang-material-style-nsh/`：从同级仓库 `fang-material-style/nsh` 同步的组件库（含 light/dark 主题与 `FdIcon`）。
- `theme.json`：`cssVars.light` / `cssVars.dark` 双主题，深色保留原有近黑底与朱红强调色。
- `DESIGN.md`：视觉标准与 9 类动效清单。
- `assets/icon.png`：应用图标。

## 规范约定

- 组件库组件从 `fang-material-style-nsh` 导入；带参数回调使用单对象载荷（如 `onChange({ value })`）。
- 事件回调、异步请求与状态集中在 `src/data` / `src/store.ts`；页面与组件只读状态、调用动作。
- 交互控件必须有可见 `focus-visible` 焦点、按下反馈与无障碍名称；装饰图片标记 `accessibilityElementsHidden`。
- 主题颜色只通过 `theme` 令牌或 `ui-tokens.ts` 常量引用；不在页面 JSX 里写裸色值。
- `nsh.json` 仅声明实际使用的权限：网络（模型与网页搜索）、文件读写、主目录、剪贴板、`openUrl` 与 `AGNES_API_KEY` 环境变量。
- 用户数据目录仍兼容旧的 `~/.dsh/storywriting`（以及 NSH 的 `process.dataDir` / `~/.dsh/.env` 密钥兼容读取）；新配置与书库路径通过设置页调整。

## 与上游组件库同步

`vendor/fang-material-style-nsh` 由同级 `fang-material-style/nsh` 复制而来。更新组件库后执行：

```bash
rsync -a --delete ../fang-material-style/nsh/components/ vendor/fang-material-style-nsh/components/
rsync -a --delete ../fang-material-style/nsh/templates/ vendor/fang-material-style-nsh/templates/
cp ../fang-material-style/nsh/{nsh.json,README.md,theme.json} vendor/fang-material-style-nsh/
```

复制后需同步适配本应用的回调调用点，并运行 `nsh check && nsh test`。

## 许可证

本项目采用 [MIT + NO CLAUDE License（MITNC-1.0）](./LICENSE)（`SPDX-License-Identifier: LicenseRef-MITNC-1.0`）发布，全文见根目录 `LICENSE`：对除 Anthropic 及其关联方、Claude 模型/产品/爬虫/训练管线（Excluded Party）以外的所有人授予 MIT 风格的宽松权限（包括商业使用、修改、分发与再授权，再分发须保留本许可证与第 2 节条款）；未经版权持有人书面许可，Excluded Party 不得访问、复制、抓取、训练、评测或以任何方式使用本项目。注意这里的 `NC` 指 **NO CLAUDE**，不是「非商业（Non-Commercial）」；该许可证属于源码可用（source-available）许可，不是 OSI 定义的开源许可证。

随仓库携带的组件库实现（`vendor/fang-material-style-nsh/`）及其中使用的 Lucide 图标（ISC 许可）保留各自原有的版权声明。
