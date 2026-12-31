/**
 * 设置页（独立无标题框窗口）：左侧 FdSidebar 分栏 + 右侧主内容区。
 * 字体与间距遵循统一字阶：页面标题 24/32 600、导航项 13/18 500（与主窗口侧栏同一套规格）、
 * 内容列 340 宽、组间 16、组内 8、各行 32 高。
 * 桌面端由 App.tsx 的 <Window id="settings"> 承载；非桌面平台内嵌在同一界面里。
 */
import type { JSX } from "nsh";
import { Image, Scroll, Text, View, effect, signal, untracked } from "nsh";
import { FdSidebar } from "fang-material-style-nsh";
import { closeSettingsPage, notice, picker, setSettingsSection, settingsSection } from "../store/ui";
import { loadContext } from "../store/book";
import { loadModelsPage } from "../store/ai";
import type { SettingsSection } from "../store/base";
import { GeneralSettingsPanel } from "../components/settings/GeneralSettingsPanel";
import { TypographySettingsPanel } from "../components/settings/TypographySettingsPanel";
import { ShortcutsSettingsPanel } from "../components/settings/ShortcutsSettingsPanel";
import { ModelSettingsPanel } from "../components/settings/ModelSettingsPanel";
import { ProviderSettingsPanel } from "../components/settings/ProviderSettingsPanel";
import { GlobalFilePicker } from "../components/FilePickerDialog";
import { ContextPanel } from "../components/ContextPanel";
import { createSidebarMotion } from "../components/sidebar-motion";
import { IconButton } from "../components/ui-buttons";
import { BG_PAGE, BORDER_EDGE, DARK_PANEL_BORDER, ERROR, FONT_MD, isLightPalette, INK_PRIMARY, INK_SECONDARY, LH_MD, PAGE_TITLE_FONT, PAGE_TITLE_LH, PAGE_TITLE_WEIGHT, RADIUS_LG, SPACE_5,
  UI_FONT,
} from "../components/ui-tokens";
import {
  GLYPH_CUBE,
  GLYPH_KEYBOARD,
  GLYPH_CONTEXT,
  GLYPH_LAYOUT,
  GLYPH_MODEL,
  GLYPH_PANEL_LEFT,
  GLYPH_SETTINGS,
  glyphUri,
} from "../components/chrome-glyphs";

/** 实时按当前调色板生成面板折叠/展开图标 URI（不写模块级 const 冻结白色图标）。 */
export function settingsPanelToggleIconUri(): string {
  return glyphUri(GLYPH_PANEL_LEFT, INK_SECONDARY, 1.6);
}
/** 与 theme 的 fd-sidebar-width 一致；内层固定此宽度，外层宽度做收起/展开动画。 */
const SETTINGS_SIDEBAR_W = 200;

const SETTINGS_DEFS = [
  { id: "general", label: "通用", glyph: GLYPH_SETTINGS, testID: "settingsNav-general" },
  { id: "typography", label: "版式", glyph: GLYPH_LAYOUT, testID: "settingsNav-typography" },
  { id: "shortcuts", label: "快捷键", glyph: GLYPH_KEYBOARD, testID: "settingsNav-shortcuts" },
  { id: "models", label: "模型配置", glyph: GLYPH_MODEL, testID: "settingsNav-models" },
  { id: "providers", label: "提供商", glyph: GLYPH_CUBE, testID: "settingsNav-providers" },
  { id: "context", label: "上下文", glyph: GLYPH_CONTEXT, testID: "settingsNav-context" },
];

const sectionOf = (value: string): SettingsSection => {
  if (value === "typography" || value === "shortcuts" || value === "models" || value === "providers" || value === "context") return value;
  return "general";
};

const isModelSection = (section: SettingsSection): boolean =>
  section === "models" || section === "providers";

const headerStyle = {
  height: 60,
  minHeight: 60,
  marginTop: 8,
  paddingLeft: 20,
  paddingRight: 20,
  flexDirection: "row" as const,
  alignItems: "center" as const,
  gap: 8,
  flexShrink: 0,
};

