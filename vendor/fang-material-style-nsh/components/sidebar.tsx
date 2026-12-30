/**
 * FdSidebar — 桌面左侧导航栏（200px 宽、surface-container-low 底、胶囊导航项）。
 *
 * 对齐 web `.fd-sidebar` / `.fd-nav` 与原生侧栏共识：宽 fd-sidebar-width、
 * 内距 fd-sidebar-padding-*、项高 fd-nav-item-height、圆矩形圆角 radius-sm（非胶囊）。
 * 选中项用中性灰容器 secondary-container（非主题色），项内可带可选 JSX 图标。
 */
import type { JSX } from "nsh";
import { Scroll, Text, View, token } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { classNames } from "./class-names";
import { FD_STATE_TRANSITION } from "./motion.generated";

export interface FdSidebarItem {
  id: string;
  label: string;
  icon?: JSX.Element;
  disabled?: boolean;
  testID?: string;
}

export interface FdSidebarProps {
  /** 列表选项。 */
  items: FdSidebarItem[];
  /** 当前激活项的 id。 */
  activeId?: string;
  /** 选择项变化回调，载荷为单个对象。 */
  onSelect?: (event: { value: string }) => void;
  /** 侧栏顶部品牌/分组小字（caption 字阶）。 */
  brand?: string;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
}

export function FdSidebar(props: FdSidebarProps): JSX.Element {
  const itemClass = (active: boolean, disabled: boolean): string => classNames(
    "h-(--fd-nav-item-height) w-full flex-none flex-row items-center gap-(--fd-space-8) px-(--fd-space-8) rounded-(--fd-radius-sm) min-w-0 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
    active
      ? "bg-fd-color-secondary-container"
      : disabled ? "bg-transparent" : "bg-transparent hover:bg-fd-state-hover active:bg-fd-state-pressed",
  );
  return (
    <View
      testID={props.testID}
      class={classNames(
        "w-(--fd-sidebar-width) flex-none self-stretch min-h-0 flex-col px-(--fd-sidebar-padding-horizontal) py-(--fd-sidebar-padding-vertical) gap-(--fd-space-4) bg-fd-color-surface-container-low border-r-(length:--fd-hairline) border-r-fd-border-ink",
        props.class,
      )}
    >
      {props.brand !== undefined
        ? (
            <Text
              style={{ fontWeight: token("fd-type-caption-weight") }}
              class="flex-none px-(--fd-space-8) pb-(--fd-space-8) truncate text-(length:--fd-type-caption) leading-(--fd-type-caption-line-height) tracking-(--fd-type-caption-tracking) text-fd-color-on-surface-variant"
            >
              {props.brand}
            </Text>
          )
        : null}
      <Scroll class="flex-1 min-h-0">
        <View class="flex-col gap-(--fd-space-4) min-w-0">
          <Each of={props.items}>
            {(item) => {
              const active = (): boolean => item().id === props.activeId;
              const disabled = (): boolean => item().disabled === true;
              return (
                <BaseButton
                  testID={item().testID}
                  selected={active()}
                  disabled={disabled()}
                  accessibilityLabel={item().label}
                  hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
                  onPress={() => props.onSelect?.({ value: item().id })}
                  style={disabled() ? { ...FD_STATE_TRANSITION, opacity: token("fd-opacity-disabled") } : FD_STATE_TRANSITION}
                  class={itemClass(active(), disabled())}
                >
                  {item().icon !== undefined
                    ? <View class="flex-none flex-row items-center justify-center size-(--fd-icon-lg)">{item().icon}</View>
                    : null}
                  <Text
                    style={{ fontWeight: token("fd-nav-font-weight") }}
                    class={classNames(
                      "flex-1 min-w-0 truncate text-(length:--fd-nav-font-size) leading-(--fd-nav-line-height) tracking-(--fd-type-label-tracking)",
                      active() ? "text-fd-color-on-secondary-container" : "text-fd-color-on-surface",
                    )}
                  >
                    {item().label}
                  </Text>
                </BaseButton>
              );
            }}
          </Each>
        </View>
      </Scroll>
    </View>
  );
}
