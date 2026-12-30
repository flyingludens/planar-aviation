import type { JSX, StyleProp, ViewStyle } from "nsh";
import { Text, View, token } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { FD_STATE_TRANSITION } from "./motion.generated";
import { classNames } from "./class-names";
export interface FdListRowProps {
  /** 组件内容。 */
  children?: JSX.Element;
  /** 行首槽（图标、chevron、状态点），固定不压缩。 */
  leading?: JSX.Element;
  /** 行尾的次要读数（字符串计数/时间）或行尾控件组（按钮、开关）；不压缩。 */
  meta?: string | JSX.Element;
  /** 是否处于选中或当前激活状态。 */
  active?: boolean;
  /** 是否可交互；不传时按有无 onActivate 推断。圆角与选中填充不受它影响，保持清单行统一外观。 */
  interactive?: boolean;
  /** 激活该行时的回调。 */
  onActivate?: () => void;
  /** 行底分隔线；默认画（清单行之间），最后一行由调用方传 false。 */
  divided?: boolean;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 调用方的布局样式覆盖（高度、内距、缩进等）；不改变组件默认外观。 */
  style?: StyleProp<ViewStyle>;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdListRow(props: FdListRowProps): JSX.Element {
  const interactive = (): boolean => props.interactive ?? typeof props.onActivate === "function"
  const rowClass = (): string => classNames(
    "flex-row items-center gap-(--fd-space-8) min-h-(--fd-list-item-height) rounded-(--fd-radius-sm) px-(--fd-space-12) py-(--fd-space-8) min-w-0 text-(length:--fd-type-body) leading-(--fd-type-body-line-height) text-fd-color-on-surface focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
    interactive()
      ? (props.active === true ? "bg-fd-state-selected hover:bg-fd-state-selected active:bg-fd-state-selected" : "hover:bg-fd-state-hover active:bg-fd-state-pressed")
      : (props.active === true ? "bg-fd-state-selected" : ""),
    props.divided === false ? "" : "border-b-(length:--fd-hairline) border-b-fd-color-outline-variant",
    props.class,
  )
  const content = (): JSX.Element => (
    <>
      {props.leading !== undefined
        ? <View class="flex-none flex-row items-center justify-center size-(--fd-icon-lg)">{props.leading}</View>
        : <View class="flex-none size-(--fd-icon-lg)" />}
      <View class="flex-1 min-w-0 flex-col gap-(--fd-space-4)">
        {props.children}
      </View>
      {props.meta !== undefined
        ? (typeof props.meta === "string"
            ? (
                <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="flex-none ml-auto truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface-variant">
                  {props.meta}
                </Text>
              )
            : <View class="flex-none ml-auto flex-row items-center gap-(--fd-space-8)">{props.meta}</View>)
        : null}
    </>
  )
  return interactive()
    ? <BaseButton testID={props.testID} selected={props.active === true} onPress={props.onActivate} style={[FD_STATE_TRANSITION, props.style]} class={rowClass()}>{content()}</BaseButton>
    : <View testID={props.testID} style={[FD_STATE_TRANSITION, props.style]} class={rowClass()}>{content()}</View>
}
