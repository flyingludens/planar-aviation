import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { classNames } from "./class-names";
export interface FdStatusbarProps {
  /** 行首控件或内容。 */
  leading?: JSX.Element | string;
  /** 状态条中段内容。 */
  center?: JSX.Element | string;
  /** 状态条右段内容。 */
  trailing?: JSX.Element | string;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

/** 状态条读数：label-small，on-surface-variant，左右两段吃满、中段居中。 */
function statusText(value: JSX.Element | string): JSX.Element {
  return typeof value === "string"
    ? <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface-variant">{value}</Text>
    : value
}

/**
 * 底部状态条：对齐 web FdStatusbar —— 高 fd-statusbar-height、左右 fd-space-16 内距、
 * label-small、on-surface-variant、底色 surface（background），三段：左读数 / 中位 / 右读数。
 */
export function FdStatusbar(props: FdStatusbarProps): JSX.Element {
  return (
    <View
      testID={props.testID}
      class={classNames(
        "flex-none flex-row items-center gap-(--fd-space-12) h-(--fd-statusbar-height) px-(--fd-space-12) bg-fd-color-background",
        props.class,
      )}
    >
      <View class="flex-1 min-w-0 flex-row items-center gap-(--fd-space-8)">
        {props.leading !== undefined ? statusText(props.leading) : null}
      </View>
      <View class="flex-none flex-row items-center gap-(--fd-space-8)">
        {props.center !== undefined ? statusText(props.center) : null}
      </View>
      <View class="flex-1 min-w-0 flex-row items-center justify-end gap-(--fd-space-8)">
        {props.trailing !== undefined ? statusText(props.trailing) : null}
      </View>
    </View>
  )
}
