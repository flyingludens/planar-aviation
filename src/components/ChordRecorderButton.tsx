/**
 * 快捷键录制键帽 ChordRecorderButton（原版 settings.js:57-114 ChordRecorder）：
 * - 常态显示当前和弦（如 Tab / ⌥Tab / ⌥⌘ / ⌘），高 24、最小宽 64、圆角 4、底 #232324、字 12/18 #f2f2f3。
 * - 点击后进入录制态（显示「请按下组合键…」）：
 *   通过临时挂载一批 keymap.bind 监听（字母、数字、Tab、Space、方向、F 键 × alt/mod/shift 组合），
 *   利用 NSH keymap「后绑定优先触发 + when:'always'」的规则截获下一次非修饰键按下，连同修饰键一起写入 settings；
 *   Escape 取消录制不写入；组件卸载时 keymap 自动解绑（原生生命周期托管），不残留监听也不抢后台按键。
 */
import type { JSX } from "nsh";
import { Text, View, keymap, signal } from "nsh";
import { ACCENT_TINT_STRONG, INK_PRIMARY, SURFACE_HIGH } from "./ui-tokens";
import type { ChordShape } from "../store";

const BASE_KEYS = [
  ..."abcdefghijklmnopqrstuvwxyz0123456789".split(""),
  "tab", "enter", "space", "up", "down", "left", "right", "backspace", "delete", "home", "end",
  "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10", "f11", "f12",
  "-", "=", "[", "]", "\\", ";", "'", ",", ".", "/",
];
const MOD_PREFIXES = ["", "alt+", "mod+", "shift+", "alt+mod+", "alt+shift+", "mod+shift+"];

function parseKeystroke(ks: string): ChordShape | null {
  const parts = ks.toLowerCase().split("+");
  const k = parts[parts.length - 1];
  if (k === "escape" || k === "") return null;
  const mods = new Set(parts.slice(0, -1));
  const named = k === "tab" ? "Tab"
    : k === "enter" ? "Enter"
      : k === "space" ? " "
        : k.length === 1 ? k.toUpperCase()
          : k.charAt(0).toUpperCase() + k.slice(1);
  return {
    key: named,
    alt: mods.has("alt") || mods.has("opt") || mods.has("option"),
    mod: mods.has("mod") || mods.has("cmd") || mods.has("ctrl"),
    shift: mods.has("shift"),
  };
}

function CaptureBindings(props: { onCapture: (chord: ChordShape) => void; onCancel: () => void }): JSX.Element {
  // Escape 取消录制（不冒泡成关抽屉）
  try {
    keymap.bind("escape", () => props.onCancel(), { when: "always", passThrough: false });
  } catch { /* ignore */ }
  for (const prefix of MOD_PREFIXES) {
    for (const k of BASE_KEYS) {
      const ks = `${prefix}${k}`;
      try {
        keymap.bind(ks, () => {
          const c = parseKeystroke(ks);
          if (c !== null) props.onCapture(c);
        }, { when: "always", passThrough: false });
      } catch {
        // macOS 保留键（如 ⌘H/⌘Q/⌘W）不可绑定，静默跳过
      }
    }
  }
  return <View style={{ width: 0, height: 0 }} />;
}

export interface ChordRecorderButtonProps {
  /** 组件配置字段。 */
  gesture: string;
  /** 可见名称。 */
  label: string;
  /** 选择回调。 */
  onPick: (chord: ChordShape | null) => void;
}

export function ChordRecorderButton(props: ChordRecorderButtonProps): JSX.Element {
  const recording = signal(false);
  return (
    <>
      <View
        testID={`chord-recorder-${props.gesture}`}
        role="button"
        accessibilityLabel={props.gesture}
        accessibilityState={{ expanded: recording() }}
        onPress={() => recording.set(!recording())}
        style={{
          minWidth: 64,
          height: 24,
          paddingHorizontal: 8,
          borderRadius: 4,
          backgroundColor: recording() ? ACCENT_TINT_STRONG : SURFACE_HIGH,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          flexShrink: 0,
        }}
      >
        <Text style={{ fontSize: 12, lineHeight: 18, color: INK_PRIMARY, numberOfLines: 1, textAlign: "center" }}>
          {recording() ? "请按下组合键…" : props.label}
        </Text>
      </View>
      <If when={recording()}>
        <CaptureBindings
          onCancel={() => recording.set(false)}
          onCapture={(chord) => {
            recording.set(false);
            props.onPick(chord);
          }}
        />
      </If>
    </>
  );
}
