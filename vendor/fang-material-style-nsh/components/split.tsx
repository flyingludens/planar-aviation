import type { JSX } from "nsh";
import { View } from "nsh";
import { classNames } from "./class-names";
export interface FdSplitProps {
  /** 左侧或右侧窄栏内容。 */
  list?: JSX.Element;
  /** 主详情区域内容。 */
  detail?: JSX.Element;
  /** 窄栏容器的测试定位标识。 */
  listTestID?: string;
  /** 主详情区域的测试定位标识。 */
  detailTestID?: string;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

/**
 * 主从分栏：左列定宽 fd-split-list-width，右格吃剩余宽度、是带描边的 surface-container 框，
 * 两列最小高 fd-split-min-height，中间间距 fd-space-12。
 */
export function FdSplit(props: FdSplitProps): JSX.Element {
  return (
    <View testID={props.testID} class={classNames("flex-row gap-(--fd-space-12) flex-1 min-h-(--fd-split-min-height) min-w-0", props.class)}>
      <View testID={props.listTestID} class="flex-none w-(--fd-split-list-width) min-w-0 min-h-0 flex-col overflow-hidden">{props.list}</View>
      <View testID={props.detailTestID} class="flex-1 min-w-0 min-h-0 flex-col overflow-hidden rounded-(--fd-radius-sm) border-(length:--fd-hairline) border-fd-color-outline-variant bg-fd-color-surface-container">
        {props.detail}
      </View>
    </View>
  )
}
