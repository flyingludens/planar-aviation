/**
 * FdShell — 页面框架：竖直 flex 列 + 高度链 + 定位基准。
 * web 的 <fd-shell> 在 NSH 里就是一个 View；它只负责根容器，不声明字号与内距。
 */
import type { JSX } from "nsh";
import { View } from "nsh";
import { classNames } from "./class-names";
export interface FdShellProps {
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdShell(props: FdShellProps): JSX.Element {
  return (
    <View testID={props.testID} class={classNames("h-full flex-1 flex-col min-h-0 min-w-0 bg-fd-color-background text-fd-color-on-surface", props.class)}>
      {props.children}
    </View>
  )
}