export function SettingsPage(): JSX.Element {
  const sidebarCollapsed = signal(false);
  const sidebarMotion = createSidebarMotion(() => !sidebarCollapsed(), SETTINGS_SIDEBAR_W);

  // 三个模型分页共用同一份模型目录/服务商/生图配置：进入任一分页时重读一次 settings.json。
  effect(() => {
    const section = settingsSection();
    if (!isModelSection(section)) return;
    untracked(() => { void loadModelsPage().catch(() => {}); });
  });

  effect(() => {
    if (settingsSection() !== "context") return;
    untracked(() => { void loadContext().catch(() => {}); });
  });

  const activeLabel = (): string =>
    SETTINGS_DEFS.find((item) => item.id === settingsSection())?.label ?? "设置";

  const settingsItems = () => SETTINGS_DEFS.map((item) => ({
    id: item.id,
    label: item.label,
    testID: item.testID,
    icon: <Image accessibilityElementsHidden src={glyphUri(item.glyph, INK_SECONDARY, 1.6)} style={{ width: 18, height: 18 }} />,
  }));

  return (
    <View testID="settingsPage" class="h-full flex-1 flex-row min-h-0 min-w-0 bg-fd-color-surface-container-low text-fd-color-on-surface">
      <If when={sidebarMotion.mounted()}>
        <View
          testID="settingsLayoutSidebar"
          class="flex-none flex-col min-h-0 bg-fd-color-surface-container-low"
          style={{ width: sidebarMotion.width(), flexShrink: 0, overflow: "hidden" }}
        >
          <View style={{ width: SETTINGS_SIDEBAR_W, flex: 1, minHeight: 0, flexDirection: "column" }}>
          <View testID="settingsSidebarHeader" desktop={{ windowDrag: true }} style={{ ...headerStyle, justifyContent: "space-between" }}>
            <Text
              style={{
                flex: 1,
                minWidth: 0,
                fontFamily: UI_FONT,
                fontSize: PAGE_TITLE_FONT,
                lineHeight: PAGE_TITLE_LH,
                fontWeight: PAGE_TITLE_WEIGHT,
                color: INK_PRIMARY,
              }}
            >
              设置
            </Text>
            <IconButton
              testID="settingsSidebarCollapse"
              accessibilityLabel="收起侧边栏"
              size={28}
              icon={settingsPanelToggleIconUri()}
              iconSize={14}
              onPress={() => sidebarCollapsed.set(true)}
            />
          </View>
          <FdSidebar
            testID="settingsNavList"
            items={settingsItems()}
            activeId={settingsSection()}
            onSelect={({ value }) => setSettingsSection(sectionOf(value))}
            class="flex-1 min-h-0 border-r-0"
          />
          </View>
        </View>
      </If>
      <View
        testID="settingsLayoutDetail"
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          flexDirection: "column",
          borderRadius: RADIUS_LG,
          backgroundColor: BG_PAGE,
          overflow: "hidden",
        }}
      >
        <View testID="settingsLayoutAppbar" desktop={{ windowDrag: true }} style={headerStyle}>
          <If when={sidebarCollapsed()}>
            <IconButton
              testID="settingsSidebarExpand"
              accessibilityLabel="展开侧边栏"
              size={28}
              icon={settingsPanelToggleIconUri()}
              iconSize={14}
              onPress={() => sidebarCollapsed.set(false)}
            />
          </If>
          <Text
            testID="settingsPageTitle"
            style={{
              flex: 1,
              minWidth: 0,
              fontFamily: UI_FONT,
              fontSize: PAGE_TITLE_FONT,
              lineHeight: PAGE_TITLE_LH,
              fontWeight: PAGE_TITLE_WEIGHT,
              color: INK_PRIMARY,
              numberOfLines: 1,
            }}
          >
            {activeLabel()}
          </Text>
          <IconButton
            testID="settingsLayoutClose"
            accessibilityLabel="关闭设置"
            size={28}
            glyph="✕"
            glyphSize={15}
            glyphColor={INK_SECONDARY}
            onPress={() => closeSettingsPage()}
          />
        </View>
        <Scroll testID="settingsLayoutBody" class="flex-1 min-h-0">
          <View class="flex-col gap-(--fd-space-12) min-w-0" style={{ paddingLeft: 20, paddingRight: 20, paddingTop: 12, paddingBottom: 12 }}>
            <If when={settingsSection() === "general"}>
              <GeneralSettingsPanel />
            </If>
            <If when={settingsSection() === "typography"}>
              <TypographySettingsPanel />
            </If>
            <If when={settingsSection() === "shortcuts"}>
              <ShortcutsSettingsPanel />
            </If>
            <If when={settingsSection() === "models"}>
              <ModelSettingsPanel />
            </If>
            <If when={settingsSection() === "providers"}>
              <ProviderSettingsPanel />
            </If>
            <If when={settingsSection() === "context"}>
              <ContextPanel />
            </If>
          </View>
        </Scroll>
        <View
          testID="settingsDetailFrame"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            borderWidth: 1,
            borderColor: isLightPalette() ? BORDER_EDGE : DARK_PANEL_BORDER,
            borderRadius: RADIUS_LG,
            pointerEvents: "none",
            zIndex: 50,
          }}
        />
      </View>
      <If when={notice().text !== "" && (notice().surface ?? "main") === "settings"}>
        <View
          testID="settingsNotice"
          role="status"
          style={{
            position: "absolute",
            right: 24,
            bottom: 16,
            maxWidth: 460,
            paddingLeft: 14,
            paddingRight: 14,
            paddingTop: 8,
            paddingBottom: 8,
            borderRadius: RADIUS_LG,
            backgroundColor: BG_PAGE,
            borderWidth: 1,
            borderColor: isLightPalette() ? BORDER_EDGE : DARK_PANEL_BORDER,
            zIndex: 90,
          }}
        >
          <Text testID="settingsNoticeText" style={{ fontFamily: UI_FONT, fontSize: FONT_MD, lineHeight: LH_MD, color: notice().tone === "error" ? ERROR : INK_PRIMARY }}>{notice().text}</Text>
        </View>
      </If>
      <If when={picker() !== null && picker()?.surface === "settings"}>
        <GlobalFilePicker />
      </If>
    </View>
  );
}
