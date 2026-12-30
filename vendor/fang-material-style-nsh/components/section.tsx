import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { classNames } from "./class-names";
export interface FdSectionProps {
  /** 标题文案。 */
  title?: string;
  /** 与标题同一行的第二段同一事实（计数、路径）；安静一档，不换行。 */
  subtitle?: string;
  /** 标题行行尾的动作（与标题同一行）。 */
  actions?: JSX.Element;
  /** 内容流末尾的动作行。 */
  footer?: JSX.Element;
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

/**
 * 分区：可选标题行（title-large + subtitle，行尾动作）+ 内容（吃剩余高）+ 可选底部动作行。
 * 对齐 web FdSection：标题行最小高 fd-section-head-height，底部动作区与标题行同高。
 */
export function FdSection(props: FdSectionProps): JSX.Element {
  const hasHead = (): boolean => props.title !== undefined || props.subtitle !== undefined || props.actions !== undefined
  return (
    <View testID={props.testID} class={classNames("flex-col min-h-0 mb-(--fd-section-gap)", props.class)}>
      {hasHead()
        ? (
            <View class="flex-none flex-row items-center gap-(--fd-space-12) min-h-(--fd-section-head-height) mb-(--fd-space-8) min-w-0">
              {props.title !== undefined
                ? (
                    <Text style={{ fontWeight: token("fd-type-title-weight") }} class="flex-none text-(length:--fd-type-title) leading-(--fd-type-title-line-height) tracking-(--fd-type-title-tracking) text-fd-color-on-surface">
                      {props.title}
                    </Text>
                  )
                : null}
              {props.subtitle !== undefined
                ? (
                    <Text style={{ fontWeight: token("fd-type-body-weight") }} class="min-w-0 flex-1 truncate text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface-variant">
                      {props.subtitle}
                    </Text>
                  )
                : null}
              {props.actions !== undefined
                ? <View class="ml-auto flex-none flex-row items-center gap-(--fd-space-8)">{props.actions}</View>
                : null}
            </View>
          )
        : null}
      <View class="flex-1 min-h-0 flex-col">{props.children}</View>
      {props.footer !== undefined
        ? (
            <View class="flex-none flex-row items-center justify-end gap-(--fd-space-8) mt-(--fd-space-8)">
              {props.footer}
            </View>
          )
        : null}
    </View>
  )
}

