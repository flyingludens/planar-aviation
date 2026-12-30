import type { JSX } from "nsh";
import { Scroll, View } from "nsh";
import { classNames } from "./class-names";
export interface FdListProps {
  /** 组件内容。 */
  children?: JSX.Element;
  /** 内容是否包在滚动容器中。 */
  scroll?: boolean;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdList(props: FdListProps): JSX.Element {
  const body = (
    <View testID={props.testID} class={classNames("flex-col min-w-0 min-h-0", props.class)}>{props.children}</View>
  )
  return props.scroll === true ? <Scroll class="flex-1 min-h-0">{body}</Scroll> : body
}
