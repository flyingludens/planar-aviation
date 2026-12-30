/**
 * FdBadge — 静态标签 / 计数小胶囊（不可点击）。
 * 高 fd-space-24（24px）、左右 fd-space-8、caption 字阶。
 * variant: tonal（容器淡底）/ outlined（发丝描边）；tone 只换语义色，不改尺寸。
 */
import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { classNames } from "./class-names";

export type FdBadgeTone = "neutral" | "positive" | "negative";
export type FdBadgeVariant = "tonal" | "outlined";

export interface FdBadgeProps {
  /** 控件的可见名称与无障碍名称。 */
  label: string;
  /** 语义色调。 */
  tone?: FdBadgeTone;
  /** 视觉变体。 */
  variant?: FdBadgeVariant;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdBadge(props: FdBadgeProps): JSX.Element {
  const containerTone = (): string => {
    if ((props.variant ?? "tonal") === "outlined") {
      return props.tone === "negative"
        ? "border-fd-color-error bg-transparent"
        : "border-fd-color-outline-variant bg-transparent";
    }
    return props.tone === "negative" ? "bg-fd-color-error-container" : "bg-fd-color-surface-container-high";
  };
  const labelColor = (): string => {
    if (props.tone === "positive") return "text-fd-color-positive";
    if (props.tone === "negative") return (props.variant ?? "tonal") === "outlined" ? "text-fd-color-error" : "text-fd-color-on-error-container";
    return "text-fd-color-on-surface-variant";
  };
  return (
    <View
      testID={props.testID}
      class={classNames(
        "h-(--fd-space-24) flex-none flex-row items-center px-(--fd-space-8) rounded-(--fd-radius-full)",
        (props.variant ?? "tonal") === "outlined" ? "border-(length:--fd-hairline)" : "",
        containerTone(),
        props.class,
      )}
    >
      <Text
        style={{ fontWeight: token("fd-type-caption-weight") }}
        class={classNames("max-w-full truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking)", labelColor())}
      >
        {props.label}
      </Text>
    </View>
  );
}
