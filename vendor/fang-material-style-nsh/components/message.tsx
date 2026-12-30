/**
 * FdMessage — 瞬时轻提示气泡（STYLE_SPEC §2-12 `.fd-message` 的 nsh 对应件）。
 *
 * 外层 position: fixed 脱离文档流并置 pointerEvents: none，出现、消失、换长短都不推动
 * 任何按钮或内容，也不拦截点击；这是它代替流内错误行/预留一行状态文字的根因。
 * 显隐条件放在 JSX 表达式里响应式求值（组件函数只跑一次，不能在函数顶部 early return null）。
 * 计时关闭由调用方 signal 管理（不在内部藏计时器，避免卸载后定时器残留）。
 */
import type { JSX, ViewStyle } from "nsh";
import { Text, View, token } from "nsh";
import { classNames } from "./class-names";
import { FD_STATE_TRANSITION } from "./motion.generated";

export type FdMessageTone = "neutral" | "positive" | "negative";

export interface FdMessageProps {
  /** 是否显示；默认 true。false 时不挂载气泡节点。 */
  open?: boolean;
  /** 语义色调只换文字颜色，气泡几何不变。 */
  tone?: FdMessageTone;
  /** 组件内容。 */
  children?: string;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdMessage(props: FdMessageProps): JSX.Element {
  const tone = (): FdMessageTone => props.tone ?? "neutral";
  const textColor = (): string => {
    const t = tone();
    return t === "positive" ? "text-fd-color-positive" : t === "negative" ? "text-fd-color-error" : "text-fd-color-on-surface";
  };
  const floatStyle = (): ViewStyle => ({
    position: "fixed",
    left: 0,
    right: 0,
    bottom: token("fd-space-24") + token("fd-button-height") + token("fd-space-12"),
    zIndex: 70,
    pointerEvents: "none",
  });
  return (
    <View class="flex-row items-center justify-center" style={floatStyle()} accessibilityElementsHidden={props.open === false} importantForAccessibility={props.open === false ? "no-hide-descendants" : "auto"}>
      {props.open !== false
        ? (
            <View testID={props.testID} class={classNames("max-w-(--fd-width-620) flex-none flex-row items-center px-(--fd-space-12) py-(--fd-space-4) rounded-(--fd-radius-full) bg-fd-color-surface-container-highest border-(length:--fd-hairline) border-fd-border-ink", props.class)}>
              <Text
                style={{ ...FD_STATE_TRANSITION, fontWeight: token("fd-type-caption-weight") }}
                class={classNames(
                  "max-w-full truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking)",
                  textColor(),
                )}
              >
                {props.children ?? ""}
              </Text>
            </View>
          )
        : null}
    </View>
  );
}
