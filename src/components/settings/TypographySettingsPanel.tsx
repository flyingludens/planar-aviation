/**
 * 设置 · 版式：字号、行高、版心三档收缩分段 + 72 高预览 + 恢复默认。
 * 行规格与其它设置页一致：32 高、标签列 52、组内距 8。
 */
import type { JSX } from "nsh";
import { Text, View } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import { TYPE_PRESETS } from "../../store/base";
import { resetTypography, setTypography, typography, typographyStep } from "../../store/ui";
import type { TypographySetting } from "../../store/base";
import { CompactSegmented } from "../CompactSegmented";
import {
  INK_PRIMARY,
  RADIUS_SM,
  SETTINGS_GROUP_GAP,
  SPACE_5,
  SURFACE,
  UI_FONT,
} from "../ui-tokens";
import { SettingsGroup, SettingsPanelColumn, SettingsRow, SETTINGS_ROW_H } from "./settings-panel";

export function TypographySettingsPanel(): JSX.Element {
  const typeRow = (
    label: string,
    options: readonly { value: number; label: string }[],
    axis: keyof TypographySetting,
  ): JSX.Element => {
    const segOptions = options.map((o) => ({
      value: String(o.value),
      label: o.label,
      testID: `type-${axis}-${o.value}`,
    }));
    return (
      <SettingsRow label={label}>
        <CompactSegmented
          options={segOptions}
          valueOf={() => String(typographyStep(axis))}
          onChange={({ value }) => {
            const t = typography();
            setTypography({ ...t, [axis]: Number(value) });
          }}
        />
      </SettingsRow>
    );
  };

  return (
    <SettingsPanelColumn testID="typographySettingsPanel">
      <SettingsGroup>
        <View style={{ width: "100%", flexDirection: "column", gap: 8 }}>
          {typeRow("字号", TYPE_PRESETS.fontSize, "fontSize")}
          {typeRow("行高", TYPE_PRESETS.lineHeight, "lineHeight")}
          {typeRow("版心", TYPE_PRESETS.width, "width")}
          <View
            testID="typePreview"
            style={{
              width: "100%",
              height: 72,
              paddingTop: 12,
              paddingHorizontal: SPACE_5,
              borderRadius: RADIUS_SM,
              backgroundColor: SURFACE,
              overflow: "hidden",
            }}
          >
            <Text
              style={{
                fontFamily: UI_FONT,
                fontSize: typography().fontSize,
                lineHeight: typography().fontSize * typography().lineHeight,
                color: INK_PRIMARY,
              }}
            >
              雨落在窗上，她等下一句话自己走过来。
            </Text>
          </View>
          <View style={{ height: SETTINGS_ROW_H, width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}>
            <FdButton testID="typeReset" variant="outlined" compact onPress={() => resetTypography()}>
              恢复默认
            </FdButton>
          </View>
        </View>
      </SettingsGroup>
    </SettingsPanelColumn>
  );
}
