import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { classNames } from "./class-names";
export interface FdRowProps {
  /** 控件的可见名称与无障碍名称。 */
  label?: string;
  /** 标签下方的可选副说明（caption 档，on-surface-variant），如开关的默认行为解释。 */
  description?: string;
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

/**
 * 设置行：标签在左、控件在右，垂直居中。
 * 几何对齐 web FdRow：最小高 fd-settings-row-height、上下 fd-space-8 / 左右 fd-space-16 内距、body-medium。
 */
export function FdRow(props: FdRowProps): JSX.Element {
  return (
    <View
      testID={props.testID}
      class={classNames(
        "flex-row items-center gap-(--fd-space-8) min-h-(--fd-settings-row-height) px-(--fd-space-12) py-(--fd-space-8)",
        props.class,
      )}
    >
      {props.label !== undefined
          ? (
              <View class="min-w-0 flex-col gap-(--fd-space-4)">
                <Text style={{ fontWeight: token("fd-type-body-weight") }} class="text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface">{props.label}</Text>
                {props.description !== undefined
                  ? <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface-variant">{props.description}</Text>
                  : null}
              </View>
            )
          : null}
      <View class="ml-auto flex-none flex-row items-center gap-(--fd-space-8)">{props.children}</View>
    </View>
  )
}

