/**
 * 设置 · 快捷键：续写 / 语法检查 / 行文审阅 / 会话框四行键帽录制。
 * 行规格与其它设置页一致：32 高、标签列 52、组内距 8。
 */
import type { JSX } from "nsh";
import { FdButton } from "fang-material-style-nsh";
import {
  chordLabelMac,
  chordsResolved,
  resetAllChords,
  setChord,
} from "../../store";
import type { GestureName } from "../../store";
import { ChordRecorderButton } from "../ChordRecorderButton";
import { SettingsGroup, SettingsPanelColumn, SettingsRow, SETTINGS_ROW_H } from "./settings-panel";
import { View } from "nsh";

const GESTURE_ROWS: Array<{ id: GestureName; label: string }> = [
  { id: "ask", label: "续写" },
  { id: "critique", label: "语法检查" },
  { id: "review", label: "行文审阅" },
  { id: "chat", label: "会话框" },
];

export function ShortcutsSettingsPanel(): JSX.Element {
  return (
    <SettingsPanelColumn testID="shortcutsSettingsPanel">
      <SettingsGroup>
        <View style={{ width: "100%", flexDirection: "column", gap: 8 }}>
          <Each of={GESTURE_ROWS} key="index">
            {(row) => (
              <SettingsRow label={row().label}>
                <ChordRecorderButton
                  gesture={row().id}
                  label={chordLabelMac(chordsResolved()[row().id])}
                  onPick={(chord) => setChord(row().id, chord)}
                />
                <FdButton
                  testID={`chord-reset-${row().id}`}
                  variant="outlined"
                  compact
                  onPress={() => setChord(row().id, null)}
                >
                  恢复
                </FdButton>
              </SettingsRow>
            )}
          </Each>
          <View style={{ height: SETTINGS_ROW_H, width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}>
            <FdButton testID="chords-reset" variant="outlined" compact onPress={() => resetAllChords()}>
              恢复默认
            </FdButton>
          </View>
        </View>
      </SettingsGroup>
    </SettingsPanelColumn>
  );
}
