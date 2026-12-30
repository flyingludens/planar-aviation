import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { classNames } from "./class-names";
export type FdStateStatus = "up" | "down" | "unknown";

export interface FdStateProps {
  /** 状态值。 */
  state?: FdStateStatus;
  /** 控件的可见名称与无障碍名称。 */
  label?: string;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

/** 探活状态点：up 主色实心 / down 危险红 / unknown 空心描边（outline）。直径 fd-state-size。 */
export function FdState(props: FdStateProps): JSX.Element {
  const state = props.state ?? "unknown"
  const tone = state === "up"
    ? "bg-fd-color-primary"
    : state === "down"
      ? "bg-fd-color-error"
      : "border-(length:--fd-hairline) border-fd-color-outline bg-transparent"
  return (
    <View role="status" accessibilityLabel={props.label ?? (state === "up" ? "在线" : state === "down" ? "离线" : "未知")} class={classNames("flex-row items-center gap-(--fd-space-4)", props.class)}>
      <View testID={props.testID} accessibilityElementsHidden class={classNames("flex-none size-(--fd-state-size) rounded-(--fd-radius-full)", tone)} />
      {props.label !== undefined
        ? <Text style={{ fontWeight: token("fd-type-body-weight") }} class="text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface-variant">{props.label}</Text>
        : null}
    </View>
  )
}
