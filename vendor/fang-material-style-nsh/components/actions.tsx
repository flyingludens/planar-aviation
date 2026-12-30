import type { JSX } from "nsh";
import { View } from "nsh";
import { classNames } from "./class-names";
export interface FdActionsProps {
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

/** 内容末尾的动作行：右对齐，按钮间距 fd-space-8，上方留 fd-space-8。 */
export function FdActions(props: FdActionsProps): JSX.Element {
  return (
    <View testID={props.testID} class={classNames("flex-row items-center justify-end gap-(--fd-space-8) mt-(--fd-space-8)", props.class)}>
      {props.children}
    </View>
  )
}
