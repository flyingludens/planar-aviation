import type { JSX } from "nsh";
import { Text, View, token } from "nsh";
import { classNames } from "./class-names";
export interface FdAppbarProps {
  /** 标题文案。 */
  title?: string;
  /** 行首控件（返回按钮、侧栏开关）。 */
  leading?: JSX.Element;
  /** 行尾动作。 */
  children?: JSX.Element;
  /** 左端让位（点）：隐藏标题栏的系统窗口按钮（macOS 交通灯）占据的那段，调用方传
   *  currentWindow().titleBar().left；不给就是普通的 fd-detail-gutter。 */
  insetLeft?: number;
  /** 右端让位（点）：Windows/GTK 的窗口按钮占据的那段。 */
  insetRight?: number;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

/**
 * 顶部标题行：对齐 web FdAppbar —— 最小高 = 按钮高 + fd-space-24，
 * 左右 fd-detail-gutter，底边 on-surface 14% 发丝线，标题 title-large。
 * 整行是窗口拖拽区。
 */
export function FdAppbar(props: FdAppbarProps): JSX.Element {
  const appbarStyle = () => props.insetLeft === undefined && props.insetRight === undefined
    ? undefined
    : {
        ...(props.insetLeft !== undefined ? { paddingLeft: props.insetLeft } : {}),
        ...(props.insetRight !== undefined ? { paddingRight: props.insetRight } : {}),
      }
  return (
    <View
      testID={props.testID}
      style={appbarStyle()}
      class={classNames(
        "flex-none flex-row items-center gap-(--fd-space-8) min-h-[calc(var(--fd-button-height)+var(--fd-space-24))] px-(--fd-detail-gutter) border-b-(length:--fd-hairline) border-b-fd-border-ink",
        props.class,
      )}
      desktop={{ windowDrag: true }}
    >
      {props.leading}
      {props.title !== undefined
        ? (
            <Text style={{ fontWeight: token("fd-type-title-weight") }} class="flex-1 min-w-0 truncate text-(length:--fd-type-title) leading-(--fd-type-title-line-height) tracking-(--fd-type-title-tracking) text-fd-color-on-surface">
              {props.title}
            </Text>
          )
        : null}
      <View class="ml-auto flex-none flex-row items-center gap-(--fd-space-8)">{props.children}</View>
    </View>
  )
}
