/**
 * FdChip — 可点筛选 / 切换胶囊片（可多选、可换行，区别于单选滑块 FdSegmented）。
 *
 * 高 fd-space-24（24px），caption 字阶；选中底与边框全用中性墨色（fd-state-selected / fd-border-ink），
 * 不使用主题色。语义角色是 button + selected 状态，键盘与读屏可识别。
 */
import type { JSX } from "nsh";
import { Text, token } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { classNames } from "./class-names";
import { FD_STATE_TRANSITION } from "./motion.generated";

export interface FdChipProps {
  /** 控件的可见名称与无障碍名称。 */
  label: string;
  /** 是否处于选中状态。 */
  selected?: boolean;
  /** 是否禁用交互；禁用时拒绝输入且不显示按下效果。 */
  disabled?: boolean;
  /** 点按或激活回调。 */
  onPress?: () => void;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdChip(props: FdChipProps): JSX.Element {
  const isSelected = (): boolean => props.selected === true;
  return (
    <BaseButton
      testID={props.testID}
      selected={isSelected()}
      disabled={props.disabled}
      accessibilityLabel={props.label}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      onPress={() => props.onPress?.()}
      style={props.disabled === true ? { ...FD_STATE_TRANSITION, opacity: token("fd-opacity-disabled") } : FD_STATE_TRANSITION}
      class={classNames(
        "h-(--fd-space-24) flex-none flex-row items-center justify-center px-(--fd-space-8) rounded-(--fd-radius-full) border-(length:--fd-hairline) min-w-0 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
        isSelected()
          ? "bg-fd-state-selected hover:bg-fd-state-selected active:bg-fd-state-selected border-fd-border-ink"
          : props.disabled === true
            ? "bg-transparent border-fd-border-ink-subtle"
            : "bg-transparent border-fd-border-ink-subtle hover:bg-fd-state-hover active:bg-fd-state-pressed",
        props.class,
      )}
    >
      <Text
        style={{ fontWeight: token("fd-type-caption-weight") }}
        class={classNames(
          "max-w-full truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking)",
          isSelected() ? "text-fd-color-on-surface" : "text-fd-color-on-surface-variant",
        )}
      >
        {props.label}
      </Text>
    </BaseButton>
  );
}
