/**
 * FdSelect — 下拉选择（web 的 <fd-select> 的 NSH 版）。
 *
 * 行为用 nsh/base 的 Select（桌面 popup / 手机 sheet、键盘、分组、可访问性由它负责）；
 * 它本身没有外观，所以这一层画触发框与选项行：
 *   - 三档触发框形态按填充区分：outlined（默认，描边 + 透明底）/ filled（无描边 +
 *     surface-container-high）/ text（无描边透明底、内距紧一档）；
 *   - 选项行 min-height fd-menu-item-height，悬停 8% 墨色、选中 secondary 容器色；
 *   - 选项可带 note（尾注，右侧静音小字）与 group（分组标题由基础件画）。
 * 受控：value 与 onChange(value | null)；其余状态默认由基础件自己管理。
 */
import type { JSX, ViewStyle } from "nsh";
import { Image, Text, View, token } from "nsh";
import type { Align, Placement, SelectEntry, SelectGroup, SelectItem } from "nsh/base";
import { Select } from "nsh/base";
import { classNames } from "./class-names";
import { FD_STATE_TRANSITION } from "./motion.generated";
import chevronDownIcon from "./icons/chevron-down.svg";
export type FdSelectVariant = "outlined" | "filled" | "text";

/**
 * 一个选项：字段与 web FdSelectOption 一致（value / label / group / note），与 FdSegmentedOption 同用 label。
 * group 相邻同值合成一组；label 与 group 同时映射给 nsh/base 的 SelectItem.title / .group。
 */
export interface FdSelectOption {
  value: string;
  label: string;
  group?: string | null;
  /** 行尾尾注：静音小字，画在标题右侧，不换行。 */
  note?: string;
  disabled?: boolean;
}

export interface FdSelectProps {
  /** 选项列表。 */
  options: FdSelectOption[];
  /** 当前受控值。 */
  value?: string | null;
  /** 值变化回调，载荷为单个对象。 */
  onChange?: (event: { value: string | null }) => void;
  /** 无值或空输入时显示的占位文字。 */
  placeholder?: string;
  /** 是否禁用交互；禁用时拒绝输入且不显示按下效果。 */
  disabled?: boolean;
  /** 触发框形态：outlined（默认）/ filled / text。 */
  variant?: FdSelectVariant;
  /** 这个选择在问什么；作为控件的无障碍名（对齐 web fd-select 的 label）。 */
  label?: string;
  /** 受控展开；不传由基础件自己管理。 */
  open?: boolean | null;
  /** 展开状态变化回调，载荷为单个对象。 */
  onOpenChange?: (event: { open: boolean }) => void;
  /** 弹层相对触发框的位置；默认与 web fd-select 一致：在框下方留 4px 展开，不盖住触发框。 */
  placement?: Placement;
  /** 弹层或内容相对触发器的对齐方式。 */
  align?: Align;
  /** 弹层与触发器之间的间距。 */
  offset?: number;
  /** 弹层是否覆盖触发器的位置。 */
  cover?: boolean | null;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdSelect(props: FdSelectProps): JSX.Element {
  const options = (): FdSelectOption[] => props.options ?? []
  const current = (): FdSelectOption | undefined => {
    const chosen = props.value ?? null
    if (chosen === null || chosen === "") return undefined
    return options().find((option) => option.value === chosen)
  }

  const triggerClass = (): string => {
    const variant = props.variant ?? "outlined"
    const tone = variant === "filled"
      ? "border-(length:--fd-hairline) border-transparent bg-fd-color-surface-container-high hover:bg-fd-color-surface-container-highest active:bg-fd-color-surface-container-highest"
      : variant === "text"
        ? "border-(length:--fd-hairline) border-transparent bg-transparent hover:bg-fd-state-hover active:bg-fd-state-pressed"
        : "border-(length:--fd-hairline) border-fd-color-outline bg-transparent hover:bg-fd-state-hover active:bg-fd-state-pressed"
    return classNames(
      "h-(--fd-select-height) w-full flex-row items-center gap-(--fd-space-8) rounded-(--fd-radius-sm) transition-colors focus-visible:border-fd-color-on-surface motion-reduce:transition-none",
      variant === "text" ? "px-(--fd-space-8)" : "px-(--fd-space-12)",
      tone,
    )
  }

  const selectItems = (): SelectItem[] => options().map((option) => ({
    value: option.value,
    title: option.label,
    group: option.group,
    disabled: option.disabled,
  }))

  return (
    <Select
      items={selectItems()}
      value={props.value ?? null}
      onChange={(event) => props.onChange?.({ value: event.value })}
      open={props.open}
      onOpenChange={(event) => props.onOpenChange?.({ open: event.open })}
      placement={props.placement ?? "bottom"}
      align={props.align ?? "start"}
      offset={props.offset ?? 4}
      cover={props.cover ?? false}
      placeholder={props.placeholder}
      disabled={props.disabled}
      accessibilityLabel={props.label}
      class={classNames("min-w-0 rounded-(--fd-radius-sm) focus-visible:outline-2 focus-visible:outline-ring", props.class)}
      popupClass="rounded-(--fd-radius-sm) bg-fd-color-surface-container-high p-(--fd-space-4) border-(length:--fd-hairline) border-fd-border-ink"
      itemClass="group min-h-(--fd-menu-item-height) flex-row items-center gap-(--fd-space-8) px-(--fd-space-12) py-(--fd-space-8) rounded-(--fd-radius-xs) text-(length:--fd-type-body) leading-(--fd-type-body-line-height) text-fd-color-on-surface focus:bg-fd-state-hover selected:bg-fd-color-secondary-container selected:text-fd-color-on-secondary-container focus-visible:outline-2 focus-visible:outline-ring"
      renderItem={(entry: SelectEntry) => {
        const option = options().find((item) => item.value === entry.value)
        const note = option?.note
        return (
          <View
            class="flex-row items-center gap-(--fd-space-8) min-w-0 w-full"
            style={entry.disabled ? { opacity: token("fd-opacity-disabled") } : undefined}
          >
            <Text style={{ fontWeight: token("fd-type-body-weight") }} class="flex-1 min-w-0 truncate text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking) text-fd-color-on-surface">{entry.title}</Text>
            {note !== undefined && note !== ""
              ? (
                  <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="flex-none truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface-variant">
                    {note}
                  </Text>
                )
              : null}
          </View>
        )
      }}
      renderGroup={(group: SelectGroup) => (
        <Text style={{ fontWeight: token("fd-type-caption-weight") }} class="px-(--fd-space-12) pt-(--fd-space-8) pb-(--fd-space-4) text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface-variant">
          {group.title}
        </Text>
      )}
      trigger={(
        <View testID={props.testID} class={triggerClass()} style={props.disabled === true ? { ...FD_STATE_TRANSITION, opacity: token("fd-opacity-disabled") } : FD_STATE_TRANSITION}>
          <Text style={{ fontWeight: token("fd-type-body-weight") }} class={classNames(
            "flex-1 min-w-0 truncate text-(length:--fd-type-body) leading-(--fd-type-body-line-height) tracking-(--fd-type-body-tracking)",
            current() === undefined ? "text-fd-color-on-surface-variant" : "text-fd-color-on-surface",
          )}>
            {current()?.label ?? props.placeholder ?? ""}
          </Text>
          <Image src={chevronDownIcon} accessibilityElementsHidden class="flex-none size-(--fd-icon-xs) tint-fd-color-on-surface-variant" />
        </View>
      )}
    />
  )
}
