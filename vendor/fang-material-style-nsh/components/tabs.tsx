/**
 * FdTabs — 页签切换（封装 nsh/base Tabs + Tab）。
 *
 * 与 FdSegmented 的分工：Segmented 是固定宽轨道内的等宽单选（2/3/4 档）；
 * FdTabs 每项宽度随文字自适应，支持横向/竖向、可选数量角标，由底层负责方向键漫游、
 * Home/End、tab 角色与选中指示条的原生滑动。内容区不内嵌，由调用方按 value 渲染。
 */
import type { JSX } from "nsh";
import { Text, token } from "nsh";
import { Tab, Tabs } from "nsh/base";
import { classNames } from "./class-names";

export type FdTabsOrientation = "horizontal" | "vertical";
export type FdTabsVariant = "underline" | "pill";

export interface FdTabOption {
  value: string;
  label: string;
  disabled?: boolean;
  /** 页签尾部的数量等短标记（字符串，如 "12"）。 */
  badge?: string;
  testID?: string;
}

export interface FdTabsProps {
  /** 选项列表。 */
  options: FdTabOption[];
  /** 当前受控值。 */
  value?: string;
  /** 值变化回调，载荷为单个对象。 */
  onChange?: (event: { value: string }) => void;
  /** 页签排列方向。 */
  orientation?: FdTabsOrientation;
  /** underline（下划线，默认）/ pill（圆角选中底）；指示条都用中性墨色。 */
  variant?: FdTabsVariant;
  /** 整个页签列表的可访问名称。 */
  accessibilityLabel?: string;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdTabs(props: FdTabsProps): JSX.Element {
  const orientation = (): FdTabsOrientation => props.orientation ?? "horizontal";
  const variant = (): FdTabsVariant => props.variant ?? "underline";
  return (
    <Tabs
      testID={props.testID}
      orientation={orientation()}
      accessibilityLabel={props.accessibilityLabel}
      class={classNames(
        orientation() === "vertical" ? "flex-col items-stretch" : "flex-row items-stretch",
        "flex-none self-start min-w-0",
        props.class,
      )}
      indicatorClass={variant() === "pill" ? "rounded-(--fd-radius-xs) bg-fd-state-selected" : "rounded-(--fd-radius-full) bg-fd-color-on-surface"}
      indicatorStyle={variant() === "pill"
        ? { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }
        : { position: "absolute", bottom: 0, height: token("fd-focus-ring-width") }}
    >
      <Each of={props.options}>
        {(option) => (
          <Tab
            testID={option().testID}
            selected={option().value === props.value}
            disabled={option().disabled}
            hitSlop={orientation() === "vertical" ? { top: 4, bottom: 4, left: 0, right: 0 } : { top: 9, bottom: 9, left: 0, right: 0 }}
            onPress={() => props.onChange?.({ value: option().value })}
            class={classNames(
              "group flex-none flex-row items-center justify-center gap-(--fd-space-8) px-(--fd-space-12) rounded-(--fd-radius-xs) focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
              orientation() === "vertical" ? "h-(--fd-nav-item-height) justify-start" : "h-(--fd-control-height)",
              "text-fd-color-on-surface",
              option().disabled === true ? "" : "hover:bg-fd-state-hover active:bg-fd-state-pressed",
            )}
            style={option().disabled === true ? { opacity: token("fd-opacity-disabled") } : undefined}
          >
            <Text
              style={{ fontWeight: token("fd-type-label-weight") }}
              class={classNames("text-(length:--fd-type-label) leading-(--fd-type-label-line-height) tracking-(--fd-type-label-tracking)", "text-fd-color-on-surface")}
            >
              {option().label}
            </Text>
            {option().badge !== undefined
              ? (
                  <Text
                    style={{ fontWeight: token("fd-type-caption-weight") }}
                    class="text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface-variant"
                  >
                    {option().badge}
                  </Text>
                )
              : null}
          </Tab>
        )}
      </Each>
    </Tabs>
  );
}
