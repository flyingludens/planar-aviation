# planar-aviation 开发约定

- 这是独立的 NSH 桌面应用：使用 TSX + nsh 原语 + `nsh/desktop` 技术栈，不引入 Electron、React、Web DOM 或宿主插件接口。
- 唯一挂载入口：`App.tsx` 的 `mount(App)`；测试夹具通过 `host.params.fixture` 切换，不新增第二个 `mount()`。
- 组件库在 `vendor/fang-material-style-nsh/`，基础控件从 `fang-material-style-nsh` 导入，不在页面直接用 `nsh/base`。应用专用封装放在 `ui/`。
- 全局状态与动作按职责放在 `src/store/`（`base` 放类型、信号原子与 runtimeState；`ui` 界面与偏好；`save` 保存/快照/导出；`book` 书稿与设定数据；`ai` 模型与 AI；`update` 软件更新），不要重新合并成单个巨型文件。
- 文件系统读写只通过 `src/data/io.js`，其它模块不得直接 import `fs/promises`。颜色用 `theme.json` 令牌或 `src/components/ui-tokens.ts` 常量，不在模块顶层常量里冻结动态颜色。
- 用户数据默认在 NSH `process.dataDir` 下的 `storywriting/`（书库默认是其 `library/`），模型与服务商配置在 `settings.json`，本机界面偏好在 NSH Storage；不要在没有迁移方案时改动持久化路径或格式。
- 修改后运行 `nsh check`、`nsh build`、`nsh test`，提交前确认 `npm run check` 通过（含颜色防冻结检查）。测试一律使用 `/tmp` 隔离目录，不碰真实用户书稿与配置。
