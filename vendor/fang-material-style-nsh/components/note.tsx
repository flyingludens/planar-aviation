import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { classNames } from "./class-names";
export interface FdNoteProps {
  /** 标题文案。 */
  title?: string;
  /** 组件内容。 */
  children?: JSX.Element | string;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

/** 空状态/说明块：可选标题（title-small 重量的墨色）+ 一句正文（on-surface-variant，body-medium）。 */
export function FdNote(props: FdNoteProps): JSX.Element {
  return (
    <View testID={props.testID} class={classNames("flex-col", props.class)}>
      {props.title !== undefined
        ? (
            <Text style={{ fontWeight: token("fd-type-label-weight") }} class="mb-(--fd-space-4) text-(length:--fd-type-label) leading-(--fd-type-label-line-height) tracking-(--fd-type-label-tracking) text-fd-color-on-surface">
              {props.title}
            </Text>
          )
        : null}
      {typeof props.children === "string"
        ? (
            <Text style={{ fontWeight: token("fd-type-body-weight") }} class="text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface-variant">
              {props.children}
            </Text>
          )
        : props.children}
    </View>
  )
}
