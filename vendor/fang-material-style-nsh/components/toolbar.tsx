/**
 * FdToolbar — 顶栏与正文之间的固定工具条。
 *
 * 自身 flex-none 不随正文滚动；最小高 fd-hit-target（44，容得下 compact 控件），
 * 左右 fd-detail-gutter 内距、上下 fd-space-8、底部发丝线。左/主内容放 children，
 * 右侧动作放 actions（与 FdAppbar 的 children 右槽语义不同，这里明确用 actions 命名右槽）。
 */
import type { JSX } from "nsh";
import { View } from "nsh";
import { classNames } from "./class-names";

export interface FdToolbarProps {
  /** 工具条左侧/中段内容（输入框、分段、页签、筛选片）。 */
  children?: JSX.Element;
  /** 工具条右侧固定动作组。 */
  actions?: JSX.Element;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdToolbar(props: FdToolbarProps): JSX.Element {
  return (
    <View
      testID={props.testID}
      class={classNames(
        "flex-none flex-row items-center gap-(--fd-space-12) min-h-(--fd-hit-target) px-(--fd-detail-gutter) py-(--fd-space-8) border-b-(length:--fd-hairline) border-b-fd-border-ink bg-fd-color-background min-w-0",
        props.class,
      )}
    >
      <View class="flex-1 min-w-0 flex-row items-center gap-(--fd-space-8)">{props.children}</View>
      {props.actions !== undefined
        ? <View class="ml-auto flex-none flex-row items-center gap-(--fd-space-8)">{props.actions}</View>
        : null}
    </View>
  );
}
