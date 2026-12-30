import type { JSX } from "nsh";
import { View } from "nsh";
import { classNames } from "./class-names";
export interface FdCardProps {
  /** 组件内容。 */
  children?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

/**
 * 分组卡片：表面用 surface-container（card），shape medium 圆角，
 * on-surface 16% 的发丝描边，下方 fd-section-gap 间距（对齐 web FdCard）。
 * 内距由内容自己给：卡片只负责表面，不加 web 没有的 padding。
 */
export function FdCard(props: FdCardProps): JSX.Element {
  return (
    <View
      testID={props.testID}
      class={classNames(
        "overflow-hidden rounded-(--fd-radius-sm) border-(length:--fd-hairline) border-fd-border-ink bg-fd-color-surface-container mb-(--fd-section-gap)",
        props.class,
      )}
    >
      {props.children}
    </View>
  )
}
