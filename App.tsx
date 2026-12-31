import { View, host, mount } from "nsh";
import { Application, Menu, Window, isAvailable, windows } from "nsh/desktop";
import { closeSettingsPage, closeModelCard, closePanel, closeRail, picker, screen, settingsOpen, showWelcome, paletteEpoch } from "./src/store/ui";
import { manualSave, syncExternalBookChanges } from "./src/store/save";
import { book, currentFolder, refreshBooks } from "./src/store/book";
import { acceptProposal, refreshModels, runReview } from "./src/store/ai";
import { themeFadeValue } from "./src/theme-motion";
import { ShelfPage } from "./src/pages/ShelfPage";
import { WelcomePage } from "./src/pages/WelcomePage";
import { WritePage } from "./src/pages/WritePage";
import { SettingsPage } from "./src/pages/SettingsPage";
import { GlobalFilePicker } from "./src/components/FilePickerDialog";
import { BG_PAGE } from "./src/components/ui-tokens";
import { ModelEffortFixturePage } from "./src/pages/ModelEffortFixturePage";
import { BoardSpotMotionFixturePage } from "./src/pages/BoardSpotMotionFixturePage";
import { GlassMotionFixturePage } from "./src/pages/GlassMotionFixturePage";

/**
 * 入口只做装配：欢迎页、写作页、书架页三屏分支。
 * 用三个互斥的 <If> 保持每个页面实例稳定：条件从 true 变 false 才卸载，普通三元重算不会反复重建子组件。
 */
void refreshBooks().catch(() => {});
void refreshModels().catch(() => {});

// 系统菜单：把应用级命令与快捷键暴露给 macOS 菜单栏，原生快捷键因此有统一的入口和名称。
Menu.setApplicationMenu([
  {
    label: "planar aviation",
    submenu: [
      { role: "about", label: "关于planar aviation" },
      { type: "separator" },
      { role: "hide", label: "隐藏planar aviation" },
      { role: "hideOthers", label: "隐藏其他" },
      { role: "showAll", label: "全部显示" },
      { type: "separator" },
      { role: "quit", label: "退出planar aviation" },
    ],
  },
  {
    label: "编辑",
    submenu: [
      { role: "undo", label: "撤销" },
      { role: "redo", label: "重做" },
      { type: "separator" },
      { role: "cut", label: "剪切" },
      { role: "copy", label: "复制" },
      { role: "paste", label: "粘贴" },
      { role: "selectAll", label: "全选" },
    ],
  },
  {
    label: "书稿",
    submenu: [
      { label: "保存", shortcut: "mod+s", onSelect: () => { void manualSave().catch(() => {}); } },
      { label: "采纳提案", shortcut: "mod+enter", onSelect: () => acceptProposal() },
      { type: "separator" },
      { label: "审阅当前章节", shortcut: "alt+mod+r", onSelect: () => { void runReview().catch(() => {}); } },
      { label: "收起面板", onSelect: () => { closePanel(); closeRail(); closeModelCard(); } },
    ],
  },
  {
    label: "窗口",
    submenu: [
      { role: "minimize", label: "最小化" },
      { role: "zoom", label: "缩放" },
      { role: "toggleFullScreen", label: "切换全屏" },
    ],
  },
]);

// 点 Dock 图标或重新激活时聚焦已有主窗口，不新建窗口。
Application.on("reopen", () => {
  void syncExternalBookChanges();
  const main = windows().find((candidate) => candidate.main) ?? windows()[0];
  if (main === undefined) return;
  main.show();
  main.focus();
});

// 所有窗口统一使用无标题框版本。
// 主窗口保留系统红绿灯（写作页顶栏左侧按交通灯让位）；设置窗口是应用内自绘关闭钮的无边框窗，不要系统红绿灯。
const MAIN_WINDOW_TITLE_BAR = {
  style: "hidden" as const,
  height: 64.5,
  controlsOffset: { x: 18, y: 18 },
  controls: "system" as const,
};
const SETTINGS_WINDOW_TITLE_BAR = {
  style: "hidden" as const,
  controls: "app" as const,
};

function isWritingScreen(): boolean {
  return !showWelcome() && screen() === "write" && book() !== null && currentFolder() !== "";
}

function isShelfScreen(): boolean {
  return !showWelcome() && !isWritingScreen();
}

function App() {
  if (host.params.fixture === "model-effort") return <ModelEffortFixturePage />;
  if (host.params.fixture === "board-spot-motion") return <BoardSpotMotionFixturePage />;
  if (host.params.fixture === "glass-motion") return <GlassMotionFixturePage />;
  return (
    <>
      <If when={isAvailable || !settingsOpen()}>
        <Window id="main" titleBar={MAIN_WINDOW_TITLE_BAR} onFocusChange={({ focused }) => { if (focused) void syncExternalBookChanges(); }}>
          <View
            testID="mainThemeSurface"
            style={{ flex: 1, width: "100%", minWidth: 0, minHeight: 0, opacity: themeFadeValue() }}
          >
            <If when={paletteEpoch() % 2 === 0} else={<MainWindowContent />}>
              <MainWindowContent />
            </If>
          </View>
        </Window>
      </If>
      {/* 桌面端设置页在独立窗口中打开，主窗口保持原页面；非桌面端没有多窗口，这里以内嵌页显示。 */}
      <Window
        id="settings"
        open={settingsOpen()}
        title="设置"
        titleBar={SETTINGS_WINDOW_TITLE_BAR}
        defaultSize={{ width: 860, height: 620 }}
        minSize={{ width: 640, height: 480 }}
        defaultPosition="parentCenter"
        parent="main"
        closeOnEscape
        onOpenChange={({ open }) => {
          if (!open) closeSettingsPage();
        }}
      >
        <View
          testID="settingsThemeSurface"
          style={{ flex: 1, width: "100%", minWidth: 0, minHeight: 0, opacity: themeFadeValue() }}
        >
          <If when={paletteEpoch() % 2 === 0} else={<SettingsPage />}>
            <SettingsPage />
          </If>
        </View>
      </Window>
    </>
  );
}

function MainWindowContent() {
  return (
    <View testID="app" class="h-full flex-1 min-h-0 min-w-0 flex-col bg-fd-color-background" style={{ backgroundColor: BG_PAGE }}>
      <If when={showWelcome()}>
        <WelcomePage />
      </If>
      <If when={isWritingScreen()}>
        <WritePage />
      </If>
      <If when={isShelfScreen()}>
        <ShelfPage />
      </If>
      <If when={picker() !== null && picker()?.surface !== "settings"}>
        <GlobalFilePicker />
      </If>
    </View>
  );
}

mount(App);
