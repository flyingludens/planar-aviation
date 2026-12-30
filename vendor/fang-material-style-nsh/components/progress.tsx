/**
 * FdProgress — 线性进度条（封装 nsh/base Progress 的进度无障碍与宽度语义）。
 *
 * 轨道高 fd-space-4（4px），胶囊圆角；默认填充读 fd-color-primary，
 * 传入 criticalAt（百分比阈值，如 85）后，进度达到该阈值填充改画错误色 fd-color-error。
 * indeterminate 表示进度总量未知，填充按轨道三分之一宽渲染，不伪造数值。
 */
import type { JSX } from "nsh";
import { Progress } from "nsh/base";
import { classNames } from "./class-names";

export interface FdProgressProps {
  /** 0–100 的进度百分比；超出范围由底层收敛。 */
  value?: number;
  /** 是否展示不确定进度。 */
  indeterminate?: boolean;
  /** 达到或超过该百分比时指示条切到错误色；不传则始终用主色。 */
  criticalAt?: number;
  /** 无障碍名称；纯图标或可见文字不足以说明用途时传入。 */
  accessibilityLabel?: string;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdProgress(props: FdProgressProps): JSX.Element {
  const critical = (): boolean =>
    props.criticalAt !== undefined && !props.indeterminate && (props.value ?? 0) >= props.criticalAt;
  return (
    <Progress
      value={props.indeterminate === true ? undefined : props.value ?? 0}
      indeterminate={props.indeterminate}
      accessibilityLabel={props.accessibilityLabel}
      testID={props.testID}
      class={classNames("w-full flex-row items-center", props.class)}
      trackClass="w-full h-(--fd-space-4) overflow-hidden rounded-(--fd-radius-full) bg-fd-color-surface-container-highest"
      indicatorClass={classNames(
        "h-full rounded-(--fd-radius-full)",
        props.indeterminate === true ? "w-1/3" : "",
        critical() ? "bg-fd-color-error" : "bg-fd-color-primary",
      )}
    />
  );
}
