/**
 * FdSegmented — 分段选择（web 的 <fd-segmented> 的 NSH 版）。
 *
 * 一条圆矩形轨道（高 fd-segmented-height，内距/间距 fd-space-2，表面 72% 的 muted 叠底
 * 即 surface-container 72% 混 background，单圈 8% 墨色发丝外框 ring-inset）。
 * 选中态由一块圆矩形填充滑块（18% 墨色底，不再叠第二圈描边）承载：切档时滑块自身
 * 通过 ref.animateLayout 从当前位置与宽度滑到新档位（FD_STATE_SLIDE：120ms + motion.json 标准曲线），
 * 不再只靠各档底色交叉淡化。各档宽度按文字内容自然撑开（轨道不设固定宽，长标签不省略），
 * 字色直接写在 Text 的响应式 style 上，选中迁移后旧档立即恢复未选中文字色，不残留旧选中痕迹。
 */
import type { JSX } from "nsh";
import { Text, View, signal, effect, token, type Bounds, type ViewRef, type ViewStyle } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { classNames } from "./class-names";
import { FD_STATE_SLIDE, FD_STATE_TRANSITION } from "./motion.generated";

export interface FdSegmentedOption {
  value: string;
  label: string;
  /** 可选前置图标（如文件选择器的网格/列表切换）；由调用方给元素，颜色随所在档的文字色。 */
  icon?: JSX.Element;
  /** 这一档的 testID（无头测试与悬停断言定位用，可选）。 */
  testID?: string;
}

export interface FdSegmentedProps {
  /** 控件的可见名称与无障碍名称。 */
  label?: string;
  /** 选项列表。 */
  options: readonly FdSegmentedOption[];
  /** 当前受控值。 */
  value: string;
  /** 值变化回调，载荷为单个对象。 */
  onChange?: (event: { value: string }) => void;
  /** 是否禁用交互；禁用时拒绝输入且不显示按下效果。 */
  disabled?: boolean;
  /** 紧凑高度：不设 --fd-hit-target (44) 命中区下限，只取轨道自身高度（同 FdButton / FdTextField 的 compact）。 */
  compact?: boolean;
  /** 附加布局类名；仅用于布局扩展，不覆盖组件视觉令牌。 */
  class?: string;
  /** 测试定位标识。 */
  testID?: string;
  /** 滑块 testID 前缀默认 `${testID}Indicator`，单独指定方便多实例页面定位。 */
  indicatorTestID?: string;
}

interface OptionFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function FdSegmented(props: FdSegmentedProps): JSX.Element {
  // 各档相对轨道的位置表：普通 Map 不参与响应式，只有选中档的目标帧进 signal，避免每次 onLayout 触发整组重算。
  const frames = new Map<string, OptionFrame>();
  const indicator = signal<OptionFrame | null>(null);
  let currentFrame: OptionFrame | null = null;
  let indicatorRef: ViewRef | undefined;

  const syncIndicator = (): void => {
    const target = frames.get(props.value);
    if (target === undefined) return;
    const cur = currentFrame;
    if (cur !== null && cur.x === target.x && cur.y === target.y && cur.width === target.width && cur.height === target.height) return;
    if (cur !== null && indicatorRef !== undefined) {
      indicatorRef.animateLayout(FD_STATE_SLIDE);
    }
    currentFrame = { ...target };
    indicator.set(currentFrame);
  };

  // 受控 value 从外部变化时也要滑过去；effect 只读 props.value，不订阅 indicator 信号。
  effect(() => {
    const value = props.value;
    void value;
    syncIndicator();
  });

  const recordLayout = (value: string, b: Bounds): void => {
    const next: OptionFrame = { x: b.origin.x, y: b.origin.y, width: b.size.width, height: b.size.height };
    const prev = frames.get(value);
    if (prev !== undefined && prev.x === next.x && prev.y === next.y && prev.width === next.width && prev.height === next.height) return;
    frames.set(value, next);
    syncIndicator();
  };

  const indicatorStyle = (): ViewStyle => {
    const f = indicator()
    return {
      position: "absolute",
      left: f?.x ?? 0,
      top: f?.y ?? 0,
      width: f?.width ?? 0,
      height: f?.height ?? 0,
      opacity: f === null ? 0 : 1,
      pointerEvents: "none",
    }
  }

  return (
    <View
      testID={props.testID}
      role="group"
      accessibilityLabel={props.label}
      class={classNames(props.compact === true ? "min-h-(--fd-segmented-height)" : "min-h-(--fd-hit-target)", "flex-none flex-row items-center", props.class)}
    >
      <View
        class="w-full flex-row items-center gap-(--fd-space-4) min-h-(--fd-segmented-height) p-(--fd-space-4) rounded-(--fd-radius-sm) ring-inset ring-(length:--fd-hairline) ring-fd-border-ink-subtle bg-fd-color-surface-container"
        style={{ position: "relative" }}
      >
        {/* 滑块节点常驻（不能放在条件分支或子函数返回值里，否则选中变化会重建节点、动画失效），只让 style 原地更新 */}
        <View
          ref={(node: ViewRef) => { indicatorRef = node }}
          testID={props.indicatorTestID ?? (props.testID !== undefined ? `${props.testID}Indicator` : undefined)}
          accessibilityElementsHidden
          class="rounded-(--fd-radius-xs) bg-fd-state-selected"
          style={indicatorStyle()}
        />
        <Each of={props.options}>
          {(option) => (
            <BaseButton
              testID={option().testID}
              onLayout={(e) => recordLayout(option().value, e.bounds)}
              selected={option().value === props.value}
              disabled={props.disabled}
              accessibilityLabel={option().label}
              hitSlop={{ top: 14, bottom: 14, left: 0, right: 0 }}
              onPress={() => props.onChange?.({ value: option().value })}
              class="flex-row items-center justify-center gap-(--fd-space-4) px-(--fd-space-8) rounded-(--fd-radius-xs) focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
              style={{
                flex: "auto",
                backgroundColor: "transparent",
                ...(props.disabled === true ? { ...FD_STATE_TRANSITION, opacity: token("fd-opacity-disabled") } : FD_STATE_TRANSITION),
              }}
              hoverStyle={option().value === props.value || props.disabled === true ? undefined : { backgroundColor: token("fd-state-hover") }}
              activeStyle={option().value === props.value || props.disabled === true ? undefined : { backgroundColor: token("fd-state-pressed") }}
            >
              {option().icon !== undefined
                ? <View class="flex-none flex-row items-center justify-center size-(--fd-icon-sm)">{option().icon}</View>
                : null}
              <Text
                style={{
                  flexShrink: 0,
                  fontWeight: token("fd-type-label-weight"),
                  color: token("fd-color-on-surface"),
                }}
                class="text-(length:--fd-type-label) leading-(--fd-type-label-line-height) tracking-(--fd-type-label-tracking)"
              >
                {option().label}
              </Text>
            </BaseButton>
          )}
        </Each>
      </View>
    </View>
  )
}
