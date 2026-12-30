/**
 * 新建书书名输入框（对应原版 new-book-dialog.css.js 的 .st-newbook-input）：
 * - 衬线字 16/32、上下内距 8、左右 0，透明底、无圆角；
 * - 常态底部 0.5px 墨白细线，聚焦时底部加重为 2px 朱红底线（用独立绝对定位线画，框高恒为 48.5 不位移）。
 */
import type { JSX } from "nsh";
import { View, signal } from "nsh";
import { Input } from "nsh/base";
import { SERIF_FONT } from "./serif-font";
import { ACCENT, BORDER_INK, INK_PRIMARY, INK_TERTIARY, SELECTION_BG } from "./ui-tokens";

export interface UnderlineInputProps {
  /** 测试定位标识。 */
  testID?: string;
  /** 当前值。 */
  value: string;
  /** 组件配置字段。 */
  onChange?: (event: { value: string }) => void;
  /** 提交回调。 */
  onSubmit?: (event: { value: string }) => void;
  /** 按键回调。 */
  onKeyPress?: (event: { key: string }) => void;
  /** 占位文案。 */
  placeholder?: string;
  /** 无障碍名称。 */
  accessibilityLabel?: string;
  /** 是否自动聚焦。 */
  autoFocus?: boolean;
  /** 是否禁用。 */
  disabled?: boolean;
}

export const UNDERLINE_INPUT_H = 48.5;
export const UNDERLINE_INPUT_FONT = 16;
export const UNDERLINE_INPUT_LH = 32;

export function UnderlineInput(props: UnderlineInputProps): JSX.Element {
  const focused = signal(false);
  return (
    <View style={ { width: "100%", height: UNDERLINE_INPUT_H, position: "relative", flexShrink: 0 } }>
      <Input
        testID={props.testID}
        accessibilityLabel={props.accessibilityLabel}
        value={props.value}
        onChange={(e: { value: string }) => props.onChange?.({ value: e.value })}
        onSubmit={(e: { text: string }) => props.onSubmit?.({ value: e.text })}
        onKeyPress={(e: { key: string }) => props.onKeyPress?.({ key: e.key })}
        onFocus={() => focused.set(true)}
        onBlur={() => focused.set(false)}
        placeholder={props.placeholder}
        autoFocus={props.autoFocus}
        disabled={props.disabled}
        style={ {
          width: "100%",
          height: UNDERLINE_INPUT_H,
          fontFamily: SERIF_FONT,
          fontSize: UNDERLINE_INPUT_FONT,
          lineHeight: UNDERLINE_INPUT_LH,
          fontWeight: 400,
          color: INK_PRIMARY,
          placeholderColor: INK_TERTIARY,
          caretColor: ACCENT,
          selectionColor: SELECTION_BG,
          backgroundColor: "transparent",
          borderWidth: 0,
          borderRadius: 0,
          paddingTop: 8,
          paddingBottom: 8,
          paddingHorizontal: 0,
        } }
      />
      <View
        style={ {
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: focused() ? 2 : 0.5,
          backgroundColor: focused() ? ACCENT : BORDER_INK,
          pointerEvents: "none",
        } }
      />
    </View>
  );
}
