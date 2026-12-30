/**
 * FdSwitch — 受控开关（封装 nsh/base Switch 的键盘、无障碍与开关语义）。
 *
 * 几何读 fd-tokens 的 MD 开关同源令牌：轨道 fd-switch-track-width × fd-switch-track-height（52×32），
 * 滑块关 fd-switch-handle（16）/ 开 fd-switch-handle-selected（24），
 * 关态内缩 = (轨道高 − 滑块)/2（8），开态内缩 fd-switch-inset（4）。
 * 选中轨道用白墨（fd-color-on-surface）而不是主题红；禁用时整组降不透明度。
 */
import type { JSX } from "nsh";
import { token } from "nsh";
import { Switch } from "nsh/base";
import { classNames } from "./class-names";
import { FD_STATE_TRANSITION } from "./motion.generated";

export interface FdSwitchProps {
  /** 受控的开关状态。 */
  checked?: boolean;
  /** 报开关切换后的新值（已解包成布尔，不再是事件对象）。 */
  onChange?: (event: { checked: boolean }) => void;
  /** 是否禁用交互；禁用时拒绝输入且不显示按下效果。 */
  disabled?: boolean;
  /** 只读无障碍名称（开关自身无文字标签；可见标签由外层 FdRow / FdFormField 提供）。 */
  accessibilityLabel?: string;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdSwitch(props: FdSwitchProps): JSX.Element {
  // 滑块宽高与横向位移走 thumbClass 的 checked: 类（底层用布局 left + translate-x 移动滑块，响应式类名才能驱动位移）。
  return (
    <Switch
      checked={props.checked}
      disabled={props.disabled}
      accessibilityLabel={props.accessibilityLabel}
      testID={props.testID}
      onChange={(event) => props.onChange?.({ checked: event.checked })}
      hitSlop={{ top: 8, bottom: 8, left: 0, right: 0 }}
      class={classNames("flex-row items-center rounded-(--fd-radius-full) focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none", props.class)}
      style={{ ...FD_STATE_TRANSITION, ...(props.disabled === true ? { opacity: token("fd-opacity-disabled") } : {}) }}
      trackClass="flex-none flex-row items-center justify-start rounded-(--fd-radius-full) bg-fd-color-surface-container-highest checked:bg-fd-color-on-surface transition-colors motion-reduce:transition-none"
      trackStyle={{ width: token("fd-switch-track-width"), height: token("fd-switch-track-height"), paddingLeft: 0, paddingRight: 0 }}
      thumbClass="w-(--fd-switch-handle) h-(--fd-switch-handle) ml-(--fd-space-8) checked:ml-(--fd-space-24) checked:w-(--fd-switch-handle-selected) checked:h-(--fd-switch-handle-selected) rounded-(--fd-radius-full) bg-fd-color-on-surface-variant checked:bg-fd-color-surface"
    />
  );
}
