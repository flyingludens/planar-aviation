# planar-aviation 开发约定

- 这是独立 NSH 应用；不要引入 Electron、React、DOM、DSH 插件运行时或宿主 API。
- 唯一挂载入口：`App.tsx` 的 `mount(App)`；测试夹具通过 `host.params.fixture` 切换，不新增第二个 `mount()`。
- 组件库在 `vendor/fang-material-style-nsh/`，基础控件从 `fang-material-style-nsh` 导入，不在页面直接用 `nsh/base`。
- 应用专用封装放在 `ui/`；页面只组合布局与业务组件。
- 颜色使用 `theme.json` 语义令牌或 `src/components/ui-tokens.ts` 命名常量；新增视觉量先抽令牌。
- 主题使用 `cssVars.light` / `cssVars.dark`；动效记录在 `DESIGN.md` 的 9 类清单并支持 reduced motion。
- 修改后运行：`nsh check && nsh build && nsh test`；提交前确认 `npm run check` 通过。
- 用户数据默认路径保持 `~/.dsh/storywriting` 兼容（NSH `process.dataDir` 优先）；不要在没有迁移方案时改动持久化路径。
