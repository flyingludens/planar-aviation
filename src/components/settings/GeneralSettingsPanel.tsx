/**
 * 设置 · 通用：默认存书目录、卡牌外观、自动保存间隔。
 * 行高 32、标签列 52、组内距 8、组间距 16 全部走 settings-panel 的统一规格。
 */
import type { JSX } from "nsh";
import { Text, View, signal } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import { notify } from "../../store/base";
import { appearanceMode, setAppearanceMode, autoSaveMs, cardStyle, setAutoSaveMs, setCardStyle } from "../../store/ui";
import { library, pickDirectory, setLibrary } from "../../store/book";
import { AppText } from "../AppText";
import { CompactSegmented } from "../CompactSegmented";
import {
  BORDER_INK,
  FILL_HOVER,
  FONT_MD,
  HAIRLINE_W,
  INK_PRIMARY,
  LH_MD,
  RADIUS_SM,
  SPACE_3,
  SPACE_4,
  SURFACE,
  UI_FONT,
  SELECTION_BG,
} from "../ui-tokens";
import { SettingsGroup, SettingsPanelColumn, SettingsRow } from "./settings-panel";

const AUTO_SAVE_OPTIONS = [
  { value: "30000", label: "30 秒", testID: "autoSave30000" },
  { value: "60000", label: "1 分钟", testID: "autoSave60000" },
  { value: "300000", label: "5 分钟", testID: "autoSave300000" },
  { value: "600000", label: "10 分钟", testID: "autoSave600000" },
];

const APPEARANCE_OPTIONS = [
  { value: "dark", label: "深色", testID: "appearanceModeDark" },
  { value: "light", label: "白天", testID: "appearanceModeLight" },
];

const CARD_STYLE_OPTIONS = [
  { value: "print", label: "拍立得", testID: "cardStylePrint" },
  { value: "game", label: "游戏卡牌", testID: "cardStyleGame" },
];

export function GeneralSettingsPanel(): JSX.Element {
  const libraryError = signal("");
  const busyLibrary = signal(false);

  const applyLibrary = (path: string): void => {
    if (busyLibrary()) return;
    libraryError.set("");
    busyLibrary.set(true);
    void (async () => {
      try {
        await setLibrary(path);
        notify(path === "" ? "已恢复默认存书目录" : "存书目录已更新", "info");
      } catch (failure) {
        const message = failure instanceof Error ? failure.message : String(failure);
        libraryError.set(message);
        notify(message, "error");
      } finally {
        busyLibrary.set(false);
      }
    })();
  };

  const chooseLibrary = (): void => {
    void (async () => {
      const picked = await pickDirectory("settings");
      if (picked === null || picked === "") return;
      applyLibrary(picked);
    })();
  };

  return (
    <SettingsPanelColumn testID="generalSettingsPanel">
      <SettingsGroup title="外观模式">
        <SettingsRow label="主题">
          <CompactSegmented testID="appearanceModeSegmented" options={APPEARANCE_OPTIONS} valueOf={() => appearanceMode()} onChange={({ value }) => setAppearanceMode(value)} />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="默认存书目录">
        <SettingsRow>
          <View
            testID="libraryPathCurrent"
            role="button"
            accessibilityLabel="选择书库目录"
            onPress={chooseLibrary}
            style={{
              flex: 1,
              minWidth: 0,
              height: 32,
              paddingHorizontal: SPACE_4,
              borderRadius: RADIUS_SM,
              borderWidth: HAIRLINE_W,
              borderColor: BORDER_INK,
              backgroundColor: SURFACE,
              flexDirection: "row",
              alignItems: "center",
              cursor: "pointer",
            }}
            hoverStyle={{ backgroundColor: FILL_HOVER }}
          >
            <Text
              style={{
                fontFamily: UI_FONT,
                fontSize: FONT_MD,
                lineHeight: LH_MD,
                color: INK_PRIMARY,
                selectionColor: SELECTION_BG,
                numberOfLines: 1,
                textOverflow: "ellipsis",
                flexShrink: 1,
                minWidth: 0,
              }}
            >
              {library() === "" ? "默认书库" : library()}
            </Text>
          </View>
          <FdButton
            testID="libraryChoose"
            variant="text"
            disabled={busyLibrary()}
            onPress={chooseLibrary}
          >
            选择目录
          </FdButton>
        </SettingsRow>
        {libraryError() !== ""
          ? (
              <View testID="libraryPathError" style={{ minHeight: 0 }}>
                <AppText size="caption" tone="error">{libraryError()}</AppText>
              </View>
            )
          : null}
      </SettingsGroup>

      <SettingsGroup title="卡牌">
        <SettingsRow label="外观">
          <CompactSegmented testID="cardStyleSegmented" options={CARD_STYLE_OPTIONS} valueOf={() => cardStyle()} onChange={({ value }) => setCardStyle(value)} />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="保存">
        <SettingsRow label="自动保存">
          <CompactSegmented testID="autoSaveSegmented" options={AUTO_SAVE_OPTIONS} valueOf={() => String(autoSaveMs())} onChange={({ value }) => setAutoSaveMs(Number(value))} />
        </SettingsRow>
      </SettingsGroup>
    </SettingsPanelColumn>
  );
}
